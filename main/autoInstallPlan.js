'use strict';
// "Install when ready" (George, Dec 11 2026): download, unpack and install in one go. The rules, as pure functions (facts in, answer out) so
// they can be tested without Windows; main/autoInstall.js runs them.
//
// - Only ARMGDDN repacks' Inno Setup installers are run silently (their uninstall key ends in _is1). Whether a setup is Inno Setup is read
//   from the file itself (looksLikeInno). Anything else keeps today's behaviour: the card's Open setup button. No switches are ever guessed.
// - The switches are Inno Setup's own: /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP- /DIR="<folder>", plus /LOG= so a failed install
//   leaves its reason in a file the App can read.
// - A new game goes to <install folder>\<game name>. A game Windows already lists as installed (an update, or the same game again) goes
//   into the folder it is installed in now (InstallLocation of its _is1 key).
const path = require('path');
const { coreWords } = require('./myGames');

const INNO_SWITCHES = ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/SP-'];

// ---------------------------------------------------------------- is it Inno Setup?
// What an Inno Setup installer always carries: the loader's offset table id ("rDlPtS"), the setup data header ("Inno Setup Setup Data (6.x)")
// and, in its version resource, "Inno Setup" in UTF-16. Two of the three are needed, inside a Windows program (starts with "MZ").
const SIG_LDR = Buffer.from('rDlPtS', 'latin1');
const SIG_DATA = Buffer.from('Inno Setup Setup Data (', 'latin1');
const SIG_UTF16 = Buffer.from('Inno Setup', 'utf16le');
const SIGS = [SIG_LDR, SIG_DATA, SIG_UTF16];
const SIG_OVERLAP = Math.max(...SIGS.map((s) => s.length));

// buf: the start of the file (or chunks of it, see innoScanner). -> the signatures seen, as a Set of indexes into SIGS.
function innoSignatures(buf, seen = new Set()) {
  if (!Buffer.isBuffer(buf)) return seen;
  SIGS.forEach((s, i) => { if (!seen.has(i) && buf.indexOf(s) !== -1) seen.add(i); });
  return seen;
}
function looksLikeInno(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 64 || buf[0] !== 0x4d || buf[1] !== 0x5a) return false;   // "MZ"
  return innoSignatures(buf).size >= 2;
}
// The file is read in chunks; a signature split between two chunks is still found (each chunk starts with the end of the one before).
function innoScanner() {
  const seen = new Set();
  let first = true, mz = false, tail = Buffer.alloc(0);
  return {
    push(chunk) {
      if (first) { mz = chunk.length >= 2 && chunk[0] === 0x4d && chunk[1] === 0x5a; first = false; }
      const b = Buffer.concat([tail, chunk]);
      innoSignatures(b, seen);
      tail = b.subarray(Math.max(0, b.length - SIG_OVERLAP + 1));
      return mz && seen.size >= 2;
    },
    result() { return mz && seen.size >= 2; },
  };
}

