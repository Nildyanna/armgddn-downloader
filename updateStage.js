'use strict';
// Updating without the installer's minute of nothing (George, Dec 29 2026: "updates inside the app without opening a separate window").
// Windows cannot replace the App's files while it runs, but it can unpack the new ones next to them. So the new version is unpacked into
// <install folder>\update-new while the App is open, checked, and after the App closes updateRunner moves the folders over: a second or two
// instead of 20-80. The installer .exe starts with an ordinary .7z the bundled 7-Zip reads. Anything unexpected here returns { ok: false } and the
// update goes through the silent installer as before. The folder is inside the install folder so new files get its permissions (build/installer.nsh).
// No Electron in here, so the Windows test (scripts/test-windows-update.js) runs this very code.
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
let fsx; try { fsx = require('original-fs'); } catch (e) { fsx = require('fs'); }   // Electron's own fs treats app.asar as a folder

const NEW_DIR = 'update-new';
const OLD_DIR = 'update-old';
const NEEDED_BYTES = 1200 * 1024 * 1024;
const UNPACK_TIMEOUT_MS = 10 * 60 * 1000;

// Only a normal install is swapped. A folder still named "ARMGDDN Companion" is renamed by the installer (build/installer.nsh), so that one goes there.
function canSwap({ platform, appDir, exeName }) {
  if (platform !== 'win32') return 'not Windows';
  if (path.basename(appDir).toLowerCase() === 'armgddn companion') return 'the install folder still has the old name';
  for (const f of [exeName, 'Uninstall ' + exeName, path.join('resources', 'app.asar')]) if (!fsx.existsSync(path.join(appDir, f))) return 'missing ' + f;
  return '';
}

function readAsar(file) {
  const fd = fsx.openSync(file, 'r');
  try {
    const head = Buffer.alloc(16);
    fsx.readSync(fd, head, 0, 16, 0);
    const len = head.readUInt32LE(12);
    if (!len || len > 64 * 1024 * 1024) throw new Error('bad app.asar header');
    const json = Buffer.alloc(len);
    fsx.readSync(fd, json, 0, len, 16);
    const tree = JSON.parse(json.toString('utf8'));
    const base = 8 + head.readUInt32LE(4);
    const unpacked = [];
    const walk = (node, rel) => {
      for (const [name, f] of Object.entries(node.files || {})) {
        const p = rel ? rel + '/' + name : name;
        if (f.files) walk(f, p);
        else if (f.unpacked) unpacked.push({ rel: p, size: Number(f.size), hash: (f.integrity && f.integrity.algorithm === 'SHA256' && f.integrity.hash) || '' });
      }
    };
    walk(tree, '');
    const pj = tree.files['package.json'];
    const buf = Buffer.alloc(Number(pj.size));
    fsx.readSync(fd, buf, 0, buf.length, base + Number(pj.offset));
    return { unpacked, version: String(JSON.parse(buf.toString('utf8')).version || '') };
  } finally { fsx.closeSync(fd); }
}

function sha256(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fsx.createReadStream(file).on('error', reject).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex')));
  });
}
async function sameFile(file, want) {
  try { if (fsx.statSync(file).size !== want.size) return false; } catch (e) { return false; }
  return !want.hash || (await sha256(file)) === want.hash;
}

// The unpacked files against the new version's own list. Large media (the help video) is stored elsewhere in the installer, not in its .7z: the
// copy the App already has is used when it is the same file.
async function checkAndComplete({ dir, appDir, exeName, version }) {
  if (!fsx.existsSync(path.join(dir, exeName))) throw new Error('no ' + exeName + ' in the update');
  const asar = readAsar(path.join(dir, 'resources', 'app.asar'));
  if (asar.version !== version) throw new Error(`the update holds version ${asar.version}, not ${version}`);
  const sub = path.join('resources', 'app.asar.unpacked');
  for (const f of asar.unpacked) {
    const rel = path.normalize(f.rel);
    if (path.isAbsolute(rel) || rel.split(path.sep).includes('..')) throw new Error('bad file name in the update');
    const to = path.join(dir, sub, rel);
    if (await sameFile(to, f)) continue;
    const have = path.join(appDir, sub, rel);
    if (!(await sameFile(have, f))) throw new Error('not in the update: ' + f.rel);
    fsx.mkdirSync(path.dirname(to), { recursive: true });
    await fsx.promises.copyFile(have, to);
  }
}

function unpack({ installer, sevenZip, dir, onPercent, run = spawn }) {
  return new Promise((resolve, reject) => {
    const p = run(sevenZip, ['x', '-y', '-bsp1', '-bso0', '-o' + dir, installer], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    const t = setTimeout(() => { try { p.kill(); } catch (e) { } reject(new Error('unpacking took too long')); }, UNPACK_TIMEOUT_MS);
    p.stdout.on('data', (d) => { const m = String(d).match(/(\d{1,3})%/g); if (m && onPercent) onPercent(Math.min(100, parseInt(m[m.length - 1], 10))); });
    p.stderr.on('data', (d) => { err = (err + d).slice(-400); });
    p.on('error', (e) => { clearTimeout(t); reject(e); });
    p.on('close', (code) => { clearTimeout(t); if (code === 0) resolve(); else reject(new Error(`7-Zip ended with ${code}: ${err.trim()}`)); });
  });
}

const drop = (dir) => fsx.promises.rm(dir, { recursive: true, force: true, maxRetries: 3 });

async function stage({ installer, appDir, exeName, version, sevenZip, onPercent, platform = process.platform, run }) {
  const no = canSwap({ platform, appDir, exeName });
  if (no) return { ok: false, reason: no };
  const dir = path.join(appDir, NEW_DIR);
  try {
    if (!version) throw new Error('version not known');
    await drop(dir); await drop(path.join(appDir, OLD_DIR));
    fsx.mkdirSync(dir);
    const st = fsx.statfsSync(dir);
    if (st.bavail * st.bsize < NEEDED_BYTES) throw new Error('not enough free space next to the App');
    await unpack({ installer, sevenZip, dir, onPercent, run });
    await checkAndComplete({ dir, appDir, exeName, version });
    return { ok: true, dir, oldDir: path.join(appDir, OLD_DIR) };
  } catch (e) {
    try { await drop(dir); } catch (e2) { }
    return { ok: false, reason: e && e.message ? e.message : String(e) };
  }
}

// What an interrupted update left behind (the App was closed while the new version was ready but not in place).
async function cleanLeftovers(appDir) {
  for (const d of [NEW_DIR, OLD_DIR]) { try { await drop(path.join(appDir, d)); } catch (e) { } }
}

module.exports = { canSwap, readAsar, checkAndComplete, unpack, stage, cleanLeftovers, NEW_DIR, OLD_DIR };
