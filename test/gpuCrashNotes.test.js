'use strict';
// Sentry ARMGDDN-COMPANION-2Q/6Q/6R: the next launch tells a Linux crash report why the graphics process stopped.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const notes = require('../main/gpuCrashNotes');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gpunotes-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const file = path.join(dir, 'stopped-processes.json');
const native = (tags = {}) => ({ platform: 'native', level: 'fatal', tags: { 'event.environment': 'native', 'event.process': 'browser', ...tags }, contexts: { os: { name: 'Linux' } } });

test('a stopped graphics process is on disk at once and reaches the next launch\'s crash report', () => {
  const exe = path.join(dir, 'prog'), img = path.join(dir, 'App.AppImage');
  fs.writeFileSync(exe, Buffer.alloc(20000, 1)); fs.writeFileSync(img, 'one');
  let t = 1000;
  const note = notes.start(file, { appImage: img, execPath: exe, now: () => t });
  t = 31000;
  note({ type: 'GPU', reason: 'crashed', exitCode: 139 });
  fs.unlinkSync(exe); fs.writeFileSync(img, 'replaced');
  note({ type: 'GPU', reason: 'launch-failed', exitCode: 1002 });
  note({ type: 'Utility', reason: 'clean-exit', exitCode: 0 });   // not a problem, not noted
  const last = notes.readNotes(file);
  assert.deepStrictEqual(last.notes.map((n) => [n.process, n.reason, n.programFile, n.appImage, n.secondsAfterStart]),
    [['GPU', 'crashed', 'readable', 'same', 30], ['GPU', 'launch-failed', 'ENOENT', 'changed', 30]]);
  const ev = notes.addTo(native(), last);
  assert.strictEqual(ev.tags['gone.reason'], 'launch-failed 1002');
  assert.strictEqual(ev.tags['gone.program_file'], 'ENOENT');
  assert.strictEqual(ev.tags['gone.appimage'], 'changed');
  assert.strictEqual(ev.contexts.os.name, 'Linux');
  assert.ok(ev.contexts['stopped processes']['1'].includes('crashed 139'));
  assert.ok(!JSON.stringify(ev).includes(dir), 'no paths in the report');
});

test('only a native crash of the LAST launch gets the notes', () => {
  const last = { notes: [{ process: 'GPU', reason: 'crashed', exitCode: 1, secondsAfterStart: 1, programFile: 'readable', appImage: 'none' }] };
  assert.ok(!('gone.reason' in notes.addTo(native({ 'exit.reason': 'crashed' }), last).tags), 'a crash in this launch');
  const js = { platform: 'node', tags: {} };
  assert.deepStrictEqual(notes.addTo(js, last), { platform: 'node', tags: {} });
  assert.deepStrictEqual(notes.addTo(native(), null), native());
});

test('a new launch clears the old notes, keeps at most a few, and never throws', () => {
  const note = notes.start(file, { appImage: '', execPath: path.join(dir, 'missing') });
  assert.strictEqual(notes.readNotes(file), null);
  for (let i = 0; i < 20; i++) note({ type: 'GPU', reason: 'crashed', exitCode: i });
  const n = notes.readNotes(file).notes;
  assert.strictEqual(n.length, notes.MAX_NOTES); assert.strictEqual(n[n.length - 1].exitCode, 19); assert.strictEqual(n[0].appImage, 'none');
  fs.writeFileSync(file, '{broken'); assert.strictEqual(notes.readNotes(file), null);
  const bad = notes.start(path.join(dir, 'no', 'such', 'folder.json')); bad({ type: 'GPU', reason: 'crashed' }); bad(null);
});

test('main.js reads the notes before Sentry starts and clears them only once it is the running app', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  const read = src.indexOf('gpuCrashNotes.readNotes('), init = src.indexOf('Sentry.init('), lock = src.indexOf('requestSingleInstanceLock()'), start = src.indexOf('gpuCrashNotes.start(');
  assert.ok(read > 0 && read < init && init < lock && lock < start);
  assert.ok(src.slice(init, lock).indexOf('gpuCrashNotes.addTo(') < src.slice(init, lock).indexOf('return scrubForSentry(event)'), 'added before the scrub');
});
