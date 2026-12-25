// The page for nerds: full map, sliders, every guess. Runs the first time that page is opened.
// Needs data.js, model.js and map.js.
function startNerds() {
if (startNerds.done) return;
startNerds.done = true;
const deg = v => v.toFixed(1) + '°S', pct = v => v < 0.0005 ? 'under 0.1%' : (100 * v).toFixed(v < 0.0995 ? 1 : 0) + '%', whole = v => Math.round(100 * v) + '%';
const CLUE = { path: 'Satellite pings', drift: 'Drifting debris', radio: 'Radio logs', other: 'Other theory' };
const BASE = START;
const MIXES = { base: BASE, path: { ...BASE, drift: 0, radio: 0, other: 0 }, drift: { ...BASE, path: 0, radio: 0, other: 0 }, radio: { ...BASE, radio: 85 }, glide: { ...BASE, glide: 100 } };
const DIALS = Object.keys(BASE);
const mix = { ...BASE };
let scans = 3, post, now, shown, boxes, again, trustKey = '';

const says = g => g.at ? `${g.at[0].toFixed(1)}°S ${g.at[1].toFixed(1)}°E` : g.lo ? `${+g.lo.toFixed(1)}–${+g.hi.toFixed(1)}°S` : `${g.lat.toFixed(0)}°S`;
const shape = { path: r => `M${-r},0a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 ${-2 * r},0Z`, drift: r => `M0,${-1.2 * r}L${1.15 * r},${r}H${-1.15 * r}Z`, radio: r => `M${-r},${-r}H${r}V${r}H${-r}Z`, other: r => `M0,${-1.3 * r}L${1.3 * r},0L0,${1.3 * r}L${-1.3 * r},0Z` };
const current = new Set(latest().map(g => g.id));
const guessTip = g => `<b>${esc(g.who)}</b>${CLUE[g.kind]}, ${g.when}. Says ${says(g)}.${current.has(g.id) ? '' : ' Since replaced.'}`;

// ---------- a map: canvas for the seabed, SVG for everything drawn on top ----------
function makeMap(id, viewOf, overlay, source) {
  const box = $(id), sv = box.querySelector('svg'), tip = box.querySelector('.tip'), sea = seabed(box.querySelector('canvas'));
  let V;
  const map = {
    layout() {
      const W = box.clientWidth, H = box.clientHeight;
      if (!W || !H) return;
      V = fit(viewOf(W, H), W, H); V.marks = [];
      sea.size(V);
    },
    paint() {
      if (!V) map.layout();
      if (!V) return;
      const f = source();
      sea.paint(f);
      V.marks.length = 0;
      sv.setAttribute('viewBox', `0 0 ${V.W} ${V.H}`);
      sv.innerHTML = overlay(V, f);
      if (id === 'big') { const [la, lo] = place(boxes[0].s, boxes[0].x); sv.setAttribute('aria-label', `Map of the southern Indian Ocean showing the odds for each piece of seabed. The best unscanned box is at ${deg(la)} ${lo.toFixed(1)}°E.`); }
    }
  };
  const point = e => {
    const b = box.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, f = source();
    let hit, d = 17 ** 2, html = '';
    for (const m of V.marks) { const n = (m.x - x) ** 2 + (m.y - y) ** 2; if (n < d) { d = n; hit = m; } }
    if (hit) html = hit.tip ?? guessTip(hit.g);
    else {
      const la = laOf(V.y0 + y / V.k), lo = V.lon0 + x / V.k, [r, c] = cellAt(la, lo).map(Math.floor);
      if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
        const i = r * COLS + c, s = now.seen[i];
        html = `<b>${deg(la)} ${lo.toFixed(1)}°E</b>${s > 0.9 ? 'Scanned' : s > 0.1 ? 'Partly scanned' : 'Not scanned'}. A 44 by 30 km box here would hold ${f.odds[i] * 48 < 0.0005 ? '' : 'about '}${pct(f.odds[i] * 48)} of the odds.`;
      }
    }
    showTip(tip, html, x, y, V.W, V.H);
  };
  box.addEventListener('pointermove', point); box.addEventListener('pointerdown', point);
  box.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') tip.hidden = true; });      // after a tap the note stays
  return map;
}
const line = (V, from, to, x, step = 0.2) => { const p = []; for (let la = from; from > to ? la >= to - 1e-6 : la <= to + 1e-6; la += from > to ? -step : step) p.push(V.P(x ? place(milesAt(la), x) : [la, lonAt(la)])); return 'M' + p.join('L'); };
const mark = (g, x, y, r, o = '') => `<path d="${shape[g.kind](r)}" transform="translate(${x.toFixed(1)},${y.toFixed(1)})" ${o}/>`;

