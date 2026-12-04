// The member's own Month in review page (renderer/native/myMonth.mjs) and the inbox item that opens it.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';

globalThis.window = globalThis.window || {};
const { rankLine, introLine } = await import('../renderer/native/myMonth.mjs');
const { inboxTarget } = await import('../renderer/native/inbox.mjs');

test('rank line only brags when it is true', () => {
  assert.equal(rankLine(92, 40), 'More downloads than 92% of members this month.');
  assert.equal(rankLine(10, 1), 'Every download counts: thanks for being here.');
  assert.equal(rankLine(0, 0), '');
});

test('intro line', () => {
  assert.equal(introLine({ totals: { downloads: 0 }, partial: true }), 'Nothing downloaded yet this month.');
  assert.equal(introLine({ totals: { downloads: 3 }, firstMonth: true }), 'Your first month with us. Welcome aboard.');
  assert.equal(introLine({ totals: { downloads: 3 } }), 'Your month, on screen.');
});

test('the inbox notice opens My month on its month, and a bad month falls back to the default', () => {
  assert.deepEqual(inboxTarget({ kind: 'month-review', link: '2026-11' }), { view: 'mymonth', month: '2026-11' });
  assert.deepEqual(inboxTarget({ kind: 'month-review', link: '../x' }), { view: 'mymonth', month: '' });
});

test('wired: bridge validates the month, preload exposes it, the app has the tab', () => {
  const bridge = fs.readFileSync(new URL('../native/bridge.js', import.meta.url), 'utf8');
  assert.match(bridge, /native:myMonth[\s\S]{0,200}\\d\{4\}-\(0\[1-9\]\|1\[0-2\]\)/);
  assert.match(bridge, /\/api\/my\/month-review/);
  assert.match(fs.readFileSync(new URL('../preload-native.js', import.meta.url), 'utf8'), /myMonth: call\('native:myMonth'\)/);
  const app = fs.readFileSync(new URL('../renderer/native/app.mjs', import.meta.url), 'utf8');
  assert.match(app, /view === 'mymonth' \? html`<\$\{MyMonthView\}/);
  assert.match(app, />My month<\/button>/);
});

test('the admin header watches the page itself when the page is what scrolls (it never shrank in the App)', async () => {
  const { scrollPane } = await import('../renderer/native/adminMotion.mjs');
  const body = {};
  globalThis.document = globalThis.document || { body };
  const styles = new Map();
  globalThis.getComputedStyle = (el) => ({ overflowY: styles.get(el) || 'visible' });
  const shell = { parentElement: document.body };
  const main = { parentElement: shell };
  const inner = { parentElement: main };
  styles.set(main, 'auto');
  assert.equal(scrollPane(main), main);
  assert.equal(scrollPane(inner), main);
  const admin = fs.readFileSync(new URL('../renderer/native/admin.mjs', import.meta.url), 'utf8');
  assert.match(admin, /lifted \? ' lifted'/);
});

test('the scrolling admin/My month page has no top padding, so its sticky bar sits flush at the top', () => {
  const css = fs.readFileSync(new URL('../renderer/native/native.css', import.meta.url), 'utf8');
  assert.match(css, /html \.shell > main\.adminpage \{ padding-top: 0; \}/, 'outranks the themes\' page padding (html.hb .adminpage)');
  assert.match(css, /\.mvhead\.small \{[^}]*background: var\(--bg\);/, 'the docked bar is solid, nothing shows through it');
});
