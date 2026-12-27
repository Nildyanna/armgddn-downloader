'use strict';
// Back up game saves (George, Dec 4 2026). Most repacks run on the Steam emulator in a steam_settings folder, which keeps saves per Steam
// app id in %APPDATA%\GSE Saves\<id> (older builds: %APPDATA%\Goldberg SteamEmu Saves\<id>), or beside the game when its configs.user.ini
// sets local_save_path. My Games › Back up saves copies that folder to Documents\ARMGDDN Save Backups\<game>\<date time>; Restore saves puts
// the newest copy back (after copying the current saves aside as "before restore"). Uninstall backs up first. Games that keep their saves
// somewhere else (Documents\My Games, their own AppData folder) are not covered, and the page says so.
const fs = require('fs');
const path = require('path');

const KEEP = 10;   // backups kept per game; older ones are deleted when a new one is made

function isDir(p) { try { return fs.statSync(p).isDirectory(); } catch (e) { return false; } }
function list(dir) { try { return fs.readdirSync(dir); } catch (e) { return []; } }

// The game's Steam app id from steam_appid.txt (in steam_settings or beside the game's program), looked for up to 3 folders deep.
function findAppId(roots, { maxDirs = 400 } = {}) {
  let seen = 0;
  const walk = (dir, depth) => {
    if (seen++ > maxDirs || depth > 3) return null;
    const names = list(dir);
    for (const n of names) {
      if (n.toLowerCase() === 'steam_appid.txt') {
        try { const id = String(fs.readFileSync(path.join(dir, n), 'utf8')).trim().split(/\s/)[0]; if (/^\d{2,10}$/.test(id)) return { id, dir }; } catch (e) { }
      }
    }
    const order = names.filter((n) => n.toLowerCase() === 'steam_settings').concat(names.filter((n) => n.toLowerCase() !== 'steam_settings'));
    for (const n of order) {
      if (/^(_redist|redist|directx|vcredist|__macosx)$/i.test(n)) continue;
      const p = path.join(dir, n);
      if (!isDir(p)) continue;
      const r = walk(p, depth + 1);
      if (r) return r;
    }
    return null;
  };
  for (const r of roots || []) { if (r && isDir(r)) { const hit = walk(r, 0); if (hit) return hit; } }
  return null;
}

