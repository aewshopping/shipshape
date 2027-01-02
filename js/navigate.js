// The navigation field: how far a ship must sail to reach a place, going round the land, as the master would
// pick it off the chart. Over the whole map (`MAP`), in squares `NAV.cell` a side, any square within `NAV.room` of
// land or rock counts as foul ground, and the water just beyond it dearer to sail. A field is worked out from a
// place outward over the rest (a Dijkstra run with whole-number costs and a bucket queue, sixteen ways from each
// square so the distances come out nearly straight), and read anywhere as the distance as she sails. The
// computer's captains use it only where land lies across the straight line, so on open water, and wherever the
// line is clear, they reckon exactly as they always did. No DOM: the rules use it.

import { MAP, NAV } from './config.js';
import { soundingOf } from './chart.js';

// The sixteen ways out of a square: along the grid, across it, and the knight's moves between, each with its
// length in tenths of a square and the squares it passes over, which must be open water too.
const WAYS = [];
for (const [i, j] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) WAYS.push({ i, j, w: 10, via: [] });
for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) WAYS.push({ i, j, w: 14, via: [[i, 0], [0, j]] });
for (const [i, j] of [[2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]]) {
  const si = Math.sign(i), sj = Math.sign(j);
  WAYS.push({ i, j, w: 22, via: Math.abs(i) === 2 ? [[si, 0], [si, sj]] : [[0, sj], [si, sj]] });
}
// The longest step, close in under the land where a square costs up to twice its length (`NAV.berth`).
const LONGEST = 44;
const UNREACHED = 0xffff;

/** The navigators of each battle's land, one a sounding of draught (`soundingOf`), made at first need. */
const pilots = new WeakMap();

/**
 * The navigator for the land of a battle (an `Island` or an `Archipelago`) for a ship drawing `draught`, who
 * counts the bank shallower than that as land; or null on open sea.
 */
export function pilotOf(land, draught = 0) {
  if (!land) return null;
  let byDraught = pilots.get(land);
  if (!byDraught) pilots.set(land, (byDraught = new Map()));
  const key = soundingOf(draught);
  let p = byDraught.get(key);
  if (!p) byDraught.set(key, (p = new Pilot(land, key)));
  return p;
}

/** The same for the coxes of ships' boats, who go where no ship could (`NAV.boat`). */
export function boatPilotOf(land) {
  if (!land) return null;
  let byDraught = pilots.get(land);
  if (!byDraught) pilots.set(land, (byDraught = new Map()));
  let p = byDraught.get('boat');
  if (!p) byDraught.set('boat', (p = new Pilot(land, 0, NAV.boat)));
  return p;
}

/**
 * Knows the water of one battle: which squares are foul, the field from the map's edge, and the fields from the
 * places the ships were last asked about (the last `NAV.kept`, by square).
 */
export class Pilot {
  #edge = null;
  #fields = new Map();

