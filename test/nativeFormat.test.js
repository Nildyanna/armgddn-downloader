const test = require('node:test'); const assert = require('node:assert');
test('grid helpers', async () => {
  const { formatSize, releaseYear, cleanTitle, filterAndSort } = await import('../renderer/native/format.mjs');
  assert.equal(formatSize(0), ''); assert.equal(formatSize(1536), '1.5 KB'); assert.equal(formatSize(52 * 1024 ** 3), '52.0 GB'); assert.equal(formatSize(512 * 1024 ** 2), '512 MB');
  assert.equal(releaseYear({ releaseDate: '2021-03-04' }), '2021'); assert.equal(releaseYear({}), '');
  assert.equal(cleanTitle('Metro Awakening v20593050 -ARMGDDN'), 'Metro Awakening');
  assert.equal(cleanTitle('Half-Life Alyx v1.5 -ARMGDDN'), 'Half-Life Alyx');
  const items = [{ name: 'B Game v1 -ARMGDDN', size: 5, firstSeenAt: '2026-01-01' }, { name: 'a Game v2 -ARMGDDN', size: 9, firstSeenAt: '2026-02-01' }, { name: 'C v3 -ARMGDDN', size: 1 }];
  assert.deepEqual(filterAndSort(items, { sort: 'name' }).map((x) => x.size), [9, 5, 1]);
  assert.deepEqual(filterAndSort(items, { sort: 'size' }).map((x) => x.size), [9, 5, 1]);
  assert.equal(filterAndSort(items, { sort: 'newest' })[0].size, 9);
  assert.deepEqual(filterAndSort(items, { query: 'game' }).length, 2);

  const { autoEnter } = await import('../renderer/native/format.mjs');
  assert.equal(autoEnter('PC Games', [{ name: 'PC1', isDir: true }]), 'PC1');
  assert.equal(autoEnter('PCVR Games', [{ name: 'readme.txt', isDir: false }, { name: 'PCVR2', isDir: true }]), 'PCVR2');
  assert.equal(autoEnter('Music', [{ name: 'Music', isDir: true }]), 'Music');
  assert.equal(autoEnter('Comics', [{ name: 'A', isDir: true }, { name: 'B', isDir: true }]), null);
  assert.equal(autoEnter('PC Games', []), null);
  const { shapeFor } = await import('../renderer/native/format.mjs');
  assert.equal(shapeFor('PC Games'), 'wide'); assert.equal(shapeFor('PCVR Games'), 'wide'); assert.equal(shapeFor('Music'), 'square');
  assert.equal(shapeFor('Comics'), 'tall'); assert.equal(shapeFor('3D Printer Models'), 'square'); assert.equal(shapeFor('Pirated PC Apps'), 'wide');
  const { crumbsFor } = await import('../renderer/native/format.mjs');
  assert.deepEqual(crumbsFor('PC Games', 'PC1'), { root: 'PC1', items: [] });
  assert.deepEqual(crumbsFor('PC Games', 'PC1/Game v1/Update'), { root: 'PC1', items: [{ label: 'Game v1', path: 'PC1/Game v1' }, { label: 'Update', path: 'PC1/Game v1/Update' }] });
  assert.deepEqual(crumbsFor('Music', 'Artist/Album'), { root: '', items: [{ label: 'Artist', path: 'Artist' }, { label: 'Album', path: 'Artist/Album' }] });
  assert.deepEqual(crumbsFor('Comics', ''), { root: '', items: [] });
  const { visibleItems } = await import('../renderer/native/format.mjs');
  const raw = [{ name: 'Game', path: 'PC1/Game', isDir: true }, { name: 'currentserverPC-FTP.json', path: 'PC1/currentserverPC-FTP.json', isDir: false }, { name: 'PC1', path: 'PC1', isDir: true }, { name: 'notes.txt', path: 'PC1/notes.txt', isDir: false }];
  assert.deepEqual(visibleItems('PC Games', 'PC1', raw).map((x) => x.name), ['Game', 'notes.txt']);
  const t = [{ name: 'PC', isDir: true }, { name: 'PCVR', isDir: true }, { name: 'stray', isDir: true }, { name: 'a.json', isDir: false }];
  assert.deepEqual(visibleItems('Testing', '', t).map((x) => x.name), ['PC', 'PCVR']);
  assert.equal(visibleItems('Music', '', [{ name: 'X', isDir: true }]).length, 1);
  const { collectionCoverPath } = await import('../renderer/native/format.mjs');
  assert.equal(collectionCoverPath('Music', '', { name: 'Abba', isDir: true }), '/api/collection-cover?remote=Music&path=Abba&w=480');
  assert.equal(collectionCoverPath('Comics', 'Marvel/X-Men', { name: 'Issue 1.cbz', isDir: false }), '/api/collection-cover?remote=Comics&path=Marvel%2FX-Men%2FIssue%201.cbz&w=480');
  assert.equal(collectionCoverPath('PC Games', '', { name: 'A', isDir: true }), '');
  assert.equal(collectionCoverPath('Music', '', { name: 'notes.txt', isDir: false }), '');
  // tracks show their album's cover; a disc folder uses the album above it; loose files at the top show nothing
  assert.equal(collectionCoverPath('Music', '30 Seconds To Mars/Hurricane 2.0', { name: '01 - Hurricane.mp3', isDir: false }), '/api/collection-cover?remote=Music&path=30%20Seconds%20To%20Mars%2FHurricane%202.0&w=480');
  assert.equal(collectionCoverPath('Music', 'Abba/Gold/CD2', { name: '05 - SOS.flac', isDir: false }), '/api/collection-cover?remote=Music&path=Abba%2FGold&w=480');
  assert.equal(collectionCoverPath('Music', '', { name: 'loose.mp3', isDir: false }), '');
  assert.equal(visibleItems('Music', '', [{ name: '.trash-2026-11-05', isDir: true }, { name: 'Abba', isDir: true }]).length, 1);
  const { canDownload } = await import('../renderer/native/format.mjs');
  assert.equal(canDownload('3D Printer Models', 'Bambu', { name: 'X1C', isDir: true }), false);
  assert.equal(canDownload('3D Printer Models', 'Bambu/X1C', { name: 'Tool Caddy.stl', isDir: false }), true);
  // 2026-12-12: a small 3D folder is one model and gets Download; a big one (a category) does not, nor one with no size yet
  assert.equal(canDownload('3D Printer Models', 'Star Trek', { name: 'Captain', isDir: true, size: 20.8 * 1024 ** 2 }), true);
  assert.equal(canDownload('3D Printer Models', '', { name: 'Age of Sigmar', isDir: true, size: 148 * 1024 ** 3 }), false);
  assert.equal(canDownload('3D Printer Models', '', { name: 'New', isDir: true, size: 0 }), false);
  assert.equal(canDownload('Testing', '', { name: 'PC', isDir: true }), false);
  assert.equal(canDownload('Testing', 'PC', { name: 'Some Game', isDir: true }), true);
  assert.equal(canDownload('PC Games', 'PC1', { name: 'Game', isDir: true }), true);
  assert.equal(canDownload('Music', '', { name: 'Abba', isDir: true }), true);
  assert.equal(canDownload('Comics', '', { name: 'Marvel', isDir: true }), true);
  const { downloadActions } = await import('../renderer/native/format.mjs');
  assert.deepEqual(downloadActions({ status: 'downloading' }), ['pause', 'cancel']);
  assert.deepEqual(downloadActions({ status: 'paused' }), ['resume', 'cancel']);
  assert.deepEqual(downloadActions({ status: 'error' }), ['retry', 'cancel']);
  assert.deepEqual(downloadActions({ status: 'completed' }), ['openFolder']);
  assert.deepEqual(downloadActions({ status: 'cancelled' }), []);
  const { letterOf, lettersPresent } = await import('../renderer/native/format.mjs');
  assert.equal(letterOf('(the) Gnorp Apologue'), '#');   /* sorts with the symbols, first in the list */ assert.equal(letterOf('7 Days to Die v1 -ARMGDDN'), '#');
  assert.equal(letterOf('\u00c9dith Piaf'), 'E'); assert.equal(letterOf('\u0421\u043a\u0440\u0438\u043f'), '#');
  assert.deepEqual(lettersPresent([{ name: 'Zelda' }, { name: '1942' }, { name: 'Abba' }]), ['#', 'A', 'Z']);
  const { statusInfo, shortDate } = await import('../renderer/native/format.mjs');
  assert.deepEqual(statusInfo('pending'), ['Pending', 'warn']); assert.deepEqual(statusInfo('REJECTED'), ['Rejected', 'bad']); assert.equal(statusInfo('weird')[0], 'Weird');
  assert.equal(shortDate('not a date'), ''); assert.match(shortDate('2026-11-17T12:00:00Z'), /2026/);
  const { detailLines, steamLinks, dayKey } = await import('../renderer/native/format.mjs');
  const item = { size: 52 * 1024 ** 3, modTime: '2026-11-01T00:00:00Z', releaseDate: '2025-02-03', downloadCount: 1234, coverArt: { steamAppId: 4242 } };
  const lines = detailLines('PC Games', item);
  assert.equal(lines[0], 'Remote: PC Games'); assert.ok(lines.some((l) => l.startsWith('Size: 52.0 GB'))); assert.ok(lines.some((l) => l.includes('1,234 downloads')));
  assert.deepEqual(steamLinks(item).map((x) => x[0]), ['Steam', 'SteamDB']); assert.deepEqual(steamLinks({}), []);
  assert.equal(dayKey(new Date(2026, 10, 18)), '2026-11-18');
  assert.equal(detailLines('Music', { size: 10, crossRemoteSize: 5000 }).some((l) => l.startsWith('Size: 4.9 KB')), true);   // a stub folder shows the real size
  const { trailerSource, youtubeEmbed } = await import('../renderer/native/format.mjs');
  assert.deepEqual(trailerSource({ mp4: { max: 'https://video.akamai.steamstatic.com/a.mp4' }, youtube: 'dQw4w9WgXcQ' }), { kind: 'video', url: 'https://video.akamai.steamstatic.com/a.mp4' });
  assert.deepEqual(trailerSource({ webm: { 480: 'https://v.example/a.webm' } }), { kind: 'video', url: 'https://v.example/a.webm' });
  assert.deepEqual(trailerSource({ hls: 'https://video.fastly.steamstatic.com/x/master.m3u8' }), { kind: 'hls', url: 'https://video.fastly.steamstatic.com/x/master.m3u8' });
  assert.equal(trailerSource({ youtube: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }).url, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0');
  assert.equal(youtubeEmbed('https://youtu.be/dQw4w9WgXcQ'), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0');
  assert.equal(trailerSource({ mp4: { max: 'http://insecure/a.mp4' } }), null); assert.equal(trailerSource(null), null); assert.equal(youtubeEmbed('javascript:alert(1)'), '');
  const { isPatchFolder, patchOldRepackLabel, mayHavePatchQuestion } = await import('../renderer/native/format.mjs');
  assert.equal(isPatchFolder('Game 1.0-1.5 Update Patch'), true); assert.equal(isPatchFolder('Game_Update_Patch_v2'), true); assert.equal(isPatchFolder('Hotfix 2'), false); assert.equal(isPatchFolder('Patch Notes'), false);
  assert.equal(patchOldRepackLabel('Cool Game v1.5 -ARMGDDN', 'Cool Game 1.0-1.5 Update Patch'), 'Cool Game v1.0 -ARMGDDN');
  assert.equal(patchOldRepackLabel('Cool Game v1.5 -ARMGDDN', 'Update Patch'), null);
  assert.equal(mayHavePatchQuestion('Cool Game v1.5 -ARMGDDN'), true); assert.equal(mayHavePatchQuestion('Cool Game 1.0-1.5 Update Patch -ARMGDDN'), false); assert.equal(mayHavePatchQuestion('Some Folder'), false);
  const F = await import('../renderer/native/format.mjs');
  assert.equal(F.isStarfieldTarget('PC1/Starfield v1 -ARMGDDN'), true); assert.equal(F.isStarfieldTarget('PC1/Starfield2'), false); assert.equal(F.isStarfieldTarget('PC1/Not Starfield'), false);
  let l = F.myListToggle([], { name: 'G', remote: 'PC Games', path: 'PC1/G', size: 5 });
  assert.equal(l.length, 1); assert.equal(F.myListHas(l, 'PC Games', '/PC1/G/'), true); assert.equal(F.myListToggle(l, { name: 'G', remote: 'PC Games', path: 'PC1/G' }).length, 0);
  const catItems = [{ isDir: true, coverArt: { categories: ['Indie', 'Action'] } }, { isDir: true, coverArt: { categories: ['Indie'] } }, { isDir: false, name: 'f' }];
  assert.deepEqual(F.categoryCounts(catItems, 'PC Games').map((c) => [c.name, c.count]), [['Indie', 2], ['Action', 1]]);
  assert.equal(F.filterByCategory(catItems, 'Action', 'PC Games').length, 2);   // the matching folder and the loose file
  assert.deepEqual(F.categoryCounts([{ isDir: true }], 'Music'), []);   // nothing tagged yet: no dropdown
  assert.deepEqual(F.categoriesOf({ isDir: true, genres: ['Rock'] }, 'Music'), ['Rock']);
  const W = await import('../renderer/native/format.mjs');
  assert.equal(W.wikiHtmlForApp('<p>x</p><img class="a" src="https://www.armgddnbrowser.com/static/wiki/a b.webp" alt="">'), '<p>x</p><img class="a" src="armgddn-img://c/?u=' + encodeURIComponent('https://www.armgddnbrowser.com/static/wiki/a b.webp') + '" alt="">');
  assert.equal(W.wikiSectionFor([{ id: 'a' }, { id: 'b' }], 'b').id, 'b'); assert.equal(W.wikiSectionFor([{ id: 'a' }], 'zzz').id, 'a'); assert.equal(W.wikiSectionFor([], 'a'), null);
  const S = await import('../renderer/native/format.mjs');
  assert.equal(S.searchMatches("Assassin's Creed Mirage v1 -ARMGDDN", 'assassins creed'), true); assert.equal(S.searchMatches('Half-Life Alyx', 'half life'), true);
  assert.equal(S.searchMatches('\u00c9dith Piaf', 'edith'), true); assert.equal(S.searchMatches('Doom', 'doom eternal'), false); assert.equal(S.searchMatches('Doom', ''), false);
  assert.equal(S.searchEverywhere([{ name: 'Alpha' }, { name: 'Beta' }, { name: 'Alphabet' }], 'alpha').length, 2); assert.equal(S.searchEverywhere([{ name: 'a' }, { name: 'a' }], 'a', 1).length, 1);
});

test('sort by popularity and release, reversed, and the flame label', async () => {
  const { filterAndSort, popularityLabel } = await import('../renderer/native/format.mjs');
  const items = [{ name: 'A', downloadCount: 3, releaseDate: '2020-01-01' }, { name: 'B', downloadCount: 30, releaseDate: '2018-05-05' }, { name: 'C', releaseDate: '2024-02-02' }];
  assert.deepEqual(filterAndSort(items, { sort: 'popularity' }).map((x) => x.name), ['B', 'A', 'C']);
  assert.deepEqual(filterAndSort(items, { sort: 'released' }).map((x) => x.name), ['C', 'A', 'B']);
  assert.deepEqual(filterAndSort(items, { sort: 'popularity', reverse: true }).map((x) => x.name), ['C', 'A', 'B']);
  assert.equal(popularityLabel({ downloadCount: 1234 }), '\u{1F525} 1,234 (30d)');
  assert.equal(popularityLabel({ downloadCount: 0 }), ''); assert.equal(popularityLabel({}), '');
});

test('home strip entries become list items, and picks skip what is already on My List', async () => {
  const { homeItem, picksFrom } = await import('../renderer/native/format.mjs');
  const it = homeItem({ title: 'Half-Life Alyx', remote: 'PCVR-2', path: 'PCVR2/Half-Life Alyx v1 -ARMGDDN', sizeBytes: 5e9, coverUrl: '/api/art-proxy?url=x', total: 12 });
  assert.deepEqual([it.name, it._remote, it._folder, it.size, it.downloadCount, it.isDir], ['Half-Life Alyx v1 -ARMGDDN', 'PCVR Games', 'PCVR2', 5e9, 12, true]);
  assert.equal(it.coverArt.cover.url, '/api/art-proxy?url=x');
  assert.equal(homeItem({ title: 'x' }), null);
  const e = ['A', 'B', 'C', 'D'].map((t) => ({ title: t, remote: 'PC-2', path: 'PC2/' + t }));
  const a = picksFrom(e, ['b'], '2026-11-18', 10).map((x) => x.title);
  assert.deepEqual(a.slice().sort(), ['A', 'C', 'D']);
  assert.deepEqual(picksFrom(e, ['b'], '2026-11-18', 10).map((x) => x.title), a);          // stable within a day
  assert.equal(picksFrom(e, [], 'd', 2).length, 2);
});

test('website preferences code: read, checked field by field, merged without duplicates', async () => {
  const { parsePrefs, mergeMyList, PREFS_PREFIX } = await import('../renderer/native/format.mjs');
  const enc = (o) => PREFS_PREFIX + Buffer.from(JSON.stringify(o), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const good = { theme: 'solar-flare', myList: [{ name: 'Half-Life Alyx v1 -ARMGDDN', remote: 'PCVR-2', path: 'PCVR2/Half-Life Alyx v1 -ARMGDDN', size: 5, downloadCount: 3, coverArt: { cover: { url: '/api/art-proxy?url=x' } } }, { name: 'bad', remote: '../x', path: '' }, { name: 'trav', remote: 'PC-1', path: 'a/../b' }, null],
    searches: ['half life', 5], komgaUrl: 'https://komga.example/', animations: '0', collapsed: { trendingPillContainer: '1' } };
  const p = parsePrefs('\n  ' + enc(good) + '  \n');
  assert.equal(p.error, undefined);
  assert.equal(p.myList.length, 1); assert.equal(p.myList[0].remote, 'PCVR-2'); assert.equal(p.theme, 'solar-flare');
  assert.deepEqual(p.searches, ['half life']); assert.equal(p.komgaUrl, 'https://komga.example/'); assert.equal(p.animations, false);
  assert.deepEqual(p.strips, { picks: false, trending: true, gems: false });
  assert.ok(parsePrefs('hello').error); assert.ok(parsePrefs(PREFS_PREFIX + '!!!').error);
  assert.ok(parsePrefs(enc({ theme: 'x y', komgaUrl: 'javascript:alert(1)' })).komgaUrl === '');
  const m = mergeMyList([{ remote: 'PCVR-2', path: 'PCVR2/Half-Life Alyx v1 -ARMGDDN', name: 'x' }, { remote: 'PC-1', path: 'z', name: 'z' }], p.myList);
  assert.equal(m.added, 0); assert.equal(m.list.length, 2);
});

test('My List: one game is one entry whichever drive it was saved from (Sir gal, Dec 3: Red Matter twice)', async () => {
  const { dedupeMyList, mergeMyList, myListHas, myListToggle } = await import('../renderer/native/format.mjs');
  const web = { name: 'Red Matter', remote: 'PCVR-2', path: 'PCVR2/Red Matter', downloadCount: 4, dateAdded: '2026-01-01' };
  const app = { name: 'Red Matter', remote: 'PCVR Games', path: 'PCVR1/Red Matter', downloadCount: 9, dateAdded: '2026-02-01' };
  const pc = { name: 'Red Matter', remote: 'PC Games', path: 'PC1/Red Matter' };            // another platform: kept
  const apps = { name: 'Lone Echo', remote: 'PC Apps', path: 'Apps/Lone Echo' };            // not a game section: kept apart
  const d = dedupeMyList([web, pc, app, { ...app }, apps, { name: 'Lone Echo', remote: 'PCVR-1', path: 'PCVR1/Lone Echo' }]);
  assert.equal(d.length, 4);
  assert.equal(d[0].remote, 'PCVR Games', "today's section name wins"); assert.equal(d[0].dateAdded, '2026-01-01', 'keeps when it was first saved');
  assert.equal(myListHas(d, 'PCVR-3', 'PCVR3/red matter'), true);
  assert.equal(myListToggle(d, { name: 'Red Matter', remote: 'PCVR Games', path: 'PCVR2/Red Matter' }).length, 3, 'removing takes every copy away');
  const m = mergeMyList([app], [web, { name: 'Skyrim VR', remote: 'PCVR-1', path: 'PCVR1/Skyrim VR' }]);
  assert.equal(m.added, 1); assert.equal(m.list.length, 2);
});

test('the copy of the preferences the site keeps on the server is read the same way', async () => {
  const { normalizePrefs } = await import('../renderer/native/format.mjs');
  const p = normalizePrefs({ theme: 'dark', myList: [{ name: 'G', remote: 'PC-1', path: 'PC1/G', size: 1 }], searches: ['a'], komgaUrl: '', animations: false, collapsed: { gameRadarContainer: true, trendingPillContainer: false, hiddenGemsContainer: false } });
  assert.deepEqual(p.strips, { picks: true, trending: false, gems: false });
  assert.equal(p.animations, false); assert.equal(p.myList.length, 1); assert.equal(p.theme, 'dark');
  assert.ok(normalizePrefs(null).error);
});

test('batch mode only inside a folder with several things, and nested picks are dropped', async () => {
  const { batchEligible, batchPaths } = await import('../renderer/native/format.mjs');
  assert.equal(batchEligible('PC-1', 2, 5), true); assert.equal(batchEligible('PC-1', 1, 5), false); assert.equal(batchEligible('PC-1', 2, 1), false);
  assert.equal(batchEligible('Testing', 1, 3), true); assert.equal(batchEligible('Comics', 0, 3), false);
  assert.deepEqual(batchPaths(['A/B', 'A/B/c', 'A/B/', '/A/D', 'A/Bx', '']), ['A/B', 'A/D', 'A/Bx']);
});

test('trending sets follow the website: four sets, five titles each, most downloaded first', async () => {
  const { trendingSets } = await import('../renderer/native/format.mjs');
  const mk = (n, pc, pcvr, platform) => ({ title: 'T' + n, pc, pcvr, platform, lastDownloadTs: n });
  const week = [...[1, 2, 3, 4, 5, 6, 7].map((n) => mk(n, n, 0, 'pc')), mk(8, 0, 9, 'pcvr')];
  const sets = trendingSets({ week, month: [mk(1, 3, 0, 'pc')] });
  assert.deepEqual(sets.map((s) => s.label), ['PC \u00B7 LAST 7 DAYS', 'PCVR \u00B7 LAST 7 DAYS', 'PC \u00B7 LAST 30 DAYS']);
  assert.deepEqual(sets[0].items.map((x) => x.title), ['T7', 'T6', 'T5', 'T4', 'T3']);
  assert.equal(sets[1].items[0].title, 'T8'); assert.deepEqual(trendingSets({}), []);
});

test('the theme file has every palette the app needs, in colours the page can use', () => {
  const themes = require('../renderer/native/themes.json');
  assert.ok(Object.keys(themes).length >= 20);
  assert.ok(themes.dark && themes.light && themes['blood-moon']);
  const colour = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%]+\))$/i;
  for (const [id, t] of Object.entries(themes)) {
    for (const k of ['bg', 'panel', 'fg', 'dim', 'line', 'accent', 'accent2', 'onAccent']) assert.match(String(t[k]), colour, id + '.' + k + ' = ' + t[k]);
    assert.ok(t.mode === 'dark' || t.mode === 'light', id);
    if (t.radius) assert.match(t.radius, /^[\d.]+px( [\d.]+px){0,3}$/);
  }
  assert.equal(themes.light.mode, 'light'); assert.equal(themes.dark.mode, 'dark');
});

