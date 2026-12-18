// Opens one HTTP GET and hands back { req, res } where res is a Readable with statusCode and headers.
//
// https hosts that offer HTTP/2 are reached over ONE shared connection per host, every request being a stream on it. That is what
// rclone (Go) does, and it matters: a download host such as nginx answers a handful of separate HTTP/1.1 connections at once and
// leaves the rest waiting for tens of seconds, which showed up as repeated stalls with 16 parallel connections per file.
// Anything else (plain http, a host without h2, a failed h2 handshake) falls back to ordinary HTTP/1.1.
// A signal cancels a request even while it is still waiting for its first response.
const http = require('http');
const https = require('https');
const http2 = require('http2');
const { ResumeError } = require('./resumeDownload');
const proxy = require('./proxy');

const MAX_REDIRECTS = 5;

// A redirect to another site must not carry the credentials meant for the first one (a Drive access token in Authorization).
function headersForRedirect(headers, from, to) {
  let same = false;
  try { same = new URL(String(from)).origin === new URL(String(to)).origin; } catch (e) { }
  if (same || !headers) return headers;
  const out = {};
  for (const [k, v] of Object.entries(headers)) if (!/^(authorization|cookie|proxy-authorization)$/i.test(k)) out[k] = v;
  return out;
}
const IDLE_CLOSE_MS = 15 * 1000;
const H1_ONLY_MS = 10 * 60 * 1000;
let SESSION_GRACE_MS = 5 * 1000;
const SOCKET_GRACE_MS = 1000;
// A shared connection that has had no bytes at all for SILENCE_PROBE_MS while requests are open gets an HTTP/2 PING. A server that is only
// holding requests in a queue answers a PING at once, so that connection is left alone; one that does not answer within PING_WAIT_MS is stuck
// and is replaced (about 20 seconds in all, instead of waiting for the 60-second stream timeout).
let SILENCE_PROBE_MS = 15 * 1000;
let PING_WAIT_MS = 5 * 1000;     // a session asked to close politely is destroyed after this if the other side never answers
const sessions = new Map();      // origin -> { session, active, timer, ready }
const h1Only = new Map();        // origin -> until (ms): h2 did not work, use HTTP/1.1 for a while

// Every time a whole shared connection is found stuck (see openH2) the moment is remembered here, so the downloader can start the next
// files with fewer connections when Connections per file is on Auto.
const stallLog = [];
const STALL_MEMORY_MS = 60 * 60 * 1000;
function noteStall(now = Date.now()) { stallLog.push(now); while (stallLog.length > 50) stallLog.shift(); }
function recentStalls(ms = STALL_MEMORY_MS, now = Date.now()) { return stallLog.filter((t) => now - t < ms).length; }
// null = no limit; otherwise the most connections one file should open: 1 stall in the last hour -> 8, 2 -> 4, 3 or more -> 2.
function adaptiveStreamCap(now = Date.now()) {
  const n = recentStalls(STALL_MEMORY_MS, now);
  return n <= 0 ? null : n === 1 ? 8 : n === 2 ? 4 : 2;
}

const closedBy = (signal) => (signal && signal.aborted) ? new ResumeError('stopped', 'aborted') : null;

function dropSession(origin, session) {
  const e = sessions.get(origin);
  if (e && e.session === session) sessions.delete(origin);
}

// session.destroy() alone does not end a dead connection: Node first waits for the socket to finish sending, which never happens when the
// other side is gone, so the socket stayed open with its writes queued (crash 5Z, 2026-12-18). The socket itself is destroyed shortly after.
const sockets = new WeakMap();   // session -> its TLS socket (session.socket is a wrapper that refuses destroy())
function destroySession(session) {
  const sock = sockets.get(session);
  try { session.destroy(); } catch (e) { }
  if (!sock || sock.destroyed) return;
  const t = setTimeout(() => { try { sock.destroy(); } catch (e) { } }, SOCKET_GRACE_MS);
  if (t.unref) t.unref();
  sock.once('close', () => clearTimeout(t));
}

// close() only ends the connection politely. When the other side is gone (a stalled Wi-Fi link, a router that dropped the flow) the session
// and its TLS socket would otherwise stay open until the garbage collector reaches them, with writes still queued; destroying them
// ourselves keeps that work out of the collector.
function closeSession(session) {
  try { session.close(); } catch (e) { }
  const t = setTimeout(() => destroySession(session), SESSION_GRACE_MS);
  if (t.unref) t.unref();
  try { session.once('close', () => clearTimeout(t)); } catch (e) { }
}

