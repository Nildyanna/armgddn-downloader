'use strict';
const test = require('node:test');
const assert = require('node:assert');

test('How the App works sits second in the Wiki, once', async () => {
  const { withHowItWorks, HOW_ID } = await import('../renderer/native/howItWorks.mjs');
  const out = withHowItWorks([{ id: 'a' }, { id: HOW_ID }, { id: 'b' }]);
  assert.deepStrictEqual(out.map((s) => s.id), ['a', HOW_ID, 'b']);
  assert.deepStrictEqual(withHowItWorks([]).map((s) => s.id), [HOW_ID]);
  assert.deepStrictEqual(withHowItWorks(null).map((s) => s.id), [HOW_ID]);
});

test('How the App works has every App language, no placeholder, and the approved VPN answer', async () => {
  const { howItWorks, HOW_LANGS } = await import('../renderer/native/howItWorks.mjs');
  const { LANGUAGES } = await import('../renderer/native/i18n.mjs');
  for (const l of LANGUAGES.map((x) => x[0]).filter((c) => c !== 'auto')) assert.ok(HOW_LANGS.includes(l), 'missing ' + l);
  for (const l of HOW_LANGS) { const h = howItWorks(l).html; assert.ok(!/__/.test(h)); assert.strictEqual((h.match(/<h3>/g) || []).length, 4); }
  assert.match(howItWorks('en').html, /No\. The App works without one\./);
  assert.strictEqual(howItWorks('xx').title, 'How the App works');
});
