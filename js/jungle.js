// A jungle mainland's look: palms along the beach, trees behind it closing into one unbroken roof of leaves inland, streams coming
// down to the sea, mangroves standing in the shallows of the lagoons, and granite points and bald granite domes (granite.js). Painted
// with the land painter's own tools (`LOOKS` in land.js) from a coast's recipe (coast.js). The
// owner has passed it all, piece by piece (lab/jungle.html).

import { ART_UNIT as U, hash } from './pixels.js';
import { fbm } from './chart.js';
import { DRAUGHT } from './config.js';
import { STRIP } from './coast.js';
import { onRelight } from './palette.js';
import { CAST, ISO, LOOKS, SX, SY, Sprite, bakeTree, band, dither, lit, mix, onRock, shadowOf, smooth } from './land.js';
import { ring } from './desert.js';
import { blocks, graniteBytes, graniteShore, plantGranite } from './granite.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ROOF = 118;           // units inland where the trees close into one roof, a patch laid over and over (well short of `STRIP`)
const ROOF_PATCH = 704;     // pixels of art a side of that patch: 128 units
const ROOF_CELL = 6;        // units a side of the squares its edge runs by, hidden under the trees along it
const UNDER = 128;          // pixels a side of the patch of soft green under it, two units to a pixel

/**
 * How the trees stand where they don't close into a roof, by the recipe's `wood` (how thick, 1 the roof): in groves with grass between, `grove` how damp the ground is where one
 * stands, `full` and `lone` the share of the places for a tree filled in one and out on the grass, `bush` and `palm` the same of bushes and of the palms along the beach.
 */
const GROVES = [
  { to: 0.1, grove: 9, full: 0, lone: 0, bush: 0, palm: 0 },                 // bare: only grass
  { to: 0.5, grove: 0.6, full: 0.42, lone: 0.05, bush: 0.13, palm: 0.34 },  // sparse
  { to: 0.8, grove: 0.5, full: 0.62, lone: 0.05, bush: 0.2, palm: 0.5 },    // some
  { to: 0.99, grove: 0.42, full: 0.82, lone: 0.07, bush: 0.24, palm: 0.6 }, // lush: woods with glades in them
];
const grovesOf = (r) => GROVES.find((g) => (r.wood ?? 1) < g.to) ?? null;
const LEA = 768, LEAS = 256; // units a side of the patch of grass and jungle floor laid inland of the groves, and pixels: large, as its groves tell from far off

let kit = null, roof = null, under = null, leas = new Map();
onRelight(() => { kit = roof = under = null; leas = new Map(); });

// ---------------------------------------------------------------- the crowns
/**
 * A crown `r` units across standing `hc` high, seen a little from the south, on a bare trunk if it has one: `edge(a)` is how far out it reaches in
 * the direction `a` (against `r`), and `fill(put, R, h)` paints it, `put(x, y, ramp, tone)` a pixel of it from its middle. Its shadow is its own shape.
 */
export function crown({ r, hc, seed, trunk, edge, fill }) {
  const R = r * U, lift = hc * ISO * U, sp = new Sprite(2.5 * R + 6, 2.4 * R + lift + 8, 1.25 * R + 3, 1.95 * R + lift + 3), cx = sp.ox, cy = sp.oy - lift;
  if (trunk) for (let j = 0; j < lift; j++) for (let i = -1; i <= 1; i++) sp.set(cx + i, sp.oy - j, 'plank', i < 0 ? 2 : i === 0 ? 1 : 0);
  fill((x, y, ramp, tone) => sp.set(cx + x, cy + y, ramp, tone), R, (k, n) => hash(seed, k, n));
  sp.done();
  const off = [-SX * hc * CAST * U, -SY * hc * CAST * U], R2 = R * 1.2 + Math.hypot(...off) + 4;
  sp.shadow = shadowOf(2 * R2, 2 * R2, R2, R2, (i, j) => {
    const x = i - off[0], y = j - off[1], d = Math.hypot(x, y);
    if (d < R * edge(Math.atan2(y, x), d / R)) return true;
    const t = (i * off[0] + j * off[1]) / (off[0] ** 2 + off[1] ** 2);
    return trunk && t > 0 && t < 1 && Math.abs(i - t * off[0]) + Math.abs(j - t * off[1]) < 1.3;
  });
  return sp;
}

