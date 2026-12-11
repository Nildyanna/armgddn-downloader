'use strict';
// Install when ready (Dec 11 2026): main/autoInstallPlan.js rules, the card's words (format.mjs) and My Games seeing the App's own installs.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const plan = require('../main/autoInstallPlan');

const exe = (...parts) => Buffer.concat([Buffer.from('MZ'), Buffer.alloc(200), ...parts.map((p) => (Buffer.isBuffer(p) ? p : Buffer.from(p, 'latin1'))), Buffer.alloc(200)]);

test('Inno Setup is recognised from two of its signatures inside a Windows program', () => {
  assert.strictEqual(plan.looksLikeInno(exe('rDlPtS02\x87eVx', 'Inno Setup Setup Data (6.2.2)')), true);
  assert.strictEqual(plan.looksLikeInno(exe('rDlPtS02', Buffer.from('This installation was built with Inno Setup.', 'utf16le'))), true);
  assert.strictEqual(plan.looksLikeInno(exe('Inno Setup Setup Data (6.2.2)')), false, 'one signature is not enough');
  assert.strictEqual(plan.looksLikeInno(exe('Nullsoft Install System')), false, 'NSIS is not Inno');
  const notExe = exe('rDlPtS02', 'Inno Setup Setup Data (6)'); notExe[0] = 0x50;
  assert.strictEqual(plan.looksLikeInno(notExe), false, 'not a Windows program');
  assert.strictEqual(plan.looksLikeInno(null), false);
});

test('the chunked reader finds a signature split across two pieces', () => {
  const whole = exe('rDlPtS02', 'Inno Setup Setup Data (6.3.0)');
  const at = whole.indexOf('Inno Setup Setup') + 5;
  const sc = plan.innoScanner();
  sc.push(whole.subarray(0, 205));
  sc.push(whole.subarray(205, at));
  sc.push(whole.subarray(at));
  assert.strictEqual(sc.result(), true);
  const none = plan.innoScanner(); none.push(exe('hello')); assert.strictEqual(none.result(), false);
});

test('the game folder name: title only, safe for Windows', () => {
  assert.strictEqual(plan.installDirName('Some Game v19260982 -ARMGDDN'), 'Some Game');
  assert.strictEqual(plan.installDirName('Half: Life v1.2.3 -ARMGDDN'), 'Half - Life');
  assert.strictEqual(plan.installDirName('Bad<>|?*"Name. -ARMGDDN'), 'BadName');
  assert.strictEqual(plan.installDirName('CON'), 'CON Game');
  assert.strictEqual(plan.installDirName(''), 'Game');
  assert.ok(plan.installDirName('x'.repeat(300)).length <= 80);
});

test('the install folder must be a full local path outside Windows', () => {
  assert.strictEqual(plan.isUsableInstallFolder('D:\\Games'), true);
  assert.strictEqual(plan.isUsableInstallFolder('C:\\Windows\\System32'), false);
  assert.strictEqual(plan.isUsableInstallFolder('\\\\server\\share'), false);
  assert.strictEqual(plan.isUsableInstallFolder('Games'), false);
  assert.strictEqual(plan.isUsableInstallFolder(''), false);
});

test('an existing install is only an exact-title Inno Setup entry, and only one of them', () => {
  const entries = [
    { key: 'Portal 2_is1', name: 'Portal 2', location: 'E:\\Games\\Portal 2' },
    { key: '{ABC}_is1', name: 'Portal', location: 'E:\\Games\\Portal\\' },
    { key: 'SomeMsi', name: 'Other Game', location: 'C:\\Other' },
    { key: 'Other Game_is1', name: 'Other Game', location: '' },
  ];
  assert.deepStrictEqual(plan.existingInstall('Portal v123 -ARMGDDN', entries), { key: '{ABC}_is1', name: 'Portal', location: 'E:\\Games\\Portal' });
  assert.strictEqual(plan.existingInstall('Other Game v1 -ARMGDDN', entries), null, 'not Inno, or no location');
  assert.strictEqual(plan.existingInstall('Portal v1 -ARMGDDN', entries.concat([{ key: 'x_is1', name: 'Portal', location: 'F:\\Portal' }])), null, 'two installs: no guess');
  assert.strictEqual(plan.existingInstall('New Game v1 -ARMGDDN', entries), null);
});

