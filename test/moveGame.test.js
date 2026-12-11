'use strict';
// Move a game to another drive (main/moveGame.js): the path rewriting, the plans for the registry and shortcuts, what stops a move, the
// copy and its check, and the whole run with every outside step faked, so the roll-back is proven on any PC.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const mv = require('../main/moveGame');

const OLD = 'D:\\Games\\Cyberpunk 2077';
const NEW = 'E:\\Games\\Cyberpunk 2077';
const P = [[OLD, NEW]];

test('rewritePath: the old folder on its own, in every form Inno Setup writes it', () => {
  assert.equal(mv.rewritePath('D:\\Games\\Cyberpunk 2077\\', P), 'E:\\Games\\Cyberpunk 2077\\');
  assert.equal(mv.rewritePath('D:\\Games\\Cyberpunk 2077', P), NEW);
  assert.equal(mv.rewritePath('"D:\\Games\\Cyberpunk 2077\\unins000.exe"', P), '"E:\\Games\\Cyberpunk 2077\\unins000.exe"');
  assert.equal(mv.rewritePath('"D:\\Games\\Cyberpunk 2077\\unins000.exe" /SILENT', P), '"E:\\Games\\Cyberpunk 2077\\unins000.exe" /SILENT');
  assert.equal(mv.rewritePath('D:\\Games\\Cyberpunk 2077\\bin\\x64\\Cyberpunk2077.exe,0', P), 'E:\\Games\\Cyberpunk 2077\\bin\\x64\\Cyberpunk2077.exe,0');
  assert.equal(mv.rewritePath('d:/games/CYBERPUNK 2077/bin/x.exe', P), 'E:\\Games\\Cyberpunk 2077/bin/x.exe', 'case and slashes do not matter');
  assert.equal(mv.rewritePath('--game "D:\\Games\\Cyberpunk 2077\\x.exe" -vr', P), '--game "E:\\Games\\Cyberpunk 2077\\x.exe" -vr', 'inside arguments too');
});

test('rewritePath: a folder that only starts with the same name is left alone', () => {
  assert.equal(mv.rewritePath('D:\\Games\\Cyberpunk 20777\\x.exe', P), 'D:\\Games\\Cyberpunk 20777\\x.exe');
  assert.equal(mv.rewritePath('C:\\Other\\D:\\Games\\Cyberpunk 2077', P), 'C:\\Other\\D:\\Games\\Cyberpunk 2077', 'only where a path starts');
  assert.equal(mv.rewritePath('', P), '');
  assert.equal(mv.rewritePath(null, P), '');
  assert.equal(mv.rewritePath('E:\\$1\\x', [['E:\\$1', 'F:\\$&']]), 'F:\\$&\\x', 'replacement text is taken as is');
});

test('regKeyOf: only an Inno Setup entry in an Uninstall key', () => {
  const k = 'Microsoft.PowerShell.Core\\Registry::HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Cyberpunk 2077_is1';
  assert.equal(mv.regKeyOf(k), 'HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Cyberpunk 2077_is1');
  assert.equal(mv.regNeedsAdmin(mv.regKeyOf(k)), true);
  const cu = 'Microsoft.PowerShell.Core\\Registry::HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Game_is1';
  assert.ok(mv.regKeyOf(cu));
  assert.equal(mv.regNeedsAdmin(mv.regKeyOf(cu)), false);
  assert.equal(mv.regKeyOf('Microsoft.PowerShell.Core\\Registry::HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\{GUID}'), '', 'an MSI entry is not moved');
  assert.equal(mv.regKeyOf('Registry::HKEY_LOCAL_MACHINE\\SOFTWARE\\Evil\\Uninstall\\x_is1'), '');
  assert.equal(mv.regKeyOf(''), '');
});

