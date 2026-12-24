// The desert coast's look: its sand and dunes, dry gullies, broken red sandstone, date palms, scrub and oases, painted
// with the land painter's own tools (`LOOKS` in land.js) from the coast's recipe (coast.js). Only for the look of it: what's
// solid and what stops shot is the chart's (`Lie`). The owner passed every piece of it close up (lab/desert.html).

import { ART_UNIT as U, hash } from './pixels.js';
import { AWASH, SKERRIES, fbm } from './chart.js';
import { onRelight } from './palette.js';
import { Sprite, bakeSolid, band, coarse, dither, lit, mix, onRock, palmShadow, shadowOf, smooth } from './land.js';

const SX = -0.6, SY = -0.8; // toward the sun, as land.js has it
const ISO = 0.35, CAST = 0.45;  // how high a unit of height is drawn, and how long its shadow, the same
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const TOP = 0.095;          // how high the pale beach gives way to the desert (`TERRAIN.grassFrom`, near enough)

// ---------------------------------------------------------------- what stands up
/** A date palm: a straight rough trunk, and a full round head of stiff narrow fronds, the old ones hanging brown under it, with its dates. */
function bakeDate(seed) {
  const hc = 9.5 + hash(seed, 1, 301) * 4, lift = hc * ISO * U, lean = (hash(seed, 2, 301) - 0.5) * 1.4 * U;
  const L = (3 + hash(seed, 3, 301) * 0.5) * U;
  const sp = new Sprite(2 * L + Math.abs(lean) + 10, 2 * L + lift + 10, L + Math.abs(lean) / 2 + 5, L + lift + 5);
  const top = [sp.ox + lean, sp.oy - lift];
  for (let s = 0; s <= lift; s++) {
    const x = sp.ox + lean * (s / lift) ** 2;
    for (let i = -1; i <= 1; i++) sp.set(x + i, sp.oy - s, 'desert', (i < 0 ? 2 : i === 0 ? 1 : 0) - ((s + i) % 3 === 0 ? 1 : 0));
  }
  // The dead fronds first, short and hanging, then the green, the far ones before the near.
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + hash(seed, k, 302) * 0.6;
    for (let s = 2; s < L * 0.42; s++) sp.set(top[0] + Math.cos(a) * s * 0.7, top[1] + 2 + Math.abs(Math.sin(a)) * 2 + s * 0.55, 'bed', s % 3 ? 0 : 1);
  }
  const fronds = [];
  const n = 17 + Math.floor(hash(seed, 4, 301) * 4);
  for (let k = 0; k < n; k++) fronds.push({ a: (k / n) * Math.PI * 2 + hash(seed, k, 303) * 0.25, len: L * (0.74 + hash(seed, k, 304) * 0.3) });
  const draw = [...fronds].sort((p, q) => Math.sin(p.a) - Math.sin(q.a));
  for (const { a, len } of draw) {
    const sun = -(Math.cos(a) * SX + Math.sin(a) * SY) * -1;
    for (let s = 1; s <= len; s += 0.6) {
      const f = s / len;
      const x = top[0] + Math.cos(a) * s, y = top[1] + Math.sin(a) * s * 0.82 - Math.sin(f * Math.PI) * 2.4 + f * f * 4.5;
      const jag = Math.floor(s) % 2 && f > 0.2 && f < 0.92 ? 1 : 0;
      for (let q = -jag; q <= jag; q++) sp.set(x - Math.sin(a) * q, y + Math.cos(a) * q, 'date', clamp(1.9 + sun * 1.2 + (q === 0 ? 0.7 : -0.5) - (f > 0.88 ? 0.7 : 0), 0, 4));
    }
  }
  // Two or three bunches of dates hanging from the head.
  for (let k = 0; k < 3; k++) {
    if (hash(seed, k, 305) < 0.25) continue;
    const x = top[0] + (k - 1) * 3, y = top[1] + 3 + (k % 2);
    for (const [i, j, t] of [[0, 0, 1], [1, 0, 0], [0, 1, 0], [1, 1, 0]]) sp.set(x + i, y + j, 'fruit', t);
  }
  sp.done();
  sp.shadow = palmShadow(hc, lean, L, fronds.filter((_, k) => k % 2 === 0));
  return sp;
}

