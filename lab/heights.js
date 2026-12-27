// A sample of ground that stands at three heights, for the owner to pass before any rule knows of it (PLANS/heights.md). High ground is a **bluff**: a long scarp along the shore, that rises
// out of the low ground at one end and dies away into it at the other, with the land behind falling gently back to where it was. Only its face is steep, and only that is rock. The ground on top lies
// where it lies on the map, never moved up the picture, so it hides no ship behind it, and whatever stands on it is drawn where it stands. lab/heights.html shows it.
import { ART_UNIT as U, hash } from '../js/pixels.js';
import { RAMPS, SHADE } from '../js/palette.js';

/** Units to a level: as high as a crag or a wood stands (`TERRAIN.crag`), so a gun one up looks over either. */
export const STEP = 9;
const CAST = 0.45, SX = -0.6, SY = -0.8;   // as land.js has them
const LIFT = 17.3, BACK = 10.5;            // pixels of face to a level: on the south side (STEP × ISO × U), and on the north
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const ease = (t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
/** Noise along a line, smooth, -1 to 1. */
const wave = (s, seed) => { const i = Math.floor(s), f = ease(s - i); return (hash(i, seed, 41) * (1 - f) + hash(i + 1, seed, 41) * f) * 2 - 1; };

/**
 * The scarp's edge from a few points of it (`[x, y, h]`, `h` how high it stands there), the low ground on its left hand as it runs: a curve through them, broken into short pieces with
 * buttresses and hollows, each point with the way out from it (`nx`, `ny`), how far along it is (`s`) and where the foot of the face lies below it (`fx`, `fy`). Every piece of the face hangs
 * between two of these points and the two feet under them, so wherever it turns the whole of it joins.
 */
function edgeOf(rim, seed) {
  const pts = [], at = (k) => rim[Math.max(0, Math.min(rim.length - 1, k))];
  for (let k = 0; k < rim.length - 1; k++) {
    const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)], n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 1.6));
    for (let i = 0; i < n; i++) { const t = i / n; pts.push([0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); }
  }
  pts.push(rim.at(-1).slice());
  const normals = (of, reach) => of.map((_, k) => { const p = of[Math.max(0, k - reach)], q = of[Math.min(of.length - 1, k + reach)], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
  let s = 0;
  const smooth = normals(pts, 2), run = pts.map((p, k) => (s += k ? Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) : 0));
  const rough = pts.map(([x, y, h], k) => {
    const high = Math.max(0, h), big = Math.min(1, high / STEP), o = (wave(run[k] / 8, seed) * 2.8 + wave(run[k] / 3, seed + 1) * 1.1) * big;
    return [x + smooth[k][0] * o, y + smooth[k][1] * o, high];
  });
  const out = normals(rough, 3);
  return rough.map(([x, y, h], k) => {
    const [nx, ny] = out[k], deep = ((BACK + (LIFT - BACK) * ease((ny + 0.35) / 1.35)) * h) / STEP / U, spill = 1 + wave(run[k] / 4.2, seed + 2) * 0.2; // (its stones spill a little further here than there)
    return { x, y, h, nx, ny, s: run[k], fx: x + nx * deep * spill, fy: y + ny * deep * spill };
  });
}

/** Each pixel of a triangle whose corners carry values, with those values there. Its edges are its neighbours' too, so nothing shows between them. */
function fill([a, b, c], W, H, each) {
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (Math.abs(area) < 1e-6) return;
  for (let j = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) - 0.5)); j <= Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); j++) for (let i = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) - 0.5)); i <= Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); i++) {
    const x = i + 0.5, y = j + 0.5, u = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / area, v = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / area, w = 1 - u - v;
    if (u >= -0.02 && v >= -0.02 && w >= -0.02) each(j * W + i, a[2].map((q, k) => q * u + b[2][k] * v + c[2][k] * w));
  }
}

/** Where a point lies from the edge: how far behind it (below 0, before it), and how far along. */
function from(edge, x, y) {
  let near = Infinity, out = 0, s = 0;
  for (let k = 0; k < edge.length - 1; k++) {
    const a = edge[k], b = edge[k + 1], ex = b.x - a.x, ey = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey || 1))), dx = x - a.x - ex * t, dy = y - a.y - ey * t, d = dx * dx + dy * dy;
    if (d < near) { near = d; out = ex * dy - ey * dx; s = a.s + (b.s - a.s) * t; }
  }
  return { d: Math.sqrt(near) * (out < 0 ? -1 : 1), s };
}

/**
 * The lie of a bluff's ground: how far behind the edge a point is (`d`), and how high it stands there (`h`): what the edge near it does, drawn together from all along it so there's no seam where one part
 * of it comes nearer than another, and easing away over `back` units to nothing. Worked out on a coarse grid and read between its points.
 */
