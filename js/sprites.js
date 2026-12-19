// Every picture of a ship and what she carries, painted once when the game
// loads and kept, each kind in one atlas: her deck lit for each of the 16
// headings to the sun, in either side's colours; her rig over it, mast by
// mast, in her own canvas, solid, with its braces; the shadows of hull and
// rig; the water rising over her deck in four looks; her guns, lit for each heading; a stump and a mast gone by the
// board; a wrecked pump; shot holes, leaks, patches and the splintered gaps a
// ball smashes through her rail; her colours in a few frames of flutter; and
// puffs of powder smoke. A frame only stamps these. The crew have their own
// atlas (crewArt.js).
//
// She is a frigate: long and lean, a quarterdeck and a forecastle a step up
// from her waist with ladders at each break, an open hatch with a stair down
// into her hold and a grating over it forward, a lantern over her taffrail.
//
// Everything is painted at ART_UNIT pixels of art to a unit, from the ramps of
// palette.js by name and tone, never fixed colours, so a night's palette can
// be baked the same way. The shapes follow the deck plan's (shipboard.js and
// config.js): her hull, masts, guns, pumps, ladders and wheel stand where the
// rules say.

import { RAMPS, DAY, word, onRelight } from './palette.js';
import { ART_UNIT as U, BINS, SUN_UP, SUN_FLAT, hash } from './pixels.js';
import { GUNS, MASTS, HELM, HOLD, HULL, DECK } from './config.js';
import { FRIGATE_PLAN } from './deckPlan.js';

/** Half-width of the frigate's deck at local x: the sheets are baked to her lines. */
const deckHalfWidth = (x) => FRIGATE_PLAN.halfWidth(x);

const TAU = Math.PI * 2;
let R = RAMPS; // the ramps being painted with

/** Her deck plan's picture: the box round her (bowsprit to lantern, the yards and a fallen spar either side), her middle at (ox, oy). */
export const SHIP_CELL = Object.freeze({ w: 232, h: 112, ox: 116, oy: 56 });
/** Her rig's picture: the three masts with their yards, sails and braces. */
export const RIG_CELL = Object.freeze({ w: 132, h: 84, ox: 75, oy: 42 });
/** A gun, her muzzle toward +x, her trunnions at (ox, oy). */
export const GUN_CELL = Object.freeze({ w: 16, h: 8, ox: 7, oy: 4 });
/**
 * The water over her deck, in four looks, each shown only once her hold is
 * that full (`from`, a share of what she holds; she founders when it's full),
 * so a ship merely holed keeps a dry deck and one about to founder is awash.
 * `step` is how far up her deck the water has come, in eighths (`floodsAt`).
 * At the last her hatch and grating stand full of water too.
 */
const FLOOD_STAGES = Object.freeze([{ from: 0.4, step: 2 }, { from: 0.65, step: 3 }, { from: 0.82, step: 5 }, { from: 0.93, step: 6 }]);
export const FLOODS = FLOOD_STAGES.length;

/** Which look of the water over her deck goes with her hold `frac` full: 0 (dry) to FLOODS. */
export function floodStage(frac) {
  let k = 0;
  while (k < FLOODS && frac >= FLOOD_STAGES[k].from) k++;
  return k;
}

/** How high the water stands over her deck at look `k`, on the scale of `floodsAt`. */
export const floodLimit = (k) => (k ? (FLOOD_STAGES[k - 1].step / 8) * 1.05 : -Infinity);
export const SCAR = Object.freeze({ w: 16, h: 12, kinds: 6 });
export const HOLE = Object.freeze({ w: 8, h: 8 });
/** Her ensign, streaming aft and to port from its staff, whose foot is the picture's bottom right pixel; the staff stands at `at` (units) on her port quarter, clear of the lantern. */
export const ENSIGN = Object.freeze({ w: 18, h: 13, frames: 4, at: Object.freeze([-16.1, -1.4]) });
/** Her pennant, streaming aft from the main masthead, its hoist at the right, its middle row at `mid`. */
export const PENNANT = Object.freeze({ w: 30, h: 7, frames: 4, mid: 3 });
export const BOAT_PENNANT = Object.freeze({ w: 12, h: 3, frames: 4 });
export const MARK = Object.freeze({ w: 8, h: 8 });
/** A ship left to her captain: a ship's wheel beside her far-off mark. */
export const AUTO = Object.freeze({ w: 7, h: 8 });
export const PUFF_SIZES = Object.freeze([3, 5, 7, 9, 11, 13, 15, 19, 23, 27, 31]);
export const PUFF_STAGES = 4;
export const PUFF_CELL = 32;

/** Each side's colours: her rail, ensign and pennant, and the canvas of her sails. */
export const TEAM_RAMP = Object.freeze({ player: 'blue', enemy: 'red' });
export const SAIL_RAMP = Object.freeze({ player: 'canvas', enemy: 'dusk' });
const TEAMS = Object.keys(TEAM_RAMP);

/** How far her sails belly forward of the yard at their middle, in units. */
const BELLY = 2.6 * 0.9;

/** Her lines (config.js): where her stern and stem are. */
const LINES = HULL.lines;

/** Whether a point of her deck is on the quarterdeck or forecastle, a step above her waist. */
const raisedAt = (lx) => lx < DECK.quarterdeck || lx > DECK.forecastle;

/** What was baked, once it has been (`bake`). */
export const ART = { ready: false };

