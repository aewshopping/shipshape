// A mainland shore, running right along any side of the map: the recipe a chart code makes for it, how it lies at every
// point, and where it's laid. A desert coast so far (the Barbary Coast, to the south): bays between points of rock or sand,
// some of them half shut by a long bar of dry sand with a lagoon behind it. The rules read it through a `Survey` like any
// island's (`chart.js`), and `desert.js` paints it. No DOM here.
//
// A coast's own frame: x along it from the west edge of the map to the east, y southward, inland, its shore lying about
// y = 0; one along another side is the same, turned (`TURNS`). Only sums, products and square roots decide where anything
// lies, so it's the same in any browser. Land along the south alone is charted in that frame; along any other sides, all of
// it together, in the world's (`Shores`).

import { AWASH, Chart, OPEN, SKERRIES, fbm, onStone, rockNear, rockOf, vnoise } from './chart.js';
import { CLIMES, SIDES_OF_MAP } from './atlas.js';
import { MAP } from './config.js';
import { clamp01, streamOf } from './util.js';

const REACH = 1104;   // units each way the coast is charted: the map's half, what's seen beyond its edge, and `SLIDE`
const STEP = 4;       // units between the points its shoreline is kept at
const INLAND = 912;   // how far south of its shore it's charted, so it always fills the map to its south edge and beyond
const OUT = 344;      // ...and how far north, for its points and the bars and stacks off them
const SLIDE = [0, 96, -96, 192, -192]; // how far along it may be slid, to bring the shore nearer the battle
const FAR = 380;      // ...tried only when it would otherwise lie further south of the middle than this
const CLEAR = 40;     // units of open water between its shallows and every deployment zone
const N = (2 * REACH) / STEP + 1;
/** Units of real desert behind the waterline: past it nothing is asked of the sand but that it's there, and one patch of dunes is laid over and over (`desert.js`). */
export const STRIP = 150;
/** A stream's water in the sea off its mouth: how far out it's seen (units), how much wider it grows each way a unit out, and how the set of the sea bends it (units aside, by the square of the way out). */
const OUTFLOW = { reach: 46, spread: 0.42, set: 0.011 };

// What the player's choices (`CHOICES`, atlas.js) make of a coast, a figure for each answer, the middle one's as it always was.
const ROOM = [0, 85, 170, 255, 340];         // units it's laid further off than it need lie, for sea room...
const LEAST = [260, 260, 260, 220, 180];     // ...and the least units of land left from the shore to the map's edge, however far off it's laid
const BAYS = { deep: [0.36, 0.65, 1, 1.25, 1.5], rough: [0.5, 0.75, 1, 1.4, 1.8], most: 200 }; // how deep its bays are bitten and how ragged its edge, against the usual; and the deepest bay a changed one may have, units
const ROCKY = [0, 0.34, 0.68, 0.85, 1];      // the share of its points that are rock, not sand...
const LEDGES = [0, 0, 0, 380, 150];          // ...and units between the ledges of rock along its beaches, the most it may be (0 for none)
const SPITS = { share: [0, 0, 0.45, 0.8, 1], breadth: [250, 250, 250, 200, 160], bite: [0.14, 0.14, 0.14, 0.08, 0.04] }; // the share of the bays fit for one that have a spit (but at least one, unless there are to be none), and how broad and how deep a bay must be to be fit
const STACKS = [0, 0.5, 1, 1.8, 3];          // how many stacks stand off its points, against the usual...
const AWASH_ROCKS = [0, 0.2, 0.4, 0.6, 0.85]; // ...and the share of the places at the foot of its rock that have a rock awash
const WOOD = [0, 0.35, 0.7, 0.9, 1.5];       // how thick a jungle stands, 1 and over a roof of leaves (`jungle.js`)
const GREEN = { clumps: [0, 0.4, 1, 1.9, 3.2], scrub: [0, 0.4, 1, 2.2, 4] }; // how many clumps of palms, and how thick the scrub, against the usual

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