test('planRegistry: the five Inno Setup values that name the old folder, nothing else', () => {
  const values = {
    InstallLocation: 'D:\\Games\\Cyberpunk 2077\\', UninstallString: '"D:\\Games\\Cyberpunk 2077\\unins000.exe"',
    QuietUninstallString: '"D:\\Games\\Cyberpunk 2077\\unins000.exe" /SILENT', DisplayIcon: 'D:\\Games\\Cyberpunk 2077\\bin\\x64\\Cyberpunk2077.exe',
    'Inno Setup: App Path': 'D:\\Games\\Cyberpunk 2077', DisplayName: 'Cyberpunk 2077 D:\\Games\\Cyberpunk 2077',
  };
  const r = mv.planRegistry(values, P);
  assert.deepEqual(Object.keys(r).sort(), ['DisplayIcon', 'Inno Setup: App Path', 'InstallLocation', 'QuietUninstallString', 'UninstallString']);
  assert.equal(r.InstallLocation, 'E:\\Games\\Cyberpunk 2077\\');
  assert.equal(r.QuietUninstallString, '"E:\\Games\\Cyberpunk 2077\\unins000.exe" /SILENT');
  assert.deepEqual(mv.planRegistry({ InstallLocation: 'C:\\Else\\' }, P), {}, 'an entry for another folder changes nothing');
});

test('planShortcuts: shortcuts into the old folder, including a Virtual Desktop one that names the game in its arguments', () => {
  const list = [
    { path: 'C:\\Users\\Al\\Desktop\\Cyberpunk 2077.lnk', target: OLD + '\\bin\\x64\\Cyberpunk2077.exe', cwd: OLD + '\\bin\\x64', args: '', icon: OLD + '\\bin\\x64\\Cyberpunk2077.exe', iconIndex: 0 },
    { path: 'C:\\Users\\Al\\Desktop\\Cyberpunk VD.lnk', target: 'C:\\Program Files\\Virtual Desktop Streamer\\VirtualDesktop.Streamer.exe', cwd: '', args: '"' + OLD + '\\bin\\x64\\Cyberpunk2077.exe"', icon: '', iconIndex: 0 },
    { path: 'C:\\Users\\Al\\Desktop\\Other.lnk', target: 'D:\\Games\\Other\\o.exe', cwd: 'D:\\Games\\Other', args: '' },
    { path: 'C:\\Users\\Al\\Desktop\\notalink.url', target: OLD + '\\x.exe' },
  ];
  const r = mv.planShortcuts(list, P);
  assert.equal(r.length, 2);
  assert.deepEqual(r[0].set, { target: NEW + '\\bin\\x64\\Cyberpunk2077.exe', cwd: NEW + '\\bin\\x64', icon: NEW + '\\bin\\x64\\Cyberpunk2077.exe,0' });
  assert.deepEqual(r[1].set, { args: '"' + NEW + '\\bin\\x64\\Cyberpunk2077.exe"' });
});

test('administrator rights: HKLM, and shortcuts outside the member\'s own folders', () => {
  const env = { USERPROFILE: 'C:\\Users\\Al', APPDATA: 'C:\\Users\\Al\\AppData\\Roaming', OneDrive: 'C:\\Users\\Al\\OneDrive' };
  assert.equal(mv.shortcutNeedsAdmin('C:\\Users\\Al\\Desktop\\a.lnk', env), false);
  assert.equal(mv.shortcutNeedsAdmin('C:\\Users\\Al\\AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Programs\\a.lnk', env), false);
  assert.equal(mv.shortcutNeedsAdmin('C:\\Users\\Public\\Desktop\\a.lnk', env), true);
  assert.equal(mv.shortcutNeedsAdmin('C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\a.lnk', env), true);
});

test('movableFolder: a game folder yes; a drive, Windows, Program Files itself or the user folder never', () => {
  const env = { USERPROFILE: 'C:\\Users\\Al', ProgramFiles: 'C:\\Program Files', SystemRoot: 'C:\\Windows' };
  assert.equal(mv.movableFolder('D:\\Games\\Cyberpunk 2077', env), true);
  assert.equal(mv.movableFolder('C:\\Program Files\\Cyberpunk 2077', env), true);
  for (const bad of ['D:\\', 'C:\\Windows', 'C:\\Windows\\System32', 'C:\\Program Files', 'C:\\Users\\Al', 'C:\\Users', 'C:\\Users\\Al\\Desktop', 'relative\\x', ''])
    assert.equal(mv.movableFolder(bad, env), false, bad);
});

