'use strict';
// Checks used before a resumed download may be called finished (Dec 5 2026, Blade and Sorcery report #5). Kept free of Electron so
// test/resumeGuard.test.js can run them directly.

// Download processes (rclone, 7-Zip) that are still running: no exit code and no signal yet. A killed process counts until it exits.
function stillRunningProcesses(download) {
  const procs = download && Array.isArray(download.activeProcesses) ? download.activeProcesses : [];
  return procs.filter((p) => p && p.exitCode === null && (p.signalCode === null || p.signalCode === undefined));
}

// Files of the download that are not complete on disk. isComplete(file) is the resume's own check (size on disk = listed size).
function unfinishedFiles(files, isComplete) {
  return (Array.isArray(files) ? files : []).filter((f) => f && f.name && !isComplete(f));
}

// Is a file on disk complete for its listed size? An empty file listed as 0 bytes (the Steam app ID marker, "1066890") is complete:
// before Dec 6 2026 it counted as "size unknown", so every resumed download with one failed with "A file did not finish downloading"
// (Automobilista 2, report #12). A size that is not a number stays unknown, and an unknown size is never complete.
function sizeComplete(listedSize, onDiskSize) {
  if (typeof listedSize !== 'number' || !Number.isFinite(listedSize) || listedSize < 0) return false;
  if (listedSize === 0) return onDiskSize === 0;
  return (Number(onDiskSize) || 0) >= listedSize;
}

// Was the download paused, cancelled or resumed since this run of a file began? A file that failed waits for a fresh link or for the network,
// up to five minutes, before it tries again. If the download was resumed meanwhile (Retry, or the automatic retry), that resume already
// fetches the file, and the old run must end instead of starting a second copy beside it (Dec 27 2026).
const runOf = (download) => Number(download && download.queueRun) || 0;
function runEnded(download, run) {
  return !download || !!download.cancelled || !!download.paused || runOf(download) !== run;
}

module.exports = { runOf, runEnded, stillRunningProcesses, unfinishedFiles, sizeComplete };
