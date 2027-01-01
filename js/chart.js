// The island's chart: the rules' own reckoning of the land, as the master's chart is
// his. Heights on a grid (above the water, negative below it), the rocks standing in
// the sea, and a coarse field of how far each spot lies from anything solid. The
// rules ask it only a few things: is this land, how high does it stand, which way is
// open water, and is there land between two points. The painter (`land.js`) draws the
// same heights and the same rocks, so what a captain sees is what his keel will find.
// Every island is made from a recipe, and every recipe from a chart code (`islandRecipe`): the same code, the same
// island, in any browser, so a battle can be refought. No DOM here: it runs in Node with the rest of the rules.

import { hash, clamp01, streamOf } from './util.js';
import { Bluff, Mountain, Plinth, flightPath } from './bluffs.js';
import { Town } from './town.js';
import { TERRAIN, GUNS, WIND, GROUND, DRAUGHT, DEPLOY, edgeGap } from './config.js';
import { hullPolygon } from './hitbox.js';
import { CLIMES, MAPS, SIDES_OF_MAP, readChart } from './atlas.js';
import { Lie, Shores, coastRecipe, placeCoast, shoresRecipe } from './coast.js';
import { PortLie, portRecipe } from './ports.js';

/** Units of open water kept between any land (its shallows too) and every deployment zone, and a lone island and the edge. */
const CLEAR = 40;
/** Units a side of the squares the rocks are kept in, to find those near a point. */
const ROCK_CELL = 12;
/** World units between the chart's heights. */
const CELL = 1;
/** ...and of a shoal's, which has no coast to draw finely, and of a mainland's, which is long. */
const SHOAL_CELL = 2;
/** The chart's height where an island's bare rocky heights begin. */
const HEIGHTS = 0.5;
/** The chart's height below which the sea is open water, nothing of the land showing. */
export const OPEN = -0.38;

// Points along her keel, as shares of her length from her middle, where she's sounded for the bottom (`sounding`).
const KEEL = [-0.45, -0.22, 0, 0.22, 0.45];

/**
 * Whether a ship (or a pose of hers: `x`, `y`, `heading`, `plan`) drawing `draught` lies on the bottom of the land's
 * banks (an `Island` or `Archipelago`), by the depth under points along her keel and any rock awash under her hull.
 * Null afloat; else the place she's driven deepest onto it, `{ over, x, y, lx, ly, bottom }` (`bottom` 'sand' or
 * 'rock'; sand is one ground to a keel, dry or under water), with `share`, how far onto it she's driven along her whole
 * keel against her draught (how slowly she works off), and `ahead`, whether the water deepens ahead of her stem so she may work off that way.
 */
export function sounding(land, ship, draught) {
  const fx = Math.cos(ship.heading), fy = Math.sin(ship.heading), L = ship.plan.length;
  let worst = null;
  let on = 0;
  for (const k of KEEL) {
    const lx = k * L;
    const x = ship.x + fx * lx, y = ship.y + fy * lx;
    const over = draught - land.depth(x, y);
    if (over <= 0) continue;
    on += over;
    if (!worst || over > worst.over) worst = { over, lx, ly: 0, x, y, bottom: null };
  }
  // A rock awash, which her keel line may pass beside. It stands at the waterline, so however light she is she's on
  // it while she's over it: it stops her short and holes her, but she can work off it.
  for (const r of land.awashUnder(ship)) {
    const over = draught - r.depth;
    if (over <= 0) continue;
    if (!worst || over > worst.over) worst = { over, lx: r.lx, ly: r.ly, x: r.x, y: r.y, bottom: 'rock' };
  }
  // The dry beach, which her stem or her side may run up onto before her keel does.
  if (land.clearance(ship.x, ship.y) <= ship.plan.radius + TERRAIN.field * 2) {
    for (const p of alongHull(hullPolygon(ship))) {
      const over = draught - land.depth(p.x, p.y);
      if (over <= draught) continue;
      if (!worst || over > worst.over) worst = { over, lx: p.lx, ly: p.ly, x: p.x, y: p.y, bottom: null };
    }
  }
  if (!worst) return null;
  worst.share = Math.min(1, on / (KEEL.length * draught));
  worst.bottom ??= land.bottom(worst.x, worst.y);
  const stem = L / 2, look = stem + GROUND.look;
  worst.ahead = floorAt(land, ship.x + fx * look, ship.y + fy * look) > floorAt(land, ship.x + fx * stem, ship.y + fy * stem);
  return worst;
}

/** Each corner of a hull's outline and the middle of each side, with their places in her own frame. */
function* alongHull(poly) {
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k], b = poly[(k + 1) % poly.length];
    yield a;
    yield { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, lx: (a.lx + b.lx) / 2, ly: (a.ly + b.ly) / 2 };
  }
}

/** How deep the water is at a world point, a rock standing there counted: shoaling to nothing toward its middle. */
function floorAt(land, x, y) {
  const d = land.depth(x, y);
  const r = land.rockAt(x, y);
  return r ? d * (1 - r.inside) : d;
}

/**
 * A draught rounded up to the soundings the shallows are reckoned in (`TERRAIN.sounding`), short of the open sea's
 * depth: 0 for the land itself.
 */
export function soundingOf(draught) {
  if (!(draught > 0)) return 0;
  return Math.min(-OPEN - TERRAIN.sounding, Math.ceil(draught / TERRAIN.sounding - 1e-9) * TERRAIN.sounding);
}

// ---------------------------------------------------------------- noise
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

// ---------------------------------------------------------------- recipes
/** The island generator's version: a change that would make old chart codes give other islands bumps it. */
export const CHART_VERSION = 5;

/**
 * The first island, as it lay before islands came from a code: kept as a recipe to prove the recipes draw it
 * unchanged. `lobes` are the swells of the bank the land stands on (middle, reach along and across its axis `c`,
 * `s`, and height), `warp` bends the whole coast, `rough` and `fine` ruffle it, `sea` is the water's height
 * over the bank, `falloff` how a lobe dies away (`exp`, as the first island did, or `poly`, exact in any browser),
 * and the rest seed the coral, the rocks over it (`awash`: the coral thick enough for them, `skerries`: how many)
 * and the painter's scatter (`paint`). `bounds` is the frame it's charted in.
 */
export const CLASSIC = {
  version: 1,
  lobes: [
    { x: 150, y: -80, rx: 170, ry: 120, h: 1.05, c: 1, s: 0 }, { x: 40, y: -150, rx: 90, ry: 60, h: 0.8, c: 1, s: 0 },
    { x: -150, y: 95, rx: 42, ry: 26, h: 0.75, c: 1, s: 0 }, { x: -60, y: 120, rx: 26, ry: 14, h: 0.45, c: 1, s: 0 },
  ],
  warp: { amp: 30, scale: 70, seeds: [3, 4] },
  rough: { amp: 0.28, scale: 45, seed: 7 },
  fine: { amp: 0.08, scale: 12, seed: 8 },
  sea: 0.6,
  falloff: 'exp',
  coral: 51,
  awash: { seed: 131, coral: 0.66 },
  skerries: { seed: 141, coral: 0.55, count: 7 },
  paint: { wet: 5, jungle: 101, palms: 111, ripples: 31 },
  bounds: { minX: -460, minY: -330, maxX: 520, maxY: 480 },
};

/** The most a chart may span, units each way: charting costs time by its area (a quarter second for the first island). */
const SPAN_MAX = { x: 1100, y: 1000 };
/** The land an island may have, square units: not a sandbank, nor a continent. */
const LAND = { min: 14000, max: 80000 };

/** How a lobe dies away from its middle, `q` its distance squared in its own reaches. */
function falloff(kind, q) {
  if (kind === 'exp') return Math.exp(-q);
  // (1 - q/8)^8: near enough exp(-q) where it matters, and only sums and products, so exact in any browser.
  const t = 1 - q / 8;
  if (t <= 0) return 0;
  const t2 = t * t, t4 = t2 * t2;
  return t4 * t4;
}

/**
 * How much rougher than usual the ground is where an island's swells come to `h`: all its `ragged` about its shore and on its bank, and none
 * out in the open sea, where it would raise specks of bank for miles about, and a chart to hold them.
 */
const raggedAt = (r, h) => 1 + (r.ragged - 1) * Math.max(0, Math.min(1, h * 5));

/** The height of a recipe's island at a point of its own frame: above the water, negative below it. */
export function heightOf(r, x, y) {
  const W = r.warp;
  const wx = x + W.amp * (fbm(x / W.scale, y / W.scale, W.seeds[0], 3) - 0.5), wy = y + W.amp * (fbm(x / W.scale, y / W.scale, W.seeds[1], 3) - 0.5);
  let h = 0;
  for (const L of r.lobes) {
    let dx = wx - L.x, dy = wy - L.y;
    if (L.s !== 0) { const u = dx * L.c + dy * L.s; dy = dy * L.c - dx * L.s; dx = u; }
    h += falloff(r.falloff, (dx / L.rx) ** 2 + (dy / L.ry) ** 2) * L.h;
  }
  const rough = r.rough.amp * (fbm(x / r.rough.scale, y / r.rough.scale, r.rough.seed, 3) - 0.5) + r.fine.amp * (fbm(x / r.fine.scale, y / r.fine.scale, r.fine.seed, 2) - 0.5);
  h += r.ragged ? rough * raggedAt(r, h) : rough;
  // A shoal never breaks the surface, however the noise falls between the points its crest was found at.
  return r.under != null ? Math.min(h - r.sea, -r.under) : h - r.sea;
}

/**
 * The highest a recipe's island could stand at a point, however the noise falls there: a few sums in place of all its
 * noise, to pass over the open sea about it quickly. The coast's warp shifts a point by half its `amp` each way at most.
 */
function mostAt(r, x, y) {
  const off = r.warp.amp * 0.708;
  const rough = (r.rough.amp + r.fine.amp) / 2;
  let h = r.ragged ? 0 : rough;
  for (const L of r.lobes) {
    if (L.h <= 0) continue;
    const dx = x - L.x, dy = y - L.y;
    const u = Math.abs(dx * L.c + dy * L.s), v = Math.abs(dy * L.c - dx * L.s);
    h += falloff(r.falloff, (Math.max(0, u - off) / L.rx) ** 2 + (Math.max(0, v - off) / L.ry) ** 2) * L.h;
  }
  if (r.ragged) h += rough * raggedAt(r, h);
  return h - r.sea;
}

