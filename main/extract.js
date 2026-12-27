'use strict';
// Unpacking finished downloads with 7-Zip (moved out of main.js, Nov 24 2026; docs/MAIN_SPLIT.md). Shared state is reached through ctx (main/context.js).
const ctx = require('./context');
const { describe7zFailure } = require('../sevenZipErrors');
const { parseSltListing } = require('../setupPick');
const { logToFile } = require('./log');
const { ensureRunnable7z, probe7z, describe7zTool, snip7z } = require('./sevenZip');
const { sanitizeRelativePath, resolveInside } = require('./util');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

function resolve7zTool() {
  if (ctx._resolved7z) return ctx._resolved7z;
  const bundled = ctx.get7zPath();
  const candidates = [];
  if (bundled && fs.existsSync(bundled)) {
    candidates.push({ label: 'bundled', get: () => ensureRunnable7z(bundled) });
    if (process.platform !== 'win32') candidates.push({ label: 'private copy', get: () => ensureRunnable7z(bundled, true) });
  }
  if (process.platform !== 'win32') {
    for (const name of ['7zz', '7z', '7za']) candidates.push({ label: `system ${name}`, get: () => name });
  }
  const tried = new Set();
  const failures = [];
  for (const c of candidates) {
    const exe = c.get();
    if (!exe || tried.has(exe)) continue;
    tried.add(exe);
    const r = probe7z(exe);
    try { logToFile(`[7z] Tool candidate "${c.label}" (${exe}): ${r.ok ? 'works' : 'failed'} - ${r.note}`); } catch (e) { }
    if (r.ok) {
      ctx._resolved7z = exe;
      ctx._resolved7zFailures = [];
      try { if (exe.includes(path.sep)) logToFile(`[7z] Tool: ${describe7zTool(exe)}`); } catch (e) { }
      return exe;
    }
    failures.push(`${c.label}: ${r.note}`);
  }
  ctx._resolved7zFailures = failures;
  return null;
}

// Where an archive is unpacked: beside the download, or, when the member set an Extract folder that exists, into a folder of the same name there.
function extractTarget(downloadDir) {
  try {
    const f = ctx.settings && typeof ctx.settings.extractFolder === 'string' ? ctx.settings.extractFolder.trim() : '';
    if (f && path.isAbsolute(f) && fs.existsSync(f)) return path.join(f, path.basename(downloadDir));
    if (f) logToFile('[extract] Extract folder is not available; unpacking beside the download instead');
  } catch (e) { }
  return downloadDir;
}

// A big game on a slow drive can take more than an hour to unpack; a stuck 7-Zip is caught by the 5-minute no-output check instead.
// (It was 1 hour: cutting a long unpack short left a half-written Data.bin, see the -aoa note below.)
const EXTRACT_HARD_LIMIT_MS = 12 * 60 * 60 * 1000;

// The files (not folders) in a `7z l -slt` listing with their sizes: [{ path, size }]. Entries without a size are left out.
function listedFileSizes(text) {
  const out = [];
  const lines = String(text || '').split(/\r?\n/);
  let started = false;
  let cur = null;
  const flush = () => { if (cur && cur.path && !cur.dir && Number.isFinite(cur.size)) out.push({ path: cur.path, size: cur.size }); cur = null; };
  for (const line of lines) {
    if (!started) { if (/^-{10,}\s*$/.test(line)) started = true; continue; }
    if (line.startsWith('Path = ')) { flush(); cur = { path: line.slice(7).trim(), dir: false, size: NaN }; continue; }
    if (!cur) continue;
    if (/^Folder = \+/.test(line) || /^Attributes = [A-Z]*D/.test(line)) cur.dir = true;
    else if (line.startsWith('Size = ')) { const n = Number(line.slice(7).trim()); if (Number.isFinite(n)) cur.size = n; }
  }
  flush();
  return out;
}

