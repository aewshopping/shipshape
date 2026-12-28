// How a great ridge of rock looks: a bluff (`bluffs.js` has its shape, `ridge` marks it) too high to be a scarp with a field behind it, as the Rock of Gibraltar is. It's drawn as such a ridge is seen from right overhead: one sharp, broken crest, and down
// both sides of it spurs with gullies between, forking as they fall, each flank as light as it faces the sun. So the side toward the sun is pale and the far side in shade, and it stands up with no line of a height drawn anywhere. On the long slope dark scrub fills
// the gullies first and closes over the rock lower down; on the sheer side the rock stands bare to its foot, with the sand the wind has heaped along it. The ground lies where it lies on the map, as any bluff's does.
//
// What a pixel of it is comes of two numbers only, how far along the crest it is and how far from it, so it's quickly painted: a piece at a time, and nothing worked out where there's none of it.
import { wave } from './bluffs.js';
import { SX, SY } from './land.js';
import { RAMPS } from './palette.js';
import { ART_UNIT as U, canvasOf, hash, paperOf } from './pixels.js';

const CELL = 2;                    // units a side of the squares that the nearest of the crest is found for
const PIECE = 32, TALL = 64;       // units of each piece of its picture, across and down
const REACH = 44, SHEER = 27;      // units its bare rock reaches down the long slope, and down the sheer side, where it's highest
const WOODS = 74;                  // ...and that the scrub does, below that
const HIGHEST = 46;                // units up that it's as broad as that
const SMOOTH = 24;                 // points of the crest each way that its line is drawn smooth over, to measure from
const STEP = 0.25;                 // units of the crest between where its spurs, its breaks and its height are kept
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const ease = (t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

/** A table of noise that repeats every 64 each way, read smoothly: far quicker than working it out for every pixel. */
const MESH = 64, mesh = Float32Array.from({ length: MESH * MESH }, (_, k) => hash(k % MESH, Math.floor(k / MESH), 407));
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, p = i & 63, q = (i + 1) & 63, r = (j & 63) * MESH, t = ((j + 1) & 63) * MESH;
  return (mesh[r + p] * (1 - a) + mesh[r + q] * a) * (1 - b) + (mesh[t + p] * (1 - a) + mesh[t + q] * a) * b;
}
const grain = (i, j) => mesh[((j * 7 + (i >> 6) * 13) & 63) * MESH + (i & 63)];

/** The spurs down one side of it, uneven in breadth: for each `STEP` of the crest, how far it lies from the spur's own line (0) to the gully's (1), below 0 on the one flank of it and above on the other, how broad that flank is, and how `long` the spur is beside the rest. */
function spursOf(length, seed) {
  const n = Math.ceil(length / STEP) + 1, at = new Float32Array(n), wide = new Float32Array(n), long = new Float32Array(n);
  let from = -8, k = 0;
  while (from < length) {
    const to = from + 10 + hash(k, seed, 61) ** 1.4 * 32, spur = from + (to - from) * (0.28 + hash(k, seed, 62) * 0.44), far = 0.62 + hash(k, seed, 64) * 0.36 + Math.min(1, (to - from) / 30) * 0.24;
    for (let i = Math.max(0, Math.ceil(from / STEP)); i < n && i * STEP < to; i++) { const s = i * STEP; wide[i] = s < spur ? spur - from : to - spur; at[i] = (s - spur) / wide[i]; long[i] = far; }
    from = to;
    k++;
  }
  return { at, wide, long };
}

