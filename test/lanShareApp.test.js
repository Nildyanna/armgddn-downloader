'use strict';
// The App side of sharing downloads between the member's PCs (main/lanShare.js): which file comes from the other PC, and the fallback to the
// internet when the other PC lacks a file, sends a file whose checksum differs from the site's, or goes away. Electron is stubbed; the
// "other PC" is a lanShare.js server on 127.0.0.1.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');
const core = require('../lanShare');

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'lanshare-app-'));
const stub = new Proxy(function () {}, { get: (t, k) => (k === 'isPackaged' ? false : stub), apply: () => stub, construct: () => stub });
const electron = new Proxy({
  app: new Proxy({ getPath: () => userData, getVersion: () => '0.0.0', isPackaged: false }, { get: (t, k) => (k in t ? t[k] : stub) }),
  ipcMain: { handle() { }, on() { } },
  safeStorage: {}
}, { get: (t, k) => (k in t ? t[k] : stub) });
const realLoad = Module._load;
Module._load = function (request) { if (request === 'electron' || request.startsWith('@sentry/')) return electron; return realLoad.apply(this, arguments); };
const ctx = require('../main/context');
const settings = { lanShare: true };
const history = [];
ctx.provide({ settings, downloadHistory: history, SMOKE_TEST: false, activeDownloads: new Map(), sendToMain() { } });
const lan = require('../main/lanShare');
Module._load = realLoad;

const md5 = (b) => crypto.createHash('md5').update(b).digest('hex');
const hex = () => crypto.randomBytes(16).toString('hex');

// The other PC: one finished download with three parts; part 3 on its disk is not what the site lists (damaged copy).
async function otherPc() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lanshare-desk-'));
  const parts = [crypto.randomBytes(300000), crypto.randomBytes(12345), crypto.randomBytes(5000)];
  parts.forEach((b, i) => fs.writeFileSync(path.join(dir, `G.7z.00${i + 1}`), b));
  const laptopId = JSON.parse(fs.readFileSync(path.join(userData, 'lan-share.json'), 'utf8')).id;
  const key = crypto.randomBytes(32);
  const me = { id: hex(), name: 'Desk PC' };
  const srv = core.createServer({
    me, getPeers: () => [{ id: laptopId, name: 'Laptop', key }],
    records: () => [{ itemKey: 'pc games/g', remotePath: 'PC Games/G', downloadDir: dir, files: [{ name: 'G.7z.001', size: parts[0].length, md5: md5(parts[0]) }, { name: 'G.7z.002', size: parts[1].length }, { name: 'G.7z.003', size: parts[2].length }] }]
  });
  const port = await srv.listen(0, '127.0.0.1');
  // what the laptop remembers about it (plain key: no OS key store in tests)
  fs.writeFileSync(path.join(userData, 'lan-share.json'), JSON.stringify({ v: 1, id: laptopId, peers: [{ id: me.id, name: 'Desk PC', enc: false, key: key.toString('base64'), addr: '127.0.0.1', port }] }));
  return { srv, parts, port };
}

function newDownload(parts, extra) {
  return {
    id: 'd' + hex(), name: 'G', itemKey: 'pc games/g', remotePath: 'PC Games/G', activeFiles: {}, activeProcesses: [], cancelled: false, paused: false,
    files: [
      { name: 'G.7z.001', size: parts[0].length, md5: md5(parts[0]) },
      { name: 'G.7z.002', size: parts[1].length },
      { name: 'G.7z.003', size: parts[2].length, md5: md5(Buffer.from('what the site has')) },   // the other PC's copy differs from this
      { name: 'G.7z.004', size: 10 }                                                               // the other PC does not have it
    ],
    ...extra
  };
}

