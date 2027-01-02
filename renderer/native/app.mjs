import './toTop.mjs';
import { html, render, useState, useEffect, useMemo, Fragment, useRef, Component } from '../../native/vendor/ui.mjs';
import { QuickSearch } from './quickSearch.mjs';
import { withHowItWorks } from './howItWorks.mjs';
import { isReadableText, updateCardState, liveTips, isHiddenItem, formatSize, localUnit, releaseYear, cleanTitle, gameByName, gameWebLink, sortFor, withSort, withRecent, notDownloadedYet, parseSpeed, filterAndSort, autoEnter, shapeFor, crumbsFor, visibleItems, collectionCoverPath, coverFills, formatSpeed, elapsedShown, popularityLabel, trendingSets, batchEligible, batchPaths, PREFS_SNIPPET, parsePrefs, normalizePrefs, mergeMyList, dedupeMyList, homeItem, picksFrom, isActiveDownload, canDownload, downloadActions, letterOf, lettersPresent, statusInfo, shortDate, detailLines, steamLinks, dayKey, trailerSource, isPatchFolder, patchOldRepackLabel, mayHavePatchQuestion, isStarfieldTarget, MY_LIST_KEY, myListHas, myListToggle, categoryCounts, filterByCategory, categoryInUse, vrModCount, VR_MODS, wikiHtmlForApp, wikiSectionFor, searchEverywhere, compareLines, startedLine, introDecision, versionBadges, bundlesPresent, searchFuzzy, otherSectionMatches, stubNotice, quotaTabs, comicTitle, comicParts, fileSuffix, etaShown, isRunningDownload, formatMiBps, activeFileRows, splitDownloads, bytesLeft, downloadPlace, isGameGroup, isVrPlace, gamePlatform, rankTrending, buildNumber, speedInUnit, bytesDone, finishingStage, finishingText, downloadSteps, nearestCard, downloadAnnouncement, finishedText, updateCheckResult, patchForInstalled, patchOfferText, setupNote, isPasswordFolder, retryStatusText, retryButtonLabel } from './format.mjs';

import { mountLoginLightning } from './loginLightning.mjs';
import { signinHelp, LEFT_HELP, GROUP_HANDLE, GROUP_URL } from './signinHelp.mjs';
import { RADAR_CARDS, RADAR_HISTORY_MAX, isRadarRemote, radarGroup, radarPath, radarKey, radarTitle, radarPicks } from './radar.mjs';

import { AdminView } from './admin.mjs';
import { THEME_MODES, effectiveMode, themeFor, loadChoice, withWebsiteTheme, withTheme, themesForMode } from './themeMode.mjs';
import { OwnerDock } from './ownerDock.mjs';
import { problemButton, previewRows } from './problemReport.mjs';
import { selfHelp, failedHelpKind, LAST_RESORT } from './selfHelp.mjs';
import { BUILT_IN as KNOWN_BUILT_IN, knownErrorList, matchKnownError } from './knownErrors.mjs';
import { WONT_START_TEXT, wontStartChecks, wontStartQuestion } from './wontStart.mjs';
import { cleanPromo, promoView, clickPatch } from './promo.mjs';
import { initLanguage, LANGUAGES, t as tr, localWiki, localWhatsNew, language } from './i18n.mjs';
import { MyMonthView } from './myMonth.mjs';
import { YearReviewOverlay, YearReviewBar, barHidden, hideBar } from './yearReviewView.mjs';
import { FINISH_SOUNDS, playFinishSound } from './finishSound.mjs';
import { LookFrame, LookBar } from './lookFrame.mjs';
import { startController } from './gamepad.mjs';
import { installNoDrag } from './noDrag.mjs';
import { createListSync } from './myListSync.mjs';
import { LOOK_KEY, TRYING_KEY, LOOK_VIEWS, keyBook, titleRows, titleFacts, downloadRows, lookShape, coverOf, categoryFilters, homeFinder, canLink } from './lookHost.mjs';
import { queueOrder, moveInQueue, pauseAllTargets, resumeAllTargets, SEEN_KEY, isNewSince, countNew, parseSeen, moreLikeThis, spaceOf, totalSpace, sortGames, playedText, playedDays } from './qol.mjs';
import { FriendsView, SendToFriend } from './friends.mjs';
import { installGuide, shouldAskInstall, rememberAsked, parseAsked, INSTALL_ASK_KEY, feedbackGame, healthLine, isGameDownload } from './installGuide.mjs';
import { INBOX_POLL_MS, mergeInbox, unreadCount, freshItems, notificationFor, inboxTarget, inboxWhen, titleInListing } from './inbox.mjs';
const api = window.nativeAPI;
try { api.getSettings().then((r) => { if (r && window.setLiteGraphics) window.setLiteGraphics(!!r.lightGraphics); }).catch(() => { }); } catch (e) { }   // the Lighter graphics setting, applied as the window opens

// Themes: the website's palettes (renderer/native/themes.json, made by scripts/extract_themes.py). The choice is remembered on this PC; "System" follows the computer's light or dark setting.
let THEMES = {};
try { THEMES = (await import('./themes.json', { with: { type: 'json' } })).default || {}; } catch (e) { THEMES = {}; }
// Hand-made themes live in their own files (themes-custom.json and themes-custom.css), so the script that rewrites themes.json and themes.css never touches them.
try { THEMES = { ...THEMES, ...((await import('./themes-custom.json', { with: { type: 'json' } })).default || {}) }; } catch (e) { }
const themeKeyOk = (id) => id === 'system' || Object.prototype.hasOwnProperty.call(THEMES, id);
function applyTheme(choice) {
  const id = themeKeyOk(choice) ? choice : 'dark';
  let useId = id;
  if (id === 'system') { let light = false; try { light = window.matchMedia('(prefers-color-scheme: light)').matches; } catch (e) { } useId = light && THEMES.light ? 'light' : 'dark'; }
  const t = THEMES[useId] || THEMES.dark;
  if (!t) return;
  const root = document.documentElement.style;
  const set = (k, v) => { if (v) root.setProperty(k, v); else root.removeProperty(k); };
  set('--bg', t.bg); set('--panel', t.panel); set('--fg', t.fg); set('--dim', t.dim); set('--line', t.line); set('--accent', t.accent); set('--accent2', t.accent2);
  set('--on-accent', t.onAccent); set('--rc', t.radius || '10px'); set('--page', t.page); set('--page-color', t.pageColor);
  // The theme's own variables (the website's names, used by its rules) and its name, so the translated theme rules in themes.css apply.
  for (const k of (applyTheme.lastVars || [])) root.removeProperty(k);
  applyTheme.lastVars = Object.keys(t.vars || {});
  for (const [k, v] of Object.entries(t.vars || {})) root.setProperty(k, v);
  document.documentElement.dataset.theme = useId;
  document.documentElement.classList.add('hb');            // the Harbor layout, for every theme (themes-custom.css)
  document.documentElement.dataset.mode = t.mode === 'light' ? 'light' : 'dark';
  root.setProperty('color-scheme', t.mode === 'light' ? 'light' : 'dark');
}
// While a look is on, the pages the App draws itself wear the look's colours and lettering too (docs/LOOKS.md, "theme").
const lookFonts = new Set();
function applyLookTheme(look, light) {
  const t = look.theme, c = light ? t.light : t.dark, root = document.documentElement.style;
  for (const f of t.fonts) {
    const id = look.id + look.n + f.family + f.weight + f.range; if (lookFonts.has(id)) continue; lookFonts.add(id);
    try { const face = new FontFace('Look ' + f.family, Uint8Array.from(atob(f.data), (x) => x.charCodeAt(0)), { weight: f.weight, ...(f.stretch ? { stretch: f.stretch } : {}), ...(f.range ? { unicodeRange: f.range } : {}) }); document.fonts.add(face); face.load().catch(() => { }); } catch (e) { }
  }
  for (const k of (applyTheme.lastVars || [])) root.removeProperty(k);
  const vars = { '--lk-font': `"Look ${t.font}"`, '--lk-head': `"Look ${t.head}"`, '--lk-weight': String(t.weight), '--lk-hw': String(t.headWeight), '--lk-hs': t.headStretch + '%', '--lk-r': t.radius + 'px' };
  applyTheme.lastVars = Object.keys(vars);
  const set = { '--bg': c.bg, '--panel': c.panel, '--fg': c.fg, '--dim': c.dim, '--line': c.line, '--accent': c.accent, '--accent2': c.accent, '--on-accent': c.onAccent, '--rc': Math.min(14, t.radius) + 'px', '--page': c.bg, '--page-color': c.bg, 'color-scheme': light ? 'light' : 'dark', ...vars };
  for (const [k, v] of Object.entries(set)) root.setProperty(k, v);
  document.documentElement.dataset.theme = 'look';
  document.documentElement.classList.add('hb');
  document.documentElement.dataset.mode = light ? 'light' : 'dark';
}
const lookIsLight = (id) => { try { return JSON.parse(localStorage.getItem('native.look.' + id)).light === true; } catch (e) { return false; } };
// Harbor is the default for everyone from 6.9.0 (George, Nov 24 2026; it was a staff test before). Anyone still on the old default ("dark",
// now called Classic) moves to Harbor once; any other choice (Light, System, a website theme) stays. Classic is one click away in the menu.
const DEFAULT_THEME = 'harbor';
try {
  if (!localStorage.getItem('native.harborDefault')) {
    const t = localStorage.getItem('native.theme');
    if (!t || t === 'dark') localStorage.setItem('native.theme', DEFAULT_THEME);
    localStorage.setItem('native.harborDefault', '1');
  }
} catch (e) { }
const osLight = () => { try { return window.matchMedia('(prefers-color-scheme: light)').matches; } catch (e) { return false; } };
const lsRaw = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
// Saves the mode, each mode's theme, and the theme on screen (themeMode.mjs); returns the choice so it can be handed to setState.
function persistChoice(c) {
  try { localStorage.setItem('native.themeMode', c.mode); localStorage.setItem('native.theme.dark', c.dark); localStorage.setItem('native.theme.light', c.light); localStorage.setItem('native.theme', themeFor(c, osLight())); } catch (e) { }
  return c;
}
applyTheme(themeFor(loadChoice(THEMES, lsRaw), osLight()));
// A hidden or minimised window draws nothing anyone sees: CSS animations pause until it is shown again (native.css, html[data-hidden]).
try {
  const markHidden = () => { if (document.hidden) document.documentElement.dataset.hidden = '1'; else delete document.documentElement.dataset.hidden; };
  document.addEventListener('visibilitychange', markHidden); markHidden();
} catch (e) { }
const GROUPS = { 'PC Games': ['PC-1', 'PC-2', 'PC-3'], 'PCVR Games': ['PCVR-1', 'PCVR-2', 'PCVR-3'] };
// Something clicked that is not a button (a row, a pill, a picture) also answers Enter and Space, so the keyboard reaches it (docs/BEST_PRACTICES.md).
const kbdClick = (fn) => (e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fn(e); } };
const coverSrc = (url) => (url ? 'armgddn-img://c/?u=' + encodeURIComponent(url) : '');

// Library sections shown as tabs: the two game groups, then every remote that is not one of their mirrors.
function tabsFrom(remotes) {
  const mirrors = new Set(Object.values(GROUPS).flat());
  const list = Array.isArray(remotes) ? remotes : [];
  const out = [];
  for (const g of Object.keys(GROUPS)) if (GROUPS[g].some((m) => list.includes(m))) out.push(g);
  for (const r of list) if (!mirrors.has(r)) out.push(r);
  return out;
}


function TextFileModal({ remote, path, name, onClose }) {
  const [r, setR] = useState(null);
  useEffect(() => { api.textFile(remote, path).then((x) => setR(x && x.ok && x.data && x.data.success ? x.data : { error: (x && x.data && x.data.error) || 'This file could not be read.' })).catch(() => setR({ error: 'This file could not be read.' })); }, []);
  return html`<${Modal} title=${name} onClose=${onClose} wide=${true}>${r === null ? html`<div class="loading">Loading…</div>` : r.error ? html`<div class="notice">${r.error}</div>` : html`<pre class="readme">${r.content}${r.truncated ? '\n\n[SHOWING THE FIRST 1 MB ONLY]' : ''}</pre>`}</${Modal}>`;
}

// The _PASSWORD folder at the top of PC Apps only holds the archive password: its card gives the password, no Browse/Details/Download (DMP, Dec 1 2026).

function PasswordModal({ onClose }) {
  const [note, setNote] = useState('');
  const copy = async () => { const r = await api.copy(APPS_ARCHIVE_PW); setNote(r.ok ? 'Password copied.' : 'Could not copy it. Select it above and copy it by hand.'); };
  return html`<${Modal} title="PC Apps password" onClose=${onClose}>
    <p class="sub" style="margin:0 0 10px">The password for the PC Apps archives:</p>
    <pre class="readme pwshow">${APPS_ARCHIVE_PW}</pre>
    <p class="sub" style="margin:10px 0 0">You don't need it when Auto-extract is on. ${note}</p>
    <div class="dbtns" style="margin-top:12px"><button class="primary" onClick=${copy}>Copy password</button></div></${Modal}>`;
}

function PasswordCard({ listMode, onOpen }) {
  const open = (e) => { if (e) e.stopPropagation(); onOpen(); };
  const key = (e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen(); } };
  const btn = html`<button class="dl" title="Show the PC Apps password" onClick=${open}>Get the password</button>`;
  if (listMode) return html`<div class="lrow" title="Password" tabIndex="0" aria-label="PC Apps password" onKeyDown=${key}>
    <span class="ltitle" data-kbd="card" onClick=${open}>Password</span><span class="lsub">For the PC Apps archives</span><span class="lbtns">${btn}</span></div>`;
  return html`<div class="card" title="Password" tabIndex="0" aria-label="PC Apps password" onKeyDown=${key}>
    <div class="cover clickable" data-kbd="card" onClick=${open}><div class="nocover">\u{1F511}</div></div>
    <div class="meta"><div class="title clickable" data-kbd="card" onClick=${open}>Password</div>
      <div class="sub">For the PC Apps archives</div>
      <div class="cbtns">${btn}</div></div></div>`;
}

// The sign-in screen. While the sign-in window is open it asks the main process what that window has shown; when sign-in has not finished
// after a minute, or a known error comes back, or the window was closed first, it shows "Having trouble signing in?" with matching steps
// (signinHelp.mjs), a Start again button and the group link. Ask Tulip needs a signed-in member, so it is not offered here.
function LoginScreen({ expired, left, onSignIn }) {
  const [attempt, setAttempt] = useState(0);        // 0 = not started; each start (and Start again) counts one up
  const [open, setOpen] = useState(false);
  const [help, setHelp] = useState(left ? LEFT_HELP : null);
  const logged = useRef('');
  const latest = useRef(0);                          // the attempt that counts; an older one ending (Start again closed it) changes nothing
  const start = async () => {
    const n = ++latest.current;
    setAttempt(n); setOpen(true); setHelp(null); logged.current = '';
    try { await onSignIn(); } catch (e) { }
    if (latest.current !== n) return;
    // Signed in: the library replaces this screen; no "did not finish" help in between.
    let r = null;
    try { r = await api.status(); } catch (e) { }
    if (latest.current !== n) return;
    if (r && r.ok && r.data && r.data.signedIn) { latest.current++; setAttempt(0); setHelp(null); return; }
    setOpen(false);
  };
  const again = async () => {
    latest.current++;
    try { if (api.loginRestart) await api.loginRestart(); } catch (e) { }
    start();
  };
  useEffect(() => {
    if (!attempt || !api.loginState) return;
    let stop = false;
    const look = async () => {
      let st = null;
      try { const r = await api.loginState(); if (r && r.ok) st = r.data; } catch (e) { }
      if (stop || !st) return;
      const h = signinHelp({ ...st, closed: !open && !st.open, now: Date.now() });
      setHelp(h);
      if (h && logged.current !== h.key) { logged.current = h.key; try { api.loginHelpShown(h.key); } catch (e) { } }
    };
    look();
    const id = open ? setInterval(look, 2000) : null;
    return () => { stop = true; if (id) clearInterval(id); };
  }, [attempt, open]);
  return html`<div class="center"><h1>ARMGDDN</h1><p>${expired ? 'Your sign-in expired. Sign in again to carry on.' : 'Sign in to browse the library.'}</p><div><button class="primary" onClick=${start}>Sign in with Telegram</button></div>
    ${help ? html`<div class="signinhelp" role="status">
      <strong>${tr(help.key === 'slow' ? 'Having trouble signing in?' : help.title)}</strong>
      ${help.key !== 'slow' && help.key !== 'left-group' ? html`<div class="signinhelp-sub">${tr('Having trouble signing in?')}</div>` : ''}
      <ol>${help.steps.map((x) => html`<li>${tr(x)}</li>`)}</ol>
      ${help.link ? html`<div><button class="primary" onClick=${() => { try { api.openLink(help.link.url); } catch (er) { } }}>${tr(help.link.label)}</button></div>` : ''}
      ${help.restart ? html`<div><button class="dbtn" onClick=${again}>${tr('Start again')}</button></div>` : ''}
      <p class="signinhelp-group">${tr('Still stuck? Ask in the ARMGDDN Telegram group:')} <a href="#" onClick=${(e) => { e.preventDefault(); try { api.openLink(GROUP_URL); } catch (er) { } }}>${GROUP_HANDLE}</a></p>
    </div>` : ''}
  </div>`;
}

function Card(props) {
  const [pwOpen, setPwOpen] = useState(false);
  if (isPasswordFolder(props.remote, props.folder, props.item)) return html`<${Fragment}><${PasswordCard} listMode=${props.listMode} onOpen=${() => setPwOpen(true)} />${pwOpen ? html`<${Portal}><${PasswordModal} onClose=${() => setPwOpen(false)} /></${Portal}>` : ''}</${Fragment}>`;
  return html`<${ItemCard} ...${props} />`;
}

// PC or PCVR (Dec 25 2026: members who queue both could not tell them apart): on every list that mixes the two.
function PlatformBadge({ platform }) { return platform ? html`<span class=${'pbadge ' + platform.toLowerCase()} title=${platform === 'PCVR' ? 'In the PCVR Games section' : 'In the PC Games section'}>${platform}</span>` : ''; }

function ItemCard({ item, onOpen, remote, folder, onDownload, onDetails, onPreview, inList, onToggleList, batch, listMode, badge, onStub, platform }) {
  const [broken, setBroken] = useState(false);
  const [reading, setReading] = useState(false);
  const canRead = isReadableText(item);
  const readEl = canRead ? html`<button class="dl" title="Read this file" onClick=${(e) => { e.stopPropagation(); setReading(true); }}>Read</button>` : '';
  const readModal = reading ? html`<${Portal}><${TextFileModal} remote=${remote} path=${[folder, item.name].filter(Boolean).join('/')} name=${item.name} onClose=${() => setReading(false)} /></${Portal}>` : '';
  const stub = onStub ? stubNotice(remote, folder, item) : null;   // a folder under 1 KB points to the other server
  const canDl = canDownload(remote, folder, item) && !stub;
  const shownTitle = comicTitle(item);
  const suffix = !item.isDir && !item.comic ? fileSuffix(item.name) : '';   // a file inside a game folder says which piece it is
  const suffixEl = suffix ? html`<span class="fext">${suffix}</span>` : '';
  const cv = item.comic && item.comic.comicvine;
  const badgeEl = badge ? html`<span class=${'vbadge ' + badge}>${badge === 'new' ? tr('NEW') : badge === 'newest' ? 'Newest' : 'Older'}</span>` : '';
  // On the Home strips a card does not sit under a PC Games or PCVR Games tab, so it says which one it is.
  const platformEl = html`<${PlatformBadge} platform=${platform} />`;
  // OFME (Dec 12 2026, lib/ofmeCatalog.js on the site): +OFME = the repack includes the online fix; otherwise a fix listed on online-fix.me.
  const of = item.isDir && item.ofme;
  const ofmeEl = !of ? '' : of.included
    ? html`<span class="ofbadge inc" title="Online fix included: play online with friends">+OFME</span>`
    : of.fix ? html`<a class="ofbadge fix" href="#" title="Not included in this download. An online fix for this game is listed on online-fix.me" onClick=${(e) => { e.preventDefault(); e.stopPropagation(); api.openLink(of.fix); }}>Online fix: online-fix.me</a>` : '';
  const cvEl = cv ? html`<a class="cvbadge" href="#" title="Details on ComicVine" onClick=${(e) => { e.preventDefault(); e.stopPropagation(); api.openLink(cv); }}>ComicVine</a>` : '';
  const stubEl = stub ? html`<div class="stubnote">${stub.message} <button class="dl ghost" onClick=${(e) => { e.stopPropagation(); onStub(stub); }}>Go there</button></div>` : '';
  const cover = !broken && ((item.coverArt && item.coverArt.cover && item.coverArt.cover.url) || collectionCoverPath(remote, folder, item));
  const year = releaseYear(item);
  const gameSection = ['PC Games', 'PCVR Games', 'Testing'].includes(remote);
  const coverClick = gameSection && cover && item.isDir ? () => onPreview(item) : (item.isDir ? () => onOpen(item) : null);
  // Keyboard (Nov 24 2026): a card can be focused with Tab or the arrow keys; Enter opens it the way a click on its art does (a file you can read opens to read).
  const cardKey = (e) => {
    if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
    const go = item.isDir ? (coverClick || (() => onOpen(item))) : (canRead ? () => setReading(true) : null);
    if (go) { e.preventDefault(); go(); }
  };
  if (listMode) {
    // The list view: one line per title, no art, like the legacy browser.
    return html`<div class=${'lrow' + (batch && batch.selected ? ' picked' : '')} data-letter=${letterOf(item.name)} title=${item.name} tabIndex="0" aria-label=${shownTitle} onKeyDown=${cardKey}>
      ${batch ? html`<label class="bsel" onClick=${(e) => e.stopPropagation()}><input type="checkbox" checked=${batch.selected} onChange=${batch.toggle} /></label>` : ''}
      <span class="ltitle" data-kbd="card" onClick=${item.isDir ? () => onOpen(item) : undefined}>${shownTitle}${badgeEl}</span>${suffixEl}${platformEl}
      <span class="lsub">${[year, ...comicParts(item), formatSize(item.size), popularityLabel(item)].filter(Boolean).join(' · ')}${cvEl}${ofmeEl}</span>
      ${stub ? html`<span class="stubnote inline">${stub.message} <button class="dl ghost" onClick=${(e) => { e.stopPropagation(); onStub(stub); }}>Go there</button></span>` : ''}
      <span class="lbtns">${item.isDir ? html`<button class=${'dl heart' + (inList ? ' on' : '')} title=${inList ? 'Remove from My List' : 'Add to My List'} aria-label=${inList ? 'Remove from My List' : 'Add to My List'} onClick=${(e) => { e.stopPropagation(); onToggleList(item); }}>${inList ? '\u2665' : '\u2661'}</button>` : ''}
      ${item.isDir ? html`<button class="dl ghost" title="Browse" onClick=${(e) => { e.stopPropagation(); onOpen(item); }}>Browse</button>` : ''}
      ${item.isDir && canDl && !isPatchFolder(item.name) ? html`<button class="dl ghost" title="Details" onClick=${(e) => { e.stopPropagation(); onDetails(item); }}>Details</button>` : ''}
      ${canRead ? readEl : canDl ? html`<button class="dl" title="Download" onClick=${(e) => { e.stopPropagation(); onDownload(item); }}>Download</button>` : ''}</span>${readModal}
    </div>`;
  }
  return html`<div class=${'card' + (batch && batch.selected ? ' picked' : '')} data-letter=${letterOf(item.name)} title=${item.name} tabIndex="0" aria-label=${shownTitle} onKeyDown=${cardKey}>
    ${batch ? html`<label class="bsel" onClick=${(e) => e.stopPropagation()}><input type="checkbox" checked=${batch.selected} onChange=${batch.toggle} /></label>` : ''}
    <div class=${"cover" + (coverClick ? " clickable" : "")} data-kbd="card" onClick=${coverClick || undefined}>${cover ? html`<img class="cbg" aria-hidden="true" loading="lazy" decoding="async" src=${coverSrc(cover)} alt="" /><img class="cfg" loading="lazy" decoding="async" src=${coverSrc(cover)} alt="" onLoad=${(e) => { const im = e.target; im.classList.toggle('fill', coverFills(im.naturalWidth, im.naturalHeight, shapeFor(remote))); }} onError=${() => setBroken(true)} />` : html`<div class="nocover">${(cleanTitle(item.name)[0] || '?').toUpperCase()}</div>`}</div>
    <div class="meta"><div class=${'title' + (platform ? ' withp' : '') + (item.isDir ? ' clickable' : '')} data-kbd="card" onClick=${item.isDir ? () => onOpen(item) : undefined}>${platform ? html`<span class="ttext">${shownTitle}${badgeEl}</span>${platformEl}` : html`${shownTitle}${badgeEl}`}</div>
      ${suffixEl ? html`<div class="fextrow">${suffixEl}</div>` : ''}
      <div class="sub">${[year, ...comicParts(item), formatSize(item.size), popularityLabel(item)].filter(Boolean).join(' · ')}${cvEl}${ofmeEl}</div>${stubEl}
      <div class="cbtns">${item.isDir ? html`<button class=${'dl heart' + (inList ? ' on' : '')} title=${inList ? 'Remove from My List' : 'Add to My List'} aria-label=${inList ? 'Remove from My List' : 'Add to My List'} onClick=${(e) => { e.stopPropagation(); onToggleList(item); }}>${inList ? '\u2665' : '\u2661'}</button>` : ''}
      ${item.isDir ? html`<button class="dl ghost" title="Browse" onClick=${(e) => { e.stopPropagation(); onOpen(item); }}>Browse</button>` : ''}
      ${item.isDir && canDl && !isPatchFolder(item.name) ? html`<button class="dl ghost" title="Details" onClick=${(e) => { e.stopPropagation(); onDetails(item); }}>Details</button>` : ''}
      ${canRead ? readEl : canDl ? html`<button class="dl" title="Download" onClick=${(e) => { e.stopPropagation(); onDownload(item); }}>Download</button>` : ''}</div></div>${readModal}
  </div>`;
}


function AlphaBar({ letters }) {
  // The bar sits inside the list's own area (below the two top bars, above the update bar), whatever size the window is, in grid or list view.
  const [box, setBox] = useState(null);
  const measure = () => {
    const el = document.querySelector('main.grid, main.list');
    if (!el) return;
    const r = el.getBoundingClientRect();
    setBox((old) => (old && Math.abs(old.top - r.top) < 1 && Math.abs(old.height - r.height) < 1 ? old : { top: r.top, height: r.height }));
  };
  useEffect(() => {
    measure();
    const t = setInterval(measure, 500);
    window.addEventListener('resize', measure);
    return () => { clearInterval(t); window.removeEventListener('resize', measure); };
  }, [letters.length]);
  const jump = (l) => { const el = document.querySelector('main [data-letter="' + l + '"]'); if (el) el.scrollIntoView({ block: 'start' }); };
  if (letters.length < 2 || !box) return '';
  return html`<div class="alphawrap" style=${'top:' + Math.round(box.top) + 'px;height:' + Math.round(box.height) + 'px'}><div class="alpha">${letters.map((l) => html`<button onClick=${() => jump(l)}>${l}</button>`)}</div></div>`;
}

// A window opened from inside a library card is drawn on the page itself (Dec 10 2026, SirGal): the cards use content-visibility,
// which boxes anything inside them, so a README opened with a file's Read button was squeezed into that one tile.
function Portal({ children }) {
  const box = useRef(null);
  if (!box.current) box.current = document.createElement('div');
  useEffect(() => { document.body.appendChild(box.current); return () => { render(null, box.current); box.current.remove(); }; }, []);
  useEffect(() => { render(children, box.current); });
  return null;
}

function Modal({ title, onClose, children, wide }) {
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  return html`<div class="overlay" onClick=${onClose}><div class=${'modal' + (wide ? ' wide' : '')} onClick=${(e) => e.stopPropagation()}>
    <div class="mhead"><div class="mtitle">${title}</div><button class="dbtn" onClick=${onClose}>Close</button></div>${children}</div></div>`;
}

// Crash reports need the member's answer (Nov 24 2026, docs/BEST_PRACTICES.md). Asked once, on the first start or the first start after the update
// that added it; until then reports work as they always have. Either answer, or changing the setting, is remembered (errorReportingAsked).
function ErrorReportingAsk({ onDone }) {
  const answer = async (on) => { try { await api.saveSettings({ errorReporting: on, errorReportingAsked: true }); } catch (e) { } onDone(on); };
  return html`<${Modal} title="Help fix crashes?" onClose=${() => onDone(null)}>
    <div class="askbody">
      <p>When the app crashes or runs into an error, it can send a short report to ARMGDDN so it can be fixed.</p>
      <p>A report says what went wrong, the app version and your system (Windows, Mac or Linux). It never includes your name, Telegram account,
        IP address or your files. When a download fails, the report names the title that failed, so the failure can be traced.</p>
      <p class="sval">You can change this any time in Settings, under Send error reports.</p>
      <div class="askbtns"><button class="primary" onClick=${() => answer(true)}>Send reports</button><button class="dbtn" onClick=${() => answer(false)}>Don't send</button></div>
    </div>
  </${Modal}>`;
}

function TrailerModal({ title, src, onClose }) {
  const ref = useRef(null);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    const v = ref.current; if (!v || src.kind === 'youtube') return;
    let hls = null;
    if (src.kind === 'hls') {
      if (window.Hls && window.Hls.isSupported()) {
        hls = new window.Hls(); hls.loadSource(src.url); hls.attachMedia(v);
        hls.on(window.Hls.Events.ERROR, (_e, d) => { if (d && d.fatal) setProblem('The trailer could not be played.'); });
      } else setProblem('This trailer format is not supported here.');
    } else { v.src = src.url; }
    v.play().catch(() => { });
    return () => { try { if (hls) hls.destroy(); v.pause(); v.removeAttribute('src'); v.load(); } catch (e) { } };
  }, []);
  return html`<${Modal} title=${'Trailer - ' + title} onClose=${onClose} wide=${true}>
    ${src.kind === 'youtube'
      ? html`<iframe class="trailer" src=${src.url} title="Trailer" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`
      : html`<video class="trailer" ref=${ref} controls playsinline onError=${() => setProblem('The trailer could not be played.')}></video>`}
    ${problem ? html`<div class="notice">${problem}</div>` : ''}
  </${Modal}>`;
}

function PreviewModal({ item, onClose }) {
  const art = item.coverArt || {};
  const src = trailerSource(art.trailer);
  if (src) return html`<${TrailerModal} title=${cleanTitle(item.name)} src=${src} onClose=${onClose} />`;
  const cover = art.cover && art.cover.url;
  return html`<${Modal} title=${cleanTitle(item.name)} onClose=${onClose} wide=${true}>
    <div class="notice-info">No trailer is available for this game yet.</div>
    ${cover ? html`<img class="gateimg" src=${coverSrc(cover)} alt="" />` : ''}
  </${Modal}>`;
}

// "Do you already have the old repack?" - yes: only the patch; no: the full repack without the patch; cancel: nothing.
function PatchModal({ q }) {
  return html`<${Modal} title="This game has an update patch" onClose=${() => q.resolve(null)}>
    <p>Do you already have the old repack installed: <strong>${q.oldLabel || ('the version this patch updates (' + q.patch + ')')}</strong>?</p>
    <div class="patchbtns">
      <button class="primary" onClick=${() => q.resolve('yes')}><strong>Yes, I have it</strong><br /><span>Download only the patch.</span></button>
      <button class="dbtn" onClick=${() => q.resolve('no')}><strong>No, I don't</strong><br /><span>Download the full repack. You do not need the patch.</span></button>
      <button class="dbtn" onClick=${() => q.resolve(null)}><strong>Cancel</strong><br /><span>Do not download anything.</span></button>
    </div></${Modal}>`;
}

// Harbor: a game's page as in the mockup: a tinted top with the cover and the facts, how to get it running, and other big titles of the same kind.
// Will it run on my PC? (Dec 4 2026): Steam's minimum and recommended requirements beside this PC (main/willItRun.js). Memory and free
// space get a tick or a cross; graphics cards and processors are shown side by side, not judged.
function WillItRun({ appId, vr }) {
  const [r, setR] = useState(null);
  const [level, setLevel] = useState('min');
  useEffect(() => { let live = true; setR(null); api.willItRun(String(appId)).then((x) => { if (live) setR(x || { ok: false }); }).catch(() => { if (live) setR({ ok: false }); }); return () => { live = false; }; }, [appId]);
  if (r && !r.ok) return '';
  const rows = r ? (level === 'rec' && r.rec.length ? r.rec : r.min.length ? r.min : r.rec) : [];
  const short = rows.filter((x) => x.ok === false);
  const mark = (ok) => (ok === true ? html`<span class="wir-ok" aria-label=${tr('Enough')}>✓</span>` : ok === false ? html`<span class="wir-no" aria-label=${tr('Not enough')}>✗</span>` : html`<span class="wir-na" aria-hidden="true">·</span>`);
  return html`<section class="hb-sec wir"><div class="hb-sechead"><h3>${tr('Will it run on this PC?')}</h3><span>${tr('From the game\'s Steam page. Only memory and free space are checked; compare the graphics card and processor yourself.')}</span></div>
    ${!r ? html`<div class="note">${tr('Checking...')}</div>` : html`
      ${r.min.length && r.rec.length ? html`<div class="wir-pick" role="group" aria-label=${tr('Requirements')}><button class=${level === 'min' ? 'on' : ''} onClick=${() => setLevel('min')}>${tr('Minimum')}</button><button class=${level === 'rec' ? 'on' : ''} onClick=${() => setLevel('rec')}>${tr('Recommended')}</button></div>` : ''}
      <p class="wir-sum">${short.length ? tr('This PC falls short on: {list}.', { list: short.map((x) => tr(x.what)).join(', ') }) : rows.some((x) => x.ok === true) ? tr('Memory and free space are enough.') : ''}${vr ? ' ' + tr('VR games also need a headset that is set up and working.') : ''}</p>
      <table class="wir-t"><thead><tr><th></th><th>${tr('Steam says')}</th><th>${tr('This PC')}</th><th></th></tr></thead>
        <tbody>${rows.map((x) => html`<tr key=${x.what} class=${x.ok === false ? 'short' : ''}><th>${tr(x.what)}</th><td>${x.need}</td><td>${x.have || '—'}</td><td>${mark(x.ok)}</td></tr>`)}</tbody></table>`}
  </section>`;
}

// "N of M members said it works" (Dec 5 2026): from the members' "Did it install OK?" answers (GET /api/game-health). Nothing while the site
// has too few answers for the game, or when it cannot be reached.
function GameHealth({ name, cls }) {
  const [line, setLine] = useState('');
  useEffect(() => { let live = true; setLine(''); try { api.gameHealth(name).then((r) => { if (live && r && r.ok) setLine(healthLine(r.data)); }).catch(() => { }); } catch (e) { } return () => { live = false; }; }, [name]);
  return line ? html`<div class=${cls || 'dhealth'}>${tr(line)}</div>` : '';
}

// Tips from staff (Dec 5 2026): short tips staff add for a game through Tulip, e.g. "Run crashfix.bat if it crashes at start".
// Nothing at all is drawn while loading, when there are none, or when the site cannot be reached.
function GameTips({ title, harbor }) {
  const [tips, setTips] = useState([]);
  useEffect(() => { let live = true; setTips([]); api.gameTips(title).then((r) => { if (live) setTips(liveTips(r)); }).catch(() => {}); return () => { live = false; }; }, [title]);
  if (!tips.length) return '';
  const list = html`<ul class="gametips">${tips.map((t, i) => html`<li key=${i}>${t}</li>`)}</ul>`;
  return harbor ? html`<section class="hb-sec"><div class="hb-sechead"><h3>${tr('Tips from staff')}</h3></div>${list}</section>`
    : html`<div class="gametipsbox"><h3>${tr('Tips from staff')}</h3>${list}</div>`;
}

// Staff (Dec 13 2026, DMP: members find VR mods by the "VR Mods" category): mark or unmark a PCVR game as a VR mod (the site adds the category in PCVR Games only). Staff screens stay English.
function StaffVrMod({ item, remote, cats, actions, harbor }) {
  const [on, setOn] = useState(cats.includes('VR Mods'));
  const [busy, setBusy] = useState(false);
  if (!actions || !actions.staff || remote !== 'PCVR Games') return '';
  const flip = async () => {
    setBusy(true);
    const r = await api.vrMod(item.name, !on).catch((e) => ({ ok: false, error: { message: String(e && e.message || e) } }));
    setBusy(false);
    if (r && r.ok) { setOn(!on); if (actions.say) actions.say(on ? 'Removed from VR Mods.' : 'Marked as a VR mod. It shows under the VR Mods category.'); }
    else if (actions.say) actions.say('Could not change VR Mods: ' + ((r && r.error && r.error.message) || 'no answer from the site'));
  };
  const btn = html`<button class=${harbor ? 'hb-ghost' : 'dbtn'} disabled=${busy} onClick=${flip}>${on ? '✖ Not a VR mod' : '🛠️ Mark as VR mod'}</button>`;
  return harbor ? html`<section class="hb-sec staffvrmod"><h3>Staff</h3>${btn}</section>` : html`<div class="staffvrmod">${btn}</div>`;
}

