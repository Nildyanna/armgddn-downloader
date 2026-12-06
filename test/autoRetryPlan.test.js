'use strict';
// Download recovery (Dec 6 2026): a connection failure keeps trying again by itself for up to 24 hours, with growing gaps, and survives an App restart.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const plan = require('../main/autoRetryPlan');
const store = require('../inflightStore');

const MAIN = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const transientRe = new RegExp(/const AUTO_RETRY_TRANSIENT_RE = \/(.*)\/i;/.exec(MAIN)[1], 'i');
const blockRe = new RegExp(/const AUTO_RETRY_BLOCK_RE = \/(.*)\/i;/.exec(MAIN)[1], 'i');
const shortMax = Number(/const AUTO_RETRY_MAX = (\d+);/.exec(MAIN)[1]);
const MIN = 60 * 1000;
const T0 = Date.parse('2026-12-06T12:00:00Z');
const decide = (error, tries, now, since = T0) => plan.retryDecision({ error, tries, since, now, transientRe, blockRe, shortMax });

const STALLED = 'Download stalled and could not be resumed after several retries.\nMost likely fix: Retry the download.';
const DNS = 'Network/DNS error.\nMost likely fix: Check your internet connection, DNS/VPN settings, then retry.';

test('the gaps grow 1, 2, 5, 10, 15 minutes, then every 30 minutes', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 40].map((n) => plan.gapBefore(n) / MIN), [1, 2, 5, 10, 15, 30, 30, 30]);
  assert.equal(plan.gapBefore(0), MIN, 'a bad number is treated as the first try');
});

test('a connection failure keeps trying for up to 24 hours from the first failure, then stops', () => {
  let now = T0, tries = 0;
  const at = [];
  for (;;) {
    const d = decide(STALLED, tries, now);
    if (!d.retry) { assert.match(d.why, /24 hours/); break; }
    assert.equal(d.kind, 'network');
    assert.equal(d.tryNumber, tries + 1);
    now = d.at; at.push(now); tries++;
    assert.ok(tries < 200, 'the loop ends');
  }
  assert.ok(tries > shortMax, `far more than the old ${shortMax} tries (${tries})`);
  assert.ok(at[at.length - 1] - T0 <= plan.WINDOW_MS, 'no try after 24 hours');
  for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= MIN, 'never two tries less than a minute apart');
  assert.equal(at[0] - T0, MIN);
  assert.equal(at[5] - at[4], 30 * MIN);
});

test('time spent waiting for the network counts against the 24 hours', () => {
  assert.equal(decide(DNS, 3, T0 + 23 * 60 * MIN).retry, true);
  assert.equal(decide(DNS, 3, T0 + 23 * 60 * MIN + 55 * MIN).retry, false, "try 4 would land past 24 hours");
});

test('never retried: disk full, quota, clock, folder, security, and unknown failures', () => {
  for (const e of [
    "You're out of disk space. (ENOSPC)\nMost likely fix: Free up disk space",
    'Download quota exceeded for this item.',
    "Secure connection refused: this PC's date/time looks wrong",
    "Can't create the download folder. (EACCES)",
    'Security error: Invalid download folder path',
    'Something we have never seen',
    '',
  ]) {
    const d = decide(e, 0, T0);
    assert.equal(d.retry, false, e);
    assert.equal(d.kind, '', e);
  }
});

test('an expired link keeps the old budget of a few tries, never 24 hours', () => {
  const e = 'Download link expired.\nMost likely fix: Go back to the website and start the download again to generate a fresh link.';
  assert.equal(plan.failureKind(e, { transientRe, blockRe }), 'expired');
  for (let i = 0; i < shortMax; i++) assert.equal(decide(e, i, T0 + i * MIN).retry, true);
  assert.equal(decide(e, shortMax, T0 + 10 * MIN).retry, false);
  assert.equal(plan.resumesAfterRestart({ retrySince: 0 }, T0), false);
});

test('a try that kept downloading for 30 minutes starts a fresh run; a quick failure does not', () => {
  const fresh = plan.episodeAfterFailure({ since: 0, tries: 0, lastTryAt: 0, now: T0 });
  assert.deepEqual(fresh, { since: T0, tries: 0, fresh: true });
  const quick = plan.episodeAfterFailure({ since: T0, tries: 7, lastTryAt: T0 + 60 * MIN, now: T0 + 61 * MIN });
  assert.deepEqual(quick, { since: T0, tries: 7, fresh: false });
  const worked = plan.episodeAfterFailure({ since: T0, tries: 7, lastTryAt: T0 + 60 * MIN, now: T0 + 95 * MIN });
  assert.deepEqual(worked, { since: T0 + 95 * MIN, tries: 0, fresh: true });
});

test('after a restart only a download that was waiting on a connection failure, under 24 hours ago, resumes by itself', () => {
  assert.equal(plan.resumesAfterRestart({ retrySince: T0 }, T0 + 60 * MIN), true);
  assert.equal(plan.resumesAfterRestart({ retrySince: T0 }, T0 + 24 * 60 * MIN), false);
  assert.equal(plan.resumesAfterRestart({ retrySince: 0 }, T0), false, 'a paused or plain unfinished download stays paused');
  assert.equal(plan.resumesAfterRestart({}, T0), false);
  assert.equal(plan.resumesAfterRestart({ retrySince: T0 + MIN }, T0), false, 'a time in the future is ignored');
});

