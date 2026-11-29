'use strict';
// Every theme uses the Harbor layout and keeps its own look (George 2026-11-29: "redo all of the other themes keeping their same look but
// applied to the harbor template"). Checked in the preview: all 25 themes, contrast check clean on Settings and Downloads.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const N = path.join(__dirname, '..', 'renderer', 'native');
const read = (f) => fs.readFileSync(path.join(N, f), 'utf8');

test('the Harbor layout is switched on for every theme', () => {
  const app = read('app.mjs');
  assert.match(app, /const harborLayout = true;/);
  assert.doesNotMatch(app, /themeChoice === 'harbor'/);
  assert.match(app, /documentElement\.classList\.add\('hb'\)/);
});

test('layout rules are written for html.hb; only Harbor\'s own colours, font and flat banner stay Harbor-only', () => {
  const css = read('themes-custom.css');
  const harborOnly = css.split('\n').filter((l) => l.includes('html[data-theme="harbor"]') && !l.trim().startsWith('html[data-theme="harbor"]. '));
  for (const l of harborOnly) assert.match(l, /^html\[data-theme="harbor"\] (\{|body \{|\.banner)/, l);
  assert.ok(css.split('html.hb').length > 120);
});

test('each theme\'s own rules load after the Harbor layout, so they win', () => {
  for (const f of ['index.html', '../../tools/preview/preview.html']) {
    const s = read(f);
    assert.ok(s.indexOf('themes-custom.css') < s.indexOf('href="themes.css"'), f);
  }
});
