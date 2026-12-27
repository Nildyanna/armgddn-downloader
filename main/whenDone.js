'use strict';
// "When downloads finish" (George, Dec 4 2026): do nothing, sleep or shut down the PC once every download is downloaded, checked and unpacked.
// The choice lasts until it fires or the member changes it (it is never saved, so a restart never shuts a PC down by surprise). Before acting,
// the App window shows a 60-second countdown with Cancel. Downloads the member paused do not hold it back;
// downloads paused by quiet hours or a running game do, because they go on by themselves (Dec 27 2026).
const { spawn } = require('child_process');
const ctx = require('./context');
const { logToFile } = require('./log');

const CHOICES = ['nothing', 'sleep', 'shutdown'];
const COUNTDOWN_S = 60;
const TICK_MS = 5000;
const BUSY = new Set(['starting', 'in_progress', 'downloading', 'extracting', 'queued', 'pending']);

const state = { choice: 'nothing', sawBusy: false, countdownEnds: 0, timer: null, ticker: null };

// Is anything still being downloaded, checked or unpacked (or about to retry)?
function anythingBusy(downloads, checksRunning) {
  const list = Array.isArray(downloads) ? downloads : [];
  if (Number(checksRunning) > 0) return true;
  return list.some((d) => d && (d.paused ? !!d.pausedBySchedule : (BUSY.has(String(d.status || '').toLowerCase()) || d.__autoRetryPending)));
}

// The program and arguments that put this PC to sleep or shut it down, or null.
function powerCommand(choice, platform) {
  if (platform === 'win32') {
    if (choice === 'shutdown') return ['shutdown', ['/s', '/t', '0']];
    // Sleep, not hibernate (rundll32's SetSuspendState hibernates when hibernation is on).
    if (choice === 'sleep') return ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "Add-Type -AssemblyName System.Windows.Forms; [void][System.Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false)"]];
  } else if (platform === 'linux') {
    if (choice === 'shutdown') return ['systemctl', ['poweroff']];
    if (choice === 'sleep') return ['systemctl', ['suspend']];
  } else if (platform === 'darwin') {
    if (choice === 'shutdown') return ['osascript', ['-e', 'tell application "System Events" to shut down']];
    if (choice === 'sleep') return ['pmset', ['sleepnow']];
  }
  return null;
}

function view() {
  const left = state.countdownEnds ? Math.max(0, Math.ceil((state.countdownEnds - Date.now()) / 1000)) : 0;
  return { choice: state.choice, countdown: left, waiting: state.choice !== 'nothing' && !state.countdownEnds };
}
function send() {
  try { if (ctx.nativeWindow && !ctx.nativeWindow.isDestroyed()) ctx.nativeWindow.webContents.send('native:whenDone', view()); } catch (e) { }
}

function cancelCountdown() {
  if (state.timer) { clearInterval(state.timer); state.timer = null; }
  state.countdownEnds = 0;
}

function act(choice) {
  const cmd = powerCommand(choice, process.platform);
  logToFile(`[WhenDone] downloads finished: ${choice} (${cmd ? cmd[0] : 'not supported here'})`);
  if (!cmd) return;
  try { const p = spawn(cmd[0], cmd[1], { detached: true, stdio: 'ignore', windowsHide: true }); p.on('error', (e) => logToFile(`[WhenDone] ${choice} failed: ${e.message}`)); p.unref(); } catch (e) { logToFile(`[WhenDone] ${choice} failed: ${e.message}`); }
}

function startCountdown() {
  state.countdownEnds = Date.now() + COUNTDOWN_S * 1000;
  try { if (ctx.nativeWindow && !ctx.nativeWindow.isDestroyed()) { if (ctx.nativeWindow.isMinimized()) ctx.nativeWindow.restore(); ctx.nativeWindow.show(); } } catch (e) { }
  send();
  state.timer = setInterval(() => {
    if (Date.now() < state.countdownEnds) { send(); return; }
    const choice = state.choice;
    cancelCountdown();
    state.choice = 'nothing';
    state.sawBusy = false;
    send();
    act(choice);
  }, 1000);
}

const working = () => (ctx.hashChecksRunning ? ctx.hashChecksRunning.size : 0) + require('./extract').unpackingNow();     // checks and unpacks, also ones started by hand

function tick() {
  const busy = anythingBusy(Array.from((ctx.activeDownloads && ctx.activeDownloads.values()) || []), working());
  if (state.choice === 'nothing') { state.sawBusy = busy; return; }
  if (busy) {
    state.sawBusy = true;
    if (state.countdownEnds) { cancelCountdown(); send(); }   // something new started: wait for it too
    return;
  }
  if (state.sawBusy && !state.countdownEnds) startCountdown();
}

function setChoice(choice) {
  const c = CHOICES.includes(String(choice)) ? String(choice) : 'nothing';
  cancelCountdown();
  state.choice = c;
  state.sawBusy = c !== 'nothing' && anythingBusy(Array.from((ctx.activeDownloads && ctx.activeDownloads.values()) || []), working());
  logToFile(`[WhenDone] set to ${c}`);
  send();
  return view();
}

function register() {
  const { ipcMain } = require('electron');
  ipcMain.handle('when-done-get', () => view());
  ipcMain.handle('when-done-set', (event, choice) => setChoice(choice));
  if (!state.ticker) { state.ticker = setInterval(() => { try { tick(); } catch (e) { } }, TICK_MS); if (state.ticker.unref) state.ticker.unref(); }
}

module.exports = { register, anythingBusy, powerCommand, CHOICES, COUNTDOWN_S, _state: state, _tick: tick, _setChoice: setChoice };