// The search ship and the outline of this season's scans.
const season = V => SEASON ? patch(V, 'fill="var(--scan)" fill-opacity=".34" stroke="var(--scan)" stroke-width="1.5" stroke-linejoin="round"') : '';
const shipOn = (V, w) => {
  if (!SHIP_HERE) return '';
  const x = V.X(SHIP.at[1]), y = V.Y(SHIP.at[0]);
  V.marks.push({ x, y, tip: `<b>${SHIP.name}, the search ship</b>Last heard from here on ${new Date(SHIP.seen).toLocaleString('en-US', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}, your time.` });
  return boat(V, w);
};

// Latitude and longitude lines plus the striped scale a paper chart carries along its edge.
function frame(V, step, unit) {
  const { W, H } = V, lon1 = V.lon0 + W / V.k, t0 = laOf(V.y0), t1 = laOf(V.y0 + H / V.k), sw = 7;
  let s = '', lab = '';
  for (let lo = Math.ceil(V.lon0 / step) * step; lo < lon1; lo += step) { const x = V.X(lo); s += `<path d="M${x},0V${H}" stroke="var(--line)" stroke-width=".7" opacity=".7"/>`; if (x > 26 && x < W - 60 && !(V.clear && W < 620 && x + 22 > V.clear[0])) lab += text(x, H - 13, `${lo}°E`, 'text-anchor="middle" class="halo" fill="var(--soft)"'); }
  for (let la = Math.ceil(t0 / step) * step; la < t1; la += step) { const y = V.Y(la); s += `<path d="M0,${y}H${W}" stroke="var(--line)" stroke-width=".7" opacity=".7"/>`; if (y > 22 && y < H - 34 && !(V.clear && y > V.clear[1] - 2)) lab += text(W - 13, y - 5, `${la}°S`, 'text-anchor="end" class="halo" fill="var(--soft)"'); }
  let z = '';
  for (let lo = Math.floor(V.lon0 / unit) * unit, n = Math.round(lo / unit); lo < lon1; lo += unit, n++) if (n % 2) z += `<rect x="${V.X(lo).toFixed(1)}" y="${H - sw}" width="${(unit * V.k).toFixed(1)}" height="${sw}" fill="var(--ink)"/>`;
  for (let la = Math.floor(t0 / unit) * unit, n = Math.round(la / unit); la < t1; la += unit, n++) if (n % 2) z += `<rect x="${W - sw}" y="${V.Y(la).toFixed(1)}" width="${sw}" height="${(V.Y(la + unit) - V.Y(la)).toFixed(1)}" fill="var(--ink)"/>`;
  return [s, `<path d="M0,${H - sw}H${W - sw}V0H${W}V${H}H0Z" fill="var(--sea)" stroke="var(--ink)"/>${z}`, lab];
}

