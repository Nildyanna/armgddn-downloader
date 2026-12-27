'use strict';
// Pausing, resuming and retrying downloads (moved out of main.js, Nov 24 2026; docs/MAIN_SPLIT.md). Shared state is reached through ctx (main/context.js).
const ctx = require('./context');
const { completeDownload } = require('./completion');
const { sendToMain } = require('./dialogs');
const { getActiveFileCount, reportDirectGrantEnd, stopDownloadProcesses } = require('./downloadState');
const { stillRunningProcesses, unfinishedFiles, sizeComplete } = require('./resumeGuard');
const { noteRecovery, isDownloadAbandoned } = require('./failures');
const { unpackingNow } = require('./extract');
const { logToFile } = require('./log');
const { isValidDownloadId, transformProxyUrlToDirectIfPossible, isProxyDownloadUrl, waitForNetwork } = require('./net');
const { updateProgress } = require('./progress');
const { persistInflight } = require('./restore');
const { retryDecision, episodeAfterFailure, WINDOW_MS } = require('./autoRetryPlan');
const { refreshDownloadConcurrency, dropQueuedTasks } = require('./scheduler');
const { sanitizeRelativePath, resolveInside, normalizeFileSize } = require('./util');
const fs = require('fs');
const path = require('path');

// ---- Window helpers. The native window is the only window (version 6.0.0), so there is no switching between windows any more.
function anyDownloadRunning() {
  try { return unpackingNow() > 0 || Array.from(ctx.activeDownloads.values()).some((d) => d && ['in_progress', 'downloading', 'starting', 'extracting'].includes(d.status)); } catch (e) { return false; }
}

// Automatic retry (Dec 6 2026; main/autoRetryPlan.js has the rules): a download that failed on the member's connection tries again by itself,
// after 1, 2, 5, 10, 15 minutes and then every 30 minutes, for up to 24 hours from the first failure. One loop per download: a try that fails
// while the loop runs finds __autoRetryPending set and leaves the next try to the loop. Before each try it waits for the network. It stops
// for good on what a retry cannot fix (AUTO_RETRY_BLOCK_RE: disk space, quota, clock, folder), after a few tries on an expired link, and as
// soon as the member pauses, cancels or removes the download. Only when it gives up does the site hear the direct grant has ended.
// "Try now" on the card (retry-download while this waits) cuts the wait short: wakeAutoRetry.
const sleepUnlessWoken = (download, ms) => new Promise((resolve) => {
  if (download.__retryNow) { resolve(); return; }
  const t = setTimeout(done, Math.max(0, ms));
  function done() { clearTimeout(t); if (download.__wakeRetry === done) download.__wakeRetry = null; resolve(); }
  download.__wakeRetry = done;
});

function wakeAutoRetry(download) {
  if (!download || !download.__autoRetryPending) return false;
  download.__retryNow = true;
  try { logToFile(`[AutoRetry] ${download.id}: Try now pressed`); } catch (e) { }
  try { if (typeof download.__wakeRetry === 'function') download.__wakeRetry(); } catch (e) { }
  return true;
}

// The card reads the phase through get-downloads (main/downloadState.js autoRetryToRenderer); the saved list keeps it for a restart.
function setRetryPhase(downloadId, download, phase, at) {
  download.__retryPhase = phase;
  download.__nextRetryAt = at || 0;
  try { persistInflight(download); } catch (e) { }
}

