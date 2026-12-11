'use strict';
// Sharing downloads between the member's own PCs on the home network (lanShare.js): addresses, codes, paths, pairing, authentication,
// replay, encryption of file copies, discovery and choosing the PC to copy from. Everything runs on 127.0.0.1.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const L = require('../lanShare');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'lanshare-'));
const id = () => crypto.randomBytes(16).toString('hex');

test('only private home-network addresses are accepted', () => {
  for (const ip of ['10.0.0.5', '172.16.0.1', '172.31.255.254', '192.168.1.20', '169.254.3.4', '127.0.0.1', '::1', 'fe80::1%eth0', 'fd12:3456::1', '::ffff:192.168.0.9'])
    assert.ok(L.isPrivateAddress(ip), ip);
  for (const ip of ['8.8.8.8', '172.32.0.1', '172.15.0.1', '100.64.1.2', '100.101.102.103', '192.169.0.1', '2001:4860::8888', '::ffff:8.8.8.8', '', 'localhost', '999.1.1.1', '10.0.0', null])
    assert.ok(!L.isPrivateAddress(ip), String(ip));
});

test('broadcast targets: directed broadcast of private IPv4 networks only', () => {
  const t = L.broadcastTargets({ eth0: [{ family: 'IPv4', address: '192.168.1.23', netmask: '255.255.255.0', internal: false }], ts: [{ family: 'IPv4', address: '100.80.1.2', netmask: '255.192.0.0', internal: false }], lo: [{ family: 'IPv4', address: '127.0.0.1', netmask: '255.0.0.0', internal: true }] });
  assert.deepStrictEqual(t.sort(), ['192.168.1.255', '255.255.255.255']);
});

test('pairing codes: 8 unambiguous characters, typed loosely', () => {
  const c = L.newCode();
  assert.match(c, /^[A-HJKMNP-Z2-9]{8}$/);
  assert.strictEqual(L.normalizeCode(L.formatCode(c).toLowerCase()), c);
  assert.strictEqual(L.normalizeCode(' abcd efgh '), 'ABCDEFGH');
  for (const bad of ['ABCD-EFG', 'ABCD-EFGHJ', 'ABCD-EFG0', 'ABCD-EFGI', '', null, 'ABCD/EFGH']) assert.strictEqual(L.normalizeCode(bad), null, String(bad));
});

test('path safety: no traversal, absolute paths or drive letters', () => {
  assert.strictEqual(L.safeRelPath('Game/Game.7z.001'), 'Game/Game.7z.001');
  assert.strictEqual(L.safeRelPath('Game\\part.7z'), 'Game/part.7z');
  for (const bad of ['../x', 'a/../../x', '/etc/passwd', 'C:\\Windows\\win.ini', 'C:x', 'a//b', './a', 'a/./b', 'a\u0000b', '', 5, 'a/C:/b'])
    assert.strictEqual(L.safeRelPath(bad), null, JSON.stringify(bad));
});

test('a served file must be inside the download folder, a real file, not a link, and the same size', () => {
  const root = tmp();
  const dir = path.join(root, 'Game');
  fs.mkdirSync(path.join(dir, 'sub'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'sub', 'a.7z'), 'hello');
  fs.writeFileSync(path.join(root, 'secret.txt'), 'secret');
  assert.ok(L.resolveServedFile(dir, 'sub/a.7z', 5));
  assert.strictEqual(L.resolveServedFile(dir, 'sub/a.7z', 6), null, 'size differs');
  assert.strictEqual(L.resolveServedFile(dir, '../secret.txt', 6), null);
  assert.strictEqual(L.resolveServedFile('relative/dir', 'sub/a.7z', 5), null);
  assert.strictEqual(L.resolveServedFile(dir, 'sub', 5), null, 'folder');
  try {
    fs.symlinkSync(path.join(root, 'secret.txt'), path.join(dir, 'link.txt'));
    fs.symlinkSync(root, path.join(dir, 'up'));
    assert.strictEqual(L.resolveServedFile(dir, 'link.txt', 6), null, 'file symlink');
    assert.strictEqual(L.resolveServedFile(dir, 'up/secret.txt', 6), null, 'folder symlink');
  } catch (e) { if (e.code !== 'EPERM') throw e; }
});