const big = makeMap('big', (W, H) => {
  const wide = W >= 1100, t = wide ? 22.6 : 23.5, k = H / (yOf(41.7) - yOf(t));
  const right = wide ? $('intro').offsetWidth + 130 : 0, lon0 = wide ? 94.2 - right / k : 93.5 - W / k * 0.485;
  if (wide) { const x = Math.round((96.6 - lon0) * k), e = $('steps').style; e.setProperty('--ctl', x + 'px'); e.setProperty('--ctlw', Math.min(400, W - 172 - x) + 'px'); }
  return { k, lon0, y0: yOf(t), wide };
}, (V, f) => {
  const { X, Y, P, W, H } = V, small = W < 620, iw = small ? 84 : 140, ih = iw * 1.08, ix = W - iw - 12, iy = H - ih - (small ? 14 : 32);
  V.clear = [ix, iy];
  const [grid, edge, labs] = frame(V, 5, 1);
  let s = grid + `<path d="${landPath(X, Y)}" fill="var(--land)" stroke="var(--ink)"/>`;
  s += `<path d="${line(V, 41.4, 22, 0)}" fill="none" stroke="var(--ink)" stroke-width="1.4" stroke-dasharray="7 5"/>`;
  if (!small) s += `<path id="rim" d="${line(V, 31.6, 22.6, -50)}" fill="none"/><text class="halo" font-style="italic" style="font-style:italic;font-size:14px"><textPath href="#rim">7th arc: where the last signal puts it</textPath></text>`;
  const tag = (la, x, t, a) => { const [p, q] = place(milesAt(la), x); return text(X(q), Y(p) + 4, t, `text-anchor="${a}" class="halo" style="fill:var(--scantext);font-weight:500"`); }, pre = small ? '' : 'Scanned ';
  if (scans > 0) s += tag(37.6, -52, pre + '2014–17', 'end');
  if (scans > 1) s += tag(27.7, 40, pre + '2018', 'start');
  if (scans > 2) s += tag(34.8, -56, pre + '2025–26', 'end');
  if (scans > 2 && SEASON) {                   // its name goes left of its first patch, below the 2025–26 one
    const p = SEASON.outline.flat(2), x = Math.min(...p.map(q => q[1])), y = Math.max(...p.filter(q => q[1] < x + 0.5).map(q => q[0]));
    s += season(V) + text(X(x) - 7, Math.max(Y(y), Y(34.8) + 34), pre + SEASON.key.replace('-', '–'), 'text-anchor="end" class="halo" style="fill:var(--scantext);font-weight:500"');
  }
  if (W > 1100 && X(115.86) < W - 60) s += `<circle cx="${X(115.86)}" cy="${Y(31.95)}" r="3.5" fill="var(--ink)"/>` + text(X(115.86) + 9, Y(31.95) + 5, 'Perth') + (X(118) < W - 70 ? text(X(117), Y(26), 'Australia', 'style="font-size:17px"') : '');
  const north = [];                            // guesses past the top edge
  for (const g of latest()) {
    const [la, lo] = g.at || [g.lat, lonAt(g.lat)], x = X(lo), y = Y(la);
    if (y < 0) { north.push([g, la, lo]); continue; }
    V.marks.push({ x, y, g }); s += mark(g, x, y, small ? 4 : 4.8, 'fill="var(--ink)" stroke="var(--sea)" stroke-width="1.5" paint-order="stroke"');
  }
  // Those get a mark where the arc leaves the map, with an arrow. The small map in the corner shows where they really are.
  north.sort((p, q) => p[1] - q[1]).forEach(([g, la], i) => {
    const y = 17 + 19 * i, at = X(lonAt(laOf(V.y0 + y / V.k))), side = small ? -1 : 1, x = small ? Math.min(at - 17, W - 58) : at + 24, room = side < 0 ? x : W - 62 - x, spot = `${la.toFixed(1)}°S`, who = room > 185 ? `${esc(g.who)}, ${spot}` : spot;
    V.marks.push({ x, y, g }); s += mark(g, x, y, small ? 4 : 4.8, 'fill="var(--ink)" stroke="var(--sea)" stroke-width="1.5" paint-order="stroke"') + text(x + 10 * side, y + 4.5, side > 0 ? `↑ ${who}` : `${who} ↑`, `text-anchor="${side > 0 ? 'start' : 'end'}" class="halo"`);
  });
  s += shipOn(V, small ? 22 : 28);
  const b = f === now ? boxes[0] : bestBoxes(f.fresh, 1)[0], [ba, bo] = place(b.s, b.x), x = X(bo), y = Y(ba), side = small ? 26 : 48, lw = small ? 95 : 125;
  const dy = [14, 46, -28, 78].find(d => !V.marks.some(m => m.x > x + side - 6 && m.x < x + side + lw + 12 && m.y > y + d - 20 && m.y < y + d + 28)) ?? 14;
  s += `<path d="${boxPath(V, b)}" fill="none" stroke="var(--ink)" stroke-width="1.6"/><path d="M${x + 12},${y + Math.sign(dy) * 4}L${x + side},${y + dy - 4}" stroke="var(--ink)"/>` + text(x + side + 5, y + dy, scans ? small ? 'Best unscanned' : 'Best unscanned box' : 'Best box', 'class="halo" style="font-weight:600"') + text(x + side + 5, y + dy + 17, `${deg(ba)} ${bo.toFixed(1)}°E`, 'class="halo"');
  s += labs + edge;
  // Where in the world this is.
  const ik = iw / 58, IX = lo => ix + (lo - 70) * ik, IY = la => iy + (yOf(la) - yOf(-16)) * ik;
  s += `<svg x="${ix}" y="${iy}" width="${iw}" height="${ih}" viewBox="${ix} ${iy} ${iw} ${ih}"><rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" fill="var(--sea)"/><path d="${landPath(IX, IY)}" fill="var(--land)" stroke="var(--ink)" stroke-width=".6"/><rect x="${IX(Math.max(V.lon0, 70.5))}" y="${IY(laOf(V.y0))}" width="${(Math.min(V.lon0 + W / V.k, 127.5) - Math.max(V.lon0, 70.5)) * ik}" height="${H / V.k * ik}" fill="none" stroke="var(--odds)" stroke-width="2"/>${small ? '' : `<circle cx="${IX(101.7)}" cy="${IY(-3.1)}" r="3" fill="var(--ink)"/>` + text(IX(101.7) - 7, IY(-3.1) + 4, 'Kuala', 'text-anchor="end" class="halo"') + text(IX(101.7) - 7, IY(-3.1) + 19, 'Lumpur', 'text-anchor="end" class="halo"')}</svg><rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" fill="none" stroke="var(--ink)" stroke-width="1.5"/>`;
  for (const [g, la, lo] of north) { const x = IX(lo), y = IY(la); V.marks.push({ x, y, g }); s += mark(g, x, y, small ? 2.8 : 3.6, 'fill="var(--ink)" stroke="var(--sea)" stroke-width="1.5" paint-order="stroke"'); }
  return s;
}, () => shown);

