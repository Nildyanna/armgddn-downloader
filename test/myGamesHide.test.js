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

test('a shortcut left behind by an uninstaller does not keep a game installed', () => {
  assert.equal(mg.canHide({ gone: true, installed: false, launchers: [{ path: 'left.lnk' }], uninstallName: '' }), true);
  assert.equal(mg.canHide({ gone: true, installed: true, launchers: [], uninstallName: '' }), false);
  const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'myGames.js'), 'utf8');
  assert.match(src, /g\.installed = !!un \|\| raw\.some\(\(s\) => !s\.target \|\| exists\(s\.target\)\)/);
});

test('after Uninstall the page looks again until Windows no longer lists the game', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  assert.match(src, /if \(action === 'uninstall'\) \{ say\('The uninstaller is open: follow its steps\.'\); watchUninstall\(g\); \}/);
  assert.match(src, /api\.myGames\(\{ fresh: true \}\)/);
  const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'native.css'), 'utf8');
  assert.match(css, /\.mg-cover \{[^}]*aspect-ratio: 16 \/ 9;[^}]*object-position: top;/);
});