/** One leaf, or a spray of them, from (x, y) `len` pixels along `a` and `wide` across: its sunward half a tone lighter, its rib showing between. */
function leaf(put, x, y, a, len, wide, ramp, tone) {
  const c = Math.cos(a), s = Math.sin(a), sunny = -s * SX + c * SY > 0 ? 1 : -1;
  for (let t = 0; t <= len; t += 0.5) {
    const w = wide * Math.sin(Math.PI * Math.min(1, 0.18 + 0.82 * (t / len))) ** 0.7;
    for (let v = -w; v <= w; v += 0.5) put(x + c * t - s * v, y + (s * t + c * v) * 0.92, ramp, tone + (v * sunny > 0.3 ? 0.6 : -0.45));
  }
}
/** How the sun takes something facing the way `a`: 1 full on it, -1 turned from it. */
const facing = (a) => Math.cos(a) * SX + Math.sin(a) * SY;

/** A crown of big pointed leaves, ring over ring from its skirt to its heart. */
function leafy({ r, hc, seed, ramp, trunk, size = 1 }) {
  const edge = (a) => 0.86 + 0.14 * Math.abs(Math.sin(a * 5.5 + seed));
  return crown({ r, hc, seed, trunk, edge, fill(put, R, h) {
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) if (x * x + y * y < (R * 0.72) ** 2) put(x, y * 0.92, ramp, 0);
    let n = 0;
    for (let q = 1; q > 0.05; q -= 0.2 * size) {
      const count = Math.max(4, Math.round((Math.PI * 2 * q * R) / (6.4 * size)));
      for (let k = 0; k < count; k++, n++) {
        const a = ((k + h(n, 1) * 0.7) / count) * Math.PI * 2 + q * 9, len = R * 0.42 * size * (0.8 + h(n, 2) * 0.45), at = Math.max(0, q * R * (0.93 + h(n, 3) * 0.14) - len);
        leaf(put, Math.cos(a) * at, Math.sin(a) * at * 0.92 + 0.8, a, len, 2.7 * size, ramp, 0.5);
        leaf(put, Math.cos(a) * at, Math.sin(a) * at * 0.92, a, len, 2.3 * size, ramp, 2.2 + facing(a) * 1.15 * (0.35 + 0.65 * q) + (1 - q) * 0.75 + (h(n, 4) - 0.5) * 0.7);
      }
    }
  } });
}

/** A broad low crown as it's seen from the air: ragged at its edge, domed only a little, its leaves a fine dapple. */
export function broad({ r, hc, seed, ramp, trunk, bloom = null }) {
  const edge = (a) => 0.72 + 0.56 * (fbm(5 + Math.cos(a) * 1.5, 5 + Math.sin(a) * 1.5, seed, 3) - 0.2);
  return crown({ r, hc, seed, trunk, edge, fill(put, R, h) {
    const inside = (x, y) => Math.hypot(x, y) < R * edge(Math.atan2(y, x));
    for (let y = -Math.ceil(R * 1.2); y <= R * 1.2; y++) for (let x = -Math.ceil(R * 1.2); x <= R * 1.2; x++) {
      if (!inside(x, y)) continue;
      const nx = x / (R * 1.2), ny = y / (R * 1.2), rise = nx * SX + ny * SY;
      const tuft = fbm(x / 6 + 40, y / 6 + 40, seed + 3, 2) - 0.5;
      put(x, y * 0.92, ramp, inside(x + 1.6, y + 2) ? 1.5 + rise * 1.7 + tuft * 1.8 : 0.5);
    }
    // Its leaves, a dab of light over a dab of dark for each, those behind first.
    const n = Math.round(R * R * 0.62);
    for (let k = 0; k < n; k++) {
      const y = ((k + h(k, 1)) / n * 2 - 1) * R * 1.15, x = (h(k, 2) * 2 - 1) * R * 1.15;
      if (!inside(x * 1.06, y * 1.06)) continue;
      const rise = (x * SX + y * SY) / (R * 1.2), tuft = fbm(x / 6 + 40, y / 6 + 40, seed + 3, 2) - 0.5, t = 2.5 + rise * 1.7 + tuft * 2.6 + (h(k, 3) - 0.5) * 1.1;
      const as = bloom && fbm(x / 5 + 9, y / 5 + 9, seed + 6, 2) + (h(k, 4) - 0.5) * 0.35 > 0.36 ? bloom : ramp, side = h(k, 5) < 0.5 ? 1 : -1;
      put(x, y * 0.92, as, t + 0.5); put(x + side, y * 0.92, as, t); put(x - side, y * 0.92 + 1, as, t); put(x + 1, y * 0.92 + 1, as, t - 1.3);
    }
  } });
}

