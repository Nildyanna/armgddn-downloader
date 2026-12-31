// Looks, the page's half without any drawing (docs/LOOKS.md): what a look may ask for, and what it is told. Everything a look sends passes parseRequest;
// anything not on the list, or not shaped as expected, is dropped. The look only ever names a title by a short key the App handed out.
import { categoryCounts, categoriesOf, VR_MODS, vrModCount, homeItem, cleanTitle, formatSize, buildNumber, gamePlatform, canDownload, collectionCoverPath, isHiddenItem, isPatchFolder, releaseYear, shapeFor, stubNotice, fileSuffix, downloadActions, finishingText, finishingStage, etaShown, bytesDone, downloadPlace, downloadState, isPasswordFolder, isReadableText, parseSpeed, retryStatusText } from './format.mjs';
import { isNewSince } from './qol.mjs';

export const LOOK_KEY = 'native.look';               // the chosen look
export const TRYING_KEY = 'native.lookTrying';       // set while a look starts; still there at the next start = it took the App down
export const MAX_TITLES = 6000;
export const MAX_COVERS_ASKED = 60;
// Pages a look may draw itself. Every other page is the App's own.
export const LOOK_VIEWS = ['home', 'library', 'mylist', 'downloads'];
export const APP_VIEWS = ['settings', 'mygames', 'requests', 'inbox', 'friends', 'tools', 'wiki', 'badges', 'mymonth', 'home', 'library', 'mylist', 'downloads'];   // the last four: the App's own version of a page the look draws
const ACTIONS = ['pause', 'resume', 'cancel', 'retry', 'openFolder', 'openSetup'];

const str = (v, n) => (typeof v === 'string' && v.length <= n ? v : null);
const key = (v) => (typeof v === 'string' && /^[a-z]\d{1,7}$/.test(v) ? v : null);
const CHECK = {
  ready: () => ({}),
  beat: (m) => (Number.isFinite(m.fps) ? { fps: Math.max(0, Math.min(500, m.fps)) } : {}),
  covers: (m) => { const ks = Array.isArray(m.ks) ? m.ks.slice(0, MAX_COVERS_ASKED).map(key).filter(Boolean) : []; const w = Math.round(Number(m.w)); return ks.length ? { ks, w: Math.max(80, Math.min(960, Number.isFinite(w) ? w : 460)) } : null; },
  title: (m) => (key(m.k) ? { k: m.k } : null),
  find: (m) => (str(m.q, 100) != null ? { q: m.q.trim() } : null),
  keep: (m) => (str(m.data, 2000) != null ? { data: m.data } : null),
  view: (m) => (LOOK_VIEWS.includes(m.view) ? { view: m.view } : null),
  page: (m) => (APP_VIEWS.includes(m.view) ? { view: m.view } : null),
  section: (m) => (str(m.id, 60) ? { id: m.id } : null),
  open: (m) => (key(m.k) ? { k: m.k } : null),
  up: (m) => (Number.isInteger(m.i) && m.i >= -1 && m.i < 40 ? { i: m.i } : null),
  back: () => ({}),
  forward: () => ({}),
  mode: (m) => (typeof m.light === 'boolean' ? { light: m.light } : null),
  retry: () => ({}),
  anim: () => ({}),
  details: (m) => (key(m.k) ? { k: m.k } : null),
  list: (m) => (key(m.k) ? { k: m.k } : null),
  download: (m) => (key(m.k) ? { k: m.k } : null),
  read: (m) => (key(m.k) ? { k: m.k } : null),
  password: (m) => (key(m.k) ? { k: m.k } : null),
  goto: (m) => (key(m.k) ? { k: m.k } : null),
  watch: (m) => (str(m.q, 100) != null && m.q.trim().length >= 3 ? { q: m.q.trim() } : null),
  watchlist: () => ({}),
  copylink: (m) => (key(m.k) ? { k: m.k } : null),
  downloadall: () => ({}),
  speed: (m) => (Number.isFinite(m.n) && m.n >= 0 ? { n: parseSpeed(m.n) } : null),
  dl: (m) => (key(m.k) && ACTIONS.includes(m.act) ? { k: m.k, act: m.act } : null),
};
// These change something or leave the look, so they count only straight after a click or key press in the window.
const CLICKED = new Set(['list', 'download', 'dl', 'details', 'page', 'anim', 'read', 'password', 'goto', 'watch', 'watchlist', 'copylink', 'downloadall', 'speed']);
export function parseRequest(m) {
  if (!m || typeof m !== 'object' || typeof m.t !== 'string' || !Object.prototype.hasOwnProperty.call(CHECK, m.t)) return null;
  const v = CHECK[m.t](m);
  return v ? { ...v, t: m.t, needsClick: CLICKED.has(m.t) } : null;
}
// At most `max` messages in any second; the rest are dropped.
export function limiter(max = 60) {
  let at = 0, n = 0;
  return (now) => { if (now - at >= 1000) { at = now; n = 0; } return ++n <= max; };
}