// Listed files that are missing or not their full size in outputDir: [{ path, have, want }]. statSize(p) -> bytes or null.
function incompleteFiles(sizes, outputDir, statSize = (p) => { try { return fs.statSync(p).size; } catch (e) { return null; } }) {
  const short = [];
  for (const f of Array.isArray(sizes) ? sizes : []) {
    const safeRel = sanitizeRelativePath(f.path);
    const full = safeRel ? resolveInside(outputDir, safeRel) : null;
    if (!full) continue;
    const have = statSize(full);
    if (have !== f.size) short.push({ path: f.path, have, want: f.size });
  }
  return short;
}

// How much of the listed files is on disk, as { bytes, newest mtime }. Used to tell a quiet-but-working 7-Zip from a hung one.
function diskProgress(sizes, outputDir, statFile = (p) => { try { return fs.statSync(p); } catch (e) { return null; } }) {
  let bytes = 0;
  let mtime = 0;
  for (const f of Array.isArray(sizes) ? sizes : []) {
    const safeRel = sanitizeRelativePath(f.path);
    const full = safeRel ? resolveInside(outputDir, safeRel) : null;
    if (!full) continue;
    const st = statFile(full);
    if (!st) continue;
    bytes += Math.min(Number(st.size) || 0, f.size);
    mtime = Math.max(mtime, Number(st.mtimeMs) || 0);
  }
  return { bytes, mtime };
}

// No progress line AND nothing growing on disk for this long = stalled. It was 5 minutes with progress lines only until
// Dec 17 2026: big single-file repacks (Half-Life - Alyx 47 GB, report #37; UNCHARTED 83 GB, report #15) were stopped
// while 7-Zip was still writing, when a slow drive or an antivirus scan held back its output.
const EXTRACT_STALL_MS = 15 * 60 * 1000;

