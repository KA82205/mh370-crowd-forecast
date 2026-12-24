// Keeps the site's map of the search up to date: where the ship is, and what it has worked on this season.
// Reads two files from the MH370 Open Search Map (CC BY 4.0), checks them, and writes docs/live.js and the numbers in README.md.
// If anything looks wrong it leaves the site as it is.
//   node update.js            what the timed job runs
//   node update.js --force    write even if nothing is new
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const AT = f => path.join(__dirname, f);
const SOURCE = 'https://raw.githubusercontent.com/lilani-dk/mh370-open-search-map/main/layers/';
const SEASON = '2026-27', REGION = { west: 88, east: 100, south: 30, north: 40 };      // the search region; latitudes are degrees south
const QUIET_HOURS = 20, ALARM_DAYS = 3;        // renew the "last checked" date about once a day; complain after three days without a good check

// The search's progress report says 2.7% of the planned lines were done by December 14, which works out to about 200 square km. Bad weather
// and robot checks kept the ship going slowly around a patch five times that size, so that first patch (first-week.json) counts for a fifth.
const FIRST_WEEK = 0.2;

// ---------- the site's own grid and forecast ----------
function site(live) {
  const box = vm.createContext({ console });
  vm.runInContext([fs.readFileSync(AT('docs/data.js'), 'utf8'), live ? `const LIVE=${JSON.stringify(live)};` : '', fs.readFileSync(AT('docs/model.js'), 'utf8'),
    'globalThis.S = { GRID, ROWS, COLS, CELLS, CELL_KM2, CLUES, START, LATS, GUESSES, latest, place, pool, forecast, bestBoxes };'].join('\n'), box);
  return box.S;
}
const oldLive = () => { try { return vm.runInNewContext(fs.readFileSync(AT('docs/live.js'), 'utf8') + ';LIVE'); } catch { return null; } };

// ---------- outlines on the grid ----------
const inRing = (x, y, r) => {
  let on = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [c, d] = r[j]; if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) on = !on; }
  return on;
};
// Share of every grid cell that lies inside the outline. "polys" is a list of polygons, each a list of rings of [longitude, latitude north].
function lay(S, polys, n = 6) {
  const out = new Float64Array(S.CELLS), xs = polys.flatMap(p => p[0].map(q => q[0])), ys = polys.flatMap(p => p[0].map(q => q[1]));
  const w = Math.min(...xs) - 0.1, e = Math.max(...xs) + 0.1, s = Math.min(...ys) - 0.1, t = Math.max(...ys) + 0.1;
  for (let r = 0; r < S.ROWS; r++) for (let c = 0; c < S.COLS; c++) {
    const [la, lo] = S.place(S.GRID.s0 + 4 * r + 2, 2 * c + 1 - S.COLS);
    if (lo < w || lo > e || -la < s || -la > t) continue;
    let k = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const [a, b] = S.place(S.GRID.s0 + 4 * (r + (i + 0.5) / n), 2 * (c + (j + 0.5) / n) - S.COLS);
      if (polys.some(p => inRing(b, -a, p[0]) && !p.slice(1).some(h => inRing(b, -a, h)))) k++;
    }
    out[r * S.COLS + c] = k / n / n;
  }
  return out;
}
// The same packing as in data.js: a letter A to J for 0/9 to 9/9 of the cell, then how many cells in a row (base 36).
function pack(cells) {
  let out = '', last = '', n = 0;
  for (const v of cells) {
    const l = String.fromCharCode(65 + Math.round(9 * v));
    if (l === last) n++; else { if (n) out += last + n.toString(36); last = l; n = 1; }
  }
  return out + last + n.toString(36);
}

