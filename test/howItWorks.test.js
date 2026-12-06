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
