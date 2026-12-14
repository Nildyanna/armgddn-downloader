// Sign-in window address strip + "sign in with your own browser" (Dec 14 2026): the state check that keeps a web page from ever
// setting the member's sign-in, the popup's security settings, the translations, the strip's safety rules, and the wiring.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const bs = require(path.join(root, 'main', 'browserSignin.js'));
const { TEXTS, stripTexts, resolveLanguage } = require(path.join(root, 'main', 'authStripText.js'));
const { denyNewWindows } = require(path.join(root, 'main', 'windows.js'));
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');

test('own-browser sign-in: the state is random, long and URL-safe; the link goes to the website', () => {
  const a = bs.newState(); const b = bs.newState();
  assert.notEqual(a, b);
  assert.ok(bs.STATE_RE.test(a) && a.length >= 32, a);
  assert.equal(bs.signinUrl(a), 'https://armgddnbrowser.com/?appSignin=1&state=' + a);
});

test('own-browser sign-in: taken only with the state this app issued, within 10 minutes, with a token-shaped token', () => {
  const now = 1_800_000_000_000;
  const p = { state: bs.newState(), at: now };
  const tok = 'abcDEF123._-xyz';
  assert.deepEqual(bs.check(p, tok, p.state, now + 1000), { ok: true });
  assert.equal(bs.check(null, tok, p.state, now).ok, false, 'nothing started from this app');
  assert.equal(bs.check(p, tok, bs.newState(), now).ok, false, 'another state');
  assert.equal(bs.check(p, tok, p.state, now + bs.TTL_MS + 1).ok, false, 'too late');
  assert.equal(bs.check(p, tok, p.state.slice(0, -1), now).ok, false, 'a prefix of the state');
  assert.equal(bs.check(p, tok, p.state + 'x', now).ok, false, 'the state plus more');
  assert.equal(bs.check(p, 'bad token!', p.state, now).ok, false, 'bad token');
  assert.equal(bs.check(p, tok, '', now).ok, false, 'no state');
  assert.equal(bs.check({ state: '', at: now }, tok, '', now).ok, false, 'empty pending state');
  assert.equal(bs.check({ state: p.state, at: 'x' }, tok, p.state, now).ok, false, 'no start time');
});

test('Telegram\'s popup gets the strip but always keeps isolation, no Node and the sandbox; other sites stay blocked', () => {
  let handler = null;
  const win = { webContents: { setWindowOpenHandler(fn) { handler = fn; } } };
  denyNewWindows(win, ['oauth.telegram.org'], { webPreferences: { preload: '/x/strip.js', additionalArguments: ['--auth-strip=popup'], sandbox: false, nodeIntegration: true, contextIsolation: false } });
  const r = handler({ url: 'https://oauth.telegram.org/auth?bot_id=1' });
  assert.equal(r.action, 'allow');
  const wp = r.overrideBrowserWindowOptions.webPreferences;
  assert.equal(wp.preload, '/x/strip.js');
  assert.deepEqual([wp.sandbox, wp.nodeIntegration, wp.contextIsolation], [true, false, true], 'nothing passed in can weaken the popup');
  assert.equal(handler({ url: 'https://evil.example/' }).action, 'deny');
  assert.equal(handler({ url: 'http://oauth.telegram.org/' }).action, 'deny', 'https only');
  let plain = null;
  denyNewWindows({ webContents: { setWindowOpenHandler(fn) { plain = fn; } } }, ['oauth.telegram.org']);
  assert.deepEqual(plain({ url: 'https://oauth.telegram.org/' }), { action: 'allow' }, 'callers without a popup option are unchanged');
});

test('strip text: English by default, translated from the App\'s own files, same language rule as the App window', async () => {
  const I18N = path.join(root, 'renderer', 'native', 'i18n');
  assert.deepEqual(stripTexts('en', 'fr-FR', I18N), TEXTS);
  const fr = stripTexts('fr', 'en-US', I18N);
  assert.equal(fr.copy, 'Copier le lien');
  assert.notEqual(fr.trust, TEXTS.trust);
  assert.equal(stripTexts('auto', 'de-DE', I18N).copy, 'Link kopieren');
  assert.deepEqual(stripTexts('fr', 'en', '/no/such/dir'), TEXTS, 'a missing file falls back to English');
  assert.deepEqual(stripTexts('fr', 'en'), TEXTS, 'no folder given: English');
  const { resolveLanguage: appRule } = await import(path.join(root, 'renderer', 'native', 'i18n.mjs'));
  for (const [c, l] of [['auto', 'pt-PT'], ['auto', 'ru'], ['auto', 'ja-JP'], ['es', 'de'], ['xx', 'fr-CA'], [undefined, 'de-AT'], ['pt-BR', '']]) {
    assert.equal(resolveLanguage(c, l), appRule(c, l), c + ' / ' + l);
  }
});

