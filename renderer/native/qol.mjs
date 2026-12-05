// Member quality-of-life helpers (George, Dec 4 2026): the download queue order, Pause all / Resume all, what to do when everything is done,
// "New since your last visit", "More like this", My Games' last played and space used, and "Send to a friend". Pure functions, tested in
// test/nativeQol.test.js; app.mjs draws them.
import { downloadState, finishingStage, categoriesOf, cleanTitle, looseKey, isHiddenItem } from './format.mjs';

// ---------------------------------------------------------------- 1. the download queue
// Downloads that are not finished (running, paused or waiting), highest priority first. A download's priority is the rank the App's scheduler uses to
// hand out free connections (main/scheduler.js); ties keep the order the downloads were started in.
export function queueOrder(list) {
  const all = (Array.isArray(list) ? list : []).map((d, i) => ({ d, i })).filter(({ d }) => d && downloadState(d).group !== 'done');
  all.sort((a, b) => (Number(b.d.userPriority) || 0) - (Number(a.d.userPriority) || 0) || a.i - b.i);
  return all.map(({ d }) => d);
}
// The new order of ids after moving one: 'first', 'up' or 'down'. Unknown ids or moves past the ends change nothing.
export function moveInQueue(ids, id, where) {
  const out = (Array.isArray(ids) ? ids : []).map(String);
  const i = out.indexOf(String(id));
  if (i < 0) return out;
  const j = where === 'first' ? 0 : where === 'up' ? i - 1 : where === 'down' ? i + 1 : i;
  if (j < 0 || j >= out.length || j === i) return out;
  const [x] = out.splice(i, 1);
  out.splice(j, 0, x);
  return out;
}
// Which downloads Pause all and Resume all act on. One that is being checked or unpacked has nothing left to pause.
export function pauseAllTargets(list) {
  return queueOrder(list).filter((d) => String(d.status || '').toLowerCase() !== 'paused' && !d.paused && !finishingStage(d)).map((d) => d.id);
}
export function resumeAllTargets(list) {
  return queueOrder(list).filter((d) => String(d.status || '').toLowerCase() === 'paused' || d.paused).map((d) => d.id);
}

