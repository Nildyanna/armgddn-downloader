'use strict';
// Separate download folders for PC and PCVR games (Johnny Patak and George, Dec 25 2026). Both are optional: with none chosen, or when the
// chosen one is not there (an unplugged drive), a game goes to the download folder as before. A download that lands outside the download
// folder already keeps its own base folder (download.baseDir), so pausing, resuming, checking and unpacking need nothing extra.
const fs = require('fs');
const path = require('path');

// Which kind of game a download is, from its place in the library ("PC2/Game", "PCVR1/Game", Testing's "PC/Game" and "PCVR/Game") or from
// the site's name for the remote ("PCVR-2"). '' = not a game (music, comics, apps, 3D models).
function gameKind(remotePath, remote) {
  const r = String(remote || '');
  if (/^PCVR(-\d+| Games)$/i.test(r)) return 'pcvr';
  if (/^PC(-\d+| Games)$/i.test(r)) return 'pc';
  if (r && r !== 'Testing') return '';
  const parts = String(remotePath || '').split('/').filter(Boolean);
  if (parts.length < 2) return '';
  return /^PCVR\d*$/i.test(parts[0]) ? 'pcvr' : /^PC\d*$/i.test(parts[0]) ? 'pc' : '';
}

function usable(dir) {
  try { return typeof dir === 'string' && !!dir.trim() && path.isAbsolute(dir) && fs.statSync(dir).isDirectory(); } catch (e) { return false; }
}

// Where a new download goes: { dir, missing } (missing = the chosen folder that was not there).
function folderForGame(settings, kind) {
  const s = settings || {};
  const own = kind === 'pcvr' ? s.pcvrFolder : kind === 'pc' ? s.pcFolder : '';
  if (!own) return { dir: s.downloadPath, missing: '' };
  return usable(own) ? { dir: own, missing: '' } : { dir: s.downloadPath, missing: own };
}

// Every folder games are downloaded to, without repeats (My Games looks in all of them).
function downloadRoots(settings) {
  const s = settings || {};
  const seen = new Set();
  return [s.downloadPath, s.pcFolder, s.pcvrFolder].filter((d) => {
    if (typeof d !== 'string' || !d.trim() || !path.isAbsolute(d)) return false;
    const k = path.resolve(d).toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k); return true;
  });
}

module.exports = { gameKind, folderForGame, downloadRoots };
