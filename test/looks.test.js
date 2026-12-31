const { test } = require('node:test'); const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const L = require('../native/looks');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const keys = () => { const k = crypto.generateKeyPairSync('ed25519'); return { pub: k.publicKey.export({ type: 'spki', format: 'pem' }), priv: k.privateKey }; };
const K = keys();
const pack = (over = {}, priv = K.priv) => { const payload = JSON.stringify({ format: 1, id: 'my-look', name: 'My look', n: 3, html: '<!DOCTYPE html>hi', ...over }); return { payload, sig: crypto.sign(null, Buffer.from(L.SIGN_PREFIX + payload), priv).toString('base64') }; };
const opt = { id: 'my-look', publicKey: K.pub };
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'looks-'));

test('a signed look opens; an unsigned, changed, foreign, oversized or wrong one is refused', () => {
  assert.equal(L.readPackage(pack(), opt).n, 3);
  const p = pack();
  for (const [why, x] of Object.entries({
    changed: { ...p, payload: p.payload.replace('hi', 'ho') }, unsigned: { payload: p.payload }, 'empty signature': { ...p, sig: '' }, 'someone else': pack({}, keys().priv),
    'another look': pack({ id: 'other-look' }), 'a newer kind': pack({ format: 2 }), 'no number': pack({ n: '3' }), 'a path for a name': pack({ id: '../x' }), 'too big': pack({ html: 'x'.repeat(L.MAX_BYTES) }), nothing: null })) assert.throws(() => L.readPackage(x, opt), undefined, why);
  assert.throws(() => L.readPackage(pack(), { id: 'my-look' }), /verified/, 'the App\'s own key is the default');
});

test('looks are fetched once, work offline, never go back to an older one, and go away when the site takes them away', async () => {
  const d = dir(); let n = 3, listed = [{ id: 'my-look', name: 'My look', n: 3 }], down = false, asked = 0;
  const get = async (p) => { if (down) throw new Error('offline'); if (p === '/api/app-looks') return { looks: listed }; asked++; return pack({ n }); };
  const make = () => L.createLooks({ get, fs, dir: d, publicKey: K.pub });
  let a = make();
  await assert.rejects(a.open('my-look'), /not available/, 'only looks on the list');
  await a.list(); assert.equal((await a.open('my-look')).n, 3); await a.open('my-look'); assert.equal(asked, 1);
  assert.equal(a.respond('armgddn-look://my-look/').body, '<!DOCTYPE html>hi');
  for (const u of ['armgddn-look://my-look/../../x', 'armgddn-look://my-look/list.json', 'armgddn-look://other/', 'nonsense']) assert.ok(['', '<!DOCTYPE html>hi'].includes(a.respond(u).body) && (a.respond(u).status === 404 || new URL(u).pathname === '/'), u);
  down = true; a = make(); assert.equal((await a.list()).offline, true); assert.equal((await a.open('my-look')).n, 3);
  down = false; listed = [{ id: 'my-look', name: 'My look', n: 4 }]; n = 4; await a.list(); assert.equal((await a.open('my-look')).n, 4);
  listed = [{ id: 'my-look', name: 'My look', n: 5 }]; n = 2; await a.list(); assert.equal((await a.open('my-look')).n, 4, 'an old one is ignored, the kept one stays');
  listed = []; await a.list(); await assert.rejects(a.open('my-look')); assert.equal(a.respond('armgddn-look://my-look/').status, 404); assert.ok(!fs.existsSync(path.join(d, 'my-look.json')));
  listed = [{ id: 'my-look', name: 'My look', n: 5 }]; await a.list(); await assert.rejects(a.open('my-look'), /older/, 'also after it was taken away');
});