test('comparison lines read like the classic window, for comics and music', async () => {
  const { compareLines, startedLine } = await import('../renderer/native/format.mjs');
  const c = compareLines('comics', { list: { name: 'Batman Collection' }, summary: { total: 100, have: 60, haveByName: 10, missing: 30, bytesMissing: 3e9, maybe: 2, damagedCount: 4, damaged: ['a.cbz', 'b.cbz', 'c.cbz', 'd.cbz'], perSeries: [{ series: 'Batman', count: 20, bytes: 2e9 }] } });
  assert.equal(c[0].tone, 'warn'); assert.match(c[0].text, /You have 70 of 100\. 30 are missing \(2\.8 GB\)\./);
  assert.ok(c.some((l) => /matched by name/.test(l.text))); assert.ok(c.some((l) => /different year/.test(l.text)));
  assert.ok(c.some((l) => /a\.cbz, b\.cbz, c\.cbz, \.\.\./.test(l.text)));
  assert.equal(c[c.length - 1].title, 'Missing by series'); assert.match(c[c.length - 1].text, /Batman: 20 \(1\.9 GB\)/);
  const all = compareLines('comics', { list: { name: 'Marvel' }, summary: { total: 5, have: 5, missing: 0 } });
  assert.equal(all[0].tone, 'ok'); assert.match(all[0].text, /all 5 comics in Marvel/);
  const m = compareLines('music', { summary: { total: 1000, have: 900, missing: 100, bytesMissing: 5e8, albums: { complete: 40, partial: 3, none: 7 }, damaged: 2 } });
  assert.match(m[0].text, /You have 900 of 1,000 tracks\. 100 are missing/); assert.match(m[1].text, /40 complete, 3 partly there, 7 not in your folder/); assert.match(m[2].text, /2 of your files look empty/);
  assert.deepEqual(compareLines('music', null), []);
  assert.match(startedLine('music', { started: 1, files: 10, bytes: 2e9, folder: 'D:\\Music' }), /Started 1 download \(10 tracks, 1\.9 GB\)\. .* arrives? in D:\\Music/);
  assert.match(startedLine('comics', { started: 3, files: 5, bytes: 0, folder: 'x' }), /Started 3 downloads \(5 comics, 0 B\)/);
});

