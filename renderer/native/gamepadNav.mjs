// Controller support, the part without a screen: which item is next in a direction, and what a controller's state means. All pure (test/gamepad.test.mjs).

export const BUTTONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'view', 'menu', 'ls', 'rs', 'up', 'down', 'left', 'right'];   // the "standard" layout
const DIRS = ['up', 'down', 'left', 'right'];
const FIRST_REPEAT = 380, NEXT_REPEAT = 110, DEAD = 0.22, PUSH = 0.55;

export const dead = (v) => { const n = Number(v) || 0; const a = Math.abs(n); return a < DEAD ? 0 : Math.sign(n) * Math.min(1, (a - DEAD) / (1 - DEAD)); };
export function stickDir(x, y) {
  const ax = Math.abs(x), ay = Math.abs(y);
  if (Math.max(ax, ay) < PUSH) return '';
  return ax > ay ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
}

// Turns the controller's state, read many times a second, into presses. Only directions repeat while held: a held A is one press, so it can
// never start a second download. Whatever is held when the App comes to the front counts only after it was let go (hold()).
export function createReader() {
  let down = {}, blocked = null, dirAt = {}, stick = '';
  const state = (pad) => { const s = {}; BUTTONS.forEach((b, i) => { const v = pad.buttons && pad.buttons[i]; if (v && (v.pressed || v.value > 0.5)) s[b] = true; }); return s; };
  return {
    hold() { blocked = 'all'; down = {}; dirAt = {}; stick = ''; },
    read(pads, now, useStick = true) {
      const list = (pads || []).filter((p) => p && p.connected !== false && p.mapping === 'standard');
      const s = {}; let lx = 0, ly = 0, rx = 0, ry = 0;
      for (const p of list) {
        Object.assign(s, state(p));
        const a = p.axes || []; const far = (o, n) => (Math.abs(n) > Math.abs(o) ? n : o);
        lx = far(lx, dead(a[0])); ly = far(ly, dead(a[1])); rx = far(rx, dead(a[2])); ry = far(ry, dead(a[3]));
      }
      stick = useStick ? stickDir(lx, ly) : '';
      if (stick && !DIRS.some((d) => s[d])) s[stick] = true;
      if (blocked === 'all') blocked = { ...s };
      if (blocked) { for (const b of Object.keys(blocked)) { if (s[b]) delete s[b]; else delete blocked[b]; } if (!Object.keys(blocked).length) blocked = null; }
      const out = [];
      for (const b of BUTTONS) {
        if (!s[b]) { delete dirAt[b]; continue; }
        if (!down[b]) { out.push(b); if (DIRS.includes(b)) dirAt[b] = now + FIRST_REPEAT; } else if (dirAt[b] && now >= dirAt[b]) { out.push(b); dirAt[b] = now + NEXT_REPEAT; }
      }
      const up = Object.keys(down).filter((b) => !s[b]);
      down = s;
      return { pressed: out, released: up, held: s, left: { x: lx, y: ly }, right: { x: rx, y: ry }, connected: list.length > 0 };
    },
  };
}

// The nearest item in a direction. from and items are { l, t, r, b }; an item may say inside: true (it sits in the current item, like a card's own
// buttons: reached with down only) or around: true (it holds the current one: reached with up only). Returns an index or -1.
export function pickNext(from, items, dir) {
  const vertical = dir === 'up' || dir === 'down', forward = dir === 'down' || dir === 'right';
  const A = vertical ? ['t', 'b', 'l', 'r'] : ['l', 'r', 't', 'b'];
  const mid = (r, a, b) => (r[a] + r[b]) / 2;
  let best = -1, bestScore = Infinity;
  items.forEach((c, i) => {
    if (!c) return;
    if (c.inside && dir !== 'down') return;
    if (c.around && dir !== 'up') return;
    const ahead = (mid(c, A[0], A[1]) - mid(from, A[0], A[1])) * (forward ? 1 : -1);
    if (!c.around && ahead <= 2) return;
    let gap = forward ? c[A[0]] - from[A[1]] : from[A[0]] - c[A[1]];
    if (!c.inside && !c.around && gap < -0.4 * Math.min(c[A[1]] - c[A[0]], from[A[1]] - from[A[0]])) return;   // beside it, not ahead of it
    gap = Math.max(0, gap);
    const side = Math.max(0, c[A[2]] - from[A[3]], from[A[2]] - c[A[3]]);
    if (!vertical && side > 4 && side > gap) return;                       // left and right stay in the row
    const score = gap + side * 2 + Math.abs(mid(c, A[2], A[3]) - mid(from, A[2], A[3])) * 0.15;
    if (score < bestScore) { bestScore = score; best = i; }
  });
  return best;
}

// The on-screen keyboard.
export const KEYS = {
  abc: ['1234567890', 'qwertyuiop', "asdfghjkl'", 'zxcvbnm,.-'],
  ABC: ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL"', 'ZXCVBNM!?_'],
  sym: ['1234567890', '@#$%&*()+=', '/\\:;<>[]{}', '~^|`!?€£§°'],
  rus: ['1234567890', 'йцукенгшщз', 'хъфывапрол', 'джэячсмить', 'бюё.,-!?:)'],
};
export const KEY_ACTIONS = ['shift', 'sym', 'space', 'back', 'enter', 'done'];
export const keyboardRows = (layout, russian) => [...(KEYS[layout] || KEYS.abc).map((r) => [...r]), KEY_ACTIONS.concat(russian ? ['rus'] : [])];
export function moveKey(rows, at, dir) {
  let [r, c] = at; const was = rows[r].length;
  if (dir === 'left') c = (c - 1 + was) % was; else if (dir === 'right') c = (c + 1) % was;
  else { r = (r + (dir === 'down' ? 1 : -1) + rows.length) % rows.length; const n = rows[r].length; c = Math.min(n - 1, Math.floor(((c + 0.5) / was) * n)); }
  return [r, c];
}

// A number box or a slider moved one step.
export function stepValue(value, dir, { min, max, step }) {
  const st = Number(step) > 0 ? Number(step) : 1; let v = (Number(value) || 0) + (dir === 'right' ? st : -st);
  if (min !== '' && min != null && Number.isFinite(Number(min))) v = Math.max(Number(min), v);
  if (max !== '' && max != null && Number.isFinite(Number(max))) v = Math.min(Number(max), v);
  return String(Math.round(v * 1e6) / 1e6);
}
