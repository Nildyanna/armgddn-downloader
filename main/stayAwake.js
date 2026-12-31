'use strict';
// Keeps the PC from going to sleep while something is downloading, being checked or unpacked (Settings > Downloads, on by default, Dec 31 2026).
// The screen may still turn off. A download that is only waiting to try again (no internet) holds the PC awake for two hours, not for the whole
// day it keeps trying. Paused downloads do not hold it awake, except ones the quiet hours or a running game paused: those go on by themselves.
const ctx = require('./context');
const { logToFile } = require('./log');
const { anythingBusy } = require('./whenDone');

const TICK_MS = 5000;
const RETRY_AWAKE_MS = 2 * 60 * 60 * 1000;
const state = { id: null, lastWork: 0, ticker: null };

// on: the setting. lastWork: when something was last really being worked on. Returns { awake, lastWork }.
function decide(on, downloads, checksRunning, lastWork, now) {
  const list = Array.isArray(downloads) ? downloads : [];
  const working = anythingBusy(list.filter((d) => d && !d.__autoRetryPending), checksRunning);
  if (working) return { awake: !!on, lastWork: now };
  return { awake: !!on && anythingBusy(list, 0) && lastWork > 0 && now - lastWork < RETRY_AWAKE_MS, lastWork };
}

function tick(blocker = require('electron').powerSaveBlocker) {
  const list = Array.from((ctx.activeDownloads && ctx.activeDownloads.values()) || []);
  const checks = (ctx.hashChecksRunning ? ctx.hashChecksRunning.size : 0) + require('./extract').unpackingNow();
  const r = decide(!ctx.settings || ctx.settings.keepAwake !== false, list, checks, state.lastWork, Date.now());
  state.lastWork = r.lastWork;
  if (r.awake && state.id === null) { state.id = blocker.start('prevent-app-suspension'); logToFile('[Awake] keeping the PC awake while downloads run'); }
  else if (!r.awake && state.id !== null) { const id = state.id; state.id = null; blocker.stop(id); logToFile('[Awake] the PC may sleep again'); }
}

function register() {
  if (state.ticker) return;
  state.ticker = setInterval(() => { try { tick(); } catch (e) { } }, TICK_MS); if (state.ticker.unref) state.ticker.unref();
}

module.exports = { register, decide, RETRY_AWAKE_MS, _tick: tick, _state: state };
