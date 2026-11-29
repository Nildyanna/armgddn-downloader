'use strict';
// Sentry ARMGDDN-COMPANION-2X: the App closed at start-up when its install folder did not let ALL APPLICATION
// PACKAGES read it. The installer must grant that on every install and update.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

test('installer grants ALL APPLICATION PACKAGES read on the install folder', () => {
  const nsh = fs.readFileSync(path.join(__dirname, '..', 'build', 'installer.nsh'), 'utf8');
  const m = nsh.match(/!macro customInstall([\s\S]*?)!macroend/);
  assert.ok(m, 'customInstall macro');
  assert.match(m[1], /icacls\.exe" "\$INSTDIR" \/grant \*S-1-15-2-1:\(OI\)\(CI\)\(RX\)/);
});
