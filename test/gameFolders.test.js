'use strict';
// Separate download folders for PC and PCVR games, and the PC / PCVR label (Dec 25 2026).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { gameKind, folderForGame, downloadRoots } = require('../main/gameFolders');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('what counts as a PC game, a PCVR game, or neither', () => {
  for (const [p, r, want] of [['PC2/Hades v1 -ARMGDDN', 'PC Games', 'pc'], ['PCVR1/Beat Saber', 'PCVR Games', 'pcvr'], ['PCVR1/Beat Saber', '', 'pcvr'], ['PC1/Hades', '', 'pc'],
    ['PC/Hades', 'Testing', 'pc'], ['PCVR/Beat Saber', 'Testing', 'pcvr'], ['Hades', 'PC-3', 'pc'], ['x', 'PCVR-2', 'pcvr'], ['__batch__/abc', 'PCVR Games', 'pcvr'],
    ['PC/Some Artist', 'Music', ''], ['Photoshop v25', 'Pirated PC Apps', ''], ['Marvel/X-Men', 'Comics', ''], ['PC', '', ''], ['', '', ''], [undefined, undefined, '']]) assert.strictEqual(gameKind(p, r), want, `${p} in ${r}`);
});

test('each kind goes to its own folder; none chosen or a missing one means the download folder', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gf-'));
  const s = { downloadPath: path.join(d, 'all'), pcFolder: path.join(d, 'pc'), pcvrFolder: path.join(d, 'gone') };
  fs.mkdirSync(s.downloadPath); fs.mkdirSync(s.pcFolder);
  assert.deepStrictEqual(folderForGame(s, 'pc'), { dir: s.pcFolder, missing: '' });
  assert.deepStrictEqual(folderForGame(s, 'pcvr'), { dir: s.downloadPath, missing: s.pcvrFolder });
  assert.deepStrictEqual(folderForGame(s, ''), { dir: s.downloadPath, missing: '' });
  assert.deepStrictEqual(folderForGame({ downloadPath: s.downloadPath, pcFolder: 'relative' }, 'pc').dir, s.downloadPath);
  assert.deepStrictEqual(downloadRoots(s), [s.downloadPath, s.pcFolder, s.pcvrFolder]);
  assert.deepStrictEqual(downloadRoots({ downloadPath: d, pcFolder: d, pcvrFolder: '' }), [d], 'no repeats');
  fs.rmSync(d, { recursive: true, force: true });
});

test('My Games finds, frees and removes in every chosen folder', () => {
  const { findArchives, listGames } = require('../main/myGames');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gf-'));
  const all = path.join(d, 'all'), vr = path.join(d, 'vr'), ex = path.join(d, 'extract');
  for (const x of [path.join(all, 'Game'), path.join(vr, 'Game'), path.join(ex, 'Game')]) fs.mkdirSync(x, { recursive: true });
  fs.writeFileSync(path.join(vr, 'Game', 'Game.7z.001'), 'x');
  const h = { name: 'Game', status: 'completed', folder: path.join(ex, 'Game'), remotePath: 'PCVR1/Game' };
  assert.strictEqual(findArchives(h, all).length, 0);
  assert.strictEqual(findArchives(h, [all, vr]).length, 1);
  assert.strictEqual(listGames([h])[0].kind, 'pcvr');
  fs.rmSync(d, { recursive: true, force: true });
  assert.ok(!/\[ctx\.settings\.downloadPath, ctx\.settings\.extractFolder\]/.test(read('main/myGames.js')), 'no list of folders leaves the new ones out');
});

test('a download that was already going keeps its folder, and both settings are saved', () => {
  assert.match(read('main/restore.js'), /rememberBaseDir\(d\.name, d\.baseDir \|\| ctx\.settings\.downloadPath\)/);
  const start = read('main/ipcDownloads.js');
  assert.ok(start.indexOf('folderForGame(ctx.settings') < start.indexOf('const again = takeBaseDir(name)'), 'its own old folder wins over the new setting');
  for (const k of ['pcFolder', 'pcvrFolder']) for (const f of ['main.js', 'main/settings.js', 'main/ipcSettings.js', 'renderer/native/app.mjs']) assert.ok(read(f).includes(`'${k}'`) || read(f).includes(`${k}: ''`), `${k} in ${f}`);
});

test('the PC / PCVR label', async () => {
  const { gamePlatform, downloadPlace } = await import(path.join(ROOT, 'renderer/native/format.mjs'));
  const of = (d) => gamePlatform(downloadPlace(d));
  assert.strictEqual(of({ remotePath: 'PC1/Hades' }), 'PC');
  assert.strictEqual(of({ remotePath: 'PCVR2/Beat Saber' }), 'PCVR');
  assert.strictEqual(of({ remotePath: 'PCVR/Beat Saber', resumeRemote: 'Testing', resumePath: 'PCVR/Beat Saber' }), 'PCVR');
  assert.strictEqual(of({ remotePath: 'A/B', resumeRemote: 'Music', resumePath: 'A/B' }), '');
  assert.strictEqual(of({ remotePath: '' }), '');
  assert.strictEqual(gamePlatform({ group: 'Testing', folder: '' }), '');
});
