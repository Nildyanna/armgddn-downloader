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

// Opens the window the way the member left it: maximized if they maximized it, otherwise centred (defaultBounds). Maximizing or
// restoring it is saved through state.set so the choice survives restarts and updates (it lives in the app's settings file).
function placeWindow(win, screen, state = {}, log = () => { }) {
  try {
    const wa = screen.getPrimaryDisplay().workArea;
    const max = !!(state.get && state.get());
    if (!max) win.setBounds(defaultBounds(wa));
    if (max) win.maximize();
    log(`[Window] opening ${max ? 'maximized' : 'centred at ' + fmt(win.getBounds())} on screen ${fmt(wa)}`);
  } catch (e) { try { log('[Window] place failed: ' + (e && e.message)); } catch (e2) { } }
  const save = (v) => () => { try { if (!win.isDestroyed() && state.set) state.set(v); } catch (e) { } };
  win.on('maximize', save(true));
  win.on('unmaximize', save(false));
}

module.exports = { sticksOut, fitOnce, watchFit, defaultBounds, placeWindow, SLACK };
