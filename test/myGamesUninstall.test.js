'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { matchUninstaller, parseUninstall, listGames, startUninstaller, uninstallGame } = require('../main/myGames');
const { EventEmitter } = require('events');

const E = (name, cmd, location = '') => ({ name, cmd, location });

test('Uninstall: Windows\' entry for the game is found by its name, the exact name before a longer one', () => {
  const list = [E('Bodycam Tools', '"C:\\T\\unins000.exe"'), E('Bodycam', '"C:\\Games\\Bodycam\\unins000.exe"'), E('Steam', 'C:\\Steam\\uninstall.exe')];
  assert.equal(matchUninstaller({ name: 'Bodycam v1.2 -ARMGDDN' }, list).name, 'Bodycam');
  assert.equal(matchUninstaller({ name: 'Into the Radius 2' }, [E('Into the Radius 2 version 4521', '"C:\\G\\unins000.exe"')]).name, 'Into the Radius 2 version 4521');
  assert.equal(matchUninstaller({ name: 'Virginia' }, list), null);
  assert.equal(matchUninstaller({ name: 'How to Fish' }, [E('How to Fish', 'not a program')]), null, 'an entry we could not start is no entry');
});

test('Uninstall: a differently named entry counts when the game\'s shortcut points into its install folder', () => {
  const g = { name: 'Half-Life Alyx', launchers: [{ target: 'C:\\G\\HLA\\game\\bin\\hlvr.exe' }] };
  const list = [E('HL:A Repack', '"C:\\G\\HLA\\unins000.exe"', 'C:\\G\\HLA')];
  if (process.platform === 'win32') assert.equal(matchUninstaller(g, list).name, 'HL:A Repack');
  else assert.equal(matchUninstaller({ name: 'x', launchers: [{ target: '/g/hla/bin/x.exe' }] }, [E('Other', '"/g/hla/unins.exe"', '/g/hla')]).name, 'Other');
});

test('Uninstall strings as Windows stores them', () => {
  assert.deepEqual(parseUninstall('"C:\\G\\unins000.exe" /SILENT'), { exe: 'C:\\G\\unins000.exe', args: '/SILENT' });
  assert.deepEqual(parseUninstall('C:\\Program Files\\X\\uninstall.exe'), { exe: 'C:\\Program Files\\X\\uninstall.exe', args: '' });
  assert.deepEqual(parseUninstall('MsiExec.exe /X{1234}'), { exe: 'MsiExec.exe', args: '/X{1234}' });
  assert.equal(parseUninstall('rundll32 something'), null);
});

test('Uninstall: the command never reaches the page', () => {
  const [g] = listGames([{ status: 'completed', name: 'Bodycam', itemKey: 'k', folder: '' }], {}, { installed: [E('Bodycam', '"C:\\G\\unins000.exe"')] });
  assert.equal(g.uninstallName, 'Bodycam');
  assert.equal(JSON.stringify(g).includes('unins000'), false);
});

const fakeSpawn = (behave, seen) => (file, args, opts) => {
  seen.push({ file, args, opts });
  const c = new EventEmitter(); c.unref = () => {};
  setImmediate(() => { if (behave === 'error') return c.emit('error', Object.assign(new Error('x'), { code: 'EACCES' })); c.emit('spawn'); if (behave !== 'stays') setImmediate(() => c.emit('exit', behave === 'ok-exit' ? 0 : 1)); });
  return c;
};

test('Uninstall starts the program from its own folder, window shown, and checks it really ran', async () => {
  const seen = [];
  assert.deepEqual(await startUninstaller({ exe: 'D:\\Games\\How to Fish\\uninstall.exe', args: '' }, { spawnFn: fakeSpawn('stays', seen), settleMs: 20 }), { ok: true, how: 'running' });
  assert.equal(seen[0].opts.windowsHide, false);
  assert.ok(String(seen[0].opts.cwd).endsWith('How to Fish'));
  assert.equal((await startUninstaller({ exe: 'C:/G/unins000.exe', args: '/x "a b"' }, { spawnFn: fakeSpawn('ok-exit', seen), settleMs: 20 })).ok, true);
  assert.deepEqual(seen[1].args, ['/x', 'a b']);
  assert.equal((await startUninstaller({ exe: 'C:/G/u.exe', args: '' }, { spawnFn: fakeSpawn('fail-exit', seen), settleMs: 20 })).ok, false);
  assert.deepEqual(await startUninstaller({ exe: 'C:/G/u.exe', args: '' }, { spawnFn: fakeSpawn('error', seen), openPath: async () => '', settleMs: 20 }), { ok: true, how: 'opened' });
});

test('The Uninstall button runs start to finish (7.3.2 broke here)', async () => {
  const [g] = listGames([{ status: 'completed', name: 'How to Fish', itemKey: 'k', folder: '' }], {},
    { installed: [{ name: 'How to Fish', cmd: '"D:\\Games\\How to Fish\\uninstall.exe"' }] });
  const started = [];
  const r = await uninstallGame(g, { start: async (u) => { started.push(u); return { ok: true, how: 'running' }; }, fileExists: () => true });
  assert.deepEqual(r, { ok: true });
  assert.equal(started[0].exe, 'D:\\Games\\How to Fish\\uninstall.exe');
  assert.equal((await uninstallGame(g, { start: async () => ({ ok: false, why: 'x' }), fileExists: () => true })).ok, false);
  assert.match((await uninstallGame(g, { fileExists: () => false })).error, /gone/);
  assert.match((await uninstallGame({ name: 'x' })).error, /not list/);
});