// Keys: 't12' for a title, 'd3' for a download. The same thing keeps its key for as long as the look runs.
export function keyBook() {
  const byId = new Map(), byKey = new Map(); let n = 0;
  return {
    of(letter, id, value) { const full = letter + '|' + id; let k = byId.get(full); if (!k) { k = letter + (++n); byId.set(full, k); } byKey.set(k, value); return k; },
    get: (k) => byKey.get(k),
  };
}

const time = (v) => { const t = v ? new Date(v).getTime() : 0; return Number.isFinite(t) && t > 315532800000 ? t : 0; };
const isGames = (remote) => ['PC Games', 'PCVR Games', 'Testing'].includes(remote);
export const coverOf = (remote, folder, it) => (it.coverArt && it.coverArt.cover && it.coverArt.cover.url) || collectionCoverPath(remote, folder, it) || '';

// The titles of one page as the look gets them: plain words and numbers, never an address or a path.
// A file's name with the part that tells the pieces apart. Most names still end in it after cleanTitle; only a tagged one ("A Game -ARMGDDN.part2.rar") lost it.
function rowName(it) {
  if (it.isDir) return cleanTitle(it.name);
  const t = cleanTitle(it.name), end = fileSuffix(it.name);
  return t.toLowerCase().endsWith(end.toLowerCase()) ? t : t + end;
}
export function titleRows(items, { remote, folder, book, inList, tr = (x) => x }) {
  const out = [];
  for (const it of items || []) {
    if (!it || isHiddenItem(it) || out.length >= MAX_TITLES) continue;
    const r = it._remote != null ? it._remote : remote, f = it._folder != null ? it._folder : folder;
    const row = { k: book.of('t', r + '|' + f + '|' + it.name, { item: it, remote: r, folder: f }), t: rowName(it), s: formatSize(it.size) || '', b: Number(it.size) || 0 };
    const p = gamePlatform({ group: r, folder: f }); if (p) row.p = p;
    if (isGames(r) && it.isDir && !isPatchFolder(it.name)) row.g = 1;
    if (it.isDir) row.d = 1;
    if (isPasswordFolder(r, f, it)) { row.pw = 1; row.t = tr('Password'); }
    if (it.isDir && it.ofme && it.ofme.included) row.of = 1;
    if (coverOf(r, f, it)) row.c = 1;
    if (inList(it, r, f)) row.m = 1;
    const rl = time(it.releaseDate || (it.coverArt && it.coverArt.releaseDate)); if (rl) row.rl = rl;
    const at = time(it.firstSeenAt) || time(it.modTime); if (at) row.at = at;
    if (Number(it.downloadCount) > 0) row.n = Number(it.downloadCount);
    out.push(row);
  }
  return out;
}
// The categories of one section, as the look's own filter: each with the keys of its titles. VR mods and ports come first where there are any.
// "New for me" (titles added since the last visit to this folder, newBase) stands above them all.
export function categoryFilters(items, { remote, folder, book, tr, newBase = 0 }) {
  const counts = categoryCounts(items || [], remote), vr = vrModCount(counts, remote), ks = new Map(counts.slice(0, 80).map((c) => [c.name, []]));
  for (const it of items || []) {
    if (!it || !it.isDir || isHiddenItem(it)) continue;
    const k = book.of('t', remote + '|' + folder + '|' + it.name, { item: it, remote, folder });
    for (const c of new Set(categoriesOf(it, remote))) if (ks.has(c)) ks.get(c).push(k);
  }
  const list = [...ks].filter(([n]) => !(vr && n === VR_MODS)).map(([n, k]) => ({ id: n, name: n, ks: k }));
  if (vr) list.unshift({ id: VR_MODS, name: tr('VR mods & ports'), ks: ks.get(VR_MODS) || [] });
  const fresh = newBase ? (items || []).filter((it) => it && isNewSince(it, newBase) && !isHiddenItem(it)).map((it) => book.of('t', remote + '|' + folder + '|' + it.name, { item: it, remote, folder })) : [];
  if (fresh.length) list.unshift({ id: '*new', name: tr('New for me ({n})', { n: 0 }).replace(/\s*\(0\)\s*$/, ''), ks: fresh });
  return list.filter((f) => f.ks.length);
}
// Home's own lists (trending, radar, gems) as titles: each entry is looked up in the library first, which has the cover, the size and the date.
export function homeFinder(games) {
  const at = new Map(); for (const g of games || []) { const k = g._remote + '|' + cleanTitle(g.name).toLowerCase(); if (!at.has(k)) at.set(k, g); }
  return (e) => { const it = homeItem(e); return it ? at.get(it._remote + '|' + cleanTitle(it.name).toLowerCase()) || it : null; };
}
// Copy link: a PC or PCVR game's own page. The link names the game, and only those two sections are searched for it (gameByName).
export const canLink = (remote, it) => !!it.isDir && /^PC(VR)?([ -]|$)/.test(String(remote));
export function titleFacts({ item: it, remote, folder }, date) {
  const stub = stubNotice(remote, folder, it);
  const art = it.coverArt || {};
  const facts = [['Size', formatSize(it.size)], ['Build', buildNumber(it.name)], ['Added', date(time(it.modTime))], ['Released', date(time(it.releaseDate || art.releaseDate)) || releaseYear(it)],
    ['Genre', (Array.isArray(art.categories) ? art.categories : []).filter(Boolean).slice(0, 4).join(', ')], ['Downloads, 30 days', Number(it.downloadCount) > 0 ? Number(it.downloadCount).toLocaleString('en-US') : ''], ['Folder', it.name]].filter((f) => f[1]).map(([k, v]) => [k, String(v)]);
  return { facts, dl: !stub && canDownload(remote, folder, it), note: stub ? stub.message : '', go: !!stub, read: isReadableText(it), look: !!it.isDir, full: !!it.isDir && !stub, link: canLink(remote, it) && !stub };
}
export function downloadRows(list, { book, platform, speed, now = Date.now() }) {
  return (list || []).slice(-60).reverse().map((d) => {
    const place = downloadPlace(d), group = downloadState(d).group, st = String(d.status || '').toLowerCase();
    const pct = Math.max(0, Math.min(100, Number(d.progress) || 0));
    const total = formatSize(d.totalSize);
    return { k: book.of('d', String(d.id), { download: d }), t: cleanTitle(d.name || ''), p: gamePlatform(place), pct: Math.round(pct), st, group,
      a: total ? (group === 'done' ? total : (formatSize(bytesDone(d)) || '0 B') + ' / ' + total) : '',
      b: finishingText(d) || (group === 'running' && st !== 'paused' ? speed(d) : ''), eta: group === 'running' && st !== 'paused' && !finishingStage(d) ? etaShown(d.eta) : '', err: d.error ? String(d.error).slice(0, 300) : '', again: retryStatusText(d, now) || '',
      acts: downloadActions(d, platform) };
  });
}
export function lookShape(remote, view) { return view === 'library' ? shapeFor(remote) : 'wide'; }
