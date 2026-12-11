'use strict';
// My Games (George, 2026-11-29): the games this PC downloaded, from the download history, with what the member does with them afterwards:
// Play (the game's .exe, chosen once), Run setup, README, crashfix.bat, Open folder, Remove the files (to the Recycle Bin), and whether the
// library has a newer build. Every path comes from the history or the member's own file choice, never from the page.
const fs = require('fs');
const path = require('path');

const README_RE = /^(read ?me|readme[\w .-]*|instructions?|how to install[\w .-]*)\.(txt|nfo|md|rtf|pdf|html?)$/i;
const MAX_SCAN = 400;          // entries looked at per folder level

function safeList(dir) {
  try { return fs.readdirSync(dir, { withFileTypes: true }).slice(0, MAX_SCAN); } catch (e) { return []; }
}

// A file the game folder (or one level below it) holds, matching `test`: the shallowest first.
function findIn(folder, test) {
  if (!folder) return '';
  const top = safeList(folder);
  const hit = top.find((d) => d.isFile() && test(d.name));
  if (hit) return path.join(folder, hit.name);
  for (const d of top.filter((x) => x.isDirectory()).slice(0, 40)) {
    const sub = safeList(path.join(folder, d.name)).find((x) => x.isFile() && test(x.name));
    if (sub) return path.join(folder, d.name, sub.name);
  }
  return '';
}

function exists(p) { try { return !!p && fs.existsSync(p); } catch (e) { return false; } }

function folderSize(dir, budget = { n: 20000 }) {
  let total = 0;
  for (const d of safeList(dir)) {
    if (--budget.n < 0) return total;
    const p = path.join(dir, d.name);
    try {
      if (d.isSymbolicLink()) continue;
      if (d.isDirectory()) total += folderSize(p, budget);
      else if (d.isFile()) total += fs.statSync(p).size;
    } catch (e) { /* skip */ }
  }
  return total;
}

// Play from the setup's own shortcuts (George, Nov 29 2026): the Desktop and Start Menu shortcuts for a game, the Virtual Desktop one first.
// A shortcut belongs to the game when its name is the game's title (setups name them after the game, often with "VD", "VR" or "OpenXR"
// added) or when it starts a program inside the game's folder; uninstall shortcuts never count.
const MODE_WORDS = new Set(['vd', 'vdxr', 'virtual', 'desktop', 'openxr', 'steamvr', 'oculus', 'vr', 'pcvr', 'flat', 'mode', 'launch', 'launcher',
  'play', 'start', 'version', 'edition', 'the', 'shortcut', 'x64', 'x86', 'dx11', 'dx12', 'vulkan']);
const VD_RE = /(^|[^a-z])(vd|vdxr|virtual ?desktop)([^a-z]|$)/i;

function titleWords(name) {
  return String(name || '').replace(/\s*-ARMGDDN\b.*$/i, '').replace(/\s+v\d[\w.()\-]*\s*$/i, '').replace(/\.lnk$/i, '')
    .replace(/[\u2122\u00ae\u00a9]/g, '').toLowerCase().replace(/&/g, ' and ').split(/[^a-z0-9]+/).filter(Boolean);
}
function coreWords(name) { return titleWords(name).filter((w) => !MODE_WORDS.has(w)); }

function inside(file, dir) {
  if (!file || !dir) return false;
  const rel = path.relative(path.resolve(dir), path.resolve(file));
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}

