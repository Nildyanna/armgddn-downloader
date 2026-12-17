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
  const [st, setSt] = useState({ loading: true, data: null, error: '', share: null });
  const [sharing, setSharing] = useState(false);
  useEffect(() => {
    let live = true;
    const shareOf = (y) => (api.myYearShare && y ? api.myYearShare(String(y)) : Promise.resolve(null)).catch(() => null);
    api.myYear(year ? String(year) : '').then(async (r) => {
      if (!live) return;
      if (!(r && r.ok && r.data && r.data.success !== false)) { setSt({ loading: false, data: null, error: tr('Could not load your year'), share: null }); return; }
      // Share only when the site says this member may post somewhere and there is a year to show.
      const s = r.data.totals && r.data.totals.downloads ? await shareOf(r.data.year) : null;
      if (!live) return;
      setSt({ loading: false, data: r.data, error: '', share: s && s.ok && s.data && s.data.enabled && (s.data.chats || []).length ? s.data : null });
    });
    return () => { live = false; };
  }, [year]);
  useEffect(() => {
    if (!st.data || !host.current) return undefined;
    const ctl = mountYearReview(host.current, st.data, { t: tr, locale: language() === 'en' ? 'en-US' : language(), coverSrc, onClose, motion: yirMotion(), onShare: st.share ? () => setSharing(true) : undefined });
    return () => ctl.destroy();
  }, [st.data, st.share]);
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
  return html`<div ref=${host}></div>${sharing && st.share ? html`<${ShareSheet} year=${st.data.year} share=${st.share} onClose=${() => setSharing(false)} />` : ''}`;
}

// Whole sentences per chat (not a chat name put into a sentence), so every language can translate them properly.
const chatName = (key) => (key === 'staff' ? tr('Staff chat') : tr('VIP chat'));
const postLabel = (key) => (key === 'staff' ? tr('Post to the Staff chat') : tr('Post to the VIP chat'));
const postedLabel = (key) => (key === 'staff' ? tr('Posted to the Staff chat.') : tr('Posted to the VIP chat.'));
export function shareError(err) {
  const status = err && err.status;
  if (status === 429) return tr('You already shared it there today. You can share it again tomorrow.');
  if (status === 403) return tr('You cannot post in that chat.');
  return tr('Could not post it. Try again later.');
}

/** Shows the exact picture and caption first; posts only on the member's click (once per chat per day, checked by the site too). */
export function ShareSheet({ year, share, onClose }) {
  const chats = share.chats || [];
  const first = chats.find((c) => !c.sharedToday) || chats[0];
  const [chat, setChat] = useState(first ? first.key : 'vip');
  const [pv, setPv] = useState({ loading: true, image: '', caption: '', error: '' });
  const [post, setPost] = useState({ busy: false, done: '', error: '' });
  const box = useRef(null);
  useEffect(() => {
    let live = true;
    api.myYearSharePreview(String(year)).then((r) => {
      if (!live) return;
      if (r && r.ok && r.data && r.data.image) setPv({ loading: false, image: r.data.image, caption: r.data.caption || '', error: '' });
      else setPv({ loading: false, image: '', caption: '', error: tr('Could not make the picture. Try again later.') });
    });
    const k = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', k, true);
    if (box.current) box.current.focus();
    return () => { live = false; window.removeEventListener('keydown', k, true); };
  }, [year]);
  const cur = chats.find((c) => c.key === chat) || {};
  const send = async () => {
    setPost({ busy: true, done: '', error: '' });
    const r = await api.myYearSharePost(String(year), chat);
    if (r && r.ok && r.data && r.data.success) { cur.sharedToday = true; setPost({ busy: false, done: postedLabel(chat), error: '' }); }
    else setPost({ busy: false, done: '', error: shareError(r && r.error) });
  };
  return html`<div class="yir-share" role="dialog" aria-modal="true" aria-label=${tr('Share your {year} in review', { year })} tabindex="-1" ref=${box}>
    <div class="yir-share-box">
      <h2>${tr('Share your {year} in review', { year })}</h2>
      ${pv.loading ? html`<div class="loading">${tr('Making your picture...')}</div>` : pv.error ? html`<div class="notice">${pv.error}</div>` : html`
        <img class="yir-share-img" src=${pv.image} alt=${tr('Your {year} in review', { year })} />
        <p class="yir-share-cap">${pv.caption}</p>`}
      ${chats.length > 1 ? html`<div class="yir-share-chats" role="radiogroup" aria-label=${tr('Post to')}>
        ${chats.map((c) => html`<label><input type="radio" name="yirchat" checked=${chat === c.key} onChange=${() => { setChat(c.key); setPost({ busy: false, done: '', error: '' }); }} /> ${chatName(c.key)}</label>`)}</div>` : ''}
      <p class="yir-share-note">${tr('This posts the picture and the line above in the chat, where everyone there can see it. Once a day per chat.')}</p>
      ${post.done ? html`<div class="notice soft">${post.done}</div>` : ''}${post.error ? html`<div class="notice">${post.error}</div>` : ''}
      ${!post.done && cur.sharedToday ? html`<div class="notice soft">${tr('You already shared it there today. You can share it again tomorrow.')}</div>` : ''}
      <div class="yir-btns">
        <button type="button" class="yir-btn" onClick=${onClose}>${post.done ? tr('Close') : tr('Cancel')}</button>
        ${post.done ? '' : html`<button type="button" class="yir-btn primary" disabled=${post.busy || !pv.image || cur.sharedToday} onClick=${send}>${post.busy ? tr('Posting...') : postLabel(chat)}</button>`}
      </div>
    </div>
  </div>`;
}

/** The bar at the top of the app while a review is in season (status from /api/my/year-review/status). */
export function YearReviewBar({ year, onOpen, onHide }) {
  return html`<div class="notice soft updatebar yirbar"><span>${tr('Your {year} in review is ready', { year })}</span>
    <button class="dbtn go" onClick=${onOpen}>${tr('Open')}</button><button class="dbtn" onClick=${onHide}>${tr('Hide')}</button></div>`;
}
