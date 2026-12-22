// Every picture of a ship and what she carries, painted once, at first need,
// and kept, each kind in one atlas: her deck lit for each of the 16
// headings to the sun, in either side's colours; her rig over it, mast by
// mast, in her own canvas, solid, with its braces; the shadows of hull and
// rig; the water rising over her deck in four looks; her guns, lit for each heading; a stump and a mast gone by the
// board; a wrecked pump; shot holes, leaks, patches and the splintered gaps a
// ball smashes through her rail; her colours in a few frames of flutter; and
// puffs of powder smoke. A frame only stamps these. The crew have their own
// atlas (crewArt.js).
//
// Each form of ship has her own pictures (`lookOf`, by her plan's key), drawn
// to her deck plan: the frigate long and lean, a quarterdeck and a forecastle
// a step up from her waist with ladders at each break, an open hatch with a
// stair down into her hold and a grating over it forward, a lantern over her
// taffrail; a flush-decked brig or sloop with none of the steps; a sloop's
// one mast rigged fore and aft, her boom swung out over her side and a jib
// forward. The frigate's are baked with the rest when the game loads; any
// other's when she's first drawn. What every ship shares (her guns, holes,
// colours and smoke) is in `ART`.
//
// Everything is painted at ART_UNIT pixels of art to a unit, from the ramps of
// palette.js by name and tone, never fixed colours, so a night's palette can
// be baked the same way. The shapes follow the deck plan's (shipboard.js and
// config.js): her hull, masts, guns, pumps, ladders and wheel stand where the
// rules say.
//
// A form's pictures are painted with `P`, her plan (deckPlan.js), as the
// palette's ramps are with `R`.

import { RAMPS, DAY, word, onRelight } from './palette.js';
import { ART_UNIT as U, BINS, SUN_UP, SUN_FLAT, hash } from './pixels.js';
import { FRIGATE_PLAN } from './deckPlan.js';

const TAU = Math.PI * 2;
let R = RAMPS; // the ramps being painted with

/** The frigate's deck plan's picture: the box round her (bowsprit to lantern, the yards and a fallen spar either side), her middle at (ox, oy). */
const SHIP_CELL = Object.freeze({ w: 232, h: 112, ox: 116, oy: 56 });
/** The frigate's rig's picture: the three masts with their yards, sails and braces. */
const RIG_CELL = Object.freeze({ w: 132, h: 84, ox: 75, oy: 42 });
/**
 * How many forms' pictures are kept at once: past that, any not drawn for
 * `LOOKS_IDLE` milliseconds are let go. A battle may have more forms than
 * that about (every hull at every length), and one still being drawn is never
 * let go, or a big mixed fleet would have its pictures painted afresh every
 * frame.
 */
const LOOKS_KEPT = 8;
const LOOKS_IDLE = 5000;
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
/**
 * What shot does to her side, painted in three sizes to suit the ship: a
 * frigate or near it, a middling hull (a sloop, a galley, a trawler) and a
 * boat, where a frigate's scar would cover half her deck. For each, `from`,
 * the least beam it's for; `scar`, the picture of a gap smashed through her
 * rail (`rail` rows of it the gap itself, `half` its least half-width, `bits`
 * the fewest pieces of plank strewn from it, up to `long` pixels long); and
 * `hole`, how many pixels across a leak, a patch or a buried ball is.
 */
export const DAMAGE = Object.freeze([
  { from: 8, scar: { w: 16, h: 12, rail: 4, half: 1.5, bits: 4, long: 4 }, hole: 8 },
  { from: 5, scar: { w: 12, h: 9, rail: 3, half: 1.1, bits: 3, long: 3 }, hole: 6 },
  { from: 0, scar: { w: 8, h: 6, rail: 2, half: 0.7, bits: 1, long: 2 }, hole: 4 },
]);
/** How many different scars there are of each size. */
export const SCARS = 6;
/** Which of the sizes of damage (`DAMAGE`) suits a ship's plan. */
export const damageSize = (P) => DAMAGE.findIndex((d) => P.beam >= d.from);
/** Her ensign, streaming aft and to port from its staff, whose foot is the picture's bottom right pixel; the staff stands at `at` (units) on her port quarter, clear of the lantern. */
export const ENSIGN = Object.freeze({ w: 18, h: 13, frames: 4, at: Object.freeze([0.4, -1.4]) }); // `at` forward of her stern, and to port
/** Her pennant, streaming aft from the main masthead, its hoist at the right, its middle row at `mid`. */
export const PENNANT = Object.freeze({ w: 30, h: 7, frames: 4, mid: 3 });
/**
 * An admiral's own colours, flown beside hers by the ship he sails in: his
 * broad pennant from the main masthead, twice as long as hers, and his flag
 * on a staff at her starboard quarter, the ensign's fellow.
 */
export const BROAD_PENNANT = Object.freeze({ w: 60, h: 13, frames: 4, mid: 6 });
export const BOAT_PENNANT = Object.freeze({ w: 12, h: 3, frames: 4 });
export const MARK = Object.freeze({ w: 8, h: 8 });
/** A ship left to her captain: a ship's wheel beside her far-off mark. */
export const AUTO = Object.freeze({ w: 7, h: 8 });
export const PUFF_SIZES = Object.freeze([3, 5, 7, 9, 11, 13, 15, 19, 23, 27, 31]);
export const PUFF_STAGES = 4;
export const PUFF_CELL = 32;

/** Each side's colours: her ensign and pennant, and the canvas of her sails. */
export const TEAM_RAMP = Object.freeze({ player: 'blue', enemy: 'red' });
export const SAIL_RAMP = Object.freeze({ player: 'canvas', enemy: 'dusk' });
const TEAMS = Object.keys(TEAM_RAMP);
/** The ramp of her sails for a side: her own (`P.canvas`, a fisherman's tanned) whoever sails her, else her side's. */
const sailOf = (P, team) => P.canvas ?? SAIL_RAMP[team];

/** How far her sails belly forward of the yard at their middle, in units. */
const BELLY = 2.6 * 0.9;
/** A sail rigged fore and aft, running: its boom swung out over her port side this many times its mast's `yard`, the sail bellied forward of it by `belly` of a square sail's; the jib forward of her mast spreads `jib` units to starboard. */
const FORE_AFT = Object.freeze({ spread: 1.6, belly: 0.7, jib: 1.5 });

/** Whether a point of her deck is on the quarterdeck or forecastle, a step above her waist. */
const raisedAt = (P, lx) => P.levelOf(lx) !== 0;

/** What was baked, once it has been (`bake`): the pictures every ship shares. */
export const ART = { ready: false };
/** Each form's pictures, by her plan's key, the last drawn last (`lookOf`). */
const LOOKS = new Map();

