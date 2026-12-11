'use strict';
// Tidy up automatically (George, Dec 11 2026). The manual My Games › Free up space (7.13.0) made automatic, as an option that is off by default:
// Settings › Downloads › Tidy up automatically: Off / After I've installed and played a game / Only when the drive is low on space (under X GB).
// Windows only. It deletes the same files Free up space moves to the Recycle Bin (the download's top-level archives, myGames.findArchives),
// but deletes them for good: the Recycle Bin would not give the space back. Each removal is logged, listed in My Games under "Tidied up" and
// shown as a short notice.
//
// THE RULE is tidyCheck() below, the one place that decides whether a game's archives may go. It is stricter than Free up space, never looser.
// A game is tidied only when every line holds:
//   1. Windows, and the game is in the App's download history.
//   2. Not marked "Keep downloaded files" in My Games.
//   3. Windows lists it as installed (an Uninstall entry matched to it, as Free up space requires).
//   4. Played at least once with My Games › Play.
//   5. Played after its latest setup run, and no setup was opened from the App for it in the last 2 hours (an installer may still run).
//   6. It ran: its program was seen running for 10 minutes in one go, or the last Play was over 24 hours ago (time to find out it works).
//   7. It is not running now.
//   8. Its last unpack did not fail (the archives may be needed to unpack it again).
//   9. No download of it is in the Downloads list in any state but finished or cancelled (an update, patch or repair counts; matched by
//      title, history id, item key and folder).
//  10. No file check and no "Extract again" is running for it.
//  11. No update for it is waiting: the App's update check ran successfully in the last 12 hours (it is run first when not) and does not list
//      it, unless the newest version it names is already downloaded. Unknown = not tidied.
//  12. Archives were found, every one inside the member's download or extract folder, each a plain file with an archive name.
//  13. The game is not installed into, or run from, a folder that holds the archives (those files could be the game's own data).
//  14. Every extra rule added with addRule() agrees (kept for "copy finished downloads to other PCs on the home network", built separately).
// And for each run: nothing at all is being downloaded, checked or unpacked (whenDone.anythingBusy), and runs are at least a minute apart.
//
// When it runs: 3 minutes after the App starts, 30 seconds after a game started with Play closes, and 30 seconds after the setting is
// changed. Never in a loop.
const fs = require('fs');
const path = require('path');
const ctx = require('./context');
const { logToFile } = require('./log');
const space = require('../spaceCheck');
const myGames = require('./myGames');
const whilePlaying = require('./whilePlaying');

const MODES = ['off', 'played', 'lowspace'];
const GB = 1024 * 1024 * 1024;
const MIN_FREE_CHOICES = [10, 20, 50, 100, 200, 500];
const HOUR = 60 * 60 * 1000;
const RULES = {
  setupQuietMs: 2 * HOUR,          // 5: no setup opened in this long
  ranMs: 10 * 60 * 1000,           // 6: seen running this long in one go...
  playedAgoMs: 24 * HOUR,          // 6: ...or last played this long ago
  updatesFreshMs: 12 * HOUR,       // 11: the update check's answer is used for this long
  minGapMs: 60 * 1000,             // runs at least this far apart
  startDelayMs: 3 * 60 * 1000,
  afterGameMs: 30 * 1000,
  afterSettingMs: 30 * 1000,
};
const FINISHED = new Set(['completed', 'cancelled']);

function mode(settings = ctx.settings) { const m = settings && settings.autoTidy; return MODES.includes(m) ? m : 'off'; }
function minFreeGB(settings = ctx.settings) { const n = Math.round(Number(settings && settings.autoTidyMinFreeGB)); return Number.isFinite(n) && n > 0 ? Math.min(Math.max(n, 1), 100000) : 50; }
function normalize(settings) {
  if (!settings || typeof settings !== 'object') return;
  settings.autoTidy = mode(settings);
  settings.autoTidyMinFreeGB = minFreeGB(settings);
}

