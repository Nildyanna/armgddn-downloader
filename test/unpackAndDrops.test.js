'use strict';
// Dec 27 2026 review, second pass: Cancel while a game is unpacked, updates and shutdown during an unpack, requests cut half way, the App
// freezing while an archive is listed, and folder sizes in My Games.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const Module = require('module');
const { spawnSync } = require('child_process');
const stub = new Proxy(function () {}, { get: (t, k) => (k === 'isPackaged' ? false : k === 'then' ? undefined : stub), apply: () => stub, construct: () => stub });
const realLoad = Module._load;
let request = null;          // the App's https.request, sent to a local server by the drop tests
Module._load = function (name) {
  if (name === 'electron') return new Proxy({ app: { getVersion: () => '1.0.0', getPath: () => os.tmpdir() } }, { get: (t, k) => t[k] || stub });
  if (name.startsWith('@sentry/')) return stub;
  if (name === 'https') return new Proxy(realLoad.apply(this, arguments), { get: (t, k) => (k === 'request' ? (...a) => request(...a) : t[k]) });
  return realLoad.apply(this, arguments);
};
const ctx = require('../main/context');
const extract = require('../main/extract');
const control = require('../main/downloadControl');
const manifest = require('../main/manifest');
const siteApi = require('../main/siteApi');
const net = require('../main/net');
const updates = require('../main/updates');
const ipcDownloads = require('../main/ipcDownloads');
const whenDone = require('../main/whenDone');
Module._load = realLoad;
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'agunp-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const tick = (ms) => new Promise((r) => setTimeout(r, ms));

// A stand-in for 7-Zip: "l" answers after a while, "x" writes one file and then runs on.
function fake7z(dir, { listMs = 0 } = {}) {
  const exe = path.join(dir, '7z.js');
  fs.writeFileSync(exe, `#!${process.execPath}
const fs=require('fs'),path=require('path');
if(process.argv[2]==='l'){setTimeout(()=>{console.log('Path = g.7z\\n----------\\nPath = Game/new.bin\\nSize = 9\\n\\nPath = Game/old.bin\\nSize = 3\\n');},${listMs});}
else if(process.argv[2]==='x'){const o=process.argv.find(a=>a.startsWith('-o')).slice(2);fs.mkdirSync(path.join(o,'Game'),{recursive:true});fs.writeFileSync(path.join(o,'Game','new.bin'),'half');setInterval(()=>console.log(' 10%'),50);}
`);
  fs.chmodSync(exe, 0o755);
  ctx.provide({ get7zPath: () => exe, _resolved7z: exe, _resolved7zFailures: [], settings: {} });
}

test('Cancel while unpacking stops 7-Zip and removes only what it made; until then the App counts as busy', { timeout: 15000, skip: process.platform === 'win32' }, async (t) => {
  const dir = tmp(t); fake7z(dir);
  ctx.provide({ activeDownloads: new Map(), hashChecksRunning: new Map(), nativeWindow: null });
  const out = path.join(dir, 'out'); fs.mkdirSync(path.join(out, 'Game'), { recursive: true }); fs.writeFileSync(path.join(out, 'Game', 'old.bin'), 'old');
  const ctl = new AbortController(); let made = [];
  const run = extract.run7zExtract(path.join(dir, 'g.7z'), out, () => { }, { signal: ctl.signal, onNewFiles: (l) => { made = l; } }).then(() => 'done', (e) => e);
  for (let i = 0; i < 200 && !fs.existsSync(path.join(out, 'Game', 'new.bin')); i++) await tick(20);
  assert.equal(control.anyDownloadRunning(), true, 'no update while a game is unpacked');
  whenDone._state.choice = 'shutdown'; whenDone._state.sawBusy = true; whenDone._tick();
  assert.equal(whenDone._state.countdownEnds, 0, 'no shutdown either'); whenDone._setChoice('nothing');
  ctl.abort();
  const r = await Promise.race([run, tick(4000).then(() => 'still running')]);
  assert.equal(r && r.cancelled, true);
  assert.equal(control.anyDownloadRunning(), false);
  assert.deepEqual(made.map((p) => path.basename(p)), ['new.bin']);
  await ipcDownloads.removeUnpacked(made, out);
  assert.deepEqual(fs.readdirSync(path.join(out, 'Game')), ['old.bin'], 'a file that was there before stays');
});

