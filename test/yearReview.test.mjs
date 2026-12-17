// The member's Year in review (renderer/native/yearReview.mjs, yearReviewView.mjs): which cards show, sizes, keys, the inbox item, the
// wiring, motion off-switches, and that every member text goes through the translation lookup.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';

globalThis.window = globalThis.window || {};
const { yearCards, sizeParts, leaning, keyStep } = await import('../renderer/native/yearReview.mjs');
const { inboxTarget } = await import('../renderer/native/inbox.mjs');
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

const full = {
  year: 2026, totals: { downloads: 40, titles: 31, bytes: 2.5e12, sizeKnown: 30, activeDays: 22, longestStreak: 4 }, platforms: { pc: 30, pcvr: 10 },
  months: [0, 0, 0, 2, 3, 1, 0, 4, 6, 9, 10, 5], busiestMonth: { index: 11, label: 'November', downloads: 10 }, genres: [{ name: 'Action', count: 12 }],
  topGames: [{ title: 'Alpha', count: 3 }], firstGame: { title: 'Alpha', day: '2026-04-02' }, latestGame: { title: 'Beta', day: '2026-12-16' },
  biggest: { title: 'Alpha', bytes: 1.4e11, day: '2026-04-02' }, badges: [{ name: 'Night Owl' }], badgeCount: 1, collections: { Music: { items: 4, units: 4 } },
};

test('cards: everything the year has, in order, ending on the summary', () => {
  assert.deepEqual(yearCards(full), ['intro', 'games', 'platform', 'genres', 'top', 'firstlast', 'biggest', 'months', 'streak', 'badges', 'collections', 'outro']);
  assert.deepEqual(yearCards({ ...full, genres: [], badgeCount: 0, collections: {}, biggest: { bytes: 0 } }),
    ['intro', 'games', 'platform', 'top', 'firstlast', 'months', 'streak', 'outro'], 'missing parts are skipped, not shown empty');
  assert.deepEqual(yearCards({ year: 2026, totals: { downloads: 0 } }), ['intro', 'quiet', 'outro']);
  assert.deepEqual(yearCards(null), ['intro', 'quiet', 'outro']);
});

test('sizes like the rest of the App (1024 steps)', () => {
  assert.deepEqual(sizeParts(1024 ** 4 * 1.5), [1.5, 'TB', 1]);
  assert.deepEqual(sizeParts(1024 ** 3 * 250), [250, 'GB', 0]);
  assert.deepEqual(sizeParts(1024 ** 3 * 12.5), [12.5, 'GB', 1]);
  assert.equal(sizeParts(0)[1], 'MB');
});

test('PC or VR, and the keys', () => {
  assert.equal(leaning({ pc: 1, pcvr: 9 }), 'vr');
  assert.equal(leaning({ pc: 9, pcvr: 1 }), 'pc');
  assert.equal(leaning({ pc: 5, pcvr: 5 }), 'even');
  assert.equal(keyStep('ArrowRight', 0, 5), 1);
  assert.equal(keyStep(' ', 4, 5), 4, 'stays on the last card');
  assert.equal(keyStep('ArrowLeft', 0, 5), 0);
  assert.equal(keyStep('End', 1, 5), 4);
  assert.equal(keyStep('x', 1, 5), null);
});

test('the inbox item opens the year it names; a bad link opens the one in season', () => {
  assert.deepEqual(inboxTarget({ kind: 'year-review', link: '2026' }), { view: 'yearreview', year: 2026 });
  assert.deepEqual(inboxTarget({ kind: 'year-review', link: '../x' }), { view: 'yearreview', year: 0 });
});

