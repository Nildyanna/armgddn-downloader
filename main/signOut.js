'use strict';
// Signing out: forgets the sign-in on this PC, then tells the site to cancel it, so a copy of it stops working too. This PC is signed out
// either way; when the site can't be reached the old sign-in ends there by itself (30 days without use).
const ctx = require('./context');
const { logToFile } = require('./log');
const { savedSessionToken, clearSession } = require('./session');
const { postJsonWithBearer } = require('./siteApi');

const SIGN_OUT_URL = 'https://www.armgddnbrowser.com/api/app-signout';

function signOut() {
  const token = savedSessionToken();
  clearSession();
  for (const s of [ctx.comicsState, ctx.musicState]) if (s) { s.token = ''; s.accepted = ''; }   // sign-ins that came with a link
  if (!token) return Promise.resolve(false);
  return postJsonWithBearer(SIGN_OUT_URL, {}, token).then((r) => {
    const ok = r.statusCode === 200 || r.statusCode === 401;   // 401: the site had already ended it
    logToFile(ok ? '[sign-out] cancelled on the site' : `[sign-out] the site answered ${r.statusCode}; signed out on this PC only`);
    return ok;
  }).catch((e) => { logToFile(`[sign-out] the site could not be reached; signed out on this PC only (${e && e.message})`); return false; });
}

module.exports = { signOut, SIGN_OUT_URL };
