// A gun battery as it's seen from above, straight or a bastion (its plan is fortPlan.js): the walls with an embrasure for
// each gun, the raised platform, the stairs down to the yard, the steps into the magazine below ground, and the shot
// furnace. In stone, or in timber and earth.
//
// Unlike a ship's deck, a battery is all steps and walls, so it's painted from how high each part of it stands
// (`partAt`): an edge is lit where the ground falls away toward the sun and dark where it falls away from it, and
// whatever stands higher throws its shadow over what's lower. sprites.js bakes it with every other form's pictures.
//
// Where it's the front of a fort (`Plinth`, bluffs.js; masonry.js paints that), it's in the fort's `stone`, a ramp, in place of its own grey, and its yard is the fort's, or the bare ground: nothing's painted there, so
// there's no telling where the one ends and the other begins.
//
// Colours are [ramp, tone, bare], as in sprites.js. Only for the look of it: nothing here decides an outcome.

import { FORT, FURNACE } from './config.js';
import { ART_UNIT as U, SUN_UP, SUN_FLAT, hash } from './pixels.js';

/** How high each part stands above the yard, in units. */
const HIGH = Object.freeze({ platform: 1.1, wall: 2.5, side: 1.9, sill: 1.5, kerb: 0.35, hearth: 1.3, chimney: 2.6, rubble: 0.35 });
/** What the walls and the platform stand up to when they throw their shadow on the sea: the walls' tops, and the platform's. */
export const FORT_HIGH = Object.freeze({ wall: 4.4, floor: 1.9, inFort: Object.freeze({ wall: HIGH.wall, floor: HIGH.platform }) });
const STAIR = Object.freeze({ half: 0.9, tread: 2 / U });     // half the breadth of the stairs, and each tread from front to back
const STEPS = Object.freeze({ kerb: 0.36, tread: 3, down: 0.3 }); // the magazine's: the kerb about them, each tread in pixels, and how far it drops
const CHIMNEY = Object.freeze({ wide: 3.5, deep: 5 });       // the furnace's, at the back of it: half its breadth and how far it stands out, in pixels
export const WEARS = 8;                                         // the looks a section of the walls goes through before it comes down
const SHADE_STEP = SUN_UP / SUN_FLAT / U; // how much higher a thing must stand for each pixel further off to throw its shadow this far

const FLAT = Object.freeze({ h: -9, m: 'none' });

/** Where a furnace `F` of a battery's plan stands in its picture, in pixels from its middle: its corner, its length and breadth, how thick the brick is down either side of the bed, and whether the balls roll toward −y (`back`). */
export function hearthOf(F) {
  const l = FURNACE.channels * 5 + 5;
  const w = Math.round(F.w * U);
  return { x0: Math.round(F.x * U - l / 2), y0: Math.round((F.y - F.w / 2) * U), l, w, rim: 2, back: F.dir < 0 };
}