// Pure: which of the scanned shortcuts start this game. shortcuts: [{ path, name, target, args, place }].
function matchShortcuts(game, shortcuts, installed) { return matchShortcutsRaw(game, shortcuts, installed).map(({ target, args, ...l }) => l); }
function matchShortcutsRaw(game, shortcuts, installed = []) {
  const otherNames = new Set((installed || []).map((p) => coreWords(p && (p.name || p.displayName)).join(' ')).filter(Boolean));
  const title = coreWords(game && game.name).join(' ');
  const folder = game && game.folder;
  const exeDir = game && game.exe ? path.dirname(game.exe) : '';
  const named = (s) => {
    const core = coreWords(s.name).join(' ');
    if (!title || core.length < 3) return false;
    return core === title || (title.startsWith(core + ' ') && core.length >= 6) || (core.startsWith(title + ' ') && title.length >= 6);
  };
  const ok = (shortcuts || []).filter((s) => s && s.path && !/uninst|unins\d*\.exe/i.test(String(s.name) + ' ' + String(s.target || '')));
  // A shortcut found only because it starts something inside the game's download folder does not count when it is named after another
  // installed program: a member who installed Geometry Dash under the folder Contraband Police was downloaded to got Geometry Dash from
  // Contraband's Play (Nov 30 2026). otherNames: core titles of the programs Windows lists as installed.
  const otherGame = (s) => { const c = coreWords(s.name).join(' '); return c.length >= 3 && c !== title && otherNames.has(c); };
  const hits = ok.filter((s) => named(s) || (exeDir && inside(s.target, exeDir)) || (inside(s.target, folder) && !otherGame(s)));
  // Its other shortcuts (a "VD" one named differently) start a program in the same install folder as one that matched by name.
  const dirs = new Set(hits.map((s) => s.target && path.dirname(path.resolve(s.target))).filter(Boolean));
  for (const s of ok) if (!hits.includes(s) && s.target && dirs.has(path.dirname(path.resolve(s.target)))) hits.push(s);
  const seen = new Set();
  return hits.filter((s) => { const k = String(s.target || s.path).toLowerCase() + '|' + String(s.args || '').toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .map((s) => ({ path: s.path, target: s.target || '', args: String(s.args || ''), label: path.basename(s.path).replace(/\.lnk$/i, ''), place: s.place || '',
      vd: VD_RE.test(s.name) || VD_RE.test(String(s.args || '')) || VD_RE.test(path.basename(String(s.target || ''))) }))
    .sort((a, b) => (b.vd - a.vd) || a.label.localeCompare(b.label));
}

// The places Windows keeps a member's shortcuts: both Desktops (OneDrive's too) and both Start Menus.
function shortcutDirs(env, desktop) {
  const e = env || {};
  const j = (...p) => (p.every(Boolean) ? path.join(...p) : '');
  return [
    [desktop || j(e.USERPROFILE, 'Desktop'), 'Desktop', 0], [j(e.OneDrive, 'Desktop'), 'Desktop', 0], [j(e.PUBLIC, 'Desktop'), 'Desktop', 0],
    [j(e.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs'), 'Start Menu', 2],
    [j(e.ProgramData, 'Microsoft', 'Windows', 'Start Menu', 'Programs'), 'Start Menu', 2],
  ].filter(([d]) => d);
}

// Every .lnk in those places, read with readLink(path) -> { target, args } (Electron's shell.readShortcutLink on Windows).
function scanShortcuts(dirs, readLink) {
  const out = [];
  const seen = new Set();
  const walk = (dir, place, depth) => {
    const key = path.resolve(dir).toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    for (const d of safeList(dir)) {
      const p = path.join(dir, d.name);
      if (d.isDirectory() && depth > 0) walk(p, place, depth - 1);
      else if (d.isFile() && /\.lnk$/i.test(d.name)) {
        let target = '', args = '';
        try { const l = readLink(p) || {}; target = String(l.target || ''); args = String(l.args || ''); } catch (e) { /* unreadable shortcut */ }
        out.push({ path: p, name: d.name.replace(/\.lnk$/i, ''), target, args, place });
      }
      if (out.length > 2000) return;
    }
  };
  for (const [d, place, depth] of dirs || []) walk(d, place, depth);
  return out;
}

// Uninstall (George, Nov 29 2026): the game's entry in Windows' list of installed programs, matched by its name like the shortcuts above,
// or by an install folder one of its shortcuts points into. entries: [{ name, cmd, location }] from the Uninstall registry keys.
function matchUninstaller(game, entries) {
  const title = coreWords(game && game.name).join(' ');
  if (!title) return null;
  const dirs = (game.launchers || []).map((l) => l.target).filter(Boolean);
  const ok = (entries || []).filter((e) => e && e.name && e.cmd && parseUninstall(e.cmd));
  const core = (e) => coreWords(e.name).join(' ');
  const hit = ok.find((e) => core(e) === title)
    || ok.find((e) => e.location && dirs.some((t) => inside(t, e.location)))
    || ok.find((e) => { const c = core(e); return c.length >= 6 && title.length >= 6 && (c.startsWith(title + ' ') || title.startsWith(c + ' ')); });
  if (!hit) return null;
  const out = { name: String(hit.name), cmd: String(hit.cmd), sizeKb: Math.max(0, Number(hit.size) || 0), location: String(hit.location || '') };
  if (hit.reg) out.reg = String(hit.reg);              // the entry's registry key (PSPath), for Move (moveGame.js)
  return out;
}

// An UninstallString as Windows stores it -> { exe, args }: '"C:\G\unins000.exe" /x', 'C:\G\uninstall.exe', 'MsiExec.exe /X{GUID}'.
function parseUninstall(cmd) {
  const s = String(cmd || '').trim();
  let m = /^"([^"]+\.exe)"\s*(.*)$/i.exec(s) || /^(\S[^"]*?\.exe)(?:\s+(.*))?$/i.exec(s);
  if (!m) return null;
  return { exe: m[1], args: (m[2] || '').trim() };
}

