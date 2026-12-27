'use strict';
// The app's own small data files (the finished list, the settings) written so that a power cut or a crash in the middle cannot empty them:
// the new version is written beside the file and then takes its name. The version before it is kept as <file>.bak, and a file that cannot
// be read is kept as <file>.broken instead of being overwritten by the next save (Dec 27 2026).
const fs = require('fs');
const { logToFile } = require('./log');

function writeJson(file, value) {
  const text = JSON.stringify(value, null, 2);
  const tmp = file + '.tmp';
  const fd = fs.openSync(tmp, 'w');
  try { fs.writeFileSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  try { if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak'); } catch (e) { }
  try { fs.renameSync(tmp, file); } catch (e) {
    // Windows: a virus scanner can hold the file for a moment. The copy above is already made, so writing it directly is safe enough.
    fs.writeFileSync(file, text);
    try { fs.unlinkSync(tmp); } catch (e2) { }
  }
}

function parse(file, valid) {
  const value = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));   // an editor or PowerShell may have added a byte-order mark
  if (!valid(value)) throw new Error('unexpected contents');
  return value;
}

// The saved value; the copy when the file is broken; undefined when there is neither.
function readJson(file, valid = (v) => !!v && typeof v === 'object') {
  if (fs.existsSync(file)) {
    try {
      const value = parse(file, valid);
      try { fs.copyFileSync(file, file + '.bak'); } catch (e) { }
      return value;
    } catch (e) {
      logToFile(`[data] ${file} cannot be read (${e.message}); using the copy`);
      try { fs.copyFileSync(file, file + '.broken'); fs.unlinkSync(file); } catch (e2) { }
    }
  }
  try { return fs.existsSync(file + '.bak') ? parse(file + '.bak', valid) : undefined; } catch (e) { return undefined; }
}

module.exports = { writeJson, readJson };
