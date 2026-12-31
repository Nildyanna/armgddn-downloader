'use strict';
// Settings: loading, saving and tidying the member's settings, and start-with-the-computer registration (moved out of main.js, Nov 24 2026; docs/MAIN_SPLIT.md). Shared state is reached through ctx (main/context.js).
const ctx = require('./context');
const scheduleLib = require('../schedule');
const { defaultDownloadsBase } = require('./files');
const { logToFile } = require('./log');
const { readJson, writeJson } = require('./safeJson');
const { app } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

function applyStartupRegistration() {
  try {
    // A copy that is not the installed app (a dev run, the native preview from a test folder) must never write the Windows/macOS startup
    // entry: it shares the installed app's entry name, so it replaced it with a bare Electron path and Windows then opened an empty
    // Electron window at every boot (2026-11-18).
    if (!app.isPackaged || require('./testBuild').isTestBuild) { logToFile('[Startup] not the installed app; leaving the OS startup entry alone'); return; }
    const enabled = !!(ctx.settings && ctx.settings.startWithOsStartup);

    if (process.platform === 'win32' || process.platform === 'darwin') {
      try {
        app.setLoginItemSettings({
          openAtLogin: enabled,
          path: process.execPath,
          args: enabled ? ['--autostart'] : []
        });
      } catch (e) {
        logToFile(`[Startup] setLoginItemSettings failed: ${e && e.message ? e.message : e}`);
      }
      return;
    }

    if (process.platform === 'linux') {
      const autostartDir = path.join(os.homedir(), '.config', 'autostart');
      const desktopPath = path.join(autostartDir, 'armgddn-companion.desktop');

      if (!enabled) {
        try {
          if (fs.existsSync(desktopPath)) fs.unlinkSync(desktopPath);
        } catch (e) { }
        return;
      }

      fs.mkdirSync(autostartDir, { recursive: true });
      const execPath = process.execPath;
      const content = [
        '[Desktop Entry]',
        'Type=Application',
        'Name=ARMGDDN App',
        `Exec=${execPath} --autostart`,
        'Terminal=false',
        'X-GNOME-Autostart-enabled=true'
      ].join('\n') + '\n';

      let existing = '';
      try { existing = fs.readFileSync(desktopPath, 'utf8'); } catch (e) { }
      if (existing !== content) {
        fs.writeFileSync(desktopPath, content, 'utf8');
        try { fs.chmodSync(desktopPath, 0o644); } catch (e) { }
      }
    }
  } catch (e) {
    logToFile(`[Startup] applyStartupRegistration failed: ${e && e.message ? e.message : e}`);
  }
}

// Games the member said "Don't remind me again" about: { lower-case title: time }, at most 500, nothing else kept.
function muteList(v) {
  const out = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [k, t] of Object.entries(v).slice(0, 500)) {
    const key = String(k).trim().toLowerCase().slice(0, 200);
    if (key && key !== '__proto__' && key !== 'constructor' && key !== 'prototype') out[key] = Number(t) || Date.now();
  }
  return out;
}

