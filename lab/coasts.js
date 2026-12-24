// Three ways to make a desert coast from a chart code, tried out before one is chosen for the game (PLANS/map-types.md,
// step 3). Each is a recipe-maker: a code always gives the same coast, through runs of its own (`streamOf`), and a new
// code a new one, so it's the recipe that's being judged and not any one chart. Drawn on lab/coasts.html.
//
// The coast's own frame: x along it from the west edge of the map to the east, y southward, inland, its shore lying about
// y = 0. Only sums, products and square roots decide where anything lies, so it's the same in any browser.

import { DRAUGHT } from '../js/config.js';
import { AWASH, Chart, Island, OPEN, SKERRIES, Survey, fbm, placeShoals, surveysOf, vnoise } from '../js/chart.js';
import { deployZones } from '../js/fleet.js';
import { clamp01, streamOf } from '../js/util.js';

/** The three approaches: what each is called, and what it's for. */
export const COASTS = {
  mix: ['Bays, headlands and spits', 'Bays between points of rock or sand, some of them half shut by a long bar of dry sand.'],
  bays: ['Bays and headlands', 'Long curved beaches, each between two rocky points.'],
  spits: ['Spits and lagoons', 'A low coast behind long bars of dry sand, with shallow water inside them.'],
  cape: ['Cape and gulf', 'One long rocky cape running out to sea, and one deep gulf.'],
};

const REACH = 1104;   // units each way the coast is charted: the map's half, what's seen beyond its edge, and `SLIDE`
const STEP = 4;       // units between the points its shoreline is kept at
const INLAND = 912;   // how far south of its shore it's charted, so it always fills the map to its south edge
const OUT = 420;      // ...and how far north, for a cape and the bars off it
const CELL = 2;       // units between the heights of the chart
const SLIDE = [0, 96, -96, 192, -192]; // how far along it may be slid, to bring the shore nearer the battle
const FAR = 380;      // ...tried only when it would otherwise lie further south of the middle than this
const CLEAR = 40;     // units of open water between its shallows and every deployment zone
const N = (2 * REACH) / STEP + 1;

const span = (run, lo, hi) => lo + run() * (hi - lo);
const seedOf = (run) => 1 + Math.floor(run() * 90000);
const ease = (t) => { const u = clamp01(t); return u * u * (3 - 2 * u); };

/** Read a line kept at every `STEP` along the coast. */
function read(line, x) {
  const f = Math.max(0, Math.min(N - 1.001, (x + REACH) / STEP)), i = Math.floor(f);
  return line[i] + (line[i + 1] - line[i]) * (f - i);
}

/** Where each point along the coast stands, `fn(x)`, and how the line slopes there, to reckon distances square to it. */
function lineOf(fn) {
  const y = Array.from({ length: N }, (_, i) => fn(i * STEP - REACH));
  const slope = y.map((_, i) => { const a = Math.max(0, i - 2), b = Math.min(N - 1, i + 2); const s = (y[b] - y[a]) / ((b - a) * STEP); return Math.sqrt(1 + s * s); });
  return { y, slope };
}

/** What every desert coast has, whichever way its shore is made: its noise, its gullies, its rocks inland, its green places. */
function common(code, kind) {
  const run = (name) => streamOf(code, `desert:${kind}:${name}`);
  const coast = run('coast');
  return {
    code, kind, run,
    warp: { amp: span(coast, 14, 26), scale: span(coast, 40, 70), seeds: [seedOf(coast), seedOf(coast)] },
    rough: { amp: span(coast, 14, 24), scale: span(coast, 30, 50), seed: seedOf(coast) },
    dunes: seedOf(coast), coral: seedOf(coast), bars: seedOf(coast), swell: seedOf(coast),
    lean: 0, spits: [], outcrops: [], stacks: [],
  };
}

/** A long slow bend all along the shore, `amp` units each way at most. */
const bend = (r, x, amp) => (fbm(x / 420 + 9, 3.7, r.swell, 2) - 0.5) * 2 * amp;