test('destFor: <picked>\\<game folder>, refused inside the game, at the same place, or over a full folder', () => {
  const empty = () => { throw new Error('ENOENT'); };
  assert.deepEqual(mv.destFor('E:\\Games', OLD, { listDir: empty }), { ok: true, dest: NEW, existed: false });
  assert.equal(mv.destFor('E:\\', OLD, { listDir: empty }).dest, 'E:\\Cyberpunk 2077');
  assert.equal(mv.destFor('E:\\Games', OLD, { listDir: () => [] }).ok, true, 'an empty folder of that name is fine');
  assert.match(mv.destFor(OLD + '\\bin', OLD, { listDir: empty }).error, /outside/);
  assert.match(mv.destFor(OLD, OLD, { listDir: empty }).error, /outside/);
  assert.match(mv.destFor('d:\\games', OLD, { listDir: empty }).error, /already in that folder/);
  const full = mv.destFor('E:\\Games', OLD, { listDir: () => ['x'] });
  assert.equal(full.ok, false);
  assert.deepEqual(full.vars, { folder: 'Cyberpunk 2077' });
  assert.equal(mv.destFor('E:\\Games', 'D:\\DL\\Cyberpunk 2077', { listDir: empty, taken: [NEW] }).ok, false, 'two folders of one name are not put in one place');
});

test('archiveOffer: download folders on the same drive, inside the member\'s download folder, not part of the game', () => {
  const roots = ['D:\\Downloads', 'D:\\Extracted'];
  const r = mv.archiveOffer(['D:\\Downloads\\Cyberpunk', 'E:\\Downloads\\Cyberpunk', 'D:\\Elsewhere\\Cyberpunk', OLD + '\\_dl', 'D:\\Extracted\\Cyberpunk'], OLD, roots);
  assert.deepEqual(r, ['D:\\Downloads\\Cyberpunk', 'D:\\Extracted\\Cyberpunk']);
  assert.deepEqual(mv.archiveOffer(['D:\\Downloads\\Cyberpunk'], 'D:\\Downloads\\Cyberpunk\\Game', roots), [], 'a game installed inside its download folder');
});

test('blocker: running, playing, downloading or unpacking, or a setup running stop the move; finished downloads do not', () => {
  const game = { key: 'pc/a', name: 'Cyberpunk 2077 v2.31', title: 'Cyberpunk 2077' };
  const folders = [OLD, 'D:\\Downloads\\Cyberpunk'];
  assert.equal(mv.blocker({ game, folders }), null);
  assert.match(mv.blocker({ game, folders, running: ['Cyberpunk2077'] }).error, /^Close \{name\}/);
  assert.equal(mv.blocker({ game, folders, running: ['Cyberpunk2077'] }).vars.name, 'Cyberpunk 2077');
  assert.match(mv.blocker({ game, folders, playing: 'Cyberpunk 2077 v2.31' }).error, /^Close/);
  assert.match(mv.blocker({ game, folders, downloads: [{ itemKey: 'pc/a', status: 'downloading' }] }).error, /downloading and unpacking/);
  assert.match(mv.blocker({ game, folders, downloads: [{ name: 'x', status: 'extracting', downloadDir: 'D:\\Downloads\\Cyberpunk' }] }).error, /downloading and unpacking/);
  assert.equal(mv.blocker({ game, folders, downloads: [{ itemKey: 'pc/a', status: 'completed' }, { itemKey: 'pc/z', status: 'downloading', downloadDir: 'E:\\x' }] }), null);
  assert.match(mv.blocker({ game, folders, installerRunning: true }).error, /setup or uninstaller/);
});

test('gameExeNames: the game\'s own programs, without crash handlers and uninstallers', () => {
  const tree = { files: ['bin\\x64\\Cyberpunk2077.exe', 'unins000.exe', 'Engine\\UnityCrashHandler64.exe', 'redist\\vc_redist.x64.exe', 'REDprelauncher.exe', 'bin/x64/cyberpunk2077.exe'].map((rel) => ({ rel, size: 1 })) };
  assert.deepEqual(mv.gameExeNames(tree), ['Cyberpunk2077', 'REDprelauncher']);
});

