// Owner > Month in review (George, Dec 2 2026, after Trakt's month in review): one calendar month of the library told top to bottom.
// A big month title over the month's top covers, a header that shrinks to a slim bar with section links once you scroll, numbers that
// count up and charts that grow as each section comes into view, and a page glow that takes each section's colour.
// Data: /api/admin/month-review?month=YYYY-MM (site lib/monthReviewBuild.js) and the Reliability report for the uptime days.
// Everything is drawn complete first; the animations only run when the page can show them (and never with reduced motion).
import { html, useState, useEffect, useRef } from '../../native/vendor/ui.mjs';
import { t as tr } from './i18n.mjs';

const coverSrc = (url) => (url ? 'armgddn-img://c/?u=' + encodeURIComponent(url) : '');
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const GLOW = { numbers: '165,143,214', when: '98,180,255', games: '232,106,42', members: '139,255,110', health: '255,199,102', tulip: '196,178,245' };

// ── Pure helpers (tested in test/monthReview.test.mjs) ─────────────────────────────────────────────────────────────────
// "+12% vs October" / "-3 pts vs October" / '' when there is nothing to compare.
export function deltaLine(cur, prev, prevLabel, points) {
  if (prev == null || cur == null || !prevLabel) return { text: '', tone: '' };
  if (points) { const d = Math.round(cur - prev); return { text: (d > 0 ? '+' : d < 0 ? '−' : '±') + Math.abs(d) + ' pts vs ' + prevLabel, tone: d > 0 ? 'up' : d < 0 ? 'down' : '' }; }
  if (!prev) return { text: '', tone: '' };
  const p = Math.round(100 * (cur - prev) / prev);
  return { text: (p > 0 ? '+' : p < 0 ? '−' : '±') + Math.abs(p) + '% vs ' + prevLabel, tone: p > 0 ? 'up' : p < 0 ? 'down' : '' };
}
// 12a 1a ... 11p, as the Analytics page labels hours.
export function hourLabel(h) { const x = ((h % 24) + 24) % 24; return (x % 12 === 0 ? 12 : x % 12) + (x < 12 ? ' AM' : ' PM'); }
export function peakOf(values) { let best = 0; (values || []).forEach((v, i) => { if (v > values[best]) best = i; }); return best; }
export function lateShare(hours) { const t = (hours || []).reduce((a, b) => a + b, 0); if (!t) return 0; return Math.round(100 * ((hours[22] || 0) + (hours[23] || 0) + (hours[0] || 0) + (hours[1] || 0) + (hours[2] || 0)) / t); }
// "Sat 28" for 2026-11-28.
export function dayName(day) { const d = new Date(day + 'T12:00:00Z'); return tr(DOW[d.getUTCDay()]) + ' ' + d.getUTCDate(); }
export function isWeekend(day) { const g = new Date(day + 'T12:00:00Z').getUTCDay(); return g === 0 || g === 6; }
// The uptime days of this month from the Reliability report's daily list ({ day, pct }).
export function monthUptime(daily, month) {
  return (daily || []).map((x) => ({ day: typeof x.day === 'number' ? new Date(x.day).toISOString().slice(0, 10) : String(x.day || '').slice(0, 10), pct: x.pct }))
    .filter((x) => x.day.startsWith(month));
}
// 'YYYY-MM' an outage started in (the report gives a time in ms or an ISO string), '' when unknown.
export function outageMonth(o) {
  const v = o && (o.start ?? o.started ?? o.startedAt ?? o.startTime);
  if (v == null || v === '') return '';
  const t = typeof v === 'number' ? v : Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 7) : '';
}
// The month's place in the year and the pager's neighbours.
export function pagerOf(months, month) { const i = (months || []).indexOf(month); return { prev: i > 0 ? months[i - 1] : '', next: i >= 0 && i < months.length - 1 ? months[i + 1] : '' }; }

// ── Small pieces ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const reduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

export function CountUp({ value, dec, suffix, go }) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (!go || reduced() || !value) { setShown(value); return undefined; }
    let raf = 0; const t0 = performance.now(), dur = 1000;
    const tick = (t) => { const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3); setShown(value * e); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, go]);
  return html`<b>${(dec ? Number(shown).toFixed(dec) : fmt(Math.round(shown))) + (suffix || '')}</b>`;
}