/** A crown of a few long arching fronds, as a palm's or a tree fern's is from above, each feathered along its edges. */
function fronds({ r, hc, seed, ramp, trunk }) {
  const count = 9 + (seed % 3), spoke = (a) => Math.abs(((a / (Math.PI * 2)) * count - hash(seed, 0, 9) + 99.5) % 1 - 0.5);
  const edge = (a, q) => (spoke(a) < 0.42 - 0.24 * q ? 1 : 0.5);
  return crown({ r, hc, seed, trunk, edge, fill(put, R, h) {
    for (const pass of [0, 1]) for (let k = 0; k < count; k++) {
      const a = ((k + hash(seed, 0, 9)) / count) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), len = R * (0.85 + h(k, 1) * 0.2), bend = (h(k, 2) - 0.5) * 0.5, tone = 2.5 + facing(a) * 1.2;
      for (let t = 1; t < len; t += 0.5) {
        const q = t / len, px = c * t - s * bend * t * q, py = (s * t + c * bend * t * q) * 0.92 + q * q * 2;
        const w = 3.3 * Math.sin(Math.PI * Math.min(1, 0.12 + q * 0.88)) ** 0.8;
        for (let v = -w; v <= w; v += 0.5) {
          if (Math.abs(v) > 0.8 && (Math.round(t) + Math.round(Math.abs(v))) % 3 === 0) continue; // its leaflets
          if (pass) put(px - s * v, py + c * v, ramp, tone + (1 - q) * 0.5 + (v * (-s * SX + c * SY) > 0 ? 0.6 : -0.6));
          else put(px - s * v + 1, py + c * v + 1.6, ramp, 0);
        }
      }
    }
  } });
}

/** Ten trees of all sorts, broad crowns, big-leaved ones, palms and tree ferns, each a green of its own, for the tropics' islands too; `trunk` whether they stand on one. */
export const allSorts = (trunk) => Array.from({ length: 10 }, (_, k) => {
  const of = { hc: 8 + (k % 3), seed: k * 13 + 1, trunk };
  if (k % 5 === 1) return fronds({ ...of, r: 3.7 + (k % 2) * 0.5, ramp: k > 5 ? 'sap' : 'wood' });
  if (k % 5 === 3) return leafy({ ...of, r: 3.7, ramp: k > 5 ? 'wood' : 'fern', size: 1.25 });
  return broad({ ...of, r: 3.4 + (k % 4) * 0.7, ramp: ['wood', 0, 'fern', 0, 'wood', 'sap', 0, 'wood', 0, 'teak'][k] || 'wood' });
});
/** The giants that stand up out of the roof, one of them in flower. */
const tallOnes = () => Array.from({ length: 9 }, (_, k) => {
  const of = { hc: 4, seed: k * 11 + 201 }; // (its height above the roof, on which its shadow falls)
  if (k % 4 === 2) return fronds({ ...of, r: 5.4, seed: of.seed + 1, ramp: k > 4 ? 'wood' : 'sap' });
  return broad({ ...of, r: 5.8 + (k % 2) * 0.8, ramp: ['wood', 'fern', 0, 'wood', 'sap', 'wood', 0, 'teak', 'fern'][k], bloom: k === 3 ? 'flame' : null });
});

