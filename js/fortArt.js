// A gun battery as it's seen from above (its plan is fortPlan.js): the parapet with an embrasure for each gun, the
// raised platform and the walls that part it into bays, the stairs down to the yard, the steps into the magazine
// below ground, and the shot furnace. In stone, or in timber and earth.
//
// Unlike a ship's deck, a battery is all steps and walls, so it's painted from how high each part of it stands
// (`partAt`): an edge is lit where the ground falls away toward the sun and dark where it falls away from it, and
// whatever stands higher throws its shadow over what's lower. sprites.js bakes it with every other form's pictures.
//
// Colours are [ramp, tone, bare], as in sprites.js. Only for the look of it: nothing here decides an outcome.

import { FORT } from './config.js';
import { ART_UNIT as U, SUN_UP, SUN_FLAT, hash } from './pixels.js';

/** How high each part stands above the yard, in units. */
const HIGH = Object.freeze({ platform: 1.1, wall: 2.5, side: 1.9, traverse: 2.2, sill: 1.5, kerb: 0.35, hearth: 1.5, chimney: 3 });
/** What the walls and the platform stand up to when they throw their shadow on the sea: the walls' tops, and the platform's. */
export const FORT_HIGH = Object.freeze({ wall: 4.4, floor: 1.9 });
const EMBRASURE = Object.freeze({ inner: 0.5, outer: 1.05 }); // half the width of an embrasure, by the gun and at the outer face
const STAIR = Object.freeze({ half: 0.9, tread: 2 / U });     // half the breadth of the stairs, and each tread from front to back
const STEPS = Object.freeze({ kerb: 0.36, tread: 3, down: 0.3 }); // the magazine's: the kerb about them, each tread in pixels, and how far it drops
const SHADE_STEP = SUN_UP / SUN_FLAT / U; // how much higher a thing must stand for each pixel further off to throw its shadow this far

const FLAT = Object.freeze({ h: -9, m: 'none' });

/** What stands at (x, y) of a battery of plan `P`, and how high: { h, m, ... }, `m` naming what it is. */
function partAt(P, x, y) {
  const W = P.lines.beam;
  const ay = Math.abs(y);
  if (ay > W || Math.abs(x) > FORT.front) return FLAT;
  if (x > FORT.parapet) {
    const t = (x - FORT.parapet) / (FORT.front - FORT.parapet);
    const half = EMBRASURE.inner + (EMBRASURE.outer - EMBRASURE.inner) * t;
    for (const g of P.bowGuns) if (Math.abs(y - g.y) < half) return { h: HIGH.sill, m: 'sill' };
    return { h: HIGH.wall, m: 'wall', across: x - FORT.parapet, deep: FORT.front - FORT.parapet, along: y };
  }
  if (ay > W - FORT.wall && x > FORT.wallTo) return { h: HIGH.side, m: 'wall', across: ay - W + FORT.wall, deep: FORT.wall, along: x };
  if (x > FORT.platform) {
    for (const t of P.traverses) if (Math.abs(y - t) < FORT.traverse) return { h: HIGH.traverse, m: 'wall', across: y - t + FORT.traverse, deep: 2 * FORT.traverse, along: x };
    return { h: HIGH.platform, m: 'platform' };
  }
  for (const L of P.ladders) {
    if (Math.abs(y - L.y) >= STAIR.half || x < FORT.platform - P.deck.ladderRun) continue;
    const step = Math.floor((FORT.platform - x) / STAIR.tread);
    const steps = Math.ceil(P.deck.ladderRun / STAIR.tread);
    return { h: HIGH.platform * (1 - (step + 1) / (steps + 1)), m: 'stair', step, edge: STAIR.half - Math.abs(y - L.y), lip: ((FORT.platform - x) % STAIR.tread) * U };
  }
  const S = P.steps;
  const sx = x - (S.x - S.l / 2); // from the head of the steps, at the back, down toward the guns
  const sy = S.w / 2 - Math.abs(y - S.y);
  if (sx > 0 && sx < S.l && sy > 0) {
    if (sy < STEPS.kerb || S.l - sx < STEPS.kerb) return { h: HIGH.kerb, m: 'kerb' };
    const n = Math.floor(sx * U + 0.01);
    const step = Math.floor(n / STEPS.tread);
    return { h: -STEPS.down * (step + 1), m: 'steps', step, back: n % STEPS.tread === STEPS.tread - 1 };
  }
  const F = P.furnace;
  if (F && Math.abs(x - F.x) < F.l / 2 && Math.abs(y - F.y) < F.w / 2) {
    const a = Math.floor(x * U) - Math.round(F.x * U); // pixels forward of its middle...
    const b = Math.round((F.y + F.w / 2) * U) - 1 - Math.floor(y * U); // ...and from the end the hot balls are drawn from
    const end = Math.round(F.w * U) - 1;
    if (a >= -2 && a < 2 && b < end - 6) return { h: 0.8, m: 'channel' };
    if (b >= end - 6 && Math.abs(a + 0.5) < 3.5) return Math.abs(a + 0.5) < 1.5 && Math.abs(b - end + 3) < 1.5 ? { h: HIGH.chimney, m: 'flue' } : { h: HIGH.chimney, m: 'chimney' };
    return { h: HIGH.hearth, m: 'hearth', a, b };
  }
  return { h: 0, m: 'yard' };
}

