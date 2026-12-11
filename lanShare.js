'use strict';
// Share downloads between PCs on the same home network (George, Dec 11 2026). No Electron in here, so all of it is tested with node --test;
// main/lanShare.js connects it to the App (settings, download records, the downloader).
//
// Security design (this opens a port on members' PCs):
// - Off by default. Only PCs paired with a one-time code (8 characters, 5 minutes, 3 tries) can talk to each other.
// - Pairing: X25519 key exchange; the shared key is derived from the exchange AND the code (scrypt over the transcript), and each side proves
//   it with an HMAC before anything is stored. Someone who only listens learns nothing; someone in the middle must know the code at that moment,
//   and a wrong guess costs one of the three tries.
// - After pairing every request and every answer is encrypted and authenticated with AES-256-GCM under keys derived from the pair key and a
//   fresh nonce; requests also carry a timestamp, and a nonce is accepted once (no replay). File names never cross the network in the clear.
// - Only private LAN addresses (RFC 1918, link-local, loopback) are answered; everything else is dropped on connect. Failed requests from one
//   address block it for 10 minutes; connections, request sizes and running copies are capped.
// - Read-only: the server only streams files listed in the App's own records of finished downloads, after strict path checks (no "..", no
//   absolute paths, no symlinks, real path inside the download folder, same size).
// - Discovery: a UDP probe carries only random tags that a paired PC can check with its key; unpaired devices learn no titles and no PC names.
const crypto = require('crypto');
const dgram = require('dgram');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const PROTO = 1;
const TCP_PORT = 47630;
const UDP_PORT = 47631;
const MAGIC = 'armgddn-lan';
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no I, L, O, 0, 1
const CODE_LEN = 8;
const CODE_TTL_MS = 5 * 60 * 1000;
const CODE_TRIES = 3;
const TS_WINDOW_MS = 5 * 60 * 1000;
const MAX_BODY = 2 * 1024 * 1024;     // a "have" question lists every file of a download (up to 5000)
const FRAME_DATA = 256 * 1024;
const MAX_FRAME = FRAME_DATA + 64;
const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 96 * 1024 * 1024 };
const ID_RE = /^[0-9a-f]{32}$/;
const HEX32_RE = /^[0-9a-f]{32}$/;

// ---- Addresses ----
function ipv4Parts(ip) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!m) return null;
  const p = m.slice(1).map(Number);
  return p.every((n) => n <= 255) ? p : null;
}
// Private LAN addresses only: 10/8, 172.16/12, 192.168/16, 169.254/16 (link-local), 127/8 (this PC, for tests), and IPv6 ::1, fe80::/10, fc00::/7.
// Tailscale/CGNAT (100.64/10) and every public address are refused.
function isPrivateAddress(raw) {
  let ip = String(raw || '').trim().toLowerCase();
  if (!ip) return false;
  const pct = ip.indexOf('%'); if (pct >= 0) ip = ip.slice(0, pct);
  if (ip.startsWith('::ffff:') && ipv4Parts(ip.slice(7))) ip = ip.slice(7);
  const p = ipv4Parts(ip);
  if (p) {
    return p[0] === 10 || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) || (p[0] === 169 && p[1] === 254) || p[0] === 127;
  }
  if (!ip.includes(':')) return false;
  if (ip === '::1') return true;
  const first = parseInt(ip.split(':')[0] || '0', 16);
  if (!Number.isFinite(first)) return false;
  return (first & 0xffc0) === 0xfe80 || (first & 0xfe00) === 0xfc00;
}

// The directed broadcast address of every private IPv4 network this PC is on, plus 255.255.255.255.
function broadcastTargets(ifaces = os.networkInterfaces()) {
  const out = new Set(['255.255.255.255']);
  for (const list of Object.values(ifaces || {})) {
    for (const a of list || []) {
      if (!a || a.internal || a.family !== 'IPv4' && a.family !== 4) continue;
      const ip = ipv4Parts(a.address), mask = ipv4Parts(a.netmask);
      if (!ip || !mask || !isPrivateAddress(a.address) || ip[0] === 127) continue;
      out.add(ip.map((n, i) => (n & mask[i]) | (~mask[i] & 255)).join('.'));
    }
  }
  return [...out];
}

