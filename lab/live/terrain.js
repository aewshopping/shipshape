// The tropic terrain of the lab's second try, made for real time. Everything is made once, when the battle is set
// up (`buildMap`): the chart of heights, one soft picture of the ground for the whole map (a texel a world unit, the
// trees' shadows baked into it), the list of every tree, palm, bush and rock, bucketed by where it stands, and the
// points along the coast where the surf runs. A frame then only stamps: the ground stretched smooth like the sea,
// the surf, breakers and ripples drawn as the sea's crests are, and the sprites on the screen, nearest last.

import { hash, ART_UNIT as U, canvasOf } from 'game/pixels.js';
import { DAY, word } from 'game/palette.js';

const SX = -0.6, SY = -0.8; // toward the sun across the sea (as `SUN` in pixels.js)
const SUN3 = (() => { const c = Math.cos(52 * Math.PI / 180), s = Math.sin(52 * Math.PI / 180); return [SX * c, SY * c, s]; })();
export const ISO = 0.35;    // how far up the screen a unit of height is drawn: seen only a little from the south
const CAST = 0.45;          // a shadow's length on the ground for each unit of height
const TEX = 1;              // world units to a texel of the ground
const EDGE = 0.3;           // share of a tone band blended into the next
const BUCKET = 24;          // world units a side of the squares the sprites are kept in
const CELL = 1;             // world units between the chart's heights

/** The world the map covers, in world units. */
export const BOUNDS = { minX: -460, minY: -330, maxX: 520, maxY: 480 };

export const LAND = {
  sand:  ['#8a5c34', '#b9854a', '#d7ab69', '#ebca8c', '#f7e2b0', '#fff3d6'],
  grass: ['#174a33', '#226b3c', '#338f43', '#4ea648', '#79bf55', '#b0db68'],
  wood:  ['#0c2d22', '#134330', '#1c5e3c', '#287a46', '#3d9950', '#68b85c'],
  rock:  ['#2b2d33', '#45484f', '#64676e', '#85888e', '#a8aaae', '#cdced1'], // the grey stone of the heights
  reef:  ['#2c2838', '#47405a', '#665e78', '#8a829a', '#b0a9bc', '#d6d1de'], // the rocks in the sea
  shoal: ['#1f9fdc', '#2bb5e6', '#4ccbe8', '#78dde6', '#a9ece2'],
  weed:  ['#1f4a3c', '#2f6248', '#4a7a4e'],
  foam:  ['#aeeeff', '#e2f6ff', '#ffffff'],
  plank: DAY.wood,
  white: DAY.white,
  gold:  DAY.gold,
  pink:  DAY.pink,
};
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 0xff, n & 0xff]; };

// ---------------------------------------------------------------- noise, the chart, soft bands
function vnoise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed), c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
function fbm(x, y, seed, oct = 4) {
  let s = 0, amp = 0.5, f = 1, tot = 0;
  for (let o = 0; o < oct; o++) { s += amp * vnoise(x * f, y * f, seed + o * 17); tot += amp; amp *= 0.5; f *= 2.03; }
  return s / tot;
}
const blob = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2));
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The island, its cays and the bank about them: height above the water, negative below it. */
export function heightAt(x, y) {
  const wx = x + 30 * (fbm(x / 70, y / 70, 3, 3) - 0.5), wy = y + 30 * (fbm(x / 70, y / 70, 4, 3) - 0.5);
  let h = blob(wx, wy, 150, -80, 170, 120) * 1.05 + blob(wx, wy, 40, -150, 90, 60) * 0.8
    + blob(wx, wy, -150, 95, 42, 26) * 0.75 + blob(wx, wy, -60, 120, 26, 14) * 0.45;
  h += 0.28 * (fbm(x / 45, y / 45, 7, 3) - 0.5) + 0.08 * (fbm(x / 12, y / 12, 8, 2) - 0.5);
  return h - 0.6;
}

/** The chart: heights on a grid, read anywhere by blending the four nearest. What the rules would keep. */
export class Chart {
  constructor(x0, y0, w, h, cell) {
    Object.assign(this, { x0, y0, cell, nx: Math.ceil(w / cell) + 2, ny: Math.ceil(h / cell) + 2 });
    this.v = new Float32Array(this.nx * this.ny);
  }
  at(x, y) {
    const fx = (x - this.x0) / this.cell, fy = (y - this.y0) / this.cell;
    const i = Math.max(0, Math.min(this.nx - 2, Math.floor(fx))), j = Math.max(0, Math.min(this.ny - 2, Math.floor(fy)));
    const u = clamp01(fx - i), v = clamp01(fy - j);
    const k = j * this.nx + i, V = this.v;
    return (V[k] * (1 - u) + V[k + 1] * u) * (1 - v) + (V[k + this.nx] * (1 - u) + V[k + this.nx + 1] * u) * v;
  }
  lit(x, y, d = 1.5) {
    return -((this.at(x + d, y) - this.at(x - d, y)) * SX + (this.at(x, y + d) - this.at(x, y - d)) * SY) / (2 * d);
  }
}

/** A colour `t` of the way up a ramp, in flat bands blended only at their edges, as the sea's soundings are. */
function band(ramp, t) {
  const r = LAND[ramp];
  t = Math.max(0, Math.min(r.length - 1, t));
  const i = Math.min(r.length - 2, Math.floor(t));
  const f = clamp01((t - i - 0.5) / EDGE + 0.5);
  return mix(rgb(r[i]), rgb(r[i + 1]), t - i >= 1 ? 1 : f);
}