// Where this game's saves are: the emulator's folders for the id, and a local_save_path set in configs.user.ini beside it.
function saveDirs(hit, { appData = process.env.APPDATA || '' } = {}) {
  if (!hit) return [];
  const out = [];
  if (appData) for (const base of ['GSE Saves', 'Goldberg SteamEmu Saves']) { const p = path.join(appData, base, hit.id); if (isDir(p)) out.push(p); }
  const settingsDir = path.basename(hit.dir).toLowerCase() === 'steam_settings' ? hit.dir : path.join(hit.dir, 'steam_settings');
  try {
    const ini = fs.readFileSync(path.join(settingsDir, 'configs.user.ini'), 'utf8');
    const m = /^\s*local_save_path\s*=\s*(.+?)\s*$/mi.exec(ini);
    if (m && m[1]) {
      const p = path.resolve(path.dirname(settingsDir), m[1].replace(/^["']|["']$/g, ''));
      if (isDir(p) && !out.includes(p)) out.push(p);
    }
  } catch (e) { }
  return out;
}

function safeName(name) { return String(name || 'game').replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'game'; }
function stamp(d = new Date()) { const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`; }
function gameRoot(backupRoot, name) { return path.join(backupRoot, safeName(name)); }

// The backups of a game, newest first: [{ dir, at (ms), label }]
function backupsOf(backupRoot, name) {
  const root = gameRoot(backupRoot, name);
  return list(root).filter((n) => isDir(path.join(root, n)) && fs.existsSync(path.join(root, n, 'backup.json')))
    .map((n) => { let meta = {}; try { meta = JSON.parse(fs.readFileSync(path.join(root, n, 'backup.json'), 'utf8')); } catch (e) { } return { dir: path.join(root, n), at: Number(meta.at) || 0, label: meta.label || '', sources: Array.isArray(meta.sources) ? meta.sources : [] }; })
    .sort((a, b) => b.at - a.at);
}

function why(e) {
  const c = e && e.code;
  if (c === 'ENOSPC') return 'There is not enough free space on the drive.';
  if (c === 'EBUSY' || c === 'EPERM' || c === 'EACCES') return 'A save file is in use. Close the game and try again.';
  return (e && e.message) || String(e);
}
function removeDir(p) { try { fs.rmSync(p, { recursive: true, force: true }); } catch (e) { } }
function copyDir(from, to) { fs.mkdirSync(to, { recursive: true }); fs.cpSync(from, to, { recursive: true, force: true, errorOnExist: false }); }

// Copies each save folder into a new dated backup. Returns { ok, dir, files } or { ok: false, error }.
function backup(backupRoot, name, sources, { label = '', now = new Date() } = {}) {
  const src = (sources || []).filter(isDir);
  if (!src.length) return { ok: false, error: 'No save folder found for this game.' };
  const wanted = path.join(gameRoot(backupRoot, name), stamp(now) + (label ? ' ' + label : ''));
  let dir = wanted;
  for (let i = 2; fs.existsSync(dir); i++) dir = `${wanted} (${i})`;     // two in the same second
  let files = 0;
  try {
    src.forEach((s, i) => { copyDir(s, path.join(dir, 'save' + (i + 1))); files += countFiles(s); });
    fs.writeFileSync(path.join(dir, 'backup.json'), JSON.stringify({ at: now.getTime(), label, game: name, sources: src }, null, 1));
  } catch (e) { removeDir(dir); return { ok: false, error: 'The saves could not be backed up. ' + why(e) }; }
  // Keep the newest KEEP backups, "before restore" copies included, and always the newest ordinary one: that is what Restore saves puts back.
  const all = backupsOf(backupRoot, name);
  const newest = all.find((x) => x.label !== 'before restore');
  for (const old of all.slice(KEEP)) if (old !== newest) removeDir(old.dir);
  return { ok: true, dir, files };
}
function countFiles(dir, budget = { n: 5000 }) {
  let n = 0;
  for (const e of list(dir)) { if (budget.n-- <= 0) break; const p = path.join(dir, e); if (isDir(p)) n += countFiles(p, budget); else n++; }
  return n;
}

// Puts the newest backup back. The current saves are copied aside first ("before restore"), so a restore can be undone; without that copy
// nothing is changed. The backup is copied beside the save folder and only then takes its place, so a full disk or a file in use leaves the
// saves as they were (Dec 27 2026: the current saves were deleted first).
function restore(backupRoot, name, sources) {
  const b = backupsOf(backupRoot, name).find((x) => x.label !== 'before restore') || null;
  if (!b) return { ok: false, error: 'There is no backup of this game yet.' };
  const targets = b.sources.length ? b.sources : (sources || []);
  if (!targets.length) return { ok: false, error: 'No save folder found for this game.' };
  const current = targets.filter(isDir);
  if (current.length) { const kept = backup(backupRoot, name, current, { label: 'before restore' }); if (!kept.ok) return kept; }
  // The save folder becomes exactly the backup (files made since are in "before restore").
  const jobs = targets.map((t, i) => ({ from: path.join(b.dir, 'save' + (i + 1)), to: t, fresh: t + '.armgddn-new', old: t + '.armgddn-old' })).filter((x) => isDir(x.from));
  if (!jobs.length) return { ok: false, error: 'This backup has no save files in it.' };
  const swapped = [];
  try {
    for (const x of jobs) {
      removeDir(x.fresh);
      if (isDir(x.old) && !isDir(x.to)) fs.renameSync(x.old, x.to);     // left by a restore the PC cut off
      removeDir(x.old);
      copyDir(x.from, x.fresh);
    }
    for (const x of jobs) {
      const had = isDir(x.to);
      if (had) fs.renameSync(x.to, x.old);
      swapped.push({ ...x, had });
      fs.renameSync(x.fresh, x.to);
    }
  } catch (e) {
    for (const x of swapped.reverse()) { try { removeDir(x.to); if (x.had) fs.renameSync(x.old, x.to); } catch (e2) { } }
    for (const x of jobs) removeDir(x.fresh);
    return { ok: false, error: 'The saves were not changed. ' + why(e) };
  }
  for (const x of jobs) removeDir(x.old);
  return { ok: true, at: b.at };
}

module.exports = { findAppId, saveDirs, backupsOf, backup, restore, safeName, stamp, KEEP };
