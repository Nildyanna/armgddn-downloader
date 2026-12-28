#!/usr/bin/env node
'use strict';
// Makes a signed look package from tools/looks/<id>/ (look.json, index.html, look.css, look.js) and the shared parts in tools/looks/common/. Not part of the App.
//   node tools/looks/make.js <id> [out folder]     -> <out>/<id>.json      (default out: dist-looks, not in git)
//   node tools/looks/make.js --new-key             -> makes the key once; prints only the PUBLIC half, for native/looks.js
// The private key stays on the machine that makes looks (LOOKS_KEY, default ~/.config/armgddn-looks/key.pem). It never goes in git or on the website.
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { readPackage, SIGN_PREFIX, FORMAT } = require('../../native/looks');
const KEY = process.env.LOOKS_KEY || path.join(os.homedir(), '.config', 'armgddn-looks', 'key.pem');
const arg = process.argv[2];

function html(dir) {
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const fonts = path.join(__dirname, '..', '..', 'renderer', 'native', 'fonts');
  const shared = (f) => fs.readFileSync(path.join(__dirname, 'common', f), 'utf8');
  const css = read('look.css').replace('/*COMMON*/', () => shared('common.css')).replace(/url\(font:([\w.-]+)\)/g, (_m, f) => 'url(data:font/woff2;base64,' + fs.readFileSync(fs.existsSync(path.join(dir, f)) ? path.join(dir, f) : path.join(fonts, f)).toString('base64') + ')');
  const own = read('look.js'), js = own.startsWith('/*COMMON*/') ? shared('head.js') + own + shared('tail.js') : own;
  if (/<\/script/i.test(js)) throw new Error('look.js contains a closing script tag');
  return read('index.html').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
}
// The look's colours and lettering for the App's own pages: look.json "theme", with its font files put in.
function theme(dir, t) {
  const fonts = path.join(__dirname, '..', '..', 'renderer', 'native', 'fonts');
  return { ...t, fonts: t.fonts.map(({ file, ...f }) => ({ ...f, data: fs.readFileSync(fs.existsSync(path.join(dir, file)) ? path.join(dir, file) : path.join(fonts, file)).toString('base64') })) };
}
if (require.main !== module) { /* used by a test */ } else if (arg === '--new-key') {
  if (fs.existsSync(KEY)) { console.error('A key already exists at ' + KEY + '. Not replaced.'); process.exit(1); }
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  fs.mkdirSync(path.dirname(KEY), { recursive: true, mode: 0o700 });
  fs.writeFileSync(KEY, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });
  process.stdout.write(publicKey.export({ type: 'spki', format: 'pem' }));
} else if (arg && !arg.startsWith('-')) {
  const dir = path.join(__dirname, arg);
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'look.json'), 'utf8'));
  const payload = JSON.stringify({ format: FORMAT, id: meta.id, name: meta.name, n: meta.n, html: html(dir), theme: theme(dir, meta.theme) });
  const key = crypto.createPrivateKey(fs.readFileSync(KEY));
  const pack = { payload, sig: crypto.sign(null, Buffer.from(SIGN_PREFIX + payload, 'utf8'), key).toString('base64') };
  if (!readPackage(pack, { id: meta.id }).theme) throw new Error('The theme in look.json is not right.');
  readPackage(pack, { id: meta.id });                       // refuses to write what the App would refuse
  const out = process.argv[3] || path.join(__dirname, '..', '..', 'dist-looks');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, meta.id + '.json'), JSON.stringify(pack));
  console.log(meta.id + ' version ' + meta.n + ', ' + Math.round(payload.length / 1024) + ' KB');
} else { console.error('Usage: make.js <id> [out folder] | --new-key'); process.exit(1); }
module.exports = { html, theme };
