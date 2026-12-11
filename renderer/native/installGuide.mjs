// The guided install on a finished game's download card (Dec 5 2026): Downloaded > Extracted > Setup > Play, the step it is on lit, and a fix
// when a step went wrong. Then "Did it install OK?", asked once per download. Pure functions, tested in test/installGuide.test.js; app.mjs draws them.
import { downloadPlace, isGameGroup } from './format.mjs';

export const INSTALL_STEPS = [['downloaded', 'Downloaded'], ['extracted', 'Extracted'], ['setup', 'Setup'], ['play', 'Play']];

// 7-Zip's damage wording (sevenZipErrors.js) or a file check that found damaged files (the App then skips extraction).
const DAMAGED_RE = /is damaged|damaged or incomplete|crc check|crc failed|data error/i;

// A finished game download: the only kind with an install (albums, comics, 3D models and apps are not walked through).
export function isGameDownload(d) {
  if (!d || String(d.status || '').toLowerCase() !== 'completed') return false;
  const w = downloadPlace(d);
  return !!w && isGameGroup(w.group);
}

// {steps: [{key, label, state}], fix} or null when there is no guide (not a finished game, or a record from before the App kept what it did).
//   state: 'done' | 'now' | 'todo' | 'fail'
//   fix:   null | { kind: 'notExtracted' | 'extractFailed' | 'damaged' | 'noSetup', hint }
// installed: Windows lists the game as installed (My Games). answeredYes: the member said it installed OK.
export function installGuide(d, { installed = false, answeredYes = false } = {}) {
  if (!isGameDownload(d)) return null;
  if (d.didExtract === undefined && d.didCheck === undefined) return null;
  const err = String(d.extractionError || '');
  const damaged = (!!d.didCheck && d.checkOk === false) || DAMAGED_RE.test(err);
  let extracted, fix = null;
  if (d.didExtract && !err) extracted = 'done';
  else if (damaged) { extracted = 'fail'; fix = { kind: 'damaged', hint: 'Some files are damaged, so the App did not extract them.' }; }
  else if (err) { extracted = 'fail'; fix = { kind: 'extractFailed', hint: 'Extracting did not finish. Make sure the drive has free space, then try again.' }; }
  else { extracted = 'now'; fix = { kind: 'notExtracted', hint: 'The game is still packed. The App can extract it for you.' }; }
  const finished = installed || answeredYes || d.installState === 'installed';   // Install when ready installed it (main/autoInstall.js)
  let setup = 'todo', play = 'todo';
  if (extracted === 'done') {
    if (finished) { setup = 'done'; play = 'done'; }
    else if (d.setupOpened) { setup = 'done'; play = 'now'; }
    else {
      setup = 'now';
      if (!d.setupFound) fix = { kind: 'noSetup', hint: 'Open the folder and run the game\'s setup (or the game itself, if it needs no install).' };
    }
  }
  const states = { downloaded: 'done', extracted, setup, play };
  return { steps: INSTALL_STEPS.map(([key, label]) => ({ key, label, state: states[key] })), fix };
}

// ---------------------------------------------------------------- "Did it install OK?", once per download
export const INSTALL_ASK_KEY = 'native.installAsked';
export const INSTALL_ASK_MAX = 300;                 // answers kept (newest first out of the list last)
export const INSTALL_ASK_DAYS = 14;                 // only downloads finished in the last two weeks are asked about

// The remembered answers: { [downloadId]: { a: 'yes' | 'no' | 'dismissed', t: ms } }. Anything unreadable is an empty list.
export function parseAsked(raw) {
  let o = null;
  try { o = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { o = null; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
  const out = {};
  for (const [k, v] of Object.entries(o)) if (v && ['yes', 'no', 'dismissed'].includes(v.a)) out[k] = { a: v.a, t: Number(v.t) || 0 };
  return out;
}
export function rememberAsked(asked, id, answer, now = Date.now()) {
  const next = { ...parseAsked(asked), [String(id)]: { a: answer, t: now } };
  const keys = Object.keys(next).sort((x, y) => next[y].t - next[x].t);
  return Object.fromEntries(keys.slice(0, INSTALL_ASK_MAX).map((k) => [k, next[k]]));
}

// Ask when the setup was opened (by hand or by the App) or Windows lists the game as installed, the download finished recently, the
// extraction went right, and this download was never answered or dismissed.
export function shouldAskInstall(d, asked, { installed = false, now = Date.now() } = {}) {
  if (!isGameDownload(d) || !d.id) return false;
  if (asked && asked[String(d.id)]) return false;
  if (!d.didExtract || d.extractionError) return false;
  if (!d.setupOpened && !installed) return false;
  const end = Date.parse(String(d.endTime || ''));
  return Number.isFinite(end) && now - end <= INSTALL_ASK_DAYS * 86400000;
}

// The game name sent to the site: the folder name (the site works out the title from it, the same way for every member).
export function feedbackGame(d) { return String((d && d.name) || '').trim().slice(0, 200); }

// "N of M members said it works": only when the site has enough answers (pct is null below its minimum).
export function healthLine(h) {
  if (!h || h.pct == null || !(Number(h.reports) > 0)) return '';
  const n = Number(h.works) || 0, m = Number(h.reports) || 0;
  return `${n} of ${m} member${m === 1 ? '' : 's'} said it works`;
}
