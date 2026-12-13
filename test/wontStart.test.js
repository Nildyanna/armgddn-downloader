'use strict';
// "It won't start" on a My Games card (Dec 6 2026): renderer/native/wontStart.mjs (which checks a game gets, the Ask Tulip question),
// main/myGames.js (missing programs, the exclusion folder) and where app.mjs draws it.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { missingPrograms, exclusionFolder, listGames } = require('../main/myGames');

const APP = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
const MAIN = fs.readFileSync(path.join(__dirname, '..', 'main', 'myGames.js'), 'utf8');
const keys = (list) => list.map((c) => c.key + (c.state ? ':' + c.state : ''));

test('the checks a game gets, in order', async () => {
  const { wontStartChecks } = await import('../renderer/native/wontStart.mjs');
  const base = { name: 'Hades II v1.0.2 -ARMGDDN', remotePath: 'PC/H/Hades II v1.0.2 -ARMGDDN', launchers: [{ path: 'x.lnk' }], missingExe: [] };
  assert.deepEqual(keys(wontStartChecks({ ...base, crashfix: 'C:\\G\\crashfix.bat' }, { platform: 'win32' })), ['crashfix', 'exe:ok', 'redists', 'ask']);
  assert.deepEqual(keys(wontStartChecks(base, { platform: 'win32' })), ['exe:ok', 'redists', 'ask'], 'no crashfix.bat: no crashfix step');
  // a missing program comes first: nothing else helps until it is back
  const gone = wontStartChecks({ ...base, crashfix: 'c.bat', missingExe: [{ label: 'Hades II', name: 'Hades2.exe' }, { label: 'Hades II VD', name: 'Hades2.exe' }] }, { platform: 'win32' });
  assert.deepEqual(keys(gone), ['exe:missing', 'crashfix', 'redists', 'ask']);
  assert.deepEqual(gone[0].names, ['Hades2.exe']);
  assert.deepEqual(keys(wontStartChecks({ ...base, launchers: [] }, { platform: 'win32' })), ['exe:unknown', 'redists', 'ask']);
  assert.deepEqual(keys(wontStartChecks({ ...base, launchers: [], gone: true }, { platform: 'win32' })), ['redists', 'ask']);
  // VR games no longer get a VR runtime step (2026-12-13)
  assert.deepEqual(keys(wontStartChecks({ ...base, remotePath: 'PCVR2/S/Some VR Game v3 -ARMGDDN' }, { platform: 'win32' })), ['exe:ok', 'redists', 'ask']);
  // Windows-only fixes are left out elsewhere
  assert.deepEqual(keys(wontStartChecks({ ...base, crashfix: 'c.bat', remotePath: 'PCVR/x/y' }, { platform: 'linux' })), ['exe:ok', 'ask']);
  assert.deepEqual(wontStartChecks(null), []);
});

test('the version comes from the folder name', async () => {
  const { gameVersion } = await import('../renderer/native/wontStart.mjs');
  assert.equal(gameVersion('Hades II v1.0.2 -ARMGDDN'), 'v1.0.2');
  assert.equal(gameVersion('Some Game v20251130 -ARMGDDN'), 'v20251130');
  assert.equal(gameVersion('No Version -ARMGDDN'), '');
  assert.equal(gameVersion('Half-Life Alyx Build 9184204'), 'Build 9184204');
  assert.equal(gameVersion(''), '');
});

