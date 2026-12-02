'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { relocate, listGames } = require('../main/myGames');

function moved() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mgr-'));
  const old = path.join(root, 'C', 'Games', 'BRINK Traveler');
  const neu = path.join(root, 'D', 'Games', 'BRINK Traveler');
  fs.mkdirSync(path.join(neu, 'bin'), { recursive: true });
  fs.writeFileSync(path.join(neu, 'bin', 'Brink.exe'), 'x');
  fs.writeFileSync(path.join(neu, 'setup.exe'), 'x');
  return { root, old, neu, h: { status: 'completed', name: 'BRINK Traveler', itemKey: 'pc/brink', folder: old, setupBase: old, setupRel: 'setup.exe' } };
}

test('Find it: the new folder, with the setup and chosen program carried over', () => {
  const { old, neu, h } = moved();
  const m = relocate(h, neu, path.join(old, 'bin', 'Brink.exe'));
  assert.equal(m.ok, true);
  assert.equal(m.folder, neu);
  assert.equal(m.setupBase, neu);
  assert.equal(m.exe, path.join(neu, 'bin', 'Brink.exe'));
});

test('Find it: choosing the parent folder (the new drive) finds the game folder inside it', () => {
  const { neu, h } = moved();
  const m = relocate(h, path.dirname(neu), '');
  assert.equal(m.ok, true);
  assert.equal(m.folder, neu);
  assert.equal(m.exe, '');
});

test('Find it: an empty or missing folder is refused, and a program outside the old folder is not kept', () => {
  const { root, h } = moved();
  const empty = path.join(root, 'empty'); fs.mkdirSync(empty);
  assert.match(relocate(h, empty, '').error, /empty/);
  assert.match(relocate(h, path.join(root, 'nope'), '').error, /does not exist/);
  const m = relocate(h, path.join(root, 'D', 'Games', 'BRINK Traveler'), '/elsewhere/other.exe');
  assert.equal(m.exe, '');
});

test('Find it: after the history is updated the card is no longer gone', () => {
  const { neu, h } = moved();
  const m = relocate(h, neu, '');
  const games = listGames([{ ...h, folder: m.folder, setupBase: m.setupBase }], {});
  assert.equal(games[0].gone, false);
  assert.equal(games[0].setup, true);
});
