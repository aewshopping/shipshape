// Every picture of a ship and what she carries, painted once when the game
// loads and kept, each kind in one atlas: her deck lit for each of the 16
// headings to the sun, in either side's colours; her rig over it, mast by
// mast, in her own canvas, whole and (up close) thinned so her people show
// through; the shadows of hull and rig; the water rising over her deck in
// steps; her guns, lit for each heading; a stump and a mast gone by the
// board; a wrecked pump; shot holes, leaks, patches and the splintered gaps a
// ball smashes through her rail; her colours in a few frames of flutter; and
// puffs of powder smoke. A frame only stamps these. The crew have their own
// atlas (crewArt.js).
//
// Everything is painted at ART_UNIT pixels of art to a unit, from the ramps of
// palette.js by name and tone, never fixed colours, so a night's palette can
// be baked the same way. The shapes follow the deck plan's (shipboard.js and
// config.js): her hull, masts, guns, pumps and wheel stand where the rules say.

import { RAMPS, word } from './palette.js';
import { ART_UNIT as U, BINS, SUN_UP, SUN_FLAT, hash } from './pixels.js';
import { deckHalfWidth } from './shipboard.js';
import { GUNS, MASTS, HELM, HOLD } from './config.js';

const TAU = Math.PI * 2;
let R = RAMPS; // the ramps being painted with

/** Her deck plan's picture: the box round her (bowsprit to lantern, the yards and a fallen spar either side), her middle at (ox, oy). */
export const SHIP_CELL = Object.freeze({ w: 232, h: 112, ox: 116, oy: 56 });
/** Her rig's picture: the three masts with their yards and sails. */
export const RIG_CELL = Object.freeze({ w: 112, h: 90, ox: 56, oy: 45 });
/** A gun, her muzzle toward +x, her trunnions at (ox, oy). */
export const GUN_CELL = Object.freeze({ w: 14, h: 8, ox: 6, oy: 4 });
/** How many steps the water rising over her deck is drawn in. */
export const FLOODS = 8;
export const SCAR = Object.freeze({ w: 16, h: 12, kinds: 6 });
export const HOLE = Object.freeze({ w: 8, h: 8 });
export const ENSIGN = Object.freeze({ w: 16, h: 9, frames: 4 });
export const PENNANT = Object.freeze({ w: 26, h: 5, frames: 4 });
export const BOAT_PENNANT = Object.freeze({ w: 12, h: 3, frames: 4 });
export const MARK = Object.freeze({ w: 8, h: 8 });
export const PUFF_SIZES = Object.freeze([3, 5, 7, 9, 11, 13, 15, 19, 23, 27, 31]);
export const PUFF_STAGES = 4;
export const PUFF_CELL = 32;

/** Each side's colours: her rail, ensign and pennant, and the canvas of her sails. */
export const TEAM_RAMP = Object.freeze({ player: 'blue', enemy: 'red' });
export const SAIL_RAMP = Object.freeze({ player: 'canvas', enemy: 'dusk' });
const TEAMS = Object.keys(TEAM_RAMP);

/** How far her sails belly forward of the yard at their middle, in units. */
const BELLY = 2.6;

/** What was baked, once it has been (`bake`). */
export const ART = { ready: false };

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
  const raised = lx < -8 || lx > 9.5 ? 0.12 : 0;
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

/**
 * What her deck shows at pixel (i, j) of her picture, (lx, ly) of her own
 * frame, lit by a sun toward (sx, sy): [ramp, tone, bare] (bare: open
 * planking, where blood may soak in), or null for the sea. `rail` is her
 * side's ramp. Her masts stand up through it; her sails are her rig.
 */