/** What stands at (x, y) of a battery of plan `P`, and how high: { h, m, ... }, `m` naming what it is. */
function partAt(P, x, y) {
  if (!P.covers(x, y)) return FLAT;
  const wall = P.wallAt(x, y);
  if (wall) return !wall.low && P.embrasureAt(x, y) ? { h: HIGH.sill, m: 'sill' } : { h: wall.low ? HIGH.side : HIGH.wall, m: 'wall', across: wall.across, deep: wall.deep, along: wall.along };
  const floor = P.levelOf(x, y) === 1 ? HIGH.platform : 0;
  const S = P.steps;
  const sx = x - (S.x - S.l / 2); // from the head of the steps, at the back, down toward the guns
  const sy = S.w / 2 - Math.abs(y - S.y);
  if (sx > 0 && sx < S.l && sy > 0) {
    if (sy < STEPS.kerb || S.l - sx < STEPS.kerb) return { h: floor + HIGH.kerb, m: 'kerb' };
    const n = Math.floor(sx * U + 0.01);
    const step = Math.floor(n / STEPS.tread);
    return { h: floor - STEPS.down * (step + 1), m: 'steps', step, back: n % STEPS.tread === STEPS.tread - 1, from: floor };
  }
  if (floor) return { h: floor, m: 'platform' };
  for (const L of P.ladders) {
    const [down, off] = P.onStair(L, x, y);
    if (off >= STAIR.half || down < 0 || down > P.deck.ladderRun) continue;
    const step = Math.floor(down / STAIR.tread);
    const steps = Math.ceil(P.deck.ladderRun / STAIR.tread);
    return { h: HIGH.platform * (1 - (step + 1) / (steps + 1)), m: 'stair', step, edge: STAIR.half - off, lip: (down % STAIR.tread) * U };
  }
  for (const F of P.furnaces) {
    const B = hearthOf(F);
    const a = Math.floor(x * U) - B.x0;
    const b = Math.floor(y * U) - B.y0;
    if (a >= 0 && a < B.l && b >= 0 && b < B.w) {
      // An open bed the balls lie on, within a wall of brick, open at both ends of it.
      const rim = a < B.rim || a >= B.l - B.rim;
      if (rim) return { h: HIGH.hearth, m: 'hearth', a, b };
      return b < 2 || b >= B.w - 2 ? { h: HIGH.kerb, m: 'lip' } : { h: 0.9, m: 'channel' };
    }
    const c = (B.back ? B.w - 1 - b : b) - 4; // at the cold end, so its smoke hides none of the hot balls
    if (a < 0 && a >= -CHIMNEY.deep && Math.abs(c) < CHIMNEY.wide) return Math.abs(c) < 1.6 && a < -1 && a > -CHIMNEY.deep ? { h: HIGH.chimney, m: 'flue' } : { h: HIGH.chimney, m: 'chimney' };
  }
  return { h: 0, m: 'yard' };
}

/** What stands at each pixel of a plan, worked out once: a grid of the parts, a pixel of art apart. */
const PARTS = new WeakMap();
function partsOf(P) {
  let g = PARTS.get(P);
  if (!g) {
    const ox = Math.ceil(P.lines.stem * U) + 1;
    const oy = Math.ceil(P.lines.beam * U) + 1;
    const cells = new Array(4 * ox * oy);
    for (let j = 0; j < 2 * oy; j++) for (let i = 0; i < 2 * ox; i++) cells[j * 2 * ox + i] = partAt(P, (i + 0.5 - ox) / U, (j + 0.5 - oy) / U);
    PARTS.set(P, g = { ox, oy, cells });
  }
  return (i, j) => (i < -g.ox || j < -g.oy || i >= g.ox || j >= g.oy ? FLAT : g.cells[(j + g.oy) * 2 * g.ox + i + g.ox]);
}

/** A course of dressed stone or brick: −1 in the joints, else a shade up or down by the block. Blocks `bw` by `bh` pixels. */
export function course(i, j, bw, bh, k) {
  const row = Math.floor(j / bh);
  const ii = i + (row & 1 ? bw >> 1 : 0);
  if (((j % bh) + bh) % bh === 0 || ((ii % bw) + bw) % bw === 0) return -1;
  const r = hash(Math.floor(ii / bw), row, k);
  return r < 0.22 ? -0.5 : r > 0.8 ? 0.5 : 0;
}