function HarborTitle({ item, remote, folder, art, cover, cats, trailer, readme, onClose, onDownload, onBrowse, onTrailer, onReadme, actions, onOpenTrend, missing, notifyBtn, similar = [], onShare }) {
  const shape = shapeFor(remote);                                     // wide game art, square album art, tall comic covers
  const isGame = ['PC Games', 'PCVR Games', 'Testing'].includes(remote);
  const [windows, setWindows] = useState(null);
  useEffect(() => { api.trending().then((r) => setWindows(r.ok && r.data && r.data.windows ? r.data.windows : {})); const k = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  const vr = remote === 'PCVR Games';
  const kind = vr ? 'VR' : 'PC';
  const dl30 = Number(item.downloadCount || 0);
  // a missing date sent as 0 showed as "Dec 31, 1969" (System Shock VR, DMP 2026-12-13): anything before 1980 is treated as no date
  const date = (v) => { if (v === null || v === undefined || v === '' || v === 0 || v === '0') return ''; const d = new Date(v); return Number.isNaN(d.getTime()) || d.getFullYear() < 1980 ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); };
  const size = formatSize(item.size && Number(item.size) >= 1024 ? item.size : (item.crossRemoteSize || item.size));
  const build = buildNumber(item.name);
  const rel = date(item.releaseDate || art.releaseDate);
  const also = useMemo(() => rankTrending(windows && windows.month, { vr, exclude: [cleanTitle(item.name)], needCover: true, limit: 4 }), [windows, item.name]);
  const facts = [['Size', size], ['Build', build && (build + (item.modTime && date(item.modTime) ? ', updated ' + date(item.modTime) : ''))], ['Downloads, 30 days', dl30 > 0 ? dl30.toLocaleString('en-US') : ''], ['Released', rel], ['Genre', cats.slice(0, 4).join(', ')], ['Folder', item.name]].filter(([, v]) => v);
  return html`<div class="hb-page"><div class="hb-pagein">
    <section class="hb-thero">
      ${cover ? html`<img class="hb-herobg" src=${coverSrc(cover)} alt="" aria-hidden="true" />` : ''}
      <div class="hb-theroin">
        <nav class="hb-crumbs"><button onClick=${onClose}>${'← Back'}</button><span>${remote || 'Library'}</span><span aria-hidden="true">/</span><span>${cleanTitle(item.name)}</span></nav>
        <div class="hb-tmain">
          ${cover ? html`<img class=${'hb-heroart ' + shape} src=${coverSrc(cover)} alt=${cleanTitle(item.name)} />` : html`<div class=${'hb-heroart none ' + shape}>${(cleanTitle(item.name)[0] || '?').toUpperCase()}</div>`}
          <div class="hb-herotext">
            ${item.modTime && date(item.modTime) ? html`<span class="hb-kick">${isGame ? 'New build on' : 'Updated'} ${date(item.modTime)}${dl30 > 0 ? ' · ' + dl30.toLocaleString('en-US') + ' downloads in 30 days' : ''}</span>` : ''}
            <h1>${cleanTitle(item.name)}</h1>
            ${isGame ? html`<${GameHealth} name=${item.name} cls="hb-health" />` : ''}
            <dl class="hb-dl">${facts.map(([k, v]) => html`<${Fragment}><dt>${k}</dt><dd class=${k === 'Folder' ? 'folder' : ''}>${v}</dd></${Fragment}>`)}</dl>
            <div class="hb-actions">
              ${missing ? notifyBtn : html`<button class="hb-go" onClick=${() => { onClose(); onDownload(item); }}>Download${size ? ' ' + size : ''}</button>`}
              ${actions ? html`<button class="hb-ghost" onClick=${() => actions.toggle(item)}>${actions.inList(item) ? 'In My List' : 'Add to My List'}</button>` : ''}
              ${trailer ? html`<button class="hb-text" onClick=${onTrailer}>Watch trailer</button>` : ''}
              <button class="hb-text" onClick=${() => { onClose(); onBrowse(item); }}>Browse files</button>
              ${isGame && onShare ? html`<button class="hb-text" onClick=${onShare}>${tr('Send to a friend')}</button>` : ''}
              ${canLink(remote, item) && !missing && actions && actions.copyLink ? html`<button class="hb-text" title=${tr('Copies a web link that opens this page in the ARMGDDN App')} onClick=${() => actions.copyLink(item)}>${tr('Copy link')}</button>` : ''}
              <button class="hb-text" disabled=${!readme} onClick=${onReadme}>${readme === null ? 'Checking README...' : 'Read README'}</button>
              ${steamLinks(item).map(([n, u]) => html`<a class="hb-text" href="#" onClick=${(e) => { e.preventDefault(); api.openLink(u); }}>${n}</a>`)}
            </div>
          </div>
        </div>
      </div>
    </section>
    ${isGame ? html`<section class="hb-sec"><h3>Getting it running</h3>
      <ol class="hb-steps">
        <li><b>1</b><h4>Download</h4><p>The app fetches every part, checks each one, and picks up where it left off if your connection drops.</p></li>
        <li><b>2</b><h4>Extract</h4><p>With Auto-extract on, the app unpacks it for you. Otherwise right-click the first part and choose Extract Here. Leave room for the download plus the extracted game.</p></li>
        <li><b>3</b><h4>Install and play</h4><p>${vr ? 'Most VR games need a headset running SteamVR, though some games and launch methods get around it. Install the game from the extracted folder. Then start your headset with the launch method of your choice (not Steam Link), open the desktop view, and launch the game from its desktop or Start menu icon there.' : 'Install the game from the extracted folder, then start it from the desktop or Start menu icon the installer creates.'}</p></li>
      </ol>
    </section>` : ''}
    ${isGame ? html`<${GameTips} title=${item.name} harbor=${true} />` : ''}
    ${isGame ? html`<${StaffVrMod} item=${item} remote=${remote} cats=${art.categories || []} actions=${actions} harbor=${true} />` : ''}
    ${isGame && api.platform === 'win32' && art.steamAppId ? html`<${WillItRun} appId=${art.steamAppId} vr=${vr} />` : ''}
    ${isGame && also.length ? html`<section class="hb-sec"><div class="hb-sechead"><h3>${tr('Also big in {kind}', { kind })}</h3><span>Most downloaded, last 30 days</span></div>
      <div class="hb-also">${also.map((e) => html`<button key=${e.path} onClick=${() => { onClose(); onOpenTrend(e); }}><img src=${coverSrc(e.coverUrl)} alt="" /><b>${cleanTitle(e.title)}</b><span>${tr('{n} downloads', { n: e.count.toLocaleString() })}${e.sizeBytes ? ' · ' + formatSize(e.sizeBytes) : ''}</span></button>`)}</div></section>` : ''}
    ${similar.length && actions && actions.details ? html`<section class="hb-sec"><div class="hb-sechead"><h3>${tr('More like this')}</h3><span>${tr('Same genres, not downloaded on this PC yet')}</span></div>
      <div class="hb-also">${similar.map(({ item: it, shared }) => { const c = it.coverArt && it.coverArt.cover && it.coverArt.cover.url; return html`<button key=${it.name} onClick=${() => actions.details({ ...it, _remote: remote, _folder: folder || '' })}>${c ? html`<img src=${coverSrc(c)} alt="" />` : html`<span class="hb-alsonone">${(cleanTitle(it.name)[0] || '?').toUpperCase()}</span>`}<b>${cleanTitle(it.name)}</b><span>${shared.slice(0, 3).join(' · ')}${it.size ? ' · ' + formatSize(it.size) : ''}</span></button>`; })}</div></section>` : ''}
  </div></div>`;
}

function DetailsModal({ item, remote, folder, onClose, onDownload, onBrowse, harbor, actions, onOpenTrend }) {
  const [playing, setPlaying] = useState(false);
  const [sharing, setSharing] = useState(false);
  const trailer = trailerSource((item.coverArt || {}).trailer);
  const art = item.coverArt || {};
  // Comics and Music have no Steam-style art: use the same picture the library card shows (the collection or album cover), 960 px wide here.
  const cover = (art.cover && art.cover.url) || collectionCoverPath(remote, folder, item).replace(/&w=\d+$/, '&w=960');
  const [readme, setReadme] = useState(null);   // null = checking, false = none, object = found
  const [showReadme, setShowReadme] = useState(false);
  const path = [folder, item.name].filter(Boolean).join('/');
  useEffect(() => { api.readme(remote, path).then((r) => setReadme(r.ok && r.data && r.data.found && r.data.contentHash ? r.data : false)); }, []);
  // A title opened from Home (trending, Game Radar, My List) may have left the library since: its folder is checked, and when it is not there
  // the Download button becomes "Notify me" (the watchlist, so the member hears in the inbox when it arrives).
  const [present, setPresent] = useState(null);
  const [siblings, setSiblings] = useState([]);   // the rest of the folder, for More like this
  useEffect(() => { let live = true; api.browse(remote, folder || '').then((r) => { if (live && r && r.ok && r.data) { const fl = (r.data && r.data.files) || []; setPresent(titleInListing(fl, item.name)); setSiblings(Array.isArray(fl) ? fl : []); } }); return () => { live = false; }; }, [remote, folder, item.name]);
  const similar = useMemo(() => (['PC Games', 'PCVR Games', 'Testing'].includes(remote) ? moreLikeThis(item, siblings, { remote, downloaded: actions && actions.downloaded ? actions.downloaded() : [] }) : []), [siblings, item.name, remote]);
  const missing = present === false && item.isDir !== false;
  const [watching, setWatching] = useState(false);
  const notify = async () => {
    const r = await api.watchAdd(cleanTitle(item.name));
    if (r && r.ok) setWatching(true); else if (actions && actions.say) actions.say((r && r.error && r.error.message) || 'Could not add it to your watchlist');
  };
  const notifyBtn = watching ? html`<span class="notifyok" role="status">We'll tell you when it arrives.</span>` : html`<button class=${harbor ? 'hb-go' : 'primary'} title="This title is not in the library right now" onClick=${notify}>Notify me</button>`;
  const cats = Array.isArray(art.categories) ? art.categories.filter(Boolean).slice(0, 10) : [];
  // Send to a friend (Dec 4 2026): drawn here like the README and the trailer, so it is not hidden behind the Details page.
  if (sharing) return html`<${Modal} title=${tr('Send {name} to a friend', { name: cleanTitle(item.name) })} onClose=${() => setSharing(false)}><${SendToFriend} item=${item} remote=${remote} say=${(m) => actions && actions.say && actions.say(m)} onClose=${() => setSharing(false)} onOpenChat=${actions && actions.openFriends} /></${Modal}>`;
  if (playing && trailer) return html`<${TrailerModal} title=${cleanTitle(item.name)} src=${trailer} onClose=${() => setPlaying(false)} />`;
  if (showReadme && readme) return html`<${Modal} title=${'README - ' + cleanTitle(item.name)} onClose=${() => setShowReadme(false)} wide=${true}><pre class="readme">${readme.content}${readme.truncated ? '\n\n[README PREVIEW TRUNCATED]' : ''}</pre></${Modal}>`;
  if (harbor) return html`<${HarborTitle} item=${item} remote=${remote} folder=${folder} art=${art} cover=${cover} cats=${cats} trailer=${trailer} readme=${readme} onClose=${onClose} onDownload=${onDownload} onBrowse=${onBrowse} onTrailer=${() => setPlaying(true)} onReadme=${() => setShowReadme(true)} actions=${actions} onOpenTrend=${onOpenTrend} missing=${missing} notifyBtn=${notifyBtn} similar=${similar} onShare=${actions && actions.friendsOn ? () => setSharing(true) : null} />`;
  return html`<${Modal} title=${cleanTitle(item.name)} onClose=${onClose} wide=${true}>
    <div class="dhead">
      <div class=${'dcover ' + shapeFor(remote)}>${cover ? html`<img src=${coverSrc(cover)} alt="" />` : html`<div class="nocover">${(cleanTitle(item.name)[0] || '?').toUpperCase()}</div>`}</div>
      <div class="dinfo">
        <div class="dsub">${detailLines(remote, item).map((l) => html`<div>${l}</div>`)}</div>
        ${['PC Games', 'PCVR Games', 'Testing'].includes(remote) ? html`<${GameHealth} name=${item.name} />` : ''}
        ${cats.length ? html`<div class="pills">${cats.map((c) => html`<span class="pill">${c}</span>`)}</div>` : ''}
        ${steamLinks(item).length ? html`<div class="links">${steamLinks(item).map(([n, u]) => html`<a href="#" onClick=${(e) => { e.preventDefault(); api.openLink(u); }}>${n}</a>`)}</div>` : ''}
        ${missing ? html`<div class="sval">This title is not in the library right now.</div>` : ''}
        <div class="dbtns">
          ${missing ? notifyBtn : html`<button class="primary" onClick=${() => { onClose(); onDownload(item); }}>Download</button>`}
          ${trailer ? html`<button class="dbtn" onClick=${() => setPlaying(true)}>Watch trailer</button>` : ''}
          <button class="dbtn" onClick=${() => { onClose(); onBrowse(item); }}>Browse files</button>
          <button class="dbtn" disabled=${!readme} onClick=${() => setShowReadme(true)}>${readme === null ? 'Checking README...' : 'Read README'}</button>
        </div>
        ${['PC Games', 'PCVR Games', 'Testing'].includes(remote) ? html`<${GameTips} title=${item.name} harbor=${false} />` : ''}
        <${StaffVrMod} item=${item} remote=${remote} cats=${cats} actions=${actions} harbor=${false} />
      </div>
    </div></${Modal}>`;
}

// A drawn bell (an emoji bell shows as an empty box on PCs without a colour emoji font).
const BELL = html`<svg class="bellicon" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="currentColor" d="M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4a1.5 1.5 0 0 0-3 0v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"/></svg>`;

// The inbox: request updates and watchlist notices the site sent (also on Telegram, but many members cannot get bot messages).
function InboxView({ items, error, onOpen, onReadAll, onRefresh }) {
  const unread = unreadCount(items);
  return html`<div class="reqpane inbox">
    <div class="inboxhead"><h2>Inbox</h2><span class="sval">${unread ? unread + ' unread' : 'All read'}</span>
      <button class="dbtn" onClick=${onRefresh}>Refresh</button>${unread ? html`<button class="dbtn" onClick=${onReadAll}>Mark all read</button>` : ''}</div>
    ${error ? html`<div class="notice">${error}</div>` : ''}
    ${items === null ? html`<div class="loading">Loading…</div>` : !items.length ? html`<div class="empty">Nothing here yet. Updates on your requests, and titles you asked to be told about, show up here.</div>`
      : html`<ul class="inboxlist">${items.map((it) => html`<li key=${it.id}><button class=${'inboxitem' + (it.readAt ? '' : ' unread')} onClick=${() => onOpen(it)}>
        <span class=${'ikind ' + it.kind}>${it.kind === 'watchlist' ? 'Watchlist' : it.kind === 'notice' ? 'Notice' : it.kind === 'month-review' ? 'My month' : it.kind === 'year-review' ? 'Year in review' : /^friend-/.test(it.kind) ? 'Friends' : 'Request'}</span>
        <span class="itext"><b>${it.kind === 'year-review' && /^\d{4}$/.test(String(it.link || '')) ? tr('Your {year} in review is ready', { year: it.link }) : it.title}</b>${it.body ? html`<span class="ibody">${it.body}</span>` : ''}</span>
        <span class="iwhen">${inboxWhen(it.createdAt)}</span></button></li>`)}</ul>`}
  </div>`;
}

// The notices a download goes through on the website: bandwidth reminder (once a day), then the README if there is one.
// copyPw: the PC Apps notice offers the archive password, like the website's Copy PW button (games have none).
const APPS_ARCHIVE_PW = 'ARMGDDNGames';
function GateModal({ gate }) {
  const g = gate.spec;
  const [pwNote, setPwNote] = useState('');
  const copyPw = async () => { const r = await api.copy(APPS_ARCHIVE_PW); setPwNote(r.ok ? 'Password copied.' : 'Could not copy the password.'); };
  return html`<${Modal} title=${g.title} onClose=${() => gate.resolve(false)} wide=${true}>
    ${g.image ? html`<img class="gateimg" src=${coverSrc(g.image)} alt="" />` : g.text ? html`<pre class="readme">${g.text}</pre>` : g.body}
    ${g.copyPw ? html`<p class="sub" style="margin:10px 0 0">No password needed when Auto-extract is on. ${pwNote}</p>` : ''}
    <div class="dbtns" style="margin-top:12px">
      <button class="primary" onClick=${() => gate.resolve(true)}>${g.ok || 'Continue'}</button>
      ${g.copyPw ? html`<button class="dbtn" onClick=${copyPw}>Copy PW</button>` : ''}
      <button class="dbtn" onClick=${() => gate.resolve(false)}>Cancel</button>
      ${g.skipKey ? html`<label class="skip"><input type="checkbox" onChange=${(e) => { gate.skip = e.target.checked; }} /> Don't show this again today</label>` : ''}
    </div></${Modal}>`;
}

// The badge page: every badge as earned (pick one to wear), locked (what it takes and how far along you are), or HIDDEN (secret until earned).
const FAMILY_ORDER = ['Downloads', 'Explorer', 'Consistency', 'Community', 'Craft'];
function BadgesView({ say }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all');
  const load = async () => { const r = await api.badges(); if (r.ok && r.data) { setData(r.data); setError(null); } else { setError((r.error && r.error.message) || 'Could not load your badges'); setData({ items: [] }); } };
  useEffect(() => { load(); }, []);
  const choose = async (id) => {
    const r = await api.badgeChoose(id);
    if (r.ok) { say(id ? 'Badge chosen. It shows next to your name soon.' : 'Back to your rarest badge.'); load(); } else say((r.error && r.error.message) || 'Could not change your badge');
  };
  if (!data) return html`<div class="reqpane"><div class="loading">Loading your badges…</div></div>`;
  const items = data.items || [];
  const shown = items.filter((i) => filter === 'all' ? true : filter === 'earned' ? i.state === 'earned' : filter === 'locked' ? i.state === 'locked' : i.state === 'hidden');
  const groups = [...FAMILY_ORDER, ...new Set(items.map((i) => i.family).filter((f) => !FAMILY_ORDER.includes(f)))];
  const pct = data.permanentTotal ? Math.round((data.permanentHave / data.permanentTotal) * 100) : 0;
  return html`<div class="reqpane badgepage">
    <h2>Badges <span class="chip">${tr('{have} of {total}', { have: data.earnedCount || 0, total: data.total || 0 })}</span></h2>
    <div class="sub">Just for fun: badges give no rewards. Earn them by using ARMGDDN, and pick the one that shows next to your name.</div>
    <div class="bprog" title=${data.permanentHave + ' of ' + data.permanentTotal + ' permanent badges'}><div class="bprogbar"><i style=${'width:' + pct + '%'}></i></div><span>${tr('{pct}% of the way to Badge Collector Supreme', { pct })}</span></div>
    ${data.hiddenLeft ? html`<div class="sub">${tr(data.hiddenLeft === 1 ? '{n} secret badge left to discover.' : '{n} secret badges left to discover.', { n: data.hiddenLeft })}</div>` : ''}
    ${error ? html`<div class="notice">${error}</div>` : ''}
    <div class="bfilter">${['all', 'earned', 'locked', 'hidden'].map((f) => html`<button class=${filter === f ? 'tab on' : 'tab'} onClick=${() => setFilter(f)}>${f[0].toUpperCase() + f.slice(1)}</button>`)}
      ${data.chosen ? html`<button class="dbtn" title="Go back to showing your rarest badge" onClick=${() => choose(null)}>Use my rarest badge</button>` : html`<span class="sub">Wearing your rarest badge</span>`}</div>
    ${groups.map((g) => { const list = shown.filter((i) => i.family === g); return list.length ? html`<section key=${g}><h3>${g}</h3><div class="bgrid">${list.map((i) => html`<${BadgeCard} key=${i.id} b=${i} worn=${data.chosen === i.id} onWear=${choose} />`)}</div></section>` : ''; })}
  </div>`;
}
function BadgeCard({ b, worn, onWear }) {
  if (b.state === 'hidden') return html`<div class="bcard hidden" title="A secret badge"><div class="bemoji">❔</div><div class="bname">HIDDEN</div><div class="bdesc">${b.hint || 'Keep exploring to find out.'}</div></div>`;
  const earned = b.state === 'earned';
  const pct = !earned && b.need ? Math.min(100, Math.floor(((b.have || 0) / b.need) * 100)) : 0;
  // An earned secret badge is gold and says it was secret and how rare it is (George, Nov 24 2026).
  const gold = earned && b.secret;
  return html`<div class=${'bcard ' + (earned ? 'earned' : 'locked') + (gold ? ' gold' : '') + (worn ? ' worn' : '')}>
    ${gold ? html`<div class="bsecret" title="A secret badge you discovered">\u2726 Secret${b.rarity ? ' \u00b7 ' + b.rarity : ''}</div>` : ''}
    <div class="bemoji">${b.emoji}</div><div class="bname">${b.name}</div>
    <div class="bdesc">${b.desc}${b.steps > 1 ? ' (step ' + b.step + ' of ' + b.steps + ')' : ''}</div>
    ${!earned && b.need ? html`<div class="bprogbar" title=${(b.have || 0).toLocaleString('en-US') + ' of ' + b.need.toLocaleString('en-US') + (b.unit ? ' ' + b.unit : '')}><i style=${'width:' + pct + '%'}></i></div><div class="bnum">${(b.have || 0).toLocaleString('en-US')} / ${b.need.toLocaleString('en-US')}</div>` : ''}
    ${earned ? html`<div class="bnum">${b.holdersPct != null ? b.holdersPct + '% of members have this' : ''}</div><button class=${worn ? 'dbtn on' : 'dbtn'} disabled=${worn} onClick=${() => onWear(b.id)}>${worn ? 'Wearing' : 'Wear this'}</button>` : ''}
  </div>`;
}

function RequestsView({ say, openId }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null);       // request being read
  const [thread, setThread] = useState(null);
  const [text, setText] = useState('');
  const [form, setForm] = useState(null);       // { category, title, notes } while the new-request form is open
  const load = async () => { const r = await api.requests(); if (r && r.ok) { setList((r.data && r.data.requests) || []); setError(null); } else { setError((r && r.error) || { message: 'Could not load your requests' }); setList([]); } };
  useEffect(() => { load(); }, []);
  useEffect(() => { if (openId && list) { const hit = list.find((r) => r.id === openId || r.linkedTo === openId); if (hit) openThread(hit); } }, [openId, list]);
  // Only the newest thread asked for may fill the page: opening one request, going Back and opening another quickly used to show the first one's
  // messages under the second one's title when its answer came in last (Nov 25 2026 review).
  const threadSeq = useRef(0);
  const openThread = async (req) => {
    const my = ++threadSeq.current;
    setOpen(req); setThread(null);
    const r = await api.thread(req.linkedTo || req.id);
    if (my !== threadSeq.current) return;
    setThread(r && r.ok ? ((r.data && r.data.comments) || []) : []);
    if (!(r && r.ok)) say((r && r.error && r.error.message) || 'Could not load the messages');
  };
  const send = async () => {
    const r = await api.comment(open.linkedTo || open.id, text);
    if (r.ok) { setText(''); openThread(open); } else say(r.error.message || 'Could not send');
  };
  // Game requests (PC / PCVR) only when the site turns them on (George 2026-12-17, built and left off).
  const [games, setGames] = useState(false);
  useEffect(() => { (async () => { const o = api.requestOptions ? await api.requestOptions() : null; setGames(!!(o && o.ok && o.data && o.data.games)); })(); }, []);
  const isGame = (c) => c === 'PC' || c === 'PCVR';
  const submit = async (confirmedCategory) => {
    const category = confirmedCategory || form.category;
    const game = isGame(category) ? { url: form.url, isUpdate: !!form.isUpdate, categoryConfirmed: !!confirmedCategory } : undefined;
    const r = await api.submitRequest(category, form.title, form.notes, game);
    if (r.ok) { setForm(null); say('Request sent'); load(); return; }
    // The site checks PC / PCVR against Steam and asks when it doesn't match or can't tell.
    if (r.error && r.error.reason === 'CONFIRM_CATEGORY') { setForm({ ...form, category, ask: r.error.message }); return; }
    say(r.error.message || 'Could not send the request');
  };
  if (open) {
    const [label, tone] = statusInfo(open.status);
    return html`<div class="reqpane">
      <button class="dbtn" onClick=${() => { threadSeq.current++; setOpen(null); load(); }}>Back</button>
      <h2>#${open.id} ${open.gameTitle} <span class=${'chip ' + tone}>${label}</span></h2>
      <div class="sub">${open.category} · ${shortDate(open.createdAt)}</div>
      ${open.decisionReason ? html`<div class="reason"><strong>Decision:</strong> ${open.decisionReason}</div>` : ''}
      <div class="thread">${thread === null ? html`<div class="loading">Loading…</div>` : thread.length ? thread.map((c) => html`<div class=${'msg' + (c.system ? ' sys' : '')} key=${c.id}><div class="who">${c.authorName || c.username || (c.role === 'staff' ? 'Staff' : 'You')} · ${shortDate(c.createdAt)}</div><div>${c.message || c.text}</div></div>`) : html`<div class="empty">No messages yet.</div>`}</div>
      <div class="compose"><input type="text" maxlength="500" placeholder="Write a message…" aria-label="Write a message…" value=${text} onInput=${(e) => setText(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter') send(); }} /><button class="primary" onClick=${send}>Send</button></div>
    </div>`;
  }
  return html`<div class="reqpane">
    <div class="reqhead"><h2>My requests</h2><button class="primary" onClick=${() => setForm({ category: 'Music', title: '', notes: '' })}>New request</button></div>
    ${error ? html`<div class="notice">${error.message}</div>` : ''}
    ${form ? html`<div class="reqform">
      <select aria-label="What to request" value=${form.category} onChange=${(e) => setForm({ ...form, category: e.target.value, ask: null })}><option>Music</option><option>Comics</option>${games ? html`<option>PC</option><option>PCVR</option>` : ''}</select>
      <input type="text" maxlength="200" placeholder=${isGame(form.category) ? 'Game name' : 'Artist and album, or comic series'} aria-label=${isGame(form.category) ? 'Game name' : 'Artist and album, or comic series'} value=${form.title} onInput=${(e) => setForm({ ...form, title: e.target.value })} />
      ${isGame(form.category) ? html`<input type="text" maxlength="500" placeholder="Store link (Steam page)" aria-label="Store link (Steam page)" value=${form.url || ''} onInput=${(e) => setForm({ ...form, url: e.target.value, ask: null })} />
      <label class="sub"><input type="checkbox" checked=${!!form.isUpdate} onChange=${(e) => setForm({ ...form, isUpdate: e.target.checked })} /> We have it already; I want a newer version</label>` : ''}
      <input type="text" maxlength="500" placeholder="Notes (optional)" aria-label="Notes (optional)" value=${form.notes} onInput=${(e) => setForm({ ...form, notes: e.target.value })} />
      ${form.ask ? html`<div class="notice">${form.ask}<div class="dbtns"><button class="primary" onClick=${() => submit('PC')}>PC</button><button class="primary" onClick=${() => submit('PCVR')}>PCVR</button></div></div>` : ''}
      <div class="dbtns"><button class="primary" onClick=${() => submit()}>Send request</button><button class="dbtn" onClick=${() => setForm(null)}>Cancel</button></div>
      ${games ? '' : html`<div class="sub">Game requests are closed for now.</div>`}
    </div>` : ''}
    ${list === null ? html`<div class="loading">Loading…</div>` : list.length ? html`<div class="dlist">${list.map((r) => { const [label, tone] = statusInfo(r.status); return html`<div class="drow clickable" key=${r.id} tabIndex="0" role="button" onKeyDown=${kbdClick(() => openThread(r))} onClick=${() => openThread(r)}>
      <div class="dname">#${r.id} ${r.gameTitle}<span><span class=${'chip ' + tone}>${label}</span>${r.unreadCount ? html` <span class="badge">${r.unreadCount}</span>` : ''}</span></div>
      <div class="dmeta">${r.category} · ${shortDate(r.createdAt)}</div></div>`; })}</div>` : html`<div class="empty">You haven't made any requests.</div>`}
  </div>`;
}

// My List > Download all: which ones, how big they are together, and at most this many at a time.
const ALL_AT_ONCE = 25;
function DownloadAllPick({ items, picked }) {
  const [on, setOn] = useState(() => new Set(picked.current));
  const put = (n) => { picked.current = n; setOn(new Set(n)); };
  const flip = (i) => { const n = new Set(on); if (n.has(i)) n.delete(i); else if (n.size < ALL_AT_ONCE) n.add(i); put(n); };
  const total = items.reduce((t, e, i) => t + (on.has(i) ? Number(e.size) || 0 : 0), 0);
  return html`<div class="dlall"><p>${tr('Titles already downloaded or on their way on this PC are left out. They start one after another, as many at a time as Settings allows.')}${items.length > ALL_AT_ONCE ? ' ' + tr('Up to {n} at a time.', { n: ALL_AT_ONCE }) : ''}</p>
    <div class="dlallbar" role="status"><b>${tr('{n} chosen', { n: on.size })}</b>${total ? html` <span>${formatSize(total)}</span>` : ''} <button class="dbtn" onClick=${() => put(new Set(on.size ? [] : items.map((e, i) => i).slice(0, ALL_AT_ONCE)))}>${on.size ? tr('Choose none') : tr('Choose all')}</button></div>
    <div class="dlalllist">${items.map((e, i) => html`<label key=${i}><input type="checkbox" checked=${on.has(i)} disabled=${!on.has(i) && on.size >= ALL_AT_ONCE} onChange=${() => flip(i)} /> <span>${cleanTitle(e.name)} <${PlatformBadge} platform=${gamePlatform({ group: e.remote, folder: '' })} /></span><span class="sval">${e.size ? formatSize(e.size) : ''}</span></label>`)}</div></div>`;
}

function MyListView({ list, render, listMode, onAll, allCount }) {
  if (!list.length) return html`<div class="empty">Your list is empty. Press the heart on a game, album or comic to save it here.</div>`;
  // The heading only shows in the Harbor theme (themes-custom.css); other themes keep the page as it was.
  return html`<main class=${listMode ? 'list' : 'grid wide'}><div class="hb-listhead"><b>My List</b><span>${tr('{n} saved', { n: list.length })}</span>${allCount ? html`<button class="dbtn" onClick=${onAll}>${tr('Download all')}</button>` : ''}</div>${list.slice().reverse().map((e) => render({ ...e, isDir: true, _remote: e.remote, _folder: String(e.path || e.name).split('/').slice(0, -1).join('/') }))}</main>`;
}

function WikiView() {
  const [wiki, setWiki] = useState(null);
  const [id, setId] = useState('');
  const body = useRef(null);
  useEffect(() => { import('./wiki.json', { with: { type: 'json' } }).then((m) => localWiki(m.default)).then(setWiki).catch(() => setWiki({ sections: [] })); }, []);
  const sections = wiki ? withHowItWorks(wiki.sections, language()) : [];
  const cur = wikiSectionFor(sections, id);
  useEffect(() => { if (body.current) body.current.scrollTop = 0; }, [cur && cur.id]);
  if (!wiki) return html`<div class="loading">Loading...</div>`;
  if (!cur) return html`<div class="empty">The Wiki is not available.</div>`;
  const click = (e) => {
    const link = e.target.closest && e.target.closest('a');
    if (!link) return;
    e.preventDefault();
    const target = link.getAttribute('data-wiki');
    if (target) { setId(target); return; }
    const href = link.getAttribute('href') || '';
    if (/^https:\/\//i.test(href)) api.openLink(href);
  };
  return html`<div class="wiki">
    <nav class="wikitoc">${sections.map((s) => html`<button key=${s.id} class=${s.id === cur.id ? 'on' : ''} onClick=${() => setId(s.id)}>${s.title}</button>`)}</nav>
    <article class="wikibody" ref=${body} onClick=${click}><h2>${cur.title}</h2><div dangerouslySetInnerHTML=${{ __html: wikiHtmlForApp(cur.html) }}></div></article>
  </div>`;
}

function EverywhereResults({ index, query, render, onWatch, onWatchlist }) {
  const exact = useMemo(() => (index ? searchEverywhere(index, query) : []), [index, query]);
  const fuzzy = useMemo(() => (index && !exact.length ? searchFuzzy(index, query) : []), [index, query, exact]);
  const found = exact.length ? exact : fuzzy;
  const badges = useMemo(() => versionBadges(found), [found]);
  if (!index) return html`<div class="loading">Loading every section so it can be searched...</div>`;
  if (!query.trim()) return html`<div class="empty">Type to search every section (PC, PCVR, Testing, Apps, 3D, Comics, Music).</div>`;
  const watch = html`<${WatchBar} query=${query} onWatch=${onWatch} onWatchlist=${onWatchlist} />`;
  if (!found.length) return html`<div><div class="empty">Nothing matches that.</div>${watch}</div>`;
  return html`<main class="grid wide"><div class="count" style="grid-column:1/-1">${exact.length ? '' : 'No exact match, closest: '}${tr('{n} found', { n: found.length })}${watch}</div>${found.map((it) => render(it, badges.get(it)))}</main>`;
}

// "Tell me when it is added": a Telegram message when the title shows up (or a newer build appears), plus the member's watchlist.
function WatchBar({ query, onWatch, onWatchlist }) {
  return html`<span class="watchbar"><button class="dbtn" title="Get a notice in your inbox here (and on Telegram) when this game is added or a newer build appears" onClick=${() => onWatch(query)}>Notify me</button><button class="dbtn" onClick=${onWatchlist}>My watchlist</button></span>`;
}
function WatchlistModal({ onClose, say, startTitle }) {
  const [items, setItems] = useState(null);
  const [title, setTitle] = useState(startTitle || '');
  const load = async () => { const r = await api.watchlist(); setItems(r && r.ok && r.data && Array.isArray(r.data.items) ? r.data.items : []); if (r && !r.ok) say((r.error && r.error.message) || 'Could not load the watchlist'); };
  useEffect(() => { load(); }, []);
  const add = async () => {
    const t = title.trim(); if (t.length < 2) return;
    const r = await api.watchAdd(t);
    if (r && r.ok && r.data) { say(r.data.message || 'Added'); setTitle(''); load(); } else say((r && r.error && r.error.message) || 'Could not add it');
  };
  const remove = async (id) => { const r = await api.watchRemove(id); if (r && r.ok) load(); else say((r && r.error && r.error.message) || 'Could not remove it'); };
  return html`<div class="overlay" onClick=${onClose}><div class="modal" onClick=${(e) => e.stopPropagation()}>
    <h3>My watchlist</h3>
    <p class="sval">You get a notice in your inbox here (the bell at the top) and on Telegram when a title on this list is added to the library, or when a newer build of it appears.</p>
    <div class="srow"><input class="wide" type="text" placeholder="Game title" aria-label="Game title" value=${title} onInput=${(e) => setTitle(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter') add(); }} /><button class="dbtn go" onClick=${add}>Watch</button></div>
    ${items === null ? html`<div class="loading">Loading...</div>` : !items.length ? html`<div class="empty">You are not watching anything yet.</div>` : items.map((w) => html`<div class="srow" key=${w.id}><span class="slabel">${w.title}${w.notifiedAt ? html` <span class="sval">${tr('(told you on {date})', { date: shortDate(w.notifiedAt) })}</span>` : ''}</span><button class="dbtn" onClick=${() => remove(w.id)}>Stop watching</button></div>`)}
    <div class="dbtns"><button class="dbtn" onClick=${onClose}>Close</button></div>
  </div></div>`;
}

// Settings that used to live only in the classic window: the common ones are here; the rest (history, scans, schedule) are one button away.
// A number box you can type in. The old one took its value from the saved setting on every redraw, so a typed number was put back to the old one
// before it could be committed (the window redraws all the time while downloads run). Here what is typed is kept while the box has focus, and it
// is saved when you press Enter, click away, or use the little arrows.
function NumField({ value, min, max, onCommit, style, step, label }) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setDraft(String(value)); }, [value, focused]);
  const commit = (raw) => {
    const n = Math.max(min, Math.min(max, Math.round(Number(raw)) || min));
    setDraft(String(n));
    if (n !== Number(value)) onCommit(n);
  };
  return html`<input type="number" aria-label=${label || undefined} min=${min} max=${max} step=${step || 1} style=${style || ''} value=${draft}
    onInput=${(e) => setDraft(e.target.value)} onFocus=${() => setFocused(true)}
    onChange=${(e) => commit(e.target.value)}
    onBlur=${(e) => { setFocused(false); commit(e.target.value); }}
    onKeyDown=${(e) => { if (e.key === 'Enter') e.target.blur(); }} />`;
}

const SETTING_ROWS = [
  ['number', 'maxConcurrentDownloads', 'Downloads at the same time', 1, 6],
  ['select', 'connectionsPerFile', 'Connections per file', [[0, 'Automatic'], [1, '1'], [2, '2'], [4, '4'], [8, '8'], [16, '16']]],
  ['check', 'keepAwake', 'Keep the PC awake while something is downloading (the screen may still turn off)'],
  ['check', 'autoHashCheck', 'Check files after downloading'],
  ['check', 'autoExtract7z', 'Extract .7z files automatically'],
  ['check', 'showNotifications', 'Show notifications'],
  ['check', 'gameUpdateReminders', 'Offer updates for my downloaded games when a newer version comes out'],
  ['check', 'minimizeToTrayOnMinimize', 'Minimize button hides the window to the tray'],
  ['check', 'minimizeToTrayOnClose', 'Close button keeps the app running in the tray (off: closing quits the app)'],
  ['check', 'useController', 'Use a controller (off: the App ignores it; turn it off if Steam Input already moves the mouse)'],
  ['check', 'lightGraphics', 'Lighter graphics (turns off blur and animations; use it if the app makes your graphics card work hard)'],
  ['check', 'autoUpdate', 'Update automatically'],
  ['check', 'installUpdatesOnQuit', 'Install a waiting update when I close the app (never during a download)'],
  ['check', 'startWithOsStartup', 'Start with the computer'],
  ['check', 'startWithOsMinimized', 'Start minimized'],
  ['check', 'errorReporting', 'Send error reports'],
];
// Ask Tulip (Nov 29 2026): a question from inside the App. Tulip answers from the same knowledge as in the chat, usually within a minute.
function AskTulipBox({ game: startGame, question, onClose }) {
  const [q, setQ] = useState(question || '');   // It won't start fills in the game, its version and what was tried
  const [game, setGame] = useState(startGame || '');
  const [err, setErr] = useState('');
  const [withReport, setWithReport] = useState(true);
  const [st, setSt] = useState({ busy: false, note: '', answer: '', status: '' });
  const stop = useRef(false);
  useEffect(() => () => { stop.current = true; }, []);
  const send = async () => {
    setSt({ busy: true, note: 'Sending your question...', answer: '', status: '' });
    const r = await api.askTulip({ question: q, game, error: err, includeReport: withReport });
    if (!r || !r.ok) { setSt({ busy: false, note: (r && r.error) || 'Tulip could not be reached.', answer: '', status: '' }); return; }
    setSt({ busy: true, note: 'Tulip is reading it...', answer: '', status: 'waiting' });
    const t0 = Date.now();
    while (!stop.current && Date.now() - t0 < 6 * 60 * 1000) {
      await new Promise((res) => setTimeout(res, 4000));
      const s = await api.askTulipStatus(r.id);
      if (s && s.ok && s.status && s.status !== 'waiting') {
        if (s.status === 'timeout') { setSt({ busy: false, note: 'Tulip did not answer in time. Ask in the ARMGDDN Games Welcome & Support chat.', answer: '', status: 'timeout' }); return; }
        setSt({ busy: false, note: '', answer: s.answer, status: s.status }); return;
      }
    }
    if (!stop.current) setSt({ busy: false, note: 'Tulip did not answer in time. Ask in the ARMGDDN Games Welcome & Support chat.', answer: '', status: 'timeout' });
  };
  return html`<div class="asktulip">
    <div class="srow"><span class="slabel">Which game? <span class="sval">(if it is about a game)</span></span><input class="search at-game" aria-label="Which game" placeholder="Hades II" value=${game} onInput=${(e) => setGame(e.target.value)} /></div>
    <label class="at-label">What goes wrong? What did you click, what happens?<textarea class="prefs-box" aria-label="What goes wrong" maxlength="1500" value=${q} onInput=${(e) => setQ(e.target.value)} placeholder="Setup freezes at 20% every time"></textarea></label>
    <label class="at-label">The exact error message, if there is one (copy it, don't describe it)<textarea class="prefs-box short" aria-label="The exact error message" maxlength="1500" value=${err} onInput=${(e) => setErr(e.target.value)} placeholder="ISDone.dll: An error occurred when unpacking"></textarea></label>
    <label class="chk"><input type="checkbox" checked=${withReport} onChange=${(e) => setWithReport(e.target.checked)} /> Include my setup check (free space, antivirus, redistributables; no names, paths or passwords)</label>
    <div class="srow"><span class="slabel"></span><span>${onClose ? html`<button class="dbtn" onClick=${onClose}>Close</button> ` : ''}<button class="dbtn primary" disabled=${st.busy || q.trim().length < 8} onClick=${send}>${st.busy ? 'Waiting for Tulip...' : 'Ask Tulip'}</button></span></div>
    ${st.note ? html`<div class="support-note">${st.note}</div>` : ''}
    ${st.answer ? html`<div class=${'at-answer' + (st.status === 'escalated' ? ' escalated' : '')}><div class="ftitle">\u{1F337} Tulip</div><div class="at-text">${st.answer}</div></div>` : ''}
  </div>`;
}

// One-click fixes on Check my setup findings (main/setupFix.js).
const FIX_LABELS = { exclude: 'Exclude my download folder', redists: 'Install the redists', storage: 'See what fills the drive', temp: 'Move my temp folder to C:\\Temp' };
// The findings with their Fix buttons: Help with problems and My Games' "It won't start" draw the same list.
function SetupFindings({ findings, busy, onFix }) {
  return html`<div class="findings">${findings.length ? findings.map((f) => html`<div class=${'finding ' + (f.status === 'warn' || f.status === 'info' ? f.status : 'ok')}><div class="ftitle">${(f.status === 'ok' ? '\u2713 ' : f.status === 'warn' ? '\u26A0 ' : '\u2139 ') + String(f.title || '')}</div>${f.detail ? html`<div class="fdetail">${String(f.detail)}</div>` : ''}${f.fix && FIX_LABELS[f.fix] ? html`<button class="dbtn ffix" disabled=${!!busy} onClick=${() => onFix(f.fix)}>${busy === 'fix' ? 'Working...' : FIX_LABELS[f.fix]}</button>` : ''}</div>`) : html`<div class="fdetail">Nothing to report.</div>`}</div>`;
}
// A Fix button pressed: the note while Windows asks, the result, and a fresh check after an exclusion (it changes what the check finds).
async function runSetupFixFlow(name, setNote, setFindings) {
  if (name === 'exclude' || name === 'redists') setNote('Windows will ask for your OK...');
  const r = await api.runSetupFix(name);
  setNote(r && r.ok ? (r.message || 'Done.') : ((r && r.error) || 'That did not work.'));
  if (r && r.ok && name === 'exclude') { const c = await api.runSetupCheck(); if (c && c.ok && Array.isArray(c.findings)) setFindings(c.findings); }
}
// Help with problems: the same four tools the classic Settings has. The codes are pasted in the ARMGDDN Games Welcome & Support chat for Tulip.
function SupportTools({ say, onApplyConnections }) {
  const [busy, setBusy] = useState('');
  const [findings, setFindings] = useState(null);
  const [note, setNote] = useState('');
  const [ask, setAsk] = useState(false);
  const copy = async (text, what) => { const r = await api.copy(text); setNote(r.ok ? what + ' Copied. Paste it in the ARMGDDN Games Welcome & Support chat and ask Tulip for help. It holds no names, paths or passwords.' : 'Could not copy automatically. Your code: ' + text); };
  const run = async (key, fn) => { setBusy(key); setNote(''); try { await fn(); } catch (e) { setNote('That did not work. Try again in a minute.'); } setBusy(''); };
  const check = () => run('check', async () => { const r = await api.runSetupCheck(); setFindings(r && r.ok && Array.isArray(r.findings) && r.findings.length ? r.findings : []); if (!(r && r.ok)) setNote('The check could not run. Try again, or ask in the chat.'); });
  const fix = (name) => run('fix', () => runSetupFixFlow(name, setNote, setFindings));
  const report = () => run('report', async () => { const r = await api.buildSetupReport(); if (!r || !r.ok || !r.code) { setNote('Could not build the report.'); return; } await copy(r.code, 'Report for Tulip.'); });
  const sendLog = () => run('log', async () => { setNote('Sending the log...'); const r = await api.sendSupportLog(); if (!r || !r.ok) { setNote((r && r.error) || 'Could not send the log.'); return; } await copy(r.code, 'Log code ' + r.code + '.'); });
  const test = () => run('test', async () => {
    // One progress listener per test, removed when it ends (each test used to add another one that was never taken off).
    const off = api.onConnectionTestProgress((p) => setNote('Testing ' + p.streams + ' connection' + (p.streams === 1 ? '' : 's') + ' (step ' + p.phase + ' of ' + p.of + ')...'));
    let r;
    try { r = await api.runConnectionTest(); } finally { try { if (typeof off === 'function') off(); } catch (e) { } }
    if (!r || !r.ok) { setNote((r && r.error) || 'The test could not run.'); return; }
    const lines = r.results.map((x) => x.streams + ' connection' + (x.streams === 1 ? '' : 's') + ': ' + x.mbps + ' MB/s' + (x.stalls ? ', ' + x.stalls + ' pause' + (x.stalls === 1 ? '' : 's') : ''));
    const rec = r.recommendation || {};
    const advice = !rec.streams ? 'The test could not measure your speed. Try again in a few minutes.' : rec.value === 0 ? 'Your connection handled every setting well. Leave Connections per file on Automatic.' : 'Best for you: ' + rec.value + ' connection' + (rec.value === 1 ? '' : 's') + ' per file.';
    setNote(lines.join(' | ') + '. ' + advice);
    if (rec.streams && [0, 1, 2, 4, 8].includes(rec.value)) onApplyConnections(rec.value);
  });
  return html`<div class="support">
    <h3>Help with problems</h3>
    <div class="srow"><span class="slabel">Ask Tulip: describe the problem here and she answers in the App</span><button class="dbtn" onClick=${() => setAsk(!ask)}>${ask ? 'Hide' : 'Ask Tulip'}</button></div>
    ${ask ? html`<${AskTulipBox} onClose=${() => setAsk(false)} />` : ''}
    <div class="srow"><span class="slabel">Check my setup: disk space, folder location, antivirus and redistributables</span><button class="dbtn" disabled=${!!busy} onClick=${check}>${busy === 'check' ? 'Checking...' : 'Check'}</button></div>
    ${findings ? html`<${SetupFindings} findings=${findings} busy=${busy} onFix=${fix} />` : ''}
    <div class="srow"><span class="slabel">Copy report for Tulip: your setup check and recent problems as one code</span><button class="dbtn" disabled=${!!busy} onClick=${report}>Copy report</button></div>
    <div class="srow"><span class="slabel">Send log to staff: the cleaned log goes to the site and you get a short code</span><button class="dbtn" disabled=${!!busy} onClick=${sendLog}>Send log</button></div>
    <div class="srow"><span class="slabel">Test my connection: finds the best Connections per file for you</span><button class="dbtn" disabled=${!!busy} onClick=${test}>${busy === 'test' ? 'Testing...' : 'Test'}</button></div>
    ${note ? html`<div class="support-note">${note}</div>` : ''}
  </div>`;
}

// Moves the website's preferences over: the website keeps them in the browser, so a short snippet run on the site makes a code to paste here.
function PrefsImport({ onClose, onApply, say }) {
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState('');
  const go = () => { const p = parsePrefs(code); if (p.error) { setProblem(p.error); return; } onApply(p); onClose(); };
  return html`<${Modal} title="Import my website preferences" onClose=${onClose} wide=${true}>
    <ol class="steps">
      <li>Open <strong>armgddnbrowser.com</strong> in your browser and sign in.</li>
      <li>Press <strong>F12</strong>, open the <strong>Console</strong> tab, paste the snippet below and press Enter. (If the browser asks you to type "allow pasting" first, do that.)</li>
      <li>It prints a long code starting <code>ARMGDDN-PREFS</code> (and copies it if it can). Paste the code in the box here.</li>
    </ol>
    <div class="srow"><span class="slabel">The snippet</span><button class="dbtn" onClick=${async () => { const r = await api.copy(PREFS_SNIPPET); say(r.ok ? 'Snippet copied' : 'Could not copy'); }}>Copy snippet</button></div>
    <textarea class="prefs-box" placeholder="Paste the ARMGDDN-PREFS code here" aria-label="Paste the ARMGDDN-PREFS code here" value=${code} onInput=${(e) => { setCode(e.target.value); setProblem(''); }}></textarea>
    ${problem ? html`<div class="derr">${problem}</div>` : ''}
    <div class="dbtns"><button class="dbtn" onClick=${go}>Import</button></div>
  </${Modal}>`;
}

// ---- Tools: "only what I'm missing" for Comics and Music, and Komga. The scanning, comparing and downloading run in the main process (the
// same code the classic window uses); everything here is the screen for it. Your folder's contents never leave this PC.
function ScanTool({ kind, say }) {
  const music = kind === 'music';
  const [st, setSt] = useState(null);                 // { folder, scanned, running, progress }
  const [info, setInfo] = useState(null);             // comics: { lists, totals }, music: { totals }
  const [pick, setPick] = useState('all');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState(null);
  const [canDownload, setCanDownload] = useState(false);
  const [busy, setBusy] = useState('');
  const timer = useRef(null);
  const call = (c, m) => (music ? api[m] : api[c]);
  const refresh = async () => { const r = await call('comicsState', 'musicState')(); setSt(r && typeof r === 'object' ? r : {}); return r; };
  useEffect(() => {
    refresh().catch(() => setSt({}));
    call('comicsInfo', 'musicInfo')().then((r) => setInfo(r && r.ok ? r : { error: (r && r.error) || 'Could not load the library list.' })).catch(() => setInfo({ error: 'Could not load the library list.' }));
    return () => clearInterval(timer.current);
  }, []);
  const running = !!(st && st.running);
  useEffect(() => { clearInterval(timer.current); if (running) timer.current = setInterval(() => { refresh().catch(() => { }); }, 700); return () => clearInterval(timer.current); }, [running]);
  if (!st) return html`<div class="loading">Loading...</div>`;
  const label = music ? 'music' : 'comics';
  const chooseFolder = async () => { const f = await call('comicsPickFolder', 'musicPickFolder')(); if (f) { setLines(null); setCanDownload(false); setNote('Folder chosen. Press Scan.'); await refresh(); } };
  const scan = async () => {
    setBusy('scan'); setLines(null); setCanDownload(false); setNote('Scanning...');
    setSt((x) => ({ ...x, running: true, progress: { scanned: 0, current: '' } }));
    const r = await call('comicsScan', 'musicScan')();
    setBusy(''); await refresh();
    if (!r || !r.ok) { setNote((r && r.error) || 'The scan failed.'); return; }
    setNote(tr(music ? 'Scanned {n} music files' : 'Scanned {n} comic files', { n: Number(r.count).toLocaleString() }) + (r.fast ? ' ' + tr('({n} matched the library by name and size without being opened)', { n: Number(r.fast).toLocaleString() }) : '') + (r.damaged ? '; ' + tr('{n} look damaged or cut short', { n: Number(r.damaged).toLocaleString() }) : '') + (r.unreadable ? '; ' + tr('{n} folders could not be opened, so what is in them counts as missing', { n: Number(r.unreadable).toLocaleString() }) : '') + '.');
  };
  const compare = async () => {
    setBusy('compare'); setLines([{ tone: 'info', text: 'Comparing...' }]); setCanDownload(false);
    const r = await (music ? api.musicCompare('') : api.comicsCompare(pick));
    setBusy('');
    if (!r || !r.ok) { setLines([{ tone: 'warn', text: (r && r.error) || 'The comparison failed.' }]); return; }
    setLines(compareLines(kind, r)); setCanDownload(!!(r.summary && r.summary.missing)); setNote('');
  };
  const download = async () => {
    setBusy('download'); setNote('Starting the downloads...');
    const r = await call('comicsDownloadMissing', 'musicDownloadMissing')();
    setBusy(''); setCanDownload(false);
    if (!r || !r.ok) { setNote((r && r.error) || 'Could not start the downloads.'); return; }
    setNote(startedLine(kind, r)); say('Started the missing ' + label);
  };
  const prog = running && st.progress ? tr('Scanning... {n} files', { n: Number(st.progress.scanned || 0).toLocaleString() }) : '';
  const t = info && info.totals;
  return html`<section class="toolcard">
    <h3>${tr(music ? "Music: only what I'm missing" : "Comics: only what I'm missing")}</h3>
    <p class="note">${music ? 'Scan your music folder and download only the albums and tracks you do not have.' : 'Scan your comics folder and download only the comics you do not have, for the whole library or one reading order.'} The contents of your folder never leave this PC; only the library's list comes down.</p>
    ${info && info.error ? html`<p class="note warn">${info.error} Sign in again if this keeps happening.</p>` : t ? html`<p class="note">${music ? tr('The library has {albums} albums by {artists} artists ({tracks} tracks, {size}).', { albums: Number(t.albums || 0).toLocaleString(), artists: Number(t.artists || 0).toLocaleString(), tracks: Number(t.tracks || 0).toLocaleString(), size: formatSize(t.bytes) }) : tr('The library has {n} comics', { n: Number(t.books || 0).toLocaleString() }) + (Number(t.bytes) > 0 ? ' (' + formatSize(t.bytes) + ')' : '') + '.'}</p>` : ''}
    <div class="srow"><span class="slabel">${tr(music ? 'Music folder' : 'Comics folder')}</span><span class="sval">${st.folder || 'No folder chosen'}</span><button class="dbtn" disabled=${running} onClick=${chooseFolder}>${st.folder ? 'Change' : 'Choose'}</button></div>
    <div class="srow">
      <button class="dbtn" disabled=${!st.folder || running || !!busy} onClick=${scan}>Scan</button>
      ${running ? html`<button class="dbtn" onClick=${() => call('comicsCancelScan', 'musicCancelScan')()}>Stop</button>` : ''}
      <span class="slabel">${prog || (st.scanned ? tr(music ? 'Scanned {n} music files' : 'Scanned {n} comic files', { n: Number(st.scanned).toLocaleString() }) + '.' : 'Not scanned yet.')}</span>
    </div>
    ${!music ? html`<label class="srow"><span class="slabel">Compare with</span><select value=${pick} onChange=${(e) => setPick(e.target.value)}>
      <option value="all">${tr('Everything in the library') + (t ? ' (' + tr('{n} comics', { n: Number(t.books || 0).toLocaleString() }) + ')' : '')}</option>
      ${((info && info.lists) || []).map((l) => html`<option value=${l.id}>${l.name} (${Number(l.books || 0).toLocaleString()})</option>`)}</select></label>` : ''}
    <div class="srow"><button class="dbtn" disabled=${!st.scanned || running || !!busy} onClick=${compare}>Compare</button>
      ${canDownload ? html`<button class="dbtn go" disabled=${!!busy} onClick=${download}>Download what I'm missing</button>` : ''}
      <span class="slabel">${st.scanned ? '' : 'Scan first.'}</span></div>
    ${note ? html`<p class="note">${note}</p>` : ''}
    ${lines ? html`<div class="results">${lines.map((l) => html`<div class=${'rline ' + l.tone}>${l.title ? html`<b>${l.title}: </b>` : ''}${l.text}</div>`)}</div>` : ''}
  </section>`;
}

function KomgaTool({ say }) {
  const [k, setK] = useState(null);                       // { url, hasKey, defaultUrl, lists }
  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const [lists, setLists] = useState([]);
  const load = async () => { const r = await api.komgaState(); setK(r); setUrl((u) => u || r.url || r.defaultUrl || ''); return r; };
  useEffect(() => { load().catch(() => setK({ lists: [], defaultUrl: 'http://localhost:25600' })); }, []);
  useEffect(() => { api.komgaLists().then((r) => setLists((r && r.lists) || [])).catch(() => { }); }, []);
  if (!k) return html`<div class="loading">Loading...</div>`;
  const save = async () => {
    const r = await api.komgaSave({ url, key });
    if (!r || !r.ok) { setMsg((r && r.error) || 'Could not save.'); return; }
    setKey(''); setMsg('Saved. The key is kept on this PC only.'); await load();
  };
  const forget = async () => { await api.komgaForget(); setMsg('Forgot the saved key.'); await load(); };
  const importKey = async () => {
    setMsg('Importing...');
    const r = await api.komgaImport();
    if (!r || !r.ok) { setMsg((r && r.error) || 'Could not import the key.'); return; }
    setUrl(r.url); setMsg('Imported the Komga address and key from your earlier ARMGDDN App install. The key stays on this PC.'); await load();
  };
  const add = async (id, title) => {
    setBusy(id); setMsg(tr('Adding {title}...', { title }));
    const r = await api.komgaAdd(id);
    setBusy('');
    if (r && r.ok) { setMsg(`${r.replaced ? 'Updated' : 'Added'} "${r.name}" ${r.replaced ? 'in' : 'to'} your Komga: ${Number(r.count).toLocaleString()} of ${Number(r.total).toLocaleString()} comics, in reading order (${Number(r.byFile).toLocaleString()} matched by file${r.byCv ? `, ${Number(r.byCv).toLocaleString()} by Comic Vine id (another edition of the same issue)` : ''}).${r.missing ? ` ${Number(r.missing).toLocaleString()} are not in your Komga library, so they were left out.` : ''}`); say('Added to your Komga: ' + r.name); return; }
    setMsg((r && r.error) || 'Could not add the list.'); if (r && r.needsSetup) await load();
  };
  return html`<section class="toolcard">
    <h3>Add reading orders to my Komga</h3>
    <p class="note">Adds a suggested reading order to your own Komga server as a read list, matching the comics you already have in it. Needs your Komga address and an API key (Komga: account settings, API keys).</p>
    <label class="srow"><span class="slabel">Komga address</span><input class="wide" type="text" value=${url} placeholder=${k.defaultUrl} onInput=${(e) => setUrl(e.target.value)} /></label>
    <label class="srow"><span class="slabel">API key</span><input class="wide" type="password" value=${key} placeholder=${k.hasKey ? 'Saved on this PC (leave empty to keep it)' : 'Paste your API key'} onInput=${(e) => setKey(e.target.value)} /></label>
    ${k.canImport ? html`<div class="srow"><span class="slabel">Your earlier ARMGDDN App install already has a Komga server and key saved.</span><button class="dbtn go" onClick=${importKey}>Import them</button></div>` : ''}
    <div class="srow"><button class="dbtn" onClick=${save}>Save</button>${k.hasKey ? html`<button class="dbtn" onClick=${forget}>Forget the key</button>` : ''}<span class="slabel">${k.hasKey ? 'A key is saved.' : 'No key saved yet.'}</span></div>
    <div class="lists">${(lists.length ? lists : (k.lists || [])).map((l) => html`<div class="srow"><span class="slabel">${l.title}${l.books ? html` <span class="sval">${tr('{n} comics', { n: Number(l.books).toLocaleString() })}</span>` : ''}</span><button class="dbtn" disabled=${!k.hasKey || !!busy} onClick=${() => add(l.id, l.title)}>${busy === l.id ? 'Adding...' : 'Add to my Komga'}</button></div>`)}</div>
    ${msg ? html`<p class="note">${msg}</p>` : ''}
  </section>`;
}

function ToolsView({ say }) {
  return html`<main class="settings tools">
    <h2>Tools</h2>
    <${ScanTool} kind="comics" say=${say} />
    <${ScanTool} kind="music" say=${say} />
    <${KomgaTool} say=${say} />
  </main>`;
}

// "Check for updates" in Settings: asks GitHub's latest release now, and says plainly what it found. The Companion also checks by itself once an hour.
// Where the update bar sends a member whose system the App cannot update by itself (a Mac): the button was greyed out there until Dec 27 2026.
const RELEASES_URL = 'https://github.com/Nildyanna/armgddn-downloader/releases/latest';
function UpdateRow({ say }) {
  const [state, setState] = useState({ busy: false, text: '' });
  const [found, setFound] = useState(null);     // an update was found: the button now installs it
  const [have, setHave] = useState('');         // 'v7.43.0', and the number of the screen update in use (native/screens.js)
  useEffect(() => { let live = true; api.status().then((r) => { if (live && r && r.ok && r.data && r.data.version) setHave('v' + r.data.version + (r.data.screens ? ', ' + tr('screens {n}', { n: r.data.screens }) : '')); }).catch(() => { }); return () => { live = false; }; }, []);
  const install = async () => {
    setState({ busy: true, text: 'Updating... ARMGDDN App will restart by itself.' });
    try {
      const r = await runAppUpdate('native-settings');
      if (r && r.success === false && !r.installerPath) setState({ busy: false, text: (r && r.error) || 'The update could not be started' });
    } catch (e) { setState({ busy: false, text: 'The update could not be started' }); }
  };
  const check = async () => {
    setState({ busy: true, text: 'Checking...' });
    try {
      const r = await api.checkUpdates();
      const out = updateCheckResult(r);
      setState({ busy: false, text: out.text });
      if (out.install) setFound(r);
      if (out.announce) { try { window.dispatchEvent(new CustomEvent('native-update-found', { detail: r })); } catch (e) { } }
    } catch (e) { setState({ busy: false, text: 'Could not check for updates.' }); }
  };
  useEffect(() => { const run = () => check(); window.addEventListener('native-run-update-check', run); return () => window.removeEventListener('native-run-update-check', run); }, []);
  return html`<div class="srow"><span class="slabel">ARMGDDN App updates <span class="sval">${state.text || 'It checks once an hour by itself. Small fixes show up the next time you open the App.'}</span>${have ? html`<span class="sval"> ${have}</span>` : ''}</span>${found ? html`<button class="dbtn go" disabled=${state.busy} onClick=${install}>${tr('Update to v{v}', { v: found.latestVersion })}</button>` : html`<button class="dbtn" disabled=${state.busy} onClick=${check}>Check for updates</button>`}</div>`;
}

// Download speed limit (2026-11-25): one total for all downloads together, applied at once to running downloads. Optionally only between
// two times of day (the PC's clock).
const SPEED_CHOICES = [0, 5, 10, 20, 50];
// Any number the member types (Dec 31 2026), with the usual ones as buttons. In Settings and on the Downloads page.
function SpeedField({ value, onPick }) {
  const v = Number(value) > 0 ? Number(value) : 0;
  const [draft, setDraft] = useState(v ? String(v) : '');
  useEffect(() => setDraft(v ? String(v) : ''), [v]);
  const commit = () => { const n = parseSpeed(draft); if (n === null) { setDraft(v ? String(v) : ''); return; } setDraft(n ? String(n) : ''); if (n !== v) onPick(n); };
  return html`<span class="speedfield"><input type="text" inputmode="decimal" maxlength="7" aria-label=${tr('Download speed limit in MB/s')} placeholder=${tr('No limit')} value=${draft} onInput=${(e) => setDraft(e.target.value)} onBlur=${commit} onKeyDown=${(e) => { if (e.key === 'Enter') commit(); }} /> MB/s
    ${SPEED_CHOICES.map((n) => html`<button type="button" class=${'dbtn' + (n === v ? ' on' : '')} aria-pressed=${n === v ? 'true' : 'false'} onClick=${() => { setDraft(n ? String(n) : ''); if (n !== v) onPick(n); }}>${n || tr('No limit')}</button>`)}</span>`;
}
function QuickSpeed() {
  const [s, setS] = useState(null);
  useEffect(() => { let live = true; api.getSettings().then((r) => { if (live) setS(r || {}); }).catch(() => { }); return () => { live = false; }; }, []);
  if (!s) return '';
  const h = s.speedLimitHours || {};
  const pick = (n) => { setS({ ...s, maxDownloadSpeedMBps: n }); api.saveSettings({ maxDownloadSpeedMBps: n }).catch(() => { }); };
  return html`<div class="hb-speed"><span>${tr('Speed limit:')}</span> <${SpeedField} value=${s.maxDownloadSpeedMBps} onPick=${pick} />${Number(s.maxDownloadSpeedMBps) > 0 && h.enabled ? html` <span class="sval">${tr('Only between {start} and {end}', { start: h.start || '08:00', end: h.end || '23:00' })}</span>` : ''}</div>`;
}
function SpeedLimitRow({ s, save }) {
  const v = Number(s.maxDownloadSpeedMBps) > 0 ? Number(s.maxDownloadSpeedMBps) : 0;
  const h = s.speedLimitHours || {};
  const putHours = (patch) => save({ speedLimitHours: { enabled: !!h.enabled, start: h.start || '08:00', end: h.end || '23:00', ...patch } });
  const note = !v ? 'Downloads use your full connection.'
    : h.enabled ? tr('All downloads together stay under {v} MB/s between {start} and {end}; outside those hours they are not limited.', { v, start: h.start || '08:00', end: h.end || '23:00' })
    : tr('All downloads together stay under {v} MB/s. A change applies to running downloads at once.', { v });
  // The Downloads list shows Mbps unless "Show MiB/s" is on, and 1 MB/s is about 8 Mbps, so a working limit looked 8 times too fast (App help box, Dec 3 2026).
  const mbits = v ? ' ' + tr('That is about {m} Mbps, the unit the Downloads list shows.', { m: Math.round(v * 1048576 * 8 / 1e6) }) : '';
  return html`<div class="speedlimit">
    <div class="srow"><span class="slabel">Download speed limit <span class="sval">${note}${mbits}</span></span><${SpeedField} value=${v} onPick=${(n) => save({ maxDownloadSpeedMBps: n })} /></div>
    ${v ? html`<div class="srow schedfields"><span class="slabel"><label class="chk"><input type="checkbox" checked=${!!h.enabled} onChange=${(e) => putHours({ enabled: e.target.checked })} /> Only between</label> <input type="time" aria-label="Limit starts at" disabled=${!h.enabled} value=${h.start || '08:00'} onChange=${(e) => putHours({ start: e.target.value || '08:00' })} /> and <input type="time" aria-label="Limit ends at" disabled=${!h.enabled} value=${h.end || '23:00'} onChange=${(e) => putHours({ end: e.target.value || '23:00' })} /></span></div>` : ''}
  </div>`;
}

// While a game is running (Dec 4 2026): downloads pause or slow down while a game started with My Games › Play runs (main/whilePlaying.js).
const PLAY_SLOW_CHOICES = [5, 10, 20, 50];
function WhilePlayingRow({ s, save, platform }) {
  if (platform && platform !== 'win32') return '';
  const m = ['slow', 'pause'].includes(s.whilePlaying) ? s.whilePlaying : 'off';
  const v = Number(s.whilePlayingMBps) > 0 ? Math.round(Number(s.whilePlayingMBps)) : 5;
  const note = m === 'off' ? tr('Downloads carry on at full speed while you play.')
    : m === 'pause' ? tr('Downloads pause while a game you started with Play is running, and carry on when it closes.')
    : tr('Downloads slow to {v} MB/s while a game you started with Play is running, and speed up again when it closes.', { v });
  return html`<div class="speedlimit">
    <label class="srow"><span class="slabel">${tr('While a game is running')} <span class="sval">${note}</span></span><select aria-label=${tr('While a game is running')} value=${m} onChange=${(e) => save({ whilePlaying: e.target.value })}>
      <option value="off">${tr('Do nothing')}</option><option value="slow">${tr('Slow down')}</option><option value="pause">${tr('Pause downloads')}</option></select></label>
    ${m === 'slow' ? html`<label class="srow schedfields"><span class="slabel">${tr('Slow to')}</span><select aria-label=${tr('Speed while a game is running')} value=${v} onChange=${(e) => save({ whilePlayingMBps: Number(e.target.value) })}>${(PLAY_SLOW_CHOICES.includes(v) ? PLAY_SLOW_CHOICES : PLAY_SLOW_CHOICES.concat([v])).map((n) => html`<option value=${n}>${n + ' MB/s'}</option>`)}</select></label>` : ''}
  </div>`;
}

// Settings > Proxy (George 2026-11-29): one address for everything the App does online (downloads, sign-in, the library pages).
// Empty = the PC's own proxy setting (HTTPS_PROXY), as before. Checked by the main process before it is saved (main/proxySetting.js).
function ProxyRow({ s, onSaved }) {
  const [val, setVal] = useState(s.proxyUrl || '');
  const [msg, setMsg] = useState('');
  useEffect(() => { setVal(s.proxyUrl || ''); }, [s.proxyUrl]);
  const apply = async (raw) => {
    setMsg('');
    try {
      const r = await api.setProxy(raw);
      if (!r || !r.ok) { setMsg((r && r.error) || 'Could not save the proxy.'); return; }
      setVal(r.value || '');
      setMsg(r.value ? 'Saved. New downloads and pages use this proxy.' : 'Proxy removed. The App uses your PC\'s own setting.');
      if (onSaved && r.settings) onSaved(r.settings);
    } catch (e) { setMsg('Could not save the proxy.'); }
  };
  return html`<div class="proxyrow">
    <label class="srow"><span class="slabel">Proxy <span class="sval">Only if your network reaches the internet through an HTTP proxy. Leave empty to use your PC's own setting.</span></span><input class="wide" type="text" aria-label="Proxy address" spellcheck="false" value=${val} placeholder="http://192.168.1.10:8080" onInput=${(e) => setVal(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter') apply(val); }} /></label>
    <div class="srow"><span class="slabel"><span class="sval">If it needs a login: http://username:password@192.168.1.10:8080. SOCKS proxies are not supported.</span></span><button class="dbtn" onClick=${() => apply(val)}>Save</button>${s.proxyUrl ? html`<button class="dbtn" onClick=${() => apply('')}>Remove</button>` : ''}</div>
    ${msg ? html`<div class="note">${msg}</div>` : ''}
  </div>`;
}

// The download schedule, as in the classic Settings: pause or slow downloads between two times on chosen days.
const DAY_LABELS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
function ScheduleRow({ s, save }) {
  const sch = s.schedule || {};
  const days = Array.isArray(sch.days) ? sch.days : [0, 1, 2, 3, 4, 5, 6];
  const [banner, setBanner] = useState('');
  useEffect(() => {
    let live = true, off = null;
    try { off = api.onScheduleBanner((t) => { if (live) setBanner(t || ''); }); api.getScheduleBanner().then((t) => { if (live) setBanner(t || ''); }).catch(() => { }); } catch (e) { }
    return () => { live = false; try { if (typeof off === 'function') off(); } catch (e) { } };   // one listener per visit to Settings, removed on the way out
  }, []);
  const put = (patch) => save({ schedule: { enabled: !!sch.enabled, start: sch.start || '23:00', end: sch.end || '07:00', action: sch.action === 'limit' ? 'limit' : 'pause', limitMBps: sch.limitMBps || 5, days, ...patch } });
  const toggleDay = (d) => put({ days: days.includes(d) ? days.filter((x) => x !== d) : days.concat(d).sort() });
  return html`<div class="sched">
    <div class="srow"><span class="slabel">Download schedule <span class="sval">Pause or slow downloads at set times.</span></span><label class="chk"><input type="checkbox" checked=${!!sch.enabled} onChange=${(e) => put({ enabled: e.target.checked })} /> On</label></div>
    ${sch.enabled ? html`<div class="srow schedfields"><span class="slabel">From <input type="time" aria-label="Start time" value=${sch.start || '23:00'} onChange=${(e) => put({ start: e.target.value || '23:00' })} /> to <input type="time" aria-label="End time" value=${sch.end || '07:00'} onChange=${(e) => put({ end: e.target.value || '07:00' })} />
      <select aria-label="What to do at those times" value=${sch.action === 'limit' ? 'limit' : 'pause'} onChange=${(e) => put({ action: e.target.value })}><option value="pause">Pause downloads</option><option value="limit">Limit speed to</option></select>
      ${sch.action === 'limit' ? html`<${NumField} label="Speed limit in MB/s" min=${1} max=${10000} style="width:70px" value=${sch.limitMBps || 5} onCommit=${(n) => put({ limitMBps: n })} /> MB/s` : ''}</span></div>
      <div class="srow"><span class="slabel">${DAY_LABELS.map(([d, l]) => html`<label class="chk" key=${d}><input type="checkbox" checked=${days.includes(d)} onChange=${() => toggleDay(d)} /> ${l}</label>`)}</span></div>` : ''}
    ${banner ? html`<div class="note">${banner}</div>` : ''}
  </div>`;
}

// "It won't start" (Dec 6 2026, wontStart.mjs): a short list of checks for one game, each with the App's one-click action where it has one,
// then Ask Tulip with the game, its version and what was tried filled in. The program check runs in the main process (my-games-action
// 'wont-start-check'), which only looks at this game's own shortcuts and chosen program.
function WontStartBox({ g, platform, onChoose, onAsk, onClose }) {
  const [info, setInfo] = useState(null);
  const [done, setDone] = useState({});
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const [findings, setFindings] = useState(null);
  const live = useRef(true);
  const mark = (patch) => { if (live.current) setDone((d) => ({ ...d, ...patch })); };
  const recheck = async () => {
    const r = await api.myGamesAction(g.key, 'wont-start-check');
    if (!live.current || !r || !r.ok) return null;
    setInfo(r);
    mark(r.missing && r.missing.length ? { exe: 'missing', exeNames: r.missing.map((m) => m.name) } : ((g.launchers || []).length ? { exe: 'ok' } : {}));
    return r;
  };
  useEffect(() => { live.current = true; recheck().catch(() => { }); return () => { live.current = false; }; }, [g.key]);
  const run = async (key, fn) => { setBusy(key); setNote(''); try { await fn(); } catch (e) { setNote(tr('That did not work.')); } if (live.current) setBusy(''); };
  const act = (action, ok) => run(action, async () => {
    if (action === 'exclude-game') setNote(tr('Windows will ask for your OK...'));
    const r = await api.myGamesAction(g.key, action);
    if (!live.current) return;
    if (!r || r.ok === false) { setNote(r && r.error ? tr(r.error) : tr('That did not work.')); return; }
    ok(r);
  });
  const game = { ...g, missingExe: info ? info.missing : g.missingExe, crashfix: info ? (info.crashfix ? g.crashfix || true : '') : g.crashfix };
  const checks = wontStartChecks(game, { platform });
  const T = WONT_START_TEXT;
  const tick = (on) => (on ? html` <span class="wir-ok" aria-label=${tr('Done')}>✓</span>` : '');
  const item = (c) => {
    if (c.key === 'exe' && c.state === 'missing') return html`<li key="exe" class="ws-bad"><b>${tr(T.exeMissing, { names: c.names.join(', ') })}</b>
      <span class="ws-acts">${info && info.canExclude ? html`<button class="dbtn" disabled=${!!busy} onClick=${() => act('exclude-game', () => { mark({ excluded: true }); setNote(tr('The game\'s folder is now excluded from Windows Defender. Now restore the file from the quarantine.')); })}>${busy === 'exclude-game' ? tr('Working...') : tr('Exclude the game\'s folder')}</button>${tick(done.excluded)}` : ''}
        ${platform === 'win32' ? html`<button class="dbtn" disabled=${!!busy} onClick=${() => act('protection-history', () => { mark({ quarantine: true }); setNote(tr('Windows Security is open. Find the file under Protection history and choose Restore.')); })}>${tr('Open the quarantine')}</button>${tick(done.quarantine)}` : ''}
        <button class="dbtn" disabled=${!!busy} onClick=${() => run('recheck', async () => { const r = await recheck(); if (r) setNote(r.missing && r.missing.length ? tr('Still missing.') : tr('The game\'s program is back. Press Play to try again.')); })}>${busy === 'recheck' ? tr('Checking...') : tr('Check again')}</button></span>
      <div class="ws-dim">${tr(T.exeMissingOther)}</div></li>`;
    if (c.key === 'exe' && c.state === 'ok') return html`<li key="exe">${tr(T.exeOk)}${tick(true)}</li>`;
    if (c.key === 'exe') return html`<li key="exe">${tr(T.exeUnknown)} <span class="ws-acts"><button class="dbtn" disabled=${!!busy} onClick=${() => run('choose', async () => { await onChoose(g); await recheck(); })}>${tr('Set up Play')}</button></span></li>`;
    if (c.key === 'crashfix') return html`<li key="crashfix">${tr(T.crashfix)} <span class="ws-acts"><button class="dbtn" disabled=${!!busy} onClick=${() => act('crashfix', () => { mark({ crashfix: true }); setNote(tr('crashfix.bat ran. Start the game again. To undo it, run crashfix.bat again.')); })}>${tr('Run crashfix.bat')}</button>${tick(done.crashfix)}</span></li>`;
    if (c.key === 'redists') return html`<li key="redists">${tr(T.redists)} <span class="ws-acts"><button class="dbtn" disabled=${!!busy} onClick=${() => run('check', async () => { const r = await api.runSetupCheck(); if (!live.current) return; setFindings(r && r.ok && Array.isArray(r.findings) ? r.findings : []); if (r && r.ok) mark({ setupCheck: true }); else setNote(tr('The check could not run. Try again, or ask in the chat.')); })}>${busy === 'check' ? tr('Checking...') : tr('Check my setup')}</button>${tick(done.setupCheck)}</span>
      ${findings ? html`<${SetupFindings} findings=${findings} busy=${busy} onFix=${(name) => run('fix', () => runSetupFixFlow(name, setNote, setFindings))} />` : ''}</li>`;
    return '';
  };
  const ask = () => onAsk(wontStartQuestion({ name: g.name, title: cleanTitle(g.name) }, done, tr));
  return html`<div class="dselfhelp wontstart" role="region" aria-label=${tr('It won\'t start')}>
    <div class="dselfhelptitle">${tr(T.title)}</div>
    <ul>${checks.map(item)}</ul>
    ${note ? html`<div class="support-note" role="status">${note}</div>` : ''}
    <div class="ws-ask">${tr(T.ask)} <button class="dbtn primary" onClick=${ask}>${tr('Ask Tulip')}</button> <button class="dlink" onClick=${onClose}>${tr('Close')}</button></div>
  </div>`;
}

// My Games (Nov 29 2026): the games this PC downloaded, and what you do with them afterwards. Updates come from the same check as
// Settings > Game updates; Get the update opens the newest version in the library.
const MG_COVERS = new Map();   // My Games cover per game key ('' = the site has none)
function MyGamesView({ say, onOpenGame, onPatch }) {
  const [st, setSt] = useState({ loading: true, games: [], platform: '' });
  const [updates, setUpdates] = useState(null);
  const [patches, setPatches] = useState({});   // game name -> { patch, patchSize, fullSize } when the newest folder has a patch for its version
  const [checking, setChecking] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [askFor, setAskFor] = useState('');
  const [askQ, setAskQ] = useState('');        // the question It won't start filled in for Ask Tulip
  const [wontFor, setWontFor] = useState('');
  const [q, setQ] = useState('');
  const [onlyFree, setOnlyFree] = useState(false);
  // Find my games (Dec 7 2026): games on disk that My Games does not list (for example after Clear history in an older App version).
  const [finding, setFinding] = useState(false);
  const findMine = async () => {
    setFinding(true);
    try {
      const r = await api.myGamesFind();
      if (!r || r.ok === false) say((r && r.error) || 'Could not look through your folders.');
      else if (r.added) { say(tr(r.added === 1 ? 'Added {n} game from your folders.' : 'Added {n} games from your folders.', { n: r.added })); await load(true); }
      else say('No other ARMGDDN games found in your download and extract folders.');
    } catch (e) { say('Could not look through your folders.'); }
    setFinding(false);
  };
  const load = async (sizes) => { try { const r = await api.myGames({ sizes: !!sizes }); setSt({ loading: false, games: (r && r.games) || [], platform: (r && r.platform) || '' }); } catch (e) { setSt({ loading: false, games: [], platform: '' }); } };
  useEffect(() => { load(true); }, []);
  // After Uninstall (George, Dec 11 2026): look again every 5 seconds for up to 15 minutes; once Windows no longer lists the game,
  // the page refreshes by itself, so the card shows Remove from list without leaving the page.
  const unWatch = useRef(null);
  useEffect(() => () => { if (unWatch.current) clearInterval(unWatch.current); }, []);
  const watchUninstall = (g) => {
    if (unWatch.current) clearInterval(unWatch.current);
    const until = Date.now() + 15 * 60 * 1000;
    unWatch.current = setInterval(async () => {
      if (Date.now() > until) { clearInterval(unWatch.current); unWatch.current = null; return; }
      try {
        const r = await api.myGames({ fresh: true });
        const now = r && r.games && r.games.find((x) => x.key === g.key);
        if (r && r.ok !== false && (!now || !now.uninstallName)) {
          clearInterval(unWatch.current); unWatch.current = null;
          say(tr('{name} was uninstalled.', { name: cleanTitle(g.name) }));
          load(true);
        }
      } catch (e) { /* try again next time */ }
    }, 5000);
  };
  const check = async () => {
    setChecking(true);
    let found = [];
    try { const r = await api.checkGameUpdates(); if (r && r.ok) { found = r.updates || []; setUpdates(Object.fromEntries(found.map((u) => [u.name, u]))); } else say((r && r.error) || 'Could not check for updates.'); } catch (e) { say('Could not check for updates.'); }
    setChecking(false);
    // Update with the patch (Dec 6 2026): look inside each newer folder for a patch made for the installed version, one at a time.
    const next = {};
    setPatches({});
    for (const u of found.slice(0, 40)) {
      if (!u || !u.remote || !u.latestFolder) continue;
      try { const k = await api.browse(u.remote, u.latestFolder); const offer = k && k.ok ? patchForInstalled(u.name, u.latestFolder, (k.data && k.data.files) || []) : null; if (offer) { next[u.name] = offer; setPatches({ ...next }); } } catch (e) { }
    }
  };
  // Cover art (George, Dec 11 2026): the site's cover for each game, asked once per title and kept for the session.
  const [covers, setCovers] = useState({});
  useEffect(() => {
    let stop = false;
    (async () => {
      for (const g of st.games) {
        if (stop) return;
        if (MG_COVERS.has(g.key) || !api.coverForTitle) continue;
        let url = '';
        try { const c = await api.coverForTitle(g.name, /^PCVR\//i.test(g.remotePath || '')); if (c && c.ok && c.data && c.data.url) url = c.data.url; } catch (e) { /* no picture */ }
        MG_COVERS.set(g.key, url);
        if (!stop) setCovers(Object.fromEntries(MG_COVERS));
      }
    })();
    return () => { stop = true; };
  }, [st.games]);
  const [pickFor, setPickFor] = useState({});
  const launcherOf = (g) => pickFor[g.key] || ((g.launchers || [])[0] || {}).path || '';
  const act = async (g, action) => {
    const r = await api.myGamesAction(g.key, action, action === 'play' ? launcherOf(g) : undefined);
    if (r && r.cancelled) return;
    if (!r || r.ok === false) { say((r && (r.error || r.why)) || 'That did not work.'); return; }
    if (action === 'remove') { say('Moved to the Recycle Bin: ' + cleanTitle(g.name)); setConfirm(''); load(true); }
    if (action === 'relocate') { say(tr('Found {name} in its new folder.', { name: cleanTitle(g.name) })); load(true); }
    if (action === 'forget-exe') load(false);
    if (action === 'hide') { say(tr('Removed {name} from My Games.', { name: cleanTitle(g.name) })); load(false); }
    if (action === 'uninstall') { say('The uninstaller is open: follow its steps.'); watchUninstall(g); }
    if (action === 'free-archives') { setConfirm(''); say(tr('Moved {size} of archives to the Recycle Bin. Empty the Recycle Bin to get the space back.', { size: formatSize(r.freed) })); load(true); }
    if (action === 'backup-saves') { say(tr('Saves backed up ({n} files).', { n: r.files })); load(true); }
    if (action === 'restore-saves') { setConfirm(''); say(tr('Saves restored from the backup of {date}. Your saves from before are kept as a backup too.', { date: new Date(r.at).toLocaleString() })); load(true); }
  };
  const choose = async (g) => { const r = await api.myGamesChooseExe(g.key); if (r && r.ok) { say('Play now starts ' + r.exeName); load(false); } else if (r && !r.cancelled) say(r.error || 'Could not save that.'); };
  const win = st.platform === 'win32';
  // Sort and space used (George, Dec 4 2026): last played, biggest, or what has not been played for longest, with the total at the top.
  const [mgSort, setMgSortState] = useState(() => { try { return localStorage.getItem('native.myGamesSort') || 'downloaded'; } catch (e) { return 'downloaded'; } });
  const setMgSort = (v) => { setMgSortState(v); try { localStorage.setItem('native.myGamesSort', v); } catch (e) { } };
  const shown = sortGames(st.games.filter((g) => (!q || g.name.toLowerCase().includes(q.toLowerCase())) && (!onlyFree || g.canFree)), mgSort);
  const used = totalSpace(st.games);
  const playedLine = (g) => { const k = playedText(g.lastPlayed); return tr(k, { n: playedDays(g.lastPlayed), date: g.lastPlayed ? new Date(g.lastPlayed).toLocaleDateString() : '' }); };
  const nUpd = updates ? st.games.filter((g) => updates[g.name]).length : 0;
  // Free up space (Dec 4 2026): the archives of installed games already played from the App.
  const freeable = st.games.filter((g) => g.canFree);
  const freeBytes = freeable.reduce((n, g) => n + ((g.archives && g.archives.bytes) || 0), 0);
  return html`<div class="mygames">
    <div class="mg-head"><h2>My Games</h2>
      <input class="search" type="search" aria-label="Find one of my games" placeholder="Find one of my games" value=${q} onInput=${(e) => setQ(e.target.value)} />
      <select class="mg-sort" aria-label=${tr('Sort my games')} value=${mgSort} onChange=${(e) => setMgSort(e.target.value)}>
        <option value="downloaded">${tr('Newest download')}</option><option value="played">${tr('Last played')}</option><option value="size">${tr('Biggest')}</option><option value="unplayed">${tr('Not played for longest')}</option></select>
      <button class="dbtn" disabled=${checking} onClick=${check}>${checking ? 'Checking...' : 'Check for updates'}</button>
      <button class="dbtn" disabled=${finding} title=${tr('Adds ARMGDDN games from your download and extract folders that are not listed here')} onClick=${findMine}>${finding ? 'Looking...' : 'Find my games'}</button></div>
    ${used > 0 ? html`<div class="note mg-space">${tr('Your games take {size} on this PC.', { size: formatSize(used) })}${mgSort !== 'size' && mgSort !== 'unplayed' ? html` <a href="#" class="glink" onClick=${(e) => { e.preventDefault(); setMgSort('unplayed'); }}>${tr('Show what you have not played for longest')}</a>` : ''}</div>` : ''}
    ${win && freeBytes > 0 ? html`<div class="note mg-free">${tr(freeable.length === 1 ? 'You can free {size}: the downloaded archives of {n} game you installed and played.' : 'You can free {size}: the downloaded archives of {n} games you installed and played.', { size: formatSize(freeBytes), n: freeable.length })} <a href="#" class="glink" onClick=${(e) => { e.preventDefault(); setOnlyFree(!onlyFree); }}>${onlyFree ? tr('Show all games') : tr('Show which')}</a></div>` : ''}
    ${updates ? html`<div class="note">${nUpd ? tr(nUpd === 1 ? '{n} game has a newer version in the library.' : '{n} games have a newer version in the library.', { n: nUpd }) : 'All your games are on the newest version in the library.'}</div>` : ''}
    ${st.loading ? html`<div class="note">Loading...</div>` : !st.games.length ? html`<div class="note">Games you download with the App show up here, with Play, setup, README and more. Games already on this PC? Press Find my games.</div>` : ''}
    <div class="mg-list">${shown.map((g) => { const u = updates && updates[g.name]; const p = u && patches[g.name]; const pOffer = p && !st.games.some((x) => x.name === p.patch) ? p : null; const inst = g.gone && (g.installed !== undefined ? g.installed : ((g.launchers || []).length > 0 || !!g.uninstallName)); return html`<div class=${'mg-card' + (g.gone && !inst ? ' gone' : '')} key=${g.key}>
      ${(covers[g.key] || MG_COVERS.get(g.key)) ? html`<img class="mg-cover" loading="lazy" decoding="async" src=${coverSrc(covers[g.key] || MG_COVERS.get(g.key))} alt="" onError=${(e) => { e.target.style.display = 'none'; }} />` : ''}
      <div class="mg-title">${cleanTitle(g.name)}<${PlatformBadge} platform=${g.kind ? g.kind.toUpperCase() : ''} />${u ? html` <span class="mg-upd" title=${tr('(you have {current}, newest is {latest})', { current: u.current, latest: u.latest })}>Update available</span>` : ''}</div>
      <div class="mg-meta">${g.gone ? (inst ? tr('Installed · the downloaded files were deleted') : 'Files removed or moved') : [g.size != null ? formatSize(g.size) + ' on disk' : '', g.installedSize && g.installedSize > (Number(g.size) || 0) ? tr('{size} installed', { size: formatSize(g.installedSize) }) : '', g.finished ? 'downloaded ' + new Date(g.finished).toLocaleDateString() : '', playedLine(g)].filter(Boolean).join(' · ')}${g.exeName ? html` · plays ${g.exeName} <a href="#" class="glink" onClick=${(e) => { e.preventDefault(); act(g, 'forget-exe'); }}>change</a>` : ''}</div>
      <div class="mg-actions">
        ${(g.launchers || []).length ? html`<span class="mg-play"><button class="dbtn primary" onClick=${() => act(g, 'play')}>Play</button>${g.launchers.length > 1 ? html`<select class="mg-launch" aria-label="How to start it" value=${launcherOf(g)} onChange=${(e) => setPickFor({ ...pickFor, [g.key]: e.target.value })}>${g.launchers.map((l) => html`<option value=${l.path}>${l.label}${l.vd && !/\b(vd|vdxr|virtual ?desktop)\b/i.test(l.label) ? ' (Virtual Desktop)' : ''}${l.place === 'chosen' ? ' (chosen by you)' : ''}</option>`)}</select>` : ''}</span>` : !g.gone ? html`<button class="dbtn" title="Pick the game's .exe once; then Play starts it" onClick=${() => choose(g)}>Set up Play</button>` : ''}
        ${win && g.setup && !g.gone ? html`<button class="dbtn" onClick=${() => act(g, 'setup')}>Run setup</button>` : ''}
        ${g.readme ? html`<button class="dbtn" onClick=${() => act(g, 'readme')}>README</button>` : ''}
        ${win && g.crashfix ? html`<button class="dbtn" title="Turns the Steam overlay fix on or off for this game" onClick=${() => act(g, 'crashfix')}>crashfix.bat</button>` : ''}
        ${!g.gone ? html`<button class="dbtn" onClick=${() => act(g, 'folder')}>Open folder</button>` : ''}
        ${g.gone && !inst ? html`<button class="dbtn" title=${tr('Takes this game off My Games. Nothing on your PC is touched.')} onClick=${() => act(g, 'hide')}>${tr('Remove from list')}</button>` : ''}
        ${g.gone && !inst ? html`<button class="dbtn primary" title="Moved the game to another folder or drive? Choose where it is now." onClick=${() => act(g, 'relocate')}>Find it</button>` : ''}
        ${!g.gone || (g.launchers || []).length || g.uninstallName ? html`<button class="dbtn" title=${tr('Checks for this game, one at a time, then Ask Tulip')} onClick=${() => { setAskFor(''); setWontFor(wontFor === g.key ? '' : g.key); }}>${tr('It won\'t start')}</button>` : ''}
        <button class="dbtn" onClick=${() => { setWontFor(''); setAskQ(''); setAskFor(askFor === g.key ? '' : g.key); }}>Ask Tulip</button>
        ${u ? html`<button class="dbtn" onClick=${() => onOpenGame(u.remote || 'PC Games', u.latestFolder)}>Get the update</button>` : ''}
        ${u && pOffer ? html`<button class="dbtn primary" title=${tr('Downloads only the patch. Run its setup over the game you have installed.')} onClick=${() => onPatch && onPatch(u.remote, u.latestFolder, pOffer.patch)}>${patchOfferText(pOffer)}</button>` : ''}
        ${win && g.canFree ? (confirm === 'f:' + g.key ? html`<span class="mg-confirm">${tr('Move the {n} archive files ({size}) to the Recycle Bin? The installed game is not touched, and you can download it again any time.', { n: g.archives.count, size: formatSize(g.archives.bytes) })} <button class="dbtn danger" onClick=${() => act(g, 'free-archives')}>${tr('Yes, free it')}</button> <button class="dbtn" onClick=${() => setConfirm('')}>Keep</button></span>` : html`<button class="dbtn" title=${tr('The downloaded archives are not needed once the game is installed and works')} onClick=${() => setConfirm('f:' + g.key)}>${tr('Free {size}', { size: formatSize(g.archives.bytes) })}</button>`) : ''}
        ${win && g.saves && g.saves.found ? html`<button class="dbtn" title=${tr('Copies this game\'s save folder to Documents › ARMGDDN Save Backups')} onClick=${() => act(g, 'backup-saves')}>${tr('Back up saves')}</button>` : ''}
        ${win && g.saves && g.saves.canRestore ? (confirm === 's:' + g.key ? html`<span class="mg-confirm">${tr('Replace the current saves with the backup of {date}? The current saves are backed up first.', { date: new Date(g.saves.last).toLocaleString() })} <button class="dbtn danger" onClick=${() => act(g, 'restore-saves')}>${tr('Yes, restore')}</button> <button class="dbtn" onClick=${() => setConfirm('')}>Keep</button></span>` : html`<button class="dbtn" onClick=${() => setConfirm('s:' + g.key)}>${tr('Restore saves')}</button>`) : ''}
        ${win && g.saves && g.saves.backups ? html`<button class="dbtn" onClick=${() => act(g, 'open-backups')}>${tr('Save backups')}</button>` : ''}
        ${win && g.uninstallName ? (confirm === 'u:' + g.key ? html`<span class="mg-confirm">${tr('Uninstall {name}? Its own uninstaller opens and asks once more.', { name: g.uninstallName })} <button class="dbtn danger" onClick=${() => { setConfirm(''); act(g, 'uninstall'); }}>Yes, uninstall</button> <button class="dbtn" onClick=${() => setConfirm('')}>Keep</button></span>` : html`<button class="dbtn" title=${'Runs the uninstaller of ' + g.uninstallName} onClick=${() => setConfirm('u:' + g.key)}>Uninstall</button>`) : ''}
        ${!g.gone ? (confirm === g.key ? html`<span class="mg-confirm">Move the files to the Recycle Bin? <button class="dbtn danger" onClick=${() => act(g, 'remove')}>Yes, remove</button> <button class="dbtn" onClick=${() => setConfirm('')}>Keep</button></span>` : html`<button class="dbtn" onClick=${() => setConfirm(g.key)}>Remove files</button>`) : ''}
      </div>${wontFor === g.key ? html`<${WontStartBox} g=${g} platform=${st.platform} onChoose=${choose} onAsk=${(question) => { setWontFor(''); setAskQ(question); setAskFor(g.key); }} onClose=${() => setWontFor('')} />` : ''}
      ${askFor === g.key ? html`<${AskTulipBox} key=${'ask:' + askQ} game=${cleanTitle(g.name)} question=${askQ} onClose=${() => setAskFor('')} />` : ''}</div>`; })}</div>
  </div>`;
}

// "Check my games for updates": compares the finished downloads in the history with the newest version in the library.
function GameUpdatesRow({ onOpenGame }) {
  const [st, setSt] = useState({ busy: false, text: '', list: [] });
  const run = async () => {
    setSt({ busy: true, text: 'Checking...', list: [] });
    try {
      const res = await api.checkGameUpdates();
      if (!res || !res.ok) return setSt({ busy: false, text: (res && res.error) || 'Could not check for updates.', list: [] });
      if (!res.checked) return setSt({ busy: false, text: 'There are no finished downloads in your history to check.', list: [] });
      if (!res.updates.length) return setSt({ busy: false, text: tr(res.checked === 1 ? 'Checked {n} game: it is on the newest version in the library.' : 'Checked {n} games: all are on the newest version in the library.', { n: res.checked }), list: [] });
      setSt({ busy: false, text: `${res.updates.length} game${res.updates.length === 1 ? ' has' : 's have'} a newer version in the library. Click one to open it in the library.`, list: res.updates });
    } catch (e) { setSt({ busy: false, text: 'Could not check for updates.', list: [] }); }
  };
  return html`<div><div class="srow"><span class="slabel">Game updates <span class="sval">${st.text || 'See which of your downloaded games have a newer version.'}</span></span><button class="dbtn" disabled=${st.busy} onClick=${run}>Check my games</button></div>
    ${st.list.length ? html`<ul class="gu">${st.list.map((u, i) => html`<li key=${i}><a class="glink" href="#" title="Open it in the library" onClick=${(e) => { e.preventDefault(); if (onOpenGame) onOpenGame(u.remote || 'PC Games', u.latestFolder); }}>${u.latestFolder}</a> <span class="sval">${tr('(you have {current}, newest is {latest})', { current: u.current, latest: u.latest })}</span></li>`)}</ul>` : ''}</div>`;
}

// "New to .7z files?": the short help video, played from the app's own files. It starts playing as soon as Watch the video is clicked,
// centred in the row (George, Nov 24 2026).
function Help7zRow() {
  const [src, setSrc] = useState('');
  const [open, setOpen] = useState(false);
  const show = async () => { setOpen(!open); if (!open && !src) { try { setSrc(await api.getHelp7zVideoSrc()); } catch (e) { } } };
  return html`<div><div class="srow"><span class="slabel">New to .7z files? <span class="sval">A short video on opening multi-part archives after a download.</span></span><button class="dbtn" onClick=${show}>${open ? 'Hide the video' : 'Watch the video'}</button></div>
    ${open && src ? html`<video class="help7z" controls autoplay src=${src} ref=${(v) => { if (v && v.paused && !v.dataset.started) { v.dataset.started = '1'; v.play().catch(() => { }); } }}></video>` : ''}</div>`;
}

// What's New: the changes in the running version, shown once after an update and on request.
function WhatsNewBox({ entry: raw, onClose }) {
  if (!raw) return '';
  const entry = localWhatsNew(raw);
  const items = Array.isArray(entry.highlights) ? entry.highlights : [];
  return html`<div class="notice soft whatsnew"><strong>${entry.title ? tr("What's New:") + ' ' + entry.title : tr("What's New")}</strong><ul>${items.map((h, i) => html`<li key=${i}>${String(h)}</li>`)}</ul><button class="dbtn" onClick=${onClose}>Got it</button></div>`;
}
function WhatsNewButton() {
  const [entry, setEntry] = useState(undefined);
  const show = async () => { try { setEntry((await api.getWhatsNew()) || null); } catch (e) { setEntry(null); } };
  return html`<div><div class="srow"><span class="slabel">What's New <span class="sval">The changes in this version.</span></span><button class="dbtn" onClick=${show}>Show what's new</button></div>
    ${entry === null ? html`<div class="note">There is nothing to show for this version.</div>` : entry ? html`<${WhatsNewBox} entry=${entry} onClose=${() => setEntry(undefined)} />` : ''}</div>`;
}

// Text size and full screen (main/viewSize.js). The View menu and F11 change the same two, so they are read from there.
const TEXT_SIZES = [80, 90, 100, 110, 125, 150, 175];
function useViewSize() {
  const [v, setV] = useState({ textSize: 100, fullScreen: false });
  useEffect(() => {
    let live = true; const put = (r) => { if (live && r && r.textSize) setV(r); };
    try { api.viewSize().then(put).catch(() => { }); } catch (e) { }
    const off = api.onViewSize ? api.onViewSize(put) : null;
    return () => { live = false; if (typeof off === 'function') off(); };
  }, []);
  return [v, (patch) => { setV({ ...v, ...patch }); api.setViewSize(patch).catch(() => { }); }];
}
function ViewSizeRows() {
  const [v, set] = useViewSize();
  return html`<label class="srow"><span class="slabel">${tr('Text size')} <span class="sval">${tr('Makes everything in the App bigger or smaller.')}</span></span><select aria-label=${tr('Text size')} value=${v.textSize} onChange=${(e) => set({ textSize: Number(e.target.value) })}>${TEXT_SIZES.map((n) => html`<option value=${n}>${n}%</option>`)}</select></label>
    <label class="srow"><input type="checkbox" checked=${!!v.fullScreen} onChange=${(e) => set({ fullScreen: e.target.checked })} /> <span class="slabel">${tr('Full screen (F11)')}</span></label>`;
}
function FullScreenButton({ plain }) {   // plain: in a look's bar, which styles its own buttons
  const [v, set] = useViewSize();
  return html`<button class=${plain ? 'lookfull' : 'dbtn'} title=${tr('Full screen (F11)')} aria-pressed=${v.fullScreen ? 'true' : 'false'} onClick=${() => set({ fullScreen: !v.fullScreen })}>\u26F6 ${v.fullScreen ? tr('Leave full screen') : tr('Full screen')}</button>`;
}
// A private message from Tulip when a download finishes or fails (main/tellMe.js). Turning it on sends a test, because she can only write to
// members who have started her.
function TelegramRow({ s, save }) {
  const [note, setNote] = useState('');
  const [help, setHelp] = useState(false);
  const test = async () => {
    setHelp(false); setNote(tr('Sending a test message...'));
    let r = null; try { r = await api.tellMeTest(); } catch (e) { }
    if (r && r.ok) { setNote(tr('Test message sent. Look in Telegram.')); return; }
    setHelp(!!(r && r.start)); setNote(r && r.start ? tr("Tulip can't write to you yet. Open her in Telegram, press Start, then try again.") : tr('The test message could not be sent. Try again later.'));
  };
  return html`<label class="srow"><input type="checkbox" checked=${!!s.telegramWhenDone} onChange=${async (e) => { const on = e.target.checked; setNote(''); setHelp(false); await save({ telegramWhenDone: on }); if (on) test(); }} /> <span class="slabel">${tr('Message me on Telegram when a download finishes or fails')} <span class="sval">${tr('A private message from Miss Tulip.')}</span></span></label>
    ${note ? html`<div class="srow schedfields" role="status"><span class="slabel">${note}</span>${help ? html`<button class="dbtn" onClick=${() => api.openExternal('https://t.me/MissTulipBot')}>${tr('Open Tulip')}</button><button class="dbtn" onClick=${test}>${tr('Try again')}</button>` : ''}</div>` : ''}`;
}

function SettingsView({ say, onPrefs, onOpenGame, ownerToggle }) {
  const [s, setS] = useState(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  useEffect(() => { api.getSettings().then((r) => setS(r && typeof r === 'object' ? r : {})).catch(() => setS({})); }, []);
  if (!s) return html`<div class="loading">Loading settings...</div>`;
  const save = async (patch) => { if ('errorReporting' in patch) patch = { ...patch, errorReportingAsked: true };   // changing it is an answer
    const next = { ...s, ...patch }; setS(next); if ('lightGraphics' in patch && window.setLiteGraphics) window.setLiteGraphics(patch.lightGraphics); if ('useController' in patch) window.dispatchEvent(new CustomEvent('native-controller', { detail: patch.useController })); try { await api.saveSettings(patch); } catch (e) { say('Could not save'); } };
  const pickFolder = async (key) => { const r = await api.browseFolder(); if (r) save({ [key]: r }); };
  const folderRow = (key, label) => html`<div class="srow"><span class="slabel">${label}</span><span class="sval">${s[key] || 'Not set'}</span><button class="dbtn" onClick=${() => pickFolder(key)}>Change</button></div>`;
  const gameFolderRow = (key, label) => html`<div class="srow" title="New downloads of these games go here. Empty: the download folder. With an Extract folder chosen, games are still unpacked there."><span class="slabel">${label}</span><span class="sval">${s[key] || 'Same as the download folder'}</span><button class="dbtn" onClick=${() => pickFolder(key)}>Change</button>${s[key] ? html`<button class="dbtn" onClick=${() => save({ [key]: '' })}>Reset</button>` : ''}</div>`;
  const settingRow = (k) => { const [kind, key, label, min, max] = SETTING_ROWS.find((r) => r[1] === k); return kind === 'select'
      ? html`<label class="srow"><span class="slabel">${label}</span><select value=${Number(s[key]) || 0} onChange=${(e) => save({ [key]: Number(e.target.value) })}>${min.map(([v, t]) => html`<option value=${v}>${t}</option>`)}</select></label>`
      : kind === 'check'
      ? html`<label class="srow"><input type="checkbox" checked=${!!s[key]} onChange=${(e) => save({ [key]: e.target.checked })} /> <span class="slabel">${label}</span></label>`
      : html`<label class="srow"><span class="slabel">${label}</span><${NumField} min=${min} max=${max} value=${Number(s[key]) || 0} onCommit=${(n) => save({ [key]: n })} /></label>`; };
  return html`<main class="settings">
    <h2>Settings</h2>
    <section class="sgroup"><h3>Language</h3>
    <label class="srow"><span class="slabel">Language of the app</span><select value=${s.language || 'auto'} onChange=${async (e) => { await save({ language: e.target.value }); location.reload(); }}>${LANGUAGES.map(([v, name]) => html`<option value=${v}>${name}</option>`)}</select></label>
    </section>
    <section class="sgroup"><h3>Updates</h3>
    <${UpdateRow} say=${say} />
    <${WhatsNewButton} />
    ${settingRow('autoUpdate')}
    ${settingRow('installUpdatesOnQuit')}
    </section>
    <section class="sgroup"><h3>Folders</h3>
    ${folderRow('downloadPath', 'Download folder')}
    ${gameFolderRow('pcFolder', 'PC games folder')}
    ${gameFolderRow('pcvrFolder', 'PCVR games folder')}
    ${folderRow('comicsFolder', 'Comics folder')}
    ${folderRow('musicFolder', 'Music folder')}
    <div class="srow" title="Where games are unpacked when Extract .7z files automatically is on. Empty: next to the download."><span class="slabel">Extract folder</span><span class="sval">${s.extractFolder || 'Same as the download folder'}</span><button class="dbtn" onClick=${() => pickFolder('extractFolder')}>Change</button>${s.extractFolder ? html`<button class="dbtn" onClick=${() => save({ extractFolder: '' })}>Reset</button>` : ''}</div>
    </section>
    <section class="sgroup"><h3>Downloads</h3>
    ${settingRow('maxConcurrentDownloads')}
    ${settingRow('connectionsPerFile')}
    <${SpeedLimitRow} s=${s} save=${save} />
    <${WhilePlayingRow} s=${s} save=${save} platform=${api.platform} />
    ${settingRow('keepAwake')}
    ${settingRow('autoHashCheck')}
    ${settingRow('autoExtract7z')}
    ${api.platform === 'win32' ? html`<label class="srow"><input type="checkbox" checked=${!!s.openSetupAfterExtract} onChange=${(e) => save({ openSetupAfterExtract: e.target.checked })} /> <span class="slabel">Open the setup when extraction finishes <span class="sval">When a game finishes extracting, the App opens its installer so you can click through it. Nothing installs on its own.</span></span></label>` : ''}
    <${Help7zRow} />
    <${ScheduleRow} s=${s} save=${save} />
    <${ProxyRow} s=${s} onSaved=${(n) => setS(n)} />
    </section>
    <section class="sgroup"><h3>Your games</h3>
    <${GameUpdatesRow} onOpenGame=${onOpenGame} />
    ${settingRow('gameUpdateReminders')}
    ${s.gameUpdateMuted && Object.keys(s.gameUpdateMuted).length ? html`<div class="srow"><span class="slabel">${tr('Games you asked not to be reminded about')} <span class="sval">${Object.keys(s.gameUpdateMuted).length}</span></span><button class="dbtn" onClick=${() => save({ gameUpdateMuted: {} })}>${tr('Remind me about them again')}</button></div>` : ''}
    </section>
    <section class="sgroup"><h3>The app and its window</h3>
    ${ownerToggle ? html`<label class="srow"><input type="checkbox" checked=${!ownerToggle.off} onChange=${(e) => ownerToggle.set(!e.target.checked)} /> <span class="slabel">Owner view: show the Admin tab and the status dock (turn off to see the app as a regular member)</span></label>` : ''}
    <${ViewSizeRows} />
    ${settingRow('showNotifications')}
    <${TelegramRow} s=${s} save=${save} />
    <div class="srow"><span class="slabel">Sound when a download finishes</span><select aria-label="Sound when a download finishes" value=${s.finishSound || 'off'} onChange=${(e) => { save({ finishSound: e.target.value }); playFinishSound(e.target.value); }}>${FINISH_SOUNDS.map(([v, t]) => html`<option value=${v}>${t}</option>`)}</select>${s.finishSound && s.finishSound !== 'off' ? html` <button class="dbtn" onClick=${() => playFinishSound(s.finishSound)}>Play</button>` : ''}</div>
    ${settingRow('minimizeToTrayOnMinimize')}
    ${settingRow('minimizeToTrayOnClose')}
    ${settingRow('useController')}
    ${settingRow('lightGraphics')}
    ${settingRow('startWithOsStartup')}
    ${settingRow('startWithOsMinimized')}
    <div class="srow"><span class="slabel">Login animation (lightning and thunder, loud)</span><button class="dbtn" onClick=${() => mountLoginLightning()}>Replay</button></div>
    <label class="srow"><input type="checkbox" checked=${localStorage.getItem('native.lightningOff') !== '1'} onChange=${(e) => { try { localStorage.setItem('native.lightningOff', e.target.checked ? '0' : '1'); } catch (er) { } }} /> <span class="slabel">Play the login animation on a first sign-in</span></label>
    </section>
    <section class="sgroup"><h3>Import</h3>
    <div class="srow"><span class="slabel">Import the settings of an earlier ARMGDDN App install (folders, speed, toggles)</span><button class="dbtn" onClick=${async () => { const r = await api.importSettings(); if (r && r.same) say('These already are the settings of your earlier ARMGDDN App install'); else if (r && r.imported) { say('Imported ' + r.imported + ' settings'); const g = await api.getSettings(); if (g) setS(g); } else say('No settings from an earlier ARMGDDN App install were found'); }}>Import</button></div>
    <div class="srow"><span class="slabel">Import my website preferences (My List, theme, hidden sections, recent searches)</span><button class="dbtn" onClick=${() => setPrefsOpen(true)}>Import</button></div>
    ${prefsOpen ? html`<${PrefsImport} onClose=${() => setPrefsOpen(false)} onApply=${onPrefs} say=${say} />` : ''}
    </section>
    <section class="sgroup"><h3>Help and reports</h3>
    ${settingRow('errorReporting')}
    <${SupportTools} say=${say} onApplyConnections=${(v) => save({ connectionsPerFile: v })} />
    </section>
  </main>`;
}

// Fireworks for the #1 game finale, ported from the website: rockets climb, burst into coloured particles and sparkles.
function startFireworks(container) {
  const colors = ['#ffd700', '#ff6b6b', '#4ecdc4', '#45b7d1', '#ff8c00', '#e056fd', '#00ff88', '#ff3366', '#7c4dff', '#00e5ff'];
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const burst = (x, y, primary) => {
    const count = 12 + Math.floor(Math.random() * 8); const useSecond = Math.random() > 0.6; const second = colors[Math.floor(Math.random() * colors.length)];
    for (let i = 0; i < count; i++) {
      const p = document.createElement('div'); const sparkle = Math.random() > 0.6; const trail = !sparkle && Math.random() > 0.7;
      p.className = 'firework-particle' + (sparkle ? ' sparkle' : '') + (trail ? ' trail' : '');
      p.style.left = x + '%'; p.style.top = y + '%';
      const color = useSecond && Math.random() > 0.5 ? second : primary; p.style.backgroundColor = color; p.style.color = color;
      const angle = (Math.PI * 2 / count) * i + (Math.random() - 0.5) * 0.8; const dist = 30 + Math.random() * 50; const dur = 0.6 + Math.random() * 0.6;
      p.style.setProperty('--burst-x', Math.cos(angle) * dist + 'px'); p.style.setProperty('--burst-y', Math.sin(angle) * dist + 'px'); p.style.setProperty('--burst-duration', dur + 's');
      container.appendChild(p); later(() => p.remove(), dur * 1000 + 100);
    }
    for (let i = 0; i < 6; i++) later(() => {
      const sp = document.createElement('div'); sp.className = 'firework-particle sparkle'; sp.style.left = x + '%'; sp.style.top = y + '%'; sp.style.backgroundColor = '#fff'; sp.style.color = '#fff';
      const a = Math.random() * Math.PI * 2; const d = 10 + Math.random() * 20; sp.style.setProperty('--burst-x', Math.cos(a) * d + 'px'); sp.style.setProperty('--burst-y', Math.sin(a) * d + 'px'); sp.style.setProperty('--burst-duration', '0.4s');
      container.appendChild(sp); later(() => sp.remove(), 500);
    }, i * 50);
  };
  const rocket = () => {
    const fw = document.createElement('div'); fw.className = 'firework';
    const x = 10 + Math.random() * 80, y = 80 + Math.random() * 20, color = colors[Math.floor(Math.random() * colors.length)];
    fw.style.left = x + '%'; fw.style.top = y + '%'; fw.style.backgroundColor = color; fw.style.color = color;
    const travel = -(60 + Math.random() * 80), dur = 0.5 + Math.random() * 0.3;
    fw.style.setProperty('--fw-travel', travel + 'px'); fw.style.setProperty('--fw-duration', dur + 's');
    container.appendChild(fw);
    later(() => { burst(x, y + travel / 2, color); fw.remove(); }, dur * 1000 * 0.85);
  };
  for (let i = 0; i < 3; i++) later(rocket, i * 150);
  const every = setInterval(() => { const n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) later(rocket, i * 120); }, 350);
  return () => { clearInterval(every); timers.forEach(clearTimeout); timers.clear(); try { container.innerHTML = ''; } catch (e) { } };
}

// The website's ticker: one set of five titles at a time (PC then PCVR, 7 days then 30 days) slides across once, then the next set comes in.
function TrendingStrip({ windows, onOpen }) {
  const sets = useMemo(() => {
    const list = trendingSets(windows);
    // After the last set comes the #1 game of the last 30 days (7 if there is no 30 day list), for ten seconds with fireworks, then it starts over.
    const win = (windows && Array.isArray(windows.month) && windows.month.length) ? 'month' : 'week';
    let top = null, best = 0;
    for (const e of (windows && Array.isArray(windows[win]) ? windows[win] : [])) { const c = (Number(e.pc) || 0) + (Number(e.pcvr) || 0); if (c > best) { best = c; top = e; } }
    if (top && list.length) list.push({ win, platform: 'goat', goat: true, label: win === 'week' ? '#1 GAME \u00B7 LAST 7 DAYS' : '#1 GAME \u00B7 LAST 30 DAYS', items: [{ ...top, count: best }] });
    return list;
  }, [windows]);
  const fwBox = useRef(null);
  useEffect(() => { window.__tickerGoat = () => { setIdx(sets.length - 1); setCycle((n) => n + 1); return sets.map((x) => x.label + (x.goat ? '*' : '')).join(' | '); }; return () => { delete window.__tickerGoat; }; }, [sets.length]);   // lets a screenshot script jump to the finale
  const [idx, setIdx] = useState(0);
  const [cycle, setCycle] = useState(0);
  const view = useRef(null); const track = useRef(null); const anim = useRef(null);
  const cur = sets.length ? sets[idx % sets.length] : null;
  useEffect(() => {
    const v = view.current, t = track.current;
    if (!cur || !v || !t || typeof t.animate !== 'function') return;
    if (cur.goat) {
      let stop = null;
      if (document.documentElement.dataset.anim !== '0' && fwBox.current) stop = startFireworks(fwBox.current);
      const id = setTimeout(() => { setIdx((n) => (sets.length ? (n + 1) % sets.length : 0)); setCycle((n) => n + 1); }, 10000);
      return () => { clearTimeout(id); if (stop) stop(); };
    }
    if (document.documentElement.dataset.anim === '0') { t.style.transform = 'translateX(12px)'; const id = setTimeout(() => { setIdx((n) => (sets.length ? (n + 1) % sets.length : 0)); setCycle((n) => n + 1); }, 9000); return () => clearTimeout(id); }
    const pad = 24, w = t.scrollWidth, vw = v.clientWidth;
    const start = -(w + pad), end = vw + pad;
    const a = t.animate([{ transform: 'translateX(' + start + 'px)' }, { transform: 'translateX(' + end + 'px)' }], { duration: Math.max(4, (end - start) / 115) * 1000, easing: 'linear', fill: 'forwards' });
    anim.current = a;
    a.onfinish = () => { setIdx((n) => (sets.length ? (n + 1) % sets.length : 0)); setCycle((n) => n + 1); };
    return () => { try { a.cancel(); } catch (e) { } };
  }, [idx, cycle, sets.length]);
  if (!cur) return html`<div class="empty">Nothing is trending yet.</div>`;
  return html`<${Fragment}><div class="tbar"><span class=${'tbadge ' + (cur.goat ? 'goat' : cur.win)} title="Which set is showing">${cur.label}</span></div>
  <div class=${'ticker' + (cur.goat ? ' goatmode' : '')} ref=${view} onMouseEnter=${() => { try { anim.current && anim.current.pause(); } catch (e) { } }} onMouseLeave=${() => { try { anim.current && anim.current.play(); } catch (e) { } }}>
    <div class="ticker-track" ref=${track} key=${idx + '-' + cycle}>${cur.items.map((e) => html`<div class="tpill" key=${e.norm + e.platform} tabIndex="0" role="button" onKeyDown=${kbdClick(() => onOpen(e))} onClick=${() => onOpen(e)}>
      <div class="tcover">${e.coverUrl ? html`<img src=${coverSrc(e.coverUrl)} alt="" />` : html`<div class="nocover small">Non-Steam Game</div>`}</div>
      <div class="ttext"><div class="ttitle">${cleanTitle(e.title)}</div>
        <div class="tmeta"><span>\u{1F525} ${tr('{n} downloads', { n: Number(e.count).toLocaleString() })}</span>${e.sizeBytes ? html`<span>${formatSize(e.sizeBytes)}</span>` : ''}${e.lastDownloadTs ? html`<span>${shortDate(e.lastDownloadTs)}</span>` : ''}</div></div>
    </div>`)}</div>
    ${cur.goat ? html`<div class="fireworks" ref=${fwBox}></div>` : ''}
  </div></${Fragment}>`;
}

// Home: the three strips the website's landing page has.
function Strip({ id, title, sub, right, children }) {
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem('native.strip.' + id) === '1'; } catch (e) { return false; } });
  const toggle = () => { const v = !hidden; setHidden(v); try { localStorage.setItem('native.strip.' + id, v ? '1' : '0'); } catch (e) { } };
  return html`<section class="strip"><div class="strip-head"><span class="strip-title">${title}</span>${sub ? html`<span class="strip-sub">${sub}</span>` : ''}<span class="strip-right">${right || ''}<button class="dbtn" onClick=${toggle}>${hidden ? 'Show' : 'Hide'}</button></span></div>${hidden ? '' : children}</section>`;
}
// Game Radar: three cards at a time, each swapping to a new pick every so often, from what you opened, saved and downloaded and what is trending.
const RADAR_INTERVALS = [11000, 16500, 13800];
const lsGet = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
function RadarCard({ item, fade, inList, onOpen, onSave, onDismiss }) {
  const cover = item.coverArt && item.coverArt.cover && item.coverArt.cover.url;
  const meta = [item.downloadCount > 0 ? '\u{1F525} ' + item.downloadCount.toLocaleString('en-US') + ' (30d)' : '', item.remote, item.releaseDate ? shortDate(item.releaseDate) : ''].filter(Boolean);
  const has = (b) => (item.badges || []).includes(b);
  return html`<div class=${'rcard' + (fade ? ' fade' : '')}>
    <div class="rcover">${cover ? html`<${Fragment}><img class="rbg" src=${coverSrc(cover)} alt="" aria-hidden="true" /><img class="rfg" src=${coverSrc(cover)} alt="" /></${Fragment}>` : html`<div class="nocover">Non-Steam Game</div>`}</div>
    <div class="rcopy">
      <div class="rtitle">${cleanTitle(radarTitle(item)) || 'Untitled'}</div>
      <div class="rwhy"><span class="rwhy-label">Why this is here</span><span>${item.why || item.reason}</span></div>
      <div class="rbadges">${has('saved') ? html`<span class="rbadge saved">Saved</span>` : ''}${has('history') ? html`<span class="rbadge history">Recent</span>` : ''}${has('trending') ? html`<span class="rbadge trending">Trending</span>` : ''}</div>
      <div class="rreason">${item.reason}</div>
      <div class="rmeta">${meta.length ? meta.map((m) => html`<span>${m}</span>`) : html`<span>Ready to browse</span>`}</div>
      <div class="ractions"><button class="primary" onClick=${() => onOpen(item)}>Open</button>${inList ? '' : html`<button class="dbtn" onClick=${() => onSave(item)}>Save</button>`}<button class="dbtn" onClick=${() => onDismiss(item)}>Not interested</button></div>
    </div>
  </div>`;
}
function RadarStrip({ trend, progress, myList, history, onOpen, onSave, onResume }) {
  const [dismissed, setDismissed] = useState(() => lsGet('native.radarDismissed', []));
  const [seen, setSeen] = useState(() => new Set());
  const [offset, setOffset] = useState(0);
  const [seed, setSeed] = useState(() => Math.random());
  const [slots, setSlots] = useState([]);
  const [fades, setFades] = useState([false, false, false]);
  const deck = useRef({ list: [], idx: 0 });
  const noise = useMemo(() => { const cache = new Map(); return (k, w) => { const id = k + '|' + w; if (!cache.has(id)) { let h = 0; const str = seed + id; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; cache.set(id, ((h >>> 0) % 10007) / 10007); } return cache.get(id); }; }, [seed]);
  const picks = useMemo(() => (trend ? radarPicks({ trending: trend, history, myList, related: progress && progress.relatedCandidates, downloads: progress && progress.downloads, dismissed, seen, offset, noise }) : []), [trend, progress, myList, history, dismissed, seen, offset, noise]);
  useEffect(() => {
    const list = picks.slice();
    for (let i = list.length - 1; i > RADAR_CARDS; i--) { const j = RADAR_CARDS + Math.floor(Math.random() * (i - RADAR_CARDS + 1)); [list[i], list[j]] = [list[j], list[i]]; }   // the rest of the deck, shuffled
    deck.current = { list, idx: RADAR_CARDS };
    setSlots(list.slice(0, RADAR_CARDS));
  }, [picks]);
  const next = () => { const d = deck.current; if (d.list.length <= RADAR_CARDS) return null; if (d.idx >= d.list.length) { for (let i = d.list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d.list[i], d.list[j]] = [d.list[j], d.list[i]]; } d.idx = 0; } return d.list[d.idx++]; };
  useEffect(() => {
    const timers = RADAR_INTERVALS.slice(0, slots.length).map((ms, slot) => setInterval(() => {
      const item = next(); if (!item) return;
      setFades((f) => f.map((v, i) => (i === slot ? true : v)));
      setTimeout(() => { setSlots((s) => s.map((x, i) => (i === slot ? item : x))); setFades((f) => f.map((v, i) => (i === slot ? false : v))); }, 450);
    }, ms));
    return () => timers.forEach(clearInterval);
  }, [slots.length > 0, picks]);
  const dismiss = (it) => { const k = radarKey(it.remote, it.path, it.name || it.title); const nextList = [...new Set([...dismissed, k])].slice(-80); setDismissed(nextList); lsSet('native.radarDismissed', nextList); };
  const refresh = () => { const n = new Set(seen); for (const c of slots) n.add(radarKey(c.remote, c.path, c.name || c.title)); setSeen(n); setOffset(offset + RADAR_CARDS); setSeed(Math.random()); };
  const reset = () => { setDismissed([]); lsSet('native.radarDismissed', []); setSeen(new Set()); setOffset(0); setSeed(Math.random()); };
  const inList = (it) => (myList || []).some((m) => radarGroup(m.remote) === it.remote && radarPath(m.path) === radarPath(it.path));
  return html`<${Fragment}>
    <div class="radar-actions"><button class="dbtn" onClick=${refresh}>Refresh</button><button class="dbtn" onClick=${reset}>Show dismissed cards again</button>${history && history[0] ? html`<button class="dbtn" onClick=${onResume}>Resume last visit</button>` : ''}</div>
    ${!slots.length ? html`<div class="empty">No new cards left yet. Use “Show dismissed cards again” to reset the stack.</div>` : html`<div class="rslots">${slots.map((it, i) => html`<${RadarCard} key=${i} item=${it} fade=${fades[i]} inList=${inList(it)} onOpen=${onOpen} onSave=${onSave} onDismiss=${dismiss} />`)}</div>`}
  </${Fragment}>`;
}

// Harbor (staff-only test redesign): the Home of the mockup. A hero for the most downloaded title, the ranked chart with pictures, the newest builds,
// and what is downloading now. The Game Radar and Hidden Gems strips stay below.
const harborDate = (v) => { const d = new Date(v); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
// Every PC and PCVR title, newest first, for a look's Home.
async function allGames() {
  const out = []; let ok = false;
  for (const g of ['PC Games', 'PCVR Games']) {
    const top = await api.browse(g, ''); if (!top.ok) continue;
    ok = true;
    let files = (top.data && top.data.files) || []; let folder = '';
    const into = autoEnter(g, files);
    if (into) { const inner = await api.browse(g, into); if (inner.ok) { files = visibleItems(g, into, (inner.data && inner.data.files) || []); folder = into; } }
    for (const f of files) if (f && f.isDir && !isPatchFolder(f.name) && !stubNotice(g, folder, f)) out.push({ ...f, _remote: g, _folder: folder });
  }
  if (!ok) throw new Error('The list did not load. Try again in a minute.');
  return out.sort((a, b) => String(b.modTime || '').localeCompare(String(a.modTime || '')));
}
async function harborNewest() {
  const out = [];
  for (const g of ['PCVR Games', 'PC Games']) {
    const top = await api.browse(g, ''); if (!top.ok) continue;
    let files = (top.data && top.data.files) || []; let folder = '';
    const into = autoEnter(g, files);
    if (into) { const inner = await api.browse(g, into); if (inner.ok) { files = visibleItems(g, into, (inner.data && inner.data.files) || []); folder = into; } }
    for (const f of files) if (f && f.isDir && f.modTime && f.coverArt && f.coverArt.cover && f.coverArt.cover.url) out.push({ ...f, _remote: g, _folder: folder });
  }
  return out.sort((a, b) => String(b.modTime).localeCompare(String(a.modTime))).slice(0, 12);
}
function HarborLead({ windows, downloads, onOpen, fresh, actions }) {
  const win = windows && Array.isArray(windows.month) && windows.month.length ? 'month' : 'week';
  const rows = useMemo(() => rankTrending(windows && windows[win], { limit: 9 }), [windows]);   // the window's own counts only; "total" is all time
  // A trending entry can come without art (mods and non-Steam titles); the library listing often has it, so it is read from there as needed.
  const extra = useListingCovers(rows.filter((e) => !e.coverUrl).map((e) => { const it = homeItem(e); return it ? { key: e.path, group: it._remote, folder: it._folder, name: it.name } : null; }).filter(Boolean));
  const coverOf = (e) => e.coverUrl || extra[e.path] || '';
  const active = (downloads || []).filter(isActiveDownload);
  const top = rows[0];
  const days = win === 'month' ? '30' : '7';
  const topItem = top ? homeItem(top) : null;
  const topFresh = top && fresh ? fresh.find((f) => f.name === (topItem && topItem.name)) : null;
  const left = bytesLeft(active);
  // A short firework celebration over the No. 1 title, once per visit to Home; off when animations are off or the system asks for less motion.
  const fw = useRef(null);
  const topPath = top && top.path;
  useEffect(() => {
    if (!topPath || !fw.current || document.documentElement.dataset.anim === '0') return;
    try { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) { }
    const stop = startFireworks(fw.current); const id = setTimeout(stop, 6000);
    return () => { clearTimeout(id); stop(); };
  }, [topPath]);
  return html`<div class="hb-home">
    ${top ? html`<section class="hb-hero">
      ${coverOf(top) ? html`<img class="hb-herobg" src=${coverSrc(coverOf(top))} alt="" aria-hidden="true" />` : ''}
      <div class="fireworks hb-fw" ref=${fw}></div>
      <div class="hb-heroin">
        ${coverOf(top) ? html`<img class="hb-heroart" src=${coverSrc(coverOf(top))} alt=${cleanTitle(top.title)} tabIndex="0" role="button" onKeyDown=${kbdClick(() => onOpen(top))} onClick=${() => onOpen(top)} />` : ''}
        <div class="hb-herotext">
          <span class="hb-kick">${tr('No. 1 in the last {days} days', { days })} · ${tr('{n} downloads', { n: top.count.toLocaleString() })}</span>
          <h2>${cleanTitle(top.title)}</h2>
          <div class="hb-facts">
            ${top.sizeBytes ? html`<div><span>Size</span><b>${formatSize(top.sizeBytes)}</b></div>` : ''}
            <div><span>Platform</span><b>${(Number(top.pcvr) || 0) > (Number(top.pc) || 0) ? 'VR' : 'PC'}</b></div>
            ${buildNumber(top.path) ? html`<div><span>Build</span><b>${buildNumber(top.path)}</b></div>` : ''}
            ${topFresh && harborDate(topFresh.modTime) ? html`<div><span>Updated</span><b>${harborDate(topFresh.modTime)}</b></div>` : ''}
          </div>
          <div class="hb-actions">
            ${topItem && actions ? html`<button class="hb-go" onClick=${() => actions.download(topItem)}>Download${top.sizeBytes ? ' ' + formatSize(top.sizeBytes) : ''}</button><button class="hb-ghost" onClick=${() => actions.details(topItem)}>Details</button><button class="hb-text" onClick=${() => actions.toggle(topItem)}>${actions.inList(topItem) ? 'In My List' : 'Add to My List'}</button>` : ''}
          </div>
        </div>
      </div>
    </section>` : ''}
    ${rows.length ? html`<section class="hb-sec"><div class="hb-sechead"><h3>Most downloaded</h3><span>${tr('Last {days} days, all members', { days })}</span></div>
      <div class="hb-chart3">${rows.map((e, i) => html`<button class="hb-crow" key=${e.path} onClick=${() => onOpen(e)}>
        <span class="hb-rank">${i + 1}</span>
        ${coverOf(e) ? html`<img src=${coverSrc(coverOf(e))} alt="" />` : html`<span class="hb-noimg">${(cleanTitle(e.title)[0] || '?').toUpperCase()}</span>`}
        <span class="hb-cinfo"><b>${cleanTitle(e.title)}</b><span>${tr('{n} downloads', { n: e.count.toLocaleString() })}${e.sizeBytes ? ' · ' + formatSize(e.sizeBytes) : ''}</span><i>${(Number(e.pcvr) || 0) > (Number(e.pc) || 0) ? 'VR' : 'PC'}</i></span>
      </button>`)}</div></section>` : ''}
    ${fresh && fresh.length ? html`<section class="hb-sec"><div class="hb-sechead"><h3>Fresh builds</h3><span>Newest updates first</span></div>
      <div class="hb-fresh">${fresh.map((f) => html`<button class="hb-fcard" key=${f._remote + f.name} onClick=${() => onOpen({ remote: f._remote, path: (f._folder ? f._folder + '/' : '') + f.name })}>
        <img src=${coverSrc(f.coverArt.cover.url)} alt="" /><b>${cleanTitle(f.name)}</b><span>${[buildNumber(f.name) && 'Build ' + buildNumber(f.name), harborDate(f.modTime)].filter(Boolean).join(' · ')}</span><i>${f._remote === 'PCVR Games' ? 'VR' : 'PC'}</i>
      </button>`)}</div></section>` : ''}
    ${active.length ? html`<section class="hb-now"><div class="hb-nowhead"><b>Downloading now</b><span>${left > 0 ? formatSize(left) + ' left' : ''}</span></div>
      ${active.slice(0, 4).map((d) => { const pct = Math.max(0, Math.min(100, Number(d.progress) || 0)); return html`<div class="hb-nowitem" key=${d.id}><span class="hb-nowdot"><i style=${'width:' + pct + '%'}></i></span><span class="hb-nowtext"><b>${cleanTitle(d.name || '')}</b><span>${Math.round(pct)}%${d.totalSpeed ? ' · ' + d.totalSpeed : ''}</span></span></div>`; })}
    </section>` : ''}
  </div>`;
}

// The 3D Flick Fix strip (promo.mjs): one row in 3D Flick Fix's own colours, never two. A narrow window shows the short line.
function PromoStrip({ promo, onVisit }) {
  const t = promo.text;
  return html`<aside class="promo-strip" aria-label=${(t.label ? t.label + ' ' : '') + t.name}>
    <span class="promo-logo"><img src="3dff-logo.png" alt="" width="40" height="31" decoding="async" /></span>
    <p class="promo-text">${t.label ? html`<span class="promo-label">${t.label}</span> ` : ''}<strong class="promo-name">${t.name}</strong>${t.line ? html` <span class="promo-line promo-long">${t.line}</span><span class="promo-line promo-short">${t.shortLine}</span>` : ''}</p>
    <button class="promo-visit" title="Opens in your browser" onClick=${onVisit}>${promo.button}</button>
  </aside>`;
}

function HomeView({ myList, render, onOpenTrend, history, onRadarOpen, onRadarSave, onResume, harbor, downloads, actions, promo, onPromoVisit, recent, onRecentClear }) {
  const [fresh, setFresh] = useState(null);
  useEffect(() => { if (harbor) harborNewest().then(setFresh).catch(() => setFresh([])); }, [harbor]);
  const [trend, setTrend] = useState(null);
  const [gems, setGems] = useState(null);
  const [progress, setProgress] = useState(null);
  useEffect(() => {
    api.trending().then((r) => setTrend(r.ok && r.data && r.data.windows ? r.data.windows : {}));
    api.appProgress().then((r) => setProgress(r.ok && r.data ? r.data : {}));
    // Hidden gems arrive without art, so each one's cover comes from the same listing the library shows (one cached call per folder).
    api.gems().then(async (r) => {
      const list = r.ok && r.data && Array.isArray(r.data.items) ? r.data.items.map((g) => homeItem({ ...g, total: g.downloads })).filter(Boolean) : [];
      setGems(list);          // show them at once; the covers fill in as the listings arrive
      const folders = [...new Set(list.map((it) => it._remote + '|' + it._folder))];
      const art = new Map();
      await Promise.all(folders.map(async (k) => { const [rem, fol] = k.split('|'); const b = await api.browse(rem, fol); if (b.ok) for (const f of ((b.data && b.data.files) || [])) if (f && f.coverArt) art.set(k + '|' + f.name, f); }));
      setGems(list.map((it) => { const hit = art.get(it._remote + '|' + it._folder + '|' + it.name); return hit ? { ...it, coverArt: hit.coverArt, size: it.size || hit.size, releaseDate: hit.releaseDate } : it; }));
    });
  }, []);
  return html`<main class="home">
    ${promo ? html`<${PromoStrip} promo=${promo} onVisit=${onPromoVisit} />` : ''}
    ${harbor && trend ? html`<${HarborLead} windows=${trend} downloads=${downloads} onOpen=${onOpenTrend} fresh=${fresh} actions=${actions} />` : ''}
    ${harbor ? '' : html`<${Strip} id="trending" title="\u{1F525} Trending Downloads">
      ${trend === null ? html`<div class="loading">Loading…</div>` : html`<${TrendingStrip} windows=${trend} onOpen=${onOpenTrend} />`}
      <div class="strip-note">Download counts are from the last 7 or 30 days, not all-time totals.</div>
    </${Strip}>`}
    ${recent && recent.length ? html`<${Strip} id="recent" title=${tr('Recently viewed')} right=${html`<button class="dbtn" onClick=${onRecentClear}>${tr('Clear')}</button> `}>
      <div class="hrow">${recent.map((it) => render(it, 'v'))}</div>
    </${Strip}>` : ''}
    <${Strip} id="picks" title="Game Radar" sub="Personalized picks">
      ${trend === null || progress === null ? html`<div class="loading">Loading…</div>` : html`<${RadarStrip} trend=${trend} progress=${progress} myList=${myList} history=${history} onOpen=${onRadarOpen} onSave=${onRadarSave} onResume=${onResume} />`}
    </${Strip}>
    <${Strip} id="gems" title="Hidden Gems" sub="In the library a while, hardly downloaded. A different handful each day.">
      ${gems === null ? html`<div class="loading">Loading…</div>` : !gems.length ? html`<div class="empty">No gems today.</div>` : html`<div class="hrow">${gems.map((it) => render(it, 'g'))}</div>`}
    </${Strip}>
  </main>`;
}

// Updating happens inside the App (George, Dec 29 2026): runAppUpdate starts it from any button, UpdateCard shows it in a small card in the corner while
// the App stays usable, then says that the App restarts. No other window opens.
async function runAppUpdate(source) {
  window.dispatchEvent(new CustomEvent('app-update', { detail: { kind: 'start' } }));
  let r;
  try { r = await api.installUpdate({ silent: true, relaunchAfterInstall: true, source }); } catch (e) { r = { success: false, error: 'The update could not be started' }; }
  // Still running means the app is about to close for the install; anything else (an error, "install it yourself" on Linux/macOS) puts the app back.
  if (!r || r.success === false || r.message) window.dispatchEvent(new CustomEvent('app-update', { detail: { kind: 'stop' } }));
  return r;
}
function UpdateCard() {
  const [st, setSt] = useState(null);
  useEffect(() => {
    const onEv = (e) => { const k = e.detail && e.detail.kind; if (k === 'start') setSt({ pct: null, text: 'Getting the update ready...' }); else if (k === 'stop') setSt(null); };
    window.addEventListener('app-update', onEv);
    let off = null;
    try { if (api.onUpdate) off = api.onUpdate((m) => setSt((prev) => updateCardState(prev, m))); } catch (e) { }
    return () => { window.removeEventListener('app-update', onEv); try { if (typeof off === 'function') off(); } catch (e) { } };
  }, []);
  if (!st) return '';
  if (st.restart) return html`<div class="upcard" role="status" aria-live="polite"><p class="uptext">The ARMGDDN App will now restart</p>${st.slow ? html`<p class="upnote">It opens again by itself in about a minute.</p>` : ''}</div>`;
  return html`<div class="upcard" role="status">
    <strong>${st.version ? tr('Updating to v{v}', { v: st.version }) : tr('Updating ARMGDDN App')}</strong>
    <div class=${'upbar' + (st.pct == null ? ' busy' : '')}><i style=${st.pct == null ? '' : 'width:' + Math.round(st.pct) + '%'}></i></div>
    <p class="upnote">${st.text ? tr(st.text) : ''}${st.pct != null ? ' ' + Math.round(st.pct) + '%' : ''}${st.speed ? ' · ' + st.speed : ''}</p>
  </div>`;
}

// A download waiting to try again by itself: what happens next, in plain words (format.mjs retryStatusText). Redrawn with the list every 1.5 s.
function RetryLine({ d }) {
  const text = retryStatusText(d, Date.now());
  return text ? html`<div class="dretry" role="status">${text}</div>` : '';
}

// Shared by the classic Downloads page and Harbor's: a download's buttons (with the Mbps / MiB/s switch while it runs) and the files it is fetching at once.
function DownloadButtons({ d, mib, onFlip }) {
  return html`<div class="dbtns">${setupNote(d, api.platform) ? html`<span class="dsetup" role="status">${setupNote(d, api.platform)}</span>` : ''}${isActiveDownload(d) && onFlip && !finishingStage(d) ? html`<button class="dbtn" title="Show the speed in MiB/s instead of bits per second (for every download)" onClick=${onFlip}>${mib ? 'Show Mbps' : 'Show MiB/s'}</button>` : ''}${downloadActions(d, api.platform).map((k) => html`<button class="dbtn" title=${k === 'openSetup' ? 'Opens the game\'s installer so you can click through it' : k === 'retry' && retryButtonLabel(d) === 'Try now' ? 'Skip the wait and try again now' : undefined} onClick=${() => (k === 'openFolder' ? api.openFolder(d.id) : k === 'openSetup' ? openSetupFor(d) : api[k](d.id))}>${{ pause: 'Pause', resume: 'Resume', cancel: 'Cancel', retry: retryButtonLabel(d), openFolder: 'Open folder', openSetup: 'Open setup' }[k]}</button>`)}${String((d && d.status) || '').toLowerCase() === 'completed' ? html`<${CheckFilesButton} d=${d} />` : ''}${String((d && d.status) || '').toLowerCase() === 'completed' && api.platform === 'win32' ? html`<${UninstallButton} d=${d} />` : ''}</div>`;
}
// Check files on a finished download (DMP, Nov 25 2026): compares the downloaded files with the server's checksums again at any time,
// for files damaged or changed after the download. Only shown when the App kept the checksums for that download.
// Uninstall on a finished download (George, Nov 29 2026): only when Windows lists the game as installed; asks first, then Windows' uninstaller asks too.
function UninstallButton({ d }) {
  const [info, setInfo] = useState(null);
  const [ask, setAsk] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { let live = true; api.myGamesForDownload(d.id).then((r) => { if (live) setInfo(r && r.ok && r.uninstallName ? r : null); }).catch(() => {}); return () => { live = false; }; }, [d.id]);
  if (!info) return '';
  const go = async () => { setAsk(false); const r = await api.myGamesAction(info.key, 'uninstall'); setMsg(r && r.ok ? 'The uninstaller is open.' : (r && r.error) || 'Could not start the uninstaller.'); };
  if (ask) return html`<span class="dsetup" role="status">${tr('Uninstall {name}?', { name: info.uninstallName })}</span><button class="dbtn danger" onClick=${go}>Yes, uninstall</button><button class="dbtn" onClick=${() => setAsk(false)}>Keep</button>`;
  return html`${msg ? html`<span class="dsetup" role="status">${msg}</span>` : ''}<button class="dbtn" title=${'Runs the uninstaller of ' + info.uninstallName} onClick=${() => setAsk(true)}>Uninstall</button>`;
}

function CheckFilesButton({ d }) {
  const [info, setInfo] = useState(null);
  const [run, setRun] = useState(null);   // { pct } while a check runs
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let live = true;
    try { api.checkFilesInfo(d.id).then((i) => { if (!live) return; setInfo(i || null); if (i && i.running) setRun({ pct: 0 }); if (i && i.lastCheckText) setMsg(i.lastCheckText); }).catch(() => { }); } catch (e) { }
    return () => { live = false; };
  }, [d.id]);
  useEffect(() => {
    const offs = [];
    try { offs.push(api.onCheckFilesProgress((p) => { if (p && String(p.id) === String(d.id)) setRun({ pct: Math.max(0, Math.min(100, Math.round(Number(p.percent) || 0))) }); })); } catch (e) { }
    try { offs.push(api.onCheckFilesResult((r) => { if (r && String(r.id) === String(d.id)) { setRun(null); if (r.text) setMsg(String(r.text)); } })); } catch (e) { }
    return () => offs.forEach((f) => { try { if (typeof f === 'function') f(); } catch (e) { } });
  }, [d.id]);
  if (!info || info.files == null) return '';
  const start = async () => {
    setRun({ pct: 0 }); setMsg('');
    try { const r = await api.checkFiles(d.id); setMsg(r && r.error ? String(r.error) : String((r && r.text) || '')); } catch (e) { setMsg('The file check could not run.'); }
    setRun(null);
  };
  if (run) return html`<span class="dsetup" role="status">${tr('Checking files {pct}%', { pct: run.pct })}</span><button class="dbtn" onClick=${() => { try { api.stopCheckFiles(d.id); } catch (e) { } }}>Stop check</button>`;
  return html`${msg ? html`<span class="dsetup" role="status">${msg}</span>` : ''}<button class="dbtn" disabled=${!!info.gated} title=${info.gated ? 'Turn on Settings › Downloads › Check files after downloading to use this' : 'Compares the downloaded files with the originals on the server'} onClick=${start}>Check files</button>`;
}
// Open setup: the main process finds the file again from its own history (the page only passes the id) and opens it.
async function openSetupFor(d) {
  try {
    const r = await api.openSetup(d.id);
    if (r && r.ok === false && r.error) window.dispatchEvent(new CustomEvent('native-say', { detail: r.error }));
  } catch (e) { }
}
function ActiveFiles({ d, mib, folded }) {
  const af = activeFileRows(d.activeFiles);
  if (!af.total) return '';
  const head = html`${af.total} file${af.total === 1 ? '' : 's'} at once`;
  const rows = html`${af.rows.map((r) => html`<div class="dfile"><span class="dfname" title=${r.name}>${r.name}${r.source ? html` <span class=${'dfsrc ' + r.source.toLowerCase()} title=${r.source === 'Drive' ? 'Downloaded straight from Google Drive' : 'Downloaded through the ARMGDDN download gateway'}>${r.source}</span>` : ''}</span><span class="dfpct">${r.pct}%</span><div class="bar small"><div class="fill" style=${'width:' + r.pct + '%'}></div></div><span class="dfspeed">${mib && r.bytes > 0 ? formatMiBps(r.bytes) : localUnit(r.speed)}</span></div>`)}${af.more ? html`<div class="dfmore">${tr('and {n} more', { n: af.more })}</div>` : ''}`;
  // Harbor's cards fold the list away (click to open); the classic page always shows it.
  return folded
    ? html`<details class="dfiles folded" title="The files being downloaded right now"><summary class="dfhead">${head}</summary>${rows}</details>`
    : html`<div class="dfiles" title="The files being downloaded right now"><div class="dfhead">${head}</div>${rows}</div>`;
}
// Cover art for titles from the library listings they sit in (each listing read once): wanted = [{key, group, folder, name, collection}] -> {key: url}.
// collection: also try the Music/Comics folder picture when the title has no cover.
function useListingCovers(wanted) {
  const [art, setArt] = useState({});
  const sig = wanted.map((w) => w.key + '|' + w.group + '|' + w.folder + '|' + w.name).join('||');
  useEffect(() => {
    let live = true;
    (async () => {
      const out = {}; const listings = new Map();
      for (const w of wanted) {
        const k = w.group + '|' + w.folder;
        if (!listings.has(k)) { const b = await api.browse(w.group, w.folder); listings.set(k, b.ok ? ((b.data && b.data.files) || []) : []); }
        const hit = listings.get(k).find((f) => f && f.name === w.name);
        let url = (hit && hit.coverArt && hit.coverArt.cover && hit.coverArt.cover.url) || (w.collection ? collectionCoverPath(w.group, w.folder, hit || { name: w.name, isDir: true }) : '');
        // Not in that list any more (a Testing game that was released, or a removed game): ask the site by title (2026-11-30, How to Fish).
        if (!url && !hit && isGameGroup(w.group) && api.coverForTitle) {
          try { const c = await api.coverForTitle(w.name, isVrPlace(w)); if (c && c.ok && c.data && c.data.url) url = c.data.url; } catch (e) { /* no picture */ }
        }
        if (url) out[w.key] = url;
      }
      if (live && Object.keys(out).length) setArt((prev) => ({ ...prev, ...out }));
    })();
    return () => { live = false; };
  }, [sig]);
  return art;
}

// Download > Check > Unpack > Ready, with the step it is on lit (Nov 24: members could not tell a finished-but-unpacking title from a stuck one).
function StepBar({ d }) {
  const steps = downloadSteps(d);
  if (!steps) return '';
  const now = steps.find((s) => s.state === 'now');
  return html`<ol class="dsteps" aria-label=${'Download steps' + (now ? ', now: ' + now.label : ', all done')}>${steps.map((s) => html`<li key=${s.key} class=${'dstep ' + s.state} aria-current=${s.state === 'now' ? 'step' : undefined}><i aria-hidden="true"></i>${s.label}${s.state === 'skip' ? html`<span class="dskip"> (skipped)</span>` : ''}</li>`)}</ol>`;
}

// Guided install on a finished game's card (Dec 5 2026): Downloaded > Extracted > Setup > Play (installGuide.mjs), a fix button when a step went
// wrong, then "Did it install OK?" once per download (remembered on this PC; the answer goes to the site's game health).
function loadAsked() { try { return parseAsked(localStorage.getItem(INSTALL_ASK_KEY)); } catch (e) { return {}; } }
function saveAsked(id, answer) { try { localStorage.setItem(INSTALL_ASK_KEY, JSON.stringify(rememberAsked(loadAsked(), id, answer))); } catch (e) { } }
// Tulip's known errors (knownErrors.mjs): read from the site once per App run; the built-in copy until then, or if the site cannot be reached.
let knownErrorsLoad = null;
function loadKnownErrors() {
  if (!knownErrorsLoad) knownErrorsLoad = Promise.resolve().then(() => api.knownErrors()).then((r) => knownErrorList(r && r.ok ? r.data : null)).catch(() => KNOWN_BUILT_IN);
  return knownErrorsLoad;
}
// The fix for a known error, from the same list Tulip answers from, with Try extracting again when that is the fix (Dec 16 2026).
function KnownFixBox({ hit, busy, onExtract, sentId, onLastResort }) {
  const n = Number(sentId) || 0;
  return html`<div class="dselfhelp dknown" role="status"><div class="dselfhelptitle">${tr('This is a known problem. Here is the fix:')}</div><p>${hit.answer}</p>
    ${hit.action === 'extract-again' && onExtract ? html`<button class="dbtn primary" disabled=${!!busy} onClick=${onExtract}>${tr('Try extracting again')}</button>` : ''}
    ${n > 0 ? html`<span class="dsent" role="status">${tr('Sent to staff (report #{n})', { n })}</span>`
      : onLastResort ? html`<button class="dlink" disabled=${!!busy} onClick=${onLastResort}>${tr(LAST_RESORT)}</button>` : ''}</div>`;
}
function InstallGuide({ d, onProblem, sentId }) {
  const [installed, setInstalled] = useState(false);
  const [answer, setAnswer] = useState(() => (loadAsked()[String(d.id)] || {}).a || '');
  const [busy, setBusy] = useState('');        // 'extract' | 'send'
  const [msg, setMsg] = useState('');
  const [noBox, setNoBox] = useState(false);   // the "What went wrong?" box after No
  const [note, setNote] = useState('');
  const [tipsWhy, setTipsWhy] = useState(null);   // after No: the install tips, and what the member wrote (for the last-resort report)
  const [known, setKnown] = useState(KNOWN_BUILT_IN);
  const setupFailed = !!(d.setupExit && Number.isInteger(d.setupExit.code));
  useEffect(() => { let live = true; if (noBox || tipsWhy !== null || setupFailed) loadKnownErrors().then((l) => { if (live) setKnown(l); }); return () => { live = false; }; }, [noBox, tipsWhy !== null, setupFailed]);
  // Setup closed with an error: open the "What did the error say?" box by itself, once (Dec 16 2026).
  const openedForExit = useRef(0);
  useEffect(() => { if (setupFailed && !answer && openedForExit.current !== d.setupExit.at) { openedForExit.current = d.setupExit.at; setNoBox(true); } }, [setupFailed, answer, d.setupExit && d.setupExit.at]);
  const hit = matchKnownError(noBox ? note : (tipsWhy || ''), known);
  useEffect(() => { let live = true; if (api.platform === 'win32') api.myGamesForDownload(d.id).then((r) => { if (live) setInstalled(!!(r && r.ok && r.uninstallName)); }).catch(() => { }); return () => { live = false; }; }, [d.id, d.setupOpened, d.didExtract]);
  const g = installGuide(d, { installed, answeredYes: answer === 'yes' });
  if (!g) return '';
  const name = cleanTitle(d.name || '');
  const ask = !answer && shouldAskInstall(d, {}, { installed });
  const now = g.steps.find((s) => s.state === 'now' || s.state === 'fail');
  const extract = async () => {
    setBusy('extract'); setMsg('');
    try { const r = await api.extractAgain(d.id); setMsg(r && r.ok ? (r.setupFound || api.platform !== 'win32' ? tr('Extracted.') : tr('Extracted. Open the folder to find the setup.')) : (r && r.error) || tr('Extracting did not work.')); }
    catch (e) { setMsg(tr('Extracting did not work.')); } finally { setBusy(''); }
  };
  const send = async (ok, why) => {
    setBusy('send'); setMsg('');
    saveAsked(d.id, ok ? 'yes' : 'no'); setAnswer(ok ? 'yes' : 'no'); setNoBox(false);
    let r = null;
    try { r = await api.installFeedback(feedbackGame(d), ok, ok ? '' : why); } catch (e) { r = null; }
    setBusy('');
    if (ok) { setMsg(r && r.ok ? tr('Thanks! That helps other members.') : tr('Thanks! (The answer could not be sent right now.)')); return; }
    setMsg(r && r.ok ? '' : tr('The answer could not be sent right now.'));
    setTipsWhy(why.trim());             // the tips first; the report to staff is the last-resort link under them (DMP, Dec 6)
  };
  const dismiss = () => { saveAsked(d.id, 'dismissed'); setAnswer('dismissed'); };
  const folderBtn = html`<button class="dbtn" onClick=${() => api.openFolder(d.id)}>${tr('Open folder')}</button>`;
  const fix = g.fix;
  return html`<div class="dinstall">
    <ol class="dsteps" aria-label=${tr('Install steps') + (now ? ', ' + tr('now: {step}', { step: tr(now.label) }) : ', ' + tr('all done'))}>${g.steps.map((s) => html`<li key=${s.key} class=${'dstep ' + s.state} aria-current=${s.state === 'now' || s.state === 'fail' ? 'step' : undefined}><i aria-hidden="true"></i>${tr(s.label)}${s.state === 'fail' ? html`<span class="dskip">${' (' + tr('needs a fix') + ')'}</span>` : ''}</li>`)}</ol>
    ${fix ? html`<div class="dfix"><span class="dfixhint">${tr(fix.hint)}</span>
      ${fix.kind === 'notExtracted' || fix.kind === 'extractFailed' || fix.kind === 'damaged' ? html`<button class="dbtn primary" disabled=${!!busy} onClick=${extract}>${fix.kind === 'notExtracted' ? tr('Extract now') : tr('Try extracting again')}</button>` : ''}
      ${folderBtn}</div>
      ${fix.kind === 'damaged' || fix.kind === 'extractFailed' ? html`<${SelfHelpBox} kind=${fix.kind} sentId=${sentId} onLastResort=${onProblem ? () => onProblem(d, fix.kind === 'damaged' ? tr('{name}: some files are damaged and it would not extract.', { name }) : tr('{name}: it would not extract.', { name })) : null} />` : ''}` : ''}
    ${busy === 'extract' ? html`<div class="dsetup" role="status">${tr('Extracting… this can take a few minutes.')}</div>` : ''}
    ${ask ? html`<div class="dask" role="group" aria-label=${tr('Did {name} install OK?', { name })}><span class="dasktext">${tr('Did it install OK?')}</span>
      ${noBox ? html`${setupFailed ? html`<span class="dasktext">${tr('Setup closed with an error (code {code}).', { code: d.setupExit.code })}</span>` : ''}<input class="dasknote" type="text" maxlength="300" aria-label=${tr('What did the error say? (optional)')} placeholder=${tr('What did the error say? (optional)')} value=${note} onInput=${(e) => setNote(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter') send(false, note); }} /><button class="dbtn primary" disabled=${!!busy} onClick=${() => send(false, note)}>${tr('Send')}</button><button class="dbtn" onClick=${() => setNoBox(false)}>${tr('Back')}</button>`
        : html`<button class="dbtn primary" disabled=${!!busy} onClick=${() => send(true, '')}>${tr('Yes')}</button><button class="dbtn" disabled=${!!busy} onClick=${() => setNoBox(true)}>${tr('No')}</button><button class="dbtn fquiet" aria-label=${tr('Don\'t ask about {name}', { name })} title=${tr('Don\'t ask again for this download')} onClick=${dismiss}>×</button>`}</div>` : ''}
    ${noBox && hit ? html`<${KnownFixBox} hit=${hit} busy=${busy} onExtract=${extract} />` : ''}
    ${tipsWhy !== null || answer === 'no' ? (hit ? html`<${KnownFixBox} hit=${hit} busy=${busy} onExtract=${extract} sentId=${sentId} onLastResort=${onProblem ? () => onProblem(d, tr('{name}: it didn\'t install.', { name }) + ((tipsWhy || '') ? ' ' + tipsWhy : '')) : null} />`
      : html`<${SelfHelpBox} kind="notInstalled" sentId=${sentId} onLastResort=${onProblem ? () => onProblem(d, tr('{name}: it didn\'t install.', { name }) + ((tipsWhy || '') ? ' ' + tipsWhy : '')) : null} />`) : ''}
    ${msg ? html`<div class="dsetup" role="status">${msg}</div>` : ''}
  </div>`;
}

// Harbor: the Downloads page of the mockup: a heading with speed, what is left and when it is done, the active downloads as art cards whose picture fills in
// (colour, left to right) as they progress, then Waiting and Finished lists. The art is read from the library listing as needed, not saved.
function HarborDownloads({ list, speedText, onClear, mib, onFlip, problem, install }) {
  const covers = useListingCovers(list.map((d) => { const w = downloadPlace(d); return w ? { key: d.id, ...w, collection: true } : null; }).filter(Boolean));
  const art = useMemo(() => Object.fromEntries(Object.entries(covers).map(([k, u]) => [k, coverSrc(u)])), [covers]);
  const st = (d) => String(d.status || '').toLowerCase();
  const split = splitDownloads(list);
  // The queue (George, Dec 4 2026): unfinished downloads in priority order, with Do first / up / down, and Pause all / Resume all.
  const queue = queueOrder(list);
  const rank = new Map(queue.map((d, i) => [d.id, i]));
  const byRank = (a, b) => (rank.has(a.id) ? rank.get(a.id) : 1e9) - (rank.has(b.id) ? rank.get(b.id) : 1e9);
  const active = split.active.slice().sort(byRank), waiting = split.waiting.slice().sort(byRank), done = split.done;
  const [qBusy, setQBusy] = useState(false);
  const move = async (d, where) => { setQBusy(true); try { await api.reorder(moveInQueue(queue.map((x) => x.id), d.id, where)); } catch (e) { } finally { setQBusy(false); } };
  const qBtns = (d) => { const i = rank.get(d.id); if (queue.length < 2 || i == null) return '';
    const name = cleanTitle(d.name || '');
    return html`<div class="hb-qbtns" role="group" aria-label=${tr('Queue place of {name}', { name })}><span class="hb-qpos">${tr('{n} of {total} in the queue', { n: i + 1, total: queue.length })}</span>
      ${i > 0 ? html`<button class="dbtn" disabled=${qBusy} title=${tr('Give {name} free connections before the others', { name })} onClick=${() => move(d, 'first')}>${tr('Do first')}</button>` : ''}
      <button class="dbtn" disabled=${qBusy || i === 0} aria-label=${tr('Move {name} up', { name })} title=${tr('Move up')} onClick=${() => move(d, 'up')}>↑</button>
      <button class="dbtn" disabled=${qBusy || i === queue.length - 1} aria-label=${tr('Move {name} down', { name })} title=${tr('Move down')} onClick=${() => move(d, 'down')}>↓</button></div>`; };
  const toPause = pauseAllTargets(list), toResume = resumeAllTargets(list);
  const allDo = async (ids, fn) => { setQBusy(true); try { for (const id of ids) { try { await fn(id); } catch (e) { } } } finally { setQBusy(false); } };
  const speed = active.reduce((n, d) => n + (finishingStage(d) ? 0 : Number(d.totalSpeedBytes) || 0), 0);
  const left = bytesLeft([...active, ...waiting]);
  const mins = speed > 0 && left > 0 ? Math.max(1, Math.round(left / speed / 60)) : 0;
  const bytesOf = (d) => formatSize(d.totalSize) || '';
  const actions = (d) => html`<${DownloadButtons} d=${d} mib=${mib} onFlip=${onFlip} />`;
  const thumb = (d, gray) => (art[d.id] ? html`<img class=${'hb-thumb' + (gray ? ' gray' : '')} src=${art[d.id]} alt="" />` : html`<span class="hb-thumb none"></span>`);
  return html`<div class="hb-dls">
    <div class="hb-dtitlebar"><div><h2>Downloads</h2><span class="hb-dsub">Every part is checked, and the game is extracted when it is done</span></div>
      <div class="hb-dstats">
        <div><span>Speed</span><b>${speed > 0 ? speedInUnit(speed, mib) : '—'}</b></div>
        <div><span>Left</span><b>${left > 0 ? formatSize(left) : '—'}</b></div>
        <div><span>All done in</span><b>${mins ? tr('about {n} min', { n: mins }) : '—'}</b></div>
      </div></div>
    <${PauseBanner} />
    ${toPause.length || toResume.length || queue.length ? html`<div class="hb-qtools"><${WhenDonePicker} show=${queue.length > 0} />${toPause.length ? html`<button class="dbtn" disabled=${qBusy} onClick=${() => allDo(toPause, api.pause)}>${tr('Pause all')}</button>` : ''}${toResume.length ? html`<button class="dbtn" disabled=${qBusy} onClick=${() => allDo(toResume, api.resume)}>${tr('Resume all')}</button>` : ''}</div>` : ''}
    ${active.length || waiting.length ? html`<${QuickSpeed} />` : ''}
    ${active.length ? html`<div class="hb-dlgrid">${active.map((d) => { const pct = Math.max(0, Math.min(100, Number(d.progress) || 0)); const img = art[d.id]; const paused = st(d) === 'paused';
      return html`<article class=${'hb-dcard' + (paused ? ' paused' : '')} key=${d.id}>
        <div class="hb-dart" role="progressbar" aria-label=${cleanTitle(d.name || '') + ' progress'} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.round(pct)}>${img ? html`<img class="hb-dbg" src=${img} alt="" aria-hidden="true" /><img class="hb-dgray" src=${img} alt="" /><img class="hb-dcolor" style=${'clip-path:inset(0 ' + (100 - pct) + '% 0 0)'} src=${img} alt="" />` : ''}<i class="hb-dedge" style=${'left:calc(' + pct + '% - 1px)'}></i></div>
        <div class="hb-dbody"><div class="hb-dtop"><span class="hb-dtitle">${cleanTitle(d.name || '')}<${PlatformBadge} platform=${gamePlatform(downloadPlace(d))} /></span><span class="hb-dpct">${Math.round(pct)}%</span></div>
          <div class="hb-dline">${[bytesOf(d) && (formatSize(bytesDone(d)) || '0 B') + ' of ' + bytesOf(d), paused ? 'paused' : finishingText(d) || speedText(d), !paused && !finishingStage(d) && etaShown(d.eta) ? etaShown(d.eta) + ' left' : ''].filter(Boolean).join(' · ')}</div>
          <${StepBar} d=${d} />
          ${d.error ? html`<div class="derr">${d.error}</div>` : ''}<${RetryLine} d=${d} /><${ActiveFiles} d=${d} mib=${mib} folded=${true} />${actions(d)}${qBtns(d)}</div>
      </article>`; })}</div>` : ''}
    <div class="hb-dcols">
      <section><h3>Waiting</h3>${waiting.length ? waiting.map((d) => html`<div class="hb-drow" key=${d.id}>${thumb(d, true)}<span class="hb-dinfo"><b>${cleanTitle(d.name || '')}<${PlatformBadge} platform=${gamePlatform(downloadPlace(d))} /></b><span>${bytesOf(d)}${bytesOf(d) ? ' · ' : ''}starts when a slot frees up</span>${qBtns(d)}</span><${DownloadButtons} d=${d} /></div>`) : html`<div class="hb-dnone">Nothing is waiting.</div>`}</section>
      <section><div class="hb-dsechead"><h3>Finished</h3>${done.length ? html`<button class="dbtn" title="Remove finished downloads from this list" onClick=${onClear}>Clear history</button>` : ''}</div>${done.length ? done.map((d) => html`<div class="hb-drow" key=${d.id}>${thumb(d, false)}<span class="hb-dinfo"><b>${cleanTitle(d.name || '')}<${PlatformBadge} platform=${gamePlatform(downloadPlace(d))} /></b><span>${[bytesOf(d), st(d) === 'completed' ? finishedText(d) : st(d)].filter(Boolean).join(' · ')}</span>${d.error && problem ? html`<span class="derr">${d.error}</span>` : ''}<${RetryLine} d=${d} />${problem ? problem(d) : ''}${install ? install(d) : ''}</span>${actions(d)}</div>`) : html`<div class="hb-dnone">Nothing finished yet.</div>`}</section>
    </div>
  </div>`;
}

// "Send this problem to staff" on a failed download: the button on the card, and (drawn by DownloadsView, outside the cards, so no card clips it)
// the dialog that shows exactly what will be sent, with an optional "What happened?" box.
// When downloads finish (George, Dec 4 2026): do nothing, sleep or shut down. The main process (main/whenDone.js) watches the downloads and runs a
// 60-second countdown; the choice is shown on the Downloads page and the countdown on every page, with Cancel.
function useWhenDone() {
  const [w, setW] = useState({ choice: 'nothing', countdown: 0, waiting: false });
  useEffect(() => {
    let live = true, off = null;
    try { api.whenDone().then((v) => { if (live && v) setW(v); }).catch(() => { }); off = api.onWhenDone((v) => { if (v) setW(v); }); } catch (e) { }
    return () => { live = false; try { if (typeof off === 'function') off(); } catch (e) { } };
  }, []);
  const set = async (c) => { try { const v = await api.setWhenDone(c); if (v) setW(v); } catch (e) { } };
  return [w, set];
}
// Downloads paused or slowed by quiet hours or by a running game (main/quietHours.js pushes the line; empty when nothing applies).
function PauseBanner() {
  const [text, setText] = useState('');
  useEffect(() => {
    let live = true, off = null;
    try { off = api.onScheduleBanner((t) => { if (live) setText(t || ''); }); api.getScheduleBanner().then((t) => { if (live) setText(t || ''); }).catch(() => { }); } catch (e) { }
    return () => { live = false; try { if (typeof off === 'function') off(); } catch (e) { } };
  }, []);
  const m1 = /^Downloads are paused while you play (.+)\.$/.exec(text), m2 = /^Downloads are slowed to (\d+) MB\/s while you play (.+)\.$/.exec(text);
  const shown = m1 ? tr('Downloads are paused while you play {game}.', { game: m1[1] }) : m2 ? tr('Downloads are slowed to {v} MB/s while you play {game}.', { v: m2[1], game: m2[2] }) : text;
  return text ? html`<div class="hb-pausebanner" role="status">${shown}</div>` : '';
}

function WhenDonePicker({ show }) {
  const [w, set] = useWhenDone();
  if (!show && w.choice === 'nothing') return '';
  return html`<label class="hb-whendone">${tr('When everything is done:')} <select value=${w.choice} onChange=${(e) => set(e.target.value)}>
    <option value="nothing">${tr('Do nothing')}</option><option value="sleep">${tr('Sleep the PC')}</option><option value="shutdown">${tr('Shut down the PC')}</option></select></label>`;
}
function WhenDoneBar() {
  const [w, set] = useWhenDone();
  if (!w.countdown) return '';
  const what = w.choice === 'shutdown' ? tr('Your downloads are done. The PC shuts down in {n} s.', { n: w.countdown }) : tr('Your downloads are done. The PC goes to sleep in {n} s.', { n: w.countdown });
  return html`<div class="notice whendonebar" role="alert"><strong>${what}</strong> <button class="dbtn primary" onClick=${() => set('nothing')}>${tr('Cancel')}</button></div>`;
}

// What to try, then a small last-resort link to staff (DMP, Dec 6 2026: the report button made members think our side was broken). selfHelp.mjs.
function SelfHelpBox({ kind, sentId, busy, onLastResort }) {
  const h = selfHelp(kind);
  if (!h) return '';
  const n = Number(sentId) || 0;
  return html`<div class="dselfhelp"><div class="dselfhelptitle">${tr(h.title)}</div><ul>${h.tips.map((t) => html`<li key=${t}>${tr(t)}</li>`)}</ul>
    ${n > 0 ? html`<span class="dsent" role="status">${tr('Sent to staff (report #{n})', { n })}</span>`
      : onLastResort ? html`<button class="dlink" disabled=${!!busy} onClick=${onLastResort}>${busy ? tr('Getting the report ready...') : tr(LAST_RESORT)}</button>` : ''}</div>`;
}

function ProblemButton({ d, sentId, busy, msg, onOpen }) {
  const btn = problemButton(d, sentId, busy);
  if (!btn.show) return '';
  return html`<div class="dproblem"><${SelfHelpBox} kind=${failedHelpKind(d)} sentId=${sentId} busy=${busy} onLastResort=${() => onOpen(d)} />${msg ? html`<div class="derr">${msg}</div>` : ''}</div>`;
}
function ProblemDialog({ d, r, busy, msg, onSend, onClose, startNote = '' }) {
  const [note, setNote] = useState(startNote);
  const p = r.payload;
  return html`<${Modal} title="Send this problem to staff" wide=${true} onClose=${() => { if (!busy) onClose(); }}><div class="dpbody">
    <p class="dpnote">This is everything that will be sent. Your user name in folder paths, the secret parts of links, sign-in tokens and cookies are removed.</p>
    <dl class="dpgrid">${previewRows(p).map(([k, v]) => html`<${Fragment} key=${k}><dt>${k}</dt><dd>${v}</dd></${Fragment}>`)}</dl>
    <details><summary>The app's log for this download (${p.log.length} line${p.log.length === 1 ? '' : 's'})</summary><pre class="readme dplog">${p.log.join('\n') || '(no log lines for this download)'}</pre></details>
    <label class="dplabel" for=${'problem-note-' + d.id}>What happened? (optional)</label>
    <textarea id=${'problem-note-' + d.id} aria-label="What happened? (optional)" rows="4" maxlength="1000" placeholder="For example: it stopped at 80% twice" value=${note} onInput=${(e) => setNote(e.target.value)}></textarea>
    ${msg || (!r.canSend && r.error) ? html`<div class="derr">${msg || r.error}</div>` : ''}
    <div class="dbtns"><button class="dbtn primary" disabled=${busy || !r.canSend} onClick=${() => onSend(note)}>${busy ? 'Sending...' : 'Send to staff'}</button><button class="dbtn" disabled=${busy} onClick=${onClose}>Cancel</button></div>
  </div></${Modal}>`;
}

function DownloadsView({ list, onClear, harbor }) {
  // Report numbers of problems already sent, by download id (kept by the main process, so they survive a restart).
  const [sent, setSent] = useState({});
  const [pBusy, setPBusy] = useState('');          // the download whose report is being made or sent
  const [pMsg, setPMsg] = useState({});            // id -> what went wrong, shown on the card
  const [pOpen, setPOpen] = useState(null);        // { d, r }: the dialog
  useEffect(() => { try { api.problemSent().then((m) => setSent(m && typeof m === 'object' ? m : {})).catch(() => { }); } catch (e) { } }, []);
  const markSent = (id, n) => setSent((s) => ({ ...s, [id]: n }));
  const sayP = (id, m) => setPMsg((s) => ({ ...s, [id]: m }));
  // startNote: the "What happened?" text to begin with ("Did it install OK?" > No fills in the game and what the member wrote).
  const openProblem = async (d, startNote) => {
    setPBusy(d.id); sayP(d.id, '');
    try {
      const r = await api.problemPreview(d.id);
      if (r && r.reportId) { markSent(d.id, r.reportId); if (typeof startNote === 'string') window.dispatchEvent(new CustomEvent('native-say', { detail: tr('This problem was already sent to staff (report #{n}).', { n: r.reportId }) })); }
      else if (!r || !r.ok || !r.payload) { sayP(d.id, (r && r.error) || 'The report could not be made.'); if (typeof startNote === 'string') window.dispatchEvent(new CustomEvent('native-say', { detail: (r && r.error) || 'The report could not be made.' })); }
      else setPOpen({ d, r, note: typeof startNote === 'string' ? startNote : '' });
    } catch (e) { sayP(d.id, 'The report could not be made.'); } finally { setPBusy(''); }
  };
  const sendProblem = async (note) => {
    const d = pOpen && pOpen.d; if (!d) return;
    setPBusy(d.id); sayP(d.id, '');
    try {
      const r = await api.problemSend(d.id, note);
      if (r && r.reportId) { markSent(d.id, r.reportId); setPOpen(null); } else sayP(d.id, (r && r.error) || 'Could not send the report.');
    } catch (e) { sayP(d.id, 'Could not send the report.'); } finally { setPBusy(''); }
  };
  const problem = (d) => html`<${ProblemButton} d=${d} sentId=${sent[d.id]} busy=${pBusy === d.id} msg=${pOpen ? '' : pMsg[d.id]} onOpen=${openProblem} />`;
  const dialog = pOpen ? html`<${ProblemDialog} key=${pOpen.d.id} d=${pOpen.d} r=${pOpen.r} busy=${pBusy === pOpen.d.id} msg=${pMsg[pOpen.d.id]} onSend=${sendProblem} onClose=${() => setPOpen(null)} startNote=${pOpen.note || ''} />` : '';
  const install = (d) => (isGameDownload(d) ? html`<${InstallGuide} d=${d} onProblem=${openProblem} sentId=${sent[d.id]} />` : '');
  // Speed in bits per second as the Companion has always shown it; MiB/s is an option, remembered, switched from any download.
  const [mib, setMib] = useState(() => { try { return localStorage.getItem('native.speedUnit') === 'mib'; } catch (e) { return false; } });
  const flip = () => { const n = !mib; setMib(n); try { localStorage.setItem('native.speedUnit', n ? 'mib' : 'bits'); } catch (e) { } };
  const speedText = (d) => (mib && Number(d.totalSpeedBytes) > 0 ? formatMiBps(d.totalSpeedBytes) : (d.totalSpeed ? localUnit(d.totalSpeed) : formatSpeed(d.speed)));
  const heard = html`<div class="sr-only" role="status" aria-live="polite">${downloadAnnouncement(list)}</div>`;
  if (!list.length) return html`<div class="empty">No downloads yet. Press Download on any game, album or comic collection.</div>`;
  if (harbor) return html`${heard}<${HarborDownloads} list=${list} speedText=${speedText} onClear=${onClear} mib=${mib} onFlip=${flip} problem=${problem} install=${install} />${dialog}`;
  return html`${heard}<div class="dlist"><div class="dtools"><button class="dbtn" title="Remove finished downloads from this list" onClick=${onClear}>Clear history</button></div>${list.slice().reverse().map((d) => html`<div class="drow" key=${d.id}>
    <div class="dname">${cleanTitle(d.name || '')}<span class="dstat">${d.status || ''}</span></div>
    <div class="bar" role="progressbar" aria-label=${cleanTitle(d.name || '') + ' progress'} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.round(Math.max(0, Math.min(100, Number(d.progress) || 0)))}><div class="fill" style=${'width:' + Math.max(0, Math.min(100, Number(d.progress) || 0)) + '%'}></div></div>
    <div class="dmeta">${[Math.round(Number(d.progress) || 0) + '%', formatSize(bytesDone(d)) && formatSize(bytesDone(d)) + ' of ' + formatSize(d.totalSize), finishingText(d) || speedText(d), elapsedShown(d) ? 'Elapsed ' + elapsedShown(d) : '', etaShown(d.eta) ? 'ETA ' + etaShown(d.eta) : '', d.fileCount > 1 ? (d.completedFiles || 0) + ' of ' + d.fileCount + ' files' : ''].filter(Boolean).join(' · ')}</div>
    ${isActiveDownload(d) ? html`<${StepBar} d=${d} />` : ''}
    <${ActiveFiles} d=${d} mib=${mib} />
    ${d.error ? html`<div class="derr">${d.error}</div>` : ''}
    <${RetryLine} d=${d} />
    ${install(d)}
    <${DownloadButtons} d=${d} mib=${mib} onFlip=${flip} />
    ${problem(d)}
  </div>`)}</div>${dialog}`;
}

// A page that throws while it draws must not take the whole window with it: it says so and offers Back.
class PageGuard extends Component {
  constructor(props) { super(props); this.state = { err: null }; }
  componentDidCatch(err) {
    this.setState({ err });
    try { if (api.screensBroken) api.screensBroken(); } catch (e) { }   // with updated screens in use, the built-in ones come back
    try { console.error('[page crash] ' + (err && err.message ? err.message : err) + ' ' + String(err && err.stack || '').split('\n').slice(0, 3).join(' | ')); } catch (e) { }
  }
  render(props) {
    if (!this.state.err) return props.children;
    return html`<div class="notice"><strong>This page ran into a problem.</strong> It has been reported in the log. <button class="dbtn" onClick=${() => this.setState({ err: null })}>Try again</button> <button class="dbtn" onClick=${props.onBack}>Back</button></div>`;
  }
}

function App() {
  const [status, setStatus] = useState(null);
  // The member's sound when a download finishes (Settings; main/finishSound.js picks it, off by default). Screenshot runs stay silent.
  useEffect(() => {
    if (api.quiet || typeof api.onFinishSound !== 'function') return undefined;
    const off = api.onFinishSound((id) => playFinishSound(id));
    return () => { try { if (typeof off === 'function') off(); } catch (e) { } };
  }, []);
  const [tabs, setTabs] = useState([]);
  const [adminStart, setAdminStart] = useState({ tab: '', n: 0 });   // where the Admin page opens (the dock sends the owner to Analytics)
  const [realAdmin, setAdmin] = useState(null);       // { role, canManage } for owners and admins, null for everyone else
  // Owner view: an owner can switch the owner pages off to see the app as a regular member (the website's /ot toggle). It is a setting, so it stays.
  const [ownerViewOff, setOwnerViewOff] = useState(() => { try { return localStorage.getItem('native.ownerViewOff') === '1'; } catch (e) { return false; } });
  const admin = ownerViewOff && realAdmin && realAdmin.role === 'owner' ? null : realAdmin;
  const ownerToggle = realAdmin && realAdmin.role === 'owner' ? { off: ownerViewOff, set: (off) => { setOwnerViewOff(off); try { localStorage.setItem('native.ownerViewOff', off ? '1' : '0'); } catch (e) { } } } : null;
  const [bundles, setBundles] = useState(null);       // publisher collections for the Comics page
  const [quota, setQuota] = useState(() => new Set());     // sections whose download quota is used up
  const [watchOpen, setWatchOpen] = useState(false);
  const [watchStart, setWatchStart] = useState('');
  const [remote, setRemote] = useState('');
  const [folder, setFolder] = useState('');
  // The list belongs to the section and folder it was loaded for. Without that tag, the first draw after opening a folder shows the old
  // list under the new folder name and asks the site for covers that do not exist, which holds up the real ones.
  const [itemsState, setItemsState] = useState({ key: '', list: null });
  const itemsKeyNow = remote + '|' + folder;
  const items = itemsState.key === itemsKeyNow ? itemsState.list : null;
  const setItems = (list, key) => setItemsState({ key: key == null ? itemsKeyNow : key, list });
  const [error, setError] = useState(null);
  const [browseTry, setBrowseTry] = useState(0);   // Try again after a list failed to load
  const [query, setQuery] = useState('');
  // Grid (the cards with art) or list (titles only). Remembered on this PC; it applies to every page that lists titles.
  const [viewMode, setViewModeState] = useState(() => { try { return localStorage.getItem('native.viewMode') === 'list' ? 'list' : 'grid'; } catch (e) { return 'grid'; } });
  const setViewMode = (m) => { setViewModeState(m); try { localStorage.setItem('native.viewMode', m); } catch (e) { } };
  const [noticeOff, setNoticeOff] = useState(false);
  const [view, setView] = useState('home');
  // Back: the screens you came from, newest last. Alt+Left or the mouse's back button does the same. A step the app takes by itself (opening the
  // mirror's root folder) is not a screen of its own, so Back skips it.
  const navStack = useRef([]);
  const navNow = useRef(null);
  const navRestoring = useRef(false);
  const [canBack, setCanBack] = useState(false);
  const [openRequest, setOpenRequest] = useState(null);
  // A request link (Tulip's request notice): staff who handle requests get Admin > Requests with it open, everyone else their own Requests tab.
  // Who is staff is only known once sign-in has loaded, so the link waits for that.
  const [pendingReq, setPendingReq] = useState(null);
  const [rolesKnown, setRolesKnown] = useState(false);
  useEffect(() => {
    if (!pendingReq || !rolesKnown) return;
    if (admin && admin.canManage) { setAdminStart({ tab: 'requests', n: Date.now(), openId: pendingReq }); setView('admin'); }
    else { setView('requests'); setOpenRequest(pendingReq); }
    setPendingReq(null);
  }, [pendingReq, rolesKnown, admin]);
  const signedIn = !!(status && status.signedIn);
  useEffect(() => {
    if (!signedIn || !rolesKnown) { inboxRef.current = null; setInbox(null); return; }
    pollInbox();
    const every = setInterval(pollInbox, INBOX_POLL_MS);
    const onFocus = () => pollInbox();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(every); window.removeEventListener('focus', onFocus); };
  }, [signedIn, rolesKnown]);
  useEffect(() => { const off = api.onOpen((m) => { if (m && m.view === 'requests') { setPendingReq(m.id); } else if (m && m.view === 'game') { setPendingGame(m.name ? { name: String(m.name), vr: !!m.vr } : null); } else if (m && m.view === 'settings') { setView('settings'); if (m.check) setTimeout(() => { try { window.dispatchEvent(new Event('native-run-update-check')); } catch (e) { } }, 500); } else if (m && ['downloads', 'home', 'library', 'mylist', 'wiki', 'badges', 'mygames'].includes(m.view)) setView(m.view); else if (m && m.view === 'yearreview') setYearOpen(/^\d{4}$/.test(String(m.year || '')) ? Number(m.year) : ''); else if (m && m.view === 'mymonth') { setMyMonth(/^\d{4}-(0[1-9]|1[0-2])$/.test(String(m.month || '')) ? String(m.month) : ''); setView('mymonth'); } }); return () => { if (typeof off === 'function') off(); }; }, []);
  const [downloads, setDownloads] = useState([]);
  const [toast, setToast] = useState('');
  // Each message stays its full 4 seconds: an earlier message's timer used to wipe a newer one early ("Preparing the list..." then "Saved").
  const toastTimer = useRef(null);
  const say = (m) => { setToast(m); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(''), 4000); };
  // Messages from parts of the page that have no say() of their own (Open setup on a download card).
  useEffect(() => { const h = (e) => { if (e && typeof e.detail === 'string' && e.detail) say(e.detail); }; window.addEventListener('native-say', h); return () => window.removeEventListener('native-say', h); }, []);
  // Inbox: polled every two minutes while signed in and whenever the window comes back into focus. The newest id this PC has seen is kept,
  // so only items that arrive after it pop a desktop notification (Settings > Show notifications decides in the main process).
  const [inbox, setInbox] = useState(null);
  const [inboxErr, setInboxErr] = useState('');
  const inboxRef = useRef(null);
  const inboxBusy = useRef(false);
  const pollInbox = async () => {
    if (inboxBusy.current) return;
    inboxBusy.current = true;
    try {
      const have = inboxRef.current;
      const since = have && have.length ? have[0].id : 0;
      const r = await api.inbox(since);
      if (!r || !r.ok || !r.data) { if (have === null) setInboxErr((r && r.error && r.error.message) || 'Could not load the inbox'); return; }
      setInboxErr('');
      const incoming = Array.isArray(r.data.items) ? r.data.items : [];
      const lastSeen = lsGet('native.inboxSeen', null);
      const fresh = freshItems(incoming, lastSeen);
      const next = mergeInbox(have || [], incoming);
      inboxRef.current = next; setInbox(next);
      const top = next.length ? next[0].id : 0;
      if (lastSeen == null || top > Number(lastSeen)) lsSet('native.inboxSeen', top);
      const n = notificationFor(fresh);
      if (n && !api.quiet) api.inboxNotify(n.title, n.body).catch(() => { });
    } catch (e) { } finally { inboxBusy.current = false; }
  };
  const refreshInbox = () => { inboxRef.current = null; return pollInbox(); };   // a full reload also picks up items read elsewhere
  const markInbox = async (ids) => {
    const now = new Date().toISOString();
    const next = (inboxRef.current || []).map((it) => (ids === 'all' || ids.includes(it.id)) && !it.readAt ? { ...it, readAt: now } : it);
    inboxRef.current = next; setInbox(next);
    const r = await api.inboxRead(ids);
    if (!r || !r.ok) say((r && r.error && r.error.message) || 'Could not mark it read');
  };
  // The 3D Flick Fix strip and pill (promo.mjs): what the site says (null = nothing to show) and the member's choices from the App's settings.
  // Asked at sign-in and every hour. Nothing is reported back: a click only opens the browser and is remembered on this PC.
  const [promo, setPromo] = useState(null);
  const [promoSt, setPromoSt] = useState(null);
  useEffect(() => {
    if (!signedIn) { setPromo(null); return; }
    let live = true;
    const load = async () => {
      try { const r = await api.promo(); if (live) setPromo(cleanPromo(r)); } catch (e) { if (live) setPromo(null); }
      try { const g = await api.getSettings(); if (live && g && typeof g === 'object') setPromoSt({ firstRunAt: g.firstRunAt, firstRunFresh: g.firstRunFresh === true, promoHiddenAt: g.promoHiddenAt, promoHiddenEdition: g.promoHiddenEdition, promoClickedEdition: g.promoClickedEdition }); } catch (e) { }
    };
    load();
    const every = setInterval(load, 60 * 60 * 1000);
    return () => { live = false; clearInterval(every); };
  }, [signedIn]);
  const promoNow = promoView(promo, promoSt);
  const savePromo = (patch) => { setPromoSt((st) => ({ ...(st || {}), ...patch })); api.saveSettings(patch).catch(() => { }); };
  const visitPromo = async () => {
    if (!promo) return;
    savePromo(clickPatch(promo));
    try { const r = await api.openLink(promo.url); if (r && r.ok === false) say((r.error && r.error.message) || 'Could not open the link'); } catch (e) { say('Could not open the link'); }
  };
  const [whatsNew, setWhatsNew] = useState(null);
  const [askReports, setAskReports] = useState(false);
  useEffect(() => { api.getSettings().then((r) => { if (r && typeof r === 'object' && r.errorReportingAsked !== true) setAskReports(true); }).catch(() => { }); }, []);
  useEffect(() => { api.pendingWhatsNew().then((e) => { if (e) setWhatsNew(e); }).catch(() => { }); }, []);
  // A new Companion version: found at start-up, or announced by the hourly check in the main process.
  const [updateInfo, setUpdateInfo] = useState(null);
  const [updating, setUpdating] = useState(false);
  // Game update offers (Dec 10 2026, George): a downloaded game with a newer version in the library gets a bar offering the download,
  // with Later (until the App restarts) and Don't remind me again (that game, kept in settings.gameUpdateMuted). Checked 2 minutes after
  // the App starts and every 6 hours; off with Settings > Your games.
  const [gameOffers, setGameOffers] = useState([]);
  const gameLater = useRef(new Set());
  useEffect(() => {
    let alive = true;
    const run = async () => {
      try {
        const s = await api.getSettings();
        if (!alive || (s && s.gameUpdateReminders === false)) return;
        const muted = (s && s.gameUpdateMuted) || {};
        const r = await api.checkGameUpdates();
        if (!alive || !r || !r.ok) return;
        setGameOffers((r.updates || []).filter((u) => u && u.latestFolder && !muted[cleanTitle(u.name).toLowerCase()] && !gameLater.current.has(u.latestFolder)));
      } catch (e) { }
    };
    const first = setTimeout(run, 2 * 60 * 1000);
    const every = setInterval(run, 6 * 3600 * 1000);
    return () => { alive = false; clearTimeout(first); clearInterval(every); };
  }, []);
  const dropOffer = (u) => setGameOffers((l) => l.filter((x) => x !== u));
  useEffect(() => {
    let alive = true;
    let off = null;
    try { off = api.onUpdateAvailable((info) => { if (alive && info && info.hasUpdate) setUpdateInfo(info); }); } catch (e) { }
    const onFound = (e) => { if (alive && e && e.detail && e.detail.hasUpdate) setUpdateInfo(e.detail); };
    window.addEventListener('native-update-found', onFound);
    api.checkUpdates().then((r) => { if (alive && r && r.hasUpdate) setUpdateInfo(r); }).catch(() => { });
    return () => { alive = false; window.removeEventListener('native-update-found', onFound); try { if (typeof off === 'function') off(); } catch (e) { } };
  }, []);
  const installUpdate = async () => {
    setUpdating(true);
    try {
      const r = await runAppUpdate('native-banner');
      if (r && r.success === false && !r.installerPath) { setUpdating(false); say((r && r.error) || 'The update could not be started'); }
    } catch (e) { setUpdating(false); say('The update could not be started'); }
  };
  const [details, setDetails] = useState(null);
  const [preview, setPreview] = useState(null);
  const [myList, setMyList] = useState(() => { try { return dedupeMyList(JSON.parse(localStorage.getItem(MY_LIST_KEY) || '[]')); } catch (e) { return []; } });
  const [category, setCategory] = useState('');
  const [everywhere, setEverywhere] = useState(false);
  // How each section was last sorted is remembered on this PC (format.mjs sortFor).
  const [sorts, setSorts] = useState(() => lsGet('native.sorts', {}));
  const sortKey = everywhere ? '*' : remote;
  const { sort, reverse } = sortFor(sorts, sortKey);
  const putSort = (so, rev) => { const n = withSort(sorts, sortKey, so, rev); setSorts(n); lsSet('native.sorts', n); };
  const [index, setIndex] = useState(null);     // every section's library list, loaded once when searching everywhere
  const [qsOpen, setQsOpen] = useState(false);  // Ctrl+K quick search (quickSearch.mjs); it loads the index too
  const [wantIndex, setWantIndex] = useState(false);
  useEffect(() => {
    if ((!everywhere && query.trim().length < 3 && !wantIndex) || index || !tabs.length) return;
    let live = true;
    (async () => {
      const all = [];
      for (const t of tabs) {
        const top = await api.browse(t, '');
        if (!top.ok) continue;
        let folder = '';
        let files = visibleItems(t, '', (top.data && top.data.files) || []);
        const into = autoEnter(t, (top.data && top.data.files) || []);
        if (into) { const inner = await api.browse(t, into); if (inner.ok) { files = visibleItems(t, into, (inner.data && inner.data.files) || []); folder = into; } }
        for (const f of files) all.push({ ...f, _remote: t, _folder: folder });
      }
      if (live) setIndex(all);
    })();
    return () => { live = false; };
  }, [everywhere, tabs, query.trim().length >= 3, wantIndex]);
  // armgddn://game?name=...: that game's page once the library is loaded, or a search for the name when no single title is it.
  const [pendingGame, setPendingGame] = useState(null);
  useEffect(() => { if (pendingGame && signedIn) setWantIndex(true); }, [pendingGame, signedIn]);
  useEffect(() => {
    if (!pendingGame || !index) return;
    const it = gameByName(index, pendingGame.name, pendingGame.vr); setPendingGame(null);
    if (it) { setDetails(it); return; }
    setView('library'); setEverywhere(true); setQuery(pendingGame.name);
  }, [pendingGame, index]);
  const ctxRemote = (it) => (it && it._remote != null ? it._remote : remote);
  const ctxFolder = (it) => (it && it._folder != null ? it._folder : folder);
  const itemPath = (it) => [ctxFolder(it), it.name].filter(Boolean).join('/');
  // My List goes with the member's account (myListSync.mjs). Every change here goes through putMyList, which also hands it to the site.
  const myListNow = useRef(myList);
  const keepMyList = (next) => { myListNow.current = next; setMyList(next); try { localStorage.setItem(MY_LIST_KEY, JSON.stringify(next)); } catch (e) { } };
  const listSync = useRef(null);
  if (!listSync.current) listSync.current = createListSync({ send: api.myListSync, read: () => myListNow.current, show: (l) => { if (JSON.stringify(l) !== JSON.stringify(myListNow.current)) keepMyList(l); } });
  const putMyList = (next) => { const before = myListNow.current; keepMyList(next); listSync.current.changed(before, next); };
  useEffect(() => {
    if (!signedIn) return;
    let last = Date.now(); const again = () => { last = Date.now(); listSync.current.run(); };
    const focus = () => { if (Date.now() - last > 60000) again(); }; const t = setInterval(again, 600000);
    window.addEventListener('focus', focus); return () => { clearInterval(t); window.removeEventListener('focus', focus); };
  }, [signedIn]);
  const applyPrefs = (p, quiet, listOnly) => {
    const m = quiet && listSync.current.active() ? { list: myListNow.current, added: 0 } : mergeMyList(myListNow.current, p.myList);   // the site adds the website's list itself
    if (m.added) putMyList(m.list);
    if (listOnly) { if (m.added) say('Added ' + m.added + ' new My List item' + (m.added === 1 ? '' : 's') + ' from the website.'); return; }
    try {
      for (const [id, on] of Object.entries(p.strips)) localStorage.setItem('native.strip.' + id, on ? '1' : '0');
      // the website's own default ("dark") is not a choice the member made, so it does not replace the Harbor default
      if (p.theme && p.theme !== 'dark' && themeKeyOk(p.theme)) setThemeSel((c) => persistChoice(withWebsiteTheme(c, THEMES, p.theme)));
      if (p.searches.length) localStorage.setItem('native.recentSearches', JSON.stringify(p.searches));
      if (p.komgaUrl) localStorage.setItem('native.komgaUrl', p.komgaUrl);
      if (p.animations !== null) localStorage.setItem('native.animations', p.animations ? '1' : '0');
    } catch (e) { }
    if (!quiet || m.added || p.theme) say((quiet ? 'Brought over your website preferences: ' : 'Imported ') + m.added + ' My List item' + (m.added === 1 ? '' : 's') + (p.theme ? ', your theme' : '') + (p.searches.length ? ', recent searches' : '') + '.');
  };
  const toggleList = (it) => {
    const next = myListToggle(myList, { name: it.name, remote: ctxRemote(it), path: itemPath(it), size: it.size, downloadCount: it.downloadCount, releaseDate: it.releaseDate, coverArt: it.coverArt });
    putMyList(next);
    say(myListHas(next, ctxRemote(it), itemPath(it)) ? 'Added to My List' : 'Removed from My List');
  };
  const inMyList = (it) => myListHas(myList, ctxRemote(it), itemPath(it));
  const pendingScroll = useRef('');
  const openTrend = (e) => { const it = homeItem(e); if (!it) return; pendingScroll.current = it.name; goTo(it._remote, it._folder); };
  // Viewing mode (Dark, Light, System) and a theme for each side; the theme menu lists only the themes of the side on screen (themeMode.mjs).
  const [themeSel, setThemeSel] = useState(() => loadChoice(THEMES, lsRaw));
  const [osIsLight, setOsIsLight] = useState(osLight);
  const shownMode = effectiveMode(themeSel.mode, osIsLight);
  const themeChoice = themeSel[shownMode];
  // Every theme uses the Harbor layout and keeps its own colours, fonts, banner art and card style (George 2026-11-29: "redo all of the other
  // themes keeping their same look but applied to the harbor template"). The theme rules are in themes-custom.css under html.hb.
  const harborLayout = true;
  const chooseMode = (m) => setThemeSel((c) => persistChoice({ ...c, mode: m }));
  const chooseTheme = (id) => setThemeSel((c) => persistChoice(withTheme(c, THEMES, id)));
  const [lookOpen, setLookOpen] = useState(null);
  const [lookLight, setLookLight] = useState(false);
  useEffect(() => { if (lookOpen && lookOpen.theme) applyLookTheme(lookOpen, lookLight); else applyTheme(themeChoice); }, [themeChoice, lookOpen, lookLight]);
  useEffect(() => { let mq; try { mq = window.matchMedia('(prefers-color-scheme: light)'); } catch (e) { return; } const on = () => { setOsIsLight(mq.matches); setThemeSel((c) => persistChoice(c)); }; mq.addEventListener('change', on); return () => mq.removeEventListener('change', on); }, []);
  const [animOn, setAnimOn] = useState(() => { try { return localStorage.getItem('native.animations') !== '0'; } catch (e) { return true; } });
  useEffect(() => { document.documentElement.dataset.anim = animOn ? '1' : '0'; }, [animOn]);
  const toggleAnim = () => { const v = !animOn; setAnimOn(v); try { localStorage.setItem('native.animations', v ? '1' : '0'); } catch (e) { } };
  const [expired, setExpired] = useState(false);
  // Every click asks the site whether the member is still in the Telegram group (native/clickCheck.js). The click goes through as usual; a "no"
  // brings the sign-in screen with the way back in.
  const [leftGroup, setLeftGroup] = useState(false);
  // Started: updated screens (native/screens.js) are kept once a page has been up for a few seconds.
  useEffect(() => { if (!status || !api.screensReady) return undefined; const t = setTimeout(() => { if (document.getElementById('app').childElementCount) api.screensReady(); }, 5000); return () => clearTimeout(t); }, [!!status]);
  const signedInNow = useRef(false); signedInNow.current = !!(status && status.signedIn);
  const clickCheck = useRef(async () => {
    if (!signedInNow.current || !api.clicked) return;
    let r = null; try { r = await api.clicked(); } catch (e) { }
    const state = r && r.ok ? r.data : '';
    if ((state !== 'left' && state !== 'expired') || !signedInNow.current) return;
    signedInNow.current = false;
    try { await api.logout(); } catch (e) { }
    setLeftGroup(state === 'left'); setExpired(state === 'expired'); setStatus({ signedIn: false });
  }).current;
  useEffect(() => { window.addEventListener('click', clickCheck, true); return () => window.removeEventListener('click', clickCheck, true); }, []);
  const [staffOk, setStaffOk] = useState(false);
  const logout = async () => { await api.logout(); setStatus({ signedIn: false }); };
  const [radarHistory, setRadarHistory] = useState(() => lsGet('native.radarHistory', []));
  // Titles whose page was opened (Home > Recently viewed).
  const [recentViewed, setRecentViewed] = useState(() => lsGet('native.recentViewed', []));
  const noteRecent = (it) => { const next = withRecent(recentViewed, it, ctxRemote(it), ctxFolder(it)); setRecentViewed(next); lsSet('native.recentViewed', next); };
  useEffect(() => { if (details) noteRecent(details); }, [details]);
  const copyLink = async (it) => { const r = await api.copy(gameWebLink(it, ctxRemote(it))); say(r && r.ok ? tr('Link copied. Anyone with the ARMGDDN App can open it.') : tr('Could not copy the link.')); };
  // Opening a game folder is remembered (newest first) so Game Radar can say "Continue browsing" and offer "Resume last visit".
  const recordVisit = (item, rem, base) => {
    const group = radarGroup(rem);
    const path = [base, item.name].filter(Boolean).join('/');
    if (!isRadarRemote(group) || radarPath(path).split('/').filter(Boolean).length < 2) return;
    const e = { remote: group, path, name: item.name, title: cleanTitle(item.name), downloadCount: Number(item.downloadCount) || 0, releaseDate: item.releaseDate || null, coverArt: item.coverArt || null, dateAdded: new Date().toISOString() };
    const next = [e, ...radarHistory.filter((x) => radarKey(x.remote, x.path, x.name) !== radarKey(e.remote, e.path, e.name))].slice(0, RADAR_HISTORY_MAX);
    setRadarHistory(next); lsSet('native.radarHistory', next);
  };
  const openRadar = (it) => {
    if (it.source === 'trending') { const parts = radarPath(it.path).split('/').filter(Boolean); const name = parts.pop(); pendingScroll.current = name || ''; goTo(it.remote, parts.join('/')); return; }
    goTo(it.remote, radarPath(it.path));
  };
  const saveRadar = (it) => {
    const next = myListToggle(myList, { name: it.name || it.title, remote: it.remote, path: radarPath(it.path), size: 0, downloadCount: it.downloadCount, releaseDate: it.releaseDate, coverArt: it.coverArt });
    putMyList(next);
    say('Added to My List');
  };
  // Back and Forward remember where you were: the section and folder, the search, filter and sort, and how far the list was scrolled (Dirk, Nov 20:
  // Back from a game's folder dropped you at the top of the list, and there was no way forward).
  const fwdStack = useRef([]);
  const scrollMemo = useRef(new Map());     // nav key -> scrollTop of the list while that page was open
  const extraMemo = useRef(new Map());      // nav key -> { query, category }
  const pendingTop = useRef(null);
  const [canFwd, setCanFwd] = useState(false);
  useEffect(() => {
    const onScroll = (e) => { const t = e.target; if (t && t.classList && (t.classList.contains('grid') || t.classList.contains('list')) && navNow.current) scrollMemo.current.set(navNow.current.key, t.scrollTop); };
    document.addEventListener('scroll', onScroll, true);
    return () => document.removeEventListener('scroll', onScroll, true);
  }, []);
  useEffect(() => { if (navNow.current) extraMemo.current.set(navNow.current.key, { query, category }); }, [query, category]);
  const snapshot = (st, key) => ({ ...st, scroll: scrollMemo.current.get(key) || 0, extra: extraMemo.current.get(key) || null });
  useEffect(() => {
    const lib = view === 'library';
    const state = { view, remote: lib ? remote : '', folder: lib ? folder : '', everywhere: lib ? everywhere : false };
    const key = JSON.stringify(state);
    const prev = navNow.current;
    if (prev && prev.key !== key && !navRestoring.current) {
      navStack.current.push(snapshot(prev.state, prev.key));
      if (navStack.current.length > 60) navStack.current.shift();
      fwdStack.current = [];                  // a new step forgets the old "forward" pages, like a browser
    }
    navRestoring.current = false;
    navNow.current = { key, state };
    extraMemo.current.set(key, { query, category });
    setCanBack(navStack.current.length > 0);
    setCanFwd(fwdStack.current.length > 0);
  }, [view, remote, folder, everywhere]);
  const restoreScroll = () => {
    if (pendingTop.current == null) return;
    const t = pendingTop.current;
    for (const ms of [150, 600]) setTimeout(() => { const el = document.querySelector('main.grid, main.list'); if (el && t != null) el.scrollTop = t; }, ms);
    setTimeout(() => { pendingTop.current = null; }, 700);
  };
  const applyNav = (e) => {
    navRestoring.current = true;
    setEverywhere(e.everywhere);
    setView(e.view);
    if (e.view === 'library') {
      autoOk.current = false;
      const x = e.extra || {};
      setCategory(x.category || ''); setQuery(x.query || '');
      pendingTop.current = e.scroll || 0;
      setRemote(e.remote); setFolder(e.folder);
      restoreScroll();                        // also when the folder did not change (the list is already there)
    }
  };
  const [hop, setHop] = useState(0);   // goes up with every Back and Forward: a look then puts the page back as it was left
  const goBack = () => {
    const cur = navNow.current && navNow.current.state;
    const curKey = navNow.current && navNow.current.key;
    let prev = navStack.current.pop();
    // skip the app's own step into a game group's root folder ("PC Games" -> "PC1")
    while (prev && cur && prev.view === 'library' && cur.view === 'library' && prev.remote === cur.remote && prev.folder === '' && /^PC(VR)?\d$/.test(cur.folder || '') && navStack.current.length) prev = navStack.current.pop();
    setCanBack(navStack.current.length > 0);
    if (!prev) return;
    if (cur) { fwdStack.current.push(snapshot(cur, curKey)); setCanFwd(true); }
    applyNav(prev); setHop((n) => n + 1);
  };
  const goForward = () => {
    const next = fwdStack.current.pop();
    setCanFwd(fwdStack.current.length > 0);
    if (!next) return;
    const cur = navNow.current && navNow.current.state;
    if (cur) { navStack.current.push(snapshot(cur, navNow.current.key)); setCanBack(true); }
    applyNav(next); setHop((n) => n + 1);
  };
  useEffect(() => {
    const key = (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && String(e.key).toLowerCase() === 'k') { e.preventDefault(); setQsOpen(true); return; }   // quick search
      if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); goBack(); return; }
      if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); goForward(); return; }
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      // Keyboard (Nov 24 2026): / searches, Esc goes back (or leaves the search box), the arrow keys move between cards.
      const t = e.target;
      const typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      const open = document.querySelector('.overlay, .modal');     // a window on top handles its own Esc
      if (typing) { if (e.key === 'Escape' && !open && t.classList && t.classList.contains('search')) t.blur(); return; }
      if (e.key === '/') { const box = document.querySelector('input.search'); if (box) { e.preventDefault(); box.focus(); box.select(); } return; }
      if (e.key === 'Escape') { if (!open && canBack) { e.preventDefault(); goBack(); } return; }
      const dir = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.key];
      if (!dir || open) return;
      const cards = [...document.querySelectorAll('.card[tabindex], .lrow[tabindex]')].filter((c) => c.offsetParent);
      if (!cards.length) return;
      const box = (c) => { const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
      const i = cards.indexOf(document.activeElement);
      const next = i < 0 ? 0 : nearestCard(box(cards[i]), cards.map(box), dir);
      if (next == null || next === i) return;
      e.preventDefault();
      cards[next].focus();
      cards[next].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    const mouse = (e) => { if (e.button === 3) { e.preventDefault(); goBack(); } else if (e.button === 4) { e.preventDefault(); goForward(); } };
    window.addEventListener('keydown', key); window.addEventListener('mouseup', mouse);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('mouseup', mouse); };
  });
  const watchTitle = async (title) => {
    const t = String(title || '').trim();
    if (t.length < 2) return;
    const r = await api.watchAdd(t);
    say(r && r.ok && r.data ? (r.data.added && !r.data.alreadyInLibrary ? "We'll tell you when it arrives." : (r.data.message || 'Added to your watchlist.')) : ((r && r.error && r.error.message) || 'Could not add it to your watchlist'));
  };
  const [myMonth, setMyMonth] = useState('');
  // Year in review (Dec 17 2026): null = closed, '' = the year in season, or a year. The site says when one is ready for this member.
  const [yearOpen, setYearOpen] = useState(null);
  const [yirStatus, setYirStatus] = useState(null);
  const [yirBarOff, setYirBarOff] = useState(false);
  useEffect(() => { if (!api.myYearStatus) return undefined; let live = true;
    const check = () => api.myYearStatus().then((r) => { if (live && r && r.ok && r.data) setYirStatus(r.data.ready && r.data.year ? { year: Number(r.data.year) } : null); }).catch(() => { });
    const first = setTimeout(check, 4000); const tm = setInterval(check, 6 * 60 * 60 * 1000); return () => { live = false; clearTimeout(first); clearInterval(tm); }; }, []);
  const [friendReq, setFriendReq] = useState(0);
  const [friendsOn, setFriendsOn] = useState(false);   // the tab shows once the site says Friends is open for this member
  const [friendChat, setFriendChat] = useState('');
  const [friendUnread, setFriendUnread] = useState(0);   // unread messages from friends: the number on the tab, checked every minute
  useEffect(() => { let live = true; const check = () => api.friends && api.friends().then((r) => { if (live) { setFriendsOn(!!(r && r.ok && r.data && r.data.enabled)); if (r && r.ok && r.data) setFriendUnread(Number(r.data.unread) || 0); } });
    check(); const t = setInterval(check, 30 * 60 * 1000); return () => { live = false; clearInterval(t); }; }, []);
  useEffect(() => { if (!friendsOn || !api.friendUnread) return; let live = true;
    const check = () => api.friendUnread().then((r) => { if (live && r && r.ok && r.data) setFriendUnread(Number(r.data.total) || 0); });
    check(); const t = setInterval(check, 60 * 1000); return () => { live = false; clearInterval(t); }; }, [friendsOn]);
  const openInboxItem = (it) => {
    if (!it.readAt) markInbox([it.id]);
    const t = inboxTarget(it);
    if (!t) return;
    if (t.view === 'request-link') setPendingReq(t.id);
    else if (t.view === 'requests') { setOpenRequest(t.id || null); setView('requests'); }
    else if (t.view === 'library') { setView('library'); if (t.query) { setEverywhere(true); setQuery(t.query); } }
    else if (t.view === 'friends') { setFriendReq(t.request || 0); setFriendChat(t.chat || ''); setView('friends'); }
    else if (t.view === 'mymonth') { setMyMonth(t.month || ''); setView('mymonth'); }
    else if (t.view === 'yearreview') setYearOpen(t.year || '');
  };
  // A game a friend sent (Friends chat card): open its library with the title searched.
  const openSharedGame = (rem, title) => { goTo(rem, ''); setQuery(String(title || '')); };
  const goTo = (rem, path) => { setEverywhere(false); setView('library'); autoOk.current = !path; setQuery(''); setCategory(''); setRemote(rem); setFolder(path); };   // no path = the section's own list, one step in for the games
  const [patchQ, setPatchQ] = useState(null);
  const askPatch = (oldLabel, patch) => new Promise((resolve) => setPatchQ({ oldLabel, patch, resolve: (v) => { setPatchQ(null); resolve(v); } }));
  const [gate, setGate] = useState(null);
  // Controller buttons that go somewhere (gamepad.mjs): quick search, My List, Downloads, and the section before or after this one.
  const padGo = useRef(null);
  padGo.current = (where) => {
    if (!signedIn) return;
    if (where === 'search') { setQsOpen(true); return; }
    const show = (v) => { setEverywhere(false); setOwnPage(''); setView(v); };
    if (where === 'mylist' || where === 'downloads') { show(where); return; }
    const row = ['home', ...tabs.filter((x) => !quota.has(x)).map((x) => 's:' + x), 'mylist', 'requests', 'mygames', 'downloads', 'settings', ...(admin ? ['admin'] : [])];
    const at = row.indexOf(view === 'library' ? 's:' + remote : view);
    const next = row[((at < 0 ? 0 : at) + (where === 'next' ? 1 : -1) + row.length) % row.length];
    if (next.startsWith('s:')) openSection(next.slice(2)); else show(next);
  };
  useEffect(() => {
    let pad = null, live = true; const set = (e) => { if (pad) pad.setEnabled(e.detail !== false); };
    window.addEventListener('native-controller', set);
    api.getSettings().catch(() => null).then((s) => { if (!live) return; pad = startController({ look: api.padLook, go: (w) => padGo.current(w) }); if (s && s.useController === false) pad.setEnabled(false); });
    return () => { live = false; window.removeEventListener('native-controller', set); if (pad) pad.stop(); };
  }, []);
  const acked = useRef(new Set());
  const ask = (spec) => new Promise((resolve) => { const g = { spec, skip: false, resolve: (v) => { setGate(null); if (v && spec.skipKey && g.skip) { try { localStorage.setItem(spec.skipKey, dayKey()); } catch (e) { } } resolve(v); } }; setGate(g); });
  const bandwidthNotice = async () => {
    let skipped = false; try { skipped = localStorage.getItem('bandwidthNoticeSkipDay') === dayKey(); } catch (e) { }
    return skipped || ask({ title: 'Please read - bandwidth matters', skipKey: 'bandwidthNoticeSkipDay', ok: 'OK',
      body: html`<div class="notice-body"><h3>We pay for the bandwidth</h3><p>Downloading the same game over and over won't fix anything, and every extra copy is one that someone else now can't grab.</p><ul><li>Download the whole game, not one file at a time.</li><li>Turn on Auto-extract in Settings, or extract with 7-Zip.</li><li>If a game gives you trouble, ask for help first in the Telegram before downloading again.</li><li>Don't delete anything until you're sure the game works.</li></ul></div>` });
  };
  // Same order as the website: bandwidth reminder, then (for apps) the PC Apps notice or (for the rest) the README, which must be accepted once per session.
  const passGates = async (path, remote, noBandwidth) => {
    if (!noBandwidth && !(await bandwidthNotice())) return false;
    if (remote === 'Pirated PC Apps') return ask({ title: 'READ THIS BEFORE DOWNLOADING PC APPS', image: 'https://www.armgddnbrowser.com/PC_Apps_Modal.jpg', copyPw: true });
    const r = await api.readme(remote, path);
    const d = r.ok ? r.data : null;
    if (d && d.found && d.contentHash && !acked.current.has(d.contentHash)) {
      const yes = await ask({ title: 'READ THIS BEFORE DOWNLOADING THE GAME', text: d.content + (d.truncated ? '\n\n[README PREVIEW TRUNCATED]' : ''), ok: 'I have read it, continue' });
      if (!yes) return false;
      acked.current.add(d.contentHash);
    }
    return true;
  };
  // Only the update patch inside a game folder: "Yes, I have it" in the patch question, and My Games › Update with the patch.
  const downloadPatch = async (remote, gamePath, patch) => {
    const pp = gamePath + '/' + patch;
    if (!(await passGates(pp, remote))) { say('Download cancelled'); return false; }
    const r2 = await api.download(remote, pp);
    if (r2.ok) { say('Download started: ' + cleanTitle(patch)); setView('downloads'); } else say(r2.error.message || 'Could not start the download');
    return !!r2.ok;
  };
  const browseInto = (item) => { recordVisit(item, ctxRemote(item), ctxFolder(item)); goTo(ctxRemote(item), itemPath(item)); };
  const startDownload = async (item) => {
    const remote = ctxRemote(item);
    const path = itemPath(item);
    if (isStarfieldTarget(path) && !(await ask({ title: 'Starfield', text: `${item.name} is not available for auto extraction.\n\nContinue without auto-extract?`, ok: 'Continue' }))) { say('Download cancelled'); return; }
    let patchSkip = null;
    if (item.isDir && mayHavePatchQuestion(item.name)) {
      const kids = await api.browse(remote, path);
      const patches = kids.ok ? ((kids.data && kids.data.files) || []).map((f) => String(f.name || '')).filter(isPatchFolder) : [];
      for (const patch of patches) {
        const answer = await askPatch(patchOldRepackLabel(item.name, patch), patch);
        if (answer === null) { say('Download cancelled'); return; }
        if (answer === 'yes') { await downloadPatch(remote, path, patch); return; }
      }
      if (patches.length) patchSkip = patches;   // "no" to every patch: the whole game folder, minus the patches
    }
    if (!(await passGates(path, remote))) { say('Download cancelled'); return; }
    const r = patchSkip ? await api.downloadBatch(remote, [path], patchSkip) : await api.download(remote, path);
    if (r.ok) { say('Download started: ' + cleanTitle(item.name)); setView('downloads'); }
    else say(r.error.kind === 'auth' ? 'Sign in again to download.' : (r.error.message || 'Could not start the download'));
  };
  // My List > Download all: choose, read each README once, then start them one after another. An update patch folder for an older repack is left out.
  const downloadAllMine = async () => {
    const items = notDownloadedYet(myListNow.current, (downloads || []).map((d) => d.name)).slice().reverse();
    const picked = { current: new Set(items.map((e, i) => i).slice(0, ALL_AT_ONCE)) };
    if (!items.length || !(await ask({ title: tr('Download all of My List'), ok: tr('Download'), body: html`<${DownloadAllPick} items=${items} picked=${picked} />` }))) return;
    const chosen = items.filter((e, i) => picked.current.has(i));
    if (!chosen.length || !(await bandwidthNotice())) return;
    let started = 0, apps = false; const failed = [];
    for (const e of chosen) {
      const path = e.path || e.name;
      try {
        if (isStarfieldTarget(path) && !(await ask({ title: 'Starfield', text: `${e.name} is not available for auto extraction.\n\nContinue without auto-extract?`, ok: 'Continue' }))) continue;
        if (!(e.remote === 'Pirated PC Apps' && apps) && !(await passGates(path, e.remote, true))) continue;
        if (e.remote === 'Pirated PC Apps') apps = true;
        let skip = [];
        if (mayHavePatchQuestion(e.name)) { const kids = await api.browse(e.remote, path); if (kids.ok) skip = ((kids.data && kids.data.files) || []).map((f) => String(f.name || '')).filter(isPatchFolder); }
        const r = skip.length ? await api.downloadBatch(e.remote, [path], skip) : await api.download(e.remote, path);
        if (r && r.ok) started++; else { failed.push(cleanTitle(e.name)); if (r && r.error && r.error.kind === 'auth') break; }
      } catch (x) { failed.push(cleanTitle(e.name)); }
    }
    if (started) setView('downloads');
    if (started || failed.length) say(tr('Downloads started: {n}.', { n: started }) + (failed.length ? ' ' + tr('Could not start: {list}.', { list: failed.slice(0, 3).join(', ') + (failed.length > 3 ? '…' : '') }) : ''));
  };
  useEffect(() => {
    let live = true;
    const tick = async () => {
      const [r, h] = await Promise.all([api.downloads(), api.history()]);
      if (!live) return;
      const active = r.ok ? (r.data || []) : [];
      const ids = new Set(active.map((d) => d.id));
      // remotePath (+ the section, actualRemote, for 3D, Apps and the like): finished rows find their cover art by where the title sits in the library
      // (downloadPlace); without them the art vanished once a download left the live list (Nov 24 2026).
      const done = (Array.isArray(h) ? h : []).filter((d) => d && !ids.has(d.id)).slice(0, 30)
        .map((d) => ({ id: d.id, name: d.name, status: d.status || 'completed', progress: 100, totalSize: d.totalSize, downloadedSize: d.totalSize, remotePath: d.remotePath || '', resumeRemote: d.actualRemote || '', resumePath: d.actualRemote ? (d.remotePath || '') : '', didCheck: d.didCheck, checkOk: d.checkOk, didExtract: d.didExtract, planUnpack: d.planUnpack, setupFound: !!d.setupRel, setupOpened: d.setupOpened === true, setupExit: d.setupExit || null, extractionError: d.extractionError || '', endTime: d.endTime || '' }));
      setDownloads([...done.reverse(), ...active]);   // oldest first; the list is shown newest first
    };
    tick(); const t = setInterval(tick, 1500);
    return () => { live = false; clearInterval(t); };
  }, []);
  const activeCount = downloads.filter(isActiveDownload).length;
  const runningCount = downloads.filter(isRunningDownload).length;   // paused downloads do not hold up an update
  // "Update automatically" (Settings): only the classic window ever acted on it (Nov 24 2026). With an update waiting and nothing running
  // for 15 s, install it the same way the update bar does.
  const autoUpdateTried = useRef(false);
  useEffect(() => {
    if (!updateInfo || updating || runningCount > 0 || autoUpdateTried.current) return;
    let live = true;
    const t = setTimeout(async () => {
      try {
        const st = await api.getSettings();
        if (live && st && st.autoUpdate && !autoUpdateTried.current) { autoUpdateTried.current = true; installUpdate(); }
      } catch (e) { }
    }, 15000);
    return () => { live = false; clearTimeout(t); };
  }, [updateInfo, updating, runningCount]);
  const pageLabel = view === 'library' ? (everywhere ? 'Search everywhere' : (remote || 'Library')) : ({ home: 'Home', tools: 'Tools', settings: 'Settings', wiki: 'Wiki', mylist: 'My List', requests: 'Requests', badges: 'Badges', mymonth: 'My month', friends: 'Friends', downloads: 'Downloads', admin: 'Admin', inbox: 'Inbox' }[view] || '');
  const prevActive = useRef(0); const [pulse, setPulse] = useState(false);
  useEffect(() => { if (activeCount > prevActive.current) { setPulse(true); const id = setTimeout(() => setPulse(false), 1700); prevActive.current = activeCount; return () => clearTimeout(id); } prevActive.current = activeCount; }, [activeCount]);
  const autoOk = useRef(true);   // step into the library folder when a tab is opened, but not when the member clicks back to the top

  const fail = (e) => { setError(e || { message: 'Something went wrong' }); setItems([]); };
  const boot = async (afterSignIn) => {
    setError(null);
    const s = await api.status();
    setStatus(s.ok ? s.data : { signedIn: false });
    if (!s.ok || !s.data.signedIn) return;
    const r = await api.remotes();
    // A saved sign-in the site no longer accepts (expired): sign out here so the sign-in screen comes back, instead of empty pages.
    if (!r.ok && r.error && (r.error.kind === 'auth' || r.error.status === 401)) { try { await api.logout(); } catch (e) { } setExpired(true); setStatus({ signedIn: false }); return; }
    if (!r.ok) return fail(r.error);
    setExpired(false); setLeftGroup(false);
    const t = tabsFrom(r.data.remotes); setTabs(t); if (t.length) setRemote(t[0]);
    try { setQuota(quotaTabs(r.data.remoteStatus)); } catch (e) { }
    // Owners and admins get an Admin tab; the site answers 403 to everyone else, so nobody else ever sees it.
    let adminOk = false;
    try { const a = await api.adminGet('stats', {}); if (a && a.ok && a.data && (a.data.role === 'owner' || a.data.role === 'admin')) { adminOk = true; setAdmin({ role: a.data.role, canManage: !!a.data.canManageRequests }); } } catch (e) { }
    // The website copies each member's preferences to the server; the first time here they come over by themselves, and later visits only add
    // new My List entries. Nothing for the member to do. They are read first, because they also say whether the member has seen the intro.
    let pulled = null;
    let staffNow = adminOk;
    try { const pr = await api.prefs(); if (pr.ok && pr.data && pr.data.prefs) pulled = pr.data; if (pr.ok && pr.data && pr.data.isStaff) staffNow = true; } catch (e) { }
    // Current staff as Tulip lists them, or an owner or admin (Harbor used to be limited to them; it is for everyone since 6.9.0).
    setStaffOk(staffNow);
    setRolesKnown(true);
    // The lightning reveal: a welcome for the first sign-in here (see introDecision); not for anyone already signed in when the window opens, and
    // not for anyone who has seen it on the website. Never in a screenshot run.
    try {
      const d = introDecision({
        afterSignIn: !!afterSignIn, seenHere: localStorage.getItem('native.lightningSeen') === '1', off: localStorage.getItem('native.lightningOff') === '1',
        quiet: !!api.quiet, seenOnWebsite: !!(pulled && pulled.prefs && pulled.prefs.introSeen === true)
      });
      if (d.markSeen) localStorage.setItem('native.lightningSeen', '1');
      if (d.play) mountLoginLightning();
    } catch (e) { }
    try {
      if (pulled) {
        const seen = Number(localStorage.getItem('native.prefsPulled') || 0);
        const stamp = Number(pulled.updatedAt) || 1;
        if (stamp > seen) {
          const n = normalizePrefs(pulled.prefs);
          if (!n.error) { applyPrefs(n, true, seen > 0); localStorage.setItem('native.prefsPulled', String(stamp)); }
        }
      }
    } catch (e) { }
    listSync.current.run();
  };
  useEffect(() => { boot(); }, []);
  useEffect(() => {
    if (!remote) return;
    let live = true; const myKey = remote + '|' + folder; setError(null);
    // Dec 14 2026: a list cut off on the way (a network that resets long connections) left this spinning for ever. Any failure, an
    // empty answer or a throw now ends the loading with a message and a Try again button.
    const failed = (e) => { if (!live) return; setError(e || { message: 'Something went wrong' }); setItems([], myKey); };
    api.browse(remote, folder).then((r) => {
      if (!live) return;
      if (!r || !r.ok) { failed(r && r.error); return; }
      const files = r.data && r.data.files;
      if (!Array.isArray(files)) { failed({ kind: 'network', message: 'The list did not arrive in full. Try again in a minute.' }); return; }
      const into = folder === '' && autoOk.current ? autoEnter(remote, files) : null;
      if (into) { setFolder(into); return; }
      setItems(visibleItems(remote, folder, files), myKey);
      restoreScroll();
      if (pendingScroll.current) { const n = pendingScroll.current; pendingScroll.current = ''; setTimeout(() => { const el = [...document.querySelectorAll('.card')].find((c) => c.getAttribute('title') === n); if (el) el.scrollIntoView({ block: 'center' }); }, 400); }
    }).catch((e) => failed({ message: (e && e.message) || 'Something went wrong' }));
    return () => { live = false; };
  }, [remote, folder, browseTry]);

  const cats = useMemo(() => categoryCounts(items || [], remote), [items, remote]);
  const catNow = categoryInUse(cats, category);
  const vrModsHere = everywhere ? 0 : vrModCount(cats, remote);
  const [batchOn, setBatchOn] = useState(false);
  const [picked, setPicked] = useState(() => new Set());
  useEffect(() => { setBatchOn(false); setPicked(new Set()); }, [remote, folder]);
  const shown = useMemo(() => filterAndSort(filterByCategory(items || [], catNow, remote), { query, sort, reverse }), [items, query, sort, reverse, catNow, remote]);
  // New since your last visit (George, Dec 4 2026): the time this folder was last opened is the baseline for the whole visit; opening it stores now.
  const seenKey = remote + '|' + folder;
  const [seenBase, setSeenBase] = useState({});
  const [newOnly, setNewOnly] = useState(false);
  useEffect(() => {
    setNewOnly(false);
    if (!remote || view !== 'library') return;
    let all = {};
    try { all = parseSeen(localStorage.getItem(SEEN_KEY)); } catch (e) { }
    const prev = all[seenKey] || 0;
    setSeenBase((b) => (seenKey in b ? b : { ...b, [seenKey]: prev }));
    all[seenKey] = Date.now();
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(parseSeen(JSON.stringify(all)))); } catch (e) { }
  }, [seenKey, view]);
  const newBase = seenBase[seenKey] || 0;
  const newCount = useMemo(() => countNew(shown, newBase), [shown, newBase]);
  const listed = newOnly && newCount ? shown.filter((it) => isNewSince(it, newBase)) : shown;
  // A new order or filter starts at the top of the list. The list kept its scroll position, so after picking "Added" members landed
  // in the middle of the new order and thought it was not sorted (Onyx and George, 7.0.0). Back/Forward still restore their own spot.
  useEffect(() => {
    if (pendingTop.current != null) return;
    const el = document.querySelector('main.grid, main.list');
    if (el) el.scrollTop = 0;
  }, [sort, reverse, category, query]);
  const crumbs = crumbsFor(remote, folder);
  const batchOk = !everywhere && view === 'library' && items !== null && batchEligible(remote, crumbs.items.length, shown.length);
  const batchActive = batchOk && batchOn;
  const itemKeyOf = (it) => itemPath(it);
  const setBatch = (on) => { setBatchOn(on); setPicked(on ? new Set(shown.filter((it) => !isPatchFolder(it.name)).map(itemKeyOf)) : new Set()); };
  const togglePick = (it) => { const k = itemKeyOf(it); const n = new Set(picked); if (n.has(k)) n.delete(k); else n.add(k); setPicked(n); };
  const allPicked = shown.length > 0 && shown.every((it) => picked.has(itemKeyOf(it)));
  const startBatch = async () => {
    const rem = remote;
    const paths = batchPaths([...picked]);
    if (!paths.length) { say('Nothing selected'); return; }
    if (paths.length > 50) { say('Select 50 items or fewer at a time'); return; }
    const star = paths.find((p) => isStarfieldTarget(p));
    if (star && !(await ask({ title: 'Starfield', text: `${star.split('/').pop()} is not available for auto extraction.\n\nContinue without auto-extract?`, ok: 'Continue' }))) { say('Download cancelled'); return; }
    for (let i = 0; i < paths.length; i++) { if (!(await passGates(paths[i], rem, i > 0))) { say('Download cancelled'); return; } }
    const r = await api.downloadBatch(rem, paths, []);
    if (r.ok) { say('Started ' + paths.length + ' item' + (paths.length === 1 ? '' : 's')); setBatch(false); setView('downloads'); } else say(r.error.message || 'Could not start the batch download');
  };
  useEffect(() => {
    if (remote !== 'Comics' || bundles) return;
    let live = true;
    api.comicBundles().then((r) => { if (live) setBundles(r && r.ok && r.data && Array.isArray(r.data.bundles) ? r.data.bundles : []); }).catch(() => { if (live) setBundles([]); });
    return () => { live = false; };
  }, [remote]);
  // One click: every series of a publisher's collection that is in this list, as one batch.
  const downloadBundle = async (b) => {
    const paths = b.present;
    for (let i = 0; i < paths.length; i++) { if (!(await passGates(paths[i], 'Comics', i > 0))) { say('Download cancelled'); return; } }
    const r = await api.downloadBatch('Comics', paths, []);
    if (r.ok) { say('Started ' + b.title); setView('downloads'); } else say(r.error.message || 'Could not start the download');
  };
  // The publisher collections are the first rows of the Comics list itself, so they scroll with it (just under the Komga box).
  const showBundles = view === 'library' && remote === 'Comics' && !everywhere && !folder && !query && items !== null;
  const signIn = async () => { await api.login(); boot(true); };

  // Looks (docs/LOOKS.md): whole-App designs from the site, drawn in a closed frame. The look follows the App's own page, list and downloads; what it
  // asks for is done by the same functions the buttons use, so every notice and rule stays the same.
  const [looks, setLooks] = useState([]);
  const [lookId, setLookId] = useState(() => { const id = lsRaw(LOOK_KEY) || ''; if (id && lsRaw(TRYING_KEY) === id) { try { localStorage.removeItem(LOOK_KEY); localStorage.removeItem(TRYING_KEY); } catch (e) { } return ''; } return id; });
  const [lookNo, setLookNo] = useState(0);
  const [ownPage, setOwnPage] = useState('');   // the App's own version of a page the look draws, asked for from the look
  const chooseLook = (id) => { setLookId(id); setLookOpen(null); try { if (id) localStorage.setItem(LOOK_KEY, id); else localStorage.removeItem(LOOK_KEY); } catch (e) { } if (id) { setOwnPage(''); if (!LOOK_VIEWS.includes(view)) setView('home'); } };
  useEffect(() => {
    if (!signedIn || !rolesKnown || typeof api.looks !== 'function') { setLooks([]); return undefined; }
    let live = true;
    const check = () => api.looks().then((r) => { if (live && r && r.ok && r.data && Array.isArray(r.data.looks)) setLooks(r.data.looks); }).catch(() => { });
    check(); const t = setInterval(check, 60 * 60 * 1000);
    return () => { live = false; clearInterval(t); };
  }, [signedIn, rolesKnown]);
  const lookThere = !!lookId && looks.some((l) => l.id === lookId);
  const lookNewest = lookThere ? looks.find((l) => l.id === lookId).n : 0;   // a newer version of the look in use replaces it without a restart
  useEffect(() => {
    if (!lookThere) { setLookOpen(null); return undefined; }
    if (lookOpen && lookOpen.id === lookId && lookOpen.n >= lookNewest) return undefined;
    let live = true;
    api.lookOpen(lookId).then((r) => { if (!live) return; if (r && r.ok) { if (lookOpen && lookOpen.id === lookId && r.data.n <= lookOpen.n) return; setLookLight(lookIsLight(lookId)); setLookOpen(r.data); setLookNo((n) => n + 1); } else say((r && r.error && r.error.message) || tr('This look could not be opened.')); }).catch(() => { if (live) say(tr('This look could not be opened.')); });
    return () => { live = false; };
  }, [lookThere, lookId, lookNewest]);
  useEffect(() => { setOwnPage((p) => (p === view ? p : '')); }, [view]);
  const lookOn = !!lookOpen && signedIn && LOOK_VIEWS.includes(view) && ownPage !== view;
  const lookBook = useRef(null); if (!lookBook.current) lookBook.current = keyBook();
  const [homeGames, setHomeGames] = useState(null);
  const [homeErr, setHomeErr] = useState('');
  const [homeTry, setHomeTry] = useState(0);
  useEffect(() => {
    if (!lookOpen || view !== 'home') return undefined;
    let live = true; setHomeErr('');
    allGames().then((l) => { if (live) setHomeGames(l); }).catch((e) => { if (live) setHomeErr(e.message || 'Something went wrong'); });
    return () => { live = false; };
  }, [!!lookOpen, view, homeTry]);
  // Home's own lists, for the look's filter: trending, Game Radar and Hidden Gems.
  const [lookHome, setLookHome] = useState(null);
  useEffect(() => {
    if (!lookOpen || view !== 'home') return undefined;
    let live = true; const got = (p) => p.then((r) => (r && r.ok && r.data) || {}).catch(() => ({}));
    Promise.all([got(api.trending()), got(api.gems()), got(api.appProgress())]).then(([t, g, p]) => { if (live) setLookHome({ trend: t.windows || {}, gems: Array.isArray(g.items) ? g.items : [], progress: p }); });
    return () => { live = false; };
  }, [!!lookOpen, view]);
  const [lookQuery, setLookQuery] = useState('');
  const [lookPop, setLookPop] = useState(null);   // a text file or the PC Apps password, asked for from the look: { read: { remote, path, name } } or { password: true }
  const lookItems = !lookOpen ? null : view === 'home' ? homeGames : view === 'mylist' ? myList.slice().reverse().map((e) => ({ ...e, isDir: true, _remote: e.remote, _folder: String(e.path || e.name).split('/').slice(0, -1).join('/') })) : view === 'library' ? items : null;
  const lookSrc = view === 'home' ? homeGames : view === 'library' ? items : null;
  const lookRowsOf = (list) => titleRows(list, { remote, folder, tr, book: lookBook.current, inList: (it, r, f) => myListHas(myList, r, [f, it.name].filter(Boolean).join('/')) });
  const lookTitles = useMemo(() => (lookItems ? lookRowsOf(lookItems) : null), [!!lookOpen, view, lookSrc, myList]);
  const lookFilters = useMemo(() => {
    if (!lookOpen) return null;
    if (view === 'library' && items) { const list = categoryFilters(items, { remote, folder, book: lookBook.current, tr, newBase }); return list.length ? { all: tr('All categories'), list } : null; }
    if (view !== 'home' || !homeGames || !lookHome) return null;
    const find = homeFinder(homeGames), rows = (l) => { const seen = new Set(); return lookRowsOf(l.map(find).filter((it) => { const k = it && it._remote + '|' + it._folder + '|' + it.name; return it && !seen.has(k) && seen.add(k); })); };
    const day = Math.floor(Date.now() / 86400000), noise = (k, w) => { let h = day; for (const c of w + k) h = (h * 31 + c.charCodeAt(0)) | 0; return ((h >>> 0) % 10007) / 10007; };
    const win = (w) => rankTrending(lookHome.trend[w], { limit: 30 });
    const radar = radarPicks({ trending: lookHome.trend, history: radarHistory, myList, related: lookHome.progress.relatedCandidates, downloads: lookHome.progress.downloads, dismissed: lsGet('native.radarDismissed', []), seen: new Set(), offset: 0, noise }).slice(0, 30);
    const at = new Map(homeGames.map((g) => [g._remote + '|' + g.name, g]));   // the library's own entry where there is one: it has the online fix and the dates
    const list = [['recent', tr('Recently viewed'), lookRowsOf(recentViewed.map((e) => at.get(e._remote + '|' + e.name) || e))], ['week', tr('Trending, 7 days'), rows(win('week'))], ['month', tr('Trending, 30 days'), rows(win('month'))], ['radar', tr('Game Radar'), rows(radar.map((r) => ({ ...r, remote: radarGroup(r.remote) || r.remote, coverUrl: r.coverArt && r.coverArt.cover && r.coverArt.cover.url })))], ['gems', tr('Hidden Gems'), rows(lookHome.gems)]];
    return { all: tr('All games'), list: list.filter((x) => x[2].length).map(([id, name, r]) => ({ id, name, rows: r })) };
  }, [!!lookOpen, view, lookSrc, lookHome, myList, newBase, recentViewed]);
  const lookFound = useMemo(() => (lookOpen && lookQuery ? { q: lookQuery, rows: index ? lookRowsOf(searchEverywhere(index, lookQuery, 200)) : null } : null), [!!lookOpen, lookQuery, index, myList]);
  const lookCrumbs = view === 'library' ? crumbsFor(remote, folder).items.map((c) => c.label) : [];
  const lookErr = view === 'home' ? homeErr : view === 'library' && error ? String(error.message || '') : '';
  const lookSections = tabs.map((x) => (quota.has(x) ? { id: x, full: 1 } : { id: x }));
  const catalogueNote = tr("Some albums and comic collections may be missing tracks or issues that haven't been sourced yet. If you'd like to contribute, please contact Old Man of the Hills. Some releases are left out on purpose (remixes, live versions, compilations and the like), so these lists are not a complete or official catalogue.");   // over the Music and Comics lists, and in a look
  const lookTip = view !== 'library' ? '' : remote === '3D Printer Models' ? tr('Heads up:') + ' ' + tr("many 3D printer models don't have a cover picture yet. Missing covers in this section are expected and are not a bug; pictures are being added as we go.") : (remote === 'Music' || remote === 'Comics') && !noticeOff ? catalogueNote : '';
  // The speed limit for a look's Downloads page, read each time it opens (Settings may have changed it).
  const [lookLimit, setLookLimit] = useState(null);
  useEffect(() => { if (!lookOpen || view !== 'downloads') return; let live = true; api.getSettings().then((r) => { if (live) setLookLimit(Number(r && r.maxDownloadSpeedMBps) || 0); }).catch(() => { }); return () => { live = false; }; }, [!!lookOpen, view, ownPage]);
  const lookPlaceText = JSON.stringify({ view, section: view === 'library' ? remote : '', crumbs: lookCrumbs, sections: lookSections, shape: lookShape(remote, view), error: lookErr, canBack, canFwd, hop, tip: lookTip, saved: myList.length, active: activeCount,
    all: lookOpen && view === 'mylist' ? notDownloadedYet(myList, (downloads || []).map((d) => d.name)).length : 0, limit: view === 'downloads' ? lookLimit : null });
  const lookPlace = useMemo(() => JSON.parse(lookPlaceText), [lookPlaceText]);
  const lookDlText = lookOpen ? JSON.stringify(downloadRows(downloads, { book: lookBook.current, platform: api.platform, speed: (d) => (d.totalSpeed ? localUnit(d.totalSpeed) : formatSpeed(d.speed)) })) : '[]';
  const lookDls = useMemo(() => JSON.parse(lookDlText), [lookDlText]);
  const lookDlArt = useListingCovers(lookOpen ? downloads.map((d) => { const w = downloadPlace(d); return w ? { key: d.id, ...w, collection: true } : null; }).filter(Boolean) : []);
  const lookCovered = !!(lookPop || details || preview || qsOpen || patchQ || gate || watchOpen || whatsNew || askReports || yearOpen !== null);
  const lookCover = (k) => { const v = lookBook.current.get(k); if (!v) return ''; return coverSrc(v.download ? lookDlArt[v.download.id] : coverOf(v.remote, v.folder, v.item)); };
  const openSection = (id) => { if (tabs.includes(id) && !quota.has(id)) { setEverywhere(false); setCategory(''); setOwnPage(''); setView('library'); autoOk.current = true; setRemote(id); setFolder(''); setQuery(''); } };
  const lookAsk = (m, reply) => {
    const v = m.k ? lookBook.current.get(m.k) : null;
    if (m.k && !v) return;
    const it = v && v.item ? { ...v.item, _remote: v.remote, _folder: v.folder } : null;
    if (m.t === 'view') { setEverywhere(false); setOwnPage(''); setView(m.view); }
    else if (m.t === 'mode') setLookLight(m.light);
    else if (m.t === 'page') { setOwnPage(LOOK_VIEWS.includes(m.view) ? m.view : ''); if (m.view === 'mymonth') setMyMonth(''); setView(m.view); }
    else if (m.t === 'section') openSection(m.id);
    else if (m.t === 'up') { const c = crumbsFor(remote, folder); if (m.i < c.items.length) { autoOk.current = false; setFolder(m.i < 0 ? c.root : c.items[m.i].path); } }
    else if (m.t === 'back') { if (canBack) goBack(); }
    else if (m.t === 'forward') { if (canFwd) goForward(); }
    else if (m.t === 'watch') watchTitle(m.q);
    else if (m.t === 'watchlist') setWatchOpen(true);
    else if (it && m.t === 'read') { if (isReadableText(it)) setLookPop({ read: { remote: v.remote, path: [v.folder, it.name].filter(Boolean).join('/'), name: it.name } }); }
    else if (it && m.t === 'password') { if (isPasswordFolder(v.remote, v.folder, it)) setLookPop({ password: true }); }
    else if (it && m.t === 'goto') { const st = stubNotice(v.remote, v.folder, it); if (st) goTo(st.remote, st.folder); }
    else if (m.t === 'retry') { if (view === 'home') setHomeTry((n) => n + 1); else { setError(null); setItems(null); setBrowseTry((n) => n + 1); } }
    else if (m.t === 'anim') toggleAnim();
    else if (m.t === 'speed') { setLookLimit(m.n); api.saveSettings({ maxDownloadSpeedMBps: m.n }).catch(() => { }); }
    else if (m.t === 'downloadall') { if (!lookCovered && view === 'mylist') downloadAllMine(); }
    else if (it && m.t === 'copylink') { if (canLink(v.remote, it)) copyLink(it); }
    else if (m.t === 'find') { setLookQuery(m.q.length >= 2 ? m.q : ''); if (m.q.length >= 2) setWantIndex(true); }
    else if (it && m.t === 'title') { const facts = titleFacts(v, (n) => (n ? new Date(n).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '')); if (it.isDir && facts.dl) noteRecent({ ...it, _remote: v.remote, _folder: v.folder }); reply({ t: 'facts', k: m.k, v: facts }); }
    else if (it && m.t === 'open') { if (it.isDir) browseInto(it); }
    else if (it && m.t === 'details') { if (it.isDir) setDetails(it); }
    else if (it && m.t === 'list') { if (it.isDir) toggleList(it); }
    else if (it && m.t === 'download') { if (!lookCovered && canDownload(v.remote, v.folder, it) && !stubNotice(v.remote, v.folder, it)) startDownload(it); }
    else if (v && v.download && m.t === 'dl') { const d = v.download; if (downloadActions(d, api.platform).includes(m.act)) { if (m.act === 'openSetup') openSetupFor(d); else api[m.act](d.id); } }
  };

  if (status && !status.signedIn) return html`<${LoginScreen} expired=${expired} left=${leftGroup} onSignIn=${signIn} />`;
  return html`<div class=${'shell' + (lookOpen ? ' looks' : '') + (lookOn ? ' lookon' : '')}>
    ${lookOpen ? html`<${LookBar} full=${html`<${FullScreenButton} plain=${true} />`} name=${lookOpen.name} looks=${looks} id=${lookId} onLook=${chooseLook} onNormal=${() => chooseLook('')} onLogout=${logout} current=${lookOn ? '' : view}
      onPage=${(v) => { if (v === 'mymonth') setMyMonth(''); if (v === 'friends') { setFriendReq(0); setFriendChat(''); } setView(v); }}
      onSection=${(v) => { if (v.startsWith('s:')) openSection(v.slice(2)); else { setEverywhere(false); setOwnPage(''); setView(v); } }}
      sections=${lookOn ? null : [['home', tr('Everything')], ...tabs.map((x) => ['s:' + x, x, 0, quota.has(x)]), ['mylist', tr('My List'), myList.length], ['downloads', tr('Downloads'), activeCount]]}
      promo=${promoNow.pill ? { name: promo.text.name, title: promo.text.name + (promo.text.line ? ': ' + promo.text.line : '') + ' (opens in your browser)', onClick: visitPromo } : null}
      pages=${[['mygames', 'My Games'], ['requests', 'Requests'], ...(friendsOn ? [['friends', 'Friends', friendUnread]] : []), ['inbox', 'Inbox', unreadCount(inbox)], ['tools', 'Tools'], ['wiki', 'Wiki'], ['badges', 'Badges'], ['mymonth', 'My month'], ['settings', 'Settings'], ...(admin ? [['admin', 'Admin']] : [])]} />` : ''}
    <div class="banner">
      <div class="header-stars"><div class="header-star header-star-1"></div><div class="header-star header-star-2"></div><div class="header-star header-star-3"></div></div>
      <div class="banner-actions">
        <button class="dbtn" title="Turn the moving effects on or off" onClick=${toggleAnim}>\u2728 ${tr(animOn ? 'Animations on' : 'Animations off')}</button>
        <${FullScreenButton} />
      <select class="themesel modesel" title="Dark, Light, or System (follows this computer's setting)" value=${themeSel.mode} onChange=${(e) => chooseMode(e.target.value)}>${THEME_MODES.map(([k, l, i]) => html`<option value=${k}>${i} ${l}</option>`)}</select>
      <select class="themesel" title=${shownMode === 'light' ? 'Theme (light themes)' : 'Theme (dark themes)'} value=${lookOpen ? 'look:' + lookOpen.id : themeChoice} onChange=${(e) => { const v = e.target.value; if (v.startsWith('look:')) chooseLook(v.slice(5)); else { chooseLook(''); chooseTheme(v); } }}>${themesForMode(THEMES, shownMode).map(([k, l, i]) => html`<option value=${k}>${i} ${l}</option>`)}${looks.length ? html`<optgroup label=${tr('Whole new designs')}>${looks.map((l) => html`<option value=${'look:' + l.id}>${l.name}</option>`)}</optgroup>` : ''}</select>
        ${status && status.signedIn ? html`<button class="dbtn" title="Sign out of this PC" onClick=${logout}>Logout</button>` : ''}
      </div>
      <div class="banner-credit"><div class="fire-particles"><i class="flame"></i><i class="flame"></i><i class="flame"></i><i class="flame"></i><i class="flame"></i><i class="flame"></i><i class="flame"></i><i class="flame"></i></div><span class="fire-text">Created by Old Man of the Hills v${(status && status.version) || ''}</span></div>
      <img class="banner-logo" src="skull-logo.png" alt="ARMGDDN" />
      <div class="banner-text"><h1>ARMGDDN APP</h1><p>Secure Multi-Remote Game Browser</p></div>
    </div>
    <header class="topbar">
      <button class=${view === 'home' ? 'tab on' : 'tab'} onClick=${() => setView('home')}>Home</button>
      <nav>${tabs.map((t) => html`<button class=${(view === 'library' && !everywhere && t === remote ? 'tab on' : 'tab') + (quota.has(t) ? ' quota' : '')} title=${quota.has(t) ? 'This section has used up its download quota. Try again later (it usually resets within 24 hours).' : ''} disabled=${quota.has(t)} onClick=${() => { setEverywhere(false); setCategory(''); setView('library'); autoOk.current = true; setRemote(t); setFolder(''); setQuery(''); }}>${t}</button>`)}</nav>
      <button class=${view === 'tools' ? 'tab on' : 'tab'} title="Only what I'm missing, Komga" onClick=${() => setView('tools')}>Tools</button>
      <button class=${view === 'settings' ? 'tab on' : 'tab'} title="Settings" onClick=${() => setView('settings')}>Settings</button>
      <button class=${view === 'wiki' ? 'tab on' : 'tab'} onClick=${() => setView('wiki')}>Wiki</button>
      <button class=${view === 'mylist' ? 'tab on' : 'tab'} onClick=${() => setView('mylist')}>My List${myList.length ? html` <span class="badge">${myList.length}</span>` : ''}</button>
      <button class=${view === 'requests' ? 'tab on' : 'tab'} onClick=${() => setView('requests')}>Requests</button>
      <button class=${view === 'badges' ? 'tab on' : 'tab'} title="Your badge collection" onClick=${() => setView('badges')}>Badges</button>
      <button class=${view === 'mymonth' ? 'tab on' : 'tab'} title="Your month in review: your games, hours and badges" onClick=${() => { setMyMonth(''); setView('mymonth'); }}>My month</button>
      ${friendsOn || view === 'friends' ? html`<button class=${view === 'friends' ? 'tab on' : 'tab'} title="Your friends, their messages and friend requests" onClick=${() => { setFriendReq(0); setFriendChat(''); setView('friends'); }}>Friends${friendUnread ? html` <span class="chip fchip" aria-label=${friendUnread + ' unread'}>${friendUnread > 99 ? '99+' : friendUnread}</span>` : ''}</button>` : ''}
      ${admin ? html`<button class=${view === 'admin' ? 'tab on' : 'tab'} onClick=${() => setView('admin')}>Admin</button>` : ''}
      <button class=${(view === 'inbox' ? 'tab on' : 'tab') + ' bell'} title=${'Inbox' + (unreadCount(inbox) ? ': ' + unreadCount(inbox) + ' unread' : '')} aria-label=${'Inbox' + (unreadCount(inbox) ? ', ' + unreadCount(inbox) + ' unread' : '')} onClick=${() => setView('inbox')}>${BELL}${unreadCount(inbox) ? html` <span class="badge">${unreadCount(inbox)}</span>` : ''}</button>
      <button class=${view === 'mygames' ? 'tab on' : 'tab'} onClick=${() => setView('mygames')}>My Games</button>
      <button class=${(view === 'downloads' ? 'tab on' : 'tab') + (pulse ? ' pulse' : '')} onClick=${() => setView('downloads')}>Downloads${activeCount ? html` <span class="badge">${activeCount}</span>` : ''}</button>
      <button class="tab qs-tab" title=${tr('Quick search (Ctrl+K)')} aria-label=${tr('Quick search (Ctrl+K)')} onClick=${() => setQsOpen(true)}>\u2315</button>
      ${promoNow.pill ? html`<button class="promo-pill" title=${promo.text.name + (promo.text.line ? ': ' + promo.text.line : '') + ' (opens in your browser)'} onClick=${visitPromo}>${promo.text.name}</button>` : ''}
    </header>
    <div class="subbar">
      <button class="tab backbtn" title="Go back (Alt+Left)" disabled=${!canBack} onClick=${goBack}>\u2190 Back</button>
      <button class="tab backbtn" title="Go forward (Alt+Right)" disabled=${!canFwd} onClick=${goForward}>Forward \u2192</button>
      <span class="subtitle">${pageLabel}</span>
      ${lookOpen ? html`<button class="tab" onClick=${() => { if (ownPage) setOwnPage(''); else setView('home'); }}>${tr('Back to {name}', { name: lookOpen.name })}</button>` : ''}
      ${view === 'library' ? html`<${Fragment}>
      <label class="everywhere" title="Search every section, not just this list"><input type="checkbox" checked=${everywhere} onChange=${(e) => { setEverywhere(e.target.checked); setView('library'); }} /> Everywhere</label>
      <input class="search" type="search" placeholder=${everywhere ? "Search every section" : "Search this list"} aria-label=${everywhere ? "Search every section" : "Search this list"} value=${query} onInput=${(e) => setQuery(e.target.value)} />
      ${cats.length ? html`<select aria-label="Category" value=${catNow} onChange=${(e) => setCategory(e.target.value)}><option value="">All categories</option>${cats.slice(0, 80).map((c) => html`<option value=${c.name}>${c.name} (${c.count})</option>`)}</select>` : ''}
      ${vrModsHere ? html`<button class=${catNow === VR_MODS ? 'tab on vrmods' : 'tab vrmods'} aria-pressed=${catNow === VR_MODS ? 'true' : 'false'} title=${tr('Show only games made playable in VR by a mod or a port')} onClick=${() => setCategory(catNow === VR_MODS ? '' : VR_MODS)}>${tr('VR mods & ports ({n})', { n: vrModsHere })}</button>` : ''}
      <select aria-label="Sort by" value=${sort} onChange=${(e) => putSort(e.target.value, reverse)}><option value="name">Name</option><option value="popularity">Popularity</option><option value="newest">Added</option><option value="released">Released</option><option value="size">Size</option></select>
      <button class="tab" title="Reverse the order" onClick=${() => putSort(sort, !reverse)}>${reverse ? '\u2191' : '\u2193'}</button>
      ${batchOk ? html`<label class="everywhere" title="Pick several items and download them together"><input type="checkbox" checked=${batchOn} onChange=${(e) => setBatch(e.target.checked)} /> Batch</label>` : ''}
      ${batchActive ? html`<label class="everywhere"><input type="checkbox" checked=${allPicked} onChange=${(e) => setPicked(e.target.checked ? new Set(shown.map(itemKeyOf)) : new Set())} /> Select all</label><button class="primary" disabled=${!picked.size} onClick=${startBatch}>${tr('Download {n} selected', { n: picked.size || '' })}</button>` : ''}
      ${!everywhere && remote ? html`<select value="" title="Save this section's titles and sizes as a file" onChange=${async (e) => { const fmt = e.target.value; e.target.value = ''; if (!fmt) return; say('Preparing the list...'); const r = await api.exportList(remote, fmt); say(r.ok ? (r.data.saved ? 'Saved ' + r.data.name : 'Cancelled') : (r.error.message || 'Could not export this list')); }}><option value="">Export list</option><option value="csv">CSV (.csv)</option><option value="xlsx">Excel (.xlsx)</option></select>` : ''}
      </${Fragment}>` : ''}
      ${(view === 'library' || view === 'mylist') ? html`<span class="viewsel" title="How the titles are shown"><button class=${viewMode === 'grid' ? 'tab on' : 'tab'} onClick=${() => setViewMode('grid')}>Grid</button><button class=${viewMode === 'list' ? 'tab on' : 'tab'} onClick=${() => setViewMode('list')}>List</button></span>` : ''}
    </div>
    ${gameOffers.length ? (() => { const u = gameOffers[0]; const name = cleanTitle(u.name); return html`<div class="notice soft updatebar gameupdatebar"><span>${tr('Update for {name}: {latest} is in the library (you have {current}).', { name, latest: u.latest, current: u.current })}${gameOffers.length > 1 ? ' ' + tr(gameOffers.length === 2 ? '1 more game has an update too.' : '{n} more games have updates too.', { n: gameOffers.length - 1 }) : ''}</span><button class="dbtn go" onClick=${() => { dropOffer(u); startDownload({ name: u.latestFolder, isDir: true, _remote: u.remote || 'PC Games', _folder: '' }); }}>${tr('Download update')}</button><button class="dbtn" onClick=${() => { gameLater.current.add(u.latestFolder); dropOffer(u); }}>${tr('Later')}</button><button class="dbtn" onClick=${async () => { dropOffer(u); try { const s = await api.getSettings(); await api.saveSettings({ gameUpdateMuted: { ...((s && s.gameUpdateMuted) || {}), [name.toLowerCase()]: Date.now() } }); say(tr('No more update reminders for {name}. Settings > Your games turns them back on.', { name })); } catch (e) { say('Could not save'); } }}>${tr("Don't remind me again")}</button></div>`; })() : ''}
    ${yirStatus && !yirBarOff && !barHidden(yirStatus.year) ? html`<${YearReviewBar} year=${yirStatus.year} onOpen=${() => setYearOpen(yirStatus.year)} onHide=${() => { hideBar(yirStatus.year); setYirBarOff(true); }} />` : ''}
    ${updateInfo ? html`<div class="notice soft updatebar"><span>${updateInfo.latestVersion ? tr('ARMGDDN App v{v} is available (you have v{current}).', { v: updateInfo.latestVersion, current: updateInfo.version || '' }) : tr('An ARMGDDN App update is available (you have v{current}).', { current: updateInfo.version || '' })}</span> ${runningCount > 0 && updateInfo.canAutoInstall ? html`<span class="sval">Finish or pause your downloads first: updating restarts ARMGDDN App.</span>` : ''}${updateInfo.canAutoInstall ? html`<button class="dbtn go" disabled=${updating || runningCount > 0} onClick=${installUpdate}>${updating ? 'Updating...' : 'Update now'}</button>` : html`<button class="dbtn go" title=${tr('Opens in your browser. Install it over the version you have.')} onClick=${() => api.openLink(updateInfo.releaseUrl || RELEASES_URL)}>${tr('Get the update')}</button>`}<button class="dbtn" onClick=${() => setUpdateInfo(null)}>Later</button></div>` : ''}
    <${WhenDoneBar} />
    ${lookOpen ? html`<${LookFrame} onClicked=${clickCheck} key=${lookOpen.id + lookNo} look=${lookOpen} shown=${lookOn} parts=${{ anim: animOn, covered: lookCovered, place: lookPlace, titles: lookTitles, found: lookFound, filters: lookFilters, downloads: lookDls }} coverUrl=${lookCover} onRequest=${lookAsk} onFail=${(why) => { chooseLook(''); say(why); }} />` : ''}
    ${lookOn ? '' : html`<${PageGuard} key=${view} onBack=${goBack}>
    ${view === 'admin' && admin ? html`<${AdminView} key=${adminStart.n} admin=${admin} initialTab=${adminStart.tab} openId=${adminStart.openId} />` : ''}
    ${view === 'home' ? html`<${HomeView} recent=${recentViewed} onRecentClear=${() => { setRecentViewed([]); lsSet('native.recentViewed', []); }} promo=${promoNow.strip ? promo : null} onPromoVisit=${visitPromo} harbor=${harborLayout} downloads=${downloads} actions=${{ download: startDownload, details: setDetails, toggle: toggleList, inList: (it) => inMyList(it) }} myList=${myList} history=${radarHistory} onRadarOpen=${openRadar} onRadarSave=${saveRadar} onResume=${() => radarHistory[0] && goTo(radarHistory[0].remote, radarHistory[0].path)} onOpenTrend=${openTrend} render=${(it, tag) => html`<${Card} key=${tag + (it._remote || '') + '/' + it._folder + '/' + it.name} item=${it} remote=${it._remote} folder=${it._folder} platform=${it._remote === 'PCVR Games' ? 'PCVR' : it._remote === 'PC Games' ? 'PC' : ''} onDownload=${startDownload} onDetails=${setDetails} onPreview=${setPreview} inList=${inMyList(it)} onToggleList=${toggleList} onOpen=${browseInto} />`} />` : view === 'tools' ? html`<${ToolsView} say=${say} />` : view === 'settings' ? html`<${SettingsView} ownerToggle=${ownerToggle} say=${say} onPrefs=${applyPrefs} onOpenGame=${(rem, name) => { setCategory(''); setView('library'); autoOk.current = true; setRemote(rem); setFolder(''); setQuery(name); }} />` : view === 'wiki' ? html`<${WikiView} />` : view === 'mylist' ? html`<${MyListView} onAll=${downloadAllMine} allCount=${notDownloadedYet(myList, (downloads || []).map((d) => d.name)).length} list=${myList} listMode=${viewMode === 'list'} render=${(it) => html`<${Card} listMode=${viewMode === 'list'} key=${it.remote + '/' + it.path} item=${it} remote=${it._remote} folder=${it._folder} platform=${gamePlatform({ group: it._remote, folder: it._folder })} onDownload=${startDownload} onDetails=${setDetails} onPreview=${setPreview} inList=${true} onToggleList=${toggleList} onOpen=${browseInto} />`} />` : view === 'requests' ? html`<${RequestsView} say=${say} openId=${openRequest} />` : view === 'inbox' ? html`<${InboxView} items=${inbox} error=${inboxErr} onOpen=${openInboxItem} onReadAll=${() => markInbox('all')} onRefresh=${refreshInbox} />` : view === 'badges' ? html`<${BadgesView} say=${say} />` : view === 'mymonth' ? html`<${MyMonthView} initialMonth=${myMonth} yearReady=${yirStatus ? yirStatus.year : 0} onOpenYear=${() => setYearOpen(yirStatus ? yirStatus.year : '')} />` : view === 'friends' ? html`<${FriendsView} say=${say} focusRequest=${friendReq} openChat=${friendChat} onUnread=${setFriendUnread} onOpenGame=${openSharedGame} key=${'f' + friendReq + '/' + friendChat} />` : view === 'mygames' ? html`<${MyGamesView} say=${say} onPatch=${downloadPatch} onOpenGame=${(rem, name) => { setCategory(''); setView('library'); autoOk.current = true; setRemote(rem); setFolder(''); setQuery(name); }} />` : view === 'admin' ? '' : view === 'downloads' ? html`<${DownloadsView} harbor=${harborLayout} list=${downloads} onClear=${async () => { try { await api.clearHistory(); setDownloads((downloads || []).filter(isActiveDownload)); say('Finished list cleared. Your games stay in My Games.'); } catch (e) { say('Could not clear the history'); } }} />` : html`<${Fragment}>
    <div class="crumbs" style=${everywhere ? "display:none" : ""}><button onClick=${() => { autoOk.current = false; setFolder(crumbs.root); }}>${remote || ''}</button>${crumbs.items.map((c) => html`<span> / <button onClick=${() => setFolder(c.path)}>${c.label}</button></span>`)}
      <span class="count">${items ? (() => { const total = items.filter((x) => !isHiddenItem(x)).length; return `${shown.length}${shown.length !== total ? ' of ' + total : ''} items`; })() : ''}</span>${newCount ? html`<button class=${'newonly' + (newOnly ? ' on' : '')} aria-pressed=${newOnly ? 'true' : 'false'} title=${tr('Titles added since you last opened this folder')} onClick=${() => setNewOnly(!newOnly)}>${newOnly ? tr('Show all') : tr('New for me ({n})', { n: newCount })}</button>` : ''}</div>
    ${remote === '3D Printer Models' && !everywhere ? html`<div class="notice soft" role="note"><strong>Heads up:</strong> many 3D printer models don't have a cover picture yet. Missing covers in this section are expected and are not a bug; pictures are being added as we go.</div>` : ''}
    ${error ? html`<div class="notice">${error.message}${error.kind === 'auth' ? html` <button class="primary" onClick=${signIn}>Sign in again</button>` : remote ? html` <button class="dbtn" onClick=${() => { setError(null); setItems(null); setBrowseTry((n) => n + 1); }}>Try again</button>` : ''}</div>` : ''}
    ${view === 'library' && !everywhere && (remote === 'Music' || remote === 'Comics') && !noticeOff ? html`<div class="notice soft">${catalogueNote} <button class="dbtn" onClick=${() => setNoticeOff(true)}>Got it</button></div>` : ''}
    ${view === 'library' && !everywhere && query.trim().length >= 3 && items !== null ? html`<div class="notice soft searchhint"><${WatchBar} query=${query} onWatch=${watchTitle} onWatchlist=${() => setWatchOpen(true)} />${(() => { const more = index ? otherSectionMatches(index, query, remote) : []; return more.length ? html` <span>${tr('Also matches in {list}.', { list: more.map((m) => m.remote + ' (' + m.count + ')').join(', ') })}</span> <button class="dbtn" onClick=${() => setEverywhere(true)}>Search all sections</button>` : ''; })()}</div>` : ''}
    ${items !== null && sort === 'name' ? html`<${AlphaBar} letters=${lettersPresent(shown)} />` : ''}
    ${view === 'library' && remote === 'Comics' && !everywhere && !folder && !query ? html`<section class="komgabox"><div><strong>Komga</strong> - free comic server and reader. It runs on your PC and reads the comics you download here, with covers, series and reading progress.</div><div class="dbtns"><button class="dbtn go" onClick=${() => api.openExternal('https://komga.org/docs/installation/desktop')}>Download Komga</button><button class="dbtn" onClick=${() => setView('wiki')}>Setup guide</button><button class="dbtn" onClick=${() => setView('tools')}>Add reading orders</button></div></section>` : ''}
    ${everywhere && view === 'library' ? html`<${EverywhereResults} index=${index} query=${query} onWatch=${watchTitle} onWatchlist=${() => setWatchOpen(true)} render=${(it, badge) => html`<${Card} badge=${badge} listMode=${viewMode === 'list'} key=${it._remote + '/' + it.path} item=${it} remote=${it._remote} folder=${it._folder} platform=${gamePlatform({ group: it._remote, folder: it._folder })} onDownload=${startDownload} onDetails=${setDetails} onPreview=${setPreview} inList=${inMyList(it)} onToggleList=${toggleList} onOpen=${browseInto} />`} />` : ''}
    ${everywhere && view === 'library' ? '' : items === null ? html`<div class="loading">Loading…</div>` : html`<main class=${viewMode === 'list' ? 'list' : "grid " + shapeFor(remote)}>${showBundles ? html`<section class="bundles">${bundlesPresent(bundles, items).map((b) => html`<div class="bundle" key=${b.id}><div class="bcover"><img loading="lazy" decoding="async" src=${coverSrc(b.cover)} alt="" /></div><div class="binfo"><strong>${b.title}</strong><span class="sval">${formatSize(b.total)} · ${b.present.length} series: ${b.present.slice(0, 3).join(', ')}${b.present.length > 3 ? ' and ' + (b.present.length - 3) + ' more' : ''}</span><span class="sval">Downloads everything copied so far. Series still being added join in later.</span></div><button class="primary" onClick=${() => downloadBundle(b)}>Download All</button></div>`)}</section>` : ''}${listed.map((it) => html`<${Card} listMode=${viewMode === 'list'} key=${it.path || it.name} item=${it} badge=${isNewSince(it, newBase) ? 'new' : undefined} remote=${remote} folder=${folder} onDownload=${startDownload} onDetails=${setDetails} onPreview=${setPreview} inList=${inMyList(it)} onToggleList=${toggleList} onStub=${(st) => { goTo(st.remote, st.folder); if (st.name) setQuery(st.name); }} batch=${batchActive ? { selected: picked.has(itemKeyOf(it)), toggle: () => togglePick(it) } : null} onOpen=${(x) => { recordVisit(x, remote, folder); setFolder(folder ? folder + '/' + x.name : x.name); setQuery(''); }} />`)}</main>`}
    </${Fragment}>`}
    </${PageGuard}>`}
    ${details ? html`<${DetailsModal} item=${details} remote=${ctxRemote(details)} folder=${ctxFolder(details)} onClose=${() => setDetails(null)} onDownload=${startDownload} onBrowse=${browseInto} harbor=${harborLayout} actions=${{ say, copyLink, download: startDownload, details: setDetails, toggle: toggleList, inList: (it) => myList.some((m) => m.remote === ctxRemote(it) && m.path === itemPath(it)), downloaded: () => (downloads || []).map((d) => d.name), openFriends: () => { setDetails(null); setView('friends'); }, friendsOn, staff: staffOk }} onOpenTrend=${openTrend} />` : ''}
    ${lookPop && lookPop.read ? html`<${TextFileModal} remote=${lookPop.read.remote} path=${lookPop.read.path} name=${lookPop.read.name} onClose=${() => setLookPop(null)} />` : ''}
    ${lookPop && lookPop.password ? html`<${PasswordModal} onClose=${() => setLookPop(null)} />` : ''}
    ${preview ? html`<${PreviewModal} item=${preview} onClose=${() => setPreview(null)} />` : ''}
    ${qsOpen ? html`<${QuickSearch} index=${index} needIndex=${() => setWantIndex(true)} onClose=${() => setQsOpen(false)}
      loadGames=${async () => { try { const r = await api.myGames({ sizes: false }); return (r && r.games) || []; } catch (e) { return []; } }}
      pages=${[['home', 'Home'], ...tabs.map((t) => ['@' + t, t]), ['tools', 'Tools'], ['settings', 'Settings'], ['wiki', 'Wiki'], ['mylist', 'My List'], ['requests', 'Requests'], ['badges', 'Badges'], ['mymonth', 'My month'], ...(friendsOn ? [['friends', 'Friends']] : []), ['inbox', 'Inbox'], ['mygames', 'My Games'], ['downloads', 'Downloads']].map(([v, label]) => (v[0] === '@' ? { remote: v.slice(1), label } : { view: v, label }))}
      onPick=${(go) => { if (go.item) setDetails(go.item); else if (go.remote) goTo(go.remote, ''); else if (go.view) { if (go.view === 'mymonth') setMyMonth(''); setView(go.view); } }} />` : ''}
    ${patchQ ? html`<${PatchModal} q=${patchQ} />` : ''}
    ${gate ? html`<${GateModal} gate=${gate} />` : ''}
    ${watchOpen ? html`<${WatchlistModal} onClose=${() => setWatchOpen(false)} say=${say} startTitle=${watchStart} />` : ''}
    ${whatsNew ? html`<${WhatsNewBox} entry=${whatsNew} onClose=${() => setWhatsNew(null)} />` : ''}
    ${!whatsNew && askReports ? html`<${ErrorReportingAsk} onDone=${(on) => { setAskReports(false); if (on !== null) say(on ? 'Thanks, error reports are on' : 'Error reports are off'); }} />` : ''}
    ${admin && admin.role === 'owner' ? html`<${OwnerDock} onOpenAnalytics=${() => { setAdminStart({ tab: 'analytics', n: Date.now() }); setView('admin'); }} />` : ''}
    <div class="sr-only" role="status" aria-live="polite">${toast}</div>${toast ? html`<div class="toast" aria-hidden="true">${toast}</div>` : ''}
    ${yearOpen !== null ? html`<${YearReviewOverlay} year=${yearOpen} onClose=${() => setYearOpen(null)} />` : ''}
    <${UpdateCard} />
  </div>`;
}
installNoDrag(window);
await initLanguage(() => api.getSettings(), navigator.language);   // the chosen language is loaded before the first screen
render(html`<${App} />`, document.getElementById('app'));
