'use strict';
// Crash ARMGDDN-COMPANION-5Z, second half (2026-12-18; 10 more crashes after main/httpGuard.js shipped in 7.10.1).
//
// Node frees a TLS connection's native part with destroySSL() when the connection closes. It skips that call when the host has several
// addresses and the first one fails (IPv6 down, a dropped link): the retry gets a new native handle, but closing the OLD one clears
// socket.ssl, which is where close() later looks for the handle to free (lib/internal/tls/wrap.js, kReinitializeHandle; the same in
// Node 24.22.3 and on Node's main branch). The connection is then freed by the garbage collector instead, and when a write is still queued
// Node runs JavaScript from inside the collector and the whole app aborts.
//
// install() makes every TLS handle free itself once it has closed. destroySSL() does nothing the second time, so normal connections are
// unaffected. It covers https, http2 and fetch alike, because all of them sit on the same handle.

const net = require('net');
const tls = require('tls');

const MARK = Symbol.for('armgddn.tlsGuard');

// The shared prototype of Node's TLS handles, or null when Node's internals no longer look as expected (then nothing is changed).
function handleProto() {
  const probe = new tls.TLSSocket(new net.Socket());
  probe.on('error', () => { });
  try {
    const proto = probe._handle && Object.getPrototypeOf(probe._handle);
    return proto && typeof proto.close === 'function' && typeof proto.destroySSL === 'function' ? proto : null;
  } finally { probe.destroy(); }
}

function install() {
  try {
    const proto = handleProto();
    if (!proto || proto[MARK]) return false;
    const close = proto.close;
    proto.close = function guardedClose(cb) {
      const handle = this;
      return close.call(this, function closed(...args) {
        try { handle.destroySSL(); } catch (e) { }
        if (typeof cb === 'function') return cb.apply(this, args);
      });
    };
    Object.defineProperty(proto, MARK, { value: true });
    return true;
  } catch (e) { return false; }
}

module.exports = { install, handleProto };
