'use strict';
// "VR mods & ports" button on the PCVR list (Dec 25 2026: a member could not find them; they were only a line in the category menu).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const app = fs.readFileSync(path.join(__dirname, '..', 'renderer/native/app.mjs'), 'utf8');
const game = (name, ...categories) => ({ name, isDir: true, coverArt: { categories } });

test('the button counts the marked games, on the PCVR list only', async () => {
  const F = await import('../renderer/native/format.mjs');
  const counts = F.categoryCounts([game('Portal 2 VR', 'Action', 'VR Mods'), game('Moss', 'Action'), game('DOOM VR', 'VR Mods')], 'PCVR Games');
  assert.equal(F.vrModCount(counts, 'PCVR Games'), 2);
  assert.equal(F.vrModCount(counts, 'PC Games'), 0);
  assert.equal(F.vrModCount([], 'PCVR Games'), 0);
  assert.match(app, /vrModsHere \? html`<button[^`]*aria-pressed/);
  assert.match(app, /setCategory\(catNow === VR_MODS \? '' : VR_MODS\)/, 'a second click shows everything again');
});

test('a chosen category does not empty the folders inside a title', async () => {
  const F = await import('../renderer/native/format.mjs');
  const list = [game('REAL VR Mod By Luke Ross', 'VR Mods'), game('Moss', 'Action')];
  const inside = [{ name: 'v26.3.0', isDir: true }, { name: 'README.pdf', isDir: false }];
  const see = (items) => F.filterByCategory(items, F.categoryInUse(F.categoryCounts(items, 'PCVR Games'), 'VR Mods'), 'PCVR Games').map((i) => i.name);
  assert.deepEqual(see(list), ['REAL VR Mod By Luke Ross']);
  assert.deepEqual(see(inside), ['v26.3.0', 'README.pdf']);
  assert.match(app, /filterByCategory\(items \|\| \[\], catNow, remote\)/);
});