/** A number between `lo` and `hi` from a run of them. */
const span = (run, lo, hi) => lo + run() * (hi - lo);
/** A seed for a noise or a scatter, from a run of them. */
const seedOf = (run) => 1 + Math.floor(run() * 90000);
/** A direction (`c`, `s`), any way round, made without trigonometry so it's exact in any browser. */
function bearing(run) {
  const t = span(run, -1, 1), d = 1 + t * t, c = (1 - t * t) / d, s = (2 * t) / d;
  return run() < 0.5 ? { c, s } : { c: -c, s: -s };
}

/**
 * Where a recipe's island lies and how much land it has: sampled every 4 units over a box generous enough for any
 * of its swells, the frame (`bounds`) round everything above the open sea with room for the surf and the trees, on
 * whole multiples of 8 units, and the land (square units).
 */
function survey(r) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const L of r.lobes) {
    if (L.h <= 0) continue;
    const R = 3 * Math.max(L.rx, L.ry) + r.warp.amp;
    x0 = Math.min(x0, L.x - R); x1 = Math.max(x1, L.x + R); y0 = Math.min(y0, L.y - R); y1 = Math.max(y1, L.y + R);
  }
  x0 = Math.floor(x0 / 4) * 4; y0 = Math.floor(y0 / 4) * 4;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, land = 0;
  for (let y = y0; y <= y1; y += 4) for (let x = x0; x <= x1; x += 4) {
    if (mostAt(r, x, y) <= OPEN) continue;
    const h = heightOf(r, x, y);
    if (h <= OPEN) continue;
    if (h > 0) land += 16;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const pad = 28;
  return { land, bounds: { minX: Math.floor((minX - pad) / 8) * 8, minY: Math.floor((minY - pad) / 8) * 8, maxX: Math.ceil((maxX + pad) / 8) * 8, maxY: Math.ceil((maxY + pad) / 8) * 8 } };
}

/**
 * The forms of island a recipe may take: the one island of a chart (`island`), and the smaller ones a sea of islands
 * is made of (`isle`), and the islets scattered among those (`islet`). `size` is the main swell's reach against the
 * first island's, `land` the land it may have (square units), and `cays` how many cays it may have off it (up to one
 * fewer).
 */
const FORMS = {
  island: { size: [0.65, 1.2], land: LAND, cays: 4 },
  isle: { size: [0.32, 0.58], land: { min: 3000, max: 24000 }, cays: 3 },
  islet: { size: [0.16, 0.3], land: { min: 600, max: 5000 }, cays: 2 },
};
/** ...and the forms the player may choose among (the `size` choice, atlas.js), from the tiniest to the hugest. */
const SIZES = [
  FORMS.islet, FORMS.isle, { size: [0.46, 0.84], land: { min: 8000, max: 45000 }, cays: 3 }, FORMS.island,
  { size: [1.05, 1.5], land: { min: 45000, max: 150000 }, cays: 4 },
];

// What the player's other choices make of islands and shoals, a figure for each answer, the middle one's as it always was.
const SHARES = [0, 0.25, 0.5, 1, 1.3];     // the share of a chart's shoals that are laid
const COASTS = [0.3, 0.65, 1, 1.35, 1.7];  // how ragged an island's coast, against the usual
const REEFS = [2, 0.05, 0, -0.045, -0.09]; // how much thicker than usual the coral must be for rocks to stand on it...
const TEETH = [0, 0.5, 1, 1.7, 2.6];       // ...and how many skerries stand off it, against the usual
const WOODS = [0, 0.35, 1, 1.45, 1.9];     // how thick an island's trees stand, against the usual
const STONY = [0, 0.15, 0.4, 0.7, 1];      // the share of the places along an island's shore where there's a ledge of bare rock, not beach...
const STACKS = [0, 0.2, 0.4, 0.65, 1];     // ...of the places off it where a stack might stand...
const RUBBLE = [0, 0.2, 0.4, 0.6, 0.85];   // ...and of those about its foot that have a rock awash
const BARS = [0, 0.25, 0.5, 0.75, 1];      // the share of the shoals that are long bars, not broad banks
const CRESTS = [[0.125, 0.165], [0.06, 0.15], null, [0.013, 0.07], [0.012, 0.03]]; // how deep the water over their crests, at the least and the most (null: as `SHOALS` has it)

/**
 * The shoals a chart code lays in open water: banks and bars of sand with no land above them. How many (`count`, at
 * fewest and most, and fewer of them where there's other land in the way already, `SHARES`), their
 * main swell's reach against the first island's (`size`), how many arms off it (up to one fewer than `arms`), how
 * deep the water over the crest (`crest`, chart depth: anything from the shallowest draught's trouble to only the
 * deep ships'), and the least water anywhere over one (`under`).
 */
// `foot` is how deep the sea floor lies about it, below the open sea's (`OPEN`), so its bank ends where it should.
// The shoals of a chart lie much the same way, as the tides that lay them run: each turned off the chart's own `set`
// by up to `veer` (a bank) or `veerBar` (a bar), each the tangent of half the turn.
// Some of them are bars, not banks (`BARS`): a long, narrow ridge of sand lying in a gentle curve, its
// `links` swells (fewest and most) each `pitch` units on from the last, `width` units across at the most, bent by up
// to `bend` (the tangent of half the turn) a swell, the noise that bends its edges cut to `warp` of a bank's. A bar
// longer than `piece` swells (fewest and most a piece) is broken by gaps `gap` pitches across, each with a channel
// `channel` units wide where the water lies `clear` deeper than the deepest ship draws: so no bar is a wall to a ship
// of the line, and a long one is a row of shorter ones.
const SHOALS = {
  count: [38, 46], size: [0.45, 0.95], foot: 0.55, arms: 3, crest: [0.015, 0.12], under: 0.012,
  veer: 0.25, veerBar: 0.15,
  links: [3, 8], pitch: [24, 36], width: [12, 22], bend: 0.06, warp: 0.35,
  piece: [2, 3], gap: [0.8, 1.2], channel: 34, clear: 0.04,
};

/**
 * One island's recipe from a chart code, of a `form` (`FORMS`): its swells (a main one, one to three arms joined to it, and
 * up to three cays off it), how ragged its coast, how thick its rocks. Its runs are named after `tag` (none for the chart's
 * one island, so every code made before seas of islands keeps its island; `isle1`, `isle2`... for the islands of a
 * sea of them, and `islet1`... for its islets, each its own). Each feature draws from a run of its own (`streamOf`), so
 * a feature added later changes none of these; a recipe that makes too little land, too much, or a chart too wide
 * to make quickly is drawn again from the same runs, so a code still always ends at the same island. How ragged its coast
 * is, `bays` (a figure of `COASTS`), is put on afterwards, so the island is the same one, smoother or more broken.
 */
function islandRecipe(code, tag, form, bays) {
  const run = (name) => streamOf(code, tag ? `${tag}:${name}` : name);
  const shape = run('shape'), coast = run('coast'), rocks = run('rocks'), paint = run('paint');
  const r = {
    version: CHART_VERSION,
    code,
    falloff: 'poly',
    sea: 0.6,
    warp: { amp: span(coast, 18, 48), scale: span(coast, 50, 90), seeds: [seedOf(coast), seedOf(coast)] },
    rough: { amp: span(coast, 0.2, 0.34), scale: span(coast, 35, 55), seed: seedOf(coast) },
    fine: { amp: span(coast, 0.05, 0.1), scale: 12, seed: seedOf(coast) },
    coral: seedOf(rocks),
    awash: { seed: seedOf(rocks), coral: span(rocks, 0.58, 0.72) },
    skerries: { seed: seedOf(rocks), coral: 0.55, count: Math.floor(span(rocks, 2, 10)) },
    paint: { wet: seedOf(paint), jungle: seedOf(paint), palms: seedOf(paint), ripples: seedOf(paint) },
  };
  if (tag) r.tag = tag;
  for (let tries = 0; ; tries++) {
    const size = span(shape, form.size[0], form.size[1]), main = bearing(shape);
    const rx = 165 * size, ry = rx * span(shape, 0.4, 0.85);
    // A point of the main swell's own frame (its reaches), in the island's.
    const at = (lx, ly) => ({ x: lx * rx * main.c - ly * ry * main.s, y: lx * rx * main.s + ly * ry * main.c });
    const lobes = [{ x: 0, y: 0, rx, ry, h: span(shape, 0.95, 1.1), ...main }];
    // Headlands and arms running out from it...
    for (let k = 0, n = 1 + Math.floor(shape() * 3); k < n; k++) {
      const way = bearing(shape), out = span(shape, 0.6, 1.25), arm = rx * span(shape, 0.25, 0.55);
      lobes.push({ ...at(way.c * out, way.s * out), rx: arm, ry: arm * span(shape, 0.35, 0.9), h: span(shape, 0.75, 1), ...bearing(shape) });
    }
    // ...bays bitten into its coast...
    for (let k = 0, n = Math.floor(shape() * 3); k < n; k++) {
      const way = bearing(shape), out = span(shape, 0.75, 1.1), bay = rx * span(shape, 0.2, 0.45);
      lobes.push({ ...at(way.c * out, way.s * out), rx: bay, ry: bay * span(shape, 0.5, 0.9), h: -span(shape, 0.35, 0.7), ...bearing(shape) });
    }
    // ...and cays lying off it.
    for (let k = 0, n = Math.floor(shape() * form.cays); k < n; k++) {
      const way = bearing(shape), out = span(shape, 1.3, 2.3), cay = span(shape, 18, 45);
      lobes.push({ ...at(way.c * out, way.s * out), rx: cay, ry: cay * span(shape, 0.5, 0.8), h: span(shape, 0.45, 0.85), ...bearing(shape) });
    }
    r.lobes = lobes;
    const { land, bounds: B } = survey(r);
    r.bounds = B;
    if (tries < 40 && (B.maxX - B.minX > SPAN_MAX.x || B.maxY - B.minY > SPAN_MAX.y || land < form.land.min || land > form.land.max)) continue;
    if (bays !== 1) {
      r.warp.amp *= bays;
      if (bays > 1) r.ragged = bays;
      else { r.rough.amp *= bays; r.fine.amp *= bays; }
      r.bounds = survey(r).bounds;
    }
    return r;
  }
}