function boxPath(V, b) {
  const a = b.s - 2 * b.h, z = b.s + 2 * b.h;
  return 'M' + [[a, b.x - b.w], [z, b.x - b.w], [z, b.x + b.w], [a, b.x + b.w]].map(([s, x]) => V.P(place(s, x))).join('L') + 'Z';
}
const near = makeMap('near', (W, H) => {
  const p = boxes.map(b => place(b.s, b.x)), r = place(again.s, again.x);
  if (Math.min(...p.map(q => Math.abs(q[0] - r[0]))) < 2) p.push(r);
  const la = p.map(q => q[0]), lo = p.map(q => q[1]);
  const a0 = yOf(Math.min(...la)), a1 = yOf(Math.max(...la)), l0 = Math.min(...lo), l1 = Math.max(...lo);
  const k = Math.min(W / Math.max(l1 - l0 + 2, 3.4), H / Math.max(a1 - a0 + 1.7, 3));
  return { k, lon0: (l0 + l1) / 2 - 0.35 - W / k / 2, y0: (a0 + a1) / 2 - H / k / 2 };
}, (V, f) => {
  const [grid, edge, labs] = frame(V, 1, 0.5), m = (V.y0 * 2 + V.H / V.k) / 2, mid = laOf(m), lo = Math.min(41.2, laOf(V.y0 + V.H / V.k) + 1), hi = Math.max(10.2, laOf(V.y0) - 1);
  let s = grid + `<path d="${line(V, lo, hi, 0)}" fill="none" stroke="var(--ink)" stroke-width="1.6" stroke-dasharray="8 6"/><path id="rim2" d="${line(V, lo, hi, -3)}" fill="none"/><text class="halo" style="font-style:italic;font-size:14px"><textPath href="#rim2" startOffset="50%">7th arc</textPath></text>` + season(V);
  [...boxes, again].forEach((b, i) => { const [x, y] = V.P(place(b.s, b.x)).split(',').map(Number); s += `<path d="${boxPath(V, b)}" fill="none" stroke="var(--ink)" stroke-width="2.2"${b === again ? ' stroke-dasharray="5 4"' : ''}/>` + text(x, y + 8, b === again ? 'R' : i + 1, 'text-anchor="middle" class="halo" style="font:600 23px \'Fira Sans Condensed\',\'Arial Narrow\',sans-serif"'); });
  const bar = 50 / 111.2 / Math.cos(mid * RAD) * V.k;
  s += shipOn(V, 34);
  return s + labs + edge + `<path d="M14,20V26H${14 + bar}V20" fill="none" stroke="var(--ink)" stroke-width="1.6"/>` + text(14 + bar + 7, 27, '50 km', 'class="halo"');
}, () => now);

