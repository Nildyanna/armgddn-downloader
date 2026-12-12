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
