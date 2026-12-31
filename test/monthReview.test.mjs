// Owner > Month in review (renderer/native/monthReview.mjs): the wording and number helpers, and that the page is wired in.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { deltaLine, hourLabel, peakOf, lateShare, dayName, isWeekend, monthUptime, outageMonth, pagerOf } from '../renderer/native/monthReview.mjs';

test('comparison lines with the month before', () => {
  assert.deepEqual(deltaLine(112, 100, 'October'), { text: '+12% vs October', tone: 'up' });
  assert.deepEqual(deltaLine(91, 100, 'October'), { text: '−9% vs October', tone: 'down' });
  assert.deepEqual(deltaLine(26, 30, 'October', true), { text: '−4 pts vs October', tone: 'down' });
  assert.equal(deltaLine(5, 0, 'October').text, '', 'nothing to compare with zero');
  assert.equal(deltaLine(5, null, 'October').text, '', 'no month before');
});

test('hours, peaks and late downloads', () => {
  assert.equal(hourLabel(0), '12 AM'); assert.equal(hourLabel(13), '1 PM'); assert.equal(hourLabel(12), '12 PM');
  assert.equal(peakOf([1, 5, 3]), 1);
  const h = Array(24).fill(0); h[23] = 30; h[12] = 70;
  assert.equal(lateShare(h), 30);
});

test('days: names, weekends, uptime and outages of the month', () => {
  assert.equal(dayName('2026-11-28'), 'Sat 28');
  assert.equal(isWeekend('2026-11-29'), true); assert.equal(isWeekend('2026-11-30'), false);
  const up = monthUptime([{ day: '2026-10-31', pct: 100 }, { day: '2026-11-01', pct: 99.2 }, { day: Date.parse('2026-11-02T12:00:00Z'), pct: null }], '2026-11');
  assert.deepEqual(up.map((u) => u.day), ['2026-11-01', '2026-11-02']);
  assert.equal(outageMonth({ start: '2026-11-18T14:00:00Z' }), '2026-11');
  assert.equal(outageMonth({ start: Date.parse('2026-10-02T00:00:00Z') }), '2026-10');
  assert.equal(outageMonth({ start: 'nonsense' }), '');
  assert.equal(outageMonth({}), '');
});

test('the month pager', () => {
  assert.deepEqual(pagerOf(['2026-09', '2026-10', '2026-11'], '2026-10'), { prev: '2026-09', next: '2026-11' });
  assert.deepEqual(pagerOf(['2026-09', '2026-10'], '2026-09'), { prev: '', next: '2026-10' });
});

test('wired in: owner tab, page, the site address with a checked month, styles', () => {
  const admin = fs.readFileSync(new URL('../renderer/native/admin.mjs', import.meta.url), 'utf8');
  assert.match(admin, /cur === 'review' \? html`<\$\{MonthReview\}/);
  const bridge = fs.readFileSync(new URL('../native/bridge.js', import.meta.url), 'utf8');
  assert.match(bridge, /monthReview: '\/api\/admin\/month-review'/);
  assert.match(bridge, /kind === 'monthReview' && params && \/\^\\d\{4\}-\(0\[1-9\]\|1\[0-2\]\)\$\//);
  const css = fs.readFileSync(new URL('../renderer/native/native.css', import.meta.url), 'utf8');
  assert.match(css, /prefers-reduced-motion: no-preference[\s\S]*\.mir-sec:not\(\.in\)/, 'charts only start small when motion is allowed');
});

test('every admin page uses the Month in review look', async () => {
  const admin = fs.readFileSync(new URL('../renderer/native/admin.mjs', import.meta.url), 'utf8');
  assert.match(admin, /useRevealOnScroll\(pageRef, \[tab\]\)/);
  assert.match(admin, /class=\$\{'adminpage mv h-'/);
  const m = await import('../renderer/native/adminMotion.mjs');
  assert.deepEqual(m.plainNumber('12,345'), { n: 12345, dec: 0 });
  assert.deepEqual(m.plainNumber('2.5'), { n: 2.5, dec: 1 });
  assert.equal(m.plainNumber('3.2 GB'), null, 'sizes and words are not counted');
  assert.equal(m.plainNumber('ok'), null);
});
test('a number that counts up stays the page\'s own text, so later values still show', async () => {
  const { countUp } = await import('../renderer/native/adminMotion.mjs');
  const node = { nodeType: 3, data: '1,250', isConnected: true }, el = { dataset: {}, firstChild: node, childNodes: [node] }; let q = [];
  const was = globalThis.requestAnimationFrame; globalThis.requestAnimationFrame = (f) => q.push(f);
  const run = (ms) => { const l = q; q = []; for (const f of l) f(performance.now() + ms); };
  try { countUp(el); run(300); assert.notEqual(node.data, '1,250'); run(5000); assert.equal(node.data, '1,250'); assert.equal(q.length, 0);
    el.dataset = {}; countUp(el); run(300); node.data = '7'; run(400); assert.equal(node.data, '7'); assert.equal(q.length, 0); } finally { globalThis.requestAnimationFrame = was; }
});
