import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Run with node tests/sentencing-grid.mjs. Exercises the real inline
// script with the real corpus and minimal DOM/event stubs, no dependencies.
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
const raw = JSON.parse(fs.readFileSync(new URL('data/crime_list.json', root), 'utf8'));
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
function element(attrs = {}) {
  const classes = new Set(), handlers = {};
  return {
    innerHTML: '', textContent: '', style: {}, value: '', handlers,
    classList: {
      toggle(k, force) { const on = force === undefined ? !classes.has(k) : force; if (on) classes.add(k); else classes.delete(k); return on; },
      contains: k => classes.has(k), add: k => classes.add(k), remove: k => classes.delete(k),
    },
    querySelectorAll: () => [], addEventListener: (k, f) => { handlers[k] = f; },
    getAttribute: k => attrs[k], focus() {},
  };
}
const nodes = new Map();
const get = id => { if (!nodes.has(id)) nodes.set(id, element()); return nodes.get(id); };
const levels = Array.from({ length: 10 }, (_, i) => element({'data-level': String(i)}));
const types = ['Felony', 'Misd.'].map(p => element({'data-penalty': p}));
vm.runInNewContext(script, {
  document: { getElementById: get, querySelectorAll: q => q === '.chip[data-level]' ? levels : q === '.chip[data-penalty]' ? types : q === '.chip' ? [...levels, ...types] : [] },
  fetch: async () => ({ ok: true, json: async () => raw }), setTimeout, clearTimeout,
});
await new Promise(resolve => setImmediate(resolve));
assert.equal(get('count').textContent, '2,212');
const grid = get('grid-body').innerHTML;
const cells = [...grid.matchAll(/<td class="cell zone-([IDMN])(?: empty)?" data-level="(\d)" data-hist="([A-E])"/g)];
const expected = ['NNNNN','MMMDD','MDDDD','DDDDD','DDDII','DDIII','IIIII','IIIII','IIIII','IIIII'];
assert.equal(cells.length, 50);
for (const [,zone,level,history] of cells) assert.equal(zone, expected[Number(level)][history.charCodeAt(0)-65], `Zone ${level}/${history}`);
// The two misclassified ranges and a neighboring incarceration cell.
for (const [l,h,r] of [[5,'B','24–36'],[4,'C','6–30'],[5,'C','36–54']]) {
  const re = new RegExp(`data-level="${l}" data-hist="${h}"[^>]*>${r}`);
  assert.match(grid, re);
}
const rows = [...grid.matchAll(/<tr><th class="row-header">(\d)[\s\S]*?<td class="prob(?: empty)?">([^<]*)<\/td><\/tr>/g)];
assert.deepEqual(rows.map(([,l,p])=>[l,p]), [['9','—'],['8','3 Yrs'],['7','3 Yrs'],['6','3 Yrs'],['5','2 Yrs'],['4','2 Yrs'],['3','2 Yrs'],['2','1 Yr'],['1','1 Yr'],['0','—']]);
assert.match(grid, /Suggested max\. probation/);
assert.match(grid, /advisory Figure 3/);
assert.match(grid, /not a legally binding sentence or parole calculation/);
assert.doesNotMatch(grid, /Mandatory incarceration/);
const levelIdx = raw.fields.indexOf('level_number');
for (const level of [4,5,9]) {
  get('clear-all').handlers.click();
  levels[level].handlers.click();
  const idx = raw.rows.findIndex(r => r[levelIdx] === String(level));
  assert.ok(idx >= 0);
  assert.match(get('results').innerHTML, new RegExp(`data-idx="${idx}"`));
  const li = { getAttribute: () => String(idx) };
  get('results').handlers.click({ target: { closest: q => q === '.result' ? li : null } });
  const result = get('results').innerHTML;
  const strip = result.match(/<div class="row-strip">([\s\S]*?)<div class="row-context-note">/)[1];
  const stripZones = [...strip.matchAll(/<div class="cell zone-([IDMN])(?: empty)?"/g)].map(m=>m[1]).join('');
  assert.equal(stripZones, expected[level], `Expanded offense level ${level}`);
  assert.match(result, /Actual sentences and parole eligibility depend on governing law/);
  if(level === 9) assert.doesNotMatch(strip,/3 Yrs/);
}
get('clear-all').handlers.click();
levels[0].handlers.click();
assert.equal(get('count').textContent, '9');
assert.equal(get('level0-note').classList.contains('show'), true);
get('clear-all').handlers.click();
assert.equal(get('count').textContent, '2,212');
assert.equal(get('level0-note').classList.contains('show'), false);
console.log('PASS: 50 grid zones, probation rows, selected ranges, expanded result strips, advisory warnings, and corpus/filter counts.');
