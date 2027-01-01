'use strict';
// Staging only: the native browser window, started with `--native`. Connects the page (renderer/native) to the site through the main
// process. The page never sees the login token: it asks over IPC, and covers come through the private armgddn-img:// address.
const path = require('path');
const { createApiClient, createByteCache } = require('./apiClient');
const dns = require('dns');
const { createLooks, SCHEME: LOOK_SCHEME } = require('./looks');
const { createClickCheck } = require('./clickCheck');
const screenUpdates = require('./screens');
const padLook = require('./padLook');
const { coverRoute, isPrivateAddress, isPublicHostName, MAX_COVER_BYTES } = require('./coverPath');

// IPC replies are plain data, so errors travel as { ok: false, error: { kind, message, status } } instead of throwing across the bridge.
const wrap = (fn) => async (_event, ...args) => {
  try { return { ok: true, data: await fn(...args) }; }
  catch (e) {
    const error = { kind: e && e.kind ? e.kind : 'error', message: e && e.message ? e.message : String(e), status: e && e.status ? e.status : 0 };
    if (e && e.body && typeof e.body.reason === 'string') error.reason = e.body.reason.slice(0, 40);   // e.g. CONFIRM_CATEGORY from the request form
    return { ok: false, error };
  }
};

const LINK_HOSTS = new Set(['store.steampowered.com', 'steamdb.info', 'comicvine.gamespot.com', '7-zip.org', 't.me', 'telegram.me', 'github.com', '3dflickfix.net', 'www.3dflickfix.net', 'online-fix.me']);
const SAFE_REMOTE = /^[A-Za-z0-9 _.\-]{1,60}$/;
const MAX_BATCH_PATHS = 500;
function browsePath(remote, folder) {
  if (!SAFE_REMOTE.test(String(remote || ''))) throw Object.assign(new Error('Bad remote name'), { kind: 'http', status: 400 });
  const f = String(folder || '');
  if (f.length > 600 || f.split('/').includes('..')) throw Object.assign(new Error('Bad path'), { kind: 'http', status: 400 });
  return `/api/browse/${encodeURIComponent(remote)}` + (f ? `?path=${encodeURIComponent(f)}` : '');
}

// The inbox poll and "mark read": only a number goes in the address, only ids or all in the body.
function inboxPath(since) {
  const n = Number(since);
  return '/api/inbox' + (Number.isInteger(n) && n > 0 ? '?since=' + n : '');
}
function yearArg(year) {
  const y = String(year || '');
  if (!/^\d{4}$/.test(y)) throw Object.assign(new Error('Bad year'), { kind: 'http', status: 400 });
  return y;
}
function inboxReadBody(ids) {
  if (ids === 'all') return { all: true };
  const list = (Array.isArray(ids) ? ids : [ids]).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 200);
  if (!list.length) throw Object.assign(new Error('Nothing to mark'), { kind: 'http', status: 400 });
  return { ids: list };
}

// Friends (renderer/native/friends.mjs): only the known actions, and only the fields each one needs, go to the site.
const FRIEND_ACTIONS = new Set(['request', 'answer', 'cancel', 'remove', 'block', 'unblock', 'report', 'message', 'report-message']);
function friendBody(action, p) {
  const bad = (m) => Object.assign(new Error(m), { kind: 'http', status: 400 });
  if (!FRIEND_ACTIONS.has(action)) throw bad('Unknown action');
  const o = p && typeof p === 'object' ? p : {};
  const text = (v) => String(v == null ? '' : v).slice(0, 300);
  const id = () => { const n = Number(o.id); if (!Number.isInteger(n) || n < 1) throw bad('Bad request id'); return n; };
  const user = () => { const u = String(o.userId == null ? '' : o.userId); if (!/^\d{3,20}$/.test(u)) throw bad('Bad member id'); return u; };
  if (action === 'request') { const to = String(o.to == null ? '' : o.to).trim().slice(0, 70); if (!to) throw bad('Type an @name or Telegram ID'); return { to, note: text(o.note) }; }
  if (action === 'answer') return { id: id(), accept: o.accept === true, reply: text(o.reply) };
  if (action === 'cancel' || action === 'report' || action === 'report-message') return { id: id() };
  if (action === 'message') { const to = String(o.to == null ? '' : o.to); if (!/^\d{3,20}$/.test(to)) throw bad('Bad member id');
    const t = String(o.text == null ? '' : o.text).slice(0, 1000); if (!t.trim()) throw bad('Type a message first'); return { to, text: t }; }
  return { userId: user() };
}

// "Did it install OK?" on a finished download's card (Dec 5 2026): the answer the site keeps (POST /api/app/install-feedback, 30 a day) and the
// "N of M members said it works" line on a game's page (GET /api/game-health). Only these fields, trimmed to the site's own limits.
function installFeedbackBody(game, ok, note, version) {
  const g = String(game == null ? '' : game).trim().slice(0, 200);
  if (!g) throw Object.assign(new Error('No game'), { kind: 'http', status: 400 });
  if (typeof ok !== 'boolean') throw Object.assign(new Error('Bad answer'), { kind: 'http', status: 400 });
  const body = { game: g, ok, app: String(version || '').slice(0, 20) };
  const n = String(note == null ? '' : note).replace(/\s+/g, ' ').trim().slice(0, 300);
  if (n && !ok) body.note = n;
  return body;
}
function gameHealthPath(game) {
  const g = String(game == null ? '' : game).trim().slice(0, 200);
  if (!g) throw Object.assign(new Error('No game'), { kind: 'http', status: 400 });
  return '/api/game-health?game=' + encodeURIComponent(g);
}

// Export list: the site builds the CSV or Excel file for a remote; the app asks where to save it.
// The messages with one friend: ?before= pages back, ?after= gets only the new ones.
function friendMessagesPath(friendId, opts) {
  const f = String(friendId == null ? '' : friendId); if (!/^\d{3,20}$/.test(f)) throw Object.assign(new Error('Bad member id'), { kind: 'http', status: 400 });
  const o = opts && typeof opts === 'object' ? opts : {}; const q = [];
  for (const k of ['before', 'after']) { const n = Number(o[k]); if (o[k] != null && Number.isInteger(n) && n >= 0) q.push(k + '=' + n); }
  return '/api/friends/messages/' + f + (q.length ? '?' + q.join('&') : '');
}

