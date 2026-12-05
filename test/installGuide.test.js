'use strict';
// The guided install steps and "Did it install OK?" on a finished game's card (Dec 5 2026): renderer/native/installGuide.mjs,
// the site calls' bodies (native/bridge.js) and the "Extract now" folder choice (main/extractAgain.js).
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

const DAY = 86400000;
const NOW = Date.parse('2026-12-05T12:00:00Z');
const game = (o = {}) => ({ id: 'd1', name: 'Some.Game-ARMGDDN', status: 'completed', remotePath: 'PC2/Some.Game-ARMGDDN', endTime: new Date(NOW - DAY).toISOString(), didCheck: true, checkOk: true, didExtract: true, extractionError: '', setupFound: true, setupOpened: false, ...o });
const states = (g) => g && Object.fromEntries(g.steps.map((s) => [s.key, s.state]));

test('no guide for non-games, unfinished downloads or old records', async () => {
  const { installGuide } = await import('../renderer/native/installGuide.mjs');
  assert.equal(installGuide(game({ status: 'downloading' })), null);
  assert.equal(installGuide(game({ remotePath: 'Music/Some Album' })), null);
  assert.equal(installGuide(game({ didExtract: undefined, didCheck: undefined })), null);
  assert.equal(installGuide(null), null);
});

test('steps follow what happened, with the current step lit', async () => {
  const { installGuide } = await import('../renderer/native/installGuide.mjs');
  assert.deepEqual(states(installGuide(game())), { downloaded: 'done', extracted: 'done', setup: 'now', play: 'todo' });
  assert.equal(installGuide(game()).fix, null);
  assert.deepEqual(states(installGuide(game({ setupOpened: true }))), { downloaded: 'done', extracted: 'done', setup: 'done', play: 'now' });
  assert.deepEqual(states(installGuide(game(), { installed: true })), { downloaded: 'done', extracted: 'done', setup: 'done', play: 'done' });
  assert.deepEqual(states(installGuide(game(), { answeredYes: true })).play, 'done');
});

test('each failure gets its own fix', async () => {
  const { installGuide } = await import('../renderer/native/installGuide.mjs');
  const notExtracted = installGuide(game({ didExtract: false, planUnpack: false }));
  assert.equal(states(notExtracted).extracted, 'now');
  assert.equal(notExtracted.fix.kind, 'notExtracted');
  const failed = installGuide(game({ didExtract: false, extractionError: 'Not enough space on the disk' }));
  assert.equal(states(failed).extracted, 'fail');
  assert.equal(states(failed).setup, 'todo');
  assert.equal(failed.fix.kind, 'extractFailed');
  const crc = installGuide(game({ didExtract: false, extractionError: '7z extraction failed: data.bin is damaged (it failed its own CRC check). Use Check files to see whether the download matches the original.' }));
  assert.equal(crc.fix.kind, 'damaged');
  const checked = installGuide(game({ didExtract: false, checkOk: false, planUnpack: true }));
  assert.equal(checked.fix.kind, 'damaged');
  const noSetup = installGuide(game({ setupFound: false }));
  assert.equal(states(noSetup).setup, 'now');
  assert.equal(noSetup.fix.kind, 'noSetup');
  assert.ok(noSetup.fix.hint.length > 10);
  assert.equal(installGuide(game({ setupFound: false, setupOpened: true })).fix, null);   // run by hand: nothing to fix
});

