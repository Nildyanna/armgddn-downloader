// The native download list must carry what the step bar reads (George 2026-12-13: Elden Ring showed "Download, 0 bp/s" through its
// file check, and Unpack had no percentage, because native:downloads dropped statusMessage and extractPercent).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

test('native:downloads passes the finishing fields', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'native', 'bridge.js'), 'utf8');
  const at = src.indexOf("'native:downloads'");
  const body = src.slice(at, src.indexOf('}))));', at));
  for (const k of ['statusMessage', 'extractPercent', 'planCheck', 'planUnpack', 'didCheck', 'didExtract']) assert.ok(body.includes(k + ':'), k);
});

test('a download being checked shows the Check step', async () => {
  const { downloadSteps } = await import('../renderer/native/format.mjs');
  const st = downloadSteps({ status: 'in_progress', statusMessage: 'Checking files 40% (5/14)...', planCheck: true, planUnpack: true });
  assert.equal(st.find((s) => s.state === 'now').key, 'check');
});