// ---------------------------------------------------------------- sprites, painted once
class Sprite {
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
function shadowOf(w, h, ox, oy, inside) {
  const s = new Sprite(w, h, ox, oy);
  const c = word('#a9b0d2');
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) if (inside(i - s.ox, j - s.oy)) s.words[j * s.w + i] = c;
  return s.done();
}

/** A tree seen a little from the south: a heap of clumps, each lit on its own, raised on its trunk. */
function bakeTree({ r, hc, ramp = 'wood', seed = 1, trunk = true }) {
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
  const off = [-SX * hc * CAST * U, -SY * hc * CAST * U];
  const R2 = L + Math.hypot(...off) + Math.abs(lean) + 6;
  sp.shadow = shadowOf(2 * R2, 2 * R2, R2, R2, (i, j) => {
    const dx = i - off[0] - lean * 0.3, dy = j - off[1];
    const d = Math.hypot(dx, dy);
    if (d < L) {
      const a = Math.atan2(dy, dx);
      let reach = L * 0.35;
      for (const f of fronds) { let da = Math.abs(a - f.a) % (2 * Math.PI); da = Math.min(da, 2 * Math.PI - da); reach = Math.max(reach, f.len * 0.8 * Math.max(0, Math.cos(da * 2.2))); }
      return d < reach;
    }
    const t = (i * off[0] + j * off[1]) / (off[0] ** 2 + off[1] ** 2);
    return t > 0 && t < 1 && Math.abs(i - t * off[0]) + Math.abs(j - t * off[1]) < 1.2;
  });
  return sp;
}

/** A solid of height `hgt` units on a footprint: its top raised up the screen, its south faces below it. */
function bakeSolid(w, h, hgt, inside, top, face) {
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
function bakeRock(r, seed, hgt = r * 0.9, ramp = 'rock', long = 1) {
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

// ---------------------------------------------------------------- the mountain
// The summit drawn as a few big facets of grey stone, like a cut gem: ridges run out from a flat block at the top,
// each kinked once halfway down so its edge jags as it climbs, with valleys between them set further in. Every
// facet is one flat tone, lit by the sun by the way it faces, so the side toward the sun (the upper left) is pale and
// the far side dark; the edges are straight lines on the art grid. Seen a little from the south, as the trees are, its
// top stands up the screen, and its shadow falls down and to the right. Painted once, into one picture.
const RIDGES = 7;        // ridges running down from the summit
const PEAK = 12;         // world units the summit stands above its foot
const MAX_REACH = 55;    // the furthest a ridge runs out, world units

/** Whether (x, y) lies inside polygon `poly` (a list of [x, y]), or within `m` of its middle's reach. */
function inside(poly, x, y, m = 0) {
  if (m) {
    const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
    const d = Math.hypot(x - cx, y - cy) || 1;
    x -= ((x - cx) / d) * m; y -= ((y - cy) / d) * m;
  }
  let c = false;
  for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
    const [xa, ya] = poly[a], [xb, yb] = poly[b];
    if ((ya > y) !== (yb > y) && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) c = !c;
  }
  return c;
}

/**
 * The mountain's facets, worked out from the chart: its summit the highest ground, its reach about the bare rock's.
 * A flat block on top; from each corner of it a ridge runs down, kinked to one side halfway, and between each two
 * ridges a valley set further in. Each side of a ridge is two facets, one above the kink and one below, so the
 * blocks step down the mountain, a little out of line with each other.
 */
function buildMountain(ch) {
  let S = null;
  for (let y = BOUNDS.minY; y < BOUNDS.maxY; y += 2) for (let x = BOUNDS.minX; x < BOUNDS.maxX; x += 2) {
    const h = ch.at(x, y);
    if (!S || h > S.h) S = { x, y, h };
  }
  if (!S || cragAt(S.h, S.x, S.y) <= 0) return null;
  // How far the bare rock reaches from the summit along a bearing; the mountain takes about the middling reach.
  const reach = (a) => {
    let r = 4;
    while (r < MAX_REACH && cragAt(ch.at(S.x + Math.cos(a) * r, S.y + Math.sin(a) * r), S.x + Math.cos(a) * r, S.y + Math.sin(a) * r) > -0.01) r += 1;
    return r;
  };
  const reaches = Array.from({ length: 24 }, (_, k) => reach((k / 24) * Math.PI * 2)).sort((a, b) => a - b);
  const R = Math.max(18, Math.min(40, reaches[12]));
  const a0 = hash(3, 1, 91) * Math.PI * 2, step = (Math.PI * 2) / RIDGES;
  const P = (a, r, z, side = 0) => [S.x + Math.cos(a) * r - Math.sin(a) * side, S.y + Math.sin(a) * r + Math.cos(a) * side, z];
  const lines = [];
  for (let k = 0; k < RIDGES * 2; k++) {
    const ridge = k % 2 === 0;
    const a = a0 + (k / 2) * step + (hash(k, 2, 91) - 0.5) * step * 0.4;
    const r = ridge ? R * (0.85 + hash(k, 3, 91) * 0.3) : R * (0.6 + hash(k, 3, 91) * 0.14);
    const jag = (hash(k, 5, 91) - 0.5) * r * 0.4;
    lines.push([
      P(a, ridge ? 4 : 2.8, PEAK),                                     // a corner of the summit block
      P(a, r * (0.5 + hash(k, 4, 91) * 0.1), PEAK * (ridge ? 0.55 : 0.4), jag), // the kink
      P(a, r, ridge ? PEAK * 0.05 : 0),                                // its foot
    ]);
  }
  const facets = [lines.map((l) => l[0])];
  for (let k = 0; k < lines.length; k++) {
    const l0 = lines[k], l1 = lines[(k + 1) % lines.length];
    facets.push([l0[0], l0[1], l1[1], l1[0]], [l0[1], l0[2], l1[2], l1[1]]);
  }
  return paintMountain(facets, lines.map((l) => l[2]));
}

/** The tone of a facet: how squarely it faces the sun (Newell's normal, so a four-cornered facet needn't be flat). */
function facetTone(f) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < f.length; i++) {
    const [x1, y1, z1] = f[i], [x2, y2, z2] = f[(i + 1) % f.length];
    nx += (y1 - y2) * (z1 + z2); ny += (z1 - z2) * (x1 + x2); nz += (x1 - x2) * (y1 + y2);
  }
  if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
  const d = Math.hypot(nx, ny, nz) || 1;
  const l = (nx * SUN3[0] + ny * SUN3[1] + nz * SUN3[2]) / d;
  return Math.max(0, Math.min(4, Math.round(0.6 + (l - 0.4) / 0.12)));
}