// A change of light: what was baked in the old one is painted afresh at its next use. The old sheets are let
// go whole (they're painted only at the start of a battle, so there are never more than two lots).
onRelight(() => {
  for (const key of ['decks', 'rigs', 'extras', 'bits', 'colours', 'puffs']) {
    if (ART[key]) ART[key].width = ART[key].height = 0;
    delete ART[key];
  }
  ART.ready = false;
});

// ---------------------------------------------------------------- helpers

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** A colour of the ramp being painted with, by ramp name and tone (held to its ends). */
function ink(ramp, tone) {
  const r = R[ramp];
  return r[Math.max(0, Math.min(r.length - 1, tone))];
}

/** Paint `fn(i, j)` -> [ramp, tone] or null into a `w`×`h` box of `ctx` at (x, y). */
function paint(ctx, x, y, w, h, fn) {
  const words = new Uint32Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const m = fn(i, j);
      if (m) words[j * w + i] = word(ink(m[0], m[1]));
    }
  }
  ctx.putImageData(new ImageData(new Uint8ClampedArray(words.buffer), w, h), x, y);
}

/** The sun's direction for a bin, in the lit thing's own frame. */
function sunFor(bin) {
  const a = (bin / BINS) * TAU;
  return [Math.cos(a), Math.sin(a)];
}

/** A pixel of a cell, as a point of her own frame. */
const local = (cell, i, j) => [(i + 0.5 - cell.ox) / U, (j + 0.5 - cell.oy) / U];

// ---------------------------------------------------------------- her deck

/** Smooth noise over her deck, about a unit and a half to a swell: the ragged edge of the water in her waist. */
function swell(lx, ly, k) {
  const u = lx / 1.6;
  const v = ly / 1.6;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const fu = u - i;
  const fv = v - j;
  const su = fu * fu * (3 - 2 * fu);
  const sv = fv * fv * (3 - 2 * fv);
  const a = hash(i, j, k) + (hash(i + 1, j, k) - hash(i, j, k)) * su;
  const b = hash(i, j + 1, k) + (hash(i + 1, j + 1, k) - hash(i, j + 1, k)) * su;
  return a + (b - a) * sv;
}

/**
 * How high water must stand in her hold to come over her deck at (lx, ly),
 * from 0 to about 1: it shows first in the waist, low amidships, and creeps
 * out toward her rails and up onto the quarterdeck and forecastle last.
 */
export function floodsAt(lx, ly) {
  const hw = Math.max(0.5, deckHalfWidth(lx));
  const raised = raisedAt(lx) ? 0.12 : 0;
  return 0.5 * Math.abs(lx - 1) / 17 + 0.25 * Math.abs(ly) / hw + raised + 0.28 * swell(lx, ly, 9) - 0.05;
}

/**
 * A chain pump at (dx, dy) from its middle, its brake along `turn`: the
 * round barrel hooped with iron, the brass boss of its sprocket, and the
 * brake across it with a handle at each end.
 */
function pumpAt(dx, dy, turn, sx, sy) {
  const r = Math.hypot(dx, dy);
  if (r > 0.9) return null;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const u = dx * c + dy * s;
  const v = -dx * s + dy * c;
  const sv = -sx * s + sy * c;
  const lit = r > 0 ? (dx * sx + dy * sy) / r : 0;
  if (r < 0.2) return ['gold', lit > 0.2 ? 3 : 2];
  if (Math.abs(v) < 0.12 && Math.abs(u) < 0.86) return ['wood', v * sv > 0 ? 5 : 3];
  if (Math.abs(u) > 0.68 && Math.abs(u) < 0.86 && Math.abs(v) < 0.36) return ['wood', 4];
  if (r < 0.58) {
    if (r > 0.44) return ['iron', lit > 0.3 ? 2 : 1];
    return ['wood', lit > 0.3 ? 5 : lit < -0.3 ? 3 : 4];
  }
  return null;
}

/** The ladders at the breaks of her raised decks, each running down toward the waist. */
const LADDERS = DECK.ladders.map(([x, y, dir]) => ({ x, y, dir }));

/**
 * What her deck shows at pixel (i, j) of her picture, (lx, ly) of her own
 * frame, lit by a sun toward (sx, sy): [ramp, tone, bare] (bare: open
 * planking, where blood may soak in and the water spreads), or null for the
 * sea. `rail` is her side's ramp. `awash`: her hold all but full, water stands
 * in her hatch and under her grating. Her masts stand up through it; her sails
 * are her rig; the wheel, her guns and the shot by them stand on it upright
 * (shipArt.js).
 */
