'use strict';
// The six member features of Dec 4 2026: taskbar progress, while you play, will it run, free up space, save backups, quick search.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

test('taskbar: overall progress, yellow when everything is paused, red when one failed, nothing when idle', () => {
  const { summary, tooltip } = require('../main/taskbarProgress');
  const GB = 1073741824;
  assert.deepEqual(summary([]), { count: 0, fraction: -1, mode: 'none', speedBytes: 0 });
  const s = summary([{ status: 'downloading', totalSize: 10 * GB, downloadedSize: 5 * GB, totalSpeedBytes: 125e6 }, { status: 'in_progress', totalSize: 10 * GB, downloadedSize: 0 }, { status: 'completed', totalSize: GB, downloadedSize: GB }]);
  assert.equal(s.count, 2); assert.equal(s.fraction, 0.25); assert.equal(s.mode, 'normal');
  assert.match(tooltip(s), /^ARMGDDN App: 2 downloads · 25% · 1 Gbp\/s$/);
  assert.equal(summary([{ status: 'paused', paused: true, totalSize: 4, downloadedSize: 1 }]).mode, 'paused');
  assert.equal(summary([{ status: 'error' }]).mode, 'error');
  assert.equal(summary([{ status: 'error' }, { status: 'downloading', totalSize: 4, downloadedSize: 1 }]).mode, 'normal', 'one still running stays green');
  assert.equal(tooltip(summary([])), 'ARMGDDN App');
});

test('while you play: off by default; pause or slow when a game runs; only real game folders are watched', () => {
  const wp = require('../main/whilePlaying');
  assert.equal(wp.mode({}), 'off');
  assert.equal(wp.slowMBps({}), 5);
  wp.state.game = 'Cyberpunk 2077';
  try {
    assert.equal(wp.activeWindow({ whilePlaying: 'off' }), null);
    assert.deepEqual(wp.activeWindow({ whilePlaying: 'pause' }), { action: 'pause', limitMBps: 5, game: 'Cyberpunk 2077' });
    assert.deepEqual(wp.activeWindow({ whilePlaying: 'slow', whilePlayingMBps: 20 }), { action: 'limit', limitMBps: 20, game: 'Cyberpunk 2077' });
  } finally { wp.state.game = ''; }
  assert.equal(wp.activeWindow({ whilePlaying: 'pause' }), null, 'no game, nothing applies');
  const dirs = wp.watchDirs({ location: 'D:\\Games\\Cyberpunk 2077\\', launchers: [
    { target: 'D:\\Games\\Cyberpunk 2077\\bin\\x64\\Cyberpunk2077.exe' },
    { target: 'C:\\Program Files\\Virtual Desktop Streamer\\VirtualDesktop.Streamer.exe', args: '"E:\\VR\\Alyx\\game\\bin\\win64\\hlvr.exe" -vr' },
    { target: 'C:\\Windows\\System32\\cmd.exe' }, { target: 'E:\\x.exe' }] });
  assert.deepEqual(dirs, ['D:\\Games\\Cyberpunk 2077', 'D:\\Games\\Cyberpunk 2077\\bin\\x64', 'E:\\VR\\Alyx\\game\\bin\\win64'], 'never Windows itself');
  assert.ok(!dirs.includes('E:'), 'a drive root is never watched');
  const script = wp.watchScript(["D:\\It's Here"]);
  assert.match(script, /'D:\\It''s Here\\'/, 'single quotes are doubled for PowerShell');
  assert.match(script, /'started'/); assert.match(script, /'ended'/); assert.match(script, /'never'/);
});

test('while you play: the quiet-hours ticker pauses for it and the speed limit slows for it', () => {
  const qh = fs.readFileSync(path.join(__dirname, '..', 'main', 'quietHours.js'), 'utf8');
  assert.match(qh, /const w = \(pw && pw\.action === 'pause'\) \? pw : sw;/);
  assert.match(qh, /while you play \$\{p\.game\}/);
  const sl = fs.readFileSync(path.join(__dirname, '..', 'main', 'speedLimit.js'), 'utf8');
  assert.match(sl, /p\.action === 'limit'\) mbps = mbps > 0 \? Math\.min\(mbps, p\.limitMBps\) : p\.limitMBps/);
  const mg = fs.readFileSync(path.join(__dirname, '..', 'main', 'myGames.js'), 'utf8');
  assert.match(mg, /require\('\.\/whilePlaying'\)\.gameStarted\(/, 'Play starts the watch');
});