// ---- Codes ----
function newCode(rand = crypto.randomInt) {
  let s = '';
  for (let i = 0; i < CODE_LEN; i++) s += CODE_ALPHABET[rand(CODE_ALPHABET.length)];
  return s;
}
function formatCode(c) { return String(c || '').slice(0, 4) + '-' + String(c || '').slice(4); }
// What the member typed, as the 8 code characters, or null. Spaces, dashes and lower case are fine.
function normalizeCode(input) {
  const s = String(input == null ? '' : input).toUpperCase().replace(/[\s-]+/g, '');
  if (s.length !== CODE_LEN) return null;
  for (const ch of s) if (!CODE_ALPHABET.includes(ch)) return null;
  return s;
}

// ---- Paths ----
// A file name from a download record or a request, as a safe relative path ('a/b.7z'), or null: no absolute paths, drive letters, '..',
// empty or control-character parts.
function safeRelPath(name) {
  if (typeof name !== 'string' || !name || name.length > 1000) return null;
  if (/[\u0000-\u001f]/.test(name)) return null;
  const s = name.replace(/\\/g, '/');
  if (s.startsWith('/') || /^[a-zA-Z]:/.test(s)) return null;
  const parts = s.split('/');
  if (parts.some((p) => !p || p === '.' || p === '..' || /^[a-zA-Z]:$/.test(p))) return null;
  return parts.join('/');
}

// The file on disk for one file of a finished download, or null when anything is off. Symlinks anywhere are refused by comparing real paths.
function resolveServedFile(downloadDir, name, size, fsx = fs) {
  try {
    const rel = safeRelPath(name);
    if (!rel || typeof downloadDir !== 'string' || !path.isAbsolute(downloadDir)) return null;
    const want = Number(size);
    if (!Number.isSafeInteger(want) || want <= 0) return null;
    const base = path.resolve(downloadDir);
    const full = path.resolve(base, ...rel.split('/'));
    const prefix = base.endsWith(path.sep) ? base : base + path.sep;
    if (!full.startsWith(prefix)) return null;
    const realBase = fsx.realpathSync(base);
    const realFull = fsx.realpathSync(full);
    const realPrefix = realBase.endsWith(path.sep) ? realBase : realBase + path.sep;
    if (!realFull.startsWith(realPrefix)) return null;
    if (path.relative(realBase, realFull).split(path.sep).join('/') !== path.relative(base, full).split(path.sep).join('/')) return null;
    const st = fsx.lstatSync(full);
    if (!st.isFile() || st.isSymbolicLink() || st.size !== want) return null;
    return { path: realFull, size: want };
  } catch (e) { return null; }
}

// ---- Records: which finished downloads this PC offers ----
// records: [{ itemKey, remotePath, name, downloadDir, files: [{ name, size, md5 }] }]. A request names the download by itemKey or remotePath
// (both come from the site's manifest) and each file by name and size; a checksum, when both sides have one, must match too.
const MD5_RE = /^[0-9a-f]{32}$/i;
const md5Of = (f) => (f && MD5_RE.test(String(f.md5 || '')) ? String(f.md5).toLowerCase() : '');
function sameItem(rec, want) {
  if (!rec || !want) return false;
  const k = String(want.itemKey || ''), r = String(want.remotePath || '');
  return (!!k && String(rec.itemKey || '') === k) || (!!r && String(rec.remotePath || '') === r);
}
function recordFile(rec, f) {
  if (!rec || !Array.isArray(rec.files) || !f) return null;
  const name = safeRelPath(String(f.name || ''));
  const size = Number(f.size);
  if (!name || !Number.isSafeInteger(size) || size <= 0) return null;
  const hit = rec.files.find((x) => x && safeRelPath(String(x.name || '')) === name && Number(x.size) === size);
  if (!hit) return null;
  const a = md5Of(hit), b = md5Of(f);
  if (a && b && a !== b) return null;
  return hit;
}
function findRecordFile(records, want, file) {
  for (const rec of Array.isArray(records) ? records : []) {
    if (!sameItem(rec, want)) continue;
    const hit = recordFile(rec, file);
    if (hit) return { record: rec, file: hit };
  }
  return null;
}
// The names of the wanted files this PC has (checked on disk), at most 5000.
function matchHave(records, want, fsx = fs) {
  const out = [];
  const files = Array.isArray(want && want.files) ? want.files.slice(0, 5000) : [];
  for (const f of files) {
    const hit = findRecordFile(records, want, f);
    if (hit && resolveServedFile(hit.record.downloadDir, hit.file.name, hit.file.size, fsx)) out.push(String(f.name));
  }
  return out;
}
// Which paired PC to copy from: the one that has the most of the download's files (ties: the first that answered).
function choosePeer(answers) {
  let best = null;
  for (const a of Array.isArray(answers) ? answers : []) {
    if (!a || !a.peer || !Array.isArray(a.have) || !a.have.length) continue;
    if (!best || a.have.length > best.have.length) best = a;
  }
  return best;
}