test('the intro plays only after a real first sign-in here, never for someone already signed in, who has seen it, or who has seen it on the website', async () => {
  const { introDecision, normalizePrefs } = await import('../renderer/native/format.mjs');
  // a new member signs in for the first time: plays, and is remembered
  assert.deepEqual(introDecision({ afterSignIn: true }), { play: true, markSeen: true });
  // the window opens with the member already signed in (an existing Companion user): no intro, and it is not offered later either
  assert.deepEqual(introDecision({ afterSignIn: false }), { play: false, markSeen: true });
  // seen in this app before
  assert.deepEqual(introDecision({ afterSignIn: true, seenHere: true }), { play: false, markSeen: false });
  // seen on the website (carried with the synced preferences): no intro, and remembered
  assert.deepEqual(introDecision({ afterSignIn: true, seenOnWebsite: true }), { play: false, markSeen: true });
  // switched off in Settings, or a screenshot run: no intro and nothing remembered
  assert.deepEqual(introDecision({ afterSignIn: true, off: true }), { play: false, markSeen: false });
  assert.deepEqual(introDecision({ afterSignIn: true, quiet: true }), { play: false, markSeen: false });
  assert.deepEqual(introDecision(), { play: false, markSeen: true });
  // the website's flag is read as a strict boolean
  assert.equal(normalizePrefs({ introSeen: true }).introSeen, true);
  for (const v of [false, 'true', 1, null, undefined]) assert.equal(normalizePrefs({ introSeen: v }).introSeen, false);
  assert.equal(normalizePrefs({}).introSeen, false);
});

