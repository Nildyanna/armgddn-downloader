const { contextBridge, ipcRenderer } = require('electron');
// Staging only (native preview window). Everything goes through the main process; the page never gets the login token.
const call = (name) => (...args) => ipcRenderer.invoke(name, ...args);
// Each on* returns a function that removes the listener. They used to return nothing, so a page that subscribed when it opened (Settings' schedule
// banner, the connection test) added one more listener on every visit, each one holding the closed page's state (Nov 25 2026 review).
const listen = (channel) => (cb) => { const h = (_e, msg) => cb(msg); ipcRenderer.on(channel, h); return () => ipcRenderer.removeListener(channel, h); };
contextBridge.exposeInMainWorld('nativeAPI', {
  platform: (() => { try { return String(process.platform || ''); } catch (e) { return ''; } })(),   // Open setup and its setting are Windows only
  quiet: (() => { try { return process.argv.some((a) => a.startsWith('--native-shot') || a === '--native-quiet'); } catch (e) { return false; } })(),   // screenshot runs stay silent
  status: call('native:status'), clicked: call('native:clicked'), screensReady: call('native:screensReady'), screensBroken: call('native:screensBroken'), login: call('native:login'), loginState: call('native:loginState'), loginRestart: call('native:loginRestart'), loginHelpShown: call('native:loginHelpShown'), remotes: call('native:remotes'),
  browse: call('native:browse'), coverForTitle: call('native:coverForTitle'), stats: call('native:stats'),
  onOpen: listen('native:open'),
  download: call('native:download'), downloadBatch: call('native:downloadBatch'), downloads: call('native:downloads'),
  pause: call('pause-download'), resume: call('resume-download'), reorder: call('reorder-downloads'), whenDone: call('when-done-get'), setWhenDone: call('when-done-set'), onWhenDone: listen('native:whenDone'), cancel: call('cancel-download'), retry: call('retry-download'), openFolder: call('open-folder'), openSetup: call('open-setup'), extractAgain: call('extract-download-again'), installFeedback: call('native:installFeedback'), gameHealth: call('native:gameHealth'), knownErrors: call('native:knownErrors'), checkFiles: call('verify-download-files'), checkFilesInfo: call('get-hash-check-info'), stopCheckFiles: call('cancel-hash-check'), onCheckFilesProgress: listen('hash-check-progress'), onCheckFilesResult: listen('hash-check-result'), history: call('get-history'),
  exportList: call('native:exportList'), copy: call('native:copy'), runSetupCheck: call('run-setup-check'), runSetupFix: call('run-setup-fix'), askTulip: call('ask-tulip'), askTulipStatus: call('ask-tulip-status'), buildSetupReport: call('build-setup-report'), sendSupportLog: call('send-support-log'), runConnectionTest: call('run-connection-test'),
  onConnectionTestProgress: listen('connection-test-progress'), prefs: call('native:prefs'), myListSync: call('native:myListSync'), tellMeTest: call('tell-me-test'), viewSize: call('view-size-get'), setViewSize: call('view-size-set'), onViewSize: listen('native:viewSize'), logout: call('native:logout'), appProgress: call('native:appProgress'), trending: call('native:trending'), gems: call('native:gems'), getSettings: call('get-settings'), importSettings: call('native-import-settings'), saveSettings: call('save-settings'), setProxy: call('set-proxy'), browseFolder: call('browse-folder'), readme: call('native:readme'), gameTips: call('native:gameTips'), textFile: call('native:textFile'), openLink: call('native:openLink'),
  comicsState: call('comics-get-state'), comicsPickFolder: call('comics-pick-folder'), comicsScan: call('comics-scan'), comicsCancelScan: call('comics-cancel-scan'), comicsInfo: call('comics-info'), comicsCompare: call('comics-compare'), comicsDownloadMissing: call('comics-download-missing'),
  musicState: call('music-get-state'), musicPickFolder: call('music-pick-folder'), musicScan: call('music-scan'), musicCancelScan: call('music-cancel-scan'), musicInfo: call('music-info'), musicCompare: call('music-compare'), musicDownloadMissing: call('music-download-missing'),
  komgaState: call('native-komga-state'), komgaSave: call('native-komga-save'), komgaForget: call('native-komga-forget'), komgaImport: call('native-komga-import'), komgaAdd: call('native-komga-add'), komgaLists: call('native-komga-lists'),
  openExternal: call('open-external'),
  looks: call('native:looks'), lookOpen: call('native:lookOpen'), padLook: call('native:padLook'),   // whole-App designs from the site (native/looks.js)
  willItRun: call('will-it-run'),   // a game's Steam requirements beside this PC (main/willItRun.js)
  getScheduleBanner: call('get-schedule-banner'), onScheduleBanner: listen('schedule-banner'),
  checkGameUpdates: call('check-game-updates'), myGames: call('my-games-list'), myGamesChooseExe: call('my-games-choose-exe'), myGamesAction: call('my-games-action'), myGamesForDownload: call('my-games-for-download'), myGamesFind: call('my-games-find'), clearHistory: call('clear-history'),
  problemSent: call('download-problem-sent'), problemPreview: call('preview-download-problem'), problemSend: call('send-download-problem'),
  getWhatsNew: call('get-whats-new'), pendingWhatsNew: call('native-pending-whats-new'), getHelp7zVideoSrc: call('get-help-7z-video-src'),
  checkUpdates: call('check-updates'), installUpdate: (options) => ipcRenderer.invoke('install-update', null, options),
  onUpdateAvailable: listen('native:updateAvailable'),
  onFinishSound: listen('native:finishSound'),   // a download finished and the member picked a sound (main/finishSound.js)
  onUpdate: listen('native:update'),   // download / checking / installing, shown inside the app
  adminGet: call('native:adminGet'), adminDo: call('native:adminDo'), savePdf: call('native:savePdf'),
  comicBundles: call('native:comicBundles'),
  watchlist: call('native:watchlist'), watchAdd: call('native:watchAdd'), vrMod: call('native:vrMod'), watchRemove: call('native:watchRemove'),
  badges: call('native:badges'), myMonth: call('native:myMonth'), myYear: call('native:myYear'), myYearStatus: call('native:myYearStatus'), myYearShare: call('native:myYearShare'), myYearSharePreview: call('native:myYearSharePreview'), myYearSharePost: call('native:myYearSharePost'), badgeChoose: call('native:badgeChoose'),
  promo: call('native:promo'),
  friends: call('native:friends'), friendRequest: call('native:friendRequest'), friendAct: call('native:friendAct'), friendMessages: call('native:friendMessages'), friendUnread: call('native:friendUnread'),
  inbox: call('native:inbox'), inboxRead: call('native:inboxRead'), inboxNotify: call('native:inboxNotify'),
  requests: call('native:requests'), thread: call('native:thread'), comment: call('native:comment'), submitRequest: call('native:submitRequest'), requestOptions: call('native:requestOptions'),
});
