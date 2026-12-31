// The land: a tropic island lying off the battle, as it's drawn (its heights and rocks are the rules', `chart.js`). Made
// once, when a battle with terrain is set up, by the principles in TERRAIN.md: the chart of heights, one soft picture
// of the ground (a texel a world unit), the list of every tree, palm, bush and rock, bucketed by where it stands, the
// points along the coast where the surf runs, and the island's granite heights. A frame stamps tiles of what doesn't
// move (`TileCache`), then draws the surf, breakers and ripples over them as the sea's crests are drawn.
// The island is made in its own frame (its survey's `bounds`, `chart.js`) and laid beside the deployment zones by an
// offset (`placeIsland`). Each chart code makes its own island; the trees and rocks are painted once a light for all.

import { asleep, woken } from './awake.js';
import { hash, ART_UNIT as U, canvasOf, freshContext, onShortage, retire } from './pixels.js';
import { OPEN, fbm, Chart, AWASH, RIM, SKERRIES, groundSquares, openSea } from './chart.js';
import { inBox } from './util.js';
import { RAMPS, SHADE, word, onRelight } from './palette.js';
import { desert, sands } from './desert.js';
import { allSorts, jungle } from './jungle.js';
import { blocks, graniteBytes, graniteShore, plantGranite } from './granite.js';
import { aegean, limestone, marsh, olives } from './mediterranean.js';
import { faceOf, grows, paintBluff, topOf } from './bluffArt.js';
import { mountainOf, mountainTop, mountainPicture, woodsOf } from './mountainArt.js';
import { LANTERN } from './barbary.js';
import { footOf, paintPlinth } from './masonry.js';
import { Roads } from './roads.js';
import { TownPicture } from './townArt.js';
import { DRAUGHT, MAP, TERRAIN } from './config.js';

export const SX = -0.6, SY = -0.8; // toward the sun across the sea (as `SUN` in pixels.js)
export const SUN3 = (() => { const c = Math.cos(52 * Math.PI / 180), s = Math.sin(52 * Math.PI / 180); return [SX * c, SY * c, s]; })();
export const ISO = 0.35;    // how far up the screen a unit of height is drawn: seen only a little from the south
export const CAST = 0.45;          // a shadow's length on the ground for each unit of height
const TEX = 1;              // world units to a texel of the ground
const EDGE = 0.3;           // share of a tone band blended into the next
const SEEN = 0.3;           // most of the bottom's own colour seen through the shallowest water
/**
 * The sounding line drawn for the captain plotting a course, as plain as the firing arcs: each stroke's width in CSS
 * pixels (the same however the glass is drawn), its colour and strength, a dark hairline under gold (the aground course's); and its dashes.
 */
const SOUNDING = Object.freeze({ strokes: [[4, 'rgb(20, 14, 9)', 0.35], [2, '#ffcf5a', 0.95]], dash: [8, 5] });
const LOT = 8;               // world units a side of the pieces of it asked whether a town covers them
const RUNS_ON = 1600;       // world units a coast is drawn on past what's painted of it, under the wash beyond the map's edge
const BEYOND = 90;          // world units past the map's edge a coast is painted
export const BUCKET = 24;          // world units a side of the squares the sprites are kept in
export const TALL = 14;            // world units: the furthest any sprite's picture reaches from its foot
const FAR_SPRITES = 0.15;   // screen pixels a pixel of art below which the trees, rocks and granite are left off: further than the glass goes, as the ground's colours without them are only blotches

/** How far the surf runs out from the waterline, units: its white line between `run`'s two, the pale one lagging it between `lag`'s; and every tenth of a unit of that, as steps to look for what hides it. */
const SURF = (() => {
  const run = [0.15, 0.95], lag = [1.2, 2.2], steps = [];
  for (const [a, b] of [run, lag]) for (let k = 0; k <= Math.round((b - a) * 10); k++) steps.push(a + k / 10);
  const first = Math.round((run[1] - run[0]) * 10) + 1; // the lagging line's first step
  return { run, lag, steps, first, all: 2 ** steps.length - 1 };
})();

/** Below two screen pixels to a pixel of art, only one of so many of the water's marks is drawn: that far out, each frame has far more shore in sight. */
const THIN = 2;

/** The land's ramps, by the names the painters use, read from the palette in use, so night is moonlit. */
const NAMES = {
  sand: 'beach', grass: 'turf', wood: 'jungle', sap: 'sap', teak: 'teak', fern: 'fern', flame: 'flame', granite: 'granite', felds: 'felds', lichen: 'lichen', reef: 'reef',
  shoal: 'shoal', weed: 'weed', foam: 'foam', plank: 'wood', white: 'white',
  desert: 'desert', stone: 'stone', bed: 'bed', date: 'date', scrub: 'scrub', fruit: 'fire',
  ...Object.fromEntries(['lime', 'limeBed', 'garrigue', 'maquis', 'pine', 'cypress', 'straw', 'schist', 'thorn', 'thyme', 'earth', 'meadow', 'olive', 'vine', 'wheat', 'tufa', 'silt', 'reed', 'plume', 'samphire', 'blush', 'oldrock', 'red', 'tan'].map((n) => [n, n])),
};
const LAND = Object.defineProperties({}, Object.fromEntries(Object.entries(NAMES).map(([k, n]) => [k, { get: () => RAMPS[n] }])));
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 0xff, n & 0xff]; };

const inks = new WeakMap();
/** A ramp's colours as numbers, read once a light: a few of them are wanted for every texel of the ground. */
const inksOf = (ramp) => { let c = inks.get(ramp); if (!c) inks.set(ramp, c = ramp.map(rgb)); return c; };

// ---------------------------------------------------------------- noise, the chart, soft bands
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp01 = (t) => Math.min(1, Math.max(0, t));
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** How the ground is lit at a point: its slope against the way to the sun. */
export function lit(ch, x, y, d = 1.5) {
  return -((ch.at(x + d, y) - ch.at(x - d, y)) * SX + (ch.at(x, y + d) - ch.at(x, y - d)) * SY) / (2 * d);
}

/** A colour `t` of the way up a ramp, in flat bands blended only at their edges, as the sea's soundings are. */
export function band(ramp, t) {
  const r = inksOf(LAND[ramp]);
  t = Math.max(0, Math.min(r.length - 1, t));
  const i = Math.min(r.length - 2, Math.floor(t));
  const f = clamp01((t - i - 0.5) / EDGE + 0.5);
  return mix(r[i], r[i + 1], t - i >= 1 ? 1 : f);
}

// ---------------------------------------------------------------- sprites, painted once
export class Sprite {
  constructor(w, h, ox, oy) {
    Object.assign(this, { w: Math.ceil(w), h: Math.ceil(h), ox: Math.round(ox), oy: Math.round(oy) });
    this.words = new Uint32Array(this.w * this.h);
  }
  set(i, j, ramp, tone) {
    i = Math.round(i); j = Math.round(j);
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return;
    const r = LAND[ramp];
    this.words[j * this.w + i] = word(r[Math.max(0, Math.min(r.length - 1, Math.round(tone)))]);
  }
  has(i, j) { return i >= 0 && j >= 0 && i < this.w && j < this.h && this.words[j * this.w + i] !== 0; }
  done() { this.cv = canvasOf(this.words, this.w, this.h); return this; }
}
export function shadowOf(w, h, ox, oy, inside) {
  const s = new Sprite(w, h, ox, oy);
  const c = word(SHADE);
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) if (inside(i - s.ox, j - s.oy)) s.words[j * s.w + i] = c;
  return s.done();
}

/** A tree seen a little from the south: a heap of clumps, each lit on its own, raised on its trunk. */
export function bakeTree({ r, hc, ramp = 'wood', seed = 1, trunk = true }) {
  const R = r * U, lift = hc * ISO * U;
  const sp = new Sprite(2 * R + 6, 2 * R + lift + 6, R + 3, 2 * R + lift + 3 - R * 0.35);
  const cx = sp.ox, cy = sp.oy - lift;
  const clumps = [{ x: 0, y: 0, r: R * 0.62 }];
  const n = 6 + Math.floor(hash(seed, 0, 1) * 4);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + hash(seed, k, 2) * 0.8;
    const d = R * (0.38 + hash(seed, k, 3) * 0.2);
    clumps.push({ x: Math.cos(a) * d, y: Math.sin(a) * d * 0.9, r: R * (0.36 + hash(seed, k, 4) * 0.16) });
  }
  if (trunk) for (let j = 0; j < lift; j++) for (let i = -1; i <= 1; i++) sp.set(cx + i, sp.oy - j, 'plank', i < 0 ? 2 : i === 0 ? 1 : 0);
  const pick = (dx, dy) => {
    let best = null, z = -1e9;
    for (const c of clumps) {
      const d2 = (dx - c.x) ** 2 + (dy - c.y) ** 2;
      if (d2 >= c.r * c.r) continue;
      const h = Math.sqrt(c.r * c.r - d2) + c.y * 0.25;
      if (h > z) { z = h; best = c; }
    }
    return best;
  };
  for (let j = 0; j < sp.h; j++) for (let i = 0; i < sp.w; i++) {
    const dx = i + 0.5 - cx, dy = j + 0.5 - cy;
    const c = pick(dx, dy);
    if (!c) continue;
    const nx = (dx - c.x) / c.r, ny = (dy - c.y) / c.r, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const l = nx * SUN3[0] + ny * SUN3[1] + nz * SUN3[2];
    let t = l > 0.88 ? 4 : l > 0.62 ? 3 : l > 0.3 ? 2 : l > -0.1 ? 1 : 0;
    if (!pick(dx - 2, dy - 2.5) && l < 0.62 && l > 0.3) t = 3;
    if (t >= 3 && hash(i, j, seed + 5) > 0.93) t++;
    sp.set(i, j, ramp, t);
  }
  sp.done();
  const off = [-SX * hc * CAST * U, -SY * hc * CAST * U];
  const R2 = R + Math.hypot(...off) + 4;
  sp.shadow = shadowOf(2 * R2, 2 * R2, R2, R2, (i, j) => {
    for (const c of clumps) if ((i - off[0] - c.x) ** 2 + (j - off[1] - c.y) ** 2 < c.r * c.r) return true;
    if (!trunk) return false;
    const t = (i * off[0] + j * off[1]) / (off[0] ** 2 + off[1] ** 2);
    return t > 0 && t < 1 && Math.abs(i - t * off[0]) + Math.abs(j - t * off[1]) < 1.3;
  });
  return sp;
}

/**
 * A palm's shadow (`hc` units high, its crown `lean` pixels off its foot, its `fronds` up to `L` long): the trunk a thin
 * line from its foot, the crown each frond laid flat on the ground, narrow and tapering, its leaflets jagged along its
 * edges, with the ground showing between the fronds. A frond's drooping tip stands lower, so its shadow falls a little
 * nearer the trunk's.
 */
export function palmShadow(hc, lean, L, fronds) {
  const off = [-SX * hc * CAST * U, -SY * hc * CAST * U];
  const R2 = L + Math.hypot(...off) + Math.abs(lean) + 6;
  const sh = new Sprite(2 * R2, 2 * R2, R2, R2), dark = word(SHADE);
  const mark = (x, y) => { const i = Math.round(x + sh.ox), j = Math.round(y + sh.oy); if (i >= 0 && j >= 0 && i < sh.w && j < sh.h) sh.words[j * sh.w + i] = dark; };
  const crown = [lean + off[0], off[1]];
  for (let t = 0; t <= 1; t += 0.5 / Math.hypot(...crown)) { mark(crown[0] * t, crown[1] * t); mark(crown[0] * t + 1, crown[1] * t); }
  for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) mark(crown[0] + q, crown[1] + r);
  for (const { a: fa, len } of fronds) {
    const ux = Math.cos(fa), uy = Math.sin(fa);
    for (let st = 0; st <= len * 0.92; st += 0.5) {
      const f = st / len, back = f * f * 0.3;
      const x = crown[0] + ux * st - off[0] * back, y = crown[1] + uy * st - off[1] * back;
      const hw = 1.1 * Math.sin(Math.PI * Math.min(1, f * 1.1)) + (Math.floor(st) % 3 === 0 && f > 0.15 && f < 0.85 ? 1.1 : 0);
      for (let q = -hw; q <= hw; q += 0.5) mark(x - uy * q, y + ux * q);
    }
  }
  return sh.done();
}

/** A palm: a leaning trunk of rings, raising a star of drooping fronds and a knot of coconuts. */
function bakePalm(seed) {
  const hc = 9 + hash(seed, 1, 7) * 3;
  const lean = (hash(seed, 2, 7) - 0.5) * 3.2 * U;
  const lift = hc * ISO * U;
  const L = (3 + hash(seed, 3, 7) * 0.8) * U;
  const W = 2 * L + Math.abs(lean) + 8, H = 2 * L + lift + 8;
  const sp = new Sprite(W, H, W / 2, L + lift + 4);
  const top = [sp.ox + lean, sp.oy - lift];
  for (let s = 0; s <= lift; s++) {
    const f = s / lift;
    const x = sp.ox + lean * f * f, y = sp.oy - s;
    for (let i = -1; i <= 0; i++) sp.set(x + i, y, 'plank', (i < 0 ? 3 : 2) - (s % 4 === 0 ? 1 : 0));
  }
  const n = 7 + Math.floor(hash(seed, 4, 7) * 3);
  const fronds = [];
  for (let k = 0; k < n; k++) fronds.push({ a: (k / n) * Math.PI * 2 + hash(seed, k, 8) * 0.5, len: L * (0.8 + hash(seed, k, 9) * 0.25) });
  fronds.sort((p, q) => Math.sin(p.a) - Math.sin(q.a));
  for (const { a, len } of fronds) {
    const lit = -(Math.cos(a) * SX + Math.sin(a) * SY);
    for (let s = 1; s <= len; s++) {
      const f = s / len;
      const x = top[0] + Math.cos(a) * s, y = top[1] + Math.sin(a) * s * 0.85 + f * f * 0.35 * U * 2.2;
      const w = Math.max(0, Math.round(2.2 * Math.sin(Math.PI * Math.min(1, f * 1.15))));
      for (let q = -w; q <= w; q++) {
        sp.set(x - Math.sin(a) * q, y + Math.cos(a) * q * 0.85, 'grass', 2 + lit * 1.3 + (q === 0 ? 1 : 0) - (Math.abs(q) === w && w > 1 ? 1 : 0) - (f > 0.85 ? 1 : 0));
      }
    }
  }
  for (const [i, j] of [[0, 0], [1, 1], [-1, 1], [0, 2]]) sp.set(top[0] + i, top[1] + j, 'plank', 1 + (i < 0 ? 1 : 0));
  sp.done();
  sp.shadow = palmShadow(hc, lean, L, fronds);
  return sp;
}

