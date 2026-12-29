// The Mediterranean's coasts, four kinds of land, each a look (`LOOKS` in land.js) for a mainland and its islands alike: white
// limestone under pines (`limestone`), the dry hills of the Aegean with their dry-stone walls (`aegean`), olive groves, vineyards
// and corn (`olives`), and a delta's reeds, creeks and pools (`marsh`). Painted with the land painter's own tools and those of
// the desert, the jungle and the granite. On trial: the owner has yet to pass them (lab/biomes.html), and no map has them.
//
// Each lays its ground by noise that comes round again every `P` units (`tile`), near the shore and far inland alike, so the patch
// laid over the back country meets the ground worked out behind the beach and all that's planted agrees with both.

import { ART_UNIT as U, hash } from './pixels.js';
import { Shape } from './packed.js';
import { DRAUGHT } from './config.js';
import { STRIP } from './coast.js';
import { onRelight } from './palette.js';
import { CAST, ISO, SX, SY, Sprite, band, bakeSolid, dither, lit, mix, mountainSite, onRock, shadowOf, smooth } from './land.js';
import { broken, heap, isleRock, outcropsOf, outline, ring, rubbleBytes } from './desert.js';
import { broad, brook, calm, sea } from './jungle.js';
import { blocks, graniteBytes, graniteShore, plantGranite, rockFills } from './granite.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrap = (v, n) => ((v % n) + n) % n;
const P = 768;               // units a side of the ground that repeats
const PIXELS = 384;          // ...and pixels of the patch of it laid over the back country
const SHORE = 0.086;         // how high a beach comes: above it lies its back, or the crest of a spit
const BACK = 19;             // units inland of a mainland's waterline to the back of its beach
/** Noise of `cells` squares to each repeat of the ground. */
const tile = (x, y, cells, seed, oct = 2) => ring((x * cells) / P, (y * cells) / P, cells, seed, oct);
/** How thickly a look is grown: the map's Foliage, 0 bare to 4 thick. */
const grownOf = (survey) => survey.recipe.grown ?? 2;
const seedOf = ({ recipe: r }) => r.dunes ?? r.paint.jungle;
/** How far inland a point lies: as far as you like, on an island, which has no strip of its own behind the beach. */
/**
 * How far behind the back of the beach a point lies, in units: 0 along it, where the sand gives way to the country, and below on all that's
 * only sand, a spit or a low neck of land too. Nothing of the country's shows, or grows, on the seaward side of it.
 */
function behindBeach(survey, x, y, h) {
  const own = survey.lie ? survey.lie.far.at(x, y) - BACK : (h - 0.102) / 0.005;
  return own + (tile(x, y, 110, 574) - 0.5) * 9;
}
/** How much of the country's own variety there is at a point `e` behind the beach (`behindBeach`), 0 to 1: its patches draw in to nothing as they near the sand. */
const variety = (e) => smooth(0, 16, e);
/** How far behind the beach a coast's ground is worked out, in units, before one patch of it is laid over all the rest: `STRIP`, or less where its recipe says so (`strip`, a port's). */
const stripOf = (survey) => survey.recipe.strip ?? STRIP;
/** How far a point `off` units inland is still the shore's: 1 there, and 0 in the back country of a port, which nobody looks at, so it's all plain ground with hardly anything on it. Anywhere else it's all 1. */
const ashore = (survey, off) => (survey.recipe.strip ? 1 - smooth(survey.recipe.strip * 0.45, survey.recipe.strip, off) : 1);
const PLAIN = -1.2;          // how much of its variety a port's back country has (`variety`): less than none, so that not a patch of anything shows there with nothing on it
/** How far a point lies from any bare rock, in units, where it's near: nothing takes root at the foot of it, so the ground there is plain too. */
const clearOfRock = (areas, x, y) => areas.reduce((d, a) => ((x - a.cx) ** 2 + (y - a.cy) ** 2 < Math.max(0, a.r + 20) ** 2 ? Math.min(d, -a.edge(x, y) + 3) : d), 99);
const inland = (survey, x, y) => (survey.lie ? survey.lie.far.at(x, y) : STRIP - 1);

let kits = new Map(), patches = new Map(), reeds = null;
onRelight(() => { kits = new Map(); patches = new Map(); reeds = null; });
/** What's kept under a name, made at first need. */
const once = (map, key, make) => { if (!map.has(key)) map.set(key, make()); return map.get(key); };

// ---------------------------------------------------------------- what stands up
/** A stone pine: a broad flat parasol of needles, a few pads run together, held high on a bare leaning trunk and its boughs. */
function bakePine(r, hc, seed) {
  const FLAT = 0.62, R = r * U, lift = hc * ISO * U, lean = (hash(seed, 9, 511) - 0.5) * 5, n = 4 + Math.floor(hash(seed, 0, 511) * 2);
  const pads = Array.from({ length: n }, (_, k) => {
    const a = ((k + hash(seed, k, 512) * 0.6) / n) * Math.PI * 2, d = 0.42 + hash(seed, k, 513) * 0.14;
    return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: 0.44 + hash(seed, k, 514) * 0.12 };
  });
  pads.push({ x: 0, y: 0, r: 0.5 });
  const inside = (x, y, m = 0) => pads.some((p) => Math.hypot(x - p.x, y - p.y) < p.r * (0.95 + 0.1 * hash(Math.round(x * 7), Math.round(y * 7), seed)) + m);
  const sp = new Sprite(2.3 * R + 10, 1.5 * R + lift + 10, 1.15 * R + 5, 0.75 * R + lift + 4), cx = sp.ox + lean, cy = sp.oy - lift;
  for (let s = 0; s <= lift; s++) for (let i = -1; i <= 1; i++) sp.set(sp.ox + lean * (s / lift) + i, sp.oy - s, 'tan', i < 0 ? 2 : i === 0 ? 1 : 0);
  for (const p of pads) for (let s = 0; s < 1; s += 0.04) sp.set(cx + p.x * R * s, cy + 7 * (1 - s) + p.y * R * FLAT * s, 'tan', 1);
  for (let y = -R * 1.1; y <= R * 1.1; y++) for (let x = -R * 1.1; x <= R * 1.1; x++) if (inside(x / R, y / R / FLAT)) for (const d of [1, 2, 3]) sp.set(cx + x, cy + y + d, 'pine', d > 2 ? 0 : 1); // the shade beneath it
  for (let y = -R * 1.1; y <= R * 1.1; y++) for (let x = -R * 1.1; x <= R * 1.1; x++) {
    const u = x / R, v = y / R / FLAT;
    if (!inside(u, v)) continue;
    // Each pad a little rounded, a dark seam where one meets the next.
    const near = pads.map((p) => (Math.hypot(u - p.x, v - p.y) / p.r)).sort((p, q) => p - q), p = pads.reduce((m, k) => (Math.hypot(u - k.x, v - k.y) / k.r < Math.hypot(u - m.x, v - m.y) / m.r ? k : m));
    const rise = ((u - p.x) * SX + (v - p.y) * SY) / p.r, c = hash(Math.round(x) >> 1, Math.round(y), seed);
    sp.set(cx + x, cy + y, 'pine', 3 + rise * 1.2 - (near[1] - near[0] < 0.1 && near[0] > 0.55 ? 0.9 : 0) + (c > 0.78 ? 0.8 : c < 0.2 ? -0.8 : 0));
  }
  sp.done();
  const off = [-SX * hc * CAST * U, -SY * hc * CAST * U], R2 = R * 1.1 + Math.hypot(...off) + 6;
  sp.shadow = shadowOf(2 * R2, 2 * R2, R2, R2, (i, j) => {
    if (inside((i - off[0] - lean) / R, (j - off[1]) / R / 0.85)) return true;
    const t = (i * off[0] + j * off[1]) / (off[0] ** 2 + off[1] ** 2);
    return t > 0 && t < 1 && Math.abs(i - t * (off[0] + lean)) + Math.abs(j - t * off[1]) < 1.4;
  });
  return sp;
}

