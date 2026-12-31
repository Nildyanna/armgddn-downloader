// The Month in review look for every Admin and Owner page (George, Dec 2 2026: "apply that style to everything in the admin/owner
// panel"). The page header shrinks into a slim tab bar once you scroll, number cards count up, and panels, charts, rank bars and
// tables grow in the first time they come into view. Pages keep their own markup: this only adds classes (.small, .mv-in) and the
// count-up. Nothing is hidden while it waits: with reduced motion or no observer, everything is shown at once.
import { useEffect, useState } from '../../native/vendor/ui.mjs';

export const reducedMotion = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

// The element that scrolls the page: the element itself or the nearest ancestor with overflow auto/scroll, else the window.
// (In the App, main.adminpage scrolls itself; Dec 2 2026 the header never shrank because only its parents were checked.)
export function scrollPane(el) {
  let p = el;
  while (p && p !== document.body) { const o = getComputedStyle(p).overflowY; if (o === 'auto' || o === 'scroll') return p; p = p.parentElement; }
  return window;
}

// true once the page has scrolled past `after` pixels.
// The header shrinks when this turns true, which makes the page shorter. On a short page (Missing art with one row, George 2026-12-13)
// that pulled the scroll back above `after`, the header grew again, and the two kept swapping at the bottom ("glitching out"). So it
// turns true only when the page can still scroll SHRINK_ROOM px further than `after`, and turns false only near the top (after / 4).
export const SHRINK_ROOM = 160;
export function scrolledPastNext(wasPast, top, maxScroll, after) {
  if (after < 50) return top > after;                 // the slim "lifted" line only changes colours, not the height
  if (wasPast) return top > after / 4;
  return top > after && maxScroll > after + SHRINK_ROOM;
}
export function useScrolledPast(ref, after = 140, deps = []) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const pane = scrollPane(el);
    const top = () => (pane === window ? window.scrollY : pane.scrollTop);
    const room = () => (pane === window ? document.documentElement.scrollHeight - window.innerHeight : pane.scrollHeight - pane.clientHeight);
    const on = () => setPast((was) => scrolledPastNext(was, top(), room(), after));
    pane.addEventListener('scroll', on, { passive: true }); on();
    return () => pane.removeEventListener('scroll', on);
  }, deps);
  return past;
}

// "12,345" -> 12345; anything that is not a plain number (sizes, words, times) is left alone.
export function plainNumber(text) {
  const s = String(text == null ? '' : text).trim();
  if (!/^-?\d{1,3}(,\d{3})*(\.\d+)?$|^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s.replace(/,/g, ''));
  return Number.isFinite(n) ? { n, dec: (s.split('.')[1] || '').length } : null;
}

// It writes into the text the page itself made (node.data). Setting el.textContent swapped that text for a new one, so the page went on updating the
// old one, which nobody saw: every number that had counted up stayed as it was until the page was opened again (Dec 31 2026).
export function countUp(el) {
  if (el.dataset.mvCounted) return;
  el.dataset.mvCounted = '1';
  const node = el.firstChild;
  if (!node || node.nodeType !== 3 || el.childNodes.length !== 1) return;
  const p = plainNumber(node.data);
  if (!p || !p.n) return;
  const end = node.data, t0 = performance.now(), dur = 900;
  let wrote = end;
  const tick = (t) => {
    // The page refreshed this number while it was counting: its new value wins, stop here.
    if (!node.isConnected || node.data !== wrote) return;
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    wrote = k < 1 ? (p.n * e).toLocaleString('en-US', { minimumFractionDigits: p.dec, maximumFractionDigits: p.dec }) : end;
    node.data = wrote;
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const TARGETS = '.acards, .apanel, .atable, .arank, .akv, .acontrols, .lmap, .mv-block';

// Marks each block .mv-in the first time it is on screen (counting its numbers up), including blocks that load later.
export function useRevealOnScroll(ref, deps = []) {
  useEffect(() => {
    const root = ref.current; if (!root) return undefined;
    root.classList.add('mv-on');
    const showAll = () => root.querySelectorAll(TARGETS).forEach((b) => b.classList.add('mv-in'));
    if (reducedMotion() || !('IntersectionObserver' in window) || !('MutationObserver' in window)) { root.classList.remove('mv-on'); return undefined; }
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      e.target.classList.add('mv-in');
      e.target.querySelectorAll('.avalue').forEach(countUp);
    }), { threshold: 0.12 });
    const watch = () => root.querySelectorAll(TARGETS).forEach((b) => { if (!b.dataset.mvWatched) { b.dataset.mvWatched = '1'; io.observe(b); } });
    watch();
    const mo = new MutationObserver(() => watch());
    mo.observe(root, { childList: true, subtree: true });
    // A page refreshes its numbers every few seconds: only the first view animates, later values just change.
    return () => { io.disconnect(); mo.disconnect(); showAll(); };
  }, deps);
}
