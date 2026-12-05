// 7.14.0 (Dec 5 2026): "Extract automatically" is turned on for everyone once, then the member's own choice is kept (like Check files in 5.15.0).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

test('auto-extract is switched on once, guarded by its own flag', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'settings.js'), 'utf8');
  assert.match(src, /if \(!ctx\.settings\.autoExtractDefaultedOn\) \{ ctx\.settings\.autoExtract7z = true; ctx\.settings\.autoExtractDefaultedOn = true; \}/);
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  assert.match(main, /autoExtractDefaultedOn: false,/);
});

test('the help box game field has its own class so it stays visible in Harbor', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'native.css'), 'utf8');
  assert.match(app, /class="search at-game" aria-label="Which game"/);
  assert.match(css, /html \.asktulip input\.search\.at-game \{ background: var\(--hb-raise, var\(--surface\)\); border: 1px solid/);
});