// The same game, judged by its title without version or "-ARMGDDN" ("Game v123 -ARMGDDN", "Game v100-200_Update_Patch"). Wide on purpose:
// a match only ever keeps files.
function titleKey(name) {
  const n = String(name || '').replace(/_/g, ' ').replace(/\s+v(?:er\.?\s*)?\d.*$/i, '');   // everything from the version on
  const core = myGames.coreWords(n).join(' ');
  return core || myGames.titleWords(n).join(' ');
}
function sameTitle(a, b) {
  const x = titleKey(a), y = titleKey(b);
  if (!x || !y) return false;
  if (x === y) return true;
  return (x.length >= 6 && y.startsWith(x + ' ')) || (y.length >= 6 && x.startsWith(y + ' '));
}
function lower(p) { try { return path.resolve(String(p)).toLowerCase(); } catch (e) { return ''; } }
function sameOrInside(a, b) { const x = lower(a), y = lower(b); return !!x && !!y && (x === y || myGames.inside(x, y)); }

// Extra rules (each fn(game, env) returns '' to allow, or a short reason to keep the files).
const extraRules = [];
function addRule(fn) { if (typeof fn === 'function') extraRules.push(fn); }

// THE eligibility rule (see the top of this file). g: a game from myGames.listGames (with its hidden entry, location and rawLaunchers).
// env: { platform, now, files, roots, entries, active, checking, extracting, updates, downloadedNames, playing, runMs, rules }.
// Returns { ok: true } or { ok: false, why }.
function tidyCheck(g, env = {}) {
  const no = (why) => ({ ok: false, why });
  const now = Number(env.now) || Date.now();
  if ((env.platform || process.platform) !== 'win32') return no('not-windows');
  if (!g || !g.key || !g.entry) return no('not-in-history');
  if (g.keep) return no('keep');
  if (!g.uninstallName) return no('not-installed');
  const played = Number(g.lastPlayed) || 0;
  if (!played) return no('never-played');
  const entries = (Array.isArray(env.entries) && env.entries.length ? env.entries : [g.entry]).filter(Boolean);
  const setupAt = Math.max(0, ...entries.map((e) => Number(e.setupOpenedAt) || 0));
  if (setupAt && played <= setupAt) return no('setup-after-play');
  if (setupAt && now - setupAt < RULES.setupQuietMs) return no('setup-recent');
  if (!((Number(env.runMs) || 0) >= RULES.ranMs || now - played >= RULES.playedAgoMs)) return no('too-soon');
  if (env.playing && (env.playing === g.name || sameTitle(env.playing, g.name))) return no('playing');
  if (entries.some((e) => e.extractionError)) return no('unpack-failed');
  const files = Array.isArray(env.files) ? env.files : [];
  const dirs = [...new Set(files.map((f) => path.dirname(String(f.path))))];
  const ids = new Set(entries.map((e) => String(e.id || '')).filter(Boolean));
  for (const d of Array.isArray(env.active) ? env.active : []) {
    if (!d || FINISHED.has(String(d.status || '').toLowerCase())) continue;
    if (ids.has(String(d.id || '')) || (d.itemKey && String(d.itemKey) === g.key) || sameTitle(d.name, g.name)
      || [d.downloadDir, d.extractedTo, d.openDir].some((p) => p && dirs.some((x) => sameOrInside(p, x) || sameOrInside(x, p)))) return no('download-in-list');
  }
  const has = (set) => [...ids].some((id) => set && typeof set.has === 'function' && set.has(id));
  if (has(env.checking)) return no('check-running');
  if (has(env.extracting)) return no('extract-running');
  if (!Array.isArray(env.updates)) return no('updates-unknown');
  const got = new Set((env.downloadedNames || []).map((n) => String(n).toLowerCase()));
  if (env.updates.some((u) => u && (String(u.name || '') === g.name || sameTitle(u.name, g.name)) && !got.has(String(u.latestFolder || '').toLowerCase()))) return no('update-waiting');
  if (!files.length) return no('no-archives');
  const roots = (env.roots || []).filter(Boolean);
  if (!files.every((f) => f && f.path && myGames.removable(f.path, roots))) return no('outside-folders');
  if (!files.every((f) => myGames.ARCHIVE_RE.test(path.basename(String(f.path))))) return no('not-an-archive');
  if (g.location && dirs.some((d) => sameOrInside(g.location, d) || sameOrInside(d, g.location))) return no('installed-in-download-folder');
  const targets = (g.rawLaunchers || []).map((l) => l && l.target).concat(g.exe ? [g.exe] : []).filter(Boolean);
  if (targets.some((t) => dirs.some((d) => lower(path.dirname(String(t))) === lower(d)))) return no('runs-from-download-folder');
  for (const fn of (env.rules || extraRules)) {
    let r = '';
    try { r = fn(g, env); } catch (e) { r = 'rule-failed'; }
    if (r) return no('rule:' + String(r));
  }
  return { ok: true };
}

