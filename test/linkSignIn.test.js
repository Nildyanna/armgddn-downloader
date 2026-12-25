// A sign-in that comes with a link never replaces the member's own, and signing out cancels the sign-in on the site (Dec 25 2026).
// Runs the App's own code with stand-ins for Electron and packages that are not needed here. No network.
const test = require('node:test'); const assert = require('node:assert');
const Module = require('module'); const fs = require('fs'); const os = require('os'); const path = require('path');
const ROOT = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'linksignin-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const handlers = {}; const sent = []; let answer = 200;
const stub = new Proxy(function () { }, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub, construct: () => stub });
const electron = { app: { getPath: () => tmp, getVersion: () => '9.9.9', isPackaged: true, on() { }, whenReady: () => Promise.resolve() },
  ipcMain: { handle: (n, f) => { handlers[n] = f; }, on() { } }, dialog: {}, shell: {}, BrowserWindow: class { }, Notification: class { }, powerMonitor: { on() { } }, net: {}, session: {}, screen: {}, nativeImage: {},
  safeStorage: { isEncryptionAvailable: () => false } };
const https = { request(o, cb) {
  const r = { on: (e, f) => { if (e === 'error') r.fail = f; return r; }, write() { }, destroy() { },
    end() { sent.push(o); if (answer === 'offline') return setImmediate(() => r.fail(new Error('offline'))); setImmediate(() => cb({ statusCode: answer, on: (e, f) => { if (e === 'data') f('{}'); if (e === 'end') f(); } })); } };
  return r; } };
const realLoad = Module._load;
Module._load = function (r, parent, ...a) {
  if (r === 'electron') return electron;
  if (r === 'https' && parent && String(parent.filename).endsWith(path.join('main', 'siteApi.js'))) return https;
  if (r.startsWith('@sentry/')) return stub;
  return realLoad.call(this, r, parent, ...a);
};
test.after(() => { Module._load = realLoad; });

const ctx = require(path.join(ROOT, 'main', 'context.js'));
const mainJs = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
const hosts = new Set(/const ALLOWED_SERVICE_HOSTS = new Set\(\[([^\]]*)\]/.exec(mainJs)[1].match(/'[^']+'/g).map((s) => s.slice(1, -1)));
const { isAllowedServiceHost } = require(path.join(ROOT, 'main', 'siteApi.js'));
for (const [k, v] of Object.entries({ ALLOWED_SERVICE_HOSTS: hosts, isAllowedServiceHost, getSessionPath: () => path.join(tmp, 'session.json'), sessionToken: null, settings: {}, activeDownloads: new Map(), comicsState: { token: '' }, musicState: { token: '' } }))
  Object.defineProperty(ctx, k, { value: v, writable: true, configurable: true });
const session = require(path.join(ROOT, 'main', 'session.js'));
const { validateDeepLink } = require(path.join(ROOT, 'main', 'deepLinks.js'));
const { catalogTokens } = require(path.join(ROOT, 'main', 'comics.js'));
const { signOut } = require(path.join(ROOT, 'main', 'signOut.js'));
require(path.join(ROOT, 'main', 'ipcDownloads.js')).register();

const OWN = 'a'.repeat(64), LINK = 'b'.repeat(64);
const saved = () => new Promise((r) => setTimeout(r, 25));   // newer Electron writes the file a moment later
const onDisk = () => JSON.parse(fs.readFileSync(path.join(tmp, 'session.json'), 'utf8'));
// An empty list stops the download right after the place where the sign-in used to be saved.
const start = (token) => assert.rejects(handlers['start-download']({ sender: { send() { } } }, { files: [] }, token, 'https://www.armgddnbrowser.com/x'), /No files found/);

test('a download link carrying a sign-in does not replace the member\'s own', async () => {
  session.saveSession(OWN); await saved();
  await start(LINK); await saved();
  assert.equal(ctx.sessionToken, OWN); assert.equal(onDisk().token, OWN);
});

test('nor does it sign in a member who is signed out', async () => {
  session.clearSession();
  await start(LINK); await saved();
  assert.ok(!ctx.sessionToken); assert.ok(!fs.existsSync(path.join(tmp, 'session.json')));
});

test('the member\'s own downloads keep their sign-in fresh', async () => {
  session.saveSession(OWN); await saved();
  const old = { ...onDisk(), expiresAt: new Date(Date.now() + 86400000).toISOString() };
  for (const token of [OWN, null]) {
    fs.writeFileSync(path.join(tmp, 'session.json'), JSON.stringify(old));
    await start(token); await saved();
    assert.ok(new Date(onDisk().expiresAt) > new Date(Date.now() + 29 * 86400000)); assert.equal(onDisk().token, OWN);
  }
});

test('comics and music use the member\'s own sign-in first, a link\'s only after it', () => {
  session.saveSession(OWN); ctx.comicsState.token = LINK;
  assert.deepEqual(catalogTokens(LINK), [OWN, LINK]);
  const c = fs.readFileSync(path.join(ROOT, 'main', 'ipcCollections.js'), 'utf8');
  assert.ok(!/State\.token/.test(c), 'downloads use the sign-in the site accepted, not whatever the last link brought');
});

test('only the ARMGDDN site is trusted with a sign-in', () => {
  const link = (h) => 'armgddn://download?manifest=' + encodeURIComponent(`https://${h}/api/app-manifest?remote=x&path=y`) + '&token=' + LINK;
  assert.ok(validateDeepLink(link('www.armgddnbrowser.com')));
  for (const h of ['box.ca', 'whatbox.ca', 'armgddnbrowser.com.evil.example']) { assert.ok(!isAllowedServiceHost(h), h); assert.ok(!validateDeepLink(link(h)), h); }
  const log = fs.readFileSync(path.join(tmp, 'debug.log'), 'utf8');
  assert.ok(!log.includes('bbbb'), 'a refused link leaves no part of its token in the log');
});

test('signing out clears this PC and cancels the sign-in on the site, also when the site is away', async () => {
  for (const a of [200, 'offline', 500]) {
    answer = a; sent.length = 0; session.saveSession(OWN); await saved(); ctx.comicsState.token = LINK; ctx.comicsState.accepted = OWN;
    const p = signOut();
    assert.ok(!ctx.sessionToken && !fs.existsSync(path.join(tmp, 'session.json')), 'signed out here at once');
    assert.ok(!ctx.comicsState.token && !ctx.comicsState.accepted);
    assert.equal(await p, a === 200);
    assert.equal(sent.length, 1); assert.equal(sent[0].method + sent[0].path, 'POST/api/app-signout'); assert.equal(sent[0].headers.Authorization, 'Bearer ' + OWN);
  }
  session.saveSession(OWN); await signOut(); await saved();
  assert.ok(!fs.existsSync(path.join(tmp, 'session.json')), 'a save still under way does not bring the sign-in back');
  sent.length = 0; assert.equal(await signOut(), false); assert.equal(sent.length, 0, 'nothing to cancel');
  assert.ok(/clearSession: signOut,/.test(mainJs), 'the window\'s Logout uses it');
});
