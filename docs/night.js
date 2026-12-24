// "The night it vanished": a map that plays the flight, step by step, beside the same steps as a list.
// Needs data.js, model.js and map.js.
{
const box = $('n-map'), cv = box.querySelector('canvas'), cx = cv.getContext('2d'), clock = $('n-clock');
const steps = [...$('n-steps').children], WHEN = steps.map(li => Number(li.dataset.t)), LAST = steps.length - 1;
const { seen, at, routes, rings } = NIGHT;
const seenAt = seen.map(p => p[0]), seenPath = seen.map(p => p.slice(1)), LOST = seenAt[seenAt.length - 1];      // LOST: the last moment on radar
const SATELLITE = [-1.6, 64.5];                // the spot on the equator that it hangs above
const LEAD = [3, 24, 24, 24, 24, 24, 8];       // how long before each signal its circle starts to grow, in minutes of that night
const C = Object.fromEntries(['sea', 'land', 'ink', 'soft', 'line', 'odds', 'scan'].map(n => [n, `rgb(${color('--' + n, $('night'))})`]));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = v => v * v * (3 - 2 * v);

const coast = new Path2D(), PLANE = new Path2D('M0-13C1.6-13 2.2-10 2.2-7.6V-3.4L13 4.2V6.6L2.2 3.2L1.7 9L5.4 11.6V13L0 11.7L-5.4 13V11.6L-1.7 9L-2.2 3.2L-13 6.6V4.2L-2.2-3.4V-7.6C-2.2-10-1.6-13 0-13Z');
for (const r of LAND) { r.forEach(([lo, la], i) => i ? coast.lineTo(lo, yOf(-la)) : coast.moveTo(lo, yOf(-la))); coast.closePath(); }

// Where something is at time t, and the way it came.
function spot(times, path, t) {
  let i = 1;
  while (i < times.length - 1 && times[i] < t) i++;
  const f = clamp((t - times[i - 1]) / (times[i] - times[i - 1])), [a, b] = path[i - 1], [c, d] = path[i];
  return [a + (c - a) * f, b + (d - b) * f];
}
const trail = (times, path, t) => [...path.filter((_, i) => times[i] < t), spot(times, path, t)];

// The map starts close in on Malaysia and pulls back once the plane is off the radar.
function view(t, W, H) {
  const near = { k: Math.min(W / 13, H / 11.4), lo: 100, y: yOf(-5) }, far = { k: Math.min(W / 64, H / 61) };
  far.lo = 59 + W / far.k / 2; far.y = Math.max((yOf(-13) + yOf(43)) / 2, yOf(-24) + H / far.k / 2);      // the coastline data ends at 25 degrees north
  const z = ease(clamp((t - 145) / 62)), k = near.k * (far.k / near.k) ** z, s = (1 / k - 1 / near.k) / (1 / far.k - 1 / near.k);
  return fit({ k, z, lon0: near.lo + (far.lo - near.lo) * s - W / k / 2, y0: near.y + (far.y - near.y) * s - H / k / 2 }, W, H);
}

let t = WHEN[0], W = 0, H = 0, q = 1;
function draw() {
  if (!W) return;
  const V = view(t, W, H), { X, Y, k, z } = V, small = W < 560, size = small ? 15 : 17;
  const line = pts => { cx.beginPath(); pts.forEach(([la, lo], i) => i ? cx.lineTo(X(lo), Y(la)) : cx.moveTo(X(lo), Y(la))); };
  const dot = ([la, lo], r, fill = C.ink) => { cx.beginPath(); cx.arc(X(lo), Y(la), r, 0, 7); cx.lineWidth = 2; cx.strokeStyle = C.sea; cx.stroke(); cx.fillStyle = fill; cx.fill(); };
  const say = (s, x, y, a = 1, side = 'left', font = `400 ${size}px`, fill = C.ink) => {
    if (a <= 0) return;
    cx.globalAlpha = a; cx.font = `${font} "Fira Sans",system-ui,sans-serif`; cx.textAlign = side; cx.lineJoin = 'round';
    cx.lineWidth = 4; cx.strokeStyle = C.sea; cx.strokeText(s, x, y); cx.fillStyle = fill; cx.fillText(s, x, y); cx.globalAlpha = 1;
  };
  cx.setTransform(q, 0, 0, q, 0, 0); cx.fillStyle = C.sea; cx.fillRect(0, 0, W, H);
  cx.save(); cx.scale(k, k); cx.translate(-V.lon0, -V.y0);
  cx.fillStyle = C.land; cx.fill(coast); cx.lineWidth = 1 / k; cx.strokeStyle = C.line; cx.stroke(coast); cx.restore();

  const close = 1 - 3 * z, wide = 3 * z - 2, name = `400 ${small ? 16 : 20}px`;
  say('Thailand', X(99.3), Y(-8.6), close, 'center', name, C.soft); say('Malaysia', X(101.5), Y(-4.35), close, 'center', name, C.soft); say('Sumatra', X(98.2), Y(-3), close, 'center', name, C.soft);
  say('Indian Ocean', X(small ? 77.5 : 79), Y(13), wide, 'center', `italic 400 ${small ? 17 : 23}px`, C.soft); say('Australia', Math.min(X(121), W - 50), Y(25.5), wide, 'center', name, C.soft);

  // Each signal's circle grows out from the satellite and stops where the plane had to be.
  const sx = X(SATELLITE[1]), sy = Y(SATELLITE[0]);
  rings.forEach(([u, pts], i) => {
    const a = clamp((t - u + LEAD[i]) / LEAD[i]), end = i === rings.length - 1;
    if (!a) return;
    const ring = new Path2D(curve(pts.map(([la, lo]) => [sx + (X(lo) - sx) * a, sy + (Y(la) - sy) * a])));
    cx.globalAlpha = a < 1 ? 0.3 + 0.6 * a : end ? 1 : 0.45 + 0.5 * Math.exp((u - t) / 25);
    cx.strokeStyle = end ? C.odds : C.scan; cx.lineWidth = end && a === 1 ? 3.5 : 1.8; cx.stroke(ring); cx.globalAlpha = 1;
  });
  if (wide > 0) {
    cx.save(); cx.globalAlpha = wide; cx.translate(sx, sy); cx.rotate(-0.4); cx.fillStyle = C.scan; cx.fillRect(-13, -3.5, 8, 7); cx.fillRect(5, -3.5, 8, 7); cx.fillStyle = C.ink; cx.fillRect(-4, -4.5, 8, 9); cx.restore();
    say('Satellite', Math.max(sx, 40), sy + 26, wide, 'center');
    dot([31.95, 115.86], 4); say('Perth', X(115.86) - 9, Y(31.95) + 6, wide, 'right');
  }

  // After the radar loses it: 30 simulated flights that fit every later signal.
  if (t > LOST) {
    cx.lineWidth = 1.2; cx.strokeStyle = C.ink; cx.globalAlpha = 0.24;
    for (const r of routes) { line(trail(at, r, t)); cx.stroke(); }
    cx.globalAlpha = 1;
    for (const r of routes) dot(spot(at, r, t), small ? 3 : 3.6, t > 498 ? C.odds : C.ink);
  }
  const path = trail(seenAt, seenPath, Math.min(t, LOST)), here = path[path.length - 1];
  line(path); cx.lineWidth = 2.8; cx.lineJoin = 'round'; cx.strokeStyle = C.ink; cx.stroke();
  dot(seenPath[0], 5); say('Kuala Lumpur', X(101.72) + 11 + 13 * clamp(close), Y(-2.77) + 6);
  if (close > 0) { dot([-5.41, 100.33], 3.5, C.soft); say('Penang', X(100.33) - 5, Y(-5.41) + 23, close, 'right'); }
  if (t < LOST) {
    const [a, b] = spot(seenAt, seenPath, t - 1.3), [c, d] = spot(seenAt, seenPath, t + 1.3);
    cx.save(); cx.translate(X(here[1]), Y(here[0])); cx.rotate(Math.atan2(X(d) - X(b), Y(a) - Y(c))); cx.scale(small ? 1.05 : 1.35, small ? 1.05 : 1.35);
    cx.lineWidth = 3; cx.lineJoin = 'round'; cx.strokeStyle = C.sea; cx.stroke(PLANE); cx.fillStyle = C.ink; cx.fill(PLANE); cx.restore();
  } else {
    dot(here, 5);
    say('Last seen on radar', X(here[1]), Y(here[0]) - 22, 1, 'center');
  }
  const m = Math.floor(t + 0.01), now = `${Math.floor(m / 60) || 12}:${String(m % 60).padStart(2, '0')} am`;
  if (clock.textContent !== now) clock.textContent = now;
}

// ---------- moving between the steps ----------
let step = 0, frame = 0, timer = 0, playing = false, fresh = true, away = false;
function mark(i) {
  step = i;
  steps.forEach((li, j) => j === i ? li.setAttribute('aria-current', 'step') : li.removeAttribute('aria-current'));
  $('n-back').disabled = !i; $('n-next').disabled = i === LAST;
}
const label = () => { $('n-play').textContent = playing ? 'Pause' : step === LAST ? 'Play it again' : 'Play'; };
function stop() { playing = false; cancelAnimationFrame(frame); clearTimeout(timer); label(); }
const span = (a, b) => clamp(600 + 22 * Math.abs(b - a), 900, 5200);
function fly(i, ms, then) {
  cancelAnimationFrame(frame); clearTimeout(timer); mark(i); label();
  const a = t, b = WHEN[i];
  if (calm.matches || a === b) { t = b; draw(); return then?.(); }
  let t0;
  const tick = now => {
    t0 ??= now;
    const p = clamp((now - t0) / ms);
    t = p < 1 ? a + (b - a) * ease(p) : b; draw();
    if (p < 1) frame = requestAnimationFrame(tick); else then?.();
  };
  frame = requestAnimationFrame(tick);
}
const rest = ms => { timer = setTimeout(() => {
  const ms = span(t, WHEN[step + 1]);
  fly(step + 1, ms, () => step === LAST ? stop() : rest(Math.max(2300, 4000 - ms)));
}, ms); };
function play() {
  playing = true;
  if (step === LAST && t === WHEN[LAST]) { t = WHEN[0]; mark(0); draw(); }
  label();
  if (t === WHEN[step]) rest(step ? 700 : 2200); else fly(step, span(t, WHEN[step]), () => step === LAST ? stop() : rest(2300));
}
const jump = i => { stop(); fresh = away = false; fly(i, Math.min(2600, span(t, WHEN[i])), label); };
steps.forEach((li, i) => li.firstElementChild.addEventListener('click', () => jump(i)));
$('n-back').addEventListener('click', () => jump(step - 1));
$('n-next').addEventListener('click', () => jump(step + 1));
$('n-play').addEventListener('click', () => { fresh = away = false; playing ? stop() : play(); });

// It starts by itself the first time it is in view, and waits while it isn't.
new IntersectionObserver(([e]) => {
  if (!e.isIntersecting) { if (playing) { stop(); away = true; } return; }
  if (away || fresh && !calm.matches) play();
  fresh = away = false;
}, { threshold: 0.5 }).observe(box);
new ResizeObserver(() => {
  W = box.clientWidth; H = box.clientHeight; q = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(W * q); cv.height = Math.round(H * q); draw();
}).observe(box);
document.fonts?.ready.then(draw);
mark(0);
}