// Runs an uninstaller and watches it for a few seconds: { ok } once it is still running then, or closed without an error (many copy
// themselves to the temp folder and close the first copy); { ok: false } when it cannot start or closes with an error at once.
function startUninstaller(u, { spawnFn, openPath, settleMs = 4000 } = {}) {
  const { spawn } = require('child_process');
  const run = spawnFn || spawn;
  const args = u.args ? (u.args.match(/"[^"]*"|\S+/g) || []).map((a) => a.replace(/^"|"$/g, '')) : [];
  const cwd = /[\\/]/.test(u.exe) ? (u.exe.includes('\\') ? path.win32 : path).dirname(u.exe) : undefined;
  return new Promise((resolve) => {
    let done = false;
    const finish = (r) => { if (!done) { done = true; resolve(r); } };
    let child;
    try { child = run(u.exe, args, { cwd, detached: true, stdio: 'ignore', shell: false, windowsHide: false }); } catch (e) { return fallback(e); }
    child.once('error', (e) => fallback(e));
    child.once('spawn', () => {
      const t = setTimeout(() => { try { child.unref(); } catch (e) { /* */ } finish({ ok: true, how: 'running' }); }, settleMs);
      child.once('exit', (code) => { clearTimeout(t); finish(code === 0 ? { ok: true, how: 'handed on' } : { ok: false, why: 'closed with code ' + code }); });
    });
    function fallback(e) {
      if (done) return;
      const op = openPath || ((f) => require('electron').shell.openPath(f));
      if (args.length) return finish({ ok: false, why: (e && (e.code || e.message)) || 'could not start' });
      Promise.resolve(op(u.exe)).then((err) => finish(err ? { ok: false, why: err } : { ok: true, how: 'opened' })).catch((e2) => finish({ ok: false, why: e2.message }));
    }
  });
}

// The Uninstall button, start to finish (Nov 29 2026, 7.3.2 shipped with this step missing: "u is not defined").
async function uninstallGame(g, { log = () => {}, start = startUninstaller, fileExists = exists } = {}) {
  const u = parseUninstall(g && g.uninstallCmd);
  if (!u) return { ok: false, error: 'Windows does not list this game as installed.' };
  if (!/^msiexec(\.exe)?$/i.test(u.exe) && !fileExists(u.exe)) return { ok: false, error: 'Its uninstaller is gone. Remove it in Windows Settings > Apps.' };
  const r = await start(u);
  if (!r.ok) {
    log(`[my-games] uninstaller failed for ${g.uninstallName}: ${r.why}`);
    return { ok: false, error: 'The uninstaller did not start. Remove the game in Windows Settings > Apps instead.' };
  }
  log(`[my-games] uninstaller started (${r.how}): ${g.uninstallName}`);
  return { ok: true };
}

// Free up space (George, Dec 4 2026): the download's archives (.7z parts and the like) still on disk after the game was installed. They are
// at the top of the download folder; with an Extract folder set, the game's folder there is not where they are, so the download folder
// of the same name is looked at too. Only the top level: nothing inside the game's own folders is touched.
const ARCHIVE_RE = /\.(7z|7z\.\d{3}|zip|zip\.\d{3}|rar|r\d{2}|\d{3})$/i;
function archiveDirs(h, downloadPath) {
  const dirs = [h && h.downloadDir, h && h.folder];
  if (h && h.folder && downloadPath) dirs.push(path.join(downloadPath, path.basename(String(h.folder))));
  const seen = new Set();
  return dirs.filter((d) => { if (!d) return false; const k = path.resolve(String(d)).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return exists(d); });
}
function findArchives(h, downloadPath) {
  const files = [];
  for (const dir of archiveDirs(h, downloadPath)) {
    for (const e of safeList(dir)) {
      const n = e.name;
      if (!e.isFile() || !ARCHIVE_RE.test(n)) continue;
      const p = path.join(dir, n);
      try { const st = fs.statSync(p); if (st.isFile()) files.push({ path: p, size: st.size }); } catch (e) { }
    }
  }
  return files;
}

// "It won't start" (Dec 6 2026): the game's programs that are gone, most often removed by the member's antivirus. Only what the App found
// itself: the targets of this game's shortcuts and the program the member chose for Play. A shortcut whose target is not a program path (a
// steam:// link, an unreadable shortcut) is not judged. Returns [{ label, name, target }], one per missing file (target stays in main).
function missingPrograms(raw, chosen, fileExists = exists) {
  const out = [];
  const seen = new Set();
  const add = (file, label) => {
    const k = String(file).toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    const name = path.win32.basename(String(file));
    out.push({ label: String(label || name), name, target: String(file) });
  };
  for (const l of raw || []) {
    const t = String((l && l.target) || '');
    if (!t || !(path.isAbsolute(t) || path.win32.isAbsolute(t)) || !/\.(exe|bat|cmd)$/i.test(t)) continue;
    if (!fileExists(t)) add(t, l.label);
  }
  if (chosen && !fileExists(chosen)) add(chosen, '');
  return out;
}

// The folder to add as an antivirus exclusion for a game whose program is gone: the installed game's folder (Windows' install location or
// the App's game folder) when every missing program was inside it, else the missing program's own folder. Never a drive, never Windows or
// a folder that holds the member's own folders (Program Files itself, the user folder, Desktop, Documents, Downloads, AppData). Windows
// paths only. isDir checks the disk in the App and is a stub in the tests. Returns '' when there is no safe folder.
function exclusionFolder({ targets = [], location = '', folder = '' } = {}, env = {}, isDir = (d) => { try { return fs.statSync(d).isDirectory(); } catch (e) { return false; } }) {
  const w = path.win32;
  const norm = (d) => (d ? w.resolve(String(d)).replace(/[\\/]+$/, '').toLowerCase() : '');
  const under = (child, parent) => { const r = w.relative(parent, child); return !!r && !r.startsWith('..') && !w.isAbsolute(r); };
  const home = env.USERPROFILE || '';
  const od = env.OneDrive || '';
  const guarded = [env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramW6432, env.ProgramData, env.APPDATA, env.LOCALAPPDATA, env.PUBLIC,
    home, home && w.join(home, 'Desktop'), home && w.join(home, 'Documents'), home && w.join(home, 'Downloads'),
    od, od && w.join(od, 'Desktop'), od && w.join(od, 'Documents')].filter(Boolean).map(norm);
  const windir = norm(env.SystemRoot || env.WINDIR || 'C:\\Windows');
  const safe = (d) => {
    if (!d || !w.isAbsolute(String(d))) return false;
    const n = norm(d);
    const full = w.resolve(String(d));
    if (!n || !w.relative(w.parse(full).root, full)) return false;            // a whole drive
    if (n === windir || under(n, windir)) return false;
    if (guarded.some((g) => g === n || under(g, n))) return false;            // Program Files itself, C:\Users, the user folder...
    return isDir(d);
  };
  const dirs = (targets || []).filter(Boolean).map((t) => w.dirname(String(t)));
  if (!dirs.length) return '';
  for (const base of [location, folder]) {
    if (base && dirs.every((d) => norm(d) === norm(base) || under(norm(d), norm(base))) && safe(base)) return w.resolve(String(base));
  }
  const own = dirs.find((d) => safe(d));
  return own ? w.resolve(own) : '';
}

// The latest completed download of each game (history is newest first), as the page shows it.
function listGames(history, exeChoices = {}, { withSize = false, shortcuts = [], installed = [], played = {}, downloadPath = '', backupRoot = '', appData } = {}) {
  const seen = new Set();
  const out = [];
  for (const h of Array.isArray(history) ? history : []) {
    if (!h || h.status !== 'completed' || !h.name) continue;
    const key = String(h.itemKey || h.name);
    if (seen.has(key)) continue;
    seen.add(key);
    const folder = h.folder && exists(h.folder) ? h.folder : '';
    const exe = exeChoices[key] && exists(exeChoices[key]) ? exeChoices[key] : '';
    const crashBase = exe ? path.dirname(exe) : folder;
    out.push({
      key, name: String(h.name), remotePath: h.remotePath || '', finished: h.endTime || h.startTime || 0, totalSize: h.totalSize || 0,
      folder, gone: !folder,
      exe, exeName: exe ? path.basename(exe) : '',
      setup: !!(h.setupRel && h.setupBase),
      readme: folder ? findIn(folder, (n) => README_RE.test(n)) : '',
      crashfix: (crashBase ? findIn(crashBase, (n) => /^crashfix\.bat$/i.test(n)) : '') || (folder && folder !== crashBase ? findIn(folder, (n) => /^crashfix\.bat$/i.test(n)) : ''),
      size: withSize && folder ? folderSize(folder) : null,
      lastPlayed: Number(played[key]) || 0,                    // the last time Play was pressed in the App (Dec 4 2026)
    });
    const g = out[out.length - 1];
    g.launchers = matchShortcuts(g, shortcuts, installed);
    if (g.exe) g.launchers.push({ path: g.exe, label: g.exeName, place: 'chosen', vd: false });
    const raw = matchShortcutsRaw(g, shortcuts, installed);
    const un = matchUninstaller({ name: g.name, launchers: raw }, installed);
    const gone = missingPrograms(raw, exeChoices[key]);       // "It won't start": the game's programs that are gone
    g.missingExe = gone.map(({ label, name }) => ({ label, name }));
    Object.defineProperty(g, 'missingTargets', { value: gone.map((m) => m.target), enumerable: false });   // full paths stay in main
    g.uninstallName = un ? un.name : '';
    // Still installed: Windows lists it, or one of its shortcuts starts a program that is still there (a shortcut left behind by an
    // uninstaller does not count; one without a file target, such as a steam:// link, does).
    g.installed = !!un || raw.some((s) => !s.target || exists(s.target)) || !!g.exe;
    g.installedSize = un && un.sizeKb ? un.sizeKb * 1024 : 0;  // what Windows says the installed game takes (its EstimatedSize)
    if (withSize) { const a = findArchives(h, downloadPath); g.archives = { count: a.length, bytes: a.reduce((n, f) => n + f.size, 0) }; }
    // Offered only for a game Windows lists as installed and that was started from the App at least once (the advice is to keep the
    // archives until the game works).
    g.canFree = !!(g.uninstallName && g.lastPlayed && g.archives && g.archives.bytes > 0);
    if (withSize && backupRoot) {                               // Back up saves (saveBackup.js): only where the emulator's save folder is found
      const sb = require('./saveBackup');
      const dirs = sb.saveDirs(sb.findAppId([un && un.location, folder].filter(Boolean)), appData === undefined ? {} : { appData });
      const backups = sb.backupsOf(backupRoot, g.name);
      g.saves = { found: dirs.length > 0, backups: backups.length, last: backups.length ? backups[0].at : 0, canRestore: backups.some((b) => b.label !== 'before restore') };
      Object.defineProperty(g, 'saveDirs', { value: dirs, enumerable: false });
    }
    Object.defineProperty(g, 'uninstallCmd', { value: un ? un.cmd : '', enumerable: false });   // stays in the main process
    Object.defineProperty(g, 'location', { value: un ? un.location : '', enumerable: false });
    // Move (Dec 11 2026, moveGame.js): only a game Inno Setup installed (an "_is1" entry) with an install folder Windows names.
    const regKey = un ? require('./moveGame').regKeyOf(un.reg) : '';
    Object.defineProperty(g, 'regKey', { value: regKey, enumerable: false });
    g.canMove = !!(regKey && un.location);
  }
  return out;
}

// Removing a game's files is only allowed for a folder inside the member's own download or extract folder.
function removable(folder, roots) {
  if (!folder) return false;
  const f = path.resolve(folder);
  return (roots || []).filter(Boolean).some((r) => {
    const rel = path.relative(path.resolve(r), f);
    return rel && !rel.startsWith('..') && !path.isAbsolute(rel);
  });
}

// "Find it" (George, Dec 2 2026): a game the member moved to another folder or drive. picked is the folder they chose; when it is the
// parent (the new drive or games folder) and holds a folder with the game's old folder name, that one is used. The setup and the
// chosen program are carried over when they were inside the old folder. Returns { ok, folder, setupBase, exe } or { ok: false, error }.
function relocate(h, picked, chosenExe) {
  if (!h || !picked) return { ok: false, error: 'No folder was chosen.' };
  let folder = path.resolve(String(picked));
  const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch (e) { return false; } };
  if (!isDir(folder)) return { ok: false, error: 'That folder does not exist.' };
  const old = h.folder ? path.resolve(String(h.folder)) : '';
  const oldName = old ? path.basename(old) : '';
  if (oldName && path.basename(folder).toLowerCase() !== oldName.toLowerCase() && isDir(path.join(folder, oldName))) folder = path.join(folder, oldName);
  let entries = [];
  try { entries = fs.readdirSync(folder); } catch (e) { entries = []; }
  if (!entries.length) return { ok: false, error: 'That folder is empty. Choose the folder the game is in now.' };
  const moveInside = (p) => {
    if (!p || !old) return '';
    const rel = path.relative(old, path.resolve(String(p)));
    if (rel.startsWith('..') || path.isAbsolute(rel)) return '';
    return rel ? path.join(folder, rel) : folder;
  };
  const setupBase = moveInside(h.setupBase);
  const exe = moveInside(chosenExe);
  return { ok: true, folder, setupBase: setupBase && isDir(setupBase) ? setupBase : '', exe: exe && exists(exe) ? exe : '' };
}

