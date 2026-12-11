// The sound when a download finishes (George, Dec 11 2026). The main process picks it (main/finishSound.js) and sends
// 'native:finishSound'; this window plays the file from ./sounds (sources and licences in sounds/SOURCES.txt).
export const FINISH_SOUNDS = [
  ['off', 'Off'],
  ['arrg', 'Pirate "ARRRG"'],
  ['chime_1', 'Chime 1'],
  ['chime_2', 'Chime 2'],
  ['chime_3', 'Chime 3'],
  ['chime_4', 'Chime 4'],
  ['shiphorn_1', "Ship's horn 1"],
  ['shiphorn_2', "Ship's horn 2"],
  ['linerhorn', 'Ocean liner horn'],
  ['aooga', 'Aooga horn'],
];

export const soundFile = (id) => (FINISH_SOUNDS.some(([v]) => v === id) && id !== 'off' ? `sounds/${id}.mp3` : '');

let playing = null;
// Plays one sound; a new one stops the one still playing. Never throws (a blocked or missing file just stays quiet).
export function playFinishSound(id, AudioCtor = (typeof Audio !== 'undefined' ? Audio : null)) {
  const src = soundFile(id);
  if (!src || !AudioCtor) return false;
  try {
    if (playing) { try { playing.pause(); } catch (e) { } }
    playing = new AudioCtor(src);
    playing.volume = 0.8;
    const p = playing.play();
    if (p && typeof p.catch === 'function') p.catch(() => { });
    return true;
  } catch (e) {
    return false;
  }
}