/** Paint the facets, seen a little from the south, and the mountain's shadow, each once into its own picture. */
function paintMountain(facets, foot) {
  const lift = (p) => [p[0], p[1] - p[2] * ISO];
  const flat = facets.map((f) => ({ pts: f.map(lift), tone: facetTone(f), y: f.reduce((s, p) => s + p[1], 0) / f.length }));
  flat.sort((a, b) => a.y - b.y); // the further first, the nearer over them
  // Where the sun throws each corner's shadow, and the shadow as the hull round them and the foot.
  const all = facets.flat();
  const cast = all.map((p) => [p[0] - SX * p[2] * CAST, p[1] - SY * p[2] * CAST]).concat(foot.map((p) => [p[0], p[1]]));
  const hull = convexHull(cast);
  const xs = all.map((p) => p[0]).concat(hull.map((p) => p[0])), ys = all.map((p) => p[1] - p[2] * ISO).concat(hull.map((p) => p[1]));
  const x0 = Math.min(...xs) - 1, y0 = Math.min(...ys) - 1, x1 = Math.max(...xs) + 1, y1 = Math.max(...ys) + 1;
  const w = Math.ceil((x1 - x0) * U), h = Math.ceil((y1 - y0) * U);
  const sp = new Sprite(w, h, 0, 0), sh = new Sprite(w, h, 0, 0);
  const shade = word('#a9b0d2');
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + (i + 0.5) / U, y = y0 + (j + 0.5) / U;
    let tone = -1;
    for (const f of flat) if (inside(f.pts, x, y)) tone = f.tone;
    if (tone >= 0) sp.set(i, j, 'rock', tone);
    if (inside(hull, x, y)) sh.words[j * w + i] = shade;
  }
  const ground = foot.map((p) => [p[0], p[1]]);
  const cx = ground.reduce((t, p) => t + p[0], 0) / ground.length, cy = ground.reduce((t, p) => t + p[1], 0) / ground.length;
  const r = Math.max(...ground.map((p) => Math.hypot(p[0] - cx, p[1] - cy)));
  return { cv: sp.done().cv, shadow: sh.done().cv, x0, y0, w, h, foot: ground, cx, cy, r, facets: flat.length };
}

/** The convex hull of a set of points (the gift wrap of the shadow). */
function convexHull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/** The mountain, if in sight: its shadow darkening the ground, then its facets. */
export function drawMountain(ctx, cam, map, dpr) {
  const m = map.mountain;
  if (!m) return;
  const p = cam.scale / U;
  const a = cam.toScreen(m.x0, m.y0);
  if (a.x > cam.w || a.y > cam.h || a.x + m.w * p < 0 || a.y + m.h * p < 0) return;
  const dev = (v) => Math.round(v * dpr) / dpr;
  ctx.imageSmoothingEnabled = p * dpr < 1;
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(m.shadow, dev(a.x), dev(a.y), m.w * p, m.h * p);
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(m.cv, dev(a.x), dev(a.y), m.w * p, m.h * p);
  ctx.imageSmoothingEnabled = false;
}

// ---------------------------------------------------------------- building the map
const tick = () => new Promise((r) => setTimeout(r, 0));

/**
 * Make the whole map: the chart, the ground, the sprites and where they stand, the surf's points. `progress(f, what)`
 * is told how far it's got. Returns the map, and how long each part took.
 */
