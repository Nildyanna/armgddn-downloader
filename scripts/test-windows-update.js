'use strict';
// Runs on a real Windows (CI: .github/workflows/windows-update-test.yml). Installs an older released version, then updates it with the code the App
// uses (updateStage + updateRunner), started from a process that ends right after, like the App. The second round holds a file open so the
// swap has to give up, put everything back and use the installer. Never run it on a PC with the App installed.
// node scripts/test-windows-update.js <old installer> <new installer> <new version>
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const updateRunner = require('../updateRunner');
const updateStage = require('../updateStage');
const EXE = 'ARMGDDN App.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const note = (m) => console.log(`::notice title=update test::${String(m).replace(/%/g, '%25').replace(/\r?\n/g, '%0A')}`);
const ps = (cmd) => String(spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { encoding: 'utf8' }).stdout || '').trim();
const must = (ok, what) => { if (!ok) throw new Error(what); };

async function app(job) {   // the stand-in for the App: unpack, start the script, end
  const j = JSON.parse(fs.readFileSync(job, 'utf8'));
  const t = Date.now();
  let last = 0;
  const staged = await updateStage.stage({ installer: j.installer, appDir: j.appDir, exeName: EXE, version: j.version, sevenZip: path.join(j.appDir, 'resources', '7z', 'win', 'x64', '7za.exe'), onPercent: (p) => { last = p; } });
  fs.writeFileSync(j.stagedFile, JSON.stringify({ ...staged, ms: Date.now() - t, last }));
  if (!staged.ok) process.exit(1);
  fs.writeFileSync(j.runner, updateRunner.buildRunner({ pid: process.pid, filePath: j.installer, appExe: path.join(j.appDir, EXE), wrapperLogPath: j.log, resultPath: j.result, silentArg: '/S --updated', shouldRelaunch: true, shortcut: '', swap: { appDir: j.appDir, stageDir: staged.dir, oldDir: staged.oldDir, version: j.version } }));
  updateRunner.launchRunner(j.runner);
  setTimeout(() => process.exit(0), 300);
}

