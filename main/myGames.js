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
function matchShortcuts(game, shortcuts) {
  const title = coreWords(game && game.name).join(' ');
  const folder = game && game.folder;
  const exeDir = game && game.exe ? path.dirname(game.exe) : '';
  const named = (s) => {
    const core = coreWords(s.name).join(' ');
    if (!title || core.length < 3) return false;
    return core === title || (title.startsWith(core + ' ') && core.length >= 6) || (core.startsWith(title + ' ') && title.length >= 6);
  };
  const ok = (shortcuts || []).filter((s) => s && s.path && !/uninst|unins\d*\.exe/i.test(String(s.name) + ' ' + String(s.target || '')));
  const hits = ok.filter((s) => named(s) || inside(s.target, folder) || (exeDir && inside(s.target, exeDir)));
  // Its other shortcuts (a "VD" one named differently) start a program in the same install folder as one that matched by name.
  const dirs = new Set(hits.map((s) => s.target && path.dirname(path.resolve(s.target))).filter(Boolean));
  for (const s of ok) if (!hits.includes(s) && s.target && dirs.has(path.dirname(path.resolve(s.target)))) hits.push(s);
  const seen = new Set();
  return hits.filter((s) => { const k = String(s.target || s.path).toLowerCase() + '|' + String(s.args || '').toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .map((s) => ({ path: s.path, label: path.basename(s.path).replace(/\.lnk$/i, ''), place: s.place || '',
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

// The latest completed download of each game (history is newest first), as the page shows it.
function listGames(history, exeChoices = {}, { withSize = false, shortcuts = [] } = {}) {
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
    });
    const g = out[out.length - 1];
    g.launchers = matchShortcuts(g, shortcuts);
    if (g.exe) g.launchers.push({ path: g.exe, label: g.exeName, place: 'chosen', vd: false });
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

function choicesPath(userData) { return path.join(userData, 'my-games.json'); }
function loadChoices(userData) {
  try { const d = JSON.parse(fs.readFileSync(choicesPath(userData), 'utf8')); return d && typeof d.exe === 'object' ? d.exe : {}; } catch (e) { return {}; }
}
function saveChoices(userData, exe) {
  const p = choicesPath(userData);
  fs.writeFileSync(p + '.tmp', JSON.stringify({ exe }, null, 1));
  fs.renameSync(p + '.tmp', p);
}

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
  const find = (key) => listGames(ctx.downloadHistory, loadChoices(ud()), { shortcuts: shortcuts() }).find((g) => g.key === key);
  const historyEntry = (key) => (ctx.downloadHistory || []).find((h) => h && h.status === 'completed' && String(h.itemKey || h.name) === key);

  ipcMain.handle('my-games-list', async (event, opts) => {
    try {
      if (opts && opts.sizes) scCache.at = 0;   // a fresh look when the page opens (a setup that just finished made new shortcuts)
      return { ok: true, games: listGames(ctx.downloadHistory, loadChoices(ud()), { withSize: !!(opts && opts.sizes), shortcuts: shortcuts() }), platform: process.platform };
    } catch (e) {
      logToFile(`[my-games] list failed: ${e.message}`);
      return { ok: false, games: [] };
    }
  });

  ipcMain.handle('my-games-choose-exe', async (event, key) => {
    const g = find(String(key || ''));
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

  ipcMain.handle('my-games-action', async (event, key, action, launcher) => {
    const g = find(String(key || ''));
    if (!g) return { ok: false, error: 'That game is not in your history any more.' };
    try {
      if (action === 'play') {
        // Only a launcher the App found itself (a shortcut for this game or the chosen program), never a path from the page.
        const pick = (g.launchers || []).find((l) => l.path === launcher) || (g.launchers || [])[0];
        if (!pick) return { ok: false, error: 'Choose the game\'s program first.' };
        const r = /\.(lnk|bat)$/i.test(pick.path) ? { ok: !(await shell.openPath(pick.path)) } : await startInstaller(pick.path);
        logToFile(`[my-games] play ${g.name} (${pick.place === 'chosen' ? 'chosen program' : pick.place + ' shortcut' + (pick.vd ? ', VD' : '')}): ${r && r.ok !== false ? 'started' : 'failed'}`);
        return r && r.ok === false ? { ok: false, error: 'Windows could not start it. Check that the file is still there.' } : { ok: true };
      }
      if (action === 'setup') return await openSetup(historyEntry(g.key));
      if (action === 'readme') return g.readme ? { ok: !(await shell.openPath(g.readme)) } : { ok: false, error: 'No README found in the game folder.' };
      if (action === 'crashfix') return g.crashfix ? { ok: !(await shell.openPath(g.crashfix)) } : { ok: false, error: 'This game has no crashfix.bat.' };
      if (action === 'folder') return g.folder ? (openFolderDefault(g.folder), { ok: true }) : { ok: false, error: 'The folder is gone.' };
      if (action === 'forget-exe') { const exe = loadChoices(ud()); delete exe[g.key]; saveChoices(ud(), exe); return { ok: true }; }
      if (action === 'remove') {
        if (!removable(g.folder, [ctx.settings.downloadPath, ctx.settings.extractFolder])) return { ok: false, error: 'Only folders inside your download folder can be removed from here.' };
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

module.exports = { register, listGames, removable, findIn, README_RE, matchShortcuts, scanShortcuts, shortcutDirs };
