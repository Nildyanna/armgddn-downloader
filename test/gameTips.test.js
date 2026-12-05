const test = require('node:test'); const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

// Tips from staff on a game's page (Dec 5 2026): the site's GET /api/game-tips, live tips only.
test('only real tip texts are kept; anything odd or failed shows nothing', async () => {
  const { liveTips } = await import('../renderer/native/format.mjs');
  assert.deepEqual(liveTips({ ok: true, data: { success: true, tips: [{ text: ' Run crashfix.bat if it crashes at start ' }, { text: '' }, { nope: 1 }, null, { text: 'Use -dx11' }] } }),
    ['Run crashfix.bat if it crashes at start', 'Use -dx11']);
  assert.deepEqual(liveTips({ ok: true, data: { success: true, tips: [] } }), []);
  assert.deepEqual(liveTips({ ok: false, error: { message: 'offline' } }), []);
  assert.deepEqual(liveTips({ ok: true, data: {} }), []);
  assert.deepEqual(liveTips(null), []);
  assert.equal(liveTips({ ok: true, data: { tips: Array.from({ length: 9 }, (_, i) => ({ text: 't' + i })) } }).length, 5);
});

test('wired: page -> preload -> main -> site route, on both title page styles', () => {
  const app = read('renderer/native/app.mjs');
  assert.match(app, /api\.gameTips\(title\)\.then\(\(r\) => \{ if \(live\) setTips\(liveTips\(r\)\); \}\)\.catch\(/);
  assert.match(app, /if \(!tips\.length\) return '';/);
  assert.match(app, /<\$\{GameTips\} title=\$\{item\.name\} harbor=\$\{true\} \/>/);
  assert.match(app, /<\$\{GameTips\} title=\$\{item\.name\} harbor=\$\{false\} \/>/);
  assert.ok(!/dangerouslySetInnerHTML|innerHTML/.test(app.split('function GameTips(')[1].split('\n}\n')[0]), 'tip text is drawn as text, never as HTML');
  assert.match(read('preload-native.js'), /gameTips: call\('native:gameTips'\)/);
  assert.match(read('native/bridge.js'), /ipcMain\.handle\('native:gameTips'[\s\S]*?\/api\/game-tips\?game=\$\{encodeURIComponent\(/);
});