/** A cypress: a dark flame, tall and narrow, `r` units across the middle of it. */
function bakeCypress(r, hc, seed) {
  const R = r * U, lift = hc * ISO * U + R, sp = new Sprite(2 * R + 6, lift + 6, R + 3, lift + 2);
  const wide = (f) => (f < 0.2 ? 0.62 + f * 1.9 : Math.sqrt(Math.max(0, 1 - ((f - 0.2) / 0.8) ** 1.7))); // (`f` of the way up)
  for (let s = 0; s <= 2; s++) for (let i = -1; i <= 0; i++) sp.set(sp.ox + i, sp.oy - s, 'plank', 1);
  for (let s = 2; s < lift; s++) {
    const w = R * wide((s - 2) / (lift - 2)) * (0.92 + hash(s >> 1, seed, 521) * 0.16);
    for (let i = -Math.round(w); i <= Math.round(w); i++) {
      const c = hash(i, (s + Math.abs(i) * 2) >> 2, seed + 522);
      sp.set(sp.ox + i, sp.oy - s, 'cypress', 1.9 - (i / (w + 1)) * 1.5 + (c > 0.7 ? 0.9 : c < 0.25 ? -0.9 : 0));
    }
  }
  sp.done();
  const off = [-SX * hc * CAST * U, -SY * hc * CAST * U], long = Math.hypot(...off), R2 = long + R + 4;
  sp.shadow = shadowOf(2 * R2, 2 * R2, R2, R2, (i, j) => {
    const t = (i * off[0] + j * off[1]) / long ** 2;
    return t >= 0 && t < 1 && Math.abs(i * off[1] - j * off[0]) / long < R * wide(t);
  });
  return sp;
}

/** A cushion of thorn or thyme `r` units across: a low tight dome, close on the ground, `bloom` its flowers if it has any. */
function bakeCushion(r, seed, ramp, bloom = null) {
  const R = r * U, sp = new Sprite(2 * R + 4, 2 * R + 4, R + 2, R * 1.2 + 2);
  const inside = (x, y) => Math.hypot(x, y * 1.35) < R * (0.86 + hash(Math.round(x), Math.round(y), seed) * 0.22);
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    if (!inside(x, y)) continue;
    const rise = (x * SX + y * 1.35 * SY) / R, c = hash(Math.round(x), Math.round(y), seed + 1);
    const flower = bloom && c > 0.52 && rise > -0.5;
    sp.set(sp.ox + x, sp.oy + y, flower ? bloom : ramp, flower ? 1 + rise + (c > 0.8 ? 0.6 : 0) : 1.9 + rise * 1.6 + (c > 0.75 ? 0.7 : c < 0.2 ? -0.8 : 0));
  }
  sp.done();
  sp.shadow = shadowOf(4 * R, 4 * R, 2 * R, 2 * R, (i, j) => Math.hypot(i - 0.35 * R, (j - 0.45 * R) * 1.3) < R * 0.95);
  return sp;
}

/** A stone of a dry-stone wall, squared a little, `r` units across. */
function bakeStone(r, seed) {
  const R = r * U, wide = 0.9 + hash(seed, 1, 531) * 0.5;
  return bakeSolid(2 * R * wide + 2, 2 * R, 0.9, (x, y) => Math.abs(x) < R * wide && Math.abs(y) < R * 0.72 && Math.abs(x) / wide + Math.abs(y) < R * 1.45,
    (sp, i, j, dx, dy) => sp.set(i, j, 'schist', 3.6 + ((dx * SX + dy * SY) / R) * 0.9 + (hash(seed, 2, 531) - 0.5) * 1.2),
    (sp, i, j) => sp.set(i, j, 'schist', 1.4));
}

/** A clump of reeds: thin stalks standing up together, their brown heads nodding over. */
function bakeReeds(r, seed) {
  const R = r * U, tall = 3.4 * ISO * U + 5, sp = new Sprite(2 * R + 8, R + tall + 8, R + 4, tall + R * 0.4 + 5), stalks = [];
  for (let k = 0, n = Math.round(16 * r); k < n; k++) {
    const a = hash(seed, k, 541) * Math.PI * 2, d = Math.sqrt(hash(seed, k, 542)) * R;
    stalks.push({ x: Math.cos(a) * d, y: Math.sin(a) * d * 0.45, h: tall * (0.7 + hash(seed, k, 543) * 0.4), lean: (hash(seed, k, 544) - 0.4) * 3, k });
  }
  stalks.sort((p, q) => p.y - q.y);
  for (const { x, y, h, lean, k } of stalks) {
    const own = (hash(seed, k, 545) - 0.5) * 1.4 - (x / R) * 0.7;
    for (let s = 0; s <= h; s++) {
      const f = s / h;
      sp.set(sp.ox + x + lean * f * f, sp.oy + y - s, 'reed', 0.6 + f * 2.6 + own);
      if (s > h * 0.3 && s < h * 0.75 && (s + k) % 4 === 0) sp.set(sp.ox + x + lean * f * f + (k % 2 ? 1 : -1), sp.oy + y - s - 1, 'reed', 2.6 + own);
    }
    if (k % 3 === 0) for (let s = 0; s < 3; s++) sp.set(sp.ox + x + lean + (s ? 0 : 1), sp.oy + y - h + s - 1, 'plume', 2 - s * 0.6);
  }
  sp.done();
  sp.shadow = shadowOf(3 * R + 12, 2 * R + 14, R + 3, R + 4, (i, j) => stalks.some((s) => { const u = i - s.x, v = j - s.y; return u >= 0 && u < 5.5 && Math.abs(v - u * 1.3) < 0.8; }));
  return sp;
}

const some = (n, make) => Array.from({ length: n }, (_, k) => make(k));
const oaks = () => some(4, (k) => broad({ r: 2.7 + k * 0.3, hc: 5.5, seed: k * 13 + 61, ramp: 'maquis', trunk: true }));
const shrubs = () => some(6, (k) => broad({ r: 0.95 + k * 0.17, hc: 1.2, seed: k * 7 + 31, ramp: k % 3 === 2 ? 'pine' : 'maquis', trunk: false }));
const cypresses = () => some(5, (k) => bakeCypress(1 + (k % 3) * 0.12, 12 + (k % 5) * 1.3, k * 9 + 17));
const tamarisks = () => some(4, (k) => broad({ r: 1.9 + k * 0.25, hc: 3, seed: k * 11 + 23, ramp: 'thorn', trunk: true, bloom: k % 2 ? 'thyme' : null }));

/** All that stands on each, painted at first need. */
const kitOf = (name, make) => () => once(kits, name, () => {
  const k = make();
  return { ...k, sheets: Object.values(k).flat() };
});