// ---- Crypto ----
const b64 = (buf) => Buffer.from(buf).toString('base64');
const unb64 = (s) => Buffer.from(String(s || ''), 'base64');
function hkdf(key, salt, info, len = 32) { return Buffer.from(crypto.hkdfSync('sha256', key, salt, Buffer.from(info), len)); }
function seal(key, aad, plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(aad));
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, body, c.getAuthTag()]);
}
function open(key, aad, buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 28) throw new Error('bad box');
  const d = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12));
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(buf.subarray(buf.length - 16));
  return Buffer.concat([d.update(buf.subarray(12, buf.length - 16)), d.final()]);
}
const sealJson = (key, aad, obj) => seal(key, aad, Buffer.from(JSON.stringify(obj)));
const openJson = (key, aad, buf) => JSON.parse(open(key, aad, buf).toString('utf8'));
const reqKey = (k, nonce) => hkdf(k, Buffer.from(nonce, 'hex'), 'armgddn-lan req v1');
const resKey = (k, nonce) => hkdf(k, Buffer.from(nonce, 'hex'), 'armgddn-lan res v1');
const reqAad = (from, to, ts, nonce) => `${PROTO}|${from}|${to}|${ts}|${nonce}`;
const tag = (key, text) => crypto.createHmac('sha256', key).update(text).digest('hex').slice(0, 32);
function sameHex(a, b) {
  const x = Buffer.from(String(a || ''), 'utf8'), y = Buffer.from(String(b || ''), 'utf8');
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

// File frames: [4-byte length][AES-GCM box of (1 flag byte + data)], counter nonces under a per-request key. Flag 1 = the last frame, so a
// cut-off stream is noticed instead of being taken as a short file.
function frameIv(n) { const iv = Buffer.alloc(12); iv.writeBigUInt64BE(BigInt(n), 4); return iv; }
function sealFrame(key, nonce, n, last, data) {
  const c = crypto.createCipheriv('aes-256-gcm', key, frameIv(n));
  c.setAAD(Buffer.from('frame|' + nonce));
  const body = Buffer.concat([c.update(Buffer.from([last ? 1 : 0])), c.update(data || Buffer.alloc(0)), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(4); head.writeUInt32BE(body.length, 0);
  return Buffer.concat([head, body]);
}
class FrameReader {
  constructor(key, nonce) { this.key = key; this.nonce = nonce; this.n = 0; this.buf = Buffer.alloc(0); this.ended = false; }
  // Feeds received bytes; returns the plain data chunks they completed. Throws on a forged, reordered or oversized frame.
  push(chunk) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    const out = [];
    while (this.buf.length >= 4) {
      const len = this.buf.readUInt32BE(0);
      if (len < 17 || len > MAX_FRAME) throw new Error('bad frame');
      if (this.buf.length < 4 + len) break;
      if (this.ended) throw new Error('data after the last frame');
      const box = this.buf.subarray(4, 4 + len);
      this.buf = this.buf.subarray(4 + len);
      const d = crypto.createDecipheriv('aes-256-gcm', this.key, frameIv(this.n++));
      d.setAAD(Buffer.from('frame|' + this.nonce));
      d.setAuthTag(box.subarray(box.length - 16));
      const plain = Buffer.concat([d.update(box.subarray(0, box.length - 16)), d.final()]);
      if (plain[0] === 1) this.ended = true;
      if (plain.length > 1) out.push(plain.subarray(1));
    }
    return out;
  }
}

// Each nonce is accepted once within the time window.
class ReplayGuard {
  constructor(windowMs = TS_WINDOW_MS) { this.windowMs = windowMs; this.seen = new Map(); }
  check(ts, nonce, now = Date.now()) {
    const t = Number(ts);
    if (!Number.isFinite(t) || Math.abs(now - t) > this.windowMs) return false;
    if (!HEX32_RE.test(String(nonce || '')) || this.seen.has(nonce)) return false;
    return true;
  }
  remember(nonce, now = Date.now()) {
    this.seen.set(nonce, now + 2 * this.windowMs);
    if (this.seen.size <= 5000) return;
    for (const [k, exp] of this.seen) if (exp < now) this.seen.delete(k);
    // still full (a flood of valid requests): drop the oldest; their timestamps are about to fall out of the window anyway
    for (const k of this.seen.keys()) { if (this.seen.size <= 4000) break; this.seen.delete(k); }
  }
}

// Failed requests per address: 10 in a minute blocks that address for 10 minutes.
class Limiter {
  constructor(max = 10, windowMs = 60000, blockMs = 600000) { this.max = max; this.windowMs = windowMs; this.blockMs = blockMs; this.hits = new Map(); this.blocked = new Map(); }
  isBlocked(ip, now = Date.now()) { const u = this.blocked.get(ip); if (u && u > now) return true; if (u) this.blocked.delete(ip); return false; }
  fail(ip, now = Date.now()) {
    const list = (this.hits.get(ip) || []).filter((t) => now - t < this.windowMs);
    list.push(now);
    this.hits.set(ip, list);
    if (list.length >= this.max) { this.blocked.set(ip, now + this.blockMs); this.hits.delete(ip); }
    if (this.hits.size > 1000) this.hits.clear();
  }
}

// ---- Pairing ----
function x25519() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('x25519');
  return { privateKey, pub: publicKey.export({ format: 'der', type: 'spki' }).subarray(-32) };
}
function x25519Shared(privateKey, peerPub) {
  const raw = unb64(peerPub);
  if (raw.length !== 32) throw new Error('bad key');
  const der = Buffer.concat([Buffer.from('302a300506032b656e032100', 'hex'), raw]);
  const publicKey = crypto.createPublicKey({ key: der, format: 'der', type: 'spki' });
  const s = crypto.diffieHellman({ privateKey, publicKey });
  if (s.every((b) => b === 0)) throw new Error('bad key');
  return s;
}
function transcript(t) {
  return crypto.createHash('sha256').update(['armgddn-lan-pair-v1', t.aId, t.bId, t.aPub, t.bPub, t.aN, t.bN].join('|')).digest();
}
function scryptAsync(code, salt) {
  return new Promise((resolve, reject) => crypto.scrypt(code, salt, 32, SCRYPT, (e, k) => (e ? reject(e) : resolve(k))));
}
// The pair key, and each side's proof that it knows the code. scrypt makes every guess at the code slow, on top of the 3 tries.
async function pairKeys(shared, code, t) {
  const T = transcript(t);
  const codeKey = await scryptAsync(code, T);
  const key = hkdf(shared, codeKey, 'armgddn-lan key v1|' + T.toString('hex'));
  return { key, proofA: tag(key, 'A|' + T.toString('hex')), proofB: tag(key, 'B|' + T.toString('hex')) };
}

// ---- Small HTTP helpers ----
function readBody(req, max = MAX_BODY) {
  return new Promise((resolve, reject) => {
    const parts = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > max) { reject(new Error('too big')); req.destroy(); return; } parts.push(c); });
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });
}
const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 60) || 'PC';

