// The closed frame a look runs in (docs/LOOKS.md). It hands the look plain data and pictures over one private message line and passes on what the look asks
// for, after lookHost.mjs has checked it. The way back to the normal design is always drawn by the App, outside the frame.
import { html, useState, useEffect, useRef } from '../../native/vendor/ui.mjs';
import { parseRequest, limiter, TRYING_KEY } from './lookHost.mjs';
import { t as tr, language } from './i18n.mjs';

const START_SECONDS = 10, FREEZE_SECONDS = 12, SLOW_FPS = 20, SLOW_SECONDS = 5, COVERS_AT_ONCE = 6;
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } } };
// What a look asks for because the member pressed something (the rest it asks by itself): each counts as a click (native/clickCheck.js).
const LOOK_CLICKS = new Set(['view', 'page', 'section', 'open', 'up', 'back', 'forward', 'mode', 'retry', 'anim', 'details', 'list', 'download', 'read', 'password', 'goto', 'watch', 'watchlist', 'copylink', 'downloadall', 'speed', 'dl']);
const clicked = () => { try { return navigator.userActivation.isActive; } catch (e) { return false; } };

// parts: { place, titles, found, downloads, anim, covered }: each is sent when it changes. onRequest(request, reply) does what was asked.
export function LookFrame({ look, shown, parts, coverUrl, onRequest, onFail, onClicked }) {
  const frame = useRef(null), port = useRef(null), sent = useRef({});
  const live = useRef({}); live.current = { parts, coverUrl, onRequest, onFail, onClicked, shown };
  const [ready, setReady] = useState(false);
  const post = (m, move) => { try { if (port.current) port.current.postMessage(m, move || []); } catch (e) { } };
  const push = () => { for (const [name, v] of Object.entries(live.current.parts)) if (sent.current[name] !== v) { sent.current[name] = v; post({ t: name, v }); } };

  useEffect(() => {
    // The click that opened the look must not count as a click in it: requests that need one are heard once that click has worn off.
    let armed = false; const born = performance.now();
    const arm = () => { if (!armed && (!clicked() || performance.now() - born > 6000)) armed = true; return armed; };
    let over = false, started = false, quiet = 0, slow = 0, told = false, good = 0;
    const allow = limiter(); const queue = []; let running = 0;
    const fail = (why) => { if (over) return; over = true; ls.set(TRYING_KEY, null); live.current.onFail(why); };
    ls.set(TRYING_KEY, look.id);
    const forget = () => ls.set(TRYING_KEY, null);          // the member closing the App while a look starts is not a fault
    window.addEventListener('beforeunload', forget);
    const next = async () => {
      while (running < COVERS_AT_ONCE && queue.length) {
        const { k, w } = queue.shift(); running++;
        (async () => {
          let bmp = null;
          try { const url = live.current.coverUrl(k); if (url) { const r = await fetch(url); if (r.ok) bmp = await createImageBitmap(await r.blob(), { resizeWidth: w, resizeQuality: 'medium' }); } } catch (e) { }
          if (!over) post({ t: 'cover', k, bmp }, bmp ? [bmp] : []);
        })().finally(() => { running--; next(); });
      }
    };
    const onMessage = (e) => {
      if (over || !allow(performance.now())) return;
      const m = parseRequest(e.data); if (!m) return;
      quiet = 0;
      if (m.t === 'ready') { if (!started) { started = true; setReady(true); push(); try { frame.current.focus(); } catch (e2) { } } return; }
      if (m.t === 'beat') {
        if (++good >= 8) ls.set(TRYING_KEY, null);
        slow = live.current.shown && !document.hidden && m.fps !== undefined && m.fps < SLOW_FPS ? slow + 1 : 0;
        if (slow >= SLOW_SECONDS && !told) { told = true; post({ t: 'slow' }); }
        return;
      }
      if (m.t === 'covers') { for (const k of m.ks) if (queue.length < 400) queue.push({ k, w: m.w }); next(); return; }
      if (m.t === 'keep') { ls.set('native.look.' + look.id, m.data); return; }
      if (m.needsClick && !(arm() && clicked())) return;
      if (LOOK_CLICKS.has(m.t) && clicked() && live.current.onClicked) live.current.onClicked();
      live.current.onRequest(m, post);
    };
    const el = frame.current;
    const onLoad = () => {
      if (port.current) { fail(tr('{name} stopped working, so the normal design is back.', { name: look.name })); return; }   // the frame may load once only
      const ch = new MessageChannel(); port.current = ch.port1; ch.port1.onmessage = onMessage;
      el.contentWindow.postMessage({ t: 'hello', v: 4, lang: language(), keep: ls.get('native.look.' + look.id) || '' }, '*', [ch.port2]);
    };
    el.addEventListener('load', onLoad);
    el.src = look.url;
    // Counted in ticks, not clock time, so a PC waking from sleep is not mistaken for a frozen look.
    const timer = setInterval(() => {
      arm();
      if (document.hidden || (started && !live.current.shown)) { quiet = 0; return; }
      if (++quiet >= (started ? FREEZE_SECONDS : START_SECONDS)) fail(started ? tr('{name} stopped working, so the normal design is back.', { name: look.name }) : tr('{name} did not start, so the normal design is back.', { name: look.name }));
    }, 1000);
    return () => { over = true; clearInterval(timer); el.removeEventListener('load', onLoad); window.removeEventListener('beforeunload', forget); ls.set(TRYING_KEY, null); try { port.current && port.current.close(); } catch (e) { } port.current = null; };
  }, []);
  useEffect(() => { if (ready) push(); });
  useEffect(() => { if (ready) { post({ t: 'shown', v: shown }); if (shown) { try { frame.current.focus(); } catch (e) { } } } }, [ready, shown]);

  return html`<div class=${'lookwrap' + (shown ? '' : ' away')} aria-hidden=${shown ? undefined : 'true'}>
    <iframe ref=${frame} class="lookframe" title=${look.name} sandbox="allow-scripts allow-pointer-lock" referrerpolicy="no-referrer"></iframe>
    ${ready ? '' : html`<div class="lookwait" role="status">${tr('Starting {name}…', { name: look.name })}</div>`}
  </div>`;
}

