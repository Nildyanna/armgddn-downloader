// Controller support (docs/CONTROLLER.md). Works on whatever is on screen, so a new page needs nothing special: it moves the focus between the
// buttons, cards and boxes that are there and presses them the way a click or Enter does. In a look, which is a closed frame, the left stick moves
// a pointer instead (native/padLook.js). Nothing runs until a controller is connected and its first button pressed, and never while another
// program is in front.
import { createReader, pickNext, keyboardRows, moveKey, stepValue } from './gamepadNav.mjs';
import { t as tr, language } from './i18n.mjs';

const ITEMS = 'button,a[href],input:not([type=hidden]),select,textarea,summary,video,[tabindex]:not([tabindex="-1"])';
const LAYERS = '.overlay,.hb-page,.qs-back,.yir,.yir-load,.yir-share,[aria-modal="true"]';
const CARDS = '.card[tabindex],.lrow[tabindex]';
const TEXT = /^(text|search|password|email|url|tel|number|)$/;
const make = (cls, tag = 'div') => { const e = document.createElement(tag); e.className = cls; return e; };
const setNative = (el, v) => { const P = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement; Object.getOwnPropertyDescriptor(P.prototype, 'value').set.call(el, v); };
const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));
const key = (el, k, more) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...more }));

export function startController({ look = () => Promise.resolve(null), go = () => { }, getPads = () => navigator.getGamepads(), front = () => document.hasFocus() && !document.hidden } = {}) {
  const root = document.documentElement, reader = createReader();
  let enabled = true, timer = null, inUse = false, wasFront = false, last = performance.now(), lastRect = null, before = null, layerWas = null, sheet = null, settle = [];
  const ptr = { x: innerWidth / 2, y: innerHeight / 2, used: false, held: false, busy: false, dx: 0, dy: 0 };

  const hints = make('padhints'); hints.setAttribute('aria-hidden', 'true');
  const dot = make('padptr'); dot.hidden = true;

  // ----- what is on screen -----
  const shownBox = (e) => { if (!e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 ? r : null; };
  const topLayer = () => { let best = null, z = -1; for (const e of document.querySelectorAll(LAYERS)) { if (!shownBox(e)) continue; let n = 0; for (let x = e; x && x !== document.body; x = x.parentElement) n = Math.max(n, Number(getComputedStyle(x).zIndex) || 0); if (n >= z) { z = n; best = e; } } return best; };
  const lookFrame = () => { const f = document.querySelector('.lookwrap:not(.away) .lookframe'); return f && shownBox(f) && !topLayer() ? f : null; };
  const usable = (e) => !e.disabled && !e.closest('[inert],[aria-hidden="true"]') && !(e.tagName === 'VIDEO' && !e.controls);
  // A tick box is as big as its label, and the only control in a settings row as wide as the row, so moving down never steps past it.
  const boxOf = (e) => { const row = e.closest('.srow'); if (row && row.querySelectorAll(ITEMS).length === 1) return shownBox(row); return shownBox((/^(checkbox|radio)$/.test(e.type) && e.closest('label')) || e); };
  const items = (scope) => [...scope.querySelectorAll(ITEMS)].filter(usable);
  const scrolls = (() => { let memo = new Map(); const f = (e) => { if (memo.has(e)) return memo.get(e); let v = false; if (e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2) { const s = getComputedStyle(e); v = /auto|scroll/.test(s.overflowY + s.overflowX); } memo.set(e, v); return v; }; f.reset = () => { memo = new Map(); }; return f; })();
  // An item scrolled out of a box inside `within` cannot be reached from outside that box.
  const clipped = (e, r, within) => { const x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2; for (let p = e.parentElement; p && p !== within; p = p.parentElement) if (scrolls(p)) { const c = p.getBoundingClientRect(); if (x < c.left || x > c.right || y < c.top || y > c.bottom) return true; } return false; };
  const plain = (r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom });
  const current = () => { const e = document.activeElement; return e && e !== document.body && e.tagName !== 'IFRAME' && shownBox(e) ? e : null; };

  function focus(e) {
    if (!e) return;
    e.focus({ focusVisible: true, preventScroll: true });
    const label = /^(checkbox|radio)$/.test(e.type) && e.closest('label');
    document.querySelectorAll('.padon').forEach((x) => x.classList.remove('padon'));
    (label || e).classList.add('padon');
    e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const r = boxOf(e); if (r) lastRect = plain(r);
  }
  // Where to start on a page or in a window that was just opened.
  function firstIn(scope) {
    const all = items(scope).filter((e) => { const r = boxOf(e); return r && !clipped(e, r, scope); });
    if (scope !== document.body) return all.find((e) => e.matches('.primary,.hb-go')) || all.find((e) => !/^(Close|\u00d7|\u2715)$/i.test(e.textContent.trim())) || all[0] || null;
    const main = document.querySelector('main'), inMain = main ? all.filter((e) => main.contains(e)) : [];
    return inMain.find((e) => e.matches(CARDS)) || inMain[0] || all.find((e) => !e.closest('.banner,.topbar,.subbar,.lookbar')) || all.find((e) => e.matches('.topbar .tab.on')) || all[0] || null;
  }
  function move(dir) {
    scrolls.reset();
    const scope = topLayer() || document.body; const cur = current();
    if (!cur || !scope.contains(cur)) {
      if (lastRect && scope === document.body && layerWas === scope) {      // the item went away (a list redrew): carry on from where it was
        const all = items(scope).map((e) => [e, boxOf(e)]).filter(([e, r]) => r && !clipped(e, r, scope) && r.bottom > 0 && r.top < innerHeight);
        const near = all.map(([e, r]) => [e, Math.hypot(r.left - lastRect.l, r.top - lastRect.t)]).sort((a, b) => a[1] - b[1])[0];
        if (near && near[1] < 400) { focus(near[0]); return; }
      }
      layerWas = scope; focus(firstIn(scope)); return;
    }
    layerWas = scope;
    if ((dir === 'left' || dir === 'right') && cur.type === 'range') { setNative(cur, stepValue(cur.value, dir, cur)); fire(cur, 'input'); fire(cur, 'change'); return; }
    const fromRect = boxOf(cur) || shownBox(cur); if (!fromRect) return; const from = plain(fromRect); const seen = new Set([cur]);
    // First inside the list the item is in, then around it, so moving along a list never jumps to a bar that floats over it.
    const chain = []; for (let p = cur.parentElement; p && p !== scope; p = p.parentElement) if (scrolls(p)) chain.push(p); chain.push(scope);
    for (const box of chain) {
      const list = items(box).filter((e) => !seen.has(e)); list.forEach((e) => seen.add(e));
      const rects = list.map((e) => { const r = boxOf(e); if (!r || clipped(e, r, box)) return null; return { ...plain(r), inside: cur.contains(e), around: e.contains(cur) }; });
      const i = pickNext(from, rects, dir);
      if (i >= 0) { focus(list[i]); return; }
    }
    scroll(dir === 'down' ? 160 : dir === 'up' ? -160 : 0);                  // nothing further that way: show the rest of the page
  }
  function scrollBox() {
    const inner = current(); const ok = (e) => e && e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY);
    for (let p = inner; p; p = p.parentElement) if (ok(p)) return p;
    const scope = topLayer() || document.querySelector('main') || document.body;
    if (ok(scope)) return scope; let best = null; for (const e of scope.querySelectorAll('*')) if (ok(e) && shownBox(e) && (!best || e.clientHeight * e.clientWidth > best.clientHeight * best.clientWidth)) best = e;
    return best || document.scrollingElement;
  }
  const scroll = (dy) => { if (!dy) return; const b = scrollBox(); if (b) b.scrollTop += dy; };

  // ----- pressing -----
  function press(e) {
    if (!e) return;
    if (e.tagName === 'SELECT') { openList({ label: e.getAttribute('aria-label') || e.title || '', at: e.selectedIndex, options: [...e.options].map((o) => (o.disabled || o.hidden ? null : o.label)) }, (i) => { e.selectedIndex = i; fire(e, 'input'); fire(e, 'change'); }); return; }
    if (e.tagName === 'TEXTAREA' || (e.tagName === 'INPUT' && TEXT.test(e.type))) { if (!e.readOnly) openKeyboard(e); return; }
    if (e.tagName === 'VIDEO') { if (e.paused) e.play().catch(() => { }); else e.pause(); return; }
    if (e.type === 'range') return;
    if (/^(BUTTON|A|INPUT|SUMMARY)$/.test(e.tagName)) e.click();
    else if (key(e, 'Enter')) e.click();                                       // a card opens on Enter; anything that does not listen gets the click
  }
  // After a press the page may have changed: pick a start in a new window, and go back to the item that opened it when it closes.
  function settleSoon() {
    settle.forEach(clearTimeout);
    settle = [60, 300, 900].map((ms) => setTimeout(() => {
      if (!inUse || sheet || lookFrame()) return;
      const scope = topLayer() || document.body, cur = current();
      if (scope !== document.body) { if (!cur || !scope.contains(cur)) { layerWas = scope; const f = firstIn(scope); focus(f); } if (scope.closest('.qs-back') && !sheet) { const q = scope.querySelector('input'); if (q && !q.value) openKeyboard(q); } } else if (before && before.isConnected && layerWas !== document.body && !cur) { layerWas = scope; focus(before); } else if (!cur && ms === 900) { layerWas = scope; focus(firstIn(scope)); }
      hint();
    }, ms));
  }
  const back = () => {
    const layer = topLayer();
    const cur = current();
    if (layer) key(cur && layer.contains(cur) ? cur : layer, 'Escape'); else { if (cur && /^(INPUT|TEXTAREA|SELECT)$/.test(cur.tagName)) cur.blur(); key(document.body, 'Escape'); }
    if (layer) setTimeout(() => { if (layer.isConnected && topLayer() === layer && layer.closest('.overlay')) layer.closest('.overlay').click(); }, 150);   // a window that does not listen for Esc closes on its edge
  };

  // ----- choosing from a list, and typing: both drawn here, with their own selection, so the box being filled in keeps the focus -----
  function closeSheet() { if (!sheet) return; const s = sheet; sheet = null; s.el.remove(); if (s.done) s.done(); hint(); }
  function openList({ label, at, options }, choose) {
    closeSheet();
    const el = make('padsheet padlist'); el.setAttribute('role', 'listbox'); const h = make('padtitle'); h.textContent = label; const ul = make('padoptions'); el.append(h, ul);
    const rows = options.map((o, i) => { if (o === null) return null; const b = make('padoption'); b.textContent = o; b.onclick = () => { closeSheet(); choose(i); settleSoon(); }; ul.append(b); return { b, i }; }).filter(Boolean);
    if (!rows.length) return;
    let n = Math.max(0, rows.findIndex((r) => r.i === at)); if (rows[n]) rows[n].b.classList.add('now');
    const draw = () => { rows.forEach((r, j) => r.b.classList.toggle('sel', j === n)); rows[n].b.scrollIntoView({ block: 'nearest' }); };
    document.body.append(el); draw();
    sheet = { el, kind: 'list', on(b) { const j = { up: -1, down: 1, lb: -10, rb: 10 }[b]; if (j) { n = Math.abs(j) === 1 ? (n + j + rows.length) % rows.length : Math.max(0, Math.min(rows.length - 1, n + j)); draw(); } else if (b === 'a') rows[n].b.onclick(); else if (b === 'b') closeSheet(); } };
    hint();
  }
  // field: a box on the page, or for a look { value, label, secret, write(text, enter) }.
  function openKeyboard(field) {
    closeSheet();
    const page = field instanceof Element; const russian = language() === 'ru'; let value = String(field.value || ''), layout = page && field.type === 'number' ? 'sym' : 'abc', at = [1, 0];
    const el = make('padsheet padkeys'), show = make('padvalue'), grid = make('padgrid'); el.append(show, grid);
    const names = { shift: '\u21e7', sym: '#+=', space: tr('Space'), back: '\u232b', enter: tr('Enter'), done: tr('Done'), rus: 'РУС' };
    const max = page && field.maxLength > 0 ? field.maxLength : 1000;
    if (page) { field.focus({ preventScroll: true }); field.scrollIntoView({ block: 'center' }); }
    const write = (v) => { value = v.slice(0, max); if (page) { setNative(field, value); fire(field, 'input'); } else field.write(value, false); draw(); };
    const press1 = (k) => {
      if (k === 'shift') { layout = layout === 'ABC' ? 'abc' : 'ABC'; draw(); } else if (k === 'sym') { layout = layout === 'sym' ? 'abc' : 'sym'; draw(); } else if (k === 'rus') { layout = layout === 'rus' ? 'abc' : 'rus'; draw(); }
      else if (k === 'space') write(value + ' '); else if (k === 'back') write([...value].slice(0, -1).join(''));
      else if (k === 'enter') { closeSheet(); if (page) { key(field, 'Enter'); fire(field, 'change'); } else field.write(value, true); settleSoon(); }
      else if (k === 'done') { closeSheet(); settleSoon(); } else { write(value + k); if (layout === 'ABC') { layout = 'abc'; draw(); } }
    };
    const draw = () => {
      const rows = keyboardRows(layout, russian); at = [Math.min(at[0], rows.length - 1), 0 + Math.min(at[1], rows[Math.min(at[0], rows.length - 1)].length - 1)];
      show.textContent = ((page ? field.type === 'password' : field.secret) ? '\u2022'.repeat([...value].length) : value) || (page ? field.placeholder || field.getAttribute('aria-label') || '' : field.label) || '\u00a0'; show.classList.toggle('empty', !value);
      grid.replaceChildren(...rows.map((r, i) => { const row = make('padrow'); row.append(...r.map((k, j) => { const b = make('padkey' + (k.length > 1 ? ' wide' : '') + (at[0] === i && at[1] === j ? ' sel' : '') + (k === 'shift' && layout === 'ABC' ? ' on' : '')); b.textContent = names[k] || k; b.onpointerdown = (e) => { e.preventDefault(); at = [i, j]; press1(k); }; return b; })); return row; }));
    };
    document.body.append(el); draw();
    sheet = { el, kind: 'keys', done: page ? () => { fire(field, 'change'); } : null, on(b) { const rows = keyboardRows(layout, russian);
      if (['up', 'down', 'left', 'right'].includes(b)) { at = moveKey(rows, at, b); draw(); } else if (b === 'a') press1(rows[at[0]][at[1]]); else if (b === 'x') press1('back'); else if (b === 'y') press1('space'); else if (b === 'lb') press1('shift'); else if (b === 'rb') press1('sym'); else if (b === 'menu' || b === 'b') press1('done'); } };
    hint();
  }

  // ----- a look: a pointer -----
  const placeDot = () => { dot.style.transform = 'translate(' + Math.round(ptr.x) + 'px,' + Math.round(ptr.y) + 'px)'; };
  const inFrame = (f) => { const r = f.getBoundingClientRect(); return ptr.x >= r.left && ptr.x < r.right && ptr.y >= r.top && ptr.y < r.bottom ? { x: ptr.x - r.left, y: ptr.y - r.top } : null; };
  const send = (m) => Promise.resolve(look(m)).then((r) => (r && r.ok ? r.data : null)).catch(() => null);
  function sendMove(f) {                                                      // one at a time: a slow look gets fewer moves, never a queue of old ones
    if (ptr.busy) return; const p = inFrame(f); if (!p) return;
    const m = { t: 'move', ...p, dx: ptr.dx, dy: ptr.dy }; ptr.dx = 0; ptr.dy = 0; ptr.busy = true;
    send(m).then((r) => { ptr.busy = false; dot.classList.toggle('over', !!(r && r.over)); if (ptr.dx || ptr.dy) { const f2 = lookFrame(); if (f2) sendMove(f2); } });
  }
  function movePointer(f, stick, dt) {
    if (!stick.x && !stick.y) return;
    const fast = Math.max(700, innerWidth * 0.55) * dt; const curve = (v) => v * (0.35 + 0.65 * Math.abs(v)); const ox = ptr.x, oy = ptr.y;
    ptr.x = Math.max(0, Math.min(innerWidth - 1, ptr.x + curve(stick.x) * fast)); ptr.y = Math.max(0, Math.min(innerHeight - 1, ptr.y + curve(stick.y) * fast));
    ptr.dx += ptr.x - ox; ptr.dy += ptr.y - oy; ptr.used = true; placeDot(); sendMove(f);
  }
  async function lookUp(f) {
    if (!ptr.held) return; ptr.held = false; const p = inFrame(f) || { x: 0, y: 0 }; const r = await send({ t: 'up', ...p });
    if (r && r.select) openList(r.select, (i) => send({ t: 'choose', i }));
    else if (r && r.text) openKeyboard({ ...r.text, write: (v, enter) => send({ t: 'set', v, enter }) });
    settleSoon();
  }
  function lookButton(f, b) {
    if (b === 'a') {
      if (!ptr.used) { send({ t: 'key', key: 'Enter' }).then(settleSoon); return; }
      const p = inFrame(f); if (p) { ptr.held = true; send({ t: 'down', ...p }); return; }
      const e = document.elementFromPoint(ptr.x, ptr.y); const hit = e && e.closest(ITEMS); if (hit && usable(hit)) { press(hit); settleSoon(); }
    } else if (b === 'b') send({ t: 'key', key: 'Escape' });
    else if (['up', 'down', 'left', 'right'].includes(b)) { ptr.used = false; send({ t: 'key', key: 'Arrow' + b[0].toUpperCase() + b.slice(1) }); }
  }

  // ----- the bar with what each button does -----
  let hintNow = '', asked = 0;
  function hint() {
    const l = sheet ? (sheet.kind === 'keys' ? [['A', 'Type'], ['X', 'Delete'], ['Y', 'Space'], ['LB', 'Capitals'], ['RB', 'Symbols'], ['B', 'Done']] : [['A', 'Select'], ['B', 'Cancel']])
      : topLayer() ? [['A', 'Select'], ['B', 'Close']] : [['A', 'Select'], ['B', 'Back'], ['X', 'Search'], ['Y', 'My List'], ['LB RB', 'Sections'], ['Menu', 'Downloads']];
    const k = JSON.stringify(l) + language(); if (k === hintNow) return; hintNow = k;
    hints.replaceChildren(...l.map(([b, t]) => { const s = make('padhint', 'span'); const c = make('padbtn b' + b[0], 'b'); c.textContent = b; s.append(c, ' ' + tr(t)); return s; }));
  }
  function use(on) {
    if (inUse === on) return; inUse = on; root.classList.toggle('pad', on); hints.hidden = !on;
    if (on) { hint(); } else { closeSheet(); dot.hidden = true; document.querySelectorAll('.padon').forEach((x) => x.classList.remove('padon')); }
  }

  function button(b) {
    if (sheet) { sheet.on(b); return; }
    const f = lookFrame(), layer = topLayer();
    if (b === 'x' && !layer) { before = current(); go('search'); settleSoon(); return; }
    if (!layer && (b === 'y' || b === 'menu' || b === 'lb' || b === 'rb')) { go({ y: 'mylist', menu: 'downloads', lb: 'prev', rb: 'next' }[b]); lastRect = null; settleSoon(); return; }
    if (f && ['a', 'b', 'up', 'down', 'left', 'right'].includes(b)) { lookButton(f, b); return; }
    if (['up', 'down', 'left', 'right'].includes(b)) { move(b); hint(); return; }
    if (b === 'a') { const c = current(); const scope = layer || document.body; if (!c || !scope.contains(c)) { focus(firstIn(scope)); return; } if (!layer) before = c; press(c); settleSoon(); return; }
    if (b === 'b') { back(); settleSoon(); return; }
    if (b === 'lt' || b === 'rt') { const s = scrollBox(); if (s) s.scrollTop += (b === 'rt' ? 1 : -1) * s.clientHeight * 0.85; }
  }

  function tick() {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    const isFront = enabled && front(); if (!isFront) { if (wasFront) { const f = lookFrame(); if (f) lookUp(f); } wasFront = false; return; }
    if (!wasFront) { wasFront = true; reader.hold(); }
    const f = lookFrame(); const s = reader.read(getPads(), now, !f || !!sheet);
    if (!s.connected) { use(false); clearInterval(timer); timer = null; return; }
    if (s.pressed.length || s.left.x || s.left.y || s.right.x || s.right.y) use(true);
    if (!inUse) return;
    if (f && now - asked > 250) { const first = !asked || now - asked > 1000; asked = now; send({ t: 'mouse' }).then((r) => { if (r && r.mouse && !first) use(false); }); }   // the mouse over a look is seen only in there
    dot.hidden = !f || !!sheet || !ptr.used;
    if (f && !sheet) movePointer(f, s.left, dt);
    if (s.released.includes('a') && f) lookUp(f);
    if (s.right.y && !sheet) { const dy = s.right.y * Math.abs(s.right.y) * 1900 * dt; const p = f && inFrame(f); if (p) send({ t: 'wheel', ...(ptr.used ? p : { x: innerWidth / 2, y: innerHeight / 2 }), dy }); else scroll(dy); }
    for (const b of s.pressed) button(b);
  }
  const start = () => { if (!timer && enabled) { last = performance.now(); timer = setInterval(tick, 16); } };
  // The mouse or the keyboard is in use again. A page that moves under a resting mouse also sends mousemove, from the same place: not that.
  let mouse = null;
  const away = (e) => {
    if (!e.isTrusted) return;
    if (e.type === 'mousemove') { const was = mouse; mouse = [e.clientX, e.clientY]; if (!was || (was[0] === mouse[0] && was[1] === mouse[1])) return; }
    if (inUse) use(false);
  };

  document.body.append(hints, dot); hints.hidden = true; placeDot();
  const seePad = () => { if ([...(getPads() || [])].some(Boolean)) start(); };
  window.addEventListener('gamepadconnected', start); window.addEventListener('focus', seePad); window.addEventListener('mousemove', away, true); window.addEventListener('mousedown', away, true); window.addEventListener('keydown', away, true);
  seePad();
  return {
    move, firstIn,                                                              // for the reach check
    setEnabled(on) { enabled = !!on; if (enabled) seePad(); else { use(false); clearInterval(timer); timer = null; } },
    stop() { use(false); clearInterval(timer); hints.remove(); dot.remove(); window.removeEventListener('gamepadconnected', start); window.removeEventListener('focus', seePad); for (const t of ['mousemove', 'mousedown', 'keydown']) window.removeEventListener(t, away, true); },
  };
}
