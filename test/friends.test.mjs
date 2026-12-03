// Friends tab (renderer/native/friends.mjs), the bridge's checks (native/bridge.js friendBody) and the Inbox items that open it.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { createRequire } from 'node:module';

globalThis.window = globalThis.window || {};
const { ago, looksLikeTarget, ACCEPT_REPLY, DECLINE_REPLY } = await import('../renderer/native/friends.mjs');
const { inboxTarget } = await import('../renderer/native/inbox.mjs');
const { friendBody } = createRequire(import.meta.url)('../native/bridge.js');

test('the add box takes @name, name or a Telegram ID', () => {
  for (const ok of ['@alice', 'Bob_99', '5432778946']) assert.ok(looksLikeTarget(ok), ok);
  for (const bad of ['', '@a', 'two words', 'https://t.me/x', '12']) assert.ok(!looksLikeTarget(bad), bad);
});

test('replies start pre-filled and are short enough to send', () => {
  assert.ok(ACCEPT_REPLY.length < 200 && DECLINE_REPLY.length < 200);
  assert.match(ACCEPT_REPLY, /Accepted/);
});

test('ago', () => {
  const now = Date.parse('2026-12-02T20:00:00Z');
  assert.equal(ago(now - 30e3, now), 'just now');
  assert.equal(ago(now - 5 * 60e3, now), '5 min ago');
  assert.equal(ago(now - 3 * 3600e3, now), '3 h ago');
  assert.equal(ago(now - 2 * 86400e3, now), '2 d ago');
});

test('Inbox friend items open the Friends tab on that request', () => {
  assert.deepEqual(inboxTarget({ kind: 'friend-request', link: '42' }), { view: 'friends', request: 42 });
  assert.deepEqual(inboxTarget({ kind: 'friend-reply', link: 'x' }), { view: 'friends', request: 0 });
});

test('the bridge sends only known actions and only their fields', () => {
  assert.deepEqual(friendBody('request', { to: ' @alice ', note: 'hi', extra: 1 }), { to: '@alice', note: 'hi' });
  assert.deepEqual(friendBody('answer', { id: '7', accept: 'yes', reply: 'ok' }), { id: 7, accept: false, reply: 'ok' }, 'accept must be the boolean true');
  assert.deepEqual(friendBody('answer', { id: 7, accept: true }), { id: 7, accept: true, reply: '' });
  assert.deepEqual(friendBody('block', { userId: '1234567' }), { userId: '1234567' });
  assert.throws(() => friendBody('delete-everything', {}));
  assert.throws(() => friendBody('block', { userId: '../x' }));
  assert.throws(() => friendBody('cancel', { id: 0 }));
  assert.throws(() => friendBody('request', { to: '' }));
  assert.equal(friendBody('request', { to: 'a', note: 'x'.repeat(999) }).note.length, 300);
});

test('wired: preload, app tab only when the site says it is open, Inbox labels', () => {
  assert.match(fs.readFileSync(new URL('../preload-native.js', import.meta.url), 'utf8'), /friendAct: call\('native:friendAct'\)/);
  const app = fs.readFileSync(new URL('../renderer/native/app.mjs', import.meta.url), 'utf8');
  assert.match(app, /friendsOn \|\| view === 'friends' \? html`<button/);
  assert.match(app, /view === 'friends' \? html`<\$\{FriendsView\}/);
  assert.match(app, /\/\^friend-\/\.test\(it\.kind\) \? 'Friends'/);
  assert.match(app, /it\.kind === 'month-review' \? 'My month'/);
});

test('messages: merged by id without repeats, the bridge only sends a member id and the text, the Inbox item opens the chat', async () => {
  const { mergeMessages, msgTime, PRIVACY_NOTE, MESSAGE_MAX } = await import('../renderer/native/friends.mjs');
  const { friendMessagesPath } = createRequire(import.meta.url)('../native/bridge.js');
  assert.deepEqual(mergeMessages([{ id: 3, text: 'c' }, { id: 1, text: 'a' }], [{ id: 2, text: 'b' }, { id: 3, text: 'c2' }]).map((m) => m.text), ['a', 'b', 'c2']);
  const noon = new Date(2026, 11, 3, 12, 0).getTime();
  assert.ok(!/Dec/.test(msgTime(noon, noon + 3600e3)));
  assert.match(msgTime(noon - 86400e3, noon), /Dec 2/);
  assert.match(PRIVACY_NOTE, /90 days/); assert.match(PRIVACY_NOTE, /20 before/);
  assert.deepEqual(friendBody('message', { to: '1234567', text: 'hi', extra: 1 }), { to: '1234567', text: 'hi' });
  assert.equal(friendBody('message', { to: '1234567', text: 'x'.repeat(5000) }).text.length, MESSAGE_MAX);
  assert.throws(() => friendBody('message', { to: '@bob', text: 'hi' }));
  assert.throws(() => friendBody('message', { to: '1234567', text: '   ' }));
  assert.deepEqual(friendBody('report-message', { id: '9' }), { id: 9 });
  assert.equal(friendMessagesPath('1234567', { after: 12, before: 'x', evil: 1 }), '/api/friends/messages/1234567?after=12');
  assert.equal(friendMessagesPath('1234567'), '/api/friends/messages/1234567');
  assert.throws(() => friendMessagesPath('../admin'));
  assert.deepEqual(inboxTarget({ kind: 'friend-message', link: '1234567' }), { view: 'friends', chat: '1234567' });
  assert.deepEqual(inboxTarget({ kind: 'friend-message', link: 'x' }), { view: 'friends', chat: '' });
});
