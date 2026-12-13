// Admin header shrink must not flip back and forth at the bottom of a short page (Missing art, 2026-12-13).
import test from 'node:test';
import assert from 'node:assert';
import { scrolledPastNext, SHRINK_ROOM } from '../renderer/native/adminMotion.mjs';

test('a short page never shrinks the header, so nothing flips', () => {
  // can scroll 200 px: past 120, but not 120 + room
  assert.equal(scrolledPastNext(false, 200, 200, 120), false);
});

test('a long page shrinks, and stays shrunk when the shorter page pulls the scroll back', () => {
  const max = 120 + SHRINK_ROOM + 10;
  assert.equal(scrolledPastNext(false, max, max, 120), true);
  // header shrank ~100 px: max scroll and top drop by that; still shrunk
  assert.equal(scrolledPastNext(true, max - 100, max - 100, 120), true);
  // back near the top: full header again
  assert.equal(scrolledPastNext(true, 20, max - 100, 120), false);
});

test('the slim "lifted" line (after = 4) still works near the top', () => {
  assert.equal(scrolledPastNext(false, 10, 500, 4), true);
  assert.equal(scrolledPastNext(true, 0, 500, 4), false);
  assert.equal(scrolledPastNext(false, 10, 60, 4), true, "short page still gets the line");
});
