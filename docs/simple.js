// The simple page: one big map, three small ones and two counting pictures. It always uses the starting settings.
// Needs data.js, model.js and map.js.
{
const f = forecast(pool(Object.fromEntries(CLUES.map(c => [c, START[c] / 100]))), { glide: START.glide / 100, sonar: START.sonar / 100 });
const best = bestBoxes(f.fresh, 1)[0], [bestLa, bestLo] = place(best.s, best.x);

const words = (x, y, rows, size, side = 'start', style = '') => rows.map((r, i) => text(x, y + i * size * 1.22, r, `text-anchor="${side}" class="halo" style="font-size:${size}px;${style}"`)).join('');
const dot = (x, y, r = 5.5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--ink)" stroke="var(--sea)" stroke-width="2" paint-order="stroke"/>`;

// The ring holds 8 in 10 of the odds. Measured in map degrees: centre, half length, half width, tilt.
const n = [lonAt(f.north), yOf(f.north)], s = [lonAt(f.south), yOf(f.south)];
const ring = { lo: (n[0] + s[0]) / 2, y: (n[1] + s[1]) / 2, long: Math.hypot(n[0] - s[0], n[1] - s[1]) / 2 + 1.5, wide: 2.5, tilt: Math.atan2(n[1] - s[1], n[0] - s[0]) / RAD };

// Where the plane was tracked (waypoints and radar points from the 2018 safety report), as [south, east].
const TRACKED = [[-2.78, 101.7], [-5.3, 102.81], [-6.94, 103.59], [-6.27, 102.29], [-5.22, 100.29], [-5.67, 98.93], [-6.58, 96.34]];
const PERTH = [31.95, 115.86];

function story(V) {
  const { X, Y, W } = V, small = W < 560, size = small ? 15 : 18, P = (la, lo) => V.P([la, lo]);
  let g = `<defs><marker id="tip-end" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto"><path d="M0 0L10 5L0 10Z" fill="var(--ink)"/></marker><marker id="tip-both" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="var(--ink)"/></marker></defs>`;
  g += `<path d="${landPath(X, Y)}" fill="var(--land)" stroke="var(--ink)" stroke-width=".8"/>`;
  g += words(small ? X(107) : Math.max(92, X(82)), Y(small ? 22 : 21), ['Indian Ocean'], small ? 17 : 23, 'middle', 'font-style:italic;fill:var(--soft)');
  g += words(X(122), Y(25.5), ['Australia'], small ? 18 : 23, 'middle');
  g += `<path d="M${TRACKED.map(p => V.P(p)).join('L')}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/>`;
  g += `<path d="M${P(-6.58, 96.34)}C${P(-8.2, 94)} ${P(-7, 93.2)} ${P(-3.5, 93.2)}C${P(8, 93.2)} ${P(20, 97.6)} ${P(28.6, 97.3)}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-dasharray=".1 7" stroke-linecap="round" marker-end="url(#tip-end)"/>`;
  g += dot(X(101.7), Y(-2.78)) + words(X(101.7) + 11, Y(-2.78) + 6, ['Took off here'], size);
  g += dot(X(96.34), Y(-6.58)) + words(X(96.34), Y(-6.58) - 13, ['Last seen on radar'], size, 'middle');
  g += small ? words(X(96) + 12, Y(11.5), ['Kept flying for', 'about 6 more hours'], size) : words(X(93.4) - 14, Y(8), ['Kept flying for', 'about 6 more hours'], size, 'end');
  g += `<ellipse rx="${ring.long * V.k}" ry="${ring.wide * V.k}" transform="translate(${X(ring.lo)},${(ring.y - V.y0) * V.k}) rotate(${ring.tilt})" fill="none" stroke="var(--ink)" stroke-width="2.5"/>`;
  const a = [X(bestLo), Y(bestLa)], b = [X(PERTH[1]), Y(PERTH[0])], t = 10 / Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) * t, dy = (b[1] - a[1]) * t;
  g += `<path d="M${a[0]},${a[1]}L${b[0] - dx},${b[1] - dy}" stroke="var(--ink)" stroke-width="1.6" marker-start="url(#tip-both)" marker-end="url(#tip-both)"/>`;
  g += words((a[0] + b[0]) / 2 + (small ? 8 : 16), (a[1] + b[1]) / 2 - 9, ['1,200 miles'], size, 'middle', 'font-weight:600');
  g += dot(...b) + words(b[0] + 10, b[1] + 6, ['Perth'], size);
  g += small ? words(X(97), Y(36.9), ['Most likely here'], 18, 'start', 'font-weight:600') + words(X(97), Y(36.9) + 20, ['8 in 10 chance it’s inside the ring'], 14)
    : words(X(87.4), Y(31), ['Most likely here'], 25, 'end', 'font-weight:600') + words(X(87.4), Y(31) + 25, ['8 in 10 chance it’s', 'inside the ring'], size, 'end');
  return g;
}

function guesses(V) {
  let g = '', off = 0;
  for (const q of latest()) {
    const [la, lo] = q.at || [q.lat, lonAt(q.lat)], y = V.Y(la);
    if (y < 0) off++; else g += dot(V.X(lo), y, 6.5);
  }
  return g + words(12, 26, [`↑ ${off} more, off the map`], 15);
}
const pin = V => `<g transform="translate(${V.P([bestLa, bestLo])})"><path d="M0 0C-3-7-10-12-10-20A10 10 0 1 1 10-20C10-12 3-7 0 0Z" fill="var(--ink)" stroke="var(--sea)" stroke-width="2" paint-order="stroke"/><circle cy="-20" r="3.8" fill="var(--sea)"/></g>` + words(V.X(bestLo) + 17, V.Y(bestLa) - 13, ['Best spot left'], 16, 'start', 'font-weight:600');

const region = (W, H) => { const k = H / (yOf(41.4) - yOf(-11)); return { k, lon0: 128 - W / k, y0: yOf(-11) }; };
const strip = (W, H) => { const k = H / (yOf(41.8) - yOf(23.4)); return { k, lon0: 93.9 - W / k / 2, y0: yOf(23.4) }; };
const maps = [
  ['s-where', region, { clear: true, stripes: false }, story],
  ['s-dots', strip, { stripes: false, pink: false }, guesses],
  ['s-scan', strip, { pink: false }, () => ''],
  ['s-left', strip, { stripes: false }, pin]
].map(([id, view, look, over]) => {
  const box = $(id), sea = seabed(box.querySelector('canvas')), sv = box.querySelector('svg');
  return () => {
    const W = box.clientWidth, H = box.clientHeight;
    if (!W || !H) return;
    const V = fit(view(W, H), W, H);
    sea.size(V); sea.paint(f, look);
    sv.setAttribute('viewBox', `0 0 ${W} ${H}`); sv.innerHTML = over(V);
  };
});
const draw = () => maps.forEach(m => m());

$('s-ships').innerHTML = Array.from({ length: 20 }, (_, i) => `<svg viewBox="0 0 40 23"${i === 6 ? ' class="hit"' : ''}><path d="M1 13H39L34 22H6ZM8 12V5H20V12ZM11 4V0H14V4ZM25 12V9H32V12Z"/></svg>`).join('');
$('s-squares').innerHTML = Array.from({ length: 100 }, (_, i) => `<i${i === 33 ? ' class="hit"' : ''}></i>`).join('');

const sizer = new ResizeObserver(draw);
sizer.observe($('s-where')); sizer.observe($('s-dots'));
const themer = new MutationObserver(draw);
themer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);
}
