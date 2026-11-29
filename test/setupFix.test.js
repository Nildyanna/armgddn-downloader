'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fix = require('../main/setupFix');
const { evaluateSetup } = require('../setupCheck');

test('the elevated command is encoded, so odd folder names need no escaping', () => {
  const dir = "D:\\Games 'n Stuff\\$weird";
  const args = fix.elevatedArgs(fix.excludeScript(dir));
  const joined = args.join(' ');
  assert.ok(joined.includes('-Verb RunAs'));
  assert.ok(!joined.includes('Games'), 'the folder only travels inside the base64 command');
  const b64 = joined.match(/'-EncodedCommand','([A-Za-z0-9+/=]+)'/)[1];
  assert.equal(Buffer.from(b64, 'base64').toString('utf16le'), "Add-MpPreference -ExclusionPath 'D:\\Games ''n Stuff\\$weird'");
});

test('the redist fix runs the /redists command in a window that stays open', () => {
  const args = fix.elevatedArgs(fix.REDIST_COMMAND, { wait: false, keepOpen: true }).join(' ');
  assert.ok(args.includes("'-NoExit'") && !args.includes('-Wait'));
});

test('unknown fixes and non-Windows systems are refused', async () => {
  assert.equal((await fix.runFix('format-c', { platform: 'win32' })).ok, false);
  assert.equal((await fix.runFix('exclude', { platform: 'linux' })).ok, false);
  assert.match((await fix.runFix('exclude', { platform: 'win32', downloadPath: 'relative\\x' })).error, /download folder/);
});

test('Check my setup offers a fix only where one exists', () => {
  const base = { platform: 'win32', downloadPath: 'D:\\Games', tempDir: 'C:\\Temp', freeDownload: 1e12, freeTemp: 1e12, avProducts: ['Windows Defender'] };
  const by = (facts) => Object.fromEntries(evaluateSetup({ ...base, ...facts }).map((f) => [f.id, f]));
  let f = by({ defenderExclusions: [], vcRuntime: false, d3dx: true, freeTemp: 1e9 });
  assert.equal(f.antivirus.fix, 'exclude');
  assert.equal(f.redists.fix, 'redists');
  assert.equal(f['temp-space'].fix, 'storage');
  f = by({ defenderExclusions: ['D:\\Games'], vcRuntime: true, d3dx: true });
  assert.equal(f.antivirus.fix, undefined);
  assert.equal(f.redists.fix, undefined);
  f = by({ avProducts: ['Norton'], defenderExclusions: [] });
  assert.equal(f.antivirus.fix, undefined, 'another antivirus cannot be changed for them');
});
