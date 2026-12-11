'use strict';
// Tidy up automatically (George, Dec 11 2026; main/autoTidy.js). It deletes members' files, so the eligibility rule is tested case by case:
// every case below must keep the files except the ones marked ok.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tidy = require('../main/autoTidy');

const HOUR = 3600 * 1000;
const NOW = Date.UTC(2026, 11, 11, 12);
const ROOT = '/home/m/ARMGDDN';
const DL = ROOT + '/Game v1 -ARMGDDN';
const files = [{ path: DL + '/Game v1 -ARMGDDN.7z.001', size: 10 }, { path: DL + '/Game v1 -ARMGDDN.7z.002', size: 5 }];
const entry = { id: 'd1', status: 'completed', name: 'Game v1 -ARMGDDN', itemKey: 'Game v1 -ARMGDDN', folder: DL, downloadDir: DL };
const game = (over = {}) => ({ key: 'Game v1 -ARMGDDN', name: 'Game v1 -ARMGDDN', entry, uninstallName: 'Game', lastPlayed: NOW - 48 * HOUR, keep: false,
  location: 'C:\\Program Files\\Game', rawLaunchers: [{ target: 'C:\\Program Files\\Game\\game.exe' }], exe: '', ...over });
const env = (over = {}) => ({ platform: 'win32', now: NOW, files, roots: [ROOT], entries: [entry], active: [], checking: new Set(), extracting: new Set(),
  updates: [], downloadedNames: ['Game v1 -ARMGDDN'], playing: '', runMs: 0, rules: [], ...over });

