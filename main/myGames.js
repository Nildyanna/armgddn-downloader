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

// The latest completed download of each game (history is newest first), as the page shows it.
function listGames(history, exeChoices = {}, { withSize = false } = {}) {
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
  const find = (key) => listGames(ctx.downloadHistory, loadChoices(ud())).find((g) => g.key === key);
  const historyEntry = (key) => (ctx.downloadHistory || []).find((h) => h && h.status === 'completed' && String(h.itemKey || h.name) === key);

  ipcMain.handle('my-games-list', async (event, opts) => {
    try { return { ok: true, games: listGames(ctx.downloadHistory, loadChoices(ud()), { withSize: !!(opts && opts.sizes) }), platform: process.platform }; } catch (e) {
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

  ipcMain.handle('my-games-action', async (event, key, action) => {
    const g = find(String(key || ''));
    if (!g) return { ok: false, error: 'That game is not in your history any more.' };
    try {
      if (action === 'play') {
        if (!g.exe) return { ok: false, error: 'Choose the game\'s program first.' };
        const r = /\.(lnk|bat)$/i.test(g.exe) ? { ok: !(await shell.openPath(g.exe)) } : await startInstaller(g.exe);
        logToFile(`[my-games] play ${g.name}: ${r && r.ok !== false ? 'started' : 'failed'}`);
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

module.exports = { register, listGames, removable, findIn, README_RE };
