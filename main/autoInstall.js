'use strict';
// "Install when ready" (George, Dec 11 2026): after a game finishes downloading and unpacking, the App runs its installer silently, one game
// at a time. Settings › Downloads turns it on for every game (with the install folder); the download card turns it on or off for one game.
// The rules are in main/autoInstallPlan.js. Windows only; on Linux and macOS nothing here runs and the option is not shown.
//
// What the member sees on the card (history entry installState): waiting / waiting-game (a game started with Play is running) / installing /
// installed / declined (said No to Windows' permission question) / failed / manual (not an installer the App can run silently) /
// no-space / no-folder / interrupted (the App closed first). Every state but installed keeps Open setup on the card.
const ctx = require('./context');
const plan = require('./autoInstallPlan');
const { logToFile } = require('./log');
const { saveHistory } = require('./history');
const { resolveSetupFile, maybeAutoOpenSetup } = require('./setupLaunch');
const { getFreeDiskSpace } = require('./files');
const { formatBytes } = require('./util');
const fs = require('fs');
const path = require('path');

const queue = [];          // history entry ids waiting to install
let running = false;
const pending = new Map(); // folder name (lower case) -> time: "install this one" chosen before the download started
const PENDING_MS = 3 * 24 * 3600 * 1000;

const nameKey = (n) => String(n || '').split('/').filter(Boolean).pop().trim().toLowerCase();

// The renderer's "Download and install" (game update offers): remembered by the folder name until that download finishes.
function markPending(folderPath) {
  const k = nameKey(folderPath || '');
  if (!k) return;
  const now = Date.now();
  for (const [key, t] of pending) if (now - t > PENDING_MS) pending.delete(key);
  pending.set(k, now);
}

// Whether this running download will be installed when it is ready (what the card's switch shows).
function wantedFor(download) {
  if (process.platform !== 'win32' || !download) return false;
  return plan.wantsInstall({ perDownload: download.installWhenReady, pending: pending.has(nameKey(download.name)), setting: !!(ctx.settings && ctx.settings.installWhenReady) });
}

// The card's switch on a running download.
function setForDownload(id, on) {
  const d = ctx.activeDownloads && ctx.activeDownloads.get(String(id || ''));
  if (!d) return { ok: false, error: 'This download is not running any more.' };
  if (process.platform !== 'win32') return { ok: false, error: 'Installing for you is only on Windows.' };
  if (on && !(ctx.settings && ctx.settings.installFolder)) return { ok: false, error: 'Choose an install folder in Settings › Downloads first.' };
  d.installWhenReady = !!on;
  if (!on) pending.delete(nameKey(d.name));
  logToFile(`[install] ${d.name}: install when ready turned ${on ? 'on' : 'off'} on the card`);
  return { ok: true, on: !!on };
}

function setState(entry, state, extra = {}) {
  entry.installState = state;
  for (const k of ['installCode', 'installNeed', 'installFree', 'installDrive']) delete entry[k];
  Object.assign(entry, extra);
  try { saveHistory(); } catch (e) { }
}

function send(channel, msg) {
  for (const w of [ctx.nativeWindow, ctx.mainWindow]) { try { if (w && !w.isDestroyed()) w.webContents.send(channel, msg); } catch (e) { } }
}