function scheduleAutoRetry(downloadId, download) {
  try {
    if (!download || download.__autoRetryPending) return;
    const first = retryDecision({ error: download.error, tries: 0, since: Date.now(), now: Date.now(), transientRe: ctx.AUTO_RETRY_TRANSIENT_RE, blockRe: ctx.AUTO_RETRY_BLOCK_RE, shortMax: ctx.AUTO_RETRY_MAX });
    if (!first.kind) return;
    const ep = episodeAfterFailure({ since: download.__recoverySince, tries: download.__autoRetries, lastTryAt: download.__recoveryLastTryAt, now: Date.now() });
    download.__recoverySince = ep.since;
    download.__autoRetries = ep.tries;
    download.__autoRetryPending = true;
    download.__retryNow = false;
    noteRecovery(download, 'auto-retry scheduled');
    (async () => {
      try {
        while (true) {
          if (isDownloadAbandoned(download) || ctx.activeDownloads.get(downloadId) !== download) return;
          const err = String(download.error || '');
          const now = Date.now();
          const d = retryDecision({ error: err, tries: download.__autoRetries, since: download.__recoverySince, now, transientRe: ctx.AUTO_RETRY_TRANSIENT_RE, blockRe: ctx.AUTO_RETRY_BLOCK_RE, shortMax: ctx.AUTO_RETRY_MAX });
          download.__retryKind = d.kind;
          if (!d.retry) {
            noteRecovery(download, `auto-retry stopped: ${d.why}`);
            logToFile(`[AutoRetry] ${downloadId}: stopped, ${d.why}. Last error: ${err.split('\n')[0]}`);
            return;
          }
          logToFile(`[AutoRetry] ${downloadId}: try ${d.tryNumber} in ${Math.round(d.gapMs / 60000)} min after: ${err.split('\n')[0]}`);
          setRetryPhase(downloadId, download, 'wait', d.at);
          await sleepUnlessWoken(download, d.gapMs);
          // Let the other workers finish failing so the download settles on 'error'.
          const settleDeadline = Date.now() + 30 * 60 * 1000;
          while (Date.now() < settleDeadline) {
            if (isDownloadAbandoned(download) || ctx.activeDownloads.get(downloadId) !== download) return;
            if (download.status === 'error' || download.status === 'completed') break;
            await new Promise(r => setTimeout(r, 15000));
          }
          if (download.status !== 'error') return;
          // Wait for the network, a minute at a time, so a member who cancels or presses Try now is not kept waiting.
          const deadline = Number(download.__recoverySince) + WINDOW_MS;
          let online = await waitForNetwork(5 * 1000);
          if (!online) {
            logToFile(`[AutoRetry] ${downloadId}: waiting for the network before try ${d.tryNumber}`);
            setRetryPhase(downloadId, download, 'network', 0);
            while (!online && Date.now() < deadline && !download.__retryNow) {
              if (isDownloadAbandoned(download) || ctx.activeDownloads.get(downloadId) !== download) return;
              online = await waitForNetwork(60 * 1000);
            }
            if (!online && !download.__retryNow) {
              noteRecovery(download, 'auto-retry: network still down after 24 hours');
              logToFile(`[AutoRetry] ${downloadId}: stopped, the network was still down 24 hours after the first failure`);
              return;
            }
            if (online) logToFile(`[AutoRetry] ${downloadId}: network is back`);
          }
          if (isDownloadAbandoned(download) || download.status !== 'error') return;
          const manual = !!download.__retryNow;
          download.__retryNow = false;
          download.__autoRetries = (Number(download.__autoRetries) || 0) + 1;
          setRetryPhase(downloadId, download, 'running', 0);
          noteRecovery(download, `auto-retry: resuming (try ${download.__autoRetries})`);
          logToFile(`[AutoRetry] ${downloadId}: resuming, try ${download.__autoRetries}${manual ? ' (Try now)' : ''}`);
          await retryFailedDownload(downloadId, 'Connection is back, resuming automatically...');
          if (download.status !== 'error') {
            logToFile(`[AutoRetry] ${downloadId}: try ${download.__autoRetries} ended with status ${download.status}`);
            return;
          }
          logToFile(`[AutoRetry] ${downloadId}: try ${download.__autoRetries} failed: ${String(download.error || '').split('\n')[0]}`);
          const next = episodeAfterFailure({ since: download.__recoverySince, tries: download.__autoRetries, lastTryAt: download.__recoveryLastTryAt, now: Date.now() });
          if (next.fresh) logToFile(`[AutoRetry] ${downloadId}: the last try kept going for a while, so the 24 hours start again`);
          download.__recoverySince = next.since;
          download.__autoRetries = next.tries;
        }
      } catch (e) {
        try { logToFile(`[AutoRetry] failed: ${e && e.message ? e.message : String(e)}`); } catch (e2) { }
      } finally {
        download.__autoRetryPending = false;
        download.__retryPhase = '';
        download.__nextRetryAt = 0;
        download.__wakeRetry = null;
        download.__retryNow = false;
        try { if (ctx.activeDownloads.get(downloadId) === download) persistInflight(download); } catch (e) { }
        if (download.status === 'error' || download.status === 'failed') reportDirectGrantEnd(download);
      }
    })();
  } catch (e) { }
}

