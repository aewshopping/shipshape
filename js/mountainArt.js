// How a mountain looks (`Mountain`, bluffs.js, has its shape), as the Rock of Gibraltar is: one mass, seen from right overhead, its long slope toward the sun and its sheer side away from it, with one crest between. It's told by a few big things only: the
// light on each side of it, the beds of rock that run along it, always level, and its shadow on the low ground. The ground lies where it lies on the map, as a bluff's does, and it's painted like one, hung from its crest to its foot.
//
// There are several ways of painting it to choose from (`ROCKS`), all of the one shape. A point of it comes down to a few numbers (`Slope`): how high it is, how far down round its foot the water would run from there, how steep it is, and how it lies to the sun.
import { GRID, wave } from './bluffs.js';
import { TERRAIN } from './config.js';
import { SX, SY } from './land.js';
import { RAMPS, SHADE } from './palette.js';
import { ART_UNIT as U, canvasOf, hash, paperOf } from './pixels.js';

const PIECE = 32, TALL = 64;       // units of each piece of its picture, across and down
const SHADED = 24;                 // units from its foot that its shadow and its bushes reach
const LONG = 1.15;                 // how long its shadow is for its height: longer than other things' (`CAST`), or its own slope would hide it all
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const ease = (t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

// ---------------------------------------------------------------- the lie of it

/** What the painters ask of a mountain, worked out once from its ground: `at` a point, into `p`, `h`, `d` and `o` as `Mountain` has them, how steep it is (`steep`, units up for each along), how it looks to the sun (`sun`, 1 full on, -1 away), and `s`, where round its foot a stone let go there would come down, units. */
function slopeOf(b) {
  if (b.slope) return b.slope;
  const { nx, ny, h, d, o } = b.lie, size = nx * ny, sun = new Float32Array(size), steep = new Float32Array(size), s = new Float32Array(size), fall = new Float32Array(size * 2);
  const alike = (n, m) => o[n] < 0 === o[m] < 0;
  for (let n = nx; n < size - nx; n++) {
    if (d[n] < -GRID * 2) continue;
    // (Each side of its crest by itself: how it falls on the one is nothing to the other.)
    const l = alike(n, n - 1) ? n - 1 : n, r = alike(n, n + 1) ? n + 1 : n, u = alike(n, n - nx) ? n - nx : n, v = alike(n, n + nx) ? n + nx : n;
    const gx = r > l ? (h[r] - h[l]) / (r - l) / GRID : 0, gy = v > u ? (h[v] - h[u]) / ((v - u) / nx) / GRID : 0;
    fall[n * 2] = -gx; fall[n * 2 + 1] = -gy;
  }
  // Smoothed out, so its sides are broad and plain.
  for (let r = 0; r < 4; r++) {
    const was = fall.slice();
    for (let n = nx; n < size - nx; n++) if (d[n] >= -GRID) for (const q of [0, 1]) {
      let sum = was[n * 2 + q] * 2, all = 2;
      for (const m of [n - 1, n + 1, n - nx, n + nx]) if (alike(n, m) && d[m] >= -GRID) { sum += was[m * 2 + q]; all++; }
      fall[n * 2 + q] = sum / all;
    }
  }
  for (let n = 0; n < size; n++) { const x = fall[n * 2], y = fall[n * 2 + 1], l = Math.sqrt(x * x + y * y); steep[n] = l; sun[n] = l ? (x * SX + y * SY) / l : 0; }
  // Where the water runs to from each: down the fall of it, a step at a time, to its foot.
  const { foot, x0, y0 } = b;
  for (let n = 0; n < size; n++) {
    if (d[n] < -GRID * 2) continue;
    let x = n % nx, y = Math.floor(n / nx), m = n;
    for (let k = 0; k < 160 && d[m] > 0.4; k++) { const l = steep[m]; if (!l) break; x += (fall[m * 2] / l) * 0.8; y += (fall[m * 2 + 1] / l) * 0.8; m = Math.round(y) * nx + Math.round(x); }
    const wx = x0 + x * GRID, wy = y0 + y * GRID;
    let near = Infinity, m0 = 0;
    for (let k = 0; k < foot.length; k += 3) { const q = (foot[k].x - wx) ** 2 + (foot[k].y - wy) ** 2; if (q < near) { near = q; m0 = k; } }
    near = Infinity;
    for (let k = Math.max(0, m0 - 3); k < Math.min(foot.length - 1, m0 + 3); k++) {
      const a = foot[k], c = foot[k + 1], ex = c.x - a.x, ey = c.y - a.y, t = Math.max(0, Math.min(1, ((wx - a.x) * ex + (wy - a.y) * ey) / (ex * ex + ey * ey || 1))), q = (wx - a.x - ex * t) ** 2 + (wy - a.y - ey * t) ** 2;
      if (q < near) { near = q; s[n] = a.s + (c.s - a.s) * t; }
    }
  }
  // (And evened out, as it was found by steps.)
  for (let r = 0; r < 5; r++) { const was = s.slice(); for (let n = nx; n < size - nx; n++) if (d[n] > 0) { let sum = was[n] * 2, all = 2; for (const m of [n - 1, n + 1, n - nx, n + nx]) if (d[m] >= -GRID && alike(n, m) && Math.abs(was[m] - was[n]) < 9) { sum += was[m]; all++; } s[n] = sum / all; } }
  // Close under its crest, where it's hard to tell which way it falls, each point goes by those below it.
  const under = [];
  for (let n = nx; n < size - nx; n++) if (d[n] > 0 && Math.abs(o[n]) < 7) under.push(n);
  for (const n of under.sort((a, c) => Math.abs(o[c]) - Math.abs(o[a]))) {
    let all = 0, ss = 0, st = 0, su = 0;
    for (const m of [n - 1, n + 1, n - nx, n + nx, n - nx - 1, n - nx + 1, n + nx - 1, n + nx + 1]) { const w = alike(n, m) && d[m] > 0 ? Math.abs(o[m]) - Math.abs(o[n]) : 0; if (w > 0) { all += w; ss += s[m] * w; st += steep[m] * w; su += sun[m] * w; } }
    if (all) { s[n] = ss / all; steep[n] = st / all; sun[n] = su / all; }
  }
  const p = { h: 0, d: 0, o: 0, s: 0, steep: 1, sun: 0 }, whole = new Uint8Array(size);
  for (let n = 0; n < size - nx - 1; n++) { const all = [s[n], s[n + 1], s[n + nx], s[n + nx + 1]]; whole[n] = alike(n, n + 1) && alike(n, n + nx) && alike(n, n + nx + 1) && Math.max(...all) - Math.min(...all) < 14 ? 1 : 0; }
  const at = (x, y) => {
    const u = (x - x0) / GRID, t = (y - y0) / GRID, i = Math.floor(u), j = Math.floor(t);
    if (i < 0 || j < 0 || i >= nx - 1 || j >= ny - 1) return false;
    const n = j * nx + i, m = n + nx, a = u - i, c = t - j, A = (1 - a) * (1 - c), B = a * (1 - c), C = (1 - a) * c, D = a * c;
    p.d = d[n] * A + d[n + 1] * B + d[m] * C + d[m + 1] * D;
    if (p.d < -1) return false;
    p.h = h[n] * A + h[n + 1] * B + h[m] * C + h[m + 1] * D;
    p.o = o[n] * A + o[n + 1] * B + o[m] * C + o[m + 1] * D;
    if (whole[n]) { p.s = s[n] * A + s[n + 1] * B + s[m] * C + s[m + 1] * D; p.steep = steep[n] * A + steep[n + 1] * B + steep[m] * C + steep[m + 1] * D; p.sun = sun[n] * A + sun[n + 1] * B + sun[m] * C + sun[m + 1] * D; return true; }
    // By its crest, only from the points on the same side of it.
    let all = 0, ss = 0, st = 0, su = 0, most = 0;
    for (const [k, w] of [[n, A], [n + 1, B], [m, C], [m + 1, D]]) if (o[k] < 0 === p.o < 0) { all += w; st += steep[k] * w; su += sun[k] * w; if (w > most) { most = w; ss = s[k]; } }
    if (all) { p.s = ss; p.steep = st / all; p.sun = su / all; }
    return true;
  };
  return (b.slope = { at, p });
}

// ---------------------------------------------------------------- the ways it may be painted

/** How far up each bed of its rock begins, as shares of the `ROUND` units that they all come again in: thick ones and thin, as in any cliff. And how much they dip to the south, units to a unit, so that they come out aslant across the slope and not as rings round it. */
const BEDS = [0, 0.4, 0.55], ROUND = 38, DIP = 0.05;

/**
 * A cliff of beds one on another, as a bluff's face is (`paintBluff`): its tone at a point `p`. A pale broken lip to each bed with the shade of it below; between them the rock stands in buttresses, lit on the one side and dark on the other, and cracked here and there. `fine` packs the beds closer.
 */
function cliff(p, seed, y, fine = 1, SCALE = 1) {
  const { h, s, steep, sun, o } = p, slope = Math.max(steep, 0.3);
  if (Math.abs(o) < 0.55) return 5;
  // (Each bed's edge stands out and falls back with the buttresses, further where there's room for it.)
  const room = Math.min(1, 1.1 / slope), u = (h + y * DIP + (wave(s / 15, seed + 7) * 5 + wave(s / 5.2, seed + 11) * 2.1 + wave(s / 1.7, seed + 12) * 0.5) * room * slope) * fine, turn = Math.floor(u / ROUND), f = u / ROUND - turn;
  let k = BEDS.length - 1;
  while (BEDS[k] > f) k--;
  const top = k + 1 < BEDS.length ? BEDS[k + 1] : 1, up = ((f - BEDS[k]) * ROUND) / fine / slope, below = ((top - f) * ROUND) / fine / slope, bed = turn * 3 + k;
  const run = s + up * 0.1, W = 21 * SCALE, wide = Math.min(1, (up + below) / 9);
  // Buttresses: one flank to the light, one from it.
  // (They run up through all the beds, set back a little at each.)
  const b = (run + (hash(bed, seed, 9) - 0.5) * 9) / W + wave(run / 61, seed + 5) * 0.9, n = Math.floor(b), part = b - n, cut = 0.3 + hash(n, seed, 6) * 0.4;
  let tone = 2.2 + sun * 1.15 + (part < cut ? 0.55 : hash(n, seed, 14) < 0.3 ? 0.4 : -0.5) * (0.7 + hash(n, bed, seed + 8) * 0.6);
  const lip = (0.5 + wave(s / 19, seed + 10 + bed) * 1.1 + wave(s / 5, seed + 13 + bed) * 0.35) * (0.5 + 0.7 * wide), broken = lip < 0.12; // (a bed's edge comes and goes)
  if (!broken && h > 2 && up < Math.max(0.25, lip) * 1.3) return 3.8 + sun * 0.7;
  if (!broken && below < Math.max(0.3, lip) * 1.7) return tone - 1.35;
  const c = Math.floor(run / 7.4);
  if (run / 7.4 - c < 0.035 && hash(c, bed, seed + 25) < 0.45 && below < (up + below) * (0.35 + hash(c, bed, seed + 26) * 0.6)) tone -= 1.1;
  if (p.d < 2.2) { const lump = hash(Math.floor(s / 0.9), Math.floor(p.d / 0.8), seed + 27); if (lump > 0.35 + p.d / 2.2) tone += 1; else if (lump < 0.25) tone -= 0.7; }
  return tone;
}

/** Tree tops from over them, close together, as a square of tones that joins up with itself: `CROWN` pixels a side. */
const CROWN = 352;
let tops = null;
function crowns() {
  if (tops) return tops;
  const G = 16, N = CROWN / G, at = (a, b) => { const i = ((a % N) + N) % N, j = ((b % N) + N) % N; return [(a + 0.5 + (hash(i, j, 91) - 0.5) * 0.9) * G, (b + 0.5 + (hash(i, j, 92) - 0.5) * 0.9) * G, 0.75 + hash(i, j, 93) * 0.5, hash(i, j, 94)]; };
  tops = new Float32Array(CROWN * CROWN);
  for (let j = 0, n = 0; j < CROWN; j++) for (let i = 0; i < CROWN; i++, n++) {
    let near = Infinity, tone = 0;
    const a = Math.floor(i / G), b = Math.floor(j / G);
    for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) { const [x, y, big, own] = at(a + q, b + r), dx = i - x, dy = j - y, l = Math.sqrt(dx * dx + dy * dy) / big; if (l < near) { near = l; tone = (own - 0.5) * 0.5 - ((dx + dy * 1.2) / G) * 0.95 - (l > G * 0.62 ? 0.45 : 0); } }
    tops[n] = tone;
  }
  return tops;
}

