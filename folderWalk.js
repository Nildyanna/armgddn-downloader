'use strict';
// Listing a member's own comics or music folder. A folder that could not be read used to count as empty, so when a network or cloud drive
// dropped out half way through a scan, everything not yet read looked missing and "Download what I'm missing" fetched it all again
// (Dec 27 2026). Now a drive that has gone ends the scan with DriveGoneError; a single folder that cannot be opened while the folder
// around it still can (no permission, a name Windows cannot use) is skipped and counted.
const fs = require('fs');
const path = require('path');

class DriveGoneError extends Error { constructor(dir) { super('The folder could not be read: ' + dir); this.code = 'DRIVE_GONE'; } }

function* walk(dir, { wanted, isCancelled, unreadable = [], parent = '', readdir = (d) => fs.readdirSync(d, { withFileTypes: true }) }) {
  let ents;
  try { ents = readdir(dir); } catch (e) {
    if (!parent) throw new DriveGoneError(dir);
    try { readdir(parent); } catch (e2) { throw new DriveGoneError(dir); }
    try { ents = readdir(dir); } catch (e2) { unreadable.push(dir); return; }      // it may have been a moment's dropout
  }
  for (const ent of ents) {
    if (isCancelled && isCancelled()) return;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) { if (!ent.name.startsWith('.') && ent.name !== '$RECYCLE.BIN' && ent.name !== 'System Volume Information') yield* walk(full, { wanted, isCancelled, unreadable, parent: dir, readdir }); }
    else if (ent.isFile() && wanted(ent.name)) yield full;
  }
}

// A file that could not be read: throws when that is because its folder has gone too.
function checkStillThere(file, readdir = (d) => fs.readdirSync(d)) {
  try { readdir(path.dirname(file)); } catch (e) { throw new DriveGoneError(path.dirname(file)); }
}

module.exports = { walk, checkStillThere, DriveGoneError };