/** Let go of a form's pictures: its canvases are emptied at once, so a phone needn't wait for them to be collected. */
function drop(look) {
  for (const key of ['decks', 'rigs', 'extras']) look[key].width = look[key].height = 0;
}

// A change of light: what was baked in the old one is painted afresh at its next use. The old sheets are let
// go whole (they're painted only at the start of a battle, so there are never more than two lots).
onRelight(() => {
  for (const key of ['bits', 'colours', 'puffs']) {
    if (ART[key]) ART[key].width = ART[key].height = 0;
    delete ART[key];
  }
  for (const look of LOOKS.values()) drop(look);
  LOOKS.clear();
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
export function floodsAt(P, lx, ly) {
  const hw = Math.max(0.5, P.halfWidth(lx));
  const raised = raisedAt(P, lx) ? 0.12 : 0;
  const ox = P.length / FRIGATE_PLAN.length; // the frigate's waist is low about a unit forward of her middle
  return 0.5 * Math.abs(lx - ox) / (17 * ox) + 0.25 * Math.abs(ly) / hw + raised + 0.28 * swell(lx, ly, 9) - 0.05;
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

/**
 * What her deck shows at pixel (i, j) of her picture, (lx, ly) of her own
 * frame, lit by a sun toward (sx, sy): [ramp, tone, bare] (bare: open
 * planking, where blood may soak in and the water spreads), or null for the
 * sea. `awash`: her hold all but full, water stands
 * in her hatch and under her grating. Her masts stand up through it; her sails
 * are her rig; the wheel, her guns and the shot by them stand on it upright
 * (shipArt.js). `P`: her plan.
 */
function deckAt(P, i, j, lx, ly, sx, sy, awash = false) {
  const hw = P.halfWidth(lx);
  const LINES = P.lines;
  const DECK = P.deck;
  if (lx < LINES.stern || lx > LINES.stem) {
    // The bowsprit run out over her stem, her gilded figurehead under it: none on an open boat.
    if (P.open) return null;
    if (lx > LINES.stem - 0.3 && lx < LINES.stem + 3.6 && Math.abs(ly) < 0.22) return ['wood', ly * sy > 0 ? 5 : 3];
    if (lx > LINES.stem - 0.2 && lx < LINES.stem + 0.9 && Math.abs(ly) < 0.4) return ['gold', ly * sy > 0 ? 3 : 1];
    return null;
  }
  if (P.nets) {
    const g = gearAt(P, i, j, lx, ly, sx, sy, hw);
    if (g) return g;
  }
  let d = hw - Math.abs(ly);
  if (d < 0) return null;
  // Her side, lit where it faces the sun: across her stern, or down either side.
  let lean;
  if (lx - LINES.stern < d) {
    d = lx - LINES.stern;
    lean = -sx;
  } else {
    const slope = (P.halfWidth(lx + 0.1) - P.halfWidth(lx - 0.1)) / 0.2;
    lean = (-slope * sx + Math.sign(ly) * sy) / Math.hypot(slope, 1);
  }
  if (d < 0.2) return ['wood', lean > 0.3 ? 4 : lean < -0.3 ? 0 : 1]; // the cap of her rail: bare wood, her side told by her flags and her men
  if (d < 0.55) {
    // A gunport through her bulwark where each gun runs out, a bow gun's through her bow.
    if (lx - LINES.stern > 0.5) for (const gx of P.guns) if (Math.abs(lx - gx) < 0.32) return ['wood', 0];
    for (const g of P.bowGuns) if (lx > g.x && Math.abs(ly - g.y) < 0.32) return ['wood', 0];
    return ['wood', lean > 0.3 ? 2 : 3]; // the inside of her bulwark, in shade on the sun's side
  }
  const raised = raisedAt(P, lx);
  // Ladders at the breaks: treads stepping down toward the waist, stringers either side.
  for (const L of P.ladders) {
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
  const hx = H ? lx - (H.x - H.l / 2) : -1;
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
  const gx = G ? lx - (G.x - G.l / 2) : -1;
  if (gx > 0 && gx < G.l && Math.abs(ly) < G.w / 2) {
    const e = Math.min(gx, G.l - gx, G.w / 2 - Math.abs(ly));
    if (e < 0.22) return ['wood', ly * sy > 0 && e === G.w / 2 - Math.abs(ly) ? 4 : 1];
    const row = Math.floor((ly + G.w / 2) * U);
    if (row === 2 || row === 4 || row === 6 || row === 8) return ['wood', 2];
    const bar = Math.floor(gx * U) % 3;
    if (bar === 2) return awash ? ['sea', 2] : ['ink', 0];
    return ['wood', bar === 0 ? 4 : 2];
  }
  for (const m of P.masts) {
    const dx = lx - m.x;
    if (dx * dx + ly * ly < 0.42) {
      const lit = (dx * sx + ly * sy) / 0.65;
      return ['wood', lit > 0.3 ? 5 : lit < -0.3 ? 2 : 3];
    }
  }
  // The wheel stands upright among the men (shipArt.js); on her deck only the dark foot of its stand, and the binnacle forward of it.
  if (P.wheel && Math.abs(lx - P.helm.x) < 0.2 && Math.abs(ly) < 0.3) return ['wood', 0];
  if (P.wheel && Math.abs(lx - P.helm.x - 0.9) < 0.3 && Math.abs(ly) < 0.3) return ['gold', 1];
  // An open boat's thwarts, a plank across her at each pair of benches, her rowers sitting on them.
  if (P.open) {
    for (const b of P.benches) if (b.y > 0 && Math.abs(lx - (b.x - 0.35)) < 0.3) return ['wood', Math.abs(lx - (b.x - 0.35)) > 0.18 ? 2 : 5];
  }
  for (const [px, py, turn] of P.pumps) {
    const q = pumpAt(lx - px, ly - py, turn, sx, sy);
    if (q) return q;
  }
  // Planking, the raised decks' paler: a seam between each plank, their butts staggered, a darker board here and there.
  const row = Math.floor(j / 3);
  if (j % 3 === 2 || (i + row * 7) % 23 === 0) return ['wood', raised ? 3 : 2, true];
  return ['wood', (raised ? 5 : 4) - (hash(row, Math.floor((i + row * 7) / 23)) < 0.25 ? 1 : 0), true];
}

/**
 * Where a fisherman's gear lies about her (`P.nets`), in units of her own frame: her beam trawl lashed along her
 * starboard rail between `from` and `to`, an iron trawl head at either end standing out over the side, and its net
 * hung from it over her side in loops (`drape`, out beyond the rail, a loop every `loop` units) with its floats
 * along the hem every `cork`; the cod end heaped on her port quarter (`heap`: middle and half-lengths); baskets of
 * the catch in her waist (`baskets`, each `r` across); and lobster pots stacked on her port bow (`pots`: the forward
 * inboard corner of the stack, `cols` fore and aft by `rows` across, each `w` long and `h` wide, `gap` between),
 * with a marker buoy (`buoy`) beside them; and on her starboard side, inboard of the beam, the trawl's warp coiled
 * down (`coil`) by the capstan that hauls it (`capstan`, each middle and radius), and boxes of the catch (`boxes`, each
 * middle, `box` its length and breadth).
 */
const GEAR = Object.freeze({
  from: -0.14, to: 0.28, beam: 0.3, inboard: 0.75, head: 0.5, drape: 0.8, loop: 1.6, cork: 0.8,
  heap: Object.freeze({ x: -0.18, y: -0.6, rx: 1.3, ry: 0.9 }),
  baskets: Object.freeze([[-0.035, -0.62], [0.025, -0.68], [-0.005, -0.4]]), r: 0.65,
  pots: Object.freeze({ x: 0.39, y: -0.05, cols: 2, rows: 2, w: 1.65, h: 1.2, gap: 0.15 }),
  buoy: Object.freeze({ x: 0.17, y: -0.6, r: 0.42 }),
  coil: Object.freeze({ x: 0.131, y: 0.49, r: 0.7 }),
  capstan: Object.freeze({ x: 0.215, y: 0.47, r: 0.65 }),
  boxes: Object.freeze([[-0.132, 0.47], [-0.07, 0.47]]), box: Object.freeze([1.05, 0.95]),
});

/**
 * Her fisherman's gear at (lx, ly) (`GEAR`, along her length as shares of it, across as shares of her half-beam),
 * or null: tanned net in a mesh of single pixels, the sea or her deck showing through, lit where it faces the sun.
 */
function gearAt(P, i, j, lx, ly, sx, sy, hw) {
  const L = P.lines;
  const len = L.stem - L.stern;
  const mid = (L.stem + L.stern) / 2;
  const x0 = mid + GEAR.from * len;
  const x1 = mid + GEAR.to * len;
  const mesh = (i + j) % 3 === 0 || (i - j + 3000) % 3 === 0;
  // The trawl heads, iron frames at the ends of the beam, standing out across her rail.
  const inner = hw - GEAR.inboard - GEAR.beam;
  for (const hx of [x0 - GEAR.head / 2, x1 + GEAR.head / 2]) {
    if (Math.abs(lx - hx) < GEAR.head / 2 && ly > inner - 0.35 && ly < hw + 0.6) {
      const edge = Math.abs(lx - hx) > GEAR.head / 2 - 0.2 || ly < inner - 0.15 || ly > hw + 0.4;
      if (!edge) return ['iron', 0];
      return ['iron', (lx - hx) * sx + 0.3 * sy > 0 ? 3 : 1];
    }
  }
  if (lx > x0 && lx < x1) {
    // The beam itself, a long round spar inboard of her rail, lit along its sunward side.
    if (ly > inner && ly < inner + GEAR.beam) {
      const u = (ly - inner) / GEAR.beam - 0.5;
      return ['wood', u * sy > 0.15 ? 5 : u * sy < -0.15 ? 1 : 3];
    }
    // Its net, hung from the beam over her rail in loops, the floats along its hem.
    const t = (lx - x0) / GEAR.loop;
    const out = hw + GEAR.drape * (0.3 + 0.7 * Math.abs(Math.sin(Math.PI * t)));
    if (ly >= inner + GEAR.beam && ly < out) {
      if (out - ly < 0.22) return (lx - x0) % GEAR.cork < 0.3 ? ['wood', 6] : ['tan', 1];
      return mesh ? ['tan', ly > hw ? 2 : sy > 0 ? 4 : 3] : null; // the sea, her rail and her deck through the mesh
    }
  }
  // The cod end, heaped on her port quarter, in folds, a float caught here and there among them.
  const H = GEAR.heap;
  const hxm = mid + H.x * len;
  const hym = H.y * L.beam;
  const ex = (lx - hxm) / H.rx;
  const ey = (ly - hym) / H.ry;
  const a = Math.atan2(ey, ex);
  const rim = 1 + 0.16 * Math.sin(3 * a + 0.7) + 0.1 * Math.sin(5 * a + 2); // thrown down anyhow, not coiled
  const r = (ex * ex + ey * ey) / (rim * rim);
  if (r < 1) {
    if (hash(i, j, 91) < 0.06) return ['wood', 6];
    // Its folds lit on their sunward sides, the heap's as a whole too, dark in the creases.
    const fold = Math.sin(lx * 4.2 + ly * 2.6 + 1.5 * Math.sin(ly * 3));
    const lit = (ex * sx + ey * sy) * 0.8 * Math.sqrt(1 - r) + 0.45 * fold;
    if (r > 0.82) return ['tan', mesh ? 1 : 0];
    if (!mesh) return ['tan', fold < -0.6 ? 0 : 1];
    return ['tan', lit > 0.3 ? 4 : lit > -0.15 ? 3 : 2];
  }
  // Lobster pots, stacked: rounded creels on wooden bases, their hoops pale across them, the net between, and the eye
  // they're baited through.
  const K = GEAR.pots;
  const px = mid + K.x * len - lx; // aft of the stack's forward end
  const py = K.y * L.beam - ly; // out to port of its inboard side
  if (px >= 0 && py >= 0) {
    const col = Math.floor(px / (K.w + K.gap));
    const row = Math.floor(py / (K.h + K.gap));
    const u = px - col * (K.w + K.gap);
    const v = py - row * (K.h + K.gap);
    if (col < K.cols && row < K.rows && u < K.w && v < K.h) {
      const pi = Math.floor(u * U);
      const pj = Math.floor(v * U);
      const ni = Math.floor(K.w * U) - 1;
      const nj = Math.floor(K.h * U) - 1;
      const endI = pi === 0 || pi >= ni;
      const endJ = pj === 0 || pj >= nj;
      if (endI && endJ) return null; // its corners rounded off
      if (endJ) return ['wood', (pj === 0 ? -sy : sy) > 0.3 ? 3 : 1]; // the base boards, either side
      if (endI) return ['wood', 2]; // its ends, boarded
      if (pi === ni / 2 && (pj === Math.floor(nj / 2) || pj === Math.ceil(nj / 2))) return ['ink', 0];
      if (pi % 2) return ['wood', (pj < nj / 2) === (sy < 0) ? 6 : 4];
      return ['tan', pj === 1 || pj === nj - 1 ? 1 : 3];
    }
  }
  // Their buoy, red with a white band, to mark the string when it's shot.
  const bq = Math.hypot(lx - (mid + GEAR.buoy.x * len), ly - GEAR.buoy.y * L.beam);
  if (bq < GEAR.buoy.r) {
    const band = Math.abs(lx - (mid + GEAR.buoy.x * len)) < 0.12;
    const lit = ((lx - (mid + GEAR.buoy.x * len)) * sx + (ly - GEAR.buoy.y * L.beam) * sy) / GEAR.buoy.r;
    return band ? ['white', lit > 0 ? 5 : 3] : ['red', lit > 0.3 ? 3 : lit < -0.3 ? 1 : 2];
  }
  // The warp, coiled down flat: rings of hemp, lit on the sunward side, the dark of the deck at its heart.
  const W = GEAR.coil;
  const wx = lx - (mid + W.x * len);
  const wy = ly - W.y * L.beam;
  const wr = Math.hypot(wx, wy);
  if (wr < W.r) {
    if (wr < 0.15) return ['wood', 1];
    const ring = Math.floor(wr * U) % 2;
    const lit = (wx * sx + wy * sy) / wr;
    return ['canvas', ring ? (lit > 0.3 ? 2 : 1) : 0];
  }
  // The capstan: its drum, an iron cap, and four bars across it to heave round on.
  const Q = GEAR.capstan;
  const qx = lx - (mid + Q.x * len);
  const qy = ly - Q.y * L.beam;
  const qr = Math.hypot(qx, qy);
  if (qr < Q.r) {
    if (qr < 0.17) return ['iron', qx * sx + qy * sy > 0 ? 4 : 2];
    if (qr < 0.4) return qr > 0.28 ? ['wood', 0] : ['wood', qx * sx + qy * sy > 0 ? 3 : 1];
    if (Math.min(Math.abs(qx - qy), Math.abs(qx + qy)) < 0.13) return ['wood', (qx + qy) * sx > 0 ? 5 : 1];
  }
  // Boxes of the catch: a box of boards, the fish silver in it.
  const [bw, bh] = GEAR.box;
  for (const [bx, by] of GEAR.boxes) {
    const dx = lx - (mid + bx * len);
    const dy = ly - by * L.beam;
    if (Math.abs(dx) > bw / 2 || Math.abs(dy) > bh / 2) continue;
    if (Math.abs(dx) > bw / 2 - 0.18 || Math.abs(dy) > bh / 2 - 0.18) return ['wood', dx * sx + dy * sy > 0 ? 5 : 0];
    return ['white', hash(i, j, 95) < 0.3 ? 5 : (i + j) % 2 ? 3 : 2];
  }
  // Baskets of the catch: a wicker rim, the fish silver within, catching the light.
  for (const [bx, by] of GEAR.baskets) {
    const dx = lx - (mid + bx * len);
    const dy = ly - by * L.beam;
    const q = Math.hypot(dx, dy);
    if (q > GEAR.r) continue;
    if (q > GEAR.r - 0.2) return ['wood', (dx * sx + dy * sy) > 0 ? 2 : 1];
    return ['white', hash(i, j, 93) < 0.3 ? 5 : (i + j) % 2 ? 3 : 2];
  }
  return null;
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
/** Where her lantern hangs, in units of her own frame (`plan`'s): on her centreline, over the taffrail. */
export const lanternX = (plan) => plan.lines.stern - 0.9;

/** Whether her plan is bare planking at each pixel of her picture (the same in any light). */
function bareMask(P, S) {
  const { w, h } = S;
  const mask = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const [lx, ly] = local(S, i, j);
      const m = deckAt(P, i, j, lx, ly, 1, 0);
      if (m?.[2]) mask[j * w + i] = 1;
    }
  }
  return mask;
}

/** Where in her grating (or her hatch) the prisoners' white flags are put up through it, as shares of its length and breadth from its middle. */
const FLAG_GAPS = [[-0.1, 0.16], [0.14, -0.3], [0.36, 0.12]];

/**
 * Where prisoners in her hold hold up their white flags, in units of her own frame: each at the middle of a dark
 * pixel between the bars of her grating, so its stick comes up through a gap and never through the wood; by the
 * open hatch on a ship with no grating, and amidships in an open boat.
 */
function gapsIn(P, S) {
  const o = P.deck.grating ?? P.deck.hatch;
  if (!o) return FLAG_GAPS.map(([u, v]) => [u * 3, v]);
  const gaps = [];
  for (let j = 0; j < S.h; j++) {
    for (let i = 0; i < S.w; i++) {
      const [lx, ly] = local(S, i, j);
      if (Math.abs(lx - o.x) < o.l / 2 && Math.abs(ly) < o.w / 2 && deckAt(P, i, j, lx, ly, 1, 0)?.[0] === 'ink') gaps.push([lx, ly]);
    }
  }
  return FLAG_GAPS.map(([u, v]) => {
    const far = ([x, y]) => Math.hypot(x - o.x - u * o.l, y - v * o.w);
    return gaps.reduce((a, g) => (far(g) < far(a) ? g : a), gaps[0] ?? [o.x + u * o.l, v * o.w]);
  });
}

// ---------------------------------------------------------------- her rig

/** Whether her masts are square rigged, their yards across her; else each carries a sail fore and aft, swung out to port. */
const squareRigged = (P) => P.rig === 'square';

/** Her foremost mast: rigged fore and aft, only it sets a jib (a ketch's mizzen has none). */
const foremost = (P) => P.masts.reduce((a, m) => (m.x > a.x ? m : a), P.masts[0]);

/** How far a fore-and-aft sail's boom reaches out over her port side, in units. */
const spreadOf = (m) => m.yard * FORE_AFT.spread;

/**
 * Her rig at (lx, ly) for mast `m`: the top, the yard straight across her,
 * and the sail from it, solid canvas bellied forward by the wind from astern,
 * lit where it faces the sun, its seams and foot a shade darker. Rigged fore
 * and aft, the boom and its sail are swung out square over her port side
 * before the wind, and a sloop's jib runs from her mast to the end of her
 * bowsprit, bellied out to starboard.
 */
function rigAt(P, lx, ly, m, sx, sy, sail) {
  const dx = lx - m.x;
  if (Math.abs(dx) < 0.8 && Math.abs(ly) < 0.7) {
    if (dx * dx + ly * ly < 0.12) return ['wood', dx * sx + ly * sy > 0.1 ? 5 : 4];
    return ['wood', Math.abs(ly) > 0.5 || Math.abs(dx) > 0.62 ? 1 : 3];
  }
  let yh = m.yard;
  let v = ly; // across the canvas, from its middle
  let belly = BELLY;
  if (!squareRigged(P)) {
    const span = spreadOf(m);
    if (ly < 0.35 && ly > -span - 0.35 && dx > -0.55 && dx < -0.25) return ['wood', ly < -span || ly > 0 ? 1 : 2];
    if (P.rig === 'fore' && ly >= 0) return m === foremost(P) ? jibAt(P, lx, ly, m, sx, sy, sail) : null;
    yh = span / 2;
    v = ly + yh;
    belly = BELLY * FORE_AFT.belly;
  } else if (Math.abs(ly) < yh + 0.35 && dx > -0.55 && dx < -0.25) return ['wood', Math.abs(ly) > yh ? 1 : 2];
  if (Math.abs(v) >= yh) return null;
  const u = v / yh;
  const front = -0.3 + belly * Math.sqrt(1 - u * u);
  if (dx < -0.3 || dx > front) return null;
  const w = -u * sy - 0.3 * sx; // below zero where the canvas faces the sun
  let t = w < -0.3 ? 3 : w < 0.3 ? 2 : 1;
  if (front - dx < 0.18) t = Math.max(0, t - 1);
  if (Math.abs((ly / 0.95) % 1) < 0.12 && t > 0) t--;
  return [sail, t];
}

/** Where mast `m`'s canvas spreads across her at full sail, in units [port, starboard], and how far forward its belly comes, for the planned end of a move (shipArt.js). */
export function sailSpan(plan, m) {
  if (squareRigged(plan)) return { from: -m.yard, to: m.yard, belly: 1 };
  return { from: -spreadOf(m), to: 0, belly: FORE_AFT.belly };
}

/** Where her jib runs, in units fore and aft: from just forward of her mast to the end of her bowsprit. */
const jibSpan = (P, m) => [m.x + 0.9, P.lines.stem + 3.3];

/** Her jib at (lx, ly), ly to starboard of her centreline: a long narrow sail, fullest a third of the way out, lit where it faces the sun. */
function jibAt(P, lx, ly, m, sx, sy, sail) {
  const [x0, x1] = jibSpan(P, m);
  const t = (lx - x0) / (x1 - x0);
  if (t <= 0 || t >= 1) return null;
  const w = FORE_AFT.jib * Math.sin(Math.PI * t ** 0.75);
  if (ly >= w) return null;
  if (ly < 0.15) return ['wood', 1]; // the stay it's hanked to
  const lit = ly / w * sy + 0.3 * sx;
  let tone = lit > 0.3 ? 1 : lit > -0.3 ? 2 : 3;
  if (w - ly < 0.18) tone = Math.max(0, tone - 1);
  return [sail, tone];
}

/** Her rig at (lx, ly): the first mast that has anything there. */
function rigOf(P, lx, ly, sx, sy, sail) {
  for (const m of P.masts) {
    const q = rigAt(P, lx, ly, m, sx, sy, sail);
    if (q) return q;
  }
  return null;
}

/**
 * Where each mast's braces run, in units: from each yardarm aft at a slant to
 * her rail; rigged fore and aft, the sheet from the end of the boom to her
 * port quarter.
 */
function bracesOf(P) {
  if (!squareRigged(P)) return P.masts.map((m) => [m.x - 0.4, -(spreadOf(m) + 0.3), m.x - 3.4, -(P.halfWidth(m.x - 3.4) - 0.1)]);
  return P.masts.flatMap((m) => [-1, 1].map((s) => [m.x - 0.4, s * (m.yard + 0.3), m.x - 3.4, s * (P.halfWidth(m.x - 3.4) - 0.1)]));
}

/** The braces in her rig's picture (cell `C`) at (x, y): a rope a pixel wide, a lighter brown than the spars. */
function braces(P, C, ctx, x, y) {
  ctx.fillStyle = ink('wood', 1);
  for (const [ax, ay, bx, by] of bracesOf(P)) {
    const [x0, y0] = [C.ox + ax * U, C.oy + ay * U];
    const [x1, y1] = [C.ox + bx * U, C.oy + by * U];
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)));
    for (let k = 0; k <= n; k++) ctx.fillRect(x + Math.round(x0 + ((x1 - x0) * k) / n), y + Math.round(y0 + ((y1 - y0) * k) / n), 1, 1);
  }
}