/** Scrub and trees all of a piece, as they're seen from high over them: the light on the lie of the ground, a few broad gullies down it, and the tree tops only just told apart. */
function woods(p, seed, x, y) {
  const g = p.s / 34 + wave(p.s / 41, seed + 30) * 0.5, n = Math.floor(g), part = g - n, cut = 0.4 + hash(n, seed, 33) * 0.3, side = part < cut ? part / cut : (1 - part) / (1 - cut); // (0 in the bed of a gully, 1 on the shoulder between two)
  const deep = Math.min(1, p.d / 16) * Math.min(1, Math.abs(p.o) / 12), fold = (part < cut ? -0.62 : 0.5) * Math.sin(Math.PI * Math.min(1, side)) * deep - (1 - ease(side * 5)) * 0.45 * deep;
  return 1.8 + p.sun * 0.35 + fold + crowns()[(Math.floor(y * U) % CROWN + CROWN) % CROWN * CROWN + (Math.floor(x * U) % CROWN + CROWN) % CROWN];
}

/** Each way: its colour at a point, as `[ramp, tone]`, and how thickly bushes grow about its foot (`fringe`). The first is the one the game has. */
export const ROCKS = {
  // The bluffs' own cliff, all over it.
  cliff: { fringe: 0.5, at: (p, seed, x, y) => ['lime', cliff(p, seed, y, p.o < 0 ? 0.62 : 1, 1.25)] },
  // As it is from the air: a green back, all one slope, and the cliff only along the crest and down the sheer side.
  green: { fringe: 0.8, at: (p, seed, x, y) => (p.o < 2 + wave(p.s / 9, seed + 40) * 1.6 + wave(p.s / 2.6, seed + 42) * 0.7 ? ['lime', cliff(p, seed, y, 0.8)] : ['maquis', woods(p, seed, x, y)]) },
  // Grey crags above, and the green climbing to them: higher up the gullies, and lower on the shoulders between.
  crags: { fringe: 0.8, at: (p, seed, x, y) => {
    const line = 0.5 + wave(p.s / 34, seed + 44) * 0.17 + wave(p.s / 9, seed + 45) * 0.07 + wave(p.s / 2.3, seed + 46) * 0.018, f = p.d / (p.d + Math.max(0, p.o));
    if (p.o < 2 || f > line) return ['lime', cliff(p, seed, y, p.o < 0 ? 0.62 : 1, 1.25)];
    return ['maquis', woods(p, seed, x, y) - (f > line - 0.035 ? 0.9 : 0)]; // (dark right under the rock)
  } },
  // A few great planes of bare rock, each all one tone.
  planes: { fringe: 0.5, at: (p, seed) => {
    if (Math.abs(p.o) < 0.6) return ['lime', 5];
    // Spurs of very different breadths, each a lit side and a dark one, and a break of slope across some of them.
    const far = p.o < 0, W = far ? 26 : 44, g = p.s / W + wave(p.s / (W * 1.7), seed + 50) * 0.75 + wave(p.h / 23, seed + 54) * 0.13, k = Math.floor(g), f = g - k, cut = 0.34 + hash(k, seed, 51) * 0.34, lit = f < cut;
    const over = p.h - (13 + hash(k, seed, 52) * 20) - (lit ? f - cut : cut - f) * -26, tone = 2.05 + p.sun * 1.1 + (lit === far ? -0.55 : 0.7) + (over > 0 ? 0.55 : -0.25);
    return ['lime', Math.max(far ? 0 : 1, Math.min(4, tone))];
  } },
};
let chosen = 'cliff';
/** Paint mountains another way from now on (`ROCKS`): for the bench, and until one is settled on. */
export const paintRock = (way) => { chosen = ROCKS[way] ? way : 'cliff'; };