// Which games to tidy, in order (oldest played first). items: [{ g, files, bytes, ok }]. Low space: per drive, only while that drive is under
// the member's minimum, counting what each game frees. driveOf(dir) -> { key, probe }, freeOf(probe) -> bytes (-1 when unknown).
function plan(items, { mode: m, minFreeBytes = 50 * GB, driveOf = (d) => space.driveOf(d), freeOf = (p) => space.freeBytes(p) } = {}) {
  const ok = (items || []).filter((i) => i && i.ok && i.bytes > 0).sort((a, b) => (Number(a.g.lastPlayed) || 0) - (Number(b.g.lastPlayed) || 0));
  if (m === 'played') return ok;
  if (m !== 'lowspace') return [];
  const drives = new Map();
  const out = [];
  for (const i of ok) {
    const dv = driveOf(path.dirname(String(i.files[0].path)));
    if (!dv || !dv.key) continue;
    if (!drives.has(dv.key)) drives.set(dv.key, { free: freeOf(dv.probe) });
    const d = drives.get(dv.key);
    if (!(d.free >= 0) || d.free >= minFreeBytes) continue;     // unknown, or already enough room
    out.push({ ...i, drive: dv });
    d.free += i.bytes;
  }
  return out;
}

// Deletes one game's archives for good. Each file is looked at again right before: a plain file (no link), an archive name, inside the folders.
async function deleteFiles(files, roots, { fsx = fs } = {}) {
  let bytes = 0, n = 0;
  const failed = [];
  for (const f of files) {
    try {
      const st = fsx.lstatSync(f.path);
      if (!st.isFile() || st.isSymbolicLink() || !myGames.ARCHIVE_RE.test(path.basename(f.path)) || !myGames.removable(f.path, roots)) { failed.push(f.path); continue; }
      await fsx.promises.unlink(f.path);
      bytes += st.size; n++;
    } catch (e) { failed.push(f.path); logToFile(`[auto-tidy] could not delete ${path.basename(f.path)}: ${e.message}`); }
  }
  return { bytes, files: n, failed };
}

// What the App knows from its own update check (ipcHelp.checkGameUpdates calls noteUpdates with every successful answer).
const updatesSeen = { at: 0, list: null };
let updateChecker = null;
function noteUpdates(list, now = Date.now()) { updatesSeen.at = now; updatesSeen.list = Array.isArray(list) ? list.slice() : []; }
function setUpdateChecker(fn) { updateChecker = typeof fn === 'function' ? fn : null; }
async function knownUpdates(now = Date.now()) {
  if (updatesSeen.list && now - updatesSeen.at < RULES.updatesFreshMs) return updatesSeen.list;
  if (!updateChecker) return null;
  try { const r = await updateChecker(); if (r && r.ok) return updatesSeen.list; } catch (e) { }
  return null;
}

