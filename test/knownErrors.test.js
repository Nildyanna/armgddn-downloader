'use strict';
// Known errors in the App (George, Dec 16 2026: "the app should know enough from tulip's knowledge to give a real reason for failure instead
// of guessing"): renderer/native/knownErrors.mjs, the setup exit code (main/setupLaunch.js) and where the card uses them (app.mjs).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const APP = fs.readFileSync(path.join(root, 'renderer', 'native', 'app.mjs'), 'utf8');

test('the built-in list names the errors members actually hit', async () => {
  const { BUILT_IN, matchKnownError } = await import('../renderer/native/knownErrors.mjs');
  const key = (t) => (matchKnownError(t, BUILT_IN) || {}).key || null;
  // Jaltamos, Blade & Sorcery, Dec 16 2026: Tulip knew it from his screenshot, the App only had general tips.
  assert.strictEqual(key('Unarc.dll returned an error code: -1'), 'unarc');
  assert.strictEqual(key('ISDone.dll An error occurred when unpacking!'), 'unarc');
  assert.strictEqual(key('archive header is corrupt'), 'unarc');
  assert.strictEqual(key("Data.bin isn't archive"), 'data-bin');
  assert.strictEqual(key('the game wont start 0xc000007b'), '0xc000007b');
  assert.strictEqual(key('MSVCP140.dll is missing'), 'vc-dll');
  assert.strictEqual(key('I get -2005270523 in the output'), 'gpu-removed');
  // ordinary words are not errors
  assert.strictEqual(key('it just closes'), null);
  assert.strictEqual(key('no'), null);
  assert.strictEqual(key(''), null);
  for (const e of BUILT_IN) assert.ok(e.key && e.pattern && e.answer, e.key);
  const extract = BUILT_IN.filter((e) => e.action === 'extract-again').map((e) => e.key).sort();
  assert.deepStrictEqual(extract, ['data-bin', 'unarc']);
});

test('the site list is used when it has entries, the built-in copy otherwise, and a broken pattern is skipped', async () => {
  const { BUILT_IN, knownErrorList, matchKnownError } = await import('../renderer/native/knownErrors.mjs');
  const site = { errors: [{ key: 'bad', pattern: '(oops', answer: 'x' }, { key: 'new', pattern: 'brand new error', flags: 'i', answer: 'New fix.' }] };
  assert.strictEqual(knownErrorList(site), site.errors);
  assert.strictEqual(knownErrorList({ errors: [] }), BUILT_IN);
  assert.strictEqual(knownErrorList(null), BUILT_IN);
  assert.strictEqual(matchKnownError('A Brand New Error appeared', site.errors).key, 'new');
});

test('the answers keep the install advice rules', async () => {
  const { BUILT_IN } = await import('../renderer/native/knownErrors.mjs');
  for (const e of BUILT_IN) {
    const a = e.answer.toLowerCase();
    assert.doesNotMatch(a, /re-?download|download it again|as (an )?administrator|turn off|disable/, e.key);
  }
});

test('setup exit codes: only real errors are kept', () => {
  const { setupExitNote } = require('../main/setupLaunch');
  assert.deepStrictEqual(setupExitNote(4, 10), { code: 4, at: 10 });
  assert.deepStrictEqual(setupExitNote(-1, 10), { code: -1, at: 10 });
  for (const ok of [0, 2, 5, 1223, null, undefined, 'x']) assert.strictEqual(setupExitNote(ok, 10), null, String(ok));
});

test('the card asks what the error said and shows the known fix (source guard)', () => {
  assert.match(APP, /placeholder=\$\{tr\('What did the error say\? \(optional\)'\)\}/);
  assert.match(APP, /matchKnownError\(noBox \? note : \(tipsWhy \|\| ''\), known\)/);
  assert.match(APP, /<\$\{KnownFixBox\} hit=\$\{hit\}/);
  assert.match(APP, /setupExit: d\.setupExit \|\| null/, 'the history row carries the exit code to the card');
  assert.match(APP, /tr\('Setup closed with an error \(code \{code\}\)\.'/);
});
