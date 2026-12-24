// Static checks for the malegislature.gov link builder and stale-entry
// flags in index.html. Run: node tests/link-stale-checks.js
// Extracts the two pure helper functions and the chapter map from
// index.html so the test cannot drift from the shipped code.
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function extract(name) {
  const start = html.indexOf(name);
  if (start === -1) throw new Error('not found: ' + name);
  return start;
}
const fnStart = extract('function mglUrl');
const fnEnd = html.indexOf('\n  // ── Verified stale', fnStart);
const staleStart = extract('function staleNote');
const staleEnd = html.indexOf('\n  function renderRow', staleStart);
const code = html.slice(fnStart, fnEnd) + '\n' +
             html.slice(staleStart, staleEnd) + '\n' +
             'module.exports = { mglUrl, staleNote };';
const m = { exports: {} };
new Function('module', 'exports', code)(m, m.exports);
const { mglUrl, staleNote } = m.exports;

let failures = 0;
function eq(actual, expected, label) {
  if (actual !== expected) {
    failures++;
    console.error('FAIL', label, '\n  got     ', actual, '\n  expected', expected);
  }
}
eq(mglUrl('c. 265 s. 13A(a)'),
   'https://malegislature.gov/Laws/GeneralLaws/Chapter265/Section13A', 'c.265 13A');
eq(mglUrl('c. 266 s. 30(1)'),
   'https://malegislature.gov/Laws/GeneralLaws/Chapter266/Section30', 'c.266 30');
eq(mglUrl('c. 94C s. 32E(c 1/2)'),
   'https://malegislature.gov/Laws/GeneralLaws/Chapter94C/Section32E', 'c.94C 32E');
eq(mglUrl('c. 140 s. 121'),
   'https://malegislature.gov/Laws/GeneralLaws/Chapter140/Section121', 'c.140 121');
eq(mglUrl('Common Law'), null, 'common law unlinked');
eq(mglUrl('St. 2014 c. 80 s. 12'), null, 'session law unlinked');
eq(mglUrl('c. 40 App. s. 1-12'), null, 'appendix unlinked');
eq(mglUrl(''), null, 'empty unlinked');

if (!staleNote('c. 266 s. 30(1)', 'LARCENY OVER $250')) { failures++; console.error('FAIL stale larceny'); }
if (!staleNote('c. 266 s. 30A', 'SHOPLIFTING; OVER $100.00')) { failures++; console.error('FAIL stale shoplifting'); }
if (!staleNote('c. 112 s. 12L', 'ABORTION; PREGNANCY EXISTING FOR LESS THAN 24 WEEKS; VIOLATION')) { failures++; console.error('FAIL stale abortion'); }
if (!staleNote('c. 94C s. 34', 'MARIHUANA +1 OZ, POSSESS')) { failures++; console.error('FAIL stale marihuana'); }
eq(staleNote('c. 265 s. 13A(a)', 'A&B'), null, 'stable entry unflagged');
eq(staleNote('c. 18 s. 5L(c)(2)', 'FOOD STAMP TRAFFICKING, OVER $250'), null, 'non-c.266 $250 unflagged');

if (!html.includes('may have been created or renamed after December 2015')) {
  failures++; console.error('FAIL empty-state post-2015 line missing');
}
if (!html.includes('Historical snapshot')) {
  failures++; console.error('FAIL historical-snapshot label missing');
}

if (failures) { console.error(failures + ' failure(s)'); process.exit(1); }
console.log('All link/stale/empty-state checks passed.');