const CASES = [
  // [what, game changes, env changes, expected why ('' = tidied)]
  ['installed, played two days ago, nothing running', {}, {}, ''],
  ['played an hour ago and ran 15 minutes in one go', { lastPlayed: NOW - HOUR }, { runMs: 15 * 60 * 1000 }, ''],
  ['not Windows', {}, { platform: 'linux' }, 'not-windows'],
  ['not in the history', { entry: null }, {}, 'not-in-history'],
  ['marked Keep downloaded files', { keep: true }, {}, 'keep'],
  ['Windows does not list it as installed', { uninstallName: '' }, {}, 'not-installed'],
  ['never played with Play', { lastPlayed: 0 }, {}, 'never-played'],
  ['setup opened before the last Play', {}, { entries: [{ ...entry, setupOpenedAt: NOW - 50 * HOUR }] }, ''],
  ['setup opened after the last Play', {}, { entries: [{ ...entry, setupOpenedAt: NOW - 47 * HOUR }] }, 'setup-after-play'],
  ['setup opened (another entry of the game) after the last Play', {}, { entries: [entry, { ...entry, id: 'd0', setupOpenedAt: NOW - 3 * HOUR }] }, 'setup-after-play'],
  ['setup opened less than 2 hours ago (played after it)', { lastPlayed: NOW - 30 * 60 * 1000 }, { entries: [{ ...entry, setupOpenedAt: NOW - HOUR }], runMs: 20 * 60 * 1000 }, 'setup-recent'],
  ['played an hour ago, ran only 2 minutes (it may not work)', { lastPlayed: NOW - HOUR }, { runMs: 2 * 60 * 1000 }, 'too-soon'],
  ['played 23 hours ago, never seen running', { lastPlayed: NOW - 23 * HOUR }, {}, 'too-soon'],
  ['running now', {}, { playing: 'Game v1 -ARMGDDN' }, 'playing'],
  ['another version of it running now', {}, { playing: 'Game v2 -ARMGDDN' }, 'playing'],
  ['its unpack failed', {}, { entries: [{ ...entry, extractionError: 'CRC failed' }] }, 'unpack-failed'],
  ['the same download is in the list again (re-download)', {}, { active: [{ id: 'd1', status: 'downloading', name: 'Game v1 -ARMGDDN' }] }, 'download-in-list'],
  ['a newer version is downloading', {}, { active: [{ id: 'x', status: 'downloading', name: 'Game v2 -ARMGDDN' }] }, 'download-in-list'],
  ['a newer version is paused', {}, { active: [{ id: 'x', status: 'paused', name: 'Game v2 -ARMGDDN' }] }, 'download-in-list'],
  ['a newer version is queued', {}, { active: [{ id: 'x', status: 'queued', name: 'Game v2 -ARMGDDN' }] }, 'download-in-list'],
  ['a newer version failed (can be retried)', {}, { active: [{ id: 'x', status: 'error', name: 'Game v2 -ARMGDDN' }] }, 'download-in-list'],
  ['its update patch is unpacking', {}, { active: [{ id: 'x', status: 'extracting', name: 'Game v1-2_Update_Patch' }] }, 'download-in-list'],
  ['a download into the same folder', {}, { active: [{ id: 'x', status: 'downloading', name: 'Other', downloadDir: DL }] }, 'download-in-list'],
  ['a download with the same item key', {}, { active: [{ id: 'x', status: 'starting', name: 'zzz', itemKey: 'Game v1 -ARMGDDN' }] }, 'download-in-list'],
  ['another game downloading', {}, { active: [{ id: 'x', status: 'downloading', name: 'Other Game v9 -ARMGDDN', downloadDir: ROOT + '/Other' }] }, ''],
  ['a finished download of it still in the list', {}, { active: [{ id: 'd1', status: 'completed', name: 'Game v1 -ARMGDDN' }] }, ''],
  ['its file check is running', {}, { checking: new Set(['d1']) }, 'check-running'],
  ['Extract again is running for it', {}, { extracting: new Set(['d1']) }, 'extract-running'],
  ['the update check never answered', {}, { updates: null }, 'updates-unknown'],
  ['an update is waiting', {}, { updates: [{ name: 'Game v1 -ARMGDDN', latestFolder: 'Game v2 -ARMGDDN' }] }, 'update-waiting'],
  ['an update is waiting (muted reminders do not matter)', {}, { updates: [{ name: 'Game v1 -ARMGDDN', latestFolder: 'Game v3 -ARMGDDN' }], downloadedNames: ['Game v1 -ARMGDDN'] }, 'update-waiting'],
  ['the update it names is already downloaded', {}, { updates: [{ name: 'Game v1 -ARMGDDN', latestFolder: 'Game v2 -ARMGDDN' }], downloadedNames: ['Game v1 -ARMGDDN', 'Game v2 -ARMGDDN'] }, ''],
  ['an update for another game', {}, { updates: [{ name: 'Other v1 -ARMGDDN', latestFolder: 'Other v2 -ARMGDDN' }] }, ''],
  ['no archives left', {}, { files: [] }, 'no-archives'],
  ['an archive outside the download and extract folders', {}, { files: [...files, { path: '/home/m/Desktop/Game.7z', size: 1 }] }, 'outside-folders'],
  ['no download folder known', {}, { roots: [] }, 'outside-folders'],
  ['a file that is not an archive', {}, { files: [...files, { path: DL + '/setup.exe', size: 1 }] }, 'not-an-archive'],
  ['installed into the download folder', { location: DL }, {}, 'installed-in-download-folder'],
  ['installed into a folder inside the download folder', { location: DL + '/Game' }, {}, 'installed-in-download-folder'],
  ['installed into the folder above the archives', { location: ROOT }, {}, 'installed-in-download-folder'],
  ['its program sits beside the archives', { rawLaunchers: [{ target: DL + '/game.exe' }] }, {}, 'runs-from-download-folder'],
  ['Play set to a program beside the archives', { exe: DL + '/game.exe' }, {}, 'runs-from-download-folder'],
  ['an extra rule says no (copying to another PC)', {}, { rules: [() => 'sharing'] }, 'rule:sharing'],
  ['an extra rule that throws keeps the files', {}, { rules: [() => { throw new Error('x'); }] }, 'rule:rule-failed'],
  ['an extra rule that agrees', {}, { rules: [() => ''] }, ''],
];

