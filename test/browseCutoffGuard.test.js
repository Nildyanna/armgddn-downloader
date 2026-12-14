'use strict';
// Dec 14 2026 (member on 7.31.0): a network that resets long connections cut the PC Games, PCVR Games and Testing/PC lists part way.
// The page read `top.data.files` on a reply with no data, crashed, and the tab spun for ever. Every read of a browse reply's files must
// check the data first, and the main list must end its loading with a message and a way to try again.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');

test('no unguarded `.data.files` read in renderer/native/app.mjs', () => {
  const bad = [];
  src.split('\n').forEach((line, i) => {
    const re = /([A-Za-z_$][\w$]*)\.data\.files/g;
    let m;
    while ((m = re.exec(line))) {
      const before = line.slice(0, m.index);
      if (!before.endsWith(m[1] + '.data && ')) bad.push(`app.mjs:${i + 1}: ${m[0]}`);
    }
  });
  assert.deepStrictEqual(bad, []);
});

test('the main list ends its loading on any failed or empty browse and offers Try again', () => {
  const at = src.indexOf('api.browse(remote, folder).then(');
  assert.ok(at > 0, 'main list browse found');
  const block = src.slice(at, src.indexOf('}, [remote, folder', at));
  assert.match(block, /\.catch\(/, 'a thrown browse is caught');
  assert.match(block, /if \(!Array\.isArray\(files\)\)/, 'a reply without a file list is a failure');
  assert.match(src, /\}, \[remote, folder, browseTry\]\);/, 'Try again reloads the list');
  assert.match(src, /setBrowseTry\(\(n\) => n \+ 1\); \}\}>Try again<\/button>/);
});
