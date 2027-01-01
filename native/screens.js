'use strict';
// Screen updates (docs/SCREENS.md): changed files of renderer/native from the site, used instead of the built-in ones, so a fix to a page or a text
// needs no App release. This is the main-process half: fetching a package, checking it, keeping it, handing its files to the window, and going back to
// the built-in screens when it does not start. Nothing here runs or changes anything while there is no package.
// A package is { payload, sig }: payload is a JSON text { format, app, n, files: { "<path under renderer/native>": "<base64>" } } and sig is an Ed25519
// signature over all of it. These files run with the App's own rights (a look does not), so the key is theirs alone.
const crypto = require('crypto');
const path = require('path');
const { fileURLToPath } = require('url');
const { Readable } = require('stream');

const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEALki/yosnbRsHNnkPbN+hWbjLgLiOvfptiYByjKFSmxY=
-----END PUBLIC KEY-----`;
const FORMAT = 1;
const SIGN_PREFIX = 'armgddn-screens-v1\n';
const MAX_BYTES = 12 * 1024 * 1024;
const MAX_FILES = 200;
const READY_SECONDS = 15;              // after the page has loaded
const LOAD_SECONDS = 25;               // for the page to load at all
const CLOSED_EARLY = 8;
const TYPES = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const VERSION_OK = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const bad = (message) => Object.assign(new Error(message), { kind: 'screens' });

// Only files below renderer/native of a known kind. index.html holds the page's security policy, so it is never replaced; the libraries
// (native/vendor), the preload and the rest of the App are outside this folder.
function pathOk(p) {
  return typeof p === 'string' && p.length <= 120 && /^[A-Za-z0-9_][A-Za-z0-9._-]*(\/[A-Za-z0-9_][A-Za-z0-9._-]*){0,3}$/.test(p) && !p.includes('..') && Object.prototype.hasOwnProperty.call(TYPES, path.posix.extname(p));
}

function readPackage(raw, { app, publicKey = PUBLIC_KEY } = {}) {
  const pack = typeof raw === 'string' ? (raw.length <= MAX_BYTES * 1.1 ? JSON.parse(raw) : null) : raw;
  if (!pack || typeof pack.payload !== 'string' || typeof pack.sig !== 'string') throw bad('not a proper package');
  const bytes = Buffer.from(SIGN_PREFIX + pack.payload, 'utf8');
  if (bytes.length > MAX_BYTES) throw bad('too big');
  const sig = Buffer.from(pack.sig, 'base64');
  let good = false;
  try { good = sig.length === 64 && crypto.verify(null, bytes, crypto.createPublicKey(publicKey), sig); } catch (e) { good = false; }
  if (!good) throw bad('could not be verified');
  const p = JSON.parse(pack.payload);
  if (p.format !== FORMAT) throw bad('needs a newer App');
  if (!VERSION_OK.test(String(p.app)) || p.app !== app) throw bad('made for another App version');
  if (!Number.isInteger(p.n) || p.n < 1) throw bad('has no number');
  const names = p.files && typeof p.files === 'object' ? Object.keys(p.files) : [];
  if (!names.length || names.length > MAX_FILES) throw bad('has no files, or too many');
  const files = new Map();
  for (const f of names) {
    if (!pathOk(f) || typeof p.files[f] !== 'string') throw bad('contains something that is not a screen file');
    files.set(f, { body: Buffer.from(p.files[f], 'base64'), type: TYPES[path.posix.extname(f)] });
  }
  return { n: p.n, files };
}

function createScreens({ get, fs, dir, version, appDir, publicKey = PUBLIC_KEY, log = () => { } }) {
  const packPath = path.join(dir, 'package.json'), statePath = path.join(dir, 'state.json');
  const root = path.join(appDir, 'renderer', 'native');
  let st = { app: version, seen: 0, bad: [], starts: 0 };      // starts: how often the kept package was started without reporting ready
  let active = null;                                            // the package this run uses
  try { const s = JSON.parse(fs.readFileSync(statePath, 'utf8')); if (s && s.app === version) st = { app: version, seen: Number(s.seen) || 0, bad: Array.isArray(s.bad) ? s.bad.filter(Number.isInteger).slice(-50) : [], starts: Number(s.starts) || 0 }; } catch (e) { }

  const write = (p, text) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(p + '.tmp', text); fs.renameSync(p + '.tmp', p); };
  const save = () => { try { write(statePath, JSON.stringify(st)); } catch (e) { log('[Screens] could not save: ' + e.message); } };
  const drop = () => { try { fs.unlinkSync(packPath); } catch (e) { } };
  const kept = () => { try { const raw = fs.readFileSync(packPath, 'utf8'); return readPackage(raw, { app: version, publicKey }); } catch (e) { if (e.code !== 'ENOENT') { log('[Screens] the kept package ' + e.message + '; not used'); drop(); } return null; } };
  const refuse = (n) => { if (!st.bad.includes(n)) st.bad.push(n); st.starts = 0; save(); drop(); };

  // At start, before the window loads. Returns the number in use, or 0 for the built-in screens.
  function begin() {
    const p = kept();
    if (!p) return 0;
    if (st.bad.includes(p.n) || p.n < st.seen) { drop(); return 0; }
    // Twice started and never ready, with the App gone before it could say so (a crash or a hang): enough.
    if (st.starts >= 2) { log('[Screens] ' + p.n + ' did not start twice; back to the built-in screens'); refuse(p.n); return 0; }
    st.starts += 1; st.seen = Math.max(st.seen, p.n); save();
    active = p;
    log('[Screens] using screens ' + p.n + ' (' + p.files.size + ' files)');
    return p.n;
  }
  function ready() { if (active && st.starts) { st.starts = 0; save(); } }
  // Closed by the member before the page was ready: not a fault.
  function closed() { if (active && st.starts) { st.starts -= 1; save(); } }
  function fail(why) { if (!active) return false; log('[Screens] ' + active.n + ' ' + why + '; back to the built-in screens'); refuse(active.n); active = null; return true; }

  // The changed file for an address, or null for everything else.
  function fileFor(url) {
    if (!active) return null;
    let rel;
    try { rel = path.relative(root, fileURLToPath(new URL(url))); } catch (e) { return null; }
    return active.files.get(rel.split(path.sep).join('/')) || null;
  }

  // What the site has for this member; kept for the next start. An answer of 0 means switched off. No answer changes nothing.
  async function refresh() {
    const r = await get('/api/app-screens/' + version, { ttlMs: 0, fresh: true });
    const want = r && Number.isInteger(r.n) ? r.n : -1;
    if (want < 0) return 'unknown';
    const have = kept();
    if (want === 0) { if (have) { drop(); log('[Screens] switched off; built-in screens from the next start'); } return 'off'; }
    if (st.bad.includes(want) || want < st.seen || (have && have.n === want)) return 'same';
    const raw = await get('/api/app-screens/' + version + '/' + want, { ttlMs: 0, fresh: true });
    const p = readPackage(raw, { app: version, publicKey });
    if (p.n !== want) throw bad('is not the one asked for');
    st.starts = 0; save();
    write(packPath, JSON.stringify({ payload: raw.payload, sig: raw.sig }));
    log('[Screens] screens ' + want + ' are here; used from the next start');
    return 'new';
  }
  return { begin, ready, closed, fail, fileFor, refresh, get n() { return active ? active.n : 0; } };
}

// Sounds and videos are asked for in pieces (Range), which a passed-on file request does not answer: they would not play while an update is in use.
const MEDIA = { '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.opus': 'audio/ogg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
function pieceOf(range, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(range || ''));
  if (!m || (!m[1] && !m[2])) return { start: 0, end: size - 1, whole: true };
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])), end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return start < size && start <= end ? { start, end } : null;
}
function mediaReply({ type, size, range, read }) {
  const p = size > 0 ? pieceOf(range, size) : { start: 0, end: -1, whole: true };
  if (!p) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': String(p.end - p.start + 1) };
  if (!p.whole) headers['Content-Range'] = `bytes ${p.start}-${p.end}/${size}`;
  return new Response(p.end < p.start ? null : read(p.start, p.end), { status: p.whole ? 200 : 206, headers });
}

// Puts the changed files under the window's own file: address, so everything the page saved on this PC stays. Only while a package is in use.
// load() loads the page; it is called again with the built-in files when the package fails.
function attach({ screens, win, protocol, net, fs = require('fs'), load, log = () => { }, every = setInterval, stop = clearInterval }) {
  protocol.handle('file', async (req) => {
    const f = screens.fileFor(req.url);
    let file = '';
    try { file = fileURLToPath(new URL(req.url)); } catch (e) { return new Response(null, { status: 404 }); }
    const type = MEDIA[path.extname(file).toLowerCase()], range = type && new Headers(req.headers).get('range');
    if (type && f) return mediaReply({ type, size: f.body.length, range, read: (a, b) => f.body.subarray(a, b + 1) });
    if (type) {
      try { return mediaReply({ type, size: (await fs.promises.stat(file)).size, range, read: (start, end) => Readable.toWeb(fs.createReadStream(file, { start, end })) }); } catch (e) { return new Response(null, { status: 404 }); }
    }
    if (f) return new Response(f.body, { status: 200, headers: { 'Content-Type': f.type, 'Cache-Control': 'no-store' } });
    return net.fetch(req.url, { headers: req.headers, bypassCustomProtocolHandlers: true });
  });
  let over = false, loaded = false, ticks = 0, open = 0, timer = null;
  const end = () => { over = true; stop(timer); };
  const fail = (why, stuck) => {
    if (!screens.fail(why)) return;
    end();
    try { protocol.unhandle('file'); } catch (e) { log('[Screens] ' + e.message); }
    if (win.isDestroyed()) return;
    if (stuck) { try { win.webContents.forcefullyCrashRenderer(); } catch (e) { log('[Screens] ' + e.message); } }   // a frozen page would not let go of the window
    load();
  };
  win.webContents.on('did-finish-load', () => { if (!loaded) { loaded = true; ticks = 0; } });
  win.webContents.on('render-process-gone', () => { if (!over) fail('stopped while starting'); });
  win.on('closed', () => { if (!over) { end(); if (open < CLOSED_EARLY) screens.closed(); } });   // closed after a while without a ready page: counted, it was probably frozen
  // Counted in ticks, so a PC waking from sleep is not mistaken for a page that does not start.
  timer = every(() => { open++; if (!over && ++ticks >= (loaded ? READY_SECONDS : LOAD_SECONDS)) fail('did not start', true); }, 1000);
  return { ready: () => { if (!over) { end(); screens.ready(); } }, broken: () => fail('had a page that broke') };
}

module.exports = { createScreens, attach, pieceOf, mediaReply, readPackage, pathOk, PUBLIC_KEY, SIGN_PREFIX, FORMAT, MAX_BYTES, READY_SECONDS, LOAD_SECONDS };
