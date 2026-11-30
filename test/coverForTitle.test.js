const test = require('node:test'); const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

test('a download whose game left its library still gets a picture by title', async () => {
  const f = await import('../renderer/native/format.mjs');
  for (const g of ['PC Games', 'PCVR Games', 'Testing']) assert.ok(f.isGameGroup(g), g);
  for (const g of ['Music', 'Comics', '3D Printer Models', '']) assert.ok(!f.isGameGroup(g), g);
  assert.ok(f.isVrPlace({ group: 'PCVR Games', folder: 'PCVR2' }));
  assert.ok(f.isVrPlace({ group: 'Testing', folder: 'PCVR' }));
  assert.ok(!f.isVrPlace({ group: 'Testing', folder: 'PC' }));
  // How to Fish: downloaded from Testing, then released (moved to the PC library)
  const w = f.downloadPlace({ remotePath: 'PC/How to Fish v25604825 -ARMGDDN', resumeRemote: 'Testing', resumePath: 'PC/How to Fish v25604825 -ARMGDDN' });
  assert.deepEqual(w, { group: 'Testing', folder: 'PC', name: 'How to Fish v25604825 -ARMGDDN' });
  assert.ok(f.isGameGroup(w.group) && !f.isVrPlace(w));
});

test('the fallback is wired: page -> preload -> main -> site route', () => {
  assert.match(read('renderer/native/app.mjs'), /api\.coverForTitle\(w\.name, isVrPlace\(w\)\)/);
  assert.match(read('preload-native.js'), /coverForTitle: call\('native:coverForTitle'\)/);
  assert.match(read('native/bridge.js'), /ipcMain\.handle\('native:coverForTitle'[\s\S]*\/api\/cover-for-title\?title=/);
});
