'use strict';
// Share downloads between the member's own PCs on the home network (George, Dec 11 2026). The protocol and its security are in ../lanShare.js;
// this file keeps the pairing state, lists what this PC offers (its own records of finished downloads), copies files for the downloader and
// answers the Settings page. Off unless the member turns on Settings > Downloads > "Share my downloads with my other PCs".
//
// The site is still asked for permission and the manifest exactly as before (main/ipcDownloads.js); only the bytes of a file come from the
// other PC, and only when it has the same file (same download, name and size, and checksum when the manifest has one). Any problem falls
// back to the internet for that file. The automatic file check after the download still runs on the result.
const ctx = require('./context');
const core = require('../lanShare');
const secureStore = require('../secureStore');
const hashCheck = require('../hashCheck');
const { ResumeProc } = require('../resumeDownload');
const { logToFile } = require('./log');
const { parseRcloneProgress } = require('./progress');
const { app, ipcMain } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MAX_RECORDS = 300;
const MAX_FILES = 20000;
const MAX_PEERS = 8;
const MAX_COPIES = 4;
const PLAN_RETRY_MS = 3 * 60 * 1000;

const st = {
  loaded: false, loading: null,
  me: { id: '', name: '' },
  peers: [],                 // { id, name, key (Buffer), addr, port, pairedAt, lastSeen }
  server: null, responder: null, port: 0, running: false, error: '',
  pairing: null,             // { code, expiresAt, tries }
  copies: 0, waiters: []
};

const userData = () => app.getPath('userData');
const stateFile = () => path.join(userData(), 'lan-share.json');
const recordsFile = () => path.join(userData(), 'lan-records.json');
const enabled = () => !!(ctx.settings && ctx.settings.lanShare === true) && !ctx.SMOKE_TEST;
const pcName = () => String(os.hostname() || 'PC').replace(/\.local$/i, '').slice(0, 60) || 'PC';

function writeAtomic(file, text) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

// ---- Pairing state (pair keys are encrypted with the OS key store when it is available, like the sign-in token) ----
async function load() {
  if (st.loaded) return;
  if (st.loading) return st.loading;
  st.loading = (async () => {
    let doc = null;
    try { doc = JSON.parse(fs.readFileSync(stateFile(), 'utf8')); } catch (e) { }
    st.me = { id: doc && /^[0-9a-f]{32}$/.test(String(doc.id || '')) ? doc.id : crypto.randomBytes(16).toString('hex'), name: pcName() };
    st.peers = [];
    for (const p of (doc && Array.isArray(doc.peers) ? doc.peers : []).slice(0, MAX_PEERS)) {
      try {
        let keyB64 = '';
        if (p.enc) keyB64 = await secureStore.decrypt(Buffer.from(String(p.key || ''), 'base64'));
        else keyB64 = String(p.key || '');
        const key = Buffer.from(keyB64, 'base64');
        if (key.length !== 32 || !/^[0-9a-f]{32}$/.test(String(p.id || ''))) continue;
        st.peers.push({ id: p.id, name: String(p.name || 'PC').slice(0, 60), key, addr: core.isPrivateAddress(p.addr) ? String(p.addr) : '', port: Number(p.port) || 0, pairedAt: Number(p.pairedAt) || 0, lastSeen: Number(p.lastSeen) || 0 });
      } catch (e) { logToFile('[LanShare] a paired PC could not be read and was skipped: ' + (e && e.message)); }
    }
    st.loaded = true;
    if (!doc) await save();
  })();
  try { await st.loading; } finally { st.loading = null; }
}

async function save() {
  try {
    let canEncrypt = false;
    try { canEncrypt = await secureStore.isAvailable(); } catch (e) { }
    const peers = [];
    for (const p of st.peers) {
      const raw = p.key.toString('base64');
      const key = canEncrypt ? Buffer.from(await secureStore.encrypt(raw)).toString('base64') : raw;
      peers.push({ id: p.id, name: p.name, enc: canEncrypt, key, addr: p.addr || '', port: p.port || 0, pairedAt: p.pairedAt || 0, lastSeen: p.lastSeen || 0 });
    }
    writeAtomic(stateFile(), JSON.stringify({ v: 1, id: st.me.id, peers }, null, 1));
  } catch (e) { logToFile('[LanShare] could not save the paired PCs: ' + (e && e.message)); }
}

