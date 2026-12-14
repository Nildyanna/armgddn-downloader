'use strict';
// Text of the sign-in window's top strip (authStripPreload.js, Dec 14 2026). English is the key, like everywhere in the App; the
// translations come from the same built files as the App window (renderer/native/i18n/<lang>.json, made from
// tools/i18n/src/extra.json). The main process passes the finished text to the strip when it opens the window.
const fs = require('fs');
const path = require('path');

const TEXTS = {
  copy: 'Copy link',
  copied: 'Link copied',
  trust: "Telegram's official login. ARMGDDN never sees your password or login code.",
  browser: 'Prefer your own browser? Sign in there instead',
  waiting: 'Finish signing in in your browser. Keep this window open; it closes by itself.',
};

const CODES = new Set(['en', 'fr', 'es', 'pt-BR', 'de', 'ru']);

// Same rule as the App window (renderer/native/i18n.mjs resolveLanguage; test/authStrip.test.js keeps them equal).
function resolveLanguage(choice, systemLocale) {
  if (choice && choice !== 'auto' && CODES.has(choice)) return choice;
  const loc = String(systemLocale || '').toLowerCase();
  if (loc.startsWith('fr')) return 'fr';
  if (loc.startsWith('es')) return 'es';
  if (loc.startsWith('pt')) return 'pt-BR';
  if (loc.startsWith('de')) return 'de';
  if (loc.startsWith('ru')) return 'ru';
  return 'en';
}

// dir: the App's built translation folder (renderer/native/i18n, from ctx.__dirname in appWindows.js). Without it: English.
function stripTexts(choice, systemLocale, dir) {
  const lang = resolveLanguage(choice, systemLocale);
  let dict = {};
  if (lang !== 'en' && dir) {
    try { dict = JSON.parse(fs.readFileSync(path.join(dir, lang + '.json'), 'utf8')) || {}; } catch (e) { dict = {}; }
  }
  const out = {};
  for (const [k, en] of Object.entries(TEXTS)) out[k] = (typeof dict[en] === 'string' && dict[en]) ? dict[en] : en;
  return out;
}

module.exports = { TEXTS, stripTexts, resolveLanguage };