/** A solid of height `hgt` units on a footprint: its top raised up the screen, its south faces below it. */
export function bakeSolid(w, h, hgt, inside, top, face) {
  const lift = Math.round(hgt * ISO * U);
  const sp = new Sprite(w + 4, h + lift + 4, w / 2 + 2, h / 2 + lift + 2);
  for (let j = 0; j < sp.h; j++) for (let i = 0; i < sp.w; i++) {
    const dx = i - sp.ox, dy = j - sp.oy;
    if (inside(dx, dy + lift)) { top(sp, i, j, dx, dy + lift); continue; }
    for (let t = 0; t < lift; t++) if (inside(dx, dy + t)) { face(sp, i, j, dx, dy + t, 1 - t / lift); break; }
  }
  sp.done();
  const off = [-SX * hgt * CAST * U, -SY * hgt * CAST * U];
  const R2 = Math.max(w, h) / 2 + Math.hypot(...off) + 4;
  sp.shadow = shadowOf(2 * R2, 2 * R2, R2, R2, (i, j) => {
    for (let t = 0; t <= 1; t += 0.1) if (inside(i - off[0] * t, j - off[1] * t)) return true;
    return false;
  });
  return sp;
}

/** A boulder or a rock awash: a lump, its top broken into lit and shaded facets, its face banded. */
export function bakeRock(r, seed, hgt = r * 0.9, ramp = 'reef', long = 1) {
  const R = r * U;
  const verts = [];
  const n = 7;
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + hash(seed, k, 21) * 0.5; verts.push([Math.cos(a) * R * long * (0.75 + hash(seed, k, 22) * 0.35), Math.sin(a) * R * 0.75 * (0.75 + hash(seed, k, 23) * 0.35)]); }
  const inside = (x, y) => {
    let c = false;
    for (let a = 0, b = n - 1; a < n; b = a++) {
      const [xa, ya] = verts[a], [xb, yb] = verts[b];
      if ((ya > y) !== (yb > y) && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) c = !c;
    }
    return c;
  };
  const sp = bakeSolid(2 * R * long + 2, 2 * R + 2, hgt, inside,
    (sp, i, j, dx, dy) => {
      const a = Math.atan2(dy, dx), d = Math.hypot(dx, dy) / R;
      const k = Math.floor(((a + Math.PI) / (2 * Math.PI)) * 5 + seed) % 5;
      sp.set(i, j, ramp, 3 - (Math.cos(a) * SX + Math.sin(a) * SY) * d * 1.4 + (k % 2) * 0.5);
    },
    (sp, i, j, dx, dy, f) => sp.set(i, j, ramp, 1 + f * 1.2 + ((i + seed) % 5 === 0 ? -0.6 : 0)));
  sp.radius = r;
  return sp;
}

// ---------------------------------------------------------------- the granite heights
// The island's high ground is a flat stretch of bare granite in its own colours, nothing of the grass in it, painted
// once into one picture at the art's own pixels by the sea's principles: pale pink-grey, worn into low whalebacks
// each lit on its sunward side as the sea's swell is, soft bands of tone dithered a pixel at a time where they meet,
// speckled with its crystals (dark mica, pink feldspar, white quartz), split by two sets of straight joints, spotted
// with lichen. Its edge breaks in straight runs, as rock breaks, and changes cleanly to grass.
const MAX_REACH = 55;    // the furthest the rocky ground reaches, world units


/** Noise with straight runs: random heights at the corners of `cell`-unit squares, blended straight across each. */
export function coarse(x, y, cell, seed) {
  const fx = x / cell, fy = y / cell, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
  return (hash(i, j, seed) * (1 - u) + hash(i + 1, j, seed) * u) * (1 - v) + (hash(i, j + 1, seed) * (1 - u) + hash(i + 1, j + 1, seed) * u) * v;
}

/**
 * Where the rocky ground lies: round the island's summit, its reach a bearing (`rOut`), and how far inside its
 * ragged edge a point is (`edge`, world units, below 0 outside), straight runs kinking as the cliffs' edges do.
 */
export function mountainSite(ch, B) {
  let S = null;
  for (let y = B.minY; y < B.maxY; y += 2) for (let x = B.minX; x < B.maxX; x += 2) {
    const h = ch.at(x, y);
    if (!S || h > S.h) S = { x, y, h };
  }
  if (!S || cragAt(S.h, S.x, S.y) <= 0) return null;
  const reach = (a) => {
    let r = 4;
    while (r < MAX_REACH && cragAt(ch.at(S.x + Math.cos(a) * r, S.y + Math.sin(a) * r), S.x + Math.cos(a) * r, S.y + Math.sin(a) * r) > -0.01) r += 1;
    return r;
  };
  const reaches = Array.from({ length: 24 }, (_, k) => reach((k / 24) * Math.PI * 2)).sort((a, b) => a - b);
  const R = Math.max(18, Math.min(36, reaches[12]));
  const rOut = (a) => R * (0.78 + 0.4 * fbm(2 + Math.cos(a) * 1.6, 2 + Math.sin(a) * 1.6, 93, 2));
  const edge = (x, y) => {
    const dx = x - S.x, dy = y - S.y;
    return rOut(Math.atan2(dy, dx)) * 0.8 - 1 + (fbm(x / 9, y / 9, 122, 3) - 0.5) * 14 + (coarse(dx, dy, 3.5, 120) - 0.5) * 6 + (coarse(dx, dy, 1.2, 121) - 0.5) * 1.5 - Math.hypot(dx, dy);
  };
  return { x: S.x, y: S.y, R, rOut, edge };
}

/** The ramp's tone at a pixel, a fraction dithered against the next a pixel at a time, as the sea's patches blend. */
export function dither(t, i, j) {
  const f = t - Math.floor(t);
  return Math.abs(f - 0.5) < 0.12 ? Math.floor(t) + ((i + j) % 2) : Math.round(t);
}


/** Soft bands of tone, as the sea's lie is: 0, 1 or 2 steps, and a half between, dithered, where they meet. */
export function bands(x, y, seed, scale, lo = 0.42, hi = 0.58) {
  const p = fbm(x / scale, y / scale, seed, 2), w = 0.005;
  return p > hi + w ? 2 : p > hi - w ? 1.5 : p > lo + w ? 1 : p > lo - w ? 0.5 : 0;
}

/** How far the granite's whaleback at (x, y) faces the sun (about −1 to 1): the slope of a slow swell toward it. */
function granSlope(x, y) {
  const D = (p, q) => fbm(p / 11, q / 11, 190, 3);
  return (D(x + SX * 0.8, y + SY * 0.8) - D(x - SX * 0.8, y - SY * 0.8)) * 20;
}

/** The granite's tone at (x, y) without its crystals, lichen or joints: its whalebacks and soft bands only. */
function graniteTone(x, y) {
  const slope = granSlope(x, y);
  return 2 + (slope > 0.3 ? 1 : slope < -0.3 ? -1 : 0) + bands(x, y, 191, 9, 0.4, 0.62) * 0.5;
}

/** The granite's pixel at (x, y), (i, j) on the art grid: [ramp, tone]. Its whalebacks are lit on their sunward side. */
function granite(x, y, i, j) {
  const t = graniteTone(x, y);
  const c = hash(i, j, 192);
  if (c < 0.05) return ['granite', Math.max(0, t - 2)]; // mica
  if (c < 0.1) return ['felds', t > 2.5 ? 1 : 0];        // feldspar
  if (c > 0.98) return ['granite', Math.min(5, t + 2)];  // quartz
  if (fbm(x / 2, y / 2, 193, 2) > 0.76 && hash(i >> 1, j >> 1, 194) > 0.45) return ['lichen', hash(i, j, 195) > 0.6 ? 1 : 0];
  return ['granite', Math.round(t * 2) / 2];
}

/** Two sets of joints across the granite: long straight splits, kinking a little, lit on their far walls. */
function joints(site, put) {
  for (let n = 0; n < 26; n++) {
    const set = n % 2, a = 0.35 + set * (Math.PI / 2) + (hash(n, 0, 210) - 0.5) * 0.25;
    let x = site.x + (hash(n, 1, 211) - 0.5) * site.R * 2.2, y = site.y + (hash(n, 2, 212) - 0.5) * site.R * 2.2;
    let dir = a, len = 6 + hash(n, 3, 213) * 18;
    for (let s = 0; s < len; s += 1 / U) {
      if (s % 3 < 1 / U) dir = a + (hash(n, Math.floor(s), 214) - 0.5) * 0.35;
      x += Math.cos(dir) / U; y += Math.sin(dir) / U;
      put(x, y, -2);
      put(x - SX / U, y - SY / U, 1);
    }
  }
}

/** Paint the granite into its picture. */
function paintMountain(site) {
  const M = site.R * 1.2 + 12;
  const x0 = site.x - M, y0 = site.y - M;
  const w = Math.ceil(2 * M * U), h = w;
  const R = new Array(w * h), T = new Float32Array(w * h).fill(NaN);
  const wx = (i) => x0 + (i + 0.5) / U, wy = (j) => y0 + (j + 0.5) / U;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = wx(i), y = wy(j), e = site.edge(x, y);
    if (e <= 0) continue;
    const [r, t] = granite(x, y, i, j);
    R[j * w + i] = r; T[j * w + i] = t;
  }
  joints(site, (x, y, d) => {
    const i = Math.floor((x - x0) * U), j = Math.floor((y - y0) * U), k = j * w + i;
    if (i < 0 || j < 0 || i >= w || j >= h || Number.isNaN(T[k])) return;
    R[k] = 'granite'; T[k] = d < 0 ? 0 : Math.max(T[k], 3);
  });
  const sp = new Sprite(w, h, 0, 0);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const t = T[j * w + i];
    if (!Number.isNaN(t)) sp.set(i, j, R[j * w + i], dither(Math.max(0, Math.min(LAND[R[j * w + i]].length - 1, t)), i, j));
  }
  // A plainer picture for further out, at half the art's pixels: the whalebacks and their bands, nothing smaller.
  const pw = Math.ceil(w / 2), ph = Math.ceil(h / 2), plain = new Sprite(pw, ph, 0, 0);
  for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) {
    const x = x0 + (2 * i + 1) / U, y = y0 + (2 * j + 1) / U;
    if (site.edge(x, y) > 0) plain.set(i, j, 'granite', dither(graniteTone(x, y), i, j));
  }
  return { cv: sp.done().cv, plain: plain.done().cv, x0, y0, w, h, edge: site.edge, cx: site.x, cy: site.y, r: site.R * 1.2 + 10 };
}

/**
 * An area of bare rock (the island's granite, say), if in sight, losing detail as the trees do: crisp with its crystals, lichen and joints while a pixel
 * of art is at least a screen pixel; further out its plainer picture, smoothed, as the trees are; and once the trees
 * are left off, nothing, the soft ground's own rock saying it all.
 */
function drawArea(ctx, cam, m, dpr) {
  const p = cam.scale / U;
  if (p * dpr < FAR_SPRITES) return;
  const a = cam.toScreen(m.x0, m.y0);
  if (a.x > cam.w || a.y > cam.h || a.x + m.w * p < 0 || a.y + m.h * p < 0) return;
  const dev = (v) => Math.round(v * dpr) / dpr;
  ctx.imageSmoothingEnabled = p * dpr < 1;
  if (m.path) {
    // One patch of rubble fills every outcrop, cut to its shape (or a patch to each of its `layers`, laid one on another `by` so many pixels).
    const far = p * dpr < 1;
    for (const { path, fill, by: [i, j] = [0, 0] } of m.layers ?? [m]) {
      const { cv, plain } = fill(), lie = ctx.createPattern(far ? plain : cv, 'repeat');
      const [u, v] = m.phase ?? [0, 0]; // (how far into the patch it begins)
      if (far || u || v) lie.setTransform(new DOMMatrix([far ? 2 : 1, 0, 0, far ? 2 : 1, -u - i, -v - j]));
      ctx.save();
      ctx.translate(dev(a.x), dev(a.y));
      ctx.scale(p, p);
      ctx.translate(i, j);
      ctx.fillStyle = lie;
      ctx.fill(path());
      ctx.restore();
    }
    ctx.imageSmoothingEnabled = false;
    return;
  }
  // (To whole pixels at both ends, so where one picture goes on from another there's no line between them.)
  const x = dev(a.x), y = dev(a.y);
  const wide = dev(a.x + m.w * p) - x, high = dev(a.y + m.h * p) - y, far = p * dpr < 1;
  if (m.stowed) m.stowed.lay(ctx, x, y, wide, high, { x0: 0, y0: 0, x1: cam.w, y1: cam.h }, far); else ctx.drawImage(far ? m.plain : m.cv, x, y, wide, high);
  ctx.imageSmoothingEnabled = false;
}

// ---------------------------------------------------------------- the looks land may have
/**
 * The looks land may have, by the name its recipe gives (`look`; the tropics with none). What a look answers for is what
 * differs from one coast to another; the water, the surf and the tiles are the same for all:
 *   sprites()                    its trees, bushes and rocks, painted at first need: `awash` and `skerries` by their size, and `sheets`, all of them
 *   areas(survey, ch, box)       its areas of bare rock in a box of the chart, each a picture of its own (or, with `paint`, painted later)
 *   plant(site, put)             what stands on it, each handed to `put(x, y, sprite)`
 *   land(site, x, y, h)          the colour of the dry ground at a point `h` high
 *   tuft(site, x, y, h, r)       what small thing lies there, close in: a list of [ramp, tone, i, j], or null
 *                                (`held()`, the bytes of the shapes one keeps, for those that are shapes)
 *   shared()                     the bytes of any patches it lays over and over, if it has some
 * `site` is `{ survey, ch, wet, areas, sprites }`.
 */
