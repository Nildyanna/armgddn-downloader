const { test } = require('node:test');
const assert = require('node:assert');
const { suppressHiddenClassicPrompt: s } = require('../main/dialogs');

test('the hidden classic window never shows its own update prompt in native mode (DMP 2026-12-09)', () => {
  const base = { nativeMode: true, fromClassic: true, classicVisible: false, title: 'Update Available' };
  assert.strictEqual(s(base), true);
  assert.strictEqual(s({ ...base, title: 'update available ' }), true);
  assert.strictEqual(s({ ...base, classicVisible: true }), false);      // someone opened the classic window: it may ask
  assert.strictEqual(s({ ...base, nativeMode: false }), false);         // classic-only mode keeps its prompt
  assert.strictEqual(s({ ...base, fromClassic: false }), false);        // other windows are not touched
  assert.strictEqual(s({ ...base, title: 'Update Error' }), false);     // only the offer itself
});
