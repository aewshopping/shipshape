// The island's chart: the rules' own reckoning of the land, as the master's chart is
// his. Heights on a grid (above the water, negative below it), the rocks standing in
// the sea, and a coarse field of how far each spot lies from anything solid. The
// rules ask it only a few things: is this land, how high does it stand, which way is
// open water, and is there land between two points. The painter (`land.js`) draws the
// same heights and the same rocks, so what a captain sees is what his keel will find.
// No DOM here: it runs in Node with the rest of the rules.

import { hash, clamp01, rand } from './util.js';
import { TERRAIN, GUNS } from './config.js';
import { hullPolygon } from './hitbox.js';

/** The island's own frame: where it's charted, before it's laid off a battle. */
export const BOUNDS = { minX: -460, minY: -330, maxX: 520, maxY: 480 };
/** World units between the chart's heights. */
const CELL = 1;
/** The chart's height below which the sea is open water, nothing of the land showing. */
export const OPEN = -0.38;
/** Units of open water kept between the island (its shallows too) and every deployment and escape zone. */
const CLEAR = 40;
/** Units a side of the squares the rocks are kept in, to find those near a point. */
const ROCK_CELL = 12;

// ---------------------------------------------------------------- noise and heights
/** Smooth noise in [0, 1): a hash at each whole point, blended between them. */
export function vnoise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed), c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

/** Layers of `vnoise`, each twice as fine and half as strong: the lie of a coast. */
export function fbm(x, y, seed, oct = 4) {
  let s = 0, amp = 0.5, f = 1, tot = 0;
  for (let o = 0; o < oct; o++) { s += amp * vnoise(x * f, y * f, seed + o * 17); tot += amp; amp *= 0.5; f *= 2.03; }
  return s / tot;
}

const blob = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2));

/** The island, its cays and the bank about them: height above the water, negative below it. */
export function heightAt(x, y) {
  const wx = x + 30 * (fbm(x / 70, y / 70, 3, 3) - 0.5), wy = y + 30 * (fbm(x / 70, y / 70, 4, 3) - 0.5);
  let h = blob(wx, wy, 150, -80, 170, 120) * 1.05 + blob(wx, wy, 40, -150, 90, 60) * 0.8
    + blob(wx, wy, -150, 95, 42, 26) * 0.75 + blob(wx, wy, -60, 120, 26, 14) * 0.45;
  h += 0.28 * (fbm(x / 45, y / 45, 7, 3) - 0.5) + 0.08 * (fbm(x / 12, y / 12, 8, 2) - 0.5);
  return h - 0.6;
}

/** Where the coral grows thick on the bank (over about 0.55), and the rocks stand out of it. */
export const coralAt = (x, y) => fbm(x / 6, y / 6, 51, 3);

/** The chart: heights on a grid, read anywhere by blending the four nearest. */
export class Chart {
  constructor(x0, y0, w, h, cell) {
    Object.assign(this, { x0, y0, cell, nx: Math.ceil(w / cell) + 2, ny: Math.ceil(h / cell) + 2 });
    this.v = new Float32Array(this.nx * this.ny);
  }

  /** The height at a point, blended from the four nearest; at the chart's edge, its edge's. */
  at(x, y) {
    const fx = (x - this.x0) / this.cell, fy = (y - this.y0) / this.cell;
    const i = Math.max(0, Math.min(this.nx - 2, Math.floor(fx))), j = Math.max(0, Math.min(this.ny - 2, Math.floor(fy)));
    const u = clamp01(fx - i), v = clamp01(fy - j);
    const k = j * this.nx + i, V = this.v;
    return (V[k] * (1 - u) + V[k + 1] * u) * (1 - v) + (V[k + this.nx] * (1 - u) + V[k + this.nx + 1] * u) * v;
  }
}