test('matching files: same download (item key or remote path), same name and size, same checksum when both have one', () => {
  const root = tmp();
  fs.writeFileSync(path.join(root, 'g.7z.001'), 'abc');
  fs.writeFileSync(path.join(root, 'g.7z.002'), 'de');
  const md5 = crypto.createHash('md5').update('abc').digest('hex');
  const records = [{ itemKey: 'pc games/g', remotePath: 'PC Games/G', downloadDir: root, files: [{ name: 'g.7z.001', size: 3, md5 }, { name: 'g.7z.002', size: 2 }, { name: 'g.7z.003', size: 9 }] }];
  const want = { itemKey: 'pc games/g', files: [{ name: 'g.7z.001', size: 3, md5 }, { name: 'g.7z.002', size: 2, md5: 'f'.repeat(32) }, { name: 'g.7z.003', size: 9 }, { name: 'g.7z.004', size: 1 }] };
  // .002: the record has no checksum, so name and size decide; .003 is listed but not on disk
  assert.deepStrictEqual(L.matchHave(records, want), ['g.7z.001', 'g.7z.002']);
  assert.deepStrictEqual(L.matchHave(records, { remotePath: 'PC Games/G', files: [{ name: 'g.7z.001', size: 3, md5: '0'.repeat(32) }] }), [], 'checksum differs');
  assert.deepStrictEqual(L.matchHave(records, { itemKey: 'other', files: want.files }), [], 'another download with the same file names');
  assert.deepStrictEqual(L.matchHave(records, { files: want.files }), [], 'no item named');
});

test('choosing the PC to copy from: the one with the most files', () => {
  assert.strictEqual(L.choosePeer([]), null);
  const a = { peer: { id: 'a' }, have: ['x'] }, b = { peer: { id: 'b' }, have: ['x', 'y'] };
  assert.strictEqual(L.choosePeer([a, b, { peer: { id: 'c' }, have: [] }, null]).peer.id, 'b');
});

test('encryption: a changed byte or the wrong key is refused', () => {
  const k = crypto.randomBytes(32);
  const box = L.sealJson(k, 'aad', { x: 1 });
  assert.deepStrictEqual(L.openJson(k, 'aad', box), { x: 1 });
  assert.throws(() => L.openJson(k, 'other', box));
  assert.throws(() => L.openJson(crypto.randomBytes(32), 'aad', box));
  const bad = Buffer.from(box); bad[14] ^= 1;
  assert.throws(() => L.openJson(k, 'aad', bad));
});

test('file frames: order, truncation and forgery are caught', () => {
  const k = crypto.randomBytes(32), n = id();
  const f0 = L.sealFrame(k, n, 0, false, Buffer.from('ab')), f1 = L.sealFrame(k, n, 1, true, null);
  const r = new L.FrameReader(k, n);
  assert.deepStrictEqual(Buffer.concat(r.push(Buffer.concat([f0, f1.subarray(0, 5)]))).toString(), 'ab');
  assert.ok(!r.ended);
  r.push(f1.subarray(5));
  assert.ok(r.ended);
  assert.throws(() => new L.FrameReader(k, n).push(f1), 'a frame out of order');
  assert.throws(() => new L.FrameReader(k, id()).push(f0), 'a frame from another request');
  const big = Buffer.alloc(8); big.writeUInt32BE(10 * 1024 * 1024, 0);
  assert.throws(() => new L.FrameReader(k, n).push(big), 'oversized frame');
});

test('replay guard: old timestamps and repeated nonces are refused', () => {
  const g = new L.ReplayGuard(60000);
  const now = Date.now(), n = id();
  assert.ok(g.check(now, n, now));
  g.remember(n, now);
  assert.ok(!g.check(now, n, now), 'same nonce again');
  assert.ok(!g.check(now - 120000, id(), now), 'too old');
  assert.ok(!g.check(now + 120000, id(), now), 'too far ahead');
  assert.ok(!g.check(now, 'nothex', now));
});

test('limiter blocks an address after repeated failures', () => {
  const l = new L.Limiter(3, 60000, 1000);
  l.fail('192.168.1.9', 0); l.fail('192.168.1.9', 1);
  assert.ok(!l.isBlocked('192.168.1.9', 2));
  l.fail('192.168.1.9', 2);
  assert.ok(l.isBlocked('192.168.1.9', 3));
  assert.ok(!l.isBlocked('192.168.1.10', 3));
  assert.ok(!l.isBlocked('192.168.1.9', 2000));
});

