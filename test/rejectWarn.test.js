'use strict';
// Staff "reject with a warning" for Music/Comics requests (George, Dec 5 2026): the choice shows only for a Music/Comics rejection, and
// the bridge sends only a known kind, only with a rejection.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('the confirm box offers the warning only for a Music or Comics rejection', () => {
  const a = read('renderer/native/admin.mjs');
  assert.ok(a.includes("const canWarn = (a) => !!a && a.status === 'rejected' && (a.category === 'Music' || a.category === 'Comics');"));
  for (const k of ["'game'", "'mod'", "'app'", "'video'", "'book'"]) assert.ok(a.includes('[' + k + ', '), k);
  assert.ok(a.includes('aria-label="Warn the member in Main"'));
  assert.ok(a.includes("if (p.action === 'requestStatus' && warnKind && canWarn(p.args)) args = { ...args, warnKind };"));
  assert.equal((a.match(/category=\$\{(req|r)\.category\} \/>/g) || []).length, 2, 'both status boxes pass the category');
});

test('the bridge passes only a known warning kind, only with a rejection', () => {
  const b = read('native/bridge.js');
  const at = b.indexOf("case 'requestStatus': {");
  const block = b.slice(at, b.indexOf("case 'requestDelete'", at));
  assert.ok(block.includes("['game', 'mod', 'app', 'video', 'book'].includes(String(a.warnKind)) && String(a.status) === 'rejected'"));
  assert.ok(block.includes('warnKind }'));
});