function deckAt(i, j, lx, ly, sx, sy, rail, awash = false) {
  const hw = deckHalfWidth(lx);
  if (lx < LINES.stern || lx > LINES.stem) {
    // The bowsprit run out over her stem, her gilded figurehead under it.
    if (lx > LINES.stem - 0.3 && lx < LINES.stem + 3.6 && Math.abs(ly) < 0.22) return ['wood', ly * sy > 0 ? 5 : 3];
    if (lx > LINES.stem - 0.2 && lx < LINES.stem + 0.9 && Math.abs(ly) < 0.4) return ['gold', ly * sy > 0 ? 3 : 1];
    return null;
  }
  let d = hw - Math.abs(ly);
  if (d < 0) return null;
  // Her side, lit where it faces the sun: across her stern, or down either side.
  let lean;
  if (lx - LINES.stern < d) {
    d = lx - LINES.stern;
    lean = -sx;
  } else {
    const slope = (deckHalfWidth(lx + 0.1) - deckHalfWidth(lx - 0.1)) / 0.2;
    lean = (-slope * sx + Math.sign(ly) * sy) / Math.hypot(slope, 1);
  }
  if (d < 0.2) return [rail, lean > 0.3 ? 3 : lean < -0.3 ? 1 : 2];
  if (d < 0.55) {
    // A gunport through her bulwark where each gun runs out.
    if (lx - LINES.stern > 0.5) for (const gx of GUNS.xs) if (Math.abs(lx - gx) < 0.32) return ['wood', 0];
    return ['wood', lean > 0.3 ? 2 : 3]; // the inside of her bulwark, in shade on the sun's side
  }
  const raised = raisedAt(lx);
  // Ladders at the breaks: treads stepping down toward the waist, stringers either side.
  for (const L of LADDERS) {
    const along = (lx - L.x) * L.dir;
    if (along >= -0.05 && along < DECK.ladderRun && Math.abs(ly - L.y) < 0.75) {
      if (Math.abs(ly - L.y) > 0.58) return ['wood', 1];
      const step = Math.floor(along / 0.35);
      if (along - step * 0.35 > 0.24) return ['wood', 1];
      return ['wood', Math.max(2, 5 - step)];
    }
  }
  // The break itself: a rail along her raised deck's edge, its shadow falling on the waist below.
  for (const [bx, dir] of [[DECK.quarterdeck, 1], [DECK.forecastle, -1]]) {
    const along = (lx - bx) * dir;
    if (along > -0.25 && along <= 0) return ['wood', 1];
    if (along > 0 && along < (dir > 0 ? 0.45 : 0.2)) return ['wood', 2];
  }
  // Her bulwark's shadow along the sunward rail.
  if (lean > 0.3 && d < 0.85) return ['wood', 2];
  // The main hatch, open, a stair going down toward her bow into the dark of her hold.
  const H = DECK.hatch;
  const hx = lx - (H.x - H.l / 2);
  if (hx > 0 && hx < H.l && Math.abs(ly) < H.w / 2) {
    const e = Math.min(hx, H.l - hx, H.w / 2 - Math.abs(ly));
    if (e < 0.22) return ['wood', (ly * sy > 0 && e === H.w / 2 - Math.abs(ly)) || hx < 0.22 ? 1 : 4];
    const deep = (hx - 0.22) / (H.l - 0.44);
    const step = Math.floor(deep * 6);
    // Her hold all but full: water up the stair, only its top two treads still dry.
    if (awash && (Math.abs(ly) > 0.6 || step >= 2)) return ['sea', hash(i, j, 78) < 0.05 ? 5 : step >= 4 ? 1 : 2];
    if (Math.abs(ly) > 0.6) return ['ink', 0];
    if ((deep * 6) % 1 > 0.7) return ['ink', step < 3 ? 1 : 0];
    return step < 2 ? ['wood', 3 - step] : step < 4 ? ['wood', 1] : ['ink', 1];
  }
  // The grating: a coaming round a dark hole, bars across it athwartships and four carlings fore and aft.
  const G = DECK.grating;
  const gx = lx - (G.x - G.l / 2);
  if (gx > 0 && gx < G.l && Math.abs(ly) < G.w / 2) {
    const e = Math.min(gx, G.l - gx, G.w / 2 - Math.abs(ly));
    if (e < 0.22) return ['wood', ly * sy > 0 && e === G.w / 2 - Math.abs(ly) ? 4 : 1];
    const row = Math.floor((ly + G.w / 2) * U);
    if (row === 2 || row === 4 || row === 6 || row === 8) return ['wood', 2];
    const bar = Math.floor(gx * U) % 3;
    if (bar === 2) return awash ? ['sea', 2] : ['ink', 0];
    return ['wood', bar === 0 ? 4 : 2];
  }
  for (const m of MASTS) {
    const dx = lx - m.x;
    if (dx * dx + ly * ly < 0.42) {
      const lit = (dx * sx + ly * sy) / 0.65;
      return ['wood', lit > 0.3 ? 5 : lit < -0.3 ? 2 : 3];
    }
  }
  // The wheel stands upright among the men (shipArt.js); on her deck only the dark foot of its stand, and the binnacle forward of it.
  if (Math.abs(lx - HELM.x) < 0.2 && Math.abs(ly) < 0.3) return ['wood', 0];
  if (Math.abs(lx - HELM.x - 0.9) < 0.3 && Math.abs(ly) < 0.3) return ['gold', 1];
  for (const [px, py, turn] of HOLD.pumps) {
    const q = pumpAt(lx - px, ly - py, turn, sx, sy);
    if (q) return q;
  }
  // Planking, the raised decks' paler: a seam between each plank, their butts staggered, a darker board here and there.
  const row = Math.floor(j / 3);
  if (j % 3 === 2 || (i + row * 7) % 23 === 0) return ['wood', raised ? 3 : 2, true];
  return ['wood', (raised ? 5 : 4) - (hash(row, Math.floor((i + row * 7) / 23)) < 0.25 ? 1 : 0), true];
}

