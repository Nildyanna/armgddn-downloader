'use strict';
// "Message me on Telegram when a download finishes or fails" (Settings, off by default, Dec 31 2026). The site sends it to the signed-in member
// through Tulip (site routes/download-notice.js). Downloads that end close together go in one message. A failure counts once the App has given
// up on it: a download that is about to try again by itself is not reported.
const ctx = require('./context');
const { logToFile } = require('./log');

const TICK_MS = 5000;
const GATHER_MS = 20 * 1000;
const MAX_TITLES = 6;
const state = { post: null, waiting: [], timer: null, ticker: null, ran: new Set(), failing: new Map() };
const on = () => !!(ctx.settings && ctx.settings.telegramWhenDone);

function plainTitle(name) {                              // "Neon Drift v1234 -ARMGDDN" -> "Neon Drift"
  const t = String(name || '').replace(/[_\s]+/g, ' ').trim();
  return (t.replace(/\s*-\s*ARMGDDN\s*$/i, '').replace(/\s+v\d[\w.+-]*$/i, '').trim() || t || 'A download').slice(0, 150);
}
function bodyFor(waiting) { return { items: waiting.slice(0, MAX_TITLES), more: Math.max(0, waiting.length - MAX_TITLES) }; }

async function flush() {
  if (state.timer) { clearTimeout(state.timer); state.timer = null; }
  const list = state.waiting.splice(0);
  if (!list.length || !on() || !state.post) return;
  try { const r = await state.post(bodyFor(list)); logToFile(`[TellMe] ${list.length} download(s): ${r && r.delivered ? 'sent' : 'Telegram did not take it'}`); }
  catch (e) { logToFile('[TellMe] not sent: ' + (e && e.message)); }
}
function outcome(name, result) {
  if (!on()) return;
  state.waiting.push({ title: plainTitle(name), result });
  if (!state.timer) { state.timer = setTimeout(flush, GATHER_MS); if (state.timer.unref) state.timer.unref(); }
}

// Failures end in many places in the downloader, so they are read from the list: failed, not paused or cancelled, not about to retry, twice in a row.
// Only one that was seen running since the App opened counts, and once per run.
function watch(entries) {
  const seen = new Set();
  for (const [id, d] of entries) {
    if (!d) continue; seen.add(id);
    if (d.status !== 'error') { state.failing.delete(id); if (!d.paused && !d.cancelled && d.status !== 'paused') state.ran.add(id); continue; }
    if (d.paused || d.cancelled || d.__autoRetryPending) { state.failing.delete(id); continue; }
    if (!state.ran.has(id)) continue;
    const n = (state.failing.get(id) || 0) + 1; state.failing.set(id, n);
    if (n === 2) { state.ran.delete(id); outcome(d.name, 'failed'); }
  }
  for (const k of [...state.ran]) if (!seen.has(k)) state.ran.delete(k);
  for (const k of [...state.failing.keys()]) if (!seen.has(k)) state.failing.delete(k);
}

function register() {
  const { ipcMain } = require('electron');
  ipcMain.handle('tell-me-test', async () => {
    if (!state.post) return { ok: false };
    try { const r = await state.post({ test: true }); return { ok: !!(r && r.delivered), start: !!(r && r.start) }; } catch (e) { return { ok: false, error: String((e && e.message) || '').slice(0, 200) }; }
  });
  if (!state.ticker) { state.ticker = setInterval(() => { try { watch((ctx.activeDownloads && ctx.activeDownloads.entries()) || []); } catch (e) { } }, TICK_MS); if (state.ticker.unref) state.ticker.unref(); }
}

module.exports = { register, outcome, setPost: (f) => { state.post = f; }, plainTitle, bodyFor, _watch: watch, _flush: flush, _state: state, GATHER_MS };