// The same island every battle, charted once (about a quarter of a second on a desktop) and kept.
let chart = null;
/** The island's chart, in its own frame, at a height every world unit. */
export function islandChart() {
  if (chart) return chart;
  const B = BOUNDS;
  chart = new Chart(B.minX, B.minY, B.maxX - B.minX, B.maxY - B.minY, CELL);
  for (let j = 0; j < chart.ny; j++) for (let i = 0; i < chart.nx; i++) chart.v[j * chart.nx + i] = heightAt(B.minX + i * CELL, B.minY + j * CELL);
  return chart;
}

// ---------------------------------------------------------------- the rocks
/** The rocks awash in the shallows over the coral, a few sizes (radius and height above the water, units)... */
export const AWASH = Array.from({ length: 6 }, (_, k) => ({ r: 0.7 + k * 0.25, hgt: 0.5 + k * 0.15 }));
/** ...and the skerries standing off the reef. */
export const SKERRIES = Array.from({ length: 4 }, (_, k) => ({ r: 3 + k * 0.9, hgt: 2.6 + k * 0.6 }));

/** Call `fn(x, y, r, n)` at a point jittered in each square `step` a side over the chart: a steady scatter. */
export function scatter(step, seed, fn) {
  const B = BOUNDS;
  for (let gy = Math.floor(B.minY / step); gy <= B.maxY / step; gy++) for (let gx = Math.floor(B.minX / step); gx <= B.maxX / step; gx++)
    fn((gx + hash(gx, gy, seed)) * step, (gy + hash(gx, gy, seed + 1)) * step, hash(gx, gy, seed + 2), Math.abs(gx * 31 + gy * 17));
}

let rocks = null;
/**
 * Every rock standing in the sea, in the island's frame: `{ x, y, r, hgt, kind, n }`, `kind` 'awash' or 'skerry'
 * and `n` which of its sizes. Each is an ellipse on the water, `r` along x and three-quarters of it along y.
 */
export function islandRocks() {
  if (rocks) return rocks;
  const ch = islandChart();
  rocks = [];
  scatter(3, 131, (x, y, r, n) => {
    const h = ch.at(x, y);
    if (h > -0.02 || h < -0.14 || r > 0.45 || coralAt(x, y) < 0.66) return;
    const k = n % AWASH.length;
    rocks.push({ x, y, ...AWASH[k], kind: 'awash', n: k });
  });
  // The skerries: the first few places off the reef deep enough to stand clear of the coral, and well apart.
  const spots = [];
  scatter(9, 141, (x, y, r) => {
    const h = ch.at(x, y);
    if (h < -0.3 || h > -0.2 || r > 0.5 || coralAt(x, y) < 0.55) return;
    if (spots.length < 7 && spots.every((s) => Math.hypot(s.x - x, s.y - y) > 60)) spots.push({ x, y });
  });
  spots.forEach((s, k) => rocks.push({ ...s, ...SKERRIES[k % SKERRIES.length], kind: 'skerry', n: k % SKERRIES.length }));
  return rocks;
}

/** How far inside a rock's ellipse a point lies (0 at its edge, 1 at its middle), or a negative number outside it. */
function inRock(rk, x, y) {
  return 1 - Math.hypot((x - rk.x) / rk.r, (y - rk.y) / (rk.r * 0.75));
}

// ---------------------------------------------------------------- sea room
let field = null;
/**
 * How far each square of the chart (`TERRAIN.field` a side) lies from the nearest land or rock, in units, worked
 * out once by sweeping the grid both ways: 0 on the land, and only a cell or so out at the shore.
 */