// ---- What this PC offers: its own records of finished downloads ----
function readOwnRecords() {
  try { const a = JSON.parse(fs.readFileSync(recordsFile(), 'utf8')); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
// Called when a download finishes (main/completion.js). Kept even while sharing is off: it is only a local list, so turning sharing on later
// already offers the games downloaded before.
function noteFinished(download) {
  try {
    if (!download || !download.downloadDir || download.toComics) return;
    if (Array.isArray(download.failedFiles) && download.failedFiles.length) return;
    if (download.checkOk === false) return;
    const files = (Array.isArray(download.files) ? download.files : []).filter((f) => f && f.name && Number(f.size) > 0).slice(0, MAX_FILES)
      .map((f) => ({ name: String(f.name), size: Number(f.size), ...(f.md5 ? { md5: String(f.md5).toLowerCase() } : {}) }));
    if (!files.length) return;
    const rec = { id: String(download.id), itemKey: String(download.itemKey || ''), remotePath: String(download.remotePath || ''), name: String(download.name || ''), downloadDir: String(download.downloadDir), at: Date.now(), files };
    const list = readOwnRecords().filter((r) => r && r.id !== rec.id && !(r.downloadDir === rec.downloadDir && r.itemKey === rec.itemKey));
    list.unshift(rec);
    writeAtomic(recordsFile(), JSON.stringify(list.slice(0, MAX_RECORDS)));
  } catch (e) { logToFile('[LanShare] could not record a finished download: ' + (e && e.message)); }
}
// Own records, plus finished downloads from before this feature (history + their saved checksum list). A download whose file check failed is
// never offered.
function records() {
  const hist = Array.isArray(ctx.downloadHistory) ? ctx.downloadHistory : [];
  const bad = new Set(hist.filter((h) => h && (h.status !== 'completed' || (h.didCheck && h.checkOk === false))).map((h) => String(h.id)));
  const out = readOwnRecords().filter((r) => r && !bad.has(String(r.id)));
  const have = new Set(out.map((r) => String(r.id)));
  for (const h of hist.slice(0, MAX_RECORDS)) {
    if (!h || h.status !== 'completed' || bad.has(String(h.id)) || have.has(String(h.id)) || !h.downloadDir) continue;
    const doc = hashCheck.loadManifest(userData(), h.id);
    if (!doc || !Array.isArray(doc.files) || path.resolve(String(doc.downloadDir || '')) !== path.resolve(String(h.downloadDir))) continue;
    out.push({ id: String(h.id), itemKey: String(h.itemKey || ''), remotePath: String(h.remotePath || ''), name: String(h.name || ''), downloadDir: String(h.downloadDir), files: doc.files });
  }
  return out;
}

// ---- Pairing ----
function pairingActive() {
  if (st.pairing && (Date.now() > st.pairing.expiresAt || st.pairing.tries >= core.CODE_TRIES)) st.pairing = null;
  return st.pairing;
}
function upsertPeer(peer) {
  const p = { ...peer, addr: core.isPrivateAddress(peer.addr) ? peer.addr : '', lastSeen: Date.now() };
  st.peers = [p, ...st.peers.filter((x) => x.id !== p.id)].slice(0, MAX_PEERS);
}

// ---- Server ----
async function start() {
  await load();
  if (st.running || !enabled()) return;
  st.error = '';
  const server = core.createServer({
    me: st.me, getPeers: () => st.peers, records,
    pairing: {
      active: pairingActive,
      onFail: () => { if (st.pairing) st.pairing.tries++; },
      onPaired: (peer) => { upsertPeer(peer); st.pairing = null; st.lastPaired = { name: peer.name, at: Date.now() }; logToFile('[LanShare] paired with another PC'); save(); }
    },
    log: logToFile
  });
  let port = 0;
  try { port = await server.listen(core.TCP_PORT); } catch (e) {
    try { port = await server.listen(0); } catch (e2) { st.error = String(e2 && e2.message || e2); logToFile('[LanShare] could not start: ' + st.error); return; }
  }
  st.server = server; st.port = port; st.running = true;
  const responder = core.createResponder({ getPeers: () => st.peers, getPort: () => st.port, pairingActive: () => !!pairingActive() });
  try { await responder.start(); st.responder = responder; } catch (e) { responder.close(); logToFile('[LanShare] discovery is unavailable on this PC (' + (e && e.code || e) + '); paired PCs reach it at its last address'); }
  logToFile(`[LanShare] sharing on, port ${port}`);
}
async function stop() {
  st.pairing = null;
  const s = st.server; st.server = null; st.running = false;
  if (st.responder) { st.responder.close(); st.responder = null; }
  if (s) { await s.close(); logToFile('[LanShare] sharing off'); }
}
function startIfEnabled() { if (enabled()) start().catch((e) => logToFile('[LanShare] start failed: ' + (e && e.message))); }

// ---- Finding paired PCs and what they have ----
async function reachablePeers() {
  await load();
  if (!st.peers.length) return [];
  const found = await core.probe({ peers: st.peers, waitMs: 1200 }).catch(() => []);
  const now = Date.now();
  const out = [];
  for (const f of found) { f.peer.addr = f.addr; f.peer.port = f.port; f.peer.lastSeen = now; out.push(f.peer); }
  // Not heard on the broadcast (discovery blocked by the router or a firewall): try the address it had last time.
  const rest = st.peers.filter((p) => !out.includes(p) && p.addr && p.port);
  await Promise.all(rest.map(async (p) => { try { const h = await core.call(st.me, p, { op: 'hello' }, 2500); if (h && h.ok) { p.lastSeen = now; out.push(p); } } catch (e) { } }));
  if (found.length) save();
  return out;
}
async function planFor(download) {
  const peers = await reachablePeers();
  const want = { itemKey: String(download.itemKey || ''), remotePath: String(download.remotePath || ''), files: (download.files || []).filter((f) => f && f.name && Number(f.size) > 0).slice(0, 5000).map((f) => ({ name: String(f.name), size: Number(f.size), md5: f.md5 ? String(f.md5) : '' })) };
  if (!want.files.length || (!want.itemKey && !want.remotePath)) return null;
  const answers = await Promise.all(peers.map(async (peer) => {
    try { const r = await core.call(st.me, peer, { op: 'have', ...want }, 8000); return { peer, have: Array.isArray(r && r.have) ? r.have.map(String) : [] }; } catch (e) { return null; }
  }));
  const best = core.choosePeer(answers);
  if (!best) return null;
  if (best.peer.name) best.peer.name = String(best.peer.name);
  logToFile(`[LanShare] ${best.have.length} of ${want.files.length} file(s) of ${download.name || 'a download'} can come from ${best.peer.name} on the home network`);
  return { peer: best.peer, names: new Set(best.have), failures: 0 };
}
async function getPlan(download) {
  const c = download.__lan;
  if (c && (c.plan || Date.now() - c.at < PLAN_RETRY_MS)) return c.promise;
  const entry = { at: Date.now(), plan: null, promise: null };
  entry.promise = planFor(download).then((p) => { entry.plan = p; return p; }).catch(() => null);
  download.__lan = entry;
  return entry.promise;
}

async function slot() {
  if (st.copies < MAX_COPIES) { st.copies++; return; }
  await new Promise((resolve) => st.waiters.push(resolve));
  st.copies++;
}
function unslot() { st.copies = Math.max(0, st.copies - 1); const w = st.waiters.shift(); if (w) w(); }

// Called by the downloader for each file before it goes to the internet. Returns 'done' (the file is complete at outputPath),
// 'stopped' (paused or cancelled meanwhile) or 'skip' (download it from the internet as usual).
async function tryLanCopy(download, file, outputPath, fileKey) {
  if (!enabled() || !download || !file || !(Number(file.size) > 0)) return 'skip';
  await load();
  if (!st.peers.length) return 'skip';
  const plan = await getPlan(download);
  if (!plan || !plan.names.has(String(file.name)) || download.cancelled || download.paused) return 'skip';
  await slot();
  const tempPath = outputPath + '.armlan';
  const sig = { aborted: false, onabort: null };
  const proc = new ResumeProc(() => { sig.aborted = true; try { if (sig.onabort) sig.onabort(); } catch (e) { } });
  const info = download.activeFiles && download.activeFiles[fileKey];
  try {
    if (download.cancelled || download.paused) return 'stopped';
    if (info) { info.source = 'lan'; info.lanFrom = plan.peer.name; }
    download.lanFrom = plan.peer.name;
    download.activeProcesses.push(proc);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    let spBytes = null, spAt = 0, spRate = 0;
    const mb = (n) => `${(n / 1048576).toFixed(3)} MiB`;
    const started = Date.now();
    const res = await core.fetchFile(st.me, plan.peer, { itemKey: download.itemKey || '', remotePath: download.remotePath || '', file: { name: String(file.name), size: Number(file.size), md5: file.md5 || '' } }, tempPath, {
      signal: sig,
      onProgress: (bytes, total) => {
        const now = Date.now();
        if (spBytes === null) { spBytes = bytes; spAt = now; } else if (now - spAt >= 1000) { const inst = (bytes - spBytes) / ((now - spAt) / 1000); spRate = spRate > 0 ? 0.6 * spRate + 0.4 * inst : inst; spBytes = bytes; spAt = now; } else return;
        const pct = total > 0 ? Math.min(100, Math.floor(bytes / total * 100)) : 0;
        const eta = spRate > 0 && total > bytes ? Math.ceil((total - bytes) / spRate) : 0;
        try { parseRcloneProgress(download.id, fileKey, `\r${mb(bytes)} / ${mb(total)}, ${pct}%, ${(spRate / 1048576).toFixed(3)} MiB/s, ETA ${eta > 0 ? `${eta}s` : '-'}\r`); } catch (e) { }
      }
    });
    const want = file.md5 && /^[0-9a-f]{32}$/i.test(String(file.md5)) ? String(file.md5).toLowerCase() : '';
    if (want && res.md5 !== want) throw new Error('checksum does not match the site\'s');
    fs.renameSync(tempPath, outputPath);
    for (const s of ['.armpart', '.armdl', '.armseg', '.armseg.tmp']) { try { fs.unlinkSync(outputPath + s); } catch (e) { } }
    const sec = Math.max(0.001, (Date.now() - started) / 1000);
    logToFile(`[LanShare] copied ${file.name} from ${plan.peer.name} (${(res.bytes / 1048576).toFixed(1)} MiB, ${(res.bytes * 8 / sec / 1e6).toFixed(0)} Mbit/s)`);
    return 'done';
  } catch (e) {
    try { fs.unlinkSync(tempPath); } catch (e2) { }
    if (sig.aborted || download.cancelled || download.paused) return 'stopped';
    plan.names.delete(String(file.name));
    plan.failures++;
    if (plan.failures >= 3) plan.names.clear();   // that PC keeps failing: the rest come from the internet
    logToFile(`[LanShare] ${file.name} could not come from ${plan.peer.name} (${e && e.message ? e.message : e}); downloading it from the internet`);
    if (info) { delete info.source; delete info.lanFrom; info.progress = 0; }
    return 'skip';
  } finally {
    const i = download.activeProcesses.indexOf(proc);
    if (i !== -1) download.activeProcesses.splice(i, 1);
    proc.finish(0);
    if (download.lanFrom && !Object.values(download.activeFiles || {}).some((f) => f && f.source === 'lan')) download.lanFrom = '';
    unslot();
  }
}

// ---- Settings page ----
function publicState() {
  const p = pairingActive();
  return {
    enabled: enabled(), running: st.running, error: st.error, name: st.me.name, port: st.port,
    discovery: !!st.responder,
    peers: st.peers.map((x) => ({ id: x.id, name: x.name, lastSeen: x.lastSeen || 0 })),
    pairing: p ? { code: core.formatCode(p.code), expiresAt: p.expiresAt } : null,
    lastPaired: st.lastPaired && Date.now() - st.lastPaired.at < 60000 ? st.lastPaired.name : ''
  };
}

async function enterCode(raw) {
  await load();
  if (!enabled()) return { ok: false, error: 'off' };
  const code = core.normalizeCode(raw);
  if (!code) return { ok: false, error: 'badCode' };
  const found = await core.probe({ pairing: true, waitMs: 1500 }).catch(() => []);
  if (!found.length) return { ok: false, error: 'noneWaiting' };
  let lastKind = 'noneWaiting';
  for (const f of found) {
    try {
      const peer = await core.pairWith(st.me, f.addr, f.port, code);
      upsertPeer(peer);
      await save();
      logToFile('[LanShare] paired with another PC (code typed here)');
      return { ok: true, name: peer.name };
    } catch (e) { if (e && e.kind === 'code') lastKind = 'wrongCode'; logToFile('[LanShare] pairing try failed: ' + (e && e.message)); }
  }
  return { ok: false, error: lastKind };
}

function register() {
  ipcMain.handle('lan-share-state', async () => { await load(); return publicState(); });
  ipcMain.handle('lan-share-set', async (_e, on) => {
    ctx.settings = { ...ctx.settings, lanShare: on === true };
    try { require('./settings').saveSettings(); } catch (e) { }
    if (on === true) await start(); else await stop();
    return publicState();
  });
  ipcMain.handle('lan-share-pair-start', async () => {
    await load();
    if (!enabled()) return publicState();
    if (!st.running) await start();
    st.pairing = { code: core.newCode(), expiresAt: Date.now() + core.CODE_TTL_MS, tries: 0 };
    return publicState();
  });
  ipcMain.handle('lan-share-pair-stop', async () => { st.pairing = null; return publicState(); });
  ipcMain.handle('lan-share-pair-enter', async (_e, code) => enterCode(String(code || '').slice(0, 20)));
  ipcMain.handle('lan-share-forget', async (_e, peerId) => {
    await load();
    st.peers = st.peers.filter((p) => p.id !== String(peerId || ''));
    await save();
    return publicState();
  });
}

module.exports = { register, start, stop, startIfEnabled, tryLanCopy, noteFinished, records, publicState };