test('the native window starts the intro only after a sign-in made in it, reads the synced preferences first, and offers the classic switches', () => {
  const fs = require('fs'); const path = require('path');
  const app = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  assert.ok(app.includes('const boot = async (afterSignIn) => {') && app.includes('boot(true); };') && app.includes('useEffect(() => { boot(); }, []);'));
  const boot = app.slice(app.indexOf('const boot = async'), app.indexOf('useEffect(() => { boot(); }, []);'));
  assert.ok(boot.indexOf('api.prefs()') > -1 && boot.indexOf('api.prefs()') < boot.indexOf('introDecision('), 'the preferences are read before the intro is decided');
  assert.ok(boot.includes('seenOnWebsite') && boot.includes("localStorage.setItem('native.lightningSeen', '1')"));
  for (const key of ['minimizeToTrayOnMinimize', 'startWithOsMinimized', 'minimizeToTrayOnClose', 'startWithOsStartup', 'autoUpdate', 'showNotifications', 'autoExtract7z', 'autoHashCheck', 'errorReporting'])
    assert.ok(app.includes("'" + key + "'"), key + ' is in the native Settings');
});

test('update housekeeping files are never listed, and cover art fills the tile only when its shape matches (like the website)', async () => {
  const { isHiddenItem, coverFills, filterAndSort } = await import('../renderer/native/format.mjs');
  assert.equal(isHiddenItem({ name: 'updatePCVR-FTP.txt', isDir: false }), true);
  assert.equal(isHiddenItem({ name: 'updatePC-FTP.txt', isDir: false }), true);
  assert.equal(isHiddenItem({ name: 'Update Game', isDir: true }), false);
  assert.equal(isHiddenItem({ name: 'Epic Fun', isDir: true }), false);
  assert.deepEqual(filterAndSort([{ name: 'updatePCVR-FTP.txt', isDir: false }, { name: 'Epic Fun', isDir: true }]).map((x) => x.name), ['Epic Fun']);
  assert.equal(coverFills(616, 353, 'wide'), true);      // Steam capsule: fills
  assert.equal(coverFills(460, 215, 'wide'), false);  // 2.14:1 is wider than the website's limit, so it stays whole
  assert.equal(coverFills(1000, 1000, 'wide'), false);   // square art stays whole
  assert.equal(coverFills(900, 300, 'wide'), false);     // very wide banner stays whole
  assert.equal(coverFills(600, 900, 'tall'), true);
  assert.equal(coverFills(900, 600, 'tall'), false);
  assert.equal(coverFills(500, 500, 'square'), true);
  assert.equal(coverFills(0, 0, 'wide'), false);
});

