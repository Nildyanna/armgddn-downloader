'use strict';
// Settings > Proxy (George 2026-11-29, after a member asked for "the http proxy setting like 6.0.0"). Before this the App only
// followed the PC's HTTPS_PROXY variable, and only the built-in downloader and rclone used it: the single-connection downloader,
// the App's calls to the website (sign-in, download lists), direct-from-Drive grants and the App's pages went straight out, so on a
// network that only reaches the internet through a proxy the App still failed.
// A proxy typed in Settings now applies to everything, at once (running downloads keep their connection until they reconnect):
//  - HTTPS_PROXY / HTTP_PROXY in this process, which rclone (it inherits the environment) and the built-in downloader (../proxy.js) read;
//  - https.globalAgent, so every plain https request in the main process (no agent of its own) tunnels through it;
//  - the Electron session, for the App's pages and anything fetched with Electron's net;
//  - a proxy login (http://user:pass@host:port) answers Chromium's proxy sign-in prompt.
// Empty = what the PC says (its HTTPS_PROXY variable, as before). Only HTTP(S) proxies; SOCKS is not supported (as before).
const https = require('https');
const proxy = require('../proxy');

const ENV_KEYS = ['HTTPS_PROXY', 'HTTP_PROXY'];
const ORIGINAL_ENV = {};
for (const k of ENV_KEYS) ORIGINAL_ENV[k] = Object.prototype.hasOwnProperty.call(process.env, k) ? process.env[k] : undefined;
const ORIGINAL_AGENT = https.globalAgent;

let active = '';      // the proxy URL from Settings that is applied now ('' = none)

// -> { ok: true, value } ('' for off) or { ok: false, error }. Accepts "host:port" and adds http://.
function normalizeProxyUrl(raw) {
  let s = String(raw == null ? '' : raw).trim();
  if (!s) return { ok: true, value: '' };
  if (/^socks/i.test(s)) return { ok: false, error: 'SOCKS proxies are not supported. Use an HTTP proxy address.' };
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'http://' + s;
  let u;
  try { u = new URL(s); } catch (e) { return { ok: false, error: 'That is not a proxy address. Example: http://192.168.1.10:8080' }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, error: 'Only HTTP proxies are supported. Example: http://192.168.1.10:8080' };
  if (!u.hostname) return { ok: false, error: 'That is not a proxy address. Example: http://192.168.1.10:8080' };
  if (!u.port) return { ok: false, error: 'Add the proxy port. Example: http://192.168.1.10:8080' };
  return { ok: true, value: `${u.protocol}//${u.username ? u.username + (u.password ? ':' + u.password : '') + '@' : ''}${u.host}` };
}

// https.Agent that tunnels through whatever proxy applies to each target (NO_PROXY honoured), and connects directly otherwise.
class ProxyAwareAgent extends https.Agent {
  constructor() { super({ keepAlive: false }); }
  createConnection(options, cb) {
    const host = String(options.host || options.hostname || '').replace(/^\[|\]$/g, '');
    const port = options.port || 443;
    let p = null;
    try { p = proxy.proxyFor(`https://${host.includes(':') ? '[' + host + ']' : host}:${port}`); } catch (e) { p = null; }
    if (!p) return super.createConnection(options, cb);
    const tlsOpts = {};
    for (const k of ['ca', 'cert', 'key', 'pfx', 'passphrase', 'rejectUnauthorized', 'ciphers', 'minVersion', 'maxVersion', 'checkServerIdentity']) {
      if (options[k] !== undefined) tlsOpts[k] = options[k];
    }
    const u = new URL(`https://${host.includes(':') ? '[' + host + ']' : host}:${port}`);
    proxy.tlsOverTunnel(p, u, tlsOpts, null, (err, s) => cb(err, s));
    return undefined;
  }
}

function setEnv(value) {
  for (const k of ENV_KEYS) {
    if (value) process.env[k] = value;
    else if (ORIGINAL_ENV[k] === undefined) delete process.env[k];
    else process.env[k] = ORIGINAL_ENV[k];
  }
}

// Apply the Settings value (raw string). Returns the value applied ('' when off or invalid). session is optional (tests).
function applyProxySetting(raw, { session } = {}) {
  const n = normalizeProxyUrl(raw);
  const value = n.ok ? n.value : '';
  active = value;
  setEnv(value);
  // The PC's own variable (no Settings value) keeps working the way it did: the agent follows whatever proxy.js finds in the environment.
  const envProxy = !!(process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy || process.env.ALL_PROXY || process.env.all_proxy);
  https.globalAgent = envProxy ? new ProxyAwareAgent() : ORIGINAL_AGENT;
  try {
    if (session && session.setProxy) {
      if (value) {
        const u = new URL(value);
        session.setProxy({ proxyRules: `${u.protocol}//${u.host}`, proxyBypassRules: '<local>' }).catch(() => { });
      } else {
        session.setProxy({ mode: 'system' }).catch(() => { });
      }
    }
  } catch (e) { }
  return value;
}

// Chromium asks for the proxy login through app 'login'; answer with the credentials in the Settings value.
function proxyLogin(authInfo) {
  if (!authInfo || !authInfo.isProxy || !active) return null;
  try {
    const u = new URL(active);
    if (!u.username) return null;
    return { username: decodeURIComponent(u.username), password: decodeURIComponent(u.password || '') };
  } catch (e) { return null; }
}

function activeProxy() { return active; }

// The address without the password, for logs and the Settings note.
function describe(value) {
  try { const u = new URL(value); return `${u.protocol}//${u.username ? u.username + ':***@' : ''}${u.host}`; } catch (e) { return ''; }
}

module.exports = { normalizeProxyUrl, applyProxySetting, proxyLogin, activeProxy, describe, ProxyAwareAgent };