function deckAt(i, j, lx, ly, sx, sy, rail) {
  for (const m of MASTS) {
    const dx = lx - m.x;
    if (dx * dx + ly * ly < 0.42) {
      const lit = (dx * sx + ly * sy) / 0.65;
      return ['wood', lit > 0.3 ? 6 : lit < -0.3 ? 3 : 5];
    }
  }
  // The bowsprit run out over her stem, an iron band where it's seated; her
  // gilded figurehead under it, wider, so the gold shows either side.
  if (lx > 16.1 && lx < 19.7 && Math.abs(ly) < 0.28) {
    if (lx < 16.4) return ['iron', 1];
    return ['wood', ly * sy > 0 ? 5 : 3];
  }
  if (lx > 16.6 && lx < 18 && Math.abs(ly) < 0.62 - 0.3 * (lx - 16.6)) return ['gold', ly * sy > 0 ? 3 : 1];
  // Her stern lantern, over the taffrail.
  const ld = Math.hypot(lx + 16.75, ly);
  if (ld < 0.42) return ['gold', ld < 0.2 ? 3 : 2];
  const hw = deckHalfWidth(lx);
  if (hw <= 0 || Math.abs(ly) > hw || lx < -16.5) return null;
  // Her side, lit where it faces the sun: across her stern, or down either side.
  let d = hw - Math.abs(ly);
  let lean;
  if (lx + 16.5 < d) {
    d = lx + 16.5;
    lean = -sx;
  } else {
    const slope = (deckHalfWidth(lx + 0.1) - deckHalfWidth(lx - 0.1)) / 0.2;
    lean = (-slope * sx + Math.sign(ly) * sy) / Math.hypot(slope, 1);
  }
  const lit = lean > 0.35 ? 1 : lean < -0.35 ? -1 : 0;
  if (d < 0.5) {
    // A gunport through her rail where each gun runs out.
    if (lx + 16.5 > 0.5) for (const gx of GUNS.xs) if (Math.abs(lx - gx) < 0.32) return ['wood', 0];
    return d < 0.2 ? [rail, 0] : [rail, 2 + lit];
  }
  if (d < 0.75) return ['wood', lean < -0.2 ? 5 : 3]; // the inside of her bulwark, lit on the far side
  for (const [px, py, turn] of HOLD.pumps) {
    const q = pumpAt(lx - px, ly - py, turn, sx, sy);
    if (q) return q;
  }
  // The wheel, seen from above: a bar across her with its spokes, a brass hub.
  if (Math.abs(lx - HELM.x) < 0.2 && Math.abs(ly) < 0.62) return Math.abs(ly) < 0.14 ? ['gold', 2] : ['wood', Math.abs(ly) > 0.48 ? 1 : 3];
  // The main hatch, its grating.
  if (lx > 2.4 && lx < 5 && Math.abs(ly) < 1.25) {
    if (lx < 2.6 || lx > 4.8 || Math.abs(ly) > 1.05) return ['wood', 1];
    return ['wood', (i + j) % 3 === 0 ? 1 : 2];
  }
  // The quarterdeck and forecastle a step up, their boards paler; a seam between each plank, and their butts staggered.
  if (Math.abs(lx + 8) < 0.1 || Math.abs(lx - 9.5) < 0.1) return ['wood', 3];
  const raised = lx < -8 || lx > 9.5;
  const row = Math.floor((j + 1) / 3);
  if ((j + 1) % 3 === 0 || (i + row * 7) % 19 === 0) return ['wood', raised ? 4 : 3, true];
  return ['wood', (raised ? 6 : 5) - (row % 2), true];
}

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
 * Her rig at (lx, ly) for mast `m`: the yard straight across her, the sail
 * from it bellied forward by the wind from astern, lit where it faces the
 * sun, the bolt-ropes at its edges a shade darker, and the masthead over all.
 * Up close (`thin`) the canvas is painted every other pixel, so her people
 * show through it; the ropes and the yard are whole.
 */
function rigAt(i, j, lx, ly, m, sx, sy, sail, thin) {
  const dx = lx - m.x;
  if (dx * dx + ly * ly < 0.2) return ['wood', dx * sx + ly * sy > 0.15 ? 6 : 4];
  if (Math.abs(ly) > m.yard + 0.1) return null;
  if (dx > -0.2 && dx <= 0.16) return ['wood', Math.abs(ly) > m.yard - 0.3 ? 1 : 2];
  const half = m.yard * 0.95;
  if (Math.abs(ly) >= half || dx <= 0.16) return null;
  const t = ly / half;
  const belly = 0.16 + BELLY * Math.sqrt(1 - t * t);
  if (dx >= belly) return null;
  const rope = dx > belly - 0.19 || Math.abs(ly) > half - 0.19;
  if (!rope && thin && (i + j) % 2) return null;
  const ny = 0.9 * t;
  const lit = ((sx + ny * sy) / Math.hypot(1, ny)) * SUN_FLAT * 0.7 + SUN_UP * 0.45 - (dx / belly) * 0.15;
  if (rope) return [sail, lit > 0.5 ? 1 : 0];
  return [sail, lit > 0.72 ? 3 : lit > 0.42 ? 2 : 1];
}

