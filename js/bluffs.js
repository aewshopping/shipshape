// Ground that stands high (`RAISED`, config.js): the bluffs, and what it means to a gun to stand on one or fire at one. The rules' side of it, with no DOM: what one looks like
// is `bluffArt.js`. A bluff is a long scarp along the shore that rises out of the low ground at one end and dies away into it at the other, with the land behind
// falling gently back. A battery has the height of the ground it stands on (`ship.stand`, 0 for any ship), and everything here goes by that.

import { AMMO, BASTION, FORT, GUNS, RAISED, isRound } from './config.js';
import { boxOf, hash, inBox, inRing } from './util.js';

/** The level of ground `stand` units up: 0 low, 1 elevated, 2 high. */
export const levelAt = (stand = 0) => (stand >= RAISED.high ? 2 : stand >= RAISED.elevated ? 1 : 0);
/** What a level is called to a player; nothing, for low ground. */
export const levelName = (stand) => ['', 'elevated', 'high'][levelAt(stand)];
/** How many times as far as from low ground a gun standing at `stand` carries, loaded with `kind`: only round shot, hot or cold, gains by the height (the owner's choice), as grape and chain lose their force too soon. */
export const carryOf = (stand = 0, kind = 'round') => (isRound(kind) ? RAISED.carry[levelAt(stand)] : 1);
/** How far a shot of `kind` carries from a gun standing at `stand`. */
export const reachOf = (kind, stand = 0) => GUNS.range * AMMO[kind].range * carryOf(stand, kind);
/** Whether a gun and its mark, `dist` apart, are too nearly one above the other for either to be laid on the other: under a cliff its guns can't be pointed down so far, nor any below it up. */
export const tooSteep = (from = 0, to = 0, dist) => dist < RAISED.blind && Math.abs(levelAt(from) - levelAt(to)) > 1;

/** How high a ball fired from `h0` up, to come down to `h1` when it has gone `dist`, is on its way there: a function of how far it has gone (`Combat.#spawnBall` throws it so). */
export function flightPath(h0, h1, dist) {
  const T = dist / GUNS.ballSpeed, sag = 0.5 * GUNS.gravity * T * T;
  return (x) => { const f = x / dist; return h0 + (h1 - h0) * f + sag * f * (1 - f); };
}

