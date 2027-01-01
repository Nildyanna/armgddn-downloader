// Sign-in help (Dec 6 2026): when signing in does not finish, the login screen says what to check and offers Start again.
// Members asked Tulip about it again and again ("stuck on the telegram login", "no confirm arrives", "authentication error").
// Pure: the main process reports what it saw in the sign-in window (main/appWindows.js loginState), this picks the help.
// Every step here is backed by the code: the website's own error codes (telegram-auth-handler.php, routes/telegram.js),
// the App's Wiki (2.2 Log in) for where the confirmation arrives, and Chromium's load error codes.

export const HELP_AFTER_MS = 60 * 1000;
export const GROUP_HANDLE = '@ARMGDDNGames';
export const GROUP_URL = 'https://t.me/ARMGDDNGames';
// Tulip's "Missed the captcha?" private chat for the group (Dec 15 2026): about 45% of joiners never find the welcome button, and the
// sign-in screen used to send them back to it. The site sends this link with CAPTCHA_PENDING; this is the fallback if it does not.
export const CAPTCHA_URL = 'https://t.me/MissTulipBot?start=captcha_-1001886365813';
const captchaLink = (u) => (typeof u === 'string' && /^https:\/\/t\.me\/[A-Za-z0-9_]+\?start=[A-Za-z0-9_-]+$/.test(u)) ? u : CAPTCHA_URL;

const CONFIRM_STEPS = [
  'The confirmation comes as a message from the official Telegram account inside Telegram, not as a text or SMS. Open Telegram on your phone or PC, signed in with the same number, and tap Confirm.',
  'Enter your number in international format, with the country code.',
  'If nothing arrives, press Start again.',
];

// Website error codes (window.__lastAuthError.code on the sign-in page).
const SITE = {
  AUTH_TG_NOT_MEMBER: { key: 'not-member', title: 'That Telegram account is not in the ARMGDDN group',
    steps: ['Sign in with the Telegram account that is in the ARMGDDN group. A new phone number can mean a different account.',
      'Just joined? Press the CAPTCHA button in the welcome message within 1 hour, then press Start again.'] },
  AUTH_TG_INVALID: { key: 'not-accepted', title: 'The website did not accept this Telegram login',
    steps: ['This happens when the login is too old or did not come through whole. Press Start again and sign in from the beginning.'] },
  AUTH_TG_RETRY: { key: 'tg-busy', title: 'Telegram could not be checked just now', steps: ['Wait a minute, then press Start again.'] },
  AUTH_TG_CHECK_FAILED: { key: 'tg-busy', title: 'Telegram could not be checked just now', steps: ['Wait a minute, then press Start again.'] },
  AUTH_FEDBANNED: { key: 'banned', title: 'This account cannot sign in', restart: false,
    steps: ['Ask in the ARMGDDN Telegram group if you think this is a mistake.'] },
  AUTH_IP_BANNED: { key: 'banned', title: 'This account cannot sign in', restart: false,
    steps: ['Ask in the ARMGDDN Telegram group if you think this is a mistake.'] },
  AUTH_SERVER_MISCONFIG: { key: 'server', title: "A problem on the website's side", steps: ['Try again in a few minutes.'] },
};
const SITE_OTHER = { key: 'site-error', title: 'The website showed an error',
  steps: ['Press Start again and sign in from the beginning.', 'If the same error comes back, ask in the ARMGDDN Telegram group and say what it says.'] };

// Chromium net error codes (did-fail-load errorCode).
const ERR_INTERNET_DISCONNECTED = -106;
const ERR_CERT_DATE_INVALID = -201;
const ERR_ABORTED = -3;

function loadHelp(p) {
  const code = Number(p.code);
  if (p.telegram) return { key: 'telegram-blocked', title: "Telegram's login could not load",
    steps: ['A DNS filter or VPN can block it: allow telegram.org and oauth.telegram.org.', 'Then press Start again.'] };
  if (code === ERR_CERT_DATE_INVALID) return { key: 'clock', title: 'The secure connection failed because of the date',
    steps: ["Check that this PC's date, time and time zone are correct, then press Start again."] };
  if (code === ERR_INTERNET_DISCONNECTED) return { key: 'offline', title: 'This PC is offline', steps: ['Connect to the internet, then press Start again.'] };
  return { key: 'page-failed', title: 'The sign-in page could not load',
    steps: ['Check your internet connection, VPN or firewall, then press Start again.'] };
}

