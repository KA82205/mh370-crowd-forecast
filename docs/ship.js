// The search ship's newest spot and recent path, read and checked from the MH370 Open Search Map's file (CC BY 4.0).
// The timed job uses this (update.js), and so does the page: GitHub can start the job hours late, so the page also asks for the newest spot itself.
const SHIP_FILE = 'https://raw.githubusercontent.com/lilani-dk/mh370-open-search-map/main/layers/oi-ship-live.geojson';
const REGION = { west: 88, east: 100, south: 30, north: 40 };      // the search region; latitudes are degrees south
const inRegion = ([la, lo]) => la > REGION.south && la < REGION.north && lo > REGION.west && lo < REGION.east;
function readShip(j, now = Date.now()) {
  const list = (j?.features ?? []).filter(f => f.properties?.kind === 'ship-now' && f.geometry?.type === 'Point').map(f => {
    const [lo, la] = f.geometry.coordinates, at = String(f.properties.seen_utc), seen = /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(at) ? Date.parse(at.replace(' ', 'T') + ':00Z') : NaN;
    return { f, la: -la, lo, seen, name: String(f.properties.ship) };
  }).filter(s => Number.isFinite(s.seen) && Math.abs(s.la) <= 90 && Math.abs(s.lo) <= 180 && s.seen < now + 36e5 && /^[A-Z0-9 -]{3,30}$/.test(s.name));
  if (!list.length) throw new Error('no ship position in the file');
  const s = list.sort((a, b) => b.seen - a.seen)[0], knots = s.f.properties.speed_kn;
  const route = j.features.find(f => f.properties?.kind === 'ship-route' && f.properties.ship === s.name)?.geometry?.coordinates ?? [];
  const trail = [[]];                          // its recent path inside the search region, in pieces: a new one each time it comes back
  for (const [lo, la] of route) {
    if (!inRegion([-la, lo])) { if (trail.at(-1).length) trail.push([]); continue; }
    const p = [+(-la).toFixed(2), +lo.toFixed(2)];
    if (String(p) !== String(trail.at(-1).at(-1))) trail.at(-1).push(p);
  }
  return { name: s.name.replace(/[A-Z]+/g, w => w[0] + w.slice(1).toLowerCase()), at: [+s.la.toFixed(3), +s.lo.toFixed(3)], seen: new Date(s.seen).toISOString().slice(0, 16) + 'Z',
    knots: typeof knots === 'number' && knots >= 0 && knots < 40 ? knots : null, trail: trail.filter(t => t.length > 1) };
}
if (typeof module !== 'undefined') module.exports = { SHIP_FILE, REGION, readShip };
