'use strict';
// "Open the setup when extraction finishes" (Nov 25 2026): opening a finished game's installer, by hand (the card's Open setup button) or once
// automatically after a clean, checked extraction (Settings > Downloads). Which file is the setup is decided by setupPick.js.
// The installer is started as the member would by double-clicking it: their own rights, no switches, its own folder as the working folder
// (so it finds its Data*.bin). Nothing here ever asks for administrator rights; an installer that needs them asks Windows itself.
const ctx = require('./context');
const { logToFile } = require('./log');
const { saveHistory } = require('./history');
const setupPick = require('../setupPick');
const { shell } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

// The setup a history entry (or running download) points at, re-checked: an allowed name, inside the unpacked folder, a real file (no link).
function resolveSetupFile(entry) {
  if (process.platform !== 'win32') return { ok: false, why: 'not Windows' };
  if (!entry || !entry.setupRel || !entry.setupBase) return { ok: false, why: 'no setup was found for this download' };
  if (!setupPick.isAllowedSetupRel(entry.setupRel)) return { ok: false, why: 'the saved setup name is not allowed' };
  const base = path.resolve(String(entry.setupBase));
  const file = path.resolve(base, String(entry.setupRel));
  const rel = path.relative(base, file);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return { ok: false, why: 'the setup is outside the game folder' };
  try {
    const st = fs.lstatSync(file);
    if (st.isSymbolicLink() || !st.isFile()) return { ok: false, why: 'the setup is not a plain file' };
  } catch (e) { return { ok: false, why: 'the setup file is gone' }; }
  return { ok: true, file };
}

// Start the program directly (no shell, no command line built from text). If Windows refuses because the installer asks for administrator
// rights (a direct start cannot show that question), open it the way Explorer does, which lets the installer ask the member.
// onExit(code): called once when an installer started directly closes, with its exit code (Dec 16 2026: the card uses it to ask what the
// error said, see setupExitNote). Not called when Windows opened it instead: the App cannot see that process.
function startInstaller(file, onExit) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (r) => { if (!done) { done = true; resolve(r); } };
    let child;
    try {
      child = spawn(file, [], { cwd: path.dirname(file), detached: true, stdio: 'ignore', shell: false, windowsHide: false });
    } catch (e) { child = null; fallback(e); return; }
    let spawned = false;
    child.once('spawn', () => { spawned = true; try { child.unref(); } catch (e) { } finish({ ok: true, how: 'started' }); });
    if (typeof onExit === 'function') child.once('exit', (code) => { if (spawned) { try { onExit(code); } catch (e) { } } });
    child.once('error', (e) => fallback(e));
    function fallback(e) {
      if (done) return;
      const code = e && (e.code || e.errno);
      logToFile(`[setup] direct start failed (${code || (e && e.message) || 'error'}); opening it the way Explorer does`);
      shell.openPath(file).then((err) => finish(err ? { ok: false, why: err } : { ok: true, how: 'opened' })).catch((e2) => finish({ ok: false, why: (e2 && e2.message) || 'could not open it' }));
    }
  });
}

// What the card should know when setup closed (Dec 16 2026, George: the App should give a real reason, not guess). 0 is a finished install.
// Inno Setup (most repacks) uses 2 and 5 for "the member pressed Cancel": nothing went wrong. 1223 is Windows' "cancelled by the user" (the
// administrator question answered No). Anything else is an error the member probably saw a message for. null: the process was killed.
const SETUP_CANCEL_CODES = new Set([2, 5, 1223]);
function setupExitNote(code, now = Date.now()) {
  if (code === null || code === undefined || !Number.isInteger(code)) return null;
  if (code === 0 || SETUP_CANCEL_CODES.has(code)) return null;
  return { code, at: now };
}

// entry: a history entry (or an active download) with setupRel/setupBase. auto: the automatic open after extraction.
async function openSetup(entry, { auto } = {}) {
  const r = resolveSetupFile(entry);
  if (!r.ok) { logToFile(`[setup] ${auto ? 'auto-open' : 'Open setup'} skipped for ${entry && entry.name ? entry.name : 'download'}: ${r.why}`); return { ok: false, error: r.why }; }
  logToFile(`[setup] ${auto ? 'Opening the setup automatically' : 'Open setup pressed'}: ${r.file}`);
  delete entry.setupExit;
  const res = await startInstaller(r.file, (code) => {
    const note = setupExitNote(code);
    logToFile(`[setup] setup closed for ${entry.name || entry.id}: exit code ${code}${note ? '' : ' (finished or cancelled)'}`);
    if (note) entry.setupExit = note; else delete entry.setupExit;
    try { saveHistory(); } catch (e) { }
  });
  if (res.ok) {
    logToFile(`[setup] setup ${res.how}: ${r.file}`);
    // Opened by hand too (Dec 5 2026): the card then asks "Did it install OK?" and its steps move on to Play.
    if (!entry.setupOpened) { entry.setupOpened = true; try { saveHistory(); } catch (e) { } }
    return { ok: true };
  }
  logToFile(`[setup] could not open ${r.file}: ${res.why}`);
  return { ok: false, error: 'The setup could not be opened. Use Open folder and double-click it.' };
}

// The download's setup, found from what its extraction unpacked (Windows only); stored on the download for the history entry.
function noteSetupFound(download, sets, extractDir) {
  try {
    const pick = setupPick.findSetup({ platform: process.platform, sets });
    if (pick.status === 'one') {
      download.setupRel = pick.rel;
      download.setupBase = extractDir;
      logToFile(`[setup] setup found for ${download.name || download.id}: ${pick.rel}`);
    } else if (pick.status !== 'unsupported') {
      logToFile(`[setup] no single setup for ${download.name || download.id}: ${pick.status} (${pick.why || ''})${pick.names ? ' ' + pick.names.join(', ') : ''}`);
    }
  } catch (e) { logToFile(`[setup] could not look for the setup: ${e && e.message ? e.message : e}`); }
}

// After the download is in the history: open the setup once, when the member asked for it and everything went right.
function maybeAutoOpenSetup(download, entry) {
  try {
    const go = setupPick.shouldAutoOpenSetup({
      enabled: !!(ctx.settings && ctx.settings.openSetupAfterExtract), platform: process.platform,
      setupRel: download.setupRel || '',
      didExtract: !!download.didExtract, extractionError: download.extractionError || '',
      didCheck: !!download.didCheck, checkOk: download.checkOk === true, alreadyOpened: !!entry.setupOpened,
    });
    if (!go) {
      if (download.setupRel && ctx.settings && ctx.settings.openSetupAfterExtract) logToFile(`[setup] not opened automatically: ${download.didCheck ? (download.checkOk ? '' : 'the file check found problems') : 'the files were not checked'}${download.extractionError ? ' extraction failed' : ''}`);
      return;
    }
    openSetup(entry, { auto: true }).catch(() => { });
  } catch (e) { logToFile(`[setup] auto-open failed: ${e && e.message ? e.message : e}`); }
}

module.exports = { resolveSetupFile, startInstaller, openSetup, noteSetupFound, maybeAutoOpenSetup, setupExitNote };
