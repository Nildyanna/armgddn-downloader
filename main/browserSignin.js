// "Sign in with your own browser" (the sign-in window's top strip, Dec 14 2026). A member asked to see and check the real address
// while signing in, instead of trusting an app window: this opens the website in their own browser, the website hands the App
// session back through an armgddn://signin link, and the App takes it ONLY when it started that browser sign-in itself a moment
// ago. The state below is the proof: 24 random bytes made here, sent out in the browser link, and required back (timing-safe,
// single use, 10 minutes). Without it any web page could open armgddn://signin?token=... and swap the member's sign-in for
// someone else's account, which deepLinks.js promises never happens.
const crypto = require('crypto');

const TTL_MS = 10 * 60 * 1000;
const STATE_RE = /^[A-Za-z0-9_-]{16,64}$/;
const TOKEN_RE = /^[A-Za-z0-9._-]{8,400}$/;      // the same app-session token shape the comics/music links carry
const SITE_URL = 'https://armgddnbrowser.com/';

const newState = () => crypto.randomBytes(24).toString('base64url');

const signinUrl = (state) => SITE_URL + '?appSignin=1&state=' + encodeURIComponent(state);

// pending: { state, at } from the strip's button, or null. Returns { ok } or { ok: false, reason }.
function check(pending, token, state, now) {
  if (!pending || typeof pending.state !== 'string' || !pending.state) return { ok: false, reason: 'no browser sign-in was started from this app' };
  if (!(now - Number(pending.at) <= TTL_MS)) return { ok: false, reason: 'the browser sign-in started too long ago' };
  if (typeof state !== 'string' || !STATE_RE.test(state)) return { ok: false, reason: 'bad state' };
  const a = Buffer.from(state);
  const b = Buffer.from(pending.state);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false, reason: 'state does not match the sign-in this app started' };
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return { ok: false, reason: 'bad token' };
  return { ok: true };
}

module.exports = { newState, signinUrl, check, TTL_MS, STATE_RE, TOKEN_RE };