// ---- The server (the PC that has the files) ----
// opts: { me: {id, name}, getPeers() -> [{id, name, key}], records() -> records, pairing: { active() -> {code, expiresAt, tries} | null,
//   onFail(), onPaired(peer) }, log, fsx, maxStreams }
function createServer(opts) {
  const o = opts || {};
  const log = typeof o.log === 'function' ? o.log : () => { };
  const fsx = o.fsx || fs;
  const guard = new ReplayGuard();
  const limiter = new Limiter();
  const pairSessions = new Map();   // sid -> { t, priv, shared, at }
  let streams = 0;
  const maxStreams = o.maxStreams || 6;
  let pair1Count = [];

  const deny = (res, ip, code = 401) => { if (ip) limiter.fail(ip); res.writeHead(code, { 'Connection': 'close' }); res.end(); };

  async function handlePair(req, res, ip, url) {
    const p = o.pairing && o.pairing.active ? o.pairing.active() : null;
    if (!p) return deny(res, ip, 404);
    const now = Date.now();
    pair1Count = pair1Count.filter((t) => now - t < 60000);
    let body;
    try { body = JSON.parse((await readBody(req, 4096)).toString('utf8')); } catch (e) { return deny(res, ip, 400); }
    if (url === '/pair1') {
      pair1Count.push(now);
      if (pair1Count.length > 10) return deny(res, ip, 429);
      if (!body || body.v !== PROTO || !ID_RE.test(String(body.id || '')) || !HEX32_RE.test(String(body.n || '')) || unb64(body.pub).length !== 32) return deny(res, ip, 400);
      const eph = x25519();
      const sid = crypto.randomBytes(16).toString('hex');
      const t = { aId: o.me.id, bId: String(body.id), aPub: b64(eph.pub), bPub: String(body.pub), aN: crypto.randomBytes(16).toString('hex'), bN: String(body.n) };
      let shared;
      try { shared = x25519Shared(eph.privateKey, t.bPub); } catch (e) { return deny(res, ip, 400); }
      for (const [k, s] of pairSessions) if (now - s.at > 30000) pairSessions.delete(k);
      if (pairSessions.size > 4) return deny(res, ip, 429);
      pairSessions.set(sid, { t, shared, at: now, ip });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ v: PROTO, sid, id: t.aId, pub: t.aPub, n: t.aN }));
    }
    if (url === '/pair2') {
      const s = pairSessions.get(String(body && body.sid || ''));
      if (!s || s.ip !== ip || now - s.at > 30000) return deny(res, ip, 400);
      pairSessions.delete(String(body.sid));
      const k = await pairKeys(s.shared, p.code, s.t);
      if (!sameHex(body.proof, k.proofB)) {
        log('[LanShare] a pairing try used a wrong code');
        try { o.pairing.onFail(); } catch (e) { }
        return deny(res, ip, 403);
      }
      let theirName = 'PC';
      try { theirName = cleanName(openJson(k.key, 'pair-name-b', unb64(body.box)).name); } catch (e) { return deny(res, ip, 400); }
      const peer = { id: s.t.bId, name: theirName, key: k.key, addr: ip, port: 0, pairedAt: now };
      try { o.pairing.onPaired(peer); } catch (e) { }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ proof: k.proofA, box: b64(sealJson(k.key, 'pair-name-a', { name: o.me.name })) }));
    }
    return deny(res, ip, 404);
  }

  async function handleApi(req, res, ip) {
    const from = String(req.headers['x-al-peer'] || '');
    const ts = String(req.headers['x-al-ts'] || '');
    const nonce = String(req.headers['x-al-nonce'] || '');
    const peer = ID_RE.test(from) ? (o.getPeers() || []).find((p) => p && p.id === from) : null;
    if (!peer || !guard.check(ts, nonce)) { req.resume(); return deny(res, ip); }
    let msg;
    try { msg = openJson(reqKey(peer.key, nonce), reqAad(from, o.me.id, ts, nonce), await readBody(req)); } catch (e) { return deny(res, ip); }
    guard.remember(nonce);
    const rk = resKey(peer.key, nonce);
    const reply = (obj) => { const box = sealJson(rk, 'res|' + nonce, obj); res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'x-al-kind': 'json', 'Content-Length': box.length }); res.end(box); };
    const op = msg && msg.op;
    if (op === 'hello') return reply({ ok: true, name: o.me.name, v: PROTO });
    if (op === 'have') return reply({ ok: true, name: o.me.name, have: matchHave(o.records(), msg, fsx) });
    if (op !== 'get') return reply({ ok: false, error: 'unknown' });
    const hit = findRecordFile(o.records(), msg, msg.file);
    const served = hit ? resolveServedFile(hit.record.downloadDir, hit.file.name, hit.file.size, fsx) : null;
    if (!served) return reply({ ok: false, error: 'missing' });
    if (streams >= maxStreams) return reply({ ok: false, error: 'busy' });
    streams++;
    let closed = false;
    const finish = () => { if (!closed) { closed = true; streams--; } };
    res.on('close', finish);
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'x-al-kind': 'file', 'x-al-size': String(served.size) });
    log(`[LanShare] sending a file to ${peer.name}`);
    const rs = fsx.createReadStream(served.path, { highWaterMark: FRAME_DATA });
    let n = 0, sent = 0;
    rs.on('data', (chunk) => {
      sent += chunk.length;
      if (!res.write(sealFrame(rk, nonce, n++, false, chunk))) { rs.pause(); res.once('drain', () => rs.resume()); }
    });
    rs.on('end', () => {
      if (sent !== served.size) { res.destroy(); return; }   // the file changed while it was read: no last frame, the other PC falls back
      res.end(sealFrame(rk, nonce, n++, true, null));
    });
    rs.on('error', () => res.destroy());
    res.on('close', () => rs.destroy());
  }

  const server = http.createServer((req, res) => {
    const ip = String(req.socket.remoteAddress || '');
    if (!isPrivateAddress(ip) || limiter.isBlocked(ip)) { req.socket.destroy(); return; }
    const url = String(req.url || '');
    if (req.method !== 'POST') return deny(res, ip, 405);
    const run = url === '/pair1' || url === '/pair2' ? handlePair(req, res, ip, url) : url === '/v1' ? handleApi(req, res, ip) : Promise.resolve(deny(res, ip, 404));
    run.catch(() => { try { deny(res, ip, 500); } catch (e) { } });
  });
  server.maxConnections = 32;
  server.headersTimeout = 10000;
  server.requestTimeout = 0;            // file answers can take minutes; idle sockets still close (timeout below)
  server.keepAliveTimeout = 5000;
  server.setTimeout(60000, (s) => s.destroy());
  server.on('connection', (sock) => {
    const ip = String(sock.remoteAddress || '');
    if (!isPrivateAddress(ip) || limiter.isBlocked(ip)) sock.destroy();
  });

  return {
    server,
    get streams() { return streams; },
    listen(port = TCP_PORT, host = '0.0.0.0') {
      return new Promise((resolve, reject) => {
        const onErr = (e) => { server.removeListener('listening', onOk); reject(e); };
        const onOk = () => { server.removeListener('error', onErr); resolve(server.address().port); };
        server.once('error', onErr);
        server.once('listening', onOk);
        server.listen(port, host);
      });
    },
    close() { return new Promise((resolve) => { try { server.close(() => resolve()); server.closeAllConnections && server.closeAllConnections(); } catch (e) { resolve(); } }); }
  };
}