test('"Did it install OK?" is asked once per download, only after the setup ran, only for recent downloads', async () => {
  const { shouldAskInstall, rememberAsked, parseAsked, INSTALL_ASK_MAX } = await import('../renderer/native/installGuide.mjs');
  assert.equal(shouldAskInstall(game(), {}, { now: NOW }), false);                         // setup not opened yet
  assert.equal(shouldAskInstall(game({ setupOpened: true }), {}, { now: NOW }), true);
  assert.equal(shouldAskInstall(game(), {}, { installed: true, now: NOW }), true);         // Windows lists it as installed
  assert.equal(shouldAskInstall(game({ setupOpened: true, endTime: new Date(NOW - 30 * DAY).toISOString() }), {}, { now: NOW }), false);
  assert.equal(shouldAskInstall(game({ setupOpened: true, endTime: '' }), {}, { now: NOW }), false);
  assert.equal(shouldAskInstall(game({ setupOpened: true, extractionError: 'x' }), {}, { now: NOW }), false);
  assert.equal(shouldAskInstall(game({ setupOpened: true, remotePath: 'Comics/x/y' }), {}, { now: NOW }), false);
  for (const a of ['yes', 'no', 'dismissed']) {
    const asked = rememberAsked({}, 'd1', a, NOW);
    assert.equal(shouldAskInstall(game({ setupOpened: true }), asked, { now: NOW }), false, a);
    assert.equal(shouldAskInstall(game({ setupOpened: true, id: 'd2' }), asked, { now: NOW }), true);
    assert.deepEqual(parseAsked(JSON.stringify(asked)), asked);                              // survives localStorage
  }
  assert.deepEqual(parseAsked('not json'), {});
  assert.deepEqual(parseAsked('[1,2]'), {});
  assert.deepEqual(parseAsked({ a: { a: 'maybe' }, b: { a: 'yes', t: 5 } }), { b: { a: 'yes', t: 5 } });
  let many = {};
  for (let i = 0; i < INSTALL_ASK_MAX + 20; i++) many = rememberAsked(many, 'id' + i, 'yes', i);
  assert.equal(Object.keys(many).length, INSTALL_ASK_MAX);
  assert.ok(many['id' + (INSTALL_ASK_MAX + 19)] && !many.id0, 'the oldest answers go first');
});

test('the game health line only shows with enough answers', async () => {
  const { healthLine } = await import('../renderer/native/installGuide.mjs');
  assert.equal(healthLine({ reports: 2, works: 2, pct: null }), '');
  assert.equal(healthLine(null), '');
  assert.equal(healthLine({ reports: 5, works: 4, pct: 80 }), '4 of 5 members said it works');
});

test('the site calls send only the allowed fields', () => {
  const { installFeedbackBody, gameHealthPath } = require('../native/bridge');
  assert.deepEqual(installFeedbackBody(' Some.Game-ARMGDDN ', true, 'ignored on yes', '7.13.1'), { game: 'Some.Game-ARMGDDN', ok: true, app: '7.13.1' });
  assert.deepEqual(installFeedbackBody('G', false, '  crashes\n at start ', '7.13.1'), { game: 'G', ok: false, app: '7.13.1', note: 'crashes at start' });
  assert.equal(installFeedbackBody('G', false, 'x'.repeat(900), '1').note.length, 300);
  assert.throws(() => installFeedbackBody('', true));
  assert.throws(() => installFeedbackBody('G', 'yes'));
  assert.equal(gameHealthPath('A & B'), '/api/game-health?game=A%20%26%20B');
  assert.throws(() => gameHealthPath(' '));
});

test('Extract now only works on a finished download whose folder is still there', () => {
  const { extractPlan } = require('../main/extractAgain');
  const dir = path.resolve('/games/Some.Game-ARMGDDN');
  const yes = () => true;
  assert.deepEqual(extractPlan({ id: 'd1', status: 'completed', downloadDir: dir }, { exists: yes }), { ok: true, dir });
  assert.deepEqual(extractPlan({ id: 'd1', status: 'completed', folder: dir }, { exists: yes }), { ok: true, dir });   // records from before downloadDir
  assert.equal(extractPlan(null).ok, false);
  assert.equal(extractPlan({ id: 'd1', status: 'downloading', downloadDir: dir }, { exists: yes }).ok, false);
  assert.equal(extractPlan({ id: 'd1', status: 'completed', downloadDir: 'relative/dir' }, { exists: yes }).ok, false);
  assert.equal(extractPlan({ id: 'd1', status: 'completed', downloadDir: dir }, { exists: () => false }).ok, false);
  assert.match(extractPlan({ id: 'd1', status: 'completed', downloadDir: dir }, { exists: yes, busy: new Set(['d1']) }).error, /already/);
  assert.match(extractPlan({ id: 'd1', status: 'completed', downloadDir: dir }, { exists: yes, checking: new Set(['d1']) }).error, /file check/);
});
