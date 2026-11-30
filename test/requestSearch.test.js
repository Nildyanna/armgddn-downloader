const test = require('node:test'); const assert = require('node:assert');

test('requests page search is loose but every word must match', async () => {
  const { requestMatches, requestRows } = await import('../renderer/native/adminFormat.mjs');
  const [cp, hg] = requestRows([
    { id: 66, gameTitle: 'Cyberpunk 2077', username: 'thelegend1017', existingFolder: 'Cyberpunk 2077 v19260982(v2.3) -ARMGDDN', notes: 'Update to latest version 2.31 please', allRequesters: [{ username: 'nightowl' }] },
    { id: 234, gameTitle: 'Horsey Game', username: 'someone' },
  ]);
  for (const q of ['', 'cyber', 'CYBERPUNK', 'cyberpunk2077', 'cyberpnk', 'cyberpunk 2077', 'legend', 'nightowl', '2.31', '#66', '66'])
    assert.ok(requestMatches(cp, q), q);
  for (const q of ['horsey', 'horsy game', 'Horsey-Game', '234']) assert.ok(requestMatches(hg, q), q);
  for (const q of ['horsey', 'cyberpunk 2078x', 'zz', '6', '#234']) assert.ok(!requestMatches(cp, q), q);
  assert.ok(!requestMatches(hg, 'cyber'));
});

test('the requests page wires the search box', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer/native/admin.mjs'), 'utf8');
  assert.match(src, /placeholder="Search requests"/);
  assert.match(src, /requestMatches\(r, query\)/);
});