// ---- The client (the PC that wants the files) ----
function postRaw(addr, port, urlPath, headers, body, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    if (!isPrivateAddress(addr)) { reject(new Error('not a home network address')); return; }
    const req = http.request({ host: addr, port, path: urlPath, method: 'POST', agent: false, headers: { ...headers, 'Content-Length': body.length } }, (res) => resolve(res));
    req.setTimeout(timeoutMs, () => req.destroy(new Error('timed out')));
    req.on('error', reject);
    req.end(body);
  });
}
function authHeaders(me, peer, op) {
  const ts = String(Date.now());
  const nonce = crypto.randomBytes(16).toString('hex');
  const body = sealJson(reqKey(peer.key, nonce), reqAad(me.id, peer.id, ts, nonce), op);
  return { headers: { 'Content-Type': 'application/octet-stream', 'x-al-peer': me.id, 'x-al-ts': ts, 'x-al-nonce': nonce }, body, nonce };
}
async function call(me, peer, op, timeoutMs = 8000) {
  const a = authHeaders(me, peer, op);
  const res = await postRaw(peer.addr, peer.port, '/v1', a.headers, a.body, timeoutMs);
  if (res.statusCode !== 200 || res.headers['x-al-kind'] !== 'json') { res.resume(); throw new Error('refused (' + res.statusCode + ')'); }
  return openJson(resKey(peer.key, a.nonce), 'res|' + a.nonce, await readBody(res, MAX_BODY * 8));
}