/** A rocky outcrop: `rx` along its axis and `ry` across it, `c`, `s` the way it lies. */
const outcrop = (run, x, y, size, long = span(run, 0.45, 0.85)) => {
  const t = span(run, -0.5, 0.5), d = 1 + t * t;
  return { x, y, rx: size, ry: size * long, c: (1 - t * t) / d, s: (2 * t) / d };
};

/**
 * Bays and headlands: blunt points at uneven distances, some of them rock and some only sand, a crescent of beach between
 * each and the next, now and then a long beach nearly straight.
 */
function baysOf(r) {
  const shape = r.run('shape'), rocks = r.run('rocks');
  const heads = [];
  for (let x = -REACH - span(shape, 0, 200); ; x += span(shape, 210, 520)) {
    heads.push({ x, out: span(shape, 0, 90), half: span(shape, 22, 72), nose: span(shape, 14, 50), rock: rocks() < 0.68 });
    if (x > REACH) break;
  }
  // Each bay is as deep as its own share of its breadth, and drawn over to one side, as the swell scours it.
  const bays = heads.slice(1).map((b, k) => ({ a: heads[k], b, share: shape() < 0.22 ? span(shape, 0.03, 0.1) : span(shape, 0.16, 0.4), skew: span(shape, -0.5, 0.5) }));
  r.bays = bays;
  r.shore = lineOf((x) => {
    const bay = bays.find((b) => x < b.b.x) ?? bays[bays.length - 1];
    const x0 = bay.a.x + bay.a.half, x1 = bay.b.x - bay.b.half, long = Math.max(60, x1 - x0);
    const t = clamp01((x - x0) / long), u = t + bay.skew * t * (1 - t), v = 2 * u - 1;
    const h = x - bay.a.x < bay.b.x - x ? bay.a : bay.b, n = clamp01(1 - ((x - h.x) / h.half) ** 2);
    return -(bay.a.out + (bay.b.out - bay.a.out) * ease(t)) - h.nose * n + bay.share * long * (1 - v * v) * (1 + 0.5 * v * v) + bend(r, x, 35);
  });
  for (const h of heads) {
    if (!h.rock) continue;
    const y = read(r.shore.y, h.x), size = h.half * span(rocks, 0.75, 1.1) + 8;
    r.outcrops.push(outcrop(rocks, h.x, y + size * span(rocks, 0.25, 0.6), size, span(rocks, 0.6, 0.95)));
    for (let k = 0, n = Math.floor(rocks() * 5); k < n; k++) r.stacks.push({ x: h.x + span(rocks, -1, 1) * h.half, y: y - span(rocks, 12, 60) });
  }
}

/** The owner's choice: bays and headlands, and across the mouths of some of the deeper bays a spit of dry sand growing from one of its points. */
function mixOf(r) {
  baysOf(r);
  const shape = r.run('spits');
  const wide = r.bays.filter((b) => b.b.x - b.a.x > 250 && b.share > 0.14);
  // About half of them, and one at least, wherever there's a bay to take it.
  const sure = wide.length ? wide[Math.floor(shape() * wide.length)] : null;
  for (const bay of wide) {
    const grows = shape() < 0.45, west = shape() < 0.5, breadth = bay.b.x - bay.a.x;
    const long = breadth * span(shape, 0.5, 0.78), x0 = west ? bay.a.x + bay.a.half * 0.4 : bay.b.x - bay.b.half * 0.4 - long;
    const back = span(shape, 0.12, 0.4), hook = span(shape, 0, 40), width = span(shape, 10, 18), deep = span(shape, 0.05, 0.11);
    const gaps = shape() < 0.5 ? [{ at: span(shape, 0.42, 0.75), half: span(shape, 13, 22) / long }] : [];
    if (!grows && bay !== sure) continue;
    const along = (px) => { const t = (px - x0) / long; return west ? t : 1 - t; };
    const ya = read(r.shore.y, bay.a.x), yb = read(r.shore.y, bay.b.x);
    const line = lineOf((px) => {
      const t = along(px), f = clamp01((px - bay.a.x) / breadth), shore = read(r.shore.y, px);
      const mouth = ya + (yb - ya) * f + bay.share * breadth * back * 4 * f * (1 - f) + 14;
      const e = ease(t / 0.24);
      return shore + (Math.min(mouth, shore - 34) - shore) * e + hook * ease((t - 0.78) / 0.22);
    });
    r.spits.push({ x0, x1: x0 + long, along, line, wide: width, gaps, long, deep });
  }
}

