'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { matchShortcuts, scanShortcuts, shortcutDirs, listGames } = require('../main/myGames');

const sc = (name, target, args = '', place = 'Desktop') => ({ path: `/desk/${name}.lnk`, name, target, args, place });

test('Play: the setup shortcuts for a game are found by name, the Virtual Desktop one first', () => {
  const game = { name: 'Into the Radius 2 v4521 -ARMGDDN', folder: '/dl/Into the Radius 2 v4521 -ARMGDDN' };
  const list = [
    sc('Into the Radius 2', 'C:/Games/ITR2/ITR2.exe'),
    sc('Into the Radius 2 VD', 'C:/Games/ITR2/ITR2-VDXR.bat'),
    sc('Uninstall Into the Radius 2', 'C:/Games/ITR2/unins000.exe'),
    sc('Into the Breach', 'C:/Games/ITB/breach.exe'),
    sc('Radius', 'C:/Games/Radius/r.exe'),
  ];
  const got = matchShortcuts(game, list);
  assert.deepEqual(got.map((l) => l.label), ['Into the Radius 2 VD', 'Into the Radius 2']);
  assert.equal(got[0].vd, true);
});

test('Play: a differently named shortcut into the same install folder counts, the same target twice shows once', () => {
  const game = { name: 'Half-Life Alyx', folder: '/dl/hla' };
  const got = matchShortcuts(game, [
    sc('Half-Life Alyx', 'C:/G/HLA/game/bin/win64/hlvr.exe'),
    sc('Play in Virtual Desktop', 'C:/G/HLA/game/bin/win64/vd.bat'),
    sc('Half-Life Alyx', 'C:/G/HLA/game/bin/win64/hlvr.exe', '', 'Start Menu'),
  ]);
  assert.deepEqual(got.map((l) => [l.label, l.vd]), [['Play in Virtual Desktop', true], ['Half-Life Alyx', false]]);
});

test('Play: a shortcut into the downloaded folder counts even with another name; short or empty names never match', () => {
  const game = { name: 'Some Game', folder: '/dl/Some Game' };
  assert.equal(matchShortcuts(game, [sc('SG launcher', '/dl/Some Game/bin/sg.exe')]).length, 1);
  assert.equal(matchShortcuts({ name: 'VR', folder: '' }, [sc('VR', '/x/vr.exe')]).length, 0);
});

test('Play: the chosen program is offered after the shortcuts', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-'));
  const exe = path.join(root, 'game.exe'); fs.writeFileSync(exe, 'x');
  const [g] = listGames([{ status: 'completed', name: 'Boneworks', itemKey: 'k', folder: root }], { k: exe },
    { shortcuts: [sc('BONEWORKS VD', 'C:/G/BW/BW_VD.bat')] });
  assert.deepEqual(g.launchers.map((l) => [l.label, l.place]), [['BONEWORKS VD', 'Desktop'], ['game.exe', 'chosen']]);
});

test('Shortcut scan: Desktop top level only, Start Menu two folders deep, unreadable links still listed', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mgd-'));
  const desk = path.join(root, 'Desktop'); const sm = path.join(root, 'SM');
  fs.mkdirSync(path.join(desk, 'sub'), { recursive: true }); fs.mkdirSync(path.join(sm, 'A', 'B', 'C'), { recursive: true });
  for (const f of [path.join(desk, 'One.lnk'), path.join(desk, 'sub', 'Deep.lnk'), path.join(sm, 'A', 'B', 'Two.lnk'), path.join(sm, 'A', 'B', 'C', 'Three.lnk'), path.join(desk, 'x.txt')]) fs.writeFileSync(f, '');
  const got = scanShortcuts([[desk, 'Desktop', 0], [sm, 'Start Menu', 2]], (p) => { if (p.includes('Two')) throw new Error('bad'); return { target: 'T:' + path.basename(p) }; });
  assert.deepEqual(got.map((s) => [s.name, s.place, s.target]), [['One', 'Desktop', 'T:One.lnk'], ['Two', 'Start Menu', '']]);
  assert.equal(shortcutDirs({ USERPROFILE: 'C:/U', PUBLIC: 'C:/P' }).length, 2);
});

test('Play never picks another game\'s shortcut found only by folder (Contraband Police / Geometry Dash, Nov 30 2026)', () => {
  const { matchShortcuts } = require('../main/myGames.js');
  const sc = [
    { path: '/u/Desktop/Geometry Dash.lnk', name: 'Geometry Dash', target: '/g/Contraband Police v1 -ARMGDDN/Geometry Dash/GeometryDash.exe', place: 'desktop' },
    { path: '/u/Desktop/Contraband Police.lnk', name: 'Contraband Police', target: '/g/Contraband Police v1 -ARMGDDN/Game/ContrabandPolice.exe', place: 'desktop' },
  ];
  const g = { name: 'Contraband Police v1 -ARMGDDN', folder: '/g/Contraband Police v1 -ARMGDDN' };
  const installed = [{ name: 'Geometry Dash', cmd: '"/g/Contraband Police v1 -ARMGDDN/Geometry Dash/unins000.exe"' }];
  const before = matchShortcuts(g, [sc[0]], installed);
  assert.deepEqual(before, [], 'only Geometry Dash installed: no Play for Contraband Police');
  const after = matchShortcuts(g, sc, installed).map((l) => l.label);
  assert.deepEqual(after, ['Contraband Police']);
  // its own shortcuts in its folder still count, whatever they are called, when they are not another installed program
  assert.equal(matchShortcuts(g, [{ path: '/u/Contraband Police VD.lnk', name: 'Contraband Police VD', target: sc[1].target }]).length, 1);
  // the member's own chosen exe folder still counts without a shared word
  assert.equal(matchShortcuts({ ...g, exe: '/g/Contraband Police v1 -ARMGDDN/Game/ContrabandPolice.exe' }, [{ path: '/u/CP.lnk', name: 'CP', target: sc[1].target }]).length, 1);
});
