'use strict';
// Move a game to another drive (George, Dec 11 2026). My Games › Move copies an installed game's folder to a folder the member picks,
// checks the copy (same files, same sizes), then points everything at the new place: the game's Inno Setup entry in Windows' list of
// installed programs (the "<Game>_is1" Uninstall key), its Desktop and Start Menu shortcuts, and the App's own record (the chosen Play
// program, the download history). Only when all of that worked is the old folder sent to the Recycle Bin. Until then the old folder is never
// touched, so a failure at any step leaves the game working where it was (the partial copy is deleted).
// The registry and shortcut changes are made by one PowerShell script that saves the old values first and puts them back itself if any
// change fails. An HKLM entry or an all-users shortcut needs administrator rights: the script then runs through one UAC prompt; when the
// member says No, nothing has changed and the copy is deleted.
// Everything that decides something is a plain function here (tested in test/moveGame.test.js); the Electron and PowerShell parts are in
// register() in main/myGames.js and runFix() below.
const fs = require('fs');
const path = require('path');

const w = path.win32;
const REG_VALUES = ['InstallLocation', 'UninstallString', 'QuietUninstallString', 'DisplayIcon', 'Inno Setup: App Path'];
const MAX_SHORTCUTS = 16;

// ---------- paths ----------

const norm = (p) => w.resolve(String(p || '')).replace(/[\\/]+$/, '').toLowerCase();
// child strictly inside parent (Windows rules: case-insensitive, either slash)
function insideWin(child, parent) {
  if (!child || !parent) return false;
  const rel = w.relative(norm(parent), norm(child));
  return !!rel && !rel.startsWith('..') && !w.isAbsolute(rel);
}
const sameOrInside = (a, b) => !!a && !!b && (norm(a) === norm(b) || insideWin(a, b));
const driveOf = (p) => (w.parse(w.resolve(String(p || ''))).root || '').replace(/[\\/]+$/, '').toUpperCase();
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Every place `value` names the old folder (or something in it) rewritten to the new one. pairs: [[oldDir, newDir], ...]. The old folder
// must stand on its own: "D:\Games\X" matches "D:\Games\X", "D:\Games\X\a.exe" and "\"D:\Games\X\unins000.exe\" /SILENT", never
// "D:\Games\X2". Case-insensitive, either slash. Values that do not mention it come back unchanged.
function rewritePath(value, pairs) {
  let s = String(value == null ? '' : value);
  for (const [from, to] of pairs || []) {
    if (!from || !to) continue;
    const old = w.resolve(String(from)).replace(/[\\/]+$/, '');
    const neu = w.resolve(String(to)).replace(/[\\/]+$/, '');
    const re = new RegExp('(^|["\'\\s=,;])' + escapeRe(old).replace(/\\\\/g, '[\\\\/]') + '(?=$|[\\\\/"\',;])', 'gi');
    s = s.replace(re, (m, pre) => pre + neu);
  }
  return s;
}

// The Uninstall key the game's entry is in, from PowerShell's PSPath ("Microsoft.PowerShell.Core\Registry::HKEY_LOCAL_MACHINE\...").
// Only an Inno Setup entry ("..._is1") in one of the three Uninstall places is accepted; anything else is ''.
function regKeyOf(psPath) {
  const s = String(psPath || '').replace(/^.*?Registry::/i, '');
  const m = /^(HKEY_LOCAL_MACHINE|HKEY_CURRENT_USER)\\SOFTWARE\\(WOW6432Node\\)?Microsoft\\Windows\\CurrentVersion\\Uninstall\\([^\\]+_is1)$/i.exec(s);
  return m ? s : '';
}
const regNeedsAdmin = (key) => /^HKEY_LOCAL_MACHINE\\/i.test(String(key || ''));

// The registry values to change: { name: newValue } for each of REG_VALUES that exists and names the old folder.
function planRegistry(values, pairs) {
  const out = {};
  for (const n of REG_VALUES) {
    const v = values && values[n];
    if (typeof v !== 'string' || !v) continue;
    const nv = rewritePath(v, pairs);
    if (nv !== v) out[n] = nv;
  }
  return out;
}

