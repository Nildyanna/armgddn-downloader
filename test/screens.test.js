const test = require('node:test'), assert = require('node:assert'), crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path'), { pathToFileURL } = require('url');
const S = require('../native/screens');
const { sortChanges, makePackage, nextLevels } = require('../tools/screens');
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const PUB = publicKey.export({ type: 'spki', format: 'pem' }), V = '7.43.0', appDir = path.join(os.tmpdir(), 'the app');
const pack = (n, files = { 'app.mjs': 'new' }, more = {}, key = privateKey) => { const payload = JSON.stringify({ format: 1, app: V, n, files: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, Buffer.from(v).toString('base64')])), ...more }); return { payload, sig: crypto.sign(null, Buffer.from(S.SIGN_PREFIX + payload), key).toString('base64') }; };
function setup(dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screens-')), version = V) {
  const s = { dir, offer: 0, packs: {}, asked: [] };
  s.start = (v = version) => S.createScreens({ fs, dir, version: v, appDir, publicKey: PUB, get: async (p) => { s.asked.push(p); if (s.down) throw new Error('offline'); const m = p.match(/^\/api\/app-screens\/[\d.]+\/(\d+)$/); return m ? s.packs[m[1]] : { success: true, n: s.offer }; } });
  return s;
}
const url = (f) => pathToFileURL(path.join(appDir, 'renderer', 'native', ...f.split('/'))).href;

test('a package is fetched now and used from the next start; only its own files are changed', async () => {
  const s = setup(); let a = s.start();
  assert.equal(a.begin(), 0); assert.equal(a.fileFor(url('app.mjs')), null);
  s.offer = 1; s.packs[1] = pack(1, { 'app.mjs': 'new', 'i18n/de.json': '{}' });
  assert.equal(await a.refresh(), 'new'); assert.equal(a.n, 0, 'not in the middle of a session');
  a = s.start(); assert.equal(a.begin(), 1); a.ready();
  assert.equal(String(a.fileFor(url('app.mjs')).body), 'new'); assert.equal(a.fileFor(url('app.mjs')).type, 'text/javascript');
  assert.equal(a.fileFor(url('i18n/de.json')).type, 'application/json');
  for (const f of ['native.css', '../index.html', 'index.html']) assert.equal(a.fileFor(url(f)), null, f);
  assert.equal(a.fileFor('file:///etc/app.mjs'), null); assert.equal(a.fileFor('nonsense'), null);
  assert.equal(await a.refresh(), 'same'); assert.equal(s.asked.filter((p) => p.endsWith('/1')).length, 1, 'not fetched twice');
});

test('forged, changed, old, wrong-version and odd packages are refused', async () => {
  const other = crypto.generateKeyPairSync('ed25519').privateKey, read = (p) => S.readPackage(p, { app: V, publicKey: PUB });
  assert.equal(read(pack(1)).n, 1);
  assert.throws(() => read(pack(1, undefined, {}, other)), /verified/);
  const p = pack(1); assert.throws(() => read({ ...p, payload: p.payload.replace('"n":1', '"n":2') }), /verified/);
  assert.throws(() => read(pack(1, undefined, { app: '7.42.0' })), /another App version/);
  assert.throws(() => read(pack(0)), /number/); assert.throws(() => read(pack(1, {})), /no files/);
  for (const f of ['index.html', '../app.mjs', 'a/../../b.js', '/app.mjs', 'C:\\x.js', 'x.exe', 'x.node', '.hidden.js', 'a//b.js', '__proto__']) assert.equal(S.pathOk(f), false, f);
  assert.throws(() => read(pack(1, { 'index.html': 'x' })), /not a screen file/);
  assert.throws(() => read(null)); assert.throws(() => S.readPackage(pack(1), { app: V }), /verified/, 'only the real key counts in the App');
  const s = setup(); s.offer = 1; s.packs[1] = pack(1, undefined, {}, other);
  await assert.rejects(s.start().refresh(), /verified/); assert.equal(s.start().begin(), 0);
  s.packs[1] = pack(2); await assert.rejects(s.start().refresh(), /not the one/);
});

test('a copy changed on this PC is thrown away', async () => {
  const s = setup(); s.offer = 1; s.packs[1] = pack(1); await s.start().refresh();
  const f = path.join(s.dir, 'package.json'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(Buffer.from('new').toString('base64'), Buffer.from('bad').toString('base64')));
  assert.equal(s.start().begin(), 0); assert.equal(fs.existsSync(f), false);
});

test('one that does not start is never tried again here, a newer one is', async () => {
  const s = setup(); s.offer = 1; s.packs[1] = pack(1); s.packs[2] = pack(2); await s.start().refresh();
  const a = s.start(); a.begin(); assert.equal(a.fail('did not start'), true); assert.equal(a.n, 0); assert.equal(a.fileFor(url('app.mjs')), null);
  assert.equal(a.fail('again'), false);
  assert.equal(await s.start().refresh(), 'same'); assert.equal(s.start().begin(), 0);
  s.offer = 2; assert.equal(await s.start().refresh(), 'new'); assert.equal(s.start().begin(), 2);
});

test('an App that dies twice while starting goes back; closing it early is no fault', async () => {
  const s = setup(); s.offer = 1; s.packs[1] = pack(1); await s.start().refresh();
  for (let i = 0; i < 4; i++) { const a = s.start(); assert.equal(a.begin(), 1); a.closed(); }
  assert.equal(s.start().begin(), 1); assert.equal(s.start().begin(), 1); assert.equal(s.start().begin(), 0);
});

