'use strict';
// Crash ARMGDDN-COMPANION-5Z (Sentry, 19 times since Nov 16 2026, main process): the garbage collector reached a TLS connection that still
// had writes queued and the process aborted inside Node (TLSWrap::~TLSWrap -> StreamReq::Done during GC). A connection only gets there
// when nothing closed it. Several small site/API requests in the main process had no timeout at all, so a request on a link that went
// quiet (Wi-Fi drop, sleep, a router that forgot the flow) never ended and its socket was left to the collector.
//
// install() makes every https.request / https.get in the main process end: a request that sets no timeout of its own gets one, and when
// it fires the request and its socket are destroyed. Requests that set their own timeout keep it and handle it themselves.
// shutdown() destroys the shared keep-alive pool and the HTTP/2 sessions when the app quits, instead of leaving them to the collector.

const https = require('https');

const DEFAULT_TIMEOUT_MS = 120 * 1000;     // no bytes for 2 minutes = the request is dead
let installed = false;

function hasOwnTimeout(args) {
  for (const a of args) if (a && typeof a === 'object' && !(a instanceof URL) && a.timeout != null) return true;
  return false;
}

function guard(req, args, ms) {
  try {
    if (!req || typeof req.setTimeout !== 'function' || hasOwnTimeout(args)) return req;
    req.setTimeout(ms);
    req.on('timeout', () => {
      // the caller may have set its own timeout later (req.setTimeout(..., cb)); then it also has a listener and decides itself
      if (req.listenerCount('timeout') > 1) return;
      try { req.destroy(new Error('Request timeout')); } catch (e) { }
    });
    // an error with nobody listening would be thrown; a request the caller forgot to watch must not crash the app either
    if (req.listenerCount('error') === 0) req.on('error', () => { });
  } catch (e) { }
  return req;
}

function install(mod = https, ms = DEFAULT_TIMEOUT_MS) {
  if (mod.__armgddnGuarded) return false;
  const origRequest = mod.request;
  const origGet = mod.get;
  mod.request = function guardedRequest(...args) { return guard(origRequest.apply(this, args), args, ms); };
  mod.get = function guardedGet(...args) { return guard(origGet.apply(this, args), args, ms); };
  mod.__armgddnGuarded = true;
  if (mod === https) installed = true;
  return true;
}

function shutdown() {
  try { require('../httpOpen').closeAllSessions(); } catch (e) { }
  try { https.globalAgent.destroy(); } catch (e) { }
}

module.exports = { install, shutdown, guard, DEFAULT_TIMEOUT_MS, isInstalled: () => installed };