// ---------- the pooled answer over time ----------
let track = [];
const BLOCKS = [[2014.76, 2017.05, 32.8, 39.5, 'First search'], [2018.06, 2018.41, 26.9, 36.1, '2018'], [2025.15, 2025.24, 34, 35.9, ''], [2025.99, 2026.06, 34, 35.9, '2025–26']];
const yearOf = iso => { const y = Number(iso.slice(0, 4)); return y + (Date.parse(iso) - Date.UTC(y)) / (Date.UTC(y + 1) - Date.UTC(y)); };
if (SEASON) { const p = SEASON.outline.flat(2).map(q => q[0]); BLOCKS.push([yearOf(SEASON.from), yearOf(SEASON.to), Math.min(...p), Math.max(...p), SEASON.key.replace('-', '–')]); }
const TODAY = NOW ? yearOf(NOW.checked) : 2026.98;               // the chart ends when the map was last checked
let T;
function drawTrack() {
  const box = $('track'), sv = box.querySelector('svg'), W = box.clientWidth, H = box.clientHeight, small = W < 620;
  if (!W || !track.length) return;
  const l = 44, r = small ? 14 : 92, t = 14, b = 48, X = d => l + (d - 2014.3) / (TODAY + 0.07 - 2014.3) * (W - l - r), Y = la => t + (la - 19) / (42 - 19) * (H - t - b);
  T = { X, Y, W, H, marks: [] };
  let s = '';
  for (let la = 20; la <= 40; la += 5) s += `<path d="M${l},${Y(la)}H${W - r}" stroke="var(--line)" stroke-width=".8"/>` + text(l - 8, Y(la) + 4, `${la}°S`, 'text-anchor="end" style="fill:var(--soft)"');
  for (let y = 2015; y <= TODAY + 0.07; y += small ? 3 : 1) s += `<path d="M${X(y)},${H - b}v5" stroke="var(--ink)"/>` + text(X(y), H - b + 19, y, 'text-anchor="middle" style="fill:var(--soft)"');
  let last = -99;                              // where the last name went: skip one that would touch it
  for (const [a, z, p, q, title] of BLOCKS) {
    const at = (X(a) + X(z)) / 2, name = title && at - last > 58 ? title : '';
    if (name) last = at;
    s += `<rect x="${X(a)}" y="${Y(p)}" width="${Math.max(3, X(z) - X(a))}" height="${Y(q) - Y(p)}" fill="var(--shoal)" stroke="var(--scan)"/>` + (name ? `<path d="M${(X(a) + X(z)) / 2},${Y(q)}V${H - b - 20}" stroke="var(--scan)"/>` + text((X(a) + X(z)) / 2, H - b - 7, small && name[0] === 'F' ? '2014–17' : name === 'First search' ? 'Scanned 2014–17' : name, 'text-anchor="middle" class="halo" style="fill:var(--scantext);font-weight:500"') : '');
  }
  const end = TODAY, seg = k => track.map((p, i) => `${X(p.d).toFixed(1)},${Y(p[k]).toFixed(1)}L${X(track[i + 1] ? track[i + 1].d : end).toFixed(1)},${Y(p[k]).toFixed(1)}`);
  s += `<path d="M${seg('north').join('L')}L${seg('south').map(q => q.split('L').reverse().join('L')).reverse().join('L')}Z" fill="var(--odds)" opacity=".17"/>`;
  s += `<path d="M${l},${H - b}H${W - r}" stroke="var(--ink)" stroke-width="1.5"/>`;
  for (const g of GUESSES) if (g.lo) s += `<path d="M${X(g.d)},${Y(Math.max(19, g.lo))}V${Y(g.hi)}" stroke="var(--ink)" stroke-width="1" opacity=".45"/>`;
  s += `<path d="M${seg('mid').join('L')}" fill="none" stroke="var(--odds)" stroke-width="3" stroke-linejoin="round"/>`;
  let beyond = -999, row = 0;                  // guesses past the top edge: stack the ones that came out around the same time
  for (const g of GUESSES) {
    const x = X(g.d), on = current.has(g.id);
    if (Y(g.lat) < t) { row = x - beyond < 70 ? row + 1 : 0; beyond = x; }
    const y = Y(g.lat) < t ? t + 6 + 17 * row : Math.max(t + 6, Y(g.lat));
    T.marks.push({ x, y, g }); s += mark(g, x, y, small ? 4 : 5, on ? 'fill="var(--ink)" stroke="var(--sea)" stroke-width="1.5" paint-order="stroke"' : 'fill="var(--sea)" stroke="var(--ink)" stroke-width="1.6"');
    if (Y(g.lat) < t) s += text(x + 10, y + 5, `↑ ${deg(g.lat)}`, 'class="halo"');
  }
  const e = track[track.length - 1];
  if (!small) s += text(X(end) + 8, Y(e.mid) + 5, deg(e.mid), 'style="font:600 22px \'Fira Sans Condensed\',\'Arial Narrow\',sans-serif"') + text(X(end) + 8, Y(e.north) + 6, deg(e.north), 'style="fill:var(--soft)"') + text(X(end) + 8, Y(e.south) + 4, deg(e.south), 'style="fill:var(--soft)"');
  sv.setAttribute('viewBox', `0 0 ${W} ${H}`); sv.innerHTML = s;
}
{
  const box = $('track'), tip = box.querySelector('.tip');
  const point = e => {
    if (!T) return;
    const b = box.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    let hit, d = 20 ** 2;
    for (const m of T.marks) { const n = (m.x - x) ** 2 + (m.y - y) ** 2; if (n < d) { d = n; hit = m; } }
    const at = track.filter(p => T.X(p.d) <= x).pop(), when = at && GUESSES.find(g => g.d === at.d).when;
    showTip(tip, hit ? guessTip(hit.g) : at ? `<b>After ${when}: ${deg(at.mid)}</b>8-in-10 range ${deg(at.north)} to ${deg(at.south)}, from ${at.n} ${at.n > 1 ? 'guesses' : 'guess'}.` : '', x, y, T.W, T.H);
  };
  box.addEventListener('pointermove', point); box.addEventListener('pointerdown', point);
  box.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') tip.hidden = true; });      // after a tap the note stays
}