// The shortcuts to change. shortcuts: [{ path, target, cwd, args, icon, iconIndex }] (Electron's readShortcutLink plus its path). Returns
// [{ path, set: { target?, cwd?, args?, icon? } }] for those that name an old folder anywhere; icon is "file,index" (WScript.Shell's form).
function planShortcuts(shortcuts, pairs) {
  const out = [];
  for (const s of shortcuts || []) {
    if (!s || !s.path || !/\.lnk$/i.test(String(s.path))) continue;
    const set = {};
    for (const [k, field] of [['target', 'target'], ['cwd', 'cwd'], ['args', 'args']]) {
      const v = String(s[field] || '');
      if (!v) continue;
      const nv = rewritePath(v, pairs);
      if (nv !== v) set[k] = nv;
    }
    const icon = String(s.icon || '');
    if (icon) { const ni = rewritePath(icon, pairs); if (ni !== icon) set.icon = ni + ',' + (Number(s.iconIndex) || 0); }
    if (Object.keys(set).length) out.push({ path: String(s.path), set });
  }
  return out;
}

// A shortcut outside the member's own folders (the Public Desktop, ProgramData's Start Menu) needs administrator rights to change.
function shortcutNeedsAdmin(p, env = {}) {
  const own = [env.USERPROFILE, env.APPDATA, env.OneDrive].filter(Boolean);
  return !own.some((d) => insideWin(p, d));
}

// A game folder the App may move: a real folder, not a drive, not Windows, not a folder that holds other things (Program Files itself,
// the user folder, Desktop...). Windows paths only.
function movableFolder(dir, env = {}) {
  if (!dir || !w.isAbsolute(String(dir))) return false;
  const full = w.resolve(String(dir));
  if (!w.relative(w.parse(full).root, full)) return false;                    // a whole drive
  const n = norm(full);
  const windir = norm(env.SystemRoot || env.WINDIR || 'C:\\Windows');
  if (n === windir || insideWin(n, windir)) return false;
  const home = env.USERPROFILE || '';
  const guarded = [env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramW6432, env.ProgramData, env.APPDATA, env.LOCALAPPDATA, env.PUBLIC, home,
    home && w.join(home, 'Desktop'), home && w.join(home, 'Documents'), home && w.join(home, 'Downloads'), env.OneDrive,
    'C:\\Program Files', 'C:\\Program Files (x86)', 'C:\\Users', 'C:\\ProgramData'].filter(Boolean).map(norm);
  if (guarded.some((g) => g === n || insideWin(g, n))) return false;         // it is one of them, or holds one of them
  return true;
}

// Where the game goes: <picked>\<game folder name>. Refused when the picked folder is inside the game (or is it), when that is where the
// game already is, or when a non-empty folder of that name is already there. listDir is fs.readdirSync in the App.
function destFor(picked, location, { listDir = (d) => fs.readdirSync(d), taken = [] } = {}) {
  if (!picked || !w.isAbsolute(String(picked))) return { ok: false, error: 'Choose a folder on a drive.' };
  if (sameOrInside(picked, location)) return { ok: false, error: 'Choose a folder outside the game\'s own folder.' };
  const name = w.basename(w.resolve(String(location)));
  const dest = w.join(w.resolve(String(picked)), name);
  if (norm(dest) === norm(location)) return { ok: false, error: 'The game is already in that folder.' };
  if (taken.some((t) => norm(t) === norm(dest))) return { ok: false, error: 'That folder already has a folder named {folder}. Choose another place.', vars: { folder: name } };
  let entries = null;
  try { entries = listDir(dest); } catch (e) { entries = null; }
  if (entries && entries.length) return { ok: false, error: 'That folder already has a folder named {folder}. Choose another place.', vars: { folder: name } };
  return { ok: true, dest, existed: !!entries };
}

// The game's download folders that may go along (asked, default no): its archive folders (myGames.archiveDirs) on the same drive as the
// installed game, inside the member's download or extract folder, and not overlapping the game's install folder.
function archiveOffer(dirs, location, roots) {
  const drive = driveOf(location);
  return (dirs || []).filter((d) => d && driveOf(d) === drive && !sameOrInside(d, location) && !insideWin(location, d)
    && (roots || []).filter(Boolean).some((r) => insideWin(d, r)));
}

