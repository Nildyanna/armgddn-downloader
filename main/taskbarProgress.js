'use strict';
// Progress on the taskbar (George, Dec 4 2026): the App's taskbar icon fills with the overall progress of the downloads still running
// (green while they run, yellow when every one is paused, red when one failed), and the tray icon's tooltip says how many, how far and how fast.
// Every 2 seconds; nothing is written when nothing changed. Finished and cancelled downloads do not count.
const ctx = require('./context');
const { formatSpeed } = require('./util');

const RUNNING = new Set(['downloading', 'in_progress', 'queued', 'pending', 'starting', 'extracting', 'verifying', 'hashing']);

// summary(downloads) -> { count, fraction (0..1, or -1 for none), mode ('none'|'normal'|'paused'|'error'), speedBytes }
function summary(list) {
  let total = 0, done = 0, count = 0, running = 0, paused = 0, failed = 0, speedBytes = 0;
  for (const d of list || []) {
    if (!d) continue;
    const st = String(d.status || '').toLowerCase();
    if (st === 'completed' || st === 'cancelled') continue;
    if (st === 'error' && !d.__autoRetryPending) { failed++; count++; continue; }
    count++;
    if (d.paused || st === 'paused') paused++; else if (RUNNING.has(st) || d.__autoRetryPending) running++;
    const t = Number(d.totalSize) || 0;
    if (t > 0) { total += t; done += Math.min(t, Math.max(0, Number(d.downloadedSize) || 0)); }
    if (!d.paused) speedBytes += Math.max(0, Number(d.totalSpeedBytes) || 0);
  }
  if (!count) return { count: 0, fraction: -1, mode: 'none', speedBytes: 0 };
  const fraction = total > 0 ? Math.min(1, done / total) : 0;
  const mode = failed && !running ? 'error' : (!running && paused ? 'paused' : 'normal');
  return { count, fraction, mode, speedBytes };
}

function tooltip(s) {
  if (!s.count) return 'ARMGDDN App';
  const parts = [s.count === 1 ? '1 download' : s.count + ' downloads', Math.floor(s.fraction * 100) + '%'];
  if (s.mode === 'paused') parts.push('paused');
  else if (s.mode === 'error') parts.push('a download failed');
  else if (s.speedBytes > 0) parts.push(formatSpeed(s.speedBytes));
  return 'ARMGDDN App: ' + parts.join(' · ');
}

let last = '';
function tick() {
  try {
    const s = summary(Array.from(ctx.activeDownloads ? ctx.activeDownloads.values() : []));
    const tip = tooltip(s);
    const key = s.mode + ':' + (s.fraction < 0 ? -1 : Math.round(s.fraction * 200)) + ':' + tip;
    if (key === last) return;
    last = key;
    for (const w of [ctx.nativeWindow, ctx.mainWindow]) {
      if (!w || w.isDestroyed()) continue;
      w.setProgressBar(s.fraction < 0 ? -1 : Math.max(0.01, s.fraction), { mode: s.mode });
    }
    if (ctx.tray && !ctx.tray.isDestroyed()) ctx.tray.setToolTip(tip);
  } catch (e) { /* a closing window: next tick */ }
}

function start() { setInterval(tick, 2000); }

module.exports = { start, summary, tooltip, tick };
