'use strict';
// The window opens centred at a size that suits the screen, or maximized when the member last left it maximized (bridge.js,
// George 2026-12-06; it always opened maximized before 7.17.0). DMP, 2026-11-27, very wide screen: right after an update the window sometimes opened
// "full screen but way to the right", its right side cut off, until the app was closed and opened again. Whatever the cause
// (the screen's size or scaling not settled yet when the updater starts the app), the fix is the same: shortly after the window
// appears, a window that sticks out past its screen is put back to fill that screen. Every check is logged with the numbers.

const SLACK = 16;   // a maximized window on Windows hangs a few pixels past each edge; that is normal

// Does the window stick out past the usable part of its screen?
function sticksOut(b, wa, slack = SLACK) {
  if (!b || !wa) return false;
  return b.x < wa.x - slack || b.y < wa.y - slack
    || b.x + b.width > wa.x + wa.width + slack
    || b.y + b.height > wa.y + wa.height + slack;
}

// The size and spot the window opens at when it is not maximized: about three quarters of the screen's usable area, centred.
// The work area is in Windows' scaled pixels, so a 4K screen at 150% is treated as 2560 wide, and the window stays readable.
const MIN_W = 900, MIN_H = 600, MAX_W = 1600, MAX_H = 1000;
function defaultBounds(wa) {
  const fit = (v, lo, hi, room) => Math.max(1, Math.min(room, Math.max(lo, Math.min(hi, v))));
  const width = fit(Math.round(wa.width * 0.75), MIN_W, MAX_W, wa.width);
  const height = fit(Math.round(wa.height * 0.85), MIN_H, MAX_H, wa.height);
  return { x: wa.x + Math.round((wa.width - width) / 2), y: wa.y + Math.round((wa.height - height) / 2), width, height };
}

const fmt = (r) => (r ? `${r.x},${r.y} ${r.width}x${r.height}` : '?');

// Checks the window once; fixes it when it sticks out (a maximized one fills its screen again, any other one goes back to the
// centred default size). Returns true when it moved it.
function fitOnce(win, screen, log = () => { }, why = '') {
  try {
    if (!win || win.isDestroyed() || win.isMinimized() || win.isFullScreen()) return false;
    const b = win.getBounds();
    const d = screen.getDisplayMatching(b);
    const wa = d.workArea;
    if (!sticksOut(b, wa)) return false;
    log(`[Window] ${why}: window ${fmt(b)} sticks out of its screen ${fmt(wa)} (scale ${d.scaleFactor}); fitting it`);
    const was = win.isMaximized();
    if (was) win.unmaximize();
    win.setBounds(was ? { x: wa.x, y: wa.y, width: wa.width, height: wa.height } : defaultBounds(wa));
    if (was) win.maximize();
    log(`[Window] now ${fmt(win.getBounds())}`);
    return true;
  } catch (e) {
    try { log('[Window] fit check failed: ' + (e && e.message)); } catch (e2) { }
    return false;
  }
}

// Watches a newly opened window: when it is first shown, twice more while the screen settles, and whenever a screen changes.
function watchFit(win, screen, log = () => { }, timers = { setTimeout }) {
  const check = (why) => () => fitOnce(win, screen, log, why);
  win.once('show', () => {
    try { const b = win.getBounds(); log(`[Window] shown at ${fmt(b)} on screen ${fmt(screen.getDisplayMatching(b).workArea)}`); } catch (e) { }
    check('shown')();
    timers.setTimeout(check('1.5 s after showing'), 1500);
    timers.setTimeout(check('5 s after showing'), 5000);
  });
  const onScreen = check('screen changed');
  try { screen.on('display-metrics-changed', onScreen); } catch (e) { }
  win.once('closed', () => { try { screen.removeListener('display-metrics-changed', onScreen); } catch (e) { } });
}

// A saved window spot (x, y, width, height in scaled pixels) is reused only when it is still sensible: a real size, and at least
// 200x100 of it on a screen that exists now (a screen unplugged or rescaled since would otherwise open it out of sight).
function usableSaved(b, screen) {
  try {
    if (!b || ![b.x, b.y, b.width, b.height].every(Number.isFinite) || b.width < 200 || b.height < 150) return null;
    const wa = screen.getDisplayMatching(b).workArea;
    const w = Math.min(b.x + b.width, wa.x + wa.width) - Math.max(b.x, wa.x);
    const h = Math.min(b.y + b.height, wa.y + wa.height) - Math.max(b.y, wa.y);
    if (w < 200 || h < 100) return null;
    // Never bigger than that screen, and pulled fully onto it.
    const width = Math.min(Math.round(b.width), wa.width), height = Math.min(Math.round(b.height), wa.height);
    const x = Math.min(Math.max(Math.round(b.x), wa.x), wa.x + wa.width - width);
    const y = Math.min(Math.max(Math.round(b.y), wa.y), wa.y + wa.height - height);
    return { x, y, width, height };
  } catch (e) { return null; }
}

// Where the window goes when it is not maximized: where the member last left it, or else the centred default (defaultBounds).
function normalBounds(saved, screen) {
  return usableSaved(saved, screen) || defaultBounds(screen.getPrimaryDisplay().workArea);
}

// Opens the window the way the member left it: maximized or not, and at the size and spot they last gave it (George 2026-12-06:
// "I want the window state to persist no matter what it is"). Maximizing, restoring, moving and resizing are saved through state
// (get() -> { maximized, bounds }, set(patch)) in the app's settings file, so they survive restarts and updates.
function placeWindow(win, screen, state = {}, log = () => { }, timers = { setTimeout, clearTimeout }) {
  const cur = () => { try { return (state.get && state.get()) || {}; } catch (e) { return {}; } };
  const put = (patch) => { try { if (state.set) state.set(patch); } catch (e) { } };
  try {
    const s = cur();
    const b = normalBounds(s.bounds, screen);
    win.setBounds(b);               // also the size it returns to when un-maximized
    if (s.maximized) win.maximize();
    log(`[Window] opening ${s.maximized ? 'maximized' : 'at ' + fmt(win.getBounds())}${s.bounds ? '' : ' (default, centred)'}`);
  } catch (e) { try { log('[Window] place failed: ' + (e && e.message)); } catch (e2) { } }
  // The normal (un-maximized) size and spot, saved half a second after the member stops moving or resizing, and once more on close.
  let t = null;
  const saveBounds = () => {
    try {
      if (win.isDestroyed() || win.isMinimized() || win.isFullScreen()) return;
      const nb = typeof win.getNormalBounds === 'function' ? win.getNormalBounds() : win.getBounds();
      if (!win.isMaximized() || typeof win.getNormalBounds === 'function') put({ bounds: { x: nb.x, y: nb.y, width: nb.width, height: nb.height } });
    } catch (e) { }
  };
  const later = () => { if (t) timers.clearTimeout(t); t = timers.setTimeout(() => { t = null; saveBounds(); }, 500); };
  win.on('resize', later);
  win.on('move', later);
  win.on('maximize', () => put({ maximized: true }));
  win.on('unmaximize', () => put({ maximized: false }));
  win.on('close', () => { if (t) { timers.clearTimeout(t); t = null; } saveBounds(); });
}

module.exports = { sticksOut, fitOnce, watchFit, defaultBounds, usableSaved, normalBounds, placeWindow, SLACK };