// Watches the bytes that arrive on a shared connection (all streams together), so a request that times out can tell "this stream is slow"
// from "the whole connection has stopped".
function watchProgress(entry, stallMs) {
  if (entry.watch) return;
  const bytes = () => { try { return entry.session.socket.bytesRead || 0; } catch (e) { return 0; } };
  entry.lastBytes = bytes(); entry.progressAt = Date.now();
  entry.watch = setInterval(() => {
    const b = bytes();
    if (b !== entry.lastBytes) { entry.lastBytes = b; entry.progressAt = Date.now(); return; }
    if (entry.active > 0 && !entry.probing && Date.now() - entry.progressAt >= SILENCE_PROBE_MS) probeConnection(entry);
  }, Math.max(20, Math.min(1000, Math.floor(Math.min(stallMs, SILENCE_PROBE_MS) / 10))));
  if (entry.watch.unref) entry.watch.unref();
}
function probeConnection(entry) {
  const session = entry.session;
  if (!session || session.closed || session.destroyed) return;
  entry.probing = true;
  let done = false;
  const stuck = () => {
    if (done) return; done = true; entry.probing = false;
    noteStall();
    dropSession(entry.origin, session);
    destroySession(session);
  };
  const timer = setTimeout(stuck, PING_WAIT_MS);
  if (timer.unref) timer.unref();
  try {
    session.ping((err) => {
      if (done) return;
      clearTimeout(timer); done = true; entry.probing = false;
      if (err) { dropSession(entry.origin, session); destroySession(session); return; }
      entry.progressAt = Date.now();                    // it answered: the server is just holding requests, not frozen
    });
  } catch (e) { clearTimeout(timer); stuck(); }
}
function stopWatch(entry) { if (entry.watch) { clearInterval(entry.watch); entry.watch = null; } }
const connectionStalled = (entry, stallMs) => !!entry.watch && Date.now() - entry.progressAt >= stallMs - Math.min(2000, stallMs / 4);

function getSession(origin, tls) {
  const have = sessions.get(origin);
  if (have && !have.session.closed && !have.session.destroyed) return have.ready;
  if (have && have.pending) return have.ready;
  const px = proxy.proxyFor(origin);
  const entry = { origin, session: null, active: 0, timer: null, ready: null, pending: !!px, probing: false };
  const wire = (session) => {
    entry.session = session; entry.pending = false;
    session.once('connect', (s2, sock) => { if (sock) sockets.set(session, sock); try { session.setLocalWindowSize(64 * 1024 * 1024); } catch (e) { } entry.resolve(entry); });
    session.once('error', () => { h1Only.set(origin, Date.now() + H1_ONLY_MS); dropSession(origin, session); entry.resolve(null); });
    session.once('close', () => { stopWatch(entry); dropSession(origin, session); entry.resolve(null); });
    session.on('error', () => { });
    session.on('goaway', () => dropSession(origin, session));
    session.on('close', () => dropSession(origin, session));
  };
  entry.ready = new Promise((resolve) => { entry.resolve = resolve; });
  sessions.set(origin, entry);
  const settings = { initialWindowSize: 16 * 1024 * 1024, enablePush: false };
  if (!px) { wire(http2.connect(origin, { ...(tls || {}), settings })); return entry.ready; }
  // through a proxy: CONNECT tunnel, TLS with h2 offered, then HTTP/2 over that socket (a proxy or host without h2 falls back to HTTP/1.1)
  proxy.tlsOverTunnel(px, new URL(origin), tls, ['h2'], (err, sock) => {
    if (err || sock.alpnProtocol !== 'h2') {
      if (sock) sock.destroy();
      h1Only.set(origin, Date.now() + H1_ONLY_MS); sessions.delete(origin); return entry.resolve(null);
    }
    wire(http2.connect(origin, { createConnection: () => sock, settings }));
  });
  return entry.ready;
}