// ---------------------------------------------------------------- the pictures

/** What the land keeps of it, for the soft ground under everything and what's seen of it far out: its colours, a texel a unit. */
export function mountainTop(b, works = []) {
  const across = b.x1 - b.x0, down = b.y1 - b.y0, soft = new Uint8ClampedArray(across * down * 4), { at, p } = slopeOf(b), way = ROCKS[chosen], inks = Object.fromEntries(['lime', 'maquis'].map((k) => [k, RAMPS[k].map(rgb)]));
  for (let j = 0, n = 0; j < down; j++) for (let i = 0; i < across; i++, n += 4) {
    const x = b.x0 + i + 0.5, y = b.y0 + j + 0.5;
    if (!at(x, y) || p.d < 0 || works.some((w) => w.under(x, y) > -2)) continue;
    const [ramp, tone] = way.at(p, b.seed, x, y), ink = inks[ramp][Math.max(0, Math.min(5, Math.round(tone)))];
    for (let q = 0; q < 3; q++) soft[n + q] = ink[q];
    soft[n + 3] = 255;
  }
  return { cv: canvasOf(soft, across, down), x0: b.x0, y0: b.y0 };
}

/** What trees, beasts and small things keep off of it, as an area of the land's rock is asked (`onRock`, land.js): all of it. */
export const mountainOf = (b) => ({ cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, r: Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2, edge: (x, y) => (x < b.x0 || y < b.y0 || x > b.x1 || y > b.y1 ? -9 : b.at(x, y).d + 1) });