/** Her stern lantern, hung out over the taffrail on a bracket, painted into her deck's picture with its middle at pixel (x, y). */
function lantern(ctx, x, y) {
  // Her lantern is its own light: by night as bright as by day, but for the iron of its cap and the wood of its bracket.
  const put = (ramp, tone, i, j, w, h) => {
    ctx.fillStyle = ramp === 'wood' || ramp === 'ink' ? ink(ramp, tone) : DAY[ramp][tone];
    ctx.fillRect(x + i, y + j, w, h);
  };
  put('wood', 1, 3, -1, 4, 2);
  put('gold', 1, -3, -3, 6, 6);
  put('fire', 1, -2, -2, 4, 4);
  put('fire', 2, -1, -1, 2, 2);
  put('gold', 3, -3, -3, 2, 1);
  put('ink', 0, -1, -4, 2, 1);
}
/** Where her lantern hangs, in units: on her centreline, over the taffrail. */
export const LANTERN_X = LINES.stern - 0.9;

/** Whether her plan is bare planking at each pixel of her picture (the same in any light). */
function bareMask() {
  const { w, h } = SHIP_CELL;
  const mask = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const [lx, ly] = local(SHIP_CELL, i, j);
      const m = deckAt(i, j, lx, ly, 1, 0, 'blue');
      if (m?.[2]) mask[j * w + i] = 1;
    }
  }
  return mask;
}

// ---------------------------------------------------------------- her rig

/**
 * Her rig at (lx, ly) for mast `m`: the top, the yard straight across her,
 * and the sail from it, solid canvas bellied forward by the wind from astern,
 * lit where it faces the sun, its seams and foot a shade darker.
 */
function rigAt(lx, ly, m, sx, sy, sail) {
  const dx = lx - m.x;
  const yh = m.yard;
  if (Math.abs(dx) < 0.8 && Math.abs(ly) < 0.7) {
    if (dx * dx + ly * ly < 0.12) return ['wood', dx * sx + ly * sy > 0.1 ? 5 : 4];
    return ['wood', Math.abs(ly) > 0.5 || Math.abs(dx) > 0.62 ? 1 : 3];
  }
  if (Math.abs(ly) < yh + 0.35 && dx > -0.55 && dx < -0.25) return ['wood', Math.abs(ly) > yh ? 1 : 2];
  if (Math.abs(ly) >= yh) return null;
  const u = ly / yh;
  const front = -0.3 + BELLY * Math.sqrt(1 - u * u);
  if (dx < -0.3 || dx > front) return null;
  const w = -u * sy - 0.3 * sx; // below zero where the canvas faces the sun
  let t = w < -0.3 ? 3 : w < 0.3 ? 2 : 1;
  if (front - dx < 0.18) t = Math.max(0, t - 1);
  if (Math.abs((ly / 0.95) % 1) < 0.12 && t > 0) t--;
  return [sail, t];
}

/** Her rig at (lx, ly): the first mast that has anything there. */
function rigOf(lx, ly, sx, sy, sail) {
  for (const m of MASTS) {
    const q = rigAt(lx, ly, m, sx, sy, sail);
    if (q) return q;
  }
  return null;
}

/** Where each mast's braces run, in units: from each yardarm aft at a slant to her rail. */
const BRACES = MASTS.flatMap((m) => [-1, 1].map((s) => [m.x - 0.4, s * (m.yard + 0.3), m.x - 3.4, s * (deckHalfWidth(m.x - 3.4) - 0.1)]));

/** The braces in her rig's picture at (x, y): a rope a pixel wide, a lighter brown than the spars. */
function braces(ctx, x, y) {
  const C = RIG_CELL;
  ctx.fillStyle = ink('wood', 1);
  for (const [ax, ay, bx, by] of BRACES) {
    const [x0, y0] = [C.ox + ax * U, C.oy + ay * U];
    const [x1, y1] = [C.ox + bx * U, C.oy + by * U];
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)));
    for (let k = 0; k <= n; k++) ctx.fillRect(x + Math.round(x0 + ((x1 - x0) * k) / n), y + Math.round(y0 + ((y1 - y0) * k) / n), 1, 1);
  }
}

/**
 * Where each mast's part of her rig lies in its picture, in pixels: `rope`,
 * the columns of her yard and braces, and `top`, the box of her masthead,
 * always drawn whole; `sail`, the columns of the canvas forward of the yard,
 * cut down from its ends as the canvas is shot away.
 */
export const RIG_PARTS = MASTS.map((m) => {
  const C = RIG_CELL;
  const s0 = Math.ceil(C.ox + (m.x - 0.25) * U - 0.5);
  const th = Math.ceil(0.75 * U);
  return {
    rope: [Math.floor(C.ox + (m.x - 3.6) * U), s0],
    top: [Math.floor(C.ox + (m.x - 0.85) * U), Math.ceil(C.ox + (m.x + 0.85) * U), C.oy - th, C.oy + th],
    sail: [s0, Math.ceil(C.ox + (m.x - 0.3 + BELLY) * U) + 1],
  };
});

// ---------------------------------------------------------------- fallen masts, stumps, wrecks

/**
 * A mast gone by the board over side `side` (1 starboard), at (dx, ly) from
 * where she stood: the spar lying out over the side with its broken butt at
 * the rail, the yard across it and the sail crumpled in folds beyond, the
 * shrouds trailing back to her chains.
 */