/** A mangrove `r` units across: a low round crown standing clear of the water on a cage of thin arching roots. */
function bakeMangrove(r, seed) {
  const crown = bakeTree({ r, hc: 2.6, seed, trunk: false, ramp: 'wood' }), foot = Math.round(1.1 * U);
  const sp = new Sprite(crown.w, crown.h + 4, crown.ox, crown.oy), R = r * U;
  for (let k = 0; k < 9; k++) {
    const to = ((k + 0.5) / 9) * 2 - 1, x1 = to * R * 0.95, y1 = Math.sqrt(1 - to * to) * R * 0.3 * (k % 2 ? 1 : 0.2) + 2;
    for (let s = 0; s <= 1; s += 0.03) sp.set(sp.ox + x1 * Math.min(1, s * 1.5) * 0.9 + x1 * 0.1 * s, sp.oy - foot * 1.9 * (1 - s * s) + y1 * s, 'plank', k % 3 ? 1 : 2);
  }
  for (let k = 0; k < crown.words.length; k++) if (crown.words[k]) sp.words[k] = crown.words[k];
  sp.done();
  sp.shadow = crown.shadow;
  return sp;
}

/** All that stands on it, painted at first need: its trees, a few giants, the tropics' palms and bushes, the granite's rocks, and mangroves. */
function sprites() {
  if (kit) return kit;
  const tropic = LOOKS.tropic.sprites(), { trees } = tropic, giants = tallOnes();
  const mangroves = Array.from({ length: 6 }, (_, k) => bakeMangrove(1.5 + (k % 3) * 0.45, k * 7 + 231));
  const within = trees.map((t) => Object.assign(Object.create(t), { shadow: null })); // (those in under the roof: no shadow of theirs falls on the leaves)
  const heads = allSorts(false); // (their crowns alone, for the roof)
  return (kit = { ...tropic, heads, within, awash: blocks().awash, skerries: blocks().skerries, giants, mangroves, sheets: [...tropic.sheets, ...giants, ...mangroves] });
}

/** The roof of leaves: one square of crowns crowded together, its edges meeting, and the same at half the pixels for further out. */
function roofPatch() {
  if (roof) return roof;
  const P = ROOF_PATCH, sp = new Sprite(P, P, 0, 0), { heads } = sprites(), wrap = (v) => ((v % P) + P) % P, step = P / 30, list = [];
  for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) sp.set(i, j, 'wood', 0);
  for (let b = 0; b < 30; b++) for (let a = 0; a < 30; a++) list.push({ x: (a + hash(a, b, 411)) * step, y: (b + hash(a, b, 412)) * step, t: heads[Math.floor(hash(a, b, 413) * heads.length)] });
  // Nearest last, and over its edges too: those nearest its top edge come round again at its foot, over what stands there.
  const all = [...list, ...list.map((k) => ({ ...k, y: k.y + P })), ...list.map((k) => ({ ...k, y: k.y - P }))].filter((k) => k.y > -P / 8 && k.y < P * 1.12).sort((p, q) => p.y - q.y);
  for (const { x, y, t } of all) {
    const i0 = Math.round(x) - t.ox, j0 = Math.round(y) - t.oy;
    for (let j = Math.max(0, -j0); j < Math.min(t.h, P - j0); j++) for (let i = 0; i < t.w; i++) { const w = t.words[j * t.w + i]; if (w) sp.words[(j0 + j) * P + wrap(i0 + i)] = w; }
  }
  const half = new Sprite(P / 2, P / 2, 0, 0);
  for (let j = 0; j < P / 2; j++) for (let i = 0; i < P / 2; i++) {
    let r = 0, g = 0, b = 0;
    for (const k of [0, 1, P, P + 1]) { const w = sp.words[j * 2 * P + i * 2 + k]; r += w & 255; g += (w >> 8) & 255; b += (w >> 16) & 255; }
    half.words[j * (P / 2) + i] = ((255 << 24) | ((b >> 2) << 16) | ((g >> 2) << 8) | (r >> 2)) >>> 0;
  }
  sp.done(); half.done();
  return (roof = { cv: sp.cv, plain: half.cv });
}