// ---------------------------------------------------------------- the country cut up into plots
const CELL = 48, N = P / CELL;  // units a side of a plot, near enough, and how many to each repeat of the ground
/** A corner of the plots, by its place in the ground's own repeat. */
const nodes = Array.from({ length: N * N }, (_, k) => { const i = k % N, j = (k - i) / N; return [(i + (hash(i, j, 561) - 0.5) * 0.62) * CELL, (j + (hash(i, j, 562) - 0.5) * 0.62) * CELL]; });
const node = (i, j) => { const a = wrap(i, N), b = wrap(j, N), [x, y] = nodes[b * N + a]; return [x + (i - a) * CELL, y + (j - b) * CELL]; };
/** Which plot a square belongs to, as some run into the next: its number. */
const joins = (i, j) => hash(wrap(i, N), wrap(j, N), 563) < 0.3 && hash(wrap(i + 1, N), wrap(j, N), 563) >= 0.3;
const owner = (i, j) => wrap(j, N) * N + wrap(joins(i, j) ? i + 1 : i, N);
/** One square of the plots: its corners, the way in from each side of it, which of its sides are only seams with the rest of its plot (`seams`), and its plot's number. */
function plot(i, j) {
  const at = [node(i, j), node(i + 1, j), node(i + 1, j + 1), node(i, j + 1)], key = owner(i, j);
  const sides = at.map(([x, y], k) => { const [u, v] = at[(k + 1) % 4], d = Math.hypot(u - x, v - y); return { x, y, nx: -(v - y) / d, ny: (u - x) / d }; });
  return { i, j, at, sides, key, seams: [false, owner(i + 1, j) === key, false, owner(i - 1, j) === key] };
}
const kept = new Map();
const plotOf = (i, j) => once(kept, `${i},${j}`, () => plot(i, j));
const NEAR = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
/** The square a point lies in, and how far it is from its plot's edge (`d`, units). */
function plotAt(x, y) {
  const X = wrap(x, P), Y = wrap(y, P), i = Math.floor(X / CELL), j = Math.floor(Y / CELL);
  let best = null;
  for (const [a, b] of NEAR) {
    const p = plotOf(i + a, j + b);
    let all = 1e9, d = 1e9;
    p.sides.forEach((s, k) => { const v = (X - s.x) * s.nx + (Y - s.y) * s.ny; all = Math.min(all, v); if (!p.seams[k]) d = Math.min(d, v); });
    if (!best || all > best.all) best = { all, d: Math.max(0, d), p, i: p.i + Math.round((x - X) / CELL), j: p.j + Math.round((y - Y) / CELL) };
    if (all >= 0) break;
  }
  return best;
}
/** Every square of the plots in a box. */
function eachPlot(B, fn) {
  for (let j = Math.floor(B.minY / CELL) - 1; j <= B.maxY / CELL; j++) for (let i = Math.floor(B.minX / CELL) - 1; i <= B.maxX / CELL; i++) fn(plotOf(i, j));
}
/** Whether a square of the plots is all fit to be worked: clear of the beach, of streams and of bare rock. */
function fit(survey, i, j) {
  return once((survey.plots ??= new Map()), `${i},${j}`, () => {
    const { at } = plotOf(i, j), ch = survey.chart, R = (survey.recipe.outcrops ?? []);
    for (let b = 0; b <= 6; b++) for (let a = 0; a <= 6; a++) {
      const [x, y] = within(at, a / 6, b / 6);
      if (ch.at(x, y) < SHORE + 0.012) return false;
      if (survey.lie) {
        const off = survey.lie.far.at(x, y);
        if (off < 22) return false;
        if (off < STRIP && (survey.lie.gully(x, y) > -1.2 || survey.rocky(x, y) > -0.25)) return false;
      } else if (ch.at(x, y) > 0.5 || (R.length && survey.rocky(x, y) > -0.25)) return false;
    }
    return true;
  });
}
/** A point `u`, `v` of the way over a four-cornered piece of ground. */
const within = ([a, b, c, d], u, v) => [0, 1].map((k) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v);

/** A four-cornered piece of ground, `inset` units in from its edges but for its `seams`, filled with a patch `size` pixels a side: an area of the land's, though no rock. */
function quad(at, inset, fill, size, seams = []) {
  const x0 = Math.floor(Math.min(...at.map((p) => p[0]))), y0 = Math.floor(Math.min(...at.map((p) => p[1])));
  const w = Math.ceil((Math.max(...at.map((p) => p[0])) - x0) * U), h = Math.ceil((Math.max(...at.map((p) => p[1])) - y0) * U);
  let shape = null;
  const path = () => {
    if (shape) return shape.path();
    shape = new Shape();
    for (let j = 0; j < h; j++) {
      let lo = 0, hi = w;
      const y = y0 + (j + 0.5) / U;
      at.forEach((p, k) => {
        const q = at[(k + 1) % 4], d = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / d, ny = (q[0] - p[0]) / d;
        const c = (y - p[1]) * ny - p[0] * nx - (seams[k] ? -0.1 : inset); // (inside where nx x + c > 0)
        if (Math.abs(nx) < 1e-6) { if (c < 0) hi = -1; } else if (nx > 0) lo = Math.max(lo, (-c / nx - x0) * U); else hi = Math.min(hi, (-c / nx - x0) * U);
      });
      const a = Math.round(lo), b = Math.round(hi);
      if (b > a) shape.rect(a, j, b - a, 1);
    }
    return shape.done().path();
  };
  return { x0, y0, w, h, r: -1e9, cx: 0, cy: 0, edge: () => -1, phase: [wrap(x0 * U, size), wrap(y0 * U, size)], soft: null, path, held: () => shape?.bytes ?? 0, fill };
}
/** Whether a box of the chart may show a piece of ground. */
const shows = (B, at) => at.some(([x, y]) => x > B.minX - CELL && x < B.maxX + CELL && y > B.minY - CELL && y < B.maxY + CELL);

// ---------------------------------------------------------------- the ground, near and far
/** The patch of its ground laid over the back country, painted of the colours `at(x, y)`, `n` pixels a side, and kept by `name`. */
const countryOf = (name, at, n = PIXELS) => once(patches, name, () => {
  const sp = new Sprite(n, n, 0, 0), a = P / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = at((i + 0.5) * a, (j + 0.5) * a);
    sp.words[j * n + i] = ((255 << 24) | (Math.round(c[2]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[0])) >>> 0;
  }
  const { cv, words } = sp.done(), pick = (i, j) => words[wrap(j, n) * n + wrap(i, n)];
  /** Its colour at a point, smoothed between its pixels as it is where it's laid whole. */
  const colour = (x, y) => {
    const u = x / a - 0.5, v = y / a - 0.5, i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j, four = [pick(i, j), pick(i + 1, j), pick(i, j + 1), pick(i + 1, j + 1)];
    return [0, 8, 16].map((s) => { const [e, f, g, h] = four.map((c) => (c >> s) & 255); return (e * (1 - p) + f * p) * (1 - q) + (g * (1 - p) + h * p) * q; });
  };
  return { cv, at: colour, coarse: a };
});

/** Whether a box of a mainland lies all behind the strip that's worked out. */
function behind(survey, x0, y0, x1, y1) {
  if (!survey.lie) return false;
  for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) if (survey.lie.far.at(x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * j) / 8) < stripOf(survey) + 14) return false;
  return true;
}

/** The beach at a point `h` high, of the colours `ramp`: wet at the water's edge. */
const beach = (ch, x, y, h, ramp = 'sand') => band(ramp, h < 0.035 ? 2.4 : 3.8 + lit(ch, x, y) * 4 + (tile(x, y, 55, 571) - 0.5) * 0.9);