/** Spits and lagoons: a low, gentle shore, and off it bars of dry sand, each joined to it at one end, with gaps and shallow water inside. */
function spitsOf(r) {
  const shape = r.run('shape'), rocks = r.run('rocks');
  r.shore = lineOf((x) => bend(r, x, 60) + (fbm(x / 130, 8.2, r.swell + 5, 2) - 0.5) * 50);
  for (let x = -REACH - span(shape, 0, 300); x < REACH;) {
    const long = span(shape, 260, 560), off = span(shape, 60, 125), west = shape() < 0.5;
    const gaps = Array.from({ length: Math.floor(shape() * 3) }, () => ({ at: span(shape, 0.38, 0.86), half: span(shape, 14, 26) / long }));
    const wide = span(shape, 10, 19), hook = span(shape, 0, 0.5), x0 = x;
    // `t` runs from the end joined to the shore to the free end, which hooks back toward the land.
    const along = (px) => { const t = (px - x0) / long; return west ? t : 1 - t; };
    const line = lineOf((px) => { const t = along(px); return read(r.shore.y, px) - off * (ease(t / 0.32) - hook * ease((t - 0.8) / 0.2)); });
    r.spits.push({ x0, x1: x0 + long, along, line, wide, gaps, long, deep: span(shape, 0.05, 0.12) });
    x += long + span(shape, 90, 300);
  }
  for (let x = -REACH + span(rocks, 60, 400); x < REACH; x += span(rocks, 380, 800)) {
    const size = span(rocks, 22, 40);
    r.outcrops.push(outcrop(rocks, x, read(r.shore.y, x) + size * span(rocks, 0.5, 1.1), size));
  }
}

/** Cape and gulf: a shore with one great cape, leaning over, its rocks running on under the sea beyond it, and one deep gulf. */
function capeOf(r) {
  const shape = r.run('shape'), rocks = r.run('rocks');
  const side = shape() < 0.5 ? -1 : 1;
  const cape = { x: side * span(shape, 260, 520), out: span(shape, 190, 310), half: span(shape, 105, 170) };
  const gulf = { x: -side * span(shape, 60, 480), deep: span(shape, 150, 290), half: span(shape, 170, 290) };
  r.lean = span(shape, -0.55, 0.55);
  r.cape = cape;
  const hill = (x, k) => { const t = 1 - ((x - k.x) / k.half) ** 2; return t > 0 ? t * t * (k === cape ? 1 : 3 - 2 * t) : 0; };
  r.shore = lineOf((x) => -cape.out * hill(x, cape) + gulf.deep * hill(x, gulf) + bend(r, x, 45) + (fbm(x / 110, 5.1, r.swell + 5, 2) - 0.5) * 60);
  // Its spine of rock, from its root to its point, then stacks standing out to sea along the same line.
  const at = (f) => ({ x: cape.x + r.lean * f * cape.out, y: -f * cape.out });
  for (let f = 0.12; f < 1; f += span(rocks, 0.2, 0.34)) {
    const p = at(f);
    r.outcrops.push(outcrop(rocks, p.x + span(rocks, -14, 14), p.y, span(rocks, 24, 44) * (1.1 - 0.35 * f)));
  }
  for (let k = 0, n = 3 + Math.floor(rocks() * 5); k < n; k++) {
    const p = at(1 + (span(rocks, 8, 85)) / cape.out);
    r.stacks.push({ x: p.x + span(rocks, -34, 34), y: p.y });
  }
  for (const s of [-1, 1]) {
    if (rocks() < 0.35) continue;
    const x = gulf.x + s * gulf.half * span(rocks, 0.85, 1.05), size = span(rocks, 24, 42);
    r.outcrops.push(outcrop(rocks, x, read(r.shore.y, x) + size * 0.4, size));
  }
}

