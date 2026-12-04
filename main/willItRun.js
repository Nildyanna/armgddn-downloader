'use strict';
// Will it run on my PC? (George, Dec 4 2026). A game's page asks Steam's store for the game's PC requirements (minimum and recommended)
// and shows them beside this PC: memory, graphics card, processor, Windows and the free space on the download drive. Only memory and free
// space are judged (numbers that compare cleanly); graphics cards and processors are shown, not judged. One Steam request per game a day.
const os = require('os');
const fs = require('fs');
const path = require('path');

const FIELDS = [
  ['os', /^(os|operating system)\b/i],
  ['cpu', /^(processor|cpu)\b/i],
  ['ram', /^(memory|ram|system memory)\b/i],
  ['gpu', /^(graphics|video card|video|gpu)\b/i],
  ['disk', /^(storage|hard drive|hard disk space|hard disk|disk space|hdd)\b/i],
  ['vr', /^(vr support|headset)\b/i],
];

function text(html) {
  return String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(li|p|ul)>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}
// "8 GB RAM" -> 8, "512 MB RAM" -> 0.5, "50 GB available space" -> 50; the first amount on the line.
function gbOf(s) {
  const m = /(\d+(?:[.,]\d+)?)\s*(TB|GB|MB|G|M)\b/i.exec(String(s || ''));
  if (!m) return 0;
  const n = Number(m[1].replace(',', '.'));
  const u = m[2].toUpperCase();
  return u.startsWith('T') ? n * 1024 : u.startsWith('M') ? n / 1024 : n;
}
// One block of Steam's requirement HTML -> { os, cpu, ram, gpu, disk, ramGB, diskGB }
function parseRequirements(html) {
  const out = {};
  for (const raw of text(html).split('\n')) {
    const line = raw.trim();
    const m = /^([^:]{2,30}):\s*(.+)$/.exec(line);
    if (!m) continue;
    const f = FIELDS.find(([, re]) => re.test(m[1].trim()));
    if (f && !out[f[0]]) out[f[0]] = m[2].trim().slice(0, 200);
  }
  out.ramGB = gbOf(out.ram);
  out.diskGB = gbOf(out.disk);
  return out;
}

// The checks for one requirement level against this PC: [{ what, need, have, ok (true | false | null = not judged) }]
function compare(req, pc) {
  if (!req) return [];
  const rows = [];
  const gb = (n) => (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10) + ' GB';
  if (req.ram) rows.push({ what: 'Memory', need: req.ram, have: pc.ramGB ? gb(pc.ramGB) : '', ok: req.ramGB && pc.ramGB ? pc.ramGB >= req.ramGB * 0.94 : null });
  if (req.disk) rows.push({ what: 'Free space', need: req.disk, have: pc.freeGB != null ? gb(pc.freeGB) + (pc.drive ? ' (' + pc.drive + ')' : '') : '', ok: req.diskGB && pc.freeGB != null ? pc.freeGB >= req.diskGB : null });
  if (req.gpu) rows.push({ what: 'Graphics', need: req.gpu, have: (pc.gpus || []).join(', '), ok: null });
  if (req.cpu) rows.push({ what: 'Processor', need: req.cpu, have: pc.cpu || '', ok: null });
  if (req.os) rows.push({ what: 'Windows', need: req.os, have: pc.os || '', ok: null });
  return rows;
}

let pcCache = null;
async function thisPc(downloadPath, { run } = {}) {
  if (!pcCache) {
    const info = { ramGB: os.totalmem() / 1073741824, cpu: ((os.cpus() || [])[0] || {}).model ? String(os.cpus()[0].model).replace(/\s+/g, ' ').trim() : '', gpus: [], os: '' };
    if (process.platform === 'win32') {
      const script = "$g=@(Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | ForEach-Object { [string]$_.Name }); $o=(Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue).Caption; [pscustomobject]@{ gpus=$g; os=[string]$o } | ConvertTo-Json -Compress";
      const out = await (run || defaultRun)(script);
      try { const j = JSON.parse(String(out || '').trim() || '{}'); info.gpus = (Array.isArray(j.gpus) ? j.gpus : [j.gpus]).filter((x) => x && !/basic display|remote display|virtual|parsec|meta virtual/i.test(x)); info.os = String(j.os || '').replace(/^Microsoft\s+/i, ''); } catch (e) { }
    } else {
      info.os = os.type() + ' ' + os.release();
    }
    pcCache = info;
  }
  const pc = { ...pcCache };
  try {
    const dir = downloadPath && fs.existsSync(downloadPath) ? downloadPath : os.homedir();
    const st = fs.statfsSync(dir);
    pc.freeGB = (Number(st.bavail) * Number(st.bsize)) / 1073741824;
    pc.drive = process.platform === 'win32' ? path.parse(path.resolve(dir)).root.replace(/\\$/, '') : '';
  } catch (e) { pc.freeGB = null; }
  return pc;
}
function defaultRun(script) {
  const { encodeCommand } = require('./setupFix');
  return new Promise((resolve) => require('child_process').execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodeCommand(script)],
    { windowsHide: true, timeout: 20000, maxBuffer: 1024 * 1024 }, (err, stdout) => resolve(err ? '' : String(stdout || ''))));
}

const steamCache = new Map();   // appId -> { at, data }
async function steamRequirements(appId, fetchFn) {
  const hit = steamCache.get(appId);
  if (hit && Date.now() - hit.at < 24 * 3600 * 1000) return hit.data;
  const res = await fetchFn(`https://store.steampowered.com/api/appdetails?appids=${encodeURIComponent(appId)}&filters=basic&l=english`);
  if (!res || !res.ok) throw new Error('Steam did not answer (' + (res && res.status) + ')');
  const j = await res.json();
  const d = j && j[appId];
  const r = d && d.success && d.data ? d.data.pc_requirements : null;
  const data = r && !Array.isArray(r) ? { min: r.minimum ? parseRequirements(r.minimum) : null, rec: r.recommended ? parseRequirements(r.recommended) : null } : { min: null, rec: null };
  steamCache.set(appId, { at: Date.now(), data });
  return data;
}

async function check(appId, { downloadPath, fetchFn, run } = {}) {
  const id = String(appId || '');
  if (!/^\d{1,10}$/.test(id)) return { ok: false, error: 'This game has no Steam page.' };
  let req;
  try { req = await steamRequirements(id, fetchFn); } catch (e) { return { ok: false, error: 'Could not reach Steam for the requirements.' }; }
  if (!req.min && !req.rec) return { ok: false, error: 'Steam lists no PC requirements for this game.' };
  const pc = await thisPc(downloadPath, { run });
  return { ok: true, min: compare(req.min, pc), rec: compare(req.rec, pc), pc: { ramGB: pc.ramGB, gpus: pc.gpus, cpu: pc.cpu, os: pc.os } };
}

function register() {
  const { ipcMain, net } = require('electron');
  const ctx = require('./context');
  ipcMain.handle('will-it-run', async (event, appId) => {
    try { return await check(appId, { downloadPath: ctx.settings.downloadPath, fetchFn: (u) => net.fetch(u) }); } catch (e) { return { ok: false, error: 'Could not check the requirements.' }; }
  });
}

module.exports = { register, check, parseRequirements, compare, gbOf, text };