const SKIP_H2 = new Set(['host', 'connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'proxy-connection']);

async function openH2(u, headers, stallMs, opts, hops) {
  const entry = await getSession(u.origin, opts.tls);
  if (!entry) return null;
  const gone = closedBy(opts.signal); if (gone) throw gone;
  const h = { ':method': 'GET', ':path': (u.pathname || '/') + (u.search || '') };
  for (const [k, v] of Object.entries(headers || {})) { const key = k.toLowerCase(); if (!SKIP_H2.has(key)) h[key] = String(v); }
  let req;
  try { req = entry.session.request(h, { endStream: true }); } catch (e) { return null; }     // session closed under us: use HTTP/1.1
  entry.active++; clearTimeout(entry.timer); watchProgress(entry, stallMs);
  req.once('close', () => {
    entry.active--;
    if (entry.active <= 0) {
      stopWatch(entry);
      entry.timer = setTimeout(() => { if (entry.active <= 0) { dropSession(u.origin, entry.session); closeSession(entry.session); } }, IDLE_CLOSE_MS);
      if (entry.timer.unref) entry.timer.unref();
    }
  });
  return new Promise((resolve, reject) => {
    let settled = false;
    const onAbort = () => req.destroy(new ResumeError('stopped', 'aborted'));
    if (opts.signal) { opts.signal.addEventListener('abort', onAbort, { once: true }); req.once('close', () => opts.signal.removeEventListener('abort', onAbort)); }
    req.setTimeout(stallMs, () => {
      // Nothing arrived on this stream for stallMs. When nothing arrived on the whole connection either, the connection itself is stuck:
      // throw it away so the retry dials a fresh one instead of queueing behind the dead one. One slow stream on a healthy connection
      // only loses that stream.
      const stuck = connectionStalled(entry, stallMs);
      req.destroy(new ResumeError('connection timed out', 'network'));
      if (stuck) { noteStall(); dropSession(u.origin, entry.session); destroySession(entry.session); }
    });
    req.on('error', (e) => { if (!settled) { settled = true; reject(e instanceof ResumeError ? e : new ResumeError(e && e.message ? e.message : String(e), 'network')); } });
    req.on('close', () => { if (!settled) { settled = true; reject(closedBy(opts.signal) || new ResumeError('connection closed', 'network')); } });
    req.on('response', (rh) => {
      if (settled) return;
      const code = Number(rh[':status']) || 0;
      if (code >= 300 && code < 400 && rh.location) {
        settled = true; req.close();
        if (hops >= MAX_REDIRECTS) return reject(new ResumeError('too many redirects', 'network'));
        let next; try { next = new URL(rh.location, u).toString(); } catch (e) { return reject(new ResumeError('bad redirect', 'network')); }
        return openAuto(next, headersForRedirect(headers, u, next), stallMs, opts, hops + 1).then(resolve, reject);
      }
      settled = true;
      req.statusCode = code; req.headers = rh; req.httpVersion = '2.0';
      resolve({ req, res: req });
    });
  });
}

function openH1(u, headers, stallMs, opts, hops) {
  return new Promise((resolve, reject) => {
    const lib = u.protocol === 'http:' ? http : https;
    const gone = closedBy(opts.signal); if (gone) return reject(gone);
    const px = proxy.proxyFor(u);
    let target = u, extra = {};
    if (px && u.protocol === 'https:') extra = { agent: new proxy.TunnelAgent(px, opts.tls) };
    else if (px) {            // plain http through a proxy: ask the proxy for the full URL
      const a = proxy.authHeader(px);
      target = new URL(`http://${px.hostname}:${px.port || 80}/`);
      extra = { path: u.href, headers: { ...headers, Host: u.host, ...(a ? { 'Proxy-Authorization': a } : {}) } };
    }
    const req = lib.get(target, { headers, signal: opts.signal, ...(u.protocol === 'https:' ? (opts.tls || {}) : {}), ...extra }, (res) => {
      const code = res.statusCode || 0;
      if (code >= 300 && code < 400 && res.headers.location) {
        res.resume();
        if (hops >= MAX_REDIRECTS) return reject(new ResumeError('too many redirects', 'network'));
        let next; try { next = new URL(res.headers.location, u).toString(); } catch (e) { return reject(new ResumeError('bad redirect', 'network')); }
        return openAuto(next, headersForRedirect(headers, u, next), stallMs, opts, hops + 1).then(resolve, reject);
      }
      resolve({ req, res });
    });
    req.setTimeout(stallMs, () => req.destroy(new ResumeError('connection timed out', 'network')));
    req.on('error', (e) => reject(e && e.name === 'AbortError' ? new ResumeError('stopped', 'aborted') : (e instanceof ResumeError ? e : new ResumeError(e && e.message ? e.message : String(e), 'network'))));
  });
}

// opts: { signal, tls }
async function openAuto(urlString, headers, stallMs, opts = {}, hops = 0) {
  let u;
  try { u = new URL(urlString); } catch (e) { throw new ResumeError('bad url', 'fatal'); }
  if (u.protocol === 'https:' && !((h1Only.get(u.origin) || 0) > Date.now())) {
    const r = await openH2(u, headers, stallMs, opts, hops);
    if (r) return r;
  }
  return openH1(u, headers, stallMs, opts, hops);
}

// Close the shared connections (tests, shutdown).
function closeAllSessions() {
  for (const [origin, e] of sessions) { stopWatch(e); if (e.session) closeSession(e.session); sessions.delete(origin); }
  h1Only.clear();
}

module.exports = { openAuto, headersForRedirect, closeAllSessions, recentStalls, adaptiveStreamCap, _noteStall: noteStall, _clearStalls: () => { stallLog.length = 0; }, _closeSession: closeSession, _setGraceMs: (ms) => { SESSION_GRACE_MS = ms; }, _setProbeMs: (silence, wait) => { SILENCE_PROBE_MS = silence; PING_WAIT_MS = wait; } };
