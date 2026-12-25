// The simple page: its maps, the search ship, the counting pictures and the map where people drop their own pin. It always uses the starting settings.
// Needs data.js, model.js and map.js. "The night it vanished" is in night.js.
let dropPin;                                   // shows the pin from a link that ends in #pin=34.10S,95.20E
{
const f = forecast(pool(Object.fromEntries(CLUES.map(c => [c, START[c] / 100]))), { glide: START.glide / 100, sonar: START.sonar / 100 });
const best = bestBoxes(f.fresh, 1)[0], [bestLa, bestLo] = place(best.s, best.x);

const words = (x, y, rows, size, side = 'start', style = '') => rows.map((r, i) => text(x, y + i * size * 1.22, r, `text-anchor="${side}" class="halo" style="font-size:${size}px;${style}"`)).join('');
const dot = (x, y, r = 5.5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--ink)" stroke="var(--sea)" stroke-width="2" paint-order="stroke"/>`;
const land = V => `<path d="${landPath(V.X, V.Y)}" fill="var(--land)" stroke="var(--ink)" stroke-width=".8"/>`;
const pin = (V, la, lo) => `<g transform="translate(${V.P([la, lo])})"><path d="M0 0C-3-7-10-12-10-20A10 10 0 1 1 10-20C10-12 3-7 0 0Z" fill="var(--ink)" stroke="var(--sea)" stroke-width="2" paint-order="stroke"/><circle cy="-20" r="3.8" fill="var(--sea)"/></g>`;
const pinAt = (V, la, lo, name, side = V.X(lo) + 24 + 8 * name.length > V.W ? -1 : 1) => pin(V, la, lo) + words(V.X(lo) + 17 * side, V.Y(la) - 13, [name], 16, side > 0 ? 'start' : 'end', 'font-weight:600');
const spotOf = q => q.at || [q.lat, lonAt(q.lat)];
const PERTH = [31.95, 115.86];
const miles = ([a, b], [c, d]) => 7917.5 * Math.asin(Math.sqrt(Math.sin((c - a) * RAD / 2) ** 2 + Math.cos(a * RAD) * Math.cos(c * RAD) * Math.sin((d - b) * RAD / 2) ** 2));
const about = (v, to) => (to * Math.round(v / to)).toLocaleString('en'), SQ_MI = 0.386102;       // SQ_MI: square miles in a square km
const milesText = v => about(v, 1) + (Math.round(v) === 1 ? ' mile' : ' miles');
const wayTo = ([la, lo]) => ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][(Math.round(Math.atan2((lo - bestLo) * Math.cos(bestLa * RAD), bestLa - la) / (Math.PI / 4)) + 8) % 8];      // from our best spot
const FAR = about(miles([bestLa, bestLo], PERTH), 100);          // the headline: how far our best spot is from Perth

// ---------- numbers in the text ----------
$('t-miles').textContent = FAR;
{ const e = $('s-where').querySelector('svg'); e.setAttribute('aria-label', e.getAttribute('aria-label').replace('1,200', FAR)); }
$('t-seen').textContent = about(f.seen.reduce((a, b) => a + b) * CELL_KM2 * SQ_MI, 1000);
$('o-map').href = `https://www.google.com/maps/search/?api=1&query=${(-bestLa).toFixed(2)}%2C${bestLo.toFixed(2)}`;
for (const [num, pictures, chance, one] of [['o-rest', 's-ships', f.season, hit => `<svg viewBox="0 0 40 23"${hit ? ' class="hit"' : ''}><path d="${BOAT}"/></svg>`], ['o-spot', 's-squares', best.share, hit => `<i${hit ? ' class="hit"' : ''}></i>`]]) {
  const n = Number((1 / Math.max(chance, 1e-6)).toPrecision(2));
  $(num).textContent = n > 1000 ? 'Near zero' : `1 in ${n.toLocaleString('en')}`;
  if (pictures === 's-ships' && n > 40) $(pictures).style.gridTemplateColumns = 'repeat(20,minmax(0,1fr))';
  $(pictures).innerHTML = n > 250 ? '' : Array.from({ length: n }, (_, i) => one(i === Math.floor(n / 3))).join('');
}

