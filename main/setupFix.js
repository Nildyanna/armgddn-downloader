'use strict';
// One-click fixes for what "Check my setup" finds (George, 2026-11-29). Each fix is something the member could do by hand; the App only
// starts it. Anything that needs administrator rights goes through Windows' own UAC prompt, which the member approves or cancels.
//   exclude  - add the download folder to Windows Defender's exclusions (Add-MpPreference), the folder from Settings, never one sent in.
//   redists  - open an administrator PowerShell running the ARMGDDN redist pack installer (the same command the /redists note gives).
//   storage  - open Windows' Storage settings, to see what fills the drive.
//   temp     - point the member's own TEMP and TMP at C:\Temp (a user setting, no administrator rights), for a user name in another alphabet.
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const REDIST_COMMAND = 'irm https://wri-gui.top | iex';
const FIXES = ['exclude', 'redists', 'storage', 'temp'];
const TEMP_SCRIPT = "New-Item -ItemType Directory -Force -Path 'C:\\Temp' | Out-Null; " +
  "[Environment]::SetEnvironmentVariable('TEMP','C:\\Temp','User'); [Environment]::SetEnvironmentVariable('TMP','C:\\Temp','User')";

// PowerShell's -EncodedCommand takes UTF-16LE base64, so a folder name with quotes or spaces never needs escaping.
function encodeCommand(script) {
  return Buffer.from(String(script), 'utf16le').toString('base64');
}

function psQuote(s) {
  return "'" + String(s).replace(/'/g, "''") + "'";
}

// The arguments for a PowerShell that starts another PowerShell as administrator (UAC prompt) running `script`.
function elevatedArgs(script, { wait = true, keepOpen = false } = {}) {
  const inner = ['-NoProfile'].concat(keepOpen ? ['-NoExit'] : [], ['-EncodedCommand', encodeCommand(script)]);
  const list = inner.map((a) => "'" + a + "'").join(',');
  return ['-NoProfile', '-NonInteractive', '-Command', `Start-Process powershell -Verb RunAs ${wait ? '-Wait ' : ''}-ArgumentList ${list}`];
}

function excludeScript(dir) {
  return `Add-MpPreference -ExclusionPath ${psQuote(dir)}`;
}

function validFolder(dir) {
  if (typeof dir !== 'string' || !dir.trim() || !path.isAbsolute(dir)) return false;
  try { return fs.statSync(dir).isDirectory(); } catch (e) { return false; }
}

function runPs(args, timeoutMs) {
  return new Promise((resolve) => {
    let done = false;
    const fin = (v) => { if (!done) { done = true; resolve(v); } };
    try {
      const p = spawn('powershell.exe', args, { windowsHide: true, stdio: 'ignore' });
      const t = setTimeout(() => fin({ ok: true, waiting: true }), timeoutMs);
      p.on('error', () => { clearTimeout(t); fin({ ok: false }); });
      // Start-Process fails (exit 1) when the member presses No on the UAC prompt
      p.on('close', (code) => { clearTimeout(t); fin({ ok: code === 0, cancelled: code !== 0 }); });
    } catch (e) { fin({ ok: false }); }
  });
}

async function runFix(fix, { downloadPath, platform = process.platform, openExternal } = {}) {
  if (!FIXES.includes(fix)) return { ok: false, error: 'Unknown fix.' };
  if (platform !== 'win32') return { ok: false, error: 'This fix is for Windows only.' };
  if (fix === 'storage') {
    try { await openExternal('ms-settings:storagesense'); return { ok: true, message: 'Windows Storage settings are open: they show what fills each drive.' }; } catch (e) { return { ok: false, error: 'Could not open Storage settings.' }; }
  }
  if (fix === 'temp') {
    const r = await runPs(['-NoProfile', '-NonInteractive', '-EncodedCommand', encodeCommand(TEMP_SCRIPT)], 60000);
    if (!r.ok || r.waiting) return { ok: false, error: 'Could not change it. By hand: make a folder C:\\Temp, search Windows for "Edit environment variables for your account", and set TEMP and TMP to C:\\Temp.' };
    return { ok: true, message: 'Your temp folder is now C:\\Temp. Restart the PC before you run setup again.' };
  }
  if (fix === 'redists') {
    const r = await runPs(elevatedArgs(REDIST_COMMAND, { wait: false, keepOpen: true }), 60000);
    if (!r.ok) return { ok: false, error: r.cancelled ? 'Cancelled. Windows needs your OK to install the redists.' : 'Could not start the installer.' };
    return { ok: true, message: 'The redist installer is open in a PowerShell window. Follow its prompts; anything already installed is skipped. Then run Check again.' };
  }
  if (!validFolder(downloadPath)) return { ok: false, error: 'Choose a download folder in Settings first.' };
  const r = await runPs(elevatedArgs(excludeScript(downloadPath)), 120000);
  if (!r.ok) return { ok: false, error: r.cancelled ? 'Cancelled. Windows needs your OK to change Defender.' : 'Could not change Defender. Add the folder by hand: Windows Security > Virus & threat protection > Exclusions.' };
  return { ok: true, message: 'Your download folder is now excluded from Windows Defender.' };
}

// "It won't start" in My Games: one game's folder as a Defender exclusion. The folder comes from exclusionFolder in main/myGames.js, never
// from the page.
async function excludeFolder(dir, { platform = process.platform } = {}) {
  if (platform !== 'win32') return { ok: false, error: 'This fix is for Windows only.' };
  if (!validFolder(dir)) return { ok: false, error: 'The game\'s folder was not found.' };
  const r = await runPs(elevatedArgs(excludeScript(dir)), 120000);
  if (!r.ok) return { ok: false, error: r.cancelled ? 'Cancelled. Windows needs your OK to change Defender.' : 'Could not change Defender. Add the folder by hand: Windows Security > Virus & threat protection > Exclusions.' };
  return { ok: true };
}

module.exports = { excludeFolder, runFix,elevatedArgs, excludeScript, encodeCommand, psQuote, FIXES, REDIST_COMMAND, TEMP_SCRIPT };
