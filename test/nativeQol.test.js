const test = require('node:test'); const assert = require('node:assert');
// Member quality-of-life additions (George, Dec 4 2026): renderer/native/qol.mjs and main/whenDone.js.

test('1. the queue: priority order, moving, Pause all and Resume all', async () => {
  const { queueOrder, moveInQueue, pauseAllTargets, resumeAllTargets } = await import('../renderer/native/qol.mjs');
  const list = [
    { id: 'a', status: 'downloading' }, { id: 'b', status: 'queued', userPriority: 2 }, { id: 'c', status: 'paused', paused: true },
    { id: 'd', status: 'completed' }, { id: 'e', status: 'downloading', userPriority: 1 }, { id: 'f', status: 'downloading', statusMessage: 'Checking files...' },
  ];
  assert.deepEqual(queueOrder(list).map((d) => d.id), ['b', 'e', 'a', 'c', 'f'], 'priority first, then start order; finished ones are not in the queue');
  const ids = ['b', 'e', 'a', 'c'];
  assert.deepEqual(moveInQueue(ids, 'c', 'first'), ['c', 'b', 'e', 'a']);
  assert.deepEqual(moveInQueue(ids, 'e', 'up'), ['e', 'b', 'a', 'c']);
  assert.deepEqual(moveInQueue(ids, 'e', 'down'), ['b', 'a', 'e', 'c']);
  assert.deepEqual(moveInQueue(ids, 'b', 'up'), ids, 'the first one cannot go up');
  assert.deepEqual(moveInQueue(ids, 'c', 'down'), ids, 'the last one cannot go down');
  assert.deepEqual(moveInQueue(ids, 'zz', 'first'), ids, 'an unknown id changes nothing');
  assert.deepEqual(pauseAllTargets(list), ['b', 'e', 'a'], 'not the paused one, not one being checked');
  assert.deepEqual(resumeAllTargets(list), ['c']);
});

test('3. new since your last visit', async () => {
  const { isNewSince, countNew, parseSeen, seenStamp } = await import('../renderer/native/qol.mjs');
  const base = Date.parse('2026-12-01T00:00:00Z');
  const items = [{ name: 'Old', firstSeenAt: '2026-11-20T00:00:00Z' }, { name: 'New', firstSeenAt: '2026-12-03T10:00:00Z' }, { name: 'No date' }];
  assert.deepEqual(items.map((it) => isNewSince(it, base)), [false, true, false]);
  assert.equal(countNew(items, base), 1);
  assert.equal(countNew(items, 0), 0, 'a folder never opened before shows nothing as new');
  assert.equal(seenStamp({ firstSeenAt: 'nonsense' }), 0);
  assert.deepEqual(parseSeen('{"PC Games|":5,"bad":"x","neg":-1}'), { 'PC Games|': 5 });
  assert.deepEqual(parseSeen('not json'), {});
  assert.deepEqual(parseSeen('[1,2]'), {});
  const many = JSON.stringify(Object.fromEntries(Array.from({ length: 250 }, (_, i) => ['k' + i, i + 1])));
  const kept = parseSeen(many);
  assert.equal(Object.keys(kept).length, 200, 'at most 200 folders are remembered');
  assert.ok(kept.k249 && !kept.k0, 'the most recently opened are kept');
});

test('4. more like this: shared genres, rare ones count more, downloaded ones left out', async () => {
  const { moreLikeThis } = await import('../renderer/native/qol.mjs');
  const g = (name, cats, extra = {}) => ({ name: name + ' v1 -ARMGDDN', isDir: true, coverArt: { categories: cats }, ...extra });
  const me = g('Fisher', ['Simulation', 'Sports', 'Indie']);
  const lib = [me, g('Bass Pro', ['Simulation', 'Sports']), g('Golf Day', ['Sports', 'Indie']), g('Shooter', ['Action', 'Indie']),
    g('Farm Life', ['Simulation', 'Indie']), g('Puzzle', ['Indie']), g('Racer', ['Racing', 'Sports'], { downloadCount: 5 }), g('Got It', ['Simulation', 'Sports'])];
  for (let i = 0; i < 6; i++) lib.push(g('Indie ' + i, ['Indie', 'Action']));
  const r = moreLikeThis(me, lib, { remote: 'PC Games', downloaded: ['Got It v9 -ARMGDDN'] }).map((x) => x.item.name.replace(/ v1 -ARMGDDN$/, ''));
  assert.equal(r[0], 'Bass Pro', 'two rare shared genres rank first');
  assert.ok(!r.includes('Fisher'), 'never the title itself');
  assert.ok(!r.includes('Got It'), 'nothing already downloaded on this PC');
  assert.ok(!r.includes('Puzzle') && !r.includes('Shooter'), 'one common genre ("Indie") alone is not enough');
  assert.deepEqual(moreLikeThis(g('Bare', []), lib, { remote: 'PC Games' }), [], 'a title without genres gets nothing');
  assert.ok(moreLikeThis(me, lib, { remote: 'PC Games', limit: 2 }).length <= 2);
});

