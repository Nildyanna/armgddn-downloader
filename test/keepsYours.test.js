'use strict';
// Dec 27 2026 review, third pass: Free up space for games added by Find my games, the My Games choices file, which archives are unpacked,
// workers added during a resume, the size of the update list, and the update bar on a Mac.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');
const { EventEmitter } = require('events');
const stub = new Proxy(function () {}, { get: (t, k) => (k === 'isPackaged' ? false : k === 'then' ? undefined : stub), apply: () => stub, construct: () => stub });
const realLoad = Module._load;
let request = null;
Module._load = function (name) {
  if (name === 'electron') return new Proxy({ app: { getVersion: () => '1.0.0', getPath: () => os.tmpdir() } }, { get: (t, k) => t[k] || stub });
  if (name.startsWith('@sentry/')) return stub;
  if (name === 'https') return new Proxy(realLoad.apply(this, arguments), { get: (t, k) => (k === 'request' ? (...a) => request(...a) : t[k]) });
  return realLoad.apply(this, arguments);
};
const ctx = require('../main/context');
const mg = require('../main/myGames');
const control = require('../main/downloadControl');
const updates = require('../main/updates');
const { ownArchives, find7zArchivesInDir } = require('../main/sevenZip');
Module._load = realLoad;
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'agkeep-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };

test('Free up space on a game Find my games added never touches other games\' archives', (t) => {
  const root = tmp(t); const name = 'Found v1 -ARMGDDN';
  fs.mkdirSync(path.join(root, name)); fs.writeFileSync(path.join(root, name, 'found.7z'), 'mine');
  fs.writeFileSync(path.join(root, 'other-game.7z'), 'not mine'); fs.writeFileSync(path.join(root, 'music.zip'), 'not mine');
  const names = (h) => mg.findArchives(h, [root]).map((f) => path.basename(f.path));
  const [found] = mg.findGameFolders([root], []);
  assert.deepEqual(names(found), ['found.7z']);
  assert.deepEqual(names({ ...found, downloadDir: root }), ['found.7z'], 'entries saved before the fix');
  assert.deepEqual(names({ folder: path.join(root, name), downloadDir: root }), ['found.7z'], 'a whole download folder is never one game\'s folder');
  assert.deepEqual(names({ folder: '/elsewhere/' + name, downloadDir: path.join(root, name) }), ['found.7z'], 'a normal download unpacked elsewhere');
});

test('My Games choices survive a file that cannot be read', (t) => {
  const dir = tmp(t); const file = path.join(dir, 'my-games.json');
  mg.saveChoices(dir, { A: '/a.exe' }); mg.hideGame(dir, 'B', 5); mg.notePlayed(dir, 'A', 7);
  mg.loadChoices(dir);
  fs.writeFileSync(file, '\0\0\0\0');                    // what a power cut leaves on Windows
  mg.notePlayed(dir, 'C', 9);
  assert.deepEqual(mg.loadChoices(dir), { A: '/a.exe' });
  assert.deepEqual(mg.loadHidden(dir), { B: 5 });
  assert.deepEqual(mg.loadPlayed(dir), { A: 7, C: 9 });
  assert.deepEqual(mg.loadChoices(tmp(t)), {}, 'a new install starts empty');
});

test('only the archives the download brought are unpacked, not the game\'s own .7z files', (t) => {
  const dir = tmp(t); fs.mkdirSync(path.join(dir, 'Game', 'data'), { recursive: true }); fs.mkdirSync(path.join(dir, 'Extras'));
  for (const f of ['g.7z.001', 'g.7z.002', 'Extras/dlc.7z', 'Game/data/mods.7z']) fs.writeFileSync(path.join(dir, f), 'x');
  const pick = (files) => ownArchives(find7zArchivesInDir(dir), dir, files).map((p) => path.relative(dir, p).replace(/\\/g, '/')).sort();
  assert.deepEqual(pick([{ name: 'g.7z.001' }, { name: 'g.7z.002' }, { name: 'Extras/DLC.7z' }]), ['Extras/dlc.7z', 'g.7z.001']);
  assert.deepEqual(pick(['g.7z.001']), ['g.7z.001'], 'the names kept with a finished download');
  assert.equal(pick(undefined).length, 3, 'an older download without a list: as before');
});