function islandField() {
  if (field) return field;
  const ch = islandChart();
  const B = BOUNDS, c = TERRAIN.field;
  const nx = Math.ceil((B.maxX - B.minX) / c) + 1, ny = Math.ceil((B.maxY - B.minY) / c) + 1;
  const d = new Float32Array(nx * ny).fill(1e6);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (ch.at(B.minX + i * c, B.minY + j * c) > 0) d[j * nx + i] = 0;
  for (const rk of islandRocks()) {
    const i0 = Math.round((rk.x - B.minX) / c), j0 = Math.round((rk.y - B.minY) / c);
    const reach = Math.ceil(rk.r / c) + 1;
    for (let j = j0 - reach; j <= j0 + reach; j++) for (let i = i0 - reach; i <= i0 + reach; i++) {
      if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
      // Counted solid if any of the square could be the rock.
      if (Math.hypot(B.minX + i * c - rk.x, B.minY + j * c - rk.y) < rk.r + c * 0.71) d[j * nx + i] = 0;
    }
  }
  const D = c * Math.SQRT2;
  const relax = (k, k2, w) => { if (d[k2] + w < d[k]) d[k] = d[k2] + w; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    if (i > 0) relax(k, k - 1, c);
    if (j > 0) {
      relax(k, k - nx, c);
      if (i > 0) relax(k, k - nx - 1, D);
      if (i < nx - 1) relax(k, k - nx + 1, D);
    }
  }
  for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
    const k = j * nx + i;
    if (i < nx - 1) relax(k, k + 1, c);
    if (j < ny - 1) {
      relax(k, k + nx, c);
      if (i < nx - 1) relax(k, k + nx + 1, D);
      if (i > 0) relax(k, k + nx - 1, D);
    }
  }
  // The land's edge lies anywhere within a cell of a solid square's middle: count it as near as it could be.
  for (let k = 0; k < d.length; k++) d[k] = Math.max(0, d[k] - c * 0.71);
  // The box the solid squares fill, for a quick look whether anything comes near the land at all.
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (d[j * nx + i] > 0) continue;
    x0 = Math.min(x0, B.minX + (i - 1) * c); x1 = Math.max(x1, B.minX + (i + 1) * c);
    y0 = Math.min(y0, B.minY + (j - 1) * c); y1 = Math.max(y1, B.minY + (j + 1) * c);
  }
  field = { d, nx, ny, c, box: { x0, y0, x1, y1 } };
  return field;
}

// ---------------------------------------------------------------- laying it off the battle
let shore = null; // points of the island and its shallows, in its own frame, to keep clear of the zones
/** Where the island lies off the battle (`{ dx, dy }`): beside it, clear of every zone (`zones`), on one side or the other. */
export function placeIsland(zones) {
  if (!shore) {
    shore = [];
    for (let y = BOUNDS.minY; y <= BOUNDS.maxY; y += 8) for (let x = BOUNDS.minX; x <= BOUNDS.maxX; x += 8) if (heightAt(x, y) > OPEN) shore.push([x, y]);
  }
  const cx = shore.reduce((t, p) => t + p[0], 0) / shore.length, cy = shore.reduce((t, p) => t + p[1], 0) / shore.length;
  // Abeam of the line between the two fleets, somewhere along it.
  const f = zones[0].facing, nx = -Math.sin(f), ny = Math.cos(f), along = rand(-80, 80);
  const sides = rand(0, 1) < 0.5 ? [1, -1] : [-1, 1];
  for (let d = 100; d < 1500; d += 10) for (const side of sides) {
    const dx = nx * d * side + Math.cos(f) * along - cx, dy = ny * d * side + Math.sin(f) * along - cy;
    if (shore.every(([x, y]) => zones.every((z) => !z.contains(x + dx, y + dy, -CLEAR)))) return { dx, dy };
  }
  return { dx: 0, dy: 0 };
}

// ---------------------------------------------------------------- the island in a battle
/**
 * The island as the rules know it in one battle, laid `dx`, `dy` off its own frame into the world. Every question
 * is asked in the world's units.
 */
export class Island {
  constructor({ dx, dy }) {
    Object.assign(this, { dx, dy });
    this.chart = islandChart();
    this.field = islandField();
    const b = this.field.box;
    this.box = { x0: b.x0 + dx, y0: b.y0 + dy, x1: b.x1 + dx, y1: b.y1 + dy };
    // The rocks, kept in squares of the island's frame.
    this.rockCells = new Map();
    for (const rk of islandRocks()) {
      const key = this.#cell(rk.x, rk.y);
      if (!this.rockCells.has(key)) this.rockCells.set(key, []);
      this.rockCells.get(key).push(rk);
    }
  }