export async function buildMap(progress = () => {}) {
  const t0 = performance.now();
  const times = {};
  const B = BOUNDS, W = B.maxX - B.minX, H = B.maxY - B.minY;
  // The chart.
  const ch = new Chart(B.minX, B.minY, W, H, CELL);
  for (let j = 0; j < ch.ny; j++) {
    for (let i = 0; i < ch.nx; i++) ch.v[j * ch.nx + i] = heightAt(B.minX + i * CELL, B.minY + j * CELL);
    if (j % 60 === 0) { progress(0.3 * j / ch.ny, 'Charting the soundings'); await tick(); }
  }
  const wet = new Chart(B.minX, B.minY, W, H, 2);
  for (let j = 0; j < wet.ny; j++) for (let i = 0; i < wet.nx; i++) wet.v[j * wet.nx + i] = fbm((B.minX + i * 2) / 35, (B.minY + j * 2) / 35, 5, 3);
  times.chart = performance.now() - t0;

  // The sprites, a few of each kind.
  let t1 = performance.now();
  progress(0.3, 'Painting the trees');
  await tick();
  const palms = Array.from({ length: 8 }, (_, k) => bakePalm(k * 7 + 3));
  const trees = Array.from({ length: 10 }, (_, k) => bakeTree({ r: 3.2 + (k % 4) * 0.6, hc: 8 + (k % 3), seed: k * 13 + 1 }));
  const bushes = Array.from({ length: 4 }, (_, k) => bakeTree({ r: 1.3 + k * 0.25, hc: 1.3, seed: k * 5 + 77, trunk: false, ramp: 'grass' }));
  const boulders = Array.from({ length: 5 }, (_, k) => bakeRock(1 + k * 0.4, k * 3 + 1));
  const awash = Array.from({ length: 6 }, (_, k) => bakeRock(0.7 + k * 0.25, k * 7 + 9, 0.5 + k * 0.15, 'reef'));
  const skerries = Array.from({ length: 4 }, (_, k) => bakeRock(3 + k * 0.9, k * 5 + 2, 2.6 + k * 0.6, 'reef'));
  const sheets = [...palms, ...trees, ...bushes, ...boulders, ...awash, ...skerries];
  times.sprites = performance.now() - t1;

  // Where they stand: palms along the top of the beach, the jungle where the ground is wet, boulders on the hill,
  // rocks awash in the shallows over the coral, and a few skerries off the reef.
  t1 = performance.now();
  progress(0.4, 'Planting the jungle');
  await tick();
  const items = [];
  const coral = (x, y) => fbm(x / 6, y / 6, 51, 3);
  const grid = (step, seed, fn) => {
    for (let gy = Math.floor(B.minY / step); gy <= B.maxY / step; gy++) for (let gx = Math.floor(B.minX / step); gx <= B.maxX / step; gx++)
      fn((gx + hash(gx, gy, seed)) * step, (gy + hash(gx, gy, seed + 1)) * step, hash(gx, gy, seed + 2), Math.abs(gx * 31 + gy * 17));
  };
  const mountain = buildMountain(ch);
  const onMountain = (x, y) => mountain && inside(mountain.foot, x, y, 6);
  // The jungle half as thick as it might be, so its floor shows between the crowns.
  grid(5, 101, (x, y, r, n) => {
    const h = ch.at(x, y), m = wet.at(x, y);
    if (h < 0.15 || onMountain(x, y)) return;
    if ((m > 0.48 && r < 0.5) || r < 0.03) items.push({ x, y, sp: trees[n % trees.length] });
    else if (m <= 0.48 && r < 0.25) items.push({ x, y, sp: bushes[n % bushes.length] });
  });
  grid(6.5, 111, (x, y, r, n) => { const h = ch.at(x, y); if (h > 0.08 && h < 0.17 && r < 0.6) items.push({ x, y, sp: palms[n % palms.length] }); });
  // A few boulders fallen about the foot of the mountain.
  grid(4, 121, (x, y, r, n) => { if (onMountain(x, y) && !(mountain && inside(mountain.foot, x, y)) && r < 0.12) items.push({ x, y, sp: boulders[n % boulders.length] }); });
  const rocks = [];
  grid(3, 131, (x, y, r, n) => {
    const h = ch.at(x, y);
    if (h > -0.02 || h < -0.14 || r > 0.45 || coral(x, y) < 0.66) return;
    const sp = awash[n % awash.length];
    items.push({ x, y, sp });
    rocks.push({ x, y, r: sp.radius });
  });
  // The skerries: the first few places off the reef deep enough to stand clear of the coral, and well apart.
  const spots = [];
  grid(9, 141, (x, y, r) => {
    const h = ch.at(x, y);
    if (h < -0.3 || h > -0.2 || r > 0.5 || coral(x, y) < 0.55) return;
    if (spots.length < 7 && spots.every((s) => Math.hypot(s.x - x, s.y - y) > 60)) spots.push({ x, y });
  });
  spots.forEach((s, k) => { const sp = skerries[k % skerries.length]; items.push({ ...s, sp }); rocks.push({ ...s, r: sp.radius }); });
  // Kept in squares by where they stand, each square's nearest last.
  const bx = Math.ceil(W / BUCKET), by = Math.ceil(H / BUCKET);
  const buckets = Array.from({ length: bx * by }, () => []);
  for (const it of items) {
    const i = Math.floor((it.x - B.minX) / BUCKET), j = Math.floor((it.y - B.minY) / BUCKET);
    if (i >= 0 && j >= 0 && i < bx && j < by) buckets[j * bx + i].push(it);
  }
  for (const b of buckets) b.sort((p, q) => p.y - q.y);
  times.scatter = performance.now() - t1;

  // The ground.
  t1 = performance.now();
  const gw = Math.ceil(W / TEX), gh = Math.ceil(H / TEX);
  const data = new Uint8ClampedArray(gw * gh * 4);
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      const g = groundAt(ch, wet, coral, mountain, B.minX + (i + 0.5) * TEX, B.minY + (j + 0.5) * TEX);
      if (!g) continue;
      const k = (j * gw + i) * 4;
      data[k] = g.c[0]; data[k + 1] = g.c[1]; data[k + 2] = g.c[2]; data[k + 3] = Math.round(255 * g.a);
    }
    if (j % 40 === 0) { progress(0.45 + 0.4 * j / gh, 'Painting the ground'); await tick(); }
  }
  progress(0.88, 'Softening the ground');
  await tick();
  soften(data, gw, gh);
  const cv = document.createElement('canvas');
  cv.width = gw; cv.height = gh;
  cv.getContext('2d').putImageData(new ImageData(data, gw, gh), 0, 0);
  times.ground = performance.now() - t1;

  // The surf's points along the beach, the breakers' over the outer bank, the ripples' over the shallows.
  t1 = performance.now();
  progress(0.92, 'Marking the surf');
  await tick();
  const coast = trace(ch, 0);
  const breakers = trace(ch, -0.11);
  const ripples = [];
  grid(2.2, 31, (x, y, r) => { const h = ch.at(x, y); if (h < -0.03 && h > -0.24 && r > 0.4) ripples.push({ x, y, r }); });
  const foamRings = [];
  for (const rk of rocks) for (let k = 0, n = Math.ceil(rk.r * 6 * U); k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    foamRings.push({ x: rk.x + Math.cos(a) * (rk.r * 0.95 + 0.5), y: rk.y + Math.sin(a) * (rk.r * 0.75 + 0.5), n: hash(k, Math.round(rk.x), 9) });
  }
  times.surf = performance.now() - t1;
  times.total = performance.now() - t0;
  progress(1, 'Ready');
  const bytes = (mountain ? mountain.w * mountain.h * 8 : 0) + ch.v.byteLength + wet.v.byteLength + gw * gh * 4 + sheets.reduce((s, sp) => s + sp.w * sp.h * 4 + (sp.shadow ? sp.shadow.w * sp.shadow.h * 4 : 0), 0);
  return {
    chart: ch, mountain,
    ground: { cv, x: B.minX, y: B.minY, w: gw, h: gh },
    buckets, bx, by, items,
    coast: pointGrid(coast), breakers: pointGrid(breakers), ripples: pointGrid(ripples), foam: pointGrid(foamRings),
    stats: { times, items: items.length, coast: coast.length, ripples: ripples.length, mb: bytes / 1048576, ground: `${gw}×${gh}` },
  };
}

