// Loud Type (Dec 25 2026): a look where titles are the pictures. Every name fills its row, and the letters widen under the pointer.
// It is an ordinary entry in the theme menu (themes-custom.json, "loud-type"; "owner": true = only the owner is offered it for now).
// This file draws the header, Home, the page titles and the rows of a list; everything else is the App's own page in the look's colours
// (loudType.css), and every row keeps the App's own buttons, so nothing the App can do is missing here.
import { html, useState, useEffect, useMemo, useRef } from '../../native/vendor/ui.mjs';
import { t as tr } from './i18n.mjs';
import { motionOn } from './motion.mjs';
import { cleanTitle, comicTitle, fileSuffix, formatSize, homeItem, rankTrending, autoEnter, visibleItems, isRunningDownload, isPatchFolder, dayKey, letterOf, stubNotice, isPasswordFolder, gamePlatform } from './format.mjs';
import { splitWords, loudHasPage, CAP } from './loudText.mjs';
import { radarPicks, radarPath } from './radar.mjs';

const api = window.nativeAPI;

// ── letters ────────────────────────────────────────────────────────────────
const FONT = '900 100px Anybody, Impact, sans-serif';
const pen = document.createElement('canvas').getContext('2d');
let widths = new Map(), base = 85;
function measureFont() {
  widths = new Map(); pen.font = FONT;
  const m = pen.measureText('H'); base = 50 + ((m.fontBoundingBoxAscent || 93) - (m.fontBoundingBoxDescent || 24)) / 2;
}
measureFont();
const wide = (ch) => { if (ch === ' ') return 26; let w = widths.get(ch); if (!w) { w = pen.measureText(ch).width || 60; widths.set(ch, w); } return w; };
const run = (s) => { let n = 0; for (const c of s) n += wide(c); return n; };

const splitTitle = (text, W, H, max) => splitWords(text, W, H, max, run);

