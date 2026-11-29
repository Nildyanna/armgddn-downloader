'use strict';
// George 2026-11-29: the update/install window stayed above every other program, so members could not use
// their desktop while it installed. Neither the app's update window nor the PowerShell install window may be topmost.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

test('install window from updateRunner is not TopMost', () => {
  const s = fs.readFileSync(path.join(root, 'updateRunner.js'), 'utf8');
  assert.ok(!/TopMost = \$true/.test(s));
});

test('update progress window is not alwaysOnTop', () => {
  const s = fs.readFileSync(path.join(root, 'main', 'ipcApp.js'), 'utf8');
  assert.ok(!/alwaysOnTop:\s*true/.test(s));
});
