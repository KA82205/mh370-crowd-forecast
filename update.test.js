// node --test
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { site, lay, pack, readShip, readSeason, season, merge, answer, table, FIRST_WEEK } = require('./update.js');
const S = site(), first = JSON.parse(fs.readFileSync(path.join(__dirname, 'first-week.json'), 'utf8')).outline;
const square = (lo, la, w = 0.3) => [[[lo - w, la - w], [lo + w, la - w], [lo + w, la + w], [lo - w, la + w], [lo - w, la - w]]];
const scans = (polys, dates = '2026-12-07 to 2026-12-28') => ({ features: [{ properties: { kind: 'ship-footprint', dates }, geometry: { type: 'MultiPolygon', coordinates: polys } }] });
const ship = (more = {}, at = [94.936, -34.237]) => ({ features: [{ properties: { kind: 'ship-now', ship: 'ARMADA 86 05', seen_utc: '2026-12-24 07:30', speed_kn: 0.5, ...more }, geometry: { type: 'Point', coordinates: at } }] });
const NOW = Date.parse('2026-12-24T09:00Z');
const km2 = cells => cells.reduce((a, b) => a + b) * S.CELL_KM2;

test('an outline keeps its size on the grid', () => {
  const real = (0.6 * 111.2) ** 2 * Math.cos(34 * Math.PI / 180), got = km2(lay(S, [square(95, -34)]));
  assert.ok(Math.abs(got / real - 1) < 0.02, `${got} against ${real}`);
  assert.equal(km2(lay(S, [[...square(95, -34), ...square(95, -34, 0.29)]])) < 0.1 * real, true, 'a hole is left out');
});
test('packing matches the way data.js is read', () => {
  const cells = lay(S, [square(95, -34)]), a = new Float32Array(S.CELLS);
  let i = 0;
  for (const [, v, n] of pack(cells).matchAll(/([A-J])([0-9a-z]+)/g)) { const e = i + parseInt(n, 36); while (i < e) a[i++] = (v.charCodeAt(0) - 65) / 9; }
  assert.equal(i, S.CELLS);
  cells.forEach((v, k) => assert.ok(Math.abs(v - a[k]) <= 1 / 18 + 1e-6));
});
test('the first week counts for a fifth, new ground in full', () => {
  const a = season(S, readSeason(scans(first, '2026-12-07 to 2026-12-13')), first), b = season(S, readSeason(scans([...first, square(95, -34)])), first), added = km2(lay(S, [square(95, -34)]));
  assert.ok(Math.abs(a.km2 - FIRST_WEEK * a.outlineKm2) <= 1 && a.km2 > 180 && a.km2 < 220, `${a.km2} square km, the official 2.7% is 200`);
  assert.ok(Math.abs(b.km2 - a.km2 - added) < 2);
});
test('the ship is read, tidied and never from the future', () => {
  const s = readShip(ship(), NOW);
  assert.deepEqual([s.name, s.at, s.seen, s.knots], ['Armada 86 05', [34.237, 94.936], '2026-12-24T07:30Z', 0.5]);
  assert.throws(() => readShip(ship({ seen_utc: '2026-12-25 07:30' }), NOW));
  assert.throws(() => readShip(ship({ seen_utc: 'soon' }), NOW));
  assert.throws(() => readShip(ship({ ship: '<b>x</b>' }), NOW));
  assert.throws(() => readShip({ features: [] }, NOW));
  assert.equal(readShip(ship({ speed_kn: null }), NOW).knots, null);
});
test('the path is cut where the ship was out of the region', () => {
  const file = ship();
  file.features.push({ properties: { kind: 'ship-route', ship: 'ARMADA 86 05' }, geometry: { type: 'LineString', coordinates: [[103, -5], [91, -35.5], [91, -35.5], [91.4, -35.2], [115.7, -32], [99, -33.4], [94.9, -34.2]] } });
  assert.deepEqual(readShip(file, NOW).trail, [[[35.5, 91], [35.2, 91.4]], [[33.4, 99], [34.2, 94.9]]]);
});
test('a broken outline is refused', () => {
  assert.throws(() => readSeason({ features: [] }), /no outline/);
  assert.throws(() => readSeason(scans([square(120, -34)])), /outside/);
  assert.throws(() => readSeason(scans([square(95, 34)])), /outside/);
  assert.throws(() => readSeason(scans([[[[95, -34], [95, -34]]]])), /broken/);
  assert.throws(() => readSeason(scans([square(95, -34)], 'yesterday')), /dates/);
  assert.throws(() => season(S, readSeason(scans([square(94, -35, 3)])), first), /covers/);
});
test('older or much smaller data never replaces what the site has', () => {
  const s = readShip(ship(), NOW), big = season(S, readSeason(scans([...first, square(95, -34)])), first), small = season(S, readSeason(scans(first, '2026-12-07 to 2026-12-29')), first), was = { ship: s, season: big };
  assert.equal(merge(was, { ...s, seen: '2026-12-20T00:00Z' }, big).ship, s);
  assert.equal(merge(was, s, small).season, big);
  assert.equal(merge(was, s, { ...big, to: '2026-12-20' }).season, big);
  assert.equal(merge(null, s, small).season, small);
});
test('the page reads the ship the way the job does', () => {
  const page = fs.readFileSync(path.join(__dirname, 'docs/index.html'), 'utf8'), spot = f => page.indexOf(`<script src="${f}`);
  assert.ok(spot('model.js') > 0 && spot('ship.js') > spot('model.js') && spot('map.js') > spot('ship.js'));
  assert.equal(readShip, require('./docs/ship.js').readShip);
});
test('the site counts its guesses right', () => {
  const said = (f, re) => [...fs.readFileSync(path.join(__dirname, f), 'utf8').matchAll(re)].map(m => Number(m[1])), teams = S.latest().length;
  const counts = said('docs/index.html', /\b(\d+) (?:expert guesses|guesses come from)/g);
  assert.ok(counts.length >= 3 && counts.every(n => n === teams), `the page says ${counts}, the data holds ${teams}`);
  const kinds = said('docs/index.html', /<p>(\d+) guess(?:es)?[.,]/g);
  assert.deepEqual(kinds, ['path', 'drift', 'radio', 'other'].map(k => S.latest().filter(g => g.kind === k).length));
  assert.deepEqual(said('README.md', /the (\d+) published guesses/g), [S.GUESSES.length]);
});
test('no odds land where the fuel could not take the plane', () => {
  const post = S.pool({ path: 0.9, drift: 0.85, radio: 0.1, other: 0.03 }), share = (a, b) => post.reduce((s, v, i) => s + (S.LATS[i] >= a && S.LATS[i] < b ? v : 0), 0);
  assert.equal(share(39.95, 42), 0);
  assert.ok(share(39, 39.95) < share(38, 39) && share(38, 39) > 0);
  assert.ok(Math.abs(share(0, 42) - 1) < 1e-9);
});
test('scanning a spot without a find moves the odds away from it', () => {
  const live = sc => ({ auto: true, checked: '2026-12-24T09:00Z', ship: readShip(ship(), NOW), season: sc });
  const before = answer(live(season(S, readSeason(scans(first)), first))), after = answer(live(season(S, readSeason(scans([...first, square(before.lo, -before.la)])), first)));
  assert.ok(after.share < before.share && Math.hypot(after.la - before.la, after.lo - before.lo) > 0.2, 'the best spot moves on');
  assert.ok(after.season < before.season, 'less ground left means a smaller chance');
  assert.match(table(before, live()), /Best guess \| near 34°S, about 1,200 miles west/);
});