test('the frame can reach nothing', () => {
  for (const k of ["default-src 'none'", "connect-src 'none'", 'sandbox allow-scripts allow-pointer-lock', "form-action 'none'"]) assert.ok(L.FRAME_CSP.includes(k), k);
  assert.ok(!/allow-same-origin|https?:|armgddn-img/.test(L.FRAME_CSP));
  const f = read('renderer', 'native', 'lookFrame.mjs'); assert.ok(f.includes('sandbox="allow-scripts allow-pointer-lock"') && !f.includes('allow-same-origin'));
  assert.ok(read('native', 'bridge.js').includes("will-frame-navigate"));
});

test('only known requests pass, and what changes something needs a click', async () => {
  const h = await import('../renderer/native/lookHost.mjs');
  for (const bad of [null, 1, 'x', {}, { t: 'constructor' }, { t: '__proto__' }, { t: 'logout' }, { t: 'download' }, { t: 'download', k: '../x' }, { t: 'page', view: 'admin' }, { t: 'dl', k: 'd1', act: 'logout' }, { t: 'keep', data: 'x'.repeat(2001) }, { t: 'section', id: {} }, { t: 'covers', ks: ['http://x'] }]) assert.equal(h.parseRequest(bad), null, JSON.stringify(bad));
  for (const m of [{ t: 'download', k: 't1' }, { t: 'dl', k: 'd2', act: 'cancel' }, { t: 'list', k: 't1' }, { t: 'page', view: 'settings' }]) assert.equal(h.parseRequest(m).needsClick, true, m.t);
  assert.equal(h.parseRequest({ t: 'covers', ks: Array(500).fill('t1'), w: 1e9 }).ks.length, h.MAX_COVERS_ASKED);
  const l = h.limiter(3); assert.deepEqual([l(1), l(2), l(3), l(4), l(1500)], [true, true, true, false, true]);
});

test('a look gets names and numbers, never an address or a path', async () => {
  const h = await import('../renderer/native/lookHost.mjs'); const book = h.keyBook();
  const it = { name: 'Neon Drift v123456 -ARMGDDN', path: 'PC1/Neon Drift', isDir: true, size: 5e9, modTime: '2026-12-01T00:00:00Z', coverArt: { cover: { url: 'https://secret.example/a.jpg' } } };
  const rows = h.titleRows([it, { ...it, name: 'Tidebreak', size: 100 }], { remote: 'PCVR Games', folder: 'PCVR1', book, inList: () => true });
  assert.deepEqual([rows[0].t, rows[0].p, rows[0].c, rows[0].m, rows[0].k], ['Neon Drift', 'PCVR', 1, 1, 't1']);
  assert.ok(!/secret|PCVR1|https/.test(JSON.stringify(rows)));
  assert.equal(h.titleRows([it], { remote: 'PCVR Games', folder: 'PCVR1', book, inList: () => false })[0].k, 't1', 'the same title keeps its key');
  assert.equal(h.titleFacts(book.get('t1'), () => 'd').dl, true); assert.equal(h.titleFacts(book.get('t2'), () => 'd').dl, false, 'a placeholder folder cannot be downloaded');
  const d = h.downloadRows([{ id: 'x', name: 'Neon Drift', status: 'downloading', progress: 41.6, totalSize: 5e9, resumeUrl: 'https://secret.example' }], { book, platform: 'win32', speed: () => '9 MB/s' });
  assert.deepEqual([d[0].pct, d[0].acts], [42, ['pause', 'cancel']]); assert.ok(!/secret/.test(JSON.stringify(d)));
});