/**
 * A lump of red sandstone `r` units across the middle and `hgt` high: a few straight sides, its top split by a crack or two into
 * slabs lying at their own tilts to the sun, and its beds showing on the face of it.
 */
function bakeStack(r, seed, hgt) {
  const R = r * U, n = 5 + Math.floor(hash(seed, 9, 311) * 3), verts = [];
  const long = 0.82 + hash(seed, 8, 311) * 0.24, turn = hash(seed, 7, 311) * 6;
  for (let k = 0; k < n; k++) {
    const a = turn + ((k + hash(seed, k, 311) * 0.6) / n) * Math.PI * 2, d = 0.72 + hash(seed, k, 312) * 0.36;
    verts.push([Math.cos(a) * R * d * long, Math.sin(a) * R * 0.75 * d]);
  }
  const inside = (x, y) => {
    let c = false;
    for (let a = 0, b = n - 1; a < n; b = a++) {
      const [xa, ya] = verts[a], [xb, yb] = verts[b];
      if ((ya > y) !== (yb > y) && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) c = !c;
    }
    return c;
  };
  // The cracks: straight lines across it, each kinking once.
  const cracks = Array.from({ length: r > 3 ? 2 : r > 1.8 ? 1 : 0 }, (_, k) => {
    const a = hash(seed, k, 314) * Math.PI, off = (hash(seed, k, 315) - 0.5) * R * 0.9, bend = (hash(seed, k, 316) - 0.5) * 0.8;
    return (x, y) => { const s = x * Math.cos(a) + y * 1.3 * Math.sin(a), q = y * 1.3 * Math.cos(a) - x * Math.sin(a); return q - off - (s > 0 ? s * bend : 0); };
  });
  const tilt = (hash(seed, 0, 313) - 0.5) * 0.4;
  const sp = bakeSolid(2 * R + 4, 2 * R + 4, hgt, inside,
    (sp, i, j, dx, dy) => {
      let slab = 0, near = 9;
      cracks.forEach((c, k) => { const v = c(dx, dy); slab += v > 0 ? 1 << k : 0; near = Math.min(near, Math.abs(v)); });
      if (near < 0.55 && r > 1) return sp.set(i, j, 'stone', 1);
      const rim = !inside(dx + SX * 1.6, dy + SY * 1.6) ? 1 : 0;
      sp.set(i, j, 'stone', 3 + (hash(slab, seed, 317) > 0.6 ? 1 : 0) + rim - (hash(i, j, seed + 318) > 0.93 ? 1 : 0));
    },
    (sp, i, j, dx, dy, f) => {
      // Its face, bed by bed, the soft pale ones worn back; darker as it turns from the sun.
      const b = Math.floor((f * hgt * ISO * U) / 2.4 + (dx * tilt) / 6 + 40), side = dx < -R * 0.3 ? 1 : dx > R * 0.4 ? -1 : 0;
      if (hgt > 3 && Math.abs(f - 0.3 - hash(seed, 1, 319) * 0.35 - dx * tilt * 0.02) < 0.09) return sp.set(i, j, 'bed', side > 0 ? 1 : 0); // one pale bed
      sp.set(i, j, 'stone', clamp(1 + (hash(b, seed, 320) > 0.55 ? 1 : 0) + side, 0, 3));
    });
  sp.radius = r;
  return sp;
}