function fallenAt(dx, ly, m, side, sail) {
  const ex = 2.4;
  const ey = side * 9.2;
  const len = Math.hypot(ex, ey);
  const ux = ex / len;
  const uy = ey / len;
  const along = dx * ux + ly * uy;
  const across = -dx * uy + ly * ux;
  if (along < 0.4 || along > len + 0.4) return null;
  const t = along / len;
  const half = Math.max(0.12, 0.36 - 0.16 * t);
  if (Math.abs(across) < half && along < len) {
    if (along < 1.1 && hash(Math.floor(along * 5), Math.floor(across * 5), m.id) > 0.6) return ['wood', 1];
    return ['wood', across * side < 0 ? 4 : 2];
  }
  const ya = len * 0.62;
  const yh = m.yard * 0.8;
  if (Math.abs(along - ya) < 0.2 && Math.abs(across) < yh) return ['wood', 3];
  const u = (along - ya) / (len - ya);
  if (u > 0 && u < 1 && Math.abs(across) < yh * (1 - 0.55 * u) + 0.3 * Math.sin(along * 3 + m.id)) {
    if (hash(Math.floor(along * 1.6), Math.floor(across * 1.6), m.id + 7) > 0.93) return null;
    const fold = Math.sin(across * 2.1 + along * 0.8);
    return [sail, fold > 0.35 ? 3 : fold < -0.35 ? 1 : 2];
  }
  if (along < ya) {
    for (const k of [-1, 1]) {
      const off = k * (0.25 + 0.9 * (1 - along / ya));
      if (Math.abs(across - off) < 0.09) return ['wood', 0];
    }
  }
  return null;
}

/** The stump of a mast shot away: splintered, dark (9 by 9, its middle at 4, 4). */
function stumpAt(i, j) {
  const dx = (i - 4) / U;
  const dy = (j - 4) / U;
  const r = Math.hypot(dx, dy);
  if (r < 0.5) return ['wood', r < 0.25 ? 1 : 2];
  if (r < 0.8 && hash(i, j, 17) > 0.6) return ['wood', 3];
  return null;
}

/** A pump smashed by shot: broken staves and iron strewn over the planking where she stood (10 by 10, her middle at 5, 5). */
function wreckedPumpAt(i, j) {
  const dx = (i - 4.5) / U;
  const dy = (j - 4.5) / U;
  const r = Math.hypot(dx, dy);
  if (r > 0.9) return null;
  if (r < 0.7 && hash(i, j, 23) > 0.35) return r < 0.3 ? ['iron', 1] : ['wood', hash(i, j, 5) > 0.5 ? 1 : 2];
  return ['wood', (j + 1) % 3 === 0 ? 4 : 5];
}

// ---------------------------------------------------------------- guns

/**
 * A gun on her carriage at pixel (u, v) from her trunnions (u toward the
 * muzzle), lit by a sun toward (sx, sy): the red carriage, its cheek toward
 * the sun lit, a truck at each corner; the long barrel over it from the
 * cascabel inboard to the muzzle, run out through the port and past her side,
 * lit along the side toward the sun.
 */
function gunAt(u, v, sx, sy) {
  if ((v === -1 || v === 0) && u >= -5 && u <= 7) {
    if (u === 7) return ['ink', 0];
    if (u === -5) return ['iron', 0];
    return ['iron', (v === -1) === (sy < 0.1) ? 3 : 1];
  }
  if (u >= -4 && u <= 0 && v >= -3 && v <= 2) {
    if ((u === -4 || u === 0) && (v === -3 || v === 2)) return ['ink', 0];
    return ['red', (v === -3 && sy < -0.2) || (v === 2 && sy > 0.2) ? 2 : 1];
  }
  return null;
}

/** A gun knocked off her carriage: the carriage thrown over on its back, its trucks in the air, the barrel askew beside it. */
function wreckAt(u, v) {
  const av = Math.abs(v);
  if (u > -0.6 && u < 1.2 && Math.abs(v - 0.38 - 0.1 * u) < 0.2) return ['iron', u > 1.05 ? 0 : 1];
  if (u > -0.9 && u < 0.35 && av < 0.5) {
    if (av > 0.3 && (u < -0.62 || u > 0.08)) return ['ink', 1];
    return ['red', av < 0.12 ? 0 : 1];
  }
  return null;
}

// ---------------------------------------------------------------- damage

/**
 * Where a ball smashed through her rail (starboard side down, port flipped):
 * a ragged gap, the broken plank ends bent in, and pieces of plank and
 * splinters flung across her deck. Each kind its own.
 */
function scarPixels(v) {
  const px = new Map();
  const put = (i, j, m) => { if (i >= 0 && i < SCAR.w && j >= 0 && j < SCAR.h) px.set(j * SCAR.w + i, m); };
  const rnd = (n) => hash(v, n, 91);
  const half = 1.5 + rnd(1) * 1.5;
  // The gap through the rail and the dark of her side beyond it.
  for (let j = 8; j < 12; j++) {
    const jag = (rnd(10 + j) - 0.5) * 2;
    for (let i = 0; i < SCAR.w; i++) if (Math.abs(i - 7.5) < half + jag + (j - 8) * 0.3) put(i, j, j > 9 ? ['ink', 0] : ['wood', 0]);
  }
  // The broken ends of her planking either side, bent inboard.
  for (const e of [-1, 1]) {
    const i0 = Math.round(7.5 + e * (half + 1.5));
    put(i0, 8, ['wood', 4]);
    put(i0, 7, ['wood', 3]);
    put(i0 - e, 6, ['wood', 4]);
  }
  // Planks and splinters strewn inboard.
  const n = 4 + Math.floor(rnd(2) * 4);
  for (let q = 0; q < n; q++) {
    const x = 2 + rnd(20 + q) * 12;
    const y = 1 + rnd(30 + q) * 6;
    const len = 2 + Math.floor(rnd(40 + q) * 3);
    const ang = (rnd(50 + q) - 0.5) * 2.2;
    for (let s = 0; s < len; s++) put(Math.round(x + Math.cos(ang) * s), Math.round(y + Math.sin(ang) * s), s === 0 ? ['wood', 1] : rnd(60 + q) > 0.5 ? ['wood', 5] : ['wood', 4]);
  }
  // The ball's gouge across the boards.
  for (let s = 0; s < 3; s++) put(7 + Math.round((rnd(70) - 0.5) * 2), 7 - s, ['wood', 2]);
  return px;
}