// ---------- what stops a move ----------

const BUSY = new Set(['completed', 'cancelled', 'error', 'failed']);
// Pure: why the game cannot be moved now, as { error, vars } or null. downloads: the App's active downloads; running: names of processes
// found running inside the game's folders; installerRunning: an Inno Setup setup or uninstaller is running; playing: the game While you
// play is watching.
function blocker({ game, folders = [], downloads = [], running = [], installerRunning = false, playing = '' }) {
  const title = String((game && (game.title || game.name)) || 'the game');
  if (playing && game && playing === game.name) return { error: 'Close {name} first, then try again.', vars: { name: title } };
  if (running.length) return { error: 'Close {name} first, then try again.', vars: { name: title } };
  for (const d of downloads || []) {
    if (!d || d.cancelled || BUSY.has(String(d.status || ''))) continue;
    const same = game && String(d.itemKey || d.name || '') === String(game.key || '');
    const touches = folders.some((f) => [d.downloadDir, d.spaceUnpackDir].some((x) => x && (sameOrInside(x, f) || insideWin(f, x))));
    if (same || touches) return { error: 'Wait until {name} has finished downloading and unpacking.', vars: { name: title } };
  }
  if (installerRunning) return { error: 'A setup or uninstaller is running. Wait until it has finished.' };
  return null;
}

// ---------- copying ----------

// Every file and folder under dir: { files: [{ rel, size, mtimeMs }], dirs: [rel], bytes, links }. links counts symbolic links and
// junctions, which the App does not move.
function listTree(dir, fsx = fs) {
  const out = { files: [], dirs: [], bytes: 0, links: 0 };
  const walk = (abs, rel) => {
    for (const d of fsx.readdirSync(abs, { withFileTypes: true })) {
      const a = path.join(abs, d.name);
      const r = rel ? path.join(rel, d.name) : d.name;
      if (d.isSymbolicLink()) { out.links++; continue; }
      if (d.isDirectory()) { out.dirs.push(r); walk(a, r); continue; }
      if (d.isFile()) { const st = fsx.statSync(a); out.files.push({ rel: r, size: st.size, mtimeMs: st.mtimeMs }); out.bytes += st.size; }
    }
  };
  walk(dir, '');
  return out;
}

// Copies the listed tree from src to dest with progress (onBytes(n) after each chunk). Never renames or moves. Stops at the first error
// (it is thrown) or when cancelled() turns true (an Error with code 'CANCELLED').
async function copyTree(src, dest, tree, { onBytes = () => {}, cancelled = () => false, fsx = fs } = {}) {
  const { pipeline } = require('stream/promises');
  const { Transform } = require('stream');
  await fsx.promises.mkdir(dest, { recursive: true });
  for (const d of tree.dirs) await fsx.promises.mkdir(path.join(dest, d), { recursive: true });
  for (const f of tree.files) {
    if (cancelled()) { const e = new Error('cancelled'); e.code = 'CANCELLED'; throw e; }
    const from = path.join(src, f.rel);
    const to = path.join(dest, f.rel);
    const count = new Transform({ transform(chunk, enc, cb) { onBytes(chunk.length); cb(cancelled() ? Object.assign(new Error('cancelled'), { code: 'CANCELLED' }) : null, chunk); } });
    await pipeline(fsx.createReadStream(from, { highWaterMark: 4 * 1024 * 1024 }), count, fsx.createWriteStream(to, { flags: 'wx' }));
    try { const t = new Date(f.mtimeMs); await fsx.promises.utimes(to, t, t); } catch (e) { /* the date is nice to keep, not needed */ }
  }
}

