'use strict';
// Every click in the App asks the site whether the member is still in the ARMGDDN Telegram group (site routes/app-in-group.js). The click itself
// never waits for the answer; only starting a download does, and for a few seconds at most. Which button was pressed is not sent.
// Only a clear "not in the group" or "sign-in refused" counts. No internet, a busy site or an older site leaves everything as it was.
const PATH = '/api/app/in-group';
const GAP_MS = 3000;          // clicks this close together share one answer
const GATE_MS = 3000;

function createClickCheck({ get, getToken, now = () => Date.now(), gapMs = GAP_MS, gateMs = GATE_MS }) {
  let token = '', at = 0, last = null, asking = null;

  async function ask(mine) {
    let state = 'unknown';
    try { const r = await get(PATH, { ttlMs: 0, fresh: true }); state = r && r.member === true ? 'in' : 'unknown'; }
    catch (e) { if (e && e.status === 401) state = e.body && e.body.code === 'NOT_IN_CHANNEL' ? 'left' : 'expired'; }
    if (mine !== token) return 'unknown';          // signed out or in again meanwhile: an answer about the old sign-in says nothing now
    last = state; at = now();
    return state;
  }

  function click() {
    const t = String(getToken() || '');
    if (!t) return Promise.resolve('unknown');
    if (t !== token) { token = t; last = null; asking = null; }
    if (asking) return asking;
    if (last && now() - at < gapMs) return Promise.resolve(last);
    const p = ask(t).finally(() => { if (asking === p) asking = null; });
    asking = p;
    return p;
  }

  // Before a download starts: waits for the answer to the click that started it. Throws only when the member is no longer in the group.
  async function gate() {
    let timer;
    const state = await Promise.race([click(), new Promise((r) => { timer = setTimeout(() => r('unknown'), gateMs); })]);
    clearTimeout(timer);
    if (state === 'left') throw Object.assign(new Error('You are no longer in the ARMGDDN Telegram group.'), { kind: 'auth', status: 401 });
  }

  return { click, gate };
}

module.exports = { createClickCheck, PATH, GAP_MS, GATE_MS };