export const LOOKS = {
  tropic: { sprites: spritesOf, areas: granites, plant: plantTropics, land: tropicLand, tuft: tropicTuft, shared: graniteBytes },
  get desert() { return desert; }, // (`desert.js`, which paints with this file's own tools, a mainland's...
  get sands() { return sands; },   // ...and its islands';
  get jungle() { return jungle; }, // and `jungle.js`, a mainland's)
  get limestone() { return limestone; }, get aegean() { return aegean; }, get olives() { return olives; }, get marsh() { return marsh; }, // (`mediterranean.js`: mainlands and islands alike)
};

/** Whether a point lies on one of `areas` of rock, or within `by` units of its edge. */
export const onRock = (areas, x, y, by, m = 0) => areas.some((a) => Math.hypot(x - a.cx, y - a.cy) < a.r + m && a.edge(x, y) > -by);

/** The tropic island's bare rock: its granite heights, if it stands high enough to have any, and any at its shore. */
function granites(survey, ch, B) {
  const site = mountainSite(ch, survey.bounds);
  return [...(site ? [paintMountain(site)] : []), ...(survey.recipe.outcrops ? graniteShore(survey, ch, B) : [])];
}

/** The tropics' trees: palms along the top of the beach, the jungle where the ground is wet and bushes where it isn't. */
function plantTropics(site, put) {
  const { survey, ch, wet, areas, sprites: { palms, trees, bushes } } = site;
  if (survey.recipe.outcrops) plantGranite(site, put);
  const seeds = survey.recipe.paint, thick = survey.recipe.wood ?? 1; // (how thick the player has it, against the usual)
  if (!thick) return;
  // The jungle half as thick as it might be, so its floor shows between the crowns.
  survey.scatter(5, seeds.jungle, (x, y, r, n) => {
    const h = ch.at(x, y), m = wet.at(x, y);
    if (h < 0.15 || onRock(areas, x, y, 3, 6)) return;
    if ((m > 0.48 && r < 0.5 * thick) || r < 0.03 * thick) put(x, y, trees[n % trees.length]);
    else if (m <= 0.48 && r < 0.25 * thick) put(x, y, bushes[n % bushes.length]);
  });
  survey.scatter(6.5, seeds.palms, (x, y, r, n) => { const h = ch.at(x, y); if (h > 0.08 && h < 0.17 && r < 0.6 * thick && !(survey.recipe.outcrops && onRock(areas, x, y, 1, 6))) put(x, y, palms[n % palms.length]); });
}

// ---------------------------------------------------------------- building the map
const DRAFT = 8;    // texels to one of the first draft of the ground
/** What each part of making a land comes to beside the rest, for showing how far it's got (`map.made`; a square of the ground goes by its size): near enough its milliseconds on a desktop. And the surf's share of the whole. */
const WORK = { draft: 60, plants: 110, depths: 80, bluffs: 900, forts: 280, surf: 0.17 };
let turns = null; // the way in and out for `tick`'s messages, and who's waiting on one
/** Let whatever's waiting have its turn, a frame if it's time for one. (By a message to itself: a timer set again and again is held back 4 ms each time, which came to a second or more over a port.) */
const turn = () => new Promise((go) => {
  if (!turns) { const { port1, port2 } = new MessageChannel(); turns = { out: port2, waiting: [] }; port1.onmessage = () => turns.waiting.shift()(); }
  turns.waiting.push(go);
  turns.out.postMessage(0);
});
/** ...but no land's made with nobody there to see it: put away, it waits till it's brought out again. */
const tick = async () => { await turn(); if (asleep()) await woken(); };
const SLICE = 12, SLICE_MOST = 40; // milliseconds of making land before a frame is let in, and the most of them where the frames themselves take long
/** A pause for a frame, taken only when the work has run `SLICE` since the last, or as long as that last frame took: where they're slow, the land would be all day about it. */
function pacer() {
  let since = performance.now(), slice = SLICE;
  return async () => {
    const now = performance.now();
    if (now - since < slice) return;
    await tick();
    since = performance.now();
    slice = Math.min(SLICE_MOST, Math.max(SLICE, since - now));
  };
}

// The trees, palms, bushes and rocks, a few of each kind: the same for every tropic island, painted once a light.
let tropics = null;
onRelight(() => { tropics = null; });

/** The sprites every tropic island is planted from, painted at first need. */
function spritesOf() {
  if (tropics) return tropics;
  const palms = Array.from({ length: 8 }, (_, k) => bakePalm(k * 7 + 3));
  const trees = allSorts(true);
  const bushes = Array.from({ length: 4 }, (_, k) => bakeTree({ r: 1.3 + k * 0.25, hc: 1.3, seed: k * 5 + 77, trunk: false, ramp: 'grass' }));
  const awash = AWASH.map((a, k) => bakeRock(a.r, k * 7 + 9, a.hgt, 'reef'));
  const skerries = SKERRIES.map((a, k) => bakeRock(a.r, k * 5 + 2, a.hgt, 'reef'));
  tropics = { palms, trees, bushes, awash, skerries, sheets: [...palms, ...trees, ...bushes, ...awash, ...skerries] };
  return tropics;
}

/**
 * Make the whole map of one island (`survey`, `chart.js`), the plainest of it first so there's something to see at once: the soft ground, a square at a time, those nearest `sight()` (a point of its frame) first;
 * then what's planted on it, its bluffs and its forts, each as it's done; and the surf last of all, once everything that might hide a mark of it is there (left to `map.lap()`, for whoever asks, with `later`).
 * `started(map)` is told as soon as there's a map to draw: until all that's seen in a box is there (`map.ready`), its soft ground is what's drawn. `progress(f, what)` is told how far it's got. Returns the map, and
 * how long each part took. Only what lies in the box `within` is painted.
 */
