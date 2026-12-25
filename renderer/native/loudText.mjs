// Loud Type's rules that need no window: where a name breaks, which colour a section has, which rows have a page of their own.
import { canDownload, isPatchFolder } from './format.mjs';

// Splits a name over up to `max` lines so that letters H high in a row W wide are never squeezed below a readable width.
// A name too long even for that ends in "…"; the full name is in the row's tooltip and on its Details page.
export const CAP = 0.71;   // height of a capital, as a share of the font size
const TIGHT = 0.36;
export function splitWords(text, W, H, max, widthOf) {
  const words = String(text || '').toUpperCase().replace(/\s+/g, ' ').trim().split(' '), room = W / (TIGHT * H / (100 * CAP));
  for (let n = 1; ; n++) {
    const goal = widthOf(words.join(' ')) / n;
    let out = [''];
    for (const w of words) {
      const cur = out[out.length - 1], next = cur ? cur + ' ' + w : w;
      if (cur && out.length < n && widthOf(next) - widthOf(w) / 2 > goal) out.push(w); else out[out.length - 1] = next;
    }
    if (out.length > 1) out = out.map((l, i) => (i ? l.replace(/^[-–:|]\s+/, '') : l).replace(/\s+[-–|]$/, '')).filter(Boolean);   // no line starts or ends on a stray dash
    if (out.every((l) => widthOf(l) <= room)) return out;
    if (n >= max) return out.map((l) => { if (widthOf(l) <= room) return l; let s = Array.from(l); while (s.length > 1 && widthOf(s.join('') + '…') > room) s = s.slice(0, -1); return s.join('').trim() + '…'; });
  }
}

// ── the look's colours: one flat colour per section ────────────────────────
const COLOURS = { 'PCVR Games': 'vr', Testing: 'soon', '3D Printer Models': 'models', 'Pirated PC Apps': 'apps', Music: 'music', Comics: 'comics' };
export const loudColour = (view, remote, everywhere) => (view === 'home' ? 'home' : view === 'library' && !everywhere ? COLOURS[remote] || 'pc' : 'pc');

// A game or app folder with a Details page; anything else (a series, an album, a category) opens as a folder.
const PAGES = ['PC Games', 'PCVR Games', 'Testing', 'Pirated PC Apps'];
export const loudHasPage = (remote, folder, item) => !!item && !!item.isDir && PAGES.includes(remote) && !isPatchFolder(item.name) && canDownload(remote, folder, item) && /-ARMGDDN\b|\sv\d/i.test(String(item.name || ''));
