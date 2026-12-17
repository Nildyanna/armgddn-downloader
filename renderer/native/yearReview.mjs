// Year in review (George, Dec 17 2026: "like we do the month in review, but make it a lot flashier with more cool animated effects").
// A full-screen story: one card at a time (click or tap, arrow keys, Space), numbers that count up, parts that rise in one after another,
// a confetti burst on the big numbers, a slowly moving gradient behind each card in the theme's own colours, and a summary card at the end.
// Data: the site's GET /api/my/year-review (lib/memberYear.js there): only the member's own numbers.
//
// No framework and no imports on purpose: the App mounts it (YearReviewOverlay in app.mjs), and docs/mockups/year-in-review-preview.html
// runs this same file in a plain browser (tools/preview/build-year-preview.js copies it in). Every member text goes through opts.t
// (the App's i18n t()), always with the English text written out here, so tools/i18n/extract.js finds it.
// Motion: with "Animations off", "Lighter graphics" or the system's reduce-motion setting (opts.motion false) the cards only fade, the
// numbers show at once and nothing bursts. A hidden window pauses the CSS animations (gpu-saver.css) and the confetti stops by itself.

// ── Pure helpers (tested in test/yearReview.test.mjs) ─────────────────────────────────────────────────────────────────────────
/** The cards to show for a year's data, in order. */
export function yearCards(d) {
  const t = (d && d.totals) || {};
  if (!t.downloads) return ['intro', 'quiet', 'outro'];
  const out = ['intro', 'games'];
  const p = d.platforms || {};
  if ((p.pc || 0) + (p.pcvr || 0) > 0) out.push('platform');
  if ((d.genres || []).length) out.push('genres');
  if ((d.topGames || []).length) out.push('top');
  if (d.firstGame) out.push('firstlast');
  if (d.biggest && d.biggest.bytes > 0) out.push('biggest');
  if (d.busiestMonth) out.push('months');
  if (t.activeDays > 0) out.push('streak');
  if (d.badgeCount > 0) out.push('badges');
  const c = d.collections || {};
  if ((c.Music && c.Music.items) || (c.Comics && c.Comics.items)) out.push('collections');
  out.push('outro');
  return out;
}

/** Bytes as [value, unit] the way the App writes sizes (1024 steps): 912 GB, 1.4 TB. */
export function sizeParts(bytes) {
  const n = Number(bytes) || 0;
  const tb = 1024 ** 4, gb = 1024 ** 3, mb = 1024 ** 2;
  if (n >= tb) return [n / tb, 'TB', 1];
  if (n >= gb) return [n / gb, 'GB', n / gb >= 100 ? 0 : 1];
  return [n / mb, 'MB', 0];
}

/** Which way the member leans: 'vr', 'pc' or 'even'. */
export function leaning(p) {
  const pc = (p && p.pc) || 0, vr = (p && p.pcvr) || 0;
  if (vr > pc * 1.2) return 'vr';
  if (pc > vr * 1.2) return 'pc';
  return 'even';
}

/** The card a key press goes to, or null (Escape is the caller's). */
export function keyStep(key, i, n) {
  if (key === 'ArrowRight' || key === 'PageDown' || key === ' ' || key === 'Enter') return Math.min(n - 1, i + 1);
  if (key === 'ArrowLeft' || key === 'PageUp') return Math.max(0, i - 1);
  if (key === 'Home') return 0;
  if (key === 'End') return n - 1;
  return null;
}

// ── The experience ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Show the year in `host` (an empty element the caller places full-screen). opts: { t(en, vars), locale, coverSrc(url), onClose(),
 * motion: true|false, start: card index }. Returns { destroy, go(i) }.
 */