// The App's own thin bar above a look: the pages a look does not draw, and the way back.
// The same links on every page: the App's pages, and under them (on a page the App draws) the look's sections. Colours and lettering come from the look.
export function LookBar({ name, looks, id, pages, sections, current, onPage, onSection, onLook, onNormal, onLogout, promo, full }) {
  const link = ([v, label, n, off], go, on) => html`<button key=${v} aria-current=${on ? 'page' : undefined} disabled=${!!off} title=${off ? tr('This section has used up its download quota. Try again later (it usually resets within 24 hours).') : ''} onClick=${() => go(v)}>${label}${n ? html` <span class="badge">${n}</span>` : ''}</button>`;
  return html`<div class="lookbar"><nav aria-label=${tr('App pages')}>${pages.map((p) => link(p, onPage, p[0] === current))}${promo ? html`<button class="lookpromo" title=${promo.title} onClick=${promo.onClick}>${promo.name}</button>` : ''}</nav>
    <div class="lookright">${looks.length > 1 ? html`<select aria-label=${tr('Whole new designs')} value=${id} onChange=${(e) => onLook(e.target.value)}>${looks.map((l) => html`<option value=${l.id}>${l.name}</option>`)}</select>` : ''}
    ${full || ''}<button onClick=${onLogout}>${tr('Logout')}</button>
    <button class="looknormal" title=${tr('Leave {name} and go back to your theme', { name })} onClick=${onNormal}>${tr('Normal design')}</button></div>
    ${sections ? html`<nav class="looksections" aria-label=${tr('Sections')}>${sections.map((s) => link(s, onSection, false))}</nav>` : ''}</div>`;
}