test('fixScript: quoted values, all-or-nothing, and a result file', () => {
  const s = mv.fixScript({ regKey: 'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\It\'s_is1', reg: { InstallLocation: "E:\\Bob's Games\\X\\" }, shortcuts: [{ path: 'C:\\a.lnk', set: { target: 'E:\\X\\x.exe' } }], resultFile: 'C:\\t\\r.json' });
  assert.match(s, /\$k = 'Registry::HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\It''s_is1'/);
  assert.match(s, /v = 'E:\\Bob''s Games\\X\\'/);
  assert.match(s, /@\{ p = 'C:\\a\.lnk'; target = 'E:\\X\\x\.exe' \}/);
  assert.match(s, /-LiteralPath \$k/);
  assert.ok(s.indexOf('$oldReg +=') < s.indexOf('Set-ItemProperty -LiteralPath $k -Name $r.n -Value $r.v'), 'old values are kept before anything changes');
  assert.match(s, /\} catch \{[\s\S]*\$oldReg[\s\S]*\$oldLnk/, 'and put back on any error');
  assert.match(s, /exit 0 \} else \{ exit 3 \}/);
});

test('elevatedCommand: one UAC prompt, its exit code passed on, No becomes 1223', () => {
  const c = mv.elevatedCommand('exit 0');
  assert.match(c, /Start-Process powershell -Verb RunAs -Wait -PassThru/);
  assert.match(c, /exit \$p\.ExitCode/);
  assert.match(c, /catch \{ exit 1223 \}/);
});

test('applyLinksWindows: done, declined, failed', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mvl-'));
  const job = { regKey: 'HKEY_CURRENT_USER\\x_is1', reg: { InstallLocation: 'E:\\X' }, shortcuts: [], admin: true };
  let seen = null;
  assert.deepEqual(await mv.applyLinksWindows(job, { tmpDir: tmp, run: async (s, o) => { seen = o; return { code: 0 }; } }), { ok: true });
  assert.equal(seen.admin, true);
  assert.deepEqual(await mv.applyLinksWindows(job, { tmpDir: tmp, run: async () => ({ code: 1223 }) }), { ok: false, cancelled: true });
  const failed = await mv.applyLinksWindows(job, { tmpDir: tmp, run: async (script) => {
    const file = /\$out = '([^']+)'/.exec(script)[1];
    fs.writeFileSync(file, '\uFEFF{"ok":false,"error":"Access denied"}');
    return { code: 3 };
  } });
  assert.deepEqual(failed, { ok: false, error: 'Access denied' });
  assert.deepEqual(fs.readdirSync(tmp), [], 'the result file is cleaned up');
});

test('rewriteRecord: the game\'s history entries and its chosen program, nothing of other games', () => {
  const history = [
    { status: 'completed', itemKey: 'pc/a', name: 'C', folder: 'D:\\Downloads\\Cyberpunk', setupBase: 'D:\\Downloads\\Cyberpunk', downloadDir: 'D:\\Downloads' },
    { status: 'completed', itemKey: 'pc/b', name: 'B', folder: 'D:\\Downloads\\Cyberpunk\\B' },
  ];
  const exeChoices = { 'pc/a': OLD + '\\bin\\x64\\Cyberpunk2077.exe', 'pc/b': OLD + '\\b.exe' };
  const n = mv.rewriteRecord({ history, exeChoices, key: 'pc/a' }, [[OLD, NEW], ['D:\\Downloads\\Cyberpunk', 'E:\\Games\\Cyberpunk']]);
  assert.equal(n, 3);
  assert.equal(history[0].folder, 'E:\\Games\\Cyberpunk');
  assert.equal(history[0].setupBase, 'E:\\Games\\Cyberpunk');
  assert.equal(history[0].downloadDir, 'D:\\Downloads');
  assert.equal(history[1].folder, 'D:\\Downloads\\Cyberpunk\\B', 'another game is not touched');
  assert.equal(exeChoices['pc/a'], NEW + '\\bin\\x64\\Cyberpunk2077.exe');
  assert.equal(exeChoices['pc/b'], OLD + '\\b.exe');
});