function lieOf(edge, back, X, Y, w, h) {
  const G = 1, nx = Math.ceil(w / G) + 2, ny = Math.ceil(h / G) + 2, ds = new Float32Array(nx * ny), cs = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = X + i * G, y = Y + j * G;
    ds[j * nx + i] = from(edge, x, y).d;
    let sum = 0, all = 0;
    for (const p of edge) { const q = (p.x - x) ** 2 + (p.y - y) ** 2 + 6, k = 1 / (q * q); sum += k * p.h; all += k; }
    cs[j * nx + i] = sum / all;
  }
  const read = (v, x, y) => { const u = Math.max(0, Math.min(nx - 1.01, (x - X) / G)), t = Math.max(0, Math.min(ny - 1.01, (y - Y) / G)), i = Math.floor(u), j = Math.floor(t), n = j * nx + i, a = u - i, b = t - j; return (v[n] * (1 - a) + v[n + 1] * a) * (1 - b) + (v[n + nx] * (1 - a) + v[n + nx + 1] * a) * b; };
  return (x, y) => { const d = read(ds, x, y), crest = read(cs, x, y); return { d, crest, h: d < 0 ? 0 : crest * (1 - ease((d - 14) / (back - 14))) }; };
}

/** Low scrub, and here and there a stone (below 0): its tone at a point, lit from the upper left, or null for bare ground. */
function scrub(x, y, thick) {
  const G = 4.6, a = Math.floor(x / G), b = Math.floor(y / G);
  if (hash(a, b, 31) > thick) return null;
  const r = 0.45 + hash(a, b, 32) * 0.65, dx = x - (a + 0.25 + hash(a, b, 33) * 0.5) * G, dy = y - (b + 0.25 + hash(a, b, 34) * 0.5) * G, ragged = r * (0.8 + hash(Math.floor(x * U), Math.floor(y * U), 35) * 0.4);
  if (dx * dx + dy * dy * 1.4 > ragged * ragged) return null;
  const tone = 2 - ((dx + dy) / r) * 1.2;
  return hash(a, b, 36) < 0.25 ? -Math.max(1, tone + 1.6) : Math.max(0.01, tone);
}

/**
 * A bluff as an area of rock for the land's painter (land.js, `drawArea`): laid on the ground, under the trees and all that stands, which keep off its face and its brow and grow on the slope behind. In a box of the
 * land's frame (`x`, `y`, `w`, `h` units): its edge (`rim`, for `edgeOf`), how far behind it the ground takes to fall away (`back`), the ramps of its rock, its ground and its scrub, and how thickly that grows by the brow (0 to 1).
 */