export async function buildMap(survey, progress = () => {}, { sight = () => ({ x: 0, y: 0 }), started = () => {}, within = null, later = false } = {}) {
  const t0 = performance.now();
  const times = {};
  // Only what lies within the map's edge, and a little beyond it, is painted of a coast: its chart runs on much further.
  const A = survey.bounds, B = within ? { minX: Math.max(A.minX, within.minX), minY: Math.max(A.minY, within.minY), maxX: Math.min(A.maxX, within.maxX), maxY: Math.min(A.maxY, within.maxY) } : A;
  const W = B.maxX - B.minX, H = B.maxY - B.minY, seeds = survey.recipe.paint, look = LOOKS[survey.recipe.look ?? 'tropic'];
  // The chart: the rules' own (`chart.js`), so what's drawn is what a keel will find.
  progress(0, 'Charting the soundings');
  await tick();
  const ch = survey.chart;
  // (Where the tropics' ground is wet, for the jungle; a desert has no use for it.)
  const wet = look === LOOKS.tropic ? new Chart(B.minX, B.minY, W, H, 2) : null;
  if (wet) for (let j = 0; j < wet.ny; j++) for (let i = 0; i < wet.nx; i++) wet.v[j * wet.nx + i] = fbm((B.minX + i * 2) / 35, (B.minY + j * 2) / 35, seeds.wet, 3);
  // A port's town is painted by hands of its own, set to it at once, and is kept through any change of the light.
  const pace = pacer(), high = survey.bluffs.filter((b) => !b.made), plinths = survey.works.filter((p) => p.high || p.recipe.sheer), town = survey.recipe.town ? townFor(survey, plinths) : null;
  if (town) town.painting ??= town.paint(pace);
  // And so are the works before its landward side, once the town's done: they're the last of it anybody looks at, and there are only so many hands.
  const outworks = survey.recipe.outworks ? outworksFor(survey) : null;
  if (outworks) outworks.painting ??= Promise.resolve(town?.painting).then(() => outworks.paint(pace));
  times.chart = performance.now() - t0;

  // The sprites, a few of each kind.
  let t1 = performance.now();
  progress(0, 'Painting the trees');
  await tick();
  const sprites = look.sprites();
  times.sprites = performance.now() - t1;

  // Its bare rock, and what's quickly told of its bluffs and forts, which are painted later: the ground on top of the one, and where nothing grows nor lies about (`site.areas`).
  t1 = performance.now();
  const coral = (x, y) => survey.coral(x, y);
  // What a town's built over from end to end is never seen, so nothing much is worked out there: a square of it at a time (`LOT`), asked once and remembered.
  const lots = new Map(), hidden = (x, y) => {
    if (!town || !inBox(town.box, x, y)) return false;
    const i = Math.floor(x / LOT), j = Math.floor(y / LOT), k = j * 4096 + i;
    if (!lots.has(k)) lots.set(k, town.covers(i * LOT - 3, j * LOT - 3, (i + 1) * LOT + 3, (j + 1) * LOT + 3)); // (and a little round it, as what's beside it is softened with it)
    return lots.get(k);
  };
  const buried = (m) => { for (let y = m.y0; y < m.y0 + m.h / U + LOT; y += LOT) for (let x = m.x0; x < m.x0 + m.w / U + LOT; x += LOT) if (!hidden(x, y)) return false; return true; };
  const bare = look.areas(survey, ch, B).filter((m) => !m.path || !buried(m)), washes = high.map((b) => (b.mountain ? mountainTop(b, survey.works) : topOf(b, survey.recipe.look)));
  /** Whether anything's built at a point, or within `by` units: nothing grows there, nor lies about on the ground. */
  const built = town || survey.works.length ? (x, y, by = 0) => !!town?.on(x, y, by) || !!outworks?.on(x, y, by) || survey.works.some((p) => p.under(x, y) > -by || p.onSteps(x, y, by)) : () => false;
  const roads = survey.recipe.town?.roads ? new Roads(survey.recipe.town.roads, (x, y) => ch.at(x, y) > 0.012 && !built(x, y)) : null;
  const site = { survey, ch, wet, areas: [...bare.filter((m) => m.r > 0), ...high.map((b) => (b.mountain ? mountainOf : faceOf)(b)), ...survey.works.map(footOf)], sprites, hidden };
  const here = (x, y) => x > B.minX && x < B.maxX && y > B.minY && y < B.maxY;
  // What's drawn of them: the rock from the first, each bluff and fort as it's painted, but always one over another in this order.
  const areas = [...bare], faces = high.map(() => []), forts = survey.works.map(() => []);
  const show = () => areas.splice(0, areas.length, ...bare, ...faces.flat(), ...forts.flat());
  times.rock = performance.now() - t1;

  // What stands on it, kept in squares by where it stands, each square's nearest last: palms along the top of the beach, the jungle where the ground is wet, rocks awash in the shallows over the coral, and a few skerries off the reef.
  const items = [], bx = Math.ceil(W / BUCKET), by = Math.ceil(H / BUCKET), buckets = Array.from({ length: bx * by }, () => []);
  // The rocks awash over the coral and the skerries off the reef, where the chart has them (they're solid to a hull).
  const rocks = survey.rocks.filter((rk) => !within || here(rk.x, rk.y)).map((rk) => {
    const of = rk.stone && look === LOOKS.tropic ? blocks() : sprites; // (a tropic island's own are the reef's)
    return { ...rk, sp: of[rk.kind === 'awash' ? 'awash' : 'skerries'][rk.n] };
  });
  const plant = async () => {
    const t1 = performance.now();
    const put = (x, y, sp) => { if ((!within || here(x, y)) && !built(x, y, 2) && !roads?.on(x, y, 1.5) && high.every((b) => grows(b, x, y, sp, sprites.blocks))) items.push({ x, y, sp }); };
    look.plant(site, put);
    for (const b of high) if (b.mountain) woodsOf(b, site, put);
    await pace();
    for (const rk of rocks) items.push({ x: rk.x, y: rk.y, sp: rk.sp });
    for (const l of survey.works.flatMap((p) => p.lanterns)) items.push({ x: l.x, y: l.y, sp: lantern() });
    for (const it of items) {
      const i = Math.floor((it.x - B.minX) / BUCKET), j = Math.floor((it.y - B.minY) / BUCKET);
      if (i >= 0 && j >= 0 && i < bx && j < by) buckets[j * bx + i].push(it);
    }
    for (const b of buckets) b.sort((p, q) => p.y - q.y);
    times.scatter = performance.now() - t1;
  };

  // The ground, blank until it's painted, and in squares on a coast, each on a canvas of its own: nothing's kept for one that's all open sea.
  const gw = Math.ceil(W / TEX), gh = Math.ceil(H / TEX), squares = [];
  /** The canvas of a square of it, made at first need, set to be painted in texels of the whole map. */
  const paperOn = async (sq) => {
    let paper = sq.cv?.getContext('2d');
    while (!paper && !map.dropped) if (!(paper = freshContext(Math.ceil((sq.i1 - sq.i0 + 2 * sq.rim) / sq.coarse), Math.ceil((sq.j1 - sq.j0 + 2 * sq.rim) / sq.coarse)))) { await new Promise((r) => setTimeout(r, GROUND_WAIT)); await woken(); } // (no canvas memory: it's made when there's some)
    if (map.dropped) { if (paper && !sq.cv) retire(paper.canvas); return null; }
    sq.cv = paper.canvas;
    paper.setTransform(1 / sq.coarse, 0, 0, 1 / sq.coarse, (sq.rim - sq.i0) / sq.coarse, (sq.rim - sq.j0) / sq.coarse);
    return paper;
  };
  /** A first draft of the ground, a texel in every `DRAFT` each way and smoothed between: rough, but the whole of the land in its own colours at once, to be painted over. */
  const draft = async () => {
    const w = Math.ceil(gw / DRAFT), h = Math.ceil(gh / DRAFT), data = new Uint8ClampedArray(w * h * 4), step = DRAFT * TEX;
    for (let j = 0; j < h; j++, await pace()) for (let i = 0; i < w; i++) {
      const g = groundAt(look, site, coral, B.minX + (i + 0.5) * step, B.minY + (j + 0.5) * step), k = (j * w + i) * 4;
      if (g) { data[k] = g.c[0]; data[k + 1] = g.c[1]; data[k + 2] = g.c[2]; data[k + 3] = Math.round(255 * g.a); }
    }
    if (map.dropped) return;
    const rough = canvasOf(data, w, h);
    for (const sq of squares) {
      const paper = await paperOn(sq);
      if (!paper) break;
      paper.imageSmoothingEnabled = true;
      paper.drawImage(rough, 0, 0, w * DRAFT, h * DRAFT);
    }
    retire(rough);
  };
  /** Paint a square of the ground. */
  const paintGround = async (sq) => {
    const { i0, j0, i1, j1 } = sq, paper = await paperOn(sq);
    if (!paper) return;
    // Where the ground's all alike its look may have a patch to lay over it whole (`back`), and nothing to work out.
    const patch = look.back?.(site, B.minX + i0 * TEX, B.minY + j0 * TEX, B.minX + i1 * TEX, B.minY + j1 * TEX);
    if (patch) {
      const box = [i0 - sq.rim, j0 - sq.rim, i1 - i0 + 2 * sq.rim, j1 - j0 + 2 * sq.rim];
      paper.clearRect(...box);
      paper.fillStyle = laid(paper, patch, -B.minX / TEX, -B.minY / TEX, 1 / TEX);
      paper.fillRect(...box);
    } else await paintTexels(sq, paper);
    if (map.dropped) return;
    // The ground on its bluffs, over the rest.
    for (const wash of washes) paper.drawImage(wash.cv, (wash.x0 - B.minX) / TEX, (wash.y0 - B.minY) / TEX, wash.cv.width / TEX, wash.cv.height / TEX);
    // The roads that lead away from its town; and the platforms its batteries stand on, all that's seen of them far out.
    if (roads || survey.works.length) {
      paper.save();
      paper.scale(1 / TEX, 1 / TEX);
      paper.translate(-B.minX, -B.minY);
      roads?.wash(paper);
      for (const p of survey.works) if (p.high) { paper.fillStyle = RAMPS[p.of][4]; paper.beginPath(); for (const [x, y] of p.ring) paper.lineTo(x, y); paper.fill(); }
      paper.restore();
    }
    // The rock kept only as a shape (`path`), soft, under its crisp picture and for what's seen of it far out.
    const near = (m) => m.path && !(m.x0 > B.minX + (i1 + sq.rim) * TEX || m.y0 > B.minY + (j1 + sq.rim) * TEX || m.x0 + m.w / U < B.minX + (i0 - sq.rim) * TEX || m.y0 + m.h / U < B.minY + (j0 - sq.rim) * TEX);
    for (const m of bare) {
      if (map.dropped) return;
      if (m.soft === null || !near(m)) continue;
      paper.save();
      paper.translate((m.x0 - B.minX) / TEX, (m.y0 - B.minY) / TEX);
      paper.scale(1 / (U * TEX), 1 / (U * TEX));
      paper.fillStyle = LAND[m.soft?.[0] ?? 'stone'][m.soft?.[1] ?? 2];
      paper.fill(m.path());
      paper.restore();
      await pace();
    }
    // Every shape that lies here worked out now, and the patches they're filled from painted, a step at a time: left till a tile
    // wants them, a rocky shore's held up the frames of a battle a second at a time as the glass came to it.
    for (const m of bare) if (near(m)) for (const l of m.layers ?? [m]) { l.fill(); l.path(); await pace(); }
  };
  /** The same, worked out a texel at a time. */
  const paintTexels = async ({ i0, j0, i1, j1, rim, coarse }, paper) => {
    // (In the square's own pixels, `coarse` texels each way, from (a0, b0), with a few round it to be softened with and thrown away.)
    const wide = paper.canvas.width, deep = paper.canvas.height, over = 4, e = rim ? over : 0, w = wide + 2 * e, h = deep + 2 * e, a0 = i0 - rim - e * coarse, b0 = j0 - rim - e * coarse;
    const data = new Uint8ClampedArray(w * h * 4), plain = new Map(); // (the colour of each lot under the town: one for all of it, till that's painted)
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const x = B.minX + (a0 + (i + 0.5) * coarse) * TEX, y = B.minY + (b0 + (j + 0.5) * coarse) * TEX;
        let g;
        if (hidden(x, y)) { const lot = Math.floor(y / LOT) * 4096 + Math.floor(x / LOT); g = plain.get(lot); if (!g) plain.set(lot, g = groundAt(look, site, coral, x, y)); } else g = groundAt(look, site, coral, x, y);
        if (!g) continue;
        const k = (j * w + i) * 4;
        data[k] = g.c[0]; data[k + 1] = g.c[1]; data[k + 2] = g.c[2]; data[k + 3] = Math.round(255 * g.a);
      }
      await pace();
    }
    if (map.dropped) return; // (its canvas is another's by now)
    soften(data, w, h, coarse > 1 ? 1 : 2);
    paper.putImageData(new ImageData(data, w, h), -e, -e, e, e, wide, deep);
  };

  // What's still to do, in this order, each with the box of the map that waits for it: a draft of the ground, the ground, what's planted and the lines of its depths, the bluffs and the forts.
  const jobs = [], ALL = { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity };
  for (const { box, ...at } of survey.recipe.coast ? groundSquares(survey, B) : [{ i0: 0, j0: 0, i1: gw, j1: gh, rim: 0, coarse: 1, box: { x0: B.minX, y0: B.minY, x1: B.minX + gw * TEX, y1: B.minY + gh * TEX } }]) {
    const sq = { ...at, cv: null };
    squares.push(sq);
    jobs.push({ ...box, work: ((sq.i1 - sq.i0) * (sq.j1 - sq.j0)) / 160, turn: 1, of: 'ground', run: () => paintGround(sq) });
  }
  jobs.push({ ...ALL, turn: 0, of: 'draft', run: draft }, { ...ALL, turn: 2, of: 'plants', run: plant });
  /** A picture to paint and hang in its place among the areas; or cast off, if the map's been given up meanwhile. */
  const hang = async (place, k, painted) => { place[k] = await painted; if (map.dropped) letGo(place[k]); else show(); };
  high.forEach((b, k) => jobs.push({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, turn: 3, of: 'bluffs', run: () => hang(faces, k, b.mountain ? mountainPicture(b, pace, survey.works, (x, y) => survey.chart.at(x, y)) : paintBluff(b, survey.recipe.look, pace, survey.works)) }));
  survey.works.forEach((p, k) => jobs.push({ x0: p.box.x0 - 12, y0: p.box.y0 - 12, x1: p.box.x1 + 12, y1: p.box.y1 + 12, turn: 3, of: 'forts', run: () => hang(forts, k, paintPlinth(p, ch, pace).then((a) => [a])) }));
  jobs.push({ ...ALL, turn: 2, of: 'depths', run: async () => {
    const lines = new Map();
    for (const d of [DRAUGHT.shallow, DRAUGHT.middling, DRAUGHT.deep]) { lines.set(d, contours(ch, -d)); await pace(); }
    map.soundings = lines;
  } });
  const all = jobs.reduce((s, b) => s + (b.work ?? WORK[b.of]), 0) / (1 - WORK.surf); // (what's still to do of it at the start, the surf's share and all)
  let lapping = 0;
  const none = () => pointGrid([], B);
  const map = {
    chart: ch, areas, washes, site, look, town, outworks, roads, built, bounds: B, key: survey.key,
    ground: { squares, x: B.minX, y: B.minY, w: gw, h: gh },
    // A coast runs on past the end of what's painted, which lies beyond the map's edge: its ground is drawn out from there.
    runsOn: survey.recipe.coast ? RUNS_ON : 0,
    // What lies past each edge of it, west, east, north and south (`runOn`): nothing off one that's open sea, a patch of ground laid on past one that's all back country, or else null.
    edges: [[B.minX, B.minY, B.minX + 2, B.maxY], [B.maxX - 2, B.minY, B.maxX, B.maxY], [B.minX, B.minY, B.maxX, B.minY + 2], [B.minX, B.maxY - 2, B.maxX, B.maxY]].map(([x0, y0, x1, y1]) => (openSea(ch, { x0, y0, x1, y1 }) ? false : look.back?.(site, x0, y0, x1, y1) ?? null)),
    buckets, bx, by, items,
    // The line each class of ship takes the ground on, for the captain plotting her course (`drawSoundings`), once they're traced.
    soundings: null,
    /** The surf's marks, none till it's laid, and whether it is (`lapped`). */
    coast: none(), breakers: none(), ripples: none(), foam: none(), lapped: false,
    stats: {
      times, items: 0, coast: 0, ripples: 0, ground: `${gw}×${gh}`,
      /** Megabytes held in its chart, its pictures and its surf. */
      get mb() { return ([map.coast, map.breakers, map.ripples, map.foam].reduce((s, g) => s + g.v.byteLength + g.from.byteLength, 0) + areas.reduce((s, m) => s + (m.path ? 0 : m.stowed ? m.stowed.bytes : m.w * m.h * 4), 0) + ch.v.byteLength + (wet?.v.byteLength ?? 0) + squares.reduce((s, { cv }) => s + (cv ? cv.width * cv.height * 4 : 0), 0)) / 1048576; },
    },
    /** How far it's got, from 0 to 1. */
    get made() { return map.lapped ? 1 : (1 - WORK.surf + WORK.surf * lapping) - jobs.reduce((s, b) => s + (b.work ?? WORK[b.of]), 0) / all; },
    /** Whether all that stands on it is there: everything but the surf. */
    get planted() { return !jobs.length && (!town || town.done) && (!outworks || outworks.done); },
    /** Whether all that's seen in a box of the map is there, but for the surf (past the ends of a coast, what it's drawn from: `runOn`). */
    ready(x0, y0, x1, y1) {
      if (town && !town.ready(x0, y0, x1, y1) || outworks && !outworks.ready(x0, y0, x1, y1)) return false;
      if (!jobs.length) return true;
      const xs = [[x0, x1]], ys = [[y0, y1]];
      if (this.runsOn) { xs.push([2 * B.minX - x1, 2 * B.minX - x0], [2 * B.maxX - x1, 2 * B.maxX - x0]); ys.push([2 * B.minY - y1, 2 * B.minY - y0], [2 * B.maxY - y1, 2 * B.maxY - y0]); }
      return jobs.every((b) => xs.every(([p, q]) => b.x1 <= p || b.x0 >= q) || ys.every(([p, q]) => b.y1 <= p || b.y0 >= q));
    },
    /** Lay the surf: the last thing done. */
    async lap() {
      await (town?.painting);
      await (outworks?.painting);
      if (map.dropped || map.lapped) return;
      const t1 = performance.now(), marks = await surfOf({ survey, map, rocks, within, plinths, told: (f) => { lapping = f; } });
      if (map.dropped) return;
      times.surf = performance.now() - t1;
      times.total += times.surf;
      Object.assign(map, marks, { lapped: true });
      Object.assign(map.stats, { coast: marks.coast.v.length / marks.coast.size, ripples: marks.ripples.v.length / marks.ripples.size });
    },
  };
  started(map);
  while (jobs.length && !map.dropped) {
    progress(map.made, 'Painting the land');
    await tick();
    const at = sight(), off = (b) => Math.max(b.x0 - at.x, 0, at.x - b.x1) + Math.max(b.y0 - at.y, 0, at.y - b.y1);
    const next = jobs.reduce((a, b) => (b.turn < a.turn || (b.turn === a.turn && off(b) < off(a)) ? b : a));
    t1 = performance.now();
    await next.run();
    times[next.of] = (times[next.of] ?? 0) + performance.now() - t1;
    jobs.splice(jobs.indexOf(next), 1);
  }
  map.stats.items = items.length;
  times.total = performance.now() - t0;
  if (!later) { progress(map.made, 'Marking the surf'); await map.lap(); }
  progress(1, 'Ready');
  return map;
}

/**
 * The marks of the water moving over a map (`drawWater`), worked out once everything that stands on it is there: the surf's points along the beach, the breakers' over the outer bank, the ripples' over the shallows
 * and the white water's round the `rocks`. `told(f)` hears how far it's got.
 */
