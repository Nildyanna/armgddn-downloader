// Motion helpers for motion.css (George 2026-12-12). Nothing here changes what the app does; it only moves things.
// Off with the "Animations off" button (html[data-anim="0"]), "Lighter graphics" (html.lite) or the system's reduce-motion setting.
//  - the slide direction of a new page (--nav-dx: from the right when the new tab is right of the old one, else from the left)
//  - the glowing underline under the current tab (.m-ink)
//  - the pop of a count badge when its number changes (.badge.m-bump)
//  - the ripple on the main buttons (.m-ripple)
//  - the one-time glow on a download row whose bar reaches 100% (.drow.m-done)

const root = document.documentElement;
let reduce = false;
try { const mq = window.matchMedia('(prefers-reduced-motion: reduce)'); reduce = mq.matches; mq.addEventListener('change', (e) => { reduce = e.matches; placeInk(); }); } catch (e) { }
export function motionOn() { return !reduce && root.dataset.anim !== '0' && !root.classList.contains('lite'); }

let topbar = null, ink = null, lastIdx = -1, lastTab = null;

function tabsOf(bar) { return Array.from(bar.querySelectorAll('.tab:not(.qs-tab)')); }

export function placeInk() {
  if (!topbar || !ink) return;
  const on = topbar.querySelector('.tab.on');
  if (!on || !motionOn()) { ink.style.opacity = '0'; return; }
  const b = topbar.getBoundingClientRect(), r = on.getBoundingClientRect();
  ink.style.left = (r.left - b.left + topbar.scrollLeft + 8) + 'px';
  ink.style.width = Math.max(0, r.width - 16) + 'px';
  ink.style.opacity = '1';
}

function noteTab() {
  if (!topbar) return;
  const list = tabsOf(topbar);
  const on = topbar.querySelector('.tab.on');
  const idx = on ? list.indexOf(on) : -1;
  if (on && on !== lastTab) {
    if (lastIdx >= 0 && idx >= 0 && idx !== lastIdx) root.style.setProperty('--nav-dx', (idx > lastIdx ? 48 : -48) + 'px');
    lastIdx = idx; lastTab = on;
  }
  placeInk();
}

function bump(badge) {
  if (!motionOn() || !badge) return;
  badge.classList.remove('m-bump');
  void badge.offsetWidth;   // restart the animation when the number changes again quickly
  badge.classList.add('m-bump');
}

const doneFills = new WeakSet();
function checkFill(fill) {
  if (!fill || !fill.classList || !fill.classList.contains('fill')) return;
  const full = /width:\s*100%/.test(fill.getAttribute('style') || '');
  if (!full) { doneFills.delete(fill); return; }
  if (doneFills.has(fill)) return;
  doneFills.add(fill);
  const row = fill.closest('.drow, .hb-dcard, .hb-drow');
  if (row && motionOn()) { row.classList.remove('m-done'); void row.offsetWidth; row.classList.add('m-done'); }
}

function attach(bar) {
  topbar = bar;
  ink = document.createElement('i');
  ink.className = 'm-ink';
  ink.setAttribute('aria-hidden', 'true');
  bar.appendChild(ink);
  noteTab();
}

const mo = new MutationObserver((records) => {
  for (const r of records) {
    const t = r.target;
    if (r.type === 'attributes') {
      if (r.attributeName === 'class' && t.classList && t.classList.contains('tab')) noteTab();
      else if (r.attributeName === 'style') checkFill(t);
      else if (t === root) placeInk();
    } else if (r.type === 'characterData') {
      const b = t.parentElement && t.parentElement.closest('.badge'); if (b) bump(b);
    } else if (r.type === 'childList') {
      if (!topbar || !topbar.isConnected) { const bar = document.querySelector('.shell > .topbar'); if (bar) attach(bar); }
      else if (ink && !ink.isConnected) topbar.appendChild(ink);   // Preact redrew the bar's children
      const b = t.closest && t.closest('.badge'); if (b && r.addedNodes.length) bump(b);
      for (const n of r.addedNodes) if (n.nodeType === 1) { if (n.classList.contains('badge')) bump(n); if (n.classList.contains('tab') || n.querySelector('.tab')) noteTab(); }
    }
  }
});
mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style'], characterData: true });
mo.observe(root, { attributes: true, attributeFilter: ['class', 'data-anim'] });
window.addEventListener('resize', () => placeInk(), { passive: true });
document.addEventListener('scroll', (e) => { if (e.target === topbar) placeInk(); }, { passive: true, capture: true });

// Ripple from the point clicked, on the big buttons.
document.addEventListener('pointerdown', (e) => {
  if (!motionOn() || e.button !== 0) return;
  const btn = e.target && e.target.closest && e.target.closest('.dl, .primary');
  if (!btn || btn.disabled) return;
  const r = btn.getBoundingClientRect(), size = Math.max(r.width, r.height);
  const s = document.createElement('span');
  s.className = 'm-ripple';
  s.style.width = s.style.height = size + 'px';
  s.style.left = (e.clientX - r.left - size / 2) + 'px';
  s.style.top = (e.clientY - r.top - size / 2) + 'px';
  btn.appendChild(s);
  setTimeout(() => s.remove(), 650);
}, { passive: true });

