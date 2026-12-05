'use strict';
// VR runtime check (Dec 5 2026): main/vrRuntime.js reads the PC's active OpenXR runtime; renderer/native/qol.mjs decides what a PCVR page shows.
const test = require('node:test');
const assert = require('node:assert');
const vr = require('../main/vrRuntime');

const STEAM = 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\SteamVR\\steamxr_win64.json';
const OCULUS = 'C:\\Program Files\\Oculus\\Support\\oculus-runtime\\oculus_openxr_64.json';
const VDXR = 'C:\\Program Files\\Virtual Desktop Streamer\\OpenXR\\virtualdesktop-openxr.json';
const regOut = (v, type = 'REG_SZ') => `\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\Khronos\\OpenXR\\1\r\n    ActiveRuntime    ${type}    ${v}\r\n\r\n`;

test('reg query output: the ActiveRuntime value, spaces in the path kept', () => {
  assert.equal(vr.parseRegOutput(regOut(STEAM)), STEAM);
  assert.equal(vr.parseRegOutput(regOut('"' + OCULUS + '"')), OCULUS, 'quotes are taken off');
  assert.equal(vr.parseRegOutput('\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\Khronos\\OpenXR\\1\r\n'), '', 'key without the value');
  assert.equal(vr.parseRegOutput(''), '');
  assert.equal(vr.parseRegOutput(null), '');
  assert.equal(vr.parseRegOutput(regOut('%ProgramFiles%\\Pimax\\pimax-openxr.json', 'REG_EXPAND_SZ'), { PROGRAMFILES: 'C:\\Program Files' }), 'C:\\Program Files\\Pimax\\pimax-openxr.json', 'REG_EXPAND_SZ expands, any case');
  assert.equal(vr.parseRegOutput(regOut('%NOPE%\\x.json', 'REG_EXPAND_SZ'), {}), '%NOPE%\\x.json', 'an unknown variable is left as it is');
});

test('runtime names', () => {
  assert.equal(vr.runtimeName(STEAM), 'SteamVR');
  assert.equal(vr.runtimeName('D:\\SteamLibrary\\steamapps\\common\\SteamVR\\other.json'), 'SteamVR');
  assert.equal(vr.runtimeName(OCULUS), 'Meta Quest Link (Oculus)');
  assert.equal(vr.runtimeName('C:\\Program Files\\Meta\\Horizon\\openxr.json'), 'Meta Quest Link (Oculus)');
  assert.equal(vr.runtimeName('C:\\Games\\metadata\\runtime.json'), 'runtime.json', '"metadata" is not Meta');
  assert.equal(vr.runtimeName(VDXR), 'Virtual Desktop (VDXR)');
  assert.equal(vr.runtimeName('C:\\WINDOWS\\system32\\MixedRealityRuntime.json'), 'Windows Mixed Reality');
  assert.equal(vr.runtimeName('C:\\Program Files\\Pimax\\Runtime\\pimax-openxr.json'), 'Pimax');
  assert.equal(vr.runtimeName('C:\\Program Files\\Varjo\\varjo-openxr\\VarjoOpenXR.json'), 'VarjoOpenXR.json', 'anything else: the file name');
  assert.equal(vr.runtimeName(''), 'none found');
  assert.equal(vr.runtimeName(null), 'none found');
});

test('precedence: XR_RUNTIME_JSON, then HKLM; HKCU never decides', () => {
  const a = vr.decide({ hklm: STEAM, hkcu: OCULUS });
  assert.equal(a.name, 'SteamVR'); assert.equal(a.steamvr, true); assert.equal(a.source, 'hklm');
  assert.deepEqual(a.hkcu, { name: 'Meta Quest Link (Oculus)', path: OCULUS }, 'a different HKCU value is reported, not used');
  const b = vr.decide({ hklm: '', hkcu: STEAM });
  assert.equal(b.name, 'none found', 'HKCU alone is not an active runtime (the OpenXR loader only reads HKLM)');
  assert.equal(b.steamvr, false); assert.equal(b.source, '');
  const c = vr.decide({ env: VDXR, hklm: STEAM });
  assert.equal(c.name, 'Virtual Desktop (VDXR)'); assert.equal(c.source, 'env');
  assert.equal(vr.decide({ hklm: STEAM, hkcu: STEAM }).hkcu, null, 'the same runtime in HKCU is not mentioned');
  assert.equal(vr.decide().name, 'none found');
});

