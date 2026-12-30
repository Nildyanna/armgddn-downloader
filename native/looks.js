'use strict';
// Looks: whole-App designs fetched from the site, so a new one needs no App update (docs/LOOKS.md). This is the main-process half: which looks this
// member may use, fetching a package, checking its signature, keeping it for offline use, and serving it to the closed frame in the page.
// A package is { payload, sig }: payload is a JSON text { format, id, name, n, html } and sig is an Ed25519 signature over it. The key is for looks only.
const crypto = require('crypto');
const path = require('path');

const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEA1OEdytLrMEsdTZ64JioHsx5dYwIMLJlMljLI0OMfiwA=
-----END PUBLIC KEY-----`;
const SCHEME = 'armgddn-look';
const FORMAT = 1;
const MAX_BYTES = 6 * 1024 * 1024;
const SIGN_PREFIX = 'armgddn-look-v1\n';
const ID_OK = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
// What the frame may do: run its own inline code, and nothing else. No address can be loaded or called from inside it.
const FRAME_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; worker-src 'none'; form-action 'none'; base-uri 'none'; sandbox allow-scripts allow-pointer-lock";
const FRAME_HEADERS = { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': FRAME_CSP, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };

const bad = (message) => Object.assign(new Error(message), { kind: 'look' });

// The look's colours and lettering for the pages the App draws itself. Only plain colours, numbers, names and fonts get through; anything odd = no theme.
const COLOUR = /^#[0-9a-f]{3,8}$/i, FAMILY = /^[A-Za-z][A-Za-z ]{1,30}$/, RANGE = /^U\+[0-9A-F?-]+(,\s*U\+[0-9A-F?-]+)*$/i;
const COLOURS = ['bg', 'panel', 'fg', 'dim', 'line', 'accent', 'onAccent'];
function cleanTheme(t) {
  try {
    const side = (s) => { const out = {}; for (const k of COLOURS) { if (!COLOUR.test(String(s[k]))) throw bad('colour'); out[k] = s[k]; } return out; };
    const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
    if (!FAMILY.test(t.font) || !FAMILY.test(t.head)) return null;
    const fonts = (Array.isArray(t.fonts) ? t.fonts : []).slice(0, 8).filter((f) => f && FAMILY.test(f.family) && /^\d{3}( \d{3,4})?$/.test(f.weight) && /^[A-Za-z0-9+/=]+$/.test(f.data) && f.data.length < 700000)
      .map((f) => ({ family: f.family, weight: f.weight, stretch: /^\d{2,3}% \d{2,3}%$/.test(f.stretch) ? f.stretch : '', range: RANGE.test(f.range) ? f.range : '', data: f.data }));
    return { dark: side(t.dark), light: side(t.light), font: t.font, head: t.head, weight: num(t.weight, 300, 800, 500), headWeight: num(t.headWeight, 300, 900, 700), headStretch: num(t.headStretch, 60, 125, 100), radius: num(t.radius, 0, 28, 10), fonts };
  } catch (e) { return null; }
}

// The look inside a package, or an error: wrong shape, too big, not signed by us, or a different look than asked for.
function readPackage(raw, { id, publicKey = PUBLIC_KEY } = {}) {
  const pack = typeof raw === 'string' ? (raw.length <= MAX_BYTES * 1.1 ? JSON.parse(raw) : null) : raw;
  if (!pack || typeof pack.payload !== 'string' || typeof pack.sig !== 'string') throw bad('This look is not a proper package.');
  const bytes = Buffer.from(SIGN_PREFIX + pack.payload, 'utf8');
  if (bytes.length > MAX_BYTES) throw bad('This look is too big.');
  const sig = Buffer.from(pack.sig, 'base64');
  let good = false;
  try { good = sig.length === 64 && crypto.verify(null, bytes, crypto.createPublicKey(publicKey), sig); } catch (e) { good = false; }
  if (!good) throw bad('This look could not be verified, so it was not used.');
  const look = JSON.parse(pack.payload);
  if (look.format !== FORMAT) throw bad('This look needs a newer ARMGDDN App.');
  if (!ID_OK.test(String(look.id)) || (id && look.id !== id) || !Number.isInteger(look.n) || look.n < 1 || typeof look.html !== 'string') throw bad('This look is not the one asked for.');
  return { id: look.id, name: String(look.name || look.id).slice(0, 40), n: look.n, html: look.html, theme: cleanTheme(look.theme) };
}

function cleanList(data) {
  const list = data && Array.isArray(data.looks) ? data.looks : null;
  if (!list) return null;
  return list.filter((l) => l && ID_OK.test(String(l.id)) && Number.isInteger(l.n) && l.n > 0).slice(0, 40).map((l) => ({ id: l.id, name: String(l.name || l.id).slice(0, 40), n: l.n }));
}

function createLooks({ get, fs, dir, publicKey = PUBLIC_KEY, log = () => { } }) {
  const file = (id) => path.join(dir, id + '.json');
  const statePath = path.join(dir, 'list.json');
  const open = new Map();                     // id -> html being shown
  let state = { looks: [], seen: {} };        // seen: the newest version of each look this PC has had, so an older one is never accepted
  try { const s = JSON.parse(fs.readFileSync(statePath, 'utf8')); state = { looks: cleanList(s) || [], seen: s.seen && typeof s.seen === 'object' ? s.seen : {} }; } catch (e) { /* first time */ }
  const write = (p, text) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(p + '.tmp', text); fs.renameSync(p + '.tmp', p); };
  const save = () => { try { write(statePath, JSON.stringify(state)); } catch (e) { log('[Looks] could not save the list: ' + e.message); } };
  const seenN = (id) => (Object.prototype.hasOwnProperty.call(state.seen, id) ? Number(state.seen[id]) || 0 : 0);
  const kept = (id) => { try { const l = readPackage(fs.readFileSync(file(id), 'utf8'), { id, publicKey }); return l.n >= seenN(id) ? l : null; } catch (e) { return null; } };

  // Which looks this member may use. An answer from the site is the rule, also when it takes one away; with no answer the last list stands.
  async function list() {
    let next = null;
    try { next = cleanList(await get('/api/app-looks', { ttlMs: 0, fresh: true })); } catch (e) { if (e && e.status === 404) next = []; }
    if (!next) return { looks: state.looks, offline: true };
    for (const old of state.looks) if (!next.some((l) => l.id === old.id)) { open.delete(old.id); try { fs.rmSync(file(old.id), { force: true }); } catch (e) { } }
    state = { looks: next, seen: state.seen }; save();
    return { looks: next, offline: false };
  }

  async function openLook(id) {
    const want = ID_OK.test(String(id)) && state.looks.find((l) => l.id === id);
    if (!want) throw bad('This look is not available.');
    let look = kept(id);
    if (!look || look.n < want.n) {
      try {
        const raw = await get('/api/app-looks/' + id + '?n=' + want.n, { ttlMs: 0, fresh: true });
        const fresh = readPackage(raw, { id, publicKey });
        if (fresh.n < seenN(id)) throw bad('This look is older than the one already here, so it was not used.');
        state.seen[id] = fresh.n; save();
        write(file(id), JSON.stringify({ payload: raw.payload, sig: raw.sig }));
        look = fresh;
      } catch (e) { log('[Looks] ' + id + ': ' + (e && e.message)); if (!look) throw e; }   // the kept copy still works without a connection
    }
    open.set(id, look.html);
    return { id, name: look.name, n: look.n, url: SCHEME + '://' + id + '/', theme: look.theme };
  }

  function respond(url) {
    let id = ''; let p = '';
    try { const u = new URL(url); id = u.hostname; p = u.pathname; } catch (e) { }
    const html = p === '/' || p === '' ? open.get(id) : null;
    return html ? { status: 200, body: html, headers: FRAME_HEADERS } : { status: 404, body: '', headers: FRAME_HEADERS };
  }
  return { list, open: openLook, respond };
}

module.exports = { createLooks, cleanTheme, readPackage, cleanList, SCHEME, FORMAT, SIGN_PREFIX, MAX_BYTES, FRAME_CSP, FRAME_HEADERS, PUBLIC_KEY };
