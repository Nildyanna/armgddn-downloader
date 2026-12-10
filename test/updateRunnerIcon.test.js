const { test } = require('node:test');
const assert = require('node:assert');
const { buildRunner } = require('../updateRunner');

// Dec 10 2026: the install window's taskbar button showed the PowerShell icon instead of the App's.
const base = { pid: 1, filePath: 'C:\\t\\setup.exe', appExe: 'C:\\Program Files\\ARMGDDN App\\ARMGDDN App.exe', wrapperLogPath: 'C:\\t\\w.log', resultPath: 'C:\\t\\r.json', silentArg: '/S', shouldRelaunch: true };

for (const [label, screen] of [['app-styled screen', { w: 1100, h: 700, version: '7.22.1' }], ['small box', null]]) {
  test(`the ${label} uses the App's icon, read before the installer starts`, () => {
    const ps = buildRunner({ ...base, screen });
    assert.ok(ps.includes('[System.Drawing.Icon]::ExtractAssociatedIcon($appExe)'));
    assert.ok(ps.includes('if ($appIcon) { $form.Icon = $appIcon }'));
    assert.ok(ps.indexOf('ExtractAssociatedIcon') < ps.indexOf('$script:proc = Start-Process'), 'icon read before the installer runs');
    const firstCall = ps.split('\r\n').findIndex((l) => l.trim() === 'Start-InstallerOnce');
    assert.ok(ps.split('\r\n').findIndex((l) => l.includes('ExtractAssociatedIcon')) < firstCall);
  });
}