// ---------------------------------------------------------------- 3. new since your last visit
// Each library folder remembers when the member last opened it; titles the library first saw after that are NEW for the whole visit.
// A folder never opened before has no baseline (0), so nothing is NEW there: the first look is not a flood of badges.
export const SEEN_KEY = 'native.lastSeen';
export function seenStamp(item) {
  const t = Date.parse(String((item && (item.firstSeenAt || '')) || ''));
  return Number.isFinite(t) ? t : 0;
}
export function isNewSince(item, baseline) {
  const b = Number(baseline) || 0;
  return b > 0 && !(item && item.isHidden) && seenStamp(item) > b;
}
export function countNew(items, baseline) {
  return (Array.isArray(items) ? items : []).filter((it) => isNewSince(it, baseline)).length;
}
// The stored map, cleaned: only numbers, at most 200 folders (the most recently opened kept).
export function parseSeen(raw) {
  let o = {};
  try { o = JSON.parse(String(raw || '{}')); } catch (e) { o = {}; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
  const ok = Object.entries(o).filter(([k, v]) => typeof k === 'string' && k.length < 400 && Number.isFinite(Number(v)) && Number(v) > 0);
  ok.sort((a, b) => Number(b[1]) - Number(a[1]));
  return Object.fromEntries(ok.slice(0, 200).map(([k, v]) => [k, Number(v)]));
}

// ---------------------------------------------------------------- 4. more like this
// Titles in the same library that share the most Steam genres with this one. A genre most of the library has ("Indie", "Action") counts for little,
// a rare one for a lot (log of how rare it is); a title needs at least one shared genre that fewer than a quarter of the library has, or two shared genres.
// The title itself, anything already downloaded on this PC and folders without genres are left out.
export function moreLikeThis(item, siblings, { remote = '', downloaded = [], limit = 8 } = {}) {
  const mine = new Set(categoriesOf(item || {}, remote));
  if (!item || !mine.size) return [];
  const pool = (Array.isArray(siblings) ? siblings : []).filter((it) => it && it.isDir && !isHiddenItem(it) && it.name !== item.name);
  const have = new Set((downloaded || []).map((n) => looseKey(cleanTitle(String(n || '')))).filter(Boolean));
  const count = new Map();
  for (const it of pool) for (const c of new Set(categoriesOf(it, remote))) count.set(c, (count.get(c) || 0) + 1);
  const n = Math.max(1, pool.length);
  const weight = (c) => Math.log((n + 1) / ((count.get(c) || 0) + 1));
  const scored = [];
  for (const it of pool) {
    if (have.has(looseKey(cleanTitle(it.name)))) continue;
    const shared = [...new Set(categoriesOf(it, remote))].filter((c) => mine.has(c));
    if (!shared.length) continue;
    const rare = shared.some((c) => (count.get(c) || 0) < n / 4);
    if (!rare && shared.length < 2) continue;
    const score = shared.reduce((t, c) => t + weight(c), 0);
    scored.push({ it, score, shared });
  }
  scored.sort((a, b) => b.score - a.score || (Number(b.it.downloadCount) || 0) - (Number(a.it.downloadCount) || 0) || String(a.it.name).localeCompare(String(b.it.name)));
  return scored.slice(0, Math.max(0, limit)).map(({ it, shared }) => ({ item: it, shared }));
}

// ---------------------------------------------------------------- 5. My Games: last played and space used
// The space a game takes: the larger of its download folder on disk and what Windows says the installed game takes (a setup installs elsewhere).
export function spaceOf(g) { return Math.max(Number(g && g.size) || 0, Number(g && g.installedSize) || 0); }
export function totalSpace(games) { return (Array.isArray(games) ? games : []).filter((g) => g && !g.gone).reduce((t, g) => t + spaceOf(g), 0); }
// Sorts: 'downloaded' (newest download first, the order the list comes in), 'played' (last played first; never played last, newest download first
// among those), 'size' (biggest first), 'unplayed' (never played first, then the longest ago: what can go when the drive is full).
export function sortGames(games, by) {
  const list = (Array.isArray(games) ? games : []).map((g, i) => ({ g, i }));
  const played = (x) => Number(x.g.lastPlayed) || 0;
  if (by === 'played') list.sort((a, b) => played(b) - played(a) || a.i - b.i);
  else if (by === 'size') list.sort((a, b) => spaceOf(b.g) - spaceOf(a.g) || a.i - b.i);
  else if (by === 'unplayed') list.sort((a, b) => (played(a) === 0 ? 0 : 1) - (played(b) === 0 ? 0 : 1) || played(a) - played(b) || spaceOf(b.g) - spaceOf(a.g) || a.i - b.i);
  else list.sort((a, b) => a.i - b.i);
  return list.map((x) => x.g);
}
// "Played 3 days ago", "Played today", "Not played from the App yet".
export function playedText(ms, now = Date.now()) {
  const t = Number(ms) || 0;
  if (!t) return 'Not played from the App yet';
  const days = Math.floor((startOfDay(now) - startOfDay(t)) / 86400000);
  if (days <= 0) return 'Played today';
  if (days === 1) return 'Played yesterday';
  if (days < 60) return 'Played {n} days ago';
  return 'Played on {date}';
}
function startOfDay(ms) { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); }
export function playedDays(ms, now = Date.now()) { return Math.floor((startOfDay(now) - startOfDay(Number(ms) || 0)) / 86400000); }

// ---------------------------------------------------------------- 6. send to a friend
// A game sent through Friends is an ordinary message (the site takes links out of messages), in a shape the chat recognises and turns into a card
// with an Open button: "🎮 Game: <title> [<library>]", then the member's own note on the next line.
export const SHARE_SECTIONS = ['PC Games', 'PCVR Games', 'Testing'];
export function gameShareText(item, remote, note) {
  const title = cleanTitle(String((item && item.name) || '')).replace(/[[\]\n]/g, ' ').trim().slice(0, 200);
  if (!title || !SHARE_SECTIONS.includes(remote)) return '';
  const n = String(note || '').trim().slice(0, 700);
  return '🎮 Game: ' + title + ' [' + remote + ']' + (n ? '\n' + n : '');
}
export function parseGameShare(text) {
  const m = /^🎮 Game: (.+?) \[(PC Games|PCVR Games|Testing)\](?:\n([\s\S]*))?$/.exec(String(text || ''));
  return m ? { title: m[1], remote: m[2], note: (m[3] || '').trim() } : null;
}

// ---------------------------------------------------------------- 7. VR runtime check (Dec 5 2026, main/vrRuntime.js)
// What a PCVR game's page shows for the PC's active OpenXR runtime: 'checking', 'ok' (SteamVR: one small line), 'warn' (anything else or
// none: the card with how to switch), or 'hide' (not Windows, or the check failed: nothing, rather than a wrong warning).
// Only PCVR game pages show it, so members are not told about VR on every page.
export function showsVrRuntime(remote, platform) { return remote === 'PCVR Games' && platform === 'win32'; }
export function vrRuntimeState(r) {
  if (r == null) return { kind: 'checking' };
  if (!r.ok || r.windows === false) return { kind: 'hide' };
  const name = String(r.name || 'none found');
  if (r.steamvr) return { kind: 'ok', name };
  return { kind: 'warn', name, none: name === 'none found', fromEnv: r.source === 'env' };
}