/** The colour of a part before the light falls on it: [ramp, tone], tones in halves allowed. */
function paintOf(P, c, i, j) {
  const wood = P.wall === 'wood';
  switch (c.m) {
    case 'wall': {
      // Along the wall and across it, in pixels.
      const a = Math.floor(c.along * U + 500);
      const b = Math.floor(c.across * U);
      const last = Math.round(c.deep * U) - 1;
      if (!wood) return ['schist', 4 + course(a, b, 9, 4, 7) * (b === 0 ? 0 : 1)];
      // Timber: a row of upright logs to each face, seen end on, and rammed earth between them.
      if (b < 2 || b > last - 2) return ['wood', a % 4 === 0 ? 1 : 3];
      return ['earth', 3 + (hash(i, j, 21) < 0.08 ? 1 : 0)];
    }
    case 'sill': return wood ? ['wood', i % 3 ? 2 : 1] : ['schist', 2];
    case 'platform': {
      // Great flagstones in a stone battery, laid square; planks laid fore and aft in a timber one.
      if (!wood) {
        if ((i + 500) % 11 === 0 || (j + 500) % 11 === 0) return ['schist', 2, true];
        return ['schist', 3, true];
      }
      const row = Math.floor(j / 3);
      if (((j % 3) + 3) % 3 === 2 || (i + row * 7 + 700) % 23 === 0) return ['wood', 3, true];
      return ['wood', hash(row, Math.floor((i + row * 7) / 23), 5) < 0.25 ? 4 : 5, true];
    }
    case 'stair': return [wood ? 'wood' : 'schist', c.edge < 0.2 ? (wood ? 1 : 2) : c.lip < 1 ? 5 : 2]; // each tread bright, dark at its back
    case 'kerb': return wood ? ['wood', 4] : ['schist', 5];
    case 'steps': {
      // Each tread darker than the last, the drop to the next a dark line, down into the dark.
      const t = 4 - c.step;
      return t < 0 || (c.back && t < 2) ? ['ink', 0] : [wood ? 'wood' : 'schist', c.back ? t - 2 : t];
    }
    case 'hearth': {
      // Brick, laid along either side of the bed.
      return ['stone', c.b % 4 === 3 ? 2 : 4];
    }
    case 'lip': return ['iron', 1]; // an iron sill at each end, for the balls to roll over
    case 'chimney': return ['stone', 4];
    case 'flue': return ['ink', 0];
    case 'channel': return ['ink', 0];
    case 'rubble': {
      // Blocks fallen anyhow, three or four pixels across, on dark ground; splintered logs and clods of a timber wall.
      const row = Math.floor(j / 3);
      const ii = i + Math.floor(hash(row, 1, 61) * 4);
      const col = Math.floor(ii / 4);
      const r = hash(col, row, 62);
      const low = [wood ? 'earth' : 'schist', hash(i, j, 63) < 0.15 ? 1 : 0];
      if (r > 0.5 || ((ii % 4) + 4) % 4 === 0) return low;
      if (((j % 3) + 3) % 3 === 0) return wood ? ['wood', 0] : ['schist', 1];
      return wood ? (r < 0.22 ? ['wood', r < 0.1 ? 5 : 3] : ['earth', 3]) : ['schist', r < 0.15 ? 5 : r < 0.35 ? 4 : 3];
    }
    case 'crater': {
      // Torn earth, clods of it down the slope, into the dark.
      const clod = hash(Math.floor(i / 2), Math.floor(j / 2), 73);
      const deep = -c.h + (clod - 0.5) * 0.5;
      return deep > 1.15 ? ['ink', 0] : deep > 0.75 ? ['ink', 1] : ['earth', deep > 0.4 ? 0 : clod > 0.8 ? 3 : 1];
    }
    case 'bricks': {
      // Bricks lying anyhow, two pixels by three, soot between them.
      const across = hash(Math.floor(i / 6), Math.floor(j / 6), 30) < 0.5;
      const [u, v] = across ? [i, j] : [j, i];
      const r = hash(Math.floor((u + (Math.floor(v / 2) & 1) * 2) / 4), Math.floor(v / 2), across ? 31 : 32);
      return r < 0.3 ? ['ink', r < 0.1 ? 1 : 0] : ['stone', r > 0.8 ? 4 : r > 0.55 ? 3 : 2];
    }
    case 'gouge': return wood ? ['earth', 1] : ['schist', 2];
    default: {
      // The yard: flagstones in a stone battery, beaten earth in a timber one.
      if (!wood) return ['tufa', 4 + course(i + 500, j + 500, 13, 9, 3) * 0.6, true];
      return ['tufa', hash(i, j, 4) < 0.03 ? 2 : 3, true];
    }
  }
}

