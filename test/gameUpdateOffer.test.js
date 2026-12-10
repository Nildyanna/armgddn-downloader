const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

// Game update offers (Dec 10 2026, George): a bar offers the newer version of a downloaded game, with Later and Don't remind me again.
const app = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
const ipcSettings = fs.readFileSync(path.join(__dirname, '..', 'main', 'ipcSettings.js'), 'utf8');

test('the offer bar has the three choices and starts the normal download', () => {
  for (const s of ["tr('Download update')", "tr('Later')", "tr(\"Don't remind me again\")", 'startDownload({ name: u.latestFolder, isDir: true']) {
    assert.ok(app.includes(s), s);
  }
  assert.ok(app.includes('s.gameUpdateReminders === false'), 'the setting turns the offers off');
  assert.ok(app.includes("!muted[cleanTitle(u.name).toLowerCase()]"), 'muted games are skipped');
});

test('the settings the bar saves are allowed', () => {
  assert.ok(ipcSettings.includes("'gameUpdateReminders'"));
  assert.ok(ipcSettings.includes("'gameUpdateMuted'"));
});

test('the mute list keeps only titles and times', () => {
  let muteList;
  try { ({ muteList } = require('../main/settings')); } catch (e) { return; }   // needs Electron at load in some setups
  assert.deepStrictEqual(muteList(null), {});
  assert.deepStrictEqual(muteList(['x']), {});
  const out = muteList({ 'Cyberpunk 2077': 5, __proto__: 1, '  ': 2 });
  assert.deepStrictEqual(Object.keys(out), ['cyberpunk 2077']);
  assert.strictEqual(out['cyberpunk 2077'], 5);
});