const shown = new Map();                 // the lines near the window: element -> its letters
let mx = -1, my = -1, stale = true, raf = 0, lite = false, slowTold = null;
const moving = () => !lite && motionOn();
const near = new IntersectionObserver((list) => {
  for (const e of list) {
    if (e.isIntersecting && !shown.has(e.target)) fillLine(e.target);
    else if (!e.isIntersecting && shown.has(e.target)) { shown.delete(e.target); e.target.textContent = ''; }
  }
  wake();
}, { rootMargin: '250px 0px' });
function fillLine(box) {
  const o = box._line, bits = document.createDocumentFragment();
  const L = Array.from(o.text.toUpperCase()).map((ch) => {
    if (ch === ' ') return { b: 26, k: 0, gap: true };
    const e = document.createElement('b'); e.textContent = ch; bits.append(e);
    return { e, b: wide(ch), k: 0 };
  });
  box.textContent = ''; box.append(bits);
  shown.set(box, { L, big: o.big, phase: o.phase, sum: L.reduce((a, l) => a + l.b, 0) || 1, W: 0, H: 0, busy: true });
}
// Reads every size first and writes afterwards. When nothing moves, nothing is read or written.
function paint(t) {
  const quiet = !moving(), wave = !quiet && [...shown.values()].some((r) => r.big);
  if (!stale && !wave && ![...shown.values()].some((r) => r.busy)) return false;
  stale = false;
  const now = [];
  for (const [box, r] of shown) {
    const b = box.getBoundingClientRect();
    if (b.width < 8 || b.height < 8 || b.bottom < 0 || b.top > innerHeight) continue;
    now.push([r, b, box.offsetWidth, box.offsetHeight]);
  }
  for (const [r, b, W, H] of now) {
    const pad = r.big ? 10 : Math.min(8, H * 0.1), under = !quiet && my >= b.top && my <= b.bottom && mx >= b.left && mx <= b.right;
    const waving = r.big && !quiet && !under;
    if (!under && !waving && !r.busy && W === r.W && H === r.H) continue;
    let total = 0, at = 0, still = true;
    for (const l of r.L) {
      const c = (at + l.b / 2) / r.sum * W; at += l.b;
      let goal = quiet ? 1 : 1 + 0.26 * Math.sin((waving ? t / 900 : 0) + c / W * 5.4 + r.phase);
      if (under) goal = 0.55 + 3.1 * Math.exp(-(((mx - b.left - c) / (W * 0.13)) ** 2));
      if (!l.k) l.k = goal;
      const d = goal - l.k;
      if (Math.abs(d) > 0.002) { l.k += d * (quiet ? 1 : 0.14); still = false; }
      l.w = l.b * (l.gap ? 0.6 : l.k); total += l.w;
    }
    r.busy = !still || under; r.W = W; r.H = H;
    // A short name in a wide row would become absurdly wide, so it stops growing there and sits at the left.
    const s = Math.min((W - pad * 2) / total, r.big ? 9 : 3.2 * H / (100 * CAP)), tall = Math.max(0.05, (H - pad * 2) / (100 * CAP)), y = (H - pad - base * tall).toFixed(1);
    let x = pad;
    for (const l of r.L) {
      const w = l.w * s;
      if (l.e) l.e.style.transform = `translate(${x.toFixed(1)}px,${y}px) scale(${(w / l.b * 0.985).toFixed(3)},${tall.toFixed(3)})`;
      x += w;
    }
  }
  return true;
}
// Below 30 frames a second for 5 seconds the letters stand still from then on (until the App restarts or the menu turns them back on).
let last = 0, frames = 0, spent = 0;
function tooSlow(t) {
  const d = t - last; last = t;
  if (d <= 0 || d > 1000 || lite || !motionOn()) { frames = spent = 0; return; }
  frames++; spent += d;
  if (spent < 5000) return;
  if (frames / spent * 1000 < 30) { lite = true; stale = true; if (slowTold) slowTold(); }
  frames = spent = 0;
}
function frame(t) { raf = 0; const drew = paint(t); if (drew) { tooSlow(t); wake(false); } else last = 0; }
function wake(all = true) { if (all) stale = true; if (!raf && shown.size) raf = requestAnimationFrame(frame); }
window.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; mx = e.clientX; my = e.clientY; wake(); }, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { my = -1; wake(); });
window.addEventListener('scroll', () => wake(), { passive: true, capture: true });
window.addEventListener('resize', () => wake());
new MutationObserver(() => { for (const r of shown.values()) r.busy = true; wake(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-anim', 'class'] });

function Line({ text, big, phase = 0 }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current; el._line = { text, big: !!big, phase };
    if (shown.has(el)) { fillLine(el); wake(); }
    near.observe(el);
    return () => { near.unobserve(el); shown.delete(el); };
  }, [text, big]);
  return html`<i class="lt-tx" aria-hidden="true" ref=${ref}></i>`;
}
const Lines = ({ text, W, H, max = 3 }) => useMemo(() => splitTitle(text, W, H, max), [text, W, H, max]).map((l, i) => html`<div class="lt-ln" key=${i} style=${'height:' + H + 'px'}><${Line} text=${l} phase=${i} /></div>`);

// Window width (for where names break), redrawn after a resize and once the font itself has arrived.
export function useLoud(on) {
  const [w, setW] = useState(window.innerWidth);
  const [, again] = useState(0);
  useEffect(() => {
    if (!on) return undefined;
    let tm = 0, live = true;
    const size = () => { clearTimeout(tm); tm = setTimeout(() => setW(window.innerWidth), 120); };
    window.addEventListener('resize', size);
    setW(window.innerWidth);
    document.fonts.load('900 100px Anybody', 'ARMGDDN').then(() => { if (!live) return; measureFont(); for (const el of [...shown.keys()]) fillLine(el); again((n) => n + 1); wake(); }).catch(() => { });
    return () => { live = false; clearTimeout(tm); window.removeEventListener('resize', size); };
  }, [on]);
  return w;
}

// ── header ─────────────────────────────────────────────────────────────────
export function LoudHeader({ pages, view, onPage, search, onSearch, canBack, canFwd, onBack, onForward, version, menu, extra, say }) {
  const [open, setOpen] = useState(false);
  const [slow, setSlow] = useState(lite);
  const box = useRef(null);
  useEffect(() => { slowTold = () => { setSlow(true); say(tr('Loud Type was running slowly here, so the letters now stay still.')); }; return () => { slowTold = null; }; });
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); } };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  const tab = (p) => html`<button type="button" key=${p.id} class=${'lt-pill' + (view === p.id ? ' on' : '')} aria-current=${view === p.id ? 'page' : undefined} onClick=${() => onPage(p.id)}>${p.label}${p.count ? html` <b>${p.count}</b>` : ''}</button>`;
  return html`<header class="lt-head">
    <button type="button" class="lt-arrow" title="Go back (Alt+Left)" aria-label="Go back (Alt+Left)" disabled=${!canBack} onClick=${onBack}>←</button>
    <button type="button" class="lt-arrow" title="Go forward (Alt+Right)" aria-label="Go forward (Alt+Right)" disabled=${!canFwd} onClick=${onForward}>→</button>
    <button type="button" class="lt-logo" title="Home" aria-label="Home" onClick=${() => onPage('home')}>ARMGDDN</button>
    <input class="search lt-find" type="search" placeholder="Search every section" aria-label="Search every section" value=${search} onInput=${(e) => onSearch(e.target.value)} />
    ${pages.filter((p) => p.top).map(tab)}
    ${extra || ''}
    <div class="lt-menu" ref=${box}><button type="button" class="lt-pill" aria-expanded=${open ? 'true' : 'false'} onClick=${() => setOpen(!open)}>Menu${pages.some((p) => !p.top && p.count) ? html` <b>${pages.reduce((n, p) => n + (p.top ? 0 : p.count || 0), 0)}</b>` : ''}</button>
      ${open ? html`<div class="lt-pop" onClick=${(e) => { if (e.target.closest('button')) setOpen(false); }}>${pages.filter((p) => !p.top).map(tab)}${menu}
        ${slow ? html`<button type="button" class="lt-pill" onClick=${() => { lite = false; setSlow(false); wake(); }}>${tr('Turn the moving letters back on')}</button>` : ''}
        <p>Created by Old Man of the Hills v${version}</p></div>` : ''}</div>
  </header>`;
}