/** A low dry bush `r` units across: a tangle of thin stiff twigs springing from its foot, bare at the bottom, dusty green at the tips. */
function bakeScrub(r, seed, ramp = 'scrub') {
  const R = r * U, sp = new Sprite(2 * R + 6, 2 * R + 6, R + 3, R * 1.5 + 3), n = 9 + Math.round(r * 9), twigs = [];
  for (let k = 0; k < n; k++) twigs.push({ a: (k / n) * Math.PI * 2 + hash(seed, k, 321) * 0.6, len: R * (0.55 + hash(seed, k, 322) * 0.5) });
  twigs.sort((p, q) => Math.sin(p.a) - Math.sin(q.a));
  for (const { a, len } of twigs) for (let s = 0; s <= len; s += 0.7) {
    const f = s / len, x = sp.ox + Math.cos(a) * s, y = sp.oy + Math.sin(a) * s * 0.55 - Math.sin(f * 1.9) * R * 0.42;
    const sun = Math.cos(a) * SX + Math.sin(a) * SY;
    const t = f < 0.35 ? 0 : 1.3 + sun * 0.9 + (f > 0.75 ? 0.8 : 0);
    sp.set(x, y, ramp, t);
    if (f > 0.5 && Math.round(s) % 2) sp.set(x + (Math.cos(a) > 0 ? 1 : -1), y - 1, ramp, t + 0.6);
  }
  sp.done();
  const off = [-SX * 0.8 * CAST * U, -SY * 0.8 * CAST * U];
  sp.shadow = shadowOf(3 * R + 8, 3 * R + 8, 1.5 * R + 4, 1.5 * R + 4, (i, j) => twigs.some(({ a, len }) => {
    const x = i - off[0], y = j - off[1], s = x * Math.cos(a) + y * Math.sin(a);
    return s > 0 && s < len && Math.abs(y * Math.cos(a) - x * Math.sin(a)) < 0.8;
  }));
  return sp;
}

let kit = null, patch = null, stones = null;
onRelight(() => { kit = patch = stones = null; });

/** All that stands on a desert coast, painted at first need. */
function sprites() {
  if (kit) return kit;
  const dates = Array.from({ length: 8 }, (_, k) => bakeDate(k * 11 + 5));
  const scrub = Array.from({ length: 6 }, (_, k) => bakeScrub(0.75 + k * 0.16, k * 5 + 131));
  const reeds = Array.from({ length: 4 }, (_, k) => bakeScrub(1 + k * 0.15, k * 5 + 161, 'date'));
  const blocks = Array.from({ length: 12 }, (_, k) => bakeStack(1.2 + (k % 6) * 0.72, k * 17 + 3, 2 + (k % 6) * 1.25 + (k > 5 ? 0.9 : 0)));
  const awash = AWASH.map((a, k) => bakeStack(a.r, k * 7 + 61, a.hgt));
  const skerries = SKERRIES.map((a, k) => bakeStack(a.r, k * 5 + 83, a.hgt));
  kit = { dates, scrub, reeds, blocks, awash, skerries, sheets: [...dates, ...scrub, ...reeds, ...blocks, ...awash, ...skerries] };
  return kit;
}

// ---------------------------------------------------------------- the red rock
/** Which way the ground lies in slow swells, sunward or away (about −1 to 1), as the granite's whalebacks do. */
function swell(x, y, scale) {
  const D = (p, q) => fbm(p / scale, q / scale, 331, 3);
  return (D(x + SX * 0.8, y + SY * 0.8) - D(x - SX * 0.8, y - SY * 0.8)) * scale * 1.8;
}

/** The rubble and bare red ground among an outcrop's blocks, which stand on it (`plant`): the tone at (x, y), (i, j) on the art grid; `plain` without its finest marks. */
function rubble(x, y, i, j, plain) {
  const t = 2 + (swell(x, y, 7) > 0.4 ? 1 : 0);
  return strewn(t, i, j, plain);
}