function choicesPath(userData) { return path.join(userData, 'my-games.json'); }
function loadState(userData) {
  try { const d = JSON.parse(fs.readFileSync(choicesPath(userData), 'utf8')); return d && typeof d === 'object' ? d : {}; } catch (e) { return {}; }
}
function loadChoices(userData) { const d = loadState(userData); return d.exe && typeof d.exe === 'object' ? d.exe : {}; }
function loadPlayed(userData) { const d = loadState(userData); return d.played && typeof d.played === 'object' ? d.played : {}; }
// Remove from list (George, Dec 11 2026): games whose files are gone and that are not installed can be taken off My Games.
function loadHidden(userData) { const d = loadState(userData); return d.hidden && typeof d.hidden === 'object' ? d.hidden : {}; }
function hideGame(userData, key, now = Date.now()) { saveState(userData, { hidden: { ...loadHidden(userData), [String(key)]: now } }); }
// A hidden game comes back by itself if its folder is found again or it is installed again (gone and not installed only).
function canHide(g) { return !!g && g.gone && !g.uninstallName && !(g.installed !== undefined ? g.installed : (g.launchers || []).length); }
function withoutHidden(games, hidden) { return (games || []).filter((g) => !(hidden && hidden[g.key] && canHide(g))); }
function saveState(userData, patch) {
  const p = choicesPath(userData);
  fs.writeFileSync(p + '.tmp', JSON.stringify({ ...loadState(userData), ...patch }, null, 1));
  fs.renameSync(p + '.tmp', p);
}
function saveChoices(userData, exe) { saveState(userData, { exe }); }
// Download folders Move took out of the download folder (moveGame.js): Remove files and Free up space still treat them as the member's.
function loadMovedDirs(userData) { const d = loadState(userData); return Array.isArray(d.movedDirs) ? d.movedDirs.filter((x) => typeof x === 'string' && x) : []; }
function addMovedDirs(userData, dirs) { if (dirs && dirs.length) saveState(userData, { movedDirs: [...loadMovedDirs(userData), ...dirs].slice(-200) }); }
const sameDir = (a, b) => !!a && !!b && path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();
// Play pressed: remember when, per game (only what the App started itself; a game started from its own shortcut is not seen).
function notePlayed(userData, key, now = Date.now()) { saveState(userData, { played: { ...loadPlayed(userData), [String(key)]: now } }); }