test('switched off, no connection, and an App update', async () => {
  const s = setup(); s.offer = 2; s.packs[2] = pack(2); await s.start().refresh(); s.start().begin();
  s.down = true; await assert.rejects(s.start().refresh()); { const a = s.start(); assert.equal(a.begin(), 2); a.ready(); } s.down = false;
  s.offer = 1; s.packs[1] = pack(1); assert.equal(await s.start().refresh(), 'same', 'never an older one');
  s.offer = 0; assert.equal(await s.start().refresh(), 'off'); assert.equal(s.start().begin(), 0);
  s.offer = 3; s.packs[3] = pack(3); await s.start().refresh(); assert.equal(s.start('7.44.0').begin(), 0, 'another App version starts from its own screens');
});

function window_() { const on = {}, w = { on: (e, f) => { on[e] = f; }, isDestroyed: () => false, webContents: { on: (e, f) => { on[e] = f; }, forcefullyCrashRenderer: () => { on.killed(); } } }; return { w, on }; }
async function attached() {
  const s = setup(); s.offer = 1; s.packs[1] = pack(1); await s.start().refresh(); const screens = s.start(); screens.begin();
  const { w, on } = window_(); const out = { loads: 0, killed: 0, handled: false, on, screens, dir: s.dir }; on.killed = () => { out.killed++; };
  out.ctl = S.attach({ screens, win: w, load: () => { out.loads++; }, net: { fetch: async () => 'builtin' }, every: (f) => { out.tick = f; return 1; }, stop: () => { out.stopped = true; },
    protocol: { handle: (n, f) => { assert.equal(n, 'file'); out.handled = true; out.serve = f; }, unhandle: () => { out.handled = false; } } });
  return out;
}
test('the built-in screens come back when the page does not report, dies or breaks', async () => {
  let a = await attached(); assert.equal(await (await a.serve({ url: url('app.mjs'), headers: {} })).text(), 'new'); assert.equal(await a.serve({ url: url('native.css'), headers: {} }), 'builtin');
  a.on['did-finish-load'](); for (let i = 0; i < 14; i++) a.tick(); assert.equal(a.loads, 0); a.tick(); assert.equal(a.loads, 1); assert.equal(a.handled, false); assert.equal(a.screens.n, 0);
  a = await attached(); for (let i = 0; i < 25; i++) a.tick(); assert.equal(a.loads, 1, 'never loaded at all'); assert.equal(a.killed, 1, 'a frozen page is ended first');
  for (const [secs, left] of [[3, 0], [12, 1]]) { a = await attached(); for (let i = 0; i < secs; i++) a.tick(); a.on.closed(); assert.equal(JSON.parse(fs.readFileSync(path.join(a.dir, 'state.json'))).starts, left, 'closed after ' + secs + ' s'); }
  a = await attached(); a.on['render-process-gone'](); assert.equal(a.loads, 1);
  a = await attached(); a.ctl.ready(); assert.equal(a.stopped, true); for (let i = 0; i < 99; i++) a.tick(); a.on['render-process-gone'](); assert.equal(a.loads, 0, 'a crash later is not the start'); assert.equal(a.screens.n, 1);
  a.ctl.broken(); assert.equal(a.loads, 1, 'a page that breaks later still brings them back');
});

test('sounds and videos are still answered in pieces', async () => {
  const a = await attached(), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'screens-m-')), 'My clip #1.mp4'); fs.writeFileSync(f, '0123456789');
  const ask = async (range, file = f) => { const r = await a.serve({ url: pathToFileURL(file).href, headers: range ? { Range: range } : {} }); return [r.status, r.headers.get('content-range'), r.status < 300 ? await r.text() : '']; };
  assert.deepEqual(await ask(''), [200, null, '0123456789']); assert.deepEqual(await ask('bytes=0-'), [206, 'bytes 0-9/10', '0123456789']);
  assert.deepEqual(await ask('bytes=3-5'), [206, 'bytes 3-5/10', '345']); assert.deepEqual(await ask('bytes=-2'), [206, 'bytes 8-9/10', '89']);
  assert.deepEqual(await ask('bytes=8-99'), [206, 'bytes 8-9/10', '89']); assert.equal((await ask('bytes=10-'))[0], 416); assert.equal((await ask('', f + 'x.mp4'))[0], 404);
});

test('the tool: what may go out, who gets it, and a package the App takes', () => {
  assert.deepEqual(sortChanges(['renderer/native/app.mjs', 'renderer/native/i18n/de.json', 'test/x.js', 'docs/A.md', 'CHANGELOG.md', 'main.js', 'renderer/native/index.html', 'renderer/whats-new.json', 'package.json', 'native/screens.js', 'preload-native.js']),
    { files: ['app.mjs', 'i18n/de.json'], blocked: ['main.js', 'renderer/native/index.html', 'renderer/whats-new.json', 'package.json', 'native/screens.js', 'preload-native.js'] });
  let l = nextLevels({ '7.42.0': { owner: 9 } }, V, 'owner', 1); assert.deepEqual(l, { '7.42.0': { owner: 9 }, [V]: { owner: 1 } });
  l = nextLevels(l, V, 'everyone', 1); l = nextLevels(l, V, 'owner', 2); assert.deepEqual(l[V], { owner: 2, staff: 1, everyone: 1 });
  assert.deepEqual(nextLevels(l, V, 'staff', 2)[V], { owner: 2, staff: 2, everyone: 1 }); assert.deepEqual(nextLevels(l, V, 'off', 2)[V], {});
  const p = makePackage({ app: V, n: 1, files: ['a.css'], read: () => Buffer.from('x'), key: privateKey }); assert.equal(String(S.readPackage(p, { app: V, publicKey: PUB }).files.get('a.css').body), 'x');
});