/** A dry stream bed, its stones washed pale, where one comes down to the shore; or null. */
function wash(survey, x, y, off, ramp) {
  if (!survey.lie || off >= STRIP) return null;
  const g = survey.lie.gully(x, y);
  return g > 0.15 ? band(ramp, 3 + (tile(x, y, 200, 572) - 0.5) * 2.4) : g > -0.15 ? band(ramp, 1.7) : null;
}

/**
 * A look, of what differs between them: `ground(x, y, g, wild, v)` the colour of its ground, which comes round again, `g` how thickly it's grown, `wild` whether it's left unworked
 * where the look is `worked(survey, x, y)` in plots, and `v` how much of its variety shows (`variety`);
 * `edge` the ramp of its beach; `bed(survey, x, y, off)` any stream; and the rest as `LOOKS` has them.
 */
function look(name, { ground, edge = 'sand', bed = () => null, worked = null, ...rest }) {
  /** Its back country's patch: with all its variety, or a port's, plain. */
  const country = (survey) => { const g = grownOf(survey), v = survey.recipe.strip ? PLAIN : 1; return countryOf(`${name} ${g} ${v}`, (x, y) => ground(x, y, g, false, v), v > 0 ? PIXELS : PIXELS / 2); };
  return {
    ...rest,
    land({ survey, ch, areas }, x, y, h) {
      const off = inland(survey, x, y), b = bed(survey, x, y, off);
      if (b) return b;
      const e = behindBeach(survey, x, y, h);
      if (e < -1.5) return beach(ch, x, y, h, edge);
      const strip = stripOf(survey), own = ashore(survey, off);
      if (survey.recipe.strip && off > strip) return country(survey).at(x, y); // (all alike, back there: no need to work it out again)
      const wild = !!worked && !(survey.lie && off > STRIP + 14) && !worked(survey, x, y);
      let c = ground(x, y, grownOf(survey), wild, own ? own * variety(Math.min(e, clearOfRock(areas, x, y))) + (1 - own) * PLAIN : PLAIN);
      // The lie of the land tells a little, and less the further inland.
      const l = clamp(lit(ch, x, y) * 9, -1, 1) * (survey.lie ? 1 - smooth(strip - 50, strip, off) : 1) * 11;
      if (l) c = c.map((v) => v + l);
      return e > 1.5 ? c : mix(beach(ch, x, y, h, edge), c, smooth(-1.5, 1.5, e));
    },
    back: ({ survey }, ...box) => (behind(survey, ...box) ? country(survey) : null),
    shared: () => [...patches.values()].flatMap((p) => [p.cv, p.plain]).reduce((s, cv) => s + (cv ? cv.width * cv.height * 4 : 0), 0) + rubbleBytes() + graniteBytes(), // (a crop's patch is smaller than the country's)
  };
}

const B4 = (B, x, y) => x > B.minX && x < B.maxX && y > B.minY && y < B.maxY;
/** Whether anything may take root at a point: `least` units behind the beach, clear of streams, and of rock by `by` units. */
function rooted({ survey, ch, areas, hidden }, x, y, by = 1.5, least = 1) {
  return !hidden?.(x, y) && B4(survey.bounds, x, y) && behindBeach(survey, x, y, ch.at(x, y)) > least && !(survey.lie && survey.lie.far.at(x, y) < STRIP && survey.lie.gully(x, y) > -0.3) && !onRock(areas, x, y, by, 4);
}

/** What grows on the sand itself, along the crest of a spit and the back of a beach: `list` of low plants, thinly, more of them the thicker the land's grown. */
function strand(site, put, list, share = 0.05) {
  const { survey, ch } = site, g = grownOf(survey);
  if (g) survey.scatter(3.7, seedOf(survey) + 61, (x, y, f, n) => {
    if (f > share * g || !B4(survey.bounds, x, y)) return;
    const h = ch.at(x, y);
    if (h > 0.074 && behindBeach(survey, x, y, h) < 1 && tile(x, y, 40, 575) > 0.45 && !(survey.lie && survey.lie.gully(x, y) > -0.3) && !onRock(site.areas, x, y, 1, 4)) put(x, y, list[n % list.length]);
  });
}
const SHELL = [['white', 4, 0, 0]], BENT = [['garrigue', 3, 0, 0], ['garrigue', 4, 1, -1], ['garrigue', 1, 0, 1], ['garrigue', 2, -1, -1]];
/** The small things on bare sand: shells below, and tufts of bent grass where it's above the reach of the waves; `r` a throw of the dice. */
const strewn = (survey, h, r) => (r > 0.975 ? SHELL : h > 0.07 && grownOf(survey) && r > 0.86 ? BENT : null);
/** Whether a point is only sand. */
const sandy = (survey, x, y, h) => h < 0.06 || behindBeach(survey, x, y, h) < 0;

// ---------------------------------------------------------------- white limestone and pines
/** How it's grown: how damp the ground where the pines stand in groves, the share of places filled in one and out of it, and of the scrub between. */
const PINES = [{ grove: 9, full: 0, lone: 0, bush: 0 }, { grove: 0.6, full: 0.42, lone: 0.03, bush: 0.14 }, { grove: 0.53, full: 0.55, lone: 0.05, bush: 0.24 }, { grove: 0.46, full: 0.7, lone: 0.08, bush: 0.32 }, { grove: 0.36, full: 0.86, lone: 0.16, bush: 0.4 }];
const shade = (x, y) => tile(x, y, 22, 581, 3);
const bald = (x, y) => tile(x, y, 34, 582, 3);
const limeKit = kitOf('limestone', () => ({ pines: some(8, (k) => bakePine(3 + (k % 4) * 0.45, 9.5 + (k % 3) * 1.3, k * 13 + 7)), oaks: oaks(), bushes: shrubs(), stony: blocks('lime').dry.filter((_, k) => k % 6 < 2), awash: blocks('lime').awash, skerries: blocks('lime').skerries }));

/** Its heights, a stretch of bare white rock, if it's an island high enough, and every ledge of it at the shore. */
function limeAreas(survey, ch, B) {
  const ledges = graniteShore(survey, ch, B, 'lime'), site = survey.lie ? null : mountainSite(ch, survey.bounds);
  if (!site) return ledges;
  const M = site.R * 1.25 + 4, x0 = 2 * Math.floor((site.x - M) / 2), y0 = 2 * Math.floor((site.y - M) / 2), w = 2 * Math.ceil(M * U), step = (by) => (x, y) => site.edge(x, y) - by;
  // Up in two or three steps, as its ledges at the shore are.
  let held = 0;
  const shape = (by) => { let kept = null; return () => { if (!kept) held += (kept = outline(step(by), step(by), x0, y0, w, w, 4.5)).bytes; return kept.path(); }; };
  const layers = [0, 7, 15].flatMap((by, k) => { const path = shape(by); return [...some(k ? 4 : 0, (f) => ({ path, fill: () => rockFills('lime').face, by: [1, 4 - f] })), { path, fill: () => rockFills('lime').dry, by: [0, k ? -1 : 0] }]; });
  return [{ x0, y0, w, h: w, hill: true, edge: site.edge, cx: site.x, cy: site.y, r: M, phase: [wrap(x0 * U, 384), wrap(y0 * U, 384)], soft: ['lime', 3], path: layers[0].path, layers, held: () => held }, ...ledges];
}



