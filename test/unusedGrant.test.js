// A download cancelled in the free-space box hands its share of the daily allowance back to the site (Jan 1 2027: a member who had only
// pressed Cancel was told the daily limit was reached). Runs the App's own startDownload with stand-ins for Electron and the network.
const test = require('node:test'); const assert = require('node:assert');
const Module = require('module'); const fs = require('fs'); const os = require('os'); const path = require('path');
const ROOT = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'unusedgrant-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const sent = []; let decision = { start: false }; let onCheck = () => { };
const stub = new Proxy(function () { }, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : stub), apply: () => stub, construct: () => stub });
const https = { request(o, cb) { let body = ''; return { on() { }, destroy() { }, end(d) { body = d; sent.push({ host: o.hostname, path: o.path, body: JSON.parse(body) }); setImmediate(() => cb({ statusCode: 200, on: (e, f) => { if (e === 'data') f('{"success":true}'); if (e === 'end') f(); } })); } }; } };
const realLoad = Module._load;
Module._load = function (r, parent, ...a) {
  if (r === 'electron') return new Proxy({ app: { getPath: () => tmp, getVersion: () => '9.9.9', isPackaged: true, on() { }, whenReady: () => Promise.resolve() }, ipcMain: { handle() { }, on() { } } }, { get: (t, k) => t[k] || stub });
  if (r.startsWith('@sentry/')) return stub;
  if (r === 'https' && parent && path.basename(String(parent.filename)) === 'driveDirectClient.js') return https;
  if (r === './startSpace' && parent && path.basename(String(parent.filename)) === 'ipcDownloads.js') return { ...realLoad.call(this, r, parent, ...a), checkBeforeStart: async () => { onCheck(); return decision; } };
  return realLoad.call(this, r, parent, ...a);
};
test.after(() => { Module._load = realLoad; });
const ctx = require(path.join(ROOT, 'main', 'context.js'));
const TOKEN = 'a'.repeat(64);
for (const [k, v] of Object.entries({ isAllowedServiceHost: () => true, getSessionPath: () => path.join(tmp, 'session.json'), sessionToken: TOKEN, settings: { downloadPath: tmp }, activeDownloads: new Map(), downloadHistory: [] }))
  Object.defineProperty(ctx, k, { value: v, writable: true, configurable: true });
const ipc = require(path.join(ROOT, 'main', 'ipcDownloads.js')); ipc.register();
const list = (id) => ({ path: 'PC1/Big v1 -ARMGDDN', actualRemote: 'PC-1', directDrive: { used: true, grantId: id },
  files: [{ path: 'PC1/Big v1 -ARMGDDN/a.7z', name: 'a.7z', size: 700, url: 'https://x/a', headers: { Authorization: 'Bearer t' } }, { path: 'PC1/Big v1 -ARMGDDN/b.7z', name: 'b.7z', size: 300, url: 'https://x/b', headers: { Authorization: 'Bearer t' } }] });

test('Cancel in the free-space box gives the whole download back', async () => {
  assert.equal(await ipc.startDownload(null, list('ab12cd34ef56ab12cd34ef56'), null, 'https://www.armgddnbrowser.com/api/m'), null);
  assert.deepEqual(sent, [{ host: 'www.armgddnbrowser.com', path: '/api/drive-direct/finish', body: { grantId: 'ab12cd34ef56ab12cd34ef56', notDownloaded: 1000, completedPaths: [] } }]);
});

test('so does a start that is refused, and a list without an allowance sends nothing', async () => {
  sent.length = 0;
  ctx.activeDownloads.set('x', { remotePath: 'PC1/Big v1 -ARMGDDN', status: 'in_progress' });
  await assert.rejects(ipc.startDownload(null, list('bb12cd34ef56ab12cd34ef56'), TOKEN, ''), /already downloading/);
  assert.equal(sent.length, 1);
  ctx.activeDownloads.clear();
  await ipc.startDownload(null, { ...list('x'), directDrive: undefined }, TOKEN, '');
  assert.equal(sent.length, 1);
});

test('a download that entered the list reports for itself', () => {
  const src = fs.readFileSync(path.join(ROOT, 'main', 'ipcDownloads.js'), 'utf8');
  assert.ok(/ctx\.activeDownloads\.set\(downloadId, download\);\n\s+begun\.add\(manifest\);/.test(src));
  assert.ok(src.includes('begun.has(manifest)'));
});
