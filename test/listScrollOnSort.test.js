'use strict';
// 7.0.1: changing the sort (or the filter, search or direction) puts the list back at the top. Before, the list kept its scroll
// position, so "Added" showed the middle of the new order and looked unsorted (Onyx and George, 2026-11-29).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

test('a new sort, direction, category or search scrolls the list to the top, except while Back/Forward restores a spot', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'native', 'app.mjs'), 'utf8');
  const m = src.match(/useEffect\(\(\) => \{\s*if \(pendingTop\.current != null\) return;\s*const el = document\.querySelector\('main\.grid, main\.list'\);\s*if \(el\) el\.scrollTop = 0;\s*\}, \[sort, reverse, category, query\]\);/);
  assert.ok(m, 'the scroll-to-top effect on sort/reverse/category/query is missing');
  assert.ok(src.indexOf('const pendingTop = useRef(') < m.index, 'pendingTop must be declared before the effect uses it');
});
