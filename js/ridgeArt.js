// How a great ridge of rock looks: a bluff (`bluffs.js` has its shape, `ridge` marks it) too high to be a scarp with a field behind it, as the Rock of Gibraltar is. As on any other its face alone is steep, and the ground on top lies where it
// lies on the map; but here what's behind the brow is rock as well, bare grey ribs with gullies between that run down from the crest, the sun full on them, till the scrub closes over them on the slope; and the face falls sheer on the far side of a
// sharp crest, in shadow. No shading by height nor any line of one: only ribs, which run the way the ground falls. It's long, so it's painted a strip at a time (`TALL`) and never held whole.
import { fill } from './bluffArt.js';
import { wave } from './bluffs.js';
import { RAISED } from './config.js';
import { CAST, SX, SY } from './land.js';
import { RAMPS, SHADE } from './palette.js';
import { ART_UNIT as U, canvasOf, hash, paperOf } from './pixels.js';

const LIFT = 15, BACK = 9.5;       // pixels of face to a level: on the south side, and on the north
const PIECE = 32, TALL = 64;       // units of each piece of its picture, across and down
const GRID = 2;                    // ...and between the points how far it is from the crest is worked out at
const FOOT = 20;                   // units of picture beyond a strip that its face may hang down into it from, and up
const HIGHEST = 48;                // units up that its rock reaches furthest down the slope
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const ease = (t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
/** Noise over the ground, smooth, 0 to 1. */
const noise = (x, y, seed) => { const i = Math.floor(x), j = Math.floor(y), a = ease(x - i), b = ease(y - j), h = (m, n) => hash(i + m, j + n, seed); return (h(0, 0) * (1 - a) + h(1, 0) * a) * (1 - b) + (h(0, 1) * (1 - a) + h(1, 1) * a) * b; };

/** Noise along a line, -1 to 1, that runs straight and kinks, as rock breaks. */
const kinked = (s, seed) => { const i = Math.floor(s), f = s - i; return (hash(i, seed, 41) * (1 - f) + hash(i + 1, seed, 41) * f) * 2 - 1; };

/**
 * Where its rock lies, worked out once for each: `off`, how far behind the crest a point is, below 0 beyond it, and `bare`, how far within its rock (below 0 in the scrub). The rock reaches down the slope in tongues, further under
 * the heights, with a crag of it here and there by itself lower down.
 */
function rockOf(b) {
  if (b.rock) return b.rock;
  const crest = b.edge.filter((p) => p.h > 3), nx = Math.ceil((b.x1 - b.x0) / GRID) + 2, ny = Math.ceil((b.y1 - b.y0) / GRID) + 2, grid = new Float32Array(nx * ny).fill(NaN), { seed } = b;
  // Which stretch of the crest looks north or south rather than east or west: the ground behind that falls the other way, and its ribs run with it.
  const ends = crest.map((_, k) => { let m = 0, n = 0; for (let i = Math.max(0, k - 9); i <= Math.min(crest.length - 1, k + 9); i++) { m += crest[i].nx; n += crest[i].ny; } return Math.abs(n) > Math.abs(m); }), across = new Uint8Array(nx * ny);
  const at = (i, j) => {
    const k = j * nx + i;
    if (Number.isNaN(grid[k])) {
      const x = b.x0 + i * GRID, y = b.y0 + j * GRID;
      let near = Infinity, which = 0;
      for (let n = 0; n < crest.length; n++) { const p = crest[n], d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < near) { near = d; which = n; } }
      grid[k] = Math.sqrt(near);
      across[k] = ends[which];
    }
    return grid[k];
  };
  const turned = (x, y) => { const i = Math.round((x - b.x0) / GRID), j = Math.round((y - b.y0) / GRID); at(i, j); return across[j * nx + i]; };
  const off = (x, y) => { const u = (x - b.x0) / GRID, v = (y - b.y0) / GRID, i = Math.floor(u), j = Math.floor(v), a = u - i, c = v - j; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - c) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * c; };
  // Along the crest: the way its ribs are told apart, kinking a little as they come down.
  const along = (x, y, o) => (turned(x, y) ? x : y * 0.99 - x * 0.12) + kinked(o / 6, seed + 21) * 1.5 + kinked(o / 2.3, seed + 22) * 0.5;
  const bare = (x, y, o, crest) => {
    const v = along(x, y, o), tall = Math.min(1, crest / HIGHEST), reach = (15 + wave(v / 21, seed + 23) * 13 + wave(v / 6.5, seed + 24) * 9 + wave(v / 2.3, seed + 25) * 3.4) * (0.35 + 0.65 * tall) + 3;
    const crag = (noise(v / 9, o / 26, seed + 26) - 0.7) * 34 + wave(v / 2.1, seed + 27) * 2.2 + wave(o / 2.7, seed + 28) * 1.6 - Math.max(0, o - 52) * 0.6 - (1 - tall) * 9;
    return Math.max(reach - o, crag);
  };
  return (b.rock = { off, along, bare });
}