test('wired: bridge validates the year, preload exposes it, the app has the overlay, bar, inbox title and My month button', () => {
  const bridge = read('../native/bridge.js');
  assert.match(bridge, /native:myYear'[\s\S]{0,200}\\d\{4\}/);
  assert.match(bridge, /\/api\/my\/year-review\/status/);
  assert.match(read('../preload-native.js'), /myYear: call\('native:myYear'\), myYearStatus: call\('native:myYearStatus'\)/);
  const app = read('../renderer/native/app.mjs');
  assert.match(app, /<\$\{YearReviewOverlay\} year=\$\{yearOpen\}/);
  assert.match(app, /<\$\{YearReviewBar\}/);
  assert.match(app, /it\.kind === 'year-review'[\s\S]{0,120}tr\('Your \{year\} in review is ready'/, 'the inbox title is the App\'s own translated one');
  assert.match(read('../renderer/native/myMonth.mjs'), /tr\('Open your \{year\} in review'/);
  for (const page of ['../renderer/native/index.html', '../tools/preview/preview.html']) assert.ok(read(page).includes('<link rel="stylesheet" href="yearReview.css">'), page);
});

test('motion: calm mode and reduce-motion stop the movement; the App asks for calm with Animations off and Lighter graphics', () => {
  const css = read('../renderer/native/yearReview.css');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /\.yir-calm \.yir-bg i, \.yir-calm \.yir-feature \.art \{ animation: none !important; \}/);
  assert.ok(!/animation:[^;]*infinite/.test(css.replace(/\.yir-card\.on \.yir-bg i \{[^}]*\}/, '')), 'only the background drift loops, and only on the card on screen');
  const view = read('../renderer/native/yearReviewView.mjs');
  assert.match(view, /prefers-reduced-motion: reduce/);
  assert.match(view, /dataset\.anim !== '0' && !root\.classList\.contains\('lite'\)/);
  const js = read('../renderer/native/yearReview.mjs');
  assert.match(js, /if \(!motion \|\| dead/, 'no confetti in calm mode');
  assert.ok(!/from ['"]/.test(js), 'no imports: the standalone preview runs this same file');
});

test('every member text in the story goes through t()', () => {
  const js = read('../renderer/native/yearReview.mjs');
  const story = js.slice(js.indexOf('const CARDS = {'), js.indexOf('const cards = ['));
  // Text between tags in the card templates must be ${...} (translated or data), never written-out English.
  const raw = [...story.matchAll(/>([^<>${}`]*[A-Za-z]{3,}[^<>${}`]*)</g)].map((m) => m[1].trim()).filter((s) => s && !/^(PC|PCVR)$/.test(s) && !/&&|[=()]/.test(s));   // code between > and < is not text
  assert.deepEqual(raw, []);
  const attr = [...story.matchAll(/(aria-label|title|alt)="([^"$]*[A-Za-z]{2,}[^"$]*)"/g)].map((m) => m[2]);
  assert.deepEqual(attr, []);
});

test('every English text has a translation in each language (new ones are machine drafts, listed)', () => {
  const extra = JSON.parse(read('../tools/i18n/src/extra.json'));
  const built = Object.fromEntries(['fr', 'es', 'pt-BR', 'de', 'ru'].map((l) => [l, JSON.parse(read('../renderer/native/i18n/' + l + '.json'))]));
  const drafts = JSON.parse(read('../tools/i18n/src/machine-drafts.json'));
  const js = read('../renderer/native/yearReview.mjs') + read('../renderer/native/yearReviewView.mjs');
  const keys = [...new Set([...js.matchAll(/\bt(?:r)?\('((?:[^'\\]|\\.)+)'/g)].map((m) => m[1].replace(/\\'/g, "'")))];
  assert.ok(keys.length > 40, 'found ' + keys.length);
  for (const k of keys) {
    for (const lang of ['fr', 'es', 'pt-BR', 'de', 'ru']) assert.ok(built[lang][k], `${lang}: no translation for "${k}" (add it to tools/i18n/src/extra.json and run tools/i18n/build.js)`);
  }
  for (const k of drafts.yearReview) assert.ok(extra[k], 'listed draft ' + k);
});

test('the standalone preview carries today\'s story (run tools/preview/build-year-preview.js after a change)', () => {
  const page = read('../docs/mockups/year-in-review-preview.html');
  assert.ok(page.includes(read('../renderer/native/yearReview.css')), 'yearReview.css changed: rebuild the preview');
  assert.ok(page.includes(read('../renderer/native/yearReview.mjs').replace(/^export\s+/gm, '')), 'yearReview.mjs changed: rebuild the preview');
  assert.ok(!/<script[^>]+src=|<link[^>]+href=/.test(page), 'nothing loaded from elsewhere');
});

test('sharing: the site posts after a confirm; the App shows the picture first, one chat per click, whole sentences per chat', () => {
  const bridge = read('../native/bridge.js'), preload = read('../preload-native.js'), view = read('../renderer/native/yearReviewView.mjs'), story = read('../renderer/native/yearReview.mjs');
  assert.match(bridge, /native:myYearSharePost[\s\S]{0,300}c !== 'vip' && c !== 'staff'[\s\S]{0,200}confirm: true/);
  for (const k of ['myYearShare', 'myYearSharePreview', 'myYearSharePost']) assert.ok(preload.includes(`${k}: call('native:${k}')`), k);
  assert.match(story, /canShare \? `<button type="button" class="yir-btn" data-act="share">/, 'Share button only when the overlay can share');
  assert.match(view, /myYearSharePreview\(String\(year\)\)/, 'the preview is fetched before any post');
  assert.match(view, /disabled=\$\{post\.busy \|\| !pv\.image \|\| cur\.sharedToday\}/, 'no post without the picture, twice, or after today\'s');
  assert.ok(!/tr\('[^']*\{chat\}/.test(view), 'no chat name dropped into a sentence');
  assert.match(view, /status === 429[\s\S]{0,120}already shared it there today/);
});