/** The tone of the soft green under the roof, seen for itself only from far off, `n` its noise. */
const shade = (n, m) => band('wood', 1.5 + (n - 0.5) * 2.2 + (m - 0.5) * 1.2);

/** How damp the ground lies among groves, the same over again every `LEA` units, so the patch laid inland and the trees put on it agree. */
const dampLea = (x, y) => ring((x * 21) / LEA, (y * 21) / LEA, 21, 422, 3);

/** The colour of the ground among groves: grass, and the jungle's floor under the trees, `l` how it's lit. */
function lea(groves, x, y, l) {
  const m = dampLea(x, y), n = ring((x * 78) / LEA, (y * 78) / LEA, 78, 421, 2) - 0.5;
  return mix(band('grass', 2.6 + l * 1.3 + (m - 0.5) * 2.2 + n * 1.2), band('wood', 1.7 + l * 0.8 + n), smooth(groves.grove - 0.02, groves.grove + 0.05, m + n * 0.05));
}

/** A patch of ground `LEA` units a side, from the colour `at(x, y)`. */
function patchOf(at) {
  const n = LEAS, sp = new Sprite(n, n, 0, 0), a = LEA / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = at((i + 0.5) * a, (j + 0.5) * a);
    sp.words[j * n + i] = ((255 << 24) | (Math.round(c[2]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[0])) >>> 0;
  }
  return sp.done().cv;
}

/** The patch of it laid wherever the ground's all under the roof. */
function back({ survey }, x0, y0, x1, y1) {
  for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) if (survey.lie.far.at(x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * j) / 8) < STRIP + 14) return null;
  const groves = grovesOf(survey.recipe);
  if (groves) {
    if (!leas.has(groves)) leas.set(groves, patchOf((x, y) => lea(groves, x, y, 0)));
    return { cv: leas.get(groves), coarse: LEA / LEAS };
  }
  if (!under) {
    const sp = new Sprite(UNDER, UNDER, 0, 0);
    for (let j = 0; j < UNDER; j++) for (let i = 0; i < UNDER; i++) {
      const c = shade(ring((i * 30) / UNDER, (j * 30) / UNDER, 30, 421, 2), ring((i * 6) / UNDER, (j * 6) / UNDER, 6, 422, 2));
      sp.words[j * UNDER + i] = ((255 << 24) | (Math.round(c[2]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[0])) >>> 0;
    }
    under = sp.done().cv;
  }
  return { cv: under, coarse: 2 };
}

/** The roof wherever it lies in the box `B`, as a shape filled with its patch, and over it every area of bare granite. */
function areas(survey, ch, B) {
  const x0 = Math.floor(B.minX / ROOF_CELL) * ROOF_CELL, y0 = Math.floor(B.minY / ROOF_CELL) * ROOF_CELL, nx = Math.ceil((B.maxX - x0) / ROOF_CELL), ny = Math.ceil((B.maxY - y0) / ROOF_CELL);
  const path = new Path2D(), c = ROOF_CELL * U;
  let any = false;
  if (grovesOf(survey.recipe)) return graniteShore(survey, ch, B);
  for (let j = 0; j < ny; j++) for (let i = 0, from = -1; i <= nx; i++) {
    const on = i < nx && survey.lie.far.at(x0 + (i + 0.5) * ROOF_CELL, y0 + (j + 0.5) * ROOF_CELL) > ROOF;
    if (on && from < 0) from = i;
    else if (!on && from >= 0) { path.rect(from * c, j * c, (i - from) * c, c); from = -1; any = true; }
  }
  const phase = [x0, y0].map((v) => (((v * U) % ROOF_PATCH) + ROOF_PATCH) % ROOF_PATCH);
  const leaves = { x0, y0, w: nx * c, h: ny * c, r: -1e9, cx: 0, cy: 0, edge: () => -1, phase, soft: null, path: () => path, fill: roofPatch };
  return [...(any ? [leaves] : []), ...graniteShore(survey, ch, B)];
}

