'use strict';
// Dec 7 2026 (Cryx): Clear history on the Downloads page emptied My Games while the games stayed on disk.
// Now Clear history only hides finished rows, and Find my games adds back game folders it finds on disk.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { findGameFolders, listGames } = require('../main/myGames');
const { visibleHistory, clearedHistory } = require('../main/history');

test('Clear history keeps finished games for My Games and hides them from the Downloads list', () => {
  const history = [
    { id: 'a', status: 'completed', name: 'Blade and Sorcery v24471221 -ARMGDDN', folder: '/dl/b' },
    { id: 'b', status: 'failed', name: 'Broken v1 -ARMGDDN' },
  ];
  const cleared = clearedHistory(history);
  assert.equal(cleared.length, 1, 'failed downloads go');
  assert.equal(cleared[0].hiddenInDownloads, true);
  assert.deepEqual(visibleHistory(cleared), [], 'the Finished list is empty');
  assert.deepEqual(listGames(cleared).map((g) => g.name), ['Blade and Sorcery v24471221 -ARMGDDN'], 'My Games still lists it');
  assert.equal(history[0].hiddenInDownloads, undefined, 'the old list is not changed in place');
});

test('Find my games adds ARMGDDN game folders My Games does not list, one and two levels down', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mgfind-'));
  const extract = fs.mkdtempSync(path.join(os.tmpdir(), 'mgfind-x-'));
  for (const d of ['Five Nights at Freddys - Help Wanted 2 v16711380 -ARMGDDN', 'SUPERHOT VR v20712189 -ARMGDDN', 'Some Other Folder', 'Known v1 -ARMGDDN']) fs.mkdirSync(path.join(root, d));
  fs.mkdirSync(path.join(root, 'PCVR', 'Blade and Sorcery v24471221 -ARMGDDN'), { recursive: true });
  fs.mkdirSync(path.join(extract, 'Five Nights at Freddys - Help Wanted 2 v16711380 -ARMGDDN'));   // same game extracted: listed once
  const history = [{ status: 'completed', name: 'Known v1 -ARMGDDN', folder: path.join(root, 'Known v1 -ARMGDDN') }];
  const found = findGameFolders([root, extract, root, ''], history);
  assert.deepEqual(found.map((f) => f.name).sort(), ['Blade and Sorcery v24471221 -ARMGDDN', 'Five Nights at Freddys - Help Wanted 2 v16711380 -ARMGDDN', 'SUPERHOT VR v20712189 -ARMGDDN']);
  for (const f of found) {
    assert.equal(f.status, 'completed');
    assert.equal(f.hiddenInDownloads, true, 'not shown as a new download');
    assert.equal(f.endTime, 0, 'never counted as a recent download');
    assert.ok(fs.existsSync(f.folder));
  }
  assert.deepEqual(findGameFolders([root, extract], [...history, ...found]), [], 'a second run adds nothing');
  const games = listGames([...history, ...found]);
  assert.equal(games.length, 4);
  assert.ok(games.every((g) => !g.gone));
});

test('Find my games ignores missing folders', () => {
  assert.deepEqual(findGameFolders(['/no/such/folder', null], []), []);
});
