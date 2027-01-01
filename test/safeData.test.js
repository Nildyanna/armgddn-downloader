'use strict';
// Dec 27 2026 review: things of the member's own that could be lost. Game saves on Restore saves, the finished list and the settings when the
// PC loses power during a save, a paused download whose Resume did not get going, and a PC shut down with downloads waiting for quiet hours.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ctx = require('../main/context');
const sb = require('../main/saveBackup');
const made = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'agsafe-')); made.push(d); return d; };
test.after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
const at = (i) => new Date(2026, 0, 1, 0, 0, i);

function saveGame() {
  const root = tmp(); const saves = path.join(root, 'saves'); fs.mkdirSync(saves);
  const slot = path.join(saves, 'slot.sav');
  return { b: path.join(root, 'b'), saves, slot, root };
}

test('restoring many times never deletes the backup being restored', () => {
  const g = saveGame();
  fs.writeFileSync(g.slot, 'good'); sb.backup(g.b, 'G', [g.saves], { now: at(0) });
  for (let i = 1; i <= sb.KEEP + 3; i++) sb.backup(g.b, 'G', [g.saves], { now: at(i), label: 'before restore' });
  fs.writeFileSync(g.slot, 'broken');
  const r = sb.restore(g.b, 'G', [g.saves]);
  assert.equal(r.ok, true);
  assert.equal(fs.readFileSync(g.slot, 'utf8'), 'good');
});

test('a restore that cannot copy (disk full, locked file) leaves the current saves as they were', () => {
  const g = saveGame();
  fs.writeFileSync(g.slot, 'old'); sb.backup(g.b, 'G', [g.saves], { now: at(0) });
  fs.writeFileSync(g.slot, 'current');
  const real = fs.cpSync;
  for (const failAt of [1, 2]) {            // 1: the safety copy, 2: putting the backup back
    let n = 0;
    fs.cpSync = (...a) => { if (++n === failAt) { fs.mkdirSync(a[1], { recursive: true }); throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' }); } return real(...a); };
    let r; try { r = sb.restore(g.b, 'G', [g.saves]); } finally { fs.cpSync = real; }
    assert.equal(r.ok, false); assert.match(r.error, /space/i);
    assert.equal(fs.readFileSync(g.slot, 'utf8'), 'current');
    assert.deepEqual(fs.readdirSync(g.root).sort(), ['b', 'saves'], 'no half-done folder is left beside the saves');
  }
});

test('a backup that cannot finish says so and leaves nothing half-made; two in one second stay apart', () => {
  const g = saveGame(); fs.writeFileSync(g.slot, '1');
  const real = fs.cpSync; let r;
  fs.cpSync = (from, to) => { fs.mkdirSync(to, { recursive: true }); throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }); };
  try { r = sb.backup(g.b, 'G', [g.saves], { now: at(0) }); } finally { fs.cpSync = real; }
  assert.equal(r.ok, false); assert.match(r.error, /space/i);
  assert.deepEqual(fs.readdirSync(path.join(g.b, 'G')), []);
  const a = sb.backup(g.b, 'G', [g.saves], { now: at(1) }); const b = sb.backup(g.b, 'G', [g.saves], { now: at(1) });
  assert.notEqual(a.dir, b.dir); assert.equal(sb.backupsOf(g.b, 'G').length, 2);
});

test('the finished list survives a cut-off save, and a broken file is kept aside instead of overwritten', () => {
  const { loadHistory, saveHistory } = require('../main/history');
  const dir = tmp(); const file = path.join(dir, 'history.json');
  let list = [];
  ctx.provide({ getHistoryPath: () => file, get downloadHistory() { return list; }, set downloadHistory(v) { list = v; } });
  list = [{ id: '1', name: 'Game' }]; saveHistory();
  const real = fs.writeFileSync;
  fs.writeFileSync = (f, data, ...o) => { real(f, String(data).slice(0, 5), ...o); throw new Error('power cut'); };
  try { list = [{ id: '2' }, { id: '1' }]; saveHistory(); } finally { fs.writeFileSync = real; }
  list = []; loadHistory();
  assert.deepEqual(list.map((x) => x.id), ['1'], 'the list from before the cut-off save');
  loadHistory();
  fs.writeFileSync(file, '\0\0\0\0'); list = []; loadHistory();      // what a power cut leaves on Windows
  assert.deepEqual(list.map((x) => x.id), ['1'], 'read from the copy');
  assert.ok(fs.readdirSync(dir).some((n) => /broken/.test(n)), 'the broken file is kept');
  list = []; fs.rmSync(file, { force: true }); fs.rmSync(file + '.bak', { force: true }); loadHistory();
  assert.deepEqual(list, [], 'a new install starts empty');
});

test('shut down when downloads finish: downloads paused by quiet hours or a running game are waited for', () => {
  const { anythingBusy } = require('../main/whenDone');
  assert.equal(anythingBusy([{ status: 'paused', paused: true, pausedBySchedule: true }], 0), true);
  assert.equal(anythingBusy([{ status: 'paused', paused: true, pausedBySchedule: false }], 0), false, 'paused by the member');
});

test('a paused download from before a restart stays in the list until its Resume has really started', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'ipcDownloads.js'), 'utf8');
  assert.match(src, /activeDownloads\.set\(downloadId, download\);\n\s*begun\.add\(manifest\);\n\s*replaceRestored\(download\);/);
  assert.match(src, /finally \{\n\s*if \(!id\) \{\n\s*releaseRestored\(\);/);
});
