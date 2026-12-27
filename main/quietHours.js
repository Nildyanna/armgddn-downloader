'use strict';
// Quiet hours: the ticker that pauses or slows downloads at the set times (moved out of main.js, Nov 24 2026; docs/MAIN_SPLIT.md). Shared state is reached through ctx (main/context.js).
const ctx = require('./context');
const scheduleLib = require('../schedule');
const { scheduleActiveStates } = require('./downloadState');
const { logToFile } = require('./log');
const { applySpeedLimit } = require('./speedLimit');
const { ResumeProc } = require('../resumeDownload');
const whilePlaying = require('./whilePlaying');

function pushScheduleState() {
  try {
    const w = scheduleLib.activeWindow(ctx.settings.schedule);
    const p = whilePlaying.activeWindow();
    const text = p ? (p.action === 'pause' ? `Downloads are paused while you play ${p.game}.` : `Downloads are slowed to ${p.limitMBps} MB/s while you play ${p.game}.`) : !w ? '' : (w.action === 'pause'
      ? `Downloads are paused by your quiet hours until ${scheduleLib.formatTime(w.endsAt)}.`
      : `Downloads are limited to ${w.limitMBps} MB/s by your quiet hours until ${scheduleLib.formatTime(w.endsAt)}.`);
    if (text !== ctx.lastScheduleBanner) {
      ctx.lastScheduleBanner = text;
      for (const win of [ctx.mainWindow, ctx.nativeWindow]) if (win && !win.isDestroyed()) win.webContents.send('schedule-banner', text);
    }
  } catch (e) { }
}

// Resume, Retry or Try now pressed while downloads are held back by quiet hours or a running game: that download goes on. It used to be
// paused again within 15 seconds, every time (Dec 27 2026). Lasts until the pause ends, so the next quiet hours hold it back again.
function pauseWindow() {
  const pw = whilePlaying.activeWindow();
  const w = (pw && pw.action === 'pause') ? pw : scheduleLib.activeWindow(ctx.settings.schedule);
  return w && w.action === 'pause' ? w : null;
}
function memberResumed(download) {
  if (!download) return;
  download.pausedBySchedule = false;          // from here on only the member's own Pause counts
  download.goesOnAnyway = !!pauseWindow();
}

function scheduleTick() {
  try {
    const sw = scheduleLib.activeWindow(ctx.settings.schedule);
    const pw = whilePlaying.activeWindow();            // a game started with Play is running (whilePlaying.js)
    const w = (pw && pw.action === 'pause') ? pw : sw;
    pushScheduleState();
    if (w && w.action === 'pause') {
      for (const [id, d] of ctx.activeDownloads) {
        if (!d.paused && !d.goesOnAnyway && scheduleActiveStates().includes(d.status)) {
          d.pausedBySchedule = true;
          logToFile(w.game ? `[schedule] pausing ${id} while ${w.game} runs` : `[schedule] pausing ${id} for quiet hours until ${scheduleLib.formatTime(w.endsAt)}`);
          ctx.pauseDownloadById(id);
        }
      }
    } else {
      for (const [id, d] of ctx.activeDownloads) {
        d.goesOnAnyway = false;
        if (!d.pausedBySchedule) continue;
        d.pausedBySchedule = false;
        if (d.paused) {
          logToFile(`[schedule] quiet hours or game ended: resuming ${id}`);
          ctx.resumeDownloadFiles(id).catch((e) => logToFile(`[schedule] resume of ${id} failed: ${e && e.message}`));
        }
      }
    }
    // The limit that applies now (the Settings limit inside its hours, the quiet-hours limit) goes to the shared bucket, which the app's
    // own engines follow at once. Only a download with a file on the rclone path (its --bwlimit is fixed when it starts) is restarted.
    const lim = applySpeedLimit('schedule');
    if (ctx.lastScheduleLimit !== null && lim !== ctx.lastScheduleLimit && !(w && w.action === 'pause')) {
      for (const [id, d] of ctx.activeDownloads) {
        if (d.paused || !scheduleActiveStates().includes(d.status)) continue;
        if (!(d.activeProcesses || []).some((p) => p && !(p instanceof ResumeProc))) continue;
        logToFile(`[schedule] speed limit now ${lim || 'none'}: restarting ${id} to apply it`);
        d.pausedBySchedule = true;               // the next tick resumes it
        ctx.pauseDownloadById(id);
      }
    }
    ctx.lastScheduleLimit = lim;
  } catch (e) { logToFile(`[schedule] tick failed: ${e && e.message}`); }
}

whilePlaying.setOnChange(() => scheduleTick());

function startScheduleTicker() { setInterval(scheduleTick, 15 * 1000); setTimeout(scheduleTick, 3000); }

module.exports = { memberResumed, pushScheduleState, scheduleTick, startScheduleTicker };