const ease = (t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
/** Noise along a line, smooth, -1 to 1. */
export const wave = (s, seed) => { const i = Math.floor(s), f = ease(s - i); return (hash(i, seed, 41) * (1 - f) + hash(i + 1, seed, 41) * f) * 2 - 1; };
export const GRID = 2;     // units between the points that a bluff's or a mountain's ground is worked out at
const SKIRT = 4.2; // units about a fort's walls that a town keeps clear of
const SX = -0.6, SY = -0.8; // toward the sun, as `land.js` has it
const WING = RAISED.fort.wall / 2; // half the thickness of a parapet that carries its walls on
const WINGS = 2.4; // ...and units about it that nothing's left in
const RUBBLE = 1.4; // units beyond a platform's walls that boulders are tipped about their foot
const FULL = 14;    // units behind its edge that it stands at its full height, before it begins to fall away

/**
 * One bluff, from its recipe: `rim`, points along its edge (`[x, y, h]`, `h` how high it stands there, 0 at its ends), the low ground on its left hand as it runs; `back`, how far behind the edge the
 * ground takes to fall away to nothing; and `seed`, for how its edge is broken into buttresses and hollows. In the frame of the land it's on.
 */
export class Bluff {
  #lie = null;

  constructor({ rim, back, seed }) {
    this.back = back;
    this.seed = seed;
    this.edge = edgeOf(rim, seed);
    // All the ground it stands on, and a little more, for its foot.
    const xs = this.edge.map((p) => p.x), ys = this.edge.map((p) => p.y);
    // (To a whole even number of units, as its picture's pixels want.)
    this.x0 = 2 * Math.floor((Math.min(...xs) - back) / 2); this.x1 = 2 * Math.ceil((Math.max(...xs) + back) / 2);
    this.y0 = 2 * Math.floor((Math.min(...ys) - back) / 2); this.y1 = 2 * Math.ceil((Math.max(...ys) + back) / 2);
  }

  /** How far behind the edge a point lies (below 0, before it), and how far along it. */
  from(x, y) {
    const { edge } = this;
    let near = Infinity, out = 0, s = 0;
    for (let k = 0; k < edge.length - 1; k++) {
      const a = edge[k], b = edge[k + 1], ex = b.x - a.x, ey = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey || 1))), dx = x - a.x - ex * t, dy = y - a.y - ey * t, d = dx * dx + dy * dy;
      if (d < near) { near = d; out = ex * dy - ey * dx; s = a.s + (b.s - a.s) * t; }
    }
    return { d: Math.sqrt(near) * (out < 0 ? -1 : 1), s };
  }

  /**
   * How its ground lies at a point: how far behind the edge (`d`), how high the edge stands thereabouts (`crest`), drawn together from all along it so there's no seam where one part of it comes
   * nearer than another, and how high the ground is (`h`). Worked out once on a grid, and read between its points.
   */
  at(x, y) {
    const { x0, y0 } = this, g = (this.#lie ??= this.#survey());
    const u = Math.max(0, Math.min(g.nx - 1.01, (x - x0) / GRID)), t = Math.max(0, Math.min(g.ny - 1.01, (y - y0) / GRID)), i = Math.floor(u), j = Math.floor(t), n = j * g.nx + i, a = u - i, b = t - j;
    const read = (v) => (v[n] * (1 - a) + v[n + 1] * a) * (1 - b) + (v[n + g.nx] * (1 - a) + v[n + g.nx + 1] * a) * b;
    const crest = read(g.cs), four = [g.ds[n], g.ds[n + 1], g.ds[n + g.nx], g.ds[n + g.nx + 1]];
    // (Off past an end of the edge, what lies far behind it is next to what lies far before it, and there's no high ground between the two.)
    if (Math.max(...four) - Math.min(...four) > GRID * 4) return { d: -this.back, crest, h: 0 };
    const d = read(g.ds);
    return { d, crest, h: d < 0 ? 0 : crest * (1 - ease((d - FULL) / (this.back - FULL))) };
  }

  /** How high its ground stands at a point; 0 off it. */
  rise(x, y) {
    return x < this.x0 || y < this.y0 || x > this.x1 || y > this.y1 ? 0 : this.at(x, y).h;
  }

  #survey() {
    const { edge, x0, y0 } = this, nx = Math.ceil((this.x1 - x0) / GRID) + 2, ny = Math.ceil((this.y1 - y0) / GRID) + 2, ds = new Float32Array(nx * ny), cs = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * GRID, y = y0 + j * GRID;
      ds[j * nx + i] = this.from(x, y).d;
      let sum = 0, all = 0;
      for (const p of edge) { const q = (p.x - x) ** 2 + (p.y - y) ** 2 + 6, k = 1 / (q * q); sum += k * p.h; all += k; }
      cs[j * nx + i] = sum / all;
    }
    return { nx, ny, ds, cs };
  }
}

/**
 * A mountain, as the Rock of Gibraltar is: one mass of high ground, from its recipe. `foot` is a ring of points round it, `crest` the line its top runs along, across it from one end to the other (`[x, y, h]`, `h` how high it stands there),
 * and `seed` what breaks them up. Its ground goes evenly from the one to the other, as a sheet would hang stretched between them, so a slope is long and gentle where they lie far apart and sheer where they're close.
 */
export class Mountain {
  #lie = null;

