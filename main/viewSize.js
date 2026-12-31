'use strict';
// Text size and full screen (Settings > The app and its window, Dec 31 2026). Both are kept with the settings, so they survive a restart, and the
// View menu's Zoom and F11 change the same values. A video that fills the screen is not the App's own full screen and is not remembered.
const ctx = require('./context');

const { SIZES, normalize, step } = require('./textSizes');
const win = () => (ctx.nativeWindow && !ctx.nativeWindow.isDestroyed() ? ctx.nativeWindow : null);
const view = () => ({ textSize: normalize(ctx.settings && ctx.settings.textSize), fullScreen: !!(win() && win().isFullScreen()) });

function send() { const w = win(); if (w) try { w.webContents.send('native:viewSize', view()); } catch (e) { } }
function apply() { const w = win(); if (w) try { w.webContents.setZoomFactor(normalize(ctx.settings && ctx.settings.textSize) / 100); } catch (e) { } send(); }
function save() { try { require('./settings').saveSettings(); } catch (e) { } }
function setSize(v) { ctx.settings.textSize = normalize(v); save(); apply(); return view(); }
function setFull(on) { const w = win(); if (!w) return view(); ctx.settings.fullScreen = !!on; save(); w.setFullScreen(!!on); return { ...view(), fullScreen: !!on }; }

// Once, for the window that was just made.
function attach(w) {
  w.webContents.on('did-finish-load', apply);
  let video = 0;                                                    // when a video last took or left the screen
  for (const e of ['enter-html-full-screen', 'leave-html-full-screen']) w.webContents.on(e, () => { video = Date.now(); });
  // Changed by the window itself (the green button on a Mac, a window manager's key): remember that too.
  for (const e of ['enter-full-screen', 'leave-full-screen']) w.on(e, () => { send(); setTimeout(() => {
    if (w.isDestroyed() || Date.now() - video < 2000) return; const on = w.isFullScreen(); if (on !== !!ctx.settings.fullScreen) { ctx.settings.fullScreen = on; save(); } send();
  }, 600); });
  const start = () => { try { if (ctx.settings && ctx.settings.fullScreen && !w.isFullScreen()) w.setFullScreen(true); } catch (e) { } };
  if (w.isVisible()) start(); else w.once('show', start);
}
// The View menu's items. They act on the App's window.
function menuItems() {
  return [
    { label: 'Actual Size', accelerator: 'CmdOrCtrl+0', click: () => setSize(100) },
    { label: 'Zoom In', accelerator: 'CmdOrCtrl+Plus', click: () => setSize(step(ctx.settings.textSize, 1)) },
    { label: 'Zoom In', accelerator: 'CmdOrCtrl+=', visible: false, acceleratorWorksWhenHidden: true, click: () => setSize(step(ctx.settings.textSize, 1)) },
    { label: 'Zoom Out', accelerator: 'CmdOrCtrl+-', click: () => setSize(step(ctx.settings.textSize, -1)) },
    { type: 'separator' },
    { label: 'Full Screen', accelerator: process.platform === 'darwin' ? 'Ctrl+Command+F' : 'F11', click: () => setFull(!(win() && win().isFullScreen())) },
  ];
}
function register() {
  const { ipcMain } = require('electron');
  ipcMain.handle('view-size-get', () => view());
  ipcMain.handle('view-size-set', (e, m) => (m && typeof m.fullScreen === 'boolean' ? setFull(m.fullScreen) : setSize(m && m.textSize)));
}

module.exports = { register, attach, apply, menuItems, normalize, step, SIZES, _setSize: setSize, _setFull: setFull };