/** The ground at a point: { c: [r, g, b], a }, or null for the open sea (the game's own sea shows there). */
function groundAt(ch, wet, coral, mountain, x, y) {
  const h = ch.at(x, y);
  if (h < -0.38) return null;
  if (h < 0) {
    const c = coral(x, y);
    const bottom = mix(band('sand', 3.6 + (fbm(x / 9, y / 9, 52, 2) - 0.5) * 1.4), band('weed', 1.2), smooth(0.58, 0.7, c) * (h > -0.3 ? 1 : 0));
    return water(-h, 0.36, bottom);
  }
  const l = ch.lit(x, y) * 9;
  const m = wet.at(x, y);
  const sand = band('sand', h < 0.035 ? 2.6 : 3.8 + l * 0.5 + (fbm(x / 14, y / 14, 53, 2) - 0.5) * 0.9);
  if (h < 0.09) return { c: sand, a: 1 };
  const forest = m > 0.48 && h > 0.14;
  const green = forest ? band('wood', 1.6 + l * 0.8) : band('grass', 2.6 + l * 1.3 + (m - 0.5) * 2.2 + (fbm(x / 10, y / 10, 63, 2) - 0.5) * 1.2);
  // Round the mountain's foot, a band of loose grey stone fallen from it; the rest of the heights are green.
  const scree = mountain ? screeAt(mountain, x, y) : 0;
  const g = scree > 0 ? mix(green, band('rock', 3.2 + l * 1.2 + (fbm(x / 6, y / 6, 69, 2) - 0.5) * 1.2), scree) : green;
  return { c: mix(sand, g, smooth(0.1, 0.16, h + (fbm(x / 4, y / 4, 65, 2) - 0.5) * 0.06)), a: 1 };
}

/** How far into the bare rock of the heights a point lies (above 0 is rock). */
function cragAt(h, x, y) {
  return h - 0.57 + (fbm(x / 7, y / 7, 61, 3) - 0.5) * 0.3;
}

/** How thick the scree lies at (x, y): 1 on and close round the mountain's foot, to 0 some units out. */
function screeAt(m, x, y) {
  if (Math.hypot(x - m.cx, y - m.cy) > m.r + 10) return 0;
  const out = (fbm(x / 5, y / 5, 72, 2) - 0.3) * 6; // the band's width, wandering
  if (inside(m.foot, x, y, 1)) return 1;
  for (let d = 2; d <= 8; d += 2) if (inside(m.foot, x, y, d)) return smooth(out + 1, out - 3, d);
  return 0;
}

/** The bottom seen through the water: banded by depth like the soundings, more opaque the shallower. */
function water(depth, clear, bottom) {
  const seen = clamp01(1 - depth / clear);
  if (seen <= 0) return null;
  const bands = 4;
  const b = seen * bands;
  const i = Math.floor(b), f = clamp01((b - i - 0.5) / (EDGE * 2) + 0.5);
  const s = Math.min(1, (i + (b - i >= 1 ? 1 : f)) / bands);
  return { c: mix(band('shoal', 0.5 + s * 3.4), bottom, s * s * 0.55), a: Math.min(1, 0.18 + s * 0.95) };
}