// A server on 127.0.0.1 with one finished download, and the pairing state the App keeps.
async function rig(opts = {}) {
  const dir = tmp();
  const data = crypto.randomBytes(700 * 1024 + 13);
  fs.writeFileSync(path.join(dir, 'Game.7z.001'), data);
  const me = { id: id(), name: 'Desk PC' };
  const peers = [];
  let pairing = opts.code ? { code: opts.code, tries: 0 } : null;
  const records = [{ itemKey: 'pc games/game', remotePath: 'PC Games/Game', downloadDir: dir, files: [{ name: 'Game.7z.001', size: data.length, md5: crypto.createHash('md5').update(data).digest('hex') }] }];
  const srv = L.createServer({
    me, getPeers: () => peers, records: () => records,
    pairing: { active: () => pairing, onFail: () => { pairing.tries++; if (pairing.tries >= 3) pairing = null; }, onPaired: (p) => { peers.push(p); pairing = null; } },
    ...(opts.server || {})
  });
  const port = await srv.listen(0, '127.0.0.1');
  return { dir, data, me, peers, srv, port, records, setPairing: (p) => { pairing = p; }, close: () => srv.close() };
}

test('pairing with the right code gives both PCs the same key; the code works once', async () => {
  const r = await rig({ code: 'ABCDEFGH' });
  try {
    const laptop = { id: id(), name: 'Laptop' };
    const peer = await L.pairWith(laptop, '127.0.0.1', r.port, 'abcd-efgh');
    assert.strictEqual(peer.name, 'Desk PC');
    assert.strictEqual(peer.id, r.me.id);
    assert.strictEqual(r.peers.length, 1);
    assert.strictEqual(r.peers[0].name, 'Laptop');
    assert.ok(r.peers[0].key.equals(peer.key));
    await assert.rejects(L.pairWith({ id: id(), name: 'X' }, '127.0.0.1', r.port, 'ABCDEFGH'), (e) => e.kind === 'notPairing');
  } finally { await r.close(); }
});

test('a wrong code stores nothing, and three wrong codes end the pairing', async () => {
  const r = await rig({ code: 'ABCDEFGH' });
  try {
    for (let i = 0; i < 3; i++) await assert.rejects(L.pairWith({ id: id(), name: 'Bad' }, '127.0.0.1', r.port, 'ABCDEFGJ'), (e) => e.kind === 'code');
    assert.strictEqual(r.peers.length, 0);
    await assert.rejects(L.pairWith({ id: id(), name: 'Late' }, '127.0.0.1', r.port, 'ABCDEFGH'), (e) => e.kind === 'notPairing');
  } finally { await r.close(); }
});

test('paired PCs copy a file; the copy is complete and its checksum matches', async () => {
  const r = await rig({ code: 'ABCDEFGH' });
  try {
    const laptop = { id: id(), name: 'Laptop' };
    const peer = { ...(await L.pairWith(laptop, '127.0.0.1', r.port, 'ABCDEFGH')), port: r.port };
    const hello = await L.call(laptop, peer, { op: 'hello' });
    assert.strictEqual(hello.name, 'Desk PC');
    const have = await L.call(laptop, peer, { op: 'have', itemKey: 'pc games/game', files: [{ name: 'Game.7z.001', size: r.data.length }, { name: 'Game.7z.002', size: 5 }] });
    assert.deepStrictEqual(have.have, ['Game.7z.001']);
    const out = path.join(tmp(), 'copy.armlan');
    let last = 0;
    const res = await L.fetchFile(laptop, peer, { itemKey: 'pc games/game', file: { name: 'Game.7z.001', size: r.data.length } }, out, { onProgress: (b) => { last = b; } });
    assert.strictEqual(res.bytes, r.data.length);
    assert.strictEqual(last, r.data.length);
    assert.ok(fs.readFileSync(out).equals(r.data));
    assert.strictEqual(res.md5, r.records[0].files[0].md5);
    // a file that is not in the records, or a path that tries to leave the folder, is refused
    await assert.rejects(L.fetchFile(laptop, peer, { itemKey: 'pc games/game', file: { name: '../x', size: 3 } }, out + '2'), /missing/);
    await assert.rejects(L.fetchFile(laptop, peer, { itemKey: 'pc games/other', file: { name: 'Game.7z.001', size: r.data.length } }, out + '3'), /missing/);
  } finally { await r.close(); }
});

// Sends one raw request to the server and returns the status code.
function raw(port, headers, body) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: '/v1', method: 'POST', headers: { ...headers, 'Content-Length': body.length } }, (res) => { res.resume(); resolve(res.statusCode); });
    req.on('error', reject);
    req.end(body);
  });
}