export function bluff({ rim, back, rock, top, green, thick, seed }, { x: X, y: Y, w, h }) {
  const W = Math.round(w * U), H = Math.round(h * U), im = new ImageData(W, H), inks = Object.fromEntries(Object.entries(RAMPS).map(([k, r]) => [k, r.map(rgb)])), edge = edgeOf(rim, seed), lie = lieOf(edge, back, X, Y, w, h);
  const ink = (ramp, tone) => inks[ramp][Math.max(0, Math.min(inks[ramp].length - 1, Math.round(tone)))];
  const put = (n, c, a = 255) => { for (let q = 0; q < 3; q++) im.data[n * 4 + q] = c[q]; im.data[n * 4 + 3] = a; };
  const high = new Float32Array(W * H);
  // The ground on it: bare rock along the brow, then its own turf or sand, palest where it's highest and fading into the land behind.
  for (let j = 0, n = 0; j < H; j++) for (let i = 0; i < W; i++, n++) {
    const x = X + (i + 0.5) / U, y = Y + (j + 0.5) / U, g = lie(x, y);
    if (g.d < 0 || g.d > back || g.crest < 0.4) continue;
    high[n] = g.h;
    if (g.d < 3.5) {
      const { s } = from(edge, x, y), brow = (1.1 + wave(s / 2.6, seed + 5) * 0.7 + wave(s / 11, seed + 6) * 0.9) * Math.min(1, g.crest / 6);
      if (g.d < brow) { put(n, ink(rock, g.d < 0.3 ? 5 : 4 - (hash(Math.floor(s / 1.7), Math.floor(g.d / 0.9), 6) < 0.2 ? 1 : 0))); continue; }
    }
    const tuft = g.d > 3 && g.d < 16 ? scrub(x, y, thick * Math.min(1, g.h / 5)) : null;
    if (tuft !== null) put(n, ink(tuft < 0 ? rock : green, Math.abs(tuft)));
    else { const e = ease(g.h / 13) * 0.9, t = 2.4 + g.crest / STEP, lo = ink(top, Math.floor(t)), hi = ink(top, Math.floor(t) + 1), k = t - Math.floor(t); put(n, lo.map((c, q) => c + (hi[q] - c) * k - (hash(i, j, 8) > 0.97 ? 14 : 0)), 255 * e); }
  }
  // Its shadow on the low ground, from the edge, whose foot lies as far down the picture as its face is tall (what multiplying by SHADE does to pale ground, near enough).
  const deep = 1 - Math.min(...rgb(SHADE)) / 255, dark = rgb(SHADE).map((v) => Math.max(0, (190 * (v / 255) - 190 * (1 - deep)) / deep));
  const shaded = (i, j) => {
    for (let z = 18; z > 1; z -= 1.5) for (let t = 2; t < z * CAST * U; t += 1.5) { const p = Math.round(i + SX * t), q = Math.round(j + SY * t - (z / STEP) * LIFT * 0.8); if (p >= 0 && q >= 0 && p < W && high[q * W + p] >= z - 0.2) return true; }
    return false;
  };
  for (let j = 0, n = 0; j < H; j++) for (let i = 0; i < W; i++, n++) if (!high[n] && lie(X + i / U, Y + j / U).d > -16 && shaded(i, j)) put(n, dark, 255 * deep);
  // Its face, piece by piece, each hung between two points of the edge and their feet.
  for (let k = 0; k < edge.length - 1; k++) {
    const a = edge[k], b = edge[k + 1];
    if (a.h < 0.3 && b.h < 0.3) continue;
    const to = (x, y, p, f) => [(x - X) * U, (y - Y) * U, [f, p.s, p.h, p.nx * SX + p.ny * SY]], quad = [to(a.x, a.y, a, 0), to(b.x, b.y, b, 0), to(b.fx, b.fy, b, 1), to(a.fx, a.fy, a, 1)];
    for (const tri of [[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]]) fill(tri, W, H, (n, [f, s, tall, sun]) => {
      const up = tall * (1 - f), lean = s + up * 0.12; // units above its foot
      let ramp = rock, tone = 2.5 + sun * 1.5 + wave(lean / 3.3, seed + 3) * 0.9 + wave(lean / 1.1, seed + 4) * 0.35;
      // A bed of harder rock juts about a level up, wandering and broken, with its own shadow under it, so a captain sees two tiers; and a thin one here and there.
      const two = ease((tall - STEP - 2) / 4), over = up - STEP + 0.6 - wave(s / 7, seed + 7) * 1.9 - wave(s / 2.4, seed + 11) * 0.7, wide = (0.95 + wave(s / 5, seed + 10) * 0.95) * two;
      if (over > 0 && over < wide * 1.5) tone = 4 + sun * 0.7; else if (over <= 0 && over > -wide * 1.7) tone -= 1.3;
      const bed = up - 4.4 - wave(s / 17, seed + 8) * 2;
      if (Math.abs(bed) < 0.4 && wave(s / 6, seed + 9) > 0) tone += 0.8;
      // Cracks from the brow, of their own lengths; and stones and earth fallen along its foot, so it ends in no hard line.
      const c = Math.floor(lean / 2.7);
      if (lean / 2.7 - c < 0.11 && hash(c, seed, 25) < 0.55 && f < 0.3 + hash(c, seed, 26) * 0.6) tone -= 1.2;
      const low = up / Math.min(3.2, tall * 0.4 + 0.3);
      if (low < 1) { const lump = hash(Math.floor(s / 0.9), Math.floor(up / 0.8), seed + 27); if (lump > 0.35 + low) tone += 1.1; else if (lump < 0.25) tone -= 0.7; }
      if (f < 0.05) tone = Math.max(tone, 3.6);
      put(n, ink(ramp, tone));
    });
  }
  const cv = document.createElement('canvas'), plain = document.createElement('canvas');
  cv.width = W; cv.height = H; cv.getContext('2d').putImageData(im, 0, 0);
  plain.width = W >> 1; plain.height = H >> 1; plain.getContext('2d').drawImage(cv, 0, 0, W >> 1, H >> 1);
  // (To what grows, only the face and the strip by the brow are rock.)
  return { cv, plain, x0: X, y0: Y, w: W, h: H, cx: X + w / 2, cy: Y + h / 2, r: Math.hypot(w, h) / 2, behind: (x, y) => (lie(x, y).crest < 0.8 ? 99 : lie(x, y).d), edge: (x, y) => { const g = lie(x, y); return g.crest < 0.8 ? -9 : Math.min(g.d + 6, 11 - g.d); } };
}