/** All that's worked out of a ridge before any of it is painted, once for each: the line of its crest, and `lie`, where a point lies by it. */
function crestOf(b) {
  if (b.crested) return b.crested;
  const pts = b.edge.filter((p) => p.h > 1.5), n = pts.length, { seed } = b, line = pts.map((_, k) => {
    let x = 0, y = 0, m = 0;
    const w = Math.min(SMOOTH, k, n - 1 - k); // (no wider than there's as much of it either way, so it runs right out to its ends)
    for (let i = k - w; i <= k + w; i++) { x += pts[i].x; y += pts[i].y; m++; }
    return { x: x / m, y: y / m };
  });
  let s = 0;
  line.forEach((p, k) => { const a = line[Math.max(0, k - 1)], c = line[Math.min(n - 1, k + 1)], l = Math.hypot(c.x - a.x, c.y - a.y) || 1; if (k) s += Math.hypot(p.x - a.x, p.y - a.y); Object.assign(p, { s, tx: (c.x - a.x) / l, ty: (c.y - a.y) / l }); });
  // How far to the side of that line the crest itself breaks, and how high it stands, for each step along it.
  const steps = Math.ceil(s / STEP) + 1, out = new Float32Array(steps), tall = new Float32Array(steps);
  for (let i = 0, k = 0; i < steps; i++) {
    while (k < n - 2 && line[k + 1].s < i * STEP) k++;
    const p = line[k], q = pts[k], f = Math.min(1, pts[k].h / HIGHEST);
    out[i] = -(q.x - p.x) * p.ty + (q.y - p.y) * p.tx + (wave((i * STEP) / 2.1, seed + 2) * 0.9 + wave((i * STEP) / 0.8, seed + 3) * 0.35) * f;
    tall[i] = f;
  }
  // Its corners' own places by the line, and between them as they'd be drawn: but where two stretches of it are as near as each other, as in the crook of it, whichever has the most of the square.
  const nx = Math.ceil((b.x1 - b.x0) / CELL) + 1, ny = Math.ceil((b.y1 - b.y0) / CELL) + 1, S = new Float32Array(nx * ny), O = new Float32Array(nx * ny), K = new Int16Array(nx * ny).fill(-1), LAST = pts.length - 1;
  const px = Float64Array.from(line, (p) => p.x), py = Float64Array.from(line, (p) => p.y);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = b.x0 + i * CELL, y = b.y0 + j * CELL, n = j * nx + i;
    let best = (WOODS + 8) ** 2, k = -1;
    for (let m = 0; m <= LAST; m += 3) { const dx = px[m] - x, dy = py[m] - y, d = dx * dx + dy * dy; if (d < best) { best = d; k = m; } }
    if (k < 0) continue;
    // (Then the nearest point of the line itself, either side of that.)
    let at = 0, near = Infinity, seg = 0;
    for (let m = Math.max(0, k - 4); m < Math.min(LAST, k + 4); m++) {
      const ex = px[m + 1] - px[m], ey = py[m + 1] - py[m], l = ex * ex + ey * ey || 1, t = Math.max(0, Math.min(1, ((x - px[m]) * ex + (y - py[m]) * ey) / l)), dx = x - px[m] - ex * t, dy = y - py[m] - ey * t, d = dx * dx + dy * dy;
      if (d < near) { near = d; at = line[m].s + (line[m + 1].s - line[m].s) * t; seg = m; }
    }
    const p = line[seg], q = line[seg + 1];
    S[n] = at; K[n] = seg; O[n] = Math.sqrt(near) * (-(x - p.x) * (q.y - p.y) + (y - p.y) * (q.x - p.x) < 0 ? -1 : 1);
  }
  // Whether each square lies near enough to it (0 if not), and whether its corners' places along it, and from it, may be drawn together.
  const how = new Uint8Array(nx * ny), alike = (V, n) => Math.max(V[n], V[n + 1], V[n + nx], V[n + nx + 1]) - Math.min(V[n], V[n + 1], V[n + nx], V[n + nx + 1]) < 7;
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const n = j * nx + i; if (K[n] >= 0 && K[n + 1] >= 0 && K[n + nx] >= 0 && K[n + nx + 1] >= 0) how[n] = 1 | (alike(S, n) ? 2 : 0) | (alike(O, n) ? 4 : 0); }
  /** Where a point lies, into `L`: `s` along the crest, `o` from it (below 0 on the sheer side), how `tall` it is there (0 to 1), and `k`, the nearest of the line. False if it's nowhere near. */
  const L = { s: 0, o: 0, tall: 0, k: 0 };
  const lie = (x, y) => {
    const u = (x - b.x0) / CELL, t = (y - b.y0) / CELL, i = Math.floor(u), j = Math.floor(t);
    if (i < 0 || j < 0 || i >= nx - 1 || j >= ny - 1) return false;
    const n = j * nx + i, as = how[n];
    if (!as) return false;
    const m = n + nx, f = u - i, g = t - j, h = (g < 0.5 ? n : m) + (f < 0.5 ? 0 : 1);
    let at = S[h], off = O[h];
    if (as & 2) at = (S[n] * (1 - f) + S[n + 1] * f) * (1 - g) + (S[m] * (1 - f) + S[m + 1] * f) * g;
    if (as & 4) off = (O[n] * (1 - f) + O[n + 1] * f) * (1 - g) + (O[m] * (1 - f) + O[m + 1] * f) * g;
    const step = Math.round(at / STEP);
    L.s = at; L.k = K[h]; L.tall = tall[step]; L.o = off - out[step];
    return at > 0.01 && at < s - 0.01; // (nothing past the ends of it)
  };
  return (b.crested = { lie, L, line, steps, sides: [spursOf(s, seed + 5), spursOf(s, seed + 6)] });
}

