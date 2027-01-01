#!/usr/bin/env node
'use strict';
// Screen updates without an App release (docs/SCREENS.md). Not part of the App.
//   node tools/screens.js --new-key     makes the key once; prints only the PUBLIC half, for native/screens.js
//   node tools/screens.js check         what would go out, and the tests; sends nothing
//   node tools/screens.js send          tests, makes, signs and sends the next one to the OWNER level
//   node tools/screens.js staff | everyone   opens the newest one sent to more people
//   node tools/screens.js off           switches screen updates off for this version
// Only for the version members have (the newest tag). Anything changed outside the screens since that tag stops it: that needs a release.
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { execFileSync, spawnSync } = require('child_process');
const S = require('../native/screens');
const ROOT = path.join(__dirname, '..'), PRE = 'renderer/native/';
const KEY = process.env.SCREENS_KEY || path.join(os.homedir(), '.config', 'armgddn-screens', 'key.pem');
const HOST = 'hetzner', DIR = 'src/ArmgddnBrowser/rclone-data/app-screens';
const NOT_SHIPPED = /^(CHANGELOG\.md|README\.md|CLAUDE\.md|test\/|docs\/|tools\/|openspec\/|\.github\/)/;

// Changed files since the release, sorted into what goes in the package and what makes that impossible.
function sortChanges(list) {
  const files = [], blocked = [];
  for (const f of list) {
    if (NOT_SHIPPED.test(f)) continue;
    const rel = f.startsWith(PRE) ? f.slice(PRE.length) : '';
    if (rel && S.pathOk(rel)) files.push(rel); else blocked.push(f);
  }
  return { files, blocked };
}
function makePackage({ app, n, files, read, key }) {
  const payload = JSON.stringify({ format: S.FORMAT, app, n, files: Object.fromEntries(files.map((f) => [f, read(f).toString('base64')])) });
  return { payload, sig: crypto.sign(null, Buffer.from(S.SIGN_PREFIX + payload, 'utf8'), key).toString('base64') };
}
// Who gets which number. A wider level never has a newer one than a narrower level.
function nextLevels(all, app, level, n) {
  const at = { ...(all[app] || {}) };
  if (level === 'off') return { ...all, [app]: {} };
  for (const l of ['owner', 'staff', 'everyone'].slice(0, ['owner', 'staff', 'everyone'].indexOf(level) + 1)) at[l] = Math.max(n, at[l] || 0);
  return { ...all, [app]: at };
}
module.exports = { sortChanges, makePackage, nextLevels };
if (require.main !== module) return;

const stop = (m) => { console.error('NOT SENT: ' + m); process.exit(1); };
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
const ssh = (cmd, input) => execFileSync('ssh', [HOST, cmd], { encoding: 'utf8', input });
const cmd = process.argv[2] || '';
if (cmd === '--new-key') {
  if (fs.existsSync(KEY)) stop('a key already exists at ' + KEY);
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  fs.mkdirSync(path.dirname(KEY), { recursive: true, mode: 0o700 }); fs.chmodSync(path.dirname(KEY), 0o700);
  fs.writeFileSync(KEY, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });
  process.stdout.write(publicKey.export({ type: 'spki', format: 'pem' }));
  return;
}
if (!['check', 'send', 'staff', 'everyone', 'off'].includes(cmd) || process.argv.length !== 3) stop('use: node tools/screens.js check | send | staff | everyone | off');
const app = require('../package.json').version;
const remote = () => { const out = ssh(`mkdir -p ${DIR} && cd ${DIR} && ls && echo ---- && (cat levels.json 2>/dev/null || echo '{}')`).split('----\n'); return { ns: out[0].split('\n').map((f) => f.match(new RegExp('^' + app.replace(/\./g, '\\.') + '-(\\d+)\\.json$'))).filter(Boolean).map((m) => Number(m[1])), levels: JSON.parse(out[1]) }; };
const setLevels = (l) => ssh(`cd ${DIR} && cat > levels.json.tmp && mv levels.json.tmp levels.json`, JSON.stringify(l, null, 1));
if (cmd !== 'check' && cmd !== 'send') {
  const r = remote(), n = Math.max(0, ...r.ns);
  if (cmd !== 'off' && !n) stop('nothing has been sent for ' + app);
  setLevels(nextLevels(r.levels, app, cmd, n));
  console.log(cmd === 'off' ? `Screen updates for ${app} are off; the built-in screens come back at each member's next start.` : `Screens ${n} for ${app} are open to ${cmd}.`);
  return;
}
if (git('status', '--porcelain')) stop('there are unsaved changes; commit them first');
git('fetch', '-q', '--tags', 'origin', 'main');
if (git('rev-parse', 'HEAD') !== git('rev-parse', 'origin/main')) stop("this folder and GitHub's main are not the same");
if (!git('tag', '-l', 'v' + app)) stop('v' + app + ' has not been released');
const { files, blocked } = sortChanges(git('diff', '--name-only', '--no-renames', 'v' + app, 'HEAD').split('\n').filter(Boolean));
if (blocked.length) stop('these need an App release: ' + blocked.join(', '));
if (!files.length) stop('no screen has changed since v' + app);
const gone = files.filter((f) => !fs.existsSync(path.join(ROOT, PRE, f)));
if (gone.length) stop('a removed file needs an App release: ' + gone.join(', '));
const t = spawnSync('npm', ['test'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
if (t.status !== 0) stop('tests failed:\n' + t.stdout.split('\n').filter((l) => l.startsWith('✖')).join('\n'));
console.log(files.length + ' files: ' + files.join(', ') + '\nTests passed.');
if (cmd === 'check') return;
const r = remote(), n = Math.max(0, ...r.ns) + 1;
const pack = makePackage({ app, n, files, read: (f) => fs.readFileSync(path.join(ROOT, PRE, f)), key: crypto.createPrivateKey(fs.readFileSync(KEY)) });
S.readPackage(pack, { app });                       // refuses to send what the App would refuse
ssh(`cd ${DIR} && cat > ${app}-${n}.json.tmp && mv ${app}-${n}.json.tmp ${app}-${n}.json`, JSON.stringify(pack));
setLevels(nextLevels(r.levels, app, 'owner', n));
console.log(`Screens ${n} for ${app} sent to the owner level, ${Math.round(pack.payload.length / 1024)} KB. Next: node tools/screens.js staff`);