// Called once the finished download is in the history (main/completion.js), in place of the automatic Open setup.
function afterFinish(download, entry) {
  try {
    const want = wantedFor(download);
    pending.delete(nameKey(download && download.name));
    const go = plan.shouldAutoInstall({
      want, platform: process.platform, setupRel: download.setupRel || '',
      didExtract: !!download.didExtract, extractionError: download.extractionError || '',
      didCheck: !!download.didCheck, checkOk: download.checkOk,
    });
    if (!go) {
      if (want && process.platform === 'win32') logToFile(`[install] ${download.name}: not installed automatically (${!download.setupRel ? 'no single setup found' : download.extractionError ? 'extraction failed' : !download.didExtract ? 'not extracted' : 'the file check found problems'})`);
      maybeAutoOpenSetup(download, entry);
      return;
    }
    entry.installWanted = true;
    setState(entry, 'waiting');
    queue.push(entry.id);
    logToFile(`[install] ${download.name}: queued for install (${queue.length} waiting)`);
    pump();
  } catch (e) { logToFile(`[install] could not queue the install: ${e && e.message ? e.message : e}`); }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function pump() {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      const id = queue.shift();
      const entry = (ctx.downloadHistory || []).find((h) => h && h.id === id);
      if (!entry) continue;
      // Not while a game started with My Games › Play is running (main/whilePlaying.js sees it when "While a game is running" is on).
      let wp = null; try { wp = require('./whilePlaying'); } catch (e) { }
      if (wp && wp.state && wp.state.game) {
        setState(entry, 'waiting-game');
        logToFile(`[install] ${entry.name}: waiting for ${wp.state.game} to close`);
        while (wp.state.game) await sleep(15000);
      }
      try { await installOne(entry); } catch (e) {
        logToFile(`[install] ${entry.name}: ${e && e.message ? e.message : e}`);
        setState(entry, 'failed');
      }
    }
  } finally { running = false; }
}

// Windows' Inno Setup entries: [{ key, name, location }] (the uninstall keys whose name ends in _is1).
function readInnoEntries() {
  return new Promise((resolve) => {
    const { encodeCommand } = require('./setupFix');
    const script = "$p='HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'; " +
      "@(Get-ItemProperty $p -ErrorAction SilentlyContinue | Where-Object { $_.PSChildName -like '*_is1' -and $_.DisplayName } | ForEach-Object { [pscustomobject]@{ key = [string]$_.PSChildName; name = [string]$_.DisplayName; location = [string]$_.InstallLocation } }) | ConvertTo-Json -Compress";
    require('child_process').execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodeCommand(script)],
      { windowsHide: true, timeout: 30000, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
        if (err) { resolve([]); return; }
        try { const j = JSON.parse(String(stdout || '').trim() || '[]'); resolve(Array.isArray(j) ? j : [j]); } catch (e) { resolve([]); }
      });
  });
}

// Reads the setup in 1 MB pieces (at most 64 MB) until the Inno Setup signatures are found.
function isInnoFile(file, maxBytes = 64 * 1024 * 1024) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const sc = plan.innoScanner();
    const buf = Buffer.alloc(1024 * 1024);
    for (let pos = 0; pos < maxBytes;) {
      const n = fs.readSync(fd, buf, 0, buf.length, pos);
      if (n <= 0) break;
      if (sc.push(buf.subarray(0, n))) return true;
      pos += n;
    }
    return sc.result();
  } catch (e) { return false; } finally { if (fd !== undefined) { try { fs.closeSync(fd); } catch (e) { } } }
}

// The setup and the data files beside it (Data*.bin, Setup.dll): what the install unpacks.
function setupDataBytes(file) {
  const dir = path.dirname(file);
  let total = 0;
  try { for (const d of fs.readdirSync(dir, { withFileTypes: true })) { if (d.isFile()) { try { total += fs.statSync(path.join(dir, d.name)).size; } catch (e) { } } } } catch (e) { }
  return total;
}

function runInstaller(file, args) {
  return new Promise((resolve) => {
    const { encodeCommand } = require('./setupFix');
    let out = '';
    let child;
    try {
      child = require('child_process').spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodeCommand(plan.installScript(file, args))], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) { resolve('RESULT:error:' + e.message); return; }
    child.stdout.on('data', (b) => { out += String(b); });
    child.stderr.on('data', (b) => { out += String(b); });
    child.on('error', (e) => resolve('RESULT:error:' + e.message));
    child.on('close', () => resolve(out));
  });
}