/**
 * Its rock at the point last found (`L`): its tone, or -1 where it's bare no longer. The spurs lean and wind as they come down, and lesser ribs run off each of them slantwise to the gully, so that they fork as water would cut them.
 */
function rockAt({ L, line, steps, sides }) {
  const sheer = L.o < 0, o = Math.abs(L.o), most = (sheer ? SHEER : REACH) * (0.25 + 0.75 * L.tall);
  if (o > most * 1.45 || L.tall < 0.05) return -1;
  const v = L.s + (noise(L.s / 17 + (sheer ? 31 : 0), o / 11) - 0.5) * 15 * Math.min(1, o / 14) + (noise(L.s / 4, o / 3.2 + 9) - 0.5) * 2.6, { at, wide, long } = sides[sheer ? 1 : 0], i = Math.max(0, Math.min(steps - 1, Math.round(v / STEP))), f = at[i], g = Math.abs(f), w = wide[i];
  // The rock comes furthest down along the spurs, and the scrub furthest up the gullies.
  if (o > most * (sheer ? 0.85 + 0.15 * long[i] - g * g * 0.24 : long[i] * (1.08 - g * g * 0.55)) + (noise(v / 2.2, o / 2.6 + 40) - 0.5) * 7) return -1;
  const p = line[L.k], down = sheer ? -1 : 1, deep = Math.min(1, o / 7);
  // The way it falls (the crest's own way out), and the way that flank of the spur looks, each against the sun.
  const fall = down * (-p.ty * SX + p.tx * SY), flank = (f < 0 ? -1 : 1) * (p.tx * SX + p.ty * SY);
  let lit = fall * 0.95 + flank * deep * (0.55 + 0.4 * g);
  // The lesser ribs, slantwise down each flank, and lesser yet on those.
  const q = (o - g * w * 0.9) / 5.6 + noise(v / 5, o / 5 + 20) * 0.9, r = q - Math.floor(q), rib = Math.floor(q);
  lit += (r < 0.36 ? -0.42 : 0.2) * (0.35 + g * 0.8) * deep * (flank > 0 ? 1 : 1.15) + (hash(rib, i >> 5, 63) - 0.5) * 0.34;
  if (g > 0.93 && o > 6) lit -= 0.5; // (the bed of the gully)
  let tone = (sheer ? 1.9 : 1.5) + lit * 1.6 + (grain(Math.floor(v * 2.4), Math.floor(o / 1.7)) - 0.5) * 0.9;
  if (o < 0.5 && !sheer) tone = 5; else if (o < 1.4) tone += sheer ? -0.7 : 0.7; // (the crest itself catches the sun, with the shade close behind)
  return Math.max(0, Math.min(5, tone));
}

/** How thick the scrub stands at the point last found: 0 none, 1 all it can. */
function scrubAt(b, { L }, x, y) {
  const o = Math.abs(L.o), t = L.tall;
  if (L.o < 0) return o > SHEER * 0.55 * t && o < SHEER * 1.7 ? 0.3 * ease((noise(x / 9, y / 12) - 0.42) * 5) : 0;
  const low = 1 - ease((o - WOODS * (0.5 + 0.42 * noise(x / 21, y / 27))) / 15);
  return low * ease(t * 5) * (0.78 + 0.5 * (noise(x / 8 + 7, y / 10) - 0.4));
}

