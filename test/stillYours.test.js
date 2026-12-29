'use strict';
// Dec 27 2026 review, fourth pass: retries that outlive a pause or a resume, a drive that drops out during a comics or music scan, the list
// of unfinished downloads, Cancel after a restart, Resume during quiet hours, and the sign-in used for the site's checks.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');
const { EventEmitter } = require('events');
const stub = new Proxy(function () {}, { get: (t, k) => (k === 'isPackaged' ? false : k === 'then' ? undefined : stub), apply: () => stub, construct: () => stub });
const realLoad = Module._load;
const handlers = {};
let request = null; let spawned = [];
Module._load = function (name) {
  if (name === 'electron') return new Proxy({ app: { getVersion: () => '1.0.0', getPath: () => os.tmpdir() }, ipcMain: { handle: (n, f) => { handlers[n] = f; } } }, { get: (t, k) => t[k] || stub });
  if (name.startsWith('@sentry/')) return stub;
  if (name === 'https') return new Proxy(realLoad.apply(this, arguments), { get: (t, k) => (k === 'request' ? (...a) => request(...a) : t[k]) });
  if (name === 'child_process') return new Proxy(realLoad.apply(this, arguments), { get: (t, k) => (k === 'spawn' ? () => { const p = new EventEmitter(); p.stdout = new EventEmitter(); p.stderr = new EventEmitter(); p.exitCode = null; p.signalCode = null; p.kill = () => true; spawned.push(p); return p; } : t[k]) });
  return realLoad.apply(this, arguments);
};
const ctx = require('../main/context');
const manifest = require('../main/manifest');
const { downloadFile } = require('../main/downloader');
const { dropQueuedTasks } = require('../main/scheduler');
const quiet = require('../main/quietHours');
const inflight = require('../inflightStore');
const comics = require('../comicsScan');
const music = require('../musicScan');
require('../main/ipcDownloads').register();
Module._load = realLoad;
const ID = '11111111-1111-4111-8111-111111111111';
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'agstill-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what) { const end = Date.now() + 4000; while (!fn()) { if (Date.now() > end) throw new Error('timed out: ' + what); await tick(); } }

function setup(t, over = {}) {
  const dir = tmp(t); const downloads = new Map(); spawned = [];
  const d = { id: ID, name: 'Game', baseDir: dir, downloadDir: path.join(dir, 'Game'), files: [], failedFiles: [], activeFiles: {}, activeProcesses: [], triedMirrors: ['PC-1'], actualRemote: 'PC-1', status: 'downloading', paused: false, cancelled: false,
    manifestUrl: 'https://www.armgddnbrowser.com/api/manifest?remote=PC&path=Game', token: 'tok', totalSize: 8, downloadedSize: 0, completedFiles: 0, fileCount: 1, ...over };
  downloads.set(ID, d); fs.mkdirSync(path.join(dir, 'Game'), { recursive: true });
  ctx.provide({
    activeDownloads: downloads, settings: { maxConcurrentDownloads: 3, downloadPath: dir }, downloadHistory: [], SMOKE_TEST: true, sessionToken: 'tok',
    adaptiveScheduler: { pending: [], pumping: false, runningByDownloadId: new Map() }, globalConcurrencyPool: { limit: 3, inUse: 0, serverLimit: null, waiters: [] },
    inflightFile: () => path.join(dir, 'inflight.json'), getHistoryPath: () => path.join(dir, 'history.json'), mainWindowAlive: () => false, sendToMain: () => { },
    hashChecksRunning: new Map(), nativeWindow: null, mainWindow: null, lastScheduleBanner: '', lastScheduleLimit: null, NETWORK_DOWN_CODES: new Set(['ENOTFOUND']),
    withSupportFooter: (a, b) => a + '\n' + (b || ''), getRclonePath: () => 'rclone', getEmptyRcloneConfigPath: () => 'empty', MIRROR_EARLY_STALL_MS: 45000, STALL_SAME_MIRROR_RETRIES: 3,
    CLOCK_CERT_RE: /not yet valid/, AUTO_RETRY_TRANSIENT_RE: /never-matches/, AUTO_RETRY_BLOCK_RE: /never-matches/, AUTO_RETRY_MAX: 5, mirrorCooldowns: new Map(), completeDownload: () => { }, ALLOWED_SERVICE_HOSTS: new Set(['www.armgddnbrowser.com']), lastUIUpdate: new Map(), UI_UPDATE_INTERVAL: 0, MIRROR_COOLDOWN_MS: 1000, EXPECTED_FAILURE_RE: /./, isErrorReportingEnabled: () => false, ignoreProxyEnv: false, pauseDownloadById: require('../main/downloadControl').pauseDownloadById,
    progressReportBackoffUntilMs: Date.now() + 1e6, progressReportMinIntervalMs: 1e6, lastProgressReport: 0, SCHEDULE_ACTIVE_STATES: ['downloading', 'in_progress', 'starting'],
  });
  return { d, dir };
}
// A site that answers a manifest request only when the test says so.
function heldSite(files, actualRemote = 'PC-2') {
  const held = [];
  request = (o, cb) => {
    const req = new EventEmitter(); Object.assign(req, { write() { }, setTimeout() { }, destroy() { } });
    req.end = () => { held.push(() => { const res = new EventEmitter(); Object.assign(res, { statusCode: 200, headers: {}, complete: true, resume() { } }); cb(res); res.emit('data', JSON.stringify({ success: true, actualRemote, files })); res.emit('end'); res.emit('close'); }); };
    return req;
  };
  return held;
}