async function retryFailedDownload(downloadId, statusMessage) {
  const download = ctx.activeDownloads.get(downloadId);
  if (!download) return false;

  if (download.status !== 'error') {
    return false;
  }

  try {
    // Treat retry as "resume remaining files" from disk state.
    // Ensure paused flag is cleared so workers run.
    download.paused = false;
    download.cancelled = false;
    download.status = 'in_progress';
    download.error = '';
    download.failedFiles = [];
    download.__recoveryLastTryAt = Date.now();
    if (statusMessage) download.statusMessage = statusMessage;
    updateProgress(downloadId);

    await resumeDownloadFiles(downloadId);
    return true;
  } catch (e) {
    console.error('Retry download error:', e);
    return false;
  }
}

function pauseDownloadById(downloadId) {
  if (!isValidDownloadId(downloadId)) return false;
  const download = ctx.activeDownloads.get(downloadId);
  if (!download) return false;

  if (download.status === 'completed' || download.status === 'error' || download.status === 'cancelled') {
    return false;
  }

  // A member's pause ends any run of automatic retries: after Resume a new failure starts its own 24 hours, and a restart does not resume it.
  download.__recoverySince = 0;
  download.__autoRetries = 0;
  download.paused = true;
  download.status = 'paused';
  download.__resumeAgain = false;
  dropQueuedTasks(downloadId);
  persistInflight(download);

  if (download.activeProcesses && download.activeProcesses.length > 0) {
    for (const proc of download.activeProcesses) {
      try {
        // Mark this process as intentionally stopped due to pause.
        // Its close handler may fire after resume (when download.paused is false)
        // and should not be treated as a real error.
        // @ts-ignore
        proc.__armgddnStopReason = 'pause';
        proc.kill('SIGTERM');
      } catch (e) { }
    }
  }

  updateProgress(downloadId);
  return true;
}

// One resume at a time per download (Dec 5 2026, Blade and Sorcery report #5): a second resume while the first was still running
// dropped the running rclone from activeProcesses, the second pass "finished" with part 001 at 43% and the download was marked
// complete with a file missing. A resume that arrives while one runs is ignored, unless that one is ending because of a pause: then
// the download resumes as soon as it has ended (Dec 27 2026: it stayed paused); processes still running from before are stopped
// first instead of being forgotten.
async function resumeDownloadFiles(downloadId) {
  const download = ctx.activeDownloads.get(downloadId);
  if (!download) {
    throw new Error('Download not found');
  }
  if (download.__resumeRunning && download.paused) {
    download.__resumeAgain = true;
    logToFile(`[Resume] ${downloadId} is still pausing; it resumes when that is done`);
    return;
  }
  if (download.__resumeRunning) {
    logToFile(`[Resume] ${downloadId} is already resuming; this resume was ignored`);
    return;
  }
  download.__resumeRunning = true;
  try {
    do {
      download.__resumeAgain = false;
      download.__resumeExtraPasses = 0;
      dropQueuedTasks(downloadId);
      const leftover = stillRunningProcesses(download);
      if (leftover.length) {
        logToFile(`[Resume] stopping ${leftover.length} download process(es) still running from before`);
        await stopDownloadProcesses(leftover);
      }
      if (download.cancelled) return;
      await resumeDownloadFilesOnce(downloadId, download);
    } while (download.__resumeAgain && download.paused && !download.cancelled && ctx.activeDownloads.get(downloadId) === download);
  } finally {
    download.__resumeRunning = false;
  }
}

const MAX_EXTRA_RESUME_PASSES = 2;

