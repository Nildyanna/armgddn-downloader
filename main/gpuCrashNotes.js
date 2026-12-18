'use strict';
// Linux crash details for Sentry ARMGDDN-COMPANION-2Q / 6Q / 6R (Dec 18 2026): the graphics process could not start, Chromium closed the app,
// and the network process then could not read the app's own program file. The reports did not say why the graphics process stopped, or
// whether the files were already unreadable at that moment. Chromium ends the app before Sentry saves late tags (both reports still said
// gpu_fallback=off), so each helper process that stops is written to a small file at once, and the next launch adds it to the crash report.
// Holds only reasons, numbers and error codes: no paths, no names.
const fs = require('fs');

const MAX_NOTES = 8;

/** Reads a little of the app's program file: 'readable', or the error code (an AppImage whose mount is gone gives ENOTCONN / ENOENT). */
function programFileState(file = process.execPath) {
  let fd = null;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    const buf = Buffer.alloc(4096);
    // a random spot: the start of the file is usually still in memory, which would hide a lost mount
    const at = Math.floor(Math.random() * Math.max(1, size - buf.length));
    return fs.readSync(fd, buf, 0, buf.length, at) > 0 ? 'readable' : 'empty';
  } catch (e) { return (e && e.code) || 'error'; }
  finally { if (fd !== null) { try { fs.closeSync(fd); } catch (e) { } } }
}

function identity(file) {
  const st = fs.statSync(file);
  return `${st.dev}:${st.ino}:${st.size}:${Math.round(st.mtimeMs)}`;
}

/** The AppImage itself since this launch: 'same', 'changed' (replaced or edited), an error code (ENOENT: moved or deleted), or 'none' (a .deb install). */
function appImageState(file, atStart) {
  if (!file) return 'none';
  try { return identity(file) === atStart ? 'same' : 'changed'; } catch (e) { return (e && e.code) || 'error'; }
}

/** The last launch's notes, or null. */
function readNotes(file) {
  try {
    const d = JSON.parse(fs.readFileSync(file, 'utf8'));
    return d && Array.isArray(d.notes) && d.notes.length ? d : null;
  } catch (e) { return null; }
}

/** Starts noting for this launch (the last launch's file goes). Returns note(details) for app 'child-process-gone'. */
function start(file, { appImage = process.env.APPIMAGE, execPath = process.execPath, now = Date.now } = {}) {
  const startedAt = now();
  const notes = [];
  let atStart = null;
  try { if (appImage) atStart = identity(appImage); } catch (e) { }
  try { fs.unlinkSync(file); } catch (e) { }
  return function note(details) {
    try {
      if (!details || details.reason === 'clean-exit') return;
      notes.push({
        process: String(details.type || ''), reason: String(details.reason || ''), exitCode: Number(details.exitCode) || 0,
        secondsAfterStart: Math.round((now() - startedAt) / 1000),
        programFile: programFileState(execPath), appImage: appImageState(appImage, atStart),
      });
      if (notes.length > MAX_NOTES) notes.shift();
      fs.writeFileSync(file, JSON.stringify({ notes }));
    } catch (e) { /* never make a crash worse */ }
  };
}

/** Adds the last launch's notes to a native crash report found at start. Those have no exit.reason tag; a crash of this launch does. */
function addTo(event, last) {
  try {
    if (!last || !event || event.platform !== 'native') return event;
    const tags = event.tags || {};
    if (tags['event.environment'] !== 'native' || tags['exit.reason']) return event;
    const n = [...last.notes].reverse().find((x) => x.process === 'GPU') || last.notes[last.notes.length - 1];
    event.tags = { ...tags, 'gone.process': n.process, 'gone.reason': `${n.reason} ${n.exitCode}`, 'gone.program_file': n.programFile, 'gone.appimage': n.appImage };
    const list = {};
    last.notes.forEach((x, i) => {
      list[`${i + 1}`] = `${x.secondsAfterStart}s: ${x.process} ${x.reason} ${x.exitCode}, program file ${x.programFile}, AppImage ${x.appImage}`;
    });
    event.contexts = { ...event.contexts, 'stopped processes': list };
  } catch (e) { }
  return event;
}

module.exports = { programFileState, appImageState, readNotes, start, addTo, MAX_NOTES };