/** The recipe a chart code makes for one of the approaches (`COASTS`). */
export function coastRecipe(code, kind) {
  const r = common(code, kind);
  ({ mix: mixOf, bays: baysOf, spits: spitsOf, cape: capeOf })[kind](r);
  // Bare rocks standing out of the sand inland, whatever the shore.
  const inland = r.run('inland');
  for (let k = 0, n = 6 + Math.floor(inland() * 7); k < n; k++) {
    const x = span(inland, -1, 1) * REACH;
    r.outcrops.push(outcrop(inland, x, read(r.shore.y, x) + span(inland, 70, 420), span(inland, 16, 58)));
  }
  // Dry gullies winding down to the shore, seldom more than one in sight.
  const dry = r.run('gullies');
  // (Never down the back of a cape.)
  const spot = () => { let x; do x = span(dry, -0.95, 0.95) * REACH; while (r.cape && Math.abs(x - r.cape.x) < r.cape.half + 100); return x; };
  r.gullies = Array.from({ length: 1 + Math.floor(dry() * 3) }, () => ({ x: spot(), seed: seedOf(dry), wide: span(dry, 5, 10) }));
  // The green places: a few clumps, most near the shore or a gully, and in about half the charts one oasis.
  const green = r.run('green');
  r.clumps = Array.from({ length: 9 + Math.floor(green() * 8) }, () => {
    const g = green() < 0.35 ? r.gullies[Math.floor(green() * r.gullies.length)] : null;
    const x = g ? g.x + span(green, -30, 30) : span(green, -1, 1) * REACH;
    return { x, y: read(r.shore.y, x) + span(green, 26, 190), palms: 2 + Math.floor(green() * 6), wide: span(green, 7, 18), seed: seedOf(green) };
  });
  if (green() < 0.5) {
    const x = span(green, -0.7, 0.7) * REACH;
    r.oasis = { x, y: read(r.shore.y, x) + span(green, 60, 150), palms: 20 + Math.floor(green() * 14), wide: 30, seed: seedOf(green) };
  }
  // Just as the game's land is drawn: the coral, and the rocks over it, are for the reefs.
  r.awash = { seed: seedOf(green), coral: 0.7 };
  r.paint = { wet: seedOf(green), ripples: seedOf(green), scrub: seedOf(green) };
  r.look = 'desert';
  r.bounds = { minX: -REACH, minY: -OUT, maxX: REACH, maxY: INLAND };
  return r;
}

/** How high a shore stands `d` units inland of its waterline (or below it, off it), in the chart's own scale. */
function profile(d) {
  if (d < 0) return Math.max(-0.62, d * 0.0078);
  return d < 22 ? d * 0.0046 : 0.101 + Math.min(0.5, (d - 22) * 0.0022);
}

/** A coast, charted from its recipe: a `Survey` like any island's, so the game's own rules read it. */
export class CoastSurvey extends Survey {
  #chart = null;
  #rocks = null;

  /** The whole coast, or only the part of it in the box `part`. */
  constructor(recipe, part = recipe.bounds) {
    super(recipe, `coast-${recipe.kind}-${recipe.code}-${part.minX},${part.minY}`);
    this.bounds = part;
  }

  #far = null;