// A real folder tree in the temp folder.
function gameTree() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mvg-'));
  const src = path.join(root, 'old', 'Game');
  fs.mkdirSync(path.join(src, 'bin', 'x64'), { recursive: true });
  fs.mkdirSync(path.join(src, 'empty'), { recursive: true });
  fs.writeFileSync(path.join(src, 'bin', 'x64', 'game.exe'), Buffer.alloc(300000, 7));
  fs.writeFileSync(path.join(src, 'unins000.exe'), 'u');
  fs.writeFileSync(path.join(src, 'zero.txt'), '');
  return { root, src, dest: path.join(root, 'new', 'Game') };
}

test('listTree, copyTree, verifyCopy: a real copy with progress, empty folders kept, the check sees a changed file', async () => {
  const { src, dest } = gameTree();
  const tree = mv.listTree(src);
  assert.equal(tree.files.length, 3);
  assert.equal(tree.bytes, 300001);
  assert.ok(tree.dirs.includes('empty'));
  let seen = 0;
  await mv.copyTree(src, dest, tree, { onBytes: (n) => { seen += n; } });
  assert.equal(seen, 300001);
  assert.ok(fs.existsSync(path.join(dest, 'empty')));
  assert.deepEqual(mv.verifyCopy(tree, dest), { ok: true, count: 3, missing: [], wrongSize: [], extra: 0 });
  fs.writeFileSync(path.join(dest, 'unins000.exe'), 'uu');
  const bad = mv.verifyCopy(tree, dest);
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.wrongSize, ['unins000.exe']);
  fs.unlinkSync(path.join(dest, 'zero.txt'));
  assert.deepEqual(mv.verifyCopy(tree, dest).missing, ['zero.txt']);
  assert.ok(fs.existsSync(path.join(src, 'bin', 'x64', 'game.exe')), 'the original is never touched by the copy');
});

test('listTree counts links, which stop a move', { skip: process.platform === 'win32' }, () => {
  const { src } = gameTree();
  fs.symlinkSync(path.join(src, 'bin'), path.join(src, 'link'));
  assert.equal(mv.listTree(src).links, 1);
});

test('copyTree: stopping mid-way throws CANCELLED', async () => {
  const { src, dest } = gameTree();
  let calls = 0;
  await assert.rejects(mv.copyTree(src, dest, mv.listTree(src), { cancelled: () => ++calls > 1 }), (e) => e.code === 'CANCELLED');
});

// The whole run on real folders, with the Windows steps faked.
function deps(over = {}) {
  const calls = [];
  const d = {
    env: { USERPROFILE: '/home/al' }, log: () => {}, progress: (p) => calls.push('progress:' + p.phase),
    listTree: mv.listTree, copyTree: mv.copyTree, verifyCopy: mv.verifyCopy,
    rm: async (dir) => { calls.push('rm'); fs.rmSync(dir, { recursive: true, force: true }); },
    trash: async (dir) => { calls.push('trash'); fs.rmSync(dir, { recursive: true, force: true }); },
    readRegistry: async () => ({ InstallLocation: d._src + '\\', UninstallString: '"' + d._src + '\\unins000.exe"' }),
    readShortcuts: async () => [{ path: 'C:\\Users\\Al\\Desktop\\Game.lnk', target: d._src + '\\bin\\x64\\game.exe', cwd: d._src + '\\bin\\x64' }],
    applyLinks: async (job) => { calls.push('links'); d._job = job; return { ok: true }; },
    saveRecord: async () => { calls.push('record'); },
    ...over,
  };
  d.calls = calls;
  return d;
}

