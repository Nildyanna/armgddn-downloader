// The Dec 31 2026 round: stay awake, own speed limit, text size, My List on every PC, Telegram message, recently viewed, remembered sorting, Copy link.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { parseSpeed, sortFor, withSort, withRecent, RECENT_MAX, gameWebLink, gameByName, notDownloadedYet } from '../renderer/native/format.mjs';
import { changesBetween, withChanges, createListSync } from '../renderer/native/myListSync.mjs';
const require = createRequire(import.meta.url);
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('awake while something runs, not for paused ones, two hours at most for a wait', () => {
  const { decide, RETRY_AWAKE_MS, _tick, _state } = require('../main/stayAwake.js');
  const run = [{ status: 'in_progress' }], wait = [{ status: 'error', __autoRetryPending: true }];
  assert.deepEqual(decide(true, run, 0, 0, 50), { awake: true, lastWork: 50 });
  assert.equal(decide(false, run, 0, 0, 50).awake, false);
  assert.equal(decide(true, [], 1, 0, 50).awake, true, 'a check or an unpack');
  assert.equal(decide(true, [{ status: 'paused', paused: true }], 0, 50, 60).awake, false);
  assert.equal(decide(true, [], 0, 50, 60).awake, false);
  assert.equal(decide(true, wait, 0, 50, 50 + RETRY_AWAKE_MS - 1).awake, true);
  assert.equal(decide(true, wait, 0, 50, 50 + RETRY_AWAKE_MS).awake, false);
  const ctx = require('../main/context'); const calls = [];
  const old = [ctx.activeDownloads, ctx.settings];
  try {
    const blocker = { start: (k) => { calls.push(k); return 0; }, stop: (id) => calls.push('stop ' + id) };   // 0 is a real id
    ctx.settings = {}; ctx.activeDownloads = new Map([['a', { status: 'in_progress' }]]); _tick(blocker); _tick(blocker);
    ctx.activeDownloads = new Map(); _tick(blocker); _tick(blocker);
    assert.deepEqual(calls, ['prevent-app-suspension', 'stop 0']); assert.equal(_state.id, null);
  } finally { [ctx.activeDownloads, ctx.settings] = old; }
});
test('the speed limit takes any number, with one decimal', () => {
  assert.deepEqual(['12.5', '12,5', '', '0', '0.04', '7.26', '99999'].map(parseSpeed), [12.5, 12.5, 0, 0, 0.1, 7.3, 10000]);
  assert.deepEqual(['abc', '-3', '1.2.3'].map(parseSpeed), [null, null, null]);
});
test('sorting is remembered per section', () => {
  let s = withSort({}, 'Music', 'newest', true); s = withSort(s, 'PC Games', 'size', false);
  assert.deepEqual(sortFor(s, 'Music'), { sort: 'newest', reverse: true }); assert.deepEqual(sortFor(s, 'Comics'), { sort: 'name', reverse: false });
  assert.deepEqual(Object.keys(withSort(s, 'Music', 'name', false)), ['PC Games']);
  assert.deepEqual(sortFor({ x: { sort: 'evil' } }, 'x'), { sort: 'name', reverse: false }); assert.deepEqual(sortFor(null, 'constructor'), { sort: 'name', reverse: false });
});
test('recently viewed: newest first, each once', () => {
  let l = []; for (let i = 0; i < RECENT_MAX + 5; i++) l = withRecent(l, { name: 'G' + i, isDir: true }, 'PC Games', 'PC1');
  assert.equal(l.length, RECENT_MAX); l = withRecent(l, { name: 'G10', isDir: true }, 'PC-2', 'PC2');
  assert.equal(l[0].name, 'G10'); assert.equal(l.filter((x) => x.name === 'G10').length, 1);
  assert.equal(withRecent(l, { name: 'a.rar', isDir: false }, 'PC Games', '').length, l.length);
});
test('a copied link opens that game, in PCVR when it was the PCVR one', () => {
  assert.equal(gameWebLink({ name: 'Neon Drift & Co' }, 'PCVR Games'), 'https://armgddnbrowser.com/static/open-game.html?name=Neon%20Drift%20%26%20Co&s=vr');
  const idx = [{ name: 'Neon Drift v1', isDir: true, _remote: 'PC Games' }, { name: 'Neon Drift v1', isDir: true, _remote: 'PCVR Games' }];
  assert.equal(gameByName(idx, 'Neon Drift', true)._remote, 'PCVR Games'); assert.equal(gameByName(idx, 'Neon Drift')._remote, 'PC Games');
});
test('Download all leaves out what is already here', () => { assert.deepEqual(notDownloadedYet([{ name: 'A' }, { name: 'B' }], ['a']).map((i) => i.name), ['B']); });