/**
 * What a battery shows at pixel (i, j) from its middle, by a sun toward (sx, sy): [ramp, tone, bare], or null for the sea.
 * `bare`, ground where blood may soak in. `stone`, the ramp of the fort's it's part of, if any.
 */
function lit(P, at, i, j, sx, sy, stone = null) {
  const c = at(i, j);
  if (c === FLAT || (stone && c.m === 'yard')) return null;
  let [ramp, tone, bare] = paintOf(P, c, i, j);
  if (stone && ramp === 'schist') ramp = stone;
  if (c.m === 'flue' || c.m === 'channel') return [ramp, tone];
  const deep = c.m === 'steps';
  // Its edges: lit where it falls away toward the sun, dark where it falls away from it.
  const px = Math.round(sx * 1.2);
  const py = Math.round(sy * 1.2);
  if (!deep) {
    if (c.h - at(i + px, j + py).h > 0.5) tone += 1;
    else if (c.h - at(i - px, j - py).h > 0.5) tone -= 1.5;
  }
  // And in the shadow of anything higher between it and the sun.
  const h = deep ? c.from : c.h;
  for (let k = 1; k < 24; k++) {
    if (at(Math.round(i + sx * k), Math.round(j + sy * k)).h > h + k * SHADE_STEP + 0.15) {
      tone -= deep ? 1 : 1.5;
      break;
    }
  }
  return [ramp, Math.max(0, Math.round(tone)), bare];
}

/** How far gone a section of its walls looks: 0 whole, up to `WEARS` when it's down. */
export const wearOf = (w) => (w.down ? WEARS : Math.min(WEARS - 1, Math.ceil((1 - w.left) * WEARS - 0.3)));

const SPILL = 1.3; // how far in over the ground behind it a wall that comes down spills, in units

/**
 * What stands at pixel (i, j) of a battery whose walls have been knocked about, `at` telling what stood there whole and
 * `wears` how far gone each section of them is (`wearOf`): its outer face bitten back and its top gouged, the more the
 * worse it is; and once it's down a heap of rubble lying where it stood and in over the ground behind.
 */
function wornAt(P, at, wears, i, j) {
  const c = at(i, j);
  if (c === FLAT) return c;
  const x = (i + 0.5) / U;
  const y = (j + 0.5) / U;
  const n = P.sectionBy(x, y, SPILL);
  const w = n < 0 ? 0 : wears[n];
  if (!w) return c;
  const s = P.sections[n];
  const lies = P.bySection(s, x, y);
  const { off } = lies; // how far behind where it stands
  if (w === WEARS) {
    const lump = hash(Math.floor(i / 5), Math.floor(j / 5), 64);
    if (off) return (c.m === 'platform' || c.m === 'yard') && lump < 0.75 * (1 - off / SPILL) ? { h: c.h + 0.3, m: 'rubble' } : c;
    return { h: HIGH.rubble + lump * 0.9, m: 'rubble' };
  }
  if (off) return c;
  // How deep the face is bitten here: ragged along it, a bite every unit or so, and no deeper than the wall is thick.
  const along = P.splay ? Math.floor(lies.along * U) : s.face === 'bow' ? j : i;
  const u = along / 6;
  const k = Math.floor(u);
  const f = u - k;
  const thick = lies.thick / (FORT.front - FORT.parapet);
  const bite = ((hash(k, 3, 65) * (1 - f) + hash(k + 1, 3, 65) * f) * 1.6 + 0.2 + hash(along, 4, 65) * 0.3) * thick;
  if (lies.depth < (w / WEARS) * bite * 1.35) return { h: HIGH.rubble + 0.3, m: 'rubble' };
  if (c.m === 'wall' && hash(Math.floor(i / 3), Math.floor(j / 3), 66) < (w / WEARS) * 0.3) return { ...c, h: c.h - 0.55, m: 'gouge' };
  return c;
}

const SHADED = 5; // how far from a wall its shadow may fall within the battery, in units