// Copies one file into `tempPath`. Resolves { bytes, md5 }; rejects on anything wrong (the caller then uses the internet).
// opts: { onProgress(bytes, total), signal: { aborted, onabort }, stallMs }
async function fetchFile(me, peer, want, tempPath, opts) {
  const o = opts || {};
  const a = authHeaders(me, peer, { op: 'get', itemKey: want.itemKey || '', remotePath: want.remotePath || '', file: { name: want.file.name, size: want.file.size, md5: want.file.md5 || '' } });
  const res = await postRaw(peer.addr, peer.port, '/v1', a.headers, a.body, o.stallMs || 30000);
  const rk = resKey(peer.key, a.nonce);
  if (res.statusCode !== 200) { res.resume(); throw new Error('refused (' + res.statusCode + ')'); }
  if (res.headers['x-al-kind'] !== 'file') {
    let why = 'refused';
    try { why = openJson(rk, 'res|' + a.nonce, await readBody(res, 4096)).error || why; } catch (e) { }
    throw new Error('the other PC said: ' + why);
  }
  const total = Number(want.file.size);
  const reader = new FrameReader(rk, a.nonce);
  const hash = crypto.createHash('md5');
  const out = fs.createWriteStream(tempPath);
  let bytes = 0;
  return await new Promise((resolve, reject) => {
    let settled = false;
    const fail = (e) => { if (settled) return; settled = true; try { res.destroy(); } catch (x) { } out.destroy(); reject(e instanceof Error ? e : new Error(String(e))); };
    if (o.signal) { if (o.signal.aborted) return fail(new Error('stopped')); o.signal.onabort = () => fail(new Error('stopped')); }
    res.setTimeout(o.stallMs || 30000, () => fail(new Error('the other PC stopped sending')));
    res.on('data', (chunk) => {
      let parts;
      try { parts = reader.push(chunk); } catch (e) { fail(e); return; }
      for (const p of parts) {
        bytes += p.length;
        if (bytes > total) { fail(new Error('too much data')); return; }
        hash.update(p);
        if (!out.write(p)) { res.pause(); out.once('drain', () => res.resume()); }
      }
      try { if (o.onProgress) o.onProgress(bytes, total); } catch (e) { }
    });
    res.on('end', () => {
      if (settled) return;
      if (!reader.ended || reader.buf.length) { fail(new Error('the copy was cut off')); return; }
      if (bytes !== total) { fail(new Error('wrong size')); return; }
      out.end(() => { if (!settled) { settled = true; resolve({ bytes, md5: hash.digest('hex') }); } });
    });
    res.on('error', fail);
    res.on('aborted', () => fail(new Error('the other PC went away')));
    out.on('error', fail);
  });
}

