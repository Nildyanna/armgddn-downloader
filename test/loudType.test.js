'use strict';
// Loud Type (Dec 25 2026): the owner-only entry in the theme menu, and the rules that need no window.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const N = path.join(__dirname, '..', 'renderer', 'native');
const THEMES = { ...require('../renderer/native/themes.json'), ...require('../renderer/native/themes-custom.json') };
const text = () => import(path.join(N, 'loudText.mjs'));
const modes = () => import(path.join(N, 'themeMode.mjs'));
const w = (s) => s.length * 80;   // every letter as wide as an ordinary capital

test('only the owner is offered the look, last in the menu, in dark and in light mode', async () => {
  const m = await modes();
  for (const mode of ['dark', 'light']) {
    assert.ok(!m.themesForMode(THEMES, mode).some(([k]) => k === 'loud-type'), mode);
    assert.strictEqual(m.themesForMode(THEMES, mode, true).pop()[0], 'loud-type', mode);
  }
});

test('the look can be chosen for either side and is still there after a restart; the other side keeps its theme', async () => {
  const m = await modes();
  const c = m.withTheme({ mode: 'light', dark: 'harbor', light: 'light' }, THEMES, 'loud-type', 'light');
  assert.deepStrictEqual(c, { mode: 'light', dark: 'harbor', light: 'loud-type' });
  const saved = { 'native.themeMode': c.mode, 'native.theme.dark': c.dark, 'native.theme.light': c.light };
  assert.deepStrictEqual(m.loadChoice(THEMES, (k) => saved[k]), c);
  assert.strictEqual(m.loadChoice(THEMES, (k) => ({ 'native.themeMode': 'light', 'native.theme.light': 'harbor' })[k]).light, 'light', 'an ordinary dark theme still does not fit the light side');
});

test('names: one line when it fits, more when it must, never a stray dash, never more lines than allowed', async () => {
  const { splitWords } = await text();
  assert.deepStrictEqual(splitWords('Hades', 1200, 60, 3, w), ['HADES']);
  const long = splitWords('The Lord of the Rings - Return to Moria and Back Again With Friends', 700, 60, 3, w);
  assert.ok(long.length > 1 && long.length <= 3);
  for (const l of long) assert.ok(!/^[-–:|]\s|\s[-–|]$/.test(l), l);
  const cut = splitWords('A'.repeat(300), 400, 60, 3, w);
  assert.strictEqual(cut.length, 1); assert.ok(cut[0].endsWith('…'));
  assert.deepStrictEqual(splitWords('', 400, 60, 3, w), ['']);
  for (const width of [1, 40, 300]) assert.ok(splitWords('Some Long Name Here', width, 60, 3, w).length <= 3);
});

test('a game opens its page; a patch, a category, a file or a 3D folder does not', async () => {
  const { loudHasPage, loudColour } = await text();
  const dir = (name) => ({ name, isDir: true, size: 5e9 });
  assert.ok(loudHasPage('PC Games', 'PC1', dir('Hades v123 -ARMGDDN')));
  assert.ok(!loudHasPage('Testing', '', dir('PCVR')));
  assert.ok(!loudHasPage('Music', '', dir('Album v2')));
  assert.ok(!loudHasPage('PC Games', 'PC1', { name: 'x v1 -ARMGDDN.7z.001', isDir: false }));
  assert.ok(!loudHasPage('PC Games', '', null));
  assert.strictEqual(loudColour('library', 'Music', false), 'music');
  assert.strictEqual(loudColour('library', 'Music', true), 'pc');
  assert.strictEqual(loudColour('settings', 'Music', false), 'pc');
});

test('the font is shipped with the app, with its licence noted, and the look\'s styles load last', () => {
  const css = fs.readFileSync(path.join(N, 'loudType.css'), 'utf8');
  assert.match(css, /font-family: 'Anybody'.*font-display: swap/);
  assert.ok(fs.statSync(path.join(N, 'fonts', 'Anybody-variable.woff2')).size > 20000);
  assert.match(fs.readFileSync(path.join(N, 'fonts', 'LICENSES.txt'), 'utf8'), /Anybody/);
  for (const f of ['index.html', '../../tools/preview/preview.html']) { const h = fs.readFileSync(path.join(N, f), 'utf8'); assert.ok(h.indexOf('loudType.css') > h.indexOf('motion.css'), f); }
});

test('a member who is not the owner is put back on the normal theme, but a failed answer changes nothing', () => {
  const app = fs.readFileSync(path.join(N, 'app.mjs'), 'utf8');
  assert.match(app, /setNotOwner\(!!a && \(\(a\.ok && !\(a\.data && a\.data\.role === 'owner'\)\) \|\| \(!a\.ok && !!a\.error && a\.error\.status === 403\)\)\)/);
  assert.match(app, /if \(notOwner && THEMES\[themeChoice\] && THEMES\[themeChoice\]\.owner\) chooseTheme/);
});