async function surfOf({ survey, map, rocks, within, plinths, told }) {
  const { chart: ch, bounds: B, look, site, town, outworks, buckets, bx, by } = map, pace = pacer(), seeds = survey.recipe.paint;
  const here = (x, y) => x > B.minX && x < B.maxX && y > B.minY && y < B.maxY;
  // Everything that stands is in front of the water behind it, and the water's marks lie only on water: no line of surf,
  // breaker, ripple or white water runs over a rock or a tree's picture (standing up the screen, it covers the water
  // beyond its foot), nor up on dry land. They're drawn live over the tiles, so where each may show is worked out here.
  // They break a pixel short of whatever stands there.
  // (No building's asked whether it hides one: the town is painted by now, so each mark only looks at its own spot in the picture of it.)
  const covered = (x, y) => {
    if (town?.hides(x, y) || outworks?.hides(x, y) || plinths.some((p) => p.under(x, y) > -2 / U)) return true;
    const i0 = Math.floor((x - B.minX - TALL) / BUCKET), i1 = Math.floor((x - B.minX + TALL) / BUCKET);
    const j0 = Math.floor((y - B.minY - TALL) / BUCKET), j1 = Math.floor((y - B.minY + TALL) / BUCKET);
    for (let bj = Math.max(0, j0); bj <= Math.min(by - 1, j1); bj++) for (let bi = Math.max(0, i0); bi <= Math.min(bx - 1, i1); bi++) {
      for (const it of buckets[bj * bx + bi]) {
        const { sp } = it, i = Math.round((x - it.x) * U) + sp.ox, j = Math.round((y - it.y) * U) + sp.oy;
        if (i < -2 || j < -1 || i > sp.w || j > sp.h) continue;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 2; a++) if (sp.has(i + a, j + b)) return true;
      }
    }
    return false;
  };
  // (Asked of the very pixel of art a mark at the point is drawn on, `pen`.)
  const wetAt = (x, y) => ch.at((Math.round(x * U) + 0.5) / U, (Math.round(y * U) + 0.5) / U) < 0 && !covered(x, y);
  const breaks = look.calm ? (x, y) => wetAt(x, y) && !look.calm(site, x, y) : wetAt; // (no surf where a stream runs out through it)
  const clear = (p) => wetAt(p.x, p.y) && !rocks.some((rk) => Math.abs(p.x - rk.x) < 6 && ((p.x - rk.x) / (rk.r + 0.9)) ** 2 + ((p.y - rk.y) / (rk.r * 0.75 + 0.9)) ** 2 < 1);
  // The surf runs out from the waterline and back (`SURF`): where, along its run, each point of it is hidden, a bit a step.
  const coast = [];
  let shown = 0;
  const shore = trace(ch, 0), bank = trace(ch, -0.11);
  let seen = 0;
  for (const p of shore) {
    told((0.35 * seen++) / shore.length);
    if (within && !here(p.x, p.y)) continue;
    p.hid = 0;
    SURF.steps.forEach((d, k) => { const x = p.x + p.nx * d, y = p.y + p.ny * d; if (!breaks(x, y) || !wetAt(x + 1 / U, y)) p.hid |= 1 << k; });
    if (p.hid !== SURF.all && shown++ % 3 === 0) coast.push(p); // (a dash every half unit is enough of a line)
    await pace();
  }
  await pace();
  const breakers = [];
  seen = 0;
  for (const p of bank) { told(0.35 + (0.35 * seen++) / bank.length); if (clear(p) && breaks(p.x, p.y) && wetAt(p.x - p.nx / U, p.y - p.ny / U)) breakers.push(p); await pace(); }
  const maybe = [], ripples = [];
  survey.scatter(2.2, seeds.ripples, (gx, gy, r) => { const x = Math.fround(gx), y = Math.fround(gy), h = ch.at(x, y); if (h < -0.03 && h > -0.24 && r > 0.4) maybe.push({ x, y, r }); });
  seen = 0;
  for (const p of maybe) { told(0.7 + (0.3 * seen++) / maybe.length); if ([-3, -2, -1, 0, 1, 2, 3].every((d) => clear({ x: p.x + d / U, y: p.y }))) ripples.push(p); await pace(); }
  const foamRings = [];
  for (const rk of rocks) for (let k = 0, n = Math.ceil(rk.r * 6 * U); k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const pt = { x: Math.fround(rk.x + Math.cos(a) * (rk.r * 0.95 + 0.5)), y: Math.fround(rk.y + Math.sin(a) * (rk.r * 0.75 + 0.5)), n: hash(k, Math.round(rk.x), 9) };
    if (wetAt(pt.x, pt.y)) foamRings.push(pt); // (only the part of the ring that lies on water)
    await pace();
  }
  // (None within a few units of the edge of what's painted of a mainland, where what stands beyond isn't known.)
  const inside = survey.recipe.coast ? (p) => p.x > B.minX + 4 && p.x < B.maxX - 4 && p.y > B.minY + 4 && p.y < B.maxY - 4 : () => true;
  return {
    coast: pointGrid(coast.filter(inside), B, (p) => [p.x, p.y, p.nx, p.ny, p.f, p.n, p.hid]), breakers: pointGrid(breakers.filter(inside), B, (p) => [p.x, p.y, p.nx, p.ny, p.f, p.g]),
    ripples: pointGrid(ripples.filter(inside), B, (p) => [p.x, p.y, p.r]), foam: pointGrid(foamRings.filter(inside), B, (p) => [p.x, p.y, p.n]),
  };
}

/** The ground at a point: { c: [r, g, b], a }, or null for the open sea (the game's own sea shows there). */
function groundAt(look, site, coral, x, y) {
  const h = site.ch.at(x, y);
  if (h < OPEN) return null;
  if (h < 0) {
    const c = coral(x, y);
    const bottom = mix(band('sand', 3.6 + (fbm(x / 9, y / 9, 52, 2) - 0.5) * 1.4), band('weed', 1.2), smooth(0.58, 0.7, c) * (h > -0.3 ? 1 : 0));
    const sea = water(-h, DRAUGHT.bank, bottom);
    return look.sea?.(site, x, y, h, sea) ?? sea;
  }
  return { c: look.land(site, x, y, h), a: 1 };
}

/** The colour of a tropic island's dry ground: its beach, then grass or the jungle's floor, and its granite heights. */
function tropicLand({ survey, ch, wet, areas: [first] }, x, y, h) {
  const mountain = first?.path ? null : first;
  const l = lit(ch, x, y) * 9;
  const m = wet.at(x, y);
  const sand = band('sand', h < 0.035 ? 2.6 : 3.8 + l * 0.5 + (fbm(x / 14, y / 14, 53, 2) - 0.5) * 0.9);
  if (h < 0.09) return sand;
  const forest = m > 0.48 && h > 0.14 && survey.recipe.wood !== 0;
  const green = forest ? band('wood', 1.6 + l * 0.8) : band('grass', 2.6 + l * 1.3 + (m - 0.5) * 2.2 + (fbm(x / 10, y / 10, 63, 2) - 0.5) * 1.2);
  // The granite heights, soft: the colour the crisp picture of them averages to, its whalebacks lit on their sunward
  // sides, kept a unit inside its edge so the blur stays under the crisp picture. Far out this is all that's drawn.
  const rock = mountain && mountain.edge(x, y) > 1;
  const g = rock ? band('granite', 2.3 + Math.max(-1, Math.min(1, granSlope(x, y))) * 0.7 + (fbm(x / 9, y / 9, 191, 2) - 0.5) * 1.2) : green;
  return mix(sand, g, smooth(0.1, 0.16, h + (fbm(x / 4, y / 4, 65, 2) - 0.5) * 0.06));
}

/** Tufts and flowers on a tropic island's grass, and shells on its sand. */
function tropicTuft({ areas }, x, y, h, r) {
  if (onRock(areas, x, y, 1.5, 8)) return null; // nothing on the stone
  if (h > 0.17) return r > 0.985 ? FLOWER : TUFT;
  return h > 0.03 && h < 0.1 && r > 0.8 ? SHELL : null;
}
const TUFT = [['grass', 4, 0, 0], ['grass', 3, -1, 1], ['grass', 3, 1, 1]], SHELL = [['white', 4, 0, 0]], FLOWER = [...TUFT, ['white', 4, 0, -1]];

/** How far into the bare rock of the heights a point lies (above 0 is rock). */
function cragAt(h, x, y) {
  return h - 0.57 + (fbm(x / 7, y / 7, 61, 3) - 0.5) * 0.3;
}

/**
 * The bottom seen through the water: banded by depth like the soundings, more opaque the shallower. The bands break
 * at the draughts (`DRAUGHT`), so each line on the bank is where a class of ship takes the ground: the ships of the
 * line and frigates inside the first, the sloops, brigs, trawlers, whalers and fluyts the second, the gunboats, galleys and
 * boats the last.
 */
function water(depth, clear, bottom) {
  if (depth >= clear) return null;
  const marks = [clear, DRAUGHT.deep, DRAUGHT.middling, DRAUGHT.shallow, 0];
  // A step of tone where the bank rises out of the open sea and at each draught, blended only over a little of the
  // bands either side.
  let steps = 0;
  for (let k = 0; k < marks.length - 1; k++) {
    const w = EDGE * Math.min(k ? marks[k - 1] - marks[k] : Infinity, marks[k] - marks[k + 1]);
    steps += clamp01((marks[k] - depth) / w + 0.5);
  }
  const s = steps / (marks.length - 1);
  // The sand shows through it at most `SEEN` of the colour, so the shallowest water still reads as water, not beach.
  return { c: mix(band('shoal', 0.5 + s * 3.4), bottom, s * s * SEEN), a: Math.min(1, 0.18 + s * 0.95) };
}

/** Blur the ground a texel or so, weighted by how opaque each texel is, so stretched it shows no steps. */
function soften(data, w, h, times = 2) {
  const n = w * h;
  const pre = new Float32Array(n * 4);
  for (let k = 0; k < n; k++) { const a = data[k * 4 + 3] / 255; pre[k * 4] = data[k * 4] * a; pre[k * 4 + 1] = data[k * 4 + 1] * a; pre[k * 4 + 2] = data[k * 4 + 2] * a; pre[k * 4 + 3] = a; }
  const tmp = new Float32Array(n * 4);
  const pass = (src, dst, dx, dy) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const a = Math.max(0, Math.min(w - 1, i - dx)), b = Math.max(0, Math.min(h - 1, j - dy));
      const c = Math.max(0, Math.min(w - 1, i + dx)), d = Math.max(0, Math.min(h - 1, j + dy));
      const k = (j * w + i) * 4, k0 = (b * w + a) * 4, k1 = (d * w + c) * 4;
      for (let q = 0; q < 4; q++) dst[k + q] = (src[k0 + q] + 2 * src[k + q] + src[k1 + q]) / 4;
    }
  };
  for (let r = 0; r < times; r++) { pass(pre, tmp, 1, 0); pass(tmp, pre, 0, 1); }
  for (let k = 0; k < n; k++) {
    const a = pre[k * 4 + 3];
    data[k * 4 + 3] = Math.round(a * 255);
    if (a > 0) for (let q = 0; q < 3; q++) data[k * 4 + q] = Math.round(pre[k * 4 + q] / a);
  }
}

/**
 * The line where the chart crosses `level`, as a point for every pixel of art along it (marching squares over the
 * chart's cells), each with the way downhill (`nx`, `ny`) and two numbers of its own for where the surf breaks.
 * Drawn a square a point, the line is unbroken, as the lab's surf painted pixel by pixel was. (Rounded as `pointGrid`
 * keeps them, so what's found of where a mark lies is true of the very pixel it's drawn on.)
 */
function trace(ch, level, keep = null) {
  const pts = [];
  const { nx, ny, x0, y0, cell, v } = ch;
  const add = (px, py) => {
    if (keep && !keep(px, py)) return;
    const gx = ch.at(px + 0.5, py) - ch.at(px - 0.5, py), gy = ch.at(px, py + 0.5) - ch.at(px, py - 0.5);
    const g = Math.hypot(gx, gy) || 1;
    pts.push({ x: Math.fround(px), y: Math.fround(py), nx: Math.fround(-gx / g), ny: Math.fround(-gy / g), n: hash(Math.round(px * 2), Math.round(py * 2), 77), f: fbm(px / 9, py / 9, 41, 2), g: fbm(px / 3, py / 3, 44, 2) });
  };
  const cross = [];
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const k = j * nx + i;
    const a = v[k] - level, b = v[k + 1] - level, c = v[k + nx] - level, d = v[k + nx + 1] - level;
    if ((a < 0) === (b < 0) && (a < 0) === (c < 0) && (a < 0) === (d < 0)) continue;
    const X = x0 + i * cell, Y = y0 + j * cell;
    cross.length = 0;
    if ((a < 0) !== (b < 0)) cross.push([X + cell * a / (a - b), Y]);
    if ((b < 0) !== (d < 0)) cross.push([X + cell, Y + cell * b / (b - d)]);
    if ((c < 0) !== (d < 0)) cross.push([X + cell * c / (c - d), Y + cell]);
    if ((a < 0) !== (c < 0)) cross.push([X, Y + cell * a / (a - c)]);
    for (let q = 0; q + 1 < cross.length; q += 2) {
      const [xa, ya] = cross[q], [xb, yb] = cross[q + 1];
      const n = Math.max(1, Math.round(Math.hypot(xb - xa, yb - ya) * U));
      for (let s = 0; s < n; s++) { const t = (s + 0.5) / n; add(xa + (xb - xa) * t, ya + (yb - ya) * t); }
    }
  }
  return pts;
}

/**
 * The chart's line at `level` as whole lines (each a run of points, `pts` x, y in turn, and its `box`), the same
 * crossings `trace` finds in each square of the chart joined end to end: the squares either side of an edge reckon
 * its crossing from the same two heights, so their ends meet exactly.
 */
function contours(ch, level) {
  const { nx, ny, x0, y0, cell, v } = ch;
  const segs = [];
  const cross = [];
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const k = j * nx + i;
    const a = v[k] - level, b = v[k + 1] - level, c = v[k + nx] - level, d = v[k + nx + 1] - level;
    if ((a < 0) === (b < 0) && (a < 0) === (c < 0) && (a < 0) === (d < 0)) continue;
    const X = x0 + i * cell, Y = y0 + j * cell;
    cross.length = 0;
    if ((a < 0) !== (b < 0)) cross.push([X + cell * a / (a - b), Y]);
    if ((b < 0) !== (d < 0)) cross.push([X + cell, Y + cell * b / (b - d)]);
    if ((c < 0) !== (d < 0)) cross.push([X + cell * c / (c - d), Y + cell]);
    if ((a < 0) !== (c < 0)) cross.push([X, Y + cell * a / (a - c)]);
    for (let q = 0; q + 1 < cross.length; q += 2) segs.push([cross[q][0], cross[q][1], cross[q + 1][0], cross[q + 1][1]]);
  }
  // Each end, by where it lies, to the pieces that meet there.
  const key = (x, y) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
  const at = new Map();
  segs.forEach((sg, n) => {
    for (const k of [key(sg[0], sg[1]), key(sg[2], sg[3])]) (at.get(k) ?? at.set(k, []).get(k)).push(n);
  });
  const used = new Uint8Array(segs.length);
  // From the end (x, y) of piece `from`, onward along the pieces joined to it, each point handed to `put`.
  const follow = (x, y, from, put) => {
    for (;;) {
      const next = (at.get(key(x, y)) ?? []).find((n) => n !== from && !used[n]);
      if (next == null) return;
      used[next] = 1;
      const sg = segs[next];
      [x, y] = key(sg[0], sg[1]) === key(x, y) ? [sg[2], sg[3]] : [sg[0], sg[1]];
      put(x, y);
      from = next;
    }
  };
  const lines = [];
  segs.forEach((sg, n) => {
    if (used[n]) return;
    used[n] = 1;
    const back = [], ahead = [];
    follow(sg[0], sg[1], n, (x, y) => back.push(x, y));
    follow(sg[2], sg[3], n, (x, y) => ahead.push(x, y));
    const pts = [];
    for (let m = back.length - 2; m >= 0; m -= 2) pts.push(back[m], back[m + 1]);
    pts.push(sg[0], sg[1], sg[2], sg[3], ...ahead);
    const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (let m = 0; m < pts.length; m += 2) {
      box.minX = Math.min(box.minX, pts[m]); box.maxX = Math.max(box.maxX, pts[m]);
      box.minY = Math.min(box.minY, pts[m + 1]); box.maxY = Math.max(box.maxY, pts[m + 1]);
    }
    lines.push({ pts: Float32Array.from(pts), box });
  });
  return lines;
}

