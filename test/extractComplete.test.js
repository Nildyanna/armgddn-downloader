'use strict';
// Unpacking must never leave a half-written file behind and call it done (reports #20, #22, #26, Dec 2026: a cut-short Data.bin was
// skipped by every retry because 7-Zip ran with -aos, and the installer failed with "Archive header is corrupt", Unarc -14).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const ex = require('../main/extract');

const SLT = [
  'Listing archive: /x/Game v1 -ARMGDDN.7z.001', '', '--', 'Path = /x/Game v1 -ARMGDDN.7z.001', 'Type = Split', '', '----------',
  'Path = AGRepackInstaller.exe', 'Size = 13743719', 'Attributes = A', '',
  'Path = Data.bin', 'Size = 1521659314', 'Attributes = A', '',
  'Path = Extras', 'Size = 0', 'Folder = +', 'Attributes = D', '',
  'Path = Extras\\readme.txt', 'Size = 12', 'Attributes = A', '',
].join('\r\n');

test('the listing gives each file with its size, folders and the archive header left out', () => {
  assert.deepStrictEqual(ex.listedFileSizes(SLT), [
    { path: 'AGRepackInstaller.exe', size: 13743719 }, { path: 'Data.bin', size: 1521659314 }, { path: 'Extras\\readme.txt', size: 12 },
  ]);
  assert.deepStrictEqual(ex.listedFileSizes(''), []);
});

test('a file shorter than listed (or missing) counts as not unpacked; full-size files pass', () => {
  const sizes = ex.listedFileSizes(SLT);
  const disk = { 'AGRepackInstaller.exe': 13743719, 'Data.bin': 900000000 };
  const stat = (p) => { const k = path.relative('/out', p).split(path.sep).join('\\'); return k in disk ? disk[k] : null; };
  const short = ex.incompleteFiles(sizes, '/out', stat);
  assert.deepStrictEqual(short.map((s) => s.path), ['Data.bin', 'Extras\\readme.txt']);
  assert.strictEqual(short[0].have, 900000000);
  disk['Data.bin'] = 1521659314; disk['Extras\\readme.txt'] = 12;
  assert.deepStrictEqual(ex.incompleteFiles(sizes, '/out', stat), []);
});

test('7-Zip runs with overwrite (-aoa), never skip-existing (-aos), and no 1-hour cut-off', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'extract.js'), 'utf8');
  assert.ok(src.includes("'-aoa'"));
  assert.ok(!/'-aos'/.test(src));
  assert.ok(ex.EXTRACT_HARD_LIMIT_MS >= 6 * 3600 * 1000);
});

// With a real 7-Zip on this machine: a truncated file left by an earlier unpack is replaced by -aoa (and would be kept by -aos).
const sevenZ = ['7z', '7zz', '7za'].find((n) => { try { return spawnSync(n, ['i'], { encoding: 'utf8' }).status === 0; } catch (e) { return false; } });
test('real 7-Zip: -aoa replaces a cut-short file, -aos keeps it', { skip: !sevenZ && 'no 7-Zip here' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agx-'));
  try {
    const data = Buffer.alloc(200000, 7);
    fs.writeFileSync(path.join(dir, 'Data.bin'), data);
    assert.strictEqual(spawnSync(sevenZ, ['a', '-mx0', '-pARMGDDNGames', path.join(dir, 'g.7z'), path.join(dir, 'Data.bin')]).status, 0);
    const out = path.join(dir, 'out'); fs.mkdirSync(out);
    const sizes = ex.listedFileSizes(spawnSync(sevenZ, ['l', '-slt', '-pARMGDDNGames', path.join(dir, 'g.7z')], { encoding: 'utf8' }).stdout);
    fs.writeFileSync(path.join(out, 'Data.bin'), data.subarray(0, 5000));            // the cut-short file from the earlier unpack
    spawnSync(sevenZ, ['x', '-y', '-aos', `-o${out}`, '-pARMGDDNGames', path.join(dir, 'g.7z')]);
    assert.strictEqual(ex.incompleteFiles(sizes, out).length, 1, '-aos left the short file (the old bug)');
    assert.strictEqual(spawnSync(sevenZ, ['x', '-y', '-aoa', `-o${out}`, '-pARMGDDNGames', path.join(dir, 'g.7z')]).status, 0);
    assert.deepStrictEqual(ex.incompleteFiles(sizes, out), []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// Report #37 (Dec 17 2026): Half-Life - Alyx was stopped as "stalled" while 7-Zip was still writing Data.bin.
test('disk progress counts bytes of listed files on disk, capped at their listed size, and the newest change time', () => {
  const sizes = ex.listedFileSizes(SLT);
  const disk = { 'AGRepackInstaller.exe': { size: 13743719, mtimeMs: 100 }, 'Data.bin': { size: 900000000, mtimeMs: 250 } };
  const stat = (p) => { const k = path.relative('/out', p).split(path.sep).join('\\'); return disk[k] || null; };
  assert.deepStrictEqual(ex.diskProgress(sizes, '/out', stat), { bytes: 13743719 + 900000000, mtime: 250 });
  disk['Data.bin'].size = 950000000;
  assert.strictEqual(ex.diskProgress(sizes, '/out', stat).bytes, 13743719 + 950000000);
  assert.deepStrictEqual(ex.diskProgress([], '/out', stat), { bytes: 0, mtime: 0 });
});

test('a quiet unpack is given 15 minutes, not 5', () => {
  assert.strictEqual(ex.EXTRACT_STALL_MS, 15 * 60 * 1000);
});
