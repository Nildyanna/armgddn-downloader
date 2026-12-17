// "My month": the member's own Month in review (George, Dec 2 2026), in the same look as the owner's (monthReview.mjs, .mir styles).
// Opened from the top bar, or from the "Your <month> in review is ready" inbox item (which names the month). Only the member's own
// numbers: their downloads, games, genres, the hours they download, Music and Comics, requests, badges, and where they rank that month.
import { html, useState, useEffect, useRef } from '../../native/vendor/ui.mjs';
import { CountUp, Bars, Clock, Meter, Cover, deltaLine, hourLabel, peakOf, dayName, isWeekend, pagerOf } from './monthReview.mjs';
import { reducedMotion, useScrolledPast } from './adminMotion.mjs';
import { t as tr } from './i18n.mjs';

const api = window.nativeAPI;
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const coverSrc = (url) => (url ? 'armgddn-img://c/?u=' + encodeURIComponent(url) : '');
const GLOW = { numbers: '165,143,214', when: '98,180,255', games: '232,106,42', more: '139,255,110' };
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// "More than 99% of members" etc.; nothing for a member with no downloads that month.
export function rankLine(pct, downloads) {
  if (!downloads) return '';
  if (pct >= 50) return tr('More downloads than {pct}% of members this month.', { pct });
  return tr('Every download counts: thanks for being here.');
}
// The opening line under the title.
export function introLine(d) {
  const t = (d && d.totals) || {};
  if (!t.downloads) return tr(d && d.partial ? 'Nothing downloaded yet this month.' : 'No downloads this month.');
  return tr(d.firstMonth ? 'Your first month with us. Welcome aboard.' : d.partial ? 'Your month so far.' : 'Your month, on screen.');
}

