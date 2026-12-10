// My Games (George, Dec 10 2026): a game whose download folder is gone but that Windows still lists as installed (or that has a working
// shortcut) is not "Files removed or moved": the card says it is installed and does not push "Find it".
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');

test('installed games with deleted downloads are labelled installed', () => {
  assert.match(src, /const inst = g\.gone && \(\(g\.launchers \|\| \[\]\)\.length > 0 \|\| !!g\.uninstallName\)/);
  assert.match(src, /inst \? tr\('Installed · the downloaded files were deleted'\) : 'Files removed or moved'/);
});

test('Find it only for games that are not installed', () => {
  assert.match(src, /\$\{g\.gone && !inst \? html`<button class="dbtn primary" title="Moved the game/);
  assert.match(src, /'mg-card' \+ \(g\.gone && !inst \? ' gone' : ''\)/);
});

test('the new label is translated', () => {
  const extra = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'i18n', 'src', 'extra.json'), 'utf8'));
  assert.deepStrictEqual(Object.keys(extra['Installed · the downloaded files were deleted']).sort(), ['de', 'es', 'fr', 'pt-BR', 'ru']);
});
