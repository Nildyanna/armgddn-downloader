'use strict';
// Dec 10 2026 (SirGal): a file's Read button opened the README squeezed into its own library tile. Cards use content-visibility,
// which boxes fixed-position children, so windows opened from a card are drawn on the page through Portal.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'native.css'), 'utf8');

test('Portal draws its children into a box on document.body', () => {
  const m = src.match(/function Portal\(\{ children \}\) \{[\s\S]*?\n\}/);
  assert.ok(m, 'Portal is missing');
  assert.match(m[0], /document\.body\.appendChild/);
  assert.match(m[0], /render\(children, box\.current\)/);
  assert.match(m[0], /render\(null, box\.current\)/, 'Portal must unmount what it drew');
});

test('the Read window and the password window of a card go through Portal', () => {
  assert.match(src, /const readModal = reading \? html`<\$\{Portal\}><\$\{TextFileModal\}/);
  assert.match(src, /pwOpen \? html`<\$\{Portal\}><\$\{PasswordModal\}/);
});

test('why: cards are still contained, so a window inside one would be boxed in', () => {
  assert.match(css, /\.grid > \.card \{ content-visibility: auto;/);
});