export function MyMonthView({ initialMonth, yearReady, onOpenYear }) {
  const [month, setMonth] = useState(initialMonth || '');
  const [st, setSt] = useState({ loading: true, data: null, error: '' });
  const root = useRef(null);
  const [seen, setSeen] = useState({});
  const [onSec, setOnSec] = useState('numbers');
  const small = useScrolledPast(root, 160, [st.data]);

  useEffect(() => { if (initialMonth) setMonth(initialMonth); }, [initialMonth]);
  useEffect(() => {
    let live = true;
    setSt((s) => ({ ...s, loading: true, error: '' }));
    api.myMonth(month).then((r) => {
      if (!live) return;
      if (r && r.ok && r.data && r.data.success !== false) setSt({ loading: false, data: r.data, error: '' });
      else setSt({ loading: false, data: null, error: (r && r.error && r.error.message) || 'Could not load your month' });
    });
    return () => { live = false; };
  }, [month]);
  // Early in a month (under a week) the page opens on the month that just ended; the pager still reaches this one.
  useEffect(() => { const x = st.data; if (!month && x && x.partial && (x.totals || {}).activeDays < 3 && x.months && x.months.length > 1) setMonth(x.months[x.months.length - 2]); }, [st.data]);
  useEffect(() => {
    const el = root.current; if (!el || !st.data) return undefined;
    setSeen({});
    if (reducedMotion() || !('IntersectionObserver' in window)) { const all = {}; el.querySelectorAll('[data-sec]').forEach((s) => { all[s.dataset.sec] = true; }); setSeen(all); return undefined; }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) setSeen((p) => (p[e.target.dataset.sec] ? p : { ...p, [e.target.dataset.sec]: true })); }), { threshold: 0.15 });
    const mid = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) setOnSec(e.target.dataset.sec); }), { rootMargin: '-45% 0px -50% 0px' });
    el.querySelectorAll('[data-sec]').forEach((s) => { io.observe(s); mid.observe(s); });
    return () => { io.disconnect(); mid.disconnect(); };
  }, [st.data]);

  if (!st.data) return html`<main class="adminpage" ref=${root}><div class=${st.loading ? 'loading' : 'notice'}>${st.loading ? 'Loading your month...' : st.error}</div></main>`;
  const d = st.data, t = d.totals || {}, p = d.prev, pl = p ? p.label : '';
  const pager = pagerOf(d.months, d.month);
  const games = d.topGames || [];
  const fan = games.slice(0, 5), order = [3, 1, 0, 2, 4].filter((i) => i < fan.length);
  const go = (k) => !!seen[k];
  const anim = (k) => 'mir-sec' + (go(k) ? ' in' : '');
  const num = (label, value, prevValue, sec) => { const dl = d.partial ? { text: '' } : deltaLine(value, prevValue, pl);
    return html`<div><${CountUp} value=${value} go=${go(sec || 'numbers')} /><span>${label}</span>${dl.text ? html`<div class=${'delta ' + dl.tone}>${dl.text}</div>` : ''}</div>`; };
  const jump = (id) => { const s = root.current && root.current.querySelector('[data-sec="' + id + '"]'); if (s) s.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }); };
  const peakDay = (d.daily || []).reduce((b, x) => (x.downloads > (b ? b.downloads : 0) ? x : b), null);
  const dowPeak = peakOf(d.dows || []);
  const music = (d.collections || {}).Music, comics = (d.collections || {}).Comics;
  const req = d.requests || { made: 0, filled: [] };
  const badges = d.badges || [];
  const extras = !!(music || comics || req.made || (req.filled || []).length || badges.length);

  return html`<main class="adminpage"><div class="mir" ref=${root} style=${'--glow:' + (GLOW[onSec] || GLOW.numbers)} key=${d.month}>
    <div class=${'mir-head' + (small ? ' small' : '')}>
      <div class="who"><b>My month</b><small>${d.partial ? tr('so far, through {day}', { day: dayName(d.today) }) : 'the whole month'}</small></div>
      <div class="pager">
        <button class="pg" aria-label="Previous month" disabled=${!pager.prev} onClick=${() => setMonth(pager.prev)}>‹</button>
        <span class="dots">${(d.months || []).map((m) => html`<button key=${m} class=${'d' + (m === d.month ? ' on' : '')} title=${m} aria-label=${m} onClick=${() => setMonth(m)}></button>`)}</span>
        <button class="pg" aria-label="Next month" disabled=${!pager.next} onClick=${() => setMonth(pager.next)}>›</button>
        <span class="m">${tr(d.label)} ${d.year}</span>
      </div>
      ${yearReady && onOpenYear ? html`<button class="dbtn go yirbtn" onClick=${onOpenYear}>${tr('Open your {year} in review', { year: yearReady })}</button>` : ''}
      <nav class="jump">${[['numbers', 'Numbers'], ['when', 'When'], ['games', 'Games']].concat(extras ? [['more', 'Also']] : []).map(([id, label]) => html`<button key=${id} class=${id === onSec ? 'on' : ''} onClick=${() => jump(id)}>${label}</button>`)}</nav>
    </div>

    <div class="mir-hero">
      <div>
        <div class="kicker">${d.year} · ${tr('Month {n} of 12', { n: d.index })}</div>
        <h1 class="mir-title" aria-label=${tr(d.label)}>${[...tr(d.label)].map((c, i) => html`<span key=${i} style=${'--i:' + i}>${c}</span>`)}</h1>
        <div class="sub">${introLine(d)}</div>
        <div class="tally">
          <div><${CountUp} value=${t.downloads} go=${true} /><span>Downloads</span></div>
          <div><${CountUp} value=${t.titles} go=${true} /><span>Titles</span></div>
          <div><${CountUp} value=${t.activeDays} go=${true} /><span>Active days</span></div>
          <div><${CountUp} value=${t.longestStreak} go=${true} /><span>Day streak</span></div>
        </div>
      </div>
      <div class="mir-fan" aria-hidden="true">${order.map((i, k) => html`<${Cover} key=${fan[i].norm} g=${fan[i]} cls=${'f' + i + (i === 0 ? ' big' : '')} style=${'--k:' + k} />`)}</div>
    </div>

    ${t.downloads ? html`
    <section data-sec="numbers" class=${anim('numbers')}>
      <h3 class="eyebrow">Your numbers</h3>
      <div class="mir-nums">
        ${num('Downloads', t.downloads, p && p.downloads)}
        ${num('Titles', t.titles, p && p.titles)}
        ${num('Active days', t.activeDays, p && p.activeDays)}
        ${num('Longest streak', t.longestStreak, p && p.longestStreak)}
      </div>
      ${rankLine(d.rankPct, t.downloads) ? html`<p class="mir-rankline">${rankLine(d.rankPct, t.downloads)}</p>` : ''}
      <div class="mir-panel"><h4>Day by day</h4>
        <p class="note">${peakDay ? tr(peakDay.downloads === 1 ? 'Your busiest day: {day} · {n} download' : 'Your busiest day: {day} · {n} downloads', { day: dayName(peakDay.day), n: fmt(peakDay.downloads) }) : ''}</p>
        <${Bars} values=${(d.daily || []).map((x) => x.downloads)} kinds=${(d.daily || []).map((x) => (isWeekend(x.day) ? 'we' : ''))} tips=${(d.daily || []).map((x) => dayName(x.day) + ' · ' + fmt(x.downloads))} labels=${(d.daily || []).map((x, i) => ((i + 1) % 5 === 0 || i === 0 ? String(i + 1) : ''))} /></div>
    </section>

    <section data-sec="when" class=${anim('when')}>
      <h3 class="eyebrow">When you download <em>your PC's time zone may differ: Eastern time</em></h3>
      <div class="mir-grid2">
        <div class="mir-panel"><h4>Prime time</h4><p class="note">${tr('You download most around {hour}.', { hour: hourLabel(peakOf(d.hours || [])) })}</p><${Clock} hours=${d.hours || []} /></div>
        <div class="mir-panel week"><h4>Your week</h4><p class="note">${tr('Your favourite day: {day}.', { day: tr(WEEKDAYS[dowPeak]) })}</p>
          <${Bars} height=${170} values=${[1, 2, 3, 4, 5, 6, 0].map((i) => (d.dows || [])[i] || 0)} labels=${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']} kinds=${['', '', '', '', '', 'we', 'we']} /></div>
      </div>
    </section>

    <section data-sec="games" class=${anim('games')}>
      <h3 class="eyebrow">Your games</h3>
      <div class=${(d.genres || []).length ? 'mir-grid21' : ''}>
        <div class="mir-panel">
          <h4>Most downloaded</h4><p class="note">${games.length > 1 ? 'The titles you came back to most.' : 'Your pick of the month.'}</p>
          ${games[0] ? html`<div class="mir-feature">${games[0].cover ? html`<img src=${coverSrc(games[0].cover)} alt="" />` : ''}<div class="shade"></div>
            <div class="txt"><span class="k">Your number one</span><b>${games[0].title}</b><small>${tr(games[0].count === 1 ? '{n} download' : '{n} downloads', { n: fmt(games[0].count) })}${games[0].pcvr ? ' · PCVR' : ' · PC'}</small></div></div>` : ''}
          <ol class="mir-rank">${games.slice(1, 8).map((g, i) => html`<li key=${g.norm} style=${'--dl:' + (i * 70) + 'ms'}><span class="n">${i + 2}</span><${Cover} g=${g} cls="art" /><span class="t">${g.title}</span><span class="v">${g.pcvr ? 'PCVR · ' : 'PC · '}${fmt(g.count)}</span></li>`)}</ol>
        </div>
        ${(d.genres || []).length ? html`<div class="mir-panel"><h4>Your genres</h4><p class="note">From the games you downloaded</p><${Meter} rows=${d.genres.map((g) => ({ label: g.name, value: g.count }))} /></div>` : ''}
      </div>
    </section>` : html`<section class="mir-sec in"><div class="mir-panel"><p class="note">${d.partial ? 'Your month fills in as you download. Check back later.' : 'You did not download anything this month. Pick another month above.'}</p></div></section>`}

    ${extras ? html`<section data-sec="more" class=${anim('more')}>
      <h3 class="eyebrow">Also this month</h3>
      <div class="mir-nums">
        ${music ? html`<div><${CountUp} value=${music.items} go=${go('more')} /><span>Music albums</span></div>` : ''}
        ${comics ? html`<div><${CountUp} value=${comics.items} go=${go('more')} /><span>Comics</span></div>` : ''}
        ${req.made ? html`<div><${CountUp} value=${req.made} go=${go('more')} /><span>Requests made</span></div>` : ''}
        ${(req.filled || []).length ? html`<div><${CountUp} value=${req.filled.length} go=${go('more')} /><span>Requests filled</span></div>` : ''}
      </div>
      ${(req.filled || []).length ? html`<div class="mir-panel"><h4>Your requests that were filled</h4><ol class="mir-rank">${req.filled.map((x, i) => html`<li key=${i} style="grid-template-columns:20px minmax(0,1fr)"><span class="n">${i + 1}</span><span class="t">${x}</span></li>`)}</ol></div>` : ''}
      ${badges.length ? html`<div class="mir-panel" style="margin-top:14px"><h4>Badges you earned</h4><div class="mir-badges">${badges.map((b) => html`<span key=${b.name} class="mir-badge">${b.emoji ? html`<i>${b.emoji}</i>` : ''}${b.name}${b.holdersPct != null ? html`<small>${tr('{pct}% of members have it', { pct: b.holdersPct })}</small>` : ''}</span>`)}</div></div>` : ''}
    </section>` : ''}
    <p class="mir-foot">${d.partial ? 'This month is still running: your numbers grow until it ends. ' : ''}Counts downloads made through the ARMGDDN App and the website while signed in. Only you can see this page.</p>
  </div></main>`;
}
