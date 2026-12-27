'use strict';
// Runs the folder scan off the main thread so the app stays responsive while a big comics folder is read.
const { parentPort, workerData } = require('worker_threads');
const cs = require('./comicsScan');
let r;
try {
  r = cs.scanFolder(workerData.root, {
    cache: workerData.cache,
    known: workerData.known || null,
    onProgress: (p) => parentPort.postMessage({ type: 'progress', scanned: p.scanned, current: p.current }),
  });
} catch (e) {
  if (e.code !== 'DRIVE_GONE') throw e;
}
parentPort.postMessage(r ? { type: 'done', rows: r.rows, cache: r.cache, unreadable: r.unreadable } : { type: 'gone' });
