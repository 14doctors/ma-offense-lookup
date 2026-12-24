// Static checks for the malegislature.gov link builder, stale-entry
// flags, and February 2026 edition labelling in index.html, plus
// dataset counts. Run: node tests/link-stale-checks.js
// Extracts the two pure helper functions from index.html so the
// test cannot drift from the shipped code.
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const data = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'data', 'crime_list.json'), 'utf8'));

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
eq(mglUrl('c. 265 s. 43A(b)(2)'),
   'https://malegislature.gov/Laws/GeneralLaws/Chapter265/Section43A', 'c.265 43A');
eq(mglUrl('Common Law'), null, 'common law unlinked');
eq(mglUrl('St. 2014 c. 80 s. 12'), null, 'session law unlinked');
eq(mglUrl('c. 40 App. s. 1-12'), null, 'appendix unlinked');
eq(mglUrl(''), null, 'empty unlinked');

// Feb. 2026 stale set: abortion (pre-2020 citations retained in
// source), marihuana possession, fentanyl mandatory floor blank.
if (!staleNote('c. 112 s. 12L', 'ABORTION; PREGNANCY EXISTING FOR LESS THAN 24 WEEKS; VIOLATION')) { failures++; console.error('FAIL stale abortion'); }
if (!staleNote('c. 94C s. 34', 'MARIHUANA +1 OZ, POSSESS')) { failures++; console.error('FAIL stale marihuana'); }
if (!staleNote('c. 94C s. 32E(c 1/2)', 'FENTANYL, TRAFFICK IN')) { failures++; console.error('FAIL stale fentanyl'); }
// Resolved in Feb. 2026: $1,200 larceny, $250 shoplifting; remaining
// c. 266 $250 titles state current thresholds and must not flag.
eq(staleNote('c. 266 s. 30(1)', 'LARCENY OVER $1,200'), null, 'larceny $1,200 unflagged');
eq(staleNote('c. 266 s. 30A', 'SHOPLIFTING; OVER $250.00'), null, 'shoplifting $250 unflagged');
eq(staleNote('c. 266 s. 30(5)', 'LARCENY FROM ELDER/DISABLED PERSON; OVER $250.00'), null, 'elder larceny $250 unflagged');
eq(staleNote('c. 265 s. 13A(a)', 'A&B'), null, 'stable entry unflagged');

if (!html.includes('may have been created or renamed after February 2026')) {
  failures++; console.error('FAIL empty-state post-Feb-2026 line missing');
}
if (!html.includes('February 2026 edition')) {
  failures++; console.error('FAIL February 2026 edition label missing');
}
if (html.includes('Historical snapshot')) {
  failures++; console.error('FAIL stale historical-snapshot label remains');
}

// Level 0 dedicated note (Dec. 23, 2026): present at the filter,
// shown only when level 0 is selected, with origin/advisory copy
// and the Commission guidelines link.
for (const s of [
  'id="level0-note"',
  'Level 0 — why zero?',
  'November 2017 revision of the advisory sentencing guidelines',
  'adjudication without more',
  'advisory only and have never been enacted',
  'Only nine offenses are ranked level 0',
  'assigned level 0 for criminal-history purposes',
  'https://www.mass.gov/info-details/sentencing-guidelines-step-3-chapter-3',
  "level0Note.classList.toggle('show', state.levels.has('0'))",
]) {
  if (!html.includes(s)) { failures++; console.error('FAIL level 0 note missing: ' + s); }
}

// Dataset counts (Feb. 2026 re-extraction, Dec. 23, 2026)
const F = {};
data.fields.forEach((name, i) => { F[name] = i; });
eq(data.rows.length, 2212, 'row count');
let linked = 0, stale = 0, tentative = 0, level0 = 0;
for (const r of data.rows) {
  if (mglUrl(r[F.offense_ref])) linked++;
  if (staleNote(r[F.offense_ref], r[F.offense_title])) stale++;
  if (r[F.level_status] === 'T') tentative++;
  if (r[F.level_number] === '0') level0++;
}
eq(linked, 2173, 'linked rows');
eq(data.rows.length - linked, 39, 'unlinked rows');
eq(stale, 7, 'stale-flagged rows');
eq(tentative, 0, 'tentative rows');
eq(level0, 9, 'level 0 rows');
// Headline presence: image-based sexual abuse, level 4
const img = data.rows.find(r => r[F.offense_ref] === 'c. 265 s. 43A(b)(2)');
if (!img || img[F.level_number] !== '4') { failures++; console.error('FAIL 43A(b)(2) level 4'); }

if (failures) { console.error(failures + ' failure(s)'); process.exit(1); }
console.log('All link/stale/empty-state/dataset checks passed.');