/**
 * A battery's `walls` as they stand now, by a sun toward (sx, sy): `put(i, j, ramp, tone)` for each pixel, from its
 * middle, of every section that isn't whole, and of the ground about it, which lies in the wall's shadow no more.
 */
export function paintWorn(P, walls, sx, sy, put, stone) {
  const whole = partsOf(P);
  const wears = walls.map(wearOf);
  // What stands about the walls that are worn, each pixel worked out once, for its neighbours ask after it again and again.
  const known = new Map();
  const at = (i, j) => {
    const k = i * 4096 + j;
    let c = known.get(k);
    if (!c) known.set(k, c = wornAt(P, whole, wears, i, j));
    return c;
  };
  const W = Math.ceil(P.lines.beam * U);
  const F = Math.ceil(P.lines.stem * U);
  const done = new Set();
  walls.forEach((w, n) => {
    if (!wears[n]) return;
    const m = P.splay ? [Math.round(SHADED * U), Math.round(SHADED * U)] : w.face === 'bow' ? [Math.round(SHADED * U), 3] : [3, Math.round(SHADED * U)];
    for (let j = Math.max(Math.floor(w.y0 * U) - m[1], -W); j < Math.min(Math.ceil(w.y1 * U) + m[1], W); j++) {
      for (let i = Math.max(Math.floor(w.x0 * U) - m[0], -F); i < Math.min(Math.ceil(w.x1 * U) + 3, F); i++) {
        const k = i * 4096 + j;
        if (done.has(k)) continue;
        done.add(k);
        const c = lit(P, at, i, j, sx, sy, stone);
        if (c) put(i, j, c[0], c[1]);
      }
    }
  });
}

const RUIN_MARGIN = 2;   // units about it that its fallen walls may lie in
const CRATER = 2.7;      // how broad a hole its magazine leaves, from the middle: bigger the more powder there was
const CHUNK = 6;         // pixels across a piece of wall that stands or falls as one

/** Noise in [0, 1) that changes smoothly over `n` pixels. */
function smooth(i, j, n, k) {
  const x = i / n, y = j / n;
  const a = Math.floor(x), b = Math.floor(y);
  const f = x - a, g = y - b;
  return (hash(a, b, k) * (1 - f) + hash(a + 1, b, k) * f) * (1 - g) + (hash(a, b + 1, k) * (1 - f) + hash(a + 1, b + 1, k) * f) * g;
}

/** Whether any part of a battery stands at (x, y) of its own frame, in units. */
export const fortCovers = (P, x, y) => partsOf(P)(Math.floor(x * U), Math.floor(y * U)) !== FLAT;

/**
 * What stands at pixel (i, j) of a battery once its magazine has gone up. Whatever its shape, it's worked out from what
 * stood there (`at`) and how far off the magazine was, so any fort drawn in parts has its ruin. A crater where the
 * magazine lay; about it all is rubble; further off stumps of the walls still stand, more and higher the further.
 */