// ---- Second wave (George 2026-12-12) --------------------------------------------------------------------------------------------
// Pointer effects run at most once a frame. Nothing here touches what Preact drew except a text node's own letters (scramble and
// count-up), and those stop the moment Preact writes the node itself.
const TILT = '.grid .card, .hb-fcard, .hb-dcard, .hb-heroart';
const SPOT = '.drow, .hb-drow, .hb-crow, .modal';
const MAGNET = '.hb-go, .hb-ghost, .primary, .dl';
let tiltEl = null, spotEl = null, magEl = null, lastMove = null, frame = 0;

function clearTilt() { if (tiltEl) { tiltEl.classList.remove('m-tilt'); tiltEl.style.removeProperty('--rx'); tiltEl.style.removeProperty('--ry'); tiltEl = null; } }
function clearSpot() { if (spotEl) { spotEl.classList.remove('m-spot'); spotEl = null; } }
function clearMag() { if (magEl) { magEl.style.removeProperty('--mgx'); magEl.style.removeProperty('--mgy'); magEl = null; } }

function onFrame() {
  frame = 0;
  const e = lastMove; if (!e) return;
  if (!motionOn()) { clearTilt(); clearSpot(); clearMag(); return; }
  const t = e.target && e.target.closest ? e.target : null;
  const tilt = t && t.closest(TILT);
  if (tilt !== tiltEl) clearTilt();
  if (tilt) {
    const r = tilt.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    tilt.style.setProperty('--ry', ((x - .5) * 14).toFixed(2) + 'deg');
    tilt.style.setProperty('--rx', ((.5 - y) * 12).toFixed(2) + 'deg');
    const glareHost = tilt.querySelector('.cover') || tilt;
    glareHost.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
    glareHost.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
    tilt.classList.add('m-tilt'); tiltEl = tilt;
  }
  const spot = t && t.closest(SPOT);
  if (spot !== spotEl) clearSpot();
  if (spot) {
    const r = spot.getBoundingClientRect();
    spot.style.setProperty('--mx', (e.clientX - r.left) + 'px'); spot.style.setProperty('--my', (e.clientY - r.top) + 'px');
    spot.classList.add('m-spot'); spotEl = spot;
  }
  // Magnetic: the nearest big button within 40px of the pointer leans up to 7px toward it.
  // Only the buttons of the card or row under the pointer: measuring every button on a 1,800-card list each frame was the lag.
  let best = null, bestD = 41;
  const near = t && t.closest('.card, .lrow, .drow, .hb-drow, .hb-dcard, .hb-fcard, .hb-hero, .modal, .cbtns, .lbtns');
  const cands = near ? near.querySelectorAll(MAGNET) : (t && t.closest(MAGNET) ? [t.closest(MAGNET)] : []);
  for (const b of cands) {
    const r = b.getBoundingClientRect(); if (!r.width) continue;
    const dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right), dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom);
    const d = Math.hypot(dx, dy); if (d < bestD) { bestD = d; best = b; }
  }
  if (best !== magEl) clearMag();
  if (best) {
    const r = best.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const k = 0.22, max = 7;
    best.style.setProperty('--mgx', Math.max(-max, Math.min(max, (e.clientX - cx) * k)).toFixed(1) + 'px');
    best.style.setProperty('--mgy', Math.max(-max, Math.min(max, (e.clientY - cy) * k)).toFixed(1) + 'px');
    magEl = best;
  }
}
document.addEventListener('pointermove', (e) => { lastMove = e; if (!frame) frame = requestAnimationFrame(onFrame); }, { passive: true });
document.addEventListener('pointerleave', () => { clearTilt(); clearSpot(); clearMag(); }, { passive: true });
window.addEventListener('blur', () => { clearTilt(); clearSpot(); clearMag(); });

