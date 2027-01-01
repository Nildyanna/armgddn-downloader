// Sign-in help on the login screen (Dec 6 2026): which help shows for which situation, that every text is translated, and the wiring.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const load = () => import(path.join(root, 'renderer', 'native', 'signinHelp.mjs'));

test('nothing shows before a minute has passed with the window open and no error', async () => {
  const { signinHelp, HELP_AFTER_MS } = await load();
  assert.equal(HELP_AFTER_MS, 60000);
  assert.equal(signinHelp(null), null);
  assert.equal(signinHelp({ open: false, startedAt: 0, now: 1e6 }), null, 'not started');
  assert.equal(signinHelp({ open: true, startedAt: 1000, now: 1000 + 59999 }), null);
  const h = signinHelp({ open: true, startedAt: 1000, now: 1000 + 60000 });
  assert.equal(h.key, 'slow');
  assert.equal(h.title, 'Having trouble signing in?');
  assert.ok(h.restart);
  assert.ok(h.steps[0].includes('official Telegram account') && h.steps[0].includes('not as a text or SMS'), 'where the confirmation arrives (Wiki 2.2)');
  assert.ok(h.steps.some((x) => x.includes('country code')));
});

test('a website error shows its own help at once, before the minute', async () => {
  const { signinHelp } = await load();
  const at = (code) => signinHelp({ open: true, startedAt: 1000, now: 2000, problem: { kind: 'site', code } });
  assert.equal(at('AUTH_TG_NOT_MEMBER').key, 'not-member');
  assert.ok(at('AUTH_TG_NOT_MEMBER').steps.some((x) => x.includes('CAPTCHA')));
  assert.equal(at('AUTH_TG_INVALID').key, 'not-accepted');
  assert.equal(at('AUTH_TG_RETRY').key, 'tg-busy');
  assert.equal(at('AUTH_TG_CHECK_FAILED').key, 'tg-busy');
  assert.equal(at('AUTH_SERVER_MISCONFIG').key, 'server');
  assert.equal(at('AUTH_FEDBANNED').key, 'banned');
  assert.equal(at('AUTH_FEDBANNED').restart, false, 'Start again cannot help a ban');
  assert.equal(at('AUTH_IP_BANNED').restart, false);
  assert.equal(at('SOMETHING_NEW').key, 'site-error', 'an unknown code still gets help');
  assert.equal(at('').key, 'site-error', 'an error with no code (Access Denied) too');
});

test('the website\'s own "Authentication Required" notice on a fresh sign-in is not a failure (seen in a real run, Dec 6 2026)', async () => {
  const { signinHelp } = await load();
  const notice = { kind: 'site', code: '', title: 'Authentication Required' };
  assert.equal(signinHelp({ open: true, startedAt: 1000, now: 2000, problem: notice }), null, 'no help at once');
  const h = signinHelp({ open: true, startedAt: 1000, now: 1000 + 60000, problem: notice });
  assert.equal(h.key, 'slow');
  assert.ok(h.steps[0].includes('may say your session has expired'), 'the minute-later help explains the notice first');
  assert.ok(!signinHelp({ open: true, startedAt: 1000, now: 1000 + 60000 }).steps[0].includes('session has expired'), 'only when the notice was shown');
  assert.equal(signinHelp({ open: true, startedAt: 1000, now: 2000, problem: { kind: 'site', code: '', title: 'Access Denied' } }).key, 'site-error');
});

test('a page that does not load: Telegram blocked, the PC clock, offline, anything else; an aborted load is no failure', async () => {
  const { signinHelp } = await load();
  const at = (p) => signinHelp({ open: true, startedAt: 1000, now: 2000, problem: { kind: 'load', ...p } });
  assert.equal(at({ code: -105, telegram: true }).key, 'telegram-blocked');
  assert.equal(at({ code: -201 }).key, 'clock');
  assert.ok(at({ code: -201 }).steps[0].includes('date, time and time zone'));
  assert.equal(at({ code: -106 }).key, 'offline');
  assert.equal(at({ code: -105 }).key, 'page-failed');
  assert.equal(at({ code: -3 }), null);
});