test('runMove: copy, check, registry + shortcuts in one step, the record, then the old folder to the Recycle Bin', async () => {
  const { src, dest } = gameTree();
  const d = deps();
  d._src = src;
  const r = await mv.runMove({ location: src, regKey: 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Game_is1', dests: [{ from: src, to: dest }] }, d);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.leftovers, []);
  assert.deepEqual(d.calls.filter((c) => !c.startsWith('progress')), ['links', 'record', 'trash']);
  assert.ok(d.calls.indexOf('progress:verify') < d.calls.indexOf('links'), 'checked before anything points at the copy');
  assert.equal(d._job.admin, true, 'HKLM needs administrator rights');
  assert.ok(d._job.reg.InstallLocation && d._job.reg.UninstallString);
  assert.equal(d._job.shortcuts.length, 1);
  assert.ok(fs.existsSync(path.join(dest, 'bin', 'x64', 'game.exe')));
  assert.equal(fs.existsSync(src), false);
});

test('runMove: the member says No to Windows: the copy is deleted, the old folder and record untouched', async () => {
  const { src, dest } = gameTree();
  const d = deps({ applyLinks: async () => ({ ok: false, cancelled: true }) });
  d._src = src;
  const r = await mv.runMove({ location: src, regKey: 'HKEY_LOCAL_MACHINE\\x_is1', dests: [{ from: src, to: dest }] }, d);
  assert.equal(r.ok, false);
  assert.match(r.error, /did not get your OK/);
  assert.deepEqual(r.vars, { folder: src });
  assert.equal(fs.existsSync(dest), false, 'the copy is gone');
  assert.ok(fs.existsSync(path.join(src, 'bin', 'x64', 'game.exe')), 'the game is still where it was');
  assert.ok(!d.calls.includes('record') && !d.calls.includes('trash'));
});

test('runMove: the registry step fails: rolled back the same way', async () => {
  const { src, dest } = gameTree();
  const d = deps({ applyLinks: async () => ({ ok: false, error: 'Access denied' }) });
  d._src = src;
  const r = await mv.runMove({ location: src, regKey: 'HKEY_CURRENT_USER\\x_is1', dests: [{ from: src, to: dest }] }, d);
  assert.match(r.error, /could not be updated/);
  assert.equal(fs.existsSync(dest), false);
  assert.ok(fs.existsSync(src));
});

test('runMove: a copy that does not match, or a copy error, deletes the copy before anything else changes', async () => {
  const a = gameTree();
  const d1 = deps({ verifyCopy: () => ({ ok: false, count: 2, missing: ['x'], wrongSize: [] }) });
  d1._src = a.src;
  const r1 = await mv.runMove({ location: a.src, regKey: 'HKEY_CURRENT_USER\\x_is1', dests: [{ from: a.src, to: a.dest }] }, d1);
  assert.match(r1.error, /did not match/);
  assert.equal(fs.existsSync(a.dest), false);
  assert.ok(!d1.calls.includes('links'));
  const b = gameTree();
  const d2 = deps({ copyTree: async (s, t) => { fs.mkdirSync(t, { recursive: true }); fs.writeFileSync(path.join(t, 'half'), 'x'); throw Object.assign(new Error('full'), { code: 'ENOSPC' }); } });
  d2._src = b.src;
  const r2 = await mv.runMove({ location: b.src, regKey: 'HKEY_CURRENT_USER\\x_is1', dests: [{ from: b.src, to: b.dest }] }, d2);
  assert.match(r2.error, /drive got full/);
  assert.equal(fs.existsSync(b.dest), false);
  assert.ok(fs.existsSync(b.src));
});

test('runMove: with the download folder too, a failure in its copy deletes both copies', async () => {
  const g = gameTree();
  const dl = path.join(g.root, 'old', 'Downloads', 'Game');
  fs.mkdirSync(dl, { recursive: true });
  fs.writeFileSync(path.join(dl, 'Game.7z.001'), 'a');
  const dlDest = path.join(g.root, 'new', 'Downloads-Game');
  let n = 0;
  const d = deps({ copyTree: async (s, t, tree, o) => { if (++n === 2) { fs.mkdirSync(t, { recursive: true }); throw new Error('boom'); } return mv.copyTree(s, t, tree, o); } });
  d._src = g.src;
  const r = await mv.runMove({ location: g.src, regKey: 'HKEY_CURRENT_USER\\x_is1', dests: [{ from: g.src, to: g.dest }, { from: dl, to: dlDest }] }, d);
  assert.match(r.error, /Copying failed/);
  assert.equal(fs.existsSync(g.dest), false);
  assert.equal(fs.existsSync(dlDest), false);
  assert.ok(fs.existsSync(path.join(dl, 'Game.7z.001')));
});

test('runMove: stopped by the member during the copy', async () => {
  const { src, dest } = gameTree();
  const d = deps({ cancelled: () => true });
  d._src = src;
  const r = await mv.runMove({ location: src, regKey: 'HKEY_CURRENT_USER\\x_is1', dests: [{ from: src, to: dest }] }, d);
  assert.equal(r.cancelled, true);
  assert.match(r.error, /Move stopped/);
  assert.equal(fs.existsSync(dest), false);
});

test('runMove: a registry entry that does not name the folder stops before any change', async () => {
  const { src, dest } = gameTree();
  const d = deps({ readRegistry: async () => ({ InstallLocation: 'Z:\\Somewhere\\Else\\' }) });
  d._src = src;
  const r = await mv.runMove({ location: src, regKey: 'HKEY_CURRENT_USER\\x_is1', dests: [{ from: src, to: dest }] }, d);
  assert.match(r.error, /does not point at this folder/);
  assert.ok(!d.calls.includes('links'));
  assert.equal(fs.existsSync(dest), false);
});

test('runMove: the old folder that will not go to the Recycle Bin is reported, the move still counts', async () => {
  const { src, dest } = gameTree();
  const d = deps({ trash: async () => { throw new Error('in use'); } });
  d._src = src;
  const r = await mv.runMove({ location: src, regKey: 'HKEY_CURRENT_USER\\x_is1', dests: [{ from: src, to: dest }] }, d);
  assert.equal(r.ok, true);
  assert.deepEqual(r.leftovers, [src]);
  assert.ok(fs.existsSync(src) && fs.existsSync(dest));
});

test('runMove: when the App\'s record cannot be saved the old folder is kept', async () => {
  const { src, dest } = gameTree();
  const d = deps({ saveRecord: async () => { throw new Error('disk'); } });
  d._src = src;
  const r = await mv.runMove({ location: src, regKey: 'HKEY_CURRENT_USER\\x_is1', dests: [{ from: src, to: dest }] }, d);
  assert.equal(r.ok, true);
  assert.deepEqual(r.leftovers, [src]);
  assert.ok(!d.calls.includes('trash'));
});

test('My Games: Move shows only for a game Inno Setup installed, and only on Windows in the page', () => {
  const { listGames } = require('../main/myGames');
  const hist = [{ status: 'completed', name: 'Cyberpunk 2077', itemKey: 'pc/a', folder: '' }, { status: 'completed', name: 'Bodycam', itemKey: 'pc/b', folder: '' }];
  const installed = [
    { name: 'Cyberpunk 2077', cmd: '"D:\\Games\\Cyberpunk 2077\\unins000.exe"', location: 'D:\\Games\\Cyberpunk 2077\\', reg: 'Microsoft.PowerShell.Core\\Registry::HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Cyberpunk 2077_is1' },
    { name: 'Bodycam', cmd: 'MsiExec.exe /X{1}', location: 'D:\\Games\\Bodycam', reg: 'Microsoft.PowerShell.Core\\Registry::HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\{1}' },
  ];
  const games = listGames(hist, {}, { installed });
  assert.equal(games[0].canMove, true);
  assert.equal(games[1].canMove, false);
  assert.ok(!Object.keys(games[0]).includes('regKey'), 'the registry key stays in the main process');
  const app = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  assert.match(app, /\$\{win && g\.canMove \? html`<button/, 'the button needs Windows');
  const pre = fs.readFileSync(path.join(__dirname, '..', 'preload-native.js'), 'utf8');
  const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'myGames.js'), 'utf8');
  for (const ch of ['my-games-move-prep', 'my-games-move', 'my-games-move-cancel']) {
    assert.ok(pre.includes(`call('${ch}')`), ch + ' in the preload');
    assert.ok(main.includes(`ipcMain.handle('${ch}'`), ch + ' registered');
  }
});
