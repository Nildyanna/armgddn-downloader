// Quick search (George, Dec 4 2026): Ctrl+K (Cmd+K on a Mac) anywhere in the App opens one box that finds pages, settings, your games and
// every title in the library, and jumps straight there. Arrow keys move, Enter opens, Escape closes.
import { html, useState, useEffect, useRef, useMemo } from '../../native/vendor/ui.mjs';
import { t as tr } from './i18n.mjs';
import { searchMatches, searchEverywhere, cleanTitle } from './format.mjs';

// The Settings rows worth finding by name; each opens the Settings page.
export const SETTING_ROWS = ['Download folder', 'Downloads at the same time', 'Connections per file', 'Download speed limit', 'While a game is running', 'Download schedule',
  'Extract .7z files automatically', 'Check files after downloading', 'Language', 'Proxy', 'Notifications', 'Update automatically', 'Send error reports', 'Start with the computer', 'Lighter graphics'];

// The results for a query, best first: pages and settings, then your games, then library titles. Each { kind, label, sub, go }.
export function quickResults(query, { pages = [], settings = SETTING_ROWS, games = [], index = null, limit = 12 } = {}) {
  const q = String(query || '').trim();
  if (!q) return pages.slice(0, limit).map((p) => ({ kind: 'page', label: p.label, sub: tr('Page'), go: p }));
  const has = (s) => searchMatches(s, q) || searchMatches(tr(s), q);
  const out = [];
  for (const p of pages) if (has(p.label)) out.push({ kind: 'page', label: p.label, sub: tr('Page'), go: p });
  for (const s of settings) if (has(s)) out.push({ kind: 'setting', label: s, sub: tr('Settings'), go: { view: 'settings' } });
  for (const g of games) if (searchMatches(g.name, q)) out.push({ kind: 'game', label: cleanTitle(g.name), sub: tr('My Games'), go: { view: 'mygames' } });
  const lib = index ? searchEverywhere(index, q, limit) : [];
  for (const it of lib) out.push({ kind: 'title', label: cleanTitle(it.name), sub: it._remote || '', go: { item: it } });
  return out.slice(0, limit);
}

export function QuickSearch({ pages, index, needIndex, onPick, onClose, loadGames }) {
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const [games, setGames] = useState([]);
  const box = useRef(null);
  useEffect(() => { needIndex(); if (box.current) box.current.focus(); let live = true; Promise.resolve(loadGames()).then((g) => { if (live) setGames(g || []); }).catch(() => { }); return () => { live = false; }; }, []);
  const list = useMemo(() => quickResults(q, { pages, games, index }), [q, pages, games, index]);
  useEffect(() => setAt(0), [q]);
  const pick = (r) => { if (r) { onClose(); onPick(r.go); } };
  const key = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setAt((a) => Math.min(list.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(list[at]); }
  };
  return html`<div class="qs-back" onClick=${(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div class="qs" role="dialog" aria-modal="true" aria-label=${tr('Quick search')}>
      <input ref=${box} autoFocus class="qs-in" type="search" aria-label=${tr('Quick search')} placeholder=${tr('Search pages, settings, your games and the library')} value=${q} onInput=${(e) => setQ(e.target.value)} onKeyDown=${key} />
      <ul class="qs-list" role="listbox">${list.map((r, i) => html`<li key=${r.kind + r.label + i} role="option" aria-selected=${i === at} class=${i === at ? 'on' : ''} onMouseEnter=${() => setAt(i)} onClick=${() => pick(r)}><b>${r.label}</b><span>${r.sub}</span></li>`)}
        ${q.trim() && !list.length ? html`<li class="qs-none">${index ? tr('Nothing matches that.') : tr('Loading every section so it can be searched...')}</li>` : ''}</ul>
      <div class="qs-foot">${tr('↑ ↓ to move · Enter to open · Esc to close')}</div>
    </div></div>`;
}
