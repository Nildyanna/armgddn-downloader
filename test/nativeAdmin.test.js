const test = require('node:test'); const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

test('admin formatting helpers', async () => {
  const f = await import('../renderer/native/adminFormat.mjs');
  assert.equal(f.labelOf('globalStreamQueueLength'), 'Global Stream Queue Length'); assert.equal(f.labelOf('last_error'), 'Last Error');
  assert.equal(f.formatUptime(90 * 60000), '1h 30m'); assert.equal(f.formatUptime(26 * 3600000), '1d 2h'); assert.equal(f.formatUptime(-1), '');
  assert.equal(f.formatCell(null), ''); assert.equal(f.formatCell(true), 'Yes'); assert.equal(f.formatCell(12345), '12,345'); assert.equal(f.formatCell(['a', 'b']), 'a, b'); assert.equal(f.formatCell([{ a: 1 }, { b: 2 }]), '2 items');
  assert.ok(f.formatCell('x'.repeat(200)).endsWith('...') && f.formatCell('x'.repeat(200)).length === 90);
  assert.deepEqual(f.tableColumns([{ id: 1, name: 'a', meta: { x: 1 } }, { id: 2, extra: 'y', tags: ['t'] }]), ['id', 'name', 'extra', 'tags'], 'nested objects are skipped');
  assert.equal(f.tableColumns([{ a: 1, b: 2, c: 3 }], 2).length, 2);
  assert.deepEqual(f.adminTabs('owner', true).map((t) => t[0]), ['overview', 'analytics', 'collections', 'reliability', 'review', 'system', 'activity', 'missing', 'ipbans', 'access', 'console', 'controls', 'queue', 'requests', 'audit']);
  assert.deepEqual(f.adminTabs('admin', false).map((t) => t[0]), ['overview', 'analytics', 'collections', 'reliability']);
  assert.deepEqual(f.adminTabs('admin', true).map((t) => t[0]), ['overview', 'analytics', 'collections', 'reliability', 'queue', 'requests', 'audit']);
  assert.deepEqual(f.adminTabs('user', false), []); assert.deepEqual(f.adminTabs(undefined, false), []);
  const cards = f.statCards({ uptimeMs: 3600000, overhead: { level: 'ok', eventLoopMeanMs: 3, eventLoopP99Ms: 9, rssMb: 410 }, concurrency: { activeTotalStreams: 12, maxGlobalRcloneStreams: 40, globalStreamQueueLength: 0, peaksSinceBoot: { globalStreamQueueLength: 5 } }, api: { uniqueDownloads: 99, auth: { success: 7, failure: 1 } } });
  assert.equal(cards.find((c) => c.label === 'Uptime').value, '1h 0m'); assert.equal(cards.find((c) => c.label === 'Active streams').hint, 'limit 40'); assert.equal(cards.find((c) => c.label === 'Logins').hint, '1 failed');
  assert.deepEqual(f.statCards(null), []);
  const dv = f.dockValues({ overhead: { level: 'ok', eventLoopMeanMs: 3, eventLoopP99Ms: 9, eventLoopMaxMs: 40 }, concurrency: { globalStreamQueueLength: 2, heldRedirectCount: 1, appQueuedDownloads: 4, activeTotalStreams: 7, userActiveStreamsUsers: 3 }, appProgressActive: { activeStreams: 12, activeUsers: 5, totalBytesPerSec: 25000000 }, appProgressRecent: { activeStreams: 14, activeUsers: 5 } });
  assert.equal(dv.overhead, 'ok'); assert.equal(dv.loop, '3/9'); assert.equal(dv.streams, '12/14'); assert.equal(dv.users, '5'); assert.equal(dv.queue, '7'); assert.equal(dv.queueBreakdown, 'Global 2 · Held 1 · App 4'); assert.equal(dv.speed, '200 Mbit/s');
  assert.equal(f.dockValues({}).queue, '0'); assert.equal(f.dockValues({ appProgressActive: { totalBytesPerSec: 250000000 } }).speed, '2.00 Gbit/s');
  assert.equal(f.dockValues({ concurrency: { activeTotalStreams: 6 } }).streams, '6', 'falls back to the concurrency count when the app progress has none');
  assert.deepEqual(f.statusSummary({ components: [{ id: 'a', status: 'ok' }] }), { text: 'OK', state: 'ok', bad: [], down: false });
  const ss = f.statusSummary({ components: [{ id: 'a', status: 'ok' }, { id: 'b', status: 'degraded', label: 'B' }, { id: 'c', status: 'down' }] }); assert.equal(ss.text, 'OUTAGE (2)'); assert.equal(ss.state, 'down');
  assert.equal(f.statusSummary({ components: [{ id: 'b', status: 'degraded' }] }).text, 'Issue (1)'); assert.equal(f.statusSummary(null).text, 'OK');
  let hist = []; for (let i = 0; i < 5; i++) hist = f.pushSample(hist, i, 1000 * i, 2500); assert.deepEqual(hist.map((x) => x.v), [2, 3, 4], 'older than the window is dropped'); assert.equal(f.pushSample([], 'x', 1).length, 0);
  assert.equal(f.sparkPoints([{ t: 0, v: 1 }]), ''); assert.equal(f.sparkPoints([{ t: 0, v: 5 }, { t: 1000, v: 5 }]).split(' ').length, 2); assert.ok(f.sparkPoints([{ t: 0, v: 0 }, { t: 1800000, v: 10 }]).endsWith('100.00,1.00'));
  const ds = f.detailSections('streams', { streams: [{ user: 'u', filename: 'f', remote: 'PC-1', path: 'a', userStreams: 2, perFileStreams: 1, capExceeded: true }], mirrorLoad: { 'PC-2': { activeStreams: 3, status: 'healthy' }, 'PC-1': { activeStreams: 1, status: 'at-quota' } } });
  assert.equal(ds[0].rows[0].overCap, 'YES'); assert.equal(ds[0].rows[0].location, 'PC-1/a'); assert.deepEqual(ds[1].rows.map((r) => r.mirror), ['PC-1', 'PC-2']);
  assert.equal(f.detailSections('queue', { queue: { global: [{ user: 'x', position: 1 }] } })[1].rows[0].user, 'x'); assert.equal(f.detailSections('queue', {}).length, 4);
  assert.deepEqual(f.detailSections('speed', { users: [{ user: 'a', bytesPerSec: 0 }, { user: 'b', bytesPerSec: 2097152 }, { user: 'c', bytesPerSec: 1048576 }] })[0].rows.map((r) => r.user), ['b', 'c']);
  assert.equal(f.detailSections('nonsense', {}).length, 0);
  const pts = f.sparkPoints([{ t: 0, v: 1 }, { t: 60000, v: 9 }]).split(' '); assert.ok(pts[1].startsWith('100.00,'), 'a short history still spreads across the whole graph');
  assert.ok(!f.sparkPoints([{ t: 0, v: 1 }, { t: 1000, v: 2 }]).includes('NaN'));
  assert.deepEqual(f.uptimeRows([{ label: 'Website (browser)', d1: 100, d7: 99.123, d30: null }]), [{ service: 'Website', last24h: '100%', last7days: '99.12%', last30days: '-' }]);
  assert.deepEqual(f.outageRows([{ label: 'Gateway', level: 'down', start: 'x', lengthMs: 120000, ongoing: true }]), [{ service: 'Gateway', type: 'Down', started: 'x', length: '2m (ongoing)' }]);
  const du = f.dailyUptime([{ day: '2026-11-18T00:00:00Z', pct: 100 }, { day: '2026-11-19T00:00:00Z', pct: 95 }, { day: '2026-11-20T00:00:00Z', pct: 50 }, { day: '2026-11-21', pct: null }]);
  assert.deepEqual(du.colors, ['#4ade80', '#fb923c', '#ef4444', 'transparent']); assert.equal(du.labels[0], '11-18');
  const cc = f.collectionCards({ today: 3, d7: 20, d30: 90, allTime: 500, users30d: 12, usersAll: 40, repeatUsers: 8, itemsPerAction: 2.5, tracks: { d30: 300, allTime: 1200 } }, 'Music');
  assert.equal(cc.find((c) => c.label === 'Last 30 days').hint, 'albums'); assert.equal(cc.find((c) => c.label === 'Tracks, 30 days').hint, 'all time 1,200'); assert.equal(f.collectionCards({}, 'Comics').length, 0);
  assert.deepEqual(f.collectionDaily({ daily: [{ day: '2026-11-01', items: 4 }] }), { labels: ['11-01'], values: [4] });
  assert.deepEqual(f.arraySeries([5, 6], ['a', 'b', 'c']), { labels: ['a', 'b', 'c'], values: [5, 6, 0] });
  assert.deepEqual(f.requestsSummary([{ category: 'Music', status: 'pending', n: 4 }, { category: 'Music', status: 'completed', n: 1 }]), [{ category: 'Music', status: 'pending', requests: 4 }, { category: 'Music', status: 'completed', requests: 1 }]);
  const rep = { headline: { totalEvents: 1234, today: 5, thisWeek: 40, thisMonth: 160, totalUsers: 90, users7d: 20, users30d: 50, catalogTotal: 300, catalog30d: 120, redownloadRate: 12 }, growth: { retentionBase: 10, retentionReturned: 4 } };
  const ac = f.analyticsCards(rep); assert.equal(ac.find((c) => c.label === 'Downloads, all time').value, '1,234'); assert.equal(ac.find((c) => c.label === '30-day retention').value, '40%'); assert.equal(ac.find((c) => c.label === 'Re-download rate').value, '12%');
  assert.deepEqual(f.dailySeries([{ day: '2026-11-18', downloads: 7 }]), { labels: ['11-18'], values: [7] });
  assert.equal(f.hourSeries([{ hour: 3, n: 9 }]).values[3], 9); assert.equal(f.hourSeries([]).values.length, 24); assert.equal(f.dowSeries([{ dow: 2, n: 4 }]).values[2], 4); assert.equal(f.dowSeries([]).labels[0], 'Sun');
  const hg = f.heatmapGrid([{ dow: 1, hour: 20, n: 50 }, { dow: 9, hour: 1, n: 5 }]); assert.equal(hg.grid[1][20], 50); assert.equal(hg.max, 50); assert.equal(hg.grid.length, 7);
  assert.deepEqual(f.loyaltyRows({ t1: 5, t3: 2 }).map((r) => r.n), [5, 0, 2, 0, 0]);
  assert.deepEqual(f.topRows([{ title: 'A', total: 10 }, { title: 'B', total: 5 }], 'title', 'total'), [{ label: 'A', value: 10, pct: 100 }, { label: 'B', value: 5, pct: 50 }]); assert.deepEqual(f.topRows(null, 'a', 'b'), []);
  assert.deepEqual(f.moverRows([{ title: 'X', recent_n: 9, prior_n: 3, pct_change: 200 }]), [{ title: 'X', now: 9, before: 3, change: '+200%' }]);
  for (const a of ['resetQuota', 'restartServer', 'banIp', 'unbanIp', 'requestStatus', 'clearMissing', 'accessAdd', 'accessRemove', 'banUser', 'reloadOverrides', 'addCover', 'addTrailer', 'refetchArt', 'resetApiStats', 'resetDownloadCache', 'autofixArt', 'requestDelete']) { const c = f.confirmText(a, { ip: '1.2.3.4', id: 5, title: 'T', status: 'approved', gameKey: 'k' }); assert.ok(c && c.title && c.text && c.ok, a); }
  assert.equal(f.confirmText('somethingElse'), null); assert.ok(f.confirmText('accessAdd', { id: '123456', list: 'channel' }).text.includes('full admin')); assert.ok(f.confirmText('addCover', { title: 'Halo', coverUrl: 'https://x/y.jpg' }).text.includes('https://x/y.jpg'));
  assert.ok(f.confirmText('banIp', { ip: '1.2.3.4' }).text.includes('1.2.3.4')); assert.ok(f.confirmText('requestStatus', { id: 5, title: 'Halo', status: 'rejected' }).text.includes('"rejected"'));
  const miss = { count: 2, trailerCount: 1, trailerUnavailableCount: 3, totalUniqueGames: 10, gamesWithStatus: [{ gameKey: 'PC1/Halo', cleanTitle: 'Halo', missingCover: true, missingTrailer: false }, { gameKey: 'PC1/Doom', cleanTitle: 'Doom', missingCover: false, missingTrailer: true }] };
  assert.equal(f.missingCards(miss)[1].hint, '3 marked unavailable'); assert.deepEqual(f.missingCards(null), []);
  assert.deepEqual(f.missingRows(miss, { what: 'cover' }).map((r) => r.title), ['Halo']); assert.deepEqual(f.missingRows(miss, { what: 'trailer' }).map((r) => r.title), ['Doom']);
  assert.deepEqual(f.missingRows(miss, { query: 'do' }).map((r) => r.title), ['Doom']); assert.equal(f.missingRows(miss).length, 2); assert.equal(f.missingRows(null).length, 0);
  assert.deepEqual(f.remoteRows({ remotes: [{ name: 'PC-1', status: 'healthy', lastStatusAt: null, errorDetail: { failureCount: 2 } }] }), [{ name: 'PC-1', status: 'healthy', lastChecked: '', lastError: '', failures: 2 }]);
  const reqs = [{ id: 1, gameTitle: 'A', username: 'u', status: 'pending', createdAt: 'x', popularity: 3 }, { id: 2, gameTitle: 'B', status: 'completed', processedBy: 'dmp', processedAt: 'y' }, { id: 3, gameTitle: 'C', linkedTo: 1, processedBy: 'dmp' }];
  assert.equal(f.requestRows(reqs).length, 2, 'merged duplicates are not listed twice');
  assert.deepEqual(f.requestRows(reqs, { audit: true }).map((r) => r.id), [2]); assert.equal(f.requestRows(reqs, { audit: true, processedBy: 'nobody' }).length, 0);
});

