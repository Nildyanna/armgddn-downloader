// The App side of the Year in review (George, Dec 17 2026): loads the member's year from the site and mounts the story (yearReview.mjs)
// full screen over the app. Opened from the "Your 2026 in review is ready" bar, its inbox item, or My month's button.
import { html, useState, useEffect, useRef } from '../../native/vendor/ui.mjs';
import { mountYearReview } from './yearReview.mjs';
import { t as tr, language } from './i18n.mjs';

const api = window.nativeAPI;
const coverSrc = (url) => (url ? 'armgddn-img://c/?u=' + encodeURIComponent(url) : '');
export const YIR_HIDE_KEY = 'native.yirBarHidden';

// Full motion unless the member asked for less: the system setting, "Animations off" (html[data-anim="0"]) or "Lighter graphics" (html.lite).
export function yirMotion() {
  try {
    const root = document.documentElement;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    return root.dataset.anim !== '0' && !root.classList.contains('lite');
  } catch (e) { return true; }
}

/** Is the bar for this year hidden on this PC? */
export function barHidden(year) { try { return localStorage.getItem(YIR_HIDE_KEY) === String(year); } catch (e) { return false; } }
export function hideBar(year) { try { localStorage.setItem(YIR_HIDE_KEY, String(year)); } catch (e) { } }

export function YearReviewOverlay({ year, onClose }) {
  const host = useRef(null);
  const [st, setSt] = useState({ loading: true, data: null, error: '' });
  useEffect(() => {
    let live = true;
    api.myYear(year ? String(year) : '').then((r) => {
      if (!live) return;
      if (r && r.ok && r.data && r.data.success !== false) setSt({ loading: false, data: r.data, error: '' });
      else setSt({ loading: false, data: null, error: tr('Could not load your year') });
    });
    return () => { live = false; };
  }, [year]);
  useEffect(() => {
    if (!st.data || !host.current) return undefined;
    const ctl = mountYearReview(host.current, st.data, { t: tr, locale: language() === 'en' ? 'en-US' : language(), coverSrc, onClose, motion: yirMotion() });
    return () => ctl.destroy();
  }, [st.data]);
  useEffect(() => {
    if (st.data) return undefined;
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [st.data]);
  if (!st.data) {
    return html`<div class="yir-load" role="dialog" aria-modal="true" aria-label=${tr('Your {year} in review', { year: year || '' })}>
      <div style="text-align:center">${st.loading ? html`<div class="loading">${tr('Loading your year...')}</div>` : html`<div class="notice">${st.error}</div>`}
      <button class="yir-btn" onClick=${onClose}>${tr('Close')}</button></div></div>`;
  }
  return html`<div ref=${host}></div>`;
}

/** The bar at the top of the app while a review is in season (status from /api/my/year-review/status). */
export function YearReviewBar({ year, onOpen, onHide }) {
  return html`<div class="notice soft updatebar yirbar"><span>${tr('Your {year} in review is ready', { year })}</span>
    <button class="dbtn go" onClick=${onOpen}>${tr('Open')}</button><button class="dbtn" onClick=${onHide}>${tr('Hide')}</button></div>`;
}