test('where it installs: the existing install first, else <install folder>\\<game>', () => {
  assert.deepStrictEqual(plan.installTarget({ name: 'G v1 -ARMGDDN', installFolder: 'D:\\Games', existing: { location: 'E:\\Old\\G' } }), { ok: true, dir: 'E:\\Old\\G', update: true });
  assert.deepStrictEqual(plan.installTarget({ name: 'Big Game v1 -ARMGDDN', installFolder: 'D:\\Games\\' }), { ok: true, dir: 'D:\\Games\\Big Game', update: false });
  assert.deepStrictEqual(plan.installTarget({ name: 'G', installFolder: '' }), { ok: false, why: 'no-folder' });
  assert.deepStrictEqual(plan.installTarget({ name: 'G', installFolder: 'C:\\Windows' }), { ok: false, why: 'bad-folder' });
});

test('whether to install: the card, then "Download and install", then Settings', () => {
  assert.strictEqual(plan.wantsInstall({ perDownload: false, pending: true, setting: true }), false);
  assert.strictEqual(plan.wantsInstall({ perDownload: true, setting: false }), true);
  assert.strictEqual(plan.wantsInstall({ pending: true, setting: false }), true);
  assert.strictEqual(plan.wantsInstall({ setting: true }), true);
  assert.strictEqual(plan.wantsInstall({}), false);
  const ok = { want: true, platform: 'win32', setupRel: 'AGRepackInstaller.exe', didExtract: true, extractionError: '', didCheck: true, checkOk: true };
  assert.strictEqual(plan.shouldAutoInstall(ok), true);
  assert.strictEqual(plan.shouldAutoInstall({ ...ok, didCheck: false, checkOk: undefined }), true, 'no file check: 7-Zip already checked it');
  assert.strictEqual(plan.shouldAutoInstall({ ...ok, checkOk: false }), false, 'damaged files');
  assert.strictEqual(plan.shouldAutoInstall({ ...ok, platform: 'linux' }), false);
  assert.strictEqual(plan.shouldAutoInstall({ ...ok, platform: 'darwin' }), false);
  assert.strictEqual(plan.shouldAutoInstall({ ...ok, setupRel: '' }), false);
  assert.strictEqual(plan.shouldAutoInstall({ ...ok, extractionError: 'CRC' }), false);
  assert.strictEqual(plan.shouldAutoInstall({ ...ok, didExtract: false }), false);
  assert.strictEqual(plan.shouldAutoInstall({ ...ok, want: false }), false);
});

test('space needed: more for a new install than for an update', () => {
  assert.strictEqual(plan.spaceNeeded(1000, false), 1250);
  assert.strictEqual(plan.spaceNeeded(1000, true), 250);
  assert.strictEqual(plan.spaceNeeded('x', false), 0);
});

test('the installer gets exactly Inno Setup\'s silent switches and the folder', () => {
  assert.strictEqual(plan.innoArgs('D:\\Games\\Big Game\\', 'C:\\Users\\A B\\AppData\\x.log'),
    '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP- /DIR="D:\\Games\\Big Game" /LOG="C:\\Users\\A B\\AppData\\x.log"');
  assert.strictEqual(plan.innoArgs('D:\\G', ''), '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP- /DIR="D:\\G"');
  assert.throws(() => plan.innoArgs('D:\\G"x', ''));
  assert.throws(() => plan.innoArgs('relative', ''));
  const s = plan.installScript("D:\\It's\\AGRepackInstaller.exe", '/VERYSILENT /DIR="D:\\G"');
  assert.match(s, /-FilePath 'D:\\It''s\\AGRepackInstaller\.exe'/);
  assert.match(s, /-Verb RunAs -PassThru/);
  assert.match(s, /1223/);
});

test('the installer\'s answer: installed, declined, or why it failed', () => {
  assert.deepStrictEqual(plan.parseResult('RESULT:exit:0\r\n'), { state: 'installed', code: 0 });
  assert.deepStrictEqual(plan.parseResult('RESULT:declined'), { state: 'declined' });
  assert.deepStrictEqual(plan.parseResult('RESULT:exit:5'), { state: 'failed', code: 5, why: 'the setup was cancelled while installing' });
  assert.strictEqual(plan.parseResult('RESULT:exit:99').why, 'the setup ended with code 99');
  assert.match(plan.parseResult('RESULT:error:file not found').why, /could not start: file not found/);
  assert.strictEqual(plan.parseResult('').state, 'failed');
  assert.strictEqual(plan.staleState('installing'), 'interrupted');
  assert.strictEqual(plan.staleState('waiting-game'), 'interrupted');
  assert.strictEqual(plan.staleState('installed'), null);
});