// ---------- who pulls which way ----------
const link = g => `<a href="${esc(encodeURI(decodeURI(g.src)))}" target="_blank" rel="noopener">${esc(g.who)}</a>`;
function drawTable(pull) {
  const list = latest().sort((a, b) => pull[a.team] - pull[b.team]), most = Math.max(1, ...list.map(g => Math.abs(pull[g.team])));
  const lead = list.reduce((a, g) => Math.abs(pull[g.team]) > Math.abs(pull[a.team]) ? g : a);
  $('most').textContent = `${Math.round(Math.abs(pull[lead.team]))} km, from ${lead.who}`;
  $('rows').innerHTML = list.map(g => {
    const v = Math.round(pull[g.team]), bar = `<i style="width:max(2px,calc((100% - 100px)*${(Math.abs(pull[g.team]) / most).toFixed(3)}))"></i>`;
    return `<tr><td><svg viewBox="-7 -7 14 14"><path d="${shape[g.kind](5)}"/></svg>${link(g)}<small>${CLUE[g.kind]}, ${g.when}</small></td><td>${says(g)}</td><td><div class="pull"><span>${v < 0 ? `${-v} km south ${bar}` : ''}</span><span>${v > 0 ? `${bar} ${v} km north` : v ? '' : 'Next to none'}</span></div></td></tr>`;
  }).join('');
}
$('f-left').textContent = SEASON_KM2.toLocaleString('en');
$('k-ship').hidden = !SHIP_HERE;
if (NOW) $('k-checked').textContent = `, last checked ${new Date(NOW.checked).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`;
$('old').innerHTML = GUESSES.filter(g => !current.has(g.id)).map(g => `<li>${link(g)}, ${g.when}: ${says(g)}</li>`).join('');