// The live state tidyCheck needs, read from the running App.
function liveEnv() {
  const s = ctx.settings || {};
  let extracting = new Set();
  try { extracting = require('./extractAgain').runningIds(); } catch (e) { }
  return {
    platform: process.platform,
    roots: [s.downloadPath, s.extractFolder].filter(Boolean),
    active: Array.from((ctx.activeDownloads && ctx.activeDownloads.values()) || []),
    checking: ctx.hashChecksRunning instanceof Map ? new Set(ctx.hashChecksRunning.keys()) : new Set(),
    extracting,
    playing: whilePlaying.state.game || '',
    downloadedNames: (ctx.downloadHistory || []).filter((h) => h && h.status === 'completed' && h.name).map((h) => String(h.name)),
  };
}
function anythingBusy() {
  try { return require('./whenDone').anythingBusy(Array.from((ctx.activeDownloads && ctx.activeDownloads.values()) || []), ctx.hashChecksRunning ? ctx.hashChecksRunning.size : 0) || require('./extractAgain').runningIds().size > 0; } catch (e) { return true; }
}

// Every game with its archives and the verdict. deps (tests): source, env, now.
async function assess({ source = myGames.getTidySource(), env = liveEnv(), now = Date.now(), updates } = {}) {
  if (!source) return [];
  const games = await source.games();
  const runs = source.runs ? source.runs() : {};
  const history = Array.isArray(env.history) ? env.history : (ctx.downloadHistory || []);
  const s = ctx.settings || {};
  return games.map((g) => {
    const files = g.entry ? myGames.findArchives(g.entry, env.downloadPath !== undefined ? env.downloadPath : s.downloadPath) : [];
    const entries = history.filter((h) => h && h.status === 'completed' && String(h.itemKey || h.name) === g.key);
    const verdict = tidyCheck(g, { ...env, now, files, entries, updates, runMs: Number(runs[g.key]) || 0 });
    return { g, files, bytes: files.reduce((n, f) => n + (Number(f.size) || 0), 0), ok: verdict.ok, why: verdict.why || '' };
  });
}

const state = { running: false, lastRun: 0, timer: null };

