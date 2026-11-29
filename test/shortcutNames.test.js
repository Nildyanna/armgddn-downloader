const test = require('node:test'); const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const s = require('../shortcutNames');

test('the shortcut is always named ARMGDDN App, in either window', () => {
  assert.deepEqual(s.planShortcutRenames(['ARMGDDN Companion.lnk', 'Notes.lnk'], true), [{ from: 'ARMGDDN Companion.lnk', to: 'ARMGDDN App.lnk' }]);
  assert.deepEqual(s.planShortcutRenames(['ARMGDDN App.lnk'], false), [], 'the classic window no longer renames it back');
  assert.deepEqual(s.planShortcutRenames(['ARMGDDN Companion.lnk'], false), [{ from: 'ARMGDDN Companion.lnk', to: 'ARMGDDN App.lnk' }]);
  assert.deepEqual(s.planShortcutRenames(['ARMGDDN App.lnk'], true), [], 'already right');
  assert.deepEqual(s.planShortcutRenames(['ARMGDDN Browser.lnk'], true), [{ from: 'ARMGDDN Browser.lnk', to: 'ARMGDDN App.lnk' }], 'the name used until 6.7.0 moves to the new one');
  assert.deepEqual(s.planShortcutRenames(['ARMGDDN Browser.lnk'], false), [{ from: 'ARMGDDN Browser.lnk', to: 'ARMGDDN App.lnk' }]);
  assert.deepEqual(s.planShortcutRenames(['Notes.lnk'], true), [], 'no shortcut of ours');
  assert.deepEqual(s.planShortcutRenames(['ARMGDDN Companion.lnk', 'ARMGDDN App.lnk'], true), [], 'never overwrites or deletes a second one');
});

test('renaming happens on disk only for shortcuts that open this app, in every folder', () => {
  const a = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-a-')), b = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-b-')), c = path.join(a, 'missing');
  fs.writeFileSync(path.join(a, 'ARMGDDN Companion.lnk'), 'x'); fs.writeFileSync(path.join(b, 'ARMGDDN Companion.lnk'), 'y');
  const logs = [];
  const r = s.syncShortcutNames({ dirs: [a, b, c], native: true, fs, opensThisApp: (f) => f.startsWith(a), log: (m) => logs.push(m) });
  assert.equal(r.length, 1); assert.ok(fs.existsSync(path.join(a, 'ARMGDDN App.lnk')) && !fs.existsSync(path.join(a, 'ARMGDDN Companion.lnk')));
  assert.ok(fs.existsSync(path.join(b, 'ARMGDDN Companion.lnk')), 'another program\'s shortcut with that name is left alone');
  s.syncShortcutNames({ dirs: [a], native: false, fs });
  assert.ok(fs.existsSync(path.join(a, 'ARMGDDN App.lnk')) && !fs.existsSync(path.join(a, 'ARMGDDN Companion.lnk')), 'and it stays ARMGDDN App');
  assert.ok(logs.length === 1);
});

test('after an update the app relaunches through whichever Start Menu shortcut exists', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-c-'));
  assert.equal(path.basename(s.startMenuShortcutPath(d, fs)), 'ARMGDDN App.lnk');
  fs.writeFileSync(path.join(d, 'ARMGDDN Browser.lnk'), 'x');
  assert.equal(path.basename(s.startMenuShortcutPath(d, fs)), 'ARMGDDN Browser.lnk', 'an old-name shortcut still works for the relaunch');
  fs.writeFileSync(path.join(d, 'ARMGDDN App.lnk'), 'x');
  assert.equal(path.basename(s.startMenuShortcutPath(d, fs)), 'ARMGDDN App.lnk');
});

test('main.js syncs the names only for the installed Windows app and the build ships the module', () => {
  const m = require('./mainSource')();
  assert.ok(m.includes("process.platform === 'win32' && app.isPackaged") && m.includes('shortcutNames.syncShortcutNames') && m.includes('shortcutNames.startMenuShortcutPath'));
  assert.ok(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')).build.files.includes('shortcutNames.js'));
});

// Nov 24 2026: a blank shortcut icon after an update was cured by writing the shortcut again with the program's icon and redrawing icons.
test('refreshShortcutIcons rewrites only this app\'s shortcuts with the program\'s icon, then asks Windows to redraw once', () => {
  const { refreshShortcutIcons } = require('../shortcutNames');
  const exe = 'C:\\Users\\x\\AppData\\Local\\Programs\\ARMGDDN Companion\\ARMGDDN Companion.exe';
  const files = { 'D:\\Desk': ['ARMGDDN App.lnk', 'UNO.lnk', 'ARMGDDN Companion.lnk'] };
  const removed = [], written = [], runs = [];
  const fs = { readdirSync: (d) => files[d] || [], unlinkSync: (f) => removed.push(f) };
  const links = { 'ARMGDDN App.lnk': { target: exe, args: '' }, 'ARMGDDN Companion.lnk': { target: 'C:\\other\\old.exe' } };
  const shell = {
    readShortcutLink: (f) => links[require('path').basename(f)] || { target: 'x' },
    writeShortcutLink: (f, op, o) => { written.push([require('path').basename(f), op, o.icon, o.iconIndex, o.target]); return true; },
  };
  const done = refreshShortcutIcons({ dirs: ['D:\\Desk'], fs, shell, execPath: exe, run: (f, a) => runs.push([f, a]) });
  assert.strictEqual(done.length, 1);
  assert.deepStrictEqual(written, [['ARMGDDN App.lnk', 'create', exe, 0, exe]]);
  assert.strictEqual(removed.length, 1);
  assert.strictEqual(runs.length, 1);
  assert.ok(/ie4uinit\.exe$/i.test(runs[0][0]) && runs[0][1][0] === '-show');
});

test('refreshShortcutIcons does nothing (and does not touch Windows) when no shortcut opens this app', () => {
  const { refreshShortcutIcons } = require('../shortcutNames');
  const runs = [];
  const done = refreshShortcutIcons({ dirs: ['D:\\Desk'], fs: { readdirSync: () => ['UNO.lnk'] }, shell: { readShortcutLink: () => ({ target: 'x' }) }, execPath: 'y', run: () => runs.push(1) });
  assert.deepStrictEqual([done.length, runs.length], [0, 0]);
});

test('main.js refreshes the shortcut icons on the first start after an update or after a rename', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'main.js'), 'utf8');
  assert.ok(src.includes('if (settings.lastSeenVersion) refreshShortcutIconsAfterUpdate = true;'));
  assert.ok(src.includes('if (refreshShortcutIconsAfterUpdate || renamed.some((r) => r.ok) || repointed.length) {'));
});