/** The rubble's finest marks, on its tone `t`: a light stone or a dark gap between them here and there. */
function strewn(t, i, j, plain) {
  if (plain) return t;
  const c = hash(i >> 1, j >> 1, 361);
  return c > 0.93 ? t + 1.6 : c < 0.09 ? t - 1.4 : t;
}

// ---------------------------------------------------------------- what repeats
/** Noise that comes round again every `n` of its squares each way, as `fbm` is but for that: for a picture laid over and over. */
function ring(x, y, n, seed, oct = 2) {
  let s = 0, amp = 0.5, tot = 0;
  for (let o = 0, f = 1; o < oct; o++, f *= 2, amp *= 0.5) {
    const m = n * f, at = (i, j) => hash(((i % m) + m) % m, ((j % m) + m) % m, seed + o * 17);
    const X = x * f, Y = y * f, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, p = u * u * (3 - 2 * u), q = v * v * (3 - 2 * v);
    s += amp * ((at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q);
    tot += amp;
  }
  return s / tot;
}

const BACK = 768;     // units a side of the patch of dunes laid over and over behind the strip of real desert: seldom seen twice over
const COARSE = 2;     // units to a pixel of it, as it's all soft sand
const RUBBLE = 256;   // pixels of art a side of the patch of rubble every outcrop is filled from

/** The back country: one square of dunes, whose edges meet, painted at first need. `rgb` is its colours, `cv` its picture, `COARSE` units a pixel. */
function backCountry() {
  if (patch) return patch;
  const n = BACK / COARSE, rgb = new Float32Array(n * n * 3), soft = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const at = (cells, seed, oct) => ring((i * cells) / n, (j * cells) / n, cells, seed, oct);
    // The dunes' ridges (`dunes`), with calmer sand between, as near the same way across the wind as will meet at the edges.
    const here = smooth(0.4, 0.54, at(6, 401));
    const f0 = (i * 20 + j * 35) / n + (at(12, 402, 3) - 0.5) * 2.4, f = f0 - Math.floor(f0);
    const t = 3 + (at(11, 403) - 0.5) * 2.2 + (at(59, 404) - 0.5) * 0.5 + here * (f < 0.62 ? 0.15 + f * 1.3 : f < 0.74 ? -1.7 : -1.7 + (f - 0.74) * 6.8);
    rgb.set(band('desert', t), (j * n + i) * 3);
  }
  // Softened with the pixels round each, over its edges too.
  const pass = (from, to, dx, dy) => {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 3, a = (((j - dy + n) % n) * n + ((i - dx + n) % n)) * 3, b = (((j + dy) % n) * n + ((i + dx) % n)) * 3;
      for (let q = 0; q < 3; q++) to[k + q] = (from[a + q] + 2 * from[k + q] + from[b + q]) / 4;
    }
  };
  pass(rgb, soft, 1, 0); pass(soft, rgb, 0, 1);
  const sp = new Sprite(n, n, 0, 0), out = new Uint8ClampedArray(sp.words.buffer);
  for (let k = 0; k < n * n; k++) { for (let q = 0; q < 3; q++) out[k * 4 + q] = rgb[k * 3 + q]; out[k * 4 + 3] = 255; }
  return (patch = { rgb, n, cv: sp.done().cv });
}

/** The patch's colour at a point. */
function backAt(x, y) {
  const { rgb, n } = backCountry(), X = x / COARSE - 0.5, Y = y / COARSE - 0.5, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j;
  const at = (a, b) => ((((b % n) + n) % n) * n + (((a % n) + n) % n)) * 3;
  const p = at(i, j), r = at(i + 1, j), s = at(i, j + 1), t = at(i + 1, j + 1);
  return [0, 1, 2].map((q) => (rgb[p + q] * (1 - u) + rgb[r + q] * u) * (1 - v) + (rgb[s + q] * (1 - u) + rgb[t + q] * u) * v);
}