test('files the other PC has are copied; missing, mismatched or unreachable ones fall back to the internet', async () => {
  fs.writeFileSync(path.join(userData, 'lan-share.json'), JSON.stringify({ v: 1, id: hex(), peers: [] }));   // this PC's id (no port is opened in the test)
  const pc = await otherPc();
  // reload the saved peer: a fresh copy of the module state
  delete require.cache[require.resolve('../main/lanShare')];
  Module._load = function (request) { if (request === 'electron' || request.startsWith('@sentry/')) return electron; return realLoad.apply(this, arguments); };
  const app = require('../main/lanShare');
  Module._load = realLoad;
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'lanshare-out-'));
  const d = newDownload(pc.parts);
  try {
    // part 1: has it, checksum matches the site's -> copied; an earlier internet attempt's leftovers are removed
    fs.writeFileSync(path.join(out, 'G.7z.001.armdl'), 'old');
    d.activeFiles.k1 = { name: 'G.7z.001', status: 'downloading' };
    assert.strictEqual(await app.tryLanCopy(d, d.files[0], path.join(out, 'G.7z.001'), 'k1'), 'done');
    assert.ok(fs.readFileSync(path.join(out, 'G.7z.001')).equals(pc.parts[0]));
    assert.ok(!fs.existsSync(path.join(out, 'G.7z.001.armdl')));
    assert.ok(!fs.existsSync(path.join(out, 'G.7z.001.armlan')));
    assert.strictEqual(d.activeProcesses.length, 0);
    // part 2: no checksum in the manifest, same name and size -> copied
    assert.strictEqual(await app.tryLanCopy(d, d.files[1], path.join(out, 'G.7z.002'), 'k2'), 'done');
    // part 3: the manifest's checksum differs from the other PC's file -> not offered, internet
    assert.strictEqual(await app.tryLanCopy(d, d.files[2], path.join(out, 'G.7z.003'), 'k3'), 'skip');
    assert.ok(!fs.existsSync(path.join(out, 'G.7z.003')));
    // part 4: the other PC does not have it -> internet
    assert.strictEqual(await app.tryLanCopy(d, d.files[3], path.join(out, 'G.7z.004'), 'k4'), 'skip');
    // switched off -> internet, nothing asked
    settings.lanShare = false;
    assert.strictEqual(await app.tryLanCopy(newDownload(pc.parts), d.files[0], path.join(out, 'x'), 'k5'), 'skip');
    settings.lanShare = true;
  } finally { await pc.srv.close(); }
  // the other PC went away after it said it has the file -> internet, no half file left
  const d2 = newDownload(pc.parts, { __lan: { at: Date.now(), plan: { peer: { id: 'gone', name: 'Desk PC', key: crypto.randomBytes(32), addr: '127.0.0.1', port: pc.port }, names: new Set(['G.7z.001']), failures: 0 } } });
  d2.__lan.promise = Promise.resolve(d2.__lan.plan);
  d2.activeFiles.k1 = { name: 'G.7z.001', status: 'downloading' };
  assert.strictEqual(await app.tryLanCopy(d2, d2.files[0], path.join(out, 'again.7z'), 'k1'), 'skip');
  assert.ok(!fs.existsSync(path.join(out, 'again.7z')) && !fs.existsSync(path.join(out, 'again.7z.armlan')));
  assert.strictEqual(d2.activeFiles.k1.source, undefined, 'the card no longer says it comes from the other PC');
});

test('what this PC offers: finished downloads only, never one whose file check failed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lanshare-rec-'));
  lan.noteFinished({ id: 'a1', itemKey: 'pc games/a', remotePath: 'PC Games/A', downloadDir: dir, files: [{ name: 'A.7z', size: 3, md5: 'F'.repeat(32) }] });
  lan.noteFinished({ id: 'b1', itemKey: 'pc games/b', downloadDir: dir, files: [{ name: 'B.7z', size: 3 }], checkOk: false });
  lan.noteFinished({ id: 'c1', itemKey: 'pc games/c', downloadDir: dir, files: [{ name: 'C.7z', size: 3 }], failedFiles: ['C.7z'] });
  const ids = () => lan.records().map((r) => r.id).sort();
  assert.deepStrictEqual(ids(), ['a1']);
  assert.strictEqual(lan.records()[0].files[0].md5, 'f'.repeat(32));
  // an older download (before this feature): offered through its saved checksum list
  require('../hashCheck').saveManifest(userData, { id: 'old1', name: 'Old', downloadDir: dir, files: [{ name: 'O.7z', size: 4, md5: 'a'.repeat(32) }] });
  history.push({ id: 'old1', status: 'completed', itemKey: 'pc games/old', downloadDir: dir });
  assert.deepStrictEqual(ids(), ['a1', 'old1']);
  // its check failed later: no longer offered
  history[history.length - 1].didCheck = true; history[history.length - 1].checkOk = false;
  history.push({ id: 'a1', status: 'completed', didCheck: true, checkOk: false });
  assert.deepStrictEqual(ids(), []);
});

test('the setting is off by default', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  assert.match(src, /lanShare: false,/);
  const norm = fs.readFileSync(path.join(__dirname, '..', 'main', 'settings.js'), 'utf8');
  assert.match(norm, /ctx\.settings\.lanShare = ctx\.settings\.lanShare === true/);
});