test('will it run: Steam requirement HTML is read, memory and free space are judged, the rest only shown', () => {
  const w = require('../main/willItRun');
  const html = '<strong>Minimum:</strong><br><ul class="bb_ul"><li>Requires a 64-bit processor and operating system<br></li><li><strong>OS:</strong> 64-bit Windows 10<br></li><li><strong>Processor:</strong> Core i7-6700 or Ryzen 5 1600<br></li><li><strong>Memory:</strong> 12 GB RAM<br></li><li><strong>Graphics:</strong> GeForce GTX 1060 6GB<br></li><li><strong>Storage:</strong> 70 GB available space</li></ul>';
  const r = w.parseRequirements(html);
  assert.equal(r.os, '64-bit Windows 10'); assert.equal(r.ram, '12 GB RAM'); assert.equal(r.ramGB, 12); assert.equal(r.diskGB, 70);
  assert.equal(r.gpu, 'GeForce GTX 1060 6GB');
  assert.equal(w.gbOf('512 MB RAM'), 0.5);
  assert.equal(w.gbOf('1 TB'), 1024);
  const rows = w.compare(r, { ramGB: 7.9, freeGB: 812, drive: 'D:', gpus: ['RTX 4070'], cpu: 'Ryzen', os: 'Windows 11 Pro' });
  assert.deepEqual(rows.map((x) => [x.what, x.ok]), [['Memory', false], ['Free space', true], ['Graphics', null], ['Processor', null], ['Windows', null]]);
  assert.equal(w.compare({ ram: '16 GB RAM', ramGB: 16 }, { ramGB: 15.9 })[0].ok, true, 'Windows reports a little less than the installed memory');
});

test('will it run: Steam is asked once a day per game, and odd answers are not shown', async () => {
  const w = require('../main/willItRun');
  let calls = 0;
  const fetchFn = async () => { calls++; return { ok: true, json: async () => ({ 777: { success: true, data: { pc_requirements: { minimum: '<strong>Memory:</strong> 8 GB RAM', recommended: '<strong>Memory:</strong> 16 GB RAM' } } } }) }; };
  const run = async () => JSON.stringify({ gpus: ['Microsoft Basic Display Adapter', 'NVIDIA GeForce RTX 3060'], os: 'Microsoft Windows 11 Home' });
  const a = await w.check('777', { fetchFn, run, downloadPath: os.tmpdir() });
  assert.equal(a.ok, true); assert.equal(a.min[0].need, '8 GB RAM'); assert.equal(a.rec[0].need, '16 GB RAM');
  await w.check('777', { fetchFn, run, downloadPath: os.tmpdir() });
  assert.equal(calls, 1);
  const none = await w.check('778', { fetchFn: async () => ({ ok: true, json: async () => ({ 778: { success: true, data: { pc_requirements: [] } } }) }), run });
  assert.equal(none.ok, false);
  assert.equal((await w.check('abc', {})).ok, false);
});

test('free up space: only the top-level archives, and only for an installed game played from the App', () => {
  const { listGames, findArchives } = require('../main/myGames');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agfree-'));
  const dl = path.join(root, 'Game v1 -ARMGDDN');
  fs.mkdirSync(path.join(dl, 'Game', 'data'), { recursive: true });
  for (const n of ['Game v1 -ARMGDDN.7z.001', 'Game v1 -ARMGDDN.7z.002', 'crashfix.bat']) fs.writeFileSync(path.join(dl, n), 'x'.repeat(10));
  fs.writeFileSync(path.join(dl, 'Game', 'data', 'inner.zip'), 'y');
  const h = { status: 'completed', name: 'Game v1 -ARMGDDN', folder: dl, downloadDir: dl, endTime: 1 };
  assert.deepEqual(findArchives(h, root).map((f) => path.basename(f.path)).sort(), ['Game v1 -ARMGDDN.7z.001', 'Game v1 -ARMGDDN.7z.002']);
  const installed = [{ name: 'Game', cmd: '"C:\\G\\unins000.exe"' }];
  const [g] = listGames([h], {}, { withSize: true, installed, played: { 'Game v1 -ARMGDDN': Date.now() }, downloadPath: root });
  assert.deepEqual(g.archives, { count: 2, bytes: 20 });
  assert.equal(g.canFree, true);
  assert.equal(listGames([h], {}, { withSize: true, installed, played: {}, downloadPath: root })[0].canFree, false, 'not played from the App yet');
  assert.equal(listGames([h], {}, { withSize: true, installed: [], played: { 'Game v1 -ARMGDDN': 1 }, downloadPath: root })[0].canFree, false, 'not installed');
  // An Extract folder elsewhere: the archives are found in the download folder of the same name.
  const ex = path.join(root, 'extract', 'Game v1 -ARMGDDN'); fs.mkdirSync(ex, { recursive: true });
  assert.equal(findArchives({ ...h, folder: ex, downloadDir: '' }, root).length, 2);
  fs.rmSync(root, { recursive: true, force: true });
});

