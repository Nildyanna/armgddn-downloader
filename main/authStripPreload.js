'use strict';
// Top strip of the sign-in window and of Telegram's own login popup (Dec 14 2026). A member could not see which address the sign-in
// page really was, there was no menu, and "confirm with your phone number" in a locked-down window looked like a trap (Антон, via
// DMP). The strip shows the page's real address (read here from location, not from anything the page says), a Copy link button,
// one line on what Telegram's login shares, and in the sign-in window a way to sign in with the member's own browser instead
// (main/browserSignin.js).
// Built with createElement/textContent and CSSOM styles inside a closed shadow root, so the page's CSS, its CSP and Trusted Types
// cannot break it, and it never changes how the page itself works. Everything is wrapped: if the strip fails, the sign-in page
// works exactly as before. Its text arrives in additionalArguments (no synchronous IPC: nothing here can hold the page up).
(() => {
  try {
    const { ipcRenderer } = require('electron');
    const arg = (name) => {
      const p = '--' + name + '=';
      const a = (process.argv || []).find((x) => typeof x === 'string' && x.startsWith(p));
      return a ? a.slice(p.length) : '';
    };
    const role = arg('auth-strip') === 'popup' ? 'popup' : 'main';
    let T = {};
    try { T = JSON.parse(decodeURIComponent(arg('auth-strip-text'))) || {}; } catch (e) { T = {}; }
    const t = (k, en) => (typeof T[k] === 'string' && T[k] ? T[k] : en);

    const el = (tag, css) => {
      const n = document.createElement(tag);
      if (css) for (const k of Object.keys(css)) n.style[k] = css[k];
      return n;
    };
    const button = (label, css) => {
      const b = el('button', Object.assign({
        flex: '0 0 auto', font: 'inherit', fontSize: '12px', lineHeight: '1.2', cursor: 'pointer', borderRadius: '6px',
        padding: '5px 10px', border: '1px solid #3a4652', background: '#222a33', color: '#e8edf2', margin: '0',
      }, css || {}));
      b.type = 'button';
      b.textContent = label;
      return b;
    };

    const build = () => {
      if (!document.documentElement || document.getElementById('ag-auth-strip')) return;
      const host = document.createElement('div');
      host.id = 'ag-auth-strip';
      const hs = host.style;
      hs.setProperty('all', 'initial', 'important');
      for (const [k, v] of [['position', 'fixed'], ['top', '0'], ['left', '0'], ['right', '0'], ['z-index', '2147483647'], ['display', 'block']]) hs.setProperty(k, v, 'important');
      const root = host.attachShadow({ mode: 'closed' });

      const bar = el('div', {
        background: '#15191e', color: '#e8edf2', font: '13px/1.35 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
        padding: '8px 12px', borderBottom: '1px solid #2b333c', boxShadow: '0 1px 6px rgba(0,0,0,.35)',
        display: 'flex', flexDirection: 'column', gap: '6px', boxSizing: 'border-box', width: '100%',
      });

      // The address, the way a browser shows it: lock, scheme, host in bold, the rest dimmed.
      const row = el('div', { display: 'flex', alignItems: 'center', gap: '8px' });
      const addr = el('div', {
        flex: '1 1 auto', minWidth: '0', display: 'flex', alignItems: 'center', gap: '6px', background: '#0d1013',
        border: '1px solid #2b333c', borderRadius: '6px', padding: '4px 8px', overflow: 'hidden', whiteSpace: 'nowrap',
      });
      const lock = el('span', { flex: '0 0 auto', fontSize: '12px' });
      const text = el('span', { minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis' });
      const scheme = el('span', { color: '#8b98a5' });
      const hostName = el('span', { fontWeight: '700', color: '#ffffff' });
      const rest = el('span', { color: '#8b98a5' });
      text.append(scheme, hostName, rest);
      addr.append(lock, text);
      let shown = '';
      const showAddress = () => {
        const href = String(location.href || '');
        if (href === shown) return;
        shown = href;
        const secure = location.protocol === 'https:';
        lock.textContent = secure ? '\u{1F512}' : '⚠️';
        scheme.textContent = location.protocol + '//';
        hostName.textContent = location.host;
        rest.textContent = location.pathname && location.pathname !== '/' ? location.pathname : '';
        addr.title = href;
      };
      showAddress();

      const copy = button(t('copy', 'Copy link'));
      copy.addEventListener('click', () => {
        try { ipcRenderer.send('auth-strip:copy', String(location.href)); } catch (e) { }
        copy.textContent = t('copied', 'Link copied');
        setTimeout(() => { copy.textContent = t('copy', 'Copy link'); }, 1600);
      });
      row.append(addr, copy);

      const trust = el('div', { fontSize: '12px', color: '#a9b6c3' });
      trust.textContent = t('trust', "Telegram's official login. ARMGDDN never sees your password or login code.");
      bar.append(row, trust);

      if (role === 'main') {
        const own = button(t('browser', 'Prefer your own browser? Sign in there instead'), {
          alignSelf: 'flex-start', background: 'transparent', border: '0', padding: '0', color: '#7fb4ff', textDecoration: 'underline',
        });
        own.addEventListener('click', () => {
          try { ipcRenderer.send('auth-strip:browser'); } catch (e) { }
          const wait = el('div', { fontSize: '12px', color: '#ffd479' });
          wait.textContent = t('waiting', 'Finish signing in in your browser. Keep this window open; it closes by itself.');
          own.replaceWith(wait);
        });
        bar.append(own);
      }

      root.append(bar);
      document.documentElement.appendChild(host);

      // Move the page down by the strip's height, so nothing on it is hidden underneath.
      const pad = () => {
        try {
          const h = Math.ceil(host.getBoundingClientRect().height);
          if (h > 0) document.documentElement.style.setProperty('padding-top', h + 'px', 'important');
        } catch (e) { }
      };
      pad();
      setTimeout(pad, 300);
      window.addEventListener('resize', pad);
      window.addEventListener('hashchange', showAddress);
      window.addEventListener('popstate', showAddress);
      setInterval(showAddress, 1000);   // the page can change its own address without a reload
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { try { build(); } catch (e) { } });
    else build();
  } catch (e) { /* the strip is extra; the sign-in page must work without it */ }
})();
