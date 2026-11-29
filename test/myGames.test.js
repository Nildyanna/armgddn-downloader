'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { listGames, removable } = require('../main/myGames');

test('My Games: one entry per game (newest download), README and crashfix found, gone folders marked', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-'));
  const a = path.join(root, 'Game A'); fs.mkdirSync(path.join(a, 'bin'), { recursive: true });
  fs.writeFileSync(path.join(a, 'README.txt'), 'x'); fs.writeFileSync(path.join(a, 'bin', 'crashfix.bat'), 'x'); fs.writeFileSync(path.join(a, 'bin', 'game.exe'), 'x');
  const history = [
    { status: 'completed', name: 'Game A', itemKey: 'pc/a', folder: a, endTime: 2 },
    { status: 'completed', name: 'Game A', itemKey: 'pc/a', folder: '/old', endTime: 1 },
    { status: 'failed', name: 'Game B', itemKey: 'pc/b' },
    { status: 'completed', name: 'Game C', itemKey: 'pc/c', folder: path.join(root, 'nope') },
  ];
  const games = listGames(history, { 'pc/a': path.join(a, 'bin', 'game.exe') }, { withSize: true });
  assert.deepEqual(games.map((g) => g.name), ['Game A', 'Game C']);
  assert.ok(games[0].readme.endsWith('README.txt'));
  assert.ok(games[0].crashfix.endsWith('crashfix.bat'));
  assert.equal(games[0].exeName, 'game.exe');
  assert.equal(games[0].size, 3);
  assert.equal(games[1].gone, true);
});

test('Remove files only works inside the download or extract folder', () => {
  assert.equal(removable('/dl/Game A', ['/dl']), true);
  assert.equal(removable('/dl', ['/dl']), false, 'never the download folder itself');
  assert.equal(removable('/home/me', ['/dl']), false);
  assert.equal(removable('/dl/../etc', ['/dl']), false);
  assert.equal(removable('/x/Game', ['', null, '/x']), true);
});