  constructor({ foot, crest, seed }) {
    this.mountain = true;
    this.seed = seed;
    this.crest = edgeOf(crest, seed, 0.45);
    this.foot = edgeOf([...foot, foot[0]].map(([x, y]) => [x, y, RAISED.step]), seed + 20, 0.7);
    const xs = this.foot.map((p) => p.x), ys = this.foot.map((p) => p.y);
    this.x0 = 2 * Math.floor(Math.min(...xs) / 2) - 24; this.x1 = 2 * Math.ceil(Math.max(...xs) / 2) + 32; // (with room for its shadow, and to a whole even number of units)
    this.y0 = 2 * Math.floor(Math.min(...ys) / 2) - 20; this.y1 = 2 * Math.ceil(Math.max(...ys) / 2) + 32;
  }

  /** Its ground on a grid, worked out once: `nx` by `ny` points, `GRID` units apart, how high (`h`) it is at each, how far within its foot (`d`), and which side of its crest and how far from it (`o`, below 0 on the left hand as that runs). */
  get lie() { return (this.#lie ??= this.#survey()); }

  /** How its ground lies at a point: how far within its foot (`d`, below 0 outside), how high it is there (`h`), and how far to the right of its crest, as that runs (`o`, below 0 to the left). */
  at(x, y) {
    const { nx, ny, h, d, o } = this.lie, u = Math.max(0, Math.min(nx - 1.01, (x - this.x0) / GRID)), t = Math.max(0, Math.min(ny - 1.01, (y - this.y0) / GRID)), i = Math.floor(u), j = Math.floor(t), n = j * nx + i, a = u - i, b = t - j;
    const read = (v) => (v[n] * (1 - a) + v[n + 1] * a) * (1 - b) + (v[n + nx] * (1 - a) + v[n + nx + 1] * a) * b;
    return { d: read(d), h: read(h), o: read(o) };
  }

  /** How high its ground stands at a point; 0 off it. */
  rise(x, y) { return x < this.x0 || y < this.y0 || x > this.x1 || y > this.y1 ? 0 : this.at(x, y).h; }

  #survey() {
    const { crest, foot, x0, y0 } = this, nx = Math.ceil((this.x1 - x0) / GRID) + 1, ny = Math.ceil((this.y1 - y0) / GRID) + 1, size = nx * ny;
    const h = new Float32Array(size), d = new Float32Array(size), o = new Float32Array(size), free = [];
    /** The nearest of a line to a point: how far off, which side of it, and what `h` is there. */
    const nearest = (line, x, y, NEAR = 3) => {
      let best = Infinity, k = 0;
      for (let m = 0; m < line.length; m += NEAR) { const q = (line[m].x - x) ** 2 + (line[m].y - y) ** 2; if (q < best) { best = q; k = m; } }
      let near = Infinity, side = 1, up = 0;
      for (let m = Math.max(0, k - NEAR); m < Math.min(line.length - 1, k + NEAR); m++) {
        const a = line[m], b = line[m + 1], ex = b.x - a.x, ey = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey || 1))), dx = x - a.x - ex * t, dy = y - a.y - ey * t, q = dx * dx + dy * dy;
        if (q < near) { near = q; side = ex * dy - ey * dx < 0 ? -1 : 1; up = a.h + (b.h - a.h) * t; }
      }
      return { off: Math.sqrt(near) * side, up };
    };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const n = j * nx + i, x = x0 + i * GRID, y = y0 + j * GRID;
      d[n] = nearest(foot, x, y).off;
      const { off, up } = nearest(crest, x, y);
      o[n] = off;
      if (d[n] <= 0 || i === 0 || j === 0 || i === nx - 1 || j === ny - 1) continue;
      if (Math.abs(off) < GRID * 0.6) { h[n] = up; continue; }
      h[n] = (up * d[n]) / (d[n] + Math.abs(off)); // (near enough, to begin with)
      free.push(n);
    }
    // Each point the mean of its neighbours: a few score rounds of it, each going a little past the mark, so it settles sooner.
    for (let r = 0; r < 60; r++) for (const n of free) h[n] += 1.6 * ((h[n - 1] + h[n + 1] + h[n - nx] + h[n + nx]) / 4 - h[n]);
    return { nx, ny, h, d, o };
  }
}

