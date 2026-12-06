'use strict';
// The window is put back on its screen when it opens sticking out (DMP, 2026-11-27: after updates on a very wide screen).
const test = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('events');
const { sticksOut, fitOnce, watchFit } = require('../native/windowFit');

const WA = { x: 0, y: 0, width: 5120, height: 1400 };

function fakeWin(bounds, maximized = true) {
  const w = new EventEmitter();
  let b = { ...bounds }, max = maximized;
  const calls = [];
  Object.assign(w, {
    isDestroyed: () => false, isMinimized: () => false, isFullScreen: () => false, isMaximized: () => max,
    getBounds: () => ({ ...b }),
    unmaximize: () => { calls.push('unmaximize'); max = false; },
    maximize: () => { calls.push('maximize'); max = true; b = { x: WA.x - 8, y: WA.y - 8, width: WA.width + 16, height: WA.height + 16 }; },
    setBounds: (nb) => { calls.push('setBounds'); b = { ...nb }; },
    calls,
  });
  return w;
}
const fakeScreen = () => Object.assign(new EventEmitter(), { getDisplayMatching: () => ({ workArea: WA, scaleFactor: 1.5 }) });

test('a normal maximized window (a few pixels past each edge) is left alone', () => {
  assert.equal(sticksOut({ x: -8, y: -8, width: 5136, height: 1416 }, WA), false);
  const win = fakeWin({ x: -8, y: -8, width: 5136, height: 1416 });
  assert.equal(fitOnce(win, fakeScreen()), false);
  assert.deepEqual(win.calls, []);
});

test('a window pushed to the right with its right side cut off is put back to fill the screen, still maximized', () => {
  const win = fakeWin({ x: 1700, y: -8, width: 5136, height: 1416 });
  const logs = [];
  assert.equal(fitOnce(win, fakeScreen(), (l) => logs.push(l), 'test'), true);
  assert.deepEqual(win.calls, ['unmaximize', 'setBounds', 'maximize']);
  assert.equal(sticksOut(win.getBounds(), WA), false);
  assert.ok(logs[0].includes('sticks out') && logs[0].includes('1700,-8'), 'the numbers are logged');
});

test('it checks when shown, twice more as the screen settles, and when the screen changes', () => {
  const win = fakeWin({ x: 1700, y: -8, width: 5136, height: 1416 });
  const screen = fakeScreen();
  const later = [];
  watchFit(win, screen, () => { }, { setTimeout: (fn, ms) => later.push(ms) });
  win.emit('show');
  assert.deepEqual(later, [1500, 5000]);
  assert.equal(win.calls.filter((c) => c === 'setBounds').length, 1);
  win.setBounds({ x: 3000, y: 0, width: 5120, height: 1400 });
  screen.emit('display-metrics-changed');
  assert.equal(win.calls.filter((c) => c === 'setBounds').length, 3, 'fixed again after the screen changed');
  win.emit('closed');
  assert.equal(screen.listenerCount('display-metrics-changed'), 0, 'stops listening when the window closes');
});

// George 2026-12-06: open centred at a size that suits the screen; remember maximized.
const wf2 = require('../native/windowFit');
test('defaultBounds centres about three quarters of the screen, within limits', () => {
  const b = wf2.defaultBounds({ x: 0, y: 0, width: 1920, height: 1040 });
  assert.deepStrictEqual(b, { x: 240, y: 78, width: 1440, height: 884 });
  const big = wf2.defaultBounds({ x: 0, y: 0, width: 3440, height: 1400 });   // ultrawide: capped, centred
  assert.deepStrictEqual(big, { x: 920, y: 200, width: 1600, height: 1000 });
  const small = wf2.defaultBounds({ x: 0, y: 0, width: 1280, height: 680 });  // 1080p at 150%: never below the minimum
  assert.strictEqual(small.width, 960); assert.strictEqual(small.height, 600);
  const tiny = wf2.defaultBounds({ x: 100, y: 0, width: 800, height: 500 });   // smaller than the minimum: fits the screen
  assert.deepStrictEqual(tiny, { x: 100, y: 0, width: 800, height: 500 });
});

function placeWin() {
  const ev = {}; const w = { bounds: { x: 0, y: 0, width: 1280, height: 860 }, max: false, normal: null,
    on: (n, f) => { (ev[n] = ev[n] || []).push(f); }, emit: (n) => (ev[n] || []).forEach((f) => f()),
    setBounds: (b) => { w.bounds = b; }, getBounds: () => w.bounds, getNormalBounds: () => w.bounds,
    maximize: () => { w.max = true; w.emit('maximize'); }, unmaximize: () => { w.max = false; w.emit('unmaximize'); },
    isMaximized: () => w.max, isMinimized: () => false, isFullScreen: () => false, isDestroyed: () => false };
  return w;
}
const WA2 = { x: 0, y: 0, width: 1920, height: 1040 };
const scr = { getPrimaryDisplay: () => ({ workArea: WA2 }), getDisplayMatching: () => ({ workArea: WA2 }) };
const now = { setTimeout: (f) => { f(); return 1; }, clearTimeout: () => { } };   // runs the save at once
function store(init = {}) { const st = { ...init }; return { st, get: () => st, set: (p) => Object.assign(st, p) }; }

test('placeWindow opens centred by default and saves maximize / restore', () => {
  const s = store(); const w = placeWin();
  wf2.placeWindow(w, scr, s, () => { }, now);
  assert.strictEqual(w.max, false); assert.strictEqual(w.bounds.width, 1440);
  w.maximize(); assert.strictEqual(s.st.maximized, true);
  w.unmaximize(); assert.strictEqual(s.st.maximized, false);
});

test('placeWindow opens maximized when that was saved, over the saved normal size', () => {
  const w = placeWin();
  wf2.placeWindow(w, scr, store({ maximized: true, bounds: { x: 100, y: 50, width: 1000, height: 700 } }), () => { }, now);
  assert.strictEqual(w.max, true);
  assert.deepStrictEqual(w.bounds, { x: 100, y: 50, width: 1000, height: 700 });   // what un-maximizing returns to
});

test('a size and spot the member chose is saved and used next time', () => {
  const s = store(); const w = placeWin();
  wf2.placeWindow(w, scr, s, () => { }, now);
  w.bounds = { x: 300, y: 120, width: 1100, height: 720 }; w.emit('resize');
  assert.deepStrictEqual(s.st.bounds, { x: 300, y: 120, width: 1100, height: 720 });
  const w2 = placeWin();
  wf2.placeWindow(w2, scr, s, () => { }, now);
  assert.strictEqual(w2.max, false);
  assert.deepStrictEqual(w2.bounds, { x: 300, y: 120, width: 1100, height: 720 });
});

test('a saved spot that is now off every screen falls back to the centred default; one hanging over the edge is pulled on', () => {
  assert.strictEqual(wf2.usableSaved({ x: 5000, y: 0, width: 1000, height: 700 }, scr), null);
  assert.strictEqual(wf2.usableSaved({ x: 0, y: 0, width: 50, height: 50 }, scr), null);
  assert.deepStrictEqual(wf2.normalBounds(null, scr), wf2.defaultBounds(WA2));
  assert.deepStrictEqual(wf2.usableSaved({ x: 1500, y: -20, width: 1000, height: 700 }, scr), { x: 920, y: 0, width: 1000, height: 700 });
});