test('every look in tools/looks can be built, fits the limit and loads nothing from outside', () => {
  const { html } = require('../tools/looks/make.js'); const root = path.join(__dirname, '..', 'tools', 'looks');
  for (const id of fs.readdirSync(root).filter((f) => fs.existsSync(path.join(root, f, 'look.json')))) {
    const meta = JSON.parse(read('tools', 'looks', id, 'look.json')); assert.equal(meta.id, id); assert.ok(Number.isInteger(meta.n));
    assert.match(read('tools', 'looks', id, 'look.css'), /^:root\{color-scheme:dark/, id + ' is dark by default');
    const h = html(path.join(root, id)); assert.ok(h.length < L.MAX_BYTES); assert.ok(!/(src|href)=["']?https?:|url\(["']?https?:|\bfetch\(|XMLHttpRequest|localStorage/.test(h), id);
  }
});

test('a look brings its colours and lettering for the App\'s own pages, and nothing but plain values gets through', () => {
  const side = { bg: '#111111', panel: '#222222', fg: '#ffffff', dim: '#aaaaaa', line: '#333333', accent: '#ffd400', onAccent: '#111111' };
  const theme = { font: 'Nunito', head: 'Chango', weight: 5000, headWeight: 400, headStretch: 100, radius: 99, dark: side, light: side, fonts: [{ family: 'Nunito', weight: '200 1000', data: 'AAAA', range: 'U+0-FF' }, { family: 'x"}', weight: '400', data: 'AAAA' }, { family: 'Bad', weight: '400', data: 'url(x)' }] };
  const t = L.readPackage(pack({ theme }), opt).theme;
  assert.deepEqual([t.weight, t.radius, t.fonts.length, t.dark.accent], [800, 28, 1, '#ffd400']);
  for (const bad of [undefined, 'x', {}, { ...theme, font: 'a;b' }, { ...theme, dark: { ...side, bg: 'url(http://x)' } }, { ...theme, light: null }]) assert.equal(L.readPackage(pack({ theme: bad }), opt).theme, null);
  for (const id of ['endless-wall', 'breaker', 'little-planet', 'paper-theatre', 'the-gang']) {
    const dir = path.join(__dirname, '..', 'tools', 'looks', id); const m = require('../tools/looks/make.js').theme(dir, JSON.parse(fs.readFileSync(path.join(dir, 'look.json'), 'utf8')).theme);
    const c = L.cleanTheme(m); assert.ok(c && c.fonts.length === m.fonts.length, id); assert.ok(c.fonts.some((f) => f.family === c.font) && c.fonts.some((f) => f.family === c.head), id + ': its fonts are in the package');
  }
});

test('categories and Home\'s own lists reach the look as its filter', async () => {
  const h = await import('../renderer/native/lookHost.mjs');
  assert.deepEqual(h.parseRequest({ t: 'mode', light: true }).light, true); assert.equal(h.parseRequest({ t: 'mode', light: 'yes' }), null);
  for (const view of ['home', 'library', 'mylist', 'downloads']) assert.equal(h.parseRequest({ t: 'page', view }).view, view);
  const book = h.keyBook(); const item = (name, categories) => ({ name, isDir: true, coverArt: { categories } });
  const list = h.categoryFilters([item('A', ['Action']), item('B', ['Action', 'Indie']), item('C', [])], { remote: 'PC Games', folder: '', book, tr: (x) => x });
  assert.deepEqual(list.map((f) => [f.name, f.ks.length]), [['Action', 2], ['Indie', 1]]);
  assert.ok(list.every((f) => f.ks.every((k) => /^t\d+$/.test(k))), 'keys, not names or paths');
  const find = h.homeFinder([{ name: 'Good Game v1.2', isDir: true, _remote: 'PC Games', _folder: '', size: 5 }]);
  assert.equal(find({ remote: 'PC Games', path: 'Good Game v1.2', title: 'Good Game' }).size, 5, 'the library entry, with its size');
});

test('files keep one ending, and a look can open what the App\'s cards open', async () => {
  const h = await import('../renderer/native/lookHost.mjs'); const book = h.keyBook(); const none = () => false;
  const row = (it, remote = 'PC Games', folder = 'PC1/A Game') => h.titleRows([it], { remote, folder, book, inList: none })[0];
  assert.deepEqual(['README.txt', 'part1.rar', 'A Game v12 -ARMGDDN.part2.rar', 'Saga 001.cbz'].map((name) => row({ name, size: 9 }).t), ['README.txt', 'part1.rar', 'A Game.part2.rar', 'Saga 001.cbz']);
  const facts = (it, remote, folder) => h.titleFacts({ item: it, remote, folder }, () => '');
  assert.equal(facts({ name: 'README.txt', size: 9 }, 'PC Games', 'PC1/A').read, true); assert.equal(facts({ name: 'Setup.exe', size: 9 }, 'PC Games', 'PC1/A').read, false);
  assert.equal(facts({ name: 'Moved', isDir: true, size: 0 }, 'PC Games', 'PC1').go, true);
  assert.equal(row({ name: '_password', isDir: true, size: 12 }, 'Pirated PC Apps', '').pw, 1);
  assert.equal(row({ name: 'B', isDir: true, size: 5e9, ofme: { included: true } }).of, 1);
  assert.equal(row({ name: 'B', isDir: true, size: 5e9, firstSeenAt: '2026-12-02T00:00:00Z', modTime: '2026-01-01T00:00:00Z' }).at, Date.parse('2026-12-02T00:00:00Z'), 'Added sorts by the same date as the App');
  for (const t of ['read', 'password', 'goto']) { assert.equal(h.parseRequest({ t, k: 't1' }).needsClick, true); assert.equal(h.parseRequest({ t, k: '../x' }), null); }
  assert.equal(h.parseRequest({ t: 'watch', q: 'ab' }), null); assert.deepEqual([h.parseRequest({ t: 'watch', q: 'abc' }).needsClick, h.parseRequest({ t: 'watchlist' }).needsClick, h.parseRequest({ t: 'forward' }).needsClick], [true, true, false]);
  const list = h.categoryFilters([{ name: 'Old', isDir: true, firstSeenAt: '2026-01-01T00:00:00Z' }, { name: 'New', isDir: true, firstSeenAt: '2026-12-01T00:00:00Z' }], { remote: 'PC Games', folder: 'PC1', book, tr: (x, v) => x.replace('{n}', v ? v.n : ''), newBase: Date.parse('2026-11-01T00:00:00Z') });
  assert.deepEqual(list.map((f) => [f.id, f.name, f.ks.length]), [['*new', 'New for me', 1]]);
});
test('the looks\' Copy link, Download all and speed limit: checked, and only after a click', async () => {
  const H = await import('../renderer/native/lookHost.mjs');
  assert.deepEqual(H.parseRequest({ t: 'speed', n: 12.54 }), { n: 12.5, t: 'speed', needsClick: true });
  for (const n of [-1, NaN, '5', undefined, Infinity]) assert.equal(H.parseRequest({ t: 'speed', n }), null);
  assert.equal(H.parseRequest({ t: 'downloadall', x: 1 }).needsClick, true);
  assert.equal(H.parseRequest({ t: 'copylink', k: '../x' }), null); assert.equal(H.parseRequest({ t: 'copylink', k: 't1' }).needsClick, true);
  const g = { name: 'Neon Drift v1', isDir: true, size: 5e9 };
  for (const [remote, on] of [['PC Games', true], ['PCVR Games', true], ['PC-2', true], ['Testing', false], ['Music', false], ['Pirated PC Apps', false]]) assert.equal(H.titleFacts({ item: g, remote, folder: 'x' }, () => '').link, on, remote);
  const row = H.downloadRows([{ id: 1, name: 'A', status: 'error', autoRetryAt: 0 }], { book: H.keyBook(), platform: 'win32', speed: () => '' })[0]; assert.equal(typeof row.again, 'string');
});
test('the page is told when a failed download tries again by itself', async () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'native', 'bridge.js'), 'utf8'); const at = src.indexOf("'native:downloads'");
  assert.match(src.slice(at, at + 2500), /autoRetry: d\.autoRetry/);
  const H = await import('../renderer/native/lookHost.mjs'); const d = { id: 1, name: 'A', status: 'error', eta: '4m', autoRetry: { phase: 'wait', at: 400000, tryNumber: 2, kind: 'network' } };
  const row = H.downloadRows([d], { book: H.keyBook(), platform: 'win32', speed: () => '', now: 160000 })[0]; assert.match(row.again, /again in 4 min/); assert.equal(row.eta, '');
});