function exportPath(remote, format) {
  if (!SAFE_REMOTE.test(String(remote || ''))) throw Object.assign(new Error('Bad remote name'), { kind: 'http', status: 400 });
  const fmt = String(format || '').toLowerCase();
  if (fmt !== 'csv' && fmt !== 'xlsx') throw Object.assign(new Error('Format must be csv or xlsx'), { kind: 'http', status: 400 });
  return { path: `/api/export/${encodeURIComponent(remote)}?format=${fmt}`, fmt };
}
function exportFileName(disposition, remote, fmt) {
  const m = /filename="([^"]+)"/.exec(String(disposition || ''));
  const raw = m ? m[1] : `ARMGDDN-${String(remote).replace(/[^A-Za-z0-9._-]+/g, '-')}.${fmt}`;
  const clean = path.basename(raw.replace(/\\/g, '/')).replace(/[<>:"|?*\x00-\x1f]/g, '_').slice(0, 120);
  return clean && clean.toLowerCase().endsWith('.' + fmt) ? clean : `ARMGDDN-${String(remote).replace(/[^A-Za-z0-9._-]+/g, '-')}.${fmt}`;
}

function registerSchemes(protocol) {
  protocol.registerSchemesAsPrivileged([{ scheme: 'armgddn-img', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
    { scheme: LOOK_SCHEME, privileges: { standard: true, secure: true } }]);
}

// What Auto-fix did, with the video it chose for each game, so a wrong one is seen at once (Fix on the game's row replaces it). On a site that does not
// look on YouTube yet there is no trailerLeftCount, and its trailer count was not a count of trailers, so only the covers are named.
function autofixMessage(r) {
  const n = (v) => Number(v) || 0, d = r || {};
  let t = 'Auto-fix done. Covers fixed: ' + n(d.coverFixedCount) + '.';
  if (d.trailerLeftCount === undefined) return t;
  t += ' Trailers fixed: ' + n(d.trailerFixedCount) + '.';
  const picks = (Array.isArray(d.results) ? d.results : []).map((x) => x && x.youtubeTrailer).filter((v) => v && v.title);
  if (picks.length) t += ' From YouTube: ' + picks.slice(0, 5).map((v) => '"' + String(v.title).slice(0, 100) + '"').join(', ') + (picks.length > 5 ? ' and ' + (picks.length - 5) + ' more' : '') + '.';
  if (d.youtubeError) t += ' YouTube did not answer, so ' + n(d.trailerLeftCount) + ' could not be looked up. Try again in an hour or so.';
  else if (n(d.trailerLeftCount)) t += ' No sure match for ' + n(d.trailerLeftCount) + ': use Fix to choose one.';
  return t;
}
function start({ BrowserWindow, ipcMain, shell, dialog, clipboard, clearSession, clearLoginTraces, fs = require('fs'), protocol, getToken, openLogin, closeLogin, loginState, version, log = () => { }, appDir, startDeepLink, useApi, getDownloads, destFor, notify, windowState, screensUsed }) {
  let deviceFp = '';
  try { deviceFp = require('../deviceId').deviceFingerprint(require('electron').app.getPath('userData')); } catch (e) { console.warn('[device-id] not available: ' + (e && e.message)); }
  const api = createApiClient({ getToken, version, deviceFp });
  if (useApi) useApi(api);
  const clicks = createClickCheck({ get: api.get, getToken });
  ipcMain.handle('native:clicked', wrap(() => clicks.click()));   // every click: still in the Telegram group?
  const direct = createByteCache({ maxBytes: 48 * 1024 * 1024, maxEntries: 300 });   // covers hosted elsewhere, under a byte budget


  // Covers hosted elsewhere (Wikimedia and friends) rate-limit a burst of requests, so they go through a small queue, one retry after a 429,
  // and a failure is remembered for five minutes instead of being asked again on every scroll.
  const failedDirect = new Map();
  let directRunning = 0;
  const directQueue = [];
  const directSlot = () => new Promise((resolve) => {
    const go = () => { directRunning++; resolve(() => { directRunning--; const n = directQueue.shift(); if (n) n(); }); };
    if (directRunning < 3) go(); else directQueue.push(go);
  });
  // One hop of a direct cover fetch: https only, a public address only (the name AND every address it resolves to), no automatic redirects, a time
  // limit, an image type, and a size limit while it downloads.
  async function coverHop(url) {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !isPublicHostName(u.hostname)) throw new Error('blocked');
    const addrs = await dns.promises.lookup(u.hostname, { all: true });
    if (!addrs.length || addrs.some((x) => isPrivateAddress(x.address))) throw new Error('blocked');
    return fetch(u.toString(), { redirect: 'manual', signal: AbortSignal.timeout(12000), headers: { 'User-Agent': `ARMGDDN-Companion/${version} (https://armgddnbrowser.com)` } });
  }
  async function readLimited(r) {
    const len = Number(r.headers.get('content-length'));
    if (Number.isFinite(len) && len > MAX_COVER_BYTES) throw new Error('too big');
    const chunks = []; let total = 0;
    for await (const c of r.body) { total += c.length; if (total > MAX_COVER_BYTES) throw new Error('too big'); chunks.push(Buffer.from(c)); }
    return Buffer.concat(chunks);
  }
  async function fetchDirect(url) {
    const release = await directSlot();
    try {
      let cur = url;
      for (let hop = 0, attempt = 0; hop < 4; hop++) {
        const r = await coverHop(cur);
        if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { cur = new URL(r.headers.get('location'), cur).toString(); continue; }   // each redirect is checked again
        if (r.status === 429 && attempt === 0) { attempt++; hop--; await new Promise((res) => setTimeout(res, Math.min(5000, (Number(r.headers.get('retry-after')) || 2) * 1000))); continue; }
        if (!r.ok) { try { log('[Native] cover failed: direct ' + r.status + ' ' + new URL(cur).hostname); } catch (e3) { } return null; }
        const type = String(r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        if (!/^image\/(jpeg|png|webp|gif|avif|bmp|svg\+xml)$/.test(type)) return null;
        return { buf: await readLimited(r), type };
      }
      return null;
    } catch (e) { return null; } finally { release(); }
  }

  ipcMain.handle('native:status', wrap(async () => ({ signedIn: !!getToken(), version, screens: screens.n })));
  // Screen updates (native/screens.js): the page says it has started, or that one of its pages broke.
  const screens = screenUpdates.createScreens({ get: api.get, fs, dir: path.join(require('electron').app.getPath('userData'), 'screens'), version, appDir, log });
  let screensOn = null;
  ipcMain.handle('native:screensReady', wrap(async () => { if (screensOn) screensOn.ready(); return {}; }));
  ipcMain.handle('native:screensBroken', wrap(async () => { if (screensOn) screensOn.broken(); return {}; }));
  ipcMain.handle('native:login', wrap(async () => { await openLogin(); return { signedIn: !!getToken() }; }));
  // Sign-in help on the login screen (renderer/native/signinHelp.mjs): what the sign-in window has shown, Start again, and which help was shown.
  ipcMain.handle('native:loginState', wrap(async () => (loginState ? loginState() : { open: false, startedAt: 0, problem: null })));
  ipcMain.handle('native:loginRestart', wrap(async () => { log('[Native] sign-in: Start again pressed'); if (closeLogin) await closeLogin(); return { closed: true }; }));
  ipcMain.handle('native:loginHelpShown', wrap(async (key) => { const k = String(key || '').toLowerCase(); if (/^[a-z-]{1,30}$/.test(k)) log('[Native] sign-in help shown: ' + k); return { logged: true }; }));
  ipcMain.handle('native:remotes', wrap(() => api.get('/api/remotes', { ttlMs: 5 * 60 * 1000 })));
  ipcMain.handle('native:browse', wrap((remote, folder) => api.get(browsePath(remote, folder), { ttlMs: 2 * 60 * 1000, headers: { 'X-User-Browse': 'true' } })));
  // A game's cover by its title, for a download whose game is no longer where it came from (a released Testing game; 2026-11-30, How to Fish).
  ipcMain.handle('native:coverForTitle', wrap((title, vr) => api.get(`/api/cover-for-title?title=${encodeURIComponent(String(title || '').slice(0, 200))}${vr ? '&vr=1' : ''}`, { ttlMs: 30 * 60 * 1000 })));
  // Download: the same path the website's "Download with App" takes (a download token from the site, then the Companion's own deep-link handler),
  // so the existing download engine, checks and progress reporting all apply.
  // The parameters of the armgddn://download link: the token, and where it goes when its section has a folder chosen in Settings.
  const downloadParams = (downloadToken, remote) => {
    const q = { downloadToken, token: getToken() };
    let dest = '';
    try { dest = destFor ? destFor(String(remote || '')) : ''; } catch (e) { dest = ''; }
    if (dest === 'music' || dest === 'comics') q.dest = dest;
    return q;
  };
  ipcMain.handle('native:download', wrap(async (remote, folderPath) => {
    browsePath(remote, folderPath);   // validates both
    if (!String(folderPath || '')) throw Object.assign(new Error('Nothing to download here'), { kind: 'http', status: 400 });
    await clicks.gate();
    const t = await api.post('/api/external-download-token', { remote, path: folderPath });
    if (!t || !t.downloadToken) throw Object.assign(new Error((t && t.error) || 'The site did not give a download token'), { kind: 'http', status: 502 });
    startDeepLink('armgddn://download?' + new URLSearchParams(downloadParams(t.downloadToken, remote)).toString());
    return { started: true };
  }));
  ipcMain.handle('native:downloads', wrap(async () => (getDownloads ? getDownloads() : []).map((d) => ({
    id: d.id, name: d.name, status: d.status, progress: d.progress, speed: d.speed, totalSpeed: d.totalSpeed, totalSpeedBytes: Number(d.totalSpeedBytes) || 0, eta: d.eta, totalSize: d.totalSize, downloadedSize: Math.max(Number(d.downloadedSize) || 0, Number(d.bytesSoFar) || 0),
    fileCount: d.fileCount, completedFiles: d.completedFiles, activeFiles: d.activeFiles,
    startTime: d.startTime || '', endTime: d.endTime || '', remotePath: d.remotePath || '', resumeRemote: d.resumeRemote || '', resumePath: d.resumePath || '',
    userPriority: Number(d.userPriority) || 0, paused: !!d.paused,
    // What the step bar and the "checking / unpacking N%" line read (George 2026-12-13: Elden Ring sat on "Download, 0 bp/s" through
    // its file check, and Unpack showed no percentage, because these were dropped here).
    statusMessage: d.statusMessage || '', extractPercent: typeof d.extractPercent === 'number' ? d.extractPercent : null,
    planCheck: d.planCheck, planUnpack: d.planUnpack, didCheck: d.didCheck, checkOk: d.checkOk, didExtract: d.didExtract,
    autoRetry: d.autoRetry || null,   // "Trying again in 5 min" and Try now (dropped here until 7.41.0, so neither ever showed)
    error: d.error || '' }))));
  // Requests (My Requests, comments, a new Music/Comics request). Writes clear the cached list so it refreshes.
  const reqId = (id) => { const n = Number(id); if (!Number.isInteger(n) || n < 1) throw Object.assign(new Error('Bad request id'), { kind: 'http', status: 400 }); return n; };
  // Watchlist ("Tell me when it is added"): the same lists the website keeps, so a title watched in either place shows in both.
  // Admin pages (read only). The site decides who may see what from the member's own role; these are the only admin addresses the app will ask for.
  const ADMIN_GET = { stats: '/api/admin/stats', system: '/api/admin/system-details', activity: '/api/admin/user-activity', queue: '/api/admin/queue', requests: '/api/admin/requests', missing: '/api/admin/missing-covers', lookup: '/api/admin/ip-bans/lookup', youtube: '/api/admin/youtube-search', ipbans: '/api/admin/ip-bans', access: '/api/admin/access-lists', report: '/api/admin/report-data', monthReview: '/api/admin/month-review', collections: '/api/admin/report-collections', reliability: '/api/admin/status-report', siteStatus: '/api/status', refetchStatus: '/api/admin/refetch-all-game-art/status' };
  ipcMain.handle('native:adminGet', wrap((kind, params) => {
    const base = ADMIN_GET[String(kind)];
    if (!base) throw Object.assign(new Error('Unknown admin page'), { kind: 'http', status: 400 });
    const q = new URLSearchParams();
    if (kind === 'lookup' && params && typeof params === 'object') {
      const id = String(params.telegramId || ''), un = String(params.username || '').replace(/^@/, '');
      if (/^\d{3,20}$/.test(id)) q.set('telegramId', id); else if (/^[A-Za-z0-9_]{3,40}$/.test(un)) q.set('username', un); else throw Object.assign(new Error('Type a Telegram id (digits) or a @username'), { kind: 'http', status: 400 });
    }
    if (kind === 'monthReview' && params && /^\d{4}-(0[1-9]|1[0-2])$/.test(String(params.month || ''))) q.set('month', String(params.month));
    if (kind === 'youtube') { const term = String((params && params.q) || '').trim().slice(0, 100); if (!term) throw Object.assign(new Error('Type what to search for'), { kind: 'http', status: 400 }); q.set('q', term); }
    if (kind === 'requests' && params && typeof params === 'object') for (const k of ['status', 'category']) { const v = String(params[k] || ''); if (/^[A-Za-z_ -]{1,30}$/.test(v)) q.set(k, v); }
    return api.get(base + (q.toString() ? '?' + q.toString() : ''), { ttlMs: 0, fresh: true });
  }));
  // Admin actions. Each is a fixed, validated request; the site checks the member's role again and refuses anyone who is not allowed. The app asks
  // the member to confirm every one of them before it gets here.
  const MIRRORS = ['PC-1', 'PC-2', 'PC-3', 'PCVR-1', 'PCVR-2', 'PCVR-3'];
  const REQUEST_STATUSES = ['pending', 'approved', 'testing', 'rejected', 'completed', 'duplicate'];
  const bad = (m) => Object.assign(new Error(m), { kind: 'http', status: 400 });
  const text = (v, max) => String(v == null ? '' : v).slice(0, max);
  // The actions that change the site for everyone are confirmed here, in a system dialog the app builds itself from the validated request: a page
  // that has been tampered with cannot click through it, and the site still checks the member's role. The wording is the app's own.
  const NATIVE_CONFIRM = {
    restartServer: ['Restart the server', 'The website restarts now. Everyone is disconnected for about a minute.', 'Restart it'],
    resetQuota: ['Reset mirror quota', 'Mark every PC and PCVR mirror as available again, even if the storage provider is still limiting downloads.', 'Reset it'],
    resetApiStats: ['Reset the usage numbers', 'Set the request and download counts, current and all-time, back to zero. This cannot be undone.', 'Reset them'],
    resetDownloadCache: ['Reset the download cache', 'Delete every cached file on the site.', 'Reset it'],
    refetchArt: ['Re-fetch all game art', 'Look every game up again on Steam and SteamGridDB. A long job on the server.', 'Start it'],
    autofixArt: ['Auto-fix covers and trailers', 'Look up every game missing a cover or a trailer on Steam, then on YouTube for trailers, and fill in what can be found.', 'Run it'],
    banIp: ['Ban an IP address', (a) => `Ban ${text(a.ip, 45)}. Anyone on it is blocked from the site.`, 'Ban it'],
    unbanIp: ['Unban an IP address', (a) => `Let ${text(a.ip, 45)} use the site again.`, 'Unban it'],
    banUser: ['Ban a member', (a) => `Ban the member ${who(a.id || a.telegramId, a.handle)} from the site.`, 'Ban them'],
    accessAdd: ['Add an admin', (a) => `Add ${who(a.id, a.handle)} to the ${a.list === 'request' ? 'request admin' : 'full admin'} list.`, 'Add them'],
    requestDelete: ['Delete a request', (a) => `Delete request ${Number(a.id) || ''}${a.title ? ' (' + text(a.title, 80) + ')' : ''} for good. This cannot be undone.`, 'Delete it'],
    accessRemove: ['Remove an admin', (a) => `Remove ${who(a.id, a.handle)} from the ${a.list === 'request' ? 'request admin' : 'full admin'} list.`, 'Remove them'],
  };
  // "@name (id)" when the member has an @name, else "Telegram id 123".
  const who = (id, handle) => {
    const tid = text(id, 20);
    const h = String(handle || '').replace(/^@/, '');
    return /^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(h) ? '@' + h + ' (' + tid + ')' : 'Telegram id ' + tid;
  };
  async function confirmAdminAction(action, a) {
    const c = NATIVE_CONFIRM[action];
    if (!c) return true;
    if (['banUser', 'accessAdd', 'accessRemove'].includes(action) && !a.handle) {      // show "@name (id)", not a bare id (George 2026-12-02)
      const id = text(a.id || a.telegramId, 20).trim();
      if (/^\d{3,20}$/.test(id)) {
        try { const r = await api.get('/api/admin/tg-handle?id=' + id, { ttlMs: 10 * 60 * 1000 }); a = { ...a, handle: (r && r.handle) || '' }; } catch (e) { /* the bare id still works */ }
      }
    }
    const r = await dialog.showMessageBox(win, { type: 'warning', buttons: [c[2], 'Cancel'], defaultId: 1, cancelId: 1, noLink: true, title: 'Confirm: ' + c[0], message: c[0], detail: typeof c[1] === 'function' ? c[1](a) : c[1] });
    return r.response === 0;
  }
  ipcMain.handle('native:adminDo', wrap(async (action, args) => {
    const a = args && typeof args === 'object' ? args : {};
    if (NATIVE_CONFIRM[String(action)] && !(await confirmAdminAction(String(action), a))) return { success: true, cancelled: true };
    switch (String(action)) {
      case 'resetQuota': {
        const failed = [];
        for (const m of MIRRORS) { try { await api.post('/api/admin/mirror-status', { remote: m, status: 'available' }); } catch (e) { failed.push(m); } }
        if (failed.length === MIRRORS.length) throw bad('Could not reset any mirror');
        return { success: true, failed };
      }
      case 'restartServer': return api.post('/api/admin/restart-server', {}, { timeoutMs: 2 * 60 * 1000 });
      case 'autofixArt': { const r = await api.post('/api/admin/missing-art/autofix', {}, { invalidate: ['/api/admin/missing-covers'], timeoutMs: 10 * 60 * 1000 }); return { ...r, message: autofixMessage(r) }; }
      case 'resetApiStats': return api.post('/api/admin/reset-api-stats', {});
      case 'resetDownloadCache': return api.post('/api/admin/reset-download-cache', {});
      case 'banIp': {
        const ip = text(a.ip, 45).trim();
        if (!/^[0-9a-fA-F:.]{3,45}$/.test(ip)) throw bad('That does not look like an IP address');
        return api.post('/api/admin/ip-bans/ban-ip', { ip, reason: text(a.reason, 200).trim() || 'Banned from the app' }, { invalidate: ['/api/admin/ip-bans'] });
      }
      case 'unbanIp': {
        const ip = text(a.ip, 45).trim();
        if (!/^[0-9a-fA-F:.]{3,45}$/.test(ip)) throw bad('That does not look like an IP address');
        return api.post('/api/admin/ip-bans/unban-ip', { ip }, { invalidate: ['/api/admin/ip-bans'] });
      }
      case 'requestStatus': {
        const id = Number(a.id);
        if (!Number.isInteger(id) || id < 1) throw bad('Bad request id');
        if (!REQUEST_STATUSES.includes(String(a.status))) throw bad('Bad status');
        const warnKind = ['game', 'mod', 'app', 'video', 'book'].includes(String(a.warnKind)) && String(a.status) === 'rejected' ? String(a.warnKind) : undefined;
        return api.post(`/api/admin/requests/${id}/status`, { status: String(a.status), adminNotes: text(a.adminNotes, 500), decisionReason: text(a.decisionReason, 500), warnKind }, { invalidate: ['/api/admin/requests'] });
      }
      case 'requestDelete': {
        const id = Number(a.id);
        if (!Number.isInteger(id) || id < 1) throw bad('Bad request id');
        return api.del(`/api/admin/requests/${id}`, undefined, { invalidate: ['/api/admin/requests'] });
      }
      case 'requesterLink': {
        const id = Number(a.id);
        if (!Number.isInteger(id) || id < 1) throw bad('Bad request id');
        const r = await api.post(`/api/admin/requests/${id}/requester-link`, {});
        return { ...r, message: 'Sent you a Telegram message with the requester link.' };
      }
      case 'clearMissing': {
        const gameKey = text(a.gameKey, 300).trim();
        if (!gameKey) throw bad('Nothing chosen');
        return api.post('/api/admin/missing-covers/clear', { gameKey }, { invalidate: ['/api/admin/missing-covers'] });
      }
      case 'accessAdd':
      case 'accessRemove': {
        const list = String(a.list);
        const id = text(a.id, 20).trim();
        if (list !== 'channel' && list !== 'request') throw bad('Pick a list');
        if (!/^\d{3,20}$/.test(id)) throw bad('A Telegram id is digits only');
        return api.post(action === 'accessAdd' ? '/api/admin/access-lists/add' : '/api/admin/access-lists/remove', { list, id }, { invalidate: ['/api/admin/access-lists'] });
      }
      case 'banUser': {
        const id = text(a.telegramId, 20).trim();
        if (!/^\d{3,20}$/.test(id)) throw bad('A Telegram id is digits only');
        return api.post('/api/admin/ip-bans/ban-user', { telegramId: id, reason: text(a.reason, 200).trim() || 'Banned from the app' }, { invalidate: ['/api/admin/ip-bans'] });
      }
      case 'reloadOverrides': return api.post('/api/admin/reload-overrides', {});
      case 'refetchArt': return api.post('/api/admin/refetch-all-game-art', { force: !!a.force });
      case 'addCover': {
        const gameKey = text(a.gameKey, 300).trim(), coverUrl = text(a.coverUrl, 600).trim();
        if (!gameKey) throw bad('Nothing chosen');
        if (!/^https:\/\/[^\s]+$/i.test(coverUrl)) throw bad('The picture address must start with https://');
        return api.post('/api/admin/missing-covers/add-art', { gameKey, coverUrl }, { invalidate: ['/api/admin/missing-covers'] });
      }
      case 'addTrailer': {
        const gameKey = text(a.gameKey, 300).trim(), trailerYoutube = text(a.trailerYoutube, 300).trim();
        if (!gameKey) throw bad('Nothing chosen');
        if (!/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\/[^\s]+$/i.test(trailerYoutube)) throw bad('Paste a YouTube address (https://www.youtube.com/...)');
        return api.post('/api/admin/missing-covers/add-trailer', { gameKey, trailerYoutube }, { invalidate: ['/api/admin/missing-covers'] });
      }
      default: throw bad('Unknown admin action');
    }
  }));
  // The publisher collections on the Comics page (Marvel Collection, DC Collection ...): worked out by the site, one download each.
  ipcMain.handle('native:comicBundles', wrap(() => api.get('/api/comic-bundles', { ttlMs: 5 * 60 * 1000 })));
  ipcMain.handle('native:watchlist', wrap(() => api.get('/api/watchlist', { ttlMs: 0, fresh: true })));
  ipcMain.handle('native:watchAdd', wrap((title) => {
    const t = String(title || '').trim().slice(0, 120);
    if (t.length < 2) throw Object.assign(new Error('Type a game title first'), { kind: 'http', status: 400 });
    return api.post('/api/watchlist', { title: t }, { invalidate: ['/api/watchlist'] });
  }));
  ipcMain.handle('native:watchRemove', wrap((id) => {
    const n = String(id || '');
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(n)) throw Object.assign(new Error('Bad watchlist id'), { kind: 'http', status: 400 });
    return api.del('/api/watchlist/' + n, undefined, { invalidate: ['/api/watchlist'] });
  }));
  // The inbox (renderer/native/inbox.mjs): the site's copies of request updates and watchlist notices, polled every two minutes.
  ipcMain.handle('native:inbox', wrap((since) => api.get(inboxPath(since), { ttlMs: 0, fresh: true })));
  ipcMain.handle('native:friends', wrap(() => api.get('/api/friends', { ttlMs: 0, fresh: true })));
  ipcMain.handle('native:friendRequest', wrap((id) => { const n = Number(id); if (!Number.isInteger(n) || n < 1) throw Object.assign(new Error('Bad request id'), { kind: 'http', status: 400 });
    return api.get('/api/friends/request/' + n, { ttlMs: 0, fresh: true }); }));
  ipcMain.handle('native:friendMessages', wrap((friendId, opts) => api.get(friendMessagesPath(friendId, opts), { ttlMs: 0, fresh: true })));
  ipcMain.handle('native:friendUnread', wrap(() => api.get('/api/friends/unread', { ttlMs: 0, fresh: true })));
  ipcMain.handle('native:friendAct', wrap((action, payload) => api.post('/api/friends/' + action, friendBody(String(action || ''), payload))));
  ipcMain.handle('native:inboxRead', wrap((ids) => api.post('/api/inbox/read', inboxReadBody(ids))));
  // A desktop notification for new inbox items, through the same helper as finished downloads (it honours Settings > Show notifications).
  ipcMain.handle('native:inboxNotify', wrap(async (title, body) => {
    const t = String(title || '').slice(0, 120), b = String(body || '').slice(0, 300);
    if (!t) throw bad('Nothing to show');
    if (notify) notify(t, b);
    return { shown: !!notify };
  }));
  ipcMain.handle('native:installFeedback', wrap((game, ok, note) => api.post('/api/app/install-feedback', installFeedbackBody(game, ok, note, version))));
  ipcMain.handle('native:gameHealth', wrap((game) => api.get(gameHealthPath(game), { ttlMs: 10 * 60 * 1000 })));
  // Tulip's known install/launch errors with their fixes (Dec 16 2026, renderer/native/knownErrors.mjs). Public on the site; read only.
  ipcMain.handle('native:knownErrors', wrap(() => api.get('/api/known-errors', { ttlMs: 6 * 60 * 60 * 1000 })));
  // The 3D Flick Fix strip and pill (renderer/native/promo.mjs): what the site says to show. Read only; the App never reports clicks or views.
  ipcMain.handle('native:promo', wrap(() => api.get('/api/app-promo', { ttlMs: 0, fresh: true })));
  // The badge page: every badge as earned, locked with progress, or hidden; and which earned badge the member wears (null = automatic).
  ipcMain.handle('native:badges', wrap(() => api.get('/api/trophies/me', { ttlMs: 0, fresh: true })));
  // The member's own Month in review (Dec 2 2026); month is 'YYYY-MM' or empty for this month.
  ipcMain.handle('native:myMonth', wrap((month) => {
    const m = String(month || '');
    if (m && !/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw Object.assign(new Error('Bad month'), { kind: 'http', status: 400 });
    return api.get('/api/my/month-review' + (m ? '?month=' + m : ''), { ttlMs: 0, fresh: true });
  }));
  // The member's own Year in review (Dec 17 2026); year is 'YYYY' or empty for the one in season. Status: is a review ready for this member.
  ipcMain.handle('native:myYear', wrap((year) => {
    const y = String(year || '');
    if (y && !/^\d{4}$/.test(y)) throw Object.assign(new Error('Bad year'), { kind: 'http', status: 400 });
    return api.get('/api/my/year-review' + (y ? '?year=' + y : ''), { ttlMs: 0, fresh: true });
  }));
  ipcMain.handle('native:myYearStatus', wrap(() => api.get('/api/my/year-review/status', { ttlMs: 0, fresh: true })));
  // Sharing the summary card to the VIP / Staff chat: where the member may post, the exact picture and caption, and the post itself
  // (the site draws the picture from the member's own year and posts it; once per chat per day).
  ipcMain.handle('native:myYearShare', wrap((year) => api.get('/api/my/year-review/share?year=' + yearArg(year), { ttlMs: 0, fresh: true })));
  ipcMain.handle('native:myYearSharePreview', wrap((year) => api.get('/api/my/year-review/share/preview?year=' + yearArg(year), { ttlMs: 0, fresh: true, timeoutMs: 60 * 1000 })));
  ipcMain.handle('native:myYearSharePost', wrap((year, chat) => {
    const c = String(chat || '');
    if (c !== 'vip' && c !== 'staff') throw Object.assign(new Error('Bad chat'), { kind: 'http', status: 400 });
    return api.post('/api/my/year-review/share', { year: Number(yearArg(year)), chat: c, confirm: true }, { timeoutMs: 60 * 1000 });
  }));
  ipcMain.handle('native:badgeChoose', wrap((trophyId) => {
    const id = trophyId === null || trophyId === undefined || trophyId === '' ? null : String(trophyId);
    if (id !== null && !/^[A-Za-z0-9_-]{1,40}$/.test(id)) throw Object.assign(new Error('Bad badge'), { kind: 'http', status: 400 });
    return api.post('/api/trophies/choice', { trophyId: id }, { invalidate: ['/api/trophies/me'] });
  }));
  ipcMain.handle('native:requests', wrap(() => api.get('/api/requests/my', { ttlMs: 15000 })));
  ipcMain.handle('native:thread', wrap((id) => api.get(`/api/requests/${reqId(id)}/thread?markSeen=1`, { ttlMs: 0, fresh: true })));
  ipcMain.handle('native:comment', wrap((id, message) => {
    const m = String(message || '').trim();
    if (!m) throw Object.assign(new Error('Write a message first'), { kind: 'http', status: 400 });
    if (m.length > 500) throw Object.assign(new Error('Message too long (max 500)'), { kind: 'http', status: 400 });
    return api.post(`/api/requests/${reqId(id)}/thread`, { message: m }, { invalidate: ['/api/requests/my'] });
  }));
  // Which request kinds the App may send. Game requests (PC / PCVR) show only when the site says so (George 2026-12-17: built, left off;
  // the site switch is APP_GAME_REQUESTS=1 and game requests open), so they can be turned on without a new App release.
  ipcMain.handle('native:requestOptions', wrap(async () => {
    try { const o = await api.get('/api/requests/options', { ttlMs: 60000 }); return { games: !!(o && o.games) }; } catch (e) { return { games: false }; }
  }));
  ipcMain.handle('native:submitRequest', wrap((category, title, notes, game) => {
    const isGame = ['PC', 'PCVR'].includes(category);
    if (!isGame && !['Music', 'Comics'].includes(category)) throw Object.assign(new Error('Only Music and Comics requests can be made right now'), { kind: 'http', status: 400 });
    const t = String(title || '').trim();
    if (t.length < 2 || t.length > 200) throw Object.assign(new Error('Type what you want (2 to 200 characters)'), { kind: 'http', status: 400 });
    const body = { gameTitle: t, category, notes: String(notes || '').trim().slice(0, 500) };
    if (isGame) {
      // The site decides whether game requests are open; it checks the link, the category and the library itself.
      const g = game && typeof game === 'object' ? game : {};
      const url = String(g.url || '').trim().slice(0, 500);
      if (!/^https:\/\/\S+$/i.test(url)) throw Object.assign(new Error('Paste the game\'s store link (https://...)'), { kind: 'http', status: 400 });
      const m = url.match(/store\.steampowered\.com\/app\/(\d+)/i);
      Object.assign(body, { gameUrl: url, steamAppId: m ? m[1] : null, isUpdateRequest: g.isUpdate === true, categoryConfirmed: g.categoryConfirmed === true });
    }
    return api.post('/api/requests/submit', body, { invalidate: ['/api/requests/my'] });
  }));
  // A download of chosen folders with some names left out (the game folder without its update patches): the same batch manifest the website builds.
  ipcMain.handle('native:downloadBatch', wrap(async (remote, paths, exclude) => {
    if (!Array.isArray(paths) || !paths.length) throw Object.assign(new Error('Nothing to download'), { kind: 'http', status: 400 });
    // The 50 that used to be the limit refused the DC Collection (106 series) with "Nothing to download" (Dirk, Nov 20); the site takes any number.
    if (paths.length > MAX_BATCH_PATHS) throw Object.assign(new Error('That is more than ' + MAX_BATCH_PATHS + ' folders at once. Download it in parts.'), { kind: 'http', status: 400 });
    const cleanPaths = paths.map((x) => { const f = String(x || '').replace(/^\/+|\/+$/g, ''); browsePath(remote, f); return f; }).filter(Boolean);
    const cleanExclude = (Array.isArray(exclude) ? exclude : []).map((x) => String(x || '').trim()).filter((x) => x && x.length <= 300 && !x.includes('/')).slice(0, 20);
    await clicks.gate();
    const made = await api.post('/api/batch-manifest', { remote, paths: cleanPaths, exclude: cleanExclude });
    if (!made || !made.batchId) throw Object.assign(new Error((made && made.error) || 'Could not prepare the download'), { kind: 'http', status: 502 });
    const t = await api.post('/api/external-download-token', { remote, path: `__batch__/${made.batchId}` });
    if (!t || !t.downloadToken) throw Object.assign(new Error((t && t.error) || 'The site did not give a download token'), { kind: 'http', status: 502 });
    startDeepLink('armgddn://download?' + new URLSearchParams(downloadParams(t.downloadToken, remote)).toString());
    return { started: true };
  }));
  // README of a title (the same lookup the website's Read README and the download notice use).
  ipcMain.handle('native:readme', wrap((remote, folderPath) => {
    browsePath(remote, folderPath);
    return api.get(`/api/readme-preview?remote=${encodeURIComponent(remote)}&path=${encodeURIComponent(folderPath || '')}`, { ttlMs: 5 * 60 * 1000 });
  }));
  // Tips from staff for a game (Dec 5 2026): short staff-approved tips the site keeps per game (site lib/gameTips.js), live ones only.
  // VR Mods (Dec 13 2026, DMP): staff mark a game as a VR mod (site routes/vr-mods.js adds the "VR Mods" category to the listing).
  ipcMain.handle('native:vrMod', wrap((title, on) => {
    const t = String(title || '').trim().slice(0, 300);
    if (!t) throw Object.assign(new Error('No title'), { kind: 'http', status: 400 });
    return api.post('/api/vr-mods', on ? { title: t } : { title: t, remove: true }, { invalidate: ['/api/browse'] });
  }));
  ipcMain.handle('native:gameTips', wrap((title) => api.get(`/api/game-tips?game=${encodeURIComponent(String(title || '').slice(0, 200))}`, { ttlMs: 5 * 60 * 1000 })));
  // One small text file (readme, nfo, txt...) shown inside the app instead of downloaded.
  ipcMain.handle('native:textFile', wrap((remote, filePath) => {
    browsePath(remote, filePath);
    return api.get(`/api/text-file?remote=${encodeURIComponent(remote)}&path=${encodeURIComponent(filePath || '')}`, { ttlMs: 5 * 60 * 1000 });
  }));
  // Home page strips: the same data the website's Trending Downloads and Hidden Gems strips show.
  ipcMain.handle('native:trending', wrap(() => api.get('/api/trending-downloads', { ttlMs: 5 * 60 * 1000 })));
  ipcMain.handle('native:gems', wrap(() => api.get('/api/hidden-gems', { ttlMs: 10 * 60 * 1000 })));
  // Copy a short code (a support report or log code) to the clipboard; the page cannot always reach the clipboard itself.
  ipcMain.handle('native:copy', wrap(async (text) => {
    const t = String(text == null ? '' : text);
    if (!t || t.length > 20000) throw Object.assign(new Error('Nothing to copy'), { kind: 'http', status: 400 });
    clipboard.writeText(t);
    return { copied: true };
  }));
  // The preferences the website copied to the server for this member (My List, theme, hidden sections, recent searches).
  ipcMain.handle('native:prefs', wrap(() => api.get('/api/user-prefs', { ttlMs: 0, fresh: true })));
  // My List, kept with the member's account (renderer/native/myListSync.mjs; site routes/my-list.js).
  ipcMain.handle('native:myListSync', wrap((owner, changes) => api.post('/api/my-list/sync', { owner: String(owner || ''), changes: Array.isArray(changes) ? changes.slice(0, 2000) : [] })));
  // The member's own download history and the related titles the site works out from it (Game Radar).
  ipcMain.handle('native:appProgress', wrap(() => api.get('/api/app-progress', { ttlMs: 60 * 1000 })));
  // Sign out: forget the saved sign-in on this PC (the app then offers Sign in again).
  ipcMain.handle('native:logout', wrap(async () => { if (clearSession) clearSession(); if (clearLoginTraces) await clearLoginTraces(); return { signedOut: true }; }));
  // Save what is on screen as a PDF (the Admin pages carry a print layout). The member picks where it goes.
  ipcMain.handle('native:savePdf', wrap(async (title) => {
    const name = String(title || 'ARMGDDN report').replace(/[^A-Za-z0-9 _-]/g, '').trim().slice(0, 60) || 'ARMGDDN report';
    const pick = await dialog.showSaveDialog(win, { title: 'Save as PDF', defaultPath: name + '.pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (pick.canceled || !pick.filePath) return { saved: false };
    const buf = await win.webContents.printToPDF({ printBackground: true, pageSize: 'Letter', margins: { marginType: 'default' } });
    await fs.promises.writeFile(pick.filePath, buf);
    return { saved: true, name: path.basename(pick.filePath), bytes: buf.length };
  }));
  ipcMain.handle('native:exportList', wrap(async (remote, format) => {
    const { path: p, fmt } = exportPath(remote, format);
    const f = await api.file(p, { timeoutMs: 3 * 60 * 1000 });   // the site builds the whole list before it answers
    const name = exportFileName(f.disposition, remote, fmt);
    const pick = await dialog.showSaveDialog(win, { title: 'Save the list', defaultPath: name, filters: [{ name: fmt === 'xlsx' ? 'Excel' : 'CSV', extensions: [fmt] }] });
    if (pick.canceled || !pick.filePath) return { saved: false };
    await fs.promises.writeFile(pick.filePath, f.buf);
    return { saved: true, name: path.basename(pick.filePath), bytes: f.buf.length };
  }));
  // Links in details and notices: https and a short list of hosts only.
  ipcMain.handle('native:openLink', wrap(async (url) => {
    const u = new URL(String(url || ''));
    if (u.protocol !== 'https:' || !LINK_HOSTS.has(u.hostname)) throw Object.assign(new Error('That link is not allowed'), { kind: 'http', status: 400 });
    await shell.openExternal(u.toString());
    return { opened: true };
  }));
  ipcMain.handle('native:stats', wrap(async () => api.stats));

  // Looks (native/looks.js): the page asks which ones there are and opens one by its id; the package itself never passes through the page.
  const looks = createLooks({ get: api.get, fs, dir: path.join(require('electron').app.getPath('userData'), 'looks'), log });
  ipcMain.handle('native:looks', wrap(() => looks.list()));
  ipcMain.handle('native:lookOpen', wrap((id) => looks.open(String(id || ''))));
  ipcMain.handle('native:padLook', wrap((m) => padLook.press(win.webContents, m, LOOK_SCHEME)));   // controller presses in a look (native/padLook.js)
  protocol.handle(LOOK_SCHEME, (request) => { const r = looks.respond(request.url); return new Response(r.body, { status: r.status, headers: r.headers }); });

  protocol.handle('armgddn-img', async (request) => {
    try {
      const u = new URL(request.url).searchParams.get('u');
      const route = coverRoute(u);
      if (!route) return new Response('', { status: 400 });
      if (route.kind === 'site') {
        const img = await api.image(route.path);
        return new Response(img.buf, { status: 200, headers: { 'Content-Type': img.type, 'Cache-Control': 'max-age=86400', 'Access-Control-Allow-Origin': 'null' } });
      }
      let hit = direct.get(route.url);
      if (!hit) {
        const bad = failedDirect.get(route.url);
        if (bad && Date.now() - bad < 5 * 60 * 1000) return new Response('', { status: 404 });
        hit = await fetchDirect(route.url);
        if (!hit) {
          failedDirect.set(route.url, Date.now());
          if (failedDirect.size > 500) { const t = Date.now(); for (const [k, at] of failedDirect) if (t - at >= 5 * 60 * 1000) failedDirect.delete(k); while (failedDirect.size > 500) failedDirect.delete(failedDirect.keys().next().value); }
          return new Response('', { status: 404 });
        }
        if (hit.buf.length < 2 * 1024 * 1024) direct.set(route.url, hit);
      }
      return new Response(hit.buf, { status: 200, headers: { 'Content-Type': hit.type, 'Cache-Control': 'max-age=86400', 'Access-Control-Allow-Origin': 'null' } });
    } catch (e) {
      try { log('[Native] cover failed: ' + (e && e.kind ? e.kind : 'error') + ' ' + (e && e.status ? e.status : '') + ' ' + (e && e.message ? String(e.message).slice(0, 80) : '') + ' ' + new URL(new URL(request.url).searchParams.get('u') || 'https://x/').hostname); } catch (e2) { }
      return new Response('', { status: e && e.kind === 'auth' ? 401 : 502 });
    }
  });

  const win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 900, minHeight: 600, backgroundColor: '#0b1220', title: 'ARMGDDN App',
    webPreferences: { preload: path.join(appDir, 'preload-native.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, autoplayPolicy: 'no-user-gesture-required', additionalArguments: process.argv.some((x) => x.startsWith('--native-shot') || x === '--native-quiet') ? ['--native-quiet'] : [] }
  });
  // A window that opens sticking out past its screen (DMP's wide screen, right after updates) is put back to fill it (windowFit.js).
  try { require('./windowFit').watchFit(win, require('electron').screen, log); } catch (e) { log('[Window] fit watch not started: ' + e.message); }
  // Opens centred at a size that suits the screen, or maximized if the member left it maximized last time (George 2026-12-06).
  try { require('./windowFit').placeWindow(win, require('electron').screen, windowState, log); } catch (e) { log('[Window] place failed: ' + e.message); }
  // Electron 44+ passes one event object ({ level: 'info' | 'warning' | 'error' | 'debug', message, lineNumber, sourceId }); older versions pass separate arguments with a number level.
  win.webContents.on('console-message', (e, ...legacy) => {
    const d = e && typeof e.message === 'string' ? e : { level: legacy[0], message: legacy[1], lineNumber: legacy[2], sourceId: legacy[3] };
    const lvl = typeof d.level === 'number' ? (d.level >= 3 ? 'error' : d.level === 2 ? 'warning' : 'info') : String(d.level || 'info');
    if (lvl === 'error' || lvl === 'warning') log('[Native] page ' + lvl + ': ' + String(d.message).slice(0, 300) + ' (' + String(d.sourceId || '').split('/').pop() + ':' + (d.lineNumber || 0) + ')');
  });
  // YouTube refuses an embed that arrives with no website address (error 153) and a local page has none, so the player request carries the
  // site's address, as it does on the website. Only YouTube's embed URLs get it.
  try {
    win.webContents.session.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube-nocookie.com/embed/*', 'https://www.youtube.com/embed/*'] }, (details, cb) => {
      const h = { ...details.requestHeaders, Referer: 'https://www.armgddnbrowser.com/' };
      cb({ requestHeaders: h });
    });
  } catch (e) { log('[Native] could not set the YouTube referrer: ' + e.message); }
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('will-frame-navigate', (e) => { if (!e.isMainFrame && !/^(https:\/\/www\.youtube(-nocookie)?\.com|armgddn-look:)\//.test(String(e.url))) e.preventDefault(); });   // nothing in a frame may go anywhere else
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const load = () => win.loadFile(path.join(appDir, 'renderer', 'native', 'index.html')).catch((e) => log('[Native] page did not load: ' + e.message));
  try {
    if (screens.begin()) screensOn = screenUpdates.attach({ screens, win, protocol, net: require('electron').net, load, log });
    if (screensUsed) screensUsed(() => screens.n);
  } catch (e) { screens.fail('could not be used (' + e.message + ')'); }
  load();
  const look4Screens = () => { if (getToken()) screens.refresh().catch((e) => log('[Screens] ' + (e && e.message))); };
  setTimeout(look4Screens, 20 * 1000); setInterval(look4Screens, 60 * 60 * 1000);
  // `--native-shot=<file.png>`: after the page has had time to load, save a screenshot (used to check the layout without watching the window).
  // The screenshot flags (and --native-tab/-click/-eval/-scroll that ride on them) run any script in the signed-in window, so an installed
  // build ignores them unless ARMGDDN_NATIVE_SHOT=1 is set for debugging (review, Nov 25 2026). Running from source (npm start, the preview
  // tool, CI) keeps them.
  const shotAllowed = !require('electron').app.isPackaged || process.env.ARMGDDN_NATIVE_SHOT === '1';
  const shot = shotAllowed ? (process.argv.find((a) => a.startsWith('--native-shot=')) || '').slice('--native-shot='.length) : '';
  if (shot) win.webContents.once('did-finish-load', () => setTimeout(async () => { try { const tab = (process.argv.find((a) => a.startsWith('--native-tab=')) || '').slice('--native-tab='.length); if (tab) { await win.webContents.executeJavaScript('Array.from(document.querySelectorAll(".tab")).find((b) => b.textContent.trim() === ' + JSON.stringify(tab) + ')?.click()'); await new Promise((r) => setTimeout(r, 6000)); } if (process.argv.includes('--native-scroll')) { await win.webContents.executeJavaScript('new Promise((res) => { const g = document.querySelector(".grid"); let n = 0; const t = setInterval(() => { g.scrollTop += 900; if (++n >= 40) { clearInterval(t); g.scrollTop = 0; setTimeout(res, 1500); } }, 400); })'); } { const click = (process.argv.find((a) => a.startsWith('--native-click=')) || '').slice('--native-click='.length); if (click) { for (const sel of click.split('>>>')) { await win.webContents.executeJavaScript('document.querySelector(' + JSON.stringify(sel) + ')?.click()'); await new Promise((r) => setTimeout(r, 3500)); } } } { const ev = (process.argv.find((a) => a.startsWith('--native-eval=')) || '').slice('--native-eval='.length); if (ev) { for (const code of ev.split('>>>')) { try { await win.webContents.executeJavaScript(code); } catch (e7) { log('[Native] eval failed: ' + e7.message); } await new Promise((r) => setTimeout(r, 6000)); } } } { try { require('fs').unlinkSync(shot); } catch (e5) { } let img = null; for (let i = 0; i < 4 && !img; i++) { try { img = await win.webContents.capturePage(); } catch (e6) { await new Promise((r) => setTimeout(r, 1500)); } } if (!img) throw new Error('capturePage kept failing'); require('fs').writeFileSync(shot, img.toPNG()); } log('[Native] screenshot saved'); try { log('[Native] metrics ' + JSON.stringify(await win.webContents.executeJavaScript("(() => { const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); const c = getComputedStyle(el); return { w: Math.round(b.width), h: Math.round(b.height), display: c.display, cv: c.contentVisibility }; }; const card = document.querySelector('.card'); return { cards: document.querySelectorAll('.card').length, grid: r(document.querySelector('.grid')), card: r(card), cover: r(card && card.querySelector('.cover')), img: r(card && card.querySelector('img')), meta: r(card && card.querySelector('.meta')), rows: getComputedStyle(document.querySelector('.grid')).gridTemplateRows.slice(0, 80) }; })()"))); } catch (e4) { } } catch (e) { log('[Native] screenshot failed: ' + e.message); } }, Number((process.argv.find((a) => a.startsWith('--native-wait=')) || '').slice('--native-wait='.length)) || 6000));
  try { require('./hangWatch').watchWindow(win, log, 'Browser'); } catch (e) { log('[Native] hang watch not started: ' + e.message); }
  log('[Native] preview window opened');
  return win;
}

module.exports = { start, autofixMessage, registerSchemes, wrap, installFeedbackBody, gameHealthPath, browsePath, exportPath, exportFileName, inboxPath, inboxReadBody, friendBody, friendMessagesPath, LINK_HOSTS };