/**
 * The kinds of map a chart is charted for as they're made (`MAPS`, atlas.js): open sea with only the code's shoals
 * (`shoals`), one island lying off the battle (`island`), a sea of islands (`islands`), or a desert mainland all along the south
 * (`desert`, `coast.js`), each charted on its own, though those with land have the first half of the same shoals.
 * (The battle settings' deep sea, with nothing but water, needs no chart till the player puts something in it.)
 */
export const KINDS = ['shoals', 'island', 'islands', 'desert', 'tripoli', 'malta', 'gibraltar', 'toulon', 'porte'];

/** A sea of islands: how many, at fewest and at most, and how many islets besides, for a few of them, the usual several, or many. */
const ISLES = { few: { isles: [2, 2], islets: [2, 2] }, several: { isles: [3, 5], islets: [3, 5] }, many: { isles: [7, 9], islets: [4, 6] } };

/** The surveys of a map's islands (`make`, its choices), in the order they're laid off the battle: the one, or those of a sea of them and then its islets, their numbers from a run of its own. */
function isleSurveys(seed, make) {
  const some = [null, null, ISLES.few, ISLES.several, ISLES.many][make.isles];
  if (!make.isles) return [];
  const of = (tag, form, cell) => piece(`${seed}-${tag}-${SIZES.indexOf(form)}${make.bays}`, () => Object.assign(islandRecipe(seed, tag, form, COASTS[make.bays]), cell && { cell }), make);
  if (!some) return [of('', SIZES[make.size])];
  const count = streamOf(seed, 'isles');
  const draw = ([least, most]) => least + Math.floor(count() * (most - least + 1));
  const n = draw(some.isles), islets = draw(some.islets);
  return [
    // (Several big ones are charted more coarsely, as a mainland is.)
    ...Array.from({ length: n }, (_, k) => of(`isle${k + 1}`, SIZES[make.size], make.size > 1 && SHOAL_CELL)),
    ...Array.from({ length: islets }, (_, k) => of(`islet${k + 1}`, FORMS.islet)),
  ];
}

/**
 * The surveys of a chart's shoals (`SHOALS`), the first of them if there are to be fewer, the same whatever other land there
 * is, from runs of their own, so the islands are as they were. Each is an island's recipe whose swells are found, then sunk
 * until the crest lies as deep as its own run says.
 */
function shoalSurveys(seed, make) {
  const count = streamOf(seed, 'shoals');
  const n = Math.round((SHOALS.count[0] + Math.floor(count() * (SHOALS.count[1] - SHOALS.count[0] + 1))) * SHARES[make.shoals]);
  // The way the chart's shoals run, from a run of its own.
  const set = bearing(streamOf(seed, 'shoals:set'));
  return Array.from({ length: n }, (_, k) => piece(`${seed}-shoal${k + 1}-${make.bars}${make.depth}`, () => shoalRecipe(seed, `shoal${k + 1}`, set, make), { ...make, shore: 0 }));
}

/** A direction turned by an angle given as the tangent of half of it: no trigonometry, so exact in any browser. */
function turned(way, t) {
  const d = 1 + t * t, bc = (1 - t * t) / d, bs = (2 * t) / d;
  return { c: way.c * bc - way.s * bs, s: way.s * bc + way.c * bs };
}

/** A bank's swells: a broad main one, lying near the chart's `set`, and up to two arms off it. */
function bankLobes(shape, set) {
  const size = span(shape, SHOALS.size[0], SHOALS.size[1]), main = turned(set, span(shape, -SHOALS.veer, SHOALS.veer));
  const rx = 165 * size, ry = rx * span(shape, 0.3, 0.7);
  const at = (lx, ly) => ({ x: lx * rx * main.c - ly * ry * main.s, y: lx * rx * main.s + ly * ry * main.c });
  const lobes = [{ x: 0, y: 0, rx, ry, h: 1, ...main }];
  for (let k = 0, n = Math.floor(shape() * SHOALS.arms); k < n; k++) {
    const way = bearing(shape), out = span(shape, 0.5, 1.1), arm = rx * span(shape, 0.3, 0.6);
    lobes.push({ ...at(way.c * out, way.s * out), rx: arm, ry: arm * span(shape, 0.35, 0.9), h: span(shape, 0.7, 0.95), ...bearing(shape) });
  }
  return lobes;
}

/**
 * A bar's swells: a chain of long, narrow ones, each laid along the way the bar runs there, which bends a little
 * from one to the next, the same way on the whole so the bar lies in a curve, broken into pieces of a few swells with
 * a gap between, then turned so it runs, end to end, near the chart's `set`, and centred on her middle. Returns the
 * swells and the gaps (`a`, `b`: the swells either side of each, in the bar's frame). The turns are made without
 * trigonometry (half-angle tangents, and the turn between two directions from their dot and cross products), so it's
 * the same bar in any browser.
 */
function barLobes(shape, set) {
  const n = SHOALS.links[0] + Math.floor(shape() * (SHOALS.links[1] - SHOALS.links[0] + 1));
  const pitch = span(shape, SHOALS.pitch[0], SHOALS.pitch[1]), width = span(shape, SHOALS.width[0], SHOALS.width[1]);
  const curve = span(shape, -SHOALS.bend, SHOALS.bend);
  const pieceOf = () => SHOALS.piece[0] + Math.floor(shape() * (SHOALS.piece[1] - SHOALS.piece[0] + 1));
  let way = { c: 1, s: 0 }, x = 0, y = 0, left = pieceOf();
  const lobes = [], gaps = [];
  for (let k = 0; k < n; k++) {
    lobes.push({ x, y, rx: pitch * span(shape, 0.8, 1.05), ry: width * span(shape, 0.6, 1), h: span(shape, 0.7, 1), ...way });
    // The end of a piece, with more of the bar to come (never a lone swell at its tail): a gap before the next.
    let step = pitch;
    if (--left <= 0 && n - k - 1 >= 2) {
      step += span(shape, SHOALS.gap[0], SHOALS.gap[1]) * pitch;
      gaps.push({ a: k, b: k + 1 });
      left = pieceOf();
    }
    x += way.c * step; y += way.s * step;
    way = turned(way, curve + span(shape, -0.5, 0.5) * SHOALS.bend);
  }
  // Turned so its ends lie along the way it should run: from the line between them to that way.
  const end = lobes[n - 1], len = Math.sqrt(end.x * end.x + end.y * end.y) || 1;
  const to = turned(set, span(shape, -SHOALS.veerBar, SHOALS.veerBar));
  const c = (end.x * to.c + end.y * to.s) / len, s = (end.x * to.s - end.y * to.c) / len;
  const mx = lobes.reduce((t, L) => t + L.x, 0) / n, my = lobes.reduce((t, L) => t + L.y, 0) / n;
  for (const L of lobes) {
    const lx = L.x - mx, ly = L.y - my;
    Object.assign(L, { x: lx * c - ly * s, y: lx * s + ly * c, c: L.c * c - L.s * s, s: L.s * c + L.c * s });
  }
  return { lobes, gaps };
}

/**
 * Whether every gap in a bar (`barLobes`) leaves a channel a ship of the line can sail through: water deeper than the
 * deepest draught by `SHOALS.clear` across a stretch `SHOALS.channel` wide about the middle of the gap, from well to
 * one side of the bar to well to the other (its width and the warp of its edges).
 */
function gapsClear(r, lobes, gaps) {
  const deep = -(DRAUGHT.deep + SHOALS.clear);
  return gaps.every(({ a, b }) => {
    const A = lobes[a], B = lobes[b];
    const dx = B.x - A.x, dy = B.y - A.y, len = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / len, uy = dy / len;
    const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, half = Math.max(A.ry, B.ry) * 2 + r.warp.amp;
    for (let along = -SHOALS.channel / 2; along <= SHOALS.channel / 2; along += 2) {
      for (let across = -half; across <= half; across += 2) {
        const x = mx + ux * along - uy * across, y = my + uy * along + ux * across;
        if (mostAt(r, x, y) > deep && heightOf(r, x, y) > deep) return false;
      }
    }
    return true;
  });
}

/** One shoal's recipe, its runs named after `tag`, lying near the chart's `set`, a bar or a bank and as deep as the player's choices have it (`make`). */
function shoalRecipe(code, tag, set, make) {
  const run = (name) => streamOf(code, `${tag}:${name}`);
  const shape = run('shape'), coast = run('coast'), rocks = run('rocks'), paint = run('paint');
  const r = {
    version: CHART_VERSION,
    code,
    tag,
    shoal: true,
    falloff: 'poly',
    sea: 0,
    warp: { amp: span(coast, 14, 36), scale: span(coast, 40, 80), seeds: [seedOf(coast), seedOf(coast)] },
    rough: { amp: span(coast, 0.05, 0.1), scale: span(coast, 30, 50), seed: seedOf(coast) },
    fine: { amp: 0.03, scale: 12, seed: seedOf(coast) },
    coral: seedOf(rocks),
    // The rocks awash grow where the coral's thick and the crest shoal enough; no skerries stand on a bank.
    awash: { seed: seedOf(rocks), coral: span(rocks, 0.64, 0.76) },
    skerries: { seed: seedOf(rocks), coral: 2, count: 0 },
    paint: { wet: seedOf(paint), jungle: seedOf(paint), palms: seedOf(paint), ripples: seedOf(paint) },
  };
  // A bar or a bank, from a run of its own, so the banks are as they were before there were bars.
  const bar = run('form')() < BARS[make.bars], [least, most] = CRESTS[make.depth] ?? SHOALS.crest;
  if (bar) { r.bar = true; r.warp.amp *= SHOALS.warp; }
  for (let tries = 0; ; tries++) {
    const made = bar ? barLobes(shape, set) : { lobes: bankLobes(shape, set), gaps: [] };
    // Out of tries with a gap still too shoal: only the bar's first piece, which has none.
    const last = tries >= 40 && made.gaps.length;
    const lobes = last ? made.lobes.slice(0, made.gaps[0].b) : made.lobes;
    const gaps = last ? [] : made.gaps;
    r.lobes = lobes;
    r.sea = 0;
    delete r.under;
    // Its crest, found on a grid of 2 units; its swells raised to stand from the foot to that depth below the
    // surface, then the whole sunk so the crest lies there.
    const crest = span(shape, least, most);
    const topOf = () => {
      let top = -Infinity;
      for (const L of lobes) {
        const R = Math.max(L.rx, L.ry);
        for (let y = L.y - R; y <= L.y + R; y += 2) for (let x = L.x - R; x <= L.x + R; x += 2) if (mostAt(r, x, y) > top) top = Math.max(top, heightOf(r, x, y));
      }
      return top;
    };
    const rise = (SHOALS.foot - crest) / topOf();
    for (const L of lobes) L.h *= rise;
    r.sea = topOf() + crest;
    r.under = SHOALS.under;
    if (!gapsClear(r, lobes, gaps)) continue;
    const { bounds: B } = survey(r);
    r.bounds = B;
    r.gaps = gaps.length;
    if (tries >= 40 || (B.maxX - B.minX <= SPAN_MAX.x && B.maxY - B.minY <= SPAN_MAX.y)) return r;
  }
}