// ---------- would it have worked before? ----------
// Every first guess from a new team, once there were a few to pool, against the range the starting mix had set for it.
const newcomers = GUESSES.filter((g, i) => (g.kind === 'path' || g.kind === 'drift') && GUESSES.findIndex(q => q.team === g.team) === i && GUESSES.filter(q => q.d < g.d).length > 3);
const across = la => (100 * (44 - la) / (44 - 24)).toFixed(1) + '%';      // south on the left, north on the right
const start = Object.fromEntries(CLUES.map(c => [c, BASE[c] / 100]));
function drawTests(ranges) {
  const inside = newcomers.map((g, i) => g.lat >= ranges[i][0] && g.lat <= ranges[i][1]);
  $('tests').innerHTML = `<li aria-hidden="true"><span></span><div class="lane">${[40, 35, 30, 25].map(la => `<b style="left:${across(la)}">${la}°S</b>`).join('')}</div><span></span></li>` + newcomers.map((g, i) => {
    const [north, south] = ranges[i];
    return `<li><span>${esc(g.who)}<small>${g.when}: ${deg(g.lat)}</small></span><div class="lane"><i style="left:${across(south)};right:calc(100% - ${across(north)})" title="${deg(south)} to ${deg(north)}"></i><svg viewBox="-8 -8 16 16" style="left:${across(g.lat)}"><path d="${shape[g.kind](5)}" ${inside[i] ? 'fill="var(--ink)" stroke="var(--sea)"' : 'fill="var(--sea)" stroke="var(--ink)"'} stroke-width="1.6" paint-order="stroke"/></svg></div><em>${inside[i] ? 'Inside' : 'Missed'}</em></li>`;
  }).join('');
  $('h-test').textContent = `Would it have worked before? ${inside.filter(Boolean).length} times out of ${inside.length}`;
}

// ---------- put it together ----------
const trust = () => Object.fromEntries(CLUES.map(c => [c, mix[c] / 100]));
let job = 0;
function slowParts(wait) {                     // the history chart and the table need about 50 forecasts, so do them in small bites
  const id = ++job, t = trust(), out = [], pull = {}, base = milesAt(quantile(post, 0.5));
  const work = [...new Set(GUESSES.map(g => g.d))].map(d => () => { const p = pool(t, d); out.push({ d, mid: quantile(p, 0.5), north: quantile(p, 0.1), south: quantile(p, 0.9), n: latest(d).length }); });
  for (const g of latest()) work.push(() => { pull[g.team] = (base - milesAt(quantile(pool(t, undefined, g.team), 0.5))) * 1.852; });
  const bite = () => {
    if (id !== job) return;
    const t0 = performance.now();
    while (work.length && performance.now() - t0 < 14) work.shift()();
    if (work.length) return setTimeout(bite);
    track = out; drawTrack(); drawTable(pull);
    const old = out.filter(p => p.d < 2015).pop(), any = GUESSES.some(g => g.d < 2015 && mix[g.kind] > 0);
    $('h-time').textContent = any ? `At the end of 2014 the crowd said ${deg(old.mid)}. Now it says ${deg(out[out.length - 1].mid)}` : `The crowd now says ${deg(out[out.length - 1].mid)}`;
  };
  setTimeout(bite, wait);
}
function update(first) {
  const key = CLUES.map(c => mix[c]).join();
  if (key !== trustKey) { post = pool(trust()); trustKey = key; slowParts(first ? 0 : 180); }
  const o = { glide: mix.glide / 100, sonar: mix.sonar / 100 };
  now = forecast(post, { ...o, scans: 3 }); shown = scans === 3 ? now : forecast(post, { ...o, scans });
  boxes = bestBoxes(now.fresh); again = bestBoxes(now.missed, 1)[0];
  again.by = SCAN_KEYS.filter(k => { let n = 0; for (let r = 0; r < again.h; r++) for (let c = 0; c < again.w; c++) n += COVER[k][(again.row + r) * COLS + again.col + c]; return n > again.h * again.w / 3; }).map(k => k.replace('-', '–')).join(' and ') || 'part';
  $('h-lat').textContent = Math.round(now.middle);
  $('f-mid').textContent = $('l-mid').textContent = deg(now.middle);
  $('f-range').textContent = `${deg(now.north)} to ${deg(now.south)}`;
  $('f-km').textContent = (Math.round((milesAt(now.north) - milesAt(now.south)) * 0.1852) * 10).toLocaleString('en');
  $('f-new').textContent = $('l-new').textContent = whole(now.unscanned);
  $('f-odds').textContent = $('l-odds').textContent = now.season > 0.001 ? `1 in ${Math.round(1 / now.season)}` : 'Near 0';
  $('cap').textContent = scans ? `If the guesses are right, the searches ${['', 'up to 2017', 'up to 2018', 'so far'][scans]} had a ${whole(1 - shown.survive)} chance of finding the plane. They didn’t, so the odds move to what’s left.` : 'Nothing is crossed off. This is what the guesses say on their own.';
  const spot = (b, name, more = '') => { const [la, lo] = place(b.s, b.x); return `<li><i>${name}</i><b>${deg(la)} ${lo.toFixed(1)}°E</b><strong>${pct(b.share)}</strong><span></span><span>${Math.round(Math.abs(b.x) * 1.852)} km ${b.x > 0 ? 'southeast' : 'northwest'} of the arc${more}</span></li>`; };
  $('spots').innerHTML = boxes.map((b, i) => spot(b, i + 1)).join('') + spot(again, 'R', `, scanned in ${again.by}`);
  const how = again.share / boxes[0].share;
  $('again').textContent = `It was scanned in ${again.by}, yet it ${how > 1 ? 'now holds more than any of them' : how > 0.8 ? 'holds nearly as much as box 1' : `still holds ${pct(again.share)}`}, because sonar can miss a wreck.`;
  const five = boxes.reduce((a, b) => a + b.share, 0);
  $('thin').firstElementChild.style.width = 100 * five + '%';
  $('thin-t').textContent = `All five boxes hold ${pct(five)} of the odds. The rest is spread over everywhere else.`;
  for (const d of DIALS) { const e = $(d); e.value = mix[d]; $(d + '-o').textContent = mix[d] + '%'; e.style.setProperty('--v', 100 * (mix[d] - e.min) / (e.max - e.min) + '%'); }
  document.querySelectorAll('[data-mix]').forEach(b => b.setAttribute('aria-pressed', DIALS.every(d => MIXES[b.dataset.mix][d] === mix[d])));
  $('scans' + scans).checked = true;
  near.layout(); big.paint(); near.paint();
}
let queued;
const soon = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; update(); }); };
const keep = () => { try { localStorage.setItem('mh370-mix', JSON.stringify(mix)); } catch {} };
const take = m => { for (const d of DIALS) { const v = Number(m?.[d]), e = $(d); if (m && d in m && v >= e.min && v <= e.max) mix[d] = v; } };
for (const d of DIALS) $(d).addEventListener('input', e => { mix[d] = Number(e.target.value); keep(); soon(); });
document.querySelectorAll('[data-mix]').forEach(b => b.addEventListener('click', () => { Object.assign(mix, MIXES[b.dataset.mix]); keep(); soon(); }));
document.querySelectorAll('[name=scans]').forEach(r => r.addEventListener('change', () => { scans = Number(r.value); soon(); }));