export function LoudTitle({ text, W, max = 1 }) {
  const H = Math.round(Math.max(46, Math.min(92, window.innerHeight * 0.1)));
  return html`<h2 class="lt-title" aria-label=${text}><${Lines} text=${text} W=${W} H=${H} max=${max} /></h2>`;
}

// ── a row of a list: the name in big letters, and under it the App's own line with its size, badges and buttons ──
export function LoudRow(props) {
  const { Card, W, item, remote, folder } = props;
  const name = (item.comic && comicTitle(item)) || (item.isDir ? cleanTitle(item.name) : cleanTitle(item.name) + (fileSuffix(item.name) && !cleanTitle(item.name).endsWith(fileSuffix(item.name)) ? fileSuffix(item.name) : ''));
  const H = Math.round((W < 760 ? 40 : 50) + (W < 760 ? 14 : 42) * Math.min(1, Math.sqrt(Math.max(0, Number(item.downloadCount) || 0) / 400)));
  const hasPage = loudHasPage(remote, folder, item), stub = props.onStub ? stubNotice(remote, folder, item) : null;   // a stub sends the member to the other server, as its button does
  const open = props.batch ? props.batch.toggle : isPasswordFolder(remote, folder, item) ? (e) => e.currentTarget.parentElement.querySelector('.lbtns button').click() : stub ? () => props.onStub(stub) : hasPage ? () => props.onDetails(item) : item.isDir ? () => props.onOpen(item) : null;
  return html`<div data-letter=${letterOf(item.name)} class=${'lt-row' + (props.batch && props.batch.selected ? ' picked' : '')} style=${'--lt-h:' + H + 'px'}>
    <div class=${'lt-name' + (open ? ' go' : '')} title=${item.name} data-kbd="card" onClick=${open || undefined}><${Lines} text=${name} W=${W} H=${H} /></div>
    <${Card} ...${props} listMode=${true} /></div>`;
}