  /** A point as the shore's bends have it, leaned over with the cape. */
  #bent(x, y) {
    const r = this.recipe, W = r.warp;
    const wy = y + W.amp * (fbm(x / W.scale, y / W.scale, W.seeds[1], 2) - 0.5);
    let wx = x + W.amp * (fbm(x / W.scale, y / W.scale, W.seeds[0], 2) - 0.5);
    if (r.lean) wx += r.lean * Math.min(0, wy);
    return { wx, wy };
  }

  /**
   * How far inland of the waterline each square of the coast lies (below 0, out to sea), square to the shore whichever
   * way it runs: reckoned at the shore from its slope there, then swept outward both ways over the whole of it.
   */
  get far() {
    if (this.#far) return this.#far;
    const r = this.recipe, B = r.bounds, c = 4;
    const F = new Chart(B.minX, B.minY, B.maxX - B.minX, B.maxY - B.minY, c), { v, nx, ny } = F;
    const up = new Int8Array(v.length);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = B.minX + i * c, y = B.minY + j * c, k = j * nx + i, { wx, wy } = this.#bent(x, y);
      const gap = wy - read(r.shore.y, wx);
      up[k] = gap > 0 ? 1 : -1;
      v[k] = gap;
    }
    const line = v.slice();
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const at = [i > 0 && k - 1, i < nx - 1 && k + 1, j > 0 && k - nx, j < ny - 1 && k + nx].filter((n) => n !== false && up[n] !== up[k]);
      // Beside the waterline: how far along the way to the square beyond it.
      v[k] = at.length ? Math.min(...at.map((n) => (c * Math.abs(line[k])) / (Math.abs(line[k]) + Math.abs(line[n]) + 1e-6))) : 1e6;
    }
    const D = c * Math.SQRT2;
    const sweep = (js, is, dj, di) => {
      for (let j = js; j >= 0 && j < ny; j -= dj) for (let i = is; i >= 0 && i < nx; i -= di) {
        const k = j * nx + i;
        for (const [a, b, w] of [[di, 0, c], [0, dj, c], [di, dj, D], [-di, dj, D]]) {
          const n = i + a, m = j + b;
          if (n >= 0 && n < nx && m >= 0 && m < ny && v[m * nx + n] + w < v[k]) v[k] = v[m * nx + n] + w;
        }
      }
    };
    sweep(0, 0, -1, -1); sweep(ny - 1, nx - 1, 1, 1); sweep(0, nx - 1, -1, 1); sweep(ny - 1, 0, 1, -1);
    for (let k = 0; k < v.length; k++) v[k] *= up[k];
    this.#far = F;
    return F;
  }

  height(x, y) {
    const r = this.recipe, off = this.far.at(x, y);
    if (off < -210) return -0.62;
    const { wx, wy } = this.#bent(x, y);
    const d = off + r.rough.amp * (fbm(x / r.rough.scale, y / r.rough.scale, r.rough.seed, 3) - 0.5) * 2 * clamp01(1 - Math.abs(off) / 120);
    let h = profile(d);
    // Sandbars lying along the shore a little way off, in patches.
    if (d < 0) {
      const bar = 1 - ((d + 52) / 17) ** 2;
      if (bar > 0) h += bar * 0.38 * clamp01((vnoise(wx / 70, 2.5, r.bars) - 0.5) * 3.2);
    }
    for (const s of r.spits) {
      if (wx < s.x0 - 70 || wx > s.x1 + 70) continue;
      const t = s.along(wx), line = read(s.line.y, wx);
      // The water shut in behind it lies shoal, with deeper holes in it, deepening to its open end.
      const mouth = 0.86 + 0.2 * (fbm(x / 40, y / 40, r.bars + 6, 2) - 0.5);
      const shut = ease((t + 0.02) / 0.12) * ease((mouth - t) / 0.3);
      if (wy > line && off < 6) h = Math.max(h, -s.deep - 0.16 * (fbm(x / 48, y / 30, r.bars + 7, 2) - 0.42) - (1 - shut) * 0.5);
      // The bar itself, dry along its crest but for its gaps, each end of it rounded off as the sea leaves it.
      let end = Math.min(t * s.long + 40, (0.97 - t) * s.long);
      for (const g of s.gaps) end = Math.min(end, (Math.abs(t - g.at) - g.half) * s.long);
      const wide = s.wide * (0.7 + 0.7 * vnoise(wx / 45, 4.4, r.bars + 3));
      const q = Math.abs(wy - line) / read(s.line.slope, wx), past = Math.max(0, wide * 1.3 - end);
      const out = Math.sqrt(q * q + past * past * 0.6) - wide + (fbm(x / 16, y / 16, r.bars + 8, 2) - 0.5) * 7;
      h = Math.max(h, out < 0 ? Math.min(0.088, -out * 0.0095) : -out * 0.0105);
    }
    if (h > 0.1) h = Math.max(0.1, h + 0.16 * (fbm(x / 34, y / 22, r.dunes, 2) - 0.5));
    const k = this.rocky(x, y);
    // Rock stands higher than the sand on it, and goes down steeply into the water: its own shore, where a point of it runs out.
    if (k > -0.6) h = Math.max(h, k < 0.1 ? k * 1.15 : 0.115 + Math.min(0.5, (k - 0.1) * 0.8));
    return h;
  }

  /** How far into an outcrop of rock a point lies: above 0 on it, ragged at its edges. */
  rocky(x, y) {
    const r = this.recipe;
    let k = -1;
    for (const o of r.outcrops) {
      const dx = x - o.x, dy = y - o.y;
      if (Math.abs(dx) > o.rx * 1.6 || Math.abs(dy) > o.rx * 1.6) continue;
      const u = (dx * o.c + dy * o.s) / o.rx, v = (dy * o.c - dx * o.s) / o.ry;
      k = Math.max(k, 1 - (u * u + v * v));
    }
    return k <= -1 ? -1 : k + (fbm(x / 13, y / 13, r.dunes + 3, 3) - 0.5) * 1.5 - 0.12;
  }

  /** How near the middle of a dry gully a point lies: 1 along it, 0 at its banks, and less the further off. */
  gully(x, y) {
    const r = this.recipe;
    let k = -99;
    for (const g of r.gullies) {
      const mid = g.x + (fbm(y / 90, 1.5, g.seed, 3) - 0.5) * 190;
      k = Math.max(k, 1 - Math.abs(x - mid) / g.wide);
    }
    return k;
  }

  get chart() {
    if (this.#chart) return this.#chart;
    const B = this.bounds;
    const ch = new Chart(B.minX, B.minY, B.maxX - B.minX, B.maxY - B.minY, CELL);
    for (let j = 0; j < ch.ny; j++) for (let i = 0; i < ch.nx; i++) ch.v[j * ch.nx + i] = this.height(B.minX + i * CELL, B.minY + j * CELL);
    this.#chart = ch;
    return ch;
  }

  /** The rocks in the sea: the stacks the recipe stands off its points, and smaller ones awash about the foot of any rock. */
  get rocks() {
    if (this.#rocks) return this.#rocks;
    const r = this.recipe, ch = this.chart, rocks = [];
    r.stacks.forEach((s, k) => {
      const h = this.height(s.x, s.y);
      if (h > -0.03) return;
      if (rocks.every((o) => (o.x - s.x) ** 2 + (o.y - s.y) ** 2 > 150)) rocks.push({ x: s.x, y: s.y, ...SKERRIES[k % SKERRIES.length], kind: 'skerry', n: k % SKERRIES.length });
    });
    this.scatter(5, r.awash.seed, (x, y, f, n) => {
      if (f > 0.4 || y > 700) return;
      const h = ch.at(x, y);
      if (h > -0.02 || h < -0.2 || Math.max(this.rocky(x, y), this.rocky(x, y + 12), this.rocky(x, y + 22)) < 0.02) return;
      rocks.push({ x, y, ...AWASH[n % AWASH.length], kind: 'awash', n: n % AWASH.length });
    });
    this.#rocks = rocks;
    return rocks;
  }
}

/**
 * Where the coast lies: as far north as it will come with its shallows clear of every zone, slid along if a cape stands
 * under one of them. It always spans the map.
 */
export function placeCoast(zones, survey) {
  const ground = [...survey.shore, ...survey.rocks.map((k) => [k.x, k.y])]; // (a stack may stand out in deep water)
  let best = null;
  for (const dx of SLIDE) {
    const near = ground.filter(([x, y]) => Math.abs(x + dx) < 420 && y < 250);
    let dy = -150;
    while (dy < 640 && near.some(([x, y]) => zones.some((z) => z.contains(x + dx, y + dy, -CLEAR)))) dy += 6;
    if (!best || dy < best.dy) best = { dx, dy };
    if (best.dy <= FAR) break;
  }
  return best;
}

/** A whole battle's chart on one approach: its zones as the game lays them for the code, the coast, then its shoals. */
export function layCoast(code, kind, squadrons = []) {
  const run = streamOf(code, 'place');
  const zones = deployZones(run() * Math.PI * 2, squadrons);
  const both = Object.values(zones);
  const survey = new CoastSurvey(coastRecipe(code, kind));
  const at = placeCoast(both, survey);
  const coast = new Island({ ...at, survey });
  const shoals = placeShoals(both, coast, surveysOf(code, 'fewer shoals'), streamOf(code, 'shoals:place')).map((s) => new Island(s));
  return { zones, coast, shoals, survey, at };
}

export { DRAUGHT, OPEN };