const STONES = [['lime', 5, 0, 0], ['lime', 1, 1, 1]], CHIP = [['lime', 4, 0, 0]];
export const limestone = look('limestone', {
  sprites: limeKit, areas: (...a) => limeAreas(...a),
  bed: (s, x, y, off) => wash(s, x, y, off, 'lime'),
  ground(x, y, g, wild, v) {
    const m = shade(x, y) - (1 - v) * 0.2, n = tile(x, y, 85, 583) - 0.5, k = PINES[g].grove, b = bald(x, y) - (1 - v) * 0.2;
    const open = mix(band('garrigue', 2.8 + (m + (v < 0 ? v * -0.2 : 0) - 0.5) * 3 + n * 1.3), band('lime', 3.7 + n * 1.4), smooth(0.5, 0.57, b + n * 0.08) * 0.9);
    return mix(open, band('maquis', 2.1 + n * 1.6), smooth(k - 0.03, k + 0.04, m + n * 0.05) * 0.6);
  },
  plant(site, put) {
    const { survey, ch, sprites: { pines, oaks, bushes, stony } } = site, seed = seedOf(survey), how = PINES[grownOf(survey)];
    plantGranite(site, put, 'lime');
    strand(site, put, [...bushes, ...(how.full ? [pines[0], pines[4]] : [])]);
    // (In a port's back country no groves, nor rock showing through, and only one in eight of the lone pines and bushes: every one of them costs time to plant, and to paint.)
    const of = (x, y) => ashore(survey, inland(survey, x, y)), few = (k) => 0.12 + 0.88 * k;
    survey.scatter(5, seed + 21, (x, y, f, n) => {
      if (f >= how.full) return;
      const k = of(x, y), grove = shade(x, y) - (1 - k) * 0.44 > how.grove;
      if (f < (grove ? how.full : how.lone * few(k)) && rooted(site, x, y, 2)) put(x, y, n % 7 === 3 ? oaks[n % oaks.length] : pines[n % pines.length]);
    });
    // Blocks of the rock lying where it comes through the ground.
    survey.scatter(2.6, seed + 51, (x, y, f, n) => { if (f < 0.34 && bald(x, y) - (1 - of(x, y)) * 0.44 > 0.535 && shade(x, y) < how.grove && rooted(site, x, y, 1, 6)) put(x, y, stony[n % stony.length]); });
    survey.scatter(3.3, seed + 31, (x, y, f, n) => { if (f < how.bush && f < how.bush * few(of(x, y)) * (bald(x, y) > 0.54 ? 0.3 : 1) && rooted(site, x, y, 0.5)) put(x, y, bushes[n % bushes.length]); });
    // Pines lean out from the cracks of the rock itself.
    if (how.full) survey.scatter(6.5, seed + 41, (x, y, f, n) => { if (f < 0.1 + how.full * 0.3 && B4(survey.bounds, x, y) && ch.at(x, y) > 0.1 && site.areas.some((a) => a.layers && Math.hypot(x - a.cx, y - a.cy) < a.r && a.edge(x, y) > 3)) put(x, y, pines[n % pines.length]); });
  },
  tuft({ survey, areas }, x, y, h, r) {
    if (h < 0.03 || onRock(areas, x, y, 0.8, 4)) return null;
    if (sandy(survey, x, y, h)) return h < 0.07 && r > 0.92 && r < 0.97 ? CHIP : strewn(survey, h, r);
    return bald(x, y) > 0.54 ? (r > 0.93 ? STONES : r > 0.8 ? [['lime', 2, 0, 0], ['lime', 2, 1, 0], ['lime', 1, 2, 1]] : null) : r > 0.96 ? STONES : null;
  },
});

// ---------------------------------------------------------------- the dry Aegean
const swell = (x, y) => tile(x, y, 15, 591, 3);
const thorny = (x, y) => tile(x, y, 26, 592, 3);
const SCRUB = [0, 0.12, 0.26, 0.4, 0.58];
const rockKit = (ramp, bed) => { const k = broken(ramp, bed); return { blocks: k.blocks, awash: k.awash, skerries: k.skerries }; };
/** What runs along a side of a plot, 0 to 1, and whether it's cut up into terraces. */
const along = (p, k, seed) => hash(wrap(p.i, N), wrap(p.j, N), seed + k);
const terraced = (p) => hash(p.key, 1, 593) < 0.3;

export const aegean = look('aegean', {
  sprites: kitOf('aegean', () => ({ cushions: some(8, (k) => bakeCushion(0.6 + (k % 4) * 0.19, k * 7 + 41, 'thorn', k % 4 === 1 ? 'thyme' : null)), oaks: oaks(), cypresses: cypresses(), tamarisks: tamarisks(), stones: some(8, (k) => bakeStone(0.5 + (k % 4) * 0.07, k * 5 + 3)), ...rockKit('schist', 'lime') })),
  areas: (survey, ch, B) => (survey.lie ? outcropsOf : isleRock)(survey, ch, B, 'schist'),
  bed: (s, x, y, off) => wash(s, x, y, off, 'silt'),
  worked: (survey, x, y) => { const { i, j } = plotAt(x, y); return fit(survey, i, j); },
  ground(x, y, g, wild, v) {
    const e = 5, n = tile(x, y, 90, 594) - 0.5, slope = (swell(x + SX * e, y + SY * e) - swell(x - SX * e, y - SY * e)) * 9, m = thorny(x, y);
    let t = 2.9 + clamp(slope, -1.1, 1.2) * 0.45 + n * 0.8;
    // A terrace is dark under the wall above it and pale out toward its own.
    const { p, d } = plotAt(x, y);
    if (!wild && terraced(p) && d > 1) { const f = across(p, x, y) * 4; t += (f - Math.floor(f) - 0.5) * 1.1; }
    return mix(band('straw', t), band('thorn', 2.3 + slope * 0.4 + n), smooth(0.5, 0.66, m + n * 0.06 - (1 - v) * 0.25) * (0.12 + g * 0.09));
  },
  plant(site, put) {
    const { survey, sprites: { cushions, oaks, cypresses, tamarisks, stones, blocks: stony } } = site, seed = seedOf(survey), g = grownOf(survey), B = survey.bounds;
    heap(site, seed, put);
    strand(site, put, cushions, 0.06);
    survey.scatter(3.6, seed + 21, (x, y, f, n) => { if (f < SCRUB[g] * (thorny(x, y) > 0.54 ? 1.5 : 0.5) && rooted(site, x, y, 0.6)) put(x, y, cushions[n % cushions.length]); });
    survey.scatter(2.4, seed + 51, (x, y, f, n) => { const m = tile(x, y, 30, 599, 3); if (f < (m - 0.61) * 3 && rooted(site, x, y, 1)) put(x, y, n % 3 ? stones[n % stones.length] : stony[n % 2 ? 0 : 6]); });
    if (g) survey.scatter(24, seed + 31, (x, y, f, n) => { if (f < 0.1 + g * 0.09 && rooted(site, x, y, 3, 8)) put(x, y, (n % 4 ? oaks : cypresses)[n % 4]); });
    if (g) survey.scatter(9, seed + 41, (x, y, f, n) => { if (f < 0.1 * g && behindBeach(survey, x, y, site.ch.at(x, y)) < 9 && rooted(site, x, y, 2)) put(x, y, tamarisks[n % tamarisks.length]); });
    // The walls, stone by stone, with here and there a gap where one has tumbled.
    const wall = (a, b, salt) => {
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / long, ny = (b[0] - a[0]) / long;
      for (let s = 0, k = 0; s < long; s += 0.74, k++) {
        const f = s / long, bow = Math.sin(f * Math.PI) * (hash(salt, 1, 595) - 0.5) * 5 + (hash(k, salt, 596) - 0.5) * 0.3;
        if (hash(Math.floor(k / 7), salt, 597) < 0.12) continue;
        const x = a[0] + (b[0] - a[0]) * f + nx * bow, y = a[1] + (b[1] - a[1]) * f + ny * bow;
        if (rooted(site, x, y, 0.8, 5)) put(x, y, stones[(k * 3 + salt) % stones.length]);
      }
    };
    eachPlot(B, (p) => {
      if (!shows(B, p.at)) return;
      const salt = p.key * 7 + wrap(p.i, N);
      if (along(p, 0, 598) < 0.42) wall(p.at[0], p.at[1], salt);
      if (!p.seams[3] && along(p, 1, 598) < 0.42) wall(p.at[0], p.at[3], salt + 1);
      if (terraced(p) && fit(survey, p.i, p.j)) for (const v of [0.25, 0.5, 0.75]) wall(within(p.at, 0.02, v), within(p.at, 0.98, v), salt + 2);
    });
  },
  tuft({ survey, areas }, x, y, h, r) {
    if (h < 0.03 || onRock(areas, x, y, 0.8, 4)) return null;
    if (sandy(survey, x, y, h)) return h < 0.07 && r > 0.9 && r < 0.97 ? [['schist', 4, 0, 0]] : strewn(survey, h, r);
    return r > 0.975 ? [['schist', 4, 0, 0], ['schist', 1, 1, 1]] : r > 0.93 ? [['thorn', 1, 0, 0], ['thorn', 3, 0, -1]] : r > 0.8 ? [['straw', 5, 0, 0], ['straw', 5, 1, -1], ['straw', 1, 0, 1]] : null;
  },
});
/** How far down a plot a point lies, from its upper side to its lower, 0 to 1. */
function across(p, x, y) {
  const X = wrap(x, P), Y = wrap(y, P), [t, , b] = p.sides, u = (X - t.x) * t.nx + (Y - t.y) * t.ny, v = (X - b.x) * b.nx + (Y - b.y) * b.ny;
  return clamp(u / (u + v || 1), 0, 0.999);
}