/**
 * The fort a port's battery is the front of. To the rules a battery is only ever its own walls, guns and people (`FortPlan`); this is the masonry it's set in, drawn as those same walls carried on, so the two are seen as one:
 * pointed for a bastion (`shape` 'point') and square for a straight battery ('line'), its parapet running on from theirs round the flanks, a yard behind, and a gate, where a way out leads down from it, by which its
 * people run if it's to be blown up. Built up `high` units where there's no high ground to be had, on a reef, a shoal or a mole's head, it's raised ground to the rules as a bluff is (`rise`); on the ground (0),
 * it's nothing to them. `x`, `y` is the battery's middle and `c`, `s` the way it faces; `of` the ramp of its stone; `gate` the side its way out is on, 'back', 'right' or 'left'; and `way` the points that leads by, the first
 * `built` of them along a causeway. `sheer`: it's part of a quay or a mole (Gibraltar's), its walls rising clean from the water or the paving with no boulders about them, and its yard paved as that is.
 * `wings`, for one on the ground, are lines of parapet that carry its walls on along the edge of the quay, as thick and as high, so that the quay's end and the battery are one work (Toulon's moles).
 */
export class Plinth {
  #edges;

  constructor(recipe) {
    const F = RAISED.fort, { x, y, c, s, high = 0, of = 'tufa', shape = 'line', gate = 'back', way = [], built = 0, wings = [], half: w = F.half, back = F.back } = recipe;
    const f = F.front, world = ([u, v]) => [x + u * c - v * s, y + u * s + v * c];
    Object.assign(this, { recipe, x, y, c, s, high, of, back, half: w, made: true });
    let front;
    if (shape === 'point') {
      // Its two faces look out as the bastion's do, from a point as round.
      const r = BASTION.round + f - F.seat, at = f - r, [fc, fs] = [Math.cos(BASTION.face), Math.sin(BASTION.face)], run = (w - r * fs) / fc;
      front = [[at + r * fc - run * fs, w], ...[1, 0.5, 0, -0.5, -1].map((k) => [at + r * Math.cos(k * BASTION.face), r * Math.sin(k * BASTION.face)]), [at + r * fc - run * fs, -w]];
    } else front = [[f - F.corner, w], [f, w - F.corner], [f, F.corner - w], [f - F.corner, -w]];
    const ring = [[-back, w], ...front, [-back, -w]];
    let along = 0;
    // Each side of it, in the battery's own frame: where it begins, the way out from it, and how far round it that is; the last is the back.
    this.#edges = ring.map(([u, v], k) => {
      const [p, q] = ring[(k + 1) % ring.length], l = Math.hypot(p - u, q - v), e = { u, v, tu: (p - u) / l, tv: (q - v) / l, along, l, back: k === ring.length - 1, thick: shape === 'line' && Math.abs(q - v) < 0.01 ? FORT.wall : F.wall }; // (a straight battery's side walls are the thinner)
      along += l;
      return Object.assign(e, { nu: -e.tv, nv: e.tu });
    });
    this.ring = ring.map(world);
    // The way out: the gate, the ramp from it and the causeway from that.
    this.side = gate === 'right' ? { u: 4 - back, v: w, du: 0, dv: 1 } : gate === 'left' ? { u: 4 - back, v: -w, du: 0, dv: -1 } : { u: -back, v: 0, du: -1, dv: 0 };
    const G = this.side, off = (a, b = 0) => world([G.u + G.du * a - G.dv * b, G.v + G.dv * a + G.du * b]);
    this.ramp = high ? F.ramp : 0;
    const foot = off(this.ramp + (high ? 0 : 1));
    this.causeway = built ? [off(this.ramp - 0.5), ...way.slice(0, built)] : null;
    this.ends = this.causeway?.at(-1) ?? foot; // where that comes down to the ground
    this.out = [off(-1.5), foot, ...way];
    // A lantern either side of the gate.
    this.lanterns = [off(-1.4, F.gate + 1), off(-1.4, -F.gate - 1)].map(([a, b]) => ({ x: a, y: b }));
    this.fort = boxOf(this.ring);
    this.wings = wings.map((line) => ({ line, box: boxOf(line, WING + WINGS) }));
    this.box = boxOf([...this.ring, foot, ...(this.causeway ?? []), ...wings.flat()], 2 * F.path);
    this.skirt = boxOf(this.ring, SKIRT);
    const far = high * RAISED.shade;
    const all = boxOf([...this.ring, ...wings.flat()], WING);
    this.cast = high ? { x0: this.fort.x0, y0: this.fort.y0, x1: this.fort.x1 - SX * far, y1: this.fort.y1 - SY * far + RAISED.footing } : { x0: all.x0, y0: all.y0, x1: all.x1 + RAISED.low, y1: all.y1 + RAISED.low };
    this.clear = boxOf(this.out, F.path);
    this.near = boxOf([...this.ring, foot, ...(this.causeway ?? []), ...wings.flat()], 2 * F.path + RAISED.footing * 2);
  }

  /** A point of the land in the battery's own frame. */
  local(x, y) { return [(x - this.x) * this.c + (y - this.y) * this.s, (y - this.y) * this.c - (x - this.x) * this.s]; }

  /** How far within its walls' outer face a point lies (`d`, below 0 outside), and how the nearest of its walls runs there: `wall`, how far in from it, `along` it, how `thick` it is, its way out (`nu`, `nv`), and whether it's cut through there for the gate. */
  within(x, y) {
    const [u, v] = this.local(x, y), G = this.side;
    let d = Infinity, wall = Infinity, at = null, behind = Infinity;
    for (const e of this.#edges) {
      const off = -((u - e.u) * e.nu + (v - e.v) * e.nv);
      if (off < d) d = off;
      if (e.back) behind = off; else if (off < wall && (off < e.thick || wall > e.thick)) { wall = off; at = e; }
    }
    const open = Math.abs((u - G.u) * G.dv - (v - G.v) * G.du) < RAISED.fort.gate && (u - G.u) * G.du + (v - G.v) * G.dv > -4;
    return { d, wall, behind, open, along: at.along + (u - at.u) * at.tu + (v - at.v) * at.tv, nu: at.nu, nv: at.nv, thick: at.thick, u, v };
  }

  /** Where a point lies by the parapets that carry its walls on: how far in from one side of the nearest (`d`, below 0 outside it), how far `across` it from the side that looks toward (`nx`, `ny`), and `along` it. Null, well off them all. */
  onWing(x, y) {
    let best = null;
    for (const { line, box } of this.wings) {
      if (!inBox(box, x, y)) continue;
      for (let k = 0, run = 0; k < line.length - 1; k++) {
        const [p, q] = line[k], ex = line[k + 1][0] - p, ey = line[k + 1][1] - q, l = Math.sqrt(ex * ex + ey * ey), t = Math.max(0, Math.min(1, ((x - p) * ex + (y - q) * ey) / (l * l))), dx = x - p - ex * t, dy = y - q - ey * t, d = WING - Math.max(Math.abs(dx), Math.abs(dy), Math.sqrt(dx * dx + dy * dy) * 0.8);
        if (!best || d > best.d) best = { d, across: WING + (dx * ey - dy * ex) / l, along: run + t * l, nx: -ey / l, ny: ex / l };
        run += l;
      }
    }
    return best;
  }

  /** Whether one of its walls, that stand as high as the battery's, is at a point. */
  walled(x, y) {
    if (this.wings.length && this.onWing(x, y)?.d > 0) return true;
    if (!inBox(this.fort, x, y)) return false;
    const w = this.within(x, y);
    return w.d > 0 && w.wall < w.thick && !w.open;
  }

  /** Where a point lies on its way out, or null: `d`, how far within its edge, `along` it, `h`, how high it is there, and whether it's the ramp. */
  onWay(x, y) {
    if (!this.high || !inBox(this.near, x, y)) return null;
    const F = RAISED.fort, G = this.side, [u, v] = this.local(x, y), a = (u - G.u) * G.du + (v - G.v) * G.dv, b = Math.abs((u - G.u) * G.dv - (v - G.v) * G.du), r = Math.min(a, this.ramp - a + 0.01, F.path - b); // (it begins right at the gate, with no crack between them to stop a man)
    if (r > -1.5 && a > -0.01 && a <= this.ramp) return { d: F.path - b, along: a, h: this.high + (F.low - this.high) * (a / this.ramp), ramp: true };
    if (!this.causeway) return null;
    let d = -Infinity, along = 0, run = 0;
    for (let k = 0; k < this.causeway.length - 1; k++) {
      const [p, q] = this.causeway[k], ex = this.causeway[k + 1][0] - p, ey = this.causeway[k + 1][1] - q, l = Math.hypot(ex, ey), t = Math.max(0, Math.min(1, ((x - p) * ex + (y - q) * ey) / (l * l))), off = F.path - Math.hypot(x - p - ex * t, y - q - ey * t);
      if (off > d) { d = off; along = run + t * l; }
      run += l;
    }
    return { d, along, h: F.low, ramp: false };
  }

  /**
   * Whether a point is on the short flight of steps down from its gate, or within `by` units: `a`, how far down them, and `b` across from their middle; else null. One at ground level has them, as it still stands a few
   * feet up on its footing, but not one on a mole or a quay it's all of a piece with (`wings`), where the paving runs straight on. Only for the look of it: they're the ground to every rule.
   */
  onSteps(x, y, by = 0) {
    const G = this.side, F = RAISED.fort.steps;
    if (this.high || !this.recipe.sheer || this.wings.length || !inBox(this.near, x, y)) return null;
    const [u, v] = this.local(x, y), a = (u - G.u) * G.du + (v - G.v) * G.dv, b = Math.abs((u - G.u) * G.dv - (v - G.v) * G.du);
    return a > -0.3 - by && a < F.long + by && b < F.half + by ? { a, b } : null;
  }

  /** How high it stands at a point; 0 off it. */
  rise(x, y) {
    if (!inBox(this.box, x, y)) return 0;
    if (inBox(this.fort, x, y) && this.within(x, y).d > 0) return this.high;
    const w = this.onWay(x, y);
    return w?.d > 0 ? w.h : 0;
  }

  /** Whether a point is on the fort itself. */
  holds(x, y) { return inBox(this.fort, x, y) && this.within(x, y).d > 0; }

  /** Whether its shadow falls on a point of the ground or the water about it, away from the sun: a long one from the foot of its walls, which lies as far down the picture as they're drawn, or, if it's no higher than the quay, a short one from its parapet. */
  shades(x, y) {
    if (!inBox(this.cast, x, y)) return false;
    if (!this.high) { for (let t = 0.3; t < RAISED.low; t += 0.5) if (this.walled(x + SX * t, y + SY * t)) return true; return false; }
    for (let z = this.high; z > 0.6; z -= 1.2) for (let t = 0.3, y1 = y - (z / this.high) * (RAISED.footing - 0.6); t < z * RAISED.shade; t += 0.6) if (this.holds(x + SX * t, y1 + SY * t)) return true;
    return false;
  }

  /** Whether a point is within `SKIRT` of its walls, or inside them. (Asked for every point of a town, nearly all of them nowhere near it, so its box is asked first.) */
  skirts(x, y) { return (inBox(this.skirt, x, y) && inRing(this.ring, x, y).d > -SKIRT) || (this.wings.length > 0 && this.onWing(x, y)?.d > -WINGS); }

  /** How far within its edge a point lies (`d`, below 0 outside), the way out from there (`nx`, `ny`), and how wide its wall is seen there (`wide`): `RAISED.footing` on the south, a third of that on the north. */
  face(x, y) {
    const { d } = inRing(this.ring, x, y), gx = d - inRing(this.ring, x + 0.05, y).d, gy = d - inRing(this.ring, x, y + 0.05).d, l = Math.sqrt(gx * gx + gy * gy) || 1;
    return { d, nx: gx / l, ny: gy / l, wide: RAISED.footing * (0.34 + 0.66 * ease((gy / l + 0.35) / 1.35)) };
  }

  /** How far within the foot of its walls, and of the boulders tipped about it, a point lies; -Infinity well off it. */
  under(x, y) {
    if (!inBox(this.near, x, y)) return -Infinity;
    const { d, wide } = this.face(x, y), w = this.onWay(x, y);
    if (this.recipe.sheer && !this.high) return Math.max(d, this.onWing(x, y)?.d ?? -Infinity) - 0.5;
    if (this.recipe.sheer) return Math.max(d + wide - 0.5, w ? w.d : -Infinity); // (nothing's tipped about one that's all of a piece with a quay)
    return Math.max(this.high ? d + wide + RUBBLE : d + 1, w ? w.d + 1.6 : -Infinity);
  }

  /** How far forward of its post a battery of plan `P` is set, so that its walls lie along the fort's front, whatever its size: as far as it can go with all of it inside. */
  seat(P) {
    let on = RAISED.fort.seat - P.lines.stem;
    const inside = () => P.outline.every(([u, v]) => this.#edges.every((e) => e.back || (u + on - e.u) * e.nu + (v - e.v) * e.nv < 0.3));
    for (let k = 0; k < 16 && !inside(); k++) on -= 0.5;
    return on; // (one too big for the fort stands over its sides)
  }
}