/** Blur the ground a texel or so, weighted by how opaque each texel is, so stretched it shows no steps. */
function soften(data, w, h) {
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
  for (let r = 0; r < 2; r++) { pass(pre, tmp, 1, 0); pass(tmp, pre, 0, 1); }
  for (let k = 0; k < n; k++) {
    const a = pre[k * 4 + 3];
    data[k * 4 + 3] = Math.round(a * 255);
    if (a > 0) for (let q = 0; q < 3; q++) data[k * 4 + q] = Math.round(pre[k * 4 + q] / a);
  }
}

/**
 * The line where the chart crosses `level`, as a point for every pixel of art along it (marching squares over the
 * chart's cells), each with the way downhill (`nx`, `ny`) and two numbers of its own for where the surf breaks.
 * Drawn a square a point, the line is unbroken, as the lab's surf painted pixel by pixel was.
 */
function trace(ch, level, keep = null) {
  const pts = [];
  const { nx, ny, x0, y0, cell, v } = ch;
  const add = (px, py) => {
    if (keep && !keep(px, py)) return;
    const gx = ch.at(px + 0.5, py) - ch.at(px - 0.5, py), gy = ch.at(px, py + 0.5) - ch.at(px, py - 0.5);
    const g = Math.hypot(gx, gy) || 1;
    pts.push({ x: px, y: py, nx: -gx / g, ny: -gy / g, sl: g, n: hash(Math.round(px * 2), Math.round(py * 2), 77), f: fbm(px / 9, py / 9, 41, 2), g: fbm(px / 3, py / 3, 44, 2) });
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

/** Points kept in squares, so a frame finds those on the screen at once. */
function pointGrid(pts) {
  const B = BOUNDS, bx = Math.ceil((B.maxX - B.minX) / BUCKET), by = Math.ceil((B.maxY - B.minY) / BUCKET);
  const cells = Array.from({ length: bx * by }, () => []);
  for (const p of pts) {
    const i = Math.floor((p.x - B.minX) / BUCKET), j = Math.floor((p.y - B.minY) / BUCKET);
    if (i >= 0 && j >= 0 && i < bx && j < by) cells[j * bx + i].push(p);
  }
  return { cells, bx, by };
}

/** Every point of `grid` within the world box `box`, handed to `fn`. */
function eachIn(grid, box, fn) {
  const B = BOUNDS;
  const i0 = Math.max(0, Math.floor((box.minX - B.minX) / BUCKET)), i1 = Math.min(grid.bx - 1, Math.floor((box.maxX - B.minX) / BUCKET));
  const j0 = Math.max(0, Math.floor((box.minY - B.minY) / BUCKET)), j1 = Math.min(grid.by - 1, Math.floor((box.maxY - B.minY) / BUCKET));
  let n = 0;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const p of grid.cells[j * grid.bx + i]) { fn(p); n++; }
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
  if (ex <= sx || ey <= sy) return;
  const at = cam.toScreen(g.x + sx * TEX, g.y + sy * TEX);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(g.cv, sx, sy, ex - sx, ey - sy, at.x, at.y, (ex - sx) * TEX * cam.scale, (ey - sy) * TEX * cam.scale);
  ctx.imageSmoothingEnabled = false;
}

/**
 * A pen for crisp marks on the art grid: `dot(path, x, y)` adds the pixel of art under world point (x, y) to `path`,
 * snapped to the screen's own pixels. The camera's sums done inline: this runs tens of thousands of times a frame.
 */
function pen(cam, dpr) {
  const p = cam.scale / U, q = Math.max(p, 1 / dpr), k = cam.scale / U;
  const ox = cam.w / 2 + cam.shakeX - cam.x * cam.scale, oy = cam.h / 2 + cam.shakeY - cam.y * cam.scale;
  const side = Math.max(1, Math.round(q * dpr)) / dpr;
  return (path, x, y) => {
    const i = Math.round(x * U), j = Math.round(y * U);
    path.rect(Math.round((i * k + ox) * dpr) / dpr, Math.round((j * k + oy) * dpr) / dpr, side, side);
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
  const stride = p * dpr < 1 ? Math.ceil(1 / (p * dpr)) : 1; // far out, one point in so many: they'd overlap
  const dot = pen(cam, dpr);
  const box = viewBox(cam, 4);
  const paths = { white: new Path2D(), pale: new Path2D(), ripple: new Path2D(), glint: new Path2D() };
  const px = 1 / U;
  let n = 0, c = 0;
  // The surf on the beach: a thin white line running up the beach and drawing back, a short dash every half unit,
  // and a broken pale one lagging it further out.
  n += eachIn(map.coast, box, (pt) => {
    if (c++ % (3 * stride)) return;
    const swing = Math.sin(time * 0.9 + pt.f * 9);
    const run = 0.55 + 0.4 * swing;
    const path = swing > -0.2 ? paths.white : paths.pale;
    dot(path, pt.x + pt.nx * run, pt.y + pt.ny * run);
    dot(path, pt.x + pt.nx * run + px, pt.y + pt.ny * run);
    if (pt.n > 0.35) {
      const lag = 1.7 + 0.5 * Math.sin(time * 0.9 + pt.f * 9 - 1.4);
      dot(paths.pale, pt.x + pt.nx * lag, pt.y + pt.ny * lag);
      dot(paths.pale, pt.x + pt.nx * lag + px, pt.y + pt.ny * lag);
    }
  });
  // The breakers over the outer bank, rising and falling in broken lengths that run along it.
  n += eachIn(map.breakers, box, (pt) => {
    if (stride > 1 && c++ % stride) return;
    const v = 0.5 + 0.5 * Math.sin(pt.f * 26 + pt.g * 3 - time * 0.6);
    if (v < 0.55) return;
    dot(v > 0.72 ? paths.white : paths.pale, pt.x, pt.y);
    if (v > 0.82) dot(paths.pale, pt.x - pt.nx * px, pt.y - pt.ny * px);
  });
  // The white water round the rocks.
  n += eachIn(map.foam, box, (pt) => { if (Math.sin(time * 2.1 + pt.n * 20) > -0.4) dot(pt.n > 0.45 ? paths.white : paths.pale, pt.x, pt.y); });
  // The ripples, growing, glinting and fading in steps as the sea's crests do.
  if (p * dpr >= 1) {
    const LEN = [1, 3, 5, 3];
    n += eachIn(map.ripples, box, (pt) => {
      const f = Math.floor(time * 4 + pt.r * 40) % 6;
      if (f >= 4) return;
      const L = LEN[f] + (pt.r > 0.85 ? 2 : 0);
      for (let k = 0; k < L; k++) dot(f === 2 ? paths.glint : paths.ripple, pt.x + (k - (L >> 1)) * px, pt.y);
    });
  }
  ctx.fillStyle = LAND.shoal[4]; ctx.fill(paths.ripple);
  ctx.fillStyle = LAND.foam[0]; ctx.fill(paths.glint);
  ctx.fillStyle = LAND.foam[1]; ctx.fill(paths.pale);
  ctx.fillStyle = LAND.foam[2]; ctx.fill(paths.white);
  return n;
}

/** Tufts and flowers on the grass, shells on the sand: only close in, where they're more than specks. */
export function drawTufts(ctx, cam, map, dpr) {
  const p = cam.scale / U;
  if (p * dpr < 2) return 0;
  const dev = (v) => Math.round(v * dpr) / dpr;
  const box = viewBox(cam, 2), ch = map.chart;
  const light = new Path2D(), dark = new Path2D(), shell = new Path2D(), flower = new Path2D();
  const sq = (path, x, y, di, dj) => { const s = cam.toScreen(x, y); path.rect(dev(s.x + di * p), dev(s.y + dj * p), dev(p), dev(p)); };
  let n = 0;
  const step = 1.1;
  for (let gy = Math.floor(box.minY / step); gy <= box.maxY / step; gy++) for (let gx = Math.floor(box.minX / step); gx <= box.maxX / step; gx++) {
    const r = hash(gx, gy, 53);
    if (r < 0.8) continue;
    const x = (gx + hash(gx, gy, 51)) * step, y = (gy + hash(gx, gy, 52)) * step;
    const h = ch.at(x, y);
    const mt = map.mountain;
    if (mt && Math.hypot(x - mt.cx, y - mt.cy) < mt.r + 8 && inside(mt.foot, x, y, 5)) continue; // nothing on the stone
    if (h > 0.17) {
      sq(light, x, y, 0, 0); sq(dark, x, y, -1, 1); sq(dark, x, y, 1, 1);
      if (r > 0.985) sq(flower, x, y, 0, -1);
      n++;
    } else if (h > 0.03 && h < 0.1 && r > 0.8) { sq(shell, x, y, 0, 0); n++; }
  }
  ctx.fillStyle = LAND.grass[4]; ctx.fill(light);
  ctx.fillStyle = LAND.grass[3]; ctx.fill(dark);
  ctx.fillStyle = LAND.white[4]; ctx.fill(shell); ctx.fill(flower);
  return n;
}

/** The things with height near enough to show, nearest last. */
function standing(cam, map) {
  const box = viewBox(cam, 12);
  box.maxY += 8;
  const B = BOUNDS;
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

/**
 * The things with height on the screen: their shadows first (`crisp`: left off, to see what they cost), then the
 * things themselves, nearest last. Far out they're left off. Returns how many stamps.
 */
export function drawSprites(ctx, cam, map, dpr, crisp = true) {
  if ((cam.scale / U) * dpr < 0.25) return 0;
  const list = standing(cam, map);
  if (crisp) {
    ctx.globalCompositeOperation = 'multiply';
    stampAll(ctx, cam, list, dpr, true);
    ctx.globalCompositeOperation = 'source-over';
  }
  stampAll(ctx, cam, list, dpr, false);
  return list.length * (crisp ? 2 : 1);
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
const TILES_KEPT = 96;  // tiles kept, the oldest painted over first (24 MB)

/** The camera's sums, for one tile of the map at one scale: what the painters above need of a camera. */
class TileLook {
  constructor(x0, y0, scale, dpr) {
    const w = TILE / dpr;
    Object.assign(this, { scale, w, h: w, shakeX: 0, shakeY: 0, x: x0 + w / (2 * scale), y: y0 + w / (2 * scale) });
  }
  toScreen(x, y) { return { x: (x - this.x) * this.scale + this.w / 2, y: (y - this.y) * this.scale + this.h / 2 }; }
  toWorld(px, py) { return { x: (px - this.w / 2) / this.scale + this.x, y: (py - this.h / 2) / this.scale + this.y }; }
}

export class TileCache {
  constructor(map) {
    Object.assign(this, { map, tiles: new Map(), spare: [], level: 0, dpr: 0, clock: 0, painted: 0 });
    this.scratch = document.createElement('canvas');
    this.scratch.width = this.scratch.height = TILE;
  }

  /** Forget every tile (a layer turned on or off), keeping their canvases to paint again. */
  clear() {
    for (const t of this.tiles.values()) if (t.cv) this.spare.push(t.cv);
    this.tiles.clear();
  }

  /** Whether the surf is painted into the tiles at this scale, rather than drawn live. */
  frozen(dpr) { return (this.level * dpr) / U < 0.999; }

  get count() { return [...this.tiles.values()].filter((t) => t.cv).length; }

  /**
   * Draw the tiles over the screen, painting those missing for up to `budget` ms; any still missing has its ground
   * drawn live, so nothing is ever blank. `opts` says which layers to paint. Returns { drawn, missing, painted }.
   */
  draw(ctx, cam, dpr, opts, budget = 5) {
    if (dpr !== this.dpr) { this.clear(); this.dpr = dpr; }
    this.clock++;
    // The scale they're painted at: where the glass will settle, held while the player pinches.
    if (!(cam.zoomHeld > 0 && this.level)) this.level = cam.goal.scale;
    const L = this.level, S = TILE / (L * dpr);
    const box = viewBox(cam, 0);
    const tx0 = Math.floor(box.minX / S), tx1 = Math.floor(box.maxX / S);
    const ty0 = Math.floor(box.minY / S), ty1 = Math.floor(box.maxY / S);
    const k = cam.scale / L, exact = Math.abs(k - 1) < 1e-3, side = TILE * k;
    const o = cam.toScreen(0, 0), ox = o.x * dpr, oy = o.y * dpr;
    const t0 = performance.now();
    let drawn = 0, missing = 0, painted = 0;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = !exact || (L * dpr) / U < 1;
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const key = `${L}:${tx}:${ty}`;
      let t = this.tiles.get(key);
      if (!t && performance.now() - t0 < budget) { t = this.#paint(key, tx * S, ty * S, L, dpr, opts); painted++; }
      const x = Math.round(ox + tx * side), y = Math.round(oy + ty * side);
      const w = Math.round(ox + (tx + 1) * side) - x, h = Math.round(oy + (ty + 1) * side) - y;
      if (t) {
        t.used = this.clock;
        if (t.cv) { ctx.drawImage(t.cv, x, y, w, h); drawn++; }
        continue;
      }
      missing++;
      if (opts.ground) {
        ctx.save();
        ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawGround(ctx, cam, this.map);
        ctx.restore();
      }
    }
    ctx.restore();
    ctx.imageSmoothingEnabled = false;
    this.painted += painted;
    this.#trim();
    return { drawn, missing, painted };
  }

  /** Paint the tile whose corner is world (x0, y0) at scale L; open sea gets no canvas. */
  #paint(key, x0, y0, L, dpr, opts) {
    const S = TILE / (L * dpr);
    if (this.#open(x0, y0, S)) { const t = { cv: null, used: this.clock }; this.tiles.set(key, t); return t; }
    const cv = this.spare.pop() || Object.assign(document.createElement('canvas'), { width: TILE, height: TILE });
    const c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, TILE, TILE);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.imageSmoothingEnabled = false;
    const look = new TileLook(x0, y0, L, dpr);
    const map = this.map;
    if (opts.ground) drawGround(c, look, map);
    if (opts.ground) drawMountain(c, look, map, dpr);
    const list = opts.sprites ? standing(look, map) : [];
    if (opts.sprites && opts.shadows && (L * dpr) / U >= 0.25) {
      // The shadows, laid only where there's ground to fall on (the tile's own pixels mask them), then darkening it.
      const sc = this.scratch.getContext('2d');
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
      c.drawImage(this.scratch, 0, 0);
      c.globalCompositeOperation = 'source-over';
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (opts.tufts) drawTufts(c, look, map, dpr);
    if (opts.water && (L * dpr) / U < 0.999) drawWater(c, look, map, 0, dpr);
    if (opts.sprites && (L * dpr) / U >= 0.25) stampAll(c, look, list, dpr, false);
    const t = { cv, used: this.clock };
    this.tiles.set(key, t);
    return t;
  }

  /** Whether a tile is all open sea: no ground under it and nothing standing in it. */
  #open(x0, y0, S) {
    const B = BOUNDS;
    if (x0 + S < B.minX || y0 + S < B.minY || x0 > B.maxX || y0 > B.maxY) return true;
    const m = 14; // the reach of a sprite's crown or shadow into the next tile
    for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) {
      if (this.map.chart.at(x0 - m + ((S + 2 * m) * i) / 8, y0 - m + ((S + 2 * m) * j) / 8) > -0.45) return false;
    }
    return true;
  }

  /** Paint over the tiles longest unseen, past `TILES_KEPT`. */
  #trim() {
    const live = [...this.tiles.entries()].filter(([, t]) => t.cv);
    if (live.length <= TILES_KEPT) return;
    live.sort((a, b) => a[1].used - b[1].used);
    for (const [key, t] of live.slice(0, live.length - TILES_KEPT)) {
      if (t.used === this.clock) break;
      this.tiles.delete(key);
      if (this.spare.length < 16) this.spare.push(t.cv); else t.cv.width = 0;
    }
    // Open-sea markers cost nothing but a key; drop them now and then.
    if (this.tiles.size > 4000) for (const [key, t] of this.tiles) if (!t.cv && t.used < this.clock - 600) this.tiles.delete(key);
  }
}

/** Whether a ball flying low at (x, y) strikes the land there. */
export function landAt(map, x, y) {
  return map.chart.at(x, y) > 0.02;
}