// Text scramble: headings decode from random glyphs into their words. Count-up: numbers in stats run up from zero.
const SCRAMBLE = '.hb-herotext h2, .crumbs > button:first-child, .subbar .subtitle, .hb-dtitlebar h2, .hb-dtitlebar h1';
const COUNT = '.hb-facts b, .crumbs .count, .hb-dstats b, .hb-dstats strong';
const GLYPHS = '█▓▒░<>/\\#$%&*+=ARMGDDN0123456789';
const busy = new WeakMap();
function textNodeOf(el) { return el && el.childNodes.length === 1 && el.firstChild.nodeType === 3 ? el.firstChild : null; }
function runOn(node, frames, total) {
  const final = node.data; let i = 0, wrote = null;
  busy.set(node, true);
  const step = () => {
    if (!node.isConnected || (wrote !== null && node.data !== wrote)) { busy.delete(node); return; }   // Preact changed it: stop
    i++;
    if (i >= total) { node.data = final; busy.delete(node); return; }
    wrote = frames(final, i / total); node.data = wrote;
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function scramble(el) {
  const node = textNodeOf(el); if (!node || busy.has(node) || !node.data.trim() || node.data.length > 80) return;
  runOn(node, (s, p) => { const keep = Math.floor(s.length * p); return s.slice(0, keep) + s.slice(keep).replace(/\S/g, () => GLYPHS[(Math.random() * GLYPHS.length) | 0]); }, 28);
}
function countUp(el) {
  const node = textNodeOf(el); if (!node || busy.has(node)) return;
  const m = node.data.match(/\d[\d,]*(\.\d+)?/); if (!m) return;
  const target = parseFloat(m[0].replace(/,/g, '')); if (!(target > 1)) return;
  const dec = m[1] ? m[1].length - 1 : 0, comma = m[0].includes(',');
  runOn(node, (s, p) => { const v = target * (1 - Math.pow(1 - p, 3)); let t = v.toFixed(dec); if (comma) t = Number(t).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }); return s.replace(m[0], t); }, 40);
}
const seenText = new WeakSet();
function textEffects(scope) {
  if (!motionOn() || !scope || !scope.querySelectorAll) return;
  for (const el of scope.matches && scope.matches(SCRAMBLE) ? [scope] : scope.querySelectorAll(SCRAMBLE)) { const n = textNodeOf(el); if (n && !seenText.has(n)) { seenText.add(n); scramble(el); } }
  for (const el of scope.matches && scope.matches(COUNT) ? [scope] : scope.querySelectorAll(COUNT)) { const n = textNodeOf(el); if (n && !seenText.has(n)) { seenText.add(n); countUp(el); } }
}
new MutationObserver((recs) => { for (const r of recs) for (const n of r.addedNodes) if (n.nodeType === 1) textEffects(n); }).observe(document.body, { subtree: true, childList: true });

// Particle burst from a click on a Download button, and from a row whose download just finished.
export function burst(x, y, n = 16) {
  if (!motionOn()) return;
  for (let i = 0; i < n; i++) {
    const s = document.createElement('span'); s.className = 'm-burst';
    s.style.left = (x - 3) + 'px'; s.style.top = (y - 3) + 'px';
    if (i % 3 === 1) s.style.background = 'var(--accent2, #fff)';
    document.body.appendChild(s);
    const a = (Math.PI * 2 * i) / n + Math.random() * .4, d = 40 + Math.random() * 60;
    const anim = s.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d + 20}px) scale(.2)`, opacity: 0 }],
      { duration: 650 + Math.random() * 350, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
    anim.onfinish = () => s.remove();
  }
}
document.addEventListener('click', (e) => {
  const b = e.target && e.target.closest && e.target.closest('.hb-go, .dl, .primary');
  if (b && !b.disabled && /download/i.test(b.textContent || '')) burst(e.clientX, e.clientY);
}, { passive: true });
new MutationObserver((recs) => {
  for (const r of recs) { const el = r.target; if (el.classList && el.classList.contains('m-done') && !/\bm-done\b/.test(r.oldValue || '')) { const b = el.getBoundingClientRect(); burst(b.left + b.width / 2, b.top + b.height / 2, 22); } }
}).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });

// Tab change as a View Transition: the click is held, the browser photographs the old page, then the click goes on to the app.
const passOn = new WeakSet();
document.addEventListener('click', (e) => {
  const tab = e.target && e.target.closest && e.target.closest('.topbar .tab:not(.qs-tab):not(.on), .subbar .backbtn');
  if (!tab || passOn.has(e) || !motionOn() || typeof document.startViewTransition !== 'function' || tab.disabled) return;
  e.stopPropagation(); e.preventDefault();
  document.startViewTransition(() => new Promise((done) => {
    const again = new MouseEvent('click', { bubbles: true, cancelable: true, view: window });
    passOn.add(again); tab.dispatchEvent(again);
    setTimeout(done, 40);   // Preact draws the new page right after the click; the browser then animates between the two
  }));
}, true);

// Scroll reveal (replaces a scroll-linked CSS animation on every card): cards past the first 24 get .m-rev once, when they first show.
const revealIO = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
  for (const en of entries) if (en.isIntersecting) { revealIO.unobserve(en.target); if (motionOn()) en.target.classList.add('m-rev'); }
}, { rootMargin: '0px 0px -8% 0px' }) : null;
function watchReveal(scope) {
  if (!revealIO || !scope || !scope.querySelectorAll) return;
  const list = scope.matches && scope.matches('.card') ? [scope] : scope.querySelectorAll(':is(.grid, .list) > .card:nth-child(n+25)');
  for (const c of list) if (c.matches(':is(.grid, .list) > .card:nth-child(n+25)')) revealIO.observe(c);
}
new MutationObserver((recs) => { for (const r of recs) for (const n of r.addedNodes) if (n.nodeType === 1) watchReveal(n); }).observe(document.body, { subtree: true, childList: true });
watchReveal(document.body);