// A small stand-in for the site: newest change wins (its own tests are in the site repo).
const site = () => { const db = {}; return { db, who: '1', up: true, sent: [], async send(owner, changes) {
  if (!this.up) return { ok: false }; this.sent.push(changes.length); const l = db[this.who] = db[this.who] || [];
  if (!owner || owner === this.who) db[this.who] = withChanges(l, changes); return { ok: true, data: { owner: this.who, items: db[this.who] } }; } }; };
const pc = (s, list = []) => { const m = new Map(); const p = { list, m }; const store = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) };
  p.sync = createListSync({ send: (o, c) => s.send(o, c), read: () => p.list, show: (l) => { p.list = l; }, store, wait: () => 0 });
  p.set = (l) => { const b = p.list; p.list = l; p.sync.changed(b, l); }; p.names = () => p.list.map((i) => i.name).sort().join(''); return p; };
const g = (n) => ({ name: n, remote: 'PC Games', path: 'PC1/' + n });

test('My List: two PCs join, follow each other, and wait without internet', async () => {
  const s = site(), a = pc(s, [g('A')]), b = pc(s, [g('B')]);
  await a.sync.run(); await b.sync.run(); await a.sync.run(); assert.equal(a.names(), 'AB'); assert.equal(b.names(), 'AB');
  s.up = false; a.set([g('B'), g('C')]); await a.sync.run(); assert.equal(a.names(), 'BC', 'still works offline');
  s.up = true; await a.sync.run(); await b.sync.run(); assert.equal(b.names(), 'BC');
});
test('My List: another member on the same PC gets their own list, and the first one loses nothing', async () => {
  const s = site(), a = pc(s, [g('A')]); await a.sync.run();
  s.up = false; a.set([g('A'), g('Late')]); await a.sync.run(); s.up = true;
  s.who = '2'; await a.sync.run(); assert.equal(a.names(), ''); assert.equal((s.db['2'] || []).length, 0, "nothing of the first member's");
  s.who = '1'; await a.sync.run(); await new Promise((r) => setTimeout(r, 5)); assert.equal(a.names(), 'ALate');
});
test('My List: a long list goes in parts, and a heart pressed meanwhile counts', async () => {
  const s = site(), a = pc(s, Array.from({ length: 450 }, (_, i) => g('G' + i))); const send = s.send.bind(s); let n = 0;
  s.send = async (o, c) => { if (++n === 2) a.set([...a.list, g('New')]); return send(o, c); };
  await a.sync.run(); await new Promise((r) => setTimeout(r, 5)); assert.ok(Math.max(...s.sent) <= 200); assert.equal(s.db['1'].length, 451); assert.equal(a.list.length, 451);
  assert.deepEqual(changesBetween([g('A')], [g('A')], 1), []);
});
test('Telegram message: titles, one message for several, no retries reported', async () => {
  const t = require('../main/tellMe.js'); const ctx = require('../main/context'); const old = ctx.settings; const out = [];
  try {
    assert.equal(t.plainTitle('Neon_Drift v1234 -ARMGDDN'), 'Neon Drift'); assert.equal(t.plainTitle(''), 'A download');
    t.setPost(async (b) => { out.push(b); return { delivered: true }; });
    ctx.settings = {}; t.outcome('A', 'done'); await t._flush(); assert.equal(out.length, 0, 'off by default');
    ctx.settings = { telegramWhenDone: true }; for (let i = 0; i < 8; i++) t.outcome('A' + i, 'done'); await t._flush();
    assert.equal(out.length, 1); assert.equal(out[0].items.length, 6); assert.equal(out[0].more, 2);
    const d = { name: 'F', status: 'in_progress' }, list = new Map([['1', d], ['old', { name: 'O', status: 'error' }]]);
    t._watch(list); d.status = 'error'; d.__autoRetryPending = true; t._watch(list); t._watch(list); t._watch(list); d.__autoRetryPending = false; t._watch(list); t._watch(list); t._watch(list);
    await t._flush(); assert.deepEqual(out[1].items, [{ title: 'F', result: 'failed' }]);
  } finally { ctx.settings = old; }
});
test('text size: only the sizes there are; settings and menu are wired', () => {
  const { normalize, step } = require('../main/textSizes.js');
  assert.deepEqual([125, '150', 7, undefined].map(normalize), [125, 150, 100, 100]); assert.equal(step(175, 1), 175); assert.equal(step(100, -1), 90);
  assert.ok(!/role: '(resetZoom|zoomIn|zoomOut|togglefullscreen)'/.test(read('main/appWindows.js')), 'the menu must not zoom past the setting');
  assert.ok(read('renderer/native/app.mjs').includes('<${LookBar} full=${html`<${FullScreenButton}'), 'the whole new designs have the button too');
  for (const k of ['keepAwake', 'telegramWhenDone']) assert.ok(read('main/ipcSettings.js').includes("'" + k + "'"));
  assert.ok(!/setMyList\(next\)/.test(read('renderer/native/app.mjs').replace(/const keepMyList = .*/, '')), 'every change to My List goes through putMyList');
});
