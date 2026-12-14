'use strict';
// Window rules shared by every window (moved out of main.js unchanged, Nov 24 2026; docs/MAIN_SPLIT.md).

// Best practice (Nov 24 2026, docs/BEST_PRACTICES.md): no window may open another window by itself (window.open, target=_blank).
// Links that should open go through shell.openExternal on purpose. test/bestPractices.test.js checks every window calls this.
// allowHosts: the only sites it may open a popup for (the sign-in window needs Telegram's own login popup, oauth.telegram.org).
// popup (optional): { webPreferences } for an allowed popup, e.g. the sign-in strip's preload on Telegram's login popup (Dec 14 2026).
// The popup always keeps context isolation, no Node and the sandbox: those are set last, so nothing passed in can turn them off.
function denyNewWindows(win, allowHosts, popup) {
  const allow = (allowHosts || []).map((h) => String(h).toLowerCase());
  try {
    win.webContents.setWindowOpenHandler(({ url }) => {
      try {
        const u = new URL(url);
        if (u.protocol === 'https:' && allow.includes(u.hostname.toLowerCase())) {
          if (popup && popup.webPreferences) {
            return { action: 'allow', overrideBrowserWindowOptions: { webPreferences: { ...popup.webPreferences, contextIsolation: true, nodeIntegration: false, sandbox: true } } };
          }
          return { action: 'allow' };
        }
      } catch (e) { }
      return { action: 'deny' };
    });
  } catch (e) { }
}

module.exports = { denyNewWindows };