  /** `lane`: the water she wants about her (`NAV`, or a boat's). */
  constructor(land, draught = 0, lane = NAV) {
    this.line = lane.line;
    this.land = land;
    this.draught = draught;
    const c = NAV.cell;
    this.c = c;
    this.n = Math.ceil((2 * MAP.half) / c);
    this.x0 = -MAP.half;
    const n = this.n;
    // Foul ground: land, a rock, or too little water off it for a ship to keep her way; and within `NAV.berth`
    // beyond it, water that costs more to sail the nearer it lies (in eighths more, up to twice), so the way round
    // gives the land a wide berth rather than hugging the foul ground's edge.
    this.foul = new Uint8Array(n * n);
    this.dear = new Uint8Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = this.x0 + (i + 0.5) * c, y = this.x0 + (j + 0.5) * c;
      if (land.far(x, y, lane.room + lane.berth + c, draught)) continue;
      const room = land.clearance(x, y, draught);
      if (room < lane.room) this.foul[j * n + i] = 1;
      else if (room < lane.room + lane.berth) this.dear[j * n + i] = Math.round(8 * (1 - (room - lane.room) / lane.berth));
    }
    // Ways out of each square, as offsets in the grid, worked out once into flat arrays for the inner loop.
    const m = WAYS.length;
    this.ways = { m, di: new Int8Array(m), dj: new Int8Array(m), dk: new Int32Array(m), w: new Uint8Array(m), v0: new Int32Array(m), v1: new Int32Array(m), vias: new Uint8Array(m) };
    WAYS.forEach((w, q) => {
      const W = this.ways;
      W.di[q] = w.i; W.dj[q] = w.j; W.dk[q] = w.j * n + w.i; W.w[q] = w.w; W.vias[q] = w.via.length;
      if (w.via[0]) W.v0[q] = w.via[0][1] * n + w.via[0][0];
      if (w.via[1]) W.v1[q] = w.via[1][1] * n + w.via[1][0];
    });
  }

  /** The square a world point lies in, held to the map. */
  #cell(x, y) {
    const n = this.n;
    const i = Math.max(0, Math.min(n - 1, Math.floor((x - this.x0) / this.c)));
    const j = Math.max(0, Math.min(n - 1, Math.floor((y - this.x0) / this.c)));
    return { i, j, k: j * n + i };
  }

  /**
   * Whether a ship could sail straight from one world point to another without coming on land or a rock (within
   * `NAV.line` of it): the line is run along in long strides over open water and short ones near the shore.
   */
  clear(x0, y0, x1, y1) {
    const land = this.land;
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 1e-6) return true;
    const b = land.boxFor(this.draught), pad = this.line;
    if (Math.max(x0, x1) < b.x0 - pad || Math.min(x0, x1) > b.x1 + pad || Math.max(y0, y1) < b.y0 - pad || Math.min(y0, y1) > b.y1 + pad) return true;
    const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
    for (let t = 0; t <= len;) {
      const room = land.clearance(x0 + ux * t, y0 + uy * t, this.draught);
      if (room < pad) return false;
      t += Math.max(1.5, room - pad);
    }
    return true;
  }

  /** The distance as she sails from a world point to `to` (a world point), going round the land; null if no way. */
  toward(to, x, y) {
    const src = this.#cell(to.x, to.y);
    let f = this.#fields.get(src.k);
    if (f) {
      // Freshly asked for: last out, so it's kept longest.
      this.#fields.delete(src.k);
    } else {
      f = this.#march(this.#seeds(src));
      while (this.#fields.size >= NAV.kept) this.#fields.delete(this.#fields.keys().next().value);
    }
    this.#fields.set(src.k, f);
    return this.#read(f, x, y);
  }

  /** The heading to steer from (`x`, `y`) to come to `to` by the shortest way, with land across the straight line to it: for the nearest water to it, as she sails, that lies open `NAV.coxLook` off. Null if there's no way. */
  steer(to, x, y) {
    let best = null, least = Infinity;
    for (let k = 0; k < 24; k++) {
      const a = (k * Math.PI) / 12, px = x + Math.cos(a) * NAV.coxLook, py = y + Math.sin(a) * NAV.coxLook;
      if (!this.clear(x, y, px, py)) continue;
      const d = this.toward(to, px, py);
      if (d !== null && d < least) { least = d; best = a; }
    }
    return best;
  }

  /** The distance as she sails from a world point to the nearest edge of the map, going round the land. */
  toEdge(x, y) {
    if (!this.#edge) {
      const n = this.n, seeds = [];
      for (let a = 0; a < n; a++) for (const k of [a, (n - 1) * n + a, a * n, a * n + n - 1]) if (!this.foul[k]) seeds.push([k, 5]);
      this.#edge = this.#march(seeds);
    }
    return this.#read(this.#edge, x, y);
  }

  /**
   * The squares a field starts from: the place's own, or, if it lies on foul ground (a ship close under the land),
   * the open squares about it, each at its distance.
   */
  #seeds(src) {
    const n = this.n;
    if (!this.foul[src.k]) return [[src.k, 0]];
    const seeds = [];
    for (let r = 1; r <= NAV.reach && !seeds.length; r++) {
      for (let j = src.j - r; j <= src.j + r; j++) for (let i = src.i - r; i <= src.i + r; i++) {
        if (i < 0 || j < 0 || i >= n || j >= n || Math.max(Math.abs(i - src.i), Math.abs(j - src.j)) !== r) continue;
        if (!this.foul[j * n + i]) seeds.push([j * n + i, Math.round(10 * Math.hypot(i - src.i, j - src.j))]);
      }
    }
    return seeds.length ? seeds : [[src.k, 0]];
  }

  /**
   * Spread a field over the open water from its seeds (`[square, tenths]`): each square's distance in tenths of a
   * square, by a queue of buckets, one for each distance, as costs are whole numbers no longer than `LONGEST`.
   */
  #march(seeds) {
    const n = this.n, foul = this.foul, dear = this.dear, W = this.ways;
    const d = new Uint16Array(n * n).fill(UNREACHED);
    const ring = LONGEST + 1;
    const buckets = Array.from({ length: ring }, () => []);
    // The queue holds only distances within `LONGEST` of the one being worked, so the seeds start within it too.
    const first = Math.min(...seeds.map(([, w]) => w));
    let left = 0;
    for (const [k, w0] of seeds) {
      const w = Math.min(w0, first + LONGEST);
      if (w < d[k]) { d[k] = w; buckets[w % ring].push(k); left++; }
    }
    for (let at = first; left > 0; at++) {
      const b = buckets[at % ring];
      while (b.length) {
        const k = b.pop();
        left--;
        if (d[k] !== at) continue;
        const i = k % n, j = (k - i) / n;
        for (let q = 0; q < W.m; q++) {
          const ii = i + W.di[q], jj = j + W.dj[q];
          if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
          const k2 = k + W.dk[q];
          if (foul[k2]) continue;
          const to = at + W.w[q] + ((W.w[q] * dear[k2]) >> 3);
          if (to >= d[k2] || to >= UNREACHED) continue;
          if (W.vias[q] && (foul[k + W.v0[q]] || foul[k + W.v1[q]])) continue;
          d[k2] = to;
          buckets[d[k2] % ring].push(k2);
          left++;
        }
      }
    }
    return d;
  }

  /**
   * A field's distance at a world point, in units: the least, over the open squares about it, of the square's
   * distance and the straight way from its middle, so it runs smoothly from square to square. Null if none is
   * reached (she's shut in, or further than `NAV.reach` squares into foul ground).
   */
  #read(f, x, y) {
    const n = this.n, c = this.c;
    const { i, j } = this.#cell(x, y);
    let best = Infinity;
    // The squares about her first; close under the land, further out ring by ring until open water is found.
    for (let r = 1; r <= NAV.reach && best === Infinity; r++) {
      for (let jj = j - r; jj <= j + r; jj++) for (let ii = i - r; ii <= i + r; ii++) {
        if (ii < 0 || jj < 0 || ii >= n || jj >= n || (r > 1 && Math.max(Math.abs(ii - i), Math.abs(jj - j)) !== r)) continue;
        const v = f[jj * n + ii];
        if (v === UNREACHED) continue;
        const mx = this.x0 + (ii + 0.5) * c, my = this.x0 + (jj + 0.5) * c;
        best = Math.min(best, (v / 10) * c + Math.hypot(x - mx, y - my));
      }
    }
    return best === Infinity ? null : best;
  }
}

/**
 * How far `a` lies from `b` as a ship would sail it: the straight line where it's clear of the land (or there's no
 * land), else the way round by the field from `b` (never less than the straight line).
 */
export function sailingDistance(pilot, a, b) {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (!pilot || pilot.clear(a.x, a.y, b.x, b.y)) return d;
  const r = pilot.toward(b, a.x, a.y);
  return r === null ? d : Math.max(d, r);
}

/**
 * How far a world point lies from the edge of the map as a ship would sail to it: `edgeGap` where the way straight
 * out to the nearest edge is clear, else the way round by the field from the edge.
 */
export function sailToEdge(pilot, x, y, gap) {
  if (!pilot || gap <= 0) return gap;
  // The nearest edge, straight out.
  const ex = Math.abs(x) >= Math.abs(y) ? Math.sign(x) * MAP.half : x;
  const ey = Math.abs(x) >= Math.abs(y) ? y : Math.sign(y) * MAP.half;
  if (pilot.clear(x, y, ex, ey)) return gap;
  const r = pilot.toEdge(x, y);
  return r === null ? gap : Math.max(gap, r);
}