// The copy holds the same files with the same sizes: { ok, count, missing: [rel], wrongSize: [rel], extra: n }.
function verifyCopy(tree, dest, fsx = fs) {
  const missing = [], wrongSize = [];
  for (const f of tree.files) {
    let st = null;
    try { st = fsx.statSync(path.join(dest, f.rel)); } catch (e) { st = null; }
    if (!st || !st.isFile()) missing.push(f.rel);
    else if (st.size !== f.size) wrongSize.push(f.rel);
  }
  let count = -1;
  try { count = listTree(dest, fsx).files.length; } catch (e) { count = -1; }
  return { ok: !missing.length && !wrongSize.length && count === tree.files.length, count, missing: missing.slice(0, 20), wrongSize: wrongSize.slice(0, 20), extra: Math.max(0, count - tree.files.length) };
}

// ---------- the registry and shortcuts (PowerShell) ----------

const psq = (s) => "'" + String(s).replace(/'/g, "''") + "'";

// The script that changes the registry entry and the shortcuts, all or nothing: the old values are kept, every change is read back, and on
// any error everything is put back as it was. It writes { ok, error } to resultFile and exits 0 (done) or 3 (failed, put back).
function fixScript({ regKey, reg = {}, shortcuts = [], resultFile }) {
  const regLines = Object.entries(reg).map(([n, v]) => `@{ n = ${psq(n)}; v = ${psq(v)} }`);
  const lnkLines = shortcuts.map((s) => '@{ p = ' + psq(s.path) + Object.entries(s.set).map(([k, v]) => `; ${k} = ${psq(v)}`).join('') + ' }');
  return [
    "$ErrorActionPreference = 'Stop'",
    `$k = ${psq('Registry::' + regKey)}`,
    `$out = ${psq(resultFile)}`,
    `$reg = @(${regLines.join(', ')})`,
    `$lnk = @(${lnkLines.join(', ')})`,
    '$oldReg = @(); $oldLnk = @(); $res = @{ ok = $false; error = \'\' }',
    'try {',
    '  $sh = New-Object -ComObject WScript.Shell',
    '  foreach ($r in $reg) { $oldReg += @{ n = $r.n; v = (Get-ItemProperty -LiteralPath $k -Name $r.n).($r.n) } }',
    '  foreach ($l in $lnk) { $s = $sh.CreateShortcut($l.p); $oldLnk += @{ p = $l.p; target = $s.TargetPath; cwd = $s.WorkingDirectory; args = $s.Arguments; icon = $s.IconLocation } }',
    '  foreach ($r in $reg) { Set-ItemProperty -LiteralPath $k -Name $r.n -Value $r.v }',
    '  foreach ($l in $lnk) { $s = $sh.CreateShortcut($l.p); if ($l.ContainsKey(\'target\')) { $s.TargetPath = $l.target }; if ($l.ContainsKey(\'cwd\')) { $s.WorkingDirectory = $l.cwd }; if ($l.ContainsKey(\'args\')) { $s.Arguments = $l.args }; if ($l.ContainsKey(\'icon\')) { $s.IconLocation = $l.icon }; $s.Save() }',
    '  foreach ($r in $reg) { if ((Get-ItemProperty -LiteralPath $k -Name $r.n).($r.n) -ne $r.v) { throw (\'registry value not saved: \' + $r.n) } }',
    '  foreach ($l in $lnk) { if ($l.ContainsKey(\'target\')) { $s = $sh.CreateShortcut($l.p); if ($s.TargetPath -ne $l.target) { throw (\'shortcut not saved: \' + $l.p) } } }',
    '  $res.ok = $true',
    '} catch {',
    '  $res.error = [string]$_.Exception.Message',
    '  foreach ($r in $oldReg) { try { Set-ItemProperty -LiteralPath $k -Name $r.n -Value $r.v } catch { } }',
    '  foreach ($o in $oldLnk) { try { $s = $sh.CreateShortcut($o.p); $s.TargetPath = $o.target; $s.WorkingDirectory = $o.cwd; $s.Arguments = $o.args; if ($o.icon) { $s.IconLocation = $o.icon }; $s.Save() } catch { } }',
    '}',
    'try { $res | ConvertTo-Json -Compress | Set-Content -LiteralPath $out -Encoding UTF8 } catch { }',
    'if ($res.ok) { exit 0 } else { exit 3 }',
  ].join('\n');
}

// The current values of the game's Uninstall entry, read without administrator rights.
function readRegScript(regKey) {
  return `$p = Get-ItemProperty -LiteralPath ${psq('Registry::' + regKey)} -ErrorAction Stop; ` +
    '$o = [ordered]@{}; foreach ($n in @(' + REG_VALUES.map(psq).join(',') + ')) { if ($p.PSObject.Properties[$n]) { $o[$n] = [string]$p.$n } }; ' +
    '[pscustomobject]$o | ConvertTo-Json -Compress';
}

// Processes running from inside the folders (by path), or named like one of the game's own programs (a game started as administrator hides
// its path), and whether an Inno Setup setup or uninstaller is running anywhere (setup.tmp in is-XXXX.tmp, _iuXXXX.tmp).
function runningScript(dirs, exeNames = []) {
  return '$d = @(' + dirs.map((x) => psq(String(x).replace(/[\\/]+$/, '') + '\\')).join(',') + '); ' +
    '$n = @(' + exeNames.map(psq).join(',') + '); ' +
    '$all = @(Get-Process -ErrorAction SilentlyContinue); ' +
    '$hit = @($all | Where-Object { $p = $_.Path; ($p -and ($d | Where-Object { $p.StartsWith($_, [StringComparison]::OrdinalIgnoreCase) })) -or ($n -contains $_.ProcessName) } | ForEach-Object { $_.ProcessName } | Select-Object -Unique); ' +
    '$inno = @($all | Where-Object { $_.ProcessName -match \'^_iu\' -or ($_.Path -and $_.Path -match \'\\\\is-[^\\\\]+\\.tmp\\\\[^\\\\]+\\.tmp$\') }).Count -gt 0; ' +
    '[pscustomobject]@{ running = @($hit); inno = $inno } | ConvertTo-Json -Compress';
}

// The game's own program names (no .exe) from the copy list, for runningScript; common helper names are left out so another game's
// crash handler does not block the move.
const COMMON_EXE = /^(unins\d*|unitycrashhandler(32|64)?|crashreportclient|crashpad_handler|vc_?redist.*|dxsetup|dxwebsetup|ue4prereqsetup.*|uninstall|setup|launcher|7z|7za|python|java|javaw|node)$/i;
function gameExeNames(tree, max = 60) {
  const out = [];
  for (const f of (tree && tree.files) || []) {
    if (!/\.exe$/i.test(f.rel)) continue;
    const n = path.basename(f.rel.replace(/\\/g, '/')).replace(/\.exe$/i, '');
    if (COMMON_EXE.test(n) || out.some((x) => x.toLowerCase() === n.toLowerCase())) continue;
    out.push(n);
    if (out.length >= max) break;
  }
  return out;
}

// ---------- the App's own record ----------

// Rewrites the App's record of this game: its finished history entries (folder, setupBase, downloadDir) and the chosen Play program. Returns
// how many things changed. history and exeChoices are changed in place.
function rewriteRecord({ history = [], exeChoices = {}, key }, pairs) {
  let changed = 0;
  const fix = (o, f) => { if (o[f]) { const v = rewritePath(o[f], pairs); if (v !== o[f]) { o[f] = v; changed++; } } };
  for (const h of history) {
    if (!h || h.status !== 'completed' || String(h.itemKey || h.name) !== String(key)) continue;
    for (const f of ['folder', 'setupBase', 'downloadDir']) fix(h, f);
  }
  if (exeChoices[key]) fix(exeChoices, key);
  return changed;
}

// ---------- start to finish ----------

// The move itself, with every outside action passed in (deps) so the order and the roll-back are tested on any PC:
//   listTree(dir), copyTree(src, dest, tree, { onBytes, cancelled }), verifyCopy(tree, dest), rm(dir), trash(dir),
//   readRegistry(key) -> values, readShortcuts() -> [{ path, target, cwd, args, icon, iconIndex }],
//   applyLinks({ regKey, reg, shortcuts, admin }) -> { ok, cancelled, error }, saveRecord(pairs), progress({ phase, done, total }),
//   cancelled() -> bool, env (for which shortcuts need administrator rights).
// job: { location, regKey, dests: [{ from, to }] } where dests[0] is the game and the rest are its download folders.
// Returns { ok: true, leftovers: [dir] } or { ok: false, error, vars, cancelled }; on failure nothing outside the copies has changed.
async function runMove(job, deps) {
  const d = deps;
  const prog = d.progress || (() => {});
  const keep = { folder: job.location };
  const made = [];
  const undo = async () => { for (const m of made.reverse()) { try { await d.rm(m); } catch (e) { d.log && d.log(`[move] could not delete the copy ${m}: ${e.message}`); } } };
  const trees = [];
  for (const x of job.dests) {
    const t = d.listTree(x.from);
    if (t.links) return { ok: false, error: 'The game folder has linked folders in it, so the ARMGDDN App cannot move it safely.' };
    trees.push(t);
  }
  const total = trees.reduce((n, t) => n + t.bytes, 0);
  let done = 0;
  let last = 0;
  // 1. copy, 2. check the copy
  try {
    for (let i = 0; i < job.dests.length; i++) {
      made.push(job.dests[i].to);
      prog({ phase: 'copy', done, total });
      await d.copyTree(job.dests[i].from, job.dests[i].to, trees[i], {
        cancelled: d.cancelled || (() => false),
        onBytes: (n) => { done += n; const now = Date.now(); if (now - last > 250) { last = now; prog({ phase: 'copy', done, total }); } },
      });
    }
    prog({ phase: 'verify', done: total, total });
    for (let i = 0; i < job.dests.length; i++) {
      const v = d.verifyCopy(trees[i], job.dests[i].to);
      if (!v.ok) {
        d.log && d.log(`[move] the copy of ${job.dests[i].from} does not match: ${v.missing.length} missing, ${v.wrongSize.length} wrong size, ${v.count} files`);
        await undo();
        return { ok: false, error: 'The copy did not match the original, so nothing was changed. The game is still in {folder}.', vars: keep };
      }
    }
  } catch (e) {
    await undo();
    if (e && e.code === 'CANCELLED') return { ok: false, cancelled: true, error: 'Move stopped. The game is still in {folder}.', vars: keep };
    d.log && d.log(`[move] copy failed: ${e && (e.code || e.message)}`);
    if (e && (e.code === 'EACCES' || e.code === 'EPERM')) return { ok: false, error: 'The ARMGDDN App may not write to that folder. Choose another one. The game is still in {folder}.', vars: keep };
    if (e && e.code === 'ENOSPC') return { ok: false, error: 'The drive got full while copying, so nothing was changed. The game is still in {folder}.', vars: keep };
    return { ok: false, error: 'Copying failed, so nothing was changed. The game is still in {folder}.', vars: keep };
  }
  // 3. the registry entry and the shortcuts, in one step
  const pairs = job.dests.map((x) => [x.from, x.to]);
  let reg, shortcuts;
  try {
    reg = planRegistry(await d.readRegistry(job.regKey), [pairs[0]]);
    shortcuts = planShortcuts(await d.readShortcuts(), pairs).slice(0, MAX_SHORTCUTS);
  } catch (e) {
    d.log && d.log(`[move] could not read the install details: ${e.message}`);
    await undo();
    return { ok: false, error: 'Windows\' list of programs could not be read, so nothing was moved. The game is still in {folder}.', vars: keep };
  }
  if (!reg.InstallLocation && !reg['Inno Setup: App Path']) {
    await undo();
    return { ok: false, error: 'Windows\' list of programs does not point at this folder, so nothing was moved. The game is still in {folder}.', vars: keep };
  }
  const admin = regNeedsAdmin(job.regKey) || shortcuts.some((s) => shortcutNeedsAdmin(s.path, d.env || {}));
  prog({ phase: 'fix', admin });
  const r = await d.applyLinks({ regKey: job.regKey, reg, shortcuts, admin });
  if (!r || !r.ok) {
    d.log && d.log(`[move] registry/shortcuts step ${r && r.cancelled ? 'declined' : 'failed'}: ${(r && r.error) || ''}`);
    await undo();
    if (r && r.cancelled) return { ok: false, cancelled: true, error: 'Windows did not get your OK, so nothing was moved. The game is still in {folder}.', vars: keep };
    return { ok: false, error: 'Windows\' list of programs could not be updated, so nothing was moved. The game is still in {folder}.', vars: keep };
  }
  // 4. the App's own record. From here on the game runs from the new folder.
  let recordOk = true;
  try { await d.saveRecord(pairs); } catch (e) { recordOk = false; d.log && d.log(`[move] could not save the App's record: ${e.message}`); }
  // 5. the old folders to the Recycle Bin (kept when the record could not be saved: the chosen Play program may still point there)
  const leftovers = [];
  prog({ phase: 'cleanup' });
  for (const x of job.dests) {
    if (!recordOk) { leftovers.push(x.from); continue; }
    try { await d.trash(x.from); } catch (e) { leftovers.push(x.from); d.log && d.log(`[move] old folder not sent to the Recycle Bin: ${e.message}`); }
  }
  return { ok: true, dest: job.dests[0].to, leftovers, shortcuts: shortcuts.length, admin };
}

// ---------- Windows: running the scripts ----------

// Runs a PowerShell script, optionally as administrator through one UAC prompt, and gives back { code, out }. code 1223 = the member said
// No (Windows' "cancelled by the user"). The elevated window is hidden; the result comes back by its exit code.
function elevatedCommand(script) {
  const { encodeCommand } = require('./setupFix');
  const inner = ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', encodeCommand(script)].map((a) => "'" + a + "'").join(',');
  return `try { $p = Start-Process powershell -Verb RunAs -Wait -PassThru -WindowStyle Hidden -ArgumentList ${inner}; exit $p.ExitCode } catch { exit 1223 }`;
}
function runPowerShell(script, { admin = false, timeoutMs = 120000, spawn = require('child_process').spawn } = {}) {
  const { encodeCommand } = require('./setupFix');
  const args = admin ? ['-NoProfile', '-NonInteractive', '-Command', elevatedCommand(script)] : ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodeCommand(script)];
  return new Promise((resolve) => {
    let out = '';
    let done = false;
    const fin = (v) => { if (!done) { done = true; resolve(v); } };
    let p;
    try { p = spawn('powershell.exe', args, { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { return fin({ code: -1, out: '' }); }
    const t = setTimeout(() => { try { p.kill(); } catch (e) { } fin({ code: -2, out }); }, timeoutMs);
    p.stdout.on('data', (b) => { out += String(b); });
    p.on('error', () => { clearTimeout(t); fin({ code: -1, out }); });
    p.on('close', (code) => { clearTimeout(t); fin({ code, out }); });
  });
}

// The registry + shortcuts step on Windows. resultFile lets the elevated script say what went wrong.
async function applyLinksWindows({ regKey, reg, shortcuts, admin }, { tmpDir = require('os').tmpdir(), run = runPowerShell } = {}) {
  const resultFile = path.join(tmpDir, `armgddn-move-${process.pid}-${Date.now()}.json`);
  const script = fixScript({ regKey, reg, shortcuts, resultFile });
  const r = await run(script, { admin, timeoutMs: 10 * 60 * 1000 });
  let detail = '';
  try { const j = JSON.parse(fs.readFileSync(resultFile, 'utf8').replace(/^\uFEFF/, '')); detail = j && j.error ? String(j.error) : ''; } catch (e) { /* none written */ }
  try { fs.unlinkSync(resultFile); } catch (e) { }
  if (r.code === 0) return { ok: true };
  if (r.code === 1223) return { ok: false, cancelled: true };
  return { ok: false, error: detail || `PowerShell exit ${r.code}` };
}

module.exports = {
  REG_VALUES, MAX_SHORTCUTS, insideWin, driveOf, rewritePath, regKeyOf, regNeedsAdmin, planRegistry, planShortcuts, shortcutNeedsAdmin, movableFolder,
  destFor, archiveOffer, blocker, listTree, copyTree, verifyCopy, fixScript, readRegScript, runningScript, gameExeNames, rewriteRecord, runMove,
  elevatedCommand, runPowerShell, applyLinksWindows,
};
