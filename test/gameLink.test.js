// armgddn://game?name=...: checked, opens a page in the App, and never starts a download.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const real = Module._load;
Module._load = function (r, ...a) { return r === 'electron' ? { app: { getPath: () => require('node:os').tmpdir(), getVersion: () => '9.9.9', on() { }, whenReady: () => Promise.resolve() }, ipcMain: { handle() { }, on() { } }, BrowserWindow: class { }, dialog: {}, shell: {}, safeStorage: { isEncryptionAvailable: () => false }, session: {}, net: {} } : real.call(this, r, ...a); };
test.after(() => { Module._load = real; });
const { validateDeepLink } = require('../main/deepLinks.js');
const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'deepLinks.js'), 'utf8');

test('a game link needs a sensible name', () => {
  assert.ok(validateDeepLink('armgddn://game?name=Neon%20Drift'));
  for (const bad of ['armgddn://game', 'armgddn://game?name=', 'armgddn://game?name=x', 'armgddn://game?name=' + 'x'.repeat(151), 'armgddn://game?name=%3Cimg%20src%3Dx%3E', 'armgddn://game?name=ab%00cd']) assert.ok(!validateDeepLink(bad), bad);
});
test('it only asks the window to show the page', () => {
  assert.ok(src.includes("if (u.hostname === 'game') { openWhenReady({ view: 'game', name: gameName(u), vr: u.searchParams.get('s') === 'vr' }, 'game page', Date.now() + 30000); return; }"));
  const app = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  const body = app.slice(app.indexOf('const [pendingGame'), app.indexOf('const ctxRemote'));
  assert.ok(body.includes('setDetails(it)') && !/download/i.test(body));
});