// ---------- reading and checking the two files ----------
const fail = why => { throw new Error(why); };
const day = /^\d{4}-\d\d-\d\d$/, minute = /^\d{4}-\d\d-\d\d \d\d:\d\d$/;
function readShip(j, now = Date.now()) {
  const list = (j?.features ?? []).filter(f => f.properties?.kind === 'ship-now' && f.geometry?.type === 'Point').map(f => {
    const [lo, la] = f.geometry.coordinates, at = String(f.properties.seen_utc), seen = minute.test(at) ? Date.parse(at.replace(' ', 'T') + ':00Z') : NaN;
    return { f, la: -la, lo, seen, name: String(f.properties.ship) };
  }).filter(s => Number.isFinite(s.seen) && Math.abs(s.la) <= 90 && Math.abs(s.lo) <= 180 && s.seen < now + 36e5 && /^[A-Z0-9 -]{3,30}$/.test(s.name));
  if (!list.length) fail('no ship position in the file');
  const s = list.sort((a, b) => b.seen - a.seen)[0], knots = s.f.properties.speed_kn;
  const route = j.features.find(f => f.properties?.kind === 'ship-route' && f.properties.ship === s.name)?.geometry?.coordinates ?? [];
  const trail = [[]];                          // its recent path inside the search region, in pieces: a new one each time it comes back
  for (const [lo, la] of route) {
    if (!(lo > REGION.west && lo < REGION.east && -la > REGION.south && -la < REGION.north)) { if (trail.at(-1).length) trail.push([]); continue; }
    const p = [+(-la).toFixed(2), +lo.toFixed(2)];
    if (String(p) !== String(trail.at(-1).at(-1))) trail.at(-1).push(p);
  }
  return { name: s.name.replace(/[A-Z]+/g, w => w[0] + w.slice(1).toLowerCase()), at: [+s.la.toFixed(3), +s.lo.toFixed(3)], seen: new Date(s.seen).toISOString().slice(0, 16) + 'Z',
    knots: typeof knots === 'number' && knots >= 0 && knots < 40 ? knots : null, trail: trail.filter(t => t.length > 1) };
}
function readSeason(j) {
  const f = (j?.features ?? []).find(q => q.properties?.kind === 'ship-footprint') ?? fail('no outline of this season in the file');
  const polys = f.geometry?.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry?.type === 'MultiPolygon' ? f.geometry.coordinates : fail('the outline is not a polygon');
  const [from, to] = String(f.properties.dates).split(' to ');
  if (!day.test(from) || !day.test(to) || from > to) fail(`odd dates: ${f.properties.dates}`);
  if (!polys.length || polys.some(p => !p.length || p.some(r => r.length < 4))) fail('the outline has a broken ring');
  for (const [lo, la] of polys.flat(2)) if (!(lo >= REGION.west && lo <= REGION.east && -la >= REGION.south && -la <= REGION.north)) fail(`a corner of the outline is outside the search region: ${lo}, ${la}`);
  return { from, to, polys };
}
// This season's scans on the grid. The first week's patch counts for a fifth, everything the outline has gained since counts in full.
function season(S, { from, to, polys }, first) {
  const all = lay(S, polys), start = lay(S, first), cells = all.map((v, i) => FIRST_WEEK * Math.min(v, start[i]) + Math.max(0, v - start[i]));
  const km2 = Math.round(cells.reduce((a, b) => a + b) * S.CELL_KM2), outlineKm2 = Math.round(all.reduce((a, b) => a + b) * S.CELL_KM2);
  if (!(outlineKm2 > 0 && outlineKm2 < 20000)) fail(`the outline covers ${outlineKm2} square km`);
  return { key: SEASON, from, to, km2, outlineKm2, outline: polys.map(p => p.map(r => r.map(([lo, la]) => [+(-la).toFixed(3), +lo.toFixed(3)]))), cells: pack(cells) };
}
// What to do with a new reading next to the one on the site: never go back in time, and never lose a big part of the outline.
function merge(was, ship, scans) {
  const notes = [];
  if (was?.ship && ship.seen < was.ship.seen) { notes.push(`the ship position is older than ours (${ship.seen})`); ship = was.ship; }
  if (was?.season && scans.to < was.season.to) { notes.push(`the scans end earlier than ours (${scans.to})`); scans = was.season; }
  else if (was?.season && scans.outlineKm2 < 0.7 * was.season.outlineKm2) { notes.push(`the scanned outline shrank from ${was.season.outlineKm2} to ${scans.outlineKm2} square km`); scans = was.season; }
  return { ship, season: scans, notes };
}

