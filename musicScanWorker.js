'use strict';
// Runs the music folder scan off the main thread so the app stays responsive while a big music folder is listed.
const { parentPort, workerData } = require('worker_threads');
const ms = require('./musicScan');
let r;
try {
  r = ms.scanFolder(workerData.root, {
    onProgress: (p) => parentPort.postMessage({ type: 'progress', scanned: p.scanned, current: p.current }),
  });
} catch (e) {
  if (e.code !== 'DRIVE_GONE') throw e;
}
parentPort.postMessage(r ? { type: 'done', rows: r.rows, unreadable: r.unreadable } : { type: 'gone' });