/** Whether the jungle's at its thickest: no clearings, and its trees crowded together from the back of the beach. */
const crowded = (r) => (r.wood ?? 1) > 1.2;
/** How damp the ground lies, 0 to 1: the jungle grows where it's damp, and where it isn't there are clearings, fewer the further inland. */
const damp = (survey, x, y, off) => fbm(x / 35, y / 35, survey.recipe.paint.wet, 3) + 0.4 * (crowded(survey.recipe) ? smooth(4, 30, off) : smooth(70, ROOF - 12, off));

/** The colour of a stream and its banks where one runs down to the shore through a point `off` inland, or null. */
export function brook(survey, x, y, off, bank = 'sand') {
  const g = survey.lie.gully(x, y);
  if (g <= -0.5) return null;
  const s = g + (fbm(x / 4, y / 4, 431, 2) - 0.5) * 0.5;
  // Its water comes down to the sea's own edge (`sea`).
  const f = off < 24 ? survey.lie.outflow(x, y) : null;
  if (f && f.k > 0.3) return mix(band(bank, 1.4), stream(f), smooth(0.3, 0.55, f.k));
  // Clear over sand where it crosses the beach, green with leaves in under the trees; narrow, so no captain takes it for a channel.
  const leaf = smooth(20, 55, off) * 0.45;
  if (s > 0.58) return mix(band('shoal', s > 0.76 ? 1.9 : 2.8), band('grass', 1), leaf);
  return s > 0.36 ? mix(band(bank, 1.2), band('wood', 1), leaf * 2) : null;
}

/** The colour of the dry ground: a pale beach, then grass or the jungle's floor, with the streams running down through it. */
function land({ survey, ch }, x, y, h) {
  const off = survey.lie.far.at(x, y), l = lit(ch, x, y) * 9;
  const running = off < STRIP ? brook(survey, x, y, off) : null;
  if (running) return running;
  const sand = band('sand', h < 0.035 ? 2.6 : 3.8 + l * 0.5 + (fbm(x / 14, y / 14, 53, 2) - 0.5) * 0.9);
  if (h < 0.075) return sand;
  const groves = grovesOf(survey.recipe);
  if (groves) return mix(sand, lea(groves, x, y, l * (1 - smooth(STRIP - 40, STRIP, off))), smooth(0.09, 0.125, h + (fbm(x / 4, y / 4, 65, 2) - 0.5) * 0.05));
  if (off > ROOF) return shade(fbm(x / 8.5, y / 8.5, 421, 2), fbm(x / 43, y / 43, 422, 2));
  const m = damp(survey, x, y, off);
  const green = m > 0.48 && h > 0.13 ? band('wood', 1.6 + l * 0.8) : band('grass', 2.6 + l * 1.3 + (m - 0.5) * 2.2 + (fbm(x / 10, y / 10, 63, 2) - 0.5) * 1.2);
  return mix(sand, green, smooth(0.09, 0.125, h + (fbm(x / 4, y / 4, 65, 2) - 0.5) * 0.05));
}

/** The colour of a stream's water at a point `f` of it (`outflow`): bluer than the shallows, in long streaks that run the way it does. */
const stream = (f) => band('shoal', 1.95 + (fbm(f.over * 2.6 + 20, f.along / 22 + 20, 441, 2) - 0.5) * 1.8);

/** The sea's colour off a stream's mouth: the stream's own water, running out through the shallows in a tongue and lost in them. */
export function sea({ survey }, x, y, h, under) {
  const f = survey.lie.outflow(x, y);
  if (!f) return under;
  const k = smooth(0.05, 0.75, f.k);
  return under && { c: mix(under.c, stream(f), k * 0.92), a: Math.max(under.a, k * 0.85) };
}

/** Whether a stream's water keeps the surf from breaking at a point: raggedly toward its edges. */
export const calm = ({ survey }, x, y) => { const f = survey.lie.outflow(x, y); return !!f && f.k > 0.12 + hash(Math.round(x), Math.round(y), 442) * 0.4; };

