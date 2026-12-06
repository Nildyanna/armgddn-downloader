'use strict';
// When a failed download tries again by itself (Dec 6 2026). In 14 days 642 App downloads failed, 564 of them on the member's connection;
// the old automatic retry stopped after 5 tries and forgot everything when the App closed. Now a connection failure keeps trying for up to
// 24 hours from the first failure, with growing gaps, one try at a time per download (main/downloadControl.js scheduleAutoRetry runs it).
// Pure: no timers, no files, so it can be tested on its own.

const MIN = 60 * 1000;
// The wait before try 1, 2, 3, 4, 5; after that every 30 minutes.
const GAPS_MS = [1 * MIN, 2 * MIN, 5 * MIN, 10 * MIN, 15 * MIN];
const LATER_GAP_MS = 30 * MIN;
const WINDOW_MS = 24 * 60 * MIN;
// A try that kept downloading this long before it failed again worked: the next failure starts a fresh 24 hours, from a 1 minute gap.
const HEALTHY_MS = 30 * MIN;
// Expired links and sign-in trouble: a resume fetches a fresh link with the same sign-in, which can work, but repeating it for a day cannot.
// These keep the old budget of a few tries and never come back after a restart.
const EXPIRED_RE = /(link expired|sign-?in expired|session expired|log in again|sign in again|unauthori[sz]ed|forbidden|\b40[13]\b)/i;

// The gap before try number n (1-based).
function gapBefore(n) {
  const i = Math.max(1, Math.floor(Number(n) || 1)) - 1;
  return i < GAPS_MS.length ? GAPS_MS[i] : LATER_GAP_MS;
}

// 'network' (keeps trying for 24 hours), 'expired' (a few tries only) or '' (never retried by itself).
function failureKind(error, { transientRe, blockRe }) {
  const err = String(error || '');
  if (!err) return '';
  if (blockRe && blockRe.test(err)) return '';
  if (!transientRe || !transientRe.test(err)) return '';
  if (EXPIRED_RE.test(err)) return 'expired';
  return 'network';
}

// Whether to try again, and when. tries = automatic tries already made in this run of failures; since = when the run started (ms).
// Returns { retry: true, kind, tryNumber, gapMs, at } or { retry: false, kind, why }.
function retryDecision({ error, tries, since, now, transientRe, blockRe, shortMax = 5 }) {
  const kind = failureKind(error, { transientRe, blockRe });
  const done = Math.max(0, Math.floor(Number(tries) || 0));
  const t = Number(now) || Date.now();
  if (!kind) return { retry: false, kind, why: 'not a failure that a retry fixes' };
  const tryNumber = done + 1;
  const gapMs = gapBefore(tryNumber);
  if (kind === 'expired') {
    if (done >= shortMax) return { retry: false, kind, why: `gave up after ${done} tries (expired link or sign-in)` };
    return { retry: true, kind, tryNumber, gapMs, at: t + gapMs };
  }
  const start = Number(since) || t;
  if (t + gapMs > start + WINDOW_MS) return { retry: false, kind, why: `gave up after ${done} tries over 24 hours` };
  return { retry: true, kind, tryNumber, gapMs, at: t + gapMs };
}

// Where a run of failures stands after a failure: a new run when there is none, or when the last try kept going long enough to count as working.
function episodeAfterFailure({ since, tries, lastTryAt, now }) {
  const t = Number(now) || Date.now();
  if (!Number(since)) return { since: t, tries: 0, fresh: true };
  if (Number(lastTryAt) && t - Number(lastTryAt) >= HEALTHY_MS) return { since: t, tries: 0, fresh: true };
  return { since: Number(since), tries: Math.max(0, Math.floor(Number(tries) || 0)), fresh: false };
}

// After a restart: a download saved while waiting to retry a connection failure resumes by itself when the run started under 24 hours ago.
function resumesAfterRestart(entry, now = Date.now()) {
  const since = Number(entry && entry.retrySince) || 0;
  return since > 0 && since <= now && now - since < WINDOW_MS;
}

module.exports = { GAPS_MS, LATER_GAP_MS, WINDOW_MS, HEALTHY_MS, EXPIRED_RE, gapBefore, failureKind, retryDecision, episodeAfterFailure, resumesAfterRestart };