test('5. My Games: space used, sorts and last played', async () => {
  const { spaceOf, totalSpace, sortGames, playedText, playedDays } = await import('../renderer/native/qol.mjs');
  const now = new Date(2026, 11, 4, 15, 0).getTime();
  const games = [
    { key: 'a', size: 10, installedSize: 50, lastPlayed: now - 3 * 86400000 },
    { key: 'b', size: 30, lastPlayed: 0 },
    { key: 'c', size: 20, lastPlayed: now - 3600000 },
    { key: 'd', size: 99, gone: true, lastPlayed: 0 },
  ];
  assert.equal(spaceOf(games[0]), 50, 'the installed size counts when it is larger');
  assert.equal(totalSpace(games), 100, 'games whose files are gone take no space');
  assert.deepEqual(sortGames(games, 'downloaded').map((g) => g.key), ['a', 'b', 'c', 'd']);
  assert.deepEqual(sortGames(games, 'played').map((g) => g.key), ['c', 'a', 'b', 'd']);
  assert.deepEqual(sortGames(games, 'size').map((g) => g.key), ['d', 'a', 'b', 'c']);
  assert.deepEqual(sortGames(games, 'unplayed').map((g) => g.key), ['d', 'b', 'a', 'c'], 'never played first (biggest first), then played longest ago');
  assert.equal(playedText(0, now), 'Not played from the App yet');
  assert.equal(playedText(now - 3600000, now), 'Played today');
  assert.equal(playedText(now - 86400000, now), 'Played yesterday');
  assert.equal(playedText(now - 3 * 86400000, now), 'Played {n} days ago');
  assert.equal(playedDays(now - 3 * 86400000, now), 3);
  assert.equal(playedText(now - 90 * 86400000, now), 'Played on {date}');
});

test('6. send to a friend: the message shape and the chat card', async () => {
  const { gameShareText, parseGameShare } = await import('../renderer/native/qol.mjs');
  const t = gameShareText({ name: 'Real VR Fishing v27084693 -ARMGDDN' }, 'PCVR Games', '  you wanted a calm one ');
  assert.equal(t, '🎮 Game: Real VR Fishing [PCVR Games]\nyou wanted a calm one');
  assert.deepEqual(parseGameShare(t), { title: 'Real VR Fishing', remote: 'PCVR Games', note: 'you wanted a calm one' });
  assert.deepEqual(parseGameShare(gameShareText({ name: 'Moon Sweepers v1 -ARMGDDN' }, 'PC Games')), { title: 'Moon Sweepers', remote: 'PC Games', note: '' });
  assert.equal(gameShareText({ name: 'Album' }, 'Music'), '', 'games only');
  assert.equal(parseGameShare('hi there'), null);
  assert.equal(parseGameShare('🎮 Game: X [Movies]'), null, 'only the game libraries');
  assert.ok(!gameShareText({ name: 'A [weird]\nname' }, 'PC Games').split('\n')[0].includes('[weird]'), 'brackets and new lines in a title cannot break the shape');
});

test('2. when downloads finish: what counts as busy, and the commands', () => {
  const { anythingBusy, powerCommand, CHOICES } = require('../main/whenDone');
  assert.deepEqual(CHOICES, ['nothing', 'sleep', 'shutdown']);
  assert.equal(anythingBusy([{ status: 'completed' }, { status: 'error' }], 0), false);
  assert.equal(anythingBusy([{ status: 'downloading' }], 0), true);
  assert.equal(anythingBusy([{ status: 'extracting' }], 0), true, 'unpacking counts');
  assert.equal(anythingBusy([{ status: 'queued' }], 0), true);
  assert.equal(anythingBusy([{ status: 'paused', paused: true }], 0), false, 'a paused download was paused on purpose');
  assert.equal(anythingBusy([{ status: 'error', __autoRetryPending: true }], 0), true, 'a download about to retry counts');
  assert.equal(anythingBusy([], 1), true, 'a file check counts');
  assert.deepEqual(powerCommand('shutdown', 'win32'), ['shutdown', ['/s', '/t', '0']]);
  assert.equal(powerCommand('sleep', 'win32')[0], 'powershell.exe');
  assert.match(powerCommand('sleep', 'win32')[1].join(' '), /SetSuspendState\('Suspend'/, 'sleep, not hibernate');
  assert.deepEqual(powerCommand('sleep', 'linux'), ['systemctl', ['suspend']]);
  assert.deepEqual(powerCommand('shutdown', 'darwin')[0], 'osascript');
  assert.equal(powerCommand('nothing', 'win32'), null);
  assert.equal(powerCommand('shutdown', 'sunos'), null);
});

test('2. when downloads finish: waits for a download, counts down, then acts once', async () => {
  const ctx = require('../main/context');
  const wd = require('../main/whenDone');
  const downloads = new Map();
  ctx.provide({ activeDownloads: downloads, hashChecksRunning: new Map(), nativeWindow: null });
  wd._setChoice('shutdown');
  wd._tick();
  assert.equal(wd._state.countdownEnds, 0, 'nothing was running yet: it waits for a download');
  downloads.set('1', { status: 'downloading' });
  wd._tick();
  assert.equal(wd._state.sawBusy, true);
  downloads.get('1').status = 'completed';
  wd._tick();
  assert.ok(wd._state.countdownEnds > Date.now() + 55000, 'a 60-second countdown starts');
  downloads.set('2', { status: 'downloading' });
  wd._tick();
  assert.equal(wd._state.countdownEnds, 0, 'a new download stops the countdown until it is done too');
  wd._setChoice('nothing');
  assert.equal(wd._state.choice, 'nothing');
  assert.equal(wd._state.countdownEnds, 0);
});
