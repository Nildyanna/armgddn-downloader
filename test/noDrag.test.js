const test = require('node:test'); const assert = require('node:assert'); const fs = require('node:fs'); const path = require('node:path');
const DIR = path.join(__dirname, '..', 'renderer', 'native');
test('a drag never starts in the App (COMPANION-6V: starting one crashed Electron)', async () => {
  const { installNoDrag } = await import('../renderer/native/noDrag.mjs');
  const win = new EventTarget(); installNoDrag(win);
  const e = new Event('dragstart', { cancelable: true }); win.dispatchEvent(e);
  assert.equal(e.defaultPrevented, true);
});
test('it is on before the first screen, and no screen relies on dragging', () => {
  const app = fs.readFileSync(path.join(DIR, 'app.mjs'), 'utf8');
  assert.ok(app.indexOf('installNoDrag(window)') > 0 && app.indexOf('installNoDrag(window)') < app.indexOf('render(html`<${App} />`'));
  for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.mjs'))) assert.doesNotMatch(fs.readFileSync(path.join(DIR, f), 'utf8'), /draggable=|ondragstart=/i, f);
});