/** The ground on it, a texel a unit, for the soft ground under everything: grey under its rock, the green and dun of scrub down the slope. */
export function ridgeTop(b) {
  const across = b.x1 - b.x0, down = b.y1 - b.y0, soft = new Uint8ClampedArray(across * down * 4), rock = rockOf(b), grey = RAMPS.lime.map(rgb), dun = RAMPS.garrigue.map(rgb), green = RAMPS.maquis.map(rgb), sand = RAMPS.beach.map(rgb);
  for (let j = 0, n = 0; j < down; j++) for (let i = 0; i < across; i++, n += 4) {
    const x = b.x0 + i + 0.5, y = b.y0 + j + 0.5, g = b.at(x, y);
    if (g.d < 0) {
      // The sand the wind has heaped against the foot of its face, all along the far side.
      const thick = ease((27 + noise(x / 9, y / 15, b.seed + 34) * 13 - rock.off(x, y)) / 9) * ease((g.crest - 9) / 12);
      if (thick > 0.02) { for (let q = 0; q < 3; q++) soft[n + q] = sand[3][q]; soft[n + 3] = 235 * thick; }
      continue;
    }
    if (g.h < 0.6) continue;
    const o = rock.off(x, y), stony = ease((rock.bare(x, y, o, g.crest) + 1.5) / 4), wood = ease((noise(x / 19, y / 13, b.seed + 31) - 0.3) * 2.2) * 0.45;
    for (let q = 0; q < 3; q++) soft[n + q] = (dun[1][q] * (1 - wood) + green[3][q] * wood) * (1 - stony) + grey[3][q] * stony;
    soft[n + 3] = 245 * ease((g.h - 7 + noise(x / 8, y / 8, b.seed + 35) * 9) / 9);
  }
  return { cv: canvasOf(soft, across, down), x0: b.x0, y0: b.y0 };
}

/** What trees, beasts and small things keep off of it: its face, and its bare rock. */
export const rockyOf = (b) => ({ cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, r: Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2, edge: (x, y) => {
  if (x < b.x0 || y < b.y0 || x > b.x1 || y > b.y1) return -9;
  const g = b.at(x, y);
  if (g.crest < 0.8) return -9;
  const rock = rockOf(b), o = rock.off(x, y);
  return g.d < 0 ? 11 - o : Math.max(3 - o, rock.bare(x, y, o, g.crest) + 1);
} });