test('files at once raised during a resume: every file is waited for, none is downloaded twice', { timeout: 20000 }, async (t) => {
  const dir = tmp(t); const files = ['a', 'b', 'c', 'd', 'e', 'f'].map((name) => ({ name, size: 3, url: '' }));
  const settings = { maxConcurrentDownloads: 1, downloadPath: dir };
  const d = { id: 'x', name: 'G', downloadDir: dir, files, status: 'paused', paused: true, effectiveConcurrency: 6, activeProcesses: [], activeFiles: {}, token: '' };
  const started = [];
  ctx.provide({ settings, activeDownloads: new Map([['x', d]]), hashChecksRunning: new Map(), sendToMain: () => { }, mainWindowAlive: () => false, mainWindow: null, nativeWindow: null, SMOKE_TEST: true, adaptiveScheduler: { pending: [], running: 0 }, globalConcurrencyPool: { serverLimit: null }, downloadHistory: [],
    getAppLoadInfo: async () => null, isAllowedServiceHost: () => false, getHistoryPath: () => path.join(dir, 'history.json'), inflightFile: () => path.join(dir, 'inflight.json'),
    downloadFile: async (id, f) => {
      started.push(f.name);
      if (f.name === 'a') settings.maxConcurrentDownloads = 3;
      await new Promise((r) => setTimeout(r, f.name === 'a' ? 1300 : f.name === 'c' ? 1500 : 100));
      fs.writeFileSync(path.join(dir, f.name), 'abc');
    } });
  await control.resumeDownloadFiles('x');
  assert.deepEqual(files.filter((f) => !fs.existsSync(path.join(dir, f.name))), []);
  assert.deepEqual([...started].sort(), ['a', 'b', 'c', 'd', 'e', 'f'], 'each file once');
});

test('the update check asks for the newest few releases and reads a list past 1 MB', async () => {
  let asked = '';
  request = (o, cb) => {
    asked = o.path;
    const req = new EventEmitter(); req.setTimeout = () => { }; req.destroy = () => { };
    req.end = () => {
      const { Readable } = require('stream');
      const rel = (v, day) => ({ tag_name: 'v' + v, created_at: `2026-12-${day}T00:00:00Z`, body: 'é'.repeat(400000), assets: [], html_url: 'https://github.com/x' });
      const res = Readable.from([Buffer.from(JSON.stringify([rel('1.0.1', '02'), rel('1.2.0', '03')]))]); res.statusCode = 200; res.headers = {};
      cb(res);
    };
    return req;
  };
  ctx.provide({ SMOKE_TEST: false, MAC_MIN_DARWIN_FROM_VERSION: '5.0.20', MAC_MIN_DARWIN_MAJOR: 22 });
  const r = await updates.fetchLatestReleaseInfo();
  assert.match(asked, /\?per_page=\d$/);
  assert.equal(r.error, undefined); assert.equal(r.latestVersion, '1.2.0'); assert.equal(r.hasUpdate, true);
  assert.equal(r.releaseNotes.length, 400000, 'accents are read whole');
});

test('the update bar has a working button when the App cannot install the update itself (a Mac)', () => {
  const a = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  const bar = a.slice(a.indexOf('${updateInfo ? html`<div class="notice soft updatebar">')).slice(0, 1900);
  assert.match(bar, /updateInfo\.canAutoInstall \? html`<button[^`]*disabled=\$\{updating \|\| runningCount > 0\}/);
  assert.match(bar, /api\.openLink\(updateInfo\.releaseUrl \|\| RELEASES_URL\)/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'native', 'bridge.js'), 'utf8'), /LINK_HOSTS = new Set\([^)]*'github\.com'/);
});