/** The ground on it, a texel a unit, for the soft ground under everything and what's seen of it far out: its rock, its dark scrub, and the sand against its foot. */
export function ridgeTop(b, works = []) {
  const across = b.x1 - b.x0, down = b.y1 - b.y0, soft = new Uint8ClampedArray(across * down * 4), c = crestOf(b), lime = RAMPS.lime.map(rgb), green = RAMPS.maquis.map(rgb), sand = RAMPS.beach.map(rgb);
  for (let j = 0, n = 0; j < down; j++) for (let i = 0; i < across; i++, n += 4) {
    const x = b.x0 + i + 0.5, y = b.y0 + j + 0.5;
    if (!c.lie(x, y) || works.some((w) => w.under(x, y) > -2)) continue;
    const tone = rockAt(c), { o, tall } = c.L;
    if (tone >= 0) { const at = lime[Math.round(tone)]; for (let q = 0; q < 3; q++) soft[n + q] = at[q]; soft[n + 3] = 255; continue; }
    if (o < 0) {
      const thick = ease((SHEER + 13 + noise(x / 9, y / 15) * 14 + o) / 9) * ease(tall * 3 - 0.4);
      for (let q = 0; q < 3; q++) soft[n + q] = sand[3][q];
      soft[n + 3] = 235 * thick;
    } else {
      for (let q = 0; q < 3; q++) soft[n + q] = green[2][q];
      soft[n + 3] = 215 * ease((scrubAt(b, c, x, y) - 0.12) * 1.8);
    }
  }
  return { cv: canvasOf(soft, across, down), x0: b.x0, y0: b.y0 };
}

/** The box its picture lies in: what's outside it needn't wait for it. (The land it slopes away over, which `b`'s own box holds, is much more: a whole town may lie on that.) */
export function boxOfRidge(b) {
  const { lie, L } = crestOf(b);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let y = b.y0; y < b.y1; y += 4) for (let x = b.x0; x < b.x1; x += 4) if (lie(x, y) && L.tall > 0.05 && L.o < WOODS && L.o > -SHEER * 1.8) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0: x0 - 6, y0: y0 - 6, x1: x1 + 6, y1: y1 + 6 };
}

/** What trees, beasts and small things keep off of it: its rock, and the thick of its scrub. */
export const rockyOf = (b) => ({ cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, r: Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2, edge: (x, y) => {
  const c = crestOf(b);
  if (!c.lie(x, y) || c.L.tall < 0.05) return -9;
  return (c.L.o < 0 ? SHEER : REACH + 14) * (0.25 + 0.75 * c.L.tall) - Math.abs(c.L.o);
} });

/** A few bushes to stamp it with, each its pixels as `[i, j, tone]`: a ragged crown lit from the upper left, darkest underneath. */
const BUSHES = Array.from({ length: 10 }, (_, k) => {
  const r = 3 + k * 0.62, px = [];
  for (let j = -Math.ceil(r); j <= r + 1; j++) for (let i = -Math.ceil(r); i <= r + 1; i++) {
    const a = Math.atan2(j, i), edge = r * (0.86 + 0.2 * hash(Math.round(a * 2.2) + 9, k, 71)), d = Math.hypot(i, j * 1.12);
    if (d <= edge) { const up = -(i + j * 1.2) / r; px.push([i, j, Math.max(0, Math.min(4, 1.7 + up * 1.25 + (hash(i >> 1, j >> 1, 72 + k) - 0.5) * 1.5))]); } else if (d < edge + 1.6 && i + j > r * 0.6) px.push([i, j, 0]);
  }
  return px;
});