// Runs 7-Zip's listing without blocking the App: { status, signal, stdout, stderr, error }. It was spawnSync until Dec 27 2026, which froze the
// window and every running download while a big archive was listed (up to two minutes on a slow drive).
const LIST_LIMIT_MS = 5 * 60 * 1000;
const LIST_MAX_BYTES = 512 * 1024 * 1024;
function runListing(exe, args, { signal, timeoutMs = LIST_LIMIT_MS, maxBytes = LIST_MAX_BYTES } = {}) {
  return new Promise((resolve) => {
    let proc;
    try { proc = spawn(exe, args, { windowsHide: true }); } catch (e) { resolve({ status: null, signal: null, stdout: '', stderr: '', error: e }); return; }
    const out = [], err = [];
    let bytes = 0, error = null;
    const stop = (code) => { if (!error) error = Object.assign(new Error('7z listing: ' + code), { code }); try { proc.kill(); } catch (e) { } };
    const timer = setTimeout(() => stop('ETIMEDOUT'), timeoutMs);
    const onAbort = () => stop('ABORT_ERR');
    if (signal) { if (signal.aborted) onAbort(); else signal.addEventListener('abort', onAbort, { once: true }); }
    const finish = (status, sig) => {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve({ status, signal: sig, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8'), error });
    };
    try { proc.stdin.end(); } catch (e) { }
    proc.stdout.on('data', (d) => { bytes += d.length; if (bytes > maxBytes) stop('ENOBUFS'); else out.push(d); });
    proc.stderr.on('data', (d) => { if (err.length < 1000) err.push(d); });
    proc.on('error', (e) => { error = error || e; finish(null, null); });
    proc.on('close', (code, sig) => finish(code, sig));
  });
}

// How many archives are being unpacked now, whoever started it: an update, or "shut down when downloads finish", must not cut one short.
let unpacking = 0;
function unpackingNow() { return unpacking; }

// opts.signal (AbortSignal) stops 7-Zip: the promise is rejected with .cancelled once it has ended. opts.onNewFiles(list) gets the full paths
// this archive will create that are not on disk yet, so a cancelled download can remove them again.
async function run7zExtract(archivePath, outputDir, onProgress, opts) {
  unpacking++;
  try { return await run7zExtractInner(archivePath, outputDir, onProgress, opts || {}); } finally { unpacking--; }
}
function cancelledError() { return Object.assign(new Error('Unpacking was cancelled'), { cancelled: true }); }

function run7zExtractInner(archivePath, outputDir, onProgress, { signal, onNewFiles }) {
  return new Promise((resolve, reject) => { (async () => {
    if (signal && signal.aborted) { reject(cancelledError()); return; }
    const bundledExe = ctx.get7zPath();
    if (!bundledExe) {
      reject(new Error('7z extraction tool not found'));
      return;
    }
    try { logToFile(`[7z] Extract start: ${archivePath} -> ${outputDir}`); } catch (e) { }
    const exe = resolve7zTool();
    if (!exe) {
      if (!fs.existsSync(bundledExe)) {
        // Not "failed to validate": the install itself is missing the tool (this is what
        // 5.0.18 to 5.0.20 did when the build stopped bundling it), so say so.
        try { logToFile(`[7z] Bundled extraction tool is missing: ${bundledExe}`); } catch (e) { }
        reject(new Error('The extraction tool (7-Zip) is missing from this install. Please report this in the chat so we can fix it.'));
      } else {
        const detail = ctx._resolved7zFailures.join('; ');
        try { logToFile(`[7z] No working extraction tool: ${detail}`); } catch (e) { }
        const first = (ctx._resolved7zFailures[0] || '').replace(/^bundled: /, '');
        reject(new Error(`The built-in extraction tool couldn't start on this system (${snip7z(first, 120)}). Install 7-Zip from your package manager (the 7zz or p7zip package) and try again, or extract the files by hand.`));
      }
      return;
    }

    // Packaging-convenience password only — not a security control. Electron apps are
    // trivially unpackable via asar; this merely keeps archives from opening without the app.
    const password = 'ARMGDDNGames';
    const isPasswordErrorText = (text) => {
      const t = String(text || '').toLowerCase();
      return t.includes('enter password') || t.includes('wrong password') || t.includes('password is incorrect') || t.includes('encrypted');
    };

    let listedEntries = [];
    let listedSizes = [];
    const runList = () => {
      const listArgs = ['l', '-slt', `-p${password}`, archivePath];
      // LIST_MAX_BYTES: a 1 MB limit once overflowed (ENOBUFS) on games with thousands of files, and the cut-off listing
      // was then misread as a wrong password (Lone Echo 2, report #19, 2026-12-10).
      return runListing(exe, listArgs, { signal });
    };

    try {
      const listResult = await runList();
      if (signal && signal.aborted) { reject(cancelledError()); return; }

      if (!(listResult && listResult.status === 0)) {
        try {
          const code = (listResult && typeof listResult.status === 'number') ? listResult.status : null;
          const so = String((listResult && listResult.stdout) || '');
          const se = String((listResult && listResult.stderr) || '');
          const le = listResult && listResult.error ? (listResult.error.message || String(listResult.error)) : '';
          const ls = listResult && listResult.signal ? String(listResult.signal) : '';
          logToFile(`[7z] List failed: code=${code} signal=${ls} err=${le ? 'yes' : 'no'} stdoutLen=${so.length} stderrLen=${se.length}`);
          const spawnErr = listResult && listResult.error ? `${listResult.error.code || ''} ${le}`.trim() : 'none';
          let archiveInfo = '';
          try { archiveInfo = `size=${fs.statSync(archivePath).size}`; } catch (eA) { archiveInfo = `stat failed: ${eA && eA.message ? eA.message : eA}`; }
          logToFile(`[7z] List failure detail: spawnError=${spawnErr} archive=${archivePath} ${archiveInfo} stdout="${snip7z(so, 300)}" stderr="${snip7z(se, 400)}"`);
        } catch (e) { }

        if (listResult && listResult.error && listResult.error.code === 'ENOBUFS') {
          reject(new Error('7z extraction failed: this game has too many files for the archive check. Please report this in the chat.'));
          return;
        }
        if (listResult && listResult.error && listResult.error.code === 'ETIMEDOUT') {
          reject(new Error('7z extraction failed: validation timed out'));
          return;
        }
        const listText = `${String((listResult && listResult.stdout) || '')}\n${String((listResult && listResult.stderr) || '')}`;
        const listDescribed = describe7zFailure(listText, listResult && listResult.status);
        reject(new Error(listDescribed || 'Failed to validate archive contents before extraction'));
        return;
      }

      const stdout = String(listResult.stdout || '');
      // What this archive unpacks (its entries), kept so the finished card can find the game's setup (setupPick.js).
      try { listedEntries = parseSltListing(stdout); } catch (eL) { listedEntries = []; }
      try { listedSizes = listedFileSizes(stdout); } catch (eL) { listedSizes = []; }
      const lines = stdout.split(/\r?\n/);
      for (const line of lines) {
        if (!line.startsWith('Path = ')) continue;
        const entryPath = line.slice('Path = '.length).trim();
        if (!entryPath) continue;
        const safeRel = sanitizeRelativePath(entryPath);
        if (!safeRel) {
          try { logToFile(`[7z] Unsafe entry path rejected (sanitize): ${snip7z(entryPath, 200)}`); } catch (e) { }
          reject(new Error('Unsafe archive entry path detected'));
          return;
        }
        const resolved = resolveInside(outputDir, safeRel);
        if (!resolved) {
          try { logToFile(`[7z] Unsafe entry path rejected (outside output folder): ${snip7z(entryPath, 200)}`); } catch (e) { }
          reject(new Error('Unsafe archive entry path detected'));
          return;
        }
      }
    } catch (e) {
      try { logToFile(`[7z] Validation threw: ${e && e.message ? e.message : e}`); } catch (e2) { }
      reject(new Error('Failed to validate archive contents before extraction'));
      return;
    }

    if (onNewFiles) {
      try { onNewFiles(listedSizes.map((f) => { const rel = sanitizeRelativePath(f.path); return rel ? resolveInside(outputDir, rel) : null; }).filter((p) => p && !fs.existsSync(p))); } catch (e) { }
    }

    try {
      if (process.platform !== 'win32') {
        try {
          fs.chmodSync(exe, 0o755);
        } catch (e) { }
      }
    } catch (e) { }

    const spawnExtract = () => {
      const args = [
        'x',
        '-bsp1',
        '-y',
        // Overwrite what is already there. It was -aos (skip existing files) until Dec 13 2026: when an earlier unpack was cut short,
        // the half-written Data.bin stayed, every retry "finished" in seconds without touching it, and the installer then failed with
        // "Archive header is corrupt / Unarc.dll returned an error code: -14" (reports #20, #22, #26).
        '-aoa',
        `-o${outputDir}`,
        `-p${password}`,
        archivePath
      ];
      const proc = spawn(exe, args, { cwd: outputDir });
      let out = '';
      let err = '';
      let killedByTimeout = false;
      let killedByInactivity = false;
      const onAbort = () => { try { proc.kill(); } catch (e) { } };
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
      let lastOutputAt = Date.now();
      const timeout = setTimeout(() => {
        killedByTimeout = true;
        try { proc.kill(); } catch (e) { }
      }, EXTRACT_HARD_LIMIT_MS);

      let lastDisk = null;
      let lastDiskCheckAt = 0;
      const inactivityInterval = setInterval(() => {
        if (killedByTimeout || killedByInactivity) return;
        const now = Date.now();
        // After a minute without a progress line, look at the disk (at most once a minute): files still growing = still working.
        if (now - lastOutputAt > 60 * 1000 && now - lastDiskCheckAt >= 60 * 1000) {
          lastDiskCheckAt = now;
          let d = null;
          try { d = diskProgress(listedSizes, outputDir); } catch (eD) { d = null; }
          if (d && lastDisk && (d.bytes !== lastDisk.bytes || d.mtime !== lastDisk.mtime)) lastOutputAt = now;
          if (d) lastDisk = d;
        }
        if (now - lastOutputAt > EXTRACT_STALL_MS) {
          killedByInactivity = true;
          try { logToFile(`[7z] No progress line and no disk growth for ${Math.round(EXTRACT_STALL_MS / 60000)} min (on disk: ${lastDisk ? lastDisk.bytes : 'unknown'} bytes of ${listedSizes.reduce((a, f) => a + f.size, 0)})`); } catch (e) { }
          try { proc.kill(); } catch (e) { }
        }
      }, 15000);
      try {
        if (proc.stdin) proc.stdin.end();
      } catch (e) { }
      proc.stdout.on('data', (d) => {
        lastOutputAt = Date.now();
        const text = d.toString();
        out += text;
        if (onProgress) {                       // -bsp1 prints "  42% ..." as it goes; keep the last one in this chunk
          const all = text.match(/(\d{1,3})%/g);
          if (all && all.length) { const v = Math.min(100, parseInt(all[all.length - 1], 10)); if (Number.isFinite(v)) { try { onProgress(v); } catch (e) { /* ignore */ } } }
        }
      });
      proc.stderr.on('data', (d) => {
        lastOutputAt = Date.now();
        err += d.toString();
      });
      proc.on('error', (e) => {
        clearTimeout(timeout);
        clearInterval(inactivityInterval);
        reject(e);
      });
      proc.on('close', (code) => {
        clearTimeout(timeout);
        clearInterval(inactivityInterval);
        if (signal) signal.removeEventListener('abort', onAbort);
        if (signal && signal.aborted) { reject(cancelledError()); return; }
        if (killedByTimeout) {
          reject(new Error('7z extraction failed: extraction timed out'));
          return;
        }
        if (killedByInactivity) {
          try {
            logToFile(`[7z] Extract stalled (no output): ${archivePath}`);
          } catch (e) { }
          reject(new Error('7z extraction failed: extraction stalled'));
          return;
        }
        if (code === 0) {
          // 7-Zip said it finished: check every file it listed is on disk at its full size before calling it done.
          let short = [];
          try { short = incompleteFiles(listedSizes, outputDir); } catch (eS) { short = []; }
          if (short.length) {
            try { logToFile(`[7z] Extract incomplete: ${archivePath} ${short.length} file(s) short, first: ${snip7z(short[0].path, 160)} have=${short[0].have} want=${short[0].want}`); } catch (e) { }
            reject(new Error(`Extraction did not finish: ${short[0].path} is incomplete. Make sure the drive has free space, then press Try extracting again.`));
            return;
          }
          try {
            logToFile(`[7z] Extract ok: ${archivePath}`);
          } catch (e) { }
          resolve({ out, err, entries: listedEntries });
          return;
        }
        const combined = (out + '\n' + err).trim();
        const described = describe7zFailure(combined, code);
        if (described) {
          try { logToFile(`[7z] Extract failed: ${archivePath} code=${code} stderr="${snip7z(err, 400)}"`); } catch (e) { }
          reject(new Error(described));
          return;
        }
        try {
          logToFile(`[7z] Extract failed: ${archivePath} code=${code} outLen=${out.length} errLen=${err.length} stderr="${snip7z(err, 400)}" stdoutTail="${snip7z(out.slice(-300), 300)}"`);
        } catch (e) { }
        reject(new Error(`7z extraction failed (code ${code})${err ? `: ${err.trim()}` : ''}`));
      });
    };

    spawnExtract();
  })().catch(reject); });
}

module.exports = { unpackingNow, runListing, resolve7zTool, extractTarget, run7zExtract, listedFileSizes, incompleteFiles, diskProgress, EXTRACT_HARD_LIMIT_MS, EXTRACT_STALL_MS };