// One run. reason: 'start' | 'game closed' | 'setting' | 'preview'. dryRun: work out what would go, delete nothing (the Settings line).
// deps (tests): source, env, now, busy, updates, send, driveOf, freeOf, fsx, settings.
async function run(reason, deps = {}) {
  const settings = deps.settings || ctx.settings || {};
  const m = mode(settings);
  const now = deps.now || Date.now();
  const say = (t) => { if (!deps.dryRun) logToFile('[auto-tidy] ' + t); };
  if ((deps.env ? deps.env.platform : process.platform) !== 'win32') return { ok: false, why: 'not-windows' };
  if (m === 'off' && !deps.dryRun) return { ok: false, why: 'off' };
  if (state.running) { say(`${reason}: skipped, a run is going`); return { ok: false, why: 'running' }; }
  if (!deps.dryRun && now - state.lastRun < RULES.minGapMs) { say(`${reason}: skipped, ran less than a minute ago`); return { ok: false, why: 'too-soon' }; }
  const busy = deps.busy !== undefined ? deps.busy : anythingBusy();
  if (busy) { say(`${reason}: skipped, a download, check or unpack is running`); return { ok: false, why: 'busy' }; }
  state.running = true;
  if (!deps.dryRun) state.lastRun = now;
  try {
    const updates = deps.updates !== undefined ? deps.updates : await knownUpdates(now);
    if (!Array.isArray(updates)) { say(`${reason}: skipped, the update check did not answer (a game with an update waiting is never tidied)`); return { ok: false, why: 'updates-unknown' }; }
    const env = deps.env || liveEnv();
    const items = await assess({ source: deps.source, env, now, updates });
    const minFreeBytes = minFreeGB(settings) * GB;
    const todo = plan(items, { mode: deps.dryRun && m === 'off' ? 'played' : m, minFreeBytes, driveOf: deps.driveOf, freeOf: deps.freeOf });
    if (deps.dryRun) return { ok: true, games: todo.length, bytes: todo.reduce((n, i) => n + i.bytes, 0) };
    const done = [];
    for (const i of todo) {
      // Looked at again right before: anything started since the plan was made keeps the files.
      if ((deps.busy !== undefined ? deps.busy : anythingBusy())) { say('stopped: a download, check or unpack started'); break; }
      const fresh = deps.env || liveEnv();
      const entries = (fresh.history || ctx.downloadHistory || []).filter((h) => h && h.status === 'completed' && String(h.itemKey || h.name) === i.g.key);
      const runs = (deps.source || myGames.getTidySource()).runs ? (deps.source || myGames.getTidySource()).runs() : {};
      const again = tidyCheck(i.g, { ...fresh, now: deps.now || Date.now(), files: i.files, entries, updates, runMs: Number(runs[i.g.key]) || 0 });
      if (!again.ok) { say(`${i.g.name}: kept (${again.why})`); continue; }
      if (m === 'lowspace' && i.drive) {
        const free = (deps.freeOf || space.freeBytes)(i.drive.probe);
        if (free >= minFreeBytes) continue;                      // an earlier game already made enough room on this drive
      }
      const r = await deleteFiles(i.files, fresh.roots, { fsx: deps.fsx });
      logToFile(`[auto-tidy] ${i.g.name}: deleted ${r.files} of ${i.files.length} archive file(s), ${r.bytes} bytes (${m === 'lowspace' ? 'drive under ' + minFreeGB(settings) + ' GB free' : 'installed and played'}; ${reason})`);
      if (r.files) done.push({ key: i.g.key, name: i.g.name, bytes: r.bytes, files: r.files, at: deps.now || Date.now(), why: m });
    }
    if (done.length) {
      const source = deps.source || myGames.getTidySource();
      try { if (source && source.noteTidied) source.noteTidied(done); } catch (e) { logToFile(`[auto-tidy] could not save the Tidied up list: ${e.message}`); }
      const freed = done.reduce((n, d) => n + d.bytes, 0);
      const note = { freed, names: done.map((d) => d.name) };
      if (deps.send) deps.send(note);
      else try { if (ctx.nativeWindow && !ctx.nativeWindow.isDestroyed()) ctx.nativeWindow.webContents.send('native:autoTidy', note); } catch (e) { }
    } else say(`${reason}: nothing to tidy (${items.length} game(s) looked at)`);
    return { ok: true, done };
  } catch (e) {
    logToFile(`[auto-tidy] ${reason} failed: ${e.message}`);
    return { ok: false, why: 'error' };
  } finally { state.running = false; }
}

function later(reason, ms) {
  if (state.timer) clearTimeout(state.timer);
  state.timer = setTimeout(() => { state.timer = null; run(reason).catch(() => { }); }, ms);
  try { state.timer.unref(); } catch (e) { }
}

// Called once from main.js after the history is loaded.
function start() {
  whilePlaying.setWatchWanted(() => mode() !== 'off');
  whilePlaying.onGameEnded(() => { if (mode() !== 'off') later('game closed', RULES.afterGameMs); });
  if (process.platform === 'win32' && mode() !== 'off') later('start', RULES.startDelayMs);
}
function settingChanged() { if (process.platform === 'win32' && mode() !== 'off') later('setting', RULES.afterSettingMs); }

function register() {
  const { ipcMain } = require('electron');
  // Settings › Downloads: what Tidy up automatically would delete now, with the mode the member picked.
  ipcMain.handle('auto-tidy-preview', async () => {
    if (process.platform !== 'win32') return { ok: false };
    const r = await run('preview', { dryRun: true });
    return r.ok ? { ok: true, games: r.games, bytes: r.bytes } : { ok: false, why: r.why };
  });
}

module.exports = { MODES, MIN_FREE_CHOICES, RULES, mode, minFreeGB, normalize, tidyCheck, addRule, plan, deleteFiles, run, assess, noteUpdates, setUpdateChecker, knownUpdates, sameTitle, titleKey, start, settingChanged, register, state, updatesSeen };