function ruinedAt(P, at, i, j) {
  const c = at(i, j);
  const x = (i + 0.5) / U - P.steps.x;
  const y = (j + 0.5) / U - P.steps.y;
  const big = CRATER * Math.min(1.25, 0.75 + (P.bowGuns.length + P.faceGuns.length) * 0.05);
  const d = Math.hypot(x, y) + (smooth(i, j, 9, 76) - 0.5) * 2.2;
  if (c !== FLAT && d < big) return { h: -1.6 * (1 - (d / big) ** 2), m: 'crater' };
  const lump = hash(Math.floor(i / 5), Math.floor(j / 5), 77);
  // How hard it was hit here: all to pieces by the crater, and never less than knocked about.
  const v = 0.52 + 0.48 * Math.exp(-Math.max(0, d - big) / 8);
  if (c === FLAT) {
    // Beyond its edge lies what fell outward: from a wall a good deal, from the ground's broken edge a little.
    for (let r = 2; r <= RUIN_MARGIN * U; r += 2) for (let k = 0; k < 8; k++) {
      const n = at(i + Math.round(r * Math.cos((k * Math.PI) / 4)), j + Math.round(r * Math.sin((k * Math.PI) / 4)));
      if (n === FLAT) continue;
      const reach = n.m === 'wall' || n.m === 'sill' ? 1.1 * U : 0.35 * U;
      const heap = smooth(i, j, 7, 78) * 1.5 * v + 0.15;
      return r < reach * heap * 1.6 && hash(Math.floor(i / 3), Math.floor(j / 3), 90) < 1.1 - r / (reach * 2) ? { h: 0.15 + lump * 0.4, m: 'rubble' } : c;
    }
    return c;
  }
  if (d < big + 1.3 && lump < 0.8) return { h: 0.5 + lump * 0.7, m: 'rubble' }; // thrown up about the crater
  switch (c.m) {
    case 'wall':
    case 'sill': {
      const ci = Math.floor((i + smooth(i, j, 5, 79) * 3) / CHUNK);
      const cj = Math.floor((j + smooth(j, i, 5, 80) * 3) / CHUNK);
      const stands = smooth(ci * CHUNK, cj * CHUNK, 15, 81) * 0.75 + hash(ci, cj, 82) * 0.4;
      if (stands < v * 0.95) return { h: 0.4 + lump * 0.9, m: 'rubble' };
      if (c.m === 'sill') return c;
      const h = c.h * Math.min(1, 0.6 + (stands - v * 0.95) * 1.2) - (hash(i >> 1, j >> 1, 83) < 0.12 ? 0.5 : 0);
      return { ...c, h };
    }
    case 'platform': {
      const broken = smooth(i, j, 12, 84) * 0.8 + hash(Math.floor(i / 4), Math.floor(j / 4), 85) * 0.25;
      if (broken < v * 0.78) return { h: 0.3 + lump * 0.7, m: 'rubble' };
      return c;
    }
    case 'yard': {
      // Its paving broken up here and there, and along its open edge.
      const edge = [[3, 0], [-3, 0], [0, 3], [0, -3]].some(([p, q]) => at(i + p, j + q) === FLAT) ? 0.3 : 0;
      const strewn = smooth(i, j, 10, 86) * 0.8 + lump * 0.35 - edge;
      if (strewn < v * 0.58) return { h: 0.2 + lump * 0.4, m: 'rubble' };
      return c;
    }
    case 'hearth': case 'lip': case 'channel': case 'chimney': case 'flue': return smooth(i, j, 5, 91) < 0.75 ? { h: 0.3 + lump * 0.7, m: 'bricks' } : { h: 0, m: 'yard' };
    default: return { h: 0.3 + lump * 0.6, m: 'rubble' };
  }
}

/**
 * The ruin of a battery blown up, by a sun toward (sx, sy), made ready a few rows at a time: { w, h, ox, oy, words,
 * low, high, burns }: its pixels, and where they lie from its middle; the ground it covers and the stumps still
 * standing on it, for its shadows (`HIGH_RUIN`), `shade` in each pixel; and places a fire would lie, in its own frame.
 * `word(ramp, tone)` gives a colour. Call `step()` till it says it's done.
 */