test('a file waiting for a fresh link does not start again beside a resume, or after a pause', async (t) => {
  const file = { name: 'a.bin', path: 'a.bin', size: 8, url: 'https://dl.invalid/a.bin' };
  for (const [what, act, expected] of [['resumed', (d) => dropQueuedTasks(d.id), 0], ['paused', (d) => { d.paused = true; }, 0], ['left alone', () => { }, 1]]) {
    const { d } = setup(t); const held = heldSite([file]); const started = [];
    ctx.provide({ downloadFile: async (id, f) => { started.push(f.name); } });
    const run = manifest.refetchManifestAndRetryExpiredLink(ID, d, file, d.downloadDir);
    await until(() => held.length === 1, 'the site is asked'); act(d); held.shift()();
    assert.equal(await run, true, what); assert.equal(started.length, expected, what);
  }
});

test('changing to another mirror stops when the download was resumed meanwhile', { timeout: 10000 }, async (t) => {
  for (const resumed of [true, false]) {
    const { d } = setup(t); const file = { name: 'a.bin', path: 'a.bin', size: 8, url: 'https://dl.invalid/a.bin' };
    const held = heldSite([file]);
    const run = downloadFile(ID, file, d.downloadDir).then(() => 'ended', (e) => e);
    await until(() => spawned.length === 1, 'the first try starts');
    spawned[0].exitCode = 1; spawned[0].stderr.emit('data', 'Failed to copyurl: stream error: stream ID 1; INTERNAL_ERROR'); spawned[0].emit('close', 1);
    await until(() => held.length === 1, 'another mirror is asked for');
    if (resumed) { dropQueuedTasks(ID); d.status = 'in_progress'; d.failedFiles = []; }
    held.shift()(); await tick(60);
    if (resumed) {
      assert.equal(await run, 'ended'); assert.deepEqual([d.actualRemote, d.status, d.failedFiles], ['PC-1', 'in_progress', []]);
      assert.equal(ctx.globalConcurrencyPool.inUse, 0, 'its place in the queue is free again');
    } else { assert.equal(d.actualRemote, 'PC-2'); d.cancelled = true; for (const p of d.activeProcesses) p.kill(); }
  }
});

test('a drive that drops out during a scan ends it; a folder that cannot be opened is only counted', (t) => {
  for (const [lib, ext] of [[comics, '.cbz'], [music, '.mp3']]) {
    const root = tmp(t);
    for (const s of ['A', 'B', 'C']) { fs.mkdirSync(path.join(root, s)); fs.writeFileSync(path.join(root, s, 'x' + ext), Buffer.alloc(4096)); }
    const real = fs.readdirSync; let gone = () => false;
    t.after(() => { fs.readdirSync = real; });
    fs.readdirSync = (d, o) => { if (gone(String(d))) throw Object.assign(new Error('gone'), { code: 'EIO' }); return real(d, o); };
    let seenA = false;
    gone = (d) => { if (path.basename(d) === 'A') { seenA = true; return false; } return seenA; };
    assert.throws(() => lib.scanFolder(root), { code: 'DRIVE_GONE' }, ext);
    gone = (d) => path.basename(d) === 'B';
    const r = lib.scanFolder(root);
    assert.deepEqual([r.rows.length, r.unreadable], [2, 1], ext);
    fs.readdirSync = real;
    assert.throws(() => lib.scanFolder(path.join(root, 'nope')), { code: 'DRIVE_GONE' });
  }
});