export function Bars({ values, labels, tips, kinds, height }) {
  const max = Math.max(1, ...values);
  return html`<div class="mir-bars" style=${'height:' + (height || 150) + 'px'}>${values.map((v, i) => html`<div key=${i} class=${'mir-bar ' + (kinds ? kinds[i] : '') + (v === max && v > 0 ? ' top' : '')} style=${'--h:' + (100 * v / max).toFixed(1) + '%;--dl:' + (i * 18) + 'ms'} title=${tips ? tips[i] : fmt(v)}><i></i><span class="tip">${tips ? tips[i] : fmt(v)}</span></div>`)}</div>
    ${labels ? html`<div class="mir-axis">${labels.map((l, i) => html`<span key=${i}>${l}</span>`)}</div>` : ''}`;
}

export function Clock({ hours, unit = 'downloads' }) {
  const max = Math.max(1, ...hours), peak = peakOf(hours);
  return html`<div class="mir-clock"><svg viewBox="-125 -125 250 250" role="img" aria-label=${unit.charAt(0).toUpperCase() + unit.slice(1) + ' by hour, most at ' + hourLabel(peak)}>
    ${hours.map((v, h) => { const a = (h / 24) * Math.PI * 2 - Math.PI, r0 = 56, len = 8 + 48 * v / max;
      return html`<line key=${h} x1=${(-Math.sin(a) * r0).toFixed(1)} y1=${(Math.cos(a) * r0).toFixed(1)} x2=${(-Math.sin(a) * (r0 + len)).toFixed(1)} y2=${(Math.cos(a) * (r0 + len)).toFixed(1)}
        class=${h === peak ? 'pk' : ''} style=${'opacity:' + (0.35 + 0.65 * v / max).toFixed(2) + ';--dl:' + (h * 25) + 'ms'} pathLength="1"><title>${hourLabel(h)}: ${fmt(v)}</title></line>`; })}
    <text x="0" y="-114" text-anchor="middle">12 AM</text><text x="116" y="4">6 AM</text><text x="0" y="122" text-anchor="middle">12 PM</text><text x="-116" y="4" text-anchor="end">6 PM</text>
  </svg><div class="mir-clockc"><b>${hourLabel(peak)}</b><span>${fmt(hours[peak])} ${unit}</span></div></div>`;
}

