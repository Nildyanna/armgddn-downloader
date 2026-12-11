// The sound when a download finishes (George, Dec 11 2026).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const fsnd = require('../main/finishSound');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('off by default, unknown values fall back to off', () => {
  assert.equal(fsnd.normalize(undefined), 'off');
  assert.equal(fsnd.normalize('https://evil/x.mp3'), 'off');
  assert.equal(fsnd.normalize('../../x'), 'off');
  assert.equal(fsnd.normalize('arrg'), 'arrg');
  assert.ok(read('main.js').includes("finishSound: 'off'"));
});

test('plays only when chosen, and several downloads finishing together play one sound', () => {
  fsnd._reset();
  assert.equal(fsnd.soundToPlay({}, 100000), '');
  assert.equal(fsnd.soundToPlay({ finishSound: 'off' }, 100000), '');
  assert.equal(fsnd.soundToPlay({ finishSound: 'chime_1' }, 100000), 'chime_1');
  assert.equal(fsnd.soundToPlay({ finishSound: 'chime_1' }, 100000 + fsnd.GAP_MS - 1), '');
  assert.equal(fsnd.soundToPlay({ finishSound: 'aooga' }, 100000 + fsnd.GAP_MS), 'aooga');
  fsnd._reset();
});

test('every sound has its file, its menu entry, and its source listed', async () => {
  const { FINISH_SOUNDS, soundFile } = await import('../renderer/native/finishSound.mjs');
  const menu = FINISH_SOUNDS.map(([v]) => v);
  assert.deepEqual(menu, ['off', ...fsnd.SOUNDS], 'the Settings menu and the main process list the same sounds, in order');
  const sources = read('renderer/native/sounds/SOURCES.txt');
  for (const id of fsnd.SOUNDS) {
    const f = path.join(ROOT, 'renderer', 'native', soundFile(id));
    assert.ok(fs.existsSync(f), id + ' file exists');
    const size = fs.statSync(f).size;
    assert.ok(size > 5000 && size < 200000, id + ' is a short clip');
    assert.ok(sources.includes(id + '.mp3'), id + ' is in SOURCES.txt');
  }
  assert.equal(soundFile('off'), '');
  assert.equal(soundFile('../../etc/passwd'), '');
});

test('playing never throws and stops the sound still playing', async () => {
  const { playFinishSound } = await import('../renderer/native/finishSound.mjs');
  const made = [];
  class FakeAudio { constructor(src) { this.src = src; this.paused = false; made.push(this); } pause() { this.paused = true; } play() { return Promise.reject(new Error('blocked')); } }
  assert.equal(playFinishSound('off', FakeAudio), false);
  assert.equal(playFinishSound('arrg', FakeAudio), true);
  assert.equal(playFinishSound('chime_2', FakeAudio), true);
  assert.equal(made[0].src, 'sounds/arrg.mp3');
  assert.equal(made[0].paused, true);
  assert.equal(playFinishSound('arrg', null), false);
});

test('wired end to end: saved setting, completion sends it, preload exposes it, the window plays it', () => {
  assert.ok(read('main/ipcSettings.js').includes("'finishSound'"), 'the setting can be saved');
  assert.ok(read('main/settings.js').includes("require('./finishSound').normalize"), 'a stored value is cleaned on load');
  const comp = read('main/completion.js');
  const ok = comp.indexOf("showDownloadNotification('Download completed', download.name");
  const send = comp.indexOf("webContents.send('native:finishSound'");
  assert.ok(ok > -1 && send > ok, 'only a successful download plays the sound');
  assert.ok(read('preload-native.js').includes("onFinishSound: listen('native:finishSound')"));
  const app = read('renderer/native/app.mjs');
  assert.ok(app.includes('api.onFinishSound((id) => playFinishSound(id))'));
  assert.ok(app.includes('Sound when a download finishes'));
  assert.ok(/media-src 'self'/.test(read('renderer/native/index.html')), 'the page may play its own files');
});