function normalizeSettings() {
  try {
    if (!ctx.settings || typeof ctx.settings !== 'object') return;
    if (!['auto', 'en', 'fr', 'es', 'pt-BR', 'de', 'ru'].includes(ctx.settings.language)) ctx.settings.language = 'auto';
    const maxConc = parseInt(String(ctx.settings.maxConcurrentDownloads), 10);
    // Enforce cap of 8 for stability
    ctx.settings.maxConcurrentDownloads = Number.isFinite(maxConc) && maxConc > 0 ? Math.min(maxConc, 6) : 2;
    // 0 = Auto (the app picks); otherwise the most connections one file may open.
    ctx.settings.schedule = scheduleLib.normalize(ctx.settings.schedule);
    const cpf = parseInt(String(ctx.settings.connectionsPerFile), 10);
    ctx.settings.connectionsPerFile = [1, 2, 4, 8, 16].includes(cpf) ? cpf : 0;

    const rawDownloadPath = ctx.settings.downloadPath;
    const defaultDownloadPath = path.join(defaultDownloadsBase(), 'ARMGDDN');
    if (typeof rawDownloadPath !== 'string' || !rawDownloadPath.trim()) {
      ctx.settings.downloadPath = defaultDownloadPath;
    } else {
      const cleaned = rawDownloadPath.trim();
      ctx.settings.downloadPath = path.isAbsolute(cleaned) ? cleaned : defaultDownloadPath;
    }

    { const n = require('./proxySetting').normalizeProxyUrl(ctx.settings.proxyUrl); ctx.settings.proxyUrl = n.ok ? n.value : ''; }
    const speed = Number(ctx.settings.maxDownloadSpeedMBps);
    ctx.settings.maxDownloadSpeedMBps = Number.isFinite(speed) && speed > 0 ? Math.min(10000, Math.max(0.1, Math.round(speed * 10) / 10)) : 0;   // one decimal: a slow line may want 0.5
    ctx.settings.speedLimitHours = scheduleLib.normalizeLimitHours(ctx.settings.speedLimitHours);
    { const wp = require('./whilePlaying'); ctx.settings.whilePlaying = wp.mode(ctx.settings); ctx.settings.whilePlayingMBps = wp.slowMBps(ctx.settings); }

    // 7.14.0 turns "Extract automatically" on for everyone, once (George, Dec 5 2026: members still extracted by hand because it was off by
    // default and nothing ever turned it on). After that the member's own choice is kept, including off. Same pattern as Check files in 5.15.0.
    if (!ctx.settings.autoExtractDefaultedOn) { ctx.settings.autoExtract7z = true; ctx.settings.autoExtractDefaultedOn = true; }
    ctx.settings.autoExtract7z = !!ctx.settings.autoExtract7z;
    ctx.settings.openSetupAfterExtract = ctx.settings.openSetupAfterExtract === true;   // off unless the member turns it on (Windows only)
    // 5.15.0 turned "Check files after download" on for everyone, once. After that the member's own choice is kept, including off.
    if (!ctx.settings.autoHashCheckDefaultedOn) { ctx.settings.autoHashCheck = true; ctx.settings.autoHashCheckDefaultedOn = true; }
    ctx.settings.autoHashCheck = !!ctx.settings.autoHashCheck;
    ctx.settings.hashGateNoticeSeen = !!ctx.settings.hashGateNoticeSeen;
    ctx.settings.comicsFolder = typeof ctx.settings.comicsFolder === 'string' ? ctx.settings.comicsFolder.slice(0, 500) : '';
    ctx.settings.musicFolder = typeof ctx.settings.musicFolder === 'string' ? ctx.settings.musicFolder.slice(0, 500) : '';
    for (const k of ['pcFolder', 'pcvrFolder']) ctx.settings[k] = typeof ctx.settings[k] === 'string' ? ctx.settings[k].slice(0, 500) : '';
    ctx.settings.extractFolder = typeof ctx.settings.extractFolder === 'string' ? ctx.settings.extractFolder.slice(0, 500) : '';
    ctx.settings.showNotifications = ctx.settings.showNotifications !== false;
    ctx.settings.finishSound = require('./finishSound').normalize(ctx.settings.finishSound);
    ctx.settings.gameUpdateReminders = ctx.settings.gameUpdateReminders !== false;
    ctx.settings.gameUpdateMuted = muteList(ctx.settings.gameUpdateMuted);
    ctx.settings.minimizeToTrayOnMinimize = !!ctx.settings.minimizeToTrayOnMinimize;
    ctx.settings.minimizeToTrayOnClose = !!ctx.settings.minimizeToTrayOnClose;
    ctx.settings.lightGraphics = !!ctx.settings.lightGraphics;
    ctx.settings.useController = ctx.settings.useController !== false;
    ctx.settings.keepAwake = ctx.settings.keepAwake !== false;
    ctx.settings.telegramWhenDone = ctx.settings.telegramWhenDone === true;
    ctx.settings.textSize = require('./textSizes').normalize(ctx.settings.textSize);
    ctx.settings.fullScreen = ctx.settings.fullScreen === true;

    ctx.settings.autoUpdate = !!ctx.settings.autoUpdate;
    ctx.settings.installUpdatesOnQuit = ctx.settings.installUpdatesOnQuit !== false;     // on unless switched off
    ctx.settings.startWithOsStartup = !!ctx.settings.startWithOsStartup;
    ctx.settings.startWithOsMinimized = !!ctx.settings.startWithOsMinimized;
    ctx.settings.errorReporting = ctx.settings.errorReporting !== false;
    ctx.settings.errorReportingAsked = ctx.settings.errorReportingAsked === true;
    // When this install first ran, and whether it was a brand-new install (no settings file yet). Only a brand-new install waits a day
    // for the 3D Flick Fix strip; an install that already had settings is an existing member (6.15.0 stamped those with the update
    // time and made them wait too, George 2026-11-25), so a firstRunAt without firstRunFresh=true counts as an existing install.
    if (!(typeof ctx.settings.firstRunAt === 'string' && Number.isFinite(Date.parse(ctx.settings.firstRunAt)))) {
      ctx.settings.firstRunAt = new Date().toISOString();
      ctx.settings.firstRunFresh = ctx.settingsFileExisted === false;
    }
    ctx.settings.firstRunFresh = ctx.settings.firstRunFresh === true;
    // The 3D Flick Fix strip's choices (renderer/native/promo.mjs): an ISO time and two short edition ids, '' when unset.
    const promoTime = (v) => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v.slice(0, 40) : '');
    const promoEd = (v) => (typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : '');
    ctx.settings.promoHiddenAt = promoTime(ctx.settings.promoHiddenAt);
    ctx.settings.promoHiddenEdition = promoEd(ctx.settings.promoHiddenEdition);
    ctx.settings.promoClickedEdition = promoEd(ctx.settings.promoClickedEdition);

    ctx.refreshGlobalPoolLimit();
  } catch (e) {
    logToFile(`[Settings] normalizeSettings failed: ${e && e.message ? e.message : e}`);
  }
}

function loadSettings() {
  try {
    const configPath = ctx.getConfigPath();
    ctx.settingsFileExisted = fs.existsSync(configPath) || fs.existsSync(configPath + '.bak');
    if (ctx.settingsFileExisted) {
      ctx.settings = { ...ctx.settings, ...(readJson(configPath, (v) => !!v && typeof v === 'object' && !Array.isArray(v)) || {}) };
    }
    const hadHashDefault = !!ctx.settings.autoHashCheckDefaultedOn;
    const hadFirstRun = typeof ctx.settings.firstRunAt === 'string' && !!ctx.settings.firstRunAt;
    normalizeSettings();
    ctx.settingsLoadedFromDisk = true;
    // Keep the one-time switch-on from repeating, and keep the first-run time (a fresh install writes it with its first save).
    if ((!hadHashDefault || !hadFirstRun) && fs.existsSync(ctx.getConfigPath())) saveSettings();      // keep the one-time switch-on from repeating
  } catch (e) {
    console.error('Failed to load settings:', e);
  }
}

// Save settings
function saveSettings() {
  try {
    const configPath = ctx.getConfigPath();
    writeJson(configPath, ctx.settings);
  } catch (e) {
    console.error('Failed to save settings:', e);
  }
}

module.exports = { applyStartupRegistration, normalizeSettings, loadSettings, saveSettings, muteList };
