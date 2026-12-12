'use strict';
// Motion layer (George 2026-12-12): every moving rule must stay off with "Animations off", "Lighter graphics" and the system's
// reduce-motion setting, and entry animations must not pin a transform (Harbor's card lift has to work after they end).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'renderer', 'native');
const css = fs.readFileSync(path.join(dir, 'motion.css'), 'utf8');
const js = fs.readFileSync(path.join(dir, 'motion.mjs'), 'utf8');

test('the app page and the preview load the motion layer', () => {
  const page = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.ok(page.includes('<link rel="stylesheet" href="motion.css">'));
  assert.ok(page.includes('<script type="module" src="motion.mjs"></script>'));
  const prev = fs.readFileSync(path.join(__dirname, '..', 'tools', 'preview', 'preview.html'), 'utf8');
  assert.ok(prev.includes('motion.css') && prev.includes('motion.mjs'));
});

test('every moving rule sits inside reduce-motion and behind both off switches', () => {
  const start = css.indexOf('@media (prefers-reduced-motion: no-preference) {');
  assert.ok(start >= 0);
  const body = css.slice(start).split('\n}\n')[0];
  const rules = body.split('\n').filter((l) => /\{/.test(l) && /(animation|transition|transform|backdrop-filter)\s*:/.test(l));
  assert.ok(rules.length >= 12, 'found ' + rules.length);
  for (const r of rules) {
    const sel = r.slice(0, r.indexOf('{'));
    const parts = []; let depth = 0, cur = '';
    for (const ch of sel) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch; }
    parts.push(cur);
    for (const part of parts) assert.match(part.trim(), /^html:not\(\[data-anim="0"\]\):not\(\.lite\)/, r.trim().slice(0, 90));
  }
});

test('entry animations end without pinning a transform', () => {
  for (const m of css.matchAll(/animation:\s*(m[A-Z]\w+)\s[^;]*;/g)) {
    const name = m[1];
    if (['mShine', 'mRipple', 'mDone', 'mBump', 'mDrift', 'mSinkOut'].includes(name)) continue;   // loops, one-offs, the view-transition snapshot
    assert.match(m[0], /backwards/, name + ' must use fill-mode backwards');
  }
});

test('the helpers check all three switches', () => {
  assert.match(js, /export function motionOn\(\) \{ return !reduce && root\.dataset\.anim !== '0' && !root\.classList\.contains\('lite'\); \}/);
});