async function resumeDownloadFilesOnce(downloadId, download) {

  const downloadDir = download.rootDir || download.downloadDir || path.join(download.baseDir || ctx.settings.downloadPath, download.name || 'Download');
  if (!fs.existsSync(downloadDir)) {
    fs.mkdirSync(downloadDir, { recursive: true });
  }

  const isFileComplete = (file) => {
    try {
      const safeRel = sanitizeRelativePath(file && file.name ? String(file.name) : '');
      if (safeRel == null) {
        logToFile(`[isFileComplete] invalid file name: ${file && file.name ? String(file.name) : ''}`);
        return false;
      }
      const outputPath = resolveInside(downloadDir, safeRel);
      if (!outputPath) {
        logToFile(`[isFileComplete] unsafe file path: ${file && file.name ? String(file.name) : ''}`);
        return false;
      }
      if (!fs.existsSync(outputPath)) {
        logToFile(`[isFileComplete] ${file.name}: file does not exist`);
        return false;
      }
      const st = fs.statSync(outputPath);
      const expected = typeof file.size === 'number' ? file.size : 0;
      if (expected > 0 || (file.size === 0 && st.isFile())) {
        const result = sizeComplete(file.size, st.size || 0);
        logToFile(`[isFileComplete] ${file.name}: size=${st.size}, expected=${expected}, complete=${result}`);
        return result;
      }
      // If size unknown, do NOT assume partial files are complete.
      logToFile(`[isFileComplete] ${file.name}: expected size unknown, returning false`);
      return false;
    } catch (e) {
      logToFile(`[isFileComplete] ${file.name}: error - ${e.message}`);
      return false;
    }
  };

  // Figure out what still needs to be downloaded.
  const allFiles = Array.isArray(download.files) ? download.files : [];
  const remainingFiles = allFiles.filter(f => f && f.name && !isFileComplete(f));

  try {
    for (const f of remainingFiles) {
      if (!f || !f.url) continue;
      const transformed = transformProxyUrlToDirectIfPossible(f.url);
      if (transformed && transformed !== f.url) {
        f.url = transformed;
      }
    }
  } catch (e) { }

  // Reset state
  download.paused = false;
  download.statusMessage = '';
  download.status = 'in_progress';
  download.cancelled = false;
  download.error = '';
  download.quotaNotified = false;
  download.failedFiles = [];
  download.activeFiles = {};
  download.activeProcesses = [];

  // Recompute downloaded/completed counts based on disk.
  let completedFiles = 0;
  let downloadedSize = 0;
  for (const f of allFiles) {
    if (!f || !f.name) continue;
    if (!isFileComplete(f)) continue;
    completedFiles++;
    downloadedSize += normalizeFileSize(f.size);
  }
  download.completedFiles = completedFiles;
  download.downloadedSize = downloadedSize;

  logToFile(`[Resume] remainingFiles.length: ${remainingFiles.length}, allFiles.length: ${allFiles.length}`);
  logToFile(`[Resume] completedFiles: ${download.completedFiles}, downloadedSize: ${download.downloadedSize}, totalSize: ${download.totalSize}`);

  // Nothing left to do - complete immediately without going through updateProgress
  // to avoid race conditions with shouldFinalizeDownload.
  if (remainingFiles.length === 0) {
    logToFile(`[Resume] No remaining files - calling completeDownload directly`);
    completeDownload(downloadId);
    return;
  }

  // Notify UI that we're resuming (but don't check finalization yet since we have files to download)
  sendToMain('download-progress', {
    id: downloadId,
    status: download.status,
    progress: download.progress,
    downloadedSize: download.downloadedSize,
    totalSpeed: download.totalSpeed,
    activeFiles: [],
    completedFiles: download.completedFiles,
    fileCount: download.fileCount
  });

  const requestedParallel = Number(ctx.settings && ctx.settings.maxConcurrentDownloads);
  const getRequestedWorkersNow = () => {
    const requestedParallelNow = Number(ctx.settings && ctx.settings.maxConcurrentDownloads);
    return Math.min(20, Math.max(1, Number.isFinite(requestedParallelNow) ? requestedParallelNow : 3));
  };
  const requestedWorkers = getRequestedWorkersNow();

  let shouldApplyServerConcurrency = true;
  try {
    shouldApplyServerConcurrency = remainingFiles.some(f => isProxyDownloadUrl(f && f.url ? String(f.url) : ''));
  } catch (e) {
    shouldApplyServerConcurrency = true;
  }

  try {
    const manifestUrl = download && download.manifestUrl ? String(download.manifestUrl) : '';
    await refreshDownloadConcurrency(download, download.token, manifestUrl);
  } catch (e) {
    if (!Number.isFinite(download.effectiveConcurrency) || download.effectiveConcurrency <= 0) {
      download.effectiveConcurrency = requestedWorkers;
    }
  }

  const PARALLEL_DOWNLOADS = requestedWorkers;
  const fileQueue = [...remainingFiles];
  const activePromises = [];

  let concurrencyPoll = null;
  try {
    const manifestUrl = download && download.manifestUrl ? String(download.manifestUrl) : '';
    concurrencyPoll = setInterval(() => {
      if (!download || download.cancelled || download.paused) return;
      if (!fileQueue || fileQueue.length === 0) return;
      refreshDownloadConcurrency(download, download.token, manifestUrl);
    }, 30000);
  } catch (e) { }

  const processNext = async () => {
    while (fileQueue.length > 0 && !download.cancelled && !download.paused) {
      const eff = Number(download && download.effectiveConcurrency);
      const requestedWorkersNow = getRequestedWorkersNow();
      const limit = (Number.isFinite(eff) && eff > 0) ? Math.min(requestedWorkersNow, eff) : requestedWorkersNow;
      if (getActiveFileCount(download) >= limit) {
        await new Promise(r => setTimeout(r, 250));
        continue;
      }

      const file = fileQueue.shift();
      if (!file) break;
      try {
        await ctx.downloadFile(downloadId, file, downloadDir);
      } catch (err) {
        if (!download.cancelled) {
          console.error('File download error (resume):', err);
        }
      }
    }
  };

  for (let i = 0; i < Math.min(PARALLEL_DOWNLOADS, remainingFiles.length); i++) {
    activePromises.push(processNext());
  }

  // Allow increasing concurrency mid-resume by spawning additional worker loops.
  let concurrencyWorkerAdjust = null;
  try {
    concurrencyWorkerAdjust = setInterval(() => {
      try {
        if (!download || download.cancelled || download.paused) return;
        if (!fileQueue || fileQueue.length === 0) return;
        const desired = getRequestedWorkersNow();
        while (activePromises.length < Math.min(desired, fileQueue.length)) {
          activePromises.push(processNext());
        }
      } catch (e) {
      }
    }, 1000);
    if (concurrencyWorkerAdjust && typeof concurrencyWorkerAdjust.unref === 'function') {
      concurrencyWorkerAdjust.unref();
    }
  } catch (e) { }

  // One by one, because the list grows: workers added when the member allowed more files at once were not waited for, so the files they
  // were downloading were stopped and started over (Dec 27 2026).
  for (let i = 0; i < activePromises.length; i++) await activePromises[i];

  try {
    if (concurrencyPoll) clearInterval(concurrencyPoll);
  } catch (e) { }
  try {
    if (concurrencyWorkerAdjust) clearInterval(concurrencyWorkerAdjust);
  } catch (e) { }

  const hadErrors = Array.isArray(download.failedFiles) && download.failedFiles.length > 0;
  logToFile(`[Resume] After Promise.all - cancelled: ${download.cancelled}, paused: ${download.paused}, hasErrors: ${hadErrors}, failedFiles: ${JSON.stringify(download.failedFiles)}`);
  logToFile(`[Resume] downloadedSize: ${download.downloadedSize}, totalSize: ${download.totalSize}, completedFiles: ${download.completedFiles}, fileCount: ${download.fileCount}`);
  // Never call a download finished while a file is still unfinished on disk or a process still writes one: count it as failed so the
  // normal retry path picks it up instead.
  if (!download.cancelled && !download.paused && !hadErrors) {
    const unfinished = unfinishedFiles(allFiles, isFileComplete);
    const running = stillRunningProcesses(download).length;
    if (unfinished.length || running) {
      logToFile(`[Resume] NOT completing: ${unfinished.length} file(s) unfinished, ${running} process(es) still running`);
      if (running) await stopDownloadProcesses(stillRunningProcesses(download));
      download.__resumeExtraPasses = (Number(download.__resumeExtraPasses) || 0) + 1;
      if (download.__resumeExtraPasses <= MAX_EXTRA_RESUME_PASSES) {
        logToFile(`[Resume] downloading the unfinished file(s) again (pass ${download.__resumeExtraPasses})`);
        return resumeDownloadFilesOnce(downloadId, download);
      }
      download.failedFiles = unfinished.map((f) => f.name);
      download.status = 'error';
      download.error = 'A file did not finish downloading. Press Retry to get the rest.';
    }
  }
  const hasErrors = Array.isArray(download.failedFiles) && download.failedFiles.length > 0;
  if (!download.cancelled && !download.paused && !hasErrors) {
    logToFile(`[Resume] Calling completeDownload for ${downloadId}`);
    completeDownload(downloadId);
  } else {
    logToFile(`[Resume] NOT completing - updating progress instead`);
    updateProgress(downloadId);
    if (hasErrors && !download.paused && !download.cancelled) reportDirectGrantEnd(download);
  }
}

module.exports = { anyDownloadRunning, scheduleAutoRetry, wakeAutoRetry, retryFailedDownload, pauseDownloadById, resumeDownloadFiles };