// Pairing, from the PC where the member typed the code. Resolves the new peer { id, name, key, addr, port }.
async function pairWith(me, addr, port, code) {
  const c = normalizeCode(code);
  if (!c) throw Object.assign(new Error('bad code'), { kind: 'code' });
  const eph = x25519();
  const bN = crypto.randomBytes(16).toString('hex');
  const r1 = await postRaw(addr, port, '/pair1', { 'Content-Type': 'application/json' }, Buffer.from(JSON.stringify({ v: PROTO, id: me.id, pub: b64(eph.pub), n: bN })));
  if (r1.statusCode !== 200) { r1.resume(); throw Object.assign(new Error('not pairing'), { kind: 'notPairing' }); }
  const a = JSON.parse((await readBody(r1, 4096)).toString('utf8'));
  if (!a || !ID_RE.test(String(a.id || '')) || !HEX32_RE.test(String(a.n || '')) || !a.sid) throw new Error('bad answer');
  if (a.id === me.id) throw Object.assign(new Error('this PC'), { kind: 'self' });
  const t = { aId: String(a.id), bId: me.id, aPub: String(a.pub), bPub: b64(eph.pub), aN: String(a.n), bN };
  const k = await pairKeys(x25519Shared(eph.privateKey, t.aPub), c, t);
  const r2 = await postRaw(addr, port, '/pair2', { 'Content-Type': 'application/json' }, Buffer.from(JSON.stringify({ sid: a.sid, proof: k.proofB, box: b64(sealJson(k.key, 'pair-name-b', { name: me.name })) })), 30000);
  if (r2.statusCode === 403) { r2.resume(); throw Object.assign(new Error('wrong code'), { kind: 'code' }); }
  if (r2.statusCode !== 200) { r2.resume(); throw Object.assign(new Error('refused'), { kind: 'notPairing' }); }
  const b = JSON.parse((await readBody(r2, 4096)).toString('utf8'));
  if (!sameHex(b && b.proof, k.proofA)) throw Object.assign(new Error('the other PC could not prove the code'), { kind: 'code' });
  const name = cleanName(openJson(k.key, 'pair-name-a', unb64(b.box)).name);
  return { id: t.aId, name, key: k.key, addr, port, pairedAt: Date.now() };
}