/** What the coast has whichever way its shore runs: its noise, and the lists its features go in. */
function common(code, make, side) {
  // (Each side of the map's runs are its own; the south's are as they were when it was the only one.)
  const run = (name) => streamOf(code, side === 'south' ? `desert:${name}` : `desert:${side}:${name}`);
  const coast = run('coast'), rough = BAYS.rough[make.bays], { look, stone, soil } = CLIMES[make.clime];
  return {
    code, side, make, run, coast: true, look, stone, soil, wood: soil ? undefined : WOOD[make.green], grown: make.green,
    warp: { amp: span(coast, 14, 26) * rough, scale: span(coast, 40, 70), seeds: [seedOf(coast), seedOf(coast)] },
    rough: { amp: span(coast, 14, 24) * rough, scale: span(coast, 30, 50), seed: seedOf(coast) },
    dunes: seedOf(coast), coral: seedOf(coast), bars: seedOf(coast), swell: seedOf(coast),
    spits: [], outcrops: [], stacks: [],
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
function layBays(r) {
  const shape = r.run('shape'), rocks = r.run('rocks'), deep = BAYS.deep[r.make.bays];
  const heads = [];
  for (let x = -REACH - span(shape, 0, 200); ; x += span(shape, 210, 520)) {
    heads.push({ x, out: span(shape, 0, 90), half: span(shape, 22, 72), nose: span(shape, 14, 50), rock: rocks() < ROCKY[r.make.shore] });
    const h = heads[heads.length - 1];
    h.out *= deep; h.nose *= deep;
    if (x > REACH) break;
  }
  // Each bay is as deep as its own share of its breadth, and drawn over to one side, as the swell scours it.
  const bays = heads.slice(1).map((b, k) => ({ a: heads[k], b, share: shape() < 0.22 ? span(shape, 0.03, 0.1) : span(shape, 0.16, 0.4), skew: span(shape, -0.5, 0.5) }));
  if (deep !== 1) for (const b of bays) b.share = Math.min(b.share * deep, BAYS.most / Math.max(60, b.b.x - b.b.half - b.a.x - b.a.half));
  r.bays = bays;
  r.shore = lineOf((x) => {
    const bay = bays.find((b) => x < b.b.x) ?? bays[bays.length - 1];
    const x0 = bay.a.x + bay.a.half, x1 = bay.b.x - bay.b.half, long = Math.max(60, x1 - x0);
    const t = clamp01((x - x0) / long), u = t + bay.skew * t * (1 - t), v = 2 * u - 1;
    const h = x - bay.a.x < bay.b.x - x ? bay.a : bay.b, n = clamp01(1 - ((x - h.x) / h.half) ** 2);
    return -(bay.a.out + (bay.b.out - bay.a.out) * ease(t)) - h.nose * n + bay.share * long * (1 - v * v) * (1 + 0.5 * v * v) + bend(r, x, 35) * Math.min(1, deep);
  });
  for (const h of heads) {
    if (!h.rock) continue;
    const y = read(r.shore.y, h.x), size = h.half * span(rocks, 0.75, 1.1) + 8;
    r.outcrops.push(outcrop(rocks, h.x, y + size * span(rocks, 0.25, 0.6), size, span(rocks, 0.6, 0.95)));
    for (let k = 0, n = Math.round(Math.floor(rocks() * 5) * STACKS[r.make.rocks]); k < n; k++) r.stacks.push({ x: h.x + span(rocks, -1, 1) * h.half, y: y - span(rocks, 12, 60) });
  }
  // A rockier shore has ledges of it breaking through the beaches between.
  const apart = LEDGES[r.make.shore], ledge = r.run('ledges');
  if (apart) for (let x = -REACH; x < REACH; x += apart * span(ledge, 0.45, 1)) {
    const size = span(ledge, 20, 52);
    r.outcrops.push(outcrop(ledge, x, read(r.shore.y, x) + size * span(ledge, -0.1, 0.5), size, span(ledge, 0.5, 0.9)));
  }
}

/** Across the mouths of some of the deeper bays, a spit of dry sand growing from one of its points, with shallow water behind it. */
function laySpits(r) {
  const shape = r.run('spits'), n = r.make.spits;
  if (!n) return;
  const wide = r.bays.filter((b) => b.b.x - b.a.x > SPITS.breadth[n] && b.share > SPITS.bite[n]);
  // About half of them, usually, and one at least, wherever there's a bay to take it.
  const sure = wide.length ? wide[Math.floor(shape() * wide.length)] : null;
  for (const bay of wide) {
    const grows = shape() < SPITS.share[n], west = shape() < 0.5, breadth = bay.b.x - bay.a.x;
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

/** The recipe a chart code makes for the coast along a `side` of the map, as the player's choices have it (`make`): the shore, then what lies behind it. Each feature draws from a run of its own (`streamOf`). */
export function coastRecipe(code, make, side = 'south') {
  const r = common(code, make, side);
  layBays(r);
  laySpits(r);
  // Bare rocks standing out of the sand inland, whatever the shore.
  const inland = r.run('inland');
  for (let k = 0, n = 6 + Math.floor(inland() * 7); k < n; k++) {
    const x = span(inland, -1, 1) * REACH;
    r.outcrops.push(outcrop(inland, x, read(r.shore.y, x) + span(inland, 70, 420), span(inland, 16, 58)));
  }
  // (None breaks through at the water's edge of a shore that's to be all beach.)
  if (!make.shore) r.outcrops = r.outcrops.filter((o) => o.y - read(r.shore.y, o.x) > o.rx * 1.6 + 30);
  // Dry gullies winding down to the shore, seldom more than one in sight.
  const dry = r.run('gullies');
  r.gullies = Array.from({ length: 1 + Math.floor(dry() * 3) }, () => ({ x: span(dry, -0.95, 0.95) * REACH, seed: seedOf(dry), wide: span(dry, 5, 10) }));
  // The green places: a few clumps, most near the shore or a gully, and in about half the charts one oasis.
  const green = r.run('green'), more = r.run('more green');
  const clump = (run) => {
    const g = run() < 0.35 ? r.gullies[Math.floor(run() * r.gullies.length)] : null;
    const x = g ? g.x + span(run, -30, 30) : span(run, -1, 1) * REACH;
    return { x, y: read(r.shore.y, x) + span(run, 26, 190), palms: 2 + Math.floor(run() * 6), wide: span(run, 7, 18), seed: seedOf(run) };
  };
  const oasis = (run) => {
    const x = span(run, -0.7, 0.7) * REACH;
    return { x, y: read(r.shore.y, x) + span(run, 60, 150), palms: 20 + Math.floor(run() * 14), wide: 30, seed: seedOf(run) };
  };
  r.clumps = Array.from({ length: 9 + Math.floor(green() * 8) }, () => clump(green));
  if (green() < 0.5) r.oasis = oasis(green);
  // Greener or barer than usual: some of these left out, or more from a run of their own, so nothing else is moved by it.
  const n = Math.round(r.clumps.length * GREEN.clumps[make.green]);
  r.clumps = r.clumps.slice(0, n);
  while (r.clumps.length < n) r.clumps.push(clump(more));
  if (make.green < 2) delete r.oasis;
  else if (make.green > 2) r.oasis ??= oasis(more);
  r.scrub = GREEN.scrub[make.green];
  if (r.look !== 'desert') { r.clumps = []; delete r.oasis; } // (no other land has any of them)
  // Just as the game's land is drawn: the coral, and the rocks over it, are for the reefs.
  r.awash = { seed: seedOf(green), coral: 0.7 };
  r.paint = { wet: seedOf(green), ripples: seedOf(green), scrub: seedOf(green) };
  r.bounds = { minX: -REACH, minY: -OUT, maxX: REACH, maxY: INLAND };
  return r;
}

/** How high a shore stands `d` units inland of its waterline (or below it, off it), in the chart's own scale. */
function profile(d) {
  if (d < 0) return Math.max(-0.62, d * 0.0078);
  return d < 22 ? d * 0.0046 : 0.101 + Math.min(0.5, (d - 22) * 0.0022);
}

/** The last few shorelines worked out (`Lie.far`), so trying one choice after another about the same shore is quick. */
const shorelines = [];
const SHORELINES = 8;

/** How a coast lies at every point of its own frame, worked out from its recipe: what a `Survey` (`chart.js`) charts. */
export class Lie {
  #far = null;

  constructor(recipe) {
    this.recipe = recipe;
  }

  /** A point as the shore's small bends have it. */
  #bent(x, y) {
    const W = this.recipe.warp;
    const by = (k) => W.amp * (fbm(x / W.scale, y / W.scale, W.seeds[k], 2) - 0.5);
    return { wx: x + by(0), wy: y + by(1) };
  }

  /**
   * How far inland of the waterline each square of the coast lies (below 0, out to sea), square to the shore whichever
   * way it runs: reckoned at the shore from its slope there, then swept outward both ways over the whole of it.
   */
  get far() {
    if (this.#far) return this.#far;
    const r = this.recipe;
    // It hangs only on the shoreline, not on what stands about it: one worked out for this very shore will do.
    const same = shorelines.findIndex((o) => o.warp.amp === r.warp.amp && o.code === r.code && o.side === r.side && o.y.every((v, k) => v === r.shore.y[k]));
    const known = same < 0 ? { code: r.code, side: r.side, warp: r.warp, y: r.shore.y, far: this.#shoreline() } : shorelines.splice(same, 1)[0];
    shorelines.push(known);
    if (shorelines.length > SHORELINES) shorelines.shift();
    return (this.#far = known.far);
  }

  /** `far`, worked out. */
  #shoreline() {
    const r = this.recipe, B = r.bounds, c = 4;
    const F = new Chart(B.minX, B.minY, B.maxX - B.minX, B.maxY - B.minY, c), { v, nx, ny } = F;
    const up = new Int8Array(v.length);
    // North and south of all the shore's bends there's no need to ask which side of it a square lies.
    const north = Math.min(...r.shore.y) - r.warp.amp, south = Math.max(...r.shore.y) + r.warp.amp;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = B.minX + i * c, y = B.minY + j * c, k = j * nx + i;
      if (y < north || y > south) { up[k] = y > south ? 1 : -1; v[k] = up[k] * 1e6; continue; }
      const { wx, wy } = this.#bent(x, y);
      const gap = wy - read(r.shore.y, wx);
      up[k] = gap > 0 ? 1 : -1;
      v[k] = gap;
    }
    const line = v.slice();
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      // Beside the waterline: how far along the way to the square beyond it.
      let least = 1e6;
      const own = Math.abs(line[k]), side = up[k];
      const ask = (n) => { if (up[n] !== side) least = Math.min(least, (c * own) / (own + Math.abs(line[n]) + 1e-6)); };
      if (i > 0) ask(k - 1);
      if (i < nx - 1) ask(k + 1);
      if (j > 0) ask(k - nx);
      if (j < ny - 1) ask(k + nx);
      v[k] = least;
    }
    const D = c * Math.SQRT2;
    const sweep = (js, is, dj, di) => {
      for (let j = js; j >= 0 && j < ny; j -= dj) for (let i = is; i >= 0 && i < nx; i -= di) {
        const k = j * nx + i, m = j + dj, beside = i + di >= 0 && i + di < nx, back = i - di >= 0 && i - di < nx;
        if (beside && v[k + di] + c < v[k]) v[k] = v[k + di] + c;
        if (m < 0 || m >= ny) continue;
        const n = m * nx + i;
        if (v[n] + c < v[k]) v[k] = v[n] + c;
        if (beside && v[n + di] + D < v[k]) v[k] = v[n + di] + D;
        if (back && v[n - di] + D < v[k]) v[k] = v[n - di] + D;
      }
    };
    sweep(0, 0, -1, -1); sweep(ny - 1, nx - 1, 1, 1); sweep(0, nx - 1, -1, 1); sweep(ny - 1, 0, 1, -1);
    for (let k = 0; k < v.length; k++) v[k] *= up[k];
    return F;
  }

  height(x, y) {
    const r = this.recipe, off = this.far.at(x, y);
    if (off < -210) return -0.62;
    if (off > STRIP) {
      // Behind the strip of real desert nothing asks how the sand lies, only that it's sand, or rock.
      const k = this.rocky(x, y), h = profile(off);
      return k > 0.1 ? Math.max(h, 0.115 + Math.min(0.5, (k - 0.1) * 0.8)) : h;
    }
    // Well inland there's only the sand, rising slowly, and the rock.
    const { wx, wy } = off > 125 ? { wx: 0, wy: 0 } : this.#bent(x, y);
    const d = off + r.rough.amp * (fbm(x / r.rough.scale, y / r.rough.scale, r.rough.seed, 3) - 0.5) * 2 * clamp01(1 - Math.abs(off) / 120);
    let h = profile(d);
    // Sandbars lying along the shore a little way off, in patches.
    if (d < 0) {
      const bar = 1 - ((d + 52) / 17) ** 2;
      if (bar > 0) h += bar * 0.38 * clamp01((vnoise(wx / 70, 2.5, r.bars) - 0.5) * 3.2);
    }
    if (off < 125) for (const s of r.spits) {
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
    return onStone(h, k);
  }

  /** How far into an outcrop of rock a point lies: above 0 on it, ragged at its edges. */
  rocky(x, y) {
    return rockOf(this.recipe.outcrops, this.recipe.dunes + 3, x, y);
  }

  /** The same for points within `reach` of (`x`, `y`) (`rockNear`). */
  rockyNear(x, y, reach) {
    return rockNear(this.recipe.outcrops, this.recipe.dunes + 3, x, y, reach);
  }

  /** How near the middle of a dry gully a point lies: 1 along it, 0 at its banks, and less the further off. */
  gully(x, y) {
    const r = this.recipe;
    let k = -99;
    for (const g of r.gullies) {
      const mid = g.x + (fbm(y / 90, 1.5, g.seed, 3) - 0.5) * 190;
      k = Math.max(k, 1 - Math.abs(x - mid) / g.wide);
    }
    // It comes down out of the dunes at the back of the strip of real desert, where the patch of dunes begins.
    if (k > -4) k -= 5 * ease((this.far.at(x, y) - STRIP + 60) / 50);
    return k;
  }

  /**
   * How much of the water at a point is a stream's, where a gully has one in it: 1 in its mouth, spreading as it runs out from the
   * shore, carried aside by the set of the sea, and fading. `k` is that, and `along` and `over` where in it the point lies (units out from
   * the shore, and from its middle at -1 to its edge at 1); null well clear of any.
   */
  outflow(x, y) {
    const out = -this.far.at(x, y);
    if (out > OUTFLOW.reach || out < -40) return null;
    let best = null;
    for (const g of this.recipe.gullies) {
      if (Math.abs(x - g.x) > 180) continue;
      const run = Math.max(0, out), mid = g.x + (fbm(y / 90, 1.5, g.seed, 3) - 0.5) * 190 + (g.seed % 2 ? 1 : -1) * run * run * OUTFLOW.set;
      const wide = g.wide * (0.8 + 0.3 * clamp01((out + 14) / 14)) + run * OUTFLOW.spread;
      const over = (x - mid) / wide + (fbm(x / 11, y / 11, g.seed + 9, 2) - 0.5) * 1.1 * clamp01(run / 14);
      const k = clamp01((1 - Math.abs(over)) * 2.6) * clamp01((OUTFLOW.reach - run) / (OUTFLOW.reach * 0.7));
      if (k > 0 && !(best?.k > k)) best = { k, along: out, over };
    }
    return best;
  }

  /** Whether a point of the shallows lies in a lagoon, behind a spit of sand, and out of a stream's own mouth. */
  sheltered(x, y) {
    return this.gully(x, y) <= -1.6 && this.recipe.spits.some((s) => x > s.x0 && x < s.x1 && y > read(s.line.y, x) + 16);
  }

  /** The rocks in the sea (`Survey.rocks`): the stacks standing off its points, and smaller ones awash about the foot of any rock. */
  rocks(survey) {
    const r = this.recipe, ch = survey.chart, rocks = [];
    r.stacks.forEach((s, k) => {
      if (ch.at(s.x, s.y) > -0.03) return;
      if (rocks.every((o) => (o.x - s.x) ** 2 + (o.y - s.y) ** 2 > 150)) rocks.push({ x: s.x, y: s.y, ...SKERRIES[k % SKERRIES.length], kind: 'skerry', n: k % SKERRIES.length });
    });
    survey.scatter(5, r.awash.seed, (x, y, f, n) => {
      if (f > AWASH_ROCKS[r.make.rocks] || y > 700) return;
      const h = ch.at(x, y);
      if (h > -0.02 || h < -0.2 || Math.max(this.rocky(x, y), this.rocky(x, y + 12), this.rocky(x, y + 22)) < 0.02) return;
      rocks.push({ x, y, ...AWASH[n % AWASH.length], kind: 'awash', n: n % AWASH.length });
    });
    return rocks;
  }
}

/** Where the coast to the south lies (`lay`), from its survey. */
export const placeCoast = (zones, survey) => lay(zones, survey.recipe.make, [...survey.shore, ...survey.rocks.map((k) => [k.x, k.y])]); // (a stack may stand out in deep water)

/**
 * Where a coast lies, in its own frame, from the points of its shallows and rocks (`ground`): `ROOM` units further off than
 * the nearest it would come with them clear of every zone, slid along if a point stands under one of them. It always spans
 * the map, from end to end of its side and back to the edge. `turn` is the way that side lies (`TURNS`).
 */
function lay(zones, make, ground, turn = TURNS.south) {
  let best = null;
  for (const dx of SLIDE) {
    const near = ground.filter(([x, y]) => Math.abs(x + dx) < 420 && y < 250);
    let dy = -150;
    while (dy < 640 && near.some(([x, y]) => zones.some((z) => z.contains(...turn.out(x + dx, y + dy), -CLEAR)))) dy += 6;
    if (!best || dy < best.dy) best = { dx, dy };
    if (best.dy <= FAR) break;
  }
  best.dy = Math.max(best.dy, Math.min(best.dy + ROOM[make.room], MAP.half - LEAST[make.room]));
  return best;
}

/** How each side of the map's coast is turned from the south's: `out` from its own frame to the world, and `into` it again. */
const TURNS = {
  south: { out: (x, y) => [x, y], into: (x, y) => [x, y] },
  north: { out: (x, y) => [-x, -y], into: (x, y) => [-x, -y] },
  west: { out: (x, y) => [-y, x], into: (x, y) => [y, -x] },
  east: { out: (x, y) => [y, -x], into: (x, y) => [-y, x] },
};

const FRAME = 896;    // units each way from the middle of the map that a mainland along other sides than the south is charted
const AWAY = -210;    // units off a shore, out to sea, past which nothing of it shows
/**
 * Where two coasts meet, one long sweep of shore runs from the one round to the other: how far out from the corner it
 * begins, units, at the least and the most, the chart's own code choosing (drawn in as far as it must be to keep clear of the zones).
 */
const CORNER = [450, 800];
const SPOTS = 8;      // units between the points its shallows are felt for at, to lay it

/** The sides of the map a mainland lies along, by name. */
export const sidesOf = (make) => Object.keys(SIDES_OF_MAP).filter((k) => make.coast & SIDES_OF_MAP[k]);

/**
 * The recipe of a mainland along any sides of the map but the south alone, laid clear of the zones: each side's coast with
 * its place, and all that stands on them (`outcrops`, `clumps`, `oasis`) where it lies in the world.
 */
export function shoresRecipe(code, make, zones) {
  const all = Object.values(zones);
  const shores = sidesOf(make).map((side) => {
    const recipe = coastRecipe(code, make, side), lie = new Lie(recipe), turn = TURNS[side], ground = recipe.stacks.map((s) => [s.x, s.y]);
    for (let y = -OUT; y <= 256; y += SPOTS) for (let x = -900; x <= 900; x += SPOTS) if (lie.far.at(x, y) > AWAY && lie.height(x, y) > OPEN) ground.push([x, y]);
    return { side, lie, turn, back: Math.max(...recipe.shore.y.slice(76, -76)), ...lay(all, make, ground, turn) };
  });
  const first = shores[0].lie.recipe, corners = cornersOf(code, shores, all);
  const laid = (list) => shores.flatMap(({ lie, turn, dx, dy }) => (list(lie.recipe) ?? []).map((o) => {
    const [x, y] = turn.out(o.x + dx, o.y + dy);
    return { ...o, x, y };
  }));
  return {
    code, make, coast: true, shores, corners, look: first.look, stone: first.stone, soil: first.soil, wood: first.wood, grown: first.grown,
    dunes: first.dunes, coral: first.coral, awash: first.awash, paint: first.paint, scrub: first.scrub,
    outcrops: laid((r) => r.outcrops), clumps: laid((r) => r.clumps), oasis: laid((r) => r.oasis && [r.oasis])[0],
    bounds: { minX: -FRAME, minY: -FRAME, maxX: FRAME, maxY: FRAME },
  };
}

/** The corners of the map where two of its `shores` meet, each with how far out from it the shore between them begins (`CORNER`). */
function cornersOf(code, shores, zones) {
  const out = [];
  for (const [p, q] of [['north', 'east'], ['east', 'south'], ['south', 'west'], ['west', 'north']]) {
    const a = shores.find((s) => s.side === p), b = shores.find((s) => s.side === q);
    if (!a || !b) continue;
    const run = streamOf(code, `corner:${p}`), corner = { a, b, size: span(run, ...CORNER), seed: seedOf(run) };
    // The zones' outlines, every few units, must lie clear of it, its shallows and its rough edge.
    const edge = zones.flatMap((z) => [-1, -0.5, 0, 0.5, 1].flatMap((u) => [[u, -1], [u, 1], [-1, u], [1, u]].map(([d, w]) => z.world((d * z.depth) / 2, (w * z.width) / 2))));
    while (corner.size > 60 && edge.some((e) => across(corner, e.x, e.y) > -CLEAR - 70)) corner.size -= 10;
    out.push(corner);
  }
  return out;
}

/** How far inland a point lies of a shore on a side, reckoned as if it ran dead straight along the back of its deepest bay, so its bays are left as they are and don't bend the shore across a corner. */
const farFrom = ({ lie, turn, dy, back }, x, y) => turn.into(x, y)[1] - dy - back;

/** How far inland a point lies of the shore across a corner (below 0, out to sea). */
function across({ a, b, size }, x, y) {
  const u = farFrom(a, x, y) + size, v = farFrom(b, x, y) + size;
  if (u <= 0 || v <= 0) return Math.max(u, v) - size;
  return Math.sqrt(u * u + v * v) - size;
}

/** How a mainland along several sides of the map lies at every point of the world: wherever any of its coasts has land, it's land. */
export class Shores {
  #far = null;

  constructor(recipe) {
    this.recipe = recipe;
  }

  /** The most `fn(lie, x, y, far)` makes of a point, in each coast's own frame, of those it lies on or near. */
  #most(x, y, none, from, fn) {
    let most = none;
    for (const { lie, turn, dx, dy } of this.recipe.shores) {
      let [u, v] = turn.into(x, y);
      u -= dx; v -= dy;
      const off = lie.far.at(u, v);
      if (off > from) most = Math.max(most, fn(lie, u, v, off));
    }
    return most;
  }

  /** How far inland of the nearest waterline a point lies (below 0, out to sea), as a coast's own `far` has it. */
  get far() {
    return (this.#far ??= { at: (x, y) => this.recipe.corners.reduce((m, c) => Math.max(m, across(c, x, y)), this.#most(x, y, -1e6, -1e9, (lie, u, v, off) => off)) });
  }

  height(x, y) {
    let h = this.#most(x, y, -0.62, AWAY, (lie, u, v) => lie.height(u, v));
    for (const c of this.recipe.corners) {
      const off = across(c, x, y);
      if (off < AWAY) continue;
      // The same rough edge as the coasts it joins, with slow bends of its own.
      const { rough, warp } = this.recipe.shores[0].lie.recipe;
      const d = off + ((fbm(x / 110, y / 110, c.seed + 1, 2) - 0.5) * 46 + (fbm(x / rough.scale, y / rough.scale, c.seed, 3) - 0.5) * (rough.amp * 2 + warp.amp)) * clamp01(1 - Math.abs(off) / 120);
      h = Math.max(h, profile(d));
    }
    return h;
  }
  rocky(x, y) { return this.#most(x, y, -1, AWAY, (lie, u, v) => lie.rocky(u, v)); }
  rockyNear(x, y, reach) {
    const near = this.recipe.shores.flatMap(({ lie, turn, dx, dy }) => {
      const [u, v] = turn.into(x, y), rock = lie.rockyNear(u - dx, v - dy, reach);
      return rock ? [(p, q) => { const [a, b] = turn.into(p, q); return rock(a - dx, b - dy); }] : [];
    });
    return near.length ? (p, q) => near.reduce((m, rock) => Math.max(m, rock(p, q)), -1) : null;
  }
  gully(x, y) { return this.#most(x, y, -99, -20, (lie, u, v) => lie.gully(u, v)); }
  outflow(x, y) {
    let best = null;
    this.#most(x, y, 0, -OUTFLOW.reach, (lie, u, v) => { const f = lie.outflow(u, v); if (f && !(best?.k > f.k)) best = f; return 0; });
    return best;
  }

  sheltered(x, y) { return this.#most(x, y, 0, AWAY, (lie, u, v) => (lie.sheltered(u, v) ? 1 : 0)) > 0; }

  /** The rocks in the sea off every coast, each where it lies in the world. */
  rocks(survey) {
    return this.recipe.shores.flatMap(({ lie, turn, dx, dy }) => {
      const place = (x, y) => turn.out(x + dx, y + dy);
      return lie.rocks({
        chart: { at: (x, y) => survey.chart.at(...place(x, y)) },
        scatter: (step, seed, fn) => survey.scatter(step, seed, (x, y, f, n) => { const [u, v] = turn.into(x, y); fn(u - dx, v - dy, f, n); }),
      }).map((k) => { const [x, y] = place(k.x, k.y); return { ...k, x, y }; }).filter((k) => Math.max(Math.abs(k.x), Math.abs(k.y)) < FRAME);
    });
  }
}