// ---------- the numbers ----------
function answer(live) {
  const S = site(live), T = S.START, f = S.forecast(S.pool(Object.fromEntries(S.CLUES.map(c => [c, T[c] / 100]))), { glide: T.glide / 100, sonar: T.sonar / 100 }), b = S.bestBoxes(f.fresh, 1)[0], [la, lo] = S.place(b.s, b.x);
  const r = Math.PI / 180, miles = 7917.5 * Math.asin(Math.sqrt(Math.sin((31.95 - la) * r / 2) ** 2 + Math.cos(la * r) * Math.cos(31.95 * r) * Math.sin((115.86 - lo) * r / 2) ** 2));
  const a = { middle: f.middle, north: f.north, south: f.south, la, lo, share: b.share, season: f.season, miles };
  if (!Object.values(a).every(Number.isFinite) || a.north < 20 || a.south > 41.4 || a.middle < 30 || a.middle > 38 || !(a.share > 0.001 && a.share < 0.2) || a.season < 0 || a.season > 0.3) fail(`the forecast came out odd: ${JSON.stringify(a)}`);
  return a;
}
const MARK = ['<!-- update.js writes this table -->', '<!-- end -->'];
const table = (a, live) => `${MARK[0]}
| | |
|---|---|
| Best guess | near ${Math.round(a.middle)}°S, about ${(100 * Math.round(a.miles / 100)).toLocaleString('en')} miles west of Perth, Australia |
| 8 in 10 range | ${Math.round(a.north)}°S to ${Math.round(a.south)}°S along the 7th arc, the line where the plane's last satellite signal puts it |
| Best spot nobody has scanned | around ${a.la.toFixed(1)}°S, ${a.lo.toFixed(1)}°E, with about ${(100 * a.share).toFixed(a.share < 0.0095 ? 1 : 0)}% of the odds |
| Chance the rest of this season's search finds it | ${a.season > 0.001 ? `about 1 in ${Number((1 / a.season).toPrecision(2)).toLocaleString('en')}` : 'under 1 in 1,000'} |
| Last checked | ${new Date(live.checked).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })} |
${MARK[1]}`;

// ---------- the job ----------
async function get(file) {
  for (let n = 1; ; n++) {
    try {
      const r = await fetch(SOURCE + file, { signal: AbortSignal.timeout(30e3) });
      if (!r.ok) fail(`${file}: HTTP ${r.status}`);
      return await r.json();
    } catch (e) { if (n === 3) throw e; await new Promise(go => setTimeout(go, 5e3 * n)); }
  }
}
async function main() {
  const was = oldLive(), force = process.argv.includes('--force'), now = new Date();
  let live, notes, a;
  try {
    const [shipFile, scanFile] = await Promise.all(['oi-ship-live.geojson', 'oi-2026-ship.geojson'].map(get));
    const S = site(), first = JSON.parse(fs.readFileSync(AT('first-week.json'), 'utf8')).outline;
    const m = merge(was, readShip(shipFile), season(S, readSeason(scanFile), first));
    notes = m.notes; live = { auto: true, checked: now.toISOString().slice(0, 16) + 'Z', ship: m.ship, season: m.season };
    a = answer(live);
  } catch (e) {
    const days = was ? (now - Date.parse(was.checked)) / 864e5 : Infinity;
    console.log(`::${days > ALARM_DAYS ? 'error' : 'warning'}::Not updated, the site stays as it is: ${e.message}`);
    if (days > ALARM_DAYS) process.exitCode = 1;               // GitHub then sends an email
    return;
  }
  notes.forEach(n => console.log(`::warning::Kept what we had: ${n}`));
  const same = was && JSON.stringify([was.ship, was.season]) === JSON.stringify([live.ship, live.season]);
  if (same && !force && now - Date.parse(was.checked) < QUIET_HOURS * 36e5) return console.log('Nothing new.');
  fs.writeFileSync(AT('docs/live.js'), `// Written by update.js: the search ship and what it has worked on this season. From the MH370 Open Search Map (CC BY 4.0), with ship positions\n// from Global Fishing Watch and MH370-CAPTION. Latitudes are degrees south. "cells" is packed like SCANS in data.js.\nconst LIVE=${JSON.stringify(live)};\n`);
  const readme = fs.readFileSync(AT('README.md'), 'utf8'), i = readme.indexOf(MARK[0]), k = readme.indexOf(MARK[1]);
  if (i >= 0 && k > i) fs.writeFileSync(AT('README.md'), readme.slice(0, i) + table(a, live) + readme.slice(k + MARK[1].length));
  const what = [!same || force ? null : 'checked, nothing new', !was || was.ship.seen !== live.ship.seen ? `ship at ${live.ship.at[0].toFixed(1)}S ${live.ship.at[1].toFixed(1)}E` : null, !was || was.season.cells !== live.season.cells ? `scans to ${live.season.to}` : null].filter(Boolean).join(', ') || (force ? 'rebuilt by hand' : 'small changes');
  console.log(`Updated: ${what}. ${live.season.km2} square km scanned this season; the rest of it finds the plane 1 time in ${(1 / a.season).toFixed(1)}; best spot ${a.la.toFixed(2)}S ${a.lo.toFixed(2)}E.`);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `changed=true\nwhat=${what}\n`);
}

module.exports = { site, lay, pack, readShip, readSeason, season, merge, answer, table, FIRST_WEEK };
if (require.main === module) main();
