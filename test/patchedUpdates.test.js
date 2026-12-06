'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { dropPatched, patchFrom } = require('../main/patchedUpdates');

const upd = { name: 'Bodycam v16396650 -ARMGDDN', latestFolder: 'Bodycam v26975234 -ARMGDDN', current: '16396650', latest: '26975234' };

test('a finished patch download from the installed build to the newest build counts as updated', () => {
  assert.deepStrictEqual(dropPatched([upd], [upd.name, 'Bodycam v16396650-26975234_Update_Patch']), []);
});

test('a patch for another build, another game, or no patch keeps Update available', () => {
  assert.strictEqual(dropPatched([upd], [upd.name, 'Bodycam v16396650-20000000_Update_Patch']).length, 1);   // a newer version came out since
  assert.strictEqual(dropPatched([upd], [upd.name, 'Other Game v16396650-26975234_Update_Patch']).length, 1);
  assert.strictEqual(dropPatched([upd], [upd.name]).length, 1);
});

test('hand-made dotted patch names work too', () => {
  const u = { name: 'Some Game v1.0 -ARMGDDN', latestFolder: 'Some Game v1.5 -ARMGDDN' };
  assert.deepStrictEqual(patchFrom('Some Game 1.0-1.5 Update Patch'), { title: 'some game', from: '1.0', to: '1.5' });
  assert.deepStrictEqual(dropPatched([u], ['Some Game 1.0-1.5 Update Patch']), []);
});
