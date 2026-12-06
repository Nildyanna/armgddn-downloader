'use strict';
// Self-help in place of "Send this problem to staff" (DMP via George, Dec 6 2026): renderer/native/selfHelp.mjs and where app.mjs draws it.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const APP = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');

test('every list has a title and tips, and keeps the install advice rules', async () => {
  const { SELF_HELP } = await import('../renderer/native/selfHelp.mjs');
  for (const [kind, h] of Object.entries(SELF_HELP)) {
    assert.ok(h.title && h.tips.length >= 2, kind);
    const all = [h.title, ...h.tips].join(' ');
    assert.ok(!/re-?download|run (it |setup )?as admin|administrator|turn off (your )?antivirus|disable (your )?antivirus|reinstall/i.test(all), kind + ': ' + all);
  }
});

// The failed downloads among the real reports (#1 and #6 dropped connections, Nov 27 and Dec 5) get the connection list.
test('a dropped connection gets the Retry list, other failures the general one', async () => {
  const { failedHelpKind } = await import('../renderer/native/selfHelp.mjs');
  assert.equal(failedHelpKind({ status: 'error', error: 'Download stalled and could not be resumed after several retries.\nMost likely fix: ...' }), 'stalled');
  assert.equal(failedHelpKind({ status: 'error', error: 'read ECONNRESET' }), 'stalled');
  assert.equal(failedHelpKind({ status: 'failed', error: 'The server stopped answering. Press Retry to continue where it stopped.' }), 'stalled');
  assert.equal(failedHelpKind({ status: 'error', error: 'Not enough free space on D:' }), 'failed');
  assert.equal(failedHelpKind({ status: 'error' }), 'failed');
});

test('the report to staff is only a last-resort link under the tips', () => {
  assert.ok(!/tr\('Ask staff for help'\)/.test(APP), 'the old Ask staff for help button is gone');
  assert.ok(!/>\$\{btn\.label\}<\/button>/.test(APP), 'the failed-download card no longer has the big report button');
  assert.match(APP, /<\$\{SelfHelpBox\} kind=\$\{failedHelpKind\(d\)\}/);
  assert.match(APP, /<\$\{SelfHelpBox\} kind="notInstalled"/);
  assert.match(APP, /fix\.kind === 'damaged' \|\| fix\.kind === 'extractFailed' \? html`<\$\{SelfHelpBox\}/);
  // "Did it install OK?" > No shows the tips; it no longer opens the report by itself
  const send = APP.slice(APP.indexOf('const send = async (ok, why)'), APP.indexOf('const dismiss = ()'));
  assert.ok(!/onProblem\(/.test(send), send);
});

test('the install guide no longer sends members to staff in its hint', async () => {
  const { installGuide } = await import('../renderer/native/installGuide.mjs');
  const g = installGuide({ id: 'd1', name: 'X-ARMGDDN', status: 'completed', remotePath: 'PC2/X-ARMGDDN', didCheck: true, checkOk: false, didExtract: false, extractionError: '' });
  assert.equal(g.fix.kind, 'damaged');
  assert.ok(!/staff/i.test(g.fix.hint), g.fix.hint);
});