/**
 * The wind a chart code brings, when the battle has one: where it blows from (`from`, radians) and how hard
 * (`speed`, `WIND.speed`: always 1 for now). Drawn from a run of its own, the quarter first, so a strength drawn
 * from the code later, after it, leaves every code's quarter where it was.
 */
export function windOf(code) {
  const run = streamOf(code, 'wind');
  return { from: run() * Math.PI * 2, speed: WIND.speed };
}

// ---------------------------------------------------------------- bare rock at the shore
/** How far into any of `outcrops` of rock a point lies: above 0 on it, ragged at its edges by the noise of `seed`; -1 well off them all. */
export function rockOf(outcrops, seed, x, y) {
  let k = -1;
  for (const o of outcrops) {
    const dx = x - o.x, dy = y - o.y;
    if (Math.abs(dx) > o.rx * 1.6 || Math.abs(dy) > o.rx * 1.6) continue;
    const u = (dx * o.c + dy * o.s) / o.rx, v = (dy * o.c - dx * o.s) / o.ry;
    k = Math.max(k, 1 - (u * u + v * v));
  }
  return k <= -1 ? -1 : k + (fbm(x / 13, y / 13, seed, 3) - 0.5) * 1.5 - 0.12;
}

/** The same for points within `reach` of (`x`, `y`) alone, as a function of its own that asks only of the outcrops near there: for looking closely into one. Null where there are none. */
export function rockNear(outcrops, seed, x, y, reach) {
  const near = outcrops.filter((o) => Math.abs(o.x - x) < reach + o.rx * 1.6 && Math.abs(o.y - y) < reach + o.rx * 1.6);
  return near.length ? (u, v) => rockOf(near, seed, u, v) : null;
}

/** The height of ground `h` high where rock lies `k` deep on it (`rockOf`): higher than the sand round it, and going down steeply into the water. */
export const onStone = (h, k) => (k > -0.6 ? Math.max(h, k < 0.1 ? k * 1.15 : 0.115 + Math.min(0.5, (k - 0.1) * 0.8)) : h);
/** The same on an island: its rock is low, never so high as its heights (`HEIGHTS`), and stands only on its own shallows, so it takes no more sea than the island all beach. */
const lowStone = (h, k) => Math.max(h, Math.min(onStone(h, k), 0.38, (h - OPEN) * 2.5));

/**
 * An island's recipe with ledges and low headlands of bare rock along its shore, at a `share` of the places there's room for one, from
 * the survey of it all beach (`plain`), its runs its own, so the island is the same one. Each lies along the water's edge where it stands, no
 * longer than suits the island, and has a few places off it where a stack may stand (`rank`: how many the player must want for it to).
 */
function withStone(plain, share) {
  const r = plain.recipe, ch = plain.chart, most = Math.min(42, r.lobes[0].rx * 0.5), run = streamOf(r.code, `${r.tag ?? 'island'}:stone`), seed = seedOf(run), outcrops = [], stacks = [];
  // (All rock, they lie closer, so hardly a beach is left between them.)
  const [step, close] = share === 1 ? [18, 0.26] : [26, 0.45];
  plain.scatter(step, seed, (x, y, f) => {
    if (f > share) return;
    // Down or up the slope to the water's edge, if it's near.
    for (let k = 0; k < 14; k++) {
      const gx = ch.at(x + 2, y) - ch.at(x - 2, y), gy = ch.at(x, y + 2) - ch.at(x, y - 2), g = Math.sqrt(gx * gx + gy * gy) || 1, h = ch.at(x, y) - 0.03;
      if (Math.abs(h) < 0.02) {
        const size = span(run, Math.min(16, most * 0.6), most);
        if (outcrops.some((o) => (o.x - x) ** 2 + (o.y - y) ** 2 < (o.rx + size) ** 2 * close)) return;
        outcrops.push({ x: x - (gx / g) * size * 0.04, y: y - (gy / g) * size * 0.04, rx: size, ry: size * span(run, 0.34, 0.6), c: -gy / g, s: gx / g });
        for (let n = 0; n < 3; n++) {
          const out = size * span(run, 0.7, 1.2), by = span(run, -0.6, 0.6) * size;
          stacks.push({ x: x - (gx / g) * out - (gy / g) * by, y: y - (gy / g) * out + (gx / g) * by, rank: run() });
        }
        return;
      }
      const step = h > 0 ? -4 : 4;
      x += (gx / g) * step; y += (gy / g) * step;
    }
  });
  return { ...r, outcrops, stacks, grain: seed };
}

// ---------------------------------------------------------------- the chart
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

/** The rocks awash in the shallows over the coral, a few sizes (radius and height above the water, units)... */
export const AWASH = Array.from({ length: 6 }, (_, k) => ({ r: 0.7 + k * 0.25, hgt: 0.5 + k * 0.15 }));
/** ...and the skerries standing off the reef. */
export const SKERRIES = Array.from({ length: 4 }, (_, k) => ({ r: 3 + k * 0.9, hgt: 2.6 + k * 0.6 }));

/** How far inside a rock's ellipse a point lies (0 at its edge, 1 at its middle), or a negative number outside it. */
function inRock(rk, x, y) {
  return 1 - Math.hypot((x - rk.x) / rk.r, (y - rk.y) / (rk.r * 0.75));
}

/**
 * One island or coast, charted from its recipe in its own frame (`bounds`): its heights, its rocks, its sea room and its
 * shore, each worked out at first need and kept. A coast's recipe is read by its `lie` (`coast.js`; null for an island). The rules' `Island` and the painter (`land.js`) both read it.
 */
export class Survey {
  #chart = null;
  #rocks = null;
  #fields = new Map();
  #shore = null;
  #bare = null;
  #bluffs = null;
  #works = null;
  #town = null;

  /**
   * (`like` is another survey of the same ground, but for its rocks and trees, whose chart will do for this one; `bare`, one of the
   * same island before it had any rock at its shore, whose chart is a start on this one's.)
   */
  constructor(recipe, key, like = null, bare = null) {
    this.#bare = bare;
    Object.assign(this, { recipe, key, like, bounds: recipe.bounds, lie: recipe.port ? new PortLie(recipe) : recipe.shores ? new Shores(recipe) : recipe.coast ? new Lie(recipe) : null });
  }

