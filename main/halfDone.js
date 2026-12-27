'use strict';
// Cancel on a download brought back after a restart: its half-done files. The download engines keep those under names of their own
// ("<file>.armdl" with "<file>.armseg", or the file itself with "<file>.armpart" beside it), so they can be recognised without the file
// list, which is not kept over a restart. Before Dec 27 2026 they stayed on the disk, often tens of GB, under names nobody would look for.
const fs = require('fs');
const path = require('path');
const ctx = require('./context');
const { logToFile } = require('./log');
const { resolveInside } = require('./util');
const { pruneEmptyDirs } = require('../emptyDirs');

const key = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));
// The game's own folder; '' for music and comics, which go straight into the member's library.
function ownFolder(d) {
  if (!d || (d.resume && d.resume.dest)) return '';
  const base = path.resolve(d.baseDir || ctx.settings.downloadPath || '');
  const dir = d.name ? resolveInside(base, d.name) : '';
  return dir && key(dir) !== key(base) ? dir : '';
}

async function removeHalfDone(download) {
  if (download && download.__resumingUntil > Date.now()) return true;      // Resume was pressed a moment ago: the new download goes on from these files
  const dir = ownFolder(download);
  if (!dir) return true;
  try { if (!(await fs.promises.lstat(dir)).isDirectory()) return true; } catch (e) { return true; }     // never through a link
  // The same game started again meanwhile, or listed twice: those files are the other one's now.
  for (const other of ctx.activeDownloads.values()) if (other && other !== download && key(other.downloadDir || ownFolder(other) || '/') === key(dir)) return true;
  let ok = true; let removed = 0; const dirs = new Set([dir]);
  const drop = async (p) => {
    try { if ((await fs.promises.lstat(p)).isFile()) { await fs.promises.unlink(p); removed++; } } catch (e) {
      if (e && e.code !== 'ENOENT') { ok = false; logToFile(`[Cancel] could not remove ${p}: ${e.message}`); }
    }
  };
  const visit = async (d) => {
    let ents = [];
    try { ents = await fs.promises.readdir(d, { withFileTypes: true }); } catch (e) { ok = false; return; }
    for (const ent of ents) {
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) { await visit(full); continue; }
      if (!ent.isFile()) continue;
      const m = /^(.+)\.(armdl|armseg|armseg\.tmp|armpart)$/.exec(ent.name);
      if (!m) continue;
      dirs.add(d);
      if (m[2] === 'armpart') await drop(path.join(d, m[1]));     // the marker says the file beside it is unfinished
      await drop(full);
    }
  };
  await visit(dir);
  if (removed) {
    logToFile(`[Cancel] removed ${removed} half-done file(s) of ${download.name}`);
    await pruneEmptyDirs(Array.from(dirs), path.dirname(dir));
  }
  return ok;
}

module.exports = { removeHalfDone };