// ---------- the big map ----------
// The ring runs along the 8-in-10 range and is just long enough to hold 8 in 10 of the odds. Measured in map degrees: center, half length, half width, tilt.
const n = [lonAt(f.north), yOf(f.north)], s = [lonAt(f.south), yOf(f.south)];
const ring = { lo: (n[0] + s[0]) / 2, y: (n[1] + s[1]) / 2, wide: 2, tilt: Math.atan2(n[1] - s[1], n[0] - s[0]) / RAD };
{
  const c = Math.cos(ring.tilt * RAD), t = Math.sin(ring.tilt * RAD), reach = [];      // how long the ring must be to take in each cell, and what the cell holds
  for (let r = 0, i = 0; r < ROWS; r++) for (let k = 0; k < COLS; k++, i++) {
    if (f.odds[i] < 1e-8) continue;
    const [la, lo] = place(GRID.s0 + 4 * r + 2, COL_X[k]), x = lo - ring.lo, y = yOf(la) - ring.y, over = 1 - ((y * c - x * t) / ring.wide) ** 2;
    if (over > 0) reach.push([Math.abs(x * c + y * t) / Math.sqrt(over), f.odds[i]]);
  }
  let held = 0, km2 = 0;
  ring.long = (reach.sort((a, b) => a[0] - b[0]).find(q => (held += q[1]) >= 0.8) ?? reach.at(-1))[0];
  // How big that is, next to the biggest state it could swallow (square miles, water included).
  for (let u = -0.98; u < 1; u += 0.04) for (let v = -0.98; v < 1; v += 0.04) if (u * u + v * v < 1)
    km2 += 0.0016 * ring.long * ring.wide * (111.195 * Math.cos(laOf(ring.y + u * ring.long * t + v * ring.wide * c) * RAD)) ** 2;
  $('t-ring').textContent = [['Maine', 35380], ['Utah', 84897], ['Colorado', 104094], ['New Mexico', 121590], ['Montana', 147040], ['California', 163695], ['Texas', 268596]].filter(q => q[1] < km2 * SQ_MI).at(-1)?.[0] ?? 'Maine';
}
function story(V) {
  const { X, Y, W } = V, small = W < 560, size = small ? 15 : 18, P = (la, lo) => V.P([la, lo]);
  const tight = X(87.4) < 205;                 // no room for labels left of the ring
  let g = `<defs><marker id="tip-end" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto"><path d="M0 0L10 5L0 10Z" fill="var(--ink)"/></marker><marker id="tip-both" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="var(--ink)"/></marker></defs>` + land(V);
  g += words(tight ? X(107) : Math.max(92, X(82)), Y(tight ? 22 : 21), ['Indian Ocean'], small ? 17 : 23, 'middle', 'font-style:italic;fill:var(--soft)');
  g += words(X(122), Y(25.5), ['Australia'], small ? 18 : 23, 'middle');
  g += `<path d="M${NIGHT.seen.map(p => V.P(p.slice(1))).join('L')}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/>`;
  g += `<path d="M${P(-6.58, 96.34)}C${P(-8.2, 94)} ${P(-7, 93.2)} ${P(-3.5, 93.2)}C${P(8, 93.2)} ${P(20, 97.6)} ${P(28.6, 97.3)}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-dasharray=".1 7" stroke-linecap="round" marker-end="url(#tip-end)"/>`;
  g += dot(X(101.7), Y(-2.78)) + words(X(101.7) + 11, Y(-2.78) + 6, ['Took off here'], size);
  g += dot(X(96.34), Y(-6.58)) + words(X(96.34), Y(-6.58) - 13, ['Last seen on radar'], size, 'middle');
  g += tight ? words(X(96) + 12, Y(11.5), ['Kept flying for', 'about 6 more hours'], size) : words(X(93.4) - 14, Y(8), ['Kept flying for', 'about 6 more hours'], size, 'end');
  g += `<ellipse rx="${ring.long * V.k}" ry="${ring.wide * V.k}" transform="translate(${X(ring.lo)},${(ring.y - V.y0) * V.k}) rotate(${ring.tilt})" fill="none" stroke="var(--ink)" stroke-width="2.5"/>`;
  const a = [X(bestLo), Y(bestLa)], b = [X(PERTH[1]), Y(PERTH[0])], t = 10 / Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) * t, dy = (b[1] - a[1]) * t;
  g += `<path d="M${a[0]},${a[1]}L${b[0] - dx},${b[1] - dy}" stroke="var(--ink)" stroke-width="1.6" marker-start="url(#tip-both)" marker-end="url(#tip-both)"/>`;
  g += words((a[0] + b[0]) / 2 + (small ? 8 : 16), (a[1] + b[1]) / 2 - 9, [`${FAR} miles`], size, 'middle', 'font-weight:600');
  g += dot(...b) + words(b[0] + 10, b[1] + 6, ['Perth'], size);
  g += tight ? words(X(97), Y(36.9), ['Most likely here'], small ? 18 : 24, 'start', 'font-weight:600') + words(X(97), Y(36.9) + (small ? 20 : 24), ['8 in 10 chance it’s inside the ring'], small ? 14 : 17)
    : words(X(87.4), Y(31), ['Most likely here'], 25, 'end', 'font-weight:600') + words(X(87.4), Y(31) + 25, ['8 in 10 chance it’s', 'inside the ring'], size, 'end');
  return g;
}