test('the card: install words, Open setup hidden only while it waits or installs, the switch only on Windows game downloads', async () => {
  const f = await import('../renderer/native/format.mjs');
  const done = { status: 'completed', setupFound: true };
  assert.deepStrictEqual(f.downloadActions({ ...done, installState: 'installing' }, 'win32'), ['openFolder']);
  assert.deepStrictEqual(f.downloadActions({ ...done, installState: 'waiting' }, 'win32'), ['openFolder']);
  assert.deepStrictEqual(f.downloadActions({ ...done, installState: 'failed' }, 'win32'), ['openSetup', 'openFolder']);
  assert.deepStrictEqual(f.downloadActions({ ...done, installState: 'declined' }, 'win32'), ['openSetup', 'openFolder']);
  assert.strictEqual(f.installNote({ ...done, installState: 'installed' }, 'win32').text, 'Installed');
  assert.strictEqual(f.installNote({ ...done, installState: 'installed' }, 'linux'), '');
  assert.strictEqual(f.installNote({ ...done }, 'win32'), '');
  const ns = f.installNote({ ...done, installState: 'no-space', installDrive: 'D:', installNeed: 50 * 1024 ** 3, installFree: 1024 ** 3 }, 'win32');
  assert.strictEqual(ns.vars.drive, 'D:'); assert.ok(ns.vars.need && ns.vars.free);
  assert.strictEqual(f.setupNote({ ...done, setupOpened: true, installState: 'installed' }, 'win32'), '', 'the install note replaces "Setup opened"');
  for (const [k, v] of Object.entries(f.INSTALL_NOTES)) { assert.ok(v && !/companion/i.test(v), k); assert.ok(!/\b(ping|dm)\b|staff/i.test(v), k + ': never send members to staff'); }
  const running = { status: 'downloading', remotePath: 'PC1/Some Game v1 -ARMGDDN' };
  assert.strictEqual(f.installToggleShown(running, 'win32'), true);
  assert.strictEqual(f.installToggleShown(running, 'linux'), false);
  assert.strictEqual(f.installToggleShown(running, 'darwin'), false);
  assert.strictEqual(f.installToggleShown({ status: 'downloading', remotePath: 'Music/Some Album' }, 'win32'), false);
  assert.strictEqual(f.installToggleShown({ ...running, status: 'completed' }, 'win32'), false);
});

test('the install steps count an install the App did as installed', async () => {
  const { installGuide } = await import('../renderer/native/installGuide.mjs');
  const d = { id: '1', status: 'completed', remotePath: 'PC1/G v1 -ARMGDDN', didExtract: true, didCheck: true, checkOk: true, setupFound: true, installState: 'installed' };
  assert.deepStrictEqual(installGuide(d).steps.map((s) => s.state), ['done', 'done', 'done', 'done']);
});

test('My Games finds a game the App installed by its install folder', () => {
  const { matchUninstaller } = require('../main/myGames');
  const entries = [{ name: 'Totally Different Display Name', cmd: '"E:\\G\\unins000.exe"', location: 'E:\\G\\' }];
  assert.strictEqual(matchUninstaller({ name: 'My Game v1 -ARMGDDN', launchers: [] }, entries), null);
  assert.strictEqual(matchUninstaller({ name: 'My Game v1 -ARMGDDN', launchers: [], installedTo: 'E:\\G' }, entries).name, 'Totally Different Display Name');
});

test('wiring: the finish runs the install step, settings keep the new keys, the option is Windows only in the page', () => {
  const root = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
  assert.match(read('main/completion.js'), /autoInstall\.afterFinish\(download, ctx\.downloadHistory\[0\]\)/);
  assert.doesNotMatch(read('main/completion.js'), /maybeAutoOpenSetup\(/, 'the automatic Open setup now runs from autoInstall.afterFinish');
  assert.match(read('main/autoInstall.js'), /maybeAutoOpenSetup\(download, entry\)/);
  const ipc = read('main/ipcSettings.js');
  assert.match(ipc, /'installWhenReady'/); assert.match(ipc, /'installFolder'/);
  const app = read('renderer/native/app.mjs');
  assert.match(app, /api\.platform === 'win32' \? html`<\$\{AutoInstallRows\}/);
  assert.match(read('main/settings.js'), /installWhenReady = ctx\.settings\.installWhenReady === true/);
});
