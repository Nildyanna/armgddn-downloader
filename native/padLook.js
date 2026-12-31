'use strict';
// Controller presses inside a look. A look runs in a closed frame the page cannot reach, and it accepts "download" only straight after a real
// press, so the main process runs the press in the frame as a member's action. The page may ask only for the few things in clean(); nothing it
// sends becomes code: numbers and words are checked here and go in as JSON.
const KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape']);
const num = (v, min, max) => { const n = Number(v); return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n * 10) / 10)) : null; };

function clean(m) {
  if (!m || typeof m !== 'object') return null;
  if (m.t === 'mouse') return { t: 'mouse' };
  if (m.t === 'key') return KEYS.has(m.key) ? { t: 'key', key: m.key } : null;
  if (m.t === 'set') return { t: 'set', v: String(m.v == null ? '' : m.v).slice(0, 300), enter: m.enter === true };
  if (m.t === 'choose') { const i = num(m.i, 0, 5000); return i === null ? null : { t: 'choose', i: Math.round(i) }; }
  if (!['move', 'down', 'up', 'wheel'].includes(m.t)) return null;
  const x = num(m.x, 0, 20000), y = num(m.y, 0, 20000); if (x === null || y === null) return null;
  const o = { t: m.t, x, y };
  if (m.t === 'move') { o.dx = num(m.dx, -400, 400) || 0; o.dy = num(m.dy, -400, 400) || 0; }
  if (m.t === 'wheel') o.dy = num(m.dy, -600, 600) || 0;
  return o;
}

// Runs in the look. Kept as one function with no outside names.
function inLook(m) {
  const S = window.__pad || (Object.defineProperty(window, '__pad', { value: { held: false, el: null, field: null } }), window.__pad);
  if (m.t === 'mouse') {                                      // has the real mouse or keyboard been used in here since the last time?
    if (!S.watch) { S.watch = true; let was = null; const used = (e) => { if (!e.isTrusted) return; if (e.type === 'mousemove') { const p = was; was = [e.clientX, e.clientY]; if (!p || (p[0] === was[0] && p[1] === was[1])) return; } S.mouse = true; }; for (const t of ['mousemove', 'mousedown', 'keydown']) window.addEventListener(t, used, true); }
    const r = { mouse: S.mouse === true }; S.mouse = false; return r;
  }
  if (m.t === 'key') {
    const el = document.activeElement || document.body; const o = { key: m.key, code: m.key, bubbles: true, cancelable: true };
    const go = el.dispatchEvent(new KeyboardEvent('keydown', o)); el.dispatchEvent(new KeyboardEvent('keyup', o));
    if (go && m.key === 'Enter' && el !== document.body && /^(BUTTON|A)$/.test(el.tagName)) el.click();
    return null;
  }
  if (m.t === 'set') {
    const f = S.field; if (!f || !f.isConnected) return null;
    f.focus(); f.value = m.v; f.dispatchEvent(new Event('input', { bubbles: true }));
    if (m.enter) { f.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); f.blur(); }
    return null;
  }
  if (m.t === 'choose') { const f = S.field; if (f && f.isConnected && f.options && f.options[m.i]) { f.selectedIndex = m.i; f.dispatchEvent(new Event('change', { bubbles: true })); } return null; }
  const at = document.elementFromPoint(m.x, m.y) || document.body;
  const base = { bubbles: true, cancelable: true, composed: true, clientX: m.x, clientY: m.y, screenX: m.x, screenY: m.y, movementX: m.dx || 0, movementY: m.dy || 0, view: window };
  const both = (kind, buttons) => {
    const o = { ...base, button: kind === 'move' ? -1 : 0, buttons };
    const el = S.held && S.el && S.el.isConnected && kind !== 'down' ? S.el : at;
    el.dispatchEvent(new PointerEvent('pointer' + kind, { ...o, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
    el.dispatchEvent(new MouseEvent('mouse' + kind, { ...o, button: 0 }));
  };
  if (m.t === 'wheel') { at.dispatchEvent(new WheelEvent('wheel', { ...base, deltaY: m.dy, deltaMode: 0 }));
    for (let e = at; e; e = e.parentElement) { const s = getComputedStyle(e).overflowY; if (e.scrollHeight > e.clientHeight + 2 && (s === 'auto' || s === 'scroll')) { e.scrollTop += m.dy; break; } }
    return null; }
  if (m.t === 'move') {
    if (S.over !== at) { const o = { ...base, pointerId: 1, pointerType: 'mouse', isPrimary: true }; if (S.over && S.over.isConnected) S.over.dispatchEvent(new PointerEvent('pointerout', { ...o, relatedTarget: at })); at.dispatchEvent(new PointerEvent('pointerover', { ...o, relatedTarget: S.over || null })); S.over = at; }
    both('move', S.held ? 1 : 0); return { over: !!at.closest('button,a,select,input,[data-k]') };
  }
  if (m.t === 'down') { both('down', 1); S.held = true; S.el = at; return null; }
  both('up', 0); const from = S.el; try { if (from && from.hasPointerCapture(1)) from.releasePointerCapture(1); } catch (e) { } S.held = false; S.el = null;
  const field = at.closest('input:not([type=checkbox]):not([type=radio]):not([type=range]),textarea,select');
  if (field && !field.disabled) {
    S.field = field; field.focus();
    if (field.tagName === 'SELECT') return { select: { label: field.getAttribute('aria-label') || field.title || '', at: field.selectedIndex, options: [...field.options].map((o) => (o.disabled || o.hidden ? null : o.label)) } };
    return { text: { label: field.getAttribute('aria-label') || field.placeholder || '', value: field.value, secret: field.type === 'password' } };
  }
  let hit = from && from.isConnected ? from : null; while (hit && !hit.contains(at)) hit = hit.parentElement;
  if (hit) { const f = hit.closest('button,a,label,[tabindex]'); if (f) f.focus({ preventScroll: true }); hit.dispatchEvent(new MouseEvent('click', { ...base, button: 0, detail: 1 })); }
  return null;
}

const codeFor = (m) => '(' + inLook.toString() + ')(' + JSON.stringify(m).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029') + ')';

// What a look answers goes back to the page as plain, short words only.
function answer(r) {
  const s = (v, n) => String(v == null ? '' : v).slice(0, n);
  if (r && typeof r === 'object') {
    if (r.mouse !== undefined) return { mouse: r.mouse === true };
    if (r.over !== undefined) return { over: r.over === true };
    if (r.text) return { text: { label: s(r.text.label, 100), value: s(r.text.value, 300), secret: r.text.secret === true } };
    if (r.select && Array.isArray(r.select.options)) return { select: { label: s(r.select.label, 100), at: Number.isInteger(r.select.at) ? r.select.at : 0, options: r.select.options.slice(0, 400).map((o) => (o == null ? null : s(o, 120))) } };
  }
  return null;
}

// scheme: the looks' own address. Only a frame from it is ever touched.
async function press(webContents, m, scheme) {
  const c = clean(m); if (!c) return null;
  const f = webContents.mainFrame.framesInSubtree.find((x) => String(x.url).startsWith(scheme + ':'));
  if (!f) return null;
  return answer(await f.executeJavaScript(codeFor(c), c.t !== 'move' && c.t !== 'wheel' && c.t !== 'mouse'));   // a move is not a press
}

module.exports = { press, clean, answer, codeFor };
