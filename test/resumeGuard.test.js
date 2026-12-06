'use strict';
// A resumed download is only called finished when every file is complete on disk and no download process still runs
// (Dec 5 2026, Blade and Sorcery report #5: marked complete with part 001 at 43% and its rclone still running).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { stillRunningProcesses, unfinishedFiles, sizeComplete } = require('../main/resumeGuard');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('a process counts as running until it has exited, even after kill() was sent', () => {
  const running = { exitCode: null, signalCode: null };
  const killedButAlive = { exitCode: null, signalCode: null, killed: true };
  const exited = { exitCode: 0, signalCode: null };
  const signalled = { exitCode: null, signalCode: 'SIGTERM' };
  assert.deepStrictEqual(stillRunningProcesses({ activeProcesses: [running, killedButAlive, exited, signalled, null] }), [running, killedButAlive]);
  assert.deepStrictEqual(stillRunningProcesses({}), []);
  assert.deepStrictEqual(stillRunningProcesses(null), []);
});

test('unfinished files are the ones the disk check does not pass', () => {
  const files = [{ name: 'a.7z.001' }, { name: 'a.7z.002' }, null, { size: 3 }];
  const done = new Set(['a.7z.002']);
  assert.deepStrictEqual(unfinishedFiles(files, (f) => done.has(f.name)).map((f) => f.name), ['a.7z.001']);
  assert.deepStrictEqual(unfinishedFiles(undefined, () => true), []);
});

test('resume: one at a time, leftovers stopped, never completes with an unfinished file', () => {
  const s = read('main/downloadControl.js');
  const wrap = s.slice(s.indexOf('async function resumeDownloadFiles(downloadId)'), s.indexOf('async function resumeDownloadFilesOnce'));
  for (const want of ['download.__resumeRunning', 'is already resuming', 'stillRunningProcesses(download)', 'await stopDownloadProcesses(leftover)', 'finally']) assert.ok(wrap.includes(want), want);
  const once = s.slice(s.indexOf('async function resumeDownloadFilesOnce'));
  const end = once.slice(once.indexOf('[Resume] After Promise.all'));
  const check = end.indexOf('unfinishedFiles(allFiles, isFileComplete)');
  const complete = end.indexOf('[Resume] Calling completeDownload');
  assert.ok(check > 0 && complete > check, 'the disk check runs before completeDownload');
  assert.ok(end.includes('MAX_EXTRA_RESUME_PASSES'), 'bounded extra passes');
  assert.ok(end.includes("download.status = 'error'"), 'ends as an error with Retry, not as completed');
  assert.ok(end.includes('const hasErrors = Array.isArray(download.failedFiles)'), 'completion re-reads the error state after the disk check');
});

test('a check that finds missing files downloads them once more before finishing', () => {
  const c = read('main/completion.js');
  const i = c.indexOf('res.missing.length && !res.cancelled');
  assert.ok(i > 0);
  const block = c.slice(i, i + 900);
  for (const want of ['__missingRefetched = true', 'ctx.resumeDownloadFiles(downloadId)', 'return;']) assert.ok(block.includes(want), want);
});

test('an empty file listed as 0 bytes (the Steam app ID marker) is complete; an unknown size never is', () => {
  assert.strictEqual(sizeComplete(0, 0), true);                 // Automobilista 2's "1066890", report #12
  assert.strictEqual(sizeComplete(0, 12), false);               // listed empty but something else is on disk
  assert.strictEqual(sizeComplete(undefined, 0), false);
  assert.strictEqual(sizeComplete(-1, 0), false);
  assert.strictEqual(sizeComplete(5242880000, 5242880000), true);
  assert.strictEqual(sizeComplete(5242880000, 4000), false);
});

test('the resume uses sizeComplete for every file, so a release with an app ID marker can finish', () => {
  assert.match(read('main/downloadControl.js'), /sizeComplete\(file\.size, st\.size/);
});