/**
 * Holes in her deck plan below the waterline (8 by 8, the middle at 4, 4):
 * `leak`, a small round hole with the sea welling in it and a dark lip of
 * broken planking; `patch`, a square of plank nailed over one; `lodged`, a
 * ball buried in her planking.
 */
function holeAt(kind, i, j) {
  const dx = i - 3.5;
  const dy = j - 3.5;
  const d = Math.hypot(dx, dy);
  if (kind === 'leak') {
    if (d < 1.3) return ['sea', 0];
    if (d < 2.2) return ['sea', 2];
    if (d < 3.1) return ['wood', 0];
    return null;
  }
  if (kind === 'patch') {
    if (Math.abs(dx) > 3 || Math.abs(dy) > 2.2) return null;
    if (Math.abs(Math.abs(dx) - 2) < 0.5 && Math.abs(Math.abs(dy) - 1) < 0.5) return ['ink', 0];
    return ['wood', Math.abs(dx) > 2.5 || Math.abs(dy) > 1.7 ? 3 : 5];
  }
  if (d < 1.3) return ['iron', dx < 0 && dy < 0 ? 3 : 1];
  if (d < 2.2) return ['wood', 1];
  return null;
}

// ---------------------------------------------------------------- colours

/** Which pixel of her ensign's picture a pixel of the flag is, `k` aft of the staff and `r` down from its head, in frame phase `ph`: it rises away to port as it streams aft. */
function ensignPixel(k, r, ph) {
  const dy = Math.round(Math.sin(k / 3 - ph) * Math.min(1, k / 4)) - Math.floor(k / 6);
  return [ENSIGN.w - 2 - k, ENSIGN.h - 10 + r + dy];
}

/**
 * Her ensign on its staff at her port quarter, streaming aft, the long
 * pennant from her main masthead and a boat's short one, in her side's
 * colours, each in a few frames of flutter; the ensign's shadow; and a little
 * flag to mark her when the glass is far out. The hoist is at the right of
 * each picture, so they stream toward her stern.
 */
function bakeColours() {
  const rowH = 14;
  const w = ENSIGN.w * ENSIGN.frames + PENNANT.w * PENNANT.frames + BOAT_PENNANT.w * BOAT_PENNANT.frames + MARK.w + AUTO.w;
  const atlas = canvas(w, (TEAMS.length + 1) * rowH);
  const ctx = atlas.getContext('2d');
  const pennantX = ENSIGN.w * ENSIGN.frames;
  const boatX = pennantX + PENNANT.w * PENNANT.frames;
  const markX = boatX + BOAT_PENNANT.w * BOAT_PENNANT.frames;
  const shadowY = TEAMS.length * rowH;
  for (let f = 0; f < ENSIGN.frames; f++) {
    const ph = (f / ENSIGN.frames) * TAU;
    // Each frame of the ensign as a map of its pixels, for the flag and its shadow alike.
    const px = new Map();
    for (let k = 0; k < 16; k++) for (let r = 0; r < 9; r++) {
      const [i, j] = ensignPixel(k, r, ph);
      px.set(j * ENSIGN.w + i, [k, r]);
    }
    TEAMS.forEach((team, ti) => {
      const T = TEAM_RAMP[team];
      paint(ctx, f * ENSIGN.w, ti * rowH, ENSIGN.w, ENSIGN.h, (i, j) => {
        const q = px.get(j * ENSIGN.w + i);
        if (!q) return i >= ENSIGN.w - 2 && j >= ENSIGN.h - 2 ? ['wood', 1] : null; // the staff, seen from above
        const [k, r] = q;
        if (k < 7 && r < 5) return k === 3 || r === 2 ? ['red', 2] : ['white', 5]; // the canton, crossed
        return [T, (k + r + f) % 5 ? 1 : 0];
      });
    });
    paint(ctx, f * ENSIGN.w, shadowY, ENSIGN.w, ENSIGN.h, (i, j) => (px.has(j * ENSIGN.w + i) ? ['sea', 2] : null));
  }
  TEAMS.forEach((team, ti) => {
    const T = TEAM_RAMP[team];
    const y = ti * rowH;
    for (let f = 0; f < PENNANT.frames; f++) {
      const ph = (f / PENNANT.frames) * TAU;
      paint(ctx, pennantX + f * PENNANT.w, y, PENNANT.w, PENNANT.h, (c, j) => {
        const k = PENNANT.w - 1 - c; // from the hoist
        const wide = k < 10 ? 3 : k < 22 ? 2 : 1;
        const dy = Math.round(Math.sin(k / 4.5 - ph) * 1.5 * Math.min(1, k / 5));
        const v = j - (PENNANT.mid - 1 + dy);
        if (v < 0 || v >= wide) return null;
        return [T, v === 0 ? 3 : (k + f * 2) % 9 < 5 ? 1 : 2];
      });
    }
    for (let f = 0; f < BOAT_PENNANT.frames; f++) {
      const ph = (f / BOAT_PENNANT.frames) * TAU;
      paint(ctx, boatX + f * BOAT_PENNANT.w, y, BOAT_PENNANT.w, BOAT_PENNANT.h, (c, j) => {
        const i = BOAT_PENNANT.w - 1 - c;
        if (i === 0) return j === 1 ? ['gold', 2] : null;
        const wv = Math.round(Math.sin(ph - i * 0.6) * 0.8 * (i / BOAT_PENNANT.w));
        const v = j - 1 - wv;
        if (v !== 0 && !(i < 4 && Math.abs(v) === 1 && j < 2)) return null;
        return [T, Math.cos(ph - i * 0.6) > 0.3 ? 3 : 2];
      });
    }
    // The far-off mark: a flag on a staff.
    paint(ctx, markX, y, MARK.w, MARK.h, (i, j) => {
      if (i === 0) return ['ink', 0];
      if (j > 4) return null;
      if (i < 4 && j < 2) return ['white', 5];
      return [T, 2];
    });
  });
  // Beside it, for a ship left to her captain's discretion, a ship's wheel.
  const autoX = markX + MARK.w;
  // Left to her captain's discretion: a ship's wheel, spokes and handles, a brass boss.
  const WHEEL = ['...h...', '.wwwwW.', '.wsssW.', 'hwsGsWh', '.wsssW.', '.WWWWW.', '...h...', '.......'];
  const key = { w: ['wood', 5], W: ['wood', 3], s: ['wood', 2], h: ['wood', 5], G: ['gold', 3] };
  paint(ctx, autoX, 0, AUTO.w, AUTO.h, (i, j) => key[WHEEL[j][i]] ?? null);
  const row = Object.fromEntries(TEAMS.map((t, i) => [t, i * rowH]));
  return { atlas, row, shadowY, pennantX, boatX, markX, autoX };
}