/**
 * Points kept in squares, so a frame finds those on the screen at once: one long list of numbers, `size` a point, as `pack(p)`
 * gives them (a map may have three hundred thousand, and an object apiece came to 30 MB). `from` is where each square's points begin in it.
 */
function pointGrid(pts, B, pack) {
  const bx = Math.ceil((B.maxX - B.minX) / BUCKET), by = Math.ceil((B.maxY - B.minY) / BUCKET);
  const cells = Array.from({ length: bx * by }, () => []);
  for (const p of pts) {
    const i = Math.floor((p.x - B.minX) / BUCKET), j = Math.floor((p.y - B.minY) / BUCKET);
    if (i >= 0 && j >= 0 && i < bx && j < by) cells[j * bx + i].push(p);
  }
  const size = pts.length ? pack(pts[0]).length : 1, from = new Uint32Array(bx * by + 1);
  cells.forEach((c, k) => { from[k + 1] = from[k] + c.length * size; });
  const v = new Float32Array(from[bx * by]);
  cells.forEach((c, k) => c.forEach((p, m) => v.set(pack(p), from[k] + m * size)));
  return { v, from, size, bx, by, B };
}

/** Every point of `grid` within the world box `box` (or one in `some`, the same ones wherever the box lies), handed to `fn` as the list its numbers are in and where they begin. */
function eachIn(grid, box, some, fn) {
  const B = grid.B, step = grid.size * some;
  const i0 = Math.max(0, Math.floor((box.minX - B.minX) / BUCKET)), i1 = Math.min(grid.bx - 1, Math.floor((box.maxX - B.minX) / BUCKET));
  const j0 = Math.max(0, Math.floor((box.minY - B.minY) / BUCKET)), j1 = Math.min(grid.by - 1, Math.floor((box.maxY - B.minY) / BUCKET));
  let n = 0;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    for (let o = Math.ceil(grid.from[j * grid.bx + i] / step) * step, end = grid.from[j * grid.bx + i + 1]; o < end; o += step) { fn(grid.v, o); n++; }
  }
  return n;
}

// ---------------------------------------------------------------- drawing, each frame
/** The world box on the screen, with a margin of `m` units. */
export function viewBox(cam, m = 0) {
  const tl = cam.toWorld(0, 0), br = cam.toWorld(cam.w, cam.h);
  return { minX: tl.x - m, minY: tl.y - m, maxX: br.x + m, maxY: br.y + m };
}

/** The ground: the part of its picture on the screen, stretched smooth. */
export function drawGround(ctx, cam, map) {
  const g = map.ground, box = viewBox(cam, 2);
  const sx = Math.max(0, Math.floor((box.minX - g.x) / TEX)), sy = Math.max(0, Math.floor((box.minY - g.y) / TEX));
  const ex = Math.min(g.w, Math.ceil((box.maxX - g.x) / TEX)), ey = Math.min(g.h, Math.ceil((box.maxY - g.y) / TEX));
  if (map.runsOn) runOn(ctx, cam, map, box);
  if (ex <= sx || ey <= sy) return;
  ctx.imageSmoothingEnabled = true;
  const at = cam.toScreen(g.x, g.y);
  laySquares(ctx, g, at.x, at.y, cam.scale * TEX);
  ctx.imageSmoothingEnabled = false;
}

/**
 * Lay the ground on `ctx`, its corner at (x, y) and `k` to a texel. Each square of it is painted a little past its own edges (`rim`) and cut off at a whole pixel of the canvas, so it's smoothed alike on both
 * sides of a join and none shows.
 */
function laySquares(ctx, g, x, y, k) {
  const { a, d, e, f } = ctx.getTransform(), { width, height } = ctx.canvas, across = (i) => Math.round(a * (x + i * k) + e), down = (j) => Math.round(d * (y + j * k) + f);
  for (const { cv, i0, j0, i1, j1, rim, coarse } of g.squares) {
    const l = across(i0), r = across(i1), t = down(j0), b = down(j1);
    if (!cv || Math.max(l, r) <= 0 || Math.max(t, b) <= 0 || Math.min(l, r) >= width || Math.min(t, b) >= height) continue;
    ctx.save();
    ctx.beginPath(); ctx.rect((l - e) / a, (t - f) / d, (r - l) / a, (b - t) / d); ctx.clip();
    ctx.drawImage(cv, x + (i0 - rim) * k, y + (j0 - rim) * k, cv.width * coarse * k, cv.height * coarse * k);
    ctx.restore();
  }
}

/** A look's patch of ground (`back`) as a fill, repeated from the world's middle, which lies at (ox, oy) on the canvas, `k` of its pixels to a unit (`across` or `down` -1 to turn it over). */
function laid(ctx, patch, ox, oy, k, across = 1, down = 1) {
  const fill = ctx.createPattern(patch.cv, 'repeat');
  fill.setTransform(new DOMMatrix([patch.coarse * k * across, 0, 0, patch.coarse * k * down, ox, oy]));
  return fill;
}

/**
 * A mainland past the ends of what's painted of it, all under the wash beyond the map's edge. Its ground comes over again as if
 * in a looking-glass, so it runs on unbroken (the open sea's part of it is clear). But past an edge that's all back country, laid
 * with the one patch of ground over and over (`edges`), that simply goes on, with whatever of an outcrop lies there.
 */
function runOn(ctx, cam, { ground: g, areas, edges: [west, east, north, south] }, box) {
  const wide = g.w * TEX, high = g.h * TEX, x1 = g.x + wide, y1 = g.y + high, k = cam.scale;
  // Each way it runs on: the end it's turned over about, the span of the world past that, and the patch laid there, if any.
  const across = [{ from: g.x, to: x1 }, west !== false && box.minX < g.x && { at: g.x, from: box.minX, to: g.x, patch: west }, east !== false && box.maxX > x1 && { at: x1, from: x1, to: box.maxX, patch: east }].filter(Boolean);
  const down = [{ from: g.y, to: y1 }, north !== false && box.minY < g.y && { at: g.y, from: box.minY, to: g.y, patch: north }, south !== false && box.maxY > y1 && { at: y1, from: y1, to: box.maxY, patch: south }].filter(Boolean);
  ctx.imageSmoothingEnabled = true;
  for (const X of across) for (const Y of down) {
    if (X.at == null && Y.at == null) continue; // (that's the ground itself)
    const patch = X.patch ?? Y.patch;
    // Turned over about the end it runs on from; but not where the patch itself runs on past that.
    const mx = X.at == null || X.patch ? null : X.at, my = Y.at == null || Y.patch ? null : Y.at;
    ctx.save();
    if (patch) {
      // Lapped a pixel over what's beside it, as below.
      const a = cam.toScreen(X.from, Y.from), b = cam.toScreen(X.to, Y.to), o = cam.toScreen(mx === null ? 0 : 2 * mx, my === null ? 0 : 2 * my);
      ctx.beginPath(); ctx.rect(a.x - 1, a.y - 1, b.x - a.x + 2, b.y - a.y + 2); ctx.clip();
      ctx.fillStyle = laid(ctx, patch, o.x, o.y, k, mx === null ? 1 : -1, my === null ? 1 : -1);
      ctx.fillRect(a.x - 1, a.y - 1, b.x - a.x + 2, b.y - a.y + 2);
      if (mx === null && my === null) for (const m of areas) {
        if (!m.path || m.soft === null || (m.x0 >= g.x && m.y0 >= g.y && m.x0 + m.w / U <= x1 && m.y0 + m.h / U <= y1)) continue;
        const c = cam.toScreen(m.x0, m.y0);
        ctx.save(); ctx.translate(c.x, c.y); ctx.scale(k / U, k / U);
        ctx.fillStyle = LAND[m.soft?.[0] ?? 'stone'][m.soft?.[1] ?? 2]; ctx.fill(m.path());
        ctx.restore();
      }
    } else {
      // Lapped a pixel under what it runs on from, so no hairline of sea shows between them.
      const at = cam.toScreen(mx === null ? g.x : 2 * mx - g.x, my === null ? g.y : 2 * my - g.y);
      if (mx !== null) at.x += mx === x1 ? -1 : 1;
      if (my !== null) at.y += my === y1 ? -1 : 1;
      ctx.translate(at.x, at.y);
      ctx.scale(mx === null ? 1 : -1, my === null ? 1 : -1);
      laySquares(ctx, g, 0, 0, k * TEX);
    }
    ctx.restore();
  }
  ctx.imageSmoothingEnabled = false;
}

/**
 * A pen for crisp marks on the art grid: `dot(path, x, y)` adds the pixel of art under world point (x, y) to `path`, and as
 * many as `n` in a row to the right of it as one bar (far quicker than a square each), snapped to the screen's own pixels. The camera's sums done inline: this runs tens of thousands of times a frame.
 */
function pen(cam, dpr) {
  const p = cam.scale / U, q = Math.max(p, 1 / dpr), k = cam.scale / U;
  const ox = cam.w / 2 + cam.shakeX - cam.x * cam.scale, oy = cam.h / 2 + cam.shakeY - cam.y * cam.scale;
  const side = Math.max(1, Math.round(q * dpr)) / dpr;
  return (path, x, y, n = 1) => {
    const i = Math.round(x * U), j = Math.round(y * U), left = Math.round((i * k + ox) * dpr) / dpr;
    path.rect(left, Math.round((j * k + oy) * dpr) / dpr, n === 1 ? side : Math.round(((i + n - 1) * k + ox) * dpr) / dpr - left + side, side);
  };
}

/**
 * The water's crisp marks, as the sea's crests are drawn: the surf, a thin white line running up the beach and
 * drawing back, with a broken pale line lagging it; the breakers over the outer bank coming and going in broken lengths; the ripples in the shallows; and the white
 * water round the rocks. Each colour is one path, filled once. Returns how many marks were drawn.
 */
export function drawWater(ctx, cam, map, time, dpr) {
  const p = cam.scale / U;                       // CSS pixels a pixel of art
  if (p * dpr < 0.35) return 0;                  // far out the marks would be dust: the soft ground says it all
  const some = p * dpr < 2 ? Math.max(THIN, Math.ceil(1 / (p * dpr))) : 1; // far out, one point in so many: more shore's in sight, and they'd overlap
  const dot = pen(cam, dpr);
  const box = viewBox(cam, 4);
  const paths = { white: new Path2D(), pale: new Path2D(), ripple: new Path2D(), glint: new Path2D() };
  const px = 1 / U;
  let n = 0;
  // The surf on the beach: a thin white line running up the beach and drawing back, a short dash every half unit,
  // and a broken pale one lagging it further out.
  n += eachIn(map.coast, box, some, (v, o) => {
    const x = v[o], y = v[o + 1], nx = v[o + 2], ny = v[o + 3], beat = time * 0.9 + v[o + 4] * 9, hid = v[o + 6];
    const swing = Math.sin(beat);
    const k = Math.round((0.55 + 0.4 * swing - SURF.run[0]) * 10), run = SURF.steps[k];
    if (!(hid >> k & 1)) {
      const path = swing > -0.2 ? paths.white : paths.pale;
      dot(path, x + nx * run, y + ny * run, 2);
    }
    if (v[o + 5] > 0.35) {
      const m = SURF.first + Math.round((1.7 + 0.5 * Math.sin(beat - 1.4) - SURF.lag[0]) * 10), lag = SURF.steps[m];
      if (hid >> m & 1) return;
      dot(paths.pale, x + nx * lag, y + ny * lag, 2);
    }
  });
  // The breakers over the outer bank, rising and falling in broken lengths that run along it.
  n += eachIn(map.breakers, box, some, (v, o) => {
    const high = 0.5 + 0.5 * Math.sin(v[o + 4] * 26 + v[o + 5] * 3 - time * 0.6);
    if (high < 0.55) return;
    dot(high > 0.72 ? paths.white : paths.pale, v[o], v[o + 1]);
    if (high > 0.82) dot(paths.pale, v[o] - v[o + 2] * px, v[o + 1] - v[o + 3] * px);
  });
  // The white water round the rocks.
  n += eachIn(map.foam, box, Math.min(some, THIN), (v, o) => { if (Math.sin(time * 2.1 + v[o + 2] * 20) > -0.4) dot(v[o + 2] > 0.45 ? paths.white : paths.pale, v[o], v[o + 1]); });
  // The ripples, growing, glinting and fading in steps as the sea's crests do.
  if (p * dpr >= 1) {
    const LEN = [1, 3, 5, 3];
    n += eachIn(map.ripples, box, some, (v, o) => {
      const f = Math.floor(time * 4 + v[o + 2] * 40) % 6;
      if (f >= 4) return;
      const L = LEN[f] + (v[o + 2] > 0.85 ? 2 : 0);
      dot(f === 2 ? paths.glint : paths.ripple, v[o] - (L >> 1) * px, v[o + 1], L);
    });
  }
  ctx.fillStyle = LAND.shoal[4]; ctx.fill(paths.ripple);
  ctx.fillStyle = LAND.foam[0]; ctx.fill(paths.glint);
  ctx.fillStyle = LAND.foam[1]; ctx.fill(paths.pale);
  ctx.fillStyle = LAND.foam[2]; ctx.fill(paths.white);
  return n;
}

/** The small things on the ground (tufts, flowers, shells, as its look has them): only close in, where they're more than specks. */
export function drawTufts(ctx, cam, map, dpr) {
  const p = cam.scale / U;
  if (p * dpr < 2) return 0;
  const dev = (v) => Math.round(v * dpr) / dpr;
  const box = viewBox(cam, 2), ch = map.chart, step = 1.1;
  const paths = new Map(); // a path a colour, filled in the order they were first wanted
  let n = 0;
  for (let gy = Math.floor(box.minY / step); gy <= box.maxY / step; gy++) for (let gx = Math.floor(box.minX / step); gx <= box.maxX / step; gx++) {
    const r = hash(gx, gy, 53);
    if (r < 0.8) continue;
    const x = (gx + hash(gx, gy, 51)) * step, y = (gy + hash(gx, gy, 52)) * step;
    const bits = map.look.tuft(map.site, x, y, ch.at(x, y), r);
    if (!bits || map.roads?.on(x, y) || map.built(x, y, 0.6)) continue;
    const s = cam.toScreen(x, y);
    for (const [ramp, tone, di, dj] of bits) {
      const colour = LAND[ramp][tone];
      let path = paths.get(colour);
      if (!path) paths.set(colour, path = new Path2D());
      path.rect(dev(s.x + di * p), dev(s.y + dj * p), dev(p), dev(p));
    }
    n++;
  }
  for (const [colour, path] of paths) { ctx.fillStyle = colour; ctx.fill(path); }
  return n;
}