/** Its crisp picture, as areas of the land's rock (land.js, `drawArea`). `pace` lets a frame in between one stretch of the work and the next. */
export async function paintRidge(b, pace, works = []) {
  const { seed } = b, X = b.x0, Y = b.y0, across = b.x1 - X, down = b.y1 - Y, W = across * U, H = TALL * U, rock = rockOf(b), edgeAt = rockyOf(b).edge, areas = [];
  const inks = Object.fromEntries(['lime', 'maquis'].map((k) => [k, RAMPS[k].map(rgb)])), ink = (ramp, tone) => inks[ramp][Math.max(0, Math.min(inks[ramp].length - 1, Math.round(tone)))];
  const dim = 1 - Math.min(...rgb(SHADE)) / 255, dark = rgb(SHADE).map((v) => Math.max(0, (190 * (v / 255) - 190 * (1 - dim)) / dim)); // (as multiplying by SHADE does to pale ground, near enough)
  // Each point of the crest, and where the foot of the face lies below it (`paintBluff`).
  const edge = b.edge.map((p) => { const deep = (((BACK + (LIFT - BACK) * ease((p.ny + 0.35) / 1.35)) * p.h) / RAISED.step / U) * (1 + wave(p.s / 5.2, seed + 2) * 0.22); return { ...p, fx: p.x + p.nx * deep, fy: p.y + p.ny * deep }; });
  const built = (x, y) => works.some((w) => w.under(x, y) > -1.5);

  /** One facet of its rock, of those about `long` units broad that lie side by side along the crest, each breaking into lengths as it comes down: a number to know it by, and whether the point is on the line where two of them meet. */
  const facet = (v, o, long, k) => {
    const edgeOf = (i) => (i + (hash(i, k, 51) - 0.5) * 0.85 + kinked(o / (long * 2.2), i * 7 + k) * 0.42) * long;
    let i = Math.floor(v / long);
    while (v < edgeOf(i)) i--;
    while (v >= edgeOf(i + 1)) i++;
    const len = long * (2.2 + hash(i, k, 52) * 3), j = Math.floor((o + hash(i, k, 53) * len + (v - edgeOf(i)) * (hash(i, k, 54) - 0.5) * 1.6) / len);
    return { n: hash(i * 31 + j, k, 55), line: v - edgeOf(i) < 0.2 };
  };
  /** The tone of its rock at a point `o` behind the crest and `within` the edge of it: ribs with the sun on them and gullies between, broken into smaller facets. */
  const ribs = (x, y, o, within) => {
    const v = rock.along(x, y, o), big = facet(v, o, 6.4, seed + 1), small = facet(v, o, 2.3, seed + 2), tiny = facet(v, o, 0.95, seed + 3);
    let tone = 2.05 + big.n * 1.9 + (small.n - 0.5) * 1.3 + (tiny.n > 0.86 ? 0.8 : tiny.n < 0.1 ? -0.8 : 0) + (o < 5 ? 0.5 : 0);
    if (big.line && big.n < 0.6) tone -= 1.1;
    if (within < 0.3 && o > 1) tone = tone > 3 ? 4.2 : 1.4; // (its edge, lit or dark)
    return tone;
  };
  const scrub = (x, y) => {
    const G = 3.6, a = Math.floor(x / G), c = Math.floor(y / G);
    if (hash(a, c, 31) > 0.24 + noise(a / 5, c / 4, seed + 32) * 0.62) return null;
    const cx = (a + 0.25 + hash(a, c, 33) * 0.5) * G, cy = (c + 0.25 + hash(a, c, 34) * 0.5) * G, r = 0.5 + hash(a, c, 32) * 0.75, dx = x - cx, dy = y - cy, ragged = r * (0.8 + hash(Math.floor(x * U), Math.floor(y * U), 35) * 0.4);
    if (dx * dx + dy * dy * 1.4 > ragged * ragged) return null;
    const g = b.at(cx, cy), o = rock.off(cx, cy);
    if (g.h < 0.8 || g.d < 4 || o < 3 || hash(a, c, 38) > (g.h - 1 + noise(a / 3, c / 3, seed + 33) * 9) / 14 || rock.bare(cx, cy, o, g.crest) > (hash(a, c, 37) < 0.3 ? 9 : -0.9) || built(cx, cy)) return null; // (a few grow in the clefts of it)
    const tone = 2 - ((dx + dy) / r) * 1.2;
    return hash(a, c, 36) < 0.13 ? -Math.max(1, tone + 1.6) : Math.max(0.01, tone);
  };

  for (let from = 0; from < down; from += TALL) {
    const im = new Uint8ClampedArray(W * H * 4), put = (n, c, a = 255) => { im[n * 4] = c[0]; im[n * 4 + 1] = c[1]; im[n * 4 + 2] = c[2]; im[n * 4 + 3] = a; };
    for (let j = 0; j < H; j++) {
      if (j % 6 === 0) await pace();
      const y = Y + from + (j + 0.5) / U;
      for (let i = 0; i < W; i++) {
        const x = X + (i + 0.5) / U, n = j * W + i;
        if (i % 22 === 0) { const g = b.at(x + 2, y); if (g.crest < 0.3 || g.d < -HIGHEST) { i += 21; continue; } }
        const g = b.at(x, y);
        if (g.d < 0) {
          // Low ground in its shadow, which is as long as the crest toward the sun is high.
          if (g.crest < 1.5 || g.d < -HIGHEST * CAST - 2) continue;
          for (let t = 1; t < HIGHEST * CAST; t += 0.7) { const q = b.at(x + SX * t, y + SY * t); if (q.d > 0 && q.h > t / CAST) { put(n, dark, 255 * dim); break; } }
          continue;
        }
        if (g.h < 1) continue;
        const o = rock.off(x, y), within = rock.bare(x, y, o, g.crest);
        if (within > 0 && !built(x, y)) {
          const brow = (0.9 + wave(rock.along(x, y, o) / 3, seed + 47) * 0.6) * Math.min(1, g.crest / 8);
          put(n, ink('lime', o < brow ? 5 : ribs(x, y, o, within)));
        }
        const tuft = scrub(x, y);
        if (tuft !== null) put(n, ink(tuft < 0 ? 'lime' : 'maquis', Math.abs(tuft)));
      }
    }
    // Its face, piece by piece, each hung between two points of the crest and their feet.
    for (let k = 0; k < edge.length - 1; k++) {
      const p = edge[k], q = edge[k + 1];
      if ((p.h < 3 && q.h < 3) || Math.max(p.y, q.y) < Y + from - FOOT || Math.min(p.y, q.y) > Y + from + TALL + FOOT) continue;
      const to = (x, y, e, f) => [(x - X) * U, (y - Y - from) * U, [f, e.s, e.h, e.nx * SX + e.ny * SY]], quad = [to(p.x, p.y, p, 0), to(q.x, q.y, q, 0), to(q.fx, q.fy, q, 1), to(p.fx, p.fy, p, 1)];
      for (const tri of [[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]]) fill(tri, W, H, (n, [f, s, tall, sun]) => put(n, ink('lime', sheer(f, s, tall, sun, seed))));
    }
    // Cut into pieces, each no bigger than what there is of it.
    const wide = PIECE * U;
    for (let i0 = 0; i0 < W; i0 += wide) {
      const w = Math.min(wide, W - i0);
      let j0 = H, j1 = 0;
      for (let j = 0; j < H; j++) for (let i = i0; i < i0 + w; i++) if (im[(j * W + i) * 4 + 3]) { j0 = Math.min(j0, j); j1 = j + 1; break; }
      if (j0 >= j1) continue;
      j0 = 11 * Math.floor(j0 / 11);
      const h = Math.min(H - j0, 2 * Math.ceil((j1 - j0) / 2)), part = new Uint8ClampedArray(w * h * 4);
      for (let j = 0; j < h; j++) part.set(im.subarray(((j0 + j) * W + i0) * 4, ((j0 + j) * W + i0 + w) * 4), j * w * 4);
      const cv = canvasOf(part, w, h), { cv: plain, g } = paperOf(w >> 1, h >> 1), x0 = X + i0 / U, y0 = Y + from + j0 / U;
      g.drawImage(cv, 0, 0, w >> 1, h >> 1);
      areas.push({ cv, plain, x0, y0, w, h, cx: x0 + w / U / 2, cy: y0 + h / U / 2, r: Math.hypot(w, h) / U / 2, edge: edgeAt });
      await pace();
    }
  }
  return areas;
}

