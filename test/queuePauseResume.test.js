'use strict';
// Dec 27 2026 review: Pause left a download's waiting files in the start queue. After Resume (which fetches the missing files itself) the
// queue could start the same file a second time, two downloads writing one file, and the finished archive was damaged. A Resume pressed
// while the pause was still winding down was dropped, so the download stayed paused (also when quiet hours ended).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const stub = new Proxy(function () {}, { get: (t, k) => (k === 'isPackaged' ? false : k === 'then' ? undefined : stub), apply: () => stub, construct: () => stub });
const realLoad = Module._load;
Module._load = function (request) {
  if (request === 'electron' || request.startsWith('@sentry/')) return new Proxy({}, { get: () => stub });
  return realLoad.apply(this, arguments);
};
const ctx = require('../main/context');
const scheduler = require('../main/scheduler');
const control = require('../main/downloadControl');
Module._load = realLoad;

const ID = '11111111-1111-4111-8111-111111111111';
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, ms = 4000) { const end = Date.now() + ms; while (!fn()) { if (Date.now() > end) throw new Error('timed out: ' + what); await tick(); } }

function setup(names, { limit = 1 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agqueue-'));
  const running = [];         // { name, finish(), stop() } for every file being fetched now
  const twice = [];
  const starts = [];
  const downloads = new Map();
  const files = names.map((name) => ({ name, size: 4, url: 'https://example.invalid/' + name }));
  const d = { id: ID, name: 'Game', downloadDir: dir, files, fileCount: files.length, totalSize: 4 * files.length, completedFiles: 0, downloadedSize: 0, status: 'in_progress', paused: false, cancelled: false, failedFiles: [], activeFiles: {}, activeProcesses: [], pendingTaskCount: 0 };
  downloads.set(ID, d);
  ctx.provide({
    activeDownloads: downloads, settings: { maxConcurrentDownloads: limit, downloadPath: dir }, downloadHistory: [],
    adaptiveScheduler: { pending: [], pumping: false, runningByDownloadId: new Map(), lastDecisionLogAt: 0, lastStallLogAt: 0 },
    globalConcurrencyPool: { limit, inUse: 0, serverLimit: null, waiters: [] },
    getAppLoadInfo: async () => ({ success: true, concurrency: { effective: limit } }), updateProgress: () => { },
    inflightFile: () => path.join(dir, 'inflight.json'), getHistoryPath: () => path.join(dir, 'history.json'), SMOKE_TEST: true,
    mainWindowAlive: () => false, sendToMain: () => { }, hashChecksRunning: new Map(), nativeWindow: null, mainWindow: null,
    downloadFile: async (id, file, downloadDir, release) => {
      const free = release || await scheduler.acquireGlobalPoolSlot();
      starts.push(file.name);
      if (running.some((r) => r.name === file.name)) twice.push(file.name);
      d.activeFiles[file.name] = { name: file.name, status: 'downloading' };
      await new Promise((resolve) => {
        const me = { name: file.name };
        const end = () => { const i = running.indexOf(me); if (i < 0) return; running.splice(i, 1); delete d.activeFiles[file.name]; free(); resolve(); };
        me.finish = () => { fs.writeFileSync(path.join(downloadDir, file.name), 'done'); end(); };
        me.stop = end;
        running.push(me);
      });
    }
  });
  return { d, dir, files, running, twice, starts, stopAll: () => running.slice().forEach((r) => r.stop()) };
}

test('Pause takes the waiting files out of the start queue, so Resume never fetches a file twice', { timeout: 8000 }, async () => {
  const s = setup(['a.7z', 'b.7z', 'c.7z']);
  const first = Promise.all(s.files.map((f) => scheduler.enqueueAdaptiveTask(ID, f, s.dir).catch((e) => e)));
  await until(() => s.running.length === 1, 'the first file starts');
  control.pauseDownloadById(ID); s.stopAll();
  assert.ok((await Promise.race([first, tick(500).then(() => 'stuck')])) !== 'stuck', 'the paused run ends instead of waiting for ever');
  assert.equal(ctx.adaptiveScheduler.pending.length, 0, 'nothing of a paused download is left in the queue');
  ctx.settings.maxConcurrentDownloads = 3; ctx.getAppLoadInfo = async () => ({ success: true, concurrency: { effective: 3 } });
  const resumed = control.resumeDownloadFiles(ID);
  await until(() => s.running.length >= 1, 'the resume starts');
  scheduler.schedulerPump();             // any other download finishing a file does this
  await until(() => s.running.length >= 3, 'all three run'); await tick(30);
  assert.deepEqual(s.twice, []);
  assert.equal(s.running.length, 3);
  s.running.slice().forEach((r) => r.finish());
  await resumed;
  assert.deepEqual(s.starts.slice(1).sort(), ['a.7z', 'b.7z', 'c.7z']);
});

test('a file waiting for a free slot when its download is paused and resumed is not started by the old run', { timeout: 8000 }, async () => {
  const s = setup(['a.7z']);
  const free = await scheduler.acquireGlobalPoolSlot();                  // another download holds the only slot
  const old = scheduler.enqueueAdaptiveTask(ID, s.files[0], s.dir).then(() => 'ended', (e) => 'failed: ' + e.message);
  await tick();
  control.pauseDownloadById(ID);
  const resumed = control.resumeDownloadFiles(ID);
  await tick(300);
  free();
  assert.equal(await Promise.race([old, tick(2000).then(() => 'stuck')]), 'ended', 'a pause is not a failed file');
  await until(() => s.running.length >= 1, 'the resume starts it'); await tick(30);
  assert.deepEqual(s.starts, ['a.7z']);
  s.running[0].finish();
  await resumed;
});

test('Resume pressed while the pause is still winding down resumes the download', { timeout: 8000 }, async () => {
  const s = setup(['a.7z', 'b.7z']);
  const run = control.resumeDownloadFiles(ID);
  await until(() => s.running.length === 1, 'running');
  control.pauseDownloadById(ID);
  await control.resumeDownloadFiles(ID);          // the first run has not ended yet
  s.stopAll();
  await until(() => s.running.length === 1, 'it runs again');
  assert.equal(s.d.paused, false);
  s.running[0].finish(); await until(() => s.running.length === 1, 'second file'); s.running[0].finish();
  await run;
  assert.deepEqual(s.twice, []);
});

test('Pause, Resume, Pause quickly: it stays paused', { timeout: 8000 }, async () => {
  const s = setup(['a.7z', 'b.7z']);
  const run = control.resumeDownloadFiles(ID);
  await until(() => s.running.length === 1, 'running');
  control.pauseDownloadById(ID);
  await control.resumeDownloadFiles(ID);
  control.pauseDownloadById(ID);
  s.stopAll();
  await run; await tick(50);
  assert.equal(s.d.paused, true); assert.equal(s.d.status, 'paused'); assert.equal(s.running.length, 0);
});

test('a download from before a restart: Resume keeps the paused entry until the new download has started', async () => {
  const restore = require('../main/restore');
  const s = setup([]); ctx.activeDownloads.clear();
  const list = ctx.activeDownloads;
  const old = { id: ID, name: 'Game', restored: true, paused: true, status: 'paused', progress: 40, totalSize: 10, resume: { remote: 'PC1', path: 'Game', dest: '' }, statusMessage: '' };
  list.set(ID, old);
  let asked = 0;
  ctx.provide({ sessionToken: 'x'.repeat(40), pendingDeepLinks: [], mainWindowDidFinishLoad: false, postJsonWithBearer: async () => { asked++; return { statusCode: 200, json: { downloadToken: 'a'.repeat(32) } }; } });
  const session = require('../main/session');
  if (!session.savedSessionToken()) return assert.fail('the test needs a sign-in');
  assert.equal(await restore.resumeRestoredDownload(ID), true);
  assert.equal(list.get(ID), old, 'still in the list');
  assert.equal(await restore.resumeRestoredDownload(ID), true); assert.equal(asked, 1, 'a second press does not start it twice');
  restore.releaseRestored();                      // Cancel in the free-space box, or a site error
  assert.equal(list.get(ID), old); assert.match(old.statusMessage, /Press Resume/);
  await restore.resumeRestoredDownload(ID);
  const other = { id: 'o', name: 'Other', resume: { remote: 'PC1', path: 'Other', dest: '' } };
  list.set('o', other); restore.replaceRestored(other);
  assert.equal(list.get(ID), old, 'another game starting does not take it away');
  const fresh = { id: 'n', name: 'Game', resume: { remote: 'PC1', path: 'Game', dest: '' } };
  list.set('n', fresh); restore.replaceRestored(fresh);
  assert.deepEqual([...list.keys()], ['o', 'n'], 'replaced by the new download');
});

test('more files than slots, paused and resumed: in whatever order files finish, none is fetched by two runs at once', { timeout: 30000 }, async () => {
  for (const pick of ['one big file', 'oldest', 'newest']) {
    const s = setup(['a', 'b', 'c', 'd', 'e', 'f'], { limit: 3 });
    s.files.forEach((f) => { scheduler.enqueueAdaptiveTask(ID, f, s.dir).catch(() => { }); });
    await until(() => s.running.length === 3, 'three start');
    control.pauseDownloadById(ID); s.stopAll(); await tick(30);
    let ended = false;
    control.resumeDownloadFiles(ID).then(() => { ended = true; });
    await until(() => s.running.length === 3, 'the resume runs three'); scheduler.schedulerPump();
    for (let i = 0; i < 14 && !ended && !s.twice.length; i++) {
      const n = s.running.length;
      if (n) s.running[pick === 'oldest' || (pick === 'one big file' && i < 3) ? 0 : n - 1].finish();
      await tick(300);
    }
    assert.deepEqual(s.twice, [], `fetched by two runs at once (${pick})`);
    assert.equal(ended, true); assert.equal(s.starts.length, 9, 'three cut off by the pause, then six');
  }
});