try { take(JSON.parse(localStorage.getItem('mh370-mix'))); } catch {}
update(true);
{                                              // once: the answer each ready-made mix gives, on its button, and the replay
  const ranges = [], work = [...document.querySelectorAll('[data-mix]')].map(b => () => {
    const m = MIXES[b.dataset.mix], f = forecast(pool(Object.fromEntries(CLUES.map(c => [c, m[c] / 100]))), { glide: m.glide / 100, sonar: m.sonar / 100 });
    b.insertAdjacentHTML('beforeend', `<small>${deg(f.middle)}</small>`);
  }).concat(newcomers.map((g, i) => () => { ranges[i] = rangeBefore(g, start); }), () => drawTests(ranges));
  const next = () => { work.shift()(); if (work.length) setTimeout(next); };
  setTimeout(next, 300);
}

let sizes = '';
const sizer = new ResizeObserver(() => {
  const s = [$('big'), $('near'), $('track')].map(e => e.clientWidth + 'x' + e.clientHeight).join();
  if (s === sizes) return;
  sizes = s; big.layout(); near.layout(); big.paint(); near.paint(); drawTrack();
});
['big', 'near', 'track'].forEach(i => sizer.observe($(i)));
const repaint = () => { big.paint(); near.paint(); };
onShip.push(moved => { if (moved) { $('k-ship').hidden = !SHIP_HERE; repaint(); } });
const themer = new MutationObserver(repaint);
themer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', repaint);
document.fonts?.ready.then(() => { big.layout(); repaint(); });
}