/** Its crisp picture, as areas of the land's rock (land.js, `drawArea`). `pace` lets a frame in between one stretch of the work and the next. */
export async function paintRidge(b, pace, works = []) {
  const { seed } = b, X = b.x0, Y = b.y0, c = crestOf(b), edge = rockyOf(b).edge, areas = [], words = (ramp) => RAMPS[ramp].map((v) => { const [r, g, l] = rgb(v); return ((255 << 24) | (l << 16) | (g << 8) | r) >>> 0; }), lime = words('lime'), green = words('maquis');
  const built = (x, y) => works.some((w) => w.under(x, y) > -1.5);
  // Its scrub, bush by bush: thick where the rock ends, thinning down the slope, and a few in the clefts of the rock.
  const G = 1.75, bushes = [];
  for (let j = 0; j * G < b.y1 - Y; j++) for (let i = 0; i * G < b.x1 - X; i++) {
    const n = hash(i, j, seed + 81), x = X + (i + hash(i, j, 82)) * G, y = Y + (j + hash(i, j, 83)) * G;
    if (n > 0.95 || !c.lie(x, y)) continue;
    const thick = scrubAt(b, c, x, y);
    if (n > (rockAt(c) >= 0 ? thick * 0.07 : thick) || (works.length && built(x, y))) continue;
    bushes.push({ i: Math.round((x - X) * U), j: Math.round((y - Y) * U), px: BUSHES[Math.floor(hash(i, j, 84) ** 1.5 * BUSHES.length)], up: hash(i, j, 85) < 0.18 ? 1 : 0 });
  }
  await pace();
  const wide = Math.round(PIECE * U), high = Math.round(TALL * U);
  for (let j0 = 0; j0 < (b.y1 - Y) * U; j0 += high) {
    const rows = bushes.filter((t) => t.j > j0 - 12 && t.j < j0 + high + 12);
    for (let i0 = 0; i0 < (b.x1 - X) * U; i0 += wide) {
      const im = new Uint32Array(wide * high), CP = 11; // (pixels a side of a square of it: `CELL` units)
      let any = false;
      for (let v = 0; v < high; v += CP) for (let u = 0; u < wide; u += CP) {
        if (!c.lie(X + (i0 + u + 5.5) / U, Y + (j0 + v + 5.5) / U) || c.L.o > REACH * 1.32 + 6 || c.L.o < -SHEER - 8) continue;
        for (let j = v; j < Math.min(high, v + CP); j++) for (let i = u; i < Math.min(wide, u + CP); i++) {
          if (!c.lie(X + (i0 + i + 0.5) / U, Y + (j0 + j + 0.5) / U)) continue;
          const tone = rockAt(c);
          if (tone >= 0) { im[j * wide + i] = lime[Math.round(tone)]; any = true; }
        }
      }
      for (const t of rows) {
        if (t.i < i0 - 12 || t.i > i0 + wide + 12) continue;
        for (const [di, dj, tone] of t.px) { const i = t.i + di - i0, j = t.j + dj - j0; if (i >= 0 && j >= 0 && i < wide && j < high) { im[j * wide + i] = green[Math.round(tone) + (tone > 0.5 ? t.up : 0)]; any = true; } }
      }
      await pace();
      if (!any) continue;
      // (No more of it kept than there's anything in.)
      let a0 = wide, a1 = 0, b0 = high, b1 = 0;
      for (let j = 0, n = 0; j < high; j++) for (let i = 0; i < wide; i++, n++) if (im[n]) { if (i < a0) a0 = i; if (i >= a1) a1 = i + 1; if (j < b0) b0 = j; b1 = j + 1; }
      a0 = 11 * Math.floor(a0 / 11); b0 = 11 * Math.floor(b0 / 11);
      const w = Math.min(wide - a0, 2 * Math.ceil((a1 - a0) / 2)), h = Math.min(high - b0, 2 * Math.ceil((b1 - b0) / 2)), part = new Uint32Array(w * h);
      for (let j = 0; j < h; j++) part.set(im.subarray((b0 + j) * wide + a0, (b0 + j) * wide + a0 + w), j * w);
      const cv = canvasOf(part, w, h), { cv: plain, g } = paperOf(w >> 1, h >> 1), x0 = X + (i0 + a0) / U, y0 = Y + (j0 + b0) / U;
      g.drawImage(cv, 0, 0, w >> 1, h >> 1);
      areas.push({ cv, plain, x0, y0, w, h, cx: x0 + w / U / 2, cy: y0 + h / U / 2, r: Math.hypot(w, h) / U / 2, edge });
    }
  }
  return areas;
}
