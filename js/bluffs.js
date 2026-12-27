// Ground that stands high (`RAISED`, config.js): the bluffs, and what it means to a gun to stand on one or fire at one. The rules' side of it, with no DOM: what one looks like
// is `bluffArt.js`. A bluff is a long scarp along the shore that rises out of the low ground at one end and dies away into it at the other, with the land behind
// falling gently back. A battery has the height of the ground it stands on (`ship.stand`, 0 for any ship), and everything here goes by that.

import { GUNS, RAISED } from './config.js';
import { boxOf, hash, inBox, inRing } from './util.js';

/** The level of ground `stand` units up: 0 low, 1 elevated, 2 high. */
export const levelAt = (stand = 0) => (stand >= RAISED.high ? 2 : stand >= RAISED.elevated ? 1 : 0);
/** What a level is called to a player; nothing, for low ground. */
export const levelName = (stand) => ['', 'elevated', 'high'][levelAt(stand)];
/** How many times as far as from low ground a gun standing at `stand` carries. */
export const carryOf = (stand = 0) => RAISED.carry[levelAt(stand)];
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
const GRID = 2;     // units between the points a bluff's ground is worked out at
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
    const d = read(g.ds), crest = read(g.cs);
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
 * A platform of masonry, built up to stand a battery on where there's no high ground to be had: on a reef, a shoal, a mole's head. Level on top and `high` units up, its walls straight down on every side. `x`, `y` is its
 * middle, and `c`, `s` the way its front faces; `long` across that and `deep` along it, its two front corners cut off. To the rules it's raised ground as a bluff is (`rise`).
 */
export class Plinth {
  constructor({ x, y, c, s, high, of = 'tufa' }) {
    const { long, deep, cut } = RAISED.plinth, f = deep / 2, w = long / 2;
    Object.assign(this, { x, y, c, s, high, of, made: true });
    this.ring = [[-f, -w], [f - cut, -w], [f, cut - w], [f, w - cut], [f - cut, w], [-f, w]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
    this.box = boxOf(this.ring);
    this.near = boxOf(this.ring, RAISED.footing * 2);
  }

  /** How high it stands at a point; 0 off it. */
  rise(x, y) {
    return inBox(this.box, x, y) && inRing(this.ring, x, y).d > 0 ? this.high : 0;
  }

  /** How far within its edge a point lies (`d`, below 0 outside), the way out from there (`nx`, `ny`), and how wide its wall is seen there (`wide`): `RAISED.footing` on the south, a third of that on the north. */
  face(x, y) {
    const { d } = inRing(this.ring, x, y), gx = d - inRing(this.ring, x + 0.05, y).d, gy = d - inRing(this.ring, x, y + 0.05).d, l = Math.sqrt(gx * gx + gy * gy) || 1;
    return { d, nx: gx / l, ny: gy / l, wide: RAISED.footing * (0.34 + 0.66 * ease((gy / l + 0.35) / 1.35)) };
  }

  /** How far within the foot of its walls, and of the boulders tipped about it, a point lies; -Infinity well off it. */
  under(x, y) {
    if (!inBox(this.near, x, y)) return -Infinity;
    const { d, wide } = this.face(x, y);
    return d + wide + RUBBLE;
  }
}

/** A bluff's edge: a curve through the points of its `rim`, broken into short pieces, each point with the way out from it (`nx`, `ny`), how high it stands (`h`) and how far along it is (`s`). */
function edgeOf(rim, seed) {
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
    const high = Math.max(0, h), o = (wave(run[k] / 8, seed) * 2.8 + wave(run[k] / 3, seed + 1) * 1.1) * Math.min(1, high / RAISED.step);
    return [x + smooth[k][0] * o, y + smooth[k][1] * o, high];
  });
  const out = normals(rough, 3);
  return rough.map(([x, y, h], k) => ({ x, y, h, nx: out[k][0], ny: out[k][1], s: run[k] }));
}