// ---------- the search right now ----------
let earlier;                                   // seabed scanned before this season
function search(V) {
  const { X, Y, W, H } = V, small = W < 560, size = small ? 14 : 17, taken = [];
  // Write a label at the first of the given spots where it fits and touches nothing. "must": write it anyway.
  const say = (rows, must, style, ...spots) => {
    const w = Math.max(...rows.map(r => r.length)) * size * 0.54, h = rows.length * size * 1.22;
    const box = ([x, y, side]) => { const l = side === 'end' ? x - w : side === 'middle' ? x - w / 2 : x; return [l - 5, y - size, l + w + 5, y - size + h + 3]; };
    const fits = q => { const [a, b, c, d] = box(q); return a > 0 && b > 0 && c < W && d < H && !taken.some(t => a < t[2] && c > t[0] && b < t[3] && d > t[1]); };
    const q = spots.find(fits) ?? (must ? spots[0] : null);
    if (!q) return '';
    taken.push(box(q));
    return words(q[0], q[1], rows, size, q[2], style);
  };
  const bold = 'font-weight:600', bx = X(bestLo), by = Y(bestLa), end = small ? 12 : 18;
  let g = '';
  if (SEASON) g += patch(V, 'fill="var(--scan)" fill-opacity=".38" stroke="var(--scan)" stroke-width="2" stroke-linejoin="round"');
  const path = Array.isArray(SHIP.trail[0]?.[0]) ? SHIP.trail : [SHIP.trail];      // in pieces, or in one piece from an older live.js
  g += `<path d="${path.map((t, i) => 'M' + (SHIP_HERE && i === path.length - 1 ? [...t, SHIP.at] : t).map(p => V.P(p)).join('L')).join('')}" fill="none" stroke="var(--ink)" stroke-width="1.3" stroke-opacity=".55" stroke-linejoin="round"/>`;
  taken.push([bx - 12, by - 32, bx + 12, by + 4]);
  if (SHIP_HERE) {
    const x = X(SHIP.at[1]), y = Y(SHIP.at[0]), w = small ? 36 : 46, h = w / 2;
    taken.push([x - h - 2, y - h * 0.75, x + h + 2, y + h * 0.6]);
    g += boat(V, w) + say(['Search ship'], true, bold, [x, y + h * 0.6 + size + 3, 'middle'], [x, y - h * 0.75 - 7, 'middle'], [x - h - 8, y + 5, 'end'], [x + h + 8, y + 5, 'start']);
  }
  g += pin(V, bestLa, bestLo);
  g += say(['Our best spot'], true, bold, [bx + 17, by - 13, 'start'], [bx - 17, by - 13, 'end'], [bx, by - 40, 'middle'], [bx, by + size + 8, 'middle']);
  const bar = 50 / 69.17 / Math.cos(laOf(V.y0 + H / V.k) * RAD) * V.k;
  taken.push([0, H - 34, end + bar + 90, H]);
  g += `<path d="M${end},${H - 24}v7h${bar.toFixed(1)}v-7" fill="none" stroke="var(--sea)" stroke-width="5"/><path d="M${end},${H - 24}v7h${bar.toFixed(1)}v-7" fill="none" stroke="var(--ink)" stroke-width="1.6"/>` + words(end + bar + 9, H - 14, ['50 miles'], size);
  g += say([`Perth, ${FAR} miles →`], false, '', [W - end, H - 14, 'end'], [W - end, size + 12, 'end']);
  if (SEASON) {                                // one patch gets its dates, several get one name, next to the biggest
    const { from, to, outline } = SEASON, all = outline.flat(2), one = Math.max(...all.map(q => q[1])) - Math.min(...all.map(q => q[1])) < 1.2;
    const size2 = p => Math.abs(p[0].reduce((s, q, i, r) => { const n = r[(i + 1) % r.length]; return s + q[1] * n[0] - n[1] * q[0]; }, 0));
    const p = one ? all : outline.reduce((a, b) => size2(b) > size2(a) ? b : a).flat(), xs = p.map(q => X(q[1])), ys = p.map(q => Y(q[0]));
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], mid = (x0 + x1) / 2;
    g += say([one ? `Worked here ${dayOf(from)} to ${from.slice(0, 7) === to.slice(0, 7) ? Number(to.slice(8)) : dayOf(to)}` : 'Worked here this season'], false, 'fill:var(--scantext);font-weight:500', [mid, y0 - 10, 'middle'], [mid, y1 + size + 6, 'middle'], [x0, y0 - 10, 'start'], [x1, y1 + size + 6, 'end'], [x1 + 8, y1, 'start'], [x0 - 8, y0 + size, 'end']);
  }
  return g;
}
$('ship').hidden = !SHIP;
document.querySelectorAll('.live').forEach(e => { e.hidden = !SHIP; });         // the links to it
if (SHIP) {
  earlier = COVER[SCAN_KEYS[0]].map((v, i) => Math.max(v, COVER[SCAN_KEYS[1]][i], COVER[SCAN_KEYS[2]][i]));
  const shipNews = () => {
    const hours = (Date.now() - Date.parse(SHIP.seen)) / 36e5, mph = SHIP.knots === null ? NaN : SHIP.knots * 1.15078, gap = miles(SHIP.at, [bestLa, bestLo]);
    const clock = iso => new Date(iso).toLocaleString('en-US', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const fact = (id, big, more) => { $(id).innerHTML = `${big}<small>${more}</small>`; };
    $('r-say').textContent = hours > 96 ? `We last heard from the search ship, ${SHIP.name}, on ${new Date(SHIP.seen).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}.` : `The search ship, ${SHIP.name}, is ${SHIP_HERE ? 'in the search area' : 'away from the search area right now'}.`;
    $('r-auto').innerHTML = NOW.auto ? 'This part updates by itself.' : `This copy shows how things looked on ${new Date(NOW.checked).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}. <a href="https://ka82205.github.io/mh370-crowd-forecast/#ship" target="_blank" rel="noopener">The website</a> updates by itself.`;
    fact('r-when', hours < 1 ? 'In the last hour' : hours < 1.5 ? 'About an hour ago' : hours < 36 ? `${Math.round(hours)} hours ago` : `${Math.round(hours / 24)} days ago`, `${clock(SHIP.seen)}, your time`);
    fact('r-speed', mph >= 0 ? mph < 0.25 ? 'Not moving' : mph < 1.5 ? 'Barely moving' : mph < 5 ? 'Slow' : 'On the move' : 'Not known', mph >= 0.25 ? `${mph < 9.95 ? mph.toFixed(1) : Math.round(mph)} mph` : '');
    fact('r-far', gap < 3 ? 'Right on it' : milesText(gap), gap < 3 ? '' : `to the ${wayTo(SHIP.at)}`);
    fact('r-done', `${about((SEASON?.km2 ?? 0) * SQ_MI, 10)} square miles`, `of about ${about(CONTRACT_KM2 * SQ_MI, 100)} planned`);
    $('r-checked').textContent = clock(NOW.checked);
    if (SEASON) $('r-to').textContent = new Date(SEASON.to).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
    $('r-map').querySelector('svg').setAttribute('aria-label', `Map of the search area west of Australia. ${SHIP_HERE ? `The search ship is ${milesText(gap)} ${wayTo(SHIP.at)} of our best spot.` : 'The search ship is not in the area.'}`);
  };
  shipNews();
  onShip.push(moved => { shipNews(); if (moved && ready.has('r-map')) draw['r-map'](); });
}

// ---------- three pictures ----------
const signal = [[7.8, 108.1], ...ARC.map(([, lo], i) => [TOP + STEP * i, lo])];      // the line the last signal came from, right up to the beach
const dashed = (V, w, dash) => `<path d="M${signal.map(p => V.P(p)).join('L')}" fill="none" stroke="var(--ink)" stroke-width="${w}" stroke-dasharray="${dash}"/>`;
function guesses(V) {
  const g = land(V) + dashed(V, 1.1, '5 4') + latest().map(q => { const [la, lo] = spotOf(q); return dot(V.X(lo), V.Y(la), 4.8); }).join('');
  return g + words(V.X(105) - 4, V.Y(7) + 5, ['Java'], 14, 'end') + words(V.X(114) - 5, V.Y(28.4), ['Australia'], 14, 'end');
}

// ---------- where the wreckage washed up ----------
const SURE = { confirmed: 'Confirmed', almost: 'Almost certain', highly: 'Highly likely', likely: 'Likely' };
let finds = [];                                // the dots as drawn: {x, y, r, f}
function wreckage(V) {
  const { X, Y } = V, small = V.W < 560, size = small ? 14 : 18, r = small ? 3.4 : 5.4;
  finds = FINDS.map(f => ({ x: X(f[1]), y: Y(f[0]), r: f[5] === 'confirmed' ? r * 1.25 : r, f }));
  for (let n = 0; n < 200; n++) finds.forEach((a, i) => finds.forEach((b, j) => {          // nudge overlapping dots apart
    if (j <= i) return;
    const dx = b.x - a.x || 0.1 * (j - i), dy = b.y - a.y || 0.1 * (i - 9), d = Math.hypot(dx, dy), m = (a.r + b.r + 2 - d) / d / 2;
    if (m > 0) { a.x -= dx * m; a.y -= dy * m; b.x += dx * m; b.y += dy * m; }
  }));
  let g = land(V) + DRIFTS.map((d, i) => `<path class="flow" style="animation-delay:${(i * 0.15).toFixed(2)}s" pathLength="1" d="${curve(d.map(([la, lo]) => [X(lo), Y(la)]))}" fill="none" stroke="var(--scan)" stroke-width="${small ? 1 : 1.5}" stroke-linejoin="round"/>`).join('');
  g += words(X(small ? 27 : 25), Y(11), ['Africa'], small ? 18 : 24, 'middle') + words(X(small ? 78 : 75), Y(small ? 5 : 7), ['Indian Ocean'], small ? 17 : 23, 'middle', 'font-style:italic;fill:var(--soft)');
  if (!small) g += words(Math.min(X(119.5), V.W - 54), Y(25.5), ['Australia'], 23, 'middle');
  g += small ? words(X(105.5), Y(40.8), ['Our best guess'], size, 'end', 'font-weight:600') : words(X(98.8), Y(36), ['Our best guess'], size + 1, 'start', 'font-weight:600');
  g += finds.map(({ x, y, r, f }) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" stroke-width="${small ? 1.3 : 2}" ${f[5] === 'confirmed' ? 'fill="var(--ink)" stroke="var(--sea)" paint-order="stroke"' : 'fill="var(--sea)" stroke="var(--ink)"'}/>`).join('');
  const one = finds.find(m => m.f[3] === 'Réunion');
  return g + words(one.x + (small ? 4 : 9), one.y + (small ? 19 : 26), ['First piece found,', 'July 2015'], size);
}
{
  const box = $('w-map'), tip = box.querySelector('.tip');
  const point = e => {
    const b = box.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    const near = finds.map(m => [Math.hypot(m.x - x, m.y - y), m.f]).sort((a, b) => a[0] - b[0])[0];
    showTip(tip, near && near[0] < 20 ? `<b>${esc(near[1][2])}</b>${near[1][3]}, ${near[1][4]}. ${SURE[near[1][5]]}.` : '', x, y, b.width, b.height);
  };
  box.addEventListener('pointermove', point); box.addEventListener('pointerdown', point);
  box.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') tip.hidden = true; });      // after a tap the note stays
  new IntersectionObserver(([e], me) => { if (e.isIntersecting) { box.classList.add('afloat'); me.disconnect(); } }, { threshold: 0.4 }).observe(box);      // the drift lines draw themselves once
}

// ---------- the visitor's own pin ----------
const SITE = 'https://ka82205.github.io/mh370-crowd-forecast/', NEAR = 25;      // miles from the pin that count as close
let mine = null, mineView;
const onLand = (la, lo) => LAND.some(r => {
  let on = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [x, y] = r[i], [u, v] = r[j]; if (y > -la !== v > -la && lo < (u - x) * (-la - y) / (v - y) + x) on = !on; }
  return on;
});
function pinMap(V) {
  mineView = V;
  const { X, Y } = V, size = V.W < 480 ? 14 : 16;
  let g = land(V) + dashed(V, 1.6, '7 5');
  const ly = Y(15.5);
  let lx = X(lonAt(15.5)) - 14;
  if (mine && Y(mine[0]) < ly + 1.5 * size) {  // a pin up north: keep the line to our best spot out of the words
    const at = y => X(bestLo) + (X(mine[1]) - X(bestLo)) * (y - Y(bestLa)) / (Y(mine[0]) - Y(bestLa)), a = at(ly - size), b = at(ly + 1.5 * size);
    if (Math.max(a, b) > lx - 10.5 * size && Math.min(a, b) < lx + 8) lx = Math.min(a, b) - 12;
  }
  if (lx > 10.5 * size) g += words(lx, ly, ['The last signal came', 'from along this line'], size, 'end');
  g += dot(X(PERTH[1]), Y(PERTH[0]), 4.5) + words(X(PERTH[1]) - 10, Y(PERTH[0]) + 5, ['Perth'], size, 'end');
  if (!mine) return g + words(X(lonAt(29.6)) - 22, Y(29.6), ['Already searched'], size, 'end', 'fill:var(--scantext);font-weight:500');
  g += latest().map(q => { const [la, lo] = spotOf(q); return dot(X(lo), Y(la), 3.6); }).join('');
  g += `<path d="M${V.P(mine)}L${V.P([bestLa, bestLo])}" stroke="var(--ink)" stroke-width="1.6"/><circle cx="${X(bestLo)}" cy="${Y(bestLa)}" r="7" fill="var(--sea)" stroke="var(--ink)" stroke-width="3"/>`;
  const dx = X(mine[1]) - X(bestLo), close = Math.abs(dx) < 170;               // when the two are close, their names point away from each other
  const you = X(mine[1]) > V.W - 60 || close && dx < 0 && X(mine[1]) > 60 ? -1 : 1, ours = close && dx >= 0 ? -1 : 1;
  return g + words(X(bestLo) + 13 * ours, Y(bestLa) + 6, ['Our best spot'], size, ours > 0 ? 'start' : 'end', 'font-weight:600') + pinAt(V, ...mine, 'You', you);
}
function put(la, lo) {
  mine = [Math.min(42.8, Math.max(7.6, la)), Math.min(121, Math.max(79.4, lo))];
  const [r, c] = cellAt(...mine), reach = NEAR / 1.15078, by = SCAN_KEYS.map(() => 0);
  let odds = 0, all = 0, seen = 0;
  for (let i = Math.max(0, Math.floor(r - reach / 4)); i < Math.min(ROWS, r + reach / 4); i++) for (let j = Math.max(0, Math.floor(c - reach / 2)); j < Math.min(COLS, c + reach / 2); j++) {
    const d = Math.hypot((i + 0.5 - r) * 4, (j + 0.5 - c) * 2), k = i * COLS + j;
    if (d <= reach) odds += f.odds[k];
    if (d <= 5) { all++; seen += f.seen[k]; SCAN_KEYS.forEach((key, n) => { by[n] += COVER[key][k]; }); }
  }
  const dryLand = onLand(...mine), share = all ? seen / all : 0, years = SCAN_KEYS.filter((_, n) => by[n] > 0.15 * all).map(k => k.replace('-', '–')).join(' and ');
  const away = miles(mine, [bestLa, bestLo]), [gap, who] = latest().map(q => [miles(spotOf(q), mine), q.who]).sort((a, b) => a[0] - b[0])[0];
  $('p-odds').textContent = dryLand ? 'None' : odds < 1e-4 ? 'Under 1 in 10,000' : `1 in ${(1 / odds < 100 ? Math.round(1 / odds) : Number((1 / odds).toPrecision(2))).toLocaleString('en')}`;
  $('p-odds').classList.toggle('long', !dryLand && odds < 1e-4);
  $('p-cap').textContent = dryLand ? 'That’s dry land. Try the ocean.' : `chance that the plane is within ${NEAR} miles of your pin, by our numbers.`;
  $('p-at').textContent = `${mine[0].toFixed(1)}°S, ${mine[1].toFixed(1)}°E`;
  $('p-seen').textContent = share > 0.85 ? `Yes, in ${years}` : share > 0.15 ? `Partly, in ${years}` : 'Not yet';
  $('p-far').textContent = away < 8 ? 'Right on it' : `${milesText(away)} ${wayTo(mine)}`;
  $('p-who').textContent = gap < 2 ? `${who}, same spot` : `${who}, ${milesText(gap)} away`;
  $('p-copy').textContent = 'Copy a link to your pin'; $('p-link').hidden = true;
  $('p-out').hidden = false;
  draw['p-map']();
}
{
  const box = $('p-map');
  box.addEventListener('click', e => { const b = box.getBoundingClientRect(), V = mineView; put(laOf(V.y0 + (e.clientY - b.top) / V.k), V.lon0 + (e.clientX - b.left) / V.k); });
  box.addEventListener('keydown', e => {
    const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key], [la, lo] = mine || [30, 95], step = e.shiftKey ? 0.1 : 0.5;
    if (d) { e.preventDefault(); put(la + d[0] * step, lo + d[1] * step); }
  });
  $('p-copy').addEventListener('click', async () => {
    const link = `${SITE}#pin=${mine[0].toFixed(2)}S,${mine[1].toFixed(2)}E`, field = $('p-link');
    try { await navigator.clipboard.writeText(link); $('p-copy').textContent = 'Link copied'; }
    catch { field.hidden = false; field.value = link; field.focus(); field.select(); }       // no permission: show it to copy by hand
  });
  dropPin = hash => {
    const m = /^#pin=(\d+\.?\d*)s,(\d+\.?\d*)e$/i.exec(hash.replace(/%2C/i, ','));
    if (!m) return false;
    $('p-how').textContent = 'This pin came with the link you opened. Tap the map to drop your own.';
    put(Number(m[1]), Number(m[2])); $('pin').scrollIntoView();
    return true;
  };
}

