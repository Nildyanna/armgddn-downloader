const test = require('node:test'); const assert = require('node:assert');
const GB = 1024 ** 3;

test('patchVersions reads the repacker and hand-made patch names', async () => {
  const { patchVersions } = await import('../renderer/native/format.mjs');
  assert.deepEqual(patchVersions('Cyberpunk 2077 v19260982-19300000_Update_Patch'), { old: '19260982', new: '19300000' });
  assert.deepEqual(patchVersions('Cool Game 1.0-1.5 Update Patch'), { old: '1.0', new: '1.5' });
  assert.equal(patchVersions('Update Patch'), null);
  assert.equal(patchVersions('Cool Game v1.0-1.5'), null);   // not a patch folder
});

test('folderVersion: build number or dotted version', async () => {
  const { folderVersion } = await import('../renderer/native/format.mjs');
  assert.equal(folderVersion('Cyberpunk 2077 v19260982 -ARMGDDN'), '19260982');
  assert.equal(folderVersion('Cool Game v1.5 -ARMGDDN'), '1.5');
  assert.equal(folderVersion('Cool Game v1.0(123) -ARMGDDN'), '1.0(123)');
  assert.equal(folderVersion('Cool Game -ARMGDDN'), '');
});

test('patchForInstalled offers only the patch for the exact installed version', async () => {
  const { patchForInstalled } = await import('../renderer/native/format.mjs');
  const latest = 'Cyberpunk 2077 v19300000 -ARMGDDN';
  const kids = [
    { name: 'Cyberpunk 2077 v19300000 -ARMGDDN.7z.001', isDir: false, size: 40 * GB },
    { name: 'Cyberpunk 2077 v19300000 -ARMGDDN.7z.002', isDir: false, size: 8 * GB },
    { name: 'Cyberpunk 2077 v19260982-19300000_Update_Patch', isDir: true, size: 3.2 * GB },
  ];
  assert.deepEqual(patchForInstalled('Cyberpunk 2077 v19260982 -ARMGDDN', latest, kids),
    { patch: 'Cyberpunk 2077 v19260982-19300000_Update_Patch', patchSize: 3.2 * GB, fullSize: 48 * GB });
  assert.equal(patchForInstalled('Cyberpunk 2077 v19100000 -ARMGDDN', latest, kids), null);   // a different old build: full update
  assert.equal(patchForInstalled('Cyberpunk 2077 v19300000 -ARMGDDN', latest, kids), null);   // already newest
  assert.equal(patchForInstalled('Cyberpunk 2077 v19260982 -ARMGDDN', latest, kids.slice(0, 2)), null);   // no patch
  assert.equal(patchForInstalled('Cyberpunk 2077 -ARMGDDN', latest, kids), null);              // version unknown
  assert.equal(patchForInstalled('Cyberpunk 2077 v19260982 -ARMGDDN', latest, null), null);
});

test('patchForInstalled: hand-made dotted patches, and a stale patch is not offered', async () => {
  const { patchForInstalled } = await import('../renderer/native/format.mjs');
  const latest = 'Cool Game v1.5 -ARMGDDN';
  const kids = [{ name: 'Cool Game v1.5 -ARMGDDN.7z', isDir: false, size: 10 * GB }, { name: '1.4-1.5 Update Patch', isDir: true, size: GB }, { name: '1.0-1.5 Update Patch', isDir: true, size: 2 * GB }];
  assert.equal(patchForInstalled('Cool Game v1.0 -ARMGDDN', latest, kids).patch, '1.0-1.5 Update Patch');
  assert.equal(patchForInstalled('Cool Game v1.4 -ARMGDDN', latest, kids).patch, '1.4-1.5 Update Patch');
  assert.equal(patchForInstalled('Cool Game v1.1 -ARMGDDN', latest, kids), null);
  assert.equal(patchForInstalled('Cool Game v1.0 -ARMGDDN', latest, [{ name: '1.0-1.4 Update Patch', isDir: true, size: GB }]), null);   // ends at 1.4, not the newest
  assert.equal(patchForInstalled('Cool Game v1.0 -ARMGDDN', latest, [{ name: '1.0-1.5 Update Patch.txt', isDir: false, size: 10 }]), null);
});

test('patchOfferText shows both sizes when known', async () => {
  const { patchOfferText } = await import('../renderer/native/format.mjs');
  assert.equal(patchOfferText({ patchSize: 3.2 * GB, fullSize: 48 * GB }), 'Update with the patch (3.2 GB) instead of the whole game (48.0 GB)');
  assert.equal(patchOfferText({ patchSize: 3.2 * GB, fullSize: 0 }), 'Update with the patch (3.2 GB)');
  assert.equal(patchOfferText({ patchSize: 0, fullSize: 0 }), 'Update with the patch');
  assert.equal(patchOfferText(null), '');
});
