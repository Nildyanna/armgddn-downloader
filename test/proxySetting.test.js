'use strict';
// Settings > Proxy (George 2026-11-29): one address for everything the App does online; empty = the PC's own HTTPS_PROXY.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const https = require('https');
const ps = require('../main/proxySetting');
const ROOT = path.join(__dirname, '..');

test('proxy addresses are checked and tidied', () => {
  assert.deepStrictEqual(ps.normalizeProxyUrl(''), { ok: true, value: '' });
  assert.strictEqual(ps.normalizeProxyUrl('192.168.1.10:8080').value, 'http://192.168.1.10:8080');
  assert.strictEqual(ps.normalizeProxyUrl(' http://user:p%40ss@proxy.lan:3128/ ').value, 'http://user:p%40ss@proxy.lan:3128');
  assert.strictEqual(ps.normalizeProxyUrl('socks5://1.2.3.4:1080').ok, false);
  assert.strictEqual(ps.normalizeProxyUrl('http://proxy.lan').ok, false);      // no port
  assert.strictEqual(ps.normalizeProxyUrl('ftp://proxy.lan:21').ok, false);
});

test('applying the setting sets the environment and the https agent, and removing it restores them', () => {
  const before = process.env.HTTPS_PROXY;
  const agent = https.globalAgent;
  const calls = [];
  const session = { setProxy: (c) => { calls.push(c); return Promise.resolve(); } };
  ps.applyProxySetting('proxy.lan:3128', { session });
  assert.strictEqual(process.env.HTTPS_PROXY, 'http://proxy.lan:3128');
  assert.strictEqual(process.env.HTTP_PROXY, 'http://proxy.lan:3128');
  assert.ok(https.globalAgent instanceof ps.ProxyAwareAgent);
  assert.deepStrictEqual(calls[0], { proxyRules: 'http://proxy.lan:3128', proxyBypassRules: '<local>' });
  assert.strictEqual(require('../proxy').proxyFor('https://www.armgddnbrowser.com/x').host, 'proxy.lan:3128');
  ps.applyProxySetting('', { session });
  assert.strictEqual(process.env.HTTPS_PROXY, before);
  assert.deepStrictEqual(calls[1], { mode: 'system' });
  if (!before) assert.strictEqual(https.globalAgent, agent);
});

test('the proxy login is only given to a proxy prompt', () => {
  ps.applyProxySetting('http://bob:s%3Acret@proxy.lan:3128');
  assert.deepStrictEqual(ps.proxyLogin({ isProxy: true }), { username: 'bob', password: 's:cret' });
  assert.strictEqual(ps.proxyLogin({ isProxy: false }), null);
  assert.strictEqual(ps.describe(ps.activeProxy()), 'http://bob:***@proxy.lan:3128');
  ps.applyProxySetting('');
});

test('the direct port is skipped behind a proxy, and the pieces are wired in', () => {
  assert.match(fs.readFileSync(path.join(ROOT, 'directEndpoint.js'), 'utf8'), /proxyFor\(`https:\/\/\$\{state\.host\}:\$\{state\.port\}`\)\) return Promise\.resolve\(false\)/);
  assert.match(fs.readFileSync(path.join(ROOT, 'main/ipcSettings.js'), 'utf8'), /ipcMain\.handle\('set-proxy'/);
  assert.match(fs.readFileSync(path.join(ROOT, 'preload-native.js'), 'utf8'), /setProxy: call\('set-proxy'\)/);
  assert.match(fs.readFileSync(path.join(ROOT, 'renderer/native/app.mjs'), 'utf8'), /<\$\{ProxyRow\} s=\$\{s\}/);
  assert.match(fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8'), /applyProxySetting\(settings && settings\.proxyUrl/);
});