// ---------------------------------------------------------------- where it goes
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i;
// "Some Game: Deluxe v1.2.3 -ARMGDDN" -> "Some Game - Deluxe". A plain Windows folder name: no characters Windows refuses, no dots or spaces
// at the end, at most 80 characters, never a reserved device name.
function installDirName(name) {
  let t = String(name || '').replace(/\s*-ARMGDDN\b.*$/i, '').replace(/\s+v\d[\w.()\-]*\s*$/i, '');
  t = t.replace(/_/g, ' ').replace(/\s*:\s*/g, ' - ').replace(/[<>"/\\|?*\x00-\x1f]/g, '').replace(/\s+/g, ' ').trim();
  t = t.slice(0, 80).replace(/[. ]+$/, '').trim();
  if (!t || RESERVED.test(t)) t = (t ? t + ' ' : '') + 'Game';
  return t;
}

// An install folder the App may install into: a full Windows path (C:\..., not a network path), no quotes, not inside Windows itself.
function isUsableInstallFolder(dir, env = {}) {
  const s = String(dir || '').trim();
  if (!/^[A-Za-z]:\\/.test(s) || s.includes('"')) return false;
  const w = path.win32;
  const full = w.resolve(s).toLowerCase();
  const windir = w.resolve(String(env.SystemRoot || env.WINDIR || 'C:\\Windows')).toLowerCase();
  return !(full === windir || full.startsWith(windir + '\\'));
}

// The game's existing install, from Windows' list of installed programs: only an Inno Setup entry (key ends in _is1) whose name is
// exactly the game's title (so "Portal" never lands in "Portal 2") and that says where it is installed.
// entries: [{ key, name, location }].
function existingInstall(gameName, entries) {
  const title = coreWords(gameName).join(' ');
  if (!title) return null;
  const hits = (Array.isArray(entries) ? entries : []).filter((e) => e && /_is1$/i.test(String(e.key || '')) && String(e.location || '').trim() &&
    /^[A-Za-z]:\\/.test(String(e.location).trim()) && coreWords(e.name).join(' ') === title);
  if (hits.length !== 1) return null;                     // none, or two installs of the same game: the App does not choose between them
  return { key: String(hits[0].key), name: String(hits[0].name), location: path.win32.resolve(String(hits[0].location).trim()) };
}

// Where this setup installs: the existing install's folder, else <install folder>\<game name>. -> { ok, dir, update } | { ok: false, why }
function installTarget({ name, installFolder, existing, env } = {}) {
  if (existing && existing.location) return { ok: true, dir: existing.location, update: true };
  if (!installFolder) return { ok: false, why: 'no-folder' };
  if (!isUsableInstallFolder(installFolder, env)) return { ok: false, why: 'bad-folder' };
  return { ok: true, dir: path.win32.join(path.win32.resolve(String(installFolder).trim()), installDirName(name)), update: false };
}

// ---------------------------------------------------------------- when
// Install this download? The member's choice on the download card wins (true or false); then "Install this one" asked before it started
// (pending); then Settings.
function wantsInstall({ perDownload, pending, setting } = {}) {
  if (perDownload === true || perDownload === false) return perDownload;
  if (pending === true) return true;
  return setting === true;
}

// The automatic install, once everything went right: Windows, a clean extraction this run, one setup found, and no damaged files (a file
// check that found problems stops it; no check at all does not, because 7-Zip's own check already passed when it unpacked cleanly).
function shouldAutoInstall({ want, platform, setupRel, didExtract, extractionError, didCheck, checkOk } = {}) {
  return want === true && platform === 'win32' && typeof setupRel === 'string' && !!setupRel &&
    didExtract === true && !extractionError && !(didCheck === true && checkOk === false);
}

// Free space the install needs on its drive. A new install: the setup's data files and a quarter more (installed games are bigger than
// their compressed data). An update into an existing install mostly overwrites files: a quarter of the data.
function spaceNeeded(dataBytes, update) {
  const n = Math.max(0, Number(dataBytes) || 0);
  return Math.ceil(update ? n * 0.25 : n * 1.25);
}

// ---------------------------------------------------------------- how
// The installer's command line. dir and log must be full Windows paths; quotes are not allowed in them (Windows paths cannot have any).
function innoArgs(dir, logFile) {
  const clean = (p) => String(p || '').trim().replace(/[\\/]+$/, '');
  const d = clean(dir);
  if (!/^[A-Za-z]:\\./.test(d) || d.includes('"')) throw new Error('bad install folder');
  const args = INNO_SWITCHES.concat(['/DIR="' + d + '"']);
  const l = clean(logFile);
  if (l && /^[A-Za-z]:\\./.test(l) && !l.includes('"')) args.push('/LOG="' + l + '"');
  return args.join(' ');
}

function psQuote(s) { return "'" + String(s).replace(/'/g, "''") + "'"; }
// PowerShell that starts the installer with administrator rights (Windows shows its permission question), waits for it, and prints one line:
// RESULT:exit:<code>, RESULT:declined (the member said No to Windows' question) or RESULT:error:<message>.
function installScript(file, args) {
  return "$ErrorActionPreference='Stop'; " +
    'try { $p = Start-Process -FilePath ' + psQuote(file) + ' -ArgumentList ' + psQuote(args) + ' -WorkingDirectory ' + psQuote(path.win32.dirname(String(file))) + ' -Verb RunAs -PassThru } ' +
    'catch { $e = $_.Exception; $c = 0; while ($e) { if ($e.NativeErrorCode) { $c = $e.NativeErrorCode; break }; $e = $e.InnerException }; ' +
    "if ($c -eq 1223) { 'RESULT:declined' } else { 'RESULT:error:' + $_.Exception.Message }; exit 0 }; " +
    "$null = $p.Handle; $p.WaitForExit(); 'RESULT:exit:' + $p.ExitCode";
}

// Inno Setup's exit codes (its documentation, "Setup Exit Codes").
const INNO_EXIT = {
  1: 'the setup could not start',
  2: 'the setup was cancelled before it started',
  3: 'the setup hit a fatal error while getting ready',
  4: 'the setup hit a fatal error while installing',
  5: 'the setup was cancelled while installing',
  6: 'the setup was stopped',
  7: 'the setup found it could not go on (Preparing to Install)',
  8: 'the setup needs a restart first (Preparing to Install)',
};
// The PowerShell output -> { state: 'installed' } | { state: 'declined' } | { state: 'failed', code, why }
function parseResult(out) {
  const m = /RESULT:(exit:(-?\d+)|declined|error:(.*))/.exec(String(out || ''));
  if (!m) return { state: 'failed', code: null, why: 'no answer from the installer' };
  if (m[1] === 'declined') return { state: 'declined' };
  if (m[3] !== undefined) return { state: 'failed', code: null, why: 'could not start: ' + m[3].trim().slice(0, 200) };
  const code = Number(m[2]);
  if (code === 0) return { state: 'installed', code: 0 };
  return { state: 'failed', code, why: INNO_EXIT[code] || 'the setup ended with code ' + code };
}

// After the App restarts, an install it was waiting for or running is no longer followed.
const LIVE_STATES = ['waiting', 'waiting-game', 'installing'];
function staleState(state) { return LIVE_STATES.includes(String(state || '')) ? 'interrupted' : null; }

module.exports = {
  INNO_SWITCHES, looksLikeInno, innoScanner, innoSignatures, installDirName, isUsableInstallFolder, existingInstall, installTarget,
  wantsInstall, shouldAutoInstall, spaceNeeded, innoArgs, installScript, parseResult, INNO_EXIT, staleState, LIVE_STATES,
};