/** The things with height near enough to show, nearest last. */
function standing(cam, map) {
  const box = viewBox(cam, 12);
  box.maxY += 8;
  const B = map.bounds;
  const i0 = Math.max(0, Math.floor((box.minX - B.minX) / BUCKET)), i1 = Math.min(map.bx - 1, Math.floor((box.maxX - B.minX) / BUCKET));
  const j0 = Math.max(0, Math.floor((box.minY - B.minY) / BUCKET)), j1 = Math.min(map.by - 1, Math.floor((box.maxY - B.minY) / BUCKET));
  const list = [];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const it of map.buckets[j * map.bx + i]) list.push(it);
  return list.sort((a, b) => a.y - b.y);
}

/** Stamp each of `list` (its picture, or with `shadow` its shadow's) at the art grid's scale. */
function stampAll(ctx, cam, list, dpr, shadow) {
  const p = cam.scale / U;
  const dev = (v) => Math.round(v * dpr) / dpr;
  ctx.imageSmoothingEnabled = p * dpr < 1;
  for (const it of list) {
    const sp = shadow ? it.sp.shadow : it.sp;
    if (!sp) continue;
    const s = cam.toScreen(it.x, it.y);
    ctx.drawImage(sp.cv, dev(s.x - sp.ox * p), dev(s.y - sp.oy * p), sp.w * p, sp.h * p);
  }
  ctx.imageSmoothingEnabled = false;
}

// ---------------------------------------------------------------- tiles: the still parts, painted once a zoom
// What doesn't move (the ground, the shadows, the trees and rocks, the tufts) is painted into tiles of the screen's
// own pixels at the scale the glass settles on, and a frame stamps a few dozen of them, however much of the island
// is in sight. The zoom settles on whole steps (a pixel of art one, two, three screen pixels, or far out a half,
// a third...), the same steps the ships are drawn at, so a zoom has one set of tiles, and the tiles go as the ships
// go: crisp at whole steps, smoothed below one. Below one screen pixel a pixel of art the surf would move less than
// a pixel, so it's painted into the tiles too, still; closer in it's drawn live over them. While the player pinches,
// the tiles he had are drawn stretched, and new ones are painted once the glass settles.
const TILE = 256;       // screen pixels a side
const PAINT_MS = 5;     // milliseconds a frame may spend painting tiles
const TILE_WAIT = 30;   // frames without a new tile, once there was no canvas memory for one
const GROUND_WAIT = 1000; // milliseconds before an island's ground is tried for again, for the same want
const UNDER = 0.5;       // screen pixels to a unit of the squares kept of a whole mainland, to show for an instant where a sharper one's still to be painted (20 or so of them at most, and part of those below)
const TILES_KEPT = 96;  // tiles kept, of every island together, the oldest painted over first (24 MB)

// What every island's tiles share: the clock they're seen by (a tick a frame), the canvases put by to paint again,
// a scratch canvas for the shadows, the caches themselves, so `TILES_KEPT` holds for a sea of islands as for one, and
// the tick before which no new tile is tried for (`again`), canvas memory having run out.
const pool = { clock: 0, spare: [], scratch: null, caches: new Set(), again: 0 };
// Out of canvas memory: every tile out of sight is given up, and the canvases put by. Those seen this frame or the last are kept.
onShortage(() => {
  for (const cache of pool.caches) for (const [key, t] of cache.tiles) {
    if (!t.cv || t.used >= pool.clock - 1) continue;
    cache.tiles.delete(key);
    t.cv.width = 0;
  }
  for (const cv of pool.spare.splice(0)) cv.width = 0;
});

/** The camera's sums, for one tile of the map at one scale: what the painters above need of a camera. */
class TileLook {
  constructor(x0, y0, scale, dpr) {
    const w = TILE / dpr;
    Object.assign(this, { scale, w, h: w, shakeX: 0, shakeY: 0, x: x0 + w / (2 * scale), y: y0 + w / (2 * scale) });
  }
  toScreen(x, y) { return { x: (x - this.x) * this.scale + this.w / 2, y: (y - this.y) * this.scale + this.h / 2 }; }
  toWorld(px, py) { return { x: (px - this.w / 2) / this.scale + this.x, y: (py - this.h / 2) / this.scale + this.y }; }
}

/** What a tile's kept by: the scale it's painted at, and which it is. */
const keyOf = (L, dpr, tx, ty) => `${L},${dpr}:${tx}:${ty}`;

export class TileCache {
  /** Tiles of `map`, painted on canvases from the pool every island's tiles share. */
  constructor(map) {
    Object.assign(this, { map, tiles: new Map(), level: 0, dpr: 0, painted: 0, was: [], whole: false });
    pool.scratch ??= freshContext(TILE, TILE);
    pool.caches.add(this);
  }

  /** Forget every tile (a layer turned on or off), keeping their canvases to paint again. */
  clear() {
    for (const t of this.tiles.values()) if (t.cv) pool.spare.push(t.cv);
    this.tiles.clear();
    this.was = [];
    this.whole = false;
  }

  /** Give up its tiles for good (its island no longer in play): a few canvases kept to paint again, the rest freed. */
  dispose() {
    this.clear();
    pool.caches.delete(this);
    for (const cv of pool.spare.splice(16)) cv.width = 0;
  }

  /** Whether the surf is painted into the tiles at this scale, rather than drawn live. */
  frozen(dpr) { return (this.level * dpr) / U < 0.999; }

  get count() { return [...this.tiles.values()].filter((t) => t.cv).length; }

  /**
   * Draw the tiles over the screen, painting those missing for up to `budget` ms; any still missing is
   * laid from the tiles of a scale before this one, stretched, or drawn live if there are none, so nothing is ever blank, and nothing
   * that stands there goes and comes back as the glass is drawn in or out. `opts` says which layers to paint. Returns { drawn, missing, painted }.
   */
  draw(ctx, cam, dpr, opts, budget = PAINT_MS) {
    // The scale they're painted at: where the glass will settle, held while the player pinches.
    const to = cam.zoomHeld > 0 && this.level ? this.level : cam.goal.scale;
    if (to !== this.level || dpr !== this.dpr) {
      if (this.level) this.was = [{ L: this.level, dpr: this.dpr }, ...this.was].filter((w) => w.L !== to || w.dpr !== dpr).slice(0, 3); // (the last first)
      Object.assign(this, { level: to, dpr });
    }
    const L = this.level, S = TILE / (L * dpr);
    const box = viewBox(cam, 0);
    const tx0 = Math.floor(box.minX / S), tx1 = Math.floor(box.maxX / S);
    const ty0 = Math.floor(box.minY / S), ty1 = Math.floor(box.maxY / S);
    const k = cam.scale / L, exact = Math.abs(k - 1) < 1e-3, side = TILE * k;
    const o = cam.toScreen(0, 0), ox = o.x * dpr, oy = o.y * dpr;
    const t0 = performance.now(), blank = [];
    let drawn = 0, missing = 0, painted = 0;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = !exact || (L * dpr) / U < 1;
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const key = keyOf(L, dpr, tx, ty);
      let t = this.tiles.get(key);
      if (!t && pool.clock >= pool.again && performance.now() - t0 < budget && this.map.ready(tx * S - TALL, ty * S - TALL, (tx + 1) * S + TALL, (ty + 1) * S + TALL)) { t = this.#paint(key, tx * S, ty * S, L, dpr, opts); if (t) painted++; }
      if (t?.dry && this.map.lapped) { if (performance.now() - t0 < budget) this.#wet(t, tx * S, ty * S, L, dpr); else missing++; }
      const x = Math.round(ox + tx * side), y = Math.round(oy + ty * side);
      const w = Math.round(ox + (tx + 1) * side) - x, h = Math.round(oy + (ty + 1) * side) - y;
      if (t) {
        t.used = pool.clock;
        if (t.cv) { ctx.drawImage(t.cv, x, y, w, h); drawn++; }
        continue;
      }
      missing++;
      if (opts.ground) {
        ctx.save();
        ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
        ctx.imageSmoothingEnabled = true;
        if (!this.#stretched(ctx, cam, dpr, tx * S, ty * S, S)) blank.push([x, y, w, h]);
        ctx.restore();
      }
    }
    if (blank.length) { // (all of them at one laying of the ground: a screenful of them, each laying it for itself, held up the painting of it)
      ctx.save();
      ctx.beginPath(); for (const [x, y, w, h] of blank) ctx.rect(x, y, w, h); ctx.clip();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawGround(ctx, cam, this.map);
      ctx.restore();
    }
    ctx.restore();
    ctx.imageSmoothingEnabled = false;
    if (!missing && !painted) this.#lookUnder(opts);
    this.painted += painted;
    this.#trim();
    return { drawn, missing, painted };
  }

  /** Lay the square whose corner is world (x0, y0), `S` units a side, from tiles painted at another scale, stretched: the last scale that has the whole of it. False if none has. */
  #stretched(ctx, cam, dpr, x0, y0, S) {
    for (const w of [...this.was, { L: UNDER, dpr: 1 }].sort((a, b) => (a.L === UNDER) - (b.L === UNDER))) {
      const s = TILE / (w.L * w.dpr), found = [];
      for (let ty = Math.floor(y0 / s); ty * s < y0 + S; ty++) for (let tx = Math.floor(x0 / s); tx * s < x0 + S; tx++) found.push([this.tiles.get(keyOf(w.L, w.dpr, tx, ty)), tx, ty]);
      if (!found.every(([t]) => t)) continue; // (never two scales one over the other: the shallows are half clear, and would show twice as deep)
      const o = cam.toScreen(0, 0), at = (v, from) => Math.round((from + v * s * cam.scale) * dpr);
      for (const [t, tx, ty] of found) {
        t.used = pool.clock;
        if (t.cv) ctx.drawImage(t.cv, at(tx, o.x), at(ty, o.y), at(tx + 1, o.x) - at(tx, o.x), at(ty + 1, o.y) - at(ty, o.y));
      }
      return true;
    }
    return false;
  }

  /** Paint one more of the squares kept of the whole of a mainland (`UNDER`), if there's one to do: when there's nothing else to paint. */
  #lookUnder(opts) {
    const { bounds: B, runsOn } = this.map, S = TILE / UNDER;
    if (!runsOn || this.whole) return;
    for (let ty = Math.floor(B.minY / S); ty * S < B.maxY; ty++) for (let tx = Math.floor(B.minX / S); tx * S < B.maxX; tx++) {
      const key = keyOf(UNDER, 1, tx, ty);
      if (this.tiles.has(key)) continue;
      if (pool.clock < pool.again || !this.map.ready(tx * S - TALL, ty * S - TALL, (tx + 1) * S + TALL, (ty + 1) * S + TALL)) return;
      const t = this.#paint(key, tx * S, ty * S, UNDER, 1, opts);
      if (t) t.keep = true;
      return;
    }
    this.whole = true;
  }

  /** Paint the tile whose corner is world (x0, y0) at scale L; open sea gets no canvas. Null if there's no canvas memory for one. */
  #paint(key, x0, y0, L, dpr, opts) {
    const S = TILE / (L * dpr);
    if (this.#open(x0, y0, S)) { const t = { cv: null, used: pool.clock }; this.tiles.set(key, t); return t; }
    const c = pool.spare.pop()?.getContext('2d') ?? freshContext(TILE, TILE);
    if (!c) { pool.again = pool.clock + TILE_WAIT; return null; }
    const cv = c.canvas;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, TILE, TILE);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.imageSmoothingEnabled = false;
    const look = new TileLook(x0, y0, L, dpr);
    const map = this.map;
    if (opts.ground) drawGround(c, look, map);
    if (opts.ground) for (const m of map.areas) drawArea(c, look, m, dpr);
    if (opts.ground) map.roads?.draw(c, look, dpr, viewBox(look, 1));
    const list = opts.sprites ? standing(look, map) : [];
    const sc = pool.scratch ??= freshContext(TILE, TILE);
    for (const works of [map.outworks, map.town]) if (works && sc) this.#townShade(works, c, sc, look, dpr);
    if (sc && opts.sprites && opts.shadows && (L * dpr) / U >= FAR_SPRITES) {
      // The shadows, laid only where there's ground to fall on (the tile's own pixels mask them), then darkening it.
      sc.setTransform(1, 0, 0, 1, 0, 0);
      sc.globalCompositeOperation = 'source-over';
      sc.clearRect(0, 0, TILE, TILE);
      sc.setTransform(dpr, 0, 0, dpr, 0, 0);
      stampAll(sc, look, list, dpr, true);
      sc.setTransform(1, 0, 0, 1, 0, 0);
      sc.globalCompositeOperation = 'destination-in';
      sc.drawImage(cv, 0, 0);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'multiply';
      c.drawImage(sc.canvas, 0, 0);
      c.globalCompositeOperation = 'source-over';
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (opts.tufts) drawTufts(c, look, map, dpr);
    if (opts.water && (L * dpr) / U < 0.999) drawWater(c, look, map, 0, dpr);
    map.outworks?.lay(c, look, dpr);
    map.town?.lay(c, look, dpr);
    if (opts.sprites && (L * dpr) / U >= FAR_SPRITES) stampAll(c, look, list, dpr, false);
    const t = { cv, used: pool.clock, dry: opts.water && !map.lapped && this.frozen(dpr) }; // (its surf is laid on it when there is some)
    this.tiles.set(key, t);
    return t;
  }