  #cell(x, y) {
    return `${Math.floor(x / ROCK_CELL)},${Math.floor(y / ROCK_CELL)}`;
  }

  /** Whether a point lies outside the box of the land and its rocks, `pad` units beyond it: nothing there to find. */
  far(x, y, pad = 0) {
    const b = this.box;
    return x < b.x0 - pad || y < b.y0 - pad || x > b.x1 + pad || y > b.y1 + pad;
  }

  /** The chart's height at a world point: above the water, negative below it. */
  height(x, y) {
    return this.chart.at(x - this.dx, y - this.dy);
  }

  /** The rock at a world point, if one stands there, and how far inside it (`inside`, 0 to 1). */
  rockAt(x, y) {
    const lx = x - this.dx, ly = y - this.dy;
    const ci = Math.floor(lx / ROCK_CELL), cj = Math.floor(ly / ROCK_CELL);
    let best = null;
    for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
      for (const rk of this.rockCells.get(`${i},${j}`) ?? []) {
        const inside = inRock(rk, lx, ly);
        if (inside > 0 && (!best || inside > best.inside)) best = { rock: rk, inside };
      }
    }
    return best;
  }

  /** Units of open water from a world point to the nearest land or rock, near enough (a few units' error). */
  clearance(x, y) {
    const F = this.field, c = F.c;
    const fx = (x - this.dx - BOUNDS.minX) / c, fy = (y - this.dy - BOUNDS.minY) / c;
    const i = Math.max(0, Math.min(F.nx - 2, Math.floor(fx))), j = Math.max(0, Math.min(F.ny - 2, Math.floor(fy)));
    const u = clamp01(fx - i), v = clamp01(fy - j);
    const k = j * F.nx + i, D = F.d;
    const inside = (D[k] * (1 - u) + D[k + 1] * u) * (1 - v) + (D[k + F.nx] * (1 - u) + D[k + F.nx + 1] * u) * v;
    // Beyond the chart's edge, the sea runs on.
    return inside + Math.hypot(Math.max(0, -fx, fx - F.nx + 1), Math.max(0, -fy, fy - F.ny + 1)) * c;
  }

  /** How high whatever stands at a world point rises over the water, for shot: -Infinity on open water. */
  top(x, y) {
    if (this.far(x, y)) return -Infinity;
    const h = this.height(x, y);
    if (h > 0) return h < TERRAIN.woodFrom ? TERRAIN.beach : TERRAIN.wood;
    const r = this.rockAt(x, y);
    return r ? r.rock.hgt : -Infinity;
  }

  /** What a ball or a hull strikes at a world point: 'rock', 'sand' (the beach) or 'wood' (the jungle). */
  ground(x, y) {
    const h = this.height(x, y);
    if (h > 0) return h < TERRAIN.grassFrom ? 'sand' : 'wood';
    return 'rock';
  }

  /**
   * Whether land or a rock standing higher than a gun's muzzle lies between two world points, so a ball fired
   * from one at the other would strike it: the line is run along in long strides over open water (as far as the
   * nearest land, `clearance`) and short ones near the shore.
   */
  screened(x0, y0, x1, y1) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 1e-6) return false;
    const b = this.box;
    if (Math.max(x0, x1) < b.x0 || Math.min(x0, x1) > b.x1 || Math.max(y0, y1) < b.y0 || Math.min(y0, y1) > b.y1) return false;
    const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
    for (let t = 0; t < len;) {
      const x = x0 + ux * t, y = y0 + uy * t;
      const room = this.clearance(x, y);
      if (room > TERRAIN.lineStep) { t += room; continue; }
      if (this.top(x, y) > GUNS.muzzleHeight) return true;
      t += TERRAIN.lineStep;
    }
    return false;
  }

  /**
   * How far a world point lies inside the land, and which way is open water: `{ depth, nx, ny }`, or null in the
   * water. The depth is the height over the chart's slope there (how far to the waterline, near enough), and the
   * way out runs down the slope.
   */
  inside(x, y) {
    const h = this.height(x, y);
    if (h <= 0) return null;
    const gx = (this.height(x + 1, y) - this.height(x - 1, y)) / 2, gy = (this.height(x, y + 1) - this.height(x, y - 1)) / 2;
    const g = Math.hypot(gx, gy);
    if (g < 1e-5) return { depth: 1, nx: 1, ny: 0 };
    return { depth: Math.min(4, h / g) + 0.05, nx: -gx / g, ny: -gy / g };
  }

  /**
   * Where a ship's hull lies on the land or rocks: each place she's on, `{ x, y, lx, ly, depth, nx, ny, rock }`
   * (`lx`, `ly` in her own frame; `nx`, `ny` the way she must go to come clear of it). On the land it's the one
   * corner, or middle of a side, of her outline driven furthest in; each rock is a round stone, however small, found
   * against the whole of her outline. Empty when she's clear.
   */
  touches(ship) {
    if (this.clearance(ship.x, ship.y) > ship.plan.radius + this.field.c * 2) return [];
    const poly = hullPolygon(ship);
    const out = [];
    let shore = null;
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length];
      for (const p of [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, lx: (a.lx + b.lx) / 2, ly: (a.ly + b.ly) / 2 }]) {
        const i = this.inside(p.x, p.y);
        if (i && (!shore || i.depth > shore.depth)) shore = { ...i, x: p.x, y: p.y, lx: p.lx, ly: p.ly, rock: false };
      }
    }
    if (shore) out.push(shore);
    const lx = ship.x - this.dx, ly = ship.y - this.dy, reach = ship.plan.radius + 6;
    const i0 = Math.floor((lx - reach) / ROCK_CELL), i1 = Math.floor((lx + reach) / ROCK_CELL);
    const j0 = Math.floor((ly - reach) / ROCK_CELL), j1 = Math.floor((ly + reach) / ROCK_CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      for (const rk of this.rockCells.get(`${i},${j}`) ?? []) {
        const t = rockOn(poly, rk.x + this.dx, rk.y + this.dy, rk.r * 0.85);
        if (t) out.push(t);
      }
    }
    return out;
  }

  /** The deepest place a ship's hull lies on the land or a rock (`touches`), or null. */
  touch(ship) {
    let best = null;
    for (const t of this.touches(ship)) if (!best || t.depth > best.depth) best = t;
    return best;
  }
}