/** Her rig at (lx, ly): the first mast that has anything there. */
function rigOf(i, j, lx, ly, sx, sy, sail, thin) {
  for (const m of MASTS) {
    const q = rigAt(i, j, lx, ly, m, sx, sy, sail, thin);
    if (q) return q;
  }
  return null;
}

/**
 * Where each mast's part of her rig lies in its picture, in pixels: `head`,
 * the columns of the masthead and yard, always drawn whole; `sail`, the
 * columns of the canvas forward of it, cut down as the canvas is shot away.
 */
export const RIG_PARTS = MASTS.map((m) => {
  const x0 = Math.floor(RIG_CELL.ox + (m.x - 0.5) * U);
  const x1 = Math.ceil(RIG_CELL.ox + (m.x + 0.5) * U);
  const x2 = Math.ceil(RIG_CELL.ox + (m.x + 0.2 + BELLY) * U);
  return { head: [x0, x1], sail: [x1, x2] };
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
 * A gun on her carriage at (u, v) of her own frame (u toward the muzzle),
 * lit by a sun toward (sx, sy): the red carriage with its four trucks, the
 * barrel over it, lit along its upper side, a pixel of the bore at the muzzle.
 */
function gunAt(u, v, sx, sy) {
  const av = Math.abs(v);
  // The barrel, tapering from the breech to the muzzle swell.
  if (u > -0.75 && u < 1.36) {
    const r = u < -0.55 ? 0.17 : u > 1.15 ? 0.27 : 0.3 - 0.08 * ((u + 0.55) / 1.7);
    if (av < r) {
      if (u > 1.2 && av < 0.1) return ['ink', 0];
      return ['iron', v * sy < -0.02 ? 3 : v * sy > 0.08 ? 1 : 2];
    }
  }
  // The carriage, its trucks at the corners.
  if (u > -0.9 && u < 0.35 && av < 0.56) {
    if (av > 0.36 && (u < -0.62 || u > 0.08)) return ['ink', 1];
    const lit = (v > 0 ? sy : -sy) * 0.8 - sx * 0.2;
    return ['red', av > 0.36 ? (lit > 0 ? 2 : 0) : 1];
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

/**
 * Her ensign, streaming aft from the staff over her taffrail, the long
 * pennant from her mainmast head and a boat's short one, in her side's
 * colours, each in a few frames of flutter; and a little flag to mark her
 * when the glass is far out. The hoist is at the right of each picture, so
 * they stream toward her stern.
 */
function bakeColours() {
  const rowH = 10;
  const w = ENSIGN.w * ENSIGN.frames + PENNANT.w * PENNANT.frames + BOAT_PENNANT.w * BOAT_PENNANT.frames + MARK.w;
  const atlas = canvas(w, TEAMS.length * rowH);
  const ctx = atlas.getContext('2d');
  const pennantX = ENSIGN.w * ENSIGN.frames;
  const boatX = pennantX + PENNANT.w * PENNANT.frames;
  const markX = boatX + BOAT_PENNANT.w * BOAT_PENNANT.frames;
  TEAMS.forEach((team, ti) => {
    const T = TEAM_RAMP[team];
    const y = ti * rowH;
    for (let f = 0; f < ENSIGN.frames; f++) {
      const ph = (f / ENSIGN.frames) * TAU;
      paint(ctx, f * ENSIGN.w, y, ENSIGN.w, ENSIGN.h, (c, j) => {
        const i = ENSIGN.w - 1 - c; // from the hoist
        if (i === 0) return j < 8 ? ['wood', 1] : null; // the staff
        const wv = Math.round(Math.sin(ph - i * 0.75) * 1.3 * (i / ENSIGN.w));
        const v = j - 1 - wv;
        if (v < 0 || v >= 7) return null;
        const shade = Math.cos(ph - i * 0.75);
        if (i < 7 && v < 4) return i === 3 || v === 1 ? [T, 1] : ['white', 5]; // the canton, crossed
        return [T, shade > 0.35 ? 3 : shade < -0.35 ? 1 : 2];
      });
    }
    for (let f = 0; f < PENNANT.frames; f++) {
      const ph = (f / PENNANT.frames) * TAU;
      paint(ctx, pennantX + f * PENNANT.w, y, PENNANT.w, PENNANT.h, (c, j) => {
        const i = PENNANT.w - 1 - c;
        const wv = Math.round(Math.sin(ph - i * 0.45) * 1.2 * (i / PENNANT.w));
        const half = i < 9 ? 1 : 0.5;
        const v = j - 2 - wv;
        if (Math.abs(v) > half) return null;
        if (i > PENNANT.w - 5 && Math.abs(v) < 0.5) return null; // the swallowtail
        return [T, Math.cos(ph - i * 0.45) > 0.3 ? 3 : 2];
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
  const row = Object.fromEntries(TEAMS.map((t, i) => [t, i * rowH]));
  return { atlas, row, pennantX, boatX, markX };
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
 * the ship atlas: each side's deck lit for each bin; the rows of the rig
 * atlas: each canvas thinned and whole, lit for each bin.
 */
export function bake(ramps = RAMPS) {
  if (ART.ready) return ART;
  const t0 = performance.now();
  R = ramps;
  const S = SHIP_CELL;
  // Her deck, for each side's colours and each bin.
  const decks = canvas(S.w * BINS, S.h * TEAMS.length);
  const dctx = decks.getContext('2d');
  TEAMS.forEach((team, row) => {
    for (let b = 0; b < BINS; b++) {
      const [sx, sy] = sunFor(b);
      paint(dctx, b * S.w, row * S.h, S.w, S.h, (i, j) => {
        const [lx, ly] = local(S, i, j);
        return deckAt(i, j, lx, ly, sx, sy, TEAM_RAMP[team]);
      });
    }
  });
  // Her rig, for each side's canvas, thinned and whole, and each bin.
  const C = RIG_CELL;
  const rigs = canvas(C.w * BINS, C.h * TEAMS.length * 2);
  const rctx = rigs.getContext('2d');
  TEAMS.forEach((team, ti) => {
    for (let thin = 0; thin < 2; thin++) {
      for (let b = 0; b < BINS; b++) {
        const [sx, sy] = sunFor(b);
        paint(rctx, b * C.w, (ti * 2 + thin) * C.h, C.w, C.h, (i, j) => {
          const [lx, ly] = local(C, i, j);
          return rigOf(i, j, lx, ly, sx, sy, SAIL_RAMP[team], !!thin);
        });
      }
    }
  });
  // Shadows: of her hull, and of her rig; the water over her deck in steps;
  // the masts gone by the board for each side's canvas, to either side.
  const extras = canvas(S.w * (2 + FLOODS), S.h * (1 + MASTS.length * 2 * TEAMS.length));
  const ectx = extras.getContext('2d');
  paint(ectx, 0, 0, S.w, S.h, (i, j) => {
    const [lx, ly] = local(S, i, j);
    return deckAt(i, j, lx, ly, 1, 0, 'blue') ? ['sea', 2] : null;
  });
  paint(ectx, S.w, 0, C.w, C.h, (i, j) => {
    const [lx, ly] = local(C, i, j);
    return rigOf(i, j, lx, ly, 1, 0, 'canvas', false) ? ['sea', 2] : null;
  });
  for (let k = 1; k <= FLOODS; k++) {
    const lim = (k / FLOODS) * 1.05;
    paint(ectx, (1 + k) * S.w, 0, S.w, S.h, (i, j) => {
      const [lx, ly] = local(S, i, j);
      const m = deckAt(i, j, lx, ly, 1, 0, 'blue');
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
    paint(bctx, b * G.w, 0, G.w, G.h, (i, j) => gunAt(...local(G, i, j), sx, sy));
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
    rigRow: Object.fromEntries(TEAMS.map((t, i) => [t, [i * 2 * C.h, (i * 2 + 1) * C.h]])), // [whole, thin]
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
