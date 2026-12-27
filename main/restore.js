'use strict';
// Downloads interrupted by a restart: remembering them, bringing them back as Paused, and resuming them (moved out of main.js, Nov 24 2026; docs/MAIN_SPLIT.md). Shared state is reached through ctx (main/context.js).
const ctx = require('./context');
const driveDirectClient = require('../driveDirectClient');
const inflightStore = require('../inflightStore');
const { handleDeepLink } = require('./deepLinks');
const { logToFile } = require('./log');
const { savedSessionToken } = require('./session');
const { resumesAfterRestart, WINDOW_MS } = require('./autoRetryPlan');
const { waitForNetwork } = require('./net');

function persistInflight(download) {
  try {
    if (!download || !download.id || !download.resume) return;
    inflightStore.upsert(ctx.inflightFile(), {
      id: download.id, name: download.name, resume: download.resume, totalSize: download.totalSize,
      grantId: download.directGrant ? (download.directGrant.finished ? '' : download.directGrant.grantId) : (download.grantId || ''),
      progress: Math.min(99, Math.round(Number(download.progress) || 0)), fileCount: download.fileCount, startTime: download.startTime, baseDir: download.baseDir || '',
      ...retryFields(download)
    });
  } catch (e) { }
}

// Saved only while an automatic retry of a connection failure waits (not while a try runs, and never for a paused or cancelled download),
// so a restart resumes exactly the downloads that were waiting to try again.
function retryFields(download) {
  const waiting = download.__autoRetryPending && download.__retryPhase !== 'running' && download.__retryKind === 'network' && download.status === 'error' && !download.paused && !download.cancelled;
  return waiting && download.__recoverySince ? { retrySince: download.__recoverySince, retryTries: Number(download.__autoRetries) || 0 } : { retrySince: 0, retryTries: 0 };
}

// A restored download that was going to a folder chosen in the free-space box: its Resume starts it again through the deep link, which
// does not carry a folder, so the folder waits here for startDownload (takeBaseDir) for a few minutes.
const pendingBaseDirs = new Map();     // download name -> { dir, until }
function rememberBaseDir(name, dir) { if (name && dir) pendingBaseDirs.set(String(name), { dir: String(dir), until: Date.now() + 10 * 60 * 1000 }); }
function takeBaseDir(name) {
  const e = pendingBaseDirs.get(String(name || ''));
  if (!e) return '';
  pendingBaseDirs.delete(String(name || ''));
  return e.until > Date.now() ? e.dir : '';
}

// The same for a restored download resumed by itself after a restart: its run of retries goes on (same 24 hours, try count) in the new download.
const pendingRecoveries = new Map();   // download name -> { since, tries, until }
function rememberRecovery(name, since, tries) { if (name && since) pendingRecoveries.set(String(name), { since: Number(since), tries: Number(tries) || 0, until: Date.now() + 10 * 60 * 1000 }); }
function takeRecovery(name) {
  const e = pendingRecoveries.get(String(name || ''));
  if (!e) return null;
  pendingRecoveries.delete(String(name || ''));
  return e.until > Date.now() ? { since: e.since, tries: e.tries } : null;
}

function dropInflight(id) { try { inflightStore.drop(ctx.inflightFile(), id); } catch (e) { } }

function loadOrphanedDownloads() {
  try {
    for (const e of inflightStore.load(ctx.inflightFile())) {
      if (ctx.activeDownloads.has(e.id)) continue;
      ctx.activeDownloads.set(e.id, {
        id: e.id, name: e.name, itemKey: '', manifestUrl: '', remotePath: '', actualRemote: '', status: 'paused', paused: true, restored: true,
        progress: e.progress, speed: '', eta: '', totalSize: e.totalSize, downloadedSize: Math.round(e.totalSize * e.progress / 100), files: [],
        fileCount: e.fileCount, completedFiles: 0, activeFiles: {}, activeProcesses: [], pendingTaskCount: 0, cancelWaiters: [], totalSpeed: 0,
        peakSpeedBytes: 0, startTime: e.startTime, endTime: null, token: null, cancelled: false, failedFiles: [], resume: e.resume, grantId: e.grantId || '', baseDir: e.baseDir || '',
        statusMessage: 'Paused when the app closed. Press Resume to continue; files already downloaded are kept.'
      });
      logToFile(`[restore] ${e.name} is back in the list as paused`);
      if (e.grantId) endOrphanedGrant(ctx.activeDownloads.get(e.id));
      if (resumesAfterRestart(e)) {
        const d = ctx.activeDownloads.get(e.id);
        d.__autoResume = { since: e.retrySince, tries: e.retryTries };
        d.statusMessage = 'The connection dropped before the app closed. It resumes by itself once the connection is back.';
        logToFile(`[AutoRetry] ${e.name}: was waiting to try again when the app closed; resumes by itself once the network is up`);
      }
    }
  } catch (e) {
    logToFile(`[restore] Failed to restore unfinished downloads: ${e && e.message ? e.message : e}`);
  }
  if (!ctx.SMOKE_TEST) autoResumeRestored().catch(() => { });
}