function register() {
  const { ipcMain, app, shell, dialog } = require('electron');
  const ctx = require('./context');
  const { logToFile } = require('./log');
  const { getDialogParentWindow, withDialogFocus } = require('./dialogs');
  const { openSetup, startInstaller } = require('./setupLaunch');
  const { openFolderDefault } = require('./openFolder');
  const ud = () => app.getPath('userData');
  let scCache = { at: 0, list: [] };
  const shortcuts = () => {
    if (process.platform !== 'win32') return [];
    if (Date.now() - scCache.at < 30000) return scCache.list;
    let desktop = '';
    try { desktop = app.getPath('desktop'); } catch (e) { /* default */ }
    scCache = { at: Date.now(), list: scanShortcuts(shortcutDirs(process.env, desktop), (p) => { const l = shell.readShortcutLink(p); return { target: l.target, args: l.args }; }) };
    return scCache.list;
  };
  // Windows' list of installed programs, read once a minute at most (one PowerShell call, about a second).
  let instCache = { at: 0, list: [] };
  const installed = async (fresh) => {
    if (process.platform !== 'win32') return [];
    if (!fresh && Date.now() - instCache.at < 60000) return instCache.list;
    const { encodeCommand } = require('./setupFix');
    const script = "$p='HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'; " +
      "@(Get-ItemProperty $p -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -and $_.UninstallString } | ForEach-Object { [pscustomobject]@{ name = [string]$_.DisplayName; cmd = [string]$_.UninstallString; location = [string]$_.InstallLocation; size = [int64]$_.EstimatedSize; reg = [string]$_.PSPath } }) | ConvertTo-Json -Compress";
    const out = await new Promise((resolve) => {
      require('child_process').execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodeCommand(script)],
        { windowsHide: true, timeout: 20000, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => resolve(err ? '' : String(stdout || '')));
    });
    let list = [];
    try { const j = JSON.parse(out.trim() || '[]'); list = Array.isArray(j) ? j : [j]; } catch (e) { list = []; }
    instCache = { at: Date.now(), list };
    return list;
  };
  const backupRoot = () => { try { return path.join(app.getPath('documents'), 'ARMGDDN Save Backups'); } catch (e) { return ''; } };
  const allGames = async (opts = {}) => listGames(ctx.downloadHistory, loadChoices(ud()), { ...opts, shortcuts: shortcuts(), installed: await installed(opts.fresh), played: loadPlayed(ud()), downloadPath: ctx.settings.downloadPath, backupRoot: process.platform === 'win32' ? backupRoot() : '' });
  const games = async (opts = {}) => withoutHidden(await allGames(opts), loadHidden(ud()));
  const find = async (key) => (await games()).find((g) => g.key === key);
  const saveDirsOf = (g) => { const sb = require('./saveBackup'); return sb.saveDirs(sb.findAppId([g.location, g.folder].filter(Boolean))); };
  const historyEntry = (key) => (ctx.downloadHistory || []).find((h) => h && h.status === 'completed' && String(h.itemKey || h.name) === key);

  ipcMain.handle('my-games-list', async (event, opts) => {
    try {
      if (opts && opts.sizes) scCache.at = 0;   // a fresh look when the page opens (a setup that just finished made new shortcuts)
      return { ok: true, games: await games({ withSize: !!(opts && opts.sizes), fresh: !!(opts && (opts.sizes || opts.fresh)) }), platform: process.platform };
    } catch (e) {
      logToFile(`[my-games] list failed: ${e.message}`);
      return { ok: false, games: [] };
    }
  });

  ipcMain.handle('my-games-find', async () => {
    try {
      const found = findGameFolders([ctx.settings.downloadPath, ctx.settings.extractFolder], ctx.downloadHistory);
      if (found.length) {
        ctx.downloadHistory.push(...found);                    // at the end: they are older than anything the App downloaded since
        require('./history').saveHistory();
      }
      logToFile(`[my-games] find my games: ${found.length} added`);
      return { ok: true, added: found.length, names: found.map((f) => f.name).slice(0, 50) };
    } catch (e) {
      logToFile(`[my-games] find my games failed: ${e.message}`);
      return { ok: false, error: 'Could not look through your folders.' };
    }
  });

  // The Finished list knows a download by its id: the game's My Games key and whether Windows lists it as installed.
  ipcMain.handle('my-games-for-download', async (event, id) => {
    const h = (ctx.downloadHistory || []).find((x) => x && x.status === 'completed' && x.id === id);
    if (!h || process.platform !== 'win32') return { ok: false };
    const g = await find(String(h.itemKey || h.name));
    return g ? { ok: true, key: g.key, uninstallName: g.uninstallName } : { ok: false };
  });

  ipcMain.handle('my-games-choose-exe', async (event, key) => {
    const g = await find(String(key || ''));
    if (!g) return { ok: false, error: 'That game is not in your history any more.' };
    const r = await withDialogFocus(() => dialog.showOpenDialog(getDialogParentWindow(), {
      title: 'Choose the game\'s program', defaultPath: g.folder || ctx.settings.downloadPath,
      properties: ['openFile'], filters: process.platform === 'win32' ? [{ name: 'Programs', extensions: ['exe', 'bat', 'lnk'] }] : [],
    }));
    if (!r || r.canceled || !r.filePaths || !r.filePaths[0]) return { ok: false, cancelled: true };
    const exe = loadChoices(ud());
    exe[g.key] = r.filePaths[0];
    saveChoices(ud(), exe);
    return { ok: true, exeName: path.basename(r.filePaths[0]) };
  });

  // Move a game to another drive (George, Dec 11 2026; main/moveGame.js). Windows only. Prep: can it move now, how big is it, and may its
  // download folder go along. Move: the folder picker, the space check, then runMove. One move at a time; progress goes to the page that asked.
  const mv = require('./moveGame');
  let moving = null;
  const titleOf = (g) => String(g.name || '').replace(/\s*-ARMGDDN\b.*$/i, '').replace(/\s+v\d[\w.()\-]*\s*$/i, '').trim() || String(g.name || '');
  const moveRoots = () => [ctx.settings.downloadPath, ctx.settings.extractFolder].filter(Boolean);
  const moveBase = async (key) => {
    if (process.platform !== 'win32') return { error: 'Moving games is for Windows only.' };
    const g = await find(String(key || ''));
    if (!g) return { error: 'That game is not in your history any more.' };
    if (!g.canMove || !g.location) return { error: 'Windows does not list where this game is installed, so the ARMGDDN App cannot move it.' };
    const location = path.resolve(String(g.location));
    try { if (!fs.statSync(location).isDirectory()) throw new Error('not a folder'); } catch (e) { return { error: 'The game\'s install folder is missing.' }; }
    if (!mv.movableFolder(location, process.env)) return { error: 'The ARMGDDN App does not move this folder: {folder}', vars: { folder: location } };
    if (moving) return { error: 'Another game is being moved. Wait until it has finished.' };
    return { g, location, h: historyEntry(g.key) };
  };
  const moveBlocked = async (b, tree) => {
    const { g, location, h } = b;
    const folders = [location, h && h.folder].filter(Boolean);
    let running = [], inno = false;
    const r = await mv.runPowerShell(mv.runningScript(folders, mv.gameExeNames(tree)), { timeoutMs: 30000 });
    try { const j = JSON.parse(String(r.out || '').trim() || '{}'); running = Array.isArray(j.running) ? j.running : (j.running ? [j.running] : []); inno = !!j.inno; } catch (e) { /* unknown: not blocked by it */ }
    if (running.length) logToFile(`[move] ${g.name}: running from its folder: ${running.slice(0, 5).join(', ')}`);
    let playing = '';
    try { playing = require('./whilePlaying').state.game; } catch (e) { }
    return mv.blocker({ game: { ...g, title: titleOf(g) }, folders, downloads: [...((ctx.activeDownloads && ctx.activeDownloads.values()) || [])], running, installerRunning: inno, playing });
  };
  const offers = (b) => mv.archiveOffer(b.h ? archiveDirs(b.h, ctx.settings.downloadPath) : [], b.location, moveRoots());

  ipcMain.handle('my-games-move-prep', async (event, key) => {
    try {
      const b = await moveBase(key);
      if (b.error) return { ok: false, error: b.error, vars: b.vars };
      const tree = mv.listTree(b.location);
      const why = await moveBlocked(b, tree);
      if (why) return { ok: false, ...why };
      let downloadBytes = 0;
      for (const d of offers(b)) { try { downloadBytes += mv.listTree(d).bytes; } catch (e) { } }
      return { ok: true, bytes: tree.bytes, files: tree.files.length, drive: mv.driveOf(b.location), downloadBytes };
    } catch (e) {
      logToFile(`[move] prep failed: ${e.message}`);
      return { ok: false, error: 'That did not work.' };
    }
  });

  ipcMain.handle('my-games-move-cancel', () => { if (moving) moving.cancel = true; return { ok: true }; });

  ipcMain.handle('my-games-move', async (event, key, opts) => {
    const b = await moveBase(key);
    if (b.error) return { ok: false, error: b.error, vars: b.vars };
    const { g, location } = b;
    const keep = { folder: location };
    moving = { key: g.key, cancel: false };
    try {
      const tree = mv.listTree(location);
      const why = await moveBlocked(b, tree);
      if (why) return { ok: false, ...why };
      const r = await withDialogFocus(() => dialog.showOpenDialog(getDialogParentWindow(), {
        title: 'Choose where to move ' + titleOf(g), defaultPath: path.dirname(location), properties: ['openDirectory', 'createDirectory'],
      }));
      if (!r || r.canceled || !r.filePaths || !r.filePaths[0]) return { ok: false, cancelled: true };
      const picked = r.filePaths[0];
      const first = mv.destFor(picked, location);
      if (!first.ok) return first;
      const dests = [{ from: location, to: first.dest }];
      if (opts && opts.withDownloads) {
        for (const d of offers(b)) {
          const x = mv.destFor(picked, d, { taken: dests.map((y) => y.to) });
          if (!x.ok) return x;
          dests.push({ from: path.resolve(d), to: x.dest });
        }
      }
      let bytes = tree.bytes;
      for (const x of dests.slice(1)) { try { bytes += mv.listTree(x.from).bytes; } catch (e) { } }
      const space = require('../spaceCheck');
      const room = space.checkSpace([{ dir: picked, bytes, why: 'move' }]);
      if (!room.ok) return { ok: false, error: 'Not enough free space: this needs {need}, your {drive} drive has {free} free.', vars: { need: space.formatGB(room.short.required), drive: room.short.label, free: space.formatGB(room.short.free) } };
      logToFile(`[move] ${g.name}: ${location} -> ${first.dest}${dests.length > 1 ? ` (+${dests.length - 1} download folder(s))` : ''}, ${bytes} bytes`);
      const send = (p) => { try { if (!event.sender.isDestroyed()) event.sender.send('my-games-move-progress', { key: g.key, ...p }); } catch (e) { } };
      let desktop = '';
      try { desktop = app.getPath('desktop'); } catch (e) { }
      const res = await mv.runMove({ location, regKey: g.regKey, dests }, {
        env: process.env, log: logToFile, progress: send, cancelled: () => !!(moving && moving.cancel),
        listTree: (d) => mv.listTree(d), copyTree: mv.copyTree, verifyCopy: (t, d) => mv.verifyCopy(t, d),
        rm: (d) => fs.promises.rm(d, { recursive: true, force: true }), trash: (d) => shell.trashItem(d),
        readRegistry: async (k) => {
          const o = await mv.runPowerShell(mv.readRegScript(k), { timeoutMs: 30000 });
          if (o.code !== 0) throw new Error('registry read exit ' + o.code);
          return JSON.parse(String(o.out).trim());
        },
        readShortcuts: async () => scanShortcuts(shortcutDirs(process.env, desktop), () => ({})).map((s) => {
          try { const l = shell.readShortcutLink(s.path); return { path: s.path, target: l.target, cwd: l.cwd, args: l.args, icon: l.icon, iconIndex: l.iconIndex }; } catch (e) { return null; }
        }).filter(Boolean),
        applyLinks: (job) => mv.applyLinksWindows(job),
        saveRecord: async (pairs) => {
          const choices = loadChoices(ud());
          const n = mv.rewriteRecord({ history: ctx.downloadHistory || [], exeChoices: choices, key: g.key }, pairs);
          require('./history').saveHistory();
          saveChoices(ud(), choices);
          const out = pairs.slice(1).map((p) => p[1]).filter((d) => !moveRoots().some((r) => removable(d, [r])));
          addMovedDirs(ud(), out);
          logToFile(`[move] ${g.name}: App record updated (${n} change(s))`);
        },
      });
      logToFile(`[move] ${g.name}: ${res.ok ? `moved (${res.shortcuts} shortcut(s), ${res.admin ? 'as administrator' : 'no administrator rights needed'}${res.leftovers.length ? ', old folder kept: ' + res.leftovers.length : ''})` : 'not moved: ' + res.error}`);
      if (!res.ok) return { ok: false, error: res.error, vars: res.vars || keep };
      return { ok: true, folder: res.dest, leftovers: res.leftovers };
    } catch (e) {
      logToFile(`[move] ${g.name} failed: ${e.message}`);
      return { ok: false, error: 'That did not work. The game is still in {folder}.', vars: keep };
    } finally {
      moving = null;
      scCache.at = 0;
      instCache.at = 0;
    }
  });

  ipcMain.handle('my-games-action', async (event, key, action, launcher) => {
    const g = await find(String(key || ''));
    if (!g) return { ok: false, error: 'That game is not in your history any more.' };
    try {
      if (action === 'play') {
        // Only a launcher the App found itself (a shortcut for this game or the chosen program), never a path from the page.
        const pick = (g.launchers || []).find((l) => l.path === launcher) || (g.launchers || [])[0];
        if (!pick) return { ok: false, error: 'Choose the game\'s program first.' };
        const r = /\.(lnk|bat)$/i.test(pick.path) ? { ok: !(await shell.openPath(pick.path)) } : await startInstaller(pick.path);
        if (!r || r.ok !== false) {
          try { notePlayed(ud(), g.key); } catch (e) { logToFile(`[my-games] could not save last played: ${e.message}`); }
          try {                                               // pause or slow downloads while it runs (whilePlaying.js)
            const inst = await installed();
            const raw = matchShortcutsRaw(g, shortcuts(), inst);
            const un = matchUninstaller({ name: g.name, launchers: raw }, inst);
            require('./whilePlaying').gameStarted({ name: g.name, location: un && un.location, launchers: [...raw, pick.place === 'chosen' ? { path: pick.path } : null].filter(Boolean) });
          } catch (e) { logToFile(`[my-games] while-playing watch failed: ${e.message}`); }
        }
        logToFile(`[my-games] play ${g.name} (${pick.place === 'chosen' ? 'chosen program' : pick.place + ' shortcut' + (pick.vd ? ', VD' : '')}): ${r && r.ok !== false ? 'started' : 'failed'}`);
        return r && r.ok === false ? { ok: false, error: 'Windows could not start it. Check that the file is still there.' } : { ok: true };
      }
      if (action === 'uninstall') {
        try {                                                    // its saves are copied first, in case the uninstaller removes them
          const dirs = saveDirsOf(g);
          if (dirs.length) { const b = require('./saveBackup').backup(backupRoot(), g.name, dirs, { label: 'before uninstall' }); logToFile(`[my-games] saves of ${g.name} backed up before uninstall: ${b.ok ? b.files + ' files' : b.error}`); }
        } catch (e) { logToFile(`[my-games] save backup before uninstall failed: ${e.message}`); }
        const r = await uninstallGame(g, { log: logToFile });
        if (r.ok) instCache.at = 0;
        return r;
      }
      if (action === 'setup') return await openSetup(historyEntry(g.key));
      if (action === 'readme') return g.readme ? { ok: !(await shell.openPath(g.readme)) } : { ok: false, error: 'No README found in the game folder.' };
      if (action === 'crashfix') return g.crashfix ? { ok: !(await shell.openPath(g.crashfix)) } : { ok: false, error: 'This game has no crashfix.bat.' };
      if (action === 'folder') return g.folder ? (openFolderDefault(g.folder), { ok: true }) : { ok: false, error: 'The folder is gone.' };
      if (action === 'relocate') {
        const h = historyEntry(g.key);
        if (!h) return { ok: false, error: 'That game is not in your history any more.' };
        const r = await withDialogFocus(() => dialog.showOpenDialog(getDialogParentWindow(), {
          title: 'Choose the folder ' + g.name + ' is in now', defaultPath: ctx.settings.downloadPath, properties: ['openDirectory'],
        }));
        if (!r || r.canceled || !r.filePaths || !r.filePaths[0]) return { ok: false, cancelled: true };
        const choices = loadChoices(ud());
        const m = relocate(h, r.filePaths[0], choices[g.key]);
        if (!m.ok) return m;
        for (const e of ctx.downloadHistory || []) {          // every finished entry of this game, so an older one can't bring the old folder back
          if (!e || e.status !== 'completed' || String(e.itemKey || e.name) !== g.key) continue;
          e.folder = m.folder;
          if (e.setupBase) e.setupBase = m.setupBase;
          if (!m.setupBase) e.setupRel = e.setupBase ? e.setupRel : '';
        }
        require('./history').saveHistory();
        if (choices[g.key]) { if (m.exe) choices[g.key] = m.exe; else delete choices[g.key]; saveChoices(ud(), choices); }
        scCache.at = 0;
        logToFile(`[my-games] found again: ${g.name} (moved)`);
        return { ok: true, folder: m.folder };
      }
      if (action === 'backup-saves' || action === 'restore-saves' || action === 'open-backups') {
        const sb = require('./saveBackup');
        if (action === 'open-backups') { const dir = path.join(backupRoot(), sb.safeName(g.name)); return fs.existsSync(dir) ? (openFolderDefault(dir), { ok: true }) : { ok: false, error: 'There is no backup of this game yet.' }; }
        if (action === 'backup-saves') {
          const r = sb.backup(backupRoot(), g.name, saveDirsOf(g));
          logToFile(`[my-games] saves of ${g.name} backed up: ${r.ok ? r.files + ' files' : r.error}`);
          return r.ok ? { ok: true, files: r.files } : r;
        }
        const r = sb.restore(backupRoot(), g.name, saveDirsOf(g));
        logToFile(`[my-games] saves of ${g.name} restored: ${r.ok ? 'from ' + new Date(r.at).toISOString() : r.error}`);
        return r;
      }
      if (action === 'free-archives') {
        const h = historyEntry(g.key);
        if (!h || !g.uninstallName || !g.lastPlayed) return { ok: false, error: 'Play the game from the App once before freeing its space.' };
        const roots = [ctx.settings.downloadPath, ctx.settings.extractFolder, ...loadMovedDirs(ud())];
        const files = findArchives(h, ctx.settings.downloadPath).filter((f) => removable(f.path, roots));
        if (!files.length) return { ok: false, error: 'No archives left to remove.' };
        let freed = 0, moved = 0;
        for (const f of files) { try { await shell.trashItem(f.path); freed += f.size; moved++; } catch (e) { logToFile(`[my-games] could not move ${path.basename(f.path)}: ${e.message}`); } }
        logToFile(`[my-games] free up space: ${g.name}: ${moved} of ${files.length} archives to the Recycle Bin (${freed} bytes)`);
        return moved ? { ok: true, freed, moved } : { ok: false, error: 'Windows would not move the archives to the Recycle Bin.' };
      }
      // "It won't start" (Dec 6 2026). Only this game's own files and folders, found by the App; nothing from the page but the game's key.
      if (action === 'wont-start-check') {
        scCache.at = 0;                                          // a fresh look: the member may just have restored the file
        const f = (await find(g.key)) || g;
        const ex = process.platform === 'win32' ? exclusionFolder({ targets: f.missingTargets, location: f.location, folder: f.folder }, process.env) : '';
        logToFile(`[my-games] won't start check: ${g.name}: ${f.missingExe.length} missing program(s)${f.crashfix ? ', has crashfix.bat' : ''}`);
        return { ok: true, missing: f.missingExe, crashfix: !!f.crashfix, canExclude: !!ex };
      }
      if (action === 'exclude-game') {
        if (process.platform !== 'win32') return { ok: false, error: 'This fix is for Windows only.' };
        const dir = exclusionFolder({ targets: g.missingTargets, location: g.location, folder: g.folder }, process.env);
        if (!dir) return { ok: false, error: 'The App could not tell which folder to exclude. Add the game\'s folder by hand: Windows Security > Virus & threat protection > Exclusions.' };
        const r = await require('./setupFix').excludeFolder(dir);
        logToFile(`[my-games] exclude game folder for ${g.name}: ${r.ok ? 'done' : r.error}`);
        return r;
      }
      if (action === 'protection-history') {                     // Windows Security > Protection history, where Defender's quarantine is
        if (process.platform !== 'win32') return { ok: false, error: 'This fix is for Windows only.' };
        try { await shell.openExternal('windowsdefender://threat/'); return { ok: true }; } catch (e) { return { ok: false, error: 'Open Windows Security > Virus & threat protection > Protection history.' }; }
      }
      if (action === 'forget-exe') { const exe = loadChoices(ud()); delete exe[g.key]; saveChoices(ud(), exe); return { ok: true }; }
      if (action === 'hide') {
        if (!canHide(g)) return { ok: false, error: 'Only games whose files are gone and that are not installed can be removed from the list.' };
        hideGame(ud(), g.key);
        logToFile(`[my-games] removed from the list: ${g.name}`);
        return { ok: true };
      }
      if (action === 'remove') {
        if (!removable(g.folder, [ctx.settings.downloadPath, ctx.settings.extractFolder]) && !loadMovedDirs(ud()).some((m) => sameDir(m, g.folder))) return { ok: false, error: 'Only folders inside your download folder can be removed from here.' };
        await shell.trashItem(g.folder);
        logToFile(`[my-games] moved to the Recycle Bin: ${g.name}`);
        return { ok: true };
      }
      return { ok: false, error: 'Unknown action.' };
    } catch (e) {
      logToFile(`[my-games] ${action} ${g.name} failed: ${e.message}`);
      return { ok: false, error: 'That did not work.' };
    }
  });
}