// ---------------------------------------------------------------- olives, vines and corn
const ROWS = 192;            // pixels of art a side of the patch each crop's rows are cut from
/** The ways rows may run, as so many of them across and down the patch, that they may meet themselves over its edges. */
const WAYS = [[8, 0], [8, 2], [7, 4], [4, 7], [2, 8], [0, 8], [-2, 8], [-4, 7], [-7, 4], [-8, 2]];
/** What's grown, as shares of the plots, by the map's Foliage: the rest is pasture. */
const CROPS = [{ corn: 0.34, tilled: 0.3 }, { olive: 0.16, vine: 0.12, corn: 0.24, tilled: 0.18 }, { olive: 0.32, vine: 0.24, corn: 0.17, tilled: 0.1 }, { olive: 0.42, vine: 0.28, corn: 0.12, tilled: 0.06 }, { olive: 0.55, vine: 0.32, corn: 0.06, tilled: 0.03 }];
function cropOf(p, g) {
  let f = hash(p.key, 2, 601);
  for (const [k, share] of Object.entries(CROPS[g])) { if (f < share) return k; f -= share; }
  return 'pasture';
}
/** Whether a square of the plots is worked at all: never on an island, where the olives have run wild. */
const tilled = (survey, i, j) => !!survey.lie && fit(survey, i, j);
/** Where the olives stand thickest on an island: in thickets, with open ground between. */
const thicket = (x, y) => tile(x, y, 30, 609, 3);
/** The way a plot's rows run, `WAYS`' number: with one of its own sides. */
function wayOf(p) {
  return once(kept, `way ${p.key}`, () => {
    const i = p.key % N, j = (p.key - i) / N, [a, b, , d] = plotOf(i, j).at, to = hash(p.key, 3, 602) < 0.5 ? b : d, x = to[0] - a[0], y = to[1] - a[1], long = Math.hypot(x, y);
    let best = 0, least = 9;
    WAYS.forEach(([u, v], k) => { const off = Math.abs(u * x + v * y) / (Math.hypot(u, v) * long); if (off < least) { least = off; best = k; } }); // (its rows lie square to what's counted across)
    return best;
  });
}
/** The patch of a crop's rows running one of the `WAYS`, and a plainer one for further out. */
const cropPatch = (crop, way) => once(patches, `${crop} ${way}`, () => {
  const fine = crop === 'vine' ? 1 : crop === 'corn' ? 2 : 3, a = WAYS[way][0] * fine, b = WAYS[way][1] * fine, across = Math.hypot(a, b), sunny = a * SX + b * SY > 0 ? 1 : -1;
  const paint = (n, k) => {
    const sp = new Sprite(n, n, 0, 0);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * k, y = (j + 0.5) * k, f = (a * x + b * y) / ROWS, d = ((f - Math.round(f)) * ROWS * sunny) / across; // (pixels from the middle of a row, toward the sun)
      const m = ring((x * 30) / ROWS, (y * 30) / ROWS, 30, 603, 1), c = k > 1 ? 0.5 : hash(i, j, 604);
      if (crop === 'vine') {
        const w = 4.2 + (m - 0.5) * 6;
        if (Math.abs(d) < w) sp.set(i, j, 'vine', 2 + (d / w) * 1.3 + (c - 0.5) * 1.7);
        else sp.set(i, j, 'earth', d < 0 && d > -w - 4 ? 0.8 : 2.9 + (m - 0.5) * 1.2 + (c > 0.94 ? 1 : c < 0.05 ? -1 : 0));
      } else if (crop === 'corn') sp.set(i, j, 'wheat', 2.5 + d * 0.22 + (m - 0.5) * 1.6 + (c > 0.84 ? 1 : c < 0.14 ? -1 : 0));
      else sp.set(i, j, 'earth', 2.1 + (d > 0 ? 0.9 : -0.6) + (m - 0.5) * 1.2 + (c > 0.95 ? 1 : 0));
    }
    return sp.done().cv;
  };
  return { cv: paint(ROWS, 1), plain: paint(ROWS / 2, 2) };
});