/** What stands at each pixel of a plan, worked out once: a grid of the parts, a pixel of art apart. */
const PARTS = new WeakMap();
function partsOf(P) {
  let g = PARTS.get(P);
  if (!g) {
    const ox = Math.ceil(FORT.front * U) + 1;
    const oy = Math.ceil(P.lines.beam * U) + 1;
    const cells = new Array(4 * ox * oy);
    for (let j = 0; j < 2 * oy; j++) for (let i = 0; i < 2 * ox; i++) cells[j * 2 * ox + i] = partAt(P, (i + 0.5 - ox) / U, (j + 0.5 - oy) / U);
    PARTS.set(P, g = { ox, oy, cells });
  }
  return (i, j) => (i < -g.ox || j < -g.oy || i >= g.ox || j >= g.oy ? FLAT : g.cells[(j + g.oy) * 2 * g.ox + i + g.ox]);
}

/** A course of dressed stone or brick: −1 in the joints, else a shade up or down by the block. Blocks `bw` by `bh` pixels. */
function course(i, j, bw, bh, k) {
  const row = Math.floor(j / bh);
  const ii = i + (row & 1 ? bw >> 1 : 0);
  if (((j % bh) + bh) % bh === 0 || ((ii % bw) + bw) % bw === 0) return -1;
  const r = hash(Math.floor(ii / bw), row, k);
  return r < 0.22 ? -0.5 : r > 0.8 ? 0.5 : 0;
}

/** The colour of a part before the light falls on it, the sun `sx` forward: [ramp, tone], tones in halves allowed. */
function paintOf(P, c, i, j, sx) {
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
      // The guns stand on planks laid fore and aft, on stone and timber batteries alike.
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
      // Brick, in two banks sloping down from the fire between them, so each is lit by the way it leans.
      const bank = Math.abs(c.a + 0.5) - 2;
      const joint = bank > 3 ? c.b % 5 === 2 : bank > 1 ? c.b % 5 === 0 : false;
      return ['stone', (bank < 1 ? 5 : 3) + (joint ? -1 : 0) + (c.a < 0 ? -sx : sx) * 0.9];
    }
    case 'chimney': return ['stone', 4];
    case 'flue': return ['ink', 0];
    case 'channel': return ['ink', 0];
    default: {
      // The yard: flagstones in a stone battery, beaten earth in a timber one.
      if (!wood) return ['tufa', 4 + course(i + 500, j + 500, 13, 9, 3) * 0.6, true];
      return ['tufa', hash(i, j, 4) < 0.03 ? 2 : 3, true];
    }
  }
}

/**
 * What a battery shows at pixel (i, j) from its middle, by a sun toward (sx, sy): [ramp, tone, bare], or null for the sea.
 * `bare`, ground where blood may soak in.
 */
function lit(P, at, i, j, sx, sy) {
  const c = at(i, j);
  if (c === FLAT) return null;
  let [ramp, tone, bare] = paintOf(P, c, i, j, sx);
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
  const h = deep ? 0 : c.h;
  for (let k = 1; k < 24; k++) {
    if (at(Math.round(i + sx * k), Math.round(j + sy * k)).h > h + k * SHADE_STEP + 0.15) {
      tone -= deep ? 1 : 1.5;
      break;
    }
  }
  return [ramp, Math.max(0, Math.round(tone)), bare];
}

/** What a battery's picture shows at (lx, ly) of its own frame (`deckAt` in sprites.js). */
export function fortAt(P, lx, ly, sx, sy) {
  return lit(P, partsOf(P), Math.floor(lx * U), Math.floor(ly * U), sx, sy);
}

/** Whether the walls stand at (lx, ly): what throws the longer shadow on the sea. */
export function fortWallAt(P, lx, ly) {
  const c = partsOf(P)(Math.floor(lx * U), Math.floor(ly * U));
  return c.m === 'wall';
}

/** The shot furnace knocked down, at (lx, ly): a heap of bricks on scorched ground, or null anywhere else. */
export function furnaceWreckAt(P, lx, ly) {
  const F = P.furnace;
  if (!F) return null;
  const i = Math.floor(lx * U);
  const j = Math.floor(ly * U);
  const d = Math.max(Math.abs(lx - F.x) - F.l / 2, Math.abs(ly - F.y) - F.w / 2); // how far outside where it stood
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