test('Ask Tulip opens with the game, its version and what was tried', async () => {
  const { wontStartQuestion } = await import('../renderer/native/wontStart.mjs');
  const g = { name: 'Hades II v1.0.2 -ARMGDDN', title: 'Hades II' };
  assert.equal(wontStartQuestion(g, {}), 'Hades II (v1.0.2) won\'t start.');
  assert.equal(wontStartQuestion({ name: 'Game -ARMGDDN', title: 'Game' }, {}), 'Game won\'t start.');
  assert.equal(wontStartQuestion({ name: 'Half-Life Alyx Build 9184204', title: 'Half-Life Alyx Build 9184204' }, {}), 'Half-Life Alyx Build 9184204 won\'t start.', 'the version once');
  const q = wontStartQuestion(g, { exe: 'missing', exeNames: ['Hades2.exe'], excluded: true, quarantine: true, crashfix: true, setupCheck: true, vr: 'Meta Quest Link' });
  assert.equal(q, 'Hades II (v1.0.2) won\'t start. Already tried: the App found the game\'s program missing (Hades2.exe); I added the game\'s folder as an antivirus exclusion; '
    + 'I opened the antivirus quarantine; I ran crashfix.bat; I ran Check my setup; the VR runtime is Meta Quest Link.');
  assert.match(wontStartQuestion(g, { exe: 'ok', vr: 'none' }), /program in place; the App found no active VR runtime\.$/);
  assert.ok(q.length <= 1500, 'fits the Ask Tulip box');
  // the translate function is used for every piece
  const seen = [];
  wontStartQuestion(g, { crashfix: true }, (s, v) => { seen.push(s); return s.replace(/\{(\w+)\}/g, (m, k) => (v && k in v ? v[k] : m)); });
  assert.ok(seen.includes('I ran crashfix.bat') && seen.includes('Already tried: {list}.'));
});

test('support rules: never administrator, never re-download, never turn the antivirus off', async () => {
  const { WONT_START_TEXT, wontStartQuestion } = await import('../renderer/native/wontStart.mjs');
  const all = [...Object.values(WONT_START_TEXT), wontStartQuestion({ name: 'G v1' }, { exe: 'missing', exeNames: ['g.exe'], excluded: true, quarantine: true, crashfix: true, setupCheck: true, vr: 'x' })].join(' ');
  const bad = /re-?download|download (it )?again|as admin|administrator|turn off (your |the )?antivirus|disable (your |the )?antivirus|antivirus off|reinstall/i;
  assert.ok(!bad.test(all), all);
  // and the box's own lines in app.mjs
  const box = APP.slice(APP.indexOf('function WontStartBox('), APP.indexOf('// My Games (Nov 29 2026)'));
  assert.ok(box.length > 500);
  assert.ok(!bad.test(box.replace(/runSetupFixFlow/g, '')), 'WontStartBox wording');
});

test('missing programs: only real program paths the App found, each file once', () => {
  const have = new Set(['C:\\Games\\Ok\\ok.exe']);
  const fileExists = (p) => have.has(p);
  const raw = [
    { label: 'Hades II', target: 'C:\\Games\\Hades II\\Hades2.exe' },
    { label: 'Hades II VD', target: 'C:\\Games\\Hades II\\Hades2.exe' },
    { label: 'Ok', target: 'C:\\Games\\Ok\\ok.exe' },
    { label: 'Store', target: 'steam://rungameid/1' },
    { label: 'Unreadable', target: '' },
    { label: 'Manual', target: 'C:\\Games\\Hades II\\manual.pdf' },
  ];
  assert.deepEqual(missingPrograms(raw, '', fileExists), [{ label: 'Hades II', name: 'Hades2.exe', target: 'C:\\Games\\Hades II\\Hades2.exe' }]);
  assert.deepEqual(missingPrograms([], 'D:\\G\\x\\Game.exe', fileExists).map((m) => m.name), ['Game.exe'], 'the chosen program is gone');
  assert.deepEqual(missingPrograms([], 'C:\\Games\\Ok\\ok.exe', fileExists), []);
});

