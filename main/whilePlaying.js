'use strict';
// While you play (George, Dec 4 2026): when a game started with My Games › Play is running, downloads pause or slow down, and pick up
// again when the game closes. Settings › Downloads › While a game is running: Do nothing (default) / Slow down to N MB/s / Pause downloads.
// Windows only. After Play, one hidden PowerShell loop watches for a running program inside the game's folders (its install folder from
// Windows' list of installed programs and the folder of the shortcut's target) every 10 seconds. If none starts within 3 minutes (a game run
// as administrator is invisible to it) the watch ends and downloads carry on. The quiet-hours ticker (quietHours.js) does the pausing.
const path = require('path');
const ctx = require('./context');
const { logToFile } = require('./log');

const MODES = ['off', 'slow', 'pause'];
const state = { game: '', since: 0, proc: null };

function mode(settings = ctx.settings) { const m = settings && settings.whilePlaying; return MODES.includes(m) ? m : 'off'; }
function slowMBps(settings = ctx.settings) { const n = Math.round(Number(settings && settings.whilePlayingMBps)); return Number.isFinite(n) && n > 0 ? Math.min(n, 10000) : 5; }
// What applies now: null, or { action: 'pause' | 'limit', limitMBps, game }.
function activeWindow(settings = ctx.settings) {
  if (!state.game) return null;
  const m = mode(settings);
  if (m === 'off') return null;
  return { action: m === 'pause' ? 'pause' : 'limit', limitMBps: slowMBps(settings), game: state.game };
}

// The folders to watch for one game: Windows' install folder for it and the folder of each launcher's real program. A Virtual Desktop
// shortcut starts VD's own program, so the game's .exe is taken from its arguments. Drive roots and Windows folders are never watched.
function watchDirs({ location, launchers = [] } = {}) {
  const out = [];
  const add = (dir) => {
    if (!dir) return;
    const d = path.win32.normalize(String(dir)).replace(/[\\/]+$/, '');
    if (!/^[A-Za-z]:\\.+/.test(d)) return;                                     // a real folder, not a drive root
    if (/^[A-Za-z]:\\(Program Files( \(x86\))?|ProgramData|Users)$/i.test(d) || /^[A-Za-z]:\\Windows(\\|$)/i.test(d)) return;   // Windows' own programs would always look like a running game
    if (/\\Virtual Desktop/i.test(d)) return;
    if (!out.some((x) => x.toLowerCase() === d.toLowerCase())) out.push(d);
  };
  add(location);
  for (const l of launchers) {
    if (!l) continue;
    const target = String(l.target || (/\.exe$/i.test(String(l.path || '')) ? l.path : '') || '');
    if (target && !/virtual desktop/i.test(target)) add(path.win32.dirname(target));
    const m = /"?([A-Za-z]:\\[^"]+?\.exe)"?/i.exec(String(l.args || ''));
    if (m) add(path.win32.dirname(m[1]));
  }
  return out.slice(0, 4);
}

function psQuote(s) { return "'" + String(s).replace(/'/g, "''") + "'"; }
function watchScript(dirs, { pollSec = 10, startMin = 3 } = {}) {
  return '$d=@(' + dirs.map((x) => psQuote(x + '\\')).join(',') + '); $deadline=(Get-Date).AddMinutes(' + startMin + '); $seen=$false; ' +
    'while ($true) { $n=@(Get-Process -ErrorAction SilentlyContinue | Where-Object { $p=$_.Path; $p -and ($d | Where-Object { $p.StartsWith($_, [StringComparison]::OrdinalIgnoreCase) }) }).Count; ' +
    "if ($n -gt 0) { if (-not $seen) { $seen=$true; 'started' } } elseif ($seen) { 'ended'; break } elseif ((Get-Date) -gt $deadline) { 'never'; break }; " +
    'Start-Sleep -Seconds ' + pollSec + ' }';
}

function stop(reason) {
  if (state.proc) { try { state.proc.kill(); } catch (e) { } }
  if (state.game) logToFile(`[while-playing] ${state.game}: ${reason}; downloads carry on`);
  state.game = ''; state.since = 0; state.proc = null;
  kick();
}
// The quiet-hours ticker registers itself here (quietHours.js), so a game starting or closing applies at once without a require cycle.
let onChange = () => { };
function setOnChange(fn) { onChange = typeof fn === 'function' ? fn : () => { }; }
function kick() { try { onChange(); } catch (e) { } }

// Called right after Play started a game.
function gameStarted(g, { spawn = require('child_process').spawn } = {}) {
  if (process.platform !== 'win32' || mode() === 'off' || !g) return false;
  const dirs = watchDirs({ location: g.location, launchers: g.launchers });
  if (!dirs.length) { logToFile(`[while-playing] ${g.name}: no game folder to watch`); return false; }
  if (state.proc) { try { state.proc.kill(); } catch (e) { } }
  state.game = String(g.name || 'a game'); state.since = Date.now();
  const { encodeCommand } = require('./setupFix');
  let proc;
  try {
    proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodeCommand(watchScript(dirs))], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (e) { state.game = ''; logToFile(`[while-playing] watch did not start: ${e.message}`); return false; }
  state.proc = proc;
  logToFile(`[while-playing] ${state.game} started: ${mode() === 'pause' ? 'pausing' : 'slowing'} downloads while it runs`);
  kick();
  let buf = '';
  proc.stdout.on('data', (b) => {
    buf += String(b);
    if (/\bended\b/.test(buf)) stop('closed');
    else if (/\bnever\b/.test(buf)) stop('no game program seen within 3 minutes');
  });
  proc.on('exit', () => { if (state.proc === proc && state.game) stop('watch ended'); });
  return true;
}

module.exports = { setOnChange, MODES, mode, slowMBps, activeWindow, watchDirs, watchScript, gameStarted, stop, state };