test('Newest / Older tags, typo-forgiving search, other-section hint, stubs, quota and comics details', async () => {
  const f = await import('../renderer/native/format.mjs');
  // Newest / Older: only titles that appear with two different builds
  const a = { name: 'Dave the Diver v20260101 -ARMGDDN' }, b = { name: 'Dave the Diver v20260301 -ARMGDDN' }, c = { name: 'Other Game v20260101 -ARMGDDN' }, d = { name: 'No Build Here' };
  const m = f.versionBadges([a, b, c, d]);
  assert.equal(m.get(a), 'older'); assert.equal(m.get(b), 'newest'); assert.equal(m.has(c), false); assert.equal(m.has(d), false);
  assert.equal(f.versionBadges([a, { name: 'Dave the Diver v20260101 -ARMGDDN' }]).size, 0, 'the same build twice is not a newer one');
  assert.equal(f.searchBuildNumber('Game v1.5 -X'), null); assert.equal(f.searchBuildNumber('Game v20260101'), 20260101);
  // typo search: one slip per word of five or more letters
  assert.equal(f.withinOneEdit('spiderman', 'spidermam'), true); assert.equal(f.withinOneEdit('cat', 'cut'), false);
  assert.equal(f.fuzzyMatches("Assassin's Creed Mirage", 'assasins mirage'), true);
  assert.equal(f.fuzzyMatches('Halo Infinite', 'zelda'), false);
  assert.deepEqual(f.searchFuzzy([{ name: 'Cyberpunk 2077' }, { name: 'Hades' }], 'cyberpnk'), [{ name: 'Cyberpunk 2077' }]);
  assert.deepEqual(f.searchFuzzy([{ name: 'Hades' }], 'hade'), [], 'short queries are never guessed at');
  // other sections that also match
  const idx = [{ name: 'Dave the Diver', isDir: true, _remote: 'PC Games' }, { name: 'Dave the Diver v2', isDir: true, _remote: 'Testing' }, { name: 'Dave the Diver v3', isDir: true, _remote: 'Testing' }];
  assert.deepEqual(f.otherSectionMatches(idx, 'dave diver', 'PC Games'), [{ remote: 'Testing', count: 2 }]);
  // stubs
  assert.deepEqual(f.stubNotice('PC Games', 'PC1', { isDir: true, size: 0 }), { message: 'You must download from PCVR server', remote: 'PCVR Games', folder: '', name: '' });
  assert.equal(f.stubNotice('PCVR Games', '', { isDir: true, size: 10 }).message, 'You must download from PC server');
  assert.deepEqual(f.stubNotice('Testing', 'PC', { isDir: true, size: 0, crossRemoteSize: 2048 }), { message: 'You must download from PCVR server', remote: 'Testing', folder: 'PCVR', name: '' });
  assert.equal(f.stubNotice('PC Games', '', { isDir: true, size: 5000 }), null); assert.equal(f.stubNotice('Music', '', { isDir: true, size: 0 }), null); assert.equal(f.stubNotice('PC Games', '', { isDir: false, size: 0 }), null);
  // quota: a game group only when every mirror is used up
  assert.deepEqual([...f.quotaTabs({ 'PC-1': 'at-quota', 'PC-2': 'at-quota', 'PC-3': 'at-quota', 'PCVR-1': 'at-quota', 'PCVR-2': 'healthy', 'PCVR-3': 'at-quota', Comics: 'at-quota' })].sort(), ['Comics', 'PC Games']);
  assert.equal(f.quotaTabs(null).size, 0);
  // comics: proper title, issue and date, and release order inside a series
  const c1 = { name: 'b.cbz', comic: { title: 'Batman', number: '2', date: '2020-02-01' } }, c2 = { name: 'a.cbz', comic: { title: 'Batman', number: '1', date: '2020-01-01' } }, c3 = { name: 'c.cbz', comic: { title: 'Batman', number: '10', date: '2020-01-01' } }, plain = { name: 'z.cbz' };
  assert.deepEqual(f.filterAndSort([c1, c3, c2], { sort: 'name' }).map((x) => x.name), ['a.cbz', 'c.cbz', 'b.cbz']);
  assert.equal(f.comicTitle(c1), 'Batman'); assert.equal(f.comicTitle(plain), 'z.cbz');
  assert.deepEqual(f.comicParts(c1), ['Issue #2', '2020-02-01']); assert.deepEqual(f.comicParts(plain), []);
  assert.equal(f.filterAndSort([c1, plain], { query: 'batman' }).length, 1, 'a comic is found by its proper title');
});

test('the app wires in the watchlist, Newest/Older, typo suggestions, other-section hint, stubs, quota and ComicVine', () => {
  const fs = require('fs'), path = require('path');
  const app = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  const bridge = fs.readFileSync(path.join(__dirname, '..', 'native', 'bridge.js'), 'utf8');
  const pre = fs.readFileSync(path.join(__dirname, '..', 'preload-native.js'), 'utf8');
  for (const piece of ['<${WatchlistModal}', 'Notify me', 'My watchlist', 'versionBadges(found)', "No exact match, closest: ", 'otherSectionMatches(index, query, remote)', 'Search all sections', 'stubNotice(remote, folder, item)', 'Go there', 'quotaTabs(r.data.remoteStatus)', "' quota'", 'cvbadge']) assert.ok(app.includes(piece), piece);
  for (const piece of ["'native:watchlist'", "'native:watchAdd'", "'native:watchRemove'", "'/api/watchlist'", 'comicvine.gamespot.com']) assert.ok(bridge.includes(piece), piece);
  for (const piece of ['watchlist: call', 'watchAdd: call', 'watchRemove: call']) assert.ok(pre.includes(piece), piece);
});

