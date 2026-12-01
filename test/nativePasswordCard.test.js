'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const app = fs.readFileSync(path.join(__dirname, '..', 'renderer/native/app.mjs'), 'utf8');

test('only the top-level _PASSWORD folder in PC Apps is the password card', async () => {
  const { isPasswordFolder } = await import('../renderer/native/format.mjs');
  const dir = { name: '_PASSWORD', isDir: true };
  assert.equal(isPasswordFolder('Pirated PC Apps', '', dir), true);
  assert.equal(isPasswordFolder('Pirated PC Apps', '/', dir), true);
  assert.equal(isPasswordFolder('Pirated PC Apps', '', { name: '_password', isDir: true }), true);
  assert.equal(isPasswordFolder('Pirated PC Apps', 'Some App', dir), false, 'not inside another folder');
  assert.equal(isPasswordFolder('PC Games', '', dir), false, 'not in other sections');
  assert.equal(isPasswordFolder('Pirated PC Apps', '', { name: '_PASSWORD', isDir: false }), false, 'not a file');
  assert.equal(isPasswordFolder('Pirated PC Apps', '', { name: 'Ableton Live 12 Suite', isDir: true }), false);
});

test('the password card has one button and no Browse, Details or Download', () => {
  const card = (app.match(/function PasswordCard[\s\S]*?\n}\n/) || [''])[0];
  assert.ok(card.includes('Get the password'));
  for (const word of ['Browse', 'Details', '>Download<', 'onDownload']) assert.ok(!card.includes(word), word);
  assert.ok(/function Card\(props\)[\s\S]*?isPasswordFolder\(props\.remote, props\.folder, props\.item\)/.test(app), 'Card routes the folder to it');
});

test('the password shown is the one extraction uses', () => {
  const modal = (app.match(/function PasswordModal[\s\S]*?\n}\n/) || [''])[0];
  assert.ok(modal.includes('${APPS_ARCHIVE_PW}') && modal.includes('api.copy(APPS_ARCHIVE_PW)'));
});
