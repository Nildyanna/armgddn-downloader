'use strict';
// Dec 29 2026: the new version is unpacked next to the App while it is open (updateStage.js), so the restart is short and no window opens.
const { test } = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const updateStage = require('../updateStage');
const root = path.join(__dirname, '..');
const EXE = 'ARMGDDN App.exe';
const Z = require('7zip-bin').path7za;
try { fs.chmodSync(Z, 0o755); } catch (e) { }

function asar(version, media) {
  const pj = Buffer.from(JSON.stringify({ version }));
  const sha = crypto.createHash('sha256').update(media).digest('hex');
  const json = Buffer.from(JSON.stringify({ files: { 'package.json': { size: pj.length, offset: '0' }, assets: { files: { 'help.mp4': { size: media.length, unpacked: true, integrity: { algorithm: 'SHA256', hash: sha } } } } } }));
  const pad = (4 - (json.length % 4)) % 4;
  const head = Buffer.alloc(16);
  head.writeUInt32LE(4, 0); head.writeUInt32LE(8 + json.length + pad, 4); head.writeUInt32LE(4 + json.length + pad, 8); head.writeUInt32LE(json.length, 12);
  return Buffer.concat([head, json, Buffer.alloc(pad), pj]);
}
function setup({ newVersion = '7.39.0', oldMedia = 'video', newMedia = 'video' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'upd-'));
  const appDir = path.join(dir, 'ARMGDDN App'), src = path.join(dir, 'src');
  for (const [d, v, m] of [[appDir, '7.38.6', oldMedia], [src, newVersion, newMedia]]) {
    fs.mkdirSync(path.join(d, 'resources', 'app.asar.unpacked', 'assets'), { recursive: true });
    fs.writeFileSync(path.join(d, EXE), 'exe ' + v);
    fs.writeFileSync(path.join(d, 'resources', 'app.asar'), asar(v, Buffer.from(m)));
  }
  fs.writeFileSync(path.join(appDir, 'Uninstall ' + EXE), 'u');
  fs.writeFileSync(path.join(appDir, 'resources', 'app.asar.unpacked', 'assets', 'help.mp4'), oldMedia);
  // like the real installer: a program, the .7z, then more data (the video is in that part, not in the .7z)
  const z = path.join(dir, 'a.7z');
  assert.strictEqual(spawnSync(Z, ['a', z, '.'], { cwd: src }).status, 0);
  const installer = path.join(dir, 'setup.exe');
  fs.writeFileSync(installer, Buffer.concat([Buffer.alloc(4096, 'x'), fs.readFileSync(z), Buffer.alloc(5000, 'y')]));
  return { dir, appDir, installer };
}
const run = (s, o = {}) => updateStage.stage({ installer: s.installer, appDir: s.appDir, exeName: EXE, version: '7.39.0', sevenZip: Z, platform: 'win32', ...o });

test('the new version is unpacked from the installer and the video already there is used', async (t) => {
  const s = setup(); t.after(() => fs.rmSync(s.dir, { recursive: true, force: true }));
  const r = await run(s);
  assert.deepStrictEqual(r, { ok: true, dir: path.join(s.appDir, 'update-new'), oldDir: path.join(s.appDir, 'update-old') });
  assert.strictEqual(fs.readFileSync(path.join(r.dir, EXE), 'utf8'), 'exe 7.39.0');
  assert.strictEqual(fs.readFileSync(path.join(r.dir, 'resources', 'app.asar.unpacked', 'assets', 'help.mp4'), 'utf8'), 'video');
  assert.strictEqual(fs.readFileSync(path.join(s.appDir, EXE), 'utf8'), 'exe 7.38.6', 'the running version is untouched');
});

for (const [what, opts, over, reason] of [
  ['a changed video', { newMedia: 'other' }, {}, /not in the update: assets\/help\.mp4/],
  ['another version than announced', { newVersion: '7.39.1' }, {}, /holds version 7\.39\.1/],
  ['a broken 7-Zip', {}, { sevenZip: '/nope/7za' }, /ENOENT/],
  ['not Windows', {}, { platform: 'linux' }, /not Windows/],
]) test(`${what}: the installer is used and nothing is left behind`, async (t) => {
  const s = setup(opts); t.after(() => fs.rmSync(s.dir, { recursive: true, force: true }));
  const r = await run(s, over);
  assert.strictEqual(r.ok, false); assert.match(r.reason, reason);
  assert.ok(!fs.existsSync(path.join(s.appDir, 'update-new')));
});

test('the old install folder name goes to the installer, which renames it', () => {
  assert.match(updateStage.canSwap({ platform: 'win32', appDir: path.join('x', 'ARMGDDN Companion'), exeName: EXE }), /old name/);
});

test('what the small update card shows', async () => {
  const { updateCardState } = await import(path.join(root, 'renderer', 'native', 'format.mjs'));
  let s = updateCardState(null, { channel: 'update-progress', version: '7.39.0', payload: { percent: 40, status: 'Downloading update...', speed: '9 MB/s' } });
  assert.deepStrictEqual([s.version, s.pct, s.text, s.speed], ['7.39.0', 40, 'Downloading update...', '9 MB/s']);
  s = updateCardState(s, { channel: 'update-status', payload: 'Verifying update...' });
  assert.deepStrictEqual([s.version, s.pct, s.speed], ['7.39.0', null, '']);
  s = updateCardState(s, { channel: 'update-restart', payload: { slow: false } });
  assert.deepStrictEqual([s.restart, s.slow], [true, false]);
  s = updateCardState(s, { channel: 'update-status', payload: 'The update is ready. The App restarts when your downloads are done.' });
  assert.strictEqual(s.restart, false, 'a download started in the last seconds: it waits again');
});

test('the message, in every language, shown in the App before it closes', () => {
  const app = fs.readFileSync(path.join(root, 'renderer', 'native', 'app.mjs'), 'utf8');
  assert.ok(app.includes('The ARMGDDN App will now restart') && app.includes('<${UpdateCard} />'));
  assert.ok(/import \{[^}]*\bupdateCardState\b[^}]*\} from '\.\/format\.mjs'/.test(app), 'the card asks for the function it uses');
  for (const l of ['de', 'es', 'fr', 'pt-BR', 'ru']) assert.ok(JSON.parse(fs.readFileSync(path.join(root, 'renderer', 'native', 'i18n', l + '.json'), 'utf8'))['The ARMGDDN App will now restart'], l);
  const ipc = fs.readFileSync(path.join(root, 'main', 'ipcApp.js'), 'utf8');
  assert.ok(ipc.indexOf('await readyToRestart(!staged.ok)') < ipc.indexOf('updateRunner.launchRunner('));
  assert.ok(ipc.includes('clearTimeout(verifyTimeout);   // checked'), 'the 20 s check limit does not run on while unpacking');
});
