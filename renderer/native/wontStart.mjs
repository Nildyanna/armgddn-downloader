// "It won't start" on a My Games card (Dec 6 2026). In 14 days members asked Tulip most about crashes and games that do not launch: what
// crashfix.bat does, games that won't open, missing .exe files, install errors. A short list of checks for one game, each with a one-click
// action where the App can act, then "Ask Tulip" with the game, its version and what was tried filled in.
// Pure, so test/wontStart.test.js checks which checks a game gets and the support rules: never "run as administrator", never "re-download",
// never "turn off the antivirus" (an exclusion for the game's folder is fine).
import { downloadPlace } from './format.mjs';

export const WONT_START_TEXT = {
  title: 'Try these, one at a time:',
  crashfix: 'crashfix.bat turns this game\'s built-in Steam overlay off or on. The overlay is a common cause of crashes at start.',
  exeMissing: 'This game\'s program is missing: {names}. Antivirus programs often remove it. Add the game\'s folder as an exclusion in your antivirus, then restore the file from its quarantine.',
  exeMissingOther: 'Using another antivirus? Do the same in its quarantine and exclusions.',
  exeOk: 'The game\'s program is there.',
  exeUnknown: 'The App does not know which program starts this game yet. Set up Play to check it.',
  redists: 'Missing redistributables (Visual C++, DirectX and the like) stop many games from starting. Check my setup finds them and installs them.',
  vr: 'VR games start through the PC\'s active VR runtime. The App checks it here:',
  ask: 'Still not working?',
};

// A PCVR game, from where it was downloaded (the same rule as a download card).
export function isVrGame(g) {
  const w = downloadPlace({ remotePath: g && g.remotePath, resumeRemote: g && g.resumeRemote });
  return !!w && w.group === 'PCVR Games';
}

// "Hades II v1.0.2 -ARMGDDN" -> "v1.0.2", "Half-Life Alyx Build 9184204" -> "Build 9184204"; '' when the folder name carries no version.
export function gameVersion(name) {
  const m = /\s(v\d[\w.()\-]*|build\s*\d+)\s*(?:-ARMGDDN\b.*)?$/i.exec(String(name || '').trim());
  return m ? m[1] : '';
}

// The checks for one game, in the order shown: [{ key, state? }]. key: 'exe' | 'crashfix' | 'redists' | 'vr' | 'ask'.
// exe state: 'missing' (a program the App knows is gone: shown first, nothing else helps until it is back), 'ok', or 'unknown' (no
// shortcut or chosen program yet). crashfix, redists and the VR runtime are Windows only, like the rest of My Games' fixes.
export function wontStartChecks(g, { platform = '' } = {}) {
  if (!g) return [];
  const win = platform === 'win32';
  const missing = Array.isArray(g.missingExe) ? g.missingExe : [];
  const out = [];
  let exe = null;
  if (missing.length) exe = { key: 'exe', state: 'missing', names: [...new Set(missing.map((m) => String(m.name || m.label || '')).filter(Boolean))] };
  else if ((g.launchers || []).length) exe = { key: 'exe', state: 'ok' };
  else if (!g.gone) exe = { key: 'exe', state: 'unknown' };
  if (exe && exe.state === 'missing') out.push(exe);
  if (win && g.crashfix) out.push({ key: 'crashfix' });
  if (exe && exe.state !== 'missing') out.push(exe);
  if (win) out.push({ key: 'redists' });
  // no VR runtime step any more (George + DMP 2026-12-13: it told Virtual Desktop users to switch to SteamVR, bad advice and an overreach)
  out.push({ key: 'ask' });
  return out;
}

const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s);

// The question Ask Tulip opens with. done: what happened in the list:
//   { exe: 'missing' | 'ok', exeNames: [], excluded, quarantine, crashfix, setupCheck, vr: 'SteamVR' | other runtime name | 'none' }
// t: the App's translate function (English when left out). The member can still edit it before sending.
export function wontStartQuestion(g, done = {}, t = fill) {
  const title = String((g && g.title) || (g && g.name) || '').trim();
  const ver = gameVersion(g && g.name);
  const tried = [];
  if (done.exe === 'missing') tried.push(t('the App found the game\'s program missing ({names})', { names: (done.exeNames || []).join(', ') }));
  if (done.exe === 'ok') tried.push(t('the App found the game\'s program in place'));
  if (done.excluded) tried.push(t('I added the game\'s folder as an antivirus exclusion'));
  if (done.quarantine) tried.push(t('I opened the antivirus quarantine'));
  if (done.crashfix) tried.push(t('I ran crashfix.bat'));
  if (done.setupCheck) tried.push(t('I ran Check my setup'));
  if (done.vr === 'none') tried.push(t('the App found no active VR runtime'));
  else if (done.vr) tried.push(t('the VR runtime is {name}', { name: done.vr }));
  const head = ver && !title.toLowerCase().includes(ver.toLowerCase()) ? t('{game} ({version}) won\'t start.', { game: title, version: ver }) : t('{game} won\'t start.', { game: title });
  return tried.length ? head + ' ' + t('Already tried: {list}.', { list: tried.join('; ') }) : head;
}