test('the exclusion folder is the game\'s folder, never a drive, Windows or a folder of folders', () => {
  const env = { USERPROFILE: 'C:\\Users\\me', ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)', ProgramData: 'C:\\ProgramData',
    APPDATA: 'C:\\Users\\me\\AppData\\Roaming', LOCALAPPDATA: 'C:\\Users\\me\\AppData\\Local', SystemRoot: 'C:\\Windows' };
  const isDir = () => true;
  // the install location holds the missing program: exclude the whole installed game
  assert.equal(exclusionFolder({ targets: ['C:\\Games\\Hades II\\bin\\x64\\Hades2.exe'], location: 'C:\\Games\\Hades II', folder: 'D:\\Downloads\\Hades II v1 -ARMGDDN' }, env, isDir), 'C:\\Games\\Hades II');
  // the App's game folder holds it
  assert.equal(exclusionFolder({ targets: ['D:\\DL\\Game\\Game.exe'], location: '', folder: 'D:\\DL\\Game' }, env, isDir), 'D:\\DL\\Game');
  // neither: the program's own folder
  assert.equal(exclusionFolder({ targets: ['E:\\Other\\Game\\Game.exe'], location: 'C:\\Games\\X', folder: '' }, env, isDir), 'E:\\Other\\Game');
  assert.equal(exclusionFolder({ targets: ['C:\\Program Files\\Game\\Game.exe'], location: 'C:\\Program Files\\Game' }, env, isDir), 'C:\\Program Files\\Game');
  // never these
  assert.equal(exclusionFolder({ targets: ['D:\\Game.exe'] }, env, isDir), '', 'a drive');
  assert.equal(exclusionFolder({ targets: ['C:\\Windows\\System32\\cmd.exe'] }, env, isDir), '', 'Windows');
  assert.equal(exclusionFolder({ targets: ['C:\\Program Files\\Game.exe'] }, env, isDir), '', 'Program Files itself');
  assert.equal(exclusionFolder({ targets: ['C:\\Users\\me\\Desktop\\Game.exe'] }, env, isDir), '', 'the Desktop');
  assert.equal(exclusionFolder({ targets: ['C:\\Users\\Game.exe'] }, env, isDir), '', 'C:\\Users holds the user folder');
  assert.equal(exclusionFolder({ targets: ['C:\\Users\\me\\Downloads\\Game\\Game.exe'], location: 'C:\\Users\\me\\Downloads' }, env, isDir), 'C:\\Users\\me\\Downloads\\Game', 'a too-wide install location falls back to the game\'s own folder');
  assert.equal(exclusionFolder({ targets: ['D:\\G\\Game.exe'] }, env, () => false), '', 'a folder that is not there');
  assert.equal(exclusionFolder({ targets: [] }, env, isDir), '');
});

test('My Games lists missing programs without their paths, and the main process keeps the paths', () => {
  const games = listGames([{ status: 'completed', name: 'Gone Game', itemKey: 'pc/g', folder: '' }], { 'pc/g': '/nowhere/GoneGame.exe' });
  assert.deepEqual(games[0].missingExe, [{ label: 'GoneGame.exe', name: 'GoneGame.exe' }]);
  assert.deepEqual(games[0].missingTargets, ['/nowhere/GoneGame.exe']);
  assert.ok(!JSON.stringify(games[0]).includes('/nowhere'), 'the path is not sent to the page');
});

test('the actions only take the game\'s key: the folder and files come from the App\'s own list', () => {
  for (const a of ['wont-start-check', 'exclude-game', 'protection-history']) assert.ok(MAIN.includes(`action === '${a}'`), a);
  const ex = MAIN.slice(MAIN.indexOf("action === 'exclude-game'"), MAIN.indexOf("action === 'protection-history'"));
  assert.match(ex, /exclusionFolder\(\{ targets: g\.missingTargets, location: g\.location, folder: g\.folder \}/);
  assert.ok(!/launcher|event/.test(ex), 'nothing from the page');
  // the card has the button, and Ask Tulip gets the filled-in question
  assert.match(APP, /It won\\'t start/);
  assert.match(APP, /<\$\{AskTulipBox\} key=\$\{'ask:' \+ askQ\} game=\$\{cleanTitle\(g\.name\)\} question=\$\{askQ\}/);
});

test('the VR runtime check is gone for good (George + DMP 2026-12-13: bad advice, an overreach)', () => {
  const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
  assert.ok(!fs.existsSync(path.join(root, 'main', 'vrRuntime.js')));
  for (const f of ['main.js', 'preload-native.js', 'renderer/native/app.mjs', 'renderer/native/qol.mjs']) {
    assert.doesNotMatch(fs.readFileSync(path.join(root, f), 'utf8'), /vrRuntime|vr-runtime|VrRuntime|Khronos\\\\OpenXR/, f);
  }
});