/** How far a point lies into the back country: 0 in the strip of real desert, 1 wholly beyond it, by a winding line. */
function behind(survey, x, y) {
  const { strip } = survey.recipe;
  if (!strip) return 0;
  const off = survey.lie.far.at(x, y);
  return off < strip - 60 ? 0 : off > strip ? 1 : smooth(strip - 45, strip - 5, off + (fbm(x / 40, y / 40, 405, 2) - 0.5) * 40);
}

/** Whether the ground in a box is back country all over, so the patch may be laid there whole (rock is filled in after): its picture if so, and the units to a pixel of it. */
function back({ survey }, x0, y0, x1, y1) {
  const { strip, oasis: O } = survey.recipe;
  if (!strip || (O && O.x > x0 - 50 && O.x < x1 + 50 && O.y > y0 - 50 && O.y < y1 + 50)) return null;
  for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) if (survey.lie.far.at(x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * j) / 8) < strip + 14) return null;
  return { cv: backCountry().cv, coarse: COARSE };
}

/** The patch of rubble, and a plainer one at half the art's pixels, for further out. */
function rubblePatch() {
  if (stones) return stones;
  const fill = (n, k, plain) => {
    const sp = new Sprite(n, n, 0, 0), cells = 7, D = (p, q) => ring((p * cells) / RUBBLE, (q * cells) / RUBBLE, cells, 331, 3);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * k, y = (j + 0.5) * k, e = 0.8 * U;
      const slope = (D(x + SX * e, y + SY * e) - D(x - SX * e, y - SY * e)) * 7 * 1.8;
      sp.set(i, j, 'stone', dither(Math.max(0, strewn(2 + (slope > 0.4 ? 1 : 0), i, j, plain)), i, j));
    }
    return sp.done().cv;
  };
  return (stones = { cv: fill(RUBBLE, 1, false), plain: fill(RUBBLE / 2, 2, true) });
}

/**
 * The rock of an outcrop in rows of its own pixels of art, `w` by `h` from (x0, y0), as one path to be filled with the patch:
 * felt for four pixels at a time, and only where its edge runs a pixel at a time.
 */
function outline(edge, inner, x0, y0, w, h) {
  const C = 4, nx = Math.ceil(w / C), ny = Math.ceil(h / C), deep = new Float32Array((nx + 1) * (ny + 1)), path = new Path2D();
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) deep[j * (nx + 1) + i] = inner(x0 + (i * C) / U, y0 + (j * C) / U);
  for (let b = 0; b < ny; b++) {
    const kinds = Array.from({ length: nx }, (_, a) => {
      const k = b * (nx + 1) + a, d = [deep[k], deep[k + 1], deep[k + nx + 1], deep[k + nx + 2]];
      return Math.min(...d) > 1 ? 1 : Math.max(...d) < -1 ? 0 : 2;
    });
    // A row of squares all rock or bare from end to end is one row of the path, not four.
    const deepRow = !kinds.includes(2) ? C : 1;
    for (let j = b * C; j < Math.min(h, (b + 1) * C); j += deepRow) {
      let from = -1;
      for (let i = 0; i <= w; i++) {
        const kind = i < w ? kinds[Math.floor(i / C)] : 0;
        const on = kind === 2 ? edge(x0 + (i + 0.5) / U, y0 + (j + 0.5) / U) > 0 : kind === 1;
        if (on && from < 0) from = i;
        else if (!on && from >= 0) { path.rect(from, j, i - from, Math.min(deepRow, h - j)); from = -1; }
      }
    }
  }
  return path;
}

/** How far a point lies inside the edge of an outcrop, in units (below 0 outside it), where the rock stands clear of the water. */
const edgeOf = (survey, ch, reach) => (x, y) => Math.min((ch.at(x, y) - 0.01) * 14, survey.lie.rocky(x, y) * reach * 0.42 + (coarse(x, y, 1.6, 371) - 0.5) * 1.4);