// ---------------------------------------------------------------- smoke

/**
 * Puffs of powder smoke, round and lumpy, lit from the sun in the upper
 * left, in eleven sizes and two shapes; each thinner in four stages, pixels
 * dropping out (never half-clear) as it disperses; in grey-white powder
 * smoke and in the black smoke of a fire.
 */
function bakePuffs() {
  const atlas = canvas(PUFF_CELL * PUFF_SIZES.length * 2, PUFF_CELL * PUFF_STAGES * 2);
  const ctx = atlas.getContext('2d');
  // Grey-white powder smoke, then the black smoke of a ship afire, light to dark.
  const tones = [
    [['white', 5], ['white', 4], ['white', 3], ['white', 2], ['white', 1], ['white', 0]],
    [['white', 2], ['white', 1], ['white', 0], ['dusk', 1], ['dusk', 0], ['ink', 1]],
  ];
  tones.forEach((ramp, ri) => {
    PUFF_SIZES.forEach((size, si) => {
      for (let v = 0; v < 2; v++) {
        for (let st = 0; st < PUFF_STAGES; st++) {
          const r = size / 2;
          paint(ctx, (si * 2 + v) * PUFF_CELL, (ri * PUFF_STAGES + st) * PUFF_CELL, size, size, (i, j) => {
            const dx = i + 0.5 - r;
            const dy = j + 0.5 - r;
            const d = Math.hypot(dx, dy);
            const a = Math.atan2(dy, dx);
            const rr = r * (0.82 + 0.12 * Math.sin(a * 3 + v * 2.1) + 0.06 * Math.sin(a * 5 + v));
            if (d >= rr) return null;
            if (hash(i, j, size * 7 + v) < st * 0.23) return null;
            const lit = (-dx - dy) / (r * 1.4);
            let k = lit > 0.3 ? 0 : lit > -0.05 ? 1 : lit > -0.4 ? 2 : 3;
            if (d > rr - 1) k++;
            return ramp[Math.min(ramp.length - 1, k + (st > 1 ? 1 : 0))];
          });
        }
      }
    });
  });
  return atlas;
}

// ---------------------------------------------------------------- the bake

/**
 * Paint every picture (once; `ramps`, the palette to paint with). Rows of
 * the ship atlas: each side's deck lit for each bin; of the rig atlas, each
 * side's canvas lit for each bin.
 */