// ---- Discovery (UDP) ----
// probe:  { a, v, t: 'probe', n, ts, tags: [hmac(peerKey, 'probe|n|ts')] }   (one tag per paired PC; unpaired devices cannot read them)
// answer: { a, v, t: 'here', n, m, port, tag: hmac(peerKey, 'here|n|m|port') } (unicast, only to a probe carrying one of our pair tags)
// pairing: { a, v, t: 'pairprobe', n } -> { a, v, t: 'pairhere', n, port } only while this PC shows a code.
function buildProbe(peers, now = Date.now()) {
  const n = crypto.randomBytes(16).toString('hex');
  const ts = String(now);
  return { msg: { a: MAGIC, v: PROTO, t: 'probe', n, ts, tags: (peers || []).slice(0, 16).map((p) => tag(p.key, `probe|${n}|${ts}`)) }, n };
}
function answerProbe(msg, peers, port, guard, now = Date.now()) {
  if (!msg || msg.a !== MAGIC || msg.v !== PROTO || msg.t !== 'probe' || !Array.isArray(msg.tags) || msg.tags.length > 16) return null;
  if (!guard.check(msg.ts, msg.n, now)) return null;
  for (const p of peers || []) {
    if (msg.tags.some((t) => sameHex(t, tag(p.key, `probe|${msg.n}|${msg.ts}`)))) {
      guard.remember(msg.n, now);
      const m = crypto.randomBytes(16).toString('hex');
      return { a: MAGIC, v: PROTO, t: 'here', n: msg.n, m, port, tag: tag(p.key, `here|${msg.n}|${m}|${port}`) };
    }
  }
  return null;
}
function readAnswer(msg, n, peers) {
  if (!msg || msg.a !== MAGIC || msg.t !== 'here' || msg.n !== n) return null;
  const port = Number(msg.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  for (const p of peers || []) if (sameHex(msg.tag, tag(p.key, `here|${n}|${msg.m}|${port}`))) return { peer: p, port };
  return null;
}
function parseUdp(buf) { try { return buf.length < 4096 ? JSON.parse(buf.toString('utf8')) : null; } catch (e) { return null; } }

// The listening side: answers probes from paired PCs and, while a code shows, pairing probes. opts: { getPeers, getPort, pairingActive, port }
function createResponder(opts) {
  const o = opts || {};
  const guard = new ReplayGuard();
  const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  sock.on('message', (buf, rinfo) => {
    if (!isPrivateAddress(rinfo.address)) return;
    const msg = parseUdp(buf);
    if (!msg || msg.a !== MAGIC) return;
    let reply = null;
    if (msg.t === 'probe') reply = answerProbe(msg, o.getPeers(), o.getPort(), guard);
    else if (msg.t === 'pairprobe' && o.pairingActive() && HEX32_RE.test(String(msg.n || ''))) reply = { a: MAGIC, v: PROTO, t: 'pairhere', n: msg.n, port: o.getPort() };
    if (reply) { const b = Buffer.from(JSON.stringify(reply)); sock.send(b, 0, b.length, rinfo.port, rinfo.address); }
  });
  sock.on('error', () => { });
  return {
    sock,
    start() { return new Promise((resolve, reject) => { sock.once('error', reject); sock.bind(o.port || UDP_PORT, '0.0.0.0', () => { sock.removeListener('error', reject); resolve(); }); }); },
    close() { try { sock.close(); } catch (e) { } }
  };
}

// Sends a probe (or a pairing probe) to the home network and collects answers for `waitMs`. targets: broadcast addresses (tests: 127.0.0.1).
function probe({ peers, pairing, targets, port = UDP_PORT, waitMs = 1200 }) {
  return new Promise((resolve) => {
    const found = [];
    const sock = dgram.createSocket('udp4');
    const p = pairing ? { msg: { a: MAGIC, v: PROTO, t: 'pairprobe', n: crypto.randomBytes(16).toString('hex') } } : buildProbe(peers);
    const n = p.msg.n;
    sock.on('message', (buf, rinfo) => {
      if (!isPrivateAddress(rinfo.address)) return;
      const msg = parseUdp(buf);
      if (pairing) {
        if (msg && msg.a === MAGIC && msg.t === 'pairhere' && msg.n === n && Number.isInteger(msg.port) && msg.port > 0 && msg.port < 65536
          && !found.some((f) => f.addr === rinfo.address)) found.push({ addr: rinfo.address, port: msg.port });
        return;
      }
      const hit = readAnswer(msg, n, peers);
      if (hit && !found.some((f) => f.peer.id === hit.peer.id)) found.push({ peer: hit.peer, addr: rinfo.address, port: hit.port });
    });
    sock.on('error', () => { });
    sock.bind(0, () => {
      try { sock.setBroadcast(true); } catch (e) { }
      const b = Buffer.from(JSON.stringify(p.msg));
      for (const t of targets || broadcastTargets()) { try { sock.send(b, 0, b.length, port, t); } catch (e) { } }
    });
    setTimeout(() => { try { sock.close(); } catch (e) { } resolve(found); }, waitMs);
  });
}

module.exports = {
  PROTO, TCP_PORT, UDP_PORT, CODE_TTL_MS, CODE_TRIES,
  isPrivateAddress, broadcastTargets, newCode, formatCode, normalizeCode, safeRelPath, resolveServedFile,
  findRecordFile, matchHave, choosePeer, sameItem,
  hkdf, seal, open, sealJson, openJson, sealFrame, FrameReader, ReplayGuard, Limiter, pairKeys, transcript,
  createServer, call, fetchFile, pairWith, buildProbe, answerProbe, readAnswer, createResponder, probe
};