export function ruinOf(P, sx, sy, word, shade, stone) {
  const ox = Math.ceil((P.lines.stem + RUIN_MARGIN) * U);
  const oy = Math.ceil((P.lines.beam + RUIN_MARGIN) * U);
  const w = 2 * ox;
  const h = 2 * oy;
  const whole = partsOf(P);
  const cells = new Array(w * h);
  const at = (i, j) => (i < -ox || j < -oy || i >= ox || j >= oy ? FLAT : cells[(j + oy) * w + i + ox]);
  const ruin = { w, h, ox, oy, words: new Uint32Array(w * h), low: new Uint32Array(w * h), high: new Uint32Array(w * h), burns: [] };
  const ROWS = 14; // at a time
  let row = 0;
  ruin.step = () => {
    const paint = row >= h;
    for (let r = 0; r < ROWS && row % h + r < h; r++) {
      const j = (row % h) + r - oy;
      for (let i = -ox; i < ox; i++) {
        const k = (j + oy) * w + i + ox;
        if (!paint) {
          cells[k] = ruinedAt(P, whole, i, j);
          continue;
        }
        const pixel = lit(P, at, i, j, sx, sy, stone);
        if (!pixel) continue;
        const c = cells[k];
        // Soot over all of it, thickest by the crater, and lying in streaks away from it.
        const x = i / U - P.steps.x, y = j / U - P.steps.y;
        const d = Math.hypot(x, y);
        const streak = smooth(Math.round(Math.atan2(y, x) * 14), Math.round(d * 0.8), 2, 87);
        const soot = 1.15 * Math.exp(-d / 13) + (streak - 0.5) * 0.8 + (hash(i, j, 88) - 0.5) * 0.3;
        let [ramp, tone] = pixel;
        if (c.m !== 'crater') {
          if (soot > 0.85) [ramp, tone] = tone > 3 ? ['dusk', 0] : ['ink', 0];
          else if (soot > 0.55) tone = Math.max(0, tone - 2);
          else if (soot > 0.3) tone = Math.max(0, tone - 1);
        }
        ruin.words[k] = word(ramp, tone);
        ruin.low[k] = shade;
        if (c.h > 1.2 && c.m === 'wall') ruin.high[k] = shade;
        if (c.m !== 'crater' && hash(i, j, 89) < 0.012) ruin.burns.push({ x: (i + 0.5) / U, y: (j + 0.5) / U, near: Math.exp(-d / 12) });
      }
    }
    row = row % h + ROWS >= h ? (paint ? 2 * h : h) : row + ROWS;
    return row >= 2 * h;
  };
  return ruin;
}
/** How high the ruin's rubble and its stumps throw their shadows from. */
export const HIGH_RUIN = Object.freeze({ low: 1.1, high: 3 });

/** What a battery's picture shows at (lx, ly) of its own frame (`deckAt` in sprites.js). */
export function fortAt(P, lx, ly, sx, sy, stone) {
  return lit(P, partsOf(P), Math.floor(lx * U), Math.floor(ly * U), sx, sy, stone);
}

/** Whether anything stands up off the ground at (lx, ly): its yard lies level with what's about it, and throws no shadow. */
export function fortUpAt(P, lx, ly) {
  const c = partsOf(P)(Math.floor(lx * U), Math.floor(ly * U));
  return c !== FLAT && c.m !== 'yard';
}

/** Whether the walls stand at (lx, ly): what throws the longer shadow on the sea. */
export function fortWallAt(P, lx, ly) {
  const c = partsOf(P)(Math.floor(lx * U), Math.floor(ly * U));
  return c.m === 'wall';
}

/** A shot furnace knocked down, at (lx, ly): a heap of bricks on scorched ground, or null anywhere else. */
export function furnaceWreckAt(P, lx, ly) {
  const i = Math.floor(lx * U);
  const j = Math.floor(ly * U);
  const d = Math.min(...P.furnaces.map((F) => Math.max(Math.abs(lx - F.x) - F.l / 2, Math.abs(ly - F.y) - F.w / 2)), Infinity); // how far outside where one stood
  if (d > 0.8) return null;
  // Bricks lying anyhow, two pixels by three, each a tone of its own with its lit edge; soot between them.
  const across = hash(Math.floor(i / 6), Math.floor(j / 6), 30) < 0.5;
  const [u, v] = across ? [i, j] : [j, i];
  const row = Math.floor(v / 2);
  const col = Math.floor((u + (row & 1) * 2) / 4);
  const r = hash(col, row, across ? 31 : 32);
  if (d > 0) return r < 0.3 - d * 0.3 ? ['stone', r < 0.12 ? 4 : 3] : null;
  if (r < 0.24) return ['ink', r < 0.1 ? 1 : 0];
  if (r < 0.34) return ['dusk', 1];
  return ['stone', r > 0.8 ? 4 : r > 0.55 ? 3 : 2];
}