test('the saved list keeps when a run of retries started, and drops nonsense', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'inflight-')), 'inflight-downloads.json');
  const base = { id: 'a1', name: 'Some Game', resume: { remote: 'PC-1', path: 'PC1/Some Game v1 -ARMGDDN', dest: '' }, totalSize: 5e9, progress: 40, fileCount: 12 };
  store.upsert(f, { ...base, retrySince: T0, retryTries: 7 });
  let [e] = store.load(f);
  assert.equal(e.retrySince, T0);
  assert.equal(e.retryTries, 7);
  store.upsert(f, { ...base, retrySince: 'x', retryTries: -3 });
  [e] = store.load(f);
  assert.equal(e.retrySince, 0);
  assert.equal(e.retryTries, 0);
  store.upsert(f, base);
  assert.equal(store.load(f)[0].retrySince, 0, 'an older entry without the field reads as not retrying');
});

test('the card says what is happening, and the button skips the wait', async () => {
  const { retryStatusText, retryButtonLabel } = await import('../renderer/native/format.mjs');
  const card = (autoRetry) => ({ status: 'error', autoRetry });
  assert.equal(retryStatusText(card(null), T0), '');
  assert.equal(retryStatusText({ status: 'error' }, T0), '');
  assert.equal(retryStatusText(card({ phase: 'wait', at: T0 + 5 * MIN, tryNumber: 7, kind: 'network' }), T0), 'Connection lost. Trying again in 5 min (try 7)');
  assert.equal(retryStatusText(card({ phase: 'wait', at: T0 + 4 * MIN + 1000, tryNumber: 7, kind: 'network' }), T0), 'Connection lost. Trying again in 5 min (try 7)', 'rounded up');
  assert.equal(retryStatusText(card({ phase: 'wait', at: T0 + 30 * 1000, tryNumber: 1, kind: 'network' }), T0), 'Connection lost. Trying again in under a minute (try 1)');
  assert.equal(retryStatusText(card({ phase: 'wait', at: T0 - 1, tryNumber: 2, kind: 'network' }), T0), 'Connection lost. Trying again now (try 2)');
  assert.equal(retryStatusText(card({ phase: 'wait', at: T0 + 2 * MIN, tryNumber: 3, kind: 'expired' }), T0), 'Download interrupted. Trying again in 2 min (try 3)');
  assert.equal(retryStatusText(card({ phase: 'network', at: 0, tryNumber: 9, kind: 'network' }), T0), 'Connection lost. Waiting for it to come back (try 9)');
  assert.match(retryStatusText({ status: 'paused', autoRetry: { phase: 'restart', tryNumber: 4 } }, T0), /Resuming by itself/);
  assert.equal(retryButtonLabel(card({ phase: 'wait', at: T0 })), 'Try now');
  assert.equal(retryButtonLabel(card({ phase: 'network' })), 'Try now');
  assert.equal(retryButtonLabel(card(null)), 'Retry');
  assert.equal(retryButtonLabel({ status: 'paused', autoRetry: { phase: 'restart' } }), 'Retry');
});

test('new card texts are translated into every language', () => {
  const dir = path.join(__dirname, '..', 'renderer', 'native', 'i18n');
  const keys = ['Try now', 'Skip the wait and try again now', 'Connection lost. Trying again in {n} min (try {try})', 'Connection lost. Waiting for it to come back (try {try})',
    'Connection lost before the app closed. Resuming by itself once it is back.', 'Download interrupted. Trying again in {n} min (try {try})'];
  for (const lang of ['fr', 'es', 'pt-BR', 'de', 'ru']) {
    const dict = JSON.parse(fs.readFileSync(path.join(dir, lang + '.json'), 'utf8'));
    for (const k of keys) assert.ok(typeof dict[k] === 'string' && dict[k], `${lang}: ${k}`);
  }
});

test('the retry loop keeps its guards (source check)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'downloadControl.js'), 'utf8');
  const fn = src.slice(src.indexOf('function scheduleAutoRetry('), src.indexOf('async function retryFailedDownload('));
  assert.match(fn, /if \(!download \|\| download\.__autoRetryPending\) return;/, 'one retry loop per download');
  assert.match(fn, /isDownloadAbandoned\(download\)/, 'a paused, cancelled or removed download stops the loop');
  assert.match(fn, /waitForNetwork\(/, 'waits for the network before each try');
  assert.equal((fn.match(/reportDirectGrantEnd\(/g) || []).length, 1, 'the grant is reported in one place');
  assert.ok(fn.indexOf('reportDirectGrantEnd(') > fn.indexOf('} finally {'), 'only when the loop ends');
  const ipc = fs.readFileSync(path.join(__dirname, '..', 'main', 'ipcDownloads.js'), 'utf8');
  assert.match(ipc, /__autoRetryPending\) return wakeAutoRetry\(download\)/, 'Try now wakes the waiting loop instead of starting a second resume');
  const restore = fs.readFileSync(path.join(__dirname, '..', 'main', 'restore.js'), 'utf8');
  assert.match(restore, /__retryPhase !== 'running' && download\.__retryKind === 'network' && download\.status === 'error' && !download\.paused && !download\.cancelled/, 'only a waiting connection failure is saved for a restart');
  assert.match(restore, /if \(!ctx\.SMOKE_TEST\) autoResumeRestored\(\)/);
});
