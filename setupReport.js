'use strict';
// "Copy report for Tulip": the Check my setup results plus the recent warnings from the log, as one short code a
// member can paste into the chat. Everything personal is removed before it leaves the machine: user names in paths,
// URLs' query strings, e-mail addresses, IPs and anything that looks like a token. The code is
// ARMGDDN-SETUP:1:<base64url of deflated JSON>; Tulip's setup_report.py reads the same format.

const net = require('net');
const os = require('os');
const zlib = require('zlib');

const PREFIX = 'ARMGDDN-SETUP:1:';
const MAX_LOG_LINES = 20;
const MAX_LINE = 180;
const MAX_CODE = 3200;

// The member's own home folder, exactly as this PC has it: also right when the name has a space and nothing follows it.
function hideHome(text, home = os.homedir()) {
  if (!home || home.length < 4) return text;
  const cut = Math.max(home.lastIndexOf('/'), home.lastIndexOf('\\')) + 1;
  if (!cut || !home.slice(cut)) return text;
  const parts = home.split(/[\\/]+/).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp('(' + parts.slice(0, -1).join('[\\\\/]{1,2}') + '[\\\\/]{1,2})' + parts[parts.length - 1] + '(?![\\w-])', 'gi');
  return text.replace(re, '$1<user>');
}

// An IPv6 address, also with a port or a colon after it. Times ("03:31:02") and other text with colons stay as they are.
function hideIpv6(m) {
  for (let s = m; s.length > 2; s = s.replace(/(?:[:.]+|:[0-9a-f.]+)$/i, '')) {
    if (net.isIPv6(s)) return '<ip>' + m.slice(s.length);
    if (!/(?:[:.]+|:[0-9a-f.]+)$/i.test(s)) break;
  }
  return m;
}

function sanitize(text) {
  return hideHome(String(text == null ? '' : text))
    // Headers and signed-link parts first, so the name stays readable ("sig=<removed>") and nothing after them survives.
    .replace(/\b(set-cookie|cookie|authorization)(\s*[:=]\s*)[^\r\n]*/gi, '$1$2<removed>')
    .replace(/\bbearer\s+(?!<)[^\s"',;]+/gi, 'Bearer <removed>')
    .replace(/\b([\w-]*(?:sig|signature|token|auth|key|secret|password|session|cookie|jwt|credential)[\w-]*)=(?!<)[^&\s"',;]+/gi, '$1=<removed>')
    // User folders: Windows with either slash (and the doubled backslashes of JSON text), Linux and macOS home folders.
    // A name can hold spaces ("John Smith"): everything up to the next slash goes; with no slash after it, up to the next space.
    .replace(/([A-Za-z]:(?:\\{1,2}|\/)(?:Users|Documents and Settings)(?:\\{1,2}|\/))(?!<user>)(?:[^\\/\r\n"<>|:*?]{1,64}(?=[\\/])|[^\\/\s"']+)/gi, '$1<user>')
    .replace(/(\/home\/|\/Users\/)(?!<user>)(?:[^\\/\r\n"<>|:*?]{1,64}(?=\/)|[^/\s"']+)/g, '$1<user>')
    .replace(/(https?:\/\/[^\s?"']+)\?[^\s"']*/gi, '$1?<removed>')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '<email>')
    .replace(/(?<![\w:.])[0-9a-f]{0,4}:[0-9a-f:]*:[0-9a-f:.]*/gi, hideIpv6)
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '<ip>')
    .replace(/\b(?:bearer|token|key|secret|password|pass|auth)[=:\s]+(?!<)[^\s"',;]{4,}/gi, '$1=<removed>'.replace('$1', 'secret'))
    .replace(/[A-Za-z0-9_\-]{28,}/g, '<redacted>');
}

function recentProblems(logText) {
  const lines = String(logText || '').split(/\r?\n/).filter(l => /\b(error|warn|fail|failed|stall|timeout|enoent|eacces|denied)\b/i.test(l));
  return lines.slice(-MAX_LOG_LINES).map(l => sanitize(l).slice(0, MAX_LINE));
}

// The whole recent log for "Send log to staff": every line cleaned the same way, the newest part kept, long lines cut.
function cleanLog(logText, maxBytes = 900 * 1024) {
  const lines = String(logText || '').split(/\r?\n/).map(l => sanitize(l).slice(0, 600));
  const out = [];
  let size = 0;
  for (let i = lines.length - 1; i >= 0; i--) {
    size += lines[i].length + 1;
    if (size > maxBytes) break;
    out.push(lines[i]);
  }
  return out.reverse().join('\n');
}

// The format of the download drive on Linux / macOS (just its type, never a path).
function posixFs(facts) {
  try {
    if (!facts || !facts.mounts || !facts.downloadPath) return null;
    const { mountFor } = require('./setupCheck');
    const m = mountFor(facts.downloadPath, facts.mounts);
    return m ? { type: String(m.fs).slice(0, 12), ro: !!(m.opts && m.opts.includes('ro')) } : null;
  } catch (e) { return null; }
}

function buildReport({ appVersion, platform, release, arch, findings, facts, logText }) {
  const payload = {
    v: 1,
    app: String(appVersion || ''),
    os: `${platform || ''} ${release || ''} ${arch || ''}`.trim(),
    checks: (findings || []).map(f => ({ id: f.id, s: f.status, t: sanitize(f.title).slice(0, 120) })),
    facts: {
      freeDl: facts && facts.freeDownload != null ? Math.round(facts.freeDownload / 1048576) : null,    // MB
      freeTemp: facts && facts.freeTemp != null ? Math.round(facts.freeTemp / 1048576) : null,
      av: facts && Array.isArray(facts.avProducts) ? facts.avProducts.map(a => sanitize(a).slice(0, 40)) : null,
      vc: facts ? facts.vcRuntime : null,
      d3dx: facts ? facts.d3dx : null,
      dlDrive: facts && facts.platform === 'win32' && facts.downloadPath ? String(facts.downloadPath).slice(0, 3) : null,
      fs: posixFs(facts),
      maxMap: facts && facts.maxMapCount != null ? facts.maxMapCount : null,
      wine: facts && (facts.wine != null ? facts.wine : (facts.winLayer != null ? facts.winLayer : null)),
      rosetta: facts && facts.rosetta != null ? facts.rosetta : null,
      appMisplaced: facts && facts.appMisplaced != null ? facts.appMisplaced : null,
      comics: facts && facts.comicsFolder ? { ms: facts.comicsReadMs != null ? facts.comicsReadMs : null, kind: facts.comicsKind || null, timeout: !!facts.comicsTimedOut } : null,
    },
    log: recentProblems(logText),
  };
  let log = payload.log;
  for (;;) {
    payload.log = log;
    const code = PREFIX + zlib.deflateSync(Buffer.from(JSON.stringify(payload), 'utf8'), { level: 9 }).toString('base64url');
    if (code.length <= MAX_CODE || log.length === 0) return code;
    log = log.slice(Math.ceil(log.length / 4));                  // too long: drop the oldest quarter of the log lines
  }
}

function decodeReport(code) {
  const text = String(code || '').trim();
  if (!text.startsWith(PREFIX)) throw new Error('not a setup report');
  return JSON.parse(zlib.inflateSync(Buffer.from(text.slice(PREFIX.length), 'base64url')).toString('utf8'));
}

module.exports = { buildReport, decodeReport, sanitize, hideHome, recentProblems, cleanLog, PREFIX };
