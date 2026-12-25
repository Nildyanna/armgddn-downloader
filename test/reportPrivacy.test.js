const test = require('node:test'); const assert = require('node:assert');
const fs = require('fs'); const path = require('path');
const { sanitize, hideHome } = require('../setupReport');

test('the whole user folder name goes, also with spaces in it', () => {
  for (const [a, b] of [
    ['open C:\\Users\\John Smith\\Downloads\\g.7z failed', 'open C:\\Users\\<user>\\Downloads\\g.7z failed'],
    ['C:\\\\Users\\\\Jane Q Doe\\\\AppData', 'C:\\\\Users\\\\<user>\\\\AppData'],
    ["C:/Users/John O'Brien/x", 'C:/Users/<user>/x'],
    ['/Users/John Smith/Downloads', '/Users/<user>/Downloads'],
    ['/home/jsmith/x', '/home/<user>/x'],
    ['C:\\Users\\Bob failed; D:\\Games\\x', 'C:\\Users\\<user> failed; D:\\Games\\x'],
  ]) { assert.equal(sanitize(a), b); assert.equal(sanitize(b), b, 'cleaning twice changes nothing'); }
});

test('this PC\'s own home folder goes even with nothing after it', () => {
  const home = 'C:\\Users\\John Smith';
  assert.equal(hideHome('open C:\\Users\\John Smith failed', home), 'open C:\\Users\\<user> failed');
  assert.equal(hideHome('c:/users/john smith', home), 'c:/users/<user>');
  assert.equal(hideHome('C:\\Users\\John Smithson\\x', home), 'C:\\Users\\John Smithson\\x');
  for (const h of ['', '/', 'C:\\']) assert.equal(hideHome('a / b', h), 'a / b');
});

test('IPv6 addresses go; times and other text with colons stay', () => {
  for (const [a, b] of [['2001:db8:85a3::8a2e:370:7334 refused', '<ip> refused'], ['[2001:db8::1]:443', '[<ip>]:443'], ['2001:db8:85a3:1:2:8a2e:370:7334:443', '<ip>:443'], ['2001:db8::1: refused', '<ip>: refused'], ['::ffff:10.1.2.3', '<ip>'], ['10.1.2.3', '<ip>']]) assert.equal(sanitize(a), b);
  for (const s of ['[2026-12-25T03:31:02.123Z] ready', 'at 03:31:02', 'std::string', 'a: b', '12:34:56:78', '16x: 3 MB/s']) assert.equal(sanitize(s), s);
});

test('cleaning a full-size log stays fast', () => {
  const nasty = ['C:\\Users\\' + 'a '.repeat(2000), ':'.repeat(4000), 'a:'.repeat(2000), '/home/'.repeat(800)].join('\n');
  const t = Date.now(); sanitize(nasty); assert.ok(Date.now() - t < 1000);
});

test('release builds: outside steps are pinned to an exact version and the signing key does not outlive its step', () => {
  const dir = path.join(__dirname, '..', '.github', 'workflows');
  for (const f of fs.readdirSync(dir)) for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/uses:\s*(\S+)/g)) assert.match(m[1], /@[0-9a-f]{40}$/, f + ' ' + m[1]);
  const b = fs.readFileSync(path.join(dir, 'build.yml'), 'utf8');
  assert.ok(b.indexOf("trap 'rm -f \"${KEY_PATH}\"' EXIT") > 0 && b.indexOf("trap 'rm -f") < b.indexOf('printf "%s" "${UPDATE_ED25519_PRIVKEY_PEM}"'));
});
