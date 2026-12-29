const { test } = require('node:test');
const assert = require('node:assert');
const { buildRunner, launchRunner, installIsRunning, progressPayload } = require('../updateRunner');

const base = { pid: 123, filePath: "C:\\t\\Set'up.exe", appExe: 'C:\\App\\a.exe', wrapperLogPath: 'C:\\l.log', resultPath: 'C:\\r.json', silentArg: '/S --updated', shouldRelaunch: true, shortcut: '' };
const swap = { appDir: "C:\\Us'er\\App", stageDir: "C:\\Us'er\\App\\update-new", oldDir: "C:\\Us'er\\App\\update-old", version: '7.39.0' };

// George, Dec 29 2026: "updates inside the app without opening a separate window".
test('the script that finishes an update never shows a window', () => {
  for (const r of [buildRunner(base), buildRunner({ ...base, swap })]) {
    assert.doesNotMatch(r, /System\.Windows\.Forms|ShowDialog|MessageBox|Add-Type/);
    assert.match(r, /Start-Process -FilePath \$installer -ArgumentList \$silentArg -WindowStyle Hidden -PassThru/);
  }
});

test('the script waits for the app, swaps the unpacked files in, and falls back to the silent installer', () => {
  const r = buildRunner({ ...base, swap });
  assert.match(r, /\$pid_to_wait = 123/);
  assert.match(r, /Set''up\.exe/);
  assert.match(r, /\$stageDir = 'C:\\Us''er\\App\\update-new'/);
  assert.match(r, /\$version = '7\.39\.0'/);
  assert.ok(r.indexOf('while (Get-Process -Id $pid_to_wait') < r.indexOf('$swapped = Swap-Files'));
  assert.ok(r.indexOf('$swapped = Swap-Files') < r.indexOf('Start-Process -FilePath $installer'));
  assert.match(r, /\$shouldRelaunch = \$true/);
  assert.match(buildRunner({ ...base, swap: { ...swap, version: "1'; calc" } }), /\$version = ''/);
  assert.match(buildRunner(base), /\$stageDir = ''/);
});

test('the script starts without a console window, from the real System32 PowerShell, and a path with spaces stays whole', () => {
  let got = null;
  launchRunner('C:\\Users\\A & B\\r.ps1', (cmd, args, o) => { got = { cmd, args, o }; return { unref() { } }; }, { SystemRoot: 'C:\\Windows', COMSPEC: 'C:\\Windows\\System32\\cmd.exe' });
  assert.deepStrictEqual(got.args.slice(0, 3), ['/d', '/s', '/c']);
  assert.match(got.args[3], /^"start "" \/b "C:\\Windows\\System32\\WindowsPowerShell\\v1\.0\\powershell\.exe" .*-File "C:\\Users\\A & B\\r\.ps1""$/);
  assert.strictEqual(got.o.windowsHide, true);
  assert.ok(!got.o.detached);
});

test('an install that started a minute ago blocks a second one; an old or finished marker does not', () => {
  const now = 1_000_000_000;
  assert.strictEqual(installIsRunning('{"state":"installing"}', now - 60e3, now), true);
  assert.strictEqual(installIsRunning('{"state":"installing"}', now - 6 * 60e3, now), false);
  assert.strictEqual(installIsRunning('{"state":"success","exitCode":0}', now - 1e3, now), false);
  assert.strictEqual(installIsRunning('not json', now, now), false);
});

test('download progress uses the header size, then the listed size, then falls back to megabytes', () => {
  assert.strictEqual(progressPayload(50, 100, 0, 1).percent, 50);
  assert.strictEqual(progressPayload(50, NaN, 200, 1).percent, 25);
  const p = progressPayload(5 * 1048576, NaN, 0, 1);
  assert.strictEqual(p.percent, undefined);
  assert.match(p.status, /5\.0 MB/);
});