test('the Windows installer, its file, the installed-apps entry and the install folder are named ARMGDDN App', () => {
  const b = require('../package.json').build;
  assert.equal(b.nsis.artifactName, 'ARMGDDN-App-Setup-${version}.${ext}');
  assert.equal(b.nsis.shortcutName, 'ARMGDDN App');
  assert.equal(b.nsis.uninstallDisplayName, 'ARMGDDN App');
  assert.equal(b.productName, 'ARMGDDN App', '7.0.0: the install folder and exe are named ARMGDDN App');
  assert.equal(b.appId, 'com.armgddn.downloader');
});


test('7.0.0: an update over a folder named "ARMGDDN Companion" installs into "ARMGDDN App" beside it', () => {
  const nsh = fs.readFileSync(path.join(__dirname, '..', 'build', 'installer.nsh'), 'utf8');
  assert.ok(nsh.includes('!macro customInit') && nsh.includes('${If} $R8 == "ARMGDDN Companion"') && nsh.includes('StrCpy $INSTDIR "$R9\\ARMGDDN App"'));
  assert.ok(!('include' in require('../package.json').build.nsis), 'electron-builder finds build/installer.nsh by itself');
});

test('7.0.0 Mac: the new app is not installed over the old bundle, and the old ARMGDDN Companion.app is removed after', () => {
  const b = require('../package.json').build;
  assert.equal(b.pkg.isRelocatable, false, 'relocation would put the new app inside "ARMGDDN Companion.app"');
  const f = path.join(__dirname, '..', 'build', 'pkg-scripts', 'postinstall');
  const sh = fs.readFileSync(f, 'utf8');
  assert.ok(sh.startsWith('#!/bin/bash') && sh.includes('rm -rf "$dir/ARMGDDN Companion.app"') && sh.includes('[ -d "$dir/ARMGDDN App.app" ]'));
  if (process.platform !== 'win32') assert.ok(fs.statSync(f).mode & 0o111, 'pkgbuild needs the script executable');
});

test('members\' data never moves: the profile folder is pinned to armgddn-downloader', () => {
  const main = require('./mainSource')();
  assert.ok(main.includes("const PROFILE_FOLDER_NAME = 'armgddn-downloader';"));
  assert.ok(main.includes("else { try { app.setPath('userData', path.join(app.getPath('appData'), PROFILE_FOLDER_NAME)); } catch (e) { } }"));
  const first = main.indexOf("app.getPath('userData')"), pin = main.indexOf('PROFILE_FOLDER_NAME));');
  assert.ok(pin > 0 && pin < first, 'pinned before anything reads the profile folder');
  assert.equal(require('../package.json').name, 'armgddn-downloader');
});

test('7.0.0: shortcuts and taskbar pins aimed at the removed ARMGDDN Companion.exe are pointed at the new exe', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-r-'));
  for (const n of ['ARMGDDN Companion.lnk', 'Mine.lnk', 'Other.lnk', 'Alive.lnk', 'notes.txt']) fs.writeFileSync(path.join(d, n), 'x');
  const oldExe = 'C:\\Users\\x\\AppData\\Local\\Programs\\ARMGDDN Companion\\ARMGDDN Companion.exe';
  const alive = path.join(d, 'ARMGDDN Companion.exe'); fs.writeFileSync(alive, 'x');
  const links = { 'ARMGDDN Companion.lnk': { target: oldExe, args: '' }, 'Mine.lnk': { target: oldExe, args: '--x' }, 'Other.lnk': { target: 'C:\\x\\other.exe' }, 'Alive.lnk': { target: alive } };
  const written = {};
  const shell = { readShortcutLink: (f) => ({ ...links[path.basename(f)] }), writeShortcutLink: (f, op, l) => { written[path.basename(f)] = { op, l }; return true; } };
  const newExe = 'C:\\Users\\x\\AppData\\Local\\Programs\\ARMGDDN App\\ARMGDDN App.exe';
  const r = s.repointMovedShortcuts({ dirs: [d, path.join(d, 'missing')], fs, shell, execPath: newExe });
  assert.deepEqual(Object.keys(written).sort(), ['ARMGDDN Companion.lnk', 'Mine.lnk']);
  assert.equal(written['Mine.lnk'].l.target, newExe); assert.equal(written['Mine.lnk'].l.args, '--x', 'the member\'s own arguments stay');
  assert.equal(r.length, 2);
  assert.deepEqual(s.repointMovedShortcuts({ dirs: [d], fs, shell, execPath: oldExe }), [], 'the old install itself changes nothing');
});
