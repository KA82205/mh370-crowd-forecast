// Map drawing shared by both pages: a Mercator chart with south down. A canvas shows the seabed grid, an SVG goes on top.
// Needs data.js and model.js, which brings in live.js when it is there.

const $ = id => document.getElementById(id);
const RAD = Math.PI / 180;
const yOf = la => -Math.log(Math.tan(Math.PI / 4 - la * RAD / 2)) / RAD;      // latitude south to height on the map, both in degrees
const laOf = y => (Math.PI / 2 - 2 * Math.atan(Math.exp(-y * RAD))) / RAD;

// A view is {lon0, y0, k}: its left edge, its top edge and its pixels per degree. This adds the box size and place-to-pixel helpers.
function fit(V, W, H) {
  V.W = W; V.H = H;
  V.X = lo => (lo - V.lon0) * V.k;
  V.Y = la => (yOf(la) - V.y0) * V.k;
  V.P = ([la, lo]) => V.X(lo).toFixed(1) + ',' + V.Y(la).toFixed(1);
  return V;
}

const ROW_LON = ROW_LAT.map(lonAt), TX = new Float64Array(ROWS), TY = new Float64Array(ROWS);
for (let r = 0; r < ROWS; r++) {
  const a = Math.max(0, r - 1), b = Math.min(ROWS - 1, r + 1), x = (ROW_LON[b] - ROW_LON[a]) * Math.cos(ROW_LAT[r] * RAD), y = ROW_LAT[b] - ROW_LAT[a], n = Math.hypot(x, y);
  TX[r] = x / n; TY[r] = y / n;
}
// Which grid cell a point falls in, as decimals: [row, column].
function cellAt(la, lo) {
  let best = 1e9, R = 0;
  const test = r => { const x = (lo - ROW_LON[r]) * Math.cos((la + ROW_LAT[r]) / 2 * RAD), y = la - ROW_LAT[r], d = x * x + y * y; if (d < best) { best = d; R = r; } };
  for (let r = 0; r < ROWS; r += 14) test(r);
  for (let r = Math.max(0, R - 13), e = Math.min(ROWS - 1, R + 13); r <= e; r++) test(r);
  const x = (lo - ROW_LON[R]) * Math.cos((la + ROW_LAT[R]) / 2 * RAD) * 60, y = (la - ROW_LAT[R]) * 60;
  return [R + 0.5 + (x * TX[R] + y * TY[R]) / 4, COLS / 2 + (y * TX[R] - x * TY[R]) / 2];
}
// A color from the page's palette as [red, green, blue], as it looks inside "host".
const color = (name, host = document.body) => {
  const p = document.createElement('i');
  p.style.color = `var(${name})`; host.append(p);
  const c = getComputedStyle(p).color.match(/[\d.]+/g).slice(0, 3).map(Number);
  p.remove(); return c;
};
const landPath = (X, Y) => LAND.map(r => 'M' + r.map(([lo, la]) => X(lo).toFixed(1) + ',' + Y(-la).toFixed(1)).join('L') + 'Z').join('');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const text = (x, y, s, o = '') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" ${o}>${s}</text>`;

// The path through a row of [x, y] points with its corners rounded off.
const curve = p => `M${p[0]}` + p.slice(1).map(([x, y], i) => { const [u, v] = p[i + 2] || [x, y]; return `Q${x.toFixed(1)},${y.toFixed(1)} ${((x + u) / 2).toFixed(1)},${((y + v) / 2).toFixed(1)}`; }).join('');

// The search ship and the seabed it has worked on this season, from live.js. SHIP_HERE: is it in the search region?
const SEASON = NOW?.season, onShip = [];       // onShip: what each page does after we asked about the ship; "moved" is true if there was news
let SHIP = NOW?.ship, SHIP_HERE = false, asked = 0;
// Take a spot if it is newer than the one we have, and remember it in this browser, so the page never goes back in time when it is handed an old copy of live.js.
function takeShip(s) {
  const newer = !!s && s.seen > SHIP.seen && Array.isArray(s.trail) && s.at.every(Number.isFinite);
  if (newer) SHIP = s;
  SHIP_HERE = inRegion(SHIP.at);
  try { localStorage.setItem('mh370-ship', JSON.stringify(SHIP)); } catch {}
  return newer;
}
if (SHIP && !NOW.auto) SHIP_HERE = inRegion(SHIP.at);
else if (SHIP) { let last = null; try { last = JSON.parse(localStorage.getItem('mh370-ship')); } catch {} takeShip(last); }
// Ask for the ship's newest spot, at most every ten minutes. With no answer, or an odd one, what we have stays, and it asks again a minute later.
async function askShip() {
  if (!NOW?.auto || !SHIP || document.hidden || Date.now() - asked < 6e5) return;
  asked = Date.now();
  let moved = false;
  try { moved = takeShip(readShip(await (await fetch(SHIP_FILE, { signal: AbortSignal.timeout(15e3) })).json())); }
  catch { asked -= 54e4; }
  onShip.forEach(f => f(moved));
}
const BOAT = 'M1 13H39L34 22H6ZM8 12V5H20V12ZM11 4V0H14V4ZM25 12V9H32V12Z';
const boat = (V, w) => `<path d="${BOAT}" transform="translate(${(V.X(SHIP.at[1]) - w / 2).toFixed(1)},${(V.Y(SHIP.at[0]) - w * 0.32).toFixed(1)}) scale(${w / 40})" fill="var(--ink)" stroke="var(--sea)" stroke-width="${160 / w}" stroke-linejoin="round" paint-order="stroke"/>`;
const patch = (V, o) => `<path d="${SEASON.outline.flat().map(r => 'M' + r.map(q => V.P(q)).join('L') + 'Z').join('')}" fill-rule="evenodd" ${o}/>`;
const dayOf = iso => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

