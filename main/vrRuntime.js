'use strict';
// VR runtime check (Dec 5 2026). Many PCVR "the game won't start in my headset" questions come down to the PC's active OpenXR runtime
// being something other than SteamVR (Meta Quest Link, Virtual Desktop's VDXR, Windows Mixed Reality, Pimax, or none at all). A PCVR
// game's page shows which runtime is active and, when it is not SteamVR, how to switch. Windows only; never throws.
//
// Which setting wins: the official Khronos OpenXR loader (OpenXR-SDK-Source, src/loader/manifest_file.cpp) uses, in order:
//   1. the XR_RUNTIME_JSON environment variable, when set (developers and some tools use it; it applies to programs started with it);
//   2. HKEY_LOCAL_MACHINE\SOFTWARE\Khronos\OpenXR\1 -> ActiveRuntime.
// The loader never reads the runtime from HKEY_CURRENT_USER (it only reads API layers there). Some runtime switchers still write an
// HKCU ActiveRuntime, so it is read too and reported as "also set", but it never decides the answer. We read the 64-bit registry view
// (/reg:64): PCVR games are 64-bit, and a 32-bit game would read WOW6432Node instead.
const { execFile } = require('child_process');
const path = require('path');

const KEY = 'SOFTWARE\\Khronos\\OpenXR\\1';
const STEAMVR = 'SteamVR';
const NONE = 'none found';
const CACHE_MS = 60 * 1000;

// The ActiveRuntime value out of `reg query ... /v ActiveRuntime` output ('' when absent). REG_EXPAND_SZ values get %VARS% expanded.
function parseRegOutput(out, env = process.env) {
  const line = String(out || '').split(/\r?\n/).find((l) => /^\s*ActiveRuntime\s+REG_/i.test(l));
  if (!line) return '';
  const m = /^\s*ActiveRuntime\s+(REG_\w+)\s+(.*)$/i.exec(line);
  if (!m) return '';
  let v = m[2].trim();
  if (/EXPAND/i.test(m[1])) v = v.replace(/%([^%]+)%/g, (all, name) => { const k = Object.keys(env || {}).find((x) => x.toLowerCase() === name.toLowerCase()); return k ? env[k] : all; });
  return v.replace(/^"(.*)"$/, '$1');
}

// A runtime's JSON path -> the name members know it by.
function runtimeName(jsonPath) {
  const p = String(jsonPath || '').trim();
  if (!p) return NONE;
  const s = p.toLowerCase();
  if (/steamxr|steamvr/.test(s)) return STEAMVR;
  if (/virtualdesktop|virtual desktop|vdxr/.test(s)) return 'Virtual Desktop (VDXR)';
  if (/oculus|(^|[\\/_ .-])meta([\\/_ .-]|$)/.test(s)) return 'Meta Quest Link (Oculus)';
  if (/mixedreality/.test(s)) return 'Windows Mixed Reality';
  if (/pimax/.test(s)) return 'Pimax';
  return path.win32.basename(p) || p;
}

// The answer from what was read: env (XR_RUNTIME_JSON), hklm and hkcu are JSON paths or ''.
// -> { name, path, source: 'env' | 'hklm' | '', steamvr, hkcu: { name, path } | null (only when HKCU names a different runtime) }
function decide({ env = '', hklm = '', hkcu = '' } = {}) {
  const source = env ? 'env' : hklm ? 'hklm' : '';
  const active = env || hklm || '';
  const name = runtimeName(active);
  const other = hkcu && runtimeName(hkcu) !== name ? { name: runtimeName(hkcu), path: hkcu } : null;
  return { name, path: active, source, steamvr: name === STEAMVR, hkcu: other };
}

function readKey(hive, run) {
  return new Promise((resolve) => {
    try {
      run('reg', ['query', hive + '\\' + KEY, '/v', 'ActiveRuntime', '/reg:64'], { timeout: 4000, windowsHide: true, shell: false }, (err, out) => resolve(err ? '' : parseRegOutput(out)));
    } catch (e) { resolve(''); }
  });
}

async function detect(platform = process.platform, deps = {}) {
  if (platform !== 'win32') return { ok: true, windows: false, ...decide({}) };
  const run = deps.execFile || execFile;
  const env = String((deps.env || process.env).XR_RUNTIME_JSON || '').trim();
  const [hklm, hkcu] = await Promise.all([readKey('HKLM', run), readKey('HKCU', run)]);
  return { ok: true, windows: true, ...decide({ env, hklm, hkcu }) };
}

let cache = null;   // { at, value }
async function check(force = false, deps = {}) {
  const now = (deps.now || Date.now)();
  if (!force && cache && now - cache.at < CACHE_MS) return cache.value;
  let value;
  try { value = await detect(deps.platform || process.platform, deps); } catch (e) { value = { ok: false, error: 'Could not read the VR runtime.' }; }
  cache = { at: now, value };
  return value;
}

function register() {
  const { ipcMain } = require('electron');
  // force = true for the page's "Check again" button (skips the 60-second cache).
  ipcMain.handle('vr-runtime', async (event, force) => {
    try { return await check(force === true); } catch (e) { return { ok: false, error: 'Could not read the VR runtime.' }; }
  });
}

module.exports = { register, check, detect, decide, runtimeName, parseRegOutput, STEAMVR, NONE, CACHE_MS, _resetCache: () => { cache = null; } };
