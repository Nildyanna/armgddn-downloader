'use strict';
// Crash 5Z: every main-process HTTPS request must end, so no idle TLS socket is left for the garbage collector.
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const { EventEmitter } = require('events');
const guardMod = require('../main/httpGuard');

function fakeModule() {
  const made = [];
  const mk = () => { const r = new EventEmitter(); r.destroyed = false; r.setTimeout = (ms, cb) => { r.ms = ms; if (cb) r.once('timeout', cb); return r; }; r.destroy = (e) => { r.destroyed = true; r.err = e; }; made.push(r); return r; };
  return { made, request: () => mk(), get: () => mk() };
}

test('a request without its own timeout gets one and is destroyed when it fires', () => {
  const m = fakeModule(); guardMod.install(m, 5000);
  const req = m.request({ host: 'x' });
  assert.strictEqual(req.ms, 5000);
  req.emit('timeout');
  assert.ok(req.destroyed);
  assert.match(String(req.err && req.err.message), /timeout/i);
});

test('a request with its own timeout option is left alone', () => {
  const m = fakeModule(); guardMod.install(m, 5000);
  const req = m.request({ host: 'x', timeout: 20000 });
  assert.strictEqual(req.ms, undefined);
});

test('a caller that sets its own timeout handler later decides itself', () => {
  const m = fakeModule(); guardMod.install(m, 5000);
  const req = m.get('https://x/');
  let mine = false; req.setTimeout(30000, () => { mine = true; });
  req.emit('timeout');
  assert.ok(mine);
  assert.strictEqual(req.destroyed, false);
});

test('an unwatched request error does not throw', () => {
  const m = fakeModule(); guardMod.install(m, 5000);
  const req = m.request({ host: 'x' });
  assert.doesNotThrow(() => req.emit('error', new Error('boom')));
});

test('installs once', () => {
  const m = fakeModule();
  assert.strictEqual(guardMod.install(m, 1), true);
  assert.strictEqual(guardMod.install(m, 1), false);
});

test('a real request to a silent server is destroyed', async () => {
  const srv = http.createServer(() => { /* never answers */ });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const mod = { request: http.request, get: http.get };
  guardMod.install(mod, 150);
  const err = await new Promise((resolve) => {
    const req = mod.get(`http://127.0.0.1:${srv.address().port}/`, () => resolve(null));
    req.on('error', resolve);
  });
  srv.closeAllConnections && srv.closeAllConnections(); srv.close();
  assert.match(String(err && err.message), /timeout/i);
});

test('main.js installs the guard at start-up and shuts connections on quit', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'main.js'), 'utf8');
  assert.match(src, /require\('\.\/main\/httpGuard'\)\.install\(\)/);
  assert.match(src, /will-quit[^\n]*httpGuard'\)\.shutdown\(\)/);
});