/** A bluff's edge: a curve through the points of its `rim`, broken into short pieces, each point with the way out from it (`nx`, `ny`), how high it stands (`h`) and how far along it is (`s`). */
function edgeOf(rim, seed, broken = 1) {
  const pts = [], at = (k) => rim[Math.max(0, Math.min(rim.length - 1, k))];
  for (let k = 0; k < rim.length - 1; k++) {
    const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)], n = Math.max(1, Math.round(Math.sqrt((c[0] - b[0]) ** 2 + (c[1] - b[1]) ** 2) / 1.6));
    for (let i = 0; i < n; i++) { const t = i / n; pts.push([0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); }
  }
  pts.push(rim[rim.length - 1].slice());
  const normals = (of, reach) => of.map((_, k) => { const p = of[Math.max(0, k - reach)], q = of[Math.min(of.length - 1, k + reach)], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.sqrt(dx * dx + dy * dy) || 1; return [dy / l, -dx / l]; });
  let s = 0;
  const smooth = normals(pts, 2), run = pts.map((p, k) => (s += k ? Math.sqrt((p[0] - pts[k - 1][0]) ** 2 + (p[1] - pts[k - 1][1]) ** 2) : 0));
  const rough = pts.map(([x, y, h], k) => {
    const high = Math.max(0, h), o = (wave(run[k] / 8, seed) * 2.8 + wave(run[k] / 3, seed + 1) * 1.1) * broken * Math.min(1, high / RAISED.step);
    return [x + smooth[k][0] * o, y + smooth[k][1] * o, high];
  });
  const out = normals(rough, 3);
  return rough.map(([x, y, h], k) => ({ x, y, h, nx: out[k][0], ny: out[k][1], s: run[k] }));
}