/**
 * Every outcrop in the box `B` of the chart, each a picture of its own, and a plainer one at half the art's pixels for
 * further out. There are many along a coast, so each is painted (`paint`) with the ground about it, not at once; its
 * picture is cut down to the rock there is, as much of an outcrop may lie under water.
 */
function areas(survey, ch, B) {
  return survey.recipe.outcrops.filter((o) => o.x > B.minX - 20 && o.x < B.maxX + 20 && o.y > B.minY - 20 && o.y < B.maxY + 20).map((o) => {
    const M = o.rx * 1.35, edge = edgeOf(survey, ch, o.ry);
    // The box its rock fills, felt for a unit at a time (its edge wanders less than that between).
    let ax = Infinity, ay = Infinity, bx = -Infinity, by = -Infinity;
    for (let y = o.y - M; y <= o.y + M; y++) for (let x = o.x - M; x <= o.x + M; x++) {
      if (edge(x, y) <= -0.7) continue;
      ax = Math.min(ax, x - 1); bx = Math.max(bx, x + 1); ay = Math.min(ay, y - 1); by = Math.max(by, y + 1);
    }
    if (ax > bx) return null; // wholly under water
    const x0 = ax, y0 = ay, w = 2 * Math.ceil(((bx - ax) * U) / 2), h = 2 * Math.ceil(((by - ay) * U) / 2);
    const fill = async (nw, nh, k, plain, pace) => {
      const sp = new Sprite(nw, nh, 0, 0);
      for (let j = 0; j < nh; j++) {
        for (let i = 0; i < nw; i++) {
          const x = x0 + ((i + 0.5) * k) / U, y = y0 + ((j + 0.5) * k) / U;
          if (edge(x, y) > 0) sp.set(i, j, 'stone', dither(Math.max(0, rubble(x, y, i, j, plain)), i, j));
        }
        await pace();
      }
      return sp.done().cv;
    };
    const area = { cv: null, plain: null, x0, y0, w, h, edge, cx: o.x, cy: o.y, r: M };
    if (survey.recipe.rubble) {
      // Its shape alone, filled from the one patch: no picture of its own.
      let shape = null;
      const inner = (x, y) => Math.min((ch.at(x, y) - 0.01) * 14, survey.lie.rocky(x, y) * o.ry * 0.42);
      return Object.assign(area, { path: () => (shape ??= outline(edge, inner, x0, y0, w, h)), fill: rubblePatch });
    }
    area.paint = async (pace) => {
      area.cv = await fill(w, h, 1, false, pace);
      area.plain = await fill(w / 2, h / 2, 2, true, pace);
    };
    return area;
  }).filter(Boolean);
}

// ---------------------------------------------------------------- the sand
/**
 * How the dunes tell on the sand's tone at a point: long low ridges lying across the wind, winding and forking, in patches,
 * up on the side toward the wind and the sun and down in the lee.
 */
export function dunes(x, y) {
  const here = smooth(0.42, 0.56, fbm(x / 120, y / 120, 381, 2));
  if (!here) return 0;
  const f0 = (x * 0.5 + y * 0.87 + (fbm(x / 62, y / 62, 382, 3) - 0.5) * 46) / 19, f = f0 - Math.floor(f0);
  return here * (f < 0.62 ? 0.15 + f * 1.3 : f < 0.74 ? -1.7 : -1.7 + (f - 0.74) * 6.8);
}

/** How far a point lies from the middle of an oasis, by its ragged edges: under 9 is its pool, to 24 its green. */
const fromPool = (O, x, y) => Math.hypot(x - O.x, (y - O.y) * 1.25) + (fbm(x / 9, y / 9, O.seed, 3) - 0.5) * 15;