/** A few bushes to stamp it with, each its pixels as `[i, j, tone]`: a ragged crown lit from the upper left, darkest underneath. */
const BUSHES = Array.from({ length: 10 }, (_, k) => {
  const r = 3 + k * 0.62, px = [];
  for (let j = -Math.ceil(r); j <= r + 1; j++) for (let i = -Math.ceil(r); i <= r + 1; i++) {
    const a = Math.atan2(j, i), edge = r * (0.86 + 0.2 * hash(Math.round(a * 2.2) + 9, k, 71)), d = Math.hypot(i, j * 1.12);
    if (d <= edge) { const up = -(i + j * 1.2) / r; px.push([i, j, Math.max(0, Math.min(4, 1.7 + up * 1.25 + (hash(i >> 1, j >> 1, 72 + k) - 0.5) * 1.5))]); } else if (d < edge + 1.6 && i + j > r * 0.6) px.push([i, j, 0]);
  }
  return px;
});

/** Its crisp picture, as areas of the land's rock (land.js, `drawArea`). `pace` lets a frame in between one stretch of the work and the next; `height` is the chart's, to keep its bushes off the beach and its shadow off the sea. */
export async function mountainPicture(b, pace, works, height) {
  const { seed } = b, X = b.x0, Y = b.y0, { at, p } = slopeOf(b), way = ROCKS[chosen], { edge } = mountainOf(b), areas = [];
  const word = ([r, g, l], a = 255) => ((a << 24) | (l << 16) | (g << 8) | r) >>> 0, inks = Object.fromEntries(['lime', 'maquis'].map((k) => [k, RAMPS[k].map((c) => word(rgb(c)))]));
  const near = works.filter((w) => w.box.x1 > b.x0 && w.box.x0 < b.x1 && w.box.y1 > b.y0 && w.box.y0 < b.y1), built = (x, y) => near.some((w) => w.under(x, y) > -1.5);
  // Bushes gathered along its foot, thinning away from it, so it stands in the ground and not on it.
  const G = 2.1, bushes = [];
  for (let j = 0; j * G < b.y1 - Y; j++) for (let i = 0; i * G < b.x1 - X; i++) {
    const n = hash(i, j, seed + 81), x = X + (i + hash(i, j, 82)) * G, y = Y + (j + hash(i, j, 83)) * G;
    if (n > way.fringe) continue;
    const g = b.at(x, y);
    if (g.d > 2 || g.d < -9 || n > way.fringe * (1 - Math.abs(g.d) / 10) * (0.35 + 0.65 * ease(wave(x / 13 + y / 11, seed + 60) + 0.6)) || built(x, y) || height(x, y) < TERRAIN.grassFrom) continue;
    bushes.push({ i: Math.round((x - X) * U), j: Math.round((y - Y) * U), px: BUSHES[Math.floor(hash(i, j, 84) ** 1.5 * BUSHES.length)], up: hash(i, j, 85) < 0.18 ? 1 : 0 });
  }
  // Its shadow on the low ground (what multiplying by SHADE does to pale ground, near enough), a square of a quarter of a unit or so at a time.
  const deep = 1 - Math.min(...rgb(SHADE)) / 255, dark = word(rgb(SHADE).map((v) => Math.max(0, (190 * (v / 255) - 190 * (1 - deep)) / deep)), Math.round(255 * deep));
  // How far above each point of its grid the edge of its shadow passes (below 0, the sun's on it), and between them by what's about it: a step at a time for every pixel took as long as all the rock.
  const { nx, ny, d } = b.lie, dim = new Float32Array(nx * ny).fill(-1);
  for (let n = 0; n < dim.length; n++) {
    if (d[n] > 5 || d[n] < -SHADED - 4) continue;
    const x = X + (n % nx) * GRID, y = Y + Math.floor(n / nx) * GRID;
    let over = -9;
    for (let t = 1; t < SHADED; t++) over = Math.max(over, b.rise(x + SX * t, y + SY * t) - t / LONG);
    dim[n] = over;
  }
  const shaded = (x, y) => { const u = (x - X) / GRID, t = (y - Y) / GRID, i = Math.floor(u), j = Math.floor(t), n = j * nx + i, a = u - i; return i < nx - 1 && j < ny - 1 && (dim[n] * (1 - a) + dim[n + 1] * a) * (1 - t + j) + (dim[n + nx] * (1 - a) + dim[n + nx + 1] * a) * (t - j) > 0; };
  await pace();
  const wide = Math.round(PIECE * U), high = Math.round(TALL * U);
  for (let j0 = 0; j0 < (b.y1 - Y) * U; j0 += high) {
    const rows = bushes.filter((t) => t.j > j0 - 12 && t.j < j0 + high + 12);
    for (let i0 = 0; i0 < (b.x1 - X) * U; i0 += wide) {
      const im = new Uint32Array(wide * high), CP = 11; // (pixels a side of a square of it: two units)
      let a0 = wide, a1 = 0, b0 = high, b1 = 0;
      const seen = (i, j) => { if (i < a0) a0 = i; if (i >= a1) a1 = i + 1; if (j < b0) b0 = j; if (j >= b1) b1 = j + 1; };
      for (let v = 0; v < high; v += CP) for (let u = 0; u < wide; u += CP) {
        const mid = b.at(X + (i0 + u + 5.5) / U, Y + (j0 + v + 5.5) / U).d;
        if (mid < -SHADED) continue;
        if (mid < 3) for (let j = v; j < Math.min(high, v + CP); j += 2) for (let i = u; i < Math.min(wide, u + CP); i += 2) {
          const x = X + (i0 + i + 1) / U, y = Y + (j0 + j + 1) / U;
          if (!shaded(x, y) || height(x, y) <= 0) continue;
          for (const [q, r] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (i + q < wide && j + r < high) { im[(j + r) * wide + i + q] = dark; seen(i + q, j + r); }
        }
        if (mid > -3) for (let j = v; j < Math.min(high, v + CP); j++) for (let i = u; i < Math.min(wide, u + CP); i++) {
          const x = X + (i0 + i + 0.5) / U, y = Y + (j0 + j + 0.5) / U;
          if (!at(x, y) || p.d < 0) continue;
          const [ramp, tone] = way.at(p, seed, x, y);
          im[j * wide + i] = inks[ramp][Math.max(0, Math.min(5, Math.round(tone)))];
          seen(i, j);
        }
      }
      for (const t of rows) {
        if (t.i < i0 - 12 || t.i > i0 + wide + 12) continue;
        for (const [di, dj, tone] of t.px) { const i = t.i + di - i0, j = t.j + dj - j0; if (i >= 0 && j >= 0 && i < wide && j < high) { im[j * wide + i] = inks.maquis[Math.round(tone) + (tone > 0.5 ? t.up : 0)]; seen(i, j); } }
      }
      await pace();
      if (a0 >= a1) continue;
      // (No more of it kept than there's anything in.)
      a0 = 22 * Math.floor(a0 / 22); b0 = 22 * Math.floor(b0 / 22);
      const w = Math.min(wide - a0, 2 * Math.ceil((a1 - a0) / 2)), h = Math.min(high - b0, 2 * Math.ceil((b1 - b0) / 2)), part = new Uint32Array(w * h);
      for (let j = 0; j < h; j++) part.set(im.subarray((b0 + j) * wide + a0, (b0 + j) * wide + a0 + w), j * w);
      const cv = canvasOf(part, w, h), { cv: plain, g } = paperOf(w >> 1, h >> 1), x0 = X + (i0 + a0) / U, y0 = Y + (j0 + b0) / U;
      g.drawImage(cv, 0, 0, w >> 1, h >> 1);
      areas.push({ of: b, cv, plain, x0, y0, w, h, cx: x0 + w / U / 2, cy: y0 + h / U / 2, r: Math.hypot(w, h) / U / 2, edge });
    }
  }
  return areas;
}