test('listing an archive does not freeze the App', { timeout: 15000, skip: process.platform === 'win32' }, async (t) => {
  const dir = tmp(t); fake7z(dir, { listMs: 700 });
  const ctl = new AbortController(); let ticks = 0; const beat = setInterval(() => ticks++, 20);
  const run = extract.run7zExtract(path.join(dir, 'g.7z'), dir, () => { }, { signal: ctl.signal }).catch((e) => e);
  await tick(500); clearInterval(beat); const seen = ticks; ctl.abort(); await run;
  assert.ok(seen >= 10, `the App kept working while it was listed (${seen} of about 25 beats)`);
  const big = await extract.runListing(process.execPath, ['-e', 'process.stdout.write("x".repeat(5000))'], { maxBytes: 1000 });
  assert.equal(big.error.code, 'ENOBUFS');
  assert.equal((await extract.runListing(path.join(dir, 'gone'), [])).error.code, 'ENOENT');
});

const sevenZ = ['7z', '7zz', '7za'].find((n) => { try { return spawnSync(n, ['i']).status === 0; } catch (e) { return false; } });
test('a real archive still unpacks completely', { skip: !sevenZ }, async (t) => {
  const dir = tmp(t); fs.mkdirSync(path.join(dir, 'Spiel é')); fs.writeFileSync(path.join(dir, 'Spiel é', 'Data.bin'), Buffer.alloc(300000, 7));
  assert.equal(spawnSync(sevenZ, ['a', '-pARMGDDNGames', 'g.7z', 'Spiel é'], { cwd: dir }).status, 0);
  ctx.provide({ get7zPath: () => __filename, _resolved7z: sevenZ, _resolved7zFailures: [], settings: {} });
  const out = path.join(dir, 'out'); fs.mkdirSync(out);
  await extract.run7zExtract(path.join(dir, 'g.7z'), out, () => { });
  assert.equal(fs.statSync(path.join(out, 'Spiel é', 'Data.bin')).size, 300000);
});

test('an answer cut off half way is an error, not an endless wait', { timeout: 15000 }, async (t) => {
  const srv = http.createServer((q, s) => { s.writeHead(200, { 'Content-Length': 1000 }); s.write('{"half":'); setTimeout(() => q.socket.destroy(), 30); });
  await new Promise((r) => srv.listen(0, r)); t.after(() => { srv.closeAllConnections(); srv.close(); });
  request = (o, cb) => http.request({ host: '127.0.0.1', port: srv.address().port, path: '/', method: o.method, headers: o.headers }, cb);
  ctx.provide({ ALLOWED_SERVICE_HOSTS: new Set(['www.armgddnbrowser.com']), SMOKE_TEST: false });
  const url = 'https://www.armgddnbrowser.com/api/x?remote=PC1&path=Game';
  const ends = (p) => Promise.race([p.then((v) => v, (e) => e), tick(2500).then(() => 'hangs')]);
  for (const [name, call] of Object.entries({
    'the download list': () => manifest.fetchManifestInternal(url, 't'), 'a fresh link': () => manifest.fetchManifestWithAvoidMirror(url, 't', ''),
    'a download token': () => net.attemptResolveDownloadToken('a', 'b'), 'server load': () => net.fetchJsonWithBearer(url, 'GET', 't'),
    'site GET': () => siteApi.getJsonWithBearer(url, 't'), 'site POST': () => siteApi.postJsonWithBearer(url, {}, 't'), 'the update check': () => updates.fetchLatestReleaseInfo(),
  })) {
    const r = await ends(call());
    assert.notEqual(r, 'hangs', name);
    assert.match(String(r.message || r.errMsg || r.error), /connection dropped/i, name);
  }
});

test('My Games adds up a whole folder, past 400 entries, without freezing', async (t) => {
  const { folderSizeAsync, findArchives, listGames } = require('../main/myGames');
  const dir = tmp(t); fs.mkdirSync(path.join(dir, 'sub'));
  for (let i = 0; i < 450; i++) { fs.writeFileSync(path.join(dir, `p.7z.${String(i + 1).padStart(3, '0')}`), 'ab'); fs.writeFileSync(path.join(dir, 'sub', 'f' + i), 'c'); }
  assert.equal(await folderSizeAsync(dir), 1350);
  assert.equal(await folderSizeAsync(path.join(dir, 'gone')), 0);
  assert.equal(findArchives({ folder: dir }, '').length, 450, 'Free up space finds every part');
  assert.equal(listGames([{ status: 'completed', name: 'G', folder: dir }], {}, { withSize: true, sizes: new Map([[dir, 1350]]) })[0].size, 1350);
});