// On a fresh sign-in the website's own session check fails first and the sign-in window shows "Authentication Required: Your session has
// expired or could not be validated" (default.php, no error code) before the member has done anything. That is the normal starting state,
// not a failure; members read it as "login outdated", so the minute-later help says so.
const SESSION_NOTICE = 'Authentication Required';
const NOTICE_STEP = 'The sign-in window may say your session has expired. That is normal for a new sign-in: press the blue Telegram login button there.';
const isSessionNotice = (p) => !!(p && p.kind === 'site' && !p.code && String(p.title || '').trim() === SESSION_NOTICE);

// state: { open, startedAt, problem } from the main process, plus closed (the window shut before sign-in finished) and now.
// problem: { kind: 'site', code, title } | { kind: 'load', code, telegram } | { kind: 'mint' }.
// Returns null (no help yet) or { key, title, steps, restart }.
const CAPTCHA_STEP_1 = "You are in the group, but you haven't finished the welcome captcha yet, so sign-in is on hold until you do.";
const CAPTCHA_STEP_2 = 'Press Finish the captcha. Tulip opens a private chat with the captcha button. Press it there, then press Start again.';
const CAPTCHA_BUTTON = 'Finish the captcha';

export function signinHelp(state) {
  const s = state || {};
  const notice = isSessionNotice(s.problem);
  const p = notice ? null : (s.problem || null);
  const out = (h) => ({ key: h.key, title: h.title, steps: h.steps.slice(), restart: h.restart !== false, ...(h.link ? { link: h.link } : {}) });
  const confirmSteps = notice ? [NOTICE_STEP, ...CONFIRM_STEPS] : CONFIRM_STEPS;
  if (p && p.kind === 'site') return out(SITE[String(p.code || '')] || SITE_OTHER);
  if (p && p.kind === 'load' && Number(p.code) !== ERR_ABORTED) return out(loadHelp(p));
  if (p && p.kind === 'captcha') return out({ key: 'captcha', title: 'Finish the captcha in the ARMGDDN group first',
    steps: [CAPTCHA_STEP_1, CAPTCHA_STEP_2], link: { url: captchaLink(p.captchaUrl), label: CAPTCHA_BUTTON } });
  if (p && p.kind === 'mint') return out({ key: 'finish-failed', title: 'You confirmed, but the App could not finish signing in', steps: ['Press Start again and sign in once more.'] });
  if (s.closed) return out({ key: 'closed', title: 'Sign-in did not finish', steps: confirmSteps });
  const started = Number(s.startedAt) || 0;
  if (s.open && started && (Number(s.now) || 0) - started >= HELP_AFTER_MS) return out({ key: 'slow', title: 'Having trouble signing in?', steps: confirmSteps });
  return null;
}

// Signed out because the member left the group (native/clickCheck.js): the sign-in screen says so and how to come back.
export const LEFT_HELP = { key: 'left-group', title: 'You are no longer in the ARMGDDN Telegram group', restart: false,
  steps: ['The App only works for members of the group, so it signed you out.', 'Join the group again and press the CAPTCHA button in the welcome message within 1 hour.', 'Then sign in here again. It can take a minute before the App sees that you are back.'],
  link: { url: GROUP_URL, label: 'Open the group' } };

// Every English text above, for the translation files (tools/i18n/src/extra.json) and the test that checks they are all there.
export function allTexts() {
  const set = new Set(['Having trouble signing in?', 'Start again', 'Still stuck? Ask in the ARMGDDN Telegram group:', 'Sign-in did not finish',
    'You confirmed, but the App could not finish signing in', 'Press Start again and sign in once more.', NOTICE_STEP, ...CONFIRM_STEPS,
    'Finish the captcha in the ARMGDDN group first', CAPTCHA_STEP_1, CAPTCHA_STEP_2, CAPTCHA_BUTTON, LEFT_HELP.title, ...LEFT_HELP.steps, LEFT_HELP.link.label]);
  for (const h of [...Object.values(SITE), SITE_OTHER, loadHelp({ telegram: true }), loadHelp({ code: ERR_CERT_DATE_INVALID }), loadHelp({ code: ERR_INTERNET_DISCONNECTED }), loadHelp({ code: -105 })]) {
    set.add(h.title); h.steps.forEach((x) => set.add(x));
  }
  return [...set];
}
