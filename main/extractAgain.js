'use strict';
// "Extract now" / "Try extracting again" on a finished download's card (the guided install steps, Dec 5 2026). Unpacks the download's .7z
// archives with the same 7-Zip code and the same target folder as the automatic extraction (main/completion.js), then looks for the setup
// again (setupPick.js). Only a download in the app's own history: the window passes the id, never a path.
const ctx = require('./context');
const { extractTarget, run7zExtract } = require('./extract');
const { find7zArchivesInDir } = require('./sevenZip');
const { noteSetupFound } = require('./setupLaunch');
const { saveHistory } = require('./history');
const { logToFile } = require('./log');
const fs = require('fs');
const path = require('path');

const running = new Set();   // download ids being unpacked now

// Which folder to unpack, or why not. Pure (fs passed in) so test/installGuide.test.js can check it.
// entry: a history entry. busy: ids being unpacked. checking: ids whose file check is running.
function extractPlan(entry, { busy = new Set(), checking = new Set(), exists = (p) => fs.existsSync(p) } = {}) {
  if (!entry || entry.status !== 'completed') return { ok: false, error: 'This download is not in the finished list any more.' };
  const id = String(entry.id || '');
  if (busy.has(id)) return { ok: false, error: 'It is already being extracted.' };
  if (checking.has(id)) return { ok: false, error: 'Wait for the file check to finish first.' };
  const dir = String(entry.downloadDir || entry.folder || '');
  if (!dir || !path.isAbsolute(dir) || !exists(dir)) return { ok: false, error: 'The download folder is gone. Was it moved or deleted?' };
  return { ok: true, dir };
}

async function extractAgain(id) {
  const key = String(id || '');
  const entry = Array.isArray(ctx.downloadHistory) ? ctx.downloadHistory.find((x) => x && x.id === key) : null;
  const plan = extractPlan(entry, { busy: running, checking: ctx.hashChecksRunning instanceof Map ? new Set(ctx.hashChecksRunning.keys()) : new Set() });
  if (!plan.ok) return plan;
  const archives = find7zArchivesInDir(plan.dir);
  if (!archives || !archives.length) return { ok: false, error: 'There are no .7z files in this download to extract.' };
  running.add(key);
  const target = extractTarget(plan.dir);
  logToFile(`[extract-again] ${entry.name || key}: ${archives.length} archive(s) -> ${target}`);
  try {
    try { fs.mkdirSync(target, { recursive: true }); } catch (e) { }
    const unpacked = [];
    for (const a of archives) {
      const r = await run7zExtract(a, target, () => { });
      unpacked.push({ rel: path.relative(plan.dir, a), entries: (r && r.entries) || [] });
    }
    noteSetupFound(entry, unpacked, target);
    entry.didExtract = true;
    entry.extractionError = '';
    if (target !== plan.dir) entry.folder = target;
    saveHistory();
    logToFile(`[extract-again] ${entry.name || key}: done${entry.setupRel ? ', setup found' : ''}`);
    return { ok: true, setupFound: !!entry.setupRel };
  } catch (e) {
    entry.extractionError = e && e.message ? e.message : String(e);
    saveHistory();
    logToFile(`[extract-again] ${entry.name || key}: failed: ${entry.extractionError}`);
    return { ok: false, error: entry.extractionError };
  } finally {
    running.delete(key);
  }
}

// Ids being unpacked now (Tidy up automatically never deletes archives that are being unpacked).
function runningIds() { return new Set(running); }

module.exports = { extractAgain, extractPlan, runningIds };