/** The colour of the dry ground: a pale beach, then ochre sand with its dunes, the gullies' beds, and green about an oasis. */
function land(site, x, y, h) {
  const { survey } = site, far = h < TOP ? 0 : behind(survey, x, y);
  if (!far) return near(site, x, y, h);
  // An oasis keeps its own ground, however far back it lies.
  const O = survey.recipe.oasis;
  if (O && fromPool(O, x, y) < 24) return near(site, x, y, h);
  return far === 1 ? backAt(x, y) : mix(near(site, x, y, h), backAt(x, y), far);
}

/** The dry ground's colour in the strip of real desert, or everywhere. */
function near({ survey, ch, areas }, x, y, h) {
  const r = survey.recipe, l = lit(ch, x, y) * 9;
  const beach = band('sand', h < 0.035 ? 2.6 : 3.8 + l * 0.3 + (fbm(x / 14, y / 14, 53, 2) - 0.5) * 0.9);
  if (h < TOP - 0.02) return beach;
  // Bare rock, soft: what's seen of it far out, kept under the crisp picture's edge.
  if (!r.rubble && onRock(areas, x, y, -1)) return band('stone', 2);
  const O = r.oasis;
  if (O) {
    const d = fromPool(O, x, y);
    if (d < 9) return band('shoal', d < 6 ? 0.6 : 2);
    if (d < 11) return band('sand', 1.6);
    if (d < 24) return band('grass', 2.7 + (fbm(x / 7, y / 7, O.seed + 1, 2) - 0.5) * 2 - smooth(17, 24, d) * 0.4);
  }
  let t = 3 + (fbm(x / 70, y / 55, 392, 2) - 0.5) * 2.2 + (fbm(x / 13, y / 13, 393, 2) - 0.5) * 0.5;
  const g = survey.lie.gully(x, y);
  if (g > -0.6) {
    // The bank toward the sun lies in its own shade, the far one in the light; between them a pale bed of silt.
    const side = survey.lie.gully(x + SX * 1.5, y + SY * 1.5) - survey.lie.gully(x - SX * 1.5, y - SY * 1.5);
    if (g > 0.3) return band('bed', 1.6 + (fbm(x / 3, y / 9, 394, 2) - 0.5) * 2.4);
    if (g > 0) return band('desert', 2.4 + clamp(side * 9, -2.2, 2.4));
  }
  t += dunes(x, y) * smooth(0.1, 0.14, h) * smooth(0, 3, -g);
  return mix(beach, band('desert', t), smooth(TOP - 0.005, TOP + 0.02, h + (fbm(x / 5, y / 5, 65, 2) - 0.5) * 0.03));
}

/** What stands on it: the blocks of its outcrops, the clumps of palms with their scrub, the oasis, and thin scrub along the gullies. */
function plant({ survey, ch, areas, sprites: { dates, scrub, reeds, blocks } }, put) {
  const r = survey.recipe, B = survey.bounds;
  const dry = (x, y, by = 1.5) => x > B.minX && x < B.maxX && y > B.minY && y < B.maxY && ch.at(x, y) > TOP && !onRock(areas, x, y, by, 4);
  survey.scatter(3.6, r.dunes, (x, y, f, n) => {
    const a = areas.find((k) => Math.hypot(x - k.cx, y - k.cy) < k.r && k.edge(x, y) > 0.6);
    if (!a) return;
    // In heaps, the biggest in the thick of each, with small ones lying about between.
    const heap = fbm(x / 11, y / 11, r.dunes + 1, 2) - 0.45, big = clamp(Math.floor(heap * 22 + (f - 0.5) * 3), 0, Math.min(5, Math.floor(a.edge(x, y))));
    if (f > (big > 3 ? 0.3 : heap > 0 ? 0.6 : 0.14)) return;
    put(x, y, blocks[big + (n % 2) * 6]);
  });
  const spot = (c, k, wide) => {
    // Somewhere in a square about it, thickest in the middle.
    const p = (a) => hash(k, a, c.seed) + hash(k, a + 9, c.seed) - 1;
    return [c.x + p(1) * wide * 1.3, c.y + p(2) * wide];
  };
  for (const c of r.clumps) {
    for (let k = 0; k < c.palms; k++) { const [x, y] = spot(c, k, c.wide); if (dry(x, y)) put(x, y, dates[(c.seed + k) % dates.length]); }
    for (let k = 40; k < 42 + c.palms * 2; k++) { const [x, y] = spot(c, k, c.wide * 1.4); if (dry(x, y)) put(x, y, scrub[(c.seed + k) % scrub.length]); }
  }
  if (r.oasis) {
    const O = r.oasis, off = (x, y) => fromPool(O, x, y);
    for (let k = 0; k < O.palms * 2; k++) { const [x, y] = spot(O, k, 25); if (off(x, y) > 11.5 && off(x, y) < 25 && dry(x, y)) put(x, y, dates[(O.seed + k) % dates.length]); }
    for (let k = 100; k < 150; k++) { const [x, y] = spot(O, k, 24); const d = off(x, y); if (d > 10.5 && dry(x, y)) put(x, y, d < 15 ? reeds[k % 4] : scrub[k % scrub.length]); }
  }
  survey.scatter(9, r.paint.scrub, (x, y, f, n) => {
    const g = survey.lie.gully(x, y);
    if (dry(x, y) && !(r.oasis && fromPool(r.oasis, x, y) < 11) && f < (g > -1.6 && g < 0.2 ? 0.4 : 0.035)) put(x, y, scrub[n % scrub.length]);
  });
}

