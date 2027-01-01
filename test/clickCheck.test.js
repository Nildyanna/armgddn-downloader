const test = require('node:test'); const assert = require('node:assert');
const fs = require('node:fs'), path = require('node:path');
const { createClickCheck, PATH } = require('../native/clickCheck');

const err = (status, code) => Object.assign(new Error('x'), { status, body: code ? { code } : null });
function setup(answer, extra = {}) {
  const s = { t: 1e6, token: 'A', calls: [] };
  s.c = createClickCheck({ get: (p, o) => { s.calls.push([p, o]); return answer(s.calls.length); }, getToken: () => s.token, now: () => s.t, ...extra });
  return s;
}

test('a click asks the site, and a burst of clicks shares one answer', async () => {
  const s = setup(async () => ({ success: true, member: true }));
  assert.deepEqual(await Promise.all([s.c.click(), s.c.click(), s.c.click()]), ['in', 'in', 'in']);
  assert.equal(await s.c.click(), 'in');
  assert.deepEqual(s.calls, [[PATH, { ttlMs: 0, fresh: true }]]);
  s.t += 3000;
  await s.c.click();
  assert.equal(s.calls.length, 2);
});

test('only a clear answer signs anyone out', async () => {
  const say = (e) => setup(async () => { throw e; }).c.click();
  assert.equal(await say(err(401, 'NOT_IN_CHANNEL')), 'left');
  assert.equal(await say(err(401)), 'expired');
  for (const e of [err(0), err(404), err(429), err(500), err(403)]) assert.equal(await say(e), 'unknown');
  assert.equal(await setup(async () => ({ success: true, member: null })).c.click(), 'unknown');
});

test('not signed in: nothing is asked', async () => {
  const s = setup(async () => ({ member: true })); s.token = '';
  assert.equal(await s.c.click(), 'unknown');
  assert.equal(s.calls.length, 0);
});

test('a download stops for someone who left, and for nobody else', async () => {
  await assert.rejects(setup(async () => { throw err(401, 'NOT_IN_CHANNEL'); }).c.gate(), (e) => e.kind === 'auth' && /no longer in the ARMGDDN/.test(e.message));
  await setup(async () => ({ member: true })).c.gate();
  await setup(async () => { throw err(500); }).c.gate();
  await setup(() => new Promise(() => { }), { gateMs: 20 }).c.gate();      // a site that never answers does not hold it up
});

test('after signing in again the old answer is forgotten, even one still on its way', async () => {
  let refuse;
  const s = setup((n) => (n === 1 ? new Promise((_, no) => { refuse = no; }) : Promise.resolve({ member: true })));
  const old = s.c.click();
  s.token = 'B';
  assert.equal(await s.c.click(), 'in');
  refuse(err(401, 'NOT_IN_CHANNEL'));
  assert.equal(await old, 'unknown');
  assert.equal(await s.c.click(), 'in');
});

test('every click in the window and in a look is checked, and both ways of starting a download wait for it', () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const app = read('renderer/native/app.mjs'), bridge = read('native/bridge.js');
  assert.match(app, /window\.addEventListener\('click', clickCheck, true\)/);
  assert.match(app, /onClicked=\$\{clickCheck\}/);
  assert.match(read('renderer/native/lookFrame.mjs'), /LOOK_CLICKS\.has\(m\.t\)[^\n]*onClicked/);
  for (const h of ['native:download', 'native:downloadBatch']) assert.match(bridge.slice(bridge.indexOf(`'${h}'`)).slice(0, 1400), /await clicks\.gate\(\)/, h);
});