for (const [what, g, e, why] of CASES) {
  test('tidy rule: ' + what, () => {
    const r = tidy.tidyCheck(game(g), env(e));
    if (why) assert.deepStrictEqual(r, { ok: false, why }, what);
    else assert.deepStrictEqual(r, { ok: true }, what);
  });
}

test('tidy rule: a bad or missing game never passes', () => {
  assert.equal(tidy.tidyCheck(null, env()).ok, false);
  assert.equal(tidy.tidyCheck({}, env()).ok, false);
  assert.equal(tidy.tidyCheck(game(), {}).ok, false, 'no env: no platform proof on Linux, no update answer');
});

test('extra rules added with addRule apply to every check', () => {
  const g = game();
  const e = env(); delete e.rules;
  assert.equal(tidy.tidyCheck(g, e).ok, true);
  tidy.addRule((x) => (x.name === 'Game v1 -ARMGDDN' ? 'shared-on-lan' : ''));
  assert.deepStrictEqual(tidy.tidyCheck(g, e), { ok: false, why: 'rule:shared-on-lan' });
});

test('same title: versions, underscores and patches match; other games do not', () => {
  assert.ok(tidy.sameTitle('Game v1 -ARMGDDN', 'Game v20 -ARMGDDN'));
  assert.ok(tidy.sameTitle('Hollow Knight Silksong v1 -ARMGDDN', 'Hollow_Knight_Silksong_v1-2_Update_Patch'));
  assert.ok(!tidy.sameTitle('Hollow Knight v1 -ARMGDDN', 'Hades v1 -ARMGDDN'));
  assert.ok(!tidy.sameTitle('', 'Hades'));
});

test('settings: off by default, a known mode only, a sane free-space number', () => {
  const s = {};
  tidy.normalize(s);
  assert.deepStrictEqual(s, { autoTidy: 'off', autoTidyMinFreeGB: 50 });
  const t = { autoTidy: 'everything', autoTidyMinFreeGB: -4 };
  tidy.normalize(t);
  assert.deepStrictEqual(t, { autoTidy: 'off', autoTidyMinFreeGB: 50 });
  const u = { autoTidy: 'lowspace', autoTidyMinFreeGB: '100' };
  tidy.normalize(u);
  assert.deepStrictEqual(u, { autoTidy: 'lowspace', autoTidyMinFreeGB: 100 });
});

const item = (name, lastPlayed, bytes, dir = '/d/A') => ({ g: { name, key: name, lastPlayed }, files: [{ path: dir + '/' + name + '.7z', size: bytes }], bytes, ok: true });
test('plan, after playing: every eligible game, oldest played first; ineligible ones never', () => {
  const items = [item('b', 20, 5), item('a', 10, 5), { ...item('c', 5, 5), ok: false }, item('d', 1, 0)];
  assert.deepStrictEqual(tidy.plan(items, { mode: 'played' }).map((i) => i.g.name), ['a', 'b']);
  assert.deepStrictEqual(tidy.plan(items, { mode: 'off' }), []);
});

test('plan, low space: only drives under the minimum, oldest played first, stopping once there is room', () => {
  const GB = 1024 ** 3;
  const drives = { '/d/A': { key: 'A', probe: '/d/A' }, '/d/B': { key: 'B', probe: '/d/B' } };
  const free = { '/d/A': 30 * GB, '/d/B': 80 * GB };
  const items = [item('new', 300, 15 * GB), item('old', 100, 15 * GB), item('mid', 200, 15 * GB), item('onB', 1, 40 * GB, '/d/B')];
  const out = tidy.plan(items, { mode: 'lowspace', minFreeBytes: 50 * GB, driveOf: (d) => drives[d], freeOf: (p) => free[p] });
  assert.deepStrictEqual(out.map((i) => i.g.name), ['old', 'mid'], '30 + 15 + 15 = 60 GB >= 50: "new" stays; drive B has room');
  assert.deepStrictEqual(tidy.plan(items, { mode: 'lowspace', minFreeBytes: 50 * GB, driveOf: (d) => drives[d], freeOf: () => -1 }), [], 'free space unknown: nothing');
});

