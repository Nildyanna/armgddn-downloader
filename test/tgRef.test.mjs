import test from 'node:test';
import assert from 'node:assert';
import { tgRef, requestCard, confirmText } from '../renderer/native/adminFormat.mjs';
import { formatBans } from '../renderer/native/ownerConsole.mjs';

test('a member shows as @name (id), or the id alone', () => {
  assert.strictEqual(tgRef('123', 'pirate_pete'), '@pirate_pete (123)');
  assert.strictEqual(tgRef('123', '', 'Bob Smith'), '123');
});

test('request card and ban list use the profile @name with the id', () => {
  assert.strictEqual(requestCard({ id: 1, telegramId: '555', username: 'Bob', tgUsername: 'bob_real' }).handle, '@bob_real (555)');
  assert.match(formatBans({ bannedIps: { '1.2.3.4': { telegramId: '555', tgUsername: 'bob_real', reason: 'spam' } } }), /@bob_real \(555\)/);
});

test('confirm text names the member when the handle is known', () => {
  assert.match(confirmText('accessAdd', { id: '555', handle: 'bob_real', list: 'request' }).text, /Add @bob_real \(555\)/);
  assert.match(confirmText('banUser', { telegramId: '555' }).text, /Telegram id 555/);
});
