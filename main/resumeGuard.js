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

module.exports = { stillRunningProcesses, unfinishedFiles };
