// The roads that lead away from a town's gates (`roads` of a port's town, ports.js): no more than ground trodden bare and pale by feet and hooves, wandering as such a road does, with a broken edge, the marks of
// camels strung along it and a stone here and there put aside. Nothing grows on one. Only for the look of it: no rule reads them, and nobody walks them yet.

import { wave } from './bluffs.js';
import { ART_UNIT as U, hash } from './pixels.js';
import { RAMPS } from './palette.js';

const HALF = 2.3;          // units each side of its middle that a road is trodden
const STEP = 0.6;          // units between the points its line is kept at
const CELL = 8;            // units a side of the squares its points are sorted into
/** What's laid for it, widest first: how wide, as a share of its breadth, its colour and how strong. Darker earth thrown up either side, and pale dust down the middle. */
const TROD = [[1.6, 'desert', 2, 0.22], [1.25, 'desert', 2, 0.3], [0.95, 'desert', 5, 0.55], [0.7, 'desert', 5, 0.5]];

export class Roads {
  #cells = new Map();
  #marks = null;
  #shapes = null;

  /** `lines` are the points each passes through, in the frame of the land, and `clear(x, y)` whether the ground there is a road's to cross: not the sea, nor anything built. */
  constructor(lines, clear) {
    this.clear = clear;
    this.lines = lines.map((pts, n) => {
      // A curve through its points, with a wander of its own.
      const at = (k) => pts[Math.max(0, Math.min(pts.length - 1, k))], out = [];
      let s = 0;
      for (let k = 0; k < pts.length - 1; k++) {
        const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)], many = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / STEP));
        for (let i = 0; i < many; i++) {
          const t = i / many, f = (q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
          const g = (q) => 0.5 * (c[q] - a[q] + 2 * (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t + 3 * (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t);
          const x = f(0), y = f(1), gx = g(0), gy = g(1), l = Math.hypot(gx, gy) || 1, off = Math.min(1, s / 20) * (wave(s / 21, n * 7 + 1) * 3 + wave(s / 7, n * 7 + 2) * 0.7);
          out.push({ x: x - (gy / l) * off, y: y + (gx / l) * off, nx: -gy / l, ny: gx / l, s, w: HALF * (1 + wave(s / 9, n * 7 + 3) * 0.25) });
          s += STEP;
        }
      }
      for (const p of out) { const key = `${Math.floor(p.x / CELL)},${Math.floor(p.y / CELL)}`; if (!this.#cells.has(key)) this.#cells.set(key, []); this.#cells.get(key).push(p); }
      return out;
    });
  }

  /** Whether a point lies on a road, or within `by` units of the edge of one. */
  on(x, y, by = 0) {
    const a = Math.floor(x / CELL), b = Math.floor(y / CELL);
    for (let j = b - 1; j <= b + 1; j++) for (let i = a - 1; i <= a + 1; i++) for (const p of this.#cells.get(`${i},${j}`) ?? []) if ((p.x - x) ** 2 + (p.y - y) ** 2 < (p.w + by) ** 2) return true;
    return false;
  }

  /** Lay their colour on the soft ground (`g`, its canvas, already in world units): fading at the edges into what's either side. */
  wash(g) {
    TROD.forEach(([, ramp, tone, a], k) => {
      g.globalAlpha = a;
      g.fillStyle = RAMPS[ramp][tone];
      for (const shape of this.#laid[k]) g.fill(shape);
    });
    g.globalAlpha = 1;
  }

  /** The shapes they're laid in, for each of `TROD`, worked out once: a piece at a time, where one may lie, each a shape of its own so none is laid twice. */
  get #laid() {
    if (this.#shapes) return this.#shapes;
    const runs = [];
    for (const line of this.lines) {
      let run = null;
      for (const p of line) if (!this.clear(p.x, p.y)) run = null; else if (run) run.push(p); else runs.push(run = [p]);
    }
    return (this.#shapes = TROD.map(([wide]) => runs.filter((run) => run.length > 1).map((run) => {
      const shape = new Path2D(), edge = (p, side) => shape.lineTo(p.x + p.nx * p.w * wide * side, p.y + p.ny * p.w * wide * side);
      for (const p of run) edge(p, 1);
      for (const p of [...run].reverse()) edge(p, -1);
      return shape;
    })));
  }

  /** The crisp marks on them, each a pixel or two of art, worked out once: `[x, y, ramp, tone]`, sorted into squares. */
  get #scuffs() {
    if (this.#marks) return this.#marks;
    const out = new Map(), put = (x, y, ramp, tone) => { const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`; if (!out.has(key)) out.set(key, []); out.get(key).push([Math.floor(x * U), Math.floor(y * U), ramp, tone]); };
    this.lines.forEach((line, n) => line.forEach((p, k) => {
      if (!this.clear(p.x, p.y)) return;
      const to = (v, ramp, tone, i = 0, j = 0) => put(p.x + p.nx * v + i / U, p.y + p.ny * v + j / U, ramp, tone);
      // Its broken edge, darker on the side away from the sun; three strings of footprints winding along it; and stones thrown aside.
      for (const side of [-1, 1]) if (hash(k, side + 5, n + 61) < 0.5) for (let i = 0; i < 2; i++) to(side * p.w * (0.95 + hash(k, i, n + 62) * 0.2), 'desert', side * (p.nx + p.ny) < 0 ? 2 : 3, i);
      for (let q = 0; q < 3; q++) if ((k + q * 2) % 3 === 0 && hash(k, q, n + 63) < 0.75) to((q - 1) * p.w * 0.55 + wave(p.s / 6, n * 5 + q) * 0.6 + (Math.floor(k / 3) % 2 ? 0.25 : -0.25), 'desert', 3);
      if (hash(k, 9, n + 64) < 0.05) { const v = (hash(k, 10, n) < 0.5 ? -1 : 1) * p.w * (1.2 + hash(k, 11, n) * 0.5); for (const [i, j, t] of [[0, 0, 4], [1, 0, 3], [0, 1, 2], [1, 1, 1]]) to(v, 'stone', t, i, j); }
    }));
    return (this.#marks = out);
  }

  /** Draw those marks in the box `cam` sees, where a pixel of art is a pixel of the screen or more. */
  draw(ctx, cam, dpr, box) {
    const p = cam.scale / U;
    if (p * dpr < 0.999) return;
    const o = cam.toScreen(0, 0), dev = (v) => Math.round(v * dpr) / dpr;
    for (let j = Math.floor(box.minY / CELL); j <= box.maxY / CELL; j++) for (let i = Math.floor(box.minX / CELL); i <= box.maxX / CELL; i++) for (const [x, y, ramp, tone] of this.#scuffs.get(`${i},${j}`) ?? []) {
      ctx.fillStyle = RAMPS[ramp][tone];
      ctx.fillRect(dev(o.x + x * p), dev(o.y + y * p), dev(p), dev(p));
    }
  }
}