// End to end with real files in a temp folder: what goes, what stays, what is recorded and announced.
function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agtidy-'));
  const mk = (name) => {
    const dir = path.join(root, name);
    fs.mkdirSync(path.join(dir, 'Game'), { recursive: true });
    fs.writeFileSync(path.join(dir, name + '.7z.001'), 'x'.repeat(100));
    fs.writeFileSync(path.join(dir, name + '.7z.002'), 'x'.repeat(50));
    fs.writeFileSync(path.join(dir, 'Game', 'data.001'), 'game data');
    fs.writeFileSync(path.join(dir, 'crashfix.bat'), 'x');
    return { dir, h: { id: name, status: 'completed', name, itemKey: name, folder: dir, downloadDir: dir } };
  };
  const a = mk('Alpha v1 -ARMGDDN'), b = mk('Beta v1 -ARMGDDN'), c = mk('Gamma v1 -ARMGDDN');
  const g = (x, over) => ({ key: x.h.name, name: x.h.name, entry: x.h, uninstallName: x.h.name.split(' ')[0], lastPlayed: NOW - 72 * HOUR, keep: false, location: 'C:\\Games\\' + x.h.name, rawLaunchers: [], exe: '', ...over });
  const games = [g(a), g(b, { keep: true }), g(c, { lastPlayed: 0 })];
  const tidied = [];
  const source = { games: async () => games, runs: () => ({}), noteTidied: (items) => tidied.push(...items) };
  const history = [a.h, b.h, c.h];
  return { root, a, b, c, source, tidied, history };
}

test('a run deletes only the eligible game\'s top-level archives, records it, and announces it', async () => {
  const t = setup();
  const sent = [];
  tidy.state.lastRun = 0;
  const r = await tidy.run('test', { settings: { autoTidy: 'played', downloadPath: t.root }, now: NOW, busy: false, updates: [], source: t.source, send: (n) => sent.push(n),
    env: { platform: 'win32', roots: [t.root], downloadPath: t.root, active: [], checking: new Set(), extracting: new Set(), playing: '', downloadedNames: [], history: t.history } });
  assert.equal(r.ok, true);
  assert.deepStrictEqual(r.done.map((d) => [d.name, d.bytes, d.files]), [['Alpha v1 -ARMGDDN', 150, 2]]);
  assert.ok(!fs.existsSync(path.join(t.a.dir, 'Alpha v1 -ARMGDDN.7z.001')), 'archives gone');
  assert.ok(fs.existsSync(path.join(t.a.dir, 'Game', 'data.001')), 'nothing inside the game folder is touched');
  assert.ok(fs.existsSync(path.join(t.a.dir, 'crashfix.bat')));
  assert.ok(fs.existsSync(path.join(t.b.dir, 'Beta v1 -ARMGDDN.7z.001')), 'kept: Keep downloaded files');
  assert.ok(fs.existsSync(path.join(t.c.dir, 'Gamma v1 -ARMGDDN.7z.001')), 'kept: never played');
  assert.equal(t.tidied.length, 1);
  assert.equal(t.tidied[0].bytes, 150);
  assert.deepStrictEqual(sent, [{ freed: 150, names: ['Alpha v1 -ARMGDDN'] }]);
  fs.rmSync(t.root, { recursive: true, force: true });
});

