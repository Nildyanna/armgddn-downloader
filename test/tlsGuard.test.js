'use strict';
// Crash 5Z, second half: every TLS connection must free its native part when it closes, and a dead shared connection must really close.
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const http2 = require('http2');
const diag = require('diagnostics_channel');
const { execFileSync } = require('child_process');

let cert = null;
try {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tlsguard-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(d, 'k.pem'), '-out', path.join(d, 'c.pem'), '-days', '1', '-subj', '/CN=localhost'], { stdio: 'ignore' });
  cert = { key: fs.readFileSync(path.join(d, 'k.pem')), cert: fs.readFileSync(path.join(d, 'c.pem')) };
} catch (e) { cert = null; }
const skip = cert ? false : 'openssl not available';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Connects to a host whose first address refuses, closes, and counts the handles that carried a connection and were freed. A child process,
// so the guard of one case cannot leak into the other.
const CHILD = `
const tls = require('tls'), fs = require('fs'); const [dir, guardFile, on] = process.argv.slice(1);
const G = require(guardFile); const proto = G.handleProto(); const started = new Set(), freed = new Set();
const s0 = proto.start, d0 = proto.destroySSL;
proto.start = function () { started.add(this); return s0.call(this); };
proto.destroySSL = function () { if (started.has(this)) freed.add(this); return d0.call(this); };
if (on === 'on' && !G.install()) throw new Error('guard not installed');
if (on === 'on' && G.install()) throw new Error('installed twice');
const srv = tls.createServer({ key: fs.readFileSync(dir + '/k.pem'), cert: fs.readFileSync(dir + '/c.pem') }, (s) => s.on('error', () => {}));
const addrs = [{ address: '::1', family: 6 }, { address: '127.0.0.1', family: 4 }];
srv.listen(0, '127.0.0.1', async () => {
  for (let i = 0; i < 3; i++) await new Promise((res) => {
    const s = tls.connect({ host: 'localhost', port: srv.address().port, rejectUnauthorized: false, autoSelectFamily: true, lookup: (h, o, cb) => process.nextTick(() => cb(null, addrs)) });
    s.on('error', () => {}); s.once('secureConnect', () => s.destroy()); s.once('close', () => setTimeout(res, 20));
  });
  console.log(JSON.stringify({ started: started.size, freed: freed.size })); process.exit(0);
});`;
function child(on) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tlsguard-c-'));
  fs.writeFileSync(path.join(d, 'k.pem'), cert.key); fs.writeFileSync(path.join(d, 'c.pem'), cert.cert);
  return JSON.parse(execFileSync(process.execPath, ['-e', CHILD, d, path.join(__dirname, '..', 'main', 'tlsGuard.js'), on], { encoding: 'utf8', timeout: 20000 }));
}

test('a connection made over a fallback address is freed when it closes', { skip }, () => {
  assert.deepStrictEqual(child('on'), { started: 3, freed: 3 });
});

test('a shared connection on a dead link is really closed', { skip }, async () => {
  const { openAuto, closeAllSessions, _setGraceMs } = require('../httpOpen');
  const srv = http2.createSecureServer(cert); srv.on('sessionError', () => { }); srv.on('stream', (s) => { s.on('error', () => { }); s.respond({ ':status': 200 }); s.write('x'); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const links = [];
  const link = net.createServer((c) => { const up = net.connect(srv.address().port, '127.0.0.1'); for (const x of [c, up]) x.on('error', () => { }); c.pipe(up); up.pipe(c); links.push({ c, up }); });
  await new Promise((r) => link.listen(0, '127.0.0.1', r));
  const port = link.address().port, mine = [];
  const onSocket = ({ socket }) => mine.push(socket);
  diag.subscribe('net.client.socket', onSocket);
  after(() => { diag.unsubscribe('net.client.socket', onSocket); for (const l of links) { l.c.destroy(); l.up.destroy(); } link.close(); srv.close(); });
  const { req } = await openAuto(`https://localhost:${port}/`, {}, 60000, { tls: { rejectUnauthorized: false } });
  req.on('error', () => { });
  const sock = mine.find((s) => s.remotePort === port && s.encrypted);
  assert.ok(sock, 'the client TLS socket');
  for (const l of links) { l.c.unpipe(l.up); l.up.unpipe(l.c); l.c.pause(); l.up.pause(); }      // the link goes dead: nothing gets through any more
  _setGraceMs(50);
  try { closeAllSessions(); await sleep(1500); } finally { _setGraceMs(5000); }
  assert.strictEqual(sock.destroyed, true, 'the socket was left open');
});

test('main.js installs the TLS guard before anything connects', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  const at = src.indexOf("require('./main/tlsGuard').install()");
  assert.ok(at > 0 && at < src.indexOf("require('./main/httpGuard').install()"));
});