// Small things on the ground, a few pixels each: a wind ripple (dark, its lit side beneath), a longer one, a stone, a dry tuft.
const RIPPLE = [0, 1, 2, 3].map((k) => ['desert', 2, k, -(k >> 1)]).concat([0, 1, 2].map((k) => ['desert', 5, k + 1, 1 - (k >> 1)]));
const LONG = [0, 1, 2, 3, 4, 5].map((k) => ['desert', 2, k, -(k >> 1)]).concat([0, 1, 2, 3, 4].map((k) => ['desert', 5, k + 1, 1 - (k >> 1)]));
const WASHED = [0, 1, 2, 3].map((k) => ['sand', 3, k, -(k >> 1)]).concat([0, 1, 2].map((k) => ['sand', 5, k + 1, 1 - (k >> 1)]));
const STONE = [['stone', 4, 0, 0], ['stone', 1, 1, 1]], PEBBLE = [['stone', 2, 0, 0]], SHELL = [['white', 4, 0, 0]];
const DRY = [['scrub', 2, 0, 0], ['scrub', 1, -1, 0], ['scrub', 3, 0, -1], ['scrub', 1, 1, 0]];

/** What small thing lies at a point of the desert, close in: ripples on the open sand, stones by the rock and in the gullies. */
function tuft({ survey, areas }, x, y, h, r) {
  if (h < 0.03 || onRock(areas, x, y, 0.8, 4)) return null;
  if (h < TOP) return r > 0.985 ? SHELL : h > 0.06 && r > 0.93 && fbm(x / 18, y / 18, 397, 2) > 0.5 ? WASHED : null;
  const O = survey.recipe.oasis;
  if (O && Math.hypot(x - O.x, y - O.y) < 30) return null;
  if (onRock(areas, x, y, 6, 10)) return r > 0.93 ? STONE : r > 0.85 ? PEBBLE : null;
  const g = survey.lie.gully(x, y);
  if (g > 0) return g < 0.45 ? (r > 0.9 ? STONE : PEBBLE) : r > 0.95 ? STONE : r > 0.88 ? PEBBLE : null;
  if (r > 0.996) return DRY;
  if (r > 0.993) return STONE;
  return fbm(x / 24, y / 24, 396, 2) > 0.47 && r > 0.86 ? (r > 0.95 ? LONG : RIPPLE) : null;
}

/** The desert's look, as `LOOKS` has them. */
export const desert = { sprites, areas, plant, land, tuft, back };