/**
 * Where each mast's part of her rig lies in its picture (cell `C`), in
 * pixels: `rope`, the columns of her yard and braces, and `top`, the box of
 * her masthead, always drawn whole; `sail`, the columns of the canvas forward
 * of the yard, cut down from its ends as the canvas is shot away (`rows`:
 * the rows of it left at `cloth`, a share of it whole, or null for none); `jib`, the box of
 * a sloop's jib, drawn whole while her mast stands; and `short(h)`, the rows of her yard
 * a jury mast standing `h` of her height keeps (her canvas then `rows(cloth * h)`:
 * a shorter yard, its braces gone, and no jib).
 */
function rigParts(P, C) {
  const square = squareRigged(P);
  return P.masts.map((m) => {
    const s0 = Math.ceil(C.ox + (m.x - 0.25) * U - 0.5);
    const th = Math.ceil(0.75 * U);
    const belly = square ? BELLY : BELLY * FORE_AFT.belly;
    const [j0, j1] = jibSpan(P, m);
    const reach = square ? m.yard : spreadOf(m);
    return {
      short: (h) => [Math.max(0, C.oy - Math.ceil((reach * h + 0.35) * U)), Math.min(C.h, C.oy + Math.ceil(((square ? reach * h : 0) + 0.35) * U))],
      rope: [Math.floor(C.ox + (m.x - 3.6) * U), s0],
      top: [Math.floor(C.ox + (m.x - 0.85) * U), Math.ceil(C.ox + (m.x + 0.85) * U), C.oy - th, C.oy + th],
      sail: [s0, Math.ceil(C.ox + (m.x - 0.3 + belly) * U) + 1],
      rows: square
        ? (cloth) => { const half = Math.ceil(m.yard * cloth * U); return half >= 1 ? [Math.max(0, C.oy - half), Math.min(C.h, C.oy + half)] : null; }
        : (cloth) => { const out = Math.ceil(spreadOf(m) * cloth * U); return out >= 1 ? [Math.max(0, C.oy - out), C.oy + 1] : null; },
      jib: P.rig === 'fore' && m === foremost(P) ? [Math.floor(C.ox + j0 * U), Math.min(C.w, Math.ceil(C.ox + j1 * U)), C.oy, Math.min(C.h, C.oy + Math.ceil(FORE_AFT.jib * U) + 1)] : null,
    };
  });
}