/**
 * A round rock (middle `cx`, `cy`, radius `r`) against a hull's outline (`poly`, convex, with each corner's place
 * in her frame): how far she's on it and which way she must go to come off, or null if she's clear.
 */
function rockOn(poly, cx, cy, r) {
  let near = null, nd = Infinity, inside = true, sign = 0;
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k], b = poly[(k + 1) % poly.length];
    const ex = b.x - a.x, ey = b.y - a.y, len2 = ex * ex + ey * ey || 1;
    const t = clamp01(((cx - a.x) * ex + (cy - a.y) * ey) / len2);
    const qx = a.x + ex * t, qy = a.y + ey * t, d = Math.hypot(cx - qx, cy - qy);
    if (d < nd) { nd = d; near = { x: qx, y: qy, lx: a.lx + (b.lx - a.lx) * t, ly: a.ly + (b.ly - a.ly) * t }; }
    // Inside a convex outline the rock's middle lies on the same side of every edge.
    const cross = ex * (cy - a.y) - ey * (cx - a.x);
    if (cross !== 0) { if (!sign) sign = Math.sign(cross); else if (Math.sign(cross) !== sign) inside = false; }
  }
  if (!inside && nd >= r) return null;
  const d = nd || 1e-6;
  // Clear of her side, she's pushed straight off it; over her hull, the near side is carried past it.
  const nx = inside ? (cx - near.x) / d : (near.x - cx) / d, ny = inside ? (cy - near.y) / d : (near.y - cy) / d;
  return { ...near, depth: (inside ? nd + r : r - nd) + 0.05, nx, ny, rock: true };
}