// ── Home ───────────────────────────────────────────────────────────────────
async function newestOf(remote) {
  const top = await api.browse(remote, ''); if (!top || !top.ok) return null;
  let files = (top.data && top.data.files) || [], folder = '';
  const into = autoEnter(remote, files);
  if (into) { const inner = await api.browse(remote, into); if (!inner || !inner.ok) return null; files = (inner.data && inner.data.files) || []; folder = into; }
  const list = visibleItems(remote, folder, files).filter((f) => f.isDir && !isPatchFolder(f.name));
  const at = (f) => String(f.firstSeenAt || f.modTime || '');
  return { total: list.length, items: list.slice().sort((a, b) => at(b).localeCompare(at(a))).slice(0, 7).map((f) => ({ ...f, _remote: remote, _folder: folder })) };
}
const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return ((h >>> 0) % 10007) / 10007; };
const asItem = (it) => { const parts = radarPath(it.path).split('/').filter(Boolean), name = parts.pop() || it.name; return { name, size: Number(it.size || it.sizeBytes) || 0, isDir: true, _remote: it.remote, _folder: parts.join('/'), coverArt: it.coverArt, downloadCount: it.downloadCount, releaseDate: it.releaseDate }; };

export function LoudHome({ tabs, quota, promo, W, history, myList, onSection, onDetails, onOpen, downloads }) {
  const [trend, setTrend] = useState(null);
  const [open, setOpen] = useState('');
  const [items, setItems] = useState({ for: '', list: null, total: 0 });
  const wrap = useRef(null), was = useRef(null), ask = useRef(0);
  useEffect(() => { let live = true; api.trending().then((r) => { if (live) setTrend(r && r.ok && r.data && r.data.windows ? r.data.windows : {}); }).catch(() => { if (live) setTrend({}); }); return () => { live = false; }; }, []);
  const hot = useMemo(() => { const w = trend || {}; return rankTrending((w.month && w.month.length ? w.month : w.week) || [], { limit: 14 }); }, [trend]);
  const rows = [...tabs.map((t) => ({ id: t, label: t })), { id: '#hot', label: 'Most downloaded' }, { id: '#radar', label: 'Game Radar' }, { id: '#gems', label: 'Hidden Gems' }];
  const load = async (id) => {
    if (id === '#hot') return { list: hot.slice(0, 8).map((e) => { const it = homeItem(e); return it && { ...it, note: tr('{n} downloads', { n: e.count.toLocaleString() }) }; }).filter(Boolean) };
    if (id === '#radar') {
      const p = await api.appProgress().catch(() => null), d = (p && p.ok && p.data) || {};
      return { list: radarPicks({ trending: trend || {}, history, myList, related: d.relatedCandidates, downloads: d.downloads, dismissed: [], seen: new Set(), offset: 0, noise: (k, w) => hash(dayKey() + k + w) }).slice(0, 8).map((x) => ({ ...asItem(x), note: x.why || x.reason || '' })) };
    }
    if (id === '#gems') { const r = await api.gems(); return r && r.ok ? { list: ((r.data && r.data.items) || []).map((g) => homeItem({ ...g, total: g.downloads })).filter(Boolean).slice(0, 8) } : null; }
    return newestOf(id).then((r) => r && { list: r.items, total: r.total });
  };
  // Rows glide to their new places; their sizes change once, not on every frame.
  const place = () => { was.current = [...wrap.current.children].map((x) => x.offsetTop); };
  useEffect(() => {
    if (!was.current || !wrap.current) return;
    const from = was.current; was.current = null;
    if (moving()) [...wrap.current.children].forEach((x, i) => { const d = (from[i] || 0) - x.offsetTop; if (d) x.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 440, easing: 'cubic-bezier(.7,0,.1,1)' }); });
    wake();
  }, [open]);
  const toggle = async (id) => {
    const n = ++ask.current;
    if (open === id) { place(); setOpen(''); return; }
    place(); setOpen(id); setItems({ for: id, list: null, total: 0 });
    let r = null; try { r = await load(id); } catch (e) { }
    if (n === ask.current) setItems({ for: id, list: r ? r.list : [], total: (r && r.total) || 0, failed: !r });
  };
  const running = (downloads || []).filter(isRunningDownload);
  const LH = Math.max(30, Math.round(window.innerHeight * 0.05));
  return html`<main class="lt-home">${promo}
    <div class=${'lt-rows' + (open ? ' has' : '')} ref=${wrap}>${rows.map((s, i) => html`<section key=${s.id} class=${'lt-sec' + (open === s.id ? ' on' : '')}>
      <button type="button" class="lt-secname" aria-expanded=${open === s.id ? 'true' : 'false'} aria-label=${s.label} disabled=${quota.has(s.id)} title=${quota.has(s.id) ? 'This section has used up its download quota. Try again later (it usually resets within 24 hours).' : ''} onClick=${() => toggle(s.id)}><${Line} text=${tr(s.label)} big=${!open} phase=${i * 1.3} /></button>
      ${open === s.id ? html`<div class="lt-list">
        ${s.id[0] === '#' ? '' : html`<button type="button" class="all" onClick=${() => onSection(s.id)}><${Line} text=${items.total ? tr('All {n} titles', { n: items.total.toLocaleString() }) : tr('Open {name}', { name: s.label })} /></button>`}
        ${items.list === null ? html`<p>Loading…</p>` : !items.list.length ? html`<p>${items.failed ? tr('This list did not load. Try again in a minute.') : tr('Nothing to show here yet.')}</p>`
          : items.list.map((it, n) => html`<button type="button" key=${it._remote + it.name} style=${'--i:' + n} aria-label=${cleanTitle(it.name)} onClick=${() => (s.id[0] === '#' || loudHasPage(it._remote, it._folder, it) ? onDetails(it) : onOpen(it))}><${Line} text=${splitTitle(cleanTitle(it.name), W - 170, LH, 1)[0]} /><span><i>${[s.id[0] === '#' ? gamePlatform({ group: it._remote, folder: it._folder }) : '', it.note || formatSize(it.size)].filter(Boolean).join(' · ')}</i></span></button>`)}
      </div>` : ''}
    </section>`)}</div>
    ${running.length || hot.length ? html`<footer class="lt-foot"><strong>${running.length ? 'Downloading' : 'Trending'}</strong><div class="lt-strip">${[0, 1].map((copy) => (running.length
      ? [...Array(Math.max(1, Math.ceil(8 / running.length)))].flatMap(() => running).map((d) => html`<span aria-hidden=${copy ? 'true' : undefined}>${cleanTitle(d.name || '')} <small>${Math.round(Number(d.progress) || 0)}%${d.totalSpeed ? ', ' + d.totalSpeed : ''}</small></span>`)
      : hot.map((e) => html`<button type="button" tabIndex=${copy ? -1 : 0} aria-hidden=${copy ? 'true' : undefined} onClick=${() => { const it = homeItem(e); if (it) onDetails(it); }}>${cleanTitle(e.title)} <small>${e.count.toLocaleString()}</small></button>`)))}</div></footer>` : ''}
  </main>`;
}

// Running downloads as names that fill with colour. The App's own Downloads page, with every button, follows below it.
export function LoudProgress({ downloads, W }) {
  const list = (downloads || []).filter(isRunningDownload).slice(0, 3);
  if (!list.length) return '';
  const H = Math.round(Math.max(44, Math.min(96, window.innerHeight * 0.1)));
  return html`<div class="lt-now" aria-hidden="true">${list.map((d) => { const s = splitTitle(cleanTitle(d.name || ''), W, H, 1)[0]; return html`<div class="lt-fill" key=${d.id} style=${'height:' + H + 'px;--p:' + Math.max(0, Math.min(100, Number(d.progress) || 0))}><${Line} text=${s} /><${Line} text=${s} /></div>`; })}</div>`;
}