async function round(name, { appDir, installer, version, hold }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "upd o'test "));
  const f = (n) => path.join(dir, n);
  const setup = f('setup.exe'); fs.copyFileSync(installer, setup);
  const job = { installer: setup, appDir, version, stagedFile: f('staged.json'), runner: f('run me.ps1'), log: f('log.txt'), result: f('result.json') };
  fs.writeFileSync(f('job.json'), JSON.stringify(job));
  // every window that opens meanwhile, except the App's own
  const watch = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$b=@(Get-Process|?{$_.MainWindowHandle -ne 0}|%{$_.Id}); while(-not (Test-Path '${f('stop').replace(/'/g, "''")}')){ Get-Process|?{$_.MainWindowHandle -ne 0 -and $b -notcontains $_.Id}|%{ "$($_.ProcessName): $($_.MainWindowTitle)" }; Start-Sleep -Milliseconds 100 }`], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
  let seen = ''; watch.stdout.on('data', (d) => { seen += d; });
  let holder = null;
  if (hold) { holder = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$h=[IO.File]::Open('${path.join(appDir, 'resources', 'app.asar').replace(/'/g, "''")}','Open','Read','Read'); 'held'; Start-Sleep 600`], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true }); await new Promise((r) => holder.stdout.once('data', r)); }
  await sleep(3000);
  const smoke = f('smoke.txt');
  const child = spawn(process.execPath, [__filename, '--app', f('job.json')], { stdio: 'inherit', env: { ...process.env, ARMGDDN_SMOKE_TEST: '1', ARMGDDN_SMOKE_RESULT: smoke } });
  await new Promise((r) => child.on('exit', r));
  const closed = Date.now();
  note(`${name}: unpacked: ${fs.readFileSync(job.stagedFile, 'utf8')}`);
  const log = () => { try { return fs.readFileSync(job.log, 'utf8'); } catch (e) { return ''; } };
  if (holder) { while (!/swap failed/.test(log()) && Date.now() - closed < 60000) await sleep(200); await sleep(1500); }
  if (holder) holder.kill();
  let back = 0;
  while (Date.now() - closed < 240000) { if (!back && /"success"|"failed"/.test(fs.existsSync(job.result) ? fs.readFileSync(job.result, 'utf8') : '')) back = Date.now() - closed; if (/runner done/.test(log()) && fs.existsSync(smoke) && /PASS|FAIL/.test(fs.readFileSync(smoke, 'utf8'))) break; await sleep(100); }
  fs.writeFileSync(f('stop'), ''); await new Promise((r) => watch.on('exit', r));
  const windows = [...new Set(seen.split(/\r?\n/).filter(Boolean))];
  note(`${name}: new version in place ${back} ms after closing; windows seen: ${windows.join(' | ') || 'none'}\n${log()}`);
  const asar = updateStage.readAsar(path.join(appDir, 'resources', 'app.asar'));
  must(asar.version === version, `${name}: version is ${asar.version}`);
  for (const u of asar.unpacked) must(fs.statSync(path.join(appDir, 'resources', 'app.asar.unpacked', u.rel)).size === u.size, `${name}: ${u.rel} missing`);
  must(/PASS/.test(fs.existsSync(smoke) ? fs.readFileSync(smoke, 'utf8') : ''), `${name}: the updated App did not start`);
  must(/"success"/.test(fs.readFileSync(job.result, 'utf8')), `${name}: result ${fs.readFileSync(job.result, 'utf8')}`);
  for (const d of [updateStage.NEW_DIR, updateStage.OLD_DIR]) must(!fs.existsSync(path.join(appDir, d)), `${name}: ${d} left behind`);
  must(fs.existsSync(path.join(appDir, 'Uninstall ' + EXE)), `${name}: no uninstaller`);
  must(!fs.existsSync(job.runner) && !fs.existsSync(setup), `${name}: script or installer left behind`);
  must(!windows.some((w) => !/^ARMGDDN App:/i.test(w)), `${name}: a window opened`);
  const shown = ps(`Get-ChildItem HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall | %{ $_.GetValue('UninstallString') + ' = ' + $_.GetValue('DisplayVersion') }`);
  must(new RegExp(`Uninstall ARMGDDN App\\.exe.*= ${version.replace(/\./g, '\\.')}`).test(shown), `${name}: Windows lists ${shown}`);
  must(hold ? /swap failed/.test(log()) && /installer finished rc=0/.test(log()) : /swapped in/.test(log()), `${name}: took the other way`);
  return back;
}

async function main() {
  const [oldInstaller, newInstaller, version] = process.argv.slice(2);
  const t = Date.now();
  const r = spawnSync(path.resolve(oldInstaller), ['/S'], { stdio: 'inherit' });
  must(r.status === 0, 'the old version did not install: ' + r.status);
  const appDir = path.join(process.env.LOCALAPPDATA, 'Programs', fs.readdirSync(path.join(process.env.LOCALAPPDATA, 'Programs')).find((d) => fs.existsSync(path.join(process.env.LOCALAPPDATA, 'Programs', d, EXE))));
  note(`installed ${updateStage.readAsar(path.join(appDir, 'resources', 'app.asar')).version} in ${appDir} in ${Date.now() - t} ms`);
  await round('swap', { appDir, installer: newInstaller, version });
  await round('file in use', { appDir, installer: newInstaller, version, hold: true });
  note('both rounds passed');
}

if (process.argv[2] === '--app') app(process.argv[3]).catch((e) => { console.error(e); process.exit(1); });
else main().catch((e) => { console.log(`::error title=update test::${String(e && e.stack).replace(/%/g, '%25').replace(/\r?\n/g, '%0A')}`); process.exit(1); });
