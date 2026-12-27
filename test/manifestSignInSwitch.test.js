'use strict';
// Report #24 (Dec 13 2026): a member was removed from the group (missed captcha) mid-download, came back and signed in again, but the
// download kept its old, deleted sign-in, so every fresh link failed with "Authentication required". The manifest fetch now retries once
// with the App's current sign-in and keeps it for that download.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const Module = require('module');
const https = require('https');
const { EventEmitter } = require('events');

function loadManifest() {
  const stub = new Proxy(function () {}, { get: (t, k) => (k === 'isPackaged' ? false : stub), apply: () => stub, construct: () => stub });
  const realLoad = Module._load;
  Module._load = function (request) {
    if (request === 'electron' || request.startsWith('@sentry/')) return new Proxy({}, { get: () => stub });
    return realLoad.apply(this, arguments);
  };
  try {
    const ctx = require(path.join(__dirname, '..', 'main', 'context.js'));
    if (!ctx.ALLOWED_SERVICE_HOSTS) ctx.ALLOWED_SERVICE_HOSTS = new Set(['www.armgddnbrowser.com']);   // main.js fills these at start-up
    if (!ctx.NETWORK_DOWN_CODES) ctx.NETWORK_DOWN_CODES = new Set();
    return { manifest: require(path.join(__dirname, '..', 'main', 'manifest.js')), ctx };
  } finally { Module._load = realLoad; }
}

// A fake site: refuses the "old" sign-in, accepts "new".
function fakeSite(seen) {
  return (options, cb) => {
    const req = new EventEmitter();
    req.setTimeout = () => {}; req.write = () => {}; req.end = () => {
      const auth = String((options.headers || {}).Authorization || '');
      seen.push(auth);
      const body = auth === 'Bearer new' ? { success: true, files: [{ name: 'a.7z', url: 'https://x/a' }] } : { success: false, error: 'Authentication required' };
      const res = new EventEmitter();
      cb(res);
      res.emit('data', JSON.stringify(body)); res.emit('end');
    };
    return req;
  };
}

const URL_ = 'https://www.armgddnbrowser.com/api/download-manifest?remote=PC2&path=Game';

test('a refused stored sign-in is swapped for the current one', async () => {
  const { manifest, ctx } = loadManifest();
  const realReq = https.request; const seen = [];
  https.request = fakeSite(seen);
  const prev = ctx.sessionToken; ctx.sessionToken = 'new';
  try {
    const d = { token: 'old' };
    const m = await manifest.fetchManifestRidingOutNetwork(d, URL_, d.token, '');
    assert.strictEqual(m.files[0].name, 'a.7z');
    assert.strictEqual(d.token, 'new');
    assert.deepStrictEqual(seen, ['Bearer old', 'Bearer new']);
  } finally { https.request = realReq; ctx.sessionToken = prev; }
});

test('no second try when the App has no other sign-in', async () => {
  const { manifest, ctx } = loadManifest();
  const realReq = https.request; const seen = [];
  https.request = fakeSite(seen);
  const prev = ctx.sessionToken; ctx.sessionToken = 'old';
  try {
    const d = { token: 'old' };
    await assert.rejects(manifest.fetchManifestRidingOutNetwork(d, URL_, d.token, ''), /Authentication required/);
    assert.strictEqual(seen.length, 1);
    assert.strictEqual(d.token, 'old');
  } finally { https.request = realReq; ctx.sessionToken = prev; }
});