export function Meter({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return html`<div class="mir-meter">${rows.map((r, i) => html`<div key=${r.label}><div class="lab"><span>${r.label}</span><span>${fmt(r.value)}</span></div><div class="tr"><i style=${'--w:' + (100 * r.value / max).toFixed(1) + '%;--dl:' + (i * 80) + 'ms'}></i></div></div>`)}</div>`;
}

export function Cover({ g, cls, style }) {
  const [bad, setBad] = useState(false);
  return html`<div class=${'mir-cover ' + (cls || '')} style=${style || ''}>
    ${g.cover && !bad ? html`<img src=${coverSrc(g.cover)} alt="" loading="lazy" onError=${() => setBad(true)} />` : html`<span class="ph">${g.title}</span>`}
  </div>`;
}

// ── The page ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
export function MonthReview({ useAdminData, Status }) {
  const [month, setMonth] = useState('');
  const [st, reload] = useAdminData('monthReview', month ? { month } : {}, 0);
  const [rel] = useAdminData('reliability', {}, 0);
  const root = useRef(null);
  const [small, setSmall] = useState(false);
  const [seen, setSeen] = useState({});
  const [onSec, setOnSec] = useState('numbers');

  // The header shrinks once the hero has scrolled away; the scroll happens in the window's content pane, not the page itself.
  useEffect(() => {
    const el = root.current; if (!el) return undefined;
    let pane = el.parentElement; while (pane && pane !== document.body) { const o = getComputedStyle(pane).overflowY; if (o === 'auto' || o === 'scroll') break; pane = pane.parentElement; }
    const target = pane && pane !== document.body ? pane : window;
    const top = () => (target === window ? window.scrollY : target.scrollTop);
    const on = () => setSmall(top() > 160);
    target.addEventListener('scroll', on, { passive: true }); on();
    return () => target.removeEventListener('scroll', on);
  }, [st.data]);

  // Sections animate the first time they come into view; the glow follows the section in the middle of the window.
  useEffect(() => {
    const el = root.current; if (!el || !st.data) return undefined;
    setSeen({});
    if (reduced() || !('IntersectionObserver' in window)) { const all = {}; el.querySelectorAll('[data-sec]').forEach((s) => { all[s.dataset.sec] = true; }); setSeen(all); return undefined; }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) setSeen((p) => (p[e.target.dataset.sec] ? p : { ...p, [e.target.dataset.sec]: true })); }), { threshold: 0.15 });
    const mid = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) setOnSec(e.target.dataset.sec); }), { rootMargin: '-45% 0px -50% 0px' });
    el.querySelectorAll('[data-sec]').forEach((s) => { io.observe(s); mid.observe(s); });
    return () => { io.disconnect(); mid.disconnect(); };
  }, [st.data]);

  // Opening the page early in a month shows the month that just ended (a few days say little); the pager still reaches this one.
  useEffect(() => { const x = st.data; if (!month && x && x.partial && x.prev && (x.totals || {}).daysSoFar < 7) setMonth(x.prev.month); }, [st.data]);
  if (!st.data) return html`<${Status} state=${st} onRetry=${reload} />`;
  const d = st.data, t = d.totals || {}, p = d.prev, pl = p ? p.label : '';
  const pager = pagerOf(d.months, d.month);
  const games = d.topGames || [];
  const fan = games.slice(0, 5);
  const order = [3, 1, 0, 2, 4].filter((i) => i < fan.length);
  const peakDay = (d.daily || []).reduce((b, x) => (x.downloads > (b ? b.downloads : -1) ? x : b), null);
  const dowPeak = peakOf(d.dows || []);
  const uptime = monthUptime(rel.data && rel.data.daily, d.month);
  const outages = ((rel.data && rel.data.outages) || []).filter((o) => outageMonth(o) === d.month);
  const clean = uptime.filter((u) => u.pct != null && u.pct >= 99.9).length;
  const go = (k) => !!seen[k];
  const tl = d.tulip && d.tulip.answers && d.tulip.bans ? d.tulip : null;
  const anim = (k) => 'mir-sec' + (go(k) ? ' in' : '');
  const num = (label, value, prevValue, opts = {}) => { const dl = d.partial && !opts.rate ? { text: '' } : deltaLine(value, prevValue, pl, opts.points);
    return html`<div><${CountUp} value=${value} dec=${opts.dec} suffix=${opts.suffix} go=${go(opts.sec || 'numbers')} /><span>${label}</span>${dl.text ? html`<div class=${'delta ' + dl.tone}>${dl.text}</div>` : ''}</div>`; };
  const jump = (id) => { const s = root.current && root.current.querySelector('[data-sec="' + id + '"]'); if (s) s.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); };

  return html`<div class="mir" ref=${root} style=${'--glow:' + (GLOW[onSec] || GLOW.numbers)} key=${d.month}>
    <div class=${'mir-head' + (small ? ' small' : '')}>
      <div class="who"><b>Month in review</b><small>Owner · ${d.partial ? 'so far, through ' + dayName(d.today) : 'the whole month'}</small></div>
      <div class="pager">
        <button class="pg" aria-label="Previous month" disabled=${!pager.prev} onClick=${() => setMonth(pager.prev)}>‹</button>
        <span class="dots">${(d.months || []).map((m) => html`<button key=${m} class=${'d' + (m === d.month ? ' on' : '')} title=${m} aria-label=${m} onClick=${() => setMonth(m)}></button>`)}</span>
        <button class="pg" aria-label="Next month" disabled=${!pager.next} onClick=${() => setMonth(pager.next)}>›</button>
        <span class="m">${d.label} ${d.year}</span>
      </div>
      <nav class="jump">${[['numbers', 'Numbers'], ['when', 'When'], ['games', 'Games'], ['members', 'Members'], ['health', 'Health'], ['tulip', 'Tulip']].map(([id, label]) => html`<button key=${id} class=${id === onSec ? 'on' : ''} onClick=${() => jump(id)}>${label}</button>`)}</nav>
    </div>

    <div class="mir-hero">
      <div>
        <div class="kicker">${d.year} · Month ${d.index} of 12${d.month === d.firstMonth ? ' · counting began this month' : ''}</div>
        <h1 class="mir-title" aria-label=${d.label}>${[...d.label].map((c, i) => html`<span key=${i} style=${'--i:' + i}>${c}</span>`)}</h1>
        <div class="sub">${d.partial ? 'The library so far this month.' : 'The library this month.'}</div>
        <div class="tally">
          <div><${CountUp} value=${t.downloads} go=${true} /><span>Downloads</span></div>
          <div><${CountUp} value=${t.activeMembers} go=${true} /><span>Members</span></div>
          <div><${CountUp} value=${t.newMembers} go=${true} /><span>New</span></div>
          <div><${CountUp} value=${d.titlesDownloaded} go=${true} /><span>Titles</span></div>
        </div>
      </div>
      <div class="mir-fan" aria-hidden="true">${order.map((i, k) => html`<${Cover} key=${fan[i].norm} g=${fan[i]} cls=${'f' + i + (i === 0 ? ' big' : '')} style=${'--k:' + k} />`)}</div>
    </div>

    <section data-sec="numbers" class=${anim('numbers')}>
      <h3 class="eyebrow">The numbers</h3>
      <div class="mir-nums">
        ${num('Downloads', t.downloads, p && p.downloads)}
        ${num('A day', t.perDay, p && p.perDay, { rate: true })}
        ${num('Active members', t.activeMembers, p && p.activeMembers)}
        ${num('Downloads each', t.perMember, p && p.perMember, { dec: 1, rate: true })}
      </div>
      <div class="mir-panel">
        <h4>Day by day</h4>
        <p class="note">${peakDay && peakDay.downloads ? 'Busiest day: ' + dayName(peakDay.day) + ' · ' + fmt(peakDay.downloads) + ' downloads' : 'No downloads yet.'}</p>
        <div class="legend"><span><i class="we"></i>Weekends</span><span><i class="pk"></i>Busiest</span></div>
        <${Bars} values=${(d.daily || []).map((x) => x.downloads)} kinds=${(d.daily || []).map((x) => (x.future ? 'future' : isWeekend(x.day) ? 'we' : ''))}
          tips=${(d.daily || []).map((x) => dayName(x.day) + ' · ' + fmt(x.downloads))} labels=${(d.daily || []).map((x, i) => ((i + 1) % 5 === 0 || i === 0 ? String(i + 1) : ''))} />
      </div>
    </section>

    <section data-sec="when" class=${anim('when')}>
      <h3 class="eyebrow">When people download <em>Eastern time</em></h3>
      <div class="mir-grid2">
        <div class="mir-panel"><h4>Prime time</h4><p class="note">Most downloads start around ${hourLabel(peakOf(d.hours || []))}. ${lateShare(d.hours || [])}% start between 10 PM and 3 AM.</p><${Clock} hours=${d.hours || []} /></div>
        <div class="mir-panel week"><h4>Your week</h4><p class="note">Most downloads on ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dowPeak]}: ${fmt((d.dows || [])[dowPeak])}</p>
          <${Bars} height=${170} values=${[1, 2, 3, 4, 5, 6, 0].map((i) => (d.dows || [])[i] || 0)} labels=${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']} kinds=${['', '', '', '', '', 'we', 'we']} /></div>
      </div>
    </section>

    <section data-sec="games" class=${anim('games')}>
      <h3 class="eyebrow">Games <em>PC · PCVR</em></h3>
      <div class="mir-grid21">
        <div class="mir-panel">
          <h4>Most downloaded</h4>
          <p class="note">${games[0] ? games[0].title + ' took ' + games[0].share + '% of the month\'s downloads.' : 'Nothing downloaded yet.'}</p>
          ${games[0] ? html`<div class="mir-feature">${games[0].cover ? html`<img src=${coverSrc(games[0].cover)} alt="" />` : ''}<div class="shade"></div>
            <div class="txt"><span class="k">Number one</span><b>${games[0].title}</b><small>${fmt(games[0].total)} downloads${games[0].pcvr ? ' · ' + fmt(games[0].pcvr) + ' PCVR' : ''}</small></div></div>` : ''}
          <ol class="mir-rank">${games.slice(1, 8).map((g, i) => html`<li key=${g.norm} style=${'--dl:' + (i * 70) + 'ms'}><span class="n">${i + 2}</span><${Cover} g=${g} cls="art" /><span class="t">${g.title}</span><span class="v">${fmt(g.total)} · ${g.share}%</span></li>`)}</ol>
        </div>
        <div class="mir-panel"><h4>Top genres</h4><p class="note">Weighted by the month's downloads</p>
          <${Meter} rows=${(d.genres || []).map((g) => ({ label: g.name, value: g.count }))} />
          <div class="big"><${CountUp} value=${d.genreCount || 0} go=${go('games')} /><span>Genres downloaded</span></div></div>
      </div>
    </section>

    <section data-sec="members" class=${anim('members')}>
      <h3 class="eyebrow">Members</h3>
      <div class="mir-nums">
        ${num('First download', t.newMembers, p && p.newMembers, { sec: 'members' })}
        ${num('Came back', t.returningPct, p && p.returningPct, { suffix: '%', points: true, sec: 'members', rate: true })}
        ${num('Power members (10+)', t.powerMembers, p && p.powerMembers, { sec: 'members' })}
        ${num('Active members', t.activeMembers, p && p.activeMembers, { sec: 'members' })}
      </div>
      <div class="mir-panel"><h4>New members by week</h4><p class="note">Members whose first download was that week (weeks start on Monday).</p>
        <${Bars} height=${130} values=${(d.newWeeks || []).map((w) => w.n)} labels=${(d.newWeeks || []).map((w) => dayName(w.start))} /></div>
    </section>

    <section data-sec="health" class=${anim('health')}>
      <h3 class="eyebrow">Health <em>every service, every day</em></h3>
      <div class="mir-panel"><h4>Uptime</h4>
        <p class="note">${uptime.length ? clean + ' of ' + uptime.length + ' days with every service up all day' + (outages.length ? ', ' + outages.length + ' outage' + (outages.length === 1 ? '' : 's') + ' this month.' : ', no outages this month.') : 'No uptime data for this month (the Reliability report keeps the last weeks only).'}</p>
        <div class="mir-strip">${uptime.map((u, i) => html`<i key=${u.day} class=${u.pct == null ? 'none' : u.pct >= 99.9 ? '' : u.pct >= 90 ? 'warn' : 'bad'} title=${dayName(u.day) + ': ' + (u.pct == null ? 'no data' : (Math.round(u.pct * 10) / 10) + '%')} style=${'--dl:' + (i * 20) + 'ms'}></i>`)}</div>
      </div>
    </section>
    <section data-sec="tulip" class=${anim('tulip')}>
      <h3 class="eyebrow">Tulip <em>answers and moderation</em></h3>
      ${tl ? html`<div class="mir-nums">
          <div><${CountUp} value=${tl.answers.total} go=${go('tulip')} /><span>Questions answered</span></div>
          <div><${CountUp} value=${tl.bans.total} go=${go('tulip')} /><span>Federation bans</span></div>
          <div><${CountUp} value=${tl.captchaKicks} go=${go('tulip')} /><span>Missed the captcha</span></div>
          <div><${CountUp} value=${tl.deleted} go=${go('tulip')} /><span>Spam messages deleted</span></div>
        </div>
        <div class="mir-grid2">
          <div class="mir-panel"><h4>Where she answered</h4><p class="note">${tl.answers.followUps ? fmt(tl.answers.followUps) + ' times a member wrote again after her answer.' : 'Questions to Tulip by where they were asked.'}</p>
            <${Meter} rows=${[['In the group', tl.answers.group], ['Support questions picked up', tl.answers.support], ['ARMGDDN App help box', tl.answers.app], ['Private messages', tl.answers.private]].filter((r) => r[1]).map(([label, value]) => ({ label, value }))} /></div>
          <div class="mir-panel"><h4>Why members were banned</h4><p class="note">${tl.ipEvasionBans || tl.driveWatchBans ? [tl.ipEvasionBans ? fmt(tl.ipEvasionBans) + ' IP-ban evasion' + (tl.ipEvasionBans === 1 ? '' : 's') : '', tl.driveWatchBans ? fmt(tl.driveWatchBans) + ' Drive watch ban' + (tl.driveWatchBans === 1 ? '' : 's') : ''].filter(Boolean).join(' · ') + ' this month.' : 'Most common reasons.'}</p>
            <${Meter} rows=${(tl.bans.reasons || []).map((r) => ({ label: r.name, value: r.count }))} /></div>
        </div>
        ${tl.deletedSince && d.month <= tl.deletedSince.slice(0, 7) ? html`<p class="mir-foot">Deleted messages are counted from ${tl.deletedSince}.</p>` : ''}` : html`<div class="mir-panel"><p class="note">Tulip has not sent numbers for this month. She sends this month and last month every hour; older months stay as she last sent them.</p></div>`}
    </section>
    <p class="mir-foot">${d.partial ? 'This month is still running: the numbers grow until it ends. ' : ''}Downloads per day match the Analytics page. Members, hours and weekdays count downloads made through the site and the ARMGDDN App.</p>
  </div>`;
}