// Restored downloads that ended on a connection failure under 24 hours ago resume by themselves, one after another, once the network is up
// (and the sign-in has loaded: it is read just after the list). Resume or Cancel pressed by the member first wins: the entry is gone or changed.
async function autoResumeRestored() {
  const waiting = () => Array.from(ctx.activeDownloads.values()).filter((d) => d && d.restored && d.__autoResume);
  if (!waiting().length) return;
  await new Promise((r) => setTimeout(r, 20 * 1000));
  for (const d of waiting()) {
    try {
      const deadline = Number(d.__autoResume.since) + WINDOW_MS;
      let online = false;
      while (!online && Date.now() < deadline) {
        if (ctx.activeDownloads.get(d.id) !== d || !d.__autoResume) break;
        online = await waitForNetwork(60 * 1000);
      }
      if (ctx.activeDownloads.get(d.id) !== d || !d.__autoResume) continue;
      const rec = d.__autoResume;
      d.__autoResume = null;
      if (!online) {
        d.statusMessage = 'Paused when the app closed. Press Resume to continue; files already downloaded are kept.';
        logToFile(`[AutoRetry] ${d.name}: not resumed, the network was still down 24 hours after the first failure`);
        continue;
      }
      if (!savedSessionToken()) {
        logToFile(`[AutoRetry] ${d.name}: not resumed after the restart, not signed in`);
        d.statusMessage = 'Sign in first, then press Resume.';
        continue;
      }
      rememberRecovery(d.name, rec.since, (Number(rec.tries) || 0) + 1);
      logToFile(`[AutoRetry] ${d.name}: resuming after the restart, try ${(Number(rec.tries) || 0) + 1}`);
      const ok = await resumeRestoredDownload(d.id);
      if (!ok) { takeRecovery(d.name); logToFile(`[AutoRetry] ${d.name}: could not resume after the restart: ${d.statusMessage || ''}`); }
      await new Promise((r) => setTimeout(r, 5 * 1000));
    } catch (e) {
      try { logToFile(`[AutoRetry] resume after restart failed: ${e && e.message ? e.message : e}`); } catch (e2) { }
    }
  }
}

// A download that was cut off by the app closing never told the site how much of its direct-from-Drive grant it did not use. Resume and cancel
// of a restored download say so now, so the member's daily allowance is credited (the estimate is the part that was not reached, from the saved progress).
// It also runs for every restored download when the app starts, so a crash that is never followed by Resume or Cancel is credited as soon as the app
// is opened again. The id is forgotten only once the site has accepted the report; offline or signed out, it is kept and tried again later.
async function endOrphanedGrant(d) {
  try {
    if (!d || !d.grantId || d.__endingGrant) return;
    const token = savedSessionToken();
    if (!token) return;
    d.__endingGrant = true;
    const grantId = d.grantId;
    const remaining = Math.max(0, Math.round((Number(d.totalSize) || 0) * (100 - (Number(d.progress) || 0)) / 100));
    const ok = await driveDirectClient.reportOrphan(grantId, remaining, 'https://www.armgddnbrowser.com', token);
    d.__endingGrant = false;
    if (ok) { d.grantId = ''; if (ctx.activeDownloads.has(d.id)) persistInflight(d); }
  } catch (e) { try { d.__endingGrant = false; } catch (e2) { } }
}