const GROVE = 7.4;           // units between olives in a grove
export const olives = look('olives', {
  thick(survey, ch, x, y) { const { p, i, j } = plotAt(x, y), crop = tilled(survey, i, j) ? cropOf(p, grownOf(survey)) : null; return crop === 'vine' || crop === 'corn'; }, // (where no beast is let in)
  sprites: kitOf('olives', () => ({ olives: some(8, (k) => broad({ r: 2 + (k % 4) * 0.2, hc: 3.6, seed: k * 13 + 101, ramp: 'olive', trunk: true })), saplings: some(8, (k) => broad({ r: 0.95 + (k % 4) * 0.22, hc: 1.7, seed: k * 11 + 151, ramp: 'olive', trunk: true })), pines: some(4, (k) => bakePine(3 + k * 0.45, 10, k * 13 + 7)), oaks: oaks(), bushes: shrubs(), cypresses: cypresses(), ...rockKit('tufa', 'limeBed') })),
  areas(survey, ch, B) {
    const g = grownOf(survey), fields = [];
    eachPlot(B, (p) => {
      const crop = cropOf(p, g);
      if (crop === 'olive' || crop === 'pasture' || !shows(B, p.at) || !tilled(survey, p.i, p.j)) return;
      const way = wayOf(p);
      fields.push(quad(p.at, 1.5, () => cropPatch(crop, way), ROWS, p.seams));
    });
    return [...fields, ...(survey.lie ? outcropsOf : isleRock)(survey, ch, B, 'tufa')];
  },
  bed: (s, x, y, off) => (s.lie && off < STRIP ? brook(s, x, y, off) : null),
  sea: (site, ...a) => (site.survey.lie ? sea(site, ...a) : a[3]),
  calm: (site, x, y) => !!site.survey.lie && calm(site, x, y),
  worked: (survey, x, y) => { const { i, j } = plotAt(x, y); return tilled(survey, i, j); },
  ground(x, y, g, wild, v) {
    const n = tile(x, y, 85, 606) - 0.5, m = tile(x, y, 24, 607, 3) - 0.5, soil = () => mix(band('earth', 3.4 + n * 1.4), grass, 0.25 + smooth(-0.1, 0.1, m) * 0.3), grass = band('meadow', 2.3 + m * 1.7 * v + n * 1.1);
    if (wild) return grass;
    const { p, d } = plotAt(x, y), crop = cropOf(p, g);
    if (d < 1.5) return band(along(p, 0, 608) < 0.4 ? 'tufa' : 'meadow', along(p, 0, 608) < 0.4 ? 3.6 : 1.5); // a lane, or a grassy bank
    if (crop === 'vine') return mix(band('earth', 2.6), band('vine', 2), 0.5);
    if (crop === 'corn') return band('wheat', 2.5 + n);
    if (crop === 'tilled') return band('earth', 2.3 + n);
    return crop === 'olive' ? soil() : grass;
  },
  plant(site, put) {
    const { survey, sprites: { olives, saplings, pines, oaks, bushes, cypresses } } = site, seed = seedOf(survey), g = grownOf(survey), B = survey.bounds;
    heap(site, seed, put);
    eachPlot(B, (p) => {
      if (!shows(B, p.at)) return;
      if (!tilled(survey, p.i, p.j)) return;
      if (cropOf(p, g) === 'olive') {
        // In rows both ways, by a lattice the whole of a plot shares.
        const [a, b] = WAYS[wayOf(p)], l = Math.hypot(a, b), c = a / l, s = b / l, U1 = p.at.map(([x, y]) => (x * c + y * s) / GROVE), V1 = p.at.map(([x, y]) => (y * c - x * s) / GROVE);
        for (let v = Math.floor(Math.min(...V1)); v <= Math.max(...V1); v++) for (let u = Math.floor(Math.min(...U1)); u <= Math.max(...U1); u++) {
          const x = (u * c - v * s) * GROVE + (hash(u, v, 611) - 0.5) * 1.3, y = (u * s + v * c) * GROVE + (hash(u, v, 612) - 0.5) * 1.3;
          if (hash(u, v, 613) < 0.05 || p.sides.some((e, k) => (x - e.x) * e.nx + (y - e.y) * e.ny < (p.seams[k] ? 0 : 3.4))) continue;
          if (rooted(site, x, y, 2)) put(x, y, olives[wrap(u * 3 + v * 5, olives.length)]);
        }
      }
      // Along its upper side and its left: a row of cypresses, a hedge, or nothing.
      if (g) for (const [k, from, to] of [[0, 0, 1], [1, 0, 3]]) {
        if (k && p.seams[3]) continue;
        const f = along(p, k, 608), [a, b] = [p.at[from], p.at[to]], long = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (f < 0.4 && f > 0.06 + 0.04 * g) continue;
        const tall = f < 0.4, step = tall ? 5.2 : 2.3;
        if (!tall && f > 0.4 + 0.1 * g) continue;
        for (let s = step; s < long - 1; s += step) {
          const t = s / long, salt = p.key * 9 + k, x = a[0] + (b[0] - a[0]) * t + (hash(s | 0, salt, 614) - 0.5) * 0.7 + (tall && k ? 1.9 : 0), y = a[1] + (b[1] - a[1]) * t + (hash(s | 0, salt, 615) - 0.5) * 0.7 + (tall && !k ? 1.9 : 0), n = Math.floor(hash(s | 0, salt, 616) * 20);
          if (n > 17 || !rooted(site, x, y, 1.5)) continue;
          put(x, y, (tall ? cypresses : bushes)[n % (tall ? cypresses : bushes).length]);
        }
      }
    });
    // The rough ground by the shore, and the pasture: a few pines and oaks, and bushes.
    const rough = (x, y) => { const { i, j, p } = plotAt(x, y); return !tilled(survey, i, j) ? 1 : cropOf(p, g) === 'pasture' ? 0.35 : 0; };
    if (g) survey.scatter(6.5, seed + 21, (x, y, f, n) => { if (f < 0.06 * g && f < 0.06 * g * rough(x, y) && rooted(site, x, y, 2)) put(x, y, (n % 3 ? pines : oaks)[n % 4]); });
    if (g) survey.scatter(3.4, seed + 31, (x, y, f, n) => { if (f < 0.07 * g && f < 0.07 * g * rough(x, y) && rooted(site, x, y, 0.8)) put(x, y, bushes[n % bushes.length]); });
    strand(site, put, bushes);
    // An island's olives were never planted: old trees and seedlings of theirs, crowded in thickets here and scattered there.
    if (g && !survey.lie) survey.scatter(3.9, seed + 41, (x, y, f, n) => {
      const k = thicket(x, y) - 0.62 + 0.045 * g;
      if (f < (k > 0 ? 0.42 + k * 2.2 : 0.03 * g) && rooted(site, x, y, 2)) put(x, y, (hash(n, Math.round(x), 617) < 0.42 ? saplings : olives)[n % 8]);
    });
  },
  tuft({ survey, areas }, x, y, h, r) {
    if (h < 0.03 || onRock(areas, x, y, 0.8, 4)) return null;
    if (sandy(survey, x, y, h)) return strewn(survey, h, r);
    if (r < 0.88) return null;
    const { i, j, p, d } = plotAt(x, y), crop = tilled(survey, i, j) ? cropOf(p, grownOf(survey)) : 'pasture';
    if (d < 1.5 || (crop !== 'pasture' && crop !== 'olive')) return null;
    return r > 0.985 && crop === 'pasture' ? [['red', 2, 0, 0], ['meadow', 1, 0, 1]] : [['meadow', 4, 0, 0], ['meadow', 1, -1, 1], ['meadow', 1, 1, 1]]; // (poppies)
  },
});