// The seabed grid on a canvas. size() works out which cell every pixel shows, paint() colors them in.
// stripes: mark scanned seabed. seen: which seabed that is. pink: show the odds. clear: leave everything but the odds see-through.
function seabed(cv) {
  const cx = cv.getContext('2d');
  let look, img, V, was = '';
  return {
    size(view) {
      V = view;
      const same = [V.W, V.H, V.k, V.lon0, V.y0, window.devicePixelRatio].join();
      if (same === was) return;
      was = same;
      const q = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1.5e6 / (V.W * V.H))), w = Math.round(V.W * q), h = Math.round(V.H * q);
      cv.width = w; cv.height = h; img = cx.createImageData(w, h); look = new Int32Array(w * h);
      // grid position every 8 pixels, straight lines in between
      const st = 8, nx = Math.ceil(w / st) + 2, ny = Math.ceil(h / st) + 2, R = new Float32Array(nx * ny), C = new Float32Array(nx * ny);
      for (let j = 0, i = 0; j < ny; j++) for (let k = 0; k < nx; k++, i++) [R[i], C[i]] = cellAt(laOf(V.y0 + j * st / q / V.k), V.lon0 + k * st / q / V.k);
      for (let j = 0, p = 0; j < h; j++) {
        const v = j / st, a = Math.floor(v) * nx, f = v % 1;
        for (let i = 0; i < w; i++, p++) {
          const u = i / st, b = a + Math.floor(u), e = u % 1, m = (1 - e) * (1 - f), n = e * (1 - f), o = (1 - e) * f, s = e * f;
          const r = Math.floor(R[b] * m + R[b + 1] * n + R[b + nx] * o + R[b + nx + 1] * s), c = Math.floor(C[b] * m + C[b + 1] * n + C[b + nx] * o + C[b + nx + 1] * s);
          look[p] = r < 0 || r >= ROWS || c < 0 || c >= COLS ? CELLS : r * COLS + c;
        }
      }
    },
    paint(f, { stripes = true, seen = f.seen, pink = true, clear = false } = {}) {
      const sea = color('--sea'), shoal = color('--shoal'), hot = color('--odds'), edge = color('--scan');
      const top = f.top ??= Float64Array.from(f.odds).sort()[Math.floor(CELLS * 0.997)];
      const pack = (c, a = 255) => (a << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0, EDGE = pack(edge), w = cv.width, h = cv.height;
      const ink = new Uint32Array(CELLS + 1), hatch = new Uint32Array(CELLS + 1), on = new Uint8Array(CELLS + 1);      // the extra cell is open sea
      ink[CELLS] = pack(sea, clear ? 0 : 255);
      for (let i = 0; i < CELLS; i++) {
        const s = stripes ? seen[i] : 0, c = i % COLS, fade = Math.min(1, (i / COLS + 1) / 14, (c + 1) / 14, (COLS - c) / 14);       // soften the grid's edges
        const t = pink ? 0.95 * fade * Math.min(1, f.odds[i] / top) ** 0.85 : 0;
        if (clear) { ink[i] = pack(hot, Math.round(255 * t)); continue; }
        let v = 0xff000000, u = v;
        for (let n = 0; n < 3; n++) {
          const b = sea[n] + (shoal[n] - sea[n]) * s, c = b + (hot[n] - b) * t;
          v |= Math.round(c) << 8 * n; u |= Math.round(c * 0.45 + edge[n] * 0.55) << 8 * n;
        }
        ink[i] = v >>> 0; hatch[i] = u >>> 0; on[i] = s > 0.5;
      }
      const px = new Uint32Array(img.data.buffer), gap = Math.round(7 * w / V.W), thick = Math.max(1, Math.round(w / V.W));
      for (let j = 0, p = 0; j < h; j++) for (let i = 0; i < w; i++, p++) {
        const c = look[p], a = on[c];
        px[p] = (i + 1 < w && a !== on[look[p + 1]]) || (j + 1 < h && a !== on[look[p + w]]) ? EDGE : a && (i + gap - j % gap) % gap < thick ? hatch[c] : ink[c];
      }
      cx.putImageData(img, 0, 0);
    }
  };
}

// Put a note next to the pointer, kept inside a box of W by H pixels. No text hides it.
function showTip(tip, html, x, y, W, H) {
  tip.hidden = !html;
  if (!html) return;
  tip.innerHTML = html;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.max(4, Math.min(W - w - 4, x + 16 + w > W ? x - w - 14 : x + 16)) + 'px';
  tip.style.top = Math.max(4, Math.min(H - h - 4, y - h - 12 < 0 ? y + 18 : y - h - 12)) + 'px';
}
