// Controller support: the movement rules, the presses, and what may be sent into a look.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createReader, pickNext, keyboardRows, moveKey, stepValue, stickDir, dead, BUTTONS } from '../renderer/native/gamepadNav.mjs';
import { gameByName } from '../renderer/native/format.mjs';
const require = createRequire(import.meta.url);
const { clean, answer, codeFor, press } = require('../native/padLook.js');

const pad = (held = [], axes = [0, 0, 0, 0], more = {}) => ({ connected: true, mapping: 'standard', axes, buttons: BUTTONS.map((b) => ({ pressed: held.includes(b), value: held.includes(b) ? 1 : 0 })), ...more });
const box = (l, t, w = 100, h = 40, more = {}) => ({ l, t, r: l + w, b: t + h, ...more });

test('a held A is one press, a held direction repeats', () => {
  const r = createReader(); let a = 0, d = 0;
  for (let t = 0; t <= 1000; t += 16) for (const b of r.read([pad(['a', 'down'])], t).pressed) { if (b === 'a') a++; if (b === 'down') d++; }
  assert.equal(a, 1); assert.ok(d >= 5 && d <= 8, String(d));
  assert.deepEqual(r.read([pad([])], 1016).released.sort(), ['a', 'down']);
});
test('what is held when the App comes to the front counts only after it was let go', () => {
  const r = createReader(); r.hold();
  assert.deepEqual(r.read([pad(['a'])], 0).pressed, []); assert.deepEqual(r.read([pad(['a', 'b'])], 16).pressed, ['b']);
  r.read([pad([])], 32); assert.deepEqual(r.read([pad(['a'])], 48).pressed, ['a']);
});
test('the stick is a direction past its dead zone; other layouts and missing controllers are ignored', () => {
  assert.equal(dead(0.1), 0); assert.equal(dead(-1), -1); assert.equal(stickDir(0.2, 0.3), ''); assert.equal(stickDir(-0.9, 0.3), 'left');
  assert.deepEqual(createReader().read([pad([], [0, 1, 0, 0])], 0).pressed, ['down']);
  assert.deepEqual(createReader().read([pad([], [0, 1, 0, 0])], 0, false).pressed, [], 'in a look the stick is the pointer');
  assert.equal(createReader().read([null, pad(['a'], undefined, { mapping: '' })], 0).connected, false);
});
test('movement: the row below, never sideways out of the row, a card\'s own buttons with down', () => {
  const grid = [box(110, 0), box(220, 0), box(0, 60), box(110, 60)];
  assert.equal(pickNext(box(0, 0), grid, 'right'), 0); assert.equal(pickNext(box(0, 0), grid, 'down'), 2); assert.equal(pickNext(box(0, 0), grid, 'up'), -1); assert.equal(pickNext(box(0, 0), grid, 'left'), -1);
  const card = box(0, 0, 200, 200), own = box(10, 160, 60, 30, { inside: true }), next = box(210, 0, 200, 200), under = box(0, 210, 200, 200);
  assert.equal(pickNext(card, [own, next, under], 'down'), 0); assert.equal(pickNext(card, [own, next, under], 'right'), 1);
  assert.equal(pickNext(own, [{ ...card, around: true }, under], 'up'), 0); assert.equal(pickNext(own, [{ ...card, around: true }, under], 'down'), 1);
  assert.equal(pickNext(box(0, 0), [null, box(0, 60)], 'down'), 1);
});
test('the on-screen keyboard: every row is reachable and wraps', () => {
  for (const l of ['abc', 'ABC', 'sym', 'rus']) { const rows = keyboardRows(l, true); let at = [0, 0]; for (let i = 0; i < rows.length; i++) { assert.ok(rows[at[0]][at[1]]); at = moveKey(rows, at, 'down'); } assert.equal(at[0], 0); }
  assert.deepEqual(moveKey(keyboardRows('abc'), [1, 0], 'left'), [1, 9]);
  assert.equal(stepValue('5', 'right', { min: '1', max: '6', step: '' }), '6'); assert.equal(stepValue('6', 'right', { min: '1', max: '6', step: '' }), '6'); assert.equal(stepValue('0.2', 'left', { min: '0', max: '1', step: '0.1' }), '0.1');
});
test('only known, checked presses reach a look, and never as code', () => {
  assert.equal(clean({ t: 'eval', code: 'x' }), null); assert.equal(clean({ t: 'key', key: 'F12' }), null); assert.equal(clean({ t: 'down', x: 'a', y: 1 }), null); assert.equal(clean(null), null);
  assert.deepEqual(clean({ t: 'down', x: 10.04, y: 1e9, extra: 1 }), { t: 'down', x: 10, y: 20000 });
  const nasty = '");alert(1);("\u2028</script>'; const code = codeFor(clean({ t: 'set', v: nasty }));
  assert.ok(code.endsWith('(' + JSON.stringify({ t: 'set', v: nasty, enter: false }).replace('\u2028', '\\u2028') + ')')); assert.doesNotThrow(() => new Function(code));
  assert.equal(clean({ t: 'set', v: 'x'.repeat(999) }).v.length, 300);
});
test('what a look answers is cut down to plain words', () => {
  assert.deepEqual(answer({ select: { label: 'l', at: 'x', options: [null, { toString: () => 'o' }] } }), { select: { label: 'l', at: 0, options: [null, 'o'] } });
  assert.deepEqual(answer({ text: { value: 5, html: '<b>' } }), { text: { label: '', value: '5', secret: false } }); assert.equal(answer('x'), null); assert.equal(answer({ other: 1 }), null);
});
test('only a look\'s own frame is pressed, a move is not a press', async () => {
  const ran = []; const f = (url) => ({ url, executeJavaScript: async (c, g) => { ran.push([url, g]); return null; } });
  const wc = { mainFrame: { framesInSubtree: [f('file:///index.html'), f('https://www.youtube-nocookie.com/embed/x'), f('armgddn-look://breaker/')] } };
  await press(wc, { t: 'mouse' }, 'armgddn-look'); ran.length = 0; await press(wc, { t: 'move', x: 1, y: 1 }, 'armgddn-look'); await press(wc, { t: 'down', x: 1, y: 1 }, 'armgddn-look'); await press(wc, { t: 'bad' }, 'armgddn-look');
  assert.deepEqual(ran, [['armgddn-look://breaker/', false], ['armgddn-look://breaker/', true]]);
  assert.equal(await press({ mainFrame: { framesInSubtree: [f('file:///i.html')] } }, { t: 'down', x: 1, y: 1 }, 'armgddn-look'), null);
});
test('a game link finds one title, PC first, and nothing else', () => {
  const it = (name, _remote, isDir = true) => ({ name, _remote, isDir }); const idx = [it('Neon Drift v100 -ARMGDDN', 'PCVR Games'), it('Neon Drift v101 -ARMGDDN', 'PC Games'), it('Neon Drift 2 v1 -ARMGDDN', 'PC Games'), it('Only VR v1 -ARMGDDN', 'PCVR Games'), it('Neon Album', 'Music')];
  assert.equal(gameByName(idx, 'neon  drift!')._remote, 'PC Games'); assert.equal(gameByName(idx, 'Only VR')._remote, 'PCVR Games'); assert.equal(gameByName(idx, 'Neon'), null); assert.equal(gameByName(idx, 'Neon Album'), null); assert.equal(gameByName(idx, '!!'), null);
});
