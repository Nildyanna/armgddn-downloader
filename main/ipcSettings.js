'use strict';
// Settings: reading and saving them, and choosing a folder (IPC handlers moved out of main.js, Nov 24 2026; docs/MAIN_SPLIT.md). Shared state is reached through ctx (main/context.js).
// main.js calls register() once, at start-up, where these registrations used to be.
const ctx = require('./context');
const { withDialogFocus, getDialogParentWindow } = require('./dialogs');
const { maybeShowHashGateNotice } = require('./hashing');
const { normalizeSettings, applyStartupRegistration, saveSettings } = require('./settings');
const { ipcMain, dialog } = require('electron');

function register() {
// Get settings
ipcMain.handle('get-settings', () => {
  return ctx.settings;
});

// Save settings
ipcMain.handle('save-settings', (event, newSettings) => {
  const incoming = (newSettings && typeof newSettings === 'object') ? newSettings : {};
  const allowedKeys = new Set([
    'downloadPath',
    'maxConcurrentDownloads',
    'connectionsPerFile',
    'schedule',
    'maxDownloadSpeedMBps',
    'speedLimitHours',
    'whilePlaying',        // pause or slow downloads while a game started with Play runs: off / slow / pause (main/whilePlaying.js)
    'whilePlayingMBps',
    'autoExtract7z',
    'openSetupAfterExtract',
    'autoHashCheck',
    'hashGateNoticeSeen',
    'comicsFolder',
    'musicFolder',
    'pcFolder',            // PC and PCVR games' own download folders (main/gameFolders.js)
    'pcvrFolder',
    'extractFolder',
    'showNotifications',
    'finishSound',         // sound when a download finishes: off / arrg / chime_1.. (main/finishSound.js)
    'minimizeToTrayOnMinimize',
    'minimizeToTrayOnClose',
    'lightGraphics',
    'useController',
    'keepAwake',           // no sleep while something downloads (main/stayAwake.js)
    'telegramWhenDone',    // a Telegram message when a download ends (main/tellMe.js)
    'autoUpdate',
    'installUpdatesOnQuit',
    'startWithOsStartup',
    'startWithOsMinimized',
    'errorReporting',
    'errorReportingAsked',
    'language',            // the app's language: 'auto' (follow the system) or en / fr / es / pt-BR / de
    'lastSeenVersion',
    // The 3D Flick Fix strip (renderer/native/promo.mjs): when the member hid it, which edition, which edition they clicked through.
    'promoHiddenAt',
    'promoHiddenEdition',
    'promoClickedEdition',
    // Game update offers (renderer/native/app.mjs): reminders on or off, and the games the member said not to be reminded about.
    'gameUpdateReminders',
    'gameUpdateMuted'
  ]);

  const merged = { ...ctx.settings };
  for (const k of Object.keys(incoming)) {
    if (!allowedKeys.has(k)) continue;
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    merged[k] = incoming[k];
  }
  ctx.settings = merged;
  normalizeSettings();
  applyStartupRegistration();
  saveSettings();
  try { require('./speedLimit').applySpeedLimit('settings'); } catch (e) { }   // a new limit applies to running downloads at once
  setTimeout(() => { maybeShowHashGateNotice().catch(() => { }); }, 300);
  return ctx.settings;
});

// Settings > Proxy: checked before saving so a typo is shown instead of quietly cutting the App off; applied at once (main/proxySetting.js).
ipcMain.handle('set-proxy', (event, raw) => {
  const ps = require('./proxySetting');
  const n = ps.normalizeProxyUrl(raw);
  if (!n.ok) return { ok: false, error: n.error };
  ctx.settings = { ...ctx.settings, proxyUrl: n.value };
  normalizeSettings();
  saveSettings();
  let session = null; try { session = require('electron').session.defaultSession; } catch (e) { }
  ps.applyProxySetting(n.value, { session });
  try { require('./log').logToFile('[Proxy] ' + (n.value ? 'set to ' + ps.describe(n.value) : 'cleared (the PC\'s own setting applies)')); } catch (e) { }
  return { ok: true, value: n.value, settings: ctx.settings };
});

// Browse for folder
ipcMain.handle('browse-folder', async () => {
  const result = await withDialogFocus(() => dialog.showOpenDialog(getDialogParentWindow(), {
    properties: ['openDirectory']
  }));
  if (!result.canceled && result.filePaths.length > 0) {
    return result.filePaths[0];
  }
  return null;
});
}

module.exports = { register };