test('a run does nothing when it is off, busy, too soon, or the update check did not answer', async () => {
  const t = setup();
  const base = { now: NOW, updates: [], source: t.source, send: () => { },
    env: { platform: 'win32', roots: [t.root], downloadPath: t.root, active: [], checking: new Set(), extracting: new Set(), playing: '', downloadedNames: [], history: t.history } };
  tidy.state.lastRun = 0;
  assert.equal((await tidy.run('t', { ...base, settings: { autoTidy: 'off' }, busy: false })).why, 'off');
  assert.equal((await tidy.run('t', { ...base, settings: { autoTidy: 'played' }, busy: true })).why, 'busy');
  assert.equal((await tidy.run('t', { ...base, settings: { autoTidy: 'played' }, busy: false, updates: null })).why, 'updates-unknown');
  assert.equal((await tidy.run('t', { ...base, settings: { autoTidy: 'played' }, busy: false })).why, 'too-soon', 'the last attempt was less than a minute ago');
  assert.ok(fs.existsSync(path.join(t.a.dir, 'Alpha v1 -ARMGDDN.7z.001')), 'nothing deleted');
  // The Settings preview works out the same thing and deletes nothing.
  const p = await tidy.run('preview', { ...base, settings: { autoTidy: 'played' }, busy: false, dryRun: true });
  assert.deepStrictEqual(p, { ok: true, games: 1, bytes: 150 });
  assert.ok(fs.existsSync(path.join(t.a.dir, 'Alpha v1 -ARMGDDN.7z.001')));
  fs.rmSync(t.root, { recursive: true, force: true });
});

test('a run stops before the next game when a download starts meanwhile', async () => {
  const t = setup();
  t.source.games = async () => [{ key: t.a.h.name, name: t.a.h.name, entry: t.a.h, uninstallName: 'Alpha', lastPlayed: NOW - 72 * HOUR, location: '', rawLaunchers: [] }];
  tidy.state.lastRun = 0;
  const env = { platform: 'win32', roots: [t.root], downloadPath: t.root, active: [], checking: new Set(), extracting: new Set(), playing: '', downloadedNames: [], history: t.history };
  // The plan is made with nothing running (the first two reads); the check right before deleting sees a newer Alpha downloading.
  let calls = 0;
  const r = await tidy.run('t', { settings: { autoTidy: 'played' }, now: NOW, busy: false, updates: [], source: t.source, send: () => { },
    get env() { calls++; return calls > 2 ? { ...env, active: [{ id: 'n', status: 'paused', name: 'Alpha v2 -ARMGDDN' }] } : env; } });
  assert.deepStrictEqual(r.done, []);
  assert.ok(fs.existsSync(path.join(t.a.dir, 'Alpha v1 -ARMGDDN.7z.001')));
  fs.rmSync(t.root, { recursive: true, force: true });
});

test('deleteFiles skips links and non-archives even when asked', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agtidy-'));
  fs.writeFileSync(path.join(root, 'real.7z'), 'abc');
  fs.writeFileSync(path.join(root, 'notes.txt'), 'abc');
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'agtidy-out-'));
  fs.writeFileSync(path.join(outside, 'keep.7z'), 'abc');
  fs.symlinkSync(path.join(outside, 'keep.7z'), path.join(root, 'link.7z'));
  const r = await tidy.deleteFiles(['real.7z', 'notes.txt', 'link.7z'].map((n) => ({ path: path.join(root, n) })), [path.dirname(root)]);
  assert.equal(r.files, 1);
  assert.ok(fs.existsSync(path.join(outside, 'keep.7z')) && fs.existsSync(path.join(root, 'link.7z')) && fs.existsSync(path.join(root, 'notes.txt')));
  fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(outside, { recursive: true, force: true });
});

test('the update check remembers its answer for 12 hours, and an unknown answer stays unknown', async () => {
  tidy.updatesSeen.at = 0; tidy.updatesSeen.list = null;
  tidy.setUpdateChecker(async () => ({ ok: false }));
  assert.equal(await tidy.knownUpdates(NOW), null);
  tidy.setUpdateChecker(async () => { tidy.noteUpdates([{ name: 'X' }], NOW); return { ok: true }; });
  assert.deepStrictEqual(await tidy.knownUpdates(NOW), [{ name: 'X' }]);
  tidy.setUpdateChecker(async () => { throw new Error('should not be asked'); });
  assert.deepStrictEqual(await tidy.knownUpdates(NOW + 11 * HOUR), [{ name: 'X' }]);
  assert.equal(await tidy.knownUpdates(NOW + 13 * HOUR), null, 'stale and the check failed');
  tidy.setUpdateChecker(null);
});