test('detect: Windows reads both hives with reg.exe (no shell, hidden, short timeout); other systems read nothing', async () => {
  const calls = [];
  const fake = (cmd, args, opts, cb) => { calls.push({ cmd, args, opts }); cb(null, args[1].startsWith('HKLM') ? regOut(OCULUS) : ''); };
  const r = await vr.detect('win32', { execFile: fake, env: {} });
  assert.equal(r.name, 'Meta Quest Link (Oculus)'); assert.equal(r.steamvr, false); assert.equal(r.windows, true);
  assert.equal(calls.length, 2);
  for (const c of calls) {
    assert.equal(c.cmd, 'reg'); assert.equal(c.opts.windowsHide, true); assert.equal(c.opts.shell, false); assert.ok(c.opts.timeout <= 5000);
    assert.deepEqual(c.args.slice(2), ['/v', 'ActiveRuntime', '/reg:64']);
  }
  assert.deepEqual(calls.map((c) => c.args[1]).sort(), ['HKCU\\SOFTWARE\\Khronos\\OpenXR\\1', 'HKLM\\SOFTWARE\\Khronos\\OpenXR\\1']);
  const missing = await vr.detect('win32', { execFile: (c, a, o, cb) => cb(new Error('ERROR: The system was unable to find the specified registry key or value.')), env: {} });
  assert.equal(missing.name, 'none found');
  const thrower = await vr.detect('win32', { execFile: () => { throw new Error('spawn failed'); }, env: {} });
  assert.equal(thrower.name, 'none found', 'a failure to start reg.exe never throws');
  let ran = false;
  const lin = await vr.detect('linux', { execFile: () => { ran = true; } });
  assert.equal(lin.windows, false); assert.equal(lin.name, 'none found'); assert.equal(ran, false);
});

test('the answer is kept for 60 seconds; Check again (force) reads it fresh', async () => {
  vr._resetCache();
  let n = 0, now = 1000;
  const deps = { platform: 'win32', env: {}, now: () => now, execFile: (c, a, o, cb) => { n++; cb(null, regOut(STEAM)); } };
  assert.equal((await vr.check(false, deps)).name, 'SteamVR');
  assert.equal(n, 2);
  now += 30 * 1000; await vr.check(false, deps); assert.equal(n, 2, 'cached');
  await vr.check(true, deps); assert.equal(n, 4, 'forced');
  now += vr.CACHE_MS + 1; await vr.check(false, deps); assert.equal(n, 6, 'expired');
  vr._resetCache();
});

test('page: only PCVR game pages on Windows; SteamVR is a line, anything else a warning, failures show nothing', async () => {
  const { showsVrRuntime, vrRuntimeState } = await import('../renderer/native/qol.mjs');
  assert.equal(showsVrRuntime('PCVR Games', 'win32'), true);
  assert.equal(showsVrRuntime('PC Games', 'win32'), false);
  assert.equal(showsVrRuntime('Testing', 'win32'), false);
  assert.equal(showsVrRuntime('PCVR Games', 'linux'), false);
  assert.deepEqual(vrRuntimeState(null), { kind: 'checking' });
  assert.deepEqual(vrRuntimeState({ ok: false }), { kind: 'hide' });
  assert.deepEqual(vrRuntimeState({ ok: true, windows: false, name: 'none found' }), { kind: 'hide' });
  assert.deepEqual(vrRuntimeState({ ok: true, windows: true, name: 'SteamVR', steamvr: true }), { kind: 'ok', name: 'SteamVR' });
  assert.deepEqual(vrRuntimeState({ ok: true, windows: true, name: 'Pimax', steamvr: false, source: 'hklm' }), { kind: 'warn', name: 'Pimax', none: false, fromEnv: false });
  assert.equal(vrRuntimeState({ ok: true, windows: true, name: 'none found', steamvr: false, source: '' }).none, true);
  assert.equal(vrRuntimeState({ ok: true, windows: true, name: 'Virtual Desktop (VDXR)', steamvr: false, source: 'env' }).fromEnv, true);
});

test('wired up: main.js registers the channel and the native preload exposes it', () => {
  const fs = require('fs'); const path = require('path');
  const root = path.join(__dirname, '..');
  assert.match(fs.readFileSync(path.join(root, 'main.js'), 'utf8'), /require\('\.\/main\/vrRuntime'\)\.register\(\)/);
  assert.match(fs.readFileSync(path.join(root, 'preload-native.js'), 'utf8'), /vrRuntime: call\('vr-runtime'\)/);
  assert.match(fs.readFileSync(path.join(root, 'main', 'vrRuntime.js'), 'utf8'), /ipcMain\.handle\('vr-runtime'/);
});