export function bake(ramps = RAMPS) {
  if (ART.ready) return ART;
  const t0 = performance.now();
  R = ramps;
  const S = SHIP_CELL;
  const lanternAt = [Math.round(S.ox + LANTERN_X * U), S.oy];
  // Her deck, for each side's colours and each bin, her lantern over the taffrail.
  const decks = canvas(S.w * BINS, S.h * TEAMS.length);
  const dctx = decks.getContext('2d');
  TEAMS.forEach((team, row) => {
    for (let b = 0; b < BINS; b++) {
      const [sx, sy] = sunFor(b);
      paint(dctx, b * S.w, row * S.h, S.w, S.h, (i, j) => {
        const [lx, ly] = local(S, i, j);
        return deckAt(i, j, lx, ly, sx, sy, TEAM_RAMP[team]);
      });
      lantern(dctx, b * S.w + lanternAt[0], row * S.h + lanternAt[1]);
    }
  });
  // Her rig, for each side's canvas and each bin, with its braces.
  const C = RIG_CELL;
  const rigs = canvas(C.w * BINS, C.h * TEAMS.length);
  const rctx = rigs.getContext('2d');
  TEAMS.forEach((team, ti) => {
    for (let b = 0; b < BINS; b++) {
      const [sx, sy] = sunFor(b);
      paint(rctx, b * C.w, ti * C.h, C.w, C.h, (i, j) => {
        const [lx, ly] = local(C, i, j);
        return rigOf(lx, ly, sx, sy, SAIL_RAMP[team]);
      });
      braces(rctx, b * C.w, ti * C.h);
    }
  });
  // Shadows: of her hull, and of her rig; the water over her deck in its
  // looks; the masts gone by the board for each side's canvas, to either side.
  const extras = canvas(S.w * (2 + FLOODS), S.h * (1 + MASTS.length * 2 * TEAMS.length));
  const ectx = extras.getContext('2d');
  paint(ectx, 0, 0, S.w, S.h, (i, j) => {
    const [lx, ly] = local(S, i, j);
    return deckAt(i, j, lx, ly, 1, 0, 'blue') ? ['sea', 2] : null;
  });
  paint(ectx, S.w, 0, C.w, C.h, (i, j) => {
    const [lx, ly] = local(C, i, j);
    return rigOf(lx, ly, 1, 0, 'canvas') ? ['sea', 2] : null;
  });
  for (let k = 1; k <= FLOODS; k++) {
    const lim = floodLimit(k);
    const awash = k === FLOODS;
    paint(ectx, (1 + k) * S.w, 0, S.w, S.h, (i, j) => {
      const [lx, ly] = local(S, i, j);
      const m = deckAt(i, j, lx, ly, 1, 0, 'blue');
      if (awash && m && m[0] !== 'sea') {
        const wet = deckAt(i, j, lx, ly, 1, 0, 'blue', true);
        if (wet[0] === 'sea') return wet; // the water standing in her hatch and grating
      }
      if (!m?.[2]) return null;
      const d = lim - floodsAt(lx, ly);
      if (d < -0.06) return null;
      if (d < 0) return ['wood', m[1] - 1]; // her boards dark with the wet beyond its edge
      if (hash(i, j, 77) < 0.015) return ['sea', 5];
      return ['sea', d > 0.16 ? 2 : 3];
    });
  }
  TEAMS.forEach((team, ti) => {
    MASTS.forEach((mast, mi) => {
      const m = { ...mast, id: mi };
      [-1, 1].forEach((side, si) => {
        const row = 1 + (ti * MASTS.length + mi) * 2 + si;
        paint(ectx, 0, row * S.h, S.w, S.h, (i, j) => {
          const [lx, ly] = local(S, i, j);
          return fallenAt(lx - m.x, ly, m, side, SAIL_RAMP[team]);
        });
      });
    });
  });
  // Small things: guns lit for each bin, a wrecked gun, a stump, a wrecked
  // pump, the holes, and the scars of shot through her rail (port flipped).
  const G = GUN_CELL;
  const bits = canvas(Math.max(G.w * BINS, SCAR.w * SCAR.kinds), G.h * 2 + 10 + HOLE.h + SCAR.h * 2);
  const bctx = bits.getContext('2d');
  for (let b = 0; b < BINS; b++) {
    const [sx, sy] = sunFor(b);
    paint(bctx, b * G.w, 0, G.w, G.h, (i, j) => gunAt(i - G.ox, j - G.oy, sx, sy));
  }
  paint(bctx, 0, G.h, G.w, G.h, (i, j) => wreckAt(...local(G, i, j)));
  const smallY = G.h * 2;
  paint(bctx, 0, smallY, 9, 9, stumpAt);
  paint(bctx, 10, smallY, 10, 10, wreckedPumpAt);
  const holeY = smallY + 10;
  ['leak', 'patch', 'lodged'].forEach((kind, k) => paint(bctx, k * HOLE.w, holeY, HOLE.w, HOLE.h, (i, j) => holeAt(kind, i, j)));
  const scarY = holeY + HOLE.h;
  for (let v = 0; v < SCAR.kinds; v++) {
    const px = scarPixels(v);
    paint(bctx, v * SCAR.w, scarY, SCAR.w, SCAR.h, (i, j) => px.get(j * SCAR.w + i) ?? null);
    paint(bctx, v * SCAR.w, scarY + SCAR.h, SCAR.w, SCAR.h, (i, j) => px.get((SCAR.h - 1 - j) * SCAR.w + i) ?? null);
  }
  Object.assign(ART, {
    decks,
    deckRow: Object.fromEntries(TEAMS.map((t, i) => [t, i * S.h])),
    rigs,
    rigRow: Object.fromEntries(TEAMS.map((t, i) => [t, i * C.h])),
    extras,
    hullShadow: [0, 0],
    rigShadow: [S.w, 0],
    floodX: (k) => (1 + k) * S.w,
    fallen: (team, mast, side) => [0, (1 + (TEAMS.indexOf(team) * MASTS.length + mast) * 2 + (side > 0 ? 1 : 0)) * S.h],
    bits,
    gunY: 0,
    wreckY: G.h,
    stump: [0, smallY],
    wreckedPump: [10, smallY],
    hole: { leak: [0, holeY], patch: [HOLE.w, holeY], lodged: [HOLE.w * 2, holeY] },
    scarY,
    bare: bareMask(),
    colours: bakeColours(),
    puffs: bakePuffs(),
  });
  R = RAMPS;
  ART.ready = true;
  ART.ms = performance.now() - t0;
  return ART;
}