// The paused entry stays in the list until the new download has really started (Dec 27 2026). It used to go as soon as the link was asked for,
// so a site error, or Cancel in the free-space box, lost the download from the list with its half-finished files still on the disk.
const RESUMING_MS = 60 * 1000;     // a second press of Resume in this time is ignored
const STARTING_TEXT = 'Getting a fresh link...';
const PAUSED_TEXT = 'It did not start. Press Resume to try again; files already downloaded are kept.';
function sayRestored(d, m) { d.statusMessage = m; try { if (ctx.mainWindowAlive()) ctx.sendToMain('download-progress', { id: d.id, status: 'paused', progress: d.progress, statusMessage: m }); } catch (e) { } }
function sameItem(a, b) {
  const key = (r) => JSON.stringify([r.remote || '', r.paths && r.paths.length ? r.paths : r.path || '', r.dest || '']);
  return !!a && !!b && key(a) === key(b);
}
function replaceRestored(download) {
  for (const [id, d] of Array.from(ctx.activeDownloads)) {
    if (!d || d === download || !d.restored || !d.__resumingUntil || !(sameItem(d.resume, download.resume) || d.name === download.name)) continue;
    clearTimeout(d.__resumingTimer);
    if (d.goesOnAnyway) download.goesOnAnyway = true;       // resumed by the member during quiet hours (main/quietHours.js)
    ctx.activeDownloads.delete(id);
    dropInflight(id);
    try { ctx.sendToMain('download-cancelled', { id, cleanupWarning: false }); } catch (e) { }
  }
}
function releaseRestored(only) {
  for (const d of ctx.activeDownloads.values()) {
    if (!d || !d.restored || !d.__resumingUntil || (only && d !== only)) continue;
    clearTimeout(d.__resumingTimer);
    d.__resumingUntil = 0;
    if (d.statusMessage === STARTING_TEXT) sayRestored(d, PAUSED_TEXT);
  }
}

// Resume of a restored download: ask the site for a fresh download token for the same item, then start it the way a click on Download does.
async function resumeRestoredDownload(downloadId) {
  const d = ctx.activeDownloads.get(downloadId);
  if (!d || !d.restored) return false;
  if (d.__resumingUntil > Date.now()) return true;
  const say = (m) => sayRestored(d, m);
  const token = savedSessionToken();
  if (!token) { say('Sign in first, then press Resume.'); return false; }
  const isBatch = !!(d.resume && Array.isArray(d.resume.paths) && d.resume.paths.length);
  if (!d.resume || !d.resume.remote || (!isBatch && !d.resume.path)) { say('This one cannot be resumed. Press Download on the game again.'); return false; }
  try {
    let tokenPath = d.resume.path;
    if (isBatch) {           // the picked items are put together again as a new batch on the site
      const b = await ctx.postJsonWithBearer('https://www.armgddnbrowser.com/api/batch-manifest', { remote: d.resume.remote, paths: d.resume.paths, exclude: d.resume.exclude || [] }, token);
      if (b.statusCode !== 200 || !b.json || !b.json.batchId) {
        say(b.statusCode === 401 ? 'Your sign-in expired. Sign in again, then press Resume.' : ((b.json && b.json.error) || `The site answered ${b.statusCode}. Try again in a moment.`));
        return false;
      }
      tokenPath = '__batch__/' + b.json.batchId;
    }
    const t = await ctx.postJsonWithBearer('https://www.armgddnbrowser.com/api/external-download-token', { remote: d.resume.remote, path: tokenPath }, token);
    if (t.statusCode !== 200 || !t.json || !t.json.downloadToken) {
      say(t.statusCode === 401 ? 'Your sign-in expired. Sign in again, then press Resume.' : ((t.json && t.json.error) || `The site answered ${t.statusCode}. Try again in a moment, or press Download on the game again.`));
      return false;
    }
    const q = { downloadToken: t.json.downloadToken, token };
    if (d.resume.dest) q.dest = d.resume.dest;
    endOrphanedGrant(d);
    // Always its own folder, the plain download folder included: a PC or PCVR folder chosen in Settings since then is for new downloads only.
    rememberBaseDir(d.name, d.baseDir || ctx.settings.downloadPath);
    d.__resumingUntil = Date.now() + RESUMING_MS;
    d.__resumingTimer = setTimeout(() => releaseRestored(d), RESUMING_MS);
    if (d.__resumingTimer.unref) d.__resumingTimer.unref();
    say(STARTING_TEXT);
    logToFile(`[restore] resuming ${d.name} with a fresh link`);
    handleDeepLink('armgddn://download?' + new URLSearchParams(q).toString());
    return true;
  } catch (e) {
    say('Could not reach the site: ' + (e && e.message ? e.message : e));
    return false;
  }
}

module.exports = { persistInflight, dropInflight, loadOrphanedDownloads, endOrphanedGrant, resumeRestoredDownload, rememberBaseDir, takeBaseDir, rememberRecovery, takeRecovery, replaceRestored, releaseRestored };