/** The tone of its face, `f` of the way down from the crest and `s` along it, where it's `tall`: buttresses one before another, split by clefts from the top, with a broken ledge or two and fallen stone along the foot. */
function sheer(f, s, tall, sun, seed) {
  const up = tall * (1 - f), lean = s + up * 0.1;
  let tone = 2.3 + sun * 1.5 + wave(lean / 7.5, seed + 3) * 0.8 + wave(lean / 2.6, seed + 4) * 0.6 + wave(lean / 0.9, seed + 5) * 0.3;
  for (const [at, k] of [[0.34, 0], [0.7, 1]]) {
    const over = up - tall * at + wave(s / 9, seed + 7 + k) * 4 + wave(s / 2.4, seed + 11 + k), wide = 1.6 * wave(s / 6, seed + 13 + k) * ease((tall - 10) / 8);
    if (over > 0 && over < wide * 1.6) tone = 3.7 + sun * 0.9; else if (over <= 0 && over > -wide * 2.4) tone -= 1.2;
  }
  const c = Math.floor(lean / 3.1);
  if (lean / 3.1 - c < 0.13 && hash(c, seed, 25) < 0.6 && f < 0.25 + hash(c, seed, 26) * 0.7) tone -= 1.2;
  const low = up / Math.min(9, tall * 0.4 + 0.3);
  if (low < 1) { const lump = hash(Math.floor(s / 0.9), Math.floor(up / 2.2), seed + 27); if (lump > 0.4 + low * 0.7) tone += 1.2; else if (lump < 0.22) tone -= 0.6; }
  return f < 0.03 ? Math.max(tone, 4) : tone;
}