test('save backups: the emulator save folder is found from steam_appid.txt, backed up, and restored exactly', () => {
  const sb = require('../main/saveBackup');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agsave-'));
  const game = path.join(root, 'Games', 'Game');
  fs.mkdirSync(path.join(game, 'steam_settings'), { recursive: true });
  fs.writeFileSync(path.join(game, 'steam_settings', 'steam_appid.txt'), '1091500\n');
  const appData = path.join(root, 'AppData');
  const saves = path.join(appData, 'GSE Saves', '1091500', 'remote');
  fs.mkdirSync(saves, { recursive: true });
  fs.writeFileSync(path.join(saves, 'slot1.sav'), 'v1');
  const hit = sb.findAppId([game]);
  assert.equal(hit.id, '1091500');
  const dirs = sb.saveDirs(hit, { appData });
  assert.deepEqual(dirs, [path.join(appData, 'GSE Saves', '1091500')]);
  const backups = path.join(root, 'Backups');
  const b = sb.backup(backups, 'Game: Deluxe?', dirs, { now: new Date(2026, 0, 4, 10, 0, 0) });
  assert.equal(b.ok, true); assert.equal(b.files, 1);
  assert.ok(b.dir.includes(path.join('Backups', 'Game Deluxe', '2026-01-04 10-00-00')), 'safe folder names');
  fs.writeFileSync(path.join(saves, 'slot1.sav'), 'v2'); fs.writeFileSync(path.join(saves, 'slot2.sav'), 'new');
  const r = sb.restore(backups, 'Game: Deluxe?', dirs);
  assert.equal(r.ok, true);
  assert.equal(fs.readFileSync(path.join(saves, 'slot1.sav'), 'utf8'), 'v1');
  assert.ok(!fs.existsSync(path.join(saves, 'slot2.sav')), 'the folder becomes exactly the backup');
  const list = sb.backupsOf(backups, 'Game: Deluxe?');
  assert.equal(list.length, 2); assert.equal(list[0].label, 'before restore', 'what was there is kept first');
  assert.equal(sb.saveDirs(sb.findAppId([path.join(root, 'nothing')]), { appData }).length, 0);
  fs.rmSync(root, { recursive: true, force: true });
});

test('save backups: no more than 10 kept per game', () => {
  const sb = require('../main/saveBackup');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agkeep-'));
  const src = path.join(root, 'src'); fs.mkdirSync(src); fs.writeFileSync(path.join(src, 'a'), '1');
  for (let i = 0; i < 12; i++) sb.backup(path.join(root, 'b'), 'G', [src], { now: new Date(2026, 0, 1, 0, 0, i) });
  assert.equal(sb.backupsOf(path.join(root, 'b'), 'G').length, sb.KEEP);
  fs.rmSync(root, { recursive: true, force: true });
});

test('quick search: pages and settings first, then your games, then the library; Ctrl+K opens it', async () => {
  const { quickResults } = await import('../renderer/native/quickSearch.mjs');
  const pages = [{ view: 'home', label: 'Home' }, { view: 'settings', label: 'Settings' }, { remote: 'PC Games', label: 'PC Games' }];
  const index = [{ name: 'Speed Racer v1 -ARMGDDN', _remote: 'PC Games' }, { name: 'Halo v2 -ARMGDDN', _remote: 'PC Games' }];
  const r = quickResults('speed', { pages, games: [{ name: 'Speedrunner v3' }], index });
  assert.deepEqual(r.map((x) => [x.kind, x.label]), [['setting', 'Download speed limit'], ['game', 'Speedrunner'], ['title', 'Speed Racer']]);
  assert.deepEqual(r[2].go.item, index[0]);
  assert.equal(quickResults('', { pages }).length, 3, 'empty: the pages');
  assert.equal(quickResults('pc games', { pages })[0].go.remote, 'PC Games');
  const app = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  assert.match(app, /\(e\.ctrlKey \|\| e\.metaKey\) && !e\.altKey && !e\.shiftKey && String\(e\.key\)\.toLowerCase\(\) === 'k'/);
});