// ---------- draw them all ----------
const region = (W, H) => { const k = Math.min(H / (yOf(41.4) - yOf(-11)), W / 43.5); return { k, lon0: 128 - W / k, y0: yOf(41.4) - H / k }; };
const strip = (W, H) => { const k = H / (yOf(42.2) - yOf(5.7)); return { k, lon0: 119.8 - W / k, y0: yOf(5.7) }; };      // Java to 42 S, so every guess is on it
const ocean = (W, H) => { const small = W < 560, k = W / (small ? 89 : 112); return { k, lon0: small ? 18.5 : 14, y0: yOf(small ? 44.5 : 43) - H / k }; };
const nearby = (W, H) => {                     // the search map: our best spot, the ship and this season's scans
  const p = [[bestLa, bestLo], ...(SHIP_HERE ? [SHIP.at] : []), ...(SEASON ? SEASON.outline.flat(2) : [])], x = p.map(q => q[1]), y = p.map(q => yOf(q[0])), small = W < 560;
  const [x0, x1, y0, y1] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)], k = Math.min((W - (small ? 110 : 320)) / (x1 - x0 || 1), (H - (small ? 130 : 160)) / (y1 - y0 || 1), W / 3);
  return { k, lon0: (x0 + x1) / 2 - W / k / 2, y0: (y0 + y1) / 2 - H / k / 2 };
};
const south = (W, H) => { const k = W / 43.2; return { k, lon0: 78.6, y0: yOf(43) - H / k }; };      // from Java down to 43 S
const draw = {};
for (const [id, view, look, over] of [
  ['s-where', region, { clear: true, stripes: false }, story],
  ['r-map', nearby, () => ({ seen: earlier }), search],
  ['s-dots', strip, { stripes: false, pink: false }, guesses],
  ['s-scan', strip, { pink: false }, land],
  ['s-left', strip, { stripes: false }, V => land(V) + pinAt(V, bestLa, bestLo, 'Best spot left')],
  ['w-map', ocean, { clear: true, stripes: false }, wreckage],
  ['p-map', south, () => ({ pink: !!mine }), pinMap]
]) {
  const box = $(id), sea = seabed(box.querySelector('canvas')), sv = box.querySelector('svg');
  draw[id] = () => {
    const W = box.clientWidth, H = box.clientHeight;
    if (!W || !H) return;
    const V = fit(view(W, H), W, H);
    sea.size(V); sea.paint(f, typeof look === 'function' ? look() : look);
    sv.setAttribute('viewBox', `0 0 ${W} ${H}`); sv.innerHTML = over(V);
  };
}

// The first map is drawn at once, the others when they are about a screen away.
const ready = new Set(['s-where']), drawAll = () => ready.forEach(id => draw[id]());
const sizer = new ResizeObserver(list => list.forEach(e => ready.has(e.target.id) && draw[e.target.id]()));
const soon = new IntersectionObserver(list => list.forEach(e => {
  if (!e.isIntersecting) return;
  ready.add(e.target.id); soon.unobserve(e.target); draw[e.target.id]();
}), { rootMargin: '900px' });
Object.keys(draw).forEach(id => { sizer.observe($(id)); soon.observe($(id)); });
const themer = new MutationObserver(drawAll);
themer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', drawAll);
}