test('strip text: every text has all five translations, and member text never says Companion or Tulip', () => {
  const extra = JSON.parse(read('tools', 'i18n', 'src', 'extra.json'));
  for (const en of Object.values(TEXTS)) {
    assert.ok(!/companion|tulip/i.test(en), en);
    for (const l of ['fr', 'es', 'pt-BR', 'de', 'ru']) {
      assert.ok(extra[en] && extra[en][l], `${l} missing for: ${en}`);
      assert.equal(JSON.parse(read('renderer', 'native', 'i18n', l + '.json'))[en], extra[en][l], `${l} not built for: ${en}`);
    }
  }
});

test('the strip cannot break the page: no HTML strings, no sync IPC, closed shadow root, all wrapped', () => {
  const src = read('main', 'authStripPreload.js');
  for (const bad of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'eval(', 'new Function', 'sendSync', 'contextBridge']) {
    assert.ok(!src.includes(bad), 'preload uses ' + bad);
  }
  assert.ok(src.includes("attachShadow({ mode: 'closed' })"));
  assert.ok(src.includes('location.host') && src.includes("location.protocol === 'https:'"), 'the address comes from location');
  assert.ok(src.includes('(() => {\n  try {') && src.trimEnd().endsWith('} catch (e) { /* the strip is extra; the sign-in page must work without it */ }\n})();'), 'everything inside one try');
  const sends = [...src.matchAll(/ipcRenderer\.send\('([^']+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(sends, ['auth-strip:browser', 'auth-strip:copy']);
});

test('wiring: the sign-in window and Telegram\'s popup load the strip; only the sign-in window can start a browser sign-in', () => {
  const win = read('main', 'appWindows.js');
  assert.ok(win.includes("preload: stripPreload(),") && win.includes("additionalArguments: stripArgs('main')"));
  assert.ok(win.includes("path.join(ctx.__dirname, 'main', 'authStripPreload.js')"), 'the preload path comes from the app folder (ctx.__dirname)');
  assert.ok(win.includes("denyNewWindows(ctx.authWindow, ['oauth.telegram.org'], { webPreferences: { preload: stripPreload(), additionalArguments: stripArgs('popup') } })"));
  assert.ok(win.includes('e.sender.id !== ctx.authWindow.webContents.id'), 'the browser sign-in starts only from the sign-in window');
  assert.ok(win.includes("STRIP_COPY_HOSTS.has(u.hostname.toLowerCase())") && win.includes("u.protocol === 'https:'"), 'copy only writes our or Telegram\'s https address');
  const closed = win.slice(win.indexOf("ctx.authWindow.on('closed'"));
  assert.ok(closed.indexOf('ctx.pendingBrowserSignin = null;') < closed.indexOf('resolve(!!ctx.sessionToken)'), 'closing the window ends a pending browser sign-in');
  // The existing sign-in checks are untouched.
  assert.ok(win.includes("noteLoginProblem({ kind: 'mint' }") && win.includes('loginState.open = false;'));
});

test('wiring: armgddn://signin is allowed in shape only and can set the sign-in only through the state check and the open window', () => {
  const dl = read('main', 'deepLinks.js');
  assert.ok(/allowedHosts = \[[^\]]*'signin'/.test(dl));
  const branch = dl.slice(dl.indexOf("if (s.hostname === 'signin')"), dl.indexOf('// Adding a read list'));
  assert.ok(branch.includes('browserSignin.check(ctx.pendingBrowserSignin'));
  assert.ok(branch.indexOf('if (!r.ok)') < branch.indexOf('finish(token)'), 'refused before anything is done');
  assert.ok(branch.includes('ctx.pendingBrowserSignin = null;'), 'single use');
  assert.ok(!/saveSession/.test(branch), 'the link never saves a session by itself');
  assert.ok(!/logToFile\([^)]*token\)/.test(branch), 'the token is never logged');
  assert.ok(dl.indexOf("if (s.hostname === 'signin')") < dl.indexOf('ctx.pendingDeepLinks.push'), 'a sign-in link never reaches the window queue');
});