  /** How many heights its own chart holds, if it's been charted. */
  get heights() { return this.#chart && !this.like ? this.#chart.v.length : 0; }

  /** The high ground on it (`bluffs.js`): its bluffs, and the platforms built to raise its batteries. */
  get bluffs() { return (this.#bluffs ??= [...(this.recipe.bluffs ?? []).map((b) => (b.crest ? new Mountain(b) : new Bluff(b))), ...this.works.filter((p) => p.high)]); }

  /** The forts a port's batteries are the fronts of (`Plinth`), those on the ground with those built up. */
  get works() { return (this.#works ??= (this.recipe.plinths ?? []).map((p) => new Plinth(p))); }

  /** The town that stands on it (`town.js`), or null. */
  get town() { return (this.#town ??= this.recipe.town ? new Town(this.recipe.town) : null); }

  /** The height at a point of the island's frame, worked out afresh (the chart keeps it every unit). */
  height(x, y) {
    if (this.lie) return this.lie.height(x, y);
    const h = heightOf(this.recipe, x, y);
    return this.recipe.outcrops ? lowStone(h, this.rocky(x, y)) : h;
  }

  /** How far into bare rock at the shore a point lies (`rockOf`): -1 or so where there's none. */
  rocky(x, y) {
    return this.lie ? this.lie.rocky(x, y) : this.recipe.outcrops ? rockOf(this.recipe.outcrops, this.recipe.grain, x, y) : -1;
  }

  /** `rocky` for points within `reach` of (`x`, `y`), much the quicker (`rockNear`). */
  rockyNear(x, y, reach) {
    const { outcrops, grain } = this.recipe;
    return (this.lie ? this.lie.rockyNear(x, y, reach) : outcrops && rockNear(outcrops, grain, x, y, reach)) || (() => -1);
  }

  /** Whether a point of the island's frame lies on bare rock at the shore (an island's heights are all alike to the rules), or within `by` of it. */
  stony(x, y, by = 0) {
    return !!(this.lie || this.recipe.outcrops) && this.rocky(x, y) > -by;
  }

  /** Where the coral grows thick on the bank (over about 0.55), and the rocks stand out of it. */
  coral(x, y) {
    return fbm(x / 6, y / 6, this.recipe.coral, 3);
  }

  /** Call `fn(x, y, r, n)` at a point jittered in each square `step` a side over the chart: a steady scatter. */
  scatter(step, seed, fn) {
    const B = this.bounds;
    for (let gy = Math.floor(B.minY / step); gy <= B.maxY / step; gy++) for (let gx = Math.floor(B.minX / step); gx <= B.maxX / step; gx++)
      fn((gx + hash(gx, gy, seed)) * step, (gy + hash(gx, gy, seed + 1)) * step, hash(gx, gy, seed + 2), Math.abs(gx * 31 + gy * 17));
  }

  /** The heights on a grid every unit, or two for a shoal or a coast (about a quarter of a second for the first island). */
  get chart() {
    if (this.#chart) return this.#chart;
    if (this.like) return (this.#chart = this.like.chart);
    const B = this.bounds, { shoal, coast } = this.recipe, cell = this.recipe.cell ?? (shoal || coast ? SHOAL_CELL : CELL);
    const ch = new Chart(B.minX, B.minY, B.maxX - B.minX, B.maxY - B.minY, cell);
    if (this.#bare) {
      // Only where there's rock does it differ from the island all beach.
      const was = this.#bare.chart.v;
      ch.v.set(was);
      this.#bare = null;
      for (const o of this.recipe.outcrops) {
        const at = (v, from, n) => Math.max(0, Math.min(n, Math.ceil((v - from) / cell)));
        const i1 = at(o.x + o.rx * 1.6, B.minX, ch.nx), j1 = at(o.y + o.rx * 1.6, B.minY, ch.ny);
        for (let j = at(o.y - o.rx * 1.6, B.minY, ch.ny); j < j1; j++) for (let i = at(o.x - o.rx * 1.6, B.minX, ch.nx); i < i1; i++) {
          const k = j * ch.nx + i;
          ch.v[k] = lowStone(was[k], this.rocky(B.minX + i * cell, B.minY + j * cell));
        }
      }
      return (this.#chart = ch);
    }
    // Round a shoal, most of it is open sea far below any keel or paint: there, only how high it could stand.
    for (let j = 0; j < ch.ny; j++) for (let i = 0; i < ch.nx; i++) {
      const x = B.minX + i * cell, y = B.minY + j * cell;
      const most = shoal ? mostAt(this.recipe, x, y) : 0;
      ch.v[j * ch.nx + i] = most < OPEN - 0.12 ? most : this.height(x, y);
    }
    this.#chart = ch;
    return ch;
  }

  /**
   * Every rock standing in the sea: `{ x, y, r, hgt, kind, n }`, `kind` 'awash' or 'skerry' and `n` which of its
   * sizes. Each is an ellipse on the water, `r` along x and three-quarters of it along y.
   */
  get rocks() {
    if (this.#rocks) return this.#rocks;
    if (this.lie) return (this.#rocks = this.lie.rocks(this));
    const ch = this.chart, R = this.recipe, B = this.bounds;
    const rocks = [];
    this.scatter(3, R.awash.seed, (x, y, r, n) => {
      const h = ch.at(x, y);
      if (h > -0.02 || h < -0.14 || r > 0.45 || this.coral(x, y) < R.awash.coral) return;
      const k = n % AWASH.length;
      rocks.push({ x, y, ...AWASH[k], kind: 'awash', n: k });
    });
    // The skerries: the first few places off the reef deep enough to stand clear of the coral, and well apart.
    const spots = [];
    this.scatter(9, R.skerries.seed, (x, y, r) => {
      const h = ch.at(x, y);
      if (h < -0.3 || h > -0.2 || r > 0.5 || this.coral(x, y) < R.skerries.coral) return;
      if (spots.length < R.skerries.count && spots.every((s) => (s.x - x) ** 2 + (s.y - y) ** 2 > 3600)) spots.push({ x, y });
    });
    spots.forEach((s, k) => rocks.push({ ...s, ...SKERRIES[k % SKERRIES.length], kind: 'skerry', n: k % SKERRIES.length }));
    // About the foot of any bare rock at the shore, pieces of it: `stone`.
    if (R.outcrops) {
      for (const o of rocks) o.stone = R.outcrops.some((k) => (k.x - o.x) ** 2 + (k.y - o.y) ** 2 < (k.rx * 1.7) ** 2);
      R.stacks.forEach(({ rank, ...s }, k) => {
        if (rank < STACKS[R.teeth ?? 2] && s.x > B.minX + 8 && s.x < B.maxX - 8 && s.y > B.minY + 8 && s.y < B.maxY - 8 && ch.at(s.x, s.y) < -0.03 && ch.at(s.x, s.y) > OPEN && rocks.every((o) => o.kind === 'awash' || (o.x - s.x) ** 2 + (o.y - s.y) ** 2 > 150)) rocks.push({ ...s, ...SKERRIES[k % SKERRIES.length], kind: 'skerry', stone: true, n: k % SKERRIES.length });
      });
      this.scatter(4, R.grain, (x, y, f, n) => {
        const h = ch.at(x, y);
        if (f < RUBBLE[R.teeth ?? 2] && h < -0.02 && h > -0.3 && Math.max(...[[0, 0], [10, 0], [-10, 0], [0, 10], [0, -10]].map(([a, b]) => this.rocky(x + a, y + b))) > 0.02) rocks.push({ x, y, ...AWASH[n % AWASH.length], kind: 'awash', stone: true, n: n % AWASH.length });
      });
    }
    this.#rocks = rocks;
    return rocks;
  }

  /**
   * How far each square of the chart (`TERRAIN.field` a side) lies from the nearest land or rock, in units, worked
   * out once by sweeping the grid both ways: 0 on the land, and only a cell or so out at the shore.
   */
  get field() {
    return this.fieldFor(0);
  }

  /**
   * The same for a ship drawing `draught` (`DRAUGHT`): how far each square lies from where she'd take the ground,
   * the bank shallower than her draught counted as land (rounded up to `TERRAIN.sounding`, so a few fields serve
   * every ship). Worked out at first need for each.
   */
  fieldFor(draught) {
    const key = soundingOf(draught);
    let F = this.#fields.get(key);
    if (!F) this.#fields.set(key, (F = this.#sweep(key)));
    return F;
  }

  /** Sweeps a distance field over the chart from every square higher than `-depth`, and every rock. */
  #sweep(depth) {
    const ch = this.chart;
    const B = this.bounds, c = TERRAIN.field;
    const nx = Math.ceil((B.maxX - B.minX) / c) + 1, ny = Math.ceil((B.maxY - B.minY) / c) + 1;
    const d = new Float32Array(nx * ny).fill(1e6);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (ch.at(B.minX + i * c, B.minY + j * c) > -depth) d[j * nx + i] = 0;
    for (const rk of this.rocks) {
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
    return { d, nx, ny, c, box: { x0, y0, x1, y1 } };
  }

  /** Points of the island and its shallows every 8 units, to keep clear of the zones. */
  get shore() {
    if (this.#shore) return this.#shore;
    if (this.like) return (this.#shore = this.like.shore);
    const B = this.bounds, shore = [];
    // (A coast's from its chart: it's long, and its heights are dear.)
    const at = this.lie ? (x, y) => this.chart.at(x, y) : (x, y) => this.height(x, y);
    for (let y = B.minY; y <= B.maxY; y += 8) for (let x = B.minX; x <= B.maxX; x += 8) if (at(x, y) > OPEN) shore.push([x, y]);
    this.#shore = shore;
    return shore;
  }
}

// The surveys made, by their keys, those last asked for kept, since charting takes a moment: enough for two charts, or
// for a player trying one choice after another on the map page.
const surveys = new Map();
const KEPT = 160;
const HEIGHTS_KEPT = 8e6; // ...and the most heights in all their charts together, for a phone's sake (a mainland's has 0.8 million)

/** A survey kept from before, by its key, or made afresh (`make()`). */
function kept(key, make) {
  let it = surveys.get(key);
  if (it) surveys.delete(key);
  else it = make();
  surveys.set(key, it);
  let heights = 0;
  for (const s of surveys.values()) heights += s.heights;
  for (const [k, s] of surveys) {
    if (surveys.size <= KEPT && heights <= HEIGHTS_KEPT) break;
    heights -= s.heights;
    surveys.delete(k);
  }
  return it;
}

/** Let go of every survey kept but those the battle's `land` is made of, once it's laid: a phone hasn't the memory for the rest. */
export function keepOnly(land) {
  const wanted = new Set((land?.isles ?? [land]).map((i) => i?.survey));
  for (const [k, s] of surveys) if (!wanted.has(s)) surveys.delete(k);
}

/** The survey of one island or shoal, by the name of its ground (`key`) and its recipe, with as much rock at an island's shore, and as many rocks and trees, as the player's choices have it (`make`). */
function piece(key, recipe, { rocks, green, shore, clime }) {
  const bare = `${CHART_VERSION}-${key}`, name = shore ? `${bare}-stone${shore}` : bare;
  const plain = kept(name, () => {
    if (name === bare) return new Survey(recipe(), name);
    const was = kept(bare, () => new Survey(recipe(), bare));
    return new Survey(withStone(was, STONY[shore]), name, null, was);
  });
  const { shoal } = plain.recipe, { look, isle = look, stone, soil } = CLIMES[shoal ? 0 : clime];
  if (rocks === 2 && (green === 2 || shoal) && !isle) return plain;
  const dressed = `${name}-${rocks}${green}${isle ? `-${isle}` : ''}`;
  return kept(dressed, () => {
    const r = plain.recipe;
    return new Survey({ ...r, ...(isle ? { look: isle, stone, soil, grown: green } : {}), wood: WOODS[green], teeth: rocks, awash: { ...r.awash, coral: r.awash.coral + REEFS[rocks] }, skerries: { ...r.skerries, count: Math.round(r.skerries.count * TEETH[rocks]) } }, dressed, plain);
  });
}

/** The survey of a mainland along the south alone, wherever it's laid. */
function southSurvey(seed, make) {
  const key = `${CHART_VERSION}-${seed}-south-${[make.rocks, make.green, make.shore, make.bays, make.spits, make.room, make.clime].join('.')}`;
  return kept(key, () => new Survey(coastRecipe(seed, make), key));
}

/** The land of a mainland (`coast.js`), laid clear of the zones: `{ dx, dy, survey }`, or null if the map has none. */
function mainland(seed, make, zones) {
  if (!make.coast) return null;
  if (make.coast === SIDES_OF_MAP.south) { const survey = southSurvey(seed, make); return { ...placeCoast(zones, survey), survey }; }
  const at = zones.map((z) => [z.x, z.y, z.facing, z.width, z.depth].map((v) => Math.round(v * 10)).join(',')).join(';');
  const key = `${CHART_VERSION}-${seed}-shores-${[make.coast, make.rocks, make.green, make.shore, make.bays, make.spits, make.room, make.clime].join('.')}-${at}`;
  return { dx: 0, dy: 0, survey: kept(key, () => new Survey(shoresRecipe(seed, make, zones), key)) };
}

/** The land of a port (`ports.js`): the one harbour, lying where it always does, with nothing about it but what's on its plan. */
export function portLand(name, seed, make) {
  const key = `${CHART_VERSION}-${seed}-port-${name}-${make.clime}${make.green}`;
  return new Island({ dx: 0, dy: 0, survey: kept(key, () => new Survey(portRecipe(name, seed, make), key)) });
}

/** The first island (`CLASSIC`), as `surveyOf()`; or the one island a chart code makes. */
export function surveyOf(code = null) {
  return surveysOf(code)[0];
}

/**
 * The land of a chart code read as a map of `kind` (`KINDS`, unless the number names its own), each piece charted at first need: one
 * for an island or the coast to the south, several for a sea of islands, or its shoals (`'shoals'`, or the `'fewer shoals'` laid
 * among islands). With no code, the first island (`CLASSIC`).
 */
export function surveysOf(code = null, kind = 'island') {
  if (code == null) return [kept('classic', () => new Survey(CLASSIC, 'classic'))];
  const shoals = kind === 'shoals' || kind === 'fewer shoals';
  const { map, seed, make } = readChart(code, kind === 'fewer shoals' ? 'island' : kind);
  if (MAPS[map].port) return shoals ? [] : [portLand(MAPS[map].port, seed, make).survey];
  if (shoals) return shoalSurveys(seed, make);
  return make.coast === SIDES_OF_MAP.south ? [southSurvey(seed, make), ...isleSurveys(seed, make)] : isleSurveys(seed, make);
}

// ---------------------------------------------------------------- laying it off the battle
/**
 * Where the island (`survey`) lies off the battle (`{ dx, dy }`): beside it, clear of every zone (`zones`) and
 * inside the map, on one side or the other, chosen by `run` (a chart code's own, so the same code lays it the same
 * way).
 */
export function placeIsland(zones, survey = surveyOf(), run = Math.random) {
  const shore = survey.shore;
  const cx = shore.reduce((t, p) => t + p[0], 0) / shore.length, cy = shore.reduce((t, p) => t + p[1], 0) / shore.length;
  // Abeam of the line between the two fleets, somewhere along it.
  const f = zones[0].facing, nx = -Math.sin(f), ny = Math.cos(f), along = -80 + run() * 160;
  const sides = run() < 0.5 ? [1, -1] : [-1, 1];
  // Inside the map's edge if it will go, else (an island too big for the room left) wherever it's clear.
  for (const inside of [true, false]) {
    for (let d = 100; d < 1500; d += 10) for (const side of sides) {
      const dx = nx * d * side + Math.cos(f) * along - cx, dy = ny * d * side + Math.sin(f) * along - cy;
      if (shore.every(([x, y]) => (!inside || edgeGap(x + dx, y + dy) >= CLEAR) && zones.every((z) => !z.contains(x + dx, y + dy, -CLEAR)))) return { dx, dy };
    }
  }
  return { dx: 0, dy: 0 };
}

/** Units of open water kept between any land (its shallows too) and every deployment zone, and a lone island and the edge. */
const PASSAGE = 70;
/**
 * How far from the middle of the field the islands of a sea of them are first looked for a place, then at most: so far
 * out, one may lie across the map's edge.
 */
const SCATTER = { near: 450, far: 760, nearTries: 120, tries: 360 };

/**
 * Where each island of a sea of them (`surveys`) lies off the battle: the first beside it, as one island is
 * (`placeIsland`), the rest wherever `run` (the chart code's own) finds a place for them, near the fighting first and
 * then anywhere on the map, even across its edge, each clear of every zone and with open water between it and the
 * others, and the mainland if there is one (`main`); the islets anywhere from the first. An island with no room is left out, so the same code and squadrons always make the same sea. Returns the islands
 * placed, `{ dx, dy, survey }` each.
 */
export function placeIsles(zones, surveys, run = Math.random, main = null) {
  const placed = main ? [{ island: main }] : [];
  const fits = (survey, dx, dy) => survey.shore.every(([x, y]) => {
    const wx = x + dx, wy = y + dy;
    return zones.every((z) => !z.contains(wx, wy, -CLEAR)) && placed.every((o) => o.island.clearance(wx, wy) >= PASSAGE);
  });
  surveys.forEach((survey, k) => {
    let at = null;
    if (k === 0) {
      at = placeIsland(zones, survey, run);
      if (!fits(survey, at.dx, at.dy)) at = null;
    }
    if (!at && (k || main)) {
      const shore = survey.shore;
      const cx = shore.reduce((t, p) => t + p[0], 0) / shore.length, cy = shore.reduce((t, p) => t + p[1], 0) / shore.length;
      const islet = survey.recipe.tag?.startsWith('islet');
      for (let t = islet ? SCATTER.nearTries : 0; t < SCATTER.tries && !at; t++) {
        const reach = t < SCATTER.nearTries ? SCATTER.near : SCATTER.far;
        const dx = (run() * 2 - 1) * reach - cx, dy = (run() * 2 - 1) * reach - cy;
        if (fits(survey, dx, dy)) at = { dx, dy };
      }
    }
    if (at) placed.push({ ...at, survey, island: new Island({ ...at, survey }) });
  });
  return placed.filter((o) => o.survey).map(({ dx, dy, survey }) => ({ dx, dy, survey }));
}

/** Units of water deeper than any ship draws kept between a shoal's bank and any other's, so every ship has a way through. */
const SHOAL_PASSAGE = 60;
/**
 * How far from the middle of the field the shoals are looked for a place: one in every `every` first within `near` of it,
 * among the fighting, the rest (and any with no room there) anywhere within `far`, some across the map's edge.
 */
const SHOAL_SCATTER = { near: 350, far: 780, every: 2, nearTries: 60, tries: 180 };

/**
 * Where each shoal of a chart code (`surveys`) lies: wherever `run` (the code's own, for shoals) finds a place, all
 * over the map (`SHOAL_SCATTER`), with water deeper than any ship draws (`SHOAL_PASSAGE`) between its bank and the
 * bank of the land already laid (`land`, or null) and of each shoal before it. Each is clear of every zone, unless
 * `ships` (as first laid in their zones) are given: then the first lies between the two zones if it can, and the rest
 * may lie in them, but off every ship and the water ahead of her. A shoal with no room is left out. Returns those
 * placed, `{ dx, dy, survey }` each.
 */
export function placeShoals(zones, land, surveys, run = Math.random, ships = null) {
  const placed = [];
  const deepest = -OPEN;
  const clearOf = (o, x, y) => o.clearance(x, y, deepest) >= SHOAL_PASSAGE;
  const fits = (survey, dx, dy) => survey.shore.every(([x, y]) => {
    const wx = x + dx, wy = y + dy;
    return (ships || zones.every((z) => !z.contains(wx, wy, -CLEAR))) && (!land || clearOf(land, wx, wy)) && placed.every((o) => clearOf(o.island, wx, wy));
  });
  // The water that must be left deep: where each ship lies, and ahead of her.
  const berths = (ships ?? []).flatMap((s) => [0, DEPLOY.ahead].map((d) => (
    { x: s.x + Math.cos(s.heading) * d, y: s.y + Math.sin(s.heading) * d, room: s.plan.radius + DEPLOY.offing })));
  const offBerths = (island) => berths.every((b) => island.clearance(b.x, b.y, deepest) >= b.room);
  let between = false; // whether one lies between the zones yet
  surveys.forEach((survey, k) => {
    const shore = survey.shore;
    if (!shore.length) return;
    const cx = shore.reduce((t, p) => t + p[0], 0) / shore.length, cy = shore.reduce((t, p) => t + p[1], 0) / shore.length;
    // Lay its middle at a point of the world, if it fits there.
    const layAt = (x, y) => {
      const dx = x - cx, dy = y - cy;
      if (!fits(survey, dx, dy)) return false;
      const island = new Island({ dx, dy, survey });
      if (!offBerths(island)) return false;
      placed.push({ dx, dy, survey, island });
      return true;
    };
    if (ships && !between) {
      for (let t = 0; t < SHOAL_SCATTER.nearTries && !between; t++) {
        const p = zones[0].world(zones[0].depth / 2 + run() * DEPLOY.gap, (run() - 0.5) * zones[0].width);
        between = layAt(p.x, p.y);
      }
      if (between) return;
    }
    for (let t = k % SHOAL_SCATTER.every ? SHOAL_SCATTER.nearTries : 0; t < SHOAL_SCATTER.tries; t++) {
      const reach = t < SHOAL_SCATTER.nearTries ? SHOAL_SCATTER.near : SHOAL_SCATTER.far;
      if (layAt((run() * 2 - 1) * reach, (run() * 2 - 1) * reach)) return;
    }
  });
  return placed.map(({ dx, dy, survey }) => ({ dx, dy, survey }));
}

/**
 * The land of a battle from its chart code, read as `kind` unless the number names its own map (`readChart`), laid about the zones: the
 * mainland, clear of every zone, then the island beside the battle or the sea of islands about it, placed by `run` (the code's
 * own stream for placing), then the code's shoals, by a stream of their own so they never move the islands. On open sea the
 * shoals may lie in the zones too, off the `ships` first laid there. An `Island`, or an `Archipelago` when there's more than
 * one; null if there's nothing to lay, or nothing found room.
 */
export function layLand(code, kind, zones, run = Math.random, ships = null) {
  const { map, seed, make } = readChart(code, kind);
  if (MAPS[map].port) return portLand(MAPS[map].port, seed, make);
  const main = mainland(seed, make, zones);
  // Laid as they'd be all beach, with the usual rocks, whatever the player has at their shores, so they stay where they are as he tries it.
  const surveys = isleSurveys(seed, { ...make, shore: 0, rocks: 2, green: 2, clime: 0 });
  const alone = surveys.length === 1 && !main;
  const isles = alone ? [{ ...placeIsland(zones, surveys[0], run), survey: surveys[0] }] : placeIsles(zones, surveys, run, main && new Island(main));
  if (main) isles.unshift(main);
  const land = !isles.length ? null : isles.length === 1 ? new Island(isles[0]) : new Archipelago(isles);
  const shoals = placeShoals(zones, land, shoalSurveys(seed, make), streamOf(seed, 'shoals:place'), land ? null : ships);
  const dressed = isleSurveys(seed, make);
  const all = [...isles.map((o) => ({ ...o, survey: dressed[surveys.indexOf(o.survey)] ?? o.survey })), ...shoals];
  return !all.length ? null : all.length === 1 ? new Island(all[0]) : new Archipelago(all);
}

// ---------------------------------------------------------------- the island in a battle
/**
 * The island as the rules know it in one battle, laid `dx`, `dy` off its own frame into the world. Every question
 * is asked in the world's units.
 */
export class Island {
  constructor({ dx, dy, survey = surveyOf() }) {
    Object.assign(this, { dx, dy, survey });
    this.chart = survey.chart;
    this.field = survey.field;
    this.bounds = survey.bounds;
    this.box = this.#shift(this.field.box);
    this.#boxes.set(0, this.box);
    // The rocks, kept in squares of the island's frame.
    this.rockCells = new Map();
    for (const rk of survey.rocks) {
      const key = this.#cell(rk.x, rk.y);
      if (!this.rockCells.has(key)) this.rockCells.set(key, []);
      this.rockCells.get(key).push(rk);
    }
  }

  #cell(x, y) {
    return `${Math.floor(x / ROCK_CELL)},${Math.floor(y / ROCK_CELL)}`;
  }

  #boxes = new Map();

  /** A box of the island's frame, laid into the world. */
  #shift(b) {
    return { x0: b.x0 + this.dx, y0: b.y0 + this.dy, x1: b.x1 + this.dx, y1: b.y1 + this.dy };
  }

  /** The box of the land and rocks, and of the bank shallower than `draught` (`clearance`). */
  boxFor(draught = 0) {
    const key = soundingOf(draught);
    let b = this.#boxes.get(key);
    if (!b) this.#boxes.set(key, (b = this.#shift(this.survey.fieldFor(key).box)));
    return b;
  }

  /**
   * Whether a point lies outside the box of the land and its rocks (and the bank shallower than `draught`), `pad`
   * units beyond it: nothing there to find.
   */
  far(x, y, pad = 0, draught = 0) {
    const b = draught > 0 ? this.boxFor(draught) : this.box;
    return x < b.x0 - pad || y < b.y0 - pad || x > b.x1 + pad || y > b.y1 + pad;
  }

  /** The chart's height at a world point: above the water, negative below it. */
  height(x, y) {
    return this.chart.at(x - this.dx, y - this.dy);
  }

  /**
   * How deep the water is at a world point, in the chart's depth (`DRAUGHT`: 0 at the waterline, below it on the
   * land); beyond the island's chart, where the open sea begins, deeper than any ship draws.
   */
  depth(x, y) {
    const lx = x - this.dx, ly = y - this.dy, B = this.bounds;
    if (lx < B.minX || ly < B.minY || lx > B.maxX || ly > B.maxY) return Infinity;
    return -this.chart.at(lx, ly);
  }

  /**
   * What the bottom is at a world point, for a keel that touches it: 'rock' on the reef where the coral grows thick
   * (as thick as where the rocks awash stand out of it) and on the rock shelving round a skerry (`TERRAIN.skerryFoot`
   * of its size) or a coast's bare rock (`TERRAIN.stoneFoot`), else 'sand', as the dry beach always is.
   */
  bottom(x, y) {
    const lx = x - this.dx, ly = y - this.dy;
    if (this.survey.stony(lx, ly, TERRAIN.stoneFoot)) return 'rock';
    if (this.height(x, y) > 0) return 'sand';
    if (this.survey.coral(lx, ly) >= this.survey.recipe.awash.coral) return 'rock';
    const ci = Math.floor(lx / ROCK_CELL), cj = Math.floor(ly / ROCK_CELL);
    for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
      for (const rk of this.rockCells.get(`${i},${j}`) ?? []) {
        if (rk.kind === 'skerry' && Math.hypot(lx - rk.x, ly - rk.y) < rk.r * TERRAIN.skerryFoot) return 'rock';
      }
    }
    return 'sand';
  }

  /**
   * The rocks awash under a ship's hull, which she rides up onto rather than strikes as a wall: each place one is
   * under her, `{ x, y, lx, ly, depth }`, the depth there rising from the bank's round it at the rock's edge to the
   * waterline at its middle, by how far onto it she's come.
   */
  awashUnder(ship) {
    const out = [];
    const lx = ship.x - this.dx, ly = ship.y - this.dy, reach = ship.plan.radius + 3;
    if (lx < this.bounds.minX - reach || ly < this.bounds.minY - reach || lx > this.bounds.maxX + reach || ly > this.bounds.maxY + reach) return out;
    let poly = null;
    const i0 = Math.floor((lx - reach) / ROCK_CELL), i1 = Math.floor((lx + reach) / ROCK_CELL);
    const j0 = Math.floor((ly - reach) / ROCK_CELL), j1 = Math.floor((ly + reach) / ROCK_CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      for (const rk of this.rockCells.get(`${i},${j}`) ?? []) {
        if (rk.kind !== 'awash') continue;
        poly ??= hullPolygon(ship);
        const t = rockOn(poly, rk.x + this.dx, rk.y + this.dy, rk.r * 0.85);
        if (!t) continue;
        const onto = clamp01(t.depth / (rk.r * 0.85));
        out.push({ x: t.x, y: t.y, lx: t.lx, ly: t.ly, depth: Math.max(0, -this.chart.at(rk.x, rk.y)) * (1 - onto) });
      }
    }
    return out;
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

  /**
   * Units of open water from a world point to the nearest land or rock, near enough (a few units' error); for a ship
   * drawing `draught`, to the nearest water too shallow for her (`fieldFor`).
   */
  clearance(x, y, draught = 0) {
    const F = draught > 0 ? this.survey.fieldFor(draught) : this.field, c = F.c;
    const fx = (x - this.dx - this.bounds.minX) / c, fy = (y - this.dy - this.bounds.minY) / c;
    const i = Math.max(0, Math.min(F.nx - 2, Math.floor(fx))), j = Math.max(0, Math.min(F.ny - 2, Math.floor(fy)));
    const u = clamp01(fx - i), v = clamp01(fy - j);
    const k = j * F.nx + i, D = F.d;
    const inside = (D[k] * (1 - u) + D[k + 1] * u) * (1 - v) + (D[k + F.nx] * (1 - u) + D[k + F.nx + 1] * u) * v;
    // Beyond the chart's edge, the sea runs on.
    return inside + Math.hypot(Math.max(0, -fx, fx - F.nx + 1), Math.max(0, -fy, fy - F.ny + 1)) * c;
  }

  /** How high the ground at a world point stands over the low ground, on a bluff (`bluffs.js`); 0 elsewhere. */
  rise(x, y) {
    let h = 0;
    for (const b of this.survey.bluffs) h = Math.max(h, b.rise(x - this.dx, y - this.dy));
    return h;
  }

  /** The fort at a world point that a battery there is the front of (`Plinth`), or null. */
  fortAt(x, y) { return this.survey.works.find((w) => w.holds(x - this.dx, y - this.dy)) ?? null; }

  /** The bluff at a world point, or null. */
  bluffAt(x, y) {
    return this.survey.bluffs.find((b) => b.rise(x - this.dx, y - this.dy) > 0) ?? null;
  }

  /** How high whatever stands at a world point rises over the water, for shot: -Infinity on open water. `past` are bluffs whose ground isn't counted, only what stands on it (`screened`). */
  top(x, y, past = null) {
    const t = this.#over(x, y), { bluffs, town } = this.survey;
    if (!(bluffs.length || town) || t === -Infinity) return t;
    const lx = x - this.dx, ly = y - this.dy;
    let h = 0;
    for (const b of bluffs) {
      const up = b.rise(lx, ly);
      if (b.made && up) return past?.includes(b) ? TERRAIN.beach : up; // (the masonry stands in place of the rock it's built on)
      if (!past?.includes(b)) h = Math.max(h, up);
    }
    // Houses and walls stop shot from low guns; a gun a level up fires over them.
    const built = town?.tall(lx, ly);
    // (A battery that isn't built up, on a quay or on a hill, has its own yard, cleared and level, with no wall, boulder nor tree on it in the way of its guns or of a shell coming down on it.)
    if (this.survey.works.some((w) => !w.high && w.under(lx, ly) > -2)) return TERRAIN.beach + h;
    return built || t + h;
  }

  /** The same, over the low ground. */
  #over(x, y) {
    if (this.far(x, y)) return -Infinity;
    const h = this.height(x, y);
    // Bare rock at the shore stands up out of the beach. A desert's sand and dunes lie low however far inland, and so do thorn and reeds, so shot skims over them all, but for an island's rocky heights.
    if (h > 0 && this.survey.stony(x - this.dx, y - this.dy)) return TERRAIN.crag;
    if (h > 0 && this.survey.recipe.soil) return h < HEIGHTS || this.survey.lie ? TERRAIN.beach : TERRAIN.crag;
    // With no trees on it (`wood`, as the player chose), shot skims over all but an island's heights.
    if (h > 0) return h < (this.survey.recipe.wood === 0 ? HEIGHTS : TERRAIN.woodFrom) ? TERRAIN.beach : TERRAIN.wood;
    const r = this.rockAt(x, y);
    return r ? r.rock.hgt : -Infinity;
  }

  /** What a ball or a hull strikes at a world point, for what it throws up: 'rock', 'sand' (the beach) or 'wood' (what grows behind it); on other kinds of land their own `stone` and `soil` (`CLIMES`, atlas.js). */
  ground(x, y) {
    const h = this.height(x, y), { recipe } = this.survey;
    const { town } = this.survey, built = town?.of(x - this.dx, y - this.dy);
    if (built) return built;
    if ((recipe.bluffs || recipe.plinths) && this.rise(x, y) > 1) return recipe.stone ?? 'rock';
    if (h <= 0 || this.survey.stony(x - this.dx, y - this.dy)) return recipe.stone ?? 'rock';
    return h < TERRAIN.grassFrom ? 'sand' : h < HEIGHTS || recipe.coast || !recipe.stone ? recipe.soil ?? 'wood' : recipe.stone;
  }

  /**
   * Whether land or a rock standing higher than a gun's muzzle lies between two world points, so a ball fired
   * from one at the other would strike it: the line is run along in long strides over open water (as far as the
   * nearest land, `clearance`) and short ones near the shore.
   *
   * With either of them on raised ground (`s0` and `s1`, how high each stands, `RAISED`) it goes by the ball's own flight between the two muzzles, which is the same whichever
   * of them fires: over a rock half way, and into one that shelters the mark close by. The bluff either stands on is no screen to it: a battery is built to fire out over its own brow, and stands up over it to be fired at.
   */
  screened(x0, y0, x1, y1, s0 = 0, s1 = 0) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 1e-6) return false;
    const b = this.box;
    if (Math.max(x0, x1) < b.x0 || Math.min(x0, x1) > b.x1 || Math.max(y0, y1) < b.y0 || Math.min(y0, y1) > b.y1) return false;
    const ux = (x1 - x0) / len, uy = (y1 - y0) / len, raised = s0 > 0 || s1 > 0;
    const flight = raised ? flightPath(s0 + GUNS.muzzleHeight, s1 + GUNS.muzzleHeight, len) : null, past = raised ? [s0 > 0 && this.bluffAt(x0, y0), s1 > 0 && this.bluffAt(x1, y1)] : null;
    for (let t = 0; t < len;) {
      const x = x0 + ux * t, y = y0 + uy * t;
      const room = this.clearance(x, y);
      if (room > TERRAIN.lineStep) { t += room; continue; }
      if (this.top(x, y, past) > (raised ? flight(t) : GUNS.muzzleHeight)) return true;
      t += TERRAIN.lineStep;
    }
    return false;
  }

  /**
   * How far a world point lies inside the solid land, behind the beach (`TERRAIN.grassFrom`), and which way is open
   * water: `{ depth, nx, ny }`, or null in the water or on the sand, which a hull runs up onto (`sounding`). The depth
   * is the height over the chart's slope there (how far to the sand, near enough), and the way out runs down the slope.
   */
  inside(x, y) {
    const h = this.height(x, y) - TERRAIN.grassFrom;
    if (h <= 0) return null;
    const gx = (this.height(x + 1, y) - this.height(x - 1, y)) / 2, gy = (this.height(x, y + 1) - this.height(x, y - 1)) / 2;
    const g = Math.hypot(gx, gy);
    if (g < 1e-5) return { depth: 1, nx: 1, ny: 0 };
    return { depth: Math.min(4, h / g) + 0.05, nx: -gx / g, ny: -gy / g };
  }

  /**
   * Where a ship's hull lies on the solid land behind the beach, or on rocks: each place she's on, `{ x, y, lx, ly, depth, nx, ny, rock }`
   * (`lx`, `ly` in her own frame; `nx`, `ny` the way she must go to come clear of it). On the land it's the one
   * corner, or middle of a side, of her outline driven furthest in; each rock is a round stone, however small, found
   * against the whole of her outline. Empty when she's clear.
   */
  touches(ship) {
    if (this.clearance(ship.x, ship.y) > ship.plan.radius + this.field.c * 2) return [];
    const poly = hullPolygon(ship);
    const out = [];
    let shore = null;
    for (const p of alongHull(poly)) {
      const i = this.inside(p.x, p.y);
      if (i && (!shore || i.depth > shore.depth)) shore = { ...i, x: p.x, y: p.y, lx: p.lx, ly: p.ly, rock: false };
    }
    if (shore) out.push({ ...shore, rock: this.survey.stony(shore.x - this.dx, shore.y - this.dy) });
    const lx = ship.x - this.dx, ly = ship.y - this.dy, reach = ship.plan.radius + 6;
    const i0 = Math.floor((lx - reach) / ROCK_CELL), i1 = Math.floor((lx + reach) / ROCK_CELL);
    const j0 = Math.floor((ly - reach) / ROCK_CELL), j1 = Math.floor((ly + reach) / ROCK_CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      for (const rk of this.rockCells.get(`${i},${j}`) ?? []) {
        // A rock awash is under her keel, not a wall to her side (`awashUnder`).
        if (rk.kind === 'awash') continue;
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

// ---------------------------------------------------------------- a sea of islands in a battle
/**
 * A sea of islands as the rules know it in one battle: each an `Island` of its own, laid where `placeIsles` put it.
 * It answers every question an `Island` does, in the world's units, from whichever islands lie near, so nothing that
 * asks the land need know there's more than one.
 */
export class Archipelago {
  constructor(isles) {
    this.isles = isles.map((i) => new Island(i));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const { box: b } of this.isles) { x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1); }
    this.box = { x0, y0, x1, y1 };
  }

  /** The islands whose land and rocks may lie within `pad` units of a world point. */
  #near(x, y, pad = 0) {
    return this.isles.filter((i) => !i.far(x, y, pad));
  }

  #boxes = new Map();

  /** Whether a point lies `pad` units beyond every island's land and rocks (and banks shallower than `draught`). */
  far(x, y, pad = 0, draught = 0) {
    return this.isles.every((i) => i.far(x, y, pad, draught));
  }

  /** The box round every island's land and rocks, and banks shallower than `draught`. */
  boxFor(draught = 0) {
    if (!(draught > 0)) return this.box;
    const key = soundingOf(draught);
    let box = this.#boxes.get(key);
    if (box) return box;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const i of this.isles) { const b = i.boxFor(key); x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1); }
    this.#boxes.set(key, (box = { x0, y0, x1, y1 }));
    return box;
  }

  /** The chart's height at a world point: the highest of the islands near it, or the open sea's. */
  height(x, y) {
    let h = -Infinity;
    for (const i of this.#near(x, y)) h = Math.max(h, i.height(x, y));
    return h === -Infinity ? OPEN - 1 : h;
  }

  /** How deep the water is at a world point: over the shallowest of the islands' banks there, or the open sea. */
  depth(x, y) {
    let d = Infinity;
    for (const i of this.isles) d = Math.min(d, i.depth(x, y));
    return d;
  }

  /** What the bottom is at a world point, of the island whose bank lies shallowest there. */
  bottom(x, y) {
    let best = this.isles[0], d = Infinity;
    for (const i of this.isles) { const h = i.depth(x, y); if (h < d) { d = h; best = i; } }
    return best.bottom(x, y);
  }

  /** The rocks awash under a ship's hull, of any island (`Island.awashUnder`). */
  awashUnder(ship) {
    const out = [];
    for (const i of this.isles) out.push(...i.awashUnder(ship));
    return out;
  }

  /** The rock at a world point, if one stands there. */
  rockAt(x, y) {
    for (const i of this.#near(x, y)) { const r = i.rockAt(x, y); if (r) return r; }
    return null;
  }

  /** Units of open water from a world point to the nearest land or rock (or water too shallow for `draught`). */
  clearance(x, y, draught = 0) {
    let d = Infinity;
    // One whose box lies further off than the nearest found so far can't be nearer.
    for (const i of this.isles) if (!(d < Infinity && i.far(x, y, d, draught))) d = Math.min(d, i.clearance(x, y, draught));
    return d;
  }

  /** How high whatever stands at a world point rises over the water, for shot: -Infinity on open water. */
  top(x, y, past = null) {
    let t = -Infinity;
    for (const i of this.#near(x, y)) t = Math.max(t, i.top(x, y, past));
    return t;
  }

  /** How high the ground at a world point stands over the low ground, on any island's bluff. */
  rise(x, y) {
    let h = 0;
    for (const i of this.#near(x, y)) h = Math.max(h, i.rise(x, y));
    return h;
  }

  /** The bluff at a world point, or null. */
  bluffAt(x, y) {
    for (const i of this.#near(x, y)) { const b = i.bluffAt(x, y); if (b) return b; }
    return null;
  }

  /** What a ball or a hull strikes at a world point, on the island standing highest there. */
  ground(x, y) {
    let best = null, t = -Infinity;
    for (const i of this.#near(x, y)) { const h = i.top(x, y); if (!best || h > t) { best = i; t = h; } }
    return (best ?? this.isles[0]).ground(x, y);
  }

  /** Whether anything on any island stands in the way of a ball between two world points (`Island.screened`). */
  screened(x0, y0, x1, y1, s0 = 0, s1 = 0) {
    return this.isles.some((i) => i.screened(x0, y0, x1, y1, s0, s1));
  }

  /** How far a world point lies inside the land of any island, and which way is open water, or null in the water. */
  inside(x, y) {
    for (const i of this.#near(x, y)) { const n = i.inside(x, y); if (n) return n; }
    return null;
  }

  /** Where a ship's hull lies on the land or rocks of any island (`Island.touches`). */
  touches(ship) {
    const out = [];
    for (const i of this.#near(ship.x, ship.y, ship.plan.radius + 2)) out.push(...i.touches(ship));
    return out;
  }

  /** The deepest place a ship's hull lies on the land or a rock, or null. */
  touch(ship) {
    let best = null;
    for (const t of this.touches(ship)) if (!best || t.depth > best.depth) best = t;
    return best;
  }
}

// ---------------------------------------------------------------- the squares a mainland's ground is painted in
const SQUARE = 192;                 // world units a side of each...
export const RIM = 4;               // ...and how far past its own edges it's painted, so it's smoothed alike on both sides of a join
const FINE = new Set(['marsh']);    // the looks whose ground is too finely marked inland to be painted any softer than the shore: the marsh's creeks are narrow

/** Whether a box of the chart is all open sea, by every height kept in it. */
export function openSea(ch, { x0, y0, x1, y1 }) {
  const at = (v, from, n) => Math.max(0, Math.min(n - 1, Math.floor((v - from) / ch.cell)));
  const i0 = at(x0, ch.x0, ch.nx), i1 = at(x1, ch.x0, ch.nx) + 1, j0 = at(y0, ch.y0, ch.ny), j1 = at(y1, ch.y0, ch.ny) + 1;
  for (let j = j0; j <= Math.min(j1, ch.ny - 1); j++) for (let i = i0; i <= Math.min(i1, ch.nx - 1); i++) if (ch.v[j * ch.nx + i] >= OPEN) return false;
  return true;
}

/** Whether the edge of the beach, which is the sharpest thing in the ground, runs through a box of the chart: its wet sand or its shallows. */
function onShore(ch, { x0, y0, x1, y1 }) {
  let least = Infinity, most = -Infinity;
  for (let y = y0 - RIM; y <= y1 + RIM; y += ch.cell) for (let x = x0 - RIM; x <= x1 + RIM; x += ch.cell) { const h = ch.at(x, y); if (h < least) least = h; if (h > most) most = h; }
  return least < TERRAIN.grassFrom + 0.02 && most > -DRAUGHT.bank;
}

/**
 * The squares the ground of a mainland is painted in, within the box `B` of its chart: `i0`, `j0`, `i1`, `j1`, the units each covers from the corner of it, `box`, the same in its own frame, its `rim`, and how `coarse` it's painted,
 * units to a pixel. None for a square that's all open sea; and inland, away from the beach and its sharp edges, the ground is soft enough to be painted at half the fineness, for a quarter of the work and the memory.
 */
export function groundSquares({ chart: ch, recipe }, B) {
  const wide = Math.ceil(B.maxX - B.minX), deep = Math.ceil(B.maxY - B.minY), out = [];
  for (let j0 = 0; j0 < deep; j0 += SQUARE) for (let i0 = 0; i0 < wide; i0 += SQUARE) {
    const i1 = Math.min(wide, i0 + SQUARE), j1 = Math.min(deep, j0 + SQUARE), box = { x0: B.minX + i0, y0: B.minY + j0, x1: B.minX + i1, y1: B.minY + j1 };
    if (!openSea(ch, box)) out.push({ i0, j0, i1, j1, box, rim: RIM, coarse: FINE.has(recipe.look) || onShore(ch, box) ? 1 : 2 });
  }
  return out;
}
