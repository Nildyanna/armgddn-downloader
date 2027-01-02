// A game finished twice in 24 hours is stopped the third time, except for staff (Jan 1 2027). Runs the App's own startDownload with
// stand-ins for Electron and the site; the free-space box answers Cancel, so a null result means the download got past the limit.
const test = require('node:test'); const assert = require('node:assert');
const Module = require('module'); const fs = require('fs'); const os = require('os'); const path = require('path');
const ROOT = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'repeatlimit-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const asked = []; let answer = null;
const stub = new Proxy(function () { }, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : stub), apply: () => stub, construct: () => stub });
const realLoad = Module._load;
Module._load = function (r, parent, ...a) {
  const from = parent ? path.basename(String(parent.filename)) : '';
  if (r === 'electron') return new Proxy({ app: { getPath: () => tmp, getVersion: () => '9.9.9', isPackaged: true, on() { }, whenReady: () => Promise.resolve() }, ipcMain: { handle() { }, on() { } } }, { get: (t, k) => t[k] || stub });
  if (r.startsWith('@sentry/')) return stub;
  if (r === './startSpace' && from === 'ipcDownloads.js') return { ...realLoad.call(this, r, parent, ...a), checkBeforeStart: async () => ({ start: false }) };
  if (r === './siteApi' && from === 'repeatLimit.js') return { getJsonWithBearer: async (url, token) => { asked.push({ url, token }); return answer(); } };
  return realLoad.call(this, r, parent, ...a);
};
test.after(() => { Module._load = realLoad; });
const ctx = require(path.join(ROOT, 'main', 'context.js'));
const TOKEN = 'a'.repeat(64);
for (const [k, v] of Object.entries({ isAllowedServiceHost: () => true, getSessionPath: () => path.join(tmp, 'session.json'), sessionToken: TOKEN, settings: { downloadPath: tmp }, activeDownloads: new Map(), downloadHistory: [], COMPLETION_WINDOW_MS: 24 * 60 * 60 * 1000, withSupportFooter: (m, fix) => m + '\n' + fix }))
  Object.defineProperty(ctx, k, { value: v, writable: true, configurable: true });
const ipc = require(path.join(ROOT, 'main', 'ipcDownloads.js')); ipc.register();
const { mayRepeat } = require(path.join(ROOT, 'main', 'repeatLimit.js'));
const GAME = 'PC1/Cars v1 -ARMGDDN';
const start = () => ipc.startDownload(null, { path: GAME, files: [{ name: 'a.7z', size: 5, url: 'https://x/a' }] }, TOKEN, '');
const finished = (n) => { ctx.downloadHistory = Array.from({ length: n }, () => ({ status: 'completed', remotePath: GAME, endTime: new Date().toISOString() })); asked.length = 0; };
const says = (json, statusCode = 200) => () => ({ statusCode, json });

test('under the limit nobody is asked', async () => {
  finished(1); answer = says({});
  assert.equal(await start(), null); assert.equal(asked.length, 0);
});
test('staff get past it', async () => {
  finished(2); answer = says({ success: true, noRepeatLimit: true });
  assert.equal(await start(), null);
  assert.deepEqual(asked, [{ url: 'https://www.armgddnbrowser.com/api/user-prefs', token: TOKEN }]);
});
test('members, an older site, a refusal and a site that is down all keep the limit', async () => {
  finished(2);
  for (const a of [says({ success: true, noRepeatLimit: false }), says({ success: true, isStaff: true }), says({ noRepeatLimit: true }, 401), says(null), () => { throw new Error('offline'); }]) {
    answer = a; await assert.rejects(start(), /2 times in the last 24 hours/);
  }
});
test('a site that never answers does not hold the download up for long', async () => {
  assert.equal(await mayRepeat(TOKEN, () => new Promise(() => { }), 20), false);
});