test('signed in on the website but the App token failed, and a window closed early', async () => {
  const { signinHelp } = await load();
  assert.equal(signinHelp({ open: true, startedAt: 1000, now: 2000, problem: { kind: 'mint' } }).key, 'finish-failed');
  assert.equal(signinHelp({ open: false, closed: true, startedAt: 1000, now: 2000 }).key, 'closed');
  // a known error says more than "closed"
  assert.equal(signinHelp({ open: false, closed: true, startedAt: 1000, now: 2000, problem: { kind: 'site', code: 'AUTH_TG_NOT_MEMBER' } }).key, 'not-member');
});

test('the result is a copy: changing it does not change the next answer', async () => {
  const { signinHelp } = await load();
  const a = signinHelp({ closed: true });
  a.steps.push('x');
  assert.ok(!signinHelp({ closed: true }).steps.includes('x'));
});

test('every help text is translated into each language', async () => {
  const { allTexts } = await load();
  const texts = allTexts();
  assert.ok(texts.length > 25);
  for (const lang of ['fr', 'es', 'pt-BR', 'de', 'ru']) {
    const dict = JSON.parse(fs.readFileSync(path.join(root, 'renderer', 'native', 'i18n', lang + '.json'), 'utf8'));
    for (const en of texts) assert.ok(typeof dict[en] === 'string' && dict[en].length, `${lang}: missing "${en}"`);
  }
});

test('member text never says Companion, and offers the group, not Ask Tulip', async () => {
  const { allTexts, GROUP_URL } = await load();
  // The captcha step names Tulip's private chat on purpose (George approved the wording Dec 15 2026); it is not Ask Tulip.
  for (const s of allTexts()) { assert.ok(!/companion/i.test(s), s); if (!s.startsWith('Press Finish the captcha.')) assert.ok(!/tulip/i.test(s), s); }
  assert.equal(GROUP_URL, 'https://t.me/ARMGDDNGames');
  const { LINK_HOSTS } = require(path.join(root, 'native', 'bridge.js'));
  assert.ok(LINK_HOSTS.has(new URL(GROUP_URL).hostname), 'the group link is allowed by native:openLink');
});

test('wiring: the login screen polls the state, logs the help it shows, and Start again closes the window first', () => {
  const app = fs.readFileSync(path.join(root, 'renderer', 'native', 'app.mjs'), 'utf8');
  const screen = app.slice(app.indexOf('function LoginScreen('), app.indexOf('function Card(props)'));
  assert.ok(screen.includes('api.loginState()') && screen.includes('api.loginHelpShown(h.key)') && screen.includes('api.loginRestart()'));
  assert.ok(app.includes('<${LoginScreen} expired=${expired} left=${leftGroup} onSignIn=${signIn} />'));
  const bridge = fs.readFileSync(path.join(root, 'native', 'bridge.js'), 'utf8');
  assert.ok(bridge.includes("'[Native] sign-in help shown: ' + k"));
  const win = fs.readFileSync(path.join(root, 'main', 'appWindows.js'), 'utf8');
  assert.ok(win.includes("'did-fail-load'") && win.includes('window.__lastAuthError') && win.includes("noteLoginProblem({ kind: 'mint' }"));
  assert.ok(win.includes('loginState.open = false;'), 'closing the window ends the attempt');
});

test('captcha held: Finish the captcha opens the private-chat link from the site, or the built-in one (Dec 15 2026)', async () => {
  const { signinHelp, CAPTCHA_URL } = await load();
  const site = 'https://t.me/MissTulipBot?start=captcha_-1001886365813';
  const h = signinHelp({ problem: { kind: 'captcha', captchaUrl: site } });
  assert.equal(h.key, 'captcha');
  assert.deepEqual(h.link, { url: site, label: 'Finish the captcha' });
  assert.ok(h.steps[1].startsWith('Press Finish the captcha.'));
  assert.equal(signinHelp({ problem: { kind: 'captcha', captchaUrl: '' } }).link.url, CAPTCHA_URL);
  assert.equal(signinHelp({ problem: { kind: 'captcha', captchaUrl: 'https://evil.example/x' } }).link.url, CAPTCHA_URL, 'only a t.me start link is used');
  assert.equal(signinHelp({ closed: true }).link, undefined, 'other help has no extra button');
  const { LINK_HOSTS } = require(path.join(root, 'native', 'bridge.js'));
  assert.ok(LINK_HOSTS.has(new URL(CAPTCHA_URL).hostname), 'native:openLink allows it');
  const app = fs.readFileSync(path.join(root, 'renderer', 'native', 'app.mjs'), 'utf8');
  assert.ok(app.includes('api.openLink(help.link.url)'), 'the login screen shows the button');
});