  /** Lay the surf on a tile painted before there was any, its corner world (x0, y0), at scale L: it lies nowhere that anything stands, so it may as well go on last. */
  #wet(t, x0, y0, L, dpr) {
    const c = t.cv.getContext('2d');
    c.globalCompositeOperation = 'source-over';
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawWater(c, new TileLook(x0, y0, L, dpr), this.map, 0, dpr);
    t.dry = false;
  }

  /** The shadow of a `town`, or of its outworks: darkening the ground, and a wash over open water, where the tile is clear. */
  #townShade(town, c, sc, look, dpr) {
    const a = look.toWorld(0, 0), b = look.toWorld(look.w, look.h);
    if (b.x < town.box.x0 || a.x > town.box.x1 || b.y < town.box.y0 || a.y > town.box.y1) return;
    const fresh = () => { sc.setTransform(1, 0, 0, 1, 0, 0); sc.globalCompositeOperation = 'source-over'; sc.clearRect(0, 0, TILE, TILE); sc.setTransform(dpr, 0, 0, dpr, 0, 0); };
    fresh();
    town.lay(sc, look, dpr, 'land');
    sc.setTransform(1, 0, 0, 1, 0, 0);
    sc.globalCompositeOperation = 'destination-in';
    sc.drawImage(c.canvas, 0, 0);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'multiply';
    c.drawImage(sc.canvas, 0, 0);
    fresh();
    town.lay(sc, look, dpr, 'sea');
    c.globalCompositeOperation = 'destination-over';
    c.drawImage(sc.canvas, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** Whether a tile is all open sea: no ground under it and nothing standing in it. */
  #open(x0, y0, S) {
    const B = this.map.bounds, on = this.map.runsOn;
    if (x0 + S < B.minX - on || y0 + S < B.minY - on || x0 > B.maxX + on || y0 > B.maxY + on) return true;
    const m = 14; // the reach of a sprite's crown or shadow into the next tile
    for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) {
      if (this.map.chart.at(x0 - m + ((S + 2 * m) * i) / 8, y0 - m + ((S + 2 * m) * j) / 8) > -0.45) return false;
    }
    return true;
  }

  /**
   * Paint over the tiles longest unseen, of every island's caches together, past `TILES_KEPT`; never one seen this
   * frame, nor one of the whole mainland's (`UNDER`).
   */
  #trim() {
    const live = [];
    let most = TILES_KEPT;
    for (const cache of pool.caches) for (const [key, t] of cache.tiles) if (t.keep) most -= t.cv ? 1 : 0; else if (t.cv) live.push([cache, key, t]);
    if (live.length > most) {
      live.sort((a, b) => a[2].used - b[2].used);
      for (const [cache, key, t] of live.slice(0, live.length - most)) {
        if (t.used === pool.clock) break;
        cache.tiles.delete(key);
        if (pool.spare.length < 16) pool.spare.push(t.cv); else t.cv.width = 0;
      }
    }
    // Open-sea markers cost nothing but a key; drop them now and then.
    if (this.tiles.size > 4000) for (const [key, t] of this.tiles) if (!t.cv && t.used < pool.clock - 600) this.tiles.delete(key);
  }
}

// ---------------------------------------------------------------- the island in a battle
const LAYERS = { ground: true, sprites: true, shadows: true, tufts: true, water: true };

/** The camera seen from the island's own frame: the island lies `dx`, `dy` off it in the world. */
class Shifted {
  constructor(cam, dx, dy) { Object.assign(this, { cam, dx, dy }); }
  get x() { return this.cam.x - this.dx; }
  get y() { return this.cam.y - this.dy; }
  get scale() { return this.cam.scale; }
  get goal() { return this.cam.goal; }
  get zoomHeld() { return this.cam.zoomHeld; }
  get w() { return this.cam.w; }
  get h() { return this.cam.h; }
  get shakeX() { return this.cam.shakeX; }
  get shakeY() { return this.cam.shakeY; }
  toScreen(x, y) { return this.cam.toScreen(x + this.dx, y + this.dy); }
  toWorld(px, py) { const p = this.cam.toWorld(px, py); return { x: p.x - this.dx, y: p.y - this.dy }; }
}

// Each island is made once a light, at first need, and kept while it's in play (by its survey's `key`): one at a time,
// the nearest to what the player's looking at first, as a sea full of shoals made all at once would hold up the frames.
const built = new Map();     // key -> { map, tiles } once made
const building = new Map();  // key -> the promise of it while it's being made
const waiting = new Map();   // key -> { survey, x, y } of those still to be made, and where each lies
const eye = { x: 0, y: 0 };  // where the player's looking
const towns = new Map();     // key -> the picture of a port's town, which is the same by day and by night, so it's kept when the light changes
/** The picture of the town on `survey`, with room left for the platforms its batteries stand on. */
function townFor(survey, plinths) {
  if (!towns.has(survey.key)) towns.set(survey.key, new TownPicture(survey.recipe.town, plinths));
  return towns.get(survey.key);
}
/** The same of the works before it on its landward side: nothing else is built about them. */
function outworksFor(survey) {
  const key = `${survey.key} outworks`;
  if (!towns.has(key)) towns.set(key, new TownPicture(survey.recipe.outworks, []));
  return towns.get(key);
}
/** The lantern that stands by the gates of a port's batteries, painted once a light. */
let post = null;
onRelight(() => { post = null; });
function lantern() {
  if (post) return post;
  post = new Sprite(4, 12, 1, 11);
  for (const [x, y, ramp, tone] of LANTERN) post.words[(y + 11) * post.w + x + 1] = word(RAMPS[ramp][tone]);
  return post.done();
}
onRelight(() => {
  for (const b of built.values()) { b.tiles.dispose(); retireMap(b.map); }
  built.clear();
  building.clear();
  waiting.clear();
});

/** Hand a made island's own canvases back (`retire`), its ground and any areas of rock. */
function retireMap(map) {
  map.dropped = true; // (nothing more of it's to be painted)
  for (const { cv } of map.ground.squares) retire(cv);
  letGo(map.areas);
  for (const { cv } of map.washes) retire(cv);
}
/** The same for some areas' pictures. */
function letGo(areas) { for (const m of areas) for (const cv of [m.cv, m.plain]) if (cv) retire(cv); }

/** Give up every island made but those of `keys` (the islands now in play), their canvases freed or put by. */
function keepOnly(keys) {
  for (const [key, b] of built) {
    if (keys.has(key)) continue;
    b.tiles.dispose();
    retireMap(b.map);
    built.delete(key);
  }
  for (const [key, t] of towns) if (!keys.has(key.replace(/ outworks$/, ''))) { t.stop(); towns.delete(key); }
  for (const list of [building, waiting]) for (const key of list.keys()) if (!keys.has(key)) list.delete(key);
}

/** Have an island (`survey`, laid `dx`, `dy` off) made in the light in use, if it isn't made, being made or waiting its turn. */
function make({ key, survey, dx, dy }) {
  const B = survey.bounds;
  if (built.has(key) || building.has(key) || waiting.has(key)) return;
  waiting.set(key, { key, survey, dx, dy, x: dx + (B.minX + B.maxX) / 2, y: dy + (B.minY + B.maxY) / 2 });
  makeNext();
}

/** Make the waiting island nearest where the player's looking, unless one is being made (a second or so, a step at a time between frames); and once they're all made, lay the surf on each. */
function makeNext() {
  if (building.size) return;
  if (!waiting.size) {
    const next = [...built].find(([, { map }]) => !map.lapped);
    if (!next) return;
    const [key, { map }] = next, job = map.lap().then(() => { if (building.get(key) === job) { building.delete(key); makeNext(); } });
    building.set(key, job);
    return;
  }
  const off = (w) => (w.x - eye.x) ** 2 + (w.y - eye.y) ** 2;
  const { key, survey, dx, dy } = [...waiting.values()].reduce((a, b) => (off(b) < off(a) ? b : a));
  waiting.delete(key);
  const R = MAP.half + BEYOND, within = survey.recipe.coast ? { minX: -R - dx, minY: -R - dy, maxX: R - dx, maxY: R - dy } : null;
  const put = (map) => { if (building.get(key) === job) built.set(key, { map, tiles: new TileCache(map) }); else map.dropped = true; };
  const job = buildMap(survey, undefined, { sight: () => ({ x: eye.x - dx, y: eye.y - dy }), started: put, within, later: true }).then((map) => {
    if (building.get(key) !== job) { if (!map.dropped) retireMap(map); return; }
    if (!built.has(key)) put(map);
    building.delete(key);
    makeNext();
  });
  building.set(key, job);
}

/**
 * The land in one battle, as it's drawn: one island (`Island`, chart.js) or a sea of them (`Archipelago`), each
 * lying where the rules have it.
 */
export class Land {
  constructor(island) {
    this.isles = (island.isles ?? [island]).map(({ dx, dy, survey }) => ({ dx, dy, survey, key: survey.recipe.coast ? `${survey.key} ${dx} ${dy}` : survey.key })); // (a coast is painted to where it lies)
    this.missing = 0;
    keepOnly(new Set(this.isles.map((i) => i.key)));
    for (const i of this.isles) make(i);
  }

  /**
   * The line a ship drawing `draught` takes the ground on, round every island and shoal in sight: a dashed
   * gold, like a sounding pencilled on the chart, for the captain plotting her course (the course itself turns the
   * same gold where it crosses). Smooth, like the course and the arcs, not pixel art.
   */
  drawSoundings(ctx, cam, draught) {
    const box = viewBox(cam, 2);
    ctx.save();
    ctx.setLineDash(SOUNDING.dash);
    ctx.lineJoin = 'round';
    for (const { dx, dy, key } of this.isles) {
      const lines = built.get(key)?.map.soundings;
      if (!lines) continue;
      // The class's line (a ship's draught is always her class's).
      let best = null;
      for (const d of lines.keys()) if (best == null || Math.abs(d - draught) < Math.abs(best - draught)) best = d;
      const ox = cam.w / 2 + cam.shakeX + (dx - cam.x) * cam.scale, oy = cam.h / 2 + cam.shakeY + (dy - cam.y) * cam.scale, k = cam.scale;
      ctx.beginPath();
      for (const { pts, box: b } of lines.get(best)) {
        if (b.maxX + dx < box.minX || b.minX + dx > box.maxX || b.maxY + dy < box.minY || b.minY + dy > box.maxY) continue;
        ctx.moveTo(pts[0] * k + ox, pts[1] * k + oy);
        for (let m = 2; m < pts.length; m += 2) ctx.lineTo(pts[m] * k + ox, pts[m + 1] * k + oy);
      }
      for (const [width, colour, alpha] of SOUNDING.strokes) {
        ctx.lineWidth = width;
        ctx.strokeStyle = colour;
        ctx.globalAlpha = alpha;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /**
   * What painting it has cost: `painted`, the milliseconds each island took from first to last, frames between and all,
   * together; `done`, whether there's none still to paint, the surf and all; and `mb`, the megabytes held in charts, pictures and tiles as it lies.
   */
  get cost() {
    let painted = 0, mb = 0;
    const looks = new Set();
    for (const { map } of new Set(this.isles.map((i) => built.get(i.key)).filter(Boolean))) {
      painted += map.stats.times.total ?? 0;
      mb += map.stats.mb + ((map.town?.bytes ?? 0) + (map.outworks?.bytes ?? 0)) / 1048576 + map.areas.reduce((s, m) => s + (m.held?.() ?? 0), 0) / 1048576;
      looks.add(map.look);
    }
    const bytes = (sp) => sp.w * sp.h * 4 + (sp.shadow ? bytes(sp.shadow) : 0);
    for (const look of looks) mb += (look.sprites().sheets.reduce((s, sp) => s + bytes(sp), 0) + (look.shared?.() ?? 0)) / 1048576;
    let tiles = pool.spare.length;
    for (const cache of pool.caches) tiles += cache.count;
    return { painted, done: this.made === 1, mb: mb + TERRAIN.sundries + (tiles * TILE * TILE * 4) / 1048576 };
  }

  /** The painted maps of its islands, those that are ready, each with where it lies. */
  get maps() { return this.isles.flatMap(({ dx, dy, key }) => { const b = built.get(key); return b ? [{ dx, dy, map: b.map }] : []; }); }

  /** The lights that burn ashore by night, in the world: `up`, how high each hangs, and `reach`, how far it throws, in units. */
  get lamps() {
    return (this.lit ??= this.isles.flatMap(({ dx, dy, survey, key }) => {
      const { town } = survey.recipe, lanterns = survey.works.flatMap((p) => p.lanterns);
      return [...(town ? townFor({ key, recipe: survey.recipe }, survey.bluffs.filter((b) => b.made)).lamps : []), ...lanterns.map((l) => ({ ...l, up: 4.4, reach: 11 }))].map((l) => ({ ...l, x: l.x + dx, y: l.y + dy }));
    }));
  }

  /** How far the making of it has got, from 0 to 1, each land counting by its size: 1 only when it's all there, to the last of the surf. */
  get made() {
    let all = 0, done = 0;
    for (const { key, survey: { bounds: B } } of this.isles) { const size = (B.maxX - B.minX) * (B.maxY - B.minY); all += size; done += size * (built.get(key)?.map.made ?? 0); }
    return all ? done / all : 1;
  }

  /** Whether any island, or tiles of one, are still to be painted, so the map should be drawn again soon. */
  get busy() { return this.missing > 0; }

  /** Draw it, over the sea and under everything else: each island's tiles, then its surf live over them, close in. */
  draw(ctx, cam, dpr, time) {
    pool.clock++;
    Object.assign(eye, { x: cam.x, y: cam.y });
    let missing = 0;
    const box = viewBox(cam, 20); // (a palm at the chart's edge leans, and throws its shadow, a little way over it)
    const t0 = performance.now();
    for (const isle of this.isles) {
      const { dx, dy, survey } = isle, B = survey.bounds;
      const b = built.get(isle.key);
      if (!b) make(isle);
      if (B.maxX + dx < box.minX || B.minX + dx > box.maxX || B.maxY + dy < box.minY || B.minY + dy > box.maxY) continue;
      if (!b) { missing++; continue; }
      const view = new Shifted(cam, dx, dy);
      // The time a frame may spend painting tiles is shared by all of them in sight.
      missing += b.tiles.draw(ctx, view, dpr, LAYERS, PAINT_MS - (performance.now() - t0)).missing;
      if (!b.tiles.frozen(dpr)) drawWater(ctx, view, b.map, time, dpr);
    }
    this.missing = missing;
  }
}