test('requests without the pair key, replayed or out of date are refused', async () => {
  const r = await rig();
  const key = crypto.randomBytes(32);
  const laptop = { id: id(), name: 'Laptop' };
  r.peers.push({ id: laptop.id, name: 'Laptop', key });
  try {
    const peer = { id: r.me.id, key, addr: '127.0.0.1', port: r.port };
    assert.strictEqual((await L.call(laptop, peer, { op: 'hello' })).ok, true);
    // wrong key
    await assert.rejects(L.call(laptop, { ...peer, key: crypto.randomBytes(32) }, { op: 'hello' }), /401/);
    // unknown PC
    await assert.rejects(L.call({ id: id(), name: 'Stranger' }, peer, { op: 'hello' }), /401/);
    // replay of a captured request
    const ts = String(Date.now()), nonce = id();
    const k = L.hkdf(key, Buffer.from(nonce, 'hex'), 'armgddn-lan req v1');
    const body = L.sealJson(k, `1|${laptop.id}|${r.me.id}|${ts}|${nonce}`, { op: 'hello' });
    const h = { 'x-al-peer': laptop.id, 'x-al-ts': ts, 'x-al-nonce': nonce };
    assert.strictEqual(await raw(r.port, h, body), 200);
    assert.strictEqual(await raw(r.port, h, body), 401, 'replay');
    // an old timestamp
    const ts2 = String(Date.now() - 60 * 60 * 1000), n2 = id();
    const body2 = L.sealJson(L.hkdf(key, Buffer.from(n2, 'hex'), 'armgddn-lan req v1'), `1|${laptop.id}|${r.me.id}|${ts2}|${n2}`, { op: 'hello' });
    assert.strictEqual(await raw(r.port, { 'x-al-peer': laptop.id, 'x-al-ts': ts2, 'x-al-nonce': n2 }, body2), 401);
  } finally { await r.close(); }
});

test('an address that keeps failing is blocked', async () => {
  const r = await rig();
  try {
    for (let i = 0; i < 10; i++) await raw(r.port, { 'x-al-peer': id(), 'x-al-ts': String(Date.now()), 'x-al-nonce': id() }, Buffer.from('x')).catch(() => 0);
    await assert.rejects(raw(r.port, {}, Buffer.from('x')));   // the connection is dropped
  } finally { await r.close(); }
});

test('the client refuses to connect to a public address', async () => {
  await assert.rejects(L.call({ id: id() }, { id: id(), key: crypto.randomBytes(32), addr: '8.8.8.8', port: 47630 }, { op: 'hello' }), /home network/);
});

test('discovery: only a PC holding the pair key answers, and the answer proves it', () => {
  const k = crypto.randomBytes(32);
  const mine = [{ id: 'p', key: k }];
  const p = L.buildProbe(mine);
  assert.ok(!JSON.stringify(p.msg).includes('p"'), 'no ids in the probe');
  const g = new L.ReplayGuard();
  assert.strictEqual(L.answerProbe(p.msg, [{ id: 'x', key: crypto.randomBytes(32) }], 47630, g), null, 'unpaired device stays silent');
  const ans = L.answerProbe(p.msg, mine, 47630, g);
  assert.ok(ans);
  assert.strictEqual(L.answerProbe(p.msg, mine, 47630, g), null, 'a replayed probe gets no answer');
  assert.deepStrictEqual(L.readAnswer(ans, p.n, mine), { peer: mine[0], port: 47630 });
  assert.strictEqual(L.readAnswer({ ...ans, port: 1234 }, p.n, mine), null, 'a changed port is caught');
  assert.strictEqual(L.readAnswer(ans, id(), mine), null, 'answer to another probe');
});

test('discovery over UDP on this PC finds the paired PC and the pairing PC', async () => {
  const k = crypto.randomBytes(32);
  let pairingOn = true;
  const udpPort = 40000 + Math.floor(Math.random() * 20000);
  const resp = L.createResponder({ port: udpPort, getPeers: () => [{ id: 'laptop', key: k }], getPort: () => 47630, pairingActive: () => pairingOn });
  await resp.start();
  try {
    const found = await L.probe({ peers: [{ id: 'desk', key: k }], targets: ['127.0.0.1'], port: udpPort, waitMs: 300 });
    assert.strictEqual(found.length, 1);
    assert.strictEqual(found[0].peer.id, 'desk');
    assert.strictEqual(found[0].port, 47630);
    const none = await L.probe({ peers: [{ id: 'desk', key: crypto.randomBytes(32) }], targets: ['127.0.0.1'], port: udpPort, waitMs: 300 });
    assert.strictEqual(none.length, 0);
    assert.strictEqual((await L.probe({ pairing: true, targets: ['127.0.0.1'], port: udpPort, waitMs: 300 })).length, 1);
    pairingOn = false;
    assert.strictEqual((await L.probe({ pairing: true, targets: ['127.0.0.1'], port: udpPort, waitMs: 300 })).length, 0);
  } finally { resp.close(); }
});
