'use strict';
// Staff VR Mods toggle on the game page (Dec 13 2026, DMP couldn't find the site button: staff use the App).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('the game page has a staff-only VR Mods toggle for PC/PCVR games', () => {
  const app = read('renderer/native/app.mjs');
  assert.match(app, /function StaffVrMod\(/);
  assert.match(app, /if \(!actions \|\| !actions\.staff \|\| !\['PC Games', 'PCVR Games'\]\.includes\(remote\)\) return '';/);
  assert.equal((app.match(/<\$\{StaffVrMod\}/g) || []).length, 2, 'both the Harbor page and the classic details window');
  assert.match(app, /friendsOn, staff: staffOk \}\}/);
});

test('the bridge posts to the site list and refreshes listings', () => {
  assert.match(read('preload-native.js'), /vrMod: call\('native:vrMod'\)/);
  assert.match(read('native/bridge.js'), /ipcMain\.handle\('native:vrMod'[\s\S]*?api\.post\('\/api\/vr-mods'[\s\S]*?invalidate: \['\/api\/browse'\]/);
});

test('no release date never shows as Dec 31, 1969 (System Shock VR, DMP 2026-12-13)', async () => {
  const { shortDate } = await import('../renderer/native/format.mjs');
  for (const v of [null, undefined, '', 0, '0', '1970-01-01T00:00:00Z']) assert.equal(shortDate(v), '', String(v));
  assert.notEqual(shortDate('2024-05-30'), '');
  assert.match(read('renderer/native/app.mjs'), /d\.getFullYear\(\) < 1980 \? '' : d\.toLocaleDateString/);
});