// ---------------------------------------------------------------- a delta: reeds, creeks and pools
const BED = 2;               // units a side of the squares a reed bed's edge runs by, hidden under the reeds along it
const REEDS = 256;           // pixels of art a side of the patch of reeds a bed is filled from
/** How far a point lies into the water of a creek or a pool (above 0): the creeks wind, and the pools lie among them. */
const wet = (x, y) => Math.max(0.021 - Math.abs(tile(x, y, 13, 621, 3) - 0.5), (tile(x, y, 21, 622, 3) - 0.71) * 0.6);
const RIM = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DAMP = [9, 0.56, 0.46, 0.4, 0.33];
/** Whether reeds grow at each square of the ground's repeat, by how thickly it's grown. */
const beds = (g) => once(kept, `beds ${g}`, () => {
  const n = P / BED, m = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * BED, y = (j + 0.5) * BED;
    if (wet(x, y) < -0.012 && tile(x, y, 25, 624, 3) > DAMP[g]) m[j * n + i] = 1;
  }
  return m;
});
const bedAt = (m, x, y) => { const n = P / BED; return m[Math.floor(wrap(y, P) / BED) * n + Math.floor(wrap(x, P) / BED)]; };
/** A bed of reeds from above, its edges meeting: stalk over stalk, the nearer over the further, and the brown heads of some. */
function reedPatch() {
  if (reeds) return reeds;
  const n = REEDS, sp = new Sprite(n, n, 0, 0), set = (i, j, ramp, t) => { const x = wrap(Math.round(i), n), y = Math.round(j); if (y >= 0 && y < n) sp.set(x, y, ramp, t); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) sp.set(i, j, 'reed', 0);
  for (let j = 0; j < n + 14; j += 3) for (let q = 0; q < n / 3; q++) {
    const j0 = j % n, x = (q + hash(q, j0, 625)) * 3, y = j + hash(q, j0, 626) * 3, h = 7 + hash(q, j0, 627) * 5, lean = (hash(q, j0, 628) - 0.4) * 4;
    const own = (ring((x * 9) / n, (wrap(y, n) * 9) / n, 9, 629, 2) - 0.5) * 3 + (hash(q, j0, 630) - 0.5) * 1.2, head = hash(q, j0, 631) > 0.8;
    for (let s = 0; s < h; s++) { const f = s / h; set(x + lean * f * f, y - s, head && f > 0.72 ? 'plume' : 'reed', head && f > 0.72 ? 1 + f * 0.8 : 0.7 + f * 2.3 + own); }
  }
  const half = new Sprite(n / 2, n / 2, 0, 0);
  for (let j = 0; j < n / 2; j++) for (let i = 0; i < n / 2; i++) half.set(i, j, 'reed', dither(1.75 + (ring((i * 18) / n, (j * 18) / n, 9, 629, 2) - 0.5) * 1.4 + (hash(i, j, 636) - 0.5) * 1.6, i, j));
  return (reeds = { cv: sp.done().cv, plain: half.done().cv });
}
export const marsh = look('marsh', {
  // For a beast: water shallow enough to wade, and where it can't go.
  pool: (x, y, survey, h) => wet(x, y) - (1 - variety(behindBeach(survey, x, y, h))) * 0.05 > 0.004,
  thick: (survey, ch, x, y) => wet(x, y) > -0.004 || (bedAt(beds(grownOf(survey)), x, y) && reedy(survey, ch, x, y)),
  sprites: kitOf('marsh', () => ({ reeds: some(8, (k) => bakeReeds(1.1 + (k % 4) * 0.22, k * 9 + 5)), tamarisks: tamarisks(), ...rockKit('oldrock', 'silt') })),
  edge: 'silt',
  areas(survey, ch, B) {
    const m = beds(grownOf(survey)), x0 = Math.floor(B.minX / BED) * BED, y0 = Math.floor(B.minY / BED) * BED, nx = Math.ceil((B.maxX - x0) / BED), ny = Math.ceil((B.maxY - y0) / BED), c = BED * U;
    const shape = new Shape();
    for (let j = 0; j < ny; j++) for (let i = 0, from = -1; i <= nx; i++) {
      const x = x0 + (i + 0.5) * BED, y = y0 + (j + 0.5) * BED, on = i < nx && RIM.every(([a, b]) => bedAt(m, x + a * BED, y + b * BED)) && reedy(survey, ch, x, y);
      if (on && from < 0) from = i;
      else if (!on && from >= 0) { shape.rect(from * c, j * c, (i - from) * c, c); from = -1; }
    }
    shape.done();
    const bed = { x0, y0, w: nx * c, h: ny * c, r: -1e9, cx: 0, cy: 0, edge: () => -1, phase: [wrap(x0 * U, REEDS), wrap(y0 * U, REEDS)], soft: null, path: () => shape.path(), held: () => shape.bytes, fill: reedPatch };
    return [...(shape.bytes ? [bed] : []), ...(survey.lie ? outcropsOf : isleRock)(survey, ch, B, 'oldrock')];
  },
  bed: (s, x, y, off) => (s.lie && off < STRIP ? brook(s, x, y, off, 'silt') : null),
  sea: olives.sea, calm: olives.calm,
  ground(x, y, g, wild, v) {
    const near = (1 - v) * 0.05, w = wet(x, y) - near, n = tile(x, y, 85, 633) - 0.5, m = tile(x, y, 25, 624, 3); // (the creeks taper to nothing before they reach the beach)
    if (w > 0) return mix(band('shoal', w > 0.012 ? 0.9 : 2), band('maquis', 2), 0.5);
    if (w > -0.012) return band('silt', 1.6 + n);
    return mix(band('meadow', 2.4 + n * 1.5 + (m - 0.5) * 1.6), band('reed', 1.8 + n * 1.5), smooth(DAMP[g] - 0.02, DAMP[g] + 0.02, m) * smooth(0.1, 0.35, v));
  },
  plant(site, put) {
    const { survey, ch, areas, sprites: { reeds, tamarisks } } = site, seed = seedOf(survey), g = grownOf(survey), m = beds(g), B = survey.bounds;
    heap(site, seed, put);
    strand(site, put, reeds, 0.04);
    // Thick along the edges of the beds, hiding how those run, and a tall clump here and there within.
    survey.scatter(2.3, seed + 21, (x, y, f, n) => {
      if (f > 0.85 || !B4(B, x, y) || !bedAt(m, x, y) || !reedy(survey, ch, x, y) || onRock(areas, x, y, 1, 4)) return;
      const rim = [[4, 0], [-4, 0], [0, 4], [0, -4]].some(([a, b]) => !bedAt(m, x + a, y + b) || !reedy(survey, ch, x + a, y + b));
      if (rim || f < 0.05) put(x, y, reeds[n % reeds.length]);
    });
    if (g) survey.scatter(11, seed + 31, (x, y, f, n) => { if (f < 0.05 * g && wet(x, y) < -0.02 && rooted(site, x, y, 2)) put(x, y, tamarisks[n % tamarisks.length]); });
    // And standing in the lagoons, only where no ship floats.
    if (g && survey.lie) survey.scatter(2.1, seed + 51, (x, y, f, n) => {
      const h = ch.at(x, y);
      if (B4(B, x, y) && h < -0.004 && h > -DRAUGHT.shallow * 0.85 && f < 0.3 * g && tile(x, y, 60, 635, 2) > 0.55 && !onRock(areas, x, y, 2, 6) && survey.lie.sheltered(x, y)) put(x, y, reeds[n % reeds.length]);
    });
  },
  tuft({ survey, areas }, x, y, h, r) {
    if (h < 0.03 || onRock(areas, x, y, 0.8, 4)) return null;
    if (sandy(survey, x, y, h)) return strewn(survey, h, r);
    if (wet(x, y) > -0.014) return null;
    return r > 0.93 ? [['samphire', 1, 0, 0], ['samphire', 3, 1, -1]] : r > 0.8 ? [['reed', 4, 0, 0], ['reed', 4, 0, -1], ['reed', 1, 1, 0]] : null;
  },
});
/** Whether reeds may stand at a point of dry land: behind the beach, and clear of a stream. */
const reedy = (survey, ch, x, y) => behindBeach(survey, x, y, ch.at(x, y)) > 2 && !(survey.lie && survey.lie.far.at(x, y) < STRIP && survey.lie.gully(x, y) > -0.6);