// "Find my games" (Dec 7 2026, Cryx): Clear history used to empty My Games (it is built from the download history) while the games stayed
// on disk. This looks in the download and extract folders for ARMGDDN game folders ("Game vBUILD -ARMGDDN") that My Games does not list,
// one and two levels down, and returns history entries for them. Nothing is moved or changed on disk.
const GAME_FOLDER_RE = /\s-\s?ARMGDDN\b|\s-ARMGDDN\b/i;
function findGameFolders(roots, history) {
  const known = new Set();
  for (const h of Array.isArray(history) ? history : []) {
    if (!h || h.status !== 'completed') continue;
    if (h.folder) known.add(path.resolve(String(h.folder)).toLowerCase());
    if (h.name) known.add('name:' + String(h.name).trim().toLowerCase());
  }
  const out = [];
  const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch (e) { return false; } };
  const consider = (dir, name, root) => {
    const full = path.resolve(path.join(dir, name));
    if (!GAME_FOLDER_RE.test(name) || known.has(full.toLowerCase()) || known.has('name:' + name.trim().toLowerCase())) return false;
    let mtime = 0;
    try { mtime = fs.statSync(full).mtimeMs; } catch (e) { /* keep 0 */ }
    known.add(full.toLowerCase()); known.add('name:' + name.trim().toLowerCase());
    // endTime 0: a found folder never counts as a recent download (countRecentCompletedDownloads); My Games shows startTime instead.
    out.push({ id: 'found:' + full, name, itemKey: name, remotePath: '', totalSize: 0, startTime: mtime, endTime: 0, folder: full,
      downloadDir: root, status: 'completed', foundOnDisk: true, hiddenInDownloads: true });
    return true;
  };
  const seenRoots = new Set();
  for (const r of (roots || []).filter(Boolean)) {
    const root = path.resolve(String(r));
    if (seenRoots.has(root.toLowerCase()) || !isDir(root)) continue;
    seenRoots.add(root.toLowerCase());
    for (const d of safeList(root).filter((x) => x.isDirectory())) {
      if (GAME_FOLDER_RE.test(d.name)) { consider(root, d.name, root); continue; }
      for (const s of safeList(path.join(root, d.name)).filter((x) => x.isDirectory())) consider(path.join(root, d.name), s.name, root);
    }
  }
  return out;
}

module.exports = { register, loadMovedDirs, addMovedDirs, loadHidden, hideGame, canHide, withoutHidden, findGameFolders, missingPrograms, exclusionFolder,findArchives, archiveDirs, ARCHIVE_RE, listGames, removable, relocate, findIn, README_RE, matchShortcuts, scanShortcuts, shortcutDirs, matchUninstaller, parseUninstall, startUninstaller, uninstallGame, notePlayed, loadPlayed, loadChoices, saveChoices };
