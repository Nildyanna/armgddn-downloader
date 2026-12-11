// A sound when a download finishes (George, Dec 11 2026; Furn wished the App would go "ARRRG"). Off by default. The main process only
// picks the sound; the native window plays it (renderer/native/finishSound.mjs, files in renderer/native/sounds/).
const SOUNDS = ['arrg', 'chime_1', 'chime_2', 'chime_3', 'chime_4', 'shiphorn_1', 'shiphorn_2', 'linerhorn', 'aooga'];
const GAP_MS = 4000;   // several downloads finishing together play one sound, not a pile of them
let lastAt = 0;

function normalize(v) {
  return SOUNDS.includes(v) ? v : 'off';
}

// The sound to play for a finished download now, or '' (off, or one just played).
function soundToPlay(settings, now = Date.now()) {
  const s = normalize(settings && settings.finishSound);
  if (s === 'off' || now - lastAt < GAP_MS) return '';
  lastAt = now;
  return s;
}

function _reset() { lastAt = 0; }

module.exports = { SOUNDS, GAP_MS, normalize, soundToPlay, _reset };
