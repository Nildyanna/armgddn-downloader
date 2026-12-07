'use strict';
// George 2026-12-07: a request rejected with a warning showed only "rejected" afterwards. The card now shows the reason and Tulip's report.
const test = require('node:test');
const assert = require('node:assert');

test('request card shows the reason and whether Tulip warned the member', async () => {
  const { requestInfoLines } = await import('../renderer/native/adminFormat.mjs');
  const base = { gameTitle: 'Planet Zoo 2', category: 'Music', status: 'rejected', processedBy: 'George_Jefferson', processedAt: '2026-12-07T23:07:52Z',
    decisionReason: "We don't take game requests currently and this isn't a way to bypass it." };
  const rows = (r) => Object.fromEntries(requestInfoLines(r));
  const warned = rows({ ...base, warning: { status: 'warned', label: 'Game', at: '2026-12-07T23:08:03Z' } });
  assert.match(warned.Reason, /bypass/);
  assert.match(warned.Warning, /^Warned in Main \(a game\) · Dec 7, 2026/);
  assert.match(rows({ ...base, warning: { status: 'warned', label: 'App' } }).Warning, /^Warned in Main \(an app\)$/);
  assert.strictEqual(rows({ ...base, warning: { status: 'failed', note: 'not in the group' } }).Warning, 'Warning failed: not in the group');
  assert.match(rows({ ...base, warning: { status: 'pending', label: 'Mod' } }).Warning, /^Waiting for Tulip/);
  assert.strictEqual(rows(base).Warning, undefined, 'no row without a warning');
});
