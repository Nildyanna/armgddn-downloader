// Remove from list + cover art on My Games (George, Dec 11 2026).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const mg = require('../main/myGames');

test('only gone, not installed games can be hidden', () => {
  assert.equal(mg.canHide({ gone: true, launchers: [], uninstallName: '' }), true);
  assert.equal(mg.canHide({ gone: true, launchers: [{ path: 'x.lnk' }], uninstallName: '' }), false);
  assert.equal(mg.canHide({ gone: true, launchers: [], uninstallName: 'Game' }), false);
  assert.equal(mg.canHide({ gone: false, launchers: [], uninstallName: '' }), false);
});

test('hidden games leave the list and come back when found or installed again', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-hide-'));
  mg.hideGame(dir, 'a', 1);
  const hidden = mg.loadHidden(dir);
  assert.deepStrictEqual(Object.keys(hidden), ['a']);
  const gone = { key: 'a', gone: true, launchers: [], uninstallName: '' };
  assert.deepStrictEqual(mg.withoutHidden([gone, { key: 'b', gone: true, launchers: [] }], hidden).map((g) => g.key), ['b']);
  assert.equal(mg.withoutHidden([{ ...gone, gone: false }], hidden).length, 1);
  assert.equal(mg.withoutHidden([{ ...gone, uninstallName: 'A' }], hidden).length, 1);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the page offers Remove from list and shows covers', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  assert.match(src, /g\.gone && !inst \? html`<button class="dbtn" title=\$\{tr\('Takes this game off My Games/);
  assert.match(src, /api\.coverForTitle\(g\.name, \/\^PCVR\\\/\/i\.test\(g\.remotePath/);
  assert.match(src, /<img class="mg-cover"/);
});