test('the play watch runs for Tidy up even with "While a game is running" off, and reports how long the game ran', () => {
  const wp = require('../main/whilePlaying');
  const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'whilePlaying.js'), 'utf8');
  assert.match(src, /if \(mode\(\) === 'off' && !wanted\) return false;/);
  assert.equal(typeof wp.setWatchWanted, 'function');
  assert.equal(typeof wp.onGameEnded, 'function');
  assert.equal(wp.activeWindow({ whilePlaying: 'off' }), null, 'with the setting off nothing is paused or slowed');
});

test('wiring: settings saved, IPC registered, page bits present, words translated', () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const ipcSettings = read('main/ipcSettings.js');
  assert.ok(ipcSettings.includes("'autoTidy'") && ipcSettings.includes("'autoTidyMinFreeGB'"));
  assert.ok(read('main/settings.js').includes("require('./autoTidy').normalize(ctx.settings)"));
  assert.ok(read('main/ipcHelp.js').includes("require('./autoTidy').noteUpdates(updates)"));
  assert.ok(read('main/setupLaunch.js').includes('entry.setupOpenedAt = Date.now()'));
  const main = read('main.js');
  assert.ok(main.includes("require('./main/autoTidy').register()") && main.includes("require('./main/autoTidy').start()"));
  const pre = read('preload-native.js');
  assert.ok(pre.includes("call('auto-tidy-preview')") && pre.includes("listen('native:autoTidy')"));
  const app = read('renderer/native/app.mjs');
  for (const s of ['<${AutoTidyRow}', "'keep-files'", "tr('Tidied up')", 'tidyNotice(n)']) assert.ok(app.includes(s), s);
  const mg = read('main/myGames.js');
  assert.ok(mg.includes("action === 'keep-files' || action === 'unkeep-files'"));
  for (const lang of ['fr', 'es', 'pt-BR', 'de', 'ru']) {
    const d = JSON.parse(read('renderer/native/i18n/' + lang + '.json'));
    for (const k of ['Tidy up automatically', 'Keep downloaded files', 'Tidied up', 'Freed {size}: {names}', 'Only when the drive is low on space']) assert.ok(d[k], lang + ': ' + k);
  }
});

test('My Games keeps the Keep, play-time and Tidied up lists in its own file', () => {
  const mg = require('../main/myGames');
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'agmg-'));
  mg.setKeep(ud, 'A', true);
  assert.ok(mg.loadKeep(ud).A);
  mg.setKeep(ud, 'A', false);
  assert.deepStrictEqual(mg.loadKeep(ud), {});
  mg.noteRun(ud, 'A', 5000); mg.noteRun(ud, 'A', 3000);
  assert.equal(mg.loadRuns(ud).A, 5000, 'the longest run is kept');
  mg.noteTidied(ud, [{ key: 'A', name: 'A v1', bytes: 10, files: 2, at: 1 }]);
  mg.noteTidied(ud, [{ key: 'B', name: 'B v1', bytes: 20, files: 1, at: 2 }]);
  assert.deepStrictEqual(mg.loadTidied(ud).map((t) => t.name), ['B v1', 'A v1'], 'newest first');
  for (let i = 0; i < mg.TIDIED_MAX + 5; i++) mg.noteTidied(ud, [{ name: 'x' + i, bytes: 1 }]);
  assert.equal(mg.loadTidied(ud).length, mg.TIDIED_MAX);
  // listGames carries the Keep mark.
  const [g] = mg.listGames([{ status: 'completed', name: 'A v1', itemKey: 'A' }], {}, { keep: { A: 1 } });
  assert.equal(g.keep, true);
  fs.rmSync(ud, { recursive: true, force: true });
});