// ---------------------------------------------------------------- fallen masts, stumps, wrecks

/**
 * A mast gone by the board over side `side` (1 starboard), at (dx, ly) from
 * where she stood: the spar lying out over the side with its broken butt at
 * the rail, the yard across it and the sail crumpled in folds beyond, the
 * shrouds trailing back to her chains.
 */
function fallenAt(P, dx, ly, m, side, sail) {
  const [ex, ey] = fallReach(P, side);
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
    if (!sail) return hash(Math.floor(along * 3), Math.floor(across * 6), m.id + 3) > 0.8 ? ['dusk', 1] : across * side < 0 ? ['wood', 0] : ['ink', 0];
    return ['wood', across * side < 0 ? 4 : 2];
  }
  const ya = len * 0.62;
  const yh = m.yard * 0.8;
  if (Math.abs(along - ya) < 0.2 && Math.abs(across) < yh) return sail ? ['wood', 3] : ['ink', 0];
  const u = (along - ya) / (len - ya);
  if (sail && u > 0 && u < 1 && Math.abs(across) < yh * (1 - 0.55 * u) + 0.3 * Math.sin(along * 3 + m.id)) {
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

/** How far a mast gone by the board lies out from where she stood, in units forward and to `side`: further out from a broader ship, whose masts stand taller. */
function fallReach(P, side) {
  const k = P.lines.beam / FRIGATE_PLAN.lines.beam;
  return [2.4 * k, side * 9.2 * k];
}

/** The stump of a mast burnt through: the same, black. */
function charredStumpAt(i, j) {
  const m = stumpAt(i, j);
  return m && (m[1] === 1 ? ['wood', 0] : ['ink', m[1] === 3 ? 1 : 0]);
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
 * splinters flung across her deck. Each kind its own, in a picture of size
 * `Z` (`DAMAGE`).
 */
function scarPixels(v, Z) {
  const px = new Map();
  const put = (i, j, m) => { if (i >= 0 && i < Z.w && j >= 0 && j < Z.h) px.set(j * Z.w + i, m); };
  const rnd = (n) => hash(v, n, 91);
  const small = Z.w / 16; // how it compares with a frigate's
  const mid = Z.w / 2 - 0.5;
  const top = Z.h - Z.rail; // the first row of the rail
  const half = Z.half + rnd(1) * 1.5 * small;
  // The gap through the rail and the dark of her side beyond it.
  for (let j = top; j < Z.h; j++) {
    const jag = (rnd(18 + j - top) - 0.5) * 2 * small;
    for (let i = 0; i < Z.w; i++) if (Math.abs(i - mid) < half + jag + (j - top) * 0.3) put(i, j, j >= top + Z.rail / 2 ? ['ink', 0] : ['wood', 0]);
  }
  // The broken ends of her planking either side, bent inboard.
  for (const e of [-1, 1]) {
    const i0 = Math.round(mid + e * (half + 1.5 * small));
    put(i0, top, ['wood', 4]);
    put(i0, top - 1, ['wood', 3]);
    if (Z.rail > 2) put(i0 - e, top - 2, ['wood', 4]);
  }
  // Planks and splinters strewn inboard.
  const n = Z.bits + Math.floor(rnd(2) * 4 * small);
  for (let q = 0; q < n; q++) {
    const x = (2 + rnd(20 + q) * 12) * small;
    const y = (1 + rnd(30 + q) * 6) * small;
    const len = Math.min(Z.long, 2 + Math.floor(rnd(40 + q) * 3));
    const ang = (rnd(50 + q) - 0.5) * 2.2;
    for (let s = 0; s < len; s++) put(Math.round(x + Math.cos(ang) * s), Math.round(y + Math.sin(ang) * s), s === 0 ? ['wood', 1] : rnd(60 + q) > 0.5 ? ['wood', 5] : ['wood', 4]);
  }
  // The ball's gouge across the boards.
  for (let s = 0; s < Z.rail - 1; s++) put(Math.floor(mid) + Math.round((rnd(70) - 0.5) * 2 * small), top - 1 - s, ['wood', 2]);
  return px;
}

/**
 * Holes in her deck plan below the waterline (`size` pixels across, 8 on a frigate):
 * `leak`, a small round hole with the sea welling in it and a dark lip of
 * broken planking; `patch`, a square of plank nailed over one; `lodged`, a
 * ball buried in her planking.
 */
function holeAt(kind, i, j, size) {
  const dx = i - size / 2 + 0.5;
  const dy = j - size / 2 + 0.5;
  const d = Math.hypot(dx, dy);
  if (size < 8) {
    // A smaller hull's: the same, with fewer pixels to draw it in.
    const r = size / 2;
    if (kind === 'patch') {
      if (Math.abs(dy) > r - 1) return null;
      if (Math.abs(dx) > r - 1 && Math.abs(dy) > r - 1.6) return ['wood', 1];
      return ['wood', Math.abs(dx) > r - 1 ? 3 : 5];
    }
    if (d < 0.8) return kind === 'leak' ? ['sea', size > 4 ? 0 : 1] : ['iron', dx < 0 && dy < 0 ? 3 : 1];
    if (d < r - 0.3) return kind === 'lodged' ? (d < 1.7 && size > 4 ? ['wood', 1] : null) : size > 4 && d < 1.7 ? ['sea', 2] : ['wood', 0];
    return null;
  }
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
  const w = ENSIGN.w * ENSIGN.frames * 2 + PENNANT.w * PENNANT.frames + BOAT_PENNANT.w * BOAT_PENNANT.frames + MARK.w * 2 + AUTO.w + BROAD_PENNANT.w * BROAD_PENNANT.frames;
  const atlas = canvas(w, (TEAMS.length + 1) * rowH);
  const ctx = atlas.getContext('2d');
  const pennantX = ENSIGN.w * ENSIGN.frames;
  const boatX = pennantX + PENNANT.w * PENNANT.frames;
  const markX = boatX + BOAT_PENNANT.w * BOAT_PENNANT.frames;
  const autoX = markX + MARK.w * 2; // an admiral's mark is the second of the two
  const flagX = autoX + AUTO.w;
  const broadX = flagX + ENSIGN.w * ENSIGN.frames;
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
    paint(ctx, f * ENSIGN.w, shadowY, ENSIGN.w, ENSIGN.h, (i, j) => (px.has(j * ENSIGN.w + i) ? ['shade', 0] : null));
    // The admiral's flag, its fellow to starboard (so painted the other way up): gold all round its edge, and on it
    // a gold anchor.
    const anchor = ['...g...', '..ggg..', '...g...', 'g..g..g', '.ggggg.'];
    const over = (j) => ENSIGN.h - 1 - j;
    TEAMS.forEach((team, ti) => {
      paint(ctx, flagX + f * ENSIGN.w, ti * rowH, ENSIGN.w, ENSIGN.h, (i, j) => {
        const q = px.get(over(j) * ENSIGN.w + i);
        if (!q) return i >= ENSIGN.w - 2 && j <= 1 ? ['gold', 2] : null; // its gilded staff
        const [k, r] = q;
        if (k === 0 || k === 15 || r === 0 || r === 8) return ['gold', (k + r + f) % 4 ? 2 : 3];
        if (anchor[6 - r]?.[k - 4] === 'g') return ['gold', 3];
        return [TEAM_RAMP[team], (k + r + f) % 5 ? 2 : 1];
      });
    });
    paint(ctx, flagX + f * ENSIGN.w, shadowY, ENSIGN.w, ENSIGN.h, (i, j) => (px.has(over(j) * ENSIGN.w + i) ? ['shade', 0] : null));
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
    // The admiral's: broad at the hoist and swallow-tailed, his side's colour between borders of gold, a white
    // field at the hoist with a gold star on it, and gold stars down the fly.
    for (let f = 0; f < BROAD_PENNANT.frames; f++) {
      const ph = (f / BROAD_PENNANT.frames) * TAU;
      paint(ctx, broadX + f * BROAD_PENNANT.w, y, BROAD_PENNANT.w, BROAD_PENNANT.h, (c, j) => {
        const k = BROAD_PENNANT.w - 1 - c; // from the hoist
        const half = 3 - Math.floor(k / 26); // rows either side of its middle
        const dy = Math.round(Math.sin(k / 6 - ph) * 3 * Math.min(1, k / 14));
        const v = j - BROAD_PENNANT.mid - dy;
        if (Math.abs(v) > half) return null;
        const fork = k - (BROAD_PENNANT.w - 14);
        if (fork > 0 && Math.abs(v) < Math.min(half, 1 + fork / 8)) return null; // the swallow's tail
        if (k === 0 || Math.abs(v) === half) return ['gold', (k + f * 2) % 7 < 2 ? 3 : 2];
        const star = (at) => Math.abs(k - at) + Math.abs(v) <= 1;
        if (k < 9) return star(4) ? ['gold', 2] : ['white', 5];
        if (star(15) || star(24) || (v === 0 && k === 32)) return ['gold', 3];
        return [T, Math.cos(k / 6 - ph) > 0.2 ? 2 : 1];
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
    // An admiral's, bordered with gold.
    paint(ctx, markX + MARK.w, y, MARK.w, MARK.h, (i, j) => {
      if (i === 0) return ['ink', 0];
      if (j > 5) return null;
      if (j === 0 || j === 5 || i === MARK.w - 1) return ['gold', 3];
      return i < 4 && j < 3 ? ['white', 5] : [T, 2];
    });
  });
  // Beside it, for a ship left to her captain's discretion, a ship's wheel.
  // Left to her captain's discretion: a ship's wheel, spokes and handles, a brass boss.
  const WHEEL = ['...h...', '.wwwwW.', '.wsssW.', 'hwsGsWh', '.wsssW.', '.WWWWW.', '...h...', '.......'];
  const key = { w: ['wood', 5], W: ['wood', 3], s: ['wood', 2], h: ['wood', 5], G: ['gold', 3] };
  paint(ctx, autoX, 0, AUTO.w, AUTO.h, (i, j) => key[WHEEL[j][i]] ?? null);
  const row = Object.fromEntries(TEAMS.map((t, i) => [t, i * rowH]));
  return { atlas, row, shadowY, pennantX, boatX, markX, autoX, flagX, broadX };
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
 * The boxes of a form's pictures, in pixels: her deck's (`ship`), with room
 * for her bowsprit, her lantern and a mast gone by the board either side, and
 * her rig's (`rig`), her yards, booms, braces and a jib. The frigate's are
 * the sizes they've always been.
 */
function cellsOf(P) {
  if (P === FRIGATE_PLAN) return { ship: SHIP_CELL, rig: RIG_CELL };
  const L = P.lines;
  const fall = fallReach(P, 1);
  const yards = P.masts.map((m) => (squareRigged(P) ? m.yard : spreadOf(m)));
  const ox = Math.ceil((-L.stern + 2) * U);
  const oy = Math.ceil((Math.max(L.beam, fall[1]) + 1) * U);
  const ship = { w: ox + Math.ceil((L.stem + 4.2) * U), h: 2 * oy, ox, oy };
  const xs = P.masts.map((m) => m.x);
  const rx = Math.ceil((3.6 + 0.6 - Math.min(0, ...xs)) * U);
  const fore = Math.max(0, ...xs) + BELLY + 1;
  const ry = Math.ceil((Math.max(1, ...yards) + 0.8) * U);
  const rig = { w: rx + Math.ceil((P.rig === 'fore' ? Math.max(fore, L.stem + 3.6) : fore) * U), h: 2 * ry, ox: rx, oy: ry };
  return { ship, rig };
}

/**
 * Paint a form's pictures (`P`, her plan) in the ramps being painted with.
 * The deck atlas: her deck lit for each bin; rows of the rig atlas: each side's
 * canvas lit for each bin. The extras: her hull's shadow and her
 * rig's, the water over her deck in its looks, then her masts gone by the
 * board for each side's canvas, to either side, a row of them for each side.
 */
function paintLook(P) {
  const { ship: S, rig: C } = cellsOf(P);
  const lanternAt = [Math.round(S.ox + lanternX(P) * U), S.oy];
  // Her deck, for each bin, her lantern over the taffrail.
  const decks = canvas(S.w * BINS, S.h);
  const dctx = decks.getContext('2d');
  for (let b = 0; b < BINS; b++) {
    const [sx, sy] = sunFor(b);
    paint(dctx, b * S.w, 0, S.w, S.h, (i, j) => {
      const [lx, ly] = local(S, i, j);
      return deckAt(P, i, j, lx, ly, sx, sy);
    });
    if (!P.open) lantern(dctx, b * S.w + lanternAt[0], lanternAt[1]); // an open boat shows no light
  }
  // Her rig, for each side's canvas and each bin, with its braces.
  const rigs = canvas(C.w * BINS, C.h * TEAMS.length);
  const rctx = rigs.getContext('2d');
  TEAMS.forEach((team, ti) => {
    for (let b = 0; b < BINS; b++) {
      const [sx, sy] = sunFor(b);
      paint(rctx, b * C.w, ti * C.h, C.w, C.h, (i, j) => {
        const [lx, ly] = local(C, i, j);
        return rigOf(P, lx, ly, sx, sy, sailOf(P, team));
      });
      braces(P, C, rctx, b * C.w, ti * C.h);
    }
  });
  const across = 2 + FLOODS; // cells a row of the extras
  const fallen = P.masts.length * 2; // fallen masts a side's colours
  const wrecks = [...TEAMS, 'charred']; // those in each side's canvas, then those burnt, with none
  const extras = canvas(Math.max(S.w * across, S.w + C.w), S.h * (1 + wrecks.length * Math.ceil(fallen / across)));
  const ectx = extras.getContext('2d');
  paint(ectx, 0, 0, S.w, S.h, (i, j) => {
    const [lx, ly] = local(S, i, j);
    return deckAt(P, i, j, lx, ly, 1, 0) ? ['shade', 0] : null;
  });
  paint(ectx, S.w, 0, C.w, C.h, (i, j) => {
    const [lx, ly] = local(C, i, j);
    return rigOf(P, lx, ly, 1, 0, 'canvas') ? ['shade', 0] : null;
  });
  for (let k = 1; k <= FLOODS; k++) {
    const lim = floodLimit(k);
    const awash = k === FLOODS;
    paint(ectx, (1 + k) * S.w, 0, S.w, S.h, (i, j) => {
      const [lx, ly] = local(S, i, j);
      const m = deckAt(P, i, j, lx, ly, 1, 0);
      if (awash && m && m[0] !== 'sea') {
        const wet = deckAt(P, i, j, lx, ly, 1, 0, true);
        if (wet[0] === 'sea') return wet; // the water standing in her hatch and grating
      }
      if (!m?.[2]) return null;
      const d = lim - floodsAt(P, lx, ly);
      if (d < -0.06) return null;
      if (d < 0) return ['wood', m[1] - 1]; // her boards dark with the wet beyond its edge
      if (hash(i, j, 77) < 0.015) return ['sea', 5];
      return ['sea', d > 0.16 ? 2 : 3];
    });
  }
  const fallenAtCell = (ti, mi, side) => {
    const n = mi * 2 + (side > 0 ? 1 : 0);
    return [(n % across) * S.w, (1 + ti * Math.ceil(fallen / across) + Math.floor(n / across)) * S.h];
  };
  wrecks.forEach((team, ti) => {
    P.masts.forEach((mast, mi) => {
      const m = { ...mast, id: mi };
      [-1, 1].forEach((side) => {
        const [x, y] = fallenAtCell(ti, mi, side);
        paint(ectx, x, y, S.w, S.h, (i, j) => {
          const [lx, ly] = local(S, i, j);
          return fallenAt(P, lx - m.x, ly, m, side, team === 'charred' ? null : sailOf(P, team));
        });
      });
    });
  });
  const main = P.masts.findIndex((m) => m.name === 'Mainmast');
  return {
    key: P.key,
    cell: S,
    rigCell: C,
    rigParts: rigParts(P, C),
    decks,
    rigs,
    rigRow: Object.fromEntries(TEAMS.map((t, i) => [t, i * C.h])),
    extras,
    hullShadow: [0, 0],
    rigShadow: [S.w, 0],
    floodX: (k) => (1 + k) * S.w,
    /** The picture of a mast gone by the board: in `team`'s canvas, or `'charred'`. */
    fallen: (team, mast, side) => fallenAtCell(wrecks.indexOf(team), mast, side),
    /** How far a mast gone by the board lies out from where she stood, in units forward and to `side`. */
    fallReach: (side) => fallReach(P, side),
    bare: bareMask(P, S),
    /** Where the prisoners' white flags come up through her deck (`gapsIn`). */
    gaps: gapsIn(P, S),
    /** Where her ensign's staff stands, in units of her own frame. */
    ensign: [P.lines.stern + ENSIGN.at[0], ENSIGN.at[1]],
    /** The mast her pennant flies from: her mainmast, or her only one. */
    pennant: main >= 0 ? main : 0,
  };
}

/** A form's pictures (`plan`, her deck plan), painted at first need and kept, the longest undrawn let go when too many are kept. */
export function lookOf(plan, ramps = RAMPS) {
  let look = LOOKS.get(plan.key);
  if (look) {
    LOOKS.delete(plan.key);
    LOOKS.set(plan.key, look); // the last drawn last
    look.drawn = performance.now();
    return look;
  }
  const t0 = performance.now();
  const was = R;
  R = ramps;
  look = paintLook(plan);
  R = was;
  look.drawn = performance.now();
  look.ms = look.drawn - t0;
  LOOKS.set(plan.key, look);
  while (LOOKS.size > LOOKS_KEPT) {
    const [key, old] = LOOKS.entries().next().value;
    if (look.drawn - old.drawn < LOOKS_IDLE) break;
    drop(old);
    LOOKS.delete(key);
  }
  return look;
}

/**
 * Paint every picture every ship shares (once; `ramps`, the palette to paint
 * with), and the frigate's own: her guns lit for each bin, a wrecked gun, a
 * stump, a wrecked pump, the holes, the scars of shot through her rail (port
 * flipped), her colours and the smoke.
 */
export function bake(ramps = RAMPS) {
  if (ART.ready) return ART;
  const t0 = performance.now();
  R = ramps;
  lookOf(FRIGATE_PLAN, ramps);
  const G = GUN_CELL;
  const bits = canvas(Math.max(G.w * BINS, DAMAGE[0].scar.w * SCARS), G.h * 2 + 10 + DAMAGE.reduce((h, Z) => h + Z.hole + Z.scar.h * 2, 0));
  const bctx = bits.getContext('2d');
  for (let b = 0; b < BINS; b++) {
    const [sx, sy] = sunFor(b);
    paint(bctx, b * G.w, 0, G.w, G.h, (i, j) => gunAt(i - G.ox, j - G.oy, sx, sy));
  }
  paint(bctx, 0, G.h, G.w, G.h, (i, j) => wreckAt(...local(G, i, j)));
  const smallY = G.h * 2;
  paint(bctx, 0, smallY, 9, 9, stumpAt);
  paint(bctx, 10, smallY, 10, 10, wreckedPumpAt);
  paint(bctx, 21, smallY, 9, 9, charredStumpAt);
  let y = smallY + 10;
  const damage = DAMAGE.map(({ scar: Z, hole: n }) => {
    const holes = Object.fromEntries(['leak', 'patch', 'lodged'].map((kind, k) => {
      paint(bctx, k * n, y, n, n, (i, j) => holeAt(kind, i, j, n));
      return [kind, [k * n, y]];
    }));
    const scarY = y + n;
    for (let v = 0; v < SCARS; v++) {
      const px = scarPixels(v, Z);
      paint(bctx, v * Z.w, scarY, Z.w, Z.h, (i, j) => px.get(j * Z.w + i) ?? null);
      paint(bctx, v * Z.w, scarY + Z.h, Z.w, Z.h, (i, j) => px.get((Z.h - 1 - j) * Z.w + i) ?? null);
    }
    y = scarY + Z.h * 2;
    return { holes, scarY };
  });
  Object.assign(ART, {
    bits,
    gunY: 0,
    wreckY: G.h,
    stump: [0, smallY],
    wreckedPump: [10, smallY],
    charredStump: [21, smallY],
    damage, // for each size of `DAMAGE`: where its holes are, and its row of scars (starboard's, then port's)
    colours: bakeColours(),
    puffs: bakePuffs(),
  });
  R = RAMPS;
  ART.ready = true;
  ART.ms = performance.now() - t0;
  return ART;
}