test('publisher collections: members present in the list, total size, and the cover', async () => {
  const f = await import('../renderer/native/format.mjs');
  const items = [{ name: 'Batman Collection', isDir: true, size: 100 }, { name: 'Superman Collection', isDir: true, size: 50 }, { name: 'Other', isDir: true, size: 7 }, { name: 'Spider-Man Collection', isDir: false, size: 9 }];
  const live = [{ id: 'dc', title: 'DC Collection', members: ['Batman Collection', 'Superman Collection', 'Missing One'], art: 'Superman Collection/Superman Vol. 1 (1939)' }, { id: 'x', title: 'Nothing', members: ['Nope'], art: '' }];
  const out = f.bundlesPresent(live, items);
  assert.equal(out.length, 1); assert.deepEqual(out[0].present, ['Batman Collection', 'Superman Collection']); assert.equal(out[0].total, 150);
  assert.ok(out[0].cover.startsWith('/api/collection-cover?remote=Comics&path=Superman%20Collection'));
  assert.equal(f.bundlesPresent(null, items).map((b) => b.id).join(), 'dc', 'built-in bundles are used while the site has none');
});
test('the Comics page shows the publisher collections right under the Komga box', () => {
  const fs = require('fs'), path = require('path');
  const app = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  const lib = app.indexOf("html`<main class=${loud || viewMode === 'list' ? 'list'");
  assert.ok(lib > 0 && app.indexOf('class="komgabox"') > 0 && app.indexOf('class="komgabox"') < lib, 'the Komga box is above the list');
  assert.ok(app.indexOf('${showBundles ? html`<section class="bundles">', lib) === lib + app.slice(lib).indexOf('${showBundles ? html`<section class="bundles">') && app.slice(lib, lib + 400).includes('showBundles'), 'the collections are the first rows INSIDE the scrolling list, so they scroll with it');
  assert.ok(!/\n    \$\{view === 'library' && remote === 'Comics' && !everywhere && !folder && !query && items !== null \? html`<section class="bundles">/.test(app), 'no static copy above the list');
  assert.ok(app.includes('api.comicBundles()') && app.includes('downloadBundle') && app.includes('Download All'));
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'native', 'bridge.js'), 'utf8').includes("'/api/comic-bundles'"));
});

test('a file in a game folder shows the part of its name that tells the pieces apart', async () => {
  const { fileSuffix } = await import('../renderer/native/format.mjs');
  assert.equal(fileSuffix('A Plague Tale - Innocence v4336652 -ARMGDDN.part1.rar'), '.part1.rar');
  assert.equal(fileSuffix('A Plague Tale - Innocence v4336652 -ARMGDDN.part12.rar'), '.part12.rar');
  assert.equal(fileSuffix('Game -ARMGDDN.7z.001'), '.7z.001');
  assert.equal(fileSuffix('Game -ARMGDDN.zip'), '.zip');
  assert.equal(fileSuffix('Setup.exe'), '.exe');
  assert.equal(fileSuffix('archive.part03.rar'), '.part03.rar');
  assert.equal(fileSuffix('No extension at all'), '');
});

test('an absurd ETA is not shown, a sensible one is', async () => {
  const { etaShown } = await import('../renderer/native/format.mjs');
  assert.equal(etaShown('1990010d 0h'), '');
  assert.equal(etaShown('45d 3h'), '');
  assert.equal(etaShown('2h 14m'), '2h 14m');
  assert.equal(etaShown('3d 4h'), '3d 4h');
  assert.equal(etaShown(''), '');
});

test('a paused download does not hold up an update, a running one does', async () => {
  const { isRunningDownload } = await import('../renderer/native/format.mjs');
  assert.equal(isRunningDownload({ status: 'paused' }), false);
  assert.equal(isRunningDownload({ status: 'completed' }), false);
  assert.equal(isRunningDownload({ status: 'downloading' }), true);
  assert.equal(isRunningDownload({ status: 'starting' }), true);
  assert.equal(isRunningDownload(null), false);
});

test('the MiB/s option formats a byte rate', async () => {
  const { formatMiBps } = await import('../renderer/native/format.mjs');
  assert.equal(formatMiBps(58.6 * 1048576), '58.6 MiB/s');
  assert.equal(formatMiBps(5 * 1048576), '5.00 MiB/s');
  const { formatBitsps, speedInUnit } = await import('../renderer/native/format.mjs');
  assert.equal(formatBitsps(125e6), '1 Gbp/s');
  assert.equal(formatBitsps(7.5e6), '60 Mbp/s');
  assert.equal(formatBitsps(0), '');
  // The Downloads heading follows the card's Show MiB/s / Show Mbps switch.
  assert.equal(speedInUnit(125e6, false), '1 Gbp/s');
  assert.equal(speedInUnit(58.6 * 1048576, true), '58.6 MiB/s');
  assert.equal(formatMiBps(120 * 1048576), '120 MiB/s');
  assert.equal(formatMiBps(0), '');
  assert.equal(formatMiBps('x'), '');
});

test('the files a download is working on are listed with their own percent', async () => {
  const { activeFileRows } = await import('../renderer/native/format.mjs');
  const m = { a: { name: 'Half-Life Alyx/a.part1.rar', progress: 47.6, speed: '120 Mbp/s', status: 'downloading' }, b: { name: 'b.part2.rar', progress: 3, status: 'downloading' }, c: { name: 'done.rar', progress: 100, status: 'completed' } };
  const r = activeFileRows(m);
  assert.deepEqual(r.rows.map((x) => [x.name, x.pct]), [['a.part1.rar', 48], ['b.part2.rar', 3]]);
  assert.equal(r.total, 2); assert.equal(r.more, 0);
  const many = {}; for (let i = 0; i < 12; i++) many['k' + i] = { name: 'f' + i, progress: i, status: 'downloading' };
  const big = activeFileRows(many, 8);
  assert.equal(big.rows.length, 8); assert.equal(big.more, 4); assert.equal(big.total, 12);
  assert.deepEqual(activeFileRows(null), { rows: [], more: 0, total: 0 });
  assert.deepEqual(activeFileRows([{ name: 'x', progress: 150, status: 'downloading' }]).rows.map((x) => x.pct), [100]);
});

test('each active file says whether it comes from Google Drive or the gateway', async () => {
  const { activeFileRows } = await import('../renderer/native/format.mjs');
  const r = activeFileRows({ a: { name: 'a.7z.001', progress: 5, status: 'downloading', source: 'drive' }, b: { name: 'b.bat', progress: 5, status: 'downloading', source: 'gateway' }, c: { name: 'c', progress: 5, status: 'downloading' } }).rows;
  assert.deepEqual(r.map((x) => x.source), ['Drive', 'Gateway', '']);
});

test('the Comics panel shows the size of the library next to the count', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  assert.ok(app.includes("tr('The library has {n} comics', { n: Number(t.books || 0).toLocaleString() }) + (Number(t.bytes) > 0 ? ' (' + formatSize(t.bytes) + ')' : '') + '.'"));
});

test('Settings has an Extract folder row and the file list explains small files', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  assert.ok(app.includes("pickFolder('extractFolder')"));
  assert.ok(!app.includes('Small files (under 1 MB)'), 'small files go to Drive now, so the note is gone');
  const main = require('./mainSource')();
  assert.ok(main.includes("'extractFolder',"));
  assert.ok(main.includes('extractTarget(downloadDir)'));
});

test('an empty file is created on the PC without being downloaded', () => {
  const main = require('./mainSource')();
  assert.ok(main.includes("typeof file.size === 'number' && file.size === 0"));
  assert.ok(main.includes('fs.writeFileSync(outputPath, \'\')'));
});

test('each file in the list carries its speed in bytes so the MiB/s toggle can change it too', async () => {
  const { activeFileRows } = await import('../renderer/native/format.mjs');
  const r = activeFileRows({ a: { name: 'a', progress: 5, status: 'downloading', speed: '115 Mbit/s', speedBytes: 14680064 }, b: { name: 'b', progress: 5, status: 'downloading', speed: '' } }).rows;
  assert.deepEqual(r.map((x) => x.bytes), [14680064, 0]);
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  assert.ok(app.includes('mib && r.bytes > 0 ? formatMiBps(r.bytes) : localUnit(r.speed)'));
});

test('Open folder opens the real folder of the download (the album, the series, the unpacked game)', () => {
  const main = require('./mainSource')();
  assert.ok(main.includes("ipcMain.handle('open-folder', async (event, arg) =>"));
  assert.ok(main.includes('src.extractedTo || src.openDir || src.folder'));
  assert.ok(main.includes('folder: download.extractedTo || download.openDir || download.downloadDir'));
  assert.ok(main.includes('download.openDir = commonOpenDir(downloadDir, toComics ? files : null)'));
});

test('a narrow window wraps the tab bar instead of cutting the last tabs off', () => {
  const css = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'native', 'native.css'), 'utf8');
  assert.ok(/header\s*\{[^}]*flex-wrap:\s*wrap/.test(css));
  assert.ok(/header nav\s*\{[^}]*flex-wrap:\s*wrap/.test(css) && /header nav\s*\{[^}]*overflow:\s*visible/.test(css));
});

test('the update prompt counts only running downloads and pauses them, so a paused or restored download is never cancelled by an update', () => {
  const r = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'renderer.js'), 'utf8');
  assert.ok(!r.includes("d.status === 'downloading' || d.status === 'paused'"), 'paused downloads no longer count as in progress');
  assert.ok(!r.includes('Updating now will abandon these downloads'));
  assert.equal((r.match(/await api\.pauseDownload\(d\.id\);/g) || []).length >= 2, true);
  const prompt = r.slice(r.indexOf('autoInstallUpdatesOnStartup'), r.indexOf('autoInstallUpdatesOnStartup') + 2200);
  assert.ok(!prompt.includes('api.cancelDownload'), 'Update Now no longer cancels');
});

test('narrow windows get smaller tabs so the tab bar fits on one or two rows', () => {
  const css = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'native', 'native.css'), 'utf8');
  assert.ok(/@media \(max-width: 1100px\) \{ header \{[^}]*\} \.brand \{[^}]*\} header nav \.tab \{[^}]*font-size: 13px/.test(css));
  assert.ok(/@media \(max-width: 900px\) \{ header nav \{ flex-basis: 100%; order: 3; \} header nav \.tab \{[^}]*font-size: 12px/.test(css));
});

test('number settings keep what you type until you press Enter, click away or use the arrows (they used to snap back while typing)', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  assert.ok(app.includes('function NumField({ value, min, max, onCommit, style, step, label })'));
  assert.ok(app.includes('onInput=${(e) => setDraft(e.target.value)}') && app.includes("if (e.key === 'Enter') e.target.blur();"));
  assert.ok(app.includes('<${NumField} min=${min} max=${max} value=${Number(s[key]) || 0} onCommit=${(n) => save({ [key]: n })} />'));
  assert.ok(!/type="number" min=\$\{min\} max=\$\{max\} value=\$\{Number\(s\[key\]\)/.test(app), 'the controlled box is gone');
});

test('clicking a box of the request flow filters the requests list (category sets the category, status sets the status, Requests clears both)', () => {
  const a = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'native', 'admin.mjs'), 'utf8');
  assert.ok(a.includes('<${LiveMap} kind="requests" data=${stats} onOpen=${flowClick} />'));
  assert.ok(a.includes("if (kind === 'reqCat') { setCategory(key); setStatus(''); setOpenReq(null); return true; }"));
  assert.ok(a.includes("if (kind === 'reqStatus') { setStatus(key); setCategory(''); setOpenReq(null); return true; }"));
  assert.ok(a.includes("if (kind === 'reqAll') { setCategory(''); setStatus(''); setOpenReq(null); return true; }"));
  assert.ok(a.includes('byWho.filter((r) => r.category === category)') && a.includes('<label>Category <select'));
  // A changed filter closes the open request, so it never sits pinned above a list it is not in.
  assert.ok(a.includes('setCategory(e.target.value); setOpenReq(null);') && a.includes('setStatus(e.target.value); setOpenReq(null);'));
});

test('hand-made themes load from their own files, which the theme generator never rewrites', () => {
  const fs = require('fs'), path = require('path');
  const dir = path.join(__dirname, '..', 'renderer', 'native');
  const app = fs.readFileSync(path.join(dir, 'app.mjs'), 'utf8');
  assert.ok(app.includes("import('./themes-custom.json', { with: { type: 'json' } })"));
  assert.ok(fs.readFileSync(path.join(dir, 'index.html'), 'utf8').includes('<link rel="stylesheet" href="themes-custom.css">'));
  const custom = JSON.parse(fs.readFileSync(path.join(dir, 'themes-custom.json'), 'utf8'));
  assert.deepEqual(Object.keys(custom), ['harbor', 'loud-type']);
  // Harbor is for everyone and the default from 6.9.0: first in the menu, no staff lock, old-default members moved once, other choices kept
  const modes = fs.readFileSync(path.join(dir, 'themeMode.mjs'), 'utf8');   // the menu labels live with the viewing modes (test/themeMode.test.js checks the order)
  assert.ok(modes.includes("k === 'harbor' ? 'Harbor (default)'") && modes.includes("k === 'dark' ? 'Classic'") && modes.includes("dark: 'harbor'"));
  assert.ok(!app.includes("k !== 'harbor' || admin") && !app.includes('(!!admin || staffOk)'));
  assert.ok(app.includes("const DEFAULT_THEME = 'harbor';") && app.includes("if (!t || t === 'dark') localStorage.setItem('native.theme', DEFAULT_THEME);"));
  assert.ok(app.includes("p.theme !== 'dark' && themeKeyOk(p.theme)"), "the website's default does not override Harbor");
  const gen = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'extract_themes.py'), 'utf8');
  assert.ok(!gen.includes('themes-custom'), 'the generator does not touch the custom files');
});

test('the theme kit page uses the same markup classes as the app and has the file loaders', () => {
  const fs = require('fs'), path = require('path');
  const kit = fs.readFileSync(path.join(__dirname, '..', 'tools', 'theme-kit', 'preview.html'), 'utf8');
  for (const c of ['banner-actions', 'topbar', 'subbar', 'drow', 'dfile', 'sgroup', 'wikitoc', 'cbtns']) assert.ok(kit.includes(c), c);
  assert.ok(kit.includes('id="kitjson"') && kit.includes('id="kitcss"'));
  assert.ok(kit.includes("dataset.theme = id"));
});

test('small windows compact the title strip, bars and notices so the list keeps room', () => {
  const css = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'native', 'native.css'), 'utf8');
  const i = css.indexOf('@media (max-width: 1100px), (max-height: 760px) {');
  assert.ok(i > 0, 'the compact rules are there');
  const block = css.slice(i);
  for (const piece of ['.banner { margin: 6px 12px 0; padding: 4px 12px !important;', '.banner p { display: none; }', '.banner-text { text-align: left;', '.subbar { padding: 3px 12px 4px;', '.notice, .notice.soft {', '.komgabox { margin: 4px 12px;']) assert.ok(block.includes(piece), piece);
});

test('tiles scale with the window height and scrolling settles on a whole row', () => {
  const css = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'native', 'native.css'), 'utf8');
  assert.ok(css.includes('.grid { grid-template-columns: repeat(auto-fill, minmax(clamp(110px, 22vh, 170px), 1fr)); scroll-snap-type: y proximity;'));
  assert.ok(css.includes('.grid.wide { grid-template-columns: repeat(auto-fill, minmax(clamp(150px, 30vh, 230px), 1fr)); }'));
  assert.ok(css.includes('.grid > .card { scroll-snap-align: start; }'));
});

test('the very smallest window shows covers as thumbnails beside the title, so several titles fit', () => {
  const css = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'native', 'native.css'), 'utf8');
  const i = css.indexOf('@media (max-height: 640px) {');
  assert.ok(i > 0);
  const b = css.slice(i);
  assert.ok(b.includes('.grid > .card { display: grid; grid-template-columns: 70px minmax(0, 1fr);'));
  assert.ok(b.includes('aspect-ratio: auto; height: auto; min-height: 72px;'));
  assert.ok(b.includes('-webkit-line-clamp: 1;') && b.includes('minmax(300px, 1fr)'));
});

test('the admin Requests table has a Comments button that opens the thread with an add box', () => {
  const a = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'native', 'admin.mjs'), 'utf8');
  assert.ok(a.includes('function RequestThread({ req, onClose, act })'));
  assert.ok(a.includes('await api.thread(req.id)') && a.includes('await api.comment(req.id, m)'));
  assert.ok(a.includes('onClick=${() => onComments(r)}>') && a.includes('onComments=${setOpenReq}') && a.includes('Comments${c.unread') && a.includes('setUnseenOnly') && a.includes('unseenOf(r) > 0'));
  assert.ok(a.includes('<${RequestThread} key=${openReq.id} req=${all.find((x) => x.id === openReq.id) || openReq} act=${act}'));
});

test('Go there on a stub carries the game name so the other section opens on that game, not its root', () => {
  const f = require('../renderer/native/format.mjs');
  assert.equal(f.stubNotice('PC Games', '', { isDir: true, size: 0, name: 'Some Game v1.2 -ARMGDDN' }).name, 'Some Game v1.2 -ARMGDDN');
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  assert.ok(app.includes('if (st.name) setQuery(st.name)'));
});

test('the first entry of a request thread lists everything in the request', async () => {
  const a = await import('../renderer/native/adminFormat.mjs');
  const rows = a.requestRows([{ id: 5, gameTitle: 'Some Game', username: 'bob', category: 'PC', status: 'pending', createdAt: '2026-11-19T19:30:00Z', notes: 'v2 please', gameUrl: 'https://store.steampowered.com/app/1', steamAppId: '1', requestType: 'new', existingFolder: '', adminNotes: 'checking', allRequesters: [{ username: 'bob' }, { username: 'amy' }] }]);
  assert.equal(rows[0].raw.notes, 'v2 please');
  const lines = Object.fromEntries(a.requestInfoLines(rows[0].raw));
  assert.equal(lines.Title, 'Some Game'); assert.equal(lines.Link, 'https://store.steampowered.com/app/1'); assert.equal(lines.Notes, 'v2 please');
  assert.equal(lines['Staff notes'], 'checking'); assert.ok(lines['Asked for by'].startsWith('2 members')); assert.ok(!('Existing folder' in lines));
  assert.deepEqual(a.requestInfoLines(null), []);
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'native', 'admin.mjs'), 'utf8');
  assert.ok(src.includes('class="msg reqinfo"') && src.includes('requestInfoLines(req.raw'));
});

test('the admin access page shows only the list chosen in the box, with counts, and Add uses the same list', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'native', 'admin.mjs'), 'utf8');
  assert.ok(src.includes('rows.filter((r) => r.list === list)'));
  assert.ok(src.includes("(eff.channelAdminIds || []).length}</option>"));
  assert.ok(src.includes("act('accessAdd', { list, id: id.trim() })"));
});

test('the Downloads tab shows time elapsed next to the ETA: running ones count up, finished ones stop, paused ones show nothing (DMP, Nov 21)', async () => {
  const { elapsedShown } = await import('../renderer/native/format.mjs');
  const t0 = Date.parse('2026-11-21T01:00:00.000Z');
  const run = (status, extra = {}) => ({ status, startTime: '2026-11-21T01:00:00.000Z', ...extra });
  assert.equal(elapsedShown(run('in_progress'), t0 + 42 * 1000), '42s');
  assert.equal(elapsedShown(run('downloading'), t0 + (5 * 60 + 12) * 1000), '5m 12s');
  assert.equal(elapsedShown(run('starting'), t0 + (3600 + 125) * 1000), '1h 02m 05s');
  assert.equal(elapsedShown(run('completed', { endTime: '2026-11-21T01:07:03.000Z' }), t0 + 99999999), '7m 03s');   // stops at the end time
  assert.equal(elapsedShown(run('completed'), t0 + 5000), '');                    // finished with no end time: nothing rather than a wrong number
  assert.equal(elapsedShown(run('paused'), t0 + 5000), '');                       // paused or restored after a restart: the clock would include the time the app was closed
  assert.equal(elapsedShown({ status: 'in_progress' }, t0), '');                   // no start
  assert.equal(elapsedShown(run('in_progress', { startTime: 'not a date' }), t0), '');
  assert.equal(elapsedShown(null), '');
  assert.equal(elapsedShown(run('in_progress'), t0 - 5000), '0s');               // a clock a little behind never shows a negative time
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  assert.ok(app.includes("elapsedShown(d) ? 'Elapsed ' + elapsedShown(d) : '', etaShown(d.eta)"));
  const bridge = require('fs').readFileSync(require('path').join(__dirname, '..', 'native', 'bridge.js'), 'utf8');
  assert.ok(bridge.includes("startTime: d.startTime || '', endTime: d.endTime || ''"));
});

test('the Downloads tab shows the bytes written so far, not only the finished files (007 First Light read "32% . 3.9 MB of 43.4 GB", DMP Nov 21)', () => {
  const fs = require('fs'), path = require('path');
  const main = require('./mainSource')();
  const bridge = fs.readFileSync(path.join(__dirname, '..', 'native', 'bridge.js'), 'utf8');
  assert.ok(main.includes('download.bytesSoFar = bytesSoFar;'));
  assert.ok(bridge.includes("downloadedSize: Math.max(Number(d.downloadedSize) || 0, Number(d.bytesSoFar) || 0),"));
  // the internal completed-bytes counter that decides when a download is finished is left alone
  assert.ok(main.includes("const isByteComplete = totalSize > 0 && downloadedSize >= totalSize;"));
});

test('a saved sign-in the site refuses (401) sends the member back to the sign-in screen', () => {
  const fs = require('fs'), path = require('path');
  const app = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  assert.ok(app.includes("r.error.kind === 'auth' || r.error.status === 401"));
  assert.ok(app.includes('Your sign-in expired. Sign in again to carry on.'));
});

test('Harbor download cards find their art for PC, PCVR and the other sections without saving it', () => {
  const fs = require('fs'), path = require('path');
  const app = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  const bridge = fs.readFileSync(path.join(__dirname, '..', 'native', 'bridge.js'), 'utf8');
  const main = require('./mainSource')();
  const fmt = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'format.mjs'), 'utf8');
  assert.ok(fmt.includes('d.resumeRemote') && app.includes('collectionCoverPath(w.group, w.folder'));
  assert.ok(bridge.includes('resumeRemote: d.resumeRemote') && main.includes('resumeRemote: (download.resume'));
});

test('generated box art from the site is a site cover (Nov 29 2026)', () => {
  const { coverRoute } = require('../native/coverPath');
  assert.deepStrictEqual(coverRoute('/api/generated-art/4001890/card.jpg?v=12'), { kind: 'site', path: '/api/generated-art/4001890/card.jpg?v=12' });
  assert.equal(coverRoute('/api/generated-art/../../etc/card.jpg'), null);
  assert.equal(coverRoute('https://www.armgddnbrowser.com/api/generated-art/4001890/card.jpg').kind, 'direct');
});

test('Testing folders with unknown size and no opposite copy are not redirected', async () => {
  const f = await import('../renderer/native/format.mjs');
  assert.equal(f.stubNotice('Testing', 'PC', { isDir: true, size: 0, name: 'KovaaKs' }), null);
  assert.equal(f.stubNotice('Testing', 'PCVR', { isDir: true, size: 0 }), null);
});