/** What stands on it. */
function plant(site, put) {
  const { survey, ch, areas: all, sprites: { palms, trees, within, bushes, giants, mangroves } } = site, r = survey.recipe, B = survey.bounds, { lie } = survey, groves = grovesOf(r);
  plantGranite(site, put);
  const seen = (x, y) => x > B.minX && x < B.maxX && y > B.minY && y < B.maxY;
  survey.scatter(4.6, r.dunes + 21, (x, y, f, n) => {
    if (!seen(x, y)) return;
    if (groves) {
      if (f > groves.full) return;
      const h = ch.at(x, y), grown = dampLea(x, y) > groves.grove;
      if (h < 0.125 || lie.gully(x, y) > -0.35 || onRock(all, x, y, 3, 6)) return;
      if (f < (grown ? groves.full : groves.lone)) put(x, y, trees[n % trees.length]);
      else if (!grown && f < groves.lone + groves.bush) put(x, y, bushes[n % bushes.length]);
      return;
    }
    const h = ch.at(x, y), off = lie.far.at(x, y);
    if (h < 0.14 || off > ROOF + 14 || lie.gully(x, y) > -0.35 || onRock(all, x, y, 3, 6)) return;
    const m = damp(survey, x, y, off), thick = crowded(r) ? smooth(20, 55, off) : smooth(75, ROOF - 14, off);
    if (m > 0.48 ? f < 0.5 + 0.5 * thick : f < 0.03) put(x, y, (off > ROOF - 12 ? within : trees)[n % trees.length]);
    else if (m <= 0.48 && f < 0.25) put(x, y, bushes[n % bushes.length]);
  });
  survey.scatter(5.4, r.dunes + 31, (x, y, f, n) => {
    if (!seen(x, y)) return;
    const h = ch.at(x, y);
    if (h > 0.06 && h < 0.145 && lie.far.at(x, y) < 60 && f < (groves?.palm ?? (crowded(r) ? 0.85 : 0.6)) && lie.gully(x, y) < 0.2 && !onRock(all, x, y, 1, 6)) put(x, y, palms[n % palms.length]);
  });
  // The giants stand up out of the roof here and there, so no eye picks out that it's one patch over and over.
  if (!groves) survey.scatter(19, r.dunes + 41, (x, y, f, n) => { if (seen(x, y) && f < 0.75 && lie.far.at(x, y) > ROOF + 8 && !onRock(all, x, y, 6, 10)) put(x, y, giants[n % giants.length]); });
  // Mangroves, only where no ship floats, so none can sail through them.
  survey.scatter(3.1, r.dunes + 51, (x, y, f, n) => {
    if (!seen(x, y)) return;
    const h = ch.at(x, y);
    if (h > -0.004 || h < -DRAUGHT.shallow * 0.85 || f > 0.8 || fbm(x / 26, y / 26, r.dunes + 52, 2) < 0.47 || onRock(all, x, y, 2, 6) || !lie.sheltered(x, y)) return;
    put(x, y, mangroves[n % mangroves.length]);
  });
}

const STONE = [['granite', 4, 0, 0], ['granite', 1, 1, 1]], PEBBLE = [['granite', 3, 0, 0]];

/** What small thing lies on the ground, close in: the tropics' own, and stones along the banks of a stream, but nothing in it. */
function tuft(site, x, y, h, r) {
  if (h < 0.03 || site.survey.lie.far.at(x, y) > ROOF) return null;
  const g = site.survey.lie.gully(x, y);
  if (g > 0.15) return g > 0.55 ? null : r > 0.96 ? STONE : r > 0.88 ? PEBBLE : null;
  return LOOKS.tropic.tuft(site, x, y, h, r);
}

/** The bytes of its patches, those painted, and the granite's. */
const shared = () => (roof ? ROOF_PATCH * ROOF_PATCH * 5 : 0) + ((under ? UNDER * UNDER : 0) + leas.size * LEAS * LEAS) * 4 + graniteBytes();

/** A jungle mainland's look, as `LOOKS` has them. */
export const jungle = { sprites, areas, plant, land, sea, calm, tuft, back, shared };