test('admin actions are a fixed list, validated, each behind a confirmation, and only for owners and admins', () => {
  const bridge = read('native', 'bridge.js'), app = read('renderer', 'native', 'app.mjs'), view = read('renderer', 'native', 'admin.mjs');
  const block = bridge.slice(bridge.indexOf('const ADMIN_GET'), bridge.indexOf("// The publisher collections"));
  for (const route of ['/api/admin/stats', '/api/admin/system-details', '/api/admin/user-activity', '/api/admin/queue', '/api/admin/requests', '/api/admin/missing-covers', '/api/admin/report-data', '/api/admin/report-collections', '/api/admin/status-report']) assert.ok(block.includes("'" + route + "'"), route);
  assert.ok(block.includes('Unknown admin page') && block.includes('A-Za-z_ -'));
  const acts = bridge.slice(bridge.indexOf("ipcMain.handle('native:adminDo'"), bridge.indexOf("// The publisher collections"));
  for (const a of ['resetQuota', 'restartServer', 'banIp', 'unbanIp', 'requestStatus', 'clearMissing', 'accessAdd', 'accessRemove', 'banUser', 'reloadOverrides', 'addCover', 'addTrailer', 'refetchArt', 'resetApiStats', 'resetDownloadCache', 'autofixArt', 'requestDelete', 'requesterLink']) assert.ok(acts.includes("case '" + a + "'"), a);
  assert.ok(acts.includes('Unknown admin action') && acts.includes('A-Fa-f') || acts.includes('a-fA-F'));
  // The only delete is the owner's request delete, behind its own confirmation; nothing else deletes or writes freely.
  assert.ok(!/api\.put\(/.test(acts) && (acts.match(/api\.del\(/g) || []).length === 1 && /case 'requestDelete': \{[^}]*api\.del\(`\/api\/admin\/requests\/\$\{id\}`/.test(acts), 'only the owner request delete');
  assert.ok(view.includes('useAdminAction') && view.includes('confirmText(') && view.includes('api.adminDo('), 'every action goes through the confirmation');
  assert.ok(!/api\.adminDo\(/.test(view.replace(/const r = await api\.adminDo\(action, args\);/, '')), 'adminDo is only called from the confirmation step');
  assert.ok(app.includes("a.data.role === 'owner' || a.data.role === 'admin'") && app.includes("view === 'admin' && admin"), 'the tab and the page need the role the site reported');
  assert.ok(view.includes('export function AdminView') && view.includes('adminTabs('));
  assert.ok(read('preload-native.js').includes("adminGet: call('native:adminGet')"));
});

test('the owner dock is for owners only, polls like the website widget and opens the same places', () => {
  const dock = read('renderer', 'native', 'ownerDock.mjs'), app = read('renderer', 'native', 'app.mjs'), bridge = read('native', 'bridge.js');
  assert.ok(app.includes("admin && admin.role === 'owner' ? html`<${OwnerDock}"), 'only owners get it');
  assert.ok(app.indexOf('<${OwnerDock}') > app.indexOf('<${WhatsNewBox} entry=${whatsNew}'), 'the dock is the last row of the window, under the What\'s New box, so nothing is covered');
  assert.ok(!read('renderer', 'native', 'native.css').includes('.ownerdock { position: fixed') && !dock.includes('dockspace'), 'no overlay and no blank spacer');
  assert.ok(dock.includes('setInterval(poll, 5000)') && dock.includes("api.adminGet('stats'") && dock.includes("api.adminGet('siteStatus'"));
  for (const piece of ["setDetail('streams')", "setDetail('users')", "setDetail('speed')", "setDetail('queue')", 'setStatusOpen(true)', 'onOpenAnalytics']) assert.ok(dock.includes(piece), piece);
  assert.ok(app.includes("setAdminStart({ tab: 'analytics'") && read('renderer', 'native', 'admin.mjs').includes('initialTab'));
  assert.ok(bridge.includes("siteStatus: '/api/status'") && bridge.includes("refetchStatus: '/api/admin/refetch-all-game-art/status'") && bridge.includes("case 'refetchArt'"));
});

test('the owner view toggle is a setting that hides the owner pages and the dock, and only owners have it', () => {
  const app = read('renderer', 'native', 'app.mjs');
  assert.ok(app.includes("localStorage.getItem('native.ownerViewOff') === '1'") && app.includes("localStorage.setItem('native.ownerViewOff'"));
  assert.ok(app.includes("const admin = ownerViewOff && realAdmin && realAdmin.role === 'owner' ? null : realAdmin;"), 'the pages see no admin when the owner view is off');
  assert.ok(app.includes("const ownerToggle = realAdmin && realAdmin.role === 'owner' ?"), 'only an owner is offered the switch');
  assert.ok(app.includes('Owner view: show the Admin tab and the status dock') && app.includes('ownerToggle=${ownerToggle}'));
});

test('long single-column pages scroll inside their own box so the dock stays at the bottom of the window', () => {
  const css = read('renderer', 'native', 'native.css');
  assert.ok(css.includes('.shell > main.settings, .shell > main.adminpage { flex: 1; min-height: 0; overflow-y: auto;'), 'Settings, Tools and Admin are scroll boxes');
  assert.ok(css.includes('.ownerdock { position: relative; flex: none;'), 'the dock is the last row, not an overlay');
  assert.ok(css.includes('.shell:has(.ownerdock) .toast'), 'the toast lifts clear of the dock');
});

test('the Admin view does not also draw the library list underneath it', () => {
  const app = read('renderer', 'native', 'app.mjs');
  assert.ok(app.includes(" : view === 'admin' ? '' : view === 'downloads' ? html`<${DownloadsView}"), 'admin is one of the views in the page chain, so the library fragment is not the fallback for it');
});

test('usage cards show totals, all-time and the cache', async () => {
  const f = await import('../renderer/native/adminFormat.mjs');
  const cards = f.usageCards({ api: { browseRequests: 5, remotesRequests: 2, downloadManifestRequests: 3, uniqueDownloads: 4 }, apiAllTime: { browseRequests: 50, uniqueDownloads: 40 }, downloadCache: { enabled: true, totalBytes: 2048, maxBytes: 1048576, totalEntries: 2, activeEntries: 0 } });
  assert.equal(cards[0].value, '10'); assert.equal(cards[0].hint, 'all time 50'); assert.ok(cards[1].hint.includes('all time 40')); assert.equal(cards[2].value, '2.0 KB'); assert.deepEqual(f.usageCards(null), []);
});

test('member rows show the @name, or the ID when there is none, and carry what a click copies', async () => {
  const f = await import('../renderer/native/adminFormat.mjs');
  const rows = f.userRows([{ userId: 11, username: 'pat', downloads: 10 }, { userId: 22, username: null, downloads: 5 }, { userId: 33, username: '@kim', downloads: 1 }], 'downloads');
  assert.deepEqual(rows.map((r) => [r.label, r.copy, r.value]), [['@pat', '@pat', 10], ['22', '22', 5], ['@kim', '@kim', 1]]);
  assert.equal(rows[0].pct, 100);
});

test('every bar of a chart carries its number', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'native', 'admin.mjs'), 'utf8');
  assert.ok(!src.includes('n <= 16 ? html`<span class="bval">'));
  assert.ok(src.includes("'bval' + (n > 20 ? ' dense' : '')"));
});

test('a request card carries the same details as the website list, and the /warn line', async () => {
  const f = await import('../renderer/native/adminFormat.mjs');
  const c = f.requestCard({ id: 7, gameTitle: 'Boxing Underdog', category: 'Music', status: 'pending', username: 'NotNitr0', telegramId: '123456', popularity: 7, allRequesters: [{ username: 'a' }, { username: 'b' }],
    requestType: 'update', existingFolder: 'Boxing Underdog v1', gameUrl: 'https://store.steampowered.com/app/1', notes: 'please', decisionReason: 'ok', possibleGame: 'Steam game', unreadCount: 3, unreadNonSystemCount: 1, createdAt: '2026-10-31T19:21:00Z' });
  assert.equal(c.pop, 7); assert.equal(c.extra, 6); assert.equal(c.isUpdate, true); assert.equal(c.handle, '@NotNitr0'); assert.equal(c.unread, 3);
  assert.equal(c.existing, 'Boxing Underdog v1'); assert.equal(c.notes, 'please'); assert.equal(c.reason, 'ok'); assert.equal(c.possible, 'Steam game');
  assert.equal(c.warn, '/warn 123456 Filing a game as a Music request to get around the closed game requests.');
  assert.equal(f.requestCard({ id: 1, unreadCount: 3, unreadNonSystemCount: 1 }, { hideSystem: true }).unread, 1);
  const bare = f.requestCard({ id: 2, gameTitle: 'X', gameUrl: 'javascript:alert(1)' });
  assert.equal(bare.url, ''); assert.equal(bare.warn, ''); assert.equal(bare.handle, 'Unknown'); assert.equal(bare.pop, 1);
});

test('admin colours only things that carry a meaning', async () => {
  const f = await import('../renderer/native/adminFormat.mjs');
  assert.equal(f.toneOf('status', 'healthy'), 'ok'); assert.equal(f.toneOf('status', 'at-quota'), 'warn'); assert.equal(f.toneOf('status', 'offline'), 'bad');
  assert.equal(f.toneOf('failures', 0), 'ok'); assert.equal(f.toneOf('failures', 2), 'warn'); assert.equal(f.toneOf('failures', 9), 'bad');
  assert.equal(f.toneOf('lastError', 'rclone error'), 'bad');
  assert.equal(f.toneOf('name', 'PC-1'), ''); assert.equal(f.toneOf('downloads', 60), ''); assert.equal(f.toneOf('x', null), '');
  const cards = f.statCards({ overhead: { level: 'high' }, concurrency: { globalStreamQueueLength: 0, heldRedirectCount: 3, maxGlobalRcloneStreams: 10, activeTotalStreams: 9 } });
  const tone = (l) => cards.find((c) => c.label === l).tone;
  assert.equal(tone('Load'), 'warn'); assert.equal(tone('Waiting in queue'), 'ok'); assert.equal(tone('Held redirects'), 'warn'); assert.equal(tone('Active streams'), 'warn');
});

test('admin group colours are stable and only for group-like columns', async () => {
  const f = await import('../renderer/native/adminFormat.mjs');
  assert.equal(f.hueOf('role', 'owner'), 4); assert.equal(f.hueOf('role', 'owner'), f.hueOf('role', 'owner'));
  assert.equal(f.hueOf('name', 'PC-1'), 0); assert.equal(f.hueOf('name', 'PCVR-2'), 1); assert.equal(f.hueOf('name', 'Dirk'), -1);
  assert.equal(f.hueOf('category', 'Music'), 3); assert.equal(f.hueOf('title', 'Music'), -1); assert.equal(f.hueOf('role', 5), -1);
  const h = f.hueOf('category', 'Something New'); assert.ok(h >= 0 && h < 8);
});

test('a column is either coloured or plain, never half and half', async () => {
  const f = await import('../renderer/native/adminFormat.mjs');
  const paths = [{ path: 'Testing' }, { path: 'PCVR Games/PCVR1' }, { path: 'Music' }];
  assert.equal(f.columnModes(paths, ['path']).path, 'plain');
  const st = [{ status: 'healthy' }, { status: 'healthy' }, { status: 'pending' }, { status: 'idle' }, { status: 'healthy' }, { status: 'ok' }];
  assert.equal(f.columnModes(st, ['status']).status, 'chip');
  assert.equal(f.columnModes([{ name: '3D Printer Models' }, { name: 'PC-1' }], ['name'], 'sections').name, 'chip');
  assert.equal(f.columnModes([{ name: 'Dirk' }, { name: 'Ann' }], ['name']).name, 'plain');
});
test('Auto-fix says what it fixed, which videos it chose, and what is left', () => {
  const { autofixMessage: m } = require('../native/bridge');
  assert.equal(m({ coverFixedCount: 2, trailerFixedCount: 1 }), 'Auto-fix done. Covers fixed: 2.');   // a site from before the trailer search
  assert.equal(m({ coverFixedCount: 0, trailerFixedCount: 1, trailerLeftCount: 1, results: [{ youtubeTrailer: { title: 'Condemned Trailer' } }, { youtubeTrailer: null }] }), 'Auto-fix done. Covers fixed: 0. Trailers fixed: 1. From YouTube: "Condemned Trailer". No sure match for 1: use Fix to choose one.');
  assert.match(m({ trailerLeftCount: 3, youtubeError: '403' }), /YouTube did not answer, so 3 could not/);
  assert.equal(m(null), 'Auto-fix done. Covers fixed: 0.');
});