export function mountYearReview(host, d, opts = {}) {
  const t = opts.t || ((s, v) => (v ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m)) : s));
  const locale = opts.locale || 'en-US';
  const motion = opts.motion !== false;
  const canShare = typeof opts.onShare === 'function';   // the Share button on the summary card (VIP / Staff chat, yearReviewView.mjs)
  const coverSrc = opts.coverSrc || ((u) => u);
  const year = d.year;
  const T = d.totals || {};
  let nf; try { nf = new Intl.NumberFormat(locale); } catch (e) { nf = new Intl.NumberFormat('en-US'); }
  const num = (n) => nf.format(Math.round(Number(n) || 0));
  const dateFmt = (day, o) => { try { return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...o }).format(new Date(day + 'T12:00:00Z')); } catch (e) { return day; } };
  const longDate = (day) => dateFmt(day, { month: 'long', day: 'numeric' });
  const monthName = (i) => dateFmt(`${year}-${String(i).padStart(2, '0')}-15`, { month: 'long' });
  const monthShort = (i) => dateFmt(`${year}-${String(i).padStart(2, '0')}-15`, { month: 'narrow' });
  const size = (bytes) => { const [v, u, dec] = sizeParts(bytes); return { v, u: t(u), dec }; };

  // A number that counts up when its card shows. data-to is the final value, data-dec its decimals.
  const count = (value, dec = 0, cls = '') => `<b class="yir-num ${cls}" data-to="${Number(value) || 0}" data-dec="${dec}">${dec ? (Number(value) || 0).toFixed(dec) : num(value)}</b>`;
  const r = (i, inner, cls = '') => `<div class="yir-r ${cls}" style="--d:${i}">${inner}</div>`;
  const cover = (g, cls) => (g && g.cover ? `<img class="${cls}" src="${esc(coverSrc(g.cover))}" alt="" loading="lazy" decoding="async">` : `<span class="${cls} yir-nocover" aria-hidden="true">${esc(String((g && g.title) || '?').slice(0, 1).toUpperCase())}</span>`);
  const p = d.platforms || { pc: 0, pcvr: 0 };
  const coll = d.collections || {};

  const CARDS = {
    intro: () => `
      ${r(0, `<div class="yir-kicker">${esc(t('Your year in review'))}</div>`)}
      <h1 class="yir-year" aria-label="${year}">${String(year).split('').map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')}</h1>
      ${r(3, `<p class="yir-lead">${esc(t('Your year on ARMGDDN, wrapped up.'))}</p>`)}
      ${d.partial ? r(4, `<p class="yir-note">${esc(t('So far, through {date}.', { date: longDate(d.today) }))}</p>`) : ''}
      ${d.coverageFrom ? r(5, `<p class="yir-note">${esc(t('Counted from {date}, when our download records begin. Some early downloads may be missing.', { date: longDate(d.coverageFrom) }))}</p>`) : ''}
      ${r(6, `<p class="yir-hint">${esc(t('Click, tap or press → to begin'))}</p>`)}`,
    quiet: () => `
      ${r(0, `<div class="yir-kicker">${esc(t('A quiet year'))}</div>`)}
      ${r(1, `<p class="yir-lead">${esc(t('No games downloaded in {year} yet. Your next one could start the story.', { year }))}</p>`)}`,
    games: () => { const s = size(T.bytes); return `
      ${r(0, `<div class="yir-kicker">${esc(t('This year you downloaded'))}</div>`)}
      ${r(1, `<div class="yir-big" data-burst>${count(T.downloads)}<span>${esc(T.downloads === 1 ? t('game') : t('games'))}</span></div>`)}
      ${r(2, `<p class="yir-lead">${esc(T.titles === 1 ? t('{n} different title', { n: num(T.titles) }) : t('{n} different titles', { n: num(T.titles) }))}</p>`)}
      ${T.bytes > 0 ? r(3, `<div class="yir-mid">${count(s.v, s.dec)}<span>${esc(s.u)}</span></div><p class="yir-note">${esc(t('downloaded in all'))}</p>`) : ''}
      ${d.rankPct >= 50 ? r(4, `<p class="yir-chip">${esc(t('More downloads than {pct}% of members this year.', { pct: d.rankPct }))}</p>`) : ''}
      ${T.bytes > 0 && T.sizeKnown < T.downloads ? r(5, `<p class="yir-foot">${esc(t('The size counts the downloads whose size the ARMGDDN App reported.'))}</p>`) : ''}`; },
    platform: () => { const tot = (p.pc || 0) + (p.pcvr || 0) || 1, pcPct = Math.round(100 * (p.pc || 0) / tot); const lean = leaning(p); return `
      ${r(0, `<div class="yir-kicker">${esc(t('Flat screen or headset?'))}</div>`)}
      ${r(1, `<div class="yir-split" role="img" aria-label="${esc(t('PC {pc}, PCVR {vr}', { pc: num(p.pc), vr: num(p.pcvr) }))}">
        <div class="yir-side pc" style="--v:${pcPct}"><span class="lbl">PC</span>${count(p.pc)}</div>
        <div class="yir-side vr" style="--v:${100 - pcPct}"><span class="lbl">PCVR</span>${count(p.pcvr)}</div></div>`)}
      ${r(2, `<div class="yir-splitbar" aria-hidden="true"><i style="--v:${pcPct / 100}"></i></div>`)}
      ${r(3, `<p class="yir-lead">${esc(lean === 'vr' ? t('Mostly in VR.') : lean === 'pc' ? t('Mostly on the flat screen.') : t('An even split.'))}</p>`)}`; },
    genres: () => { const g = d.genres || [], max = Math.max(1, ...g.map((x) => x.count)); return `
      ${r(0, `<div class="yir-kicker">${esc(t('Your top genres'))}</div>`)}
      ${r(1, `<h2 class="yir-h">${esc(t('{genre} led the way.', { genre: g[0].name }))}</h2>`)}
      <ol class="yir-bars">${g.map((x, i) => `<li class="yir-r" style="--d:${2 + i}"><span class="n">${i + 1}</span><span class="t">${esc(x.name)}</span>
        <span class="bar" aria-hidden="true"><i style="--v:${x.count / max}"></i></span><span class="v">${num(x.count)}</span></li>`).join('')}</ol>`; },
    top: () => { const g = d.topGames || [], one = g[0]; return `
      ${r(0, `<div class="yir-kicker">${esc(t('Your most downloaded'))}</div>`)}
      ${r(1, `<div class="yir-feature">${cover(one, 'art')}<div class="shade"></div><div class="txt"><span class="k">${esc(t('Your number one'))}</span>
        <b>${esc(one.title)}</b><small>${esc(one.count === 1 ? t('{n} download', { n: num(one.count) }) : t('{n} downloads', { n: num(one.count) }))}${one.pcvr ? ' · PCVR' : ' · PC'}</small></div></div>`)}
      <ol class="yir-list">${g.slice(1).map((x, i) => `<li class="yir-r" style="--d:${2 + i}"><span class="n">${i + 2}</span>${cover(x, 'mini')}<span class="t">${esc(x.title)}</span><span class="v">${x.pcvr ? 'PCVR · ' : 'PC · '}${num(x.count)}</span></li>`).join('')}</ol>`; },
    firstlast: () => { const a = d.firstGame, b = d.latestGame; const one = (g, k, i) => r(i, `<div class="yir-fl">${cover(g, 'art')}<div><span class="k">${esc(k)}</span><b>${esc(g.title)}</b><small>${esc(longDate(g.day))}${g.pcvr ? ' · PCVR' : ' · PC'}</small></div></div>`);
      return `${r(0, `<div class="yir-kicker">${esc(t('Bookends'))}</div>`)}
      ${one(a, t('Your first game of {year}', { year }), 1)}
      ${b ? one(b, t('Your latest'), 2) : ''}`; },
    biggest: () => { const g = d.biggest, s = size(g.bytes); return `
      ${r(0, `<div class="yir-kicker">${esc(t('Your biggest download'))}</div>`)}
      ${r(1, `<div class="yir-big" data-burst>${count(s.v, s.dec)}<span>${esc(s.u)}</span></div>`)}
      ${r(2, `<div class="yir-fl solo">${cover(g, 'art')}<div><b>${esc(g.title)}</b><small>${esc(longDate(g.day))}</small></div></div>`)}`; },
    months: () => { const m = d.months || [], max = Math.max(1, ...m), b = d.busiestMonth; const from = d.coverageFrom ? +d.coverageFrom.slice(5, 7) : 1; return `
      ${r(0, `<div class="yir-kicker">${esc(t('Your busiest month'))}</div>`)}
      ${r(1, `<h2 class="yir-h">${esc(b.downloads === 1 ? t('{month}, with {n} download.', { month: monthName(b.index), n: num(b.downloads) }) : t('{month}, with {n} downloads.', { month: monthName(b.index), n: num(b.downloads) }))}</h2>`)}
      ${r(2, `<div class="yir-cols" role="img" aria-label="${esc(m.map((v, i) => monthName(i + 1) + ' ' + num(v)).join(', '))}">${m.map((v, i) => `<div class="c${i + 1 === b.index ? ' peak' : ''}${i + 1 < from ? ' gone' : ''}" style="--v:${v / max};--i:${i}"><i></i><span>${esc(monthShort(i + 1))}</span></div>`).join('')}</div>`)}`; },
    streak: () => `
      ${r(0, `<div class="yir-kicker">${esc(t('You showed up'))}</div>`)}
      ${r(1, `<div class="yir-big">${count(T.activeDays)}<span>${esc(T.activeDays === 1 ? t('day with a download') : t('days with a download'))}</span></div>`)}
      ${T.longestStreak > 1 ? r(2, `<p class="yir-lead">${esc(t('Longest streak: {n} days in a row.', { n: num(T.longestStreak) }))}</p>`) : ''}`,
    badges: () => { const list = d.badges || []; return `
      ${r(0, `<div class="yir-kicker">${esc(t('Badges earned this year'))}</div>`)}
      ${r(1, `<div class="yir-big" data-burst>${count(d.badgeCount)}<span>${esc(d.badgeCount === 1 ? t('badge') : t('badges'))}</span></div>`)}
      <div class="yir-badges">${list.map((x, i) => `<span class="yir-badge yir-r" style="--d:${2 + Math.min(i, 10) * 0.6}">${x.emoji ? `<i aria-hidden="true">${esc(x.emoji)}</i>` : ''}<b>${esc(x.name)}</b>${x.holdersPct != null ? `<small>${esc(t('{pct}% of members have it', { pct: x.holdersPct }))}</small>` : ''}</span>`).join('')}</div>`; },
    collections: () => `
      ${r(0, `<div class="yir-kicker">${esc(t('Beyond games'))}</div>`)}
      <div class="yir-duo">
        ${coll.Music && coll.Music.items ? r(1, `<div class="yir-mid">${count(coll.Music.items)}<span>${esc(t('Music albums'))}</span></div>`) : ''}
        ${coll.Comics && coll.Comics.items ? r(2, `<div class="yir-mid">${count(coll.Comics.items)}<span>${esc(t('Comics'))}</span></div>`) : ''}
      </div>
      ${d.collectionsFrom ? r(3, `<p class="yir-foot">${esc(t('Music and Comics are counted from {date}.', { date: longDate(d.collectionsFrom) }))}</p>`) : ''}`,
    outro: () => { const s = size(T.bytes); const g = d.genres || [], top = (d.topGames || [])[0]; const cell = (label, value, i) => r(i, `<div class="yir-cell"><span>${esc(label)}</span><b>${esc(value)}</b></div>`);
      return `
      ${r(0, `<div class="yir-kicker">${esc(t('Your {year} on ARMGDDN', { year }))}</div>`)}
      <div class="yir-sum" data-burst>
        ${cell(t('Games'), num(T.downloads), 1)}
        ${T.bytes > 0 ? cell(t('Downloaded'), (s.dec ? s.v.toFixed(s.dec) : num(s.v)) + ' ' + s.u, 2) : ''}
        ${g[0] ? cell(t('Top genre'), g[0].name, 3) : ''}
        ${top ? cell(t('Number one'), top.title, 4) : ''}
        ${d.busiestMonth ? cell(t('Busiest month'), monthName(d.busiestMonth.index), 5) : ''}
        ${d.badgeCount ? cell(t('Badges'), num(d.badgeCount), 6) : ''}
        ${d.memberSince ? cell(t('Member since'), dateFmt(d.memberSince, { month: 'long', year: 'numeric' }), 7) : ''}
      </div>
      ${r(8, `<p class="yir-lead">${esc(t('Thanks for being part of it.'))}</p>`)}
      ${r(9, `<div class="yir-btns"><button type="button" class="yir-btn" data-act="again">${esc(t('Watch again'))}</button>${canShare ? `<button type="button" class="yir-btn" data-act="share">${esc(t('Share'))}</button>` : ''}<button type="button" class="yir-btn primary" data-act="close">${esc(t('Close'))}</button></div>`)}
      ${r(10, `<p class="yir-foot">${esc(canShare ? t('Counts games you downloaded while signed in, through the ARMGDDN App or the website. Only you can see this, unless you share it.') : t('Counts games you downloaded while signed in, through the ARMGDDN App or the website. Only you can see this.'))}</p>`)}`; },
  };

  const list = yearCards(d);
  const n = list.length;
  host.classList.add('yir');
  host.classList.toggle('yir-calm', !motion);
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-modal', 'true');
  host.setAttribute('aria-label', t('Your {year} in review', { year }));
  host.tabIndex = -1;
  host.innerHTML = `
    <canvas class="yir-fx" aria-hidden="true"></canvas>
    <div class="yir-top">
      <div class="yir-prog" aria-hidden="true">${list.map((_, i) => `<span data-i="${i}"><i></i></span>`).join('')}</div>
      <button type="button" class="yir-x" data-act="close" aria-label="${esc(t('Close'))}" title="${esc(t('Close'))}">×</button>
    </div>
    <div class="yir-stage">${list.map((id, i) => `<section class="yir-card v${(i % 6) + 1} k-${id}" data-i="${i}" aria-hidden="true"><div class="yir-bg" aria-hidden="true"><i></i><i></i><i></i></div><div class="yir-body">${CARDS[id]()}</div></section>`).join('')}</div>
    <button type="button" class="yir-nav prev" data-act="prev" aria-label="${esc(t('Previous'))}" title="${esc(t('Previous'))}">‹</button>
    <button type="button" class="yir-nav next" data-act="next" aria-label="${esc(t('Next'))}" title="${esc(t('Next'))}">›</button>
    <div class="yir-sr" role="status" aria-live="polite"></div>`;

  const cards = [...host.querySelectorAll('.yir-card')];
  const segs = [...host.querySelectorAll('.yir-prog > span')];
  const sr = host.querySelector('.yir-sr');
  const canvas = host.querySelector('.yir-fx');
  let cur = -1, raf = 0, timers = [], fx = null, dead = false, gen = 0;   // gen: bumped on every card change, so a late count-up stops

  // ── Count-ups ─────────────────────────────────────────────────────────────────
  function countUp(card) {
    const els = [...card.querySelectorAll('.yir-num')];
    for (const el of els) {
      const to = Number(el.dataset.to) || 0, dec = Number(el.dataset.dec) || 0;
      const show = (v) => { el.textContent = dec ? v.toFixed(dec) : num(v); };
      if (!motion || !to) { show(to); continue; }
      show(0);
      const rv = el.closest('.yir-r');
      const delay = 250 + (rv ? parseFloat(rv.style.getPropertyValue('--d')) || 0 : 0) * 90;   // after its part has risen in
      const dur = Math.min(1900, 900 + Math.log10(to + 1) * 280);
      const mine = gen;
      timers.push(setTimeout(() => {
        const t0 = performance.now();
        const tick = (now) => {
          if (dead) return;
          if (mine !== gen) { show(to); return; }   // the member moved on: final number, no burst
          const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 4);
          show(to * e);
          if (k < 1) requestAnimationFrame(tick);
          else if (el.closest('[data-burst]')) burstAt(el);
        };
        requestAnimationFrame(tick);
      }, delay));
    }
    if (motion && !els.length && card.querySelector('[data-burst]')) timers.push(setTimeout(() => burstAt(card.querySelector('[data-burst]'), 140), 1000));   // the summary
    if (motion && card.classList.contains('k-intro')) timers.push(setTimeout(() => burstAt(card.querySelector('.yir-year'), 90), 900));
  }

  // ── Confetti (one canvas, drawn only while pieces are flying) ─────────────────
  function palette() {
    const cs = getComputedStyle(host);
    const v = (k, f) => (cs.getPropertyValue(k) || '').trim() || f;
    return [v('--accent', '#22d3ee'), v('--accent2', '#a855f7'), v('--fg', '#ffffff'), '#ffd166', '#ff5d8f', '#7cff9b'];
  }
  function burstAt(el, count = 70) {
    if (!motion || dead || !el || !canvas.getContext) return;
    const b = el.getBoundingClientRect(), hb = host.getBoundingClientRect();
    const x = b.left - hb.left + b.width / 2, y = b.top - hb.top + b.height / 2;
    if (!fx) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(hb.width * dpr); canvas.height = Math.round(hb.height * dpr);
      const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fx = { ctx, parts: [], colors: palette(), w: hb.width, h: hb.height };
    }
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 4 + Math.random() * 9;
      fx.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 5, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4,
        w: 5 + Math.random() * 7, h: 3 + Math.random() * 5, c: fx.colors[i % fx.colors.length], life: 0, max: 70 + Math.random() * 60, round: i % 4 === 0 });
    }
    if (!raf) raf = requestAnimationFrame(draw);
  }
  function draw() {
    raf = 0;
    if (dead || !fx) return;
    const { ctx } = fx;
    ctx.clearRect(0, 0, fx.w, fx.h);
    fx.parts = fx.parts.filter((q) => q.life < q.max && q.y < fx.h + 40);
    for (const q of fx.parts) {
      q.life++; q.vx *= 0.985; q.vy = q.vy * 0.985 + 0.22; q.x += q.vx; q.y += q.vy; q.r += q.vr;
      ctx.globalAlpha = Math.max(0, 1 - q.life / q.max);
      ctx.fillStyle = q.c;
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.r);
      if (q.round) { ctx.beginPath(); ctx.arc(0, 0, q.h / 1.6, 0, Math.PI * 2); ctx.fill(); } else ctx.fillRect(-q.w / 2, -q.h / 2, q.w, q.h * Math.abs(Math.cos(q.r * 2)) + 1);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    if (fx.parts.length) raf = requestAnimationFrame(draw);
    else { ctx.clearRect(0, 0, fx.w, fx.h); fx = null; }
  }

  // ── Moving between cards ──────────────────────────────────────────────────────
  function go(i) {
    i = Math.max(0, Math.min(n - 1, i));
    if (i === cur || dead) return;
    const back = i < cur;
    timers.forEach(clearTimeout); timers = []; gen++;
    cards.forEach((c, k) => {
      c.classList.toggle('on', k === i);
      c.classList.toggle('past', k < i);
      c.classList.toggle('back', back);
      c.setAttribute('aria-hidden', k === i ? 'false' : 'true');
      c.inert = k !== i;
    });
    segs.forEach((s, k) => { s.classList.toggle('done', k < i); s.classList.toggle('now', k === i); });
    host.querySelector('.yir-nav.prev').disabled = i === 0;
    host.querySelector('.yir-nav.next').disabled = i === n - 1;
    cur = i;
    sr.textContent = t('Card {n} of {total}', { n: i + 1, total: n });
    countUp(cards[i]);
  }
  const close = () => { if (typeof opts.onClose === 'function') opts.onClose(); };

  function onClick(e) {
    const b = e.target.closest && e.target.closest('[data-act]');
    if (b) {
      e.stopPropagation();
      const act = b.dataset.act;
      if (act === 'close') close(); else if (act === 'prev') go(cur - 1); else if (act === 'next') go(cur + 1); else if (act === 'again') go(0); else if (act === 'share' && canShare) opts.onShare();
      return;
    }
    if (!e.target.closest('.yir-stage')) return;
    const hb = host.getBoundingClientRect();
    go(e.clientX - hb.left < hb.width * 0.3 ? cur - 1 : cur + 1);
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if ((e.key === ' ' || e.key === 'Enter') && e.target.closest && e.target.closest('button')) return;   // a focused button does its own thing
    const to = keyStep(e.key, cur, n);
    if (to != null) { e.preventDefault(); go(to); }
  }
  // Swipe on a touch screen.
  let sx = null;
  const onDown = (e) => { sx = e.pointerType === 'touch' ? e.clientX : null; };
  const onUp = (e) => { if (sx == null) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 50) { e.preventDefault(); go(dx < 0 ? cur + 1 : cur - 1); } };
  const onResize = () => { fx = null; };
  host.addEventListener('click', onClick);
  host.addEventListener('keydown', onKey);
  host.addEventListener('pointerdown', onDown);
  host.addEventListener('pointerup', onUp);
  window.addEventListener('resize', onResize);

  go(Math.max(0, Math.min(n - 1, Number(opts.start) || 0)));
  try { host.focus({ preventScroll: true }); } catch (e) { }

  return {
    go,
    destroy() {
      dead = true;
      timers.forEach(clearTimeout);
      if (raf) cancelAnimationFrame(raf);
      host.removeEventListener('click', onClick);
      host.removeEventListener('keydown', onKey);
      host.removeEventListener('pointerdown', onDown);
      host.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', onResize);
      host.innerHTML = '';
      host.classList.remove('yir', 'yir-calm');
    },
  };
}
