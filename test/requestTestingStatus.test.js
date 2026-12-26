// The site gained the status "testing" on 2026-12-05; the app did not know it, so those requests had an empty status box (George, 2026-12-25).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const F = import('../renderer/native/adminFormat.mjs');
const routing = require('../renderer/native/ownerRouting.js');

test('the status box always has a choice for the status the request has', async () => {
  const f = await F;
  for (const s of ['pending', 'approved', 'testing', 'completed', 'rejected', 'duplicate', 'something new']) {
    const hit = f.requestStatusChoices(s).filter(([v]) => v === s);
    assert.equal(hit.length, 1, s); assert.ok(hit[0][1].trim(), s);
  }
  assert.ok(f.requestStatusChoices('testing').find(([v]) => v === 'testing')[1].includes('In testing'));
});

test('every status the box offers is one the app may send', async () => {
  const f = await F;
  const line = fs.readFileSync(path.join(__dirname, '..', 'native', 'bridge.js'), 'utf8').match(/const REQUEST_STATUSES = \[([^\]]*)\]/)[1];
  assert.deepEqual([...f.REQUEST_STATUS_CHOICES].sort(), line.replace(/['\s]/g, '').split(',').sort());
});

test('the list opens on pending, the audit list on all; a search counts what other statuses hold', async () => {
  const f = await F;
  assert.equal(f.firstRequestStatus(false), 'pending'); assert.equal(f.firstRequestStatus(true), '');
  const rows = [{ id: 1, status: 'pending' }, { id: 2, status: 'testing' }, { id: 3, status: 'completed' }];
  assert.deepEqual(f.splitByStatus(rows, 'pending'), { shown: [rows[0]], elsewhere: 2 });
  assert.deepEqual(f.splitByStatus(rows, ''), { shown: rows, elsewhere: 0 });
});

test('the request flow has a box for testing and counts it as open', () => {
  const g = routing.requestGraph({ total: 6, pending: 1, approved: 2, testing: 3, byCategory: { PC: { pending: 1, approved: 2, testing: 3 } } });
  const box = g.cols[2].find((n) => n.key === 'st:testing');
  assert.equal(box.label, 'In testing'); assert.equal(box.act.key, 'testing');
  assert.ok(g.links.some((l) => l.b === 'st:testing')); assert.ok(g.pill.startsWith('6 open')); assert.ok(g.cols[0][0].subHtml.includes('6 open'));
});

test('requests and audit are separate pages, so the Pending filter never carries over to the audit list', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'admin.mjs'), 'utf8');
  assert.deepEqual([...src.matchAll(/<\$\{RequestsPage\} key="(\w+)"/g)].map((m) => m[1]).sort(), ['audit', 'requests']);
});