test('the list of unfinished downloads survives a file that cannot be read', (t) => {
  const f = path.join(tmp(t), 'inflight.json');
  const entry = (id) => ({ id, name: id, resume: { remote: 'PC-1', path: id }, totalSize: 5, progress: 1 });
  inflight.upsert(f, entry('a')); inflight.upsert(f, entry('b')); inflight.load(f);
  fs.writeFileSync(f, '\0\0\0\0');
  inflight.upsert(f, entry('c'));
  assert.deepEqual(inflight.load(f).map((e) => e.id).sort(), ['a', 'b', 'c']);
});

test('Cancel after a restart removes the half-done files and nothing else', async (t) => {
  const make = (over) => {
    const s = setup(t, { restored: true, paused: true, status: 'paused', downloadDir: undefined, resume: { remote: 'PC-1', path: 'Game', dest: '' }, ...over });
    const g = path.join(s.dir, 'Game', 'sub'); fs.mkdirSync(g, { recursive: true });
    for (const n of ['done.7z', 'big.7z.armdl', 'big.7z.armseg', 'small.bin', 'small.bin.armpart']) fs.writeFileSync(path.join(g, n), 'x');
    return { ...s, left: () => fs.readdirSync(g).sort() };
  };
  let s = make();
  const all = s.left();
  assert.equal((await handlers['cancel-download'](null, ID)).cleanupWarning, false);
  assert.deepEqual(s.left(), ['done.7z']); assert.equal(ctx.activeDownloads.size, 0);
  s = make(); ctx.activeDownloads.set('other', { id: 'other', name: 'Game', downloadDir: path.join(s.dir, 'Game') });
  await handlers['cancel-download'](null, ID); assert.deepEqual(s.left(), all, 'another download uses the folder');
  s = make({ resume: { remote: 'Music', path: 'Game', dest: 'music' } });
  await handlers['cancel-download'](null, ID); assert.deepEqual(s.left(), all, 'a music library is left alone');
  s = make({ __resumingUntil: Date.now() + 5000 });
  await handlers['cancel-download'](null, ID); assert.deepEqual(s.left(), all, 'Resume was just pressed');
});

test('Resume pressed during quiet hours is respected until they end', (t) => {
  const { d } = setup(t, { status: 'paused', paused: true, pausedBySchedule: true });
  const always = { enabled: true, days: [0, 1, 2, 3, 4, 5, 6], start: '00:00', end: '00:00', action: 'pause' };
  const sched = require('../schedule');
  const now = new Date(); const hm = (m) => { const x = new Date(now.getTime() + m * 60000); return String(x.getHours()).padStart(2, '0') + ':' + String(x.getMinutes()).padStart(2, '0'); };
  ctx.settings.schedule = { ...always, start: hm(-60), end: hm(60) };
  assert.equal(sched.activeWindow(ctx.settings.schedule).action, 'pause', 'the test runs inside quiet hours');
  quiet.memberResumed(d); d.paused = false; d.status = 'downloading';
  quiet.scheduleTick(); assert.equal(d.paused, false, 'not paused again');
  d.paused = true; d.status = 'paused';                                 // the member pauses it
  ctx.settings.schedule = null; let resumed = 0; ctx.provide({ resumeDownloadFiles: async () => { resumed++; } });
  quiet.scheduleTick(); assert.equal(resumed, 0, 'the member\'s own pause stays');
  d.paused = false; d.status = 'downloading'; ctx.settings.schedule = { ...always, start: hm(-60), end: hm(60) };
  quiet.scheduleTick(); assert.equal(d.paused, true, 'the next quiet hours pause it again');
});

test('no part of the App uses the true/false of loadSession() as the sign-in', () => {
  const root = path.join(__dirname, '..');
  for (const f of ['main.js', ...fs.readdirSync(path.join(root, 'main')).filter((n) => n.endsWith('.js')).map((n) => 'main/' + n)]) {
    assert.ok(!/(\|\||=|return)\s*loadSession\(\)/.test(fs.readFileSync(path.join(root, f), 'utf8')), f);
  }
});