function installLogPath(entry) {
  try {
    const dir = path.join(require('electron').app.getPath('userData'), 'install-logs');
    fs.mkdirSync(dir, { recursive: true });
    return path.join(dir, String(entry.id || 'install').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60) + '.log');
  } catch (e) { return ''; }
}
function tailOf(file, bytes = 1500) {
  try { const s = fs.readFileSync(file, 'utf8'); return s.slice(-bytes).replace(/\s+/g, ' ').trim(); } catch (e) { return ''; }
}

async function installOne(entry) {
  const name = entry.name || 'game';
  const r = resolveSetupFile(entry);
  if (!r.ok) { logToFile(`[install] ${name}: ${r.why}`); setState(entry, 'manual'); return; }
  if (!isInnoFile(r.file)) {
    logToFile(`[install] ${name}: ${path.basename(r.file)} is not an Inno Setup installer; leaving it to Open setup`);
    setState(entry, 'manual');
    return;
  }
  const existing = plan.existingInstall(name, await readInnoEntries());
  const target = plan.installTarget({ name, installFolder: ctx.settings && ctx.settings.installFolder, existing, env: process.env });
  if (!target.ok) { logToFile(`[install] ${name}: no usable install folder (${target.why})`); setState(entry, 'no-folder'); return; }
  const need = plan.spaceNeeded(setupDataBytes(r.file), target.update);
  const free = getFreeDiskSpace(target.dir);
  const drive = path.win32.parse(target.dir).root.replace(/[\\/]+$/, '');
  if (free >= 0 && free < need) {
    logToFile(`[install] ${name}: not enough space on ${drive} (needs about ${formatBytes(need)}, ${formatBytes(free)} free)`);
    setState(entry, 'no-space', { installNeed: need, installFree: free, installDrive: drive });
    return;
  }
  const log = installLogPath(entry);
  const args = plan.innoArgs(target.dir, log);
  setState(entry, 'installing', { installedTo: target.dir });
  logToFile(`[install] ${name}: installing ${target.update ? 'over the existing install' : 'into'} ${target.dir}${existing ? ' (' + existing.key + ')' : ''}`);
  const t0 = Date.now();
  const res = plan.parseResult(await runInstaller(r.file, args));
  const secs = Math.round((Date.now() - t0) / 1000);
  if (res.state === 'installed') {
    entry.setupOpened = true;      // the card's steps move on to Play
    setState(entry, 'installed', { installedTo: target.dir });
    logToFile(`[install] ${name}: installed in ${secs} s`);
    try { require('./myGames').invalidateInstalled(); } catch (e) { }
    send('native:gameInstalled', { id: entry.id });
    try { if (typeof ctx.showDownloadNotification === 'function') ctx.showDownloadNotification('Game installed', name); } catch (e) { }
    return;
  }
  if (res.state === 'declined') {
    logToFile(`[install] ${name}: Windows' permission question was answered No`);
    setState(entry, 'declined', { installedTo: '' });
    return;
  }
  logToFile(`[install] ${name}: failed after ${secs} s: ${res.why}${log ? ' | setup log: ' + tailOf(log) : ''}`);
  setState(entry, 'failed', { installCode: res.code == null ? '' : res.code, installedTo: target.update ? target.dir : '' });
}

// At start-up, right after the history is loaded: an install the App was waiting for or running when it closed is no longer followed.
function fixStaleStates() {
  let changed = false;
  for (const h of Array.isArray(ctx.downloadHistory) ? ctx.downloadHistory : []) {
    const s = h && plan.staleState(h.installState);
    if (s) { h.installState = s; changed = true; }
  }
  if (changed) { try { saveHistory(); } catch (e) { } }
}

function register() {
  const { ipcMain } = require('electron');
  ipcMain.handle('set-install-when-ready', (event, id, on) => setForDownload(typeof id === 'string' ? id : '', on === true));
}

module.exports = { register, afterFinish, wantedFor, markPending, setForDownload, fixStaleStates, isInnoFile, queue };
