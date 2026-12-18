// How the ships are drawn on the battle map: pixel art, a pixel of art a few
// screen pixels across, turned and placed at the screen's own resolution so a
// ship swings smoothly while her pixels stay crisp squares. The sun stands
// high in the upper left of the screen wherever she heads, so each ship is
// painted lit for one of sixteen headings to it, with the shadows of her hull
// and rig thrown down and to the right on the water. Every shape is outlined
// in a darker colour of its own, the men aboard her too.
//
// Her deck, rails, masts, sails, pumps, holes and the water in her hold are one
// picture, painted again only when something changes (a mast falls, a shot
// holes her, the water rises a step). Her guns are drawn on their own, so
// they can leap back when fired. Her crew stand upright on the screen,
// whichever way she heads, each man at his work (crewArt.js draws him).
// The further off she is, the less is drawn: no fittings, then the men as
// dots, then a little marker in her colours.
//
// Everything here only draws the rules' state; the sizes of guns, pumps and
// masts follow the deck plan in shipboard.js.

import { deckHalfWidth } from './shipboard.js';
import { CREW, GRAPPLE, GUNS, HELM } from './config.js';
import { RAMPS, word } from './palette.js';
import { SUN, SUN_UP, SUN_FLAT, artLevel, sunBin, sunOf, BINS, snapper, canvasOf, drawPicture, hash, retire, onShortage, noBox, growBox } from './pixels.js';
import { FIG_K, lookOf, figureSprite, smallSprite, fallenSprite, bloodPool, viewFor, ink, thingSprite, bodyHeight } from './crewArt.js';

const TAU = Math.PI * 2;
const R = RAMPS;

// How much is drawn as she gets smaller, in pixels of art a world unit.
export const DETAIL = {
  xl: 7.8,      // each man a puppet at his work, 24 pixels tall, and the wheel standing up among them
  mid: 4.6,     // the men drawn smaller (14, 9 and 4 pixels), from their pictures
  small: 3.2,
  tiny: 1.6,
  dot: 1.2,     // a man is a pixel of his jersey; below this, not drawn
  fittings: 2,  // pumps, the wheel from above, planking
  marks: 1.5,   // how each gun is loaded
  marker: 0.45, // below this she's a little marker in her colours
};
const EARS_TIME = 0.7;     // seconds a gun crew hold their ears after their gun goes off
const SWORD_TIME = 1.6;    // seconds the captain waves his sword after one of her guns fires
const TRACE = { thin: 2, gone: 3 }; // seconds of real time a shot's streak on her deck stands whole, and in all
const FOUNT = { rise: 1, perLeak: 0.375, drops: 40, dropsPerLeak: 16, spread: 3.2, life: 1.2 }; // a leak's fountain: units high (and more a unit of leak), drops, units it throws them aside, seconds a drop flies
const PUMP_BEAT = 7;       // the pump brake's beat, against the crew's own pace
const WHEEL = { r: 0.42, h: 0.64 }; // the wheel's radius and the height of its hub, in figure units
const WHEEL_TURNS = 6;     // how far the wheel goes over for her rate of turn
const IDLE = ['look', 'jig', 'hips', 'stretch', 'look', 'hips', 'jig'];
const pulse = (t) => 0.5 - 0.5 * Math.cos(t * TAU);

// ---------------------------------------------------------------- her plan, pixel by pixel

/** The part of her own frame painted: bow to stern, and her yards and fallen spars either side. */
const PLAN = { x0: -21, x1: 21, y0: -10, y1: 10 };
export const TEAMS = {
  player: { team: 'blue', sail: 'canvas', trim: ['blue', 2], dot: R.blue[2] },
  enemy: { team: 'red', sail: 'dusk', trim: ['red', 2], dot: R.red[2] },
};
const RAMP_IDS = Object.keys(R);
const RID = Object.fromEntries(RAMP_IDS.map((k, i) => [k, i]));
const WORDS = RAMP_IDS.map((r) => R[r].map(word));
const LAYER = { hull: 1, fitting: 2, sail: 3, mast: 4, flag: 5 };
const SHADOW = word(R.sea[2]);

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
function floodsAt(lx, ly) {
  const hw = Math.max(0.5, deckHalfWidth(lx));
  const raised = lx < -8 || lx > 9.5 ? 0.12 : 0;
  return 0.5 * Math.abs(lx - 1) / 17 + 0.25 * Math.abs(ly) / hw + raised + 0.28 * swell(lx, ly, 9) - 0.05;
}

/** Where a sail is at (lx, ly), and how its bellying cloth faces: null if no sail is there. */
function sailAt(lx, ly, art, masts) {
  const px = 1 / art;
  const belly = art < 1 ? 4.2 : art < 2.6 ? 2.6 : 2.1;
  for (const m of masts) {
    if (!m.up) continue;
    const half = m.yard * m.cloth * 0.95;
    if (Math.abs(ly) <= half && half > 0.2) {
      const t = ly / half;
      const front = m.x - 0.1 + belly * (1 - t * t);
      if (lx >= m.x - 0.15 && lx <= front) return { m, t, u: (lx - m.x + 0.15) / (front - m.x + 0.15), edge: front - lx < Math.max(px, 0.35) };
    }
    if (lx >= m.x - 0.15 - Math.max(px, 0.35) && lx < m.x - 0.15 && Math.abs(ly) <= m.yard) return { m, yard: true };
    // Rags of a torn sail, hanging from the yard beyond what's left of it.
    if (m.cloth < 0.97 && Math.abs(ly) > half && Math.abs(ly) < Math.min(m.yard, half + 1.2) && lx >= m.x - 0.15 && lx < m.x + 0.9) {
      if (hash(Math.floor(lx * 3), Math.floor(Math.abs(ly) * 2.2), m.id) > 0.55) return { m, t: 1, u: 0.3, rag: true };
    }
  }
  return null;
}

/** Whether her deck at (lx, ly) lies in the shadow of a sail or a mast, the sun being toward (sx, sy). */
function shaded(lx, ly, sx, sy, art, masts) {
  const s = sailAt(lx + sx * 1.6, ly + sy * 1.6, art, masts);
  if (s && !s.yard) return true;
  for (const m of masts) {
    if (!m.up) continue;
    // A mast throws a short dark bar across the deck, away from the sun.
    const dx = lx - m.x;
    const along = -(dx * sx + ly * sy);
    if (along > 0 && along < 3.2 && Math.abs(dx * sy - ly * sx) < 0.3) return true;
  }
  return false;
}

/**
 * A mast gone by the board, at (dx, ly) from where she stood: the spar
 * lying out over the side with its broken butt at the rail, the yard across
 * it and the sail crumpled in folds between, the shrouds trailing back to
 * her chains. [ramp, tone, layer, part], with 'sail' for her own canvas.
 */
function fallenAt(dx, ly, m, px, sx, sy) {
  const ex = 2.4;
  const ey = m.fallSide * 9.2;
  const len = Math.hypot(ex, ey);
  const ux = ex / len;
  const uy = ey / len;
  const along = dx * ux + ly * uy;
  const across = -dx * uy + ly * ux;
  if (along < 0.4 || along > len + 0.4) return null;
  const lit = (-uy * sx + ux * sy) * Math.sign(across);
  const t = along / len;
  // The spar itself, tapering toward the masthead, splintered at the butt.
  const half = Math.max(px * 0.6, 0.36 - 0.16 * t);
  if (Math.abs(across) < half && along < len) {
    if (along < 1.1 && hash(Math.floor(along * 5), Math.floor(across * 5), m.id) > 0.6) return ['wood', 1, LAYER.sail, 15 + m.id];
    return ['wood', lit > 0.2 ? 4 : 2, LAYER.mast, 15 + m.id];
  }
  // The yard, still crossed on her, lying across the spar.
  const ya = len * 0.62;
  const yh = m.yard * 0.8;
  if (Math.abs(along - ya) < Math.max(px * 0.6, 0.24) && Math.abs(across) < yh) return ['wood', 3, LAYER.mast, 25 + m.id];
  // The sail beyond it, its folds catching the sun in bands, holed here and there.
  const u = (along - ya) / (len - ya);
  if (u > 0 && u < 1 && Math.abs(across) < yh * (1 - 0.55 * u) + 0.3 * Math.sin(along * 3 + m.id)) {
    if (hash(Math.floor(along * 1.6), Math.floor(across * 1.6), m.id + 7) > 0.93) return null;
    const fold = Math.sin(across * 2.1 + along * 0.8);
    return ['sail', fold > 0.35 ? 3 : fold < -0.35 ? 1 : 2, LAYER.sail, 18 + m.id];
  }
  // Her shrouds and stays, trailing from the spar back to the rail.
  if (px < 0.5 && along < ya) {
    for (const k of [-1, 1]) {
      const off = k * (0.25 + 0.9 * (1 - along / ya));
      if (Math.abs(across - off) < Math.max(px * 0.45, 0.08)) return ['wood', 0, LAYER.sail, 15 + m.id];
    }
  }
  return null;
}

/**
 * A chain pump at (dx, dy) from its middle: the round barrel hooped with
 * iron, the brass boss of its sprocket in the middle, and the long brake
 * across it along the pump's own line (`pm.turn`), with a cross handle at
 * each end where her hands stand to heave. Smashed, a scatter of broken staves.
 */
function pumpAt(dx, dy, pm, px, sx, sy) {
  // Nothing of her reaches further than the ends of her brake.
  const reach = Math.max(0.4, px * 0.55);
  if (dx * dx + dy * dy >= 0.86 * 0.86 + reach * reach) return null;
  const r = Math.hypot(dx, dy);
  if (!pm.working) {
    if (r < 0.7 && hash(Math.floor((dx + pm.x) * 4), Math.floor(dy * 4), pm.id) > 0.3) return r < 0.3 ? ['iron', 1, LAYER.fitting, 60 + pm.id] : ['wood', r < 0.5 ? 1 : 2, LAYER.fitting, 60 + pm.id];
    return null;
  }
  // Along the brake (u) and across it (v), and the sun likewise.
  const c = Math.cos(pm.turn ?? 0);
  const s = Math.sin(pm.turn ?? 0);
  const u = dx * c + dy * s;
  const v = -dx * s + dy * c;
  const sv = -sx * s + sy * c;
  const lit = r > 0 ? (dx * sx + dy * sy) / r : 0;
  // The boss over everything, then the brake across the barrel.
  if (r < 0.2) return ['gold', lit > 0.2 ? 3 : 2, LAYER.fitting, 64 + pm.id];
  if (Math.abs(v) < Math.max(px * 0.55, 0.14) && Math.abs(u) < 0.86) return ['wood', v * sv > 0 ? 5 : 3, LAYER.fitting, 62 + pm.id];
  // The handles across the ends of the brake.
  if (Math.abs(u) > 0.72 && Math.abs(u) < 0.86 && Math.abs(v) < 0.4) return ['wood', 4, LAYER.fitting, 62 + pm.id];
  if (r < 0.6) {
    // The iron rim of the barrel and a hoop inside it; lit staves between.
    if (r > 0.6 - Math.max(px, 0.12)) return ['iron', lit > 0.3 ? 2 : 1, LAYER.fitting, 60 + pm.id];
    if (Math.abs(r - 0.34) < Math.max(px * 0.5, 0.05)) return ['iron', 2, LAYER.fitting, 60 + pm.id];
    return ['wood', lit > 0.3 ? 5 : lit < -0.3 ? 3 : 4, LAYER.fitting, 60 + pm.id];
  }
  return null;
}

/**
 * Her figurehead, carved and gilded at the stem under the bowsprit: a
 * crowned head on a scrolled breast, a little wider than the spar above
 * it, so the gold shows either side.
 */
function figureheadAt(lx, ly, px, sx, sy) {
  const u = lx - 17.4;
  if (u < -0.5 || u > 1.9) return null;
  const half = u < 0.2 ? 0.8 - 0.35 * (u + 0.5) : u < 1.15 ? 0.58 + 0.14 * Math.sin((u - 0.2) * 3.3) : 0.6 * Math.sqrt(Math.max(0, 1 - ((u - 1.4) / 0.5) ** 2));
  if (Math.abs(ly) >= Math.max(half, px * 0.5)) return null;
  const n = ly / Math.max(half, 0.05);
  const lit = n * sy * SUN_FLAT + Math.sqrt(Math.max(0, 1 - n * n)) * SUN_UP + (u > 1.15 ? sx * 0.3 : 0);
  // A dark crease where head meets breast, and the band of her crown.
  if (Math.abs(u - 1.15) < Math.max(px * 0.5, 0.07)) return ['gold', 0, LAYER.fitting, 31];
  if (u > 1.6 && u < 1.6 + Math.max(px, 0.1)) return ['red', 2, LAYER.fitting, 31];
  return ['gold', lit > 0.85 ? 3 : lit > 0.55 ? 2 : 1, LAYER.fitting, 31];
}

/**
 * What her plan shows at local (lx, ly), lit by a sun toward (sx, sy) in her
 * own frame: [ramp, tone, layer, part], or null for open sea. The layer says
 * what lies over what, so the outline goes on the upper shape. `b` is her
 * deck plan, for her masts, pumps and gunports; `struck`, whether her
 * colours are down.
 */
function matAt(lx, ly, T, art, sx, sy, b, struck) {
  const px = 1 / art;
  const sx3 = sx * SUN_FLAT;
  const sy3 = sy * SUN_FLAT;
  const masts = b.masts;
  for (const m of masts) {
    const dx = lx - m.x;
    const r = Math.max(0.65, px * 0.8);
    if (dx * dx + ly * ly < r * r) {
      // A mast, lit on the side toward the sun; or the dark stump of one shot away.
      const lit = (dx * sx + ly * sy) / r;
      if (!m.up) return ['wood', lit > 0.3 ? 2 : 1, LAYER.mast, 10 + m.id];
      return ['wood', lit > 0.3 ? 6 : lit < -0.3 ? 3 : 5, LAYER.mast, 10 + m.id];
    }
    if (!m.up && m.fallAge < 8) {
      const q = fallenAt(dx, ly, m, px, sx, sy);
      if (q) return q[0] === 'sail' ? [T.sail, q[1], LAYER.sail, 18 + m.id] : q;
    }
  }
  const s = sailAt(lx, ly, art, masts);
  if (s) {
    const id = 20 + s.m.id;
    if (s.yard) return ['wood', 2, LAYER.sail, id];
    if (s.rag) return [T.sail, 1, LAYER.sail, id];
    if (s.edge) return [T.trim[0], T.trim[1], LAYER.sail, id];
    // The cloth bellies forward like half a drum: lit where it faces the sun.
    const nx = 0.95 * s.u;
    const ny = 0.85 * s.t;
    const nz = Math.sqrt(Math.max(0.04, 1 - nx * nx - ny * ny));
    const k = Math.hypot(nx, ny, nz);
    const lit = (nx * sx3 + ny * sy3 + nz * SUN_UP) / k;
    // Far off, the canvas is kept bright, so it shows against her deck.
    if (art < 1.6) return [T.sail, lit > 0.6 ? 3 : 2, LAYER.sail, id];
    return [T.sail, lit > 0.86 ? 3 : lit > 0.6 ? 2 : 1, LAYER.sail, id];
  }
  // Bowsprit and jib-boom, run out from her stem over the rail, an iron band where it's seated.
  if (lx > 16.1 && lx < 19.6 && Math.abs(ly) < Math.max(px * 0.55, 0.3)) {
    if (lx < 16.1 + Math.max(px, 0.22)) return ['iron', 1, LAYER.fitting, 30];
    return ['wood', ly * sy > 0.05 ? 5 : 3, LAYER.fitting, 30];
  }
  if (art >= 1.2) {
    const q = figureheadAt(lx, ly, px, sx, sy);
    if (q) return q;
  }
  // The stern lantern, over her taffrail.
  if (art >= 1.2) {
    const ld = Math.hypot(lx + 16.75, ly);
    if (ld < 0.42) return ['gold', ld < 0.18 ? 3 : 2, LAYER.fitting, 71];
  }
  const hw = deckHalfWidth(lx);
  if (hw <= 0 || Math.abs(ly) > hw) return null;
  const d = hw - Math.abs(ly);
  if (art >= DETAIL.fittings) {
    for (const pm of b.pumps) {
      const q = pumpAt(lx - pm.x, ly - pm.y, pm, px, sx, sy);
      if (q) return q;
    }
    const hd = Math.hypot(lx - HELM.x, ly);
    if (hd < 0.6) return hd < 0.18 ? ['gold', 2, LAYER.fitting, 70] : hd > 0.6 - Math.max(px, 0.2) ? ['wood', 1, LAYER.fitting, 70] : ['wood', 3, LAYER.fitting, 70];
  }
  // Her side, lit where it faces the sun: the wale in her own colour, then the
  // inside of her bulwark, lit on the far side from the sun.
  const slope = (deckHalfWidth(lx + 0.1) - deckHalfWidth(lx - 0.1)) / 0.2;
  const side = ly < 0 ? -1 : 1;
  const nl = Math.hypot(slope, 1);
  const lean = (-slope * sx + side * sy) / nl;
  const lit = lean > 0.35 ? 1 : lean < -0.35 ? -1 : 0;
  const dark = art >= 1.5 && shaded(lx, ly, sx, sy, art, masts) ? 1 : 0;
  // Her gunports: a dark opening in the rail where each barrel runs out (the gun itself is drawn on its own).
  if (art >= 0.9 && d < 1.2) {
    for (const g of b.guns) if (Math.sign(g.y) === side && Math.abs(lx - g.x) < 0.6) return ['wood', 0, LAYER.hull, 0];
  }
  if (d < Math.max(px, 0.45)) return [T.flag ?? T.team, 2 + lit, LAYER.hull, 0];
  if (art >= 2 && d < 1.2) return ['wood', 3 - lit - dark, LAYER.hull, 0];
  if (art >= 1.6 && lx > 2.4 && lx < 5 && Math.abs(ly) < 1.2) {
    // The main hatch and its grating.
    const edge = lx < 2.4 + px || lx > 5 - px || Math.abs(ly) > 1.2 - px;
    const bar = (((lx - 2.4) / 0.45) % 1) < 0.4 || (((ly + 1.2) / 0.45) % 1) < 0.4;
    return ['wood', edge ? 2 : bar ? 4 - dark : 1, LAYER.hull, 2];
  }
  // The quarterdeck aft and the forecastle forward stand a step above the waist, their boards paler.
  const raised = lx < -8 || lx > 9.5;
  if (art >= 1.6 && (Math.abs(lx + 8) < px * 0.6 || Math.abs(lx - 9.5) < px * 0.6)) return ['wood', 3, LAYER.hull, 0];
  const seam = art >= 2.5 && (((ly + 6.3) / 0.9) % 1 + 1) % 1 < px / 0.9;
  return ['wood', (raised ? 6 : 5) - (seam ? 1 : 0) - dark, LAYER.hull, 0];
}

// Her plan before any shot has holed her, kept for each level of detail and
// sun bin (and the state of her masts, pumps and colours), so a fresh hole or
// a rising flood needs only the cheap last steps.
const bases = new Map(); // key -> base, oldest first
let basePixels = 0;
const BASE_BUDGET = 6e6;

/** Her colours: her own, or (a prize sailing for her captor) her own canvas under his: 'enemy' or 'enemy/player'. */
function colours(ship) {
  return ship.origin && ship.origin !== ship.team ? `${ship.origin}/${ship.team}` : ship.team;
}

/** The key of her plan: what it's painted for. */
function baseKey(team, art, bin, b, struck) {
  let key = `${team}|${art}|${bin}|${struck ? 1 : 0}|`;
  for (const m of b.masts) key += m.up ? `u${Math.round(m.cloth * 20)}` : m.fallAge < 8 ? `f${m.fallSide}` : 's';
  for (const pm of b.pumps) key += pm.working ? 'P' : 'x';
  return key;
}

/** Her colours to paint with: a prize sailing for her captor keeps her own canvas, with his colours on her rail and pennant ('enemy/player'). */
function inks(team) {
  const [own, flying = own] = team.split('/');
  return { ...(TEAMS[own] ?? TEAMS.player), flag: (TEAMS[flying] ?? TEAMS.player).team };
}

/**
 * Whether her plan shows bare planking at pixel `k` of its grid (as
 * `basePlan` would paint it), where blood may soak in: `bare(k)`. From her
 * plan if it's painted; else worked out for that pixel alone, so a ship out
 * of sight needn't paint all of her plan to lay a pool of blood.
 */
function planks(team, art, bin, b, struck) {
  const wood = RID.wood;
  if (bases.has(baseKey(team, art, bin, b, struck))) {
    const base = basePlan(team, art, bin, b, struck);
    return (k) => base.layer[k] === LAYER.hull && (base.part[k] === 0 || base.part[k] === 2) && base.ramp[k] === wood && base.tone[k] >= 3;
  }
  const T = inks(team);
  const sun = sunOf(bin);
  const gw = Math.ceil((PLAN.x1 - PLAN.x0) * art) + 2;
  const gh = Math.ceil((PLAN.y1 - PLAN.y0) * art) + 2;
  return (k) => {
    const i = k % gw;
    const j = (k - i) / gw;
    if (i < 1 || i >= gw - 1 || j < 1 || j >= gh - 1) return false;
    const q = matAt(PLAN.x0 + (i - 0.5) / art, PLAN.y0 + (j - 0.5) / art, T, art, sun.x, sun.y, b, struck);
    return !!q && q[2] === LAYER.hull && (q[3] === 0 || q[3] === 2) && RID[q[0]] === wood && q[1] >= 3;
  };
}

/** Her plan's materials, pixel by pixel, at `art` pixels a unit, lit for sun bin `bin`. */
function basePlan(team, art, bin, b, struck) {
  const key = baseKey(team, art, bin, b, struck);
  let base = bases.get(key);
  if (base) {
    bases.delete(key);
    bases.set(key, base);
    return base;
  }
  const T = inks(team);
  const sun = sunOf(bin);
  const gw = Math.ceil((PLAN.x1 - PLAN.x0) * art) + 2;
  const gh = Math.ceil((PLAN.y1 - PLAN.y0) * art) + 2;
  const n = gw * gh;
  const ramp = new Uint8Array(n);
  const tone = new Int8Array(n);
  const layer = new Uint8Array(n);
  const part = new Uint8Array(n);
  for (let j = 1; j < gh - 1; j++) {
    const ly = PLAN.y0 + (j - 0.5) / art;
    for (let i = 1; i < gw - 1; i++) {
      const q = matAt(PLAN.x0 + (i - 0.5) / art, ly, T, art, sun.x, sun.y, b, struck);
      if (!q) continue;
      const k = j * gw + i;
      ramp[k] = RID[q[0]];
      tone[k] = q[1];
      layer[k] = q[2];
      part[k] = q[3];
    }
  }
  // Her shadows on the water, one for the hull and one for the rig (which stands higher, so falls further off).
  const hull = new Uint32Array(n);
  const rig = new Uint32Array(n);
  for (let k = 0; k < n; k++) {
    if (!layer[k]) continue;
    if (layer[k] <= LAYER.fitting) hull[k] = SHADOW;
    else rig[k] = SHADOW;
  }
  base = { key, gw, gh, ramp, tone, layer, part, hull: canvasOf(hull, gw, gh), rig: canvasOf(rig, gw, gh) };
  bases.set(key, base);
  basePixels += n;
  for (const [k, old] of bases) {
    if (basePixels <= BASE_BUDGET) break;
    bases.delete(k);
    basePixels -= old.gw * old.gh;
    // Her pictures made from it share its shadows: they go with it.
    for (const [sk, sp] of sprites) if (sp.base === old) dropSprite(sk, sp);
    retire(old.hull);
    retire(old.rig);
  }
  return base;
}

// Her finished pictures, shared between ships that look alike (two undamaged ships of a side).
const sprites = new Map();
let spritePixels = 0;
const SPRITE_BUDGET = 8e6;

/** Throw out one of her pictures, its deck and rig canvases with it (the shadows are her plan's). */
function dropSprite(key, sp) {
  sprites.delete(key);
  spritePixels -= sp.w * sp.h * 2;
  retire(sp.cv);
  retire(sp.top);
}

onShortage(() => {
  bases.clear();
  basePixels = 0;
  sprites.clear();
  spritePixels = 0;
});

/** What has happened to her that her picture shows beyond her plan: holes and the water in her hold. */
function damageKey(b) {
  let k = `${Math.round(Math.min(1, b.floodFrac) * 16)}|`;
  for (const h of b.holes) k += `${h.id}${h.below ? (h.patched ? 'p' : 'b') : ''},`;
  return k;
}

/**
 * Her picture: her plan with its holes and flooding, each shape outlined in a
 * darker colour of its own ramp. Her deck (`cv`) and her rig (`top`) are
 * kept apart, so her guns can go between them.
 */
/**
 * Where a ball struck her and didn't let the sea in, painted over her plan,
 * shaped a little differently for every strike (by the hole's own number):
 * the ragged gap it smashed through her rail, and broken pieces of plank
 * thrown about her deck the way the ball went. A ball buried in her side shows as the black ball
 * itself in a ring of crushed planking, cracks running out from it.
 */
function scar(h, art, gw, gh, layer, set, cell) {
  const px = 1 / art;
  const rnd = (n) => hash(h.id, n, 41);
  const side = Math.sign(h.y) || 1;
  // The way the ball went (inboard), and along her side at the strike.
  let ux = h.dx || 0;
  let uy = h.dy || -side;
  const ul = Math.hypot(ux, uy) || 1;
  ux /= ul;
  uy /= ul;
  const [ci, cj] = cell(h.x, h.y);
  const reach = Math.ceil(3.8 * art) + 1;
  const look = scarLook(h, rnd, ux, uy, side, px);
  for (let j = Math.max(1, cj - reach); j <= Math.min(gh - 2, cj + reach); j++) {
    for (let i = Math.max(1, ci - reach); i <= Math.min(gw - 2, ci + reach); i++) {
      const k = j * gw + i;
      if (layer[k] !== LAYER.hull && layer[k] !== LAYER.fitting) continue;
      const dx = PLAN.x0 + (i - 0.5) / art - h.x;
      const dy = PLAN.y0 + (j - 0.5) / art - h.y;
      if (h.lodged) {
        const d = Math.hypot(dx, dy);
        const a = Math.atan2(dy, dx);
        const r = Math.max(0.32, 1.3 * px);
        if (d < r) set(k, 'iron', d > r - px * 0.9 ? 0 : dx + dy < -0.35 * r ? 3 : 1);
        else if (d < r + Math.max(0.3, px * 1.2)) set(k, 'wood', 1);
        else if (d < 1.4 && Math.abs(Math.sin(a * 2.5 + h.id)) < 0.08 + 0.6 * px / d) set(k, 'wood', 2);
        continue;
      }
      const q = look(dx, dy);
      if (q) set(k, q[0], q[1]);
    }
  }
}

/**
 * A piece of broken plank: a rectangle `len` by `wid` at (x, y) in the
 * strike's frame turned `ang`, dark-edged and lit along one side, its ends splintered.
 * Gives the tone at (dx, dy), or -1 off it.
 */
function plankAt(pc, dx, dy, px) {
  const c = pc.cos ??= Math.cos(pc.ang);
  const s = pc.sin ??= Math.sin(pc.ang);
  const u = (dx - pc.x) * c + (dy - pc.y) * s;
  const v = -(dx - pc.x) * s + (dy - pc.y) * c;
  const hl = pc.len / 2;
  const hw = Math.max(pc.wid / 2, px * 0.55);
  if (Math.abs(v) > hw) return -1;
  // A splintered end: ragged, a point or two longer on one side than the other.
  const jag = (Math.sin(v * 9 + pc.seed * 7) * 0.5 + 0.5) * Math.min(0.3, pc.len * 0.25);
  if (Math.abs(u) > hl - (u > 0 ? jag : 0.3 * jag)) return -1;
  // A dark edge all round, and its upper face catching the light along one side.
  if (hw > px * 1.4 && (Math.abs(v) > hw - px || Math.abs(u) > hl - jag - px)) return 1;
  if (hw > px * 2.4 && v < -hw + px * 2) return Math.min(6, pc.tone + 2);
  return pc.tone;
}

/**
 * How one strike looks: a function from (dx, dy), the offset from where the
 * ball struck, to [ramp, tone] or null.
 */
function scarLook(h, rnd, ux, uy, side, px) {
  const inb = (t, a) => [ux * t - uy * a, uy * t + ux * a]; // t inboard along the ball's way, a across it
  const pieces = [];
  // Strewn pieces of plank, flung inboard along the ball's way, each lying its own way.
  const strew = (n, t0, t1, l0, l1, w0, w1, splay) => {
    for (let q = 0; q < n; q++) {
      const t = t0 + (t1 - t0) * rnd(10 + q);
      const [x, y] = inb(t, (rnd(20 + q) - 0.5) * (0.5 + splay * t));
      pieces.push({ x, y, ang: Math.atan2(uy, ux) + (rnd(30 + q) - 0.5) * 2.4, len: l0 + (l1 - l0) * rnd(40 + q), wid: w0 + (w1 - w0) * rnd(50 + q), tone: rnd(60 + q) > 0.4 ? 2 : 3, seed: rnd(70 + q) });
    }
  };
  const scale = 0.85 + 0.4 * rnd(1);
  // Breach: a ragged gap punched through her rail, two broken plank ends left
  // bent in at its sides, and splinters strewn across her deck.
  const big = Math.max(0.7, 2.2 * px) * scale;
  for (const e of [-1, 1]) {
    const [x, y] = inb(0.15, e * big * 0.95);
    pieces.push({ x, y, ang: Math.atan2(uy, ux) + e * (1.1 + 0.3 * rnd(6 + e)), len: 0.7 + 0.4 * rnd(7 + e), wid: 0.26, tone: 3, seed: rnd(8 + e) });
  }
  strew(3 + Math.floor(rnd(5) * 4), 0.9, 3.2, 0.5, 1.3, 0.2, 0.32, 0.35);
  return (dx, dy) => {
    for (const pc of pieces) {
      const t = plankAt(pc, dx, dy, px);
      if (t >= 0) return ['wood', t];
    }
    const d = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx);
    const edge = big * (0.8 + 0.2 * Math.cos(5 * a + h.id) + 0.12 * Math.cos(9 * a + h.id * 2));
    if (d < edge * 0.75) return ['wood', 0];
    if (d < edge) return ['wood', 1];
    return null;
  };
}

function shipSprite(team, art, bin, b, struck) {
  const base = basePlan(team, art, bin, b, struck);
  const key = `${base.key}#${damageKey(b)}`;
  let sp = sprites.get(key);
  if (sp) {
    sprites.delete(key);
    sprites.set(key, sp);
    return sp;
  }
  const { gw, gh } = base;
  const n = gw * gh;
  const ramp = base.ramp.slice();
  const tone = base.tone.slice();
  const layer = base.layer;
  const part = base.part;
  const fix = new Uint8Array(n); // painted already in its final tone: no outline
  const set = (k, r, t) => { ramp[k] = RID[r]; tone[k] = t; fix[k] = 1; };
  const cell = (lx, ly) => [Math.floor((lx - PLAN.x0) * art + 1), Math.floor((ly - PLAN.y0) * art + 1)];
  // Water in her hold comes up over her deck as she floods: a pool in her waist
  // that spreads the deeper it is, darker where it's deep, with her boards
  // darkened by the wet just beyond its edge and a glint here and there. Painted
  // at the sixteenth her picture is kept for (`damageKey`), so it's the same picture whenever it's made.
  const flood = Math.round(Math.min(1, b.floodFrac) * 16) / 16;
  if (flood > 0.03) {
    const wood = RID.wood;
    const lim = flood * 1.05;
    const wet = 0.06;
    for (let j = 1; j < gh - 1; j++) {
      const ly = PLAN.y0 + (j - 0.5) / art;
      for (let i = 1; i < gw - 1; i++) {
        const k = j * gw + i;
        if (layer[k] !== LAYER.hull || (part[k] !== 0 && part[k] !== 2) || ramp[k] !== wood || tone[k] < 3) continue;
        const lx = PLAN.x0 + (i - 0.5) / art;
        const d = lim - floodsAt(lx, ly);
        if (d < -wet) continue;
        if (d < 0) set(k, 'wood', tone[k] - 1);
        else if (hash(i, j, 77) < 0.015) set(k, 'sea', 5);
        else set(k, 'sea', d > 0.16 ? 2 : 3);
      }
    }
  }
  // Holes: shot holes above water splintered; below it, open leaks dark, patched ones boarded over.
  for (const h of b.holes) {
    if (!h.below) {
      scar(h, art, gw, gh, layer, set, cell);
      continue;
    }
    const r = h.patched ? Math.max(1.2 / art, h.size * 0.75) : Math.max(1.3 / art, 0.25 + 0.15 * h.size);
    const [ci, cj] = cell(h.x, h.y);
    const reach = Math.ceil(r * art * 1.4) + 1;
    const tilt = (h.id % 5) * 0.15 - 0.3;
    const px = 1 / (r * art);
    for (let j = Math.max(1, cj - reach); j <= Math.min(gh - 2, cj + reach); j++) {
      for (let i = Math.max(1, ci - reach); i <= Math.min(gw - 2, ci + reach); i++) {
        const k = j * gw + i;
        if (layer[k] !== LAYER.hull && layer[k] !== LAYER.fitting) continue;
        const dx = PLAN.x0 + (i - 0.5) / art - h.x;
        const dy = PLAN.y0 + (j - 0.5) / art - h.y;
        if (h.below && h.patched) {
          const u = (dx * Math.cos(tilt) + dy * Math.sin(tilt)) / r;
          const v = (-dx * Math.sin(tilt) + dy * Math.cos(tilt)) / r;
          if (Math.abs(u) > 1 || Math.abs(v) > 0.65) continue;
          const rim = Math.abs(u) > 1 - px || Math.abs(v) > 0.65 - px;
          const nail = r * art >= 4 && Math.abs(Math.abs(u) - 0.75) < 0.6 * px && Math.abs(Math.abs(v) - 0.4) < 0.6 * px;
          if (nail) set(k, 'ink', 0);
          else set(k, 'wood', rim ? 3 : 5);
          continue;
        }
        // Open: a small round hole, the sea welling in it, a dark lip of broken planking round it.
        const d = Math.hypot(dx, dy) / r;
        if (d < 0.6) set(k, 'sea', 0);
        else if (d < 1) set(k, 'sea', 2);
        else if (d < 1 + 1.2 * px) set(k, 'wood', 0);
      }
    }
  }
  // Colour and outline: the upper of two shapes gets a darker edge from its own ramp.
  const cv = new Uint32Array(n);
  const top = new Uint32Array(n);
  for (let j = 1; j < gh - 1; j++) {
    for (let i = 1; i < gw - 1; i++) {
      const k = j * gw + i;
      const L = layer[k];
      if (!L) continue;
      let t = tone[k];
      if (!fix[k]) {
        const pk = part[k];
        const edge = (nb) => {
          const M = layer[nb];
          return M < L || (M === L && part[nb] !== pk && part[nb] < pk);
        };
        if (edge(k - 1) || edge(k + 1) || edge(k - gw) || edge(k + gw)) t = art >= 1.2 ? t - 2 : t - 1;
      }
      const W = WORDS[ramp[k]];
      const col = W[Math.max(0, Math.min(W.length - 1, t))];
      if (L <= LAYER.fitting) cv[k] = col;
      else top[k] = col;
    }
  }
  sp = { key, base, w: gw, h: gh, cv: canvasOf(cv, gw, gh), top: canvasOf(top, gw, gh), hull: base.hull, rig: base.rig };
  sprites.set(key, sp);
  spritePixels += n * 2;
  for (const [k, old] of sprites) {
    if (spritePixels <= SPRITE_BUDGET) break;
    dropSprite(k, old);
  }
  return sp;
}

// ---------------------------------------------------------------- the guns

// A gun's own frame: u runs outboard along the barrel, v across it; the
// trunnions sit at (0, 0), which is the gun's place on her deck.
const GUN = { u0: -2.65, u1: 3.55, v0: -2.15, v1: 2.15 }; // room all round for her to lean up the screen
const RECOIL = 1.1; // units the gun leaps back inboard when she fires
const WRECK_INBOARD = 1.2; // units a dismounted gun lies inboard of her port, at least
const TRAIN_RATE = 1.5;  // how briskly the gun crews train round toward the enemy (fraction a second, eased)
const TRAIN_REACH = 1.3; // they start training on an enemy this many times the guns' longest range off

/** Half the width of the barrel at u: thick at the breech, tapering, swelling again at the muzzle. */
function barrelHalf(u) {
  if (u > 2.6) return 0;
  if (u > 2.1) return 0.52;                       // the muzzle swell
  if (u > -1.15) return 0.6 - ((u + 1.15) / 3.25) * 0.17;
  if (u > -1.38) return 0.2;                      // the neck of the cascabel
  return 0;
}

// A gun on her carriage is modelled in the round (z up from the deck) and
// seen from a little way off the vertical, from the bottom of the screen,
// as the men are seen, though leaning back far less: so the side of her
// carriage and her trucks toward the viewer show. Being painted in her own
// frame and drawn turned, each picture leans for the heading its sun bin
// stands for (the sun stays put on the screen, so the bin gives the heading).
const GUN_TILT = 0.45;            // how far up the screen a unit of height lifts her (the men: all of it)
const GUN_Z = 0.95;               // height of the barrel's axis, at the trunnions, above the deck
const GUN_TOP = 1.6;              // nothing of her stands higher
const TRUCKS = [[0.6, 0.36], [-0.75, 0.3]]; // u of each axletree and the radius of its trucks: the fore pair larger
const TRUCK_V = [0.92, 1.16];     // the trucks run on the axletrees' ends, between these |v|
const CHEEK_V = [0.6, 0.9];       // each cheek, a thick red plank on edge, between these |v|
const CHEEK = { u0: -1.05, u1: 0.95, z0: 0.2 };
// All of her stands within this box of u and |v| (the cascabel's knob to the muzzle, truck to truck),
// a hair over, so a sight line that never enters it needs no looking along.
const GUN_BOX = { u0: -1.9, u1: 2.65, v: 1.2 };

/** How high her cheeks stand at u: in steps, highest forward where the trunnions bed into them. */
function cheekTop(u) {
  return u > -0.15 ? GUN_Z : u > -0.6 ? 0.76 : 0.58;
}

/**
 * What of a gun stands at (u, v, z) in her frame, z up from her deck: null,
 * or [ramp, part, nu, nv, nz, mark], the outward normal of the surface it's
 * nearest, and a mark for a darker band or the like (0 none).
 */
function gunSolid(u, v, z) {
  const av = Math.abs(v);
  const side = Math.sign(v) || 1;
  const dz = z - GUN_Z;
  // The barrel, a tapering cylinder lying along u, its muzzle a dark bore.
  const hw = barrelHalf(u);
  const rr = Math.hypot(v, dz);
  if (hw > 0 && rr < hw) {
    if (2.6 - u < hw - rr) return ['iron', 1, 1, 0, 0, rr < 0.26 ? 2 : 0];
    let mark = 0;
    for (const r of [-0.75, 0.35, 2.1]) if (Math.abs(u - r) < 0.06) mark = 1;
    return ['iron', 1, 0, v / (rr || 1), dz / (rr || 1), mark];
  }
  // The cascabel, the knob at her breech.
  const cu = u + 1.55;
  const cr = Math.hypot(cu, v, dz);
  if (cr < 0.3) return ['iron', 1, cu / cr, v / cr, dz / cr, 0];
  // Her trunnions and their iron capsquares, over the cheeks.
  if (av < CHEEK_V[1] && av > hw - 0.05 && Math.hypot(u, dz) < 0.16) {
    const t = Math.hypot(u, dz) || 1;
    return ['iron', 2, u / t, 0, dz / t, 0];
  }
  // The trucks: solid wooden wheels on the ends of the axletrees, an iron linchpin at each hub.
  if (av > TRUCK_V[0] && av < TRUCK_V[1]) {
    for (const [tu, r] of TRUCKS) {
      const du = u - tu;
      const dw = z - r;
      const d = Math.hypot(du, dw);
      if (d >= r) continue;
      const tread = r - d;
      const outer = TRUCK_V[1] - av;
      const inner = av - TRUCK_V[0];
      if (tread < Math.min(outer, inner)) return ['wood', 3, du / d, 0, dw / d, 0];
      const mark = d < 0.08 ? 2 : d > r * 0.72 ? 1 : 0;
      return ['wood', 3, 0, outer < inner ? side : -side, 0, mark];
    }
  }
  // The axletrees, square timbers across under her cheeks.
  for (const [tu, r] of TRUCKS) {
    const du = u - tu;
    if (Math.abs(du) < 0.13 && av < TRUCK_V[0] + 0.02 && z > r - 0.13 && z < r + 0.12) {
      const f = [[0.13 - du, 1, 0, 0], [0.13 + du, -1, 0, 0], [r + 0.12 - z, 0, 0, 1], [TRUCK_V[0] + 0.02 - av, 0, side, 0]];
      f.sort((a, b) => a[0] - b[0]);
      return ['wood', 4, f[0][1], f[0][2], f[0][3], 0];
    }
  }
  // The cheeks: stepped, on edge either side of her bed.
  if (av > CHEEK_V[0] && av < CHEEK_V[1] && u > CHEEK.u0 && u < CHEEK.u1 && z > CHEEK.z0 && z < cheekTop(u)) {
    const f = [[cheekTop(u) - z, 0, 0, 1], [CHEEK_V[1] - av, 0, side, 0], [av - CHEEK_V[0], 0, -side, 0],
      [CHEEK.u1 - u, 1, 0, 0], [u - CHEEK.u0, -1, 0, 0]];
    if (u > -0.15 && z > cheekTop(-0.2)) f.push([u + 0.15, -1, 0, 0]);
    if (u > -0.6 && z > cheekTop(-0.7)) f.push([u + 0.6, -1, 0, 0]);
    f.sort((a, b) => a[0] - b[0]);
    return ['red', 5, f[0][1], f[0][2], f[0][3], 0];
  }
  // The bed between them, planked across.
  if (av < CHEEK_V[0] && u > CHEEK.u0 + 0.05 && u < 0.8 && z > 0.28 && z < 0.42) {
    return ['wood', 6, 0, 0, 1, (((u + 2) * 2.2) % 1) < 0.2 ? 1 : 0];
  }
  return null;
}

/** The tone of a gun's surface: lit by how squarely it faces the sun (`lit`, -1 to 1), darker where marked. */
function gunTone(ramp, lit, mark) {
  if (ramp === 'iron') {
    if (mark === 2) return 0;
    const t = lit > 0.93 ? 4 : lit > 0.7 ? 3 : lit > 0.3 ? 2 : 1;
    return mark ? Math.max(1, t - 1) : t;
  }
  if (ramp === 'red') return lit > 0.7 ? 3 : lit > 0.3 ? 2 : 1;
  if (mark === 2) return 1;
  const t = lit > 0.7 ? 4 : lit > 0.35 ? 3 : lit > 0 ? 2 : 1;
  return mark ? t - 1 : t;
}

/**
 * A gun knocked clean off her carriage, the carriage thrown over on its back:
 * seen from above and a little to one side, its bed's underside and red
 * cheeks, the axletrees across it and all four trucks up in the air (the near
 * pair larger, the far pair beyond the bed), with the barrel rolled half under
 * it. Each truck is a flat wheel turned on edge and seen in perspective: its
 * outer face an ellipse (iron tyre, wooden spokes, iron hub), and behind it
 * the width of its tread, the iron tyre, running back toward the carriage.
 * [ramp, tone, layer] or null.
 */
const WRECK_WHEELS = [[-0.75, -1.0, 0.44, -1], [0.6, -1.0, 0.44, -1], [-0.75, 0.92, 0.36, 1], [0.6, 0.92, 0.36, 1]]; // u, v of each outer face, radius, which way it faces
const WHEEL_SQUASH = 0.55; // how far round the wheel's face is turned toward us
const WHEEL_TREAD = 0.24;  // units of tread showing behind the face

function wreckMat(u, v, art, su, sv) {
  const px = 1 / art;
  for (const [wu, wv, r, out] of WRECK_WHEELS) {
    const L = out < 0 ? 5 : 4; // the near pair over the far
    const ru = r;
    const rv = r * WHEEL_SQUASH;
    const du = (u - wu) / ru;
    if (Math.abs(du) >= 1) continue;
    // Its face: tyre round the edge, hub in the middle, spokes between.
    const fv = (v - wv) / rv;
    const d = Math.hypot(du, fv);
    if (d < 1) {
      const edge = Math.min(Math.abs(1 - Math.abs(du)) * ru, (Math.sqrt(1 - du * du) - Math.abs(fv)) * rv);
      if (edge < Math.max(px * 0.9, 0.07)) return ['iron', 1, L];
      if (Math.hypot(du * ru, fv * rv) < Math.max(px * 0.8, 0.09)) return ['iron', 2, L];
      const a = Math.atan2(fv, du);
      if (Math.abs(Math.sin(a * 3)) < 0.3) return ['wood', 2, L];
      return ['wood', 4, L];
    }
    // Its tread, the face swept back toward the carriage: the iron tyre, catching the sun on one side.
    const h = rv * Math.sqrt(1 - du * du);
    const inner = wv - out * WHEEL_TREAD;
    if (v > Math.min(wv, inner) - h && v < Math.max(wv, inner) + h) return ['iron', du * su > 0.35 ? 3 : 2, L];
  }
  // The axletrees, right across her upturned bed to the wheels at either end.
  if ((Math.abs(u + 0.75) < 0.14 || Math.abs(u - 0.6) < 0.14) && Math.abs(v + 0.03) < 0.9) return ['wood', 1, 3];
  if (u > -1.05 && u < 0.95 && Math.abs(v + 0.03) < 0.7) {
    if (Math.abs(v + 0.03) > 0.45) return ['red', v * sv > 0 ? 3 : 2, 2];
    return ['wood', (((u + 2) * 2.2) % 1) < 0.2 ? 2 : 3, 2];
  }
  const hw = barrelHalf(u) * 0.85;
  if (Math.abs(v - 0.25) < hw) return ['iron', u > 2.45 ? 0 : (v - 0.25) * sv > 0 ? 2 : 1, 1];
  if (Math.hypot(u + 1.55, v - 0.25) < 0.26) return ['iron', 1, 1];
  return null;
}

const guns = new Map(); // `${art}|${bin}|${wrecked}` -> { cv, shadow, w, h }, the longest unused first
const feet = new Map(); // art -> where a working gun stands on her deck, seen straight down (the same for every bin)

/**
 * What a working gun covers of the deck at `art` pixels a unit, seen straight
 * down: her shadow, whatever the sun bin, so worked out once a level.
 */
function gunFoot(art, gw, gh) {
  let foot = feet.get(art);
  if (foot) return foot;
  foot = new Uint8Array(gw * gh);
  const dz = Math.min(0.04, 0.35 / (art * GUN_TILT));
  for (let j = 1; j < gh - 1; j++) {
    const v = GUN.v0 + (j - 0.5) / art;
    if (Math.abs(v) > GUN_BOX.v) continue;
    for (let i = 1; i < gw - 1; i++) {
      const u = GUN.u0 + (i - 0.5) / art;
      if (u < GUN_BOX.u0 || u > GUN_BOX.u1) continue;
      for (let z = 0; z < GUN_TOP; z += dz) if (gunSolid(u, v, z)) { foot[j * gw + i] = 1; break; }
    }
  }
  if (feet.size >= 24) feet.delete(feet.keys().next().value);
  feet.set(art, foot);
  return foot;
}

/**
 * Keep a picture (`cv` and its `shadow`) in a cache of at most `max`, the
 * longest unused thrown out to make room and its canvases recycled.
 */
function keep(cache, key, sp, max) {
  if (cache.size >= max) {
    const [oldest, old] = cache.entries().next().value;
    cache.delete(oldest);
    retire(old.cv);
    retire(old.shadow);
  }
  cache.set(key, sp);
}

/**
 * A gun painted at `art` pixels a unit, lit for sun bin `bin` in its own
 * frame, outlined in its own darker colours. A working gun is seen leaning
 * (`gunSolid`): each pixel looks down its sight line, from above and from the
 * bottom of the screen, and shows the first thing of her it meets. Her shadow
 * is what she covers of the deck, seen straight down.
 */
function gunSprite(art, bin, wrecked) {
  const key = `${art}|${bin}|${wrecked ? 1 : 0}`;
  let sp = guns.get(key);
  if (sp) {
    guns.delete(key);
    guns.set(key, sp);
    return sp;
  }
  const sun = sunOf(bin);
  const gw = Math.ceil((GUN.u1 - GUN.u0) * art) + 2;
  const gh = Math.ceil((GUN.v1 - GUN.v0) * art) + 2;
  const n = gw * gh;
  const ramp = new Uint8Array(n);
  const tone = new Int8Array(n);
  const layer = new Uint8Array(n);
  const part = new Uint8Array(n);
  const near = new Float32Array(n);
  const foot = wrecked ? new Uint8Array(n) : gunFoot(art, gw, gh);
  // Up the screen, in her frame, for the heading this bin stands for.
  const h = SUN.angle - (bin / BINS) * Math.PI * 2;
  const eu = -Math.sin(h) * GUN_TILT;
  const ev = -Math.cos(h) * GUN_TILT;
  const sx = sun.x * SUN_FLAT;
  const sy = sun.y * SUN_FLAT;
  const dz = Math.min(0.04, 0.35 / (art * GUN_TILT));
  // How far her sight line runs across u and v, from the deck up to her highest point.
  const ru = GUN_TOP * eu;
  const rv = GUN_TOP * ev;
  for (let j = 1; j < gh - 1; j++) {
    for (let i = 1; i < gw - 1; i++) {
      const u = GUN.u0 + (i - 0.5) / art;
      const v = GUN.v0 + (j - 0.5) / art;
      const k = j * gw + i;
      if (wrecked) {
        const q = wreckMat(u, v, art, sun.x, sun.y);
        if (!q) continue;
        ramp[k] = RID[q[0]];
        tone[k] = q[1];
        layer[k] = q[2];
        foot[k] = 1;
        continue;
      }
      // A sight line that passes wide of her sees nothing of her.
      if (Math.max(u, u - ru) < GUN_BOX.u0 || Math.min(u, u - ru) > GUN_BOX.u1) continue;
      if (Math.min(v, v - rv) > GUN_BOX.v || Math.max(v, v - rv) < -GUN_BOX.v) continue;
      for (let z = GUN_TOP; z > 0; z -= dz) {
        const q = gunSolid(u - z * eu, v - z * ev, z);
        if (!q) continue;
        const [r, pt, nu, nv, nz, mark] = q;
        ramp[k] = RID[r];
        tone[k] = gunTone(r, nu * sx + nv * sy + nz * SUN_UP, mark);
        layer[k] = 1;
        part[k] = pt;
        near[k] = z * (1 + GUN_TILT * GUN_TILT) - ((u * eu + v * ev));
        break;
      }
    }
  }
  const pix = new Uint32Array(n);
  const sh = new Uint32Array(n);
  for (let k = 0; k < n; k++) {
    if (foot[k]) sh[k] = SHADOW;
    const L = layer[k];
    if (!L) continue;
    let t = tone[k];
    for (const nb of [k - 1, k + 1, k - gw, k + gw]) {
      // An edge: beside nothing, or (close enough to see her parts) beside another part lying further off.
      const edge = wrecked ? layer[nb] < L : !layer[nb] || (art >= 5 && part[nb] !== part[k] && near[nb] < near[k] - 0.2);
      if (edge) { t = art >= 1.5 ? Math.min(t - 2, 1) : t - 1; break; }
    }
    const W = WORDS[ramp[k]];
    pix[k] = W[Math.max(0, Math.min(W.length - 1, t))];
  }
  sp = { cv: canvasOf(pix, gw, gh), shadow: canvasOf(sh, gw, gh), w: gw, h: gh };
  keep(guns, key, sp, 400);
  return sp;
}

/** How far back inboard a gun stands, 0 to 1: she leaps back as she fires, and her crew run her out again. */
function recoil(g) {
  const age = g.firedAge;
  if (!g.working || !(age < 2.2)) return 0;
  if (age < 0.06) return age / 0.06;
  if (age < 0.9) return 1;
  const t = (age - 0.9) / 1.3;
  return 1 - t * t * (3 - 2 * t);
}

// Her ensign, flying from the staff over her taffrail and streaming aft, its
// folds rippling out along it. Drawn every frame from one of a few pictures
// of the flutter, like the guns, since her plan is painted once and kept.
const ENSIGN = { x: -17.35, len: 3.3, half: 0.75, frames: 8, beat: 0.6 }; // staff in her frame; units; s for one ripple
const ENS = { u0: -0.4, u1: 3.9, v0: -1.6, v1: 1.6 };

/** What her ensign shows at (u, v), u aft from the staff, at `phase` of its flutter: [ramp, tone, layer] or null. */
function ensignMat(u, v, art, phase, sx, sy, ramp) {
  const px = 1 / art;
  // The staff and its gilt truck.
  if (Math.hypot(u, v) < Math.max(px * 0.6, 0.2)) return ['gold', 2, 2];
  if (u < 0.05 || u > ENSIGN.len) return null;
  const t = u / ENSIGN.len;
  const w = u * 2.3 - phase;
  // Free at the fly, it swings further across the further it is from the staff.
  const mid = 0.45 * t * Math.sin(w);
  const half = Math.max(px * 0.6, ENSIGN.half * (1 - 0.2 * t) * (0.7 + 0.3 * Math.abs(Math.cos(w))));
  const off = v - mid;
  if (Math.abs(off) > half) return null;
  // Each fold is lit as it turns to the sun, ragged a little at the fly.
  if (t > 0.9 && hash(Math.floor(u * 6), Math.floor(v * 6), 3) > 0.6) return null;
  const lean = Math.cos(w) * (sy >= 0 ? 1 : -1) - sx * 0.3;
  return [ramp, lean > 0.4 ? 3 : lean < -0.4 ? 1 : 2, 1];
}

// Her pennant, the long narrow streamer flying from the mainmast head: it
// tapers to a point and ripples along its length as the ensign does.
const PENNANT = { len: 4.2, frames: 8, beat: 0.5 }; // units from the masthead; s for one ripple
const PEN = { u0: -0.2, u1: 4.5, v0: -1, v1: 1 };
// A ship's boat flies a shorter one from a little staff at her transom, quicker in its flutter for her pace.
const BOAT_PENNANT = { len: 2.9, frames: 8, beat: 0.35, staff: 0.15 };
const BOAT_PEN = { u0: -0.3, u1: 3.2, v0: -0.8, v1: 0.8 };

/**
 * What her pennant shows at (u, v), u aft from the masthead, at `phase` of its
 * flutter: [ramp, tone, layer] or null. `len` is how long it is.
 */
function pennantMat(u, v, art, phase, sx, sy, ramp, len = PENNANT.len) {
  const px = 1 / art;
  if (u < 0 || u > len) return null;
  const t = u / len;
  const w = u * 2.6 - phase;
  const mid = 0.38 * t * Math.sin(w);
  const half = Math.max(px * 0.6, (0.4 * (1 - t) + 0.05) * (0.75 + 0.25 * Math.abs(Math.cos(w))));
  if (Math.abs(v - mid) > half) return null;
  const lean = Math.cos(w) * (sy >= 0 ? 1 : -1) - sx * 0.3;
  return [ramp, (t < 0.5 ? 3 : 2) + (lean > 0.5 ? 1 : lean < -0.5 ? -1 : 0), 1];
}

/** The boat's pennant, and its staff with a gilt truck where it's made fast. */
function boatPennantMat(u, v, art, phase, sx, sy, ramp) {
  if (Math.hypot(u, v) < Math.max(0.6 / art, BOAT_PENNANT.staff)) return ['gold', 2, 2];
  return pennantMat(u, v, art, phase, sx, sy, ramp, BOAT_PENNANT.len);
}

const ENSIGN_FLAG = { key: 'e', mat: ensignMat, box: ENS, frames: ENSIGN.frames };
const PENNANT_FLAG = { key: 'p', mat: pennantMat, box: PEN, frames: PENNANT.frames };
const BOAT_FLAG = { key: 'b', mat: boatPennantMat, box: BOAT_PEN, frames: BOAT_PENNANT.frames };
const ensigns = new Map(); // `${kind}|${art}|${bin}|${ramp}|${frame}` -> { cv, shadow }, the longest unused first
onShortage(() => {
  guns.clear();
  ensigns.clear();
});

/** Her ensign or pennant (`flag`) painted at `art` pixels a unit for sun bin `bin`, in colour `ramp`, at `frame` of its flutter. */
function ensignSprite(art, bin, ramp, frame, flag = ENSIGN_FLAG) {
  const key = `${flag.key}|${art}|${bin}|${ramp}|${frame}`;
  let sp = ensigns.get(key);
  if (sp) {
    ensigns.delete(key);
    ensigns.set(key, sp);
    return sp;
  }
  const sun = sunOf(bin);
  const phase = (frame / flag.frames) * TAU;
  const B = flag.box;
  const gw = Math.ceil((B.u1 - B.u0) * art) + 2;
  const gh = Math.ceil((B.v1 - B.v0) * art) + 2;
  const n = gw * gh;
  const rid = new Uint8Array(n);
  const tone = new Int8Array(n);
  const layer = new Uint8Array(n);
  for (let j = 1; j < gh - 1; j++) {
    for (let i = 1; i < gw - 1; i++) {
      // u runs aft, so the picture's x runs the other way to hers.
      const q = flag.mat(B.u1 - (i - 0.5) / art, B.v0 + (j - 0.5) / art, art, phase, sun.x, sun.y, ramp);
      if (!q) continue;
      const k = j * gw + i;
      rid[k] = RID[q[0]];
      tone[k] = q[1];
      layer[k] = q[2];
    }
  }
  const pix = new Uint32Array(n);
  const sh = new Uint32Array(n);
  for (let k = 0; k < n; k++) {
    const L = layer[k];
    if (!L) continue;
    let t = tone[k];
    for (const nb of [k - 1, k + 1, k - gw, k + gw]) {
      if (layer[nb] < L) { t = art >= 1.5 ? Math.min(t - 2, 1) : t - 1; break; }
    }
    const W = WORDS[rid[k]];
    pix[k] = W[Math.max(0, Math.min(W.length - 1, t))];
    sh[k] = SHADOW;
  }
  sp = { cv: canvasOf(pix, gw, gh), shadow: canvasOf(sh, gw, gh) };
  keep(ensigns, key, sp, 600);
  return sp;
}

/**
 * A ship's boat's pennant in her side's colours (`team`), its staff at `u`
 * along her (from her middle, + toward the bow), she at (x, y) on the canvas
 * heading `rot`, `p` CSS pixels a pixel of art, at `art` pixels a unit;
 * `time` (seconds) sets its flutter.
 */
export function drawBoatPennant(ctx, team, u, { x, y, rot, p, art, time }) {
  if (art < 1) return;
  const frame = Math.floor((time / BOAT_PENNANT.beat) * BOAT_PENNANT.frames) % BOAT_PENNANT.frames;
  const T = TEAMS[team] ?? TEAMS.player;
  const ps = ensignSprite(art, sunBin(rot), T.team, (frame + BOAT_PENNANT.frames) % BOAT_PENNANT.frames, BOAT_FLAG);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(p, p);
  ctx.drawImage(ps.cv, (u - BOAT_PEN.u1) * art - 1, BOAT_PEN.v0 * art - 1);
  ctx.restore();
}

// ---------------------------------------------------------------- little pictures drawn upright

/** A small picture from rows of letters, each letter a colour from `cols` ('.' for nothing). */
function gridSprite(rows, cols) {
  const w = rows[0].length;
  const h = rows.length;
  const pix = new Uint32Array(w * h);
  rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') pix[j * w + i] = word(cols[ch]); }));
  return { cv: canvasOf(pix, w, h), w, h };
}

/** Little round balls with an ink rim, lit upper left: `balls` are [x, y, r] in pixels from the middle, `links` lines between. */
function ballSprite(balls, ramp, links = []) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y, r] of balls) {
    x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r);
    x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r);
  }
  x0 = Math.floor(x0) - 2;
  y0 = Math.floor(y0) - 2;
  const w = Math.ceil(x1) - x0 + 2;
  const h = Math.ceil(y1) - y0 + 2;
  const fill = new Int8Array(w * h).fill(-1);
  for (const [ax, ay, bx, by] of links) {
    const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1);
    for (let t = 0; t <= n; t++) fill[Math.floor(ay + ((by - ay) * t) / n - y0) * w + Math.floor(ax + ((bx - ax) * t) / n - x0)] = 1;
  }
  for (const [bx, by, r] of balls) {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const dx = i + x0 + 0.5 - bx;
        const dy = j + y0 + 0.5 - by;
        if (dx * dx + dy * dy > r * r) continue;
        const lit = (-dx - dy) / (r * 1.41);
        fill[j * w + i] = lit > 0.35 ? 3 : lit > -0.3 ? 2 : 1;
      }
    }
  }
  const pix = new Uint32Array(w * h);
  const rim = word(R.ink[0]);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      if (fill[k] >= 0) { pix[k] = word(ramp[Math.min(ramp.length - 1, fill[k])]); continue; }
      const near = (i > 0 && fill[k - 1] >= 0) || (i < w - 1 && fill[k + 1] >= 0) || (j > 0 && fill[k - w] >= 0) || (j < h - 1 && fill[k + w] >= 0);
      if (near) pix[k] = rim;
    }
  }
  return { cv: canvasOf(pix, w, h), w, h };
}

const WHITE_BALL = [R.white[2], R.white[4], R.white[5], R.white[5]];
const GREEN_BALL = [R.green[0], R.green[1], R.green[2], R.green[2]];
const CHAIN_BALL = [R.dusk[1], R.dusk[2], R.dusk[3], R.white[3]];
/** What a loaded gun has in her, as a mark over her (small and large): a round ball, a cluster of grape, or chain. */
const MARKS = {
  round: [ballSprite([[0, 0, 1.6]], WHITE_BALL), ballSprite([[0, 0, 2.6]], WHITE_BALL)],
  grape: [ballSprite([[-1.3, -0.8, 1.1], [1.3, -0.8, 1.1], [0, 1.4, 1.1]], GREEN_BALL),
    ballSprite([[-2, -1.2, 1.7], [2, -1.2, 1.7], [0, 2, 1.7]], GREEN_BALL)],
  chain: [ballSprite([[-2, 0, 1.2], [2, 0, 1.2]], CHAIN_BALL, [[-2, 0, 2, 0]]), ballSprite([[-3, 0, 1.9], [3, 0, 1.9]], CHAIN_BALL, [[-3, 0, 3, 0]])],
};

/** A red cross over a smashed pump or a mast shot away. */
const XMARK = gridSprite([
  'oo...oo',
  'oRo.oRo',
  '.oRoRo.',
  '..oRo..',
  '.oRoRo.',
  'oRo.oRo',
  'oo...oo',
], { o: R.ink[0], R: R.red[2] });

const STAR_COLS = { o: R.fire[1], Y: R.gold[2], W: R.gold[3] };
/** Sparks where blades meet, in three beats. */
const SPARKS = [
  gridSprite(['..o..', '.oYo.', 'oYWYo', '.oYo.', '..o..'], STAR_COLS),
  gridSprite(['...o...', '...Y...', '..oWo..', 'oYWWWYo', '..oWo..', '...Y...', '...o...'], STAR_COLS),
  gridSprite(['o.....o', '.Y...Y.', '..oWo..', '...W...', '..oWo..', '.Y...Y.', 'o.....o'], STAR_COLS),
];
/** The burst where a man is struck down. */
const BURST = gridSprite([
  '....o....',
  '...oYo...',
  'o..oWo..o',
  '.ooYWYoo.',
  'oYWWWWWYo',
  '.ooYWYoo.',
  'o..oWo..o',
  '...oYo...',
  '....o....',
], STAR_COLS);

const rings = new Map();
/** The pixels of a ring `r` pixels round, from the top, clockwise. */
function ringPixels(r) {
  r = Math.max(1, Math.round(r));
  let list = rings.get(r);
  if (list) return list;
  list = [];
  for (let j = -r - 1; j <= r + 1; j++) {
    for (let i = -r - 1; i <= r + 1; i++) {
      if (Math.abs(Math.hypot(i, j) - r) <= 0.5) list.push([i, j, (Math.atan2(i, -j) + TAU) % TAU]);
    }
  }
  list.sort((a, b) => a[2] - b[2]);
  rings.set(r, list);
  return list;
}

// ---------------------------------------------------------------- far off: a marker instead of a ship

const MARKER = ['.oooooooo...', 'oTTTTTTTToo.', 'oTWWWWWWTTTo', 'oTWWWWWWTTTo', 'oTTTTTTTToo.', '.oooooooo...'];
const markers = {};

/** The little boat that stands for a ship too far off to paint: her colour, her sails, pointing her way. */
function markerSprite(team) {
  if (!markers[team]) {
    const T = TEAMS[team] ?? TEAMS.player;
    markers[team] = gridSprite(MARKER, { o: R[T.team][0], T: R[T.team][2], W: R[T.sail][3] });
  }
  return markers[team];
}

// ---------------------------------------------------------------- the painter

export class ShipArt {
  constructor() {
    this.poses = new Map(); // which way each man is facing and how he's seen, eased from frame to frame
    this.wheel = 0;         // how far her wheel is put over (radians)
    this.wheelView = null;
    this.shown = 0;         // the level of detail last drawn, held while the glass is zooming
    this.lastS = 0;
    this.zoomedAt = -1e9;   // when the scale last changed
    this.pools = new Map(); // each fallen man's pool of blood: where he lies and how far it has spread
    this.stain = null;      // her bloodstains, painted on her planking at one level of detail
    this.train = new Map(); // each gun's training, radians aft (−) or forward (+) of square to her side
    this.traces = null;     // the shot streaks across her, as last painted
    this.time = 0;
    this.seen = new WeakMap(); // when each shot streak was first drawn, in seconds of real time
    this.dt = 0;
    this.rot = 0;
    this.foeAng = null;
  }

  /** Mark the glass's scale `s`: true while it's zooming (the scale changed within the last moment). */
  #watchGlass(s) {
    const now = performance.now();
    if (this.lastS > 0 && Math.abs(s / this.lastS - 1) > 1e-4) this.zoomedAt = now;
    this.lastS = s;
    return now - this.zoomedAt < 250;
  }

  /**
   * What every frame brings, drawn or not: the clock, her heading on the
   * screen, where the enemy lies for her captain's eye, and her wheel
   * following her rudder (with no hand on it, it stays where it was left).
   */
  #begin(ship, rot, time, dt) {
    this.time = time;
    this.dt = dt;
    this.rot = rot;
    const foe = ship.foe;
    this.foeAng = foe && foe.alive ? Math.atan2(foe.y - ship.y, foe.x - ship.x) - ship.heading : null;
    if (ship.board.helmed) {
      const want = Math.max(-2.5, Math.min(2.5, ship.turnRate * WHEEL_TURNS));
      this.wheel += (want - this.wheel) * Math.min(1, dt * 4);
    }
  }

  /**
   * She's out of sight this frame (`draw` isn't called): keep up what her
   * picture remembers from frame to frame, as `draw` would, without painting
   * anything. Each man still turns toward his work, her guns still train, a
   * man who falls still marks where he fell and the shot streaks still age,
   * so she comes back into view just as she'd look had she been watched all along.
   */
  keep(ship, { rot = 0, s, time, dt = 0, sink = 0 }) {
    const b = ship.board;
    this.#begin(ship, rot, time, dt);
    this.#watchGlass(s);
    const art = artLevel(s);
    this.shown = art;
    // What `draw` does at this distance, and no more.
    if (art < DETAIL.marker) return;
    if (sink > 0 && 1 - Math.ceil(sink * 4) / 4 <= 0) return;
    if (sink < 0.5) this.#layStains(ship, rot, art);
    const now = performance.now() / 1000;
    for (const t of b.traces) if (!this.seen.has(t)) this.seen.set(t, now);
    this.#trainGuns(ship);
    if (sink >= 0.5 || art < DETAIL.tiny) return;
    for (const c of b.onDeck()) {
      if (!c.alive || c.gone) continue;
      const ang = this.#facing(c, ship, this.dt);
      const pose = this.poses.get(`${c.team}:${c.id}`);
      pose.view = viewFor(ang + this.rot, pose.view);
    }
    if (art >= DETAIL.xl) this.wheelView = viewFor(this.rot, this.wheelView);
  }

  /**
   * Her level of detail and picture for a scale. While the glass zooms, a
   * fine level not painted yet isn't painted at once: she's drawn from the
   * last level, a little larger or smaller, until the glass settles.
   */
  #prepare(ship, s, rot) {
    const zooming = this.#watchGlass(s);
    let art = artLevel(s);
    const bin = sunBin(rot);
    if (zooming && this.shown && art !== this.shown && art > 3 && this.shown >= DETAIL.marker
      && Math.abs(Math.log(art / this.shown)) < 0.4 && !bases.has(baseKey(colours(ship), art, bin, ship.board, ship.struck))) art = this.shown;
    this.shown = art;
    const sp = art < DETAIL.marker ? null : shipSprite(colours(ship), art, bin, ship.board, ship.struck);
    return { art, p: s / art, sp };
  }

  /**
   * Her shadows on the water, at (x, y) on the canvas turned `rot`, at `s`
   * pixels a unit: drawn for every ship before any ship, so no ship's shadow
   * falls across another's deck.
   */
  drawShadow(ctx, ship, { x, y, rot = 0, s, sink = 0 }) {
    const fade = sink > 0 ? Math.max(0, 1 - Math.ceil(sink * 4) / 4) : 1;
    if (fade <= 0) return;
    const { art, p, sp } = this.#prepare(ship, s, rot);
    if (!sp) return;
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = fade;
    const sl = Math.hypot(SUN.x, SUN.y);
    this.#put(ctx, sp.rig, x - (SUN.x / sl) * 2.6 * s, y - (SUN.y / sl) * 2.6 * s, rot, p, art);
    this.#ensign(ctx, ship, x - (SUN.x / sl) * 2.2 * s, y - (SUN.y / sl) * 2.2 * s, rot, p, art, true);
    this.#pennant(ctx, ship, x - (SUN.x / sl) * 2.6 * s, y - (SUN.y / sl) * 2.6 * s, rot, p, art, true);
    const hx = x - (SUN.x / sl) * 0.9 * s;
    const hy = y - (SUN.y / sl) * 0.9 * s;
    this.#put(ctx, sp.hull, hx, hy, rot, p, art);
    for (const g of ship.board.guns) this.#gun(ctx, g, hx, hy, rot, p, art, true);
    ctx.globalAlpha = 1;
  }

  /**
   * Draw `ship` with her middle at (x, y) on the canvas, turned `rot` radians
   * (0: bow to the right, port at the top), at `s` pixels to a world unit.
   * `ghost` draws only her outline and sails, pale (the planned end of a
   * move). `sink` (0 to 1) shows her going down.
   */
  draw(ctx, ship, { x, y, rot = 0, s, time, dt = 0, ghost = false, sink = 0 }) {
    if (ghost) {
      this.#ghost(ctx, ship, x, y, rot, s);
      return;
    }
    const b = ship.board;
    this.#begin(ship, rot, time, dt);
    const { art, p, sp } = this.#prepare(ship, s, rot);
    ctx.imageSmoothingEnabled = false;
    const dev = snapper(ctx);
    if (!sp) {
      // Too far off to paint her: a little boat in her colours, pointing her way.
      const m = markerSprite(ship.team);
      ctx.save();
      ctx.translate(dev(x), dev(y));
      ctx.rotate(Math.round((rot / TAU) * 16) * (TAU / 16));
      ctx.scale(p, p);
      ctx.drawImage(m.cv, -6, -3);
      ctx.restore();
      return;
    }
    const fade = sink > 0 ? Math.max(0, 1 - Math.ceil(sink * 4) / 4) : 1;
    if (fade <= 0) return;
    ctx.globalAlpha = fade;
    this.#put(ctx, sp.cv, x, y, rot, p, art);
    if (sink < 0.5) this.#stains(ctx, ship, x, y, rot, p, art);
    this.#traces(ctx, b, x, y, rot, p, art);
    if (art >= DETAIL.fittings) this.#waterworks(ctx, b, x, y, rot, p, art);
    this.#trainGuns(ship);
    for (const g of b.guns) this.#gun(ctx, g, x, y, rot, p, art, false);
    this.#put(ctx, sp.top, x, y, rot, p, art);
    this.#ensign(ctx, ship, x, y, rot, p, art, false);
    this.#pennant(ctx, ship, x, y, rot, p, art, false);
    const cs = Math.cos(rot);
    const sn = Math.sin(rot);
    const at = (lx, ly) => [x + (lx * cs - ly * sn) * s, y + (lx * sn + ly * cs) * s];
    this.#marks(ctx, b, at, art, p, dev);
    if (sink < 0.5 && art >= DETAIL.dot) this.#crew(ctx, ship, at, x, y, rot, art, p, s, dev);
    if (art >= DETAIL.dot) this.#fountains(ctx, b, at, art, p, dev);
    ctx.globalAlpha = 1;
  }

  /**
   * Her bloodstains, painted onto her deck planking itself: each fallen man's
   * pool laid pixel by pixel on bare boards only, so it runs under her guns,
   * pumps and wheel (all drawn after it) and never over a hatch, a fitting,
   * her rail or the water in her waist. Kept as one picture on her own pixels'
   * grid, added to only as a pool spreads, and painted afresh from every pool
   * at a new level of detail or when the water in her rises. The stains stay
   * where they fell, when the surgeons shove the body off to the rail and when
   * a man brought round falls again somewhere else (a pool each time he falls).
   * Too far off for pools, the fallen are red blots (`#crew`).
   */
  #stains(ctx, ship, x, y, rot, p, art) {
    const st = this.#layStains(ship, rot, art);
    if (!st) return;
    if (!st.shown) {
      // Onto the canvas: only what's been laid since, unless it's to be painted afresh.
      st.cv = canvasOf(st.pix, st.gw, st.gh, st.cv, st.fresh ? null : st.dirty);
      st.fresh = false;
      st.shown = true;
      st.dirty = noBox();
    }
    this.#put(ctx, st.cv, x, y, rot, p, art);
  }

  /**
   * Lay any fresh pools on her planking (`#lay`), on her pixels' grid at
   * `art`; the canvas waits until she's drawn (`#stains`), so a pool spreads
   * in the same steps, under the same light, whether she's in sight or not.
   * Her stains, or null if there are none to show at this distance.
   */
  #layStains(ship, rot, art) {
    const b = ship.board;
    this.#bleed(b);
    const size = art >= DETAIL.xl ? 34 : art >= DETAIL.mid ? 22 : art >= DETAIL.small ? 14 : 0;
    if (!size || !this.pools.size) return null;
    const flood = Math.round(Math.min(1, b.floodFrac) * 16);
    let st = this.stain;
    if (!st || st.art !== art || st.flood !== flood) {
      // Painted afresh into the same canvas, so a rising flood leaves no old ones lying about.
      const gw = Math.ceil((PLAN.x1 - PLAN.x0) * art) + 2;
      const gh = Math.ceil((PLAN.y1 - PLAN.y0) * art) + 2;
      st = this.stain = { art, flood, gw, gh, pix: new Uint32Array(gw * gh), cv: st?.cv ?? null, fresh: true, shown: false, dirty: noBox() };
      for (const pool of this.pools.values()) pool.painted = false;
    }
    let bare = null;
    for (const pool of this.pools.values()) {
      if (pool.painted) continue;
      bare ??= planks(colours(ship), art, sunBin(rot), b, ship.struck);
      this.#lay(st, bare, pool, size, st.dirty);
      pool.painted = true;
      st.shown = false;
    }
    return st;
  }

  /** Mark where each of her fallen lies and how far his pool has spread (painted by `#stains`). */
  #bleed(b) {
    for (const c of b.onDeck()) {
      if (c.alive || c.gone) continue;
      const id = `${c.team}${c.id}.${c.falls}`;
      const step = Math.min(5, Math.floor(c.deadFor / 0.6));
      const was = this.pools.get(id);
      if (was && was.step === step) continue;
      this.pools.set(id, { x: was?.x ?? c.x, y: was?.y ?? c.y, step, seed: c.id * 1.7 + (c.team === 'enemy' ? 0.9 : 0) + c.falls * 0.37, painted: false });
    }
  }

  /** One man's pool, `size` pixels across at its full spread, laid where her plan shows bare boards (`bare`, from `planks`), growing `dirty` over it. */
  #lay(st, bare, pool, size, dirty) {
    const { art, gw, gh } = st;
    const bp = bloodPool(pool.seed, pool.step / 5, size);
    const i0 = Math.floor((pool.x - PLAN.x0) * art + 1) - (bp.w >> 1);
    const j0 = Math.floor((pool.y - PLAN.y0) * art + 1) - (bp.h >> 1);
    growBox(dirty, Math.max(0, i0), Math.max(0, j0), Math.min(gw, i0 + bp.w), Math.min(gh, j0 + bp.h));
    const lim = (st.flood / 16) * 1.05;
    for (let v = 0; v < bp.h; v++) {
      const j = j0 + v;
      if (j < 1 || j >= gh - 1) continue;
      for (let u = 0; u < bp.w; u++) {
        const col = bp.pix[v * bp.w + u];
        const i = i0 + u;
        if (!col || i < 1 || i >= gw - 1) continue;
        const k = j * gw + i;
        // Bare planking only (as the water in her waist lies), and not where the water is.
        if (!bare(k)) continue;
        if (st.flood > 0 && lim - floodsAt(PLAN.x0 + (i - 0.5) / art, PLAN.y0 + (j - 0.5) / art) > -0.06) continue;
        st.pix[k] = col;
      }
    }
  }

  /** One of her pictures, in her own frame, with her middle at (x, y). */
  #put(ctx, cv, x, y, rot, p, art) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(p, p);
    ctx.drawImage(cv, PLAN.x0 * art - 1, PLAN.y0 * art - 1);
    ctx.restore();
  }

  /**
   * Her gun crews train their guns round toward the nearest enemy, as far as
   * the ports allow (the guns' own arc either side of the beam), and run them
   * back square when she's astern of them or out of reach. Only for the look
   * of it: the gun captains lay their guns in the rules as they fire, whatever
   * the picture shows. A gun leaping back from her shot holds where she was.
   */
  #trainGuns(ship) {
    const foe = (ship.foes ?? []).find((f) => f.alive && !f.sinking) ?? (ship.foe?.alive ? ship.foe : null);
    const c = Math.cos(ship.heading);
    const s = Math.sin(ship.heading);
    const ease = Math.min(1, (this.dt ?? 0) * TRAIN_RATE);
    // Guns with a crew told off to them (counted at their posts only once she's under way).
    const crewed = new Set();
    for (const m of ship.board.onDeck()) if (m.alive && !m.aboard && (m.job === 'gun' || m.job === 'standby') && m.task?.target) crewed.add(m.task.target);
    for (const g of ship.board.guns) {
      if (!g.working || !(g.crewHere >= 1 || crewed.has(g)) || recoil(g) > 0) continue;
      const out = Math.sign(g.y);
      let want = 0;
      if (foe) {
        // The enemy in her own frame, then the bearing from this gun to her.
        const wx = foe.x - ship.x;
        const wy = foe.y - ship.y;
        const tx = wx * c + wy * s - g.x;
        const ty = -wx * s + wy * c - g.y;
        if (Math.hypot(tx, ty) < GUNS.range * TRAIN_REACH) {
          let rel = Math.atan2(ty, tx) - (out * Math.PI) / 2;
          rel = Math.atan2(Math.sin(rel), Math.cos(rel));
          if (Math.abs(rel) < Math.PI / 2) want = Math.max(-GUNS.arcHalf, Math.min(GUNS.arcHalf, rel));
        }
      }
      const now = this.train.get(g) ?? 0;
      this.train.set(g, now + (want - now) * ease);
    }
  }

  /** One gun on her deck: turned outboard and trained, lit for where the sun stands to it, leaping back along her barrel as she fires. */
  #gun(ctx, g, x, y, rot, p, art, shadow) {
    if (art < 0.9) return;
    const out = Math.sign(g.y);
    // Knocked off her carriage, each gun lies her own way (steady for each gun,
    // by its number): slewed round to lie along her deck, her muzzle anything
    // from forward to aft or even inboard, and thrown back off her port, so she
    // lies inside her rail.
    const r1 = hash(g.id, 3, 11);
    const r2 = hash(g.id, 5, 13);
    const askew = g.working ? 0 : (r1 < 0.5 ? -1 : 1) * (0.95 + 1.3 * ((r1 * 2) % 1));
    const thrown = g.working ? 0 : WRECK_INBOARD * (1 + 0.5 * r2) * out;
    const dir = (out * Math.PI) / 2 + askew + (g.working ? this.train.get(g) ?? 0 : 0);
    const back = RECOIL * recoil(g);
    const gs = gunSprite(art, sunBin(rot + dir), !g.working);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(p, p);
    ctx.translate((g.x - Math.cos(dir) * back) * art, (g.y - thrown - Math.sin(dir) * back) * art);
    ctx.rotate(dir);
    ctx.drawImage(shadow ? gs.shadow : gs.cv, GUN.u0 * art - 1, GUN.v0 * art - 1);
    ctx.restore();
  }

  /** Her pennant streaming from the mainmast head in her colours (her captor's, for a prize), fluttering; gone with the mast, or when she strikes. */
  #pennant(ctx, ship, x, y, rot, p, art, shadow) {
    const main = ship.board.masts[1];
    if (art < 1 || ship.struck || !main?.up) return;
    const frame = Math.floor(((this.time ?? 0) / PENNANT.beat) * PENNANT.frames) % PENNANT.frames;
    const T = TEAMS[ship.team] ?? TEAMS.player;
    const ps = ensignSprite(art, sunBin(rot), T.team, (frame + PENNANT.frames) % PENNANT.frames, PENNANT_FLAG);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(p, p);
    ctx.drawImage(shadow ? ps.shadow : ps.cv, (main.x - PEN.u1) * art - 1, PEN.v0 * art - 1);
    ctx.restore();
  }

  /** Her ensign at the stern, in her colours (her captor's, for a prize), fluttering; hauled down when she strikes. */
  #ensign(ctx, ship, x, y, rot, p, art, shadow) {
    if (art < 1 || ship.struck || !ship.side) return;
    const frame = Math.floor(((this.time ?? 0) / ENSIGN.beat) * ENSIGN.frames) % ENSIGN.frames;
    const T = TEAMS[ship.team] ?? TEAMS.player;
    const es = ensignSprite(art, sunBin(rot), T.team, (frame + ENSIGN.frames) % ENSIGN.frames);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(p, p);
    ctx.drawImage(shadow ? es.shadow : es.cv, (ENSIGN.x - ENS.u1) * art - 1, ENS.v0 * art - 1);
    ctx.restore();
  }

  /**
   * Shot through her: a streak along each ball's path across her deck,
   * thinning out after a couple of seconds and gone after three, by the
   * clock on the wall, not the battle's: the battle's clock stops while the
   * captains plan, and the streaks would otherwise stand on her deck all the
   * while. Painted again only when a streak comes or goes, or thins.
   */
  #traces(ctx, b, x, y, rot, p, art) {
    if (!b.traces.length) return;
    const now = performance.now() / 1000;
    const age = (t) => {
      if (!this.seen.has(t)) this.seen.set(t, now);
      return now - this.seen.get(t);
    };
    let key = `${art}|`;
    for (const t of b.traces) {
      const a = age(t);
      key += a < TRACE.thin ? '1' : a < TRACE.gone ? '2' : '0';
    }
    if (this.traces?.key !== key) {
      const gw = Math.ceil((PLAN.x1 - PLAN.x0) * art) + 2;
      const gh = Math.ceil((PLAN.y1 - PLAN.y0) * art) + 2;
      // Her last streaks' pixels, wiped where they lay, or fresh ones at a new level of detail.
      const was = this.traces;
      const again = was?.art === art;
      const pix = again ? was.pix : new Uint32Array(gw * gh);
      if (again) for (let j = was.box.j0; j < was.box.j1; j++) pix.fill(0, j * gw + was.box.i0, j * gw + was.box.i1);
      const box = noBox(); // where streaks lie now; painted again with where they lay before
      const cols = { musket: word(R.white[5]), grape: word(R.fire[2]), below: word(R.sea[4]), above: word(R.fire[1]) };
      for (const t of b.traces) {
        const a = age(t);
        if (a >= TRACE.gone) continue;
        const col = t.musket ? cols.musket : t.grape ? cols.grape : t.below ? cols.below : cols.above;
        const wide = !t.musket && !t.grape && art >= 4;
        const len = Math.hypot(t.x1 - t.x0, t.y1 - t.y0);
        const n = Math.ceil(len * art * 1.5) + 1;
        for (let q = 0; q <= n; q++) {
          const lx = t.x0 + ((t.x1 - t.x0) * q) / n;
          const ly = t.y0 + ((t.y1 - t.y0) * q) / n;
          if (Math.abs(ly) > deckHalfWidth(lx)) continue;
          const i = Math.floor((lx - PLAN.x0) * art + 1);
          const j = Math.floor((ly - PLAN.y0) * art + 1);
          if (i < 1 || j < 1 || i >= gw - 2 || j >= gh - 2) continue;
          if (a >= TRACE.thin && (i + j) & 1) continue;
          pix[j * gw + i] = col;
          if (wide) pix[(j + 1) * gw + i] = col;
          growBox(box, i, j, i + 1, j + (wide ? 2 : 1));
        }
      }
      const dirty = again ? growBox({ ...box }, was.box.i0, was.box.j0, was.box.i1, was.box.j1) : null;
      this.traces = { key, art, box, pix, cv: canvasOf(pix, gw, gh, was?.cv, dirty) };
    }
    this.#put(ctx, this.traces.cv, x, y, rot, p, art);
  }

  /**
   * Water at work about her deck, in her own frame: ripples welling up
   * through each open leak, and drops flying from each manned pump.
   */
  #waterworks(ctx, b, x, y, rot, p, art) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(p, p);
    // On her own pixels' grid.
    const ox = PLAN.x0 * art - 1 - Math.floor(PLAN.x0 * art - 1);
    const oy = PLAN.y0 * art - 1 - Math.floor(PLAN.y0 * art - 1);
    const dot = (lx, ly) => ctx.fillRect(Math.floor(lx * art - ox) + ox, Math.floor(ly * art - oy) + oy, 1, 1);
    ctx.fillStyle = R.sea[5];
    for (const h of b.holes) {
      if (!h.below || h.patched || h.leak <= 0) continue;
      const ph = (this.time * 1.4 + h.id * 0.37) % 1;
      if (ph > 0.75) continue;
      const r = (Math.max(1.2 / art, h.size * 0.75) + ph * 1.6) * art;
      for (const [i, j] of ringPixels(r)) if ((i + j) % 2 === 0) dot(h.x + i / art, h.y + j / art);
    }
    for (const pm of b.pumps) {
      if (!pm.crew || !pm.working) continue;
      for (let j = 0; j < 4; j++) {
        const q = (this.time * CREW.animRate * PUMP_BEAT / TAU + pm.id * 0.3 + j / 4) % 1;
        const a = j * (Math.PI / 2) + 0.6;
        const d = 0.45 + q * 1.1;
        dot(pm.x + Math.cos(a) * d, pm.y + Math.sin(a) * d);
      }
    }
    ctx.restore();
  }

  /** Marks over her guns and fittings: how each gun is loaded or how near, and red crosses over a wrecked pump or mast. */
  #marks(ctx, b, at, art, p, dev) {
    const put = (sp, x, y) => ctx.drawImage(sp.cv, dev(x - Math.floor(sp.w / 2) * p), dev(y - Math.floor(sp.h / 2) * p), dev(sp.w * p), dev(sp.h * p));
    const ring = (x, y, r, frac) => {
      const list = ringPixels(r);
      const n = Math.round(list.length * Math.min(1, frac));
      ctx.fillStyle = R.ink[0];
      for (let k = 0; k < n; k++) ctx.fillRect(dev(x + (list[k][0] - 1) * p), dev(y + (list[k][1] - 1) * p), dev(p * 3), dev(p * 3));
      ctx.fillStyle = R.gold[2];
      for (let k = 0; k < n; k++) ctx.fillRect(dev(x + list[k][0] * p), dev(y + list[k][1] * p), dev(p), dev(p));
    };
    const big = art >= 3 ? 1 : 0;
    for (const g of b.guns) {
      const [x, y] = at(g.x, g.y);
      if (!g.working || art < DETAIL.marks) continue;
      // Loaded with what's ordered: a mark of it; loading: a gold ring filling up round her.
      if (g.loaded && g.loaded === b.ammo[g.side]) put(MARKS[g.loaded]?.[big] ?? MARKS.round[big], x, y);
      else if (g.progress > 0) ring(x, y, big ? 5 : 3, g.progress);
    }
    if (art >= DETAIL.fittings) {
      for (const pm of b.pumps) {
        if (pm.working) continue;
        const [x, y] = at(pm.x, pm.y);
        put(XMARK, x, y);
        if (pm.repair > 0) ring(x, y, 6, pm.repair);
      }
    }
    for (const m of b.masts) {
      if (m.up) continue;
      const [x, y] = at(m.x, 0);
      put(XMARK, x, y);
    }
  }

  /**
   * Open leaks below the waterline: the sea bursts up through each small
   * round hole in a fountain of drops, white, pale and deep blue, flung up
   * and out and falling away to either side, more and higher the bigger the
   * hole: made big on purpose, so a leak shows through any crowd on her
   * deck: a narrow jet straight up, the drops arcing up and out from it.
   * Each drop flies a fixed arc on its own cycle, so nothing need be
   * remembered between frames. Drawn upright on the screen, like the men, and over them.
   */
  #fountains(ctx, b, at, art, p, dev) {
    const unit = art * p; // CSS pixels a world unit
    const cols = [R.white[5], R.sea[5], R.sea[4], R.sea[3], R.white[4]];
    const size = Math.max(1, Math.round(art / 3.5)); // pixels of art a drop
    const step = p * size;
    const sq = (x, y, n, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(dev(x - (n * p) / 2), dev(y - (n * p) / 2), dev(n * p), dev(n * p));
    };
    for (const h of b.holes) {
      if (!h.below || h.patched || h.leak <= 0) continue;
      const [x, y] = at(h.x, h.y);
      const force = Math.min(3, h.leak);
      const high = FOUNT.rise + FOUNT.perLeak * force;
      const drops = Math.round(FOUNT.drops + FOUNT.dropsPerLeak * force);
      // A narrow jet straight up out of the hole, wavering a little.
      const jet = high * 0.45 * (0.85 + 0.15 * Math.sin(this.time * 11 + h.id * 2.3)) * unit;
      for (let z = 0; z < jet; z += step) {
        const wob = Math.sin(this.time * 15 + h.id + z * 0.2) * step * 0.6;
        sq(x + wob - step / 2, y - z, size, R.sea[4]);
        sq(x + wob + step / 2, y - z, size, z > jet - step * 2 ? R.white[5] : R.sea[5]);
      }
      // The drops, each up from the hole and out on its own arc and down to the side.
      for (let k = 0; k < drops; k++) {
        const r1 = hash(h.id, k, 1);
        const r2 = hash(h.id, k, 2);
        const r3 = hash(h.id, k, 3);
        const dl = FOUNT.life * (0.75 + 0.5 * r1);
        const q = (this.time / dl + r2) % 1;
        const z = 4 * high * (0.55 + 0.45 * r3) * q * (1 - q);
        const out = (r2 - 0.5) * 2 * FOUNT.spread * q;
        const deep = (r1 - 0.5) * FOUNT.spread * 0.5 * q;
        const col = q > 0.88 ? R.white[5] : cols[(k + (q > 0.5 ? 2 : 0)) % cols.length];
        sq(x + out * unit, y + deep * unit - z * unit, k % 3 ? size : size + 1, col);
      }
      // Foam boiling round the lip of the hole.
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU + this.time * 3 + h.id;
        sq(x + Math.cos(a) * 0.45 * unit, y + Math.sin(a) * 0.3 * unit, size, k % 2 ? R.white[5] : R.sea[5]);
      }
    }
  }



  /**
   * Her crew. With room enough, each man as a little figure at his work: the
   * fallen lying where they dropped in their blood, then the living, drawn from
   * the top of the screen down so nearer men stand in front (the wheel stands
   * among them). With less room, a pixel of each man's jersey.
   */
  #crew(ctx, ship, at, x, y, rot, art, p, s, dev) {
    const b = ship.board;
    const people = b.onDeck().filter((c) => !c.gone); // the dead put over the side are gone
    const set = art >= DETAIL.xl ? 'xl' : art >= DETAIL.mid ? 'mid' : art >= DETAIL.small ? 'small' : art >= DETAIL.tiny ? 'tiny' : 'dot';
    const sq = (px, py, n, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(dev(px - (n * p) / 2), dev(py - (n * p) / 2), dev(n * p), dev(n * p));
    };
    if (set === 'dot') {
      for (const c of people) {
        const [px, py] = at(c.x, c.y);
        sq(px, py, 1, c.alive ? (TEAMS[c.team] ?? TEAMS.player).dot : R.blood[1]);
      }
      this.#clashes(ctx, people, at, 'dot', p, dev);
      return;
    }
    // The fallen (their blood is painted on her planking, `#stains`).
    const dead = people.filter((c) => !c.alive);
    for (const c of dead) {
      const [px, py] = at(c.x, c.y);
      if (set === 'tiny') {
        ctx.fillStyle = R.blood[1];
        ctx.fillRect(dev(px - 2 * p), dev(py - p), dev(4 * p), dev(2 * p));
        ctx.fillRect(dev(px - p), dev(py - 2 * p), dev(2 * p), dev(4 * p));
        sq(px, py, 1, (TEAMS[c.team] ?? TEAMS.player).dot);
        continue;
      }
      const look = lookOf(c);
      const sp = set === 'xl' ? fallenSprite(look) : smallSprite(look, set, 'front', true);
      ctx.drawImage(sp.cv, dev(px - sp.ax * p), dev(py - sp.ay * p - p), dev(sp.w * p), dev(sp.h * p));
    }
    // The living, and the wheel standing among them.
    const standing = [];
    for (const c of people) {
      if (!c.alive) continue;
      const [px, py] = at(c.x, c.y);
      standing.push({ c, px, py });
    }
    if (set === 'xl') {
      const [px, py] = at(HELM.x, 0);
      standing.push({ wheel: true, px, py });
    }
    standing.sort((a, q) => a.py - q.py);
    for (const m of standing) {
      if (m.wheel) this.#drawWheel(ctx, m.px, m.py, p, dev);
      else this.#drawMan(ctx, m.c, ship, m.px, m.py, set, art, p, s, dev);
    }
    this.#clashes(ctx, people, at, set, p, dev);
    // A burst, then a red ring spreading, where a man has just been struck down.
    for (const d of b.casualties) {
      if (d.age > 1.2) continue;
      const [cx, cy] = at(d.x, d.y);
      if (d.age < 0.4) {
        const sp = d.age < 0.15 ? SPARKS[1] : BURST;
        ctx.drawImage(sp.cv, dev(cx - Math.floor(sp.w / 2) * p), dev(cy - Math.floor(sp.h / 2) * p - 6 * p), dev(sp.w * p), dev(sp.h * p));
      }
      ctx.fillStyle = d.age < 0.6 ? R.red[2] : R.red[1];
      for (const [i, j] of ringPixels(4 + d.age * 9)) if ((i + j) % 2 === 0) ctx.fillRect(dev(cx + i * p), dev(cy + Math.round(j * 0.7) * p), dev(p), dev(p));
    }
  }

  /**
   * Fights hand to hand, so they catch the eye: sparks where the blades meet
   * above them, each time they clash; with the men small, a star over each
   * fight, beating.
   */
  #clashes(ctx, people, at, set, p, dev) {
    const fights = new Set();
    for (const c of people) if (c.alive && c.fight) fights.add(c.fight);
    for (const f of fights) {
      const men = f.sides.flat();
      if (!men.length) continue;
      let mx = 0;
      let my = 0;
      for (const c of men) {
        mx += c.x;
        my += c.y;
      }
      const [cx, cy] = at(mx / men.length, my / men.length);
      const beat = (this.time * CREW.animRate * 1.6 + men[0].id * 0.37) % 1; // about one clash a second
      let sp;
      let lift = 0;
      if (set === 'dot' || set === 'tiny') {
        sp = beat < 0.5 ? SPARKS[1] : SPARKS[0];
      } else {
        if (beat > 0.3) continue;
        sp = SPARKS[Math.min(2, Math.floor(beat / 0.1))];
        lift = set === 'xl' ? 26 : set === 'mid' ? 16 : 10;
      }
      ctx.drawImage(sp.cv, dev(cx - Math.floor(sp.w / 2) * p), dev(cy - Math.floor(sp.h / 2) * p - lift * p), dev(sp.w * p), dev(sp.h * p));
    }
  }

  /** One man, his feet at (x, y) on the canvas, upright whichever way she heads. */
  #drawMan(ctx, c, ship, x, y, set, art, p, s, dev) {
    const ang = this.#facing(c, ship, this.dt);
    const pose = this.poses.get(`${c.team}:${c.id}`);
    pose.view = viewFor(ang + this.rot, pose.view);
    const look = lookOf(c);
    const ph = this.time * CREW.animRate + c.id * 0.73; // each man keeps his own rhythm, at an easy pace to watch
    let sp;
    if (set === 'xl') {
      const K = c.captain ? Math.round(FIG_K * 1.12) : FIG_K;
      const blink = (this.time * 10 + c.id * 7) % 43 < 1.6;
      sp = figureSprite(look, this.#pose(c, ship, ph, art, K), pose.view, { K, blink });
    } else {
      sp = smallSprite(look, set, pose.view);
      // A hop in his step as he runs; lifted off the deck as he swings across.
      if (c.swing) y -= Math.sin(Math.PI * Math.min(1, c.swing.t / GRAPPLE.swingTime)) * 1.3 * s;
      else if (!c.atPost && (c.goal || c.task) && Math.sin(ph * 11) > 0) y -= p;
      else if (c.job === 'surgeon' && c.atPost && Math.sin(ph * 20) > 0) y += p; // pumping at a fallen man's chest

    }
    drawPicture(ctx, sp, dev(x - sp.ax * p), dev(y - sp.ay * p), dev(sp.w * p), dev(sp.h * p));
  }

  /** Which way a man faces, in her frame: where he's running, toward his work, or (the captain) at the enemy. */
  #facing(c, ship, dt) {
    const key = `${c.team}:${c.id}`; // a boarder is drawn on the enemy's deck too
    let pose = this.poses.get(key);
    const t = c.task;
    const goal = c.goal ?? t;
    const foe = c.fight ? nearest(c, c.fight.sides[c.fight.sides[0].includes(c) ? 1 : 0]) : null;
    let tx = null;
    let ty = null;
    if (c.swing) {
      tx = c.swing.x1; // toward where he'll land
      ty = c.swing.y1;
    } else if (foe) {
      tx = foe.x; // squared up to the man he's fighting
      ty = foe.y;
    } else if (goal && !c.atPost) {
      tx = goal.x;
      ty = goal.y;
    } else if (c.job === 'grapple' && t?.target) {
      tx = c.x; // out over the rail, toward the enemy
      ty = c.y + (Math.sign(c.y) || 1) * 5;
      if (Math.abs(c.y) < 1.5) {
        tx = c.x + (Math.sign(c.x) || 1) * 5; // over her stern or bow
        ty = c.y;
      }
    } else if ((c.job === 'repel' || c.job === 'board') && t?.target) {
      tx = t.target.x; // toward where the boarders come over
      ty = t.target.y;
    } else if (c.job === 'helm') {
      tx = c.x + 1; // at the wheel, looking forward over it
      ty = c.y;
    } else if (c.captain) {
      if (this.foeAng != null) {
        tx = c.x + Math.cos(this.foeAng);
        ty = c.y + Math.sin(this.foeAng);
      }
    } else if (t?.target && (c.job === 'gun' || c.job === 'standby' || c.job === 'pump' || c.job === 'carpenter')) {
      tx = t.target.x;
      ty = t.target.y;
    } else if (c.job === 'rigger' && t?.target) {
      tx = t.target.x;
      ty = 0;
    } else if (c.job === 'surgeon' && t?.target) {
      tx = t.target.x; // down at the man he's tending (or shoving to the rail)
      ty = t.target.y;
    } else if (c.job === 'musket') {
      tx = c.x;
      ty = c.y + (Math.sign(c.y) || 1) * 5; // out over the rail
    }
    const want = tx == null || Math.hypot(tx - c.x, ty - c.y) < 0.05 ? (pose?.ang ?? -Math.PI / 2) : Math.atan2(ty - c.y, tx - c.x);
    if (!pose) {
      pose = { ang: want, view: null };
      this.poses.set(key, pose);
    }
    const diff = Math.atan2(Math.sin(want - pose.ang), Math.cos(want - pose.ang));
    pose.ang += diff * Math.min(1, dt * 10 * CREW.animRate);
    return pose.ang;
  }

  /**
   * How a man stands this frame. Points are in his own frame, in figure units
   * (K pixels of art): forward, to his right, and up from the deck. `hands`
   * and `feet` (a hand may name the shoulder it hangs from, for folded arms),
   * `hop` lifts him off the deck, `lean` tips him forward, `crouch` bends his
   * knees (1 is kneeling) and `look` turns his eyes. `props` are things he
   * holds or works on, as pixel shapes, each with the point that sets whether
   * it is in front of him or behind. `art` and `K` turn lengths on her deck
   * (to the wheel, up to the masthead) into his own.
   */
  #pose(c, ship, ph, art, K) {
    const p = this.#stance(c, ship, ph, art, K);
    if ((c.wounds ?? 0) < 2) return p;
    // His right arm gone: he does it all left-handed, the pose mirrored so that
    // whatever he'd hold in his right hand is in his left.
    const m = ([f, s, ...rest]) => [f, -s, ...rest];
    const arm = ([f, s, u, from]) => (from == null ? [f, -s, u] : [f, -s, u, -from]);
    p.hands = [arm(p.hands[1]), arm(p.hands[0])];
    p.feet = [m(p.feet[1]), m(p.feet[0])];
    p.look = -(p.look ?? 0);
    p.props = p.props.map((pr) => ({ ...pr, at: m(pr.at), prims: pr.prims.map((q) => (
      q.line ? { ...q, line: q.line.map(m) } : q.dot ? { ...q, dot: m(q.dot) } : q.box ? { ...q, box: m(q.box) } : q)) }));
    return p;
  }

  /** How a man stands this frame, before any wound of his changes it (see `#pose`). */
  #stance(c, ship, ph, art, K) {
    const p = {
      hands: [[0.04, -0.29, 0.42], [0.04, 0.29, 0.42]],
      feet: [[0.03, -0.11], [0.03, 0.11]],
      hop: 0, lean: 0, crouch: 0, look: 0, props: [],
    };
    const toFig = art / K; // figure units to a unit of her deck
    if (c.swing) return this.#swingPose(c, p, toFig);
    if (c.fight) {
      // Hand to hand: cutlass (or the captain's sword) slashing, the other fist up, feet planted wide.
      const cut = Math.sin(ph * 9);
      p.hands = [[0.22, -0.18, 0.72 + 0.1 * Math.cos(ph * 9)], [0.3 + 0.2 * cut, 0.22, 0.95 + 0.35 * cut]];
      p.feet = [[0.2, -0.14], [-0.16, 0.14]];
      p.lean = 0.1 + 0.08 * cut;
      p.hop = 0.04 * Math.abs(cut);
      p.props.push(cutlass(0.3 + 0.2 * cut, 0.22, 0.95 + 0.35 * cut, cut));
      return p;
    }
    if (c.captain) return this.#captainPose(c, ship, ph, p, toFig);
    if ((c.goal || c.task) && !c.atPost) {
      // Running: arms pumping, legs striding, a spring in every step, the
      // trailing foot kicked up behind him with the knee bent.
      const st = Math.sin(ph * 11);
      p.feet = [[0.2 * st, -0.11, 0.18 * Math.max(0, -st)], [-0.2 * st, 0.11, 0.18 * Math.max(0, st)]];
      p.hands = [[-0.24 * st, -0.3, 0.52], [0.24 * st, 0.3, 0.52]];
      p.hop = 0.07 * Math.abs(Math.cos(ph * 11));
      p.lean = 0.08;
      // A boarder runs at them with his cutlass up.
      if (c.job === 'board' || c.aboard) {
        p.hands[1] = [0.2, 0.28, 1.05];
        p.props.push(cutlass(0.2, 0.28, 1.05, 0.6));
      }
      return p;
    }
    const t = c.task;
    const g = t?.target;
    const slot = +(t?.key?.split('.')[1] ?? 0); // which man of a gun's crew he is
    if ((c.job === 'gun' || c.job === 'standby') && g && g.firedAge < EARS_TIME) {
      // His gun has just gone off: hands clapped to his ears, rocked back on his heels.
      const jolt = 1 - g.firedAge / EARS_TIME;
      p.hands = [[0.02, -0.25, 1.02], [0.02, 0.25, 1.02]];
      p.lean = -0.14 * jolt;
      p.hop = 0.08 * jolt * Math.abs(Math.sin(ph * 30));
      return p;
    }
    switch (c.job) {
      case 'grapple': {
        // Hauling on a grapple's line, leaning back with his weight on it, hand over hand.
        const pull = pulse((ph * 0.7) % 1);
        p.hands = [[0.42 - 0.12 * pull, -0.06, 0.62], [0.2 - 0.12 * pull, 0.06, 0.58]];
        p.feet = [[0.12, -0.13], [-0.2, 0.13]];
        p.lean = -0.16 - 0.06 * pull;
        p.props.push({ at: [1, 0], prims: [{ line: [[-0.1, 0, 0.55], [0.42 - 0.12 * pull, -0.03, 0.6], [1.6, 0, 0.5]], col: ink('wood', 5) }] });
        break;
      }
      case 'board':
      case 'prize': {
        // Waiting to go over (or holding the prize): cutlass ready, up on his toes.
        const bob = Math.abs(Math.sin(ph * 4));
        p.hands = [[0.16, -0.2, 0.6], [0.28, 0.26, 0.85 + 0.05 * bob]];
        p.feet = [[0.14, -0.13], [-0.1, 0.13]];
        p.hop = c.job === 'board' ? 0.03 * bob : 0;
        p.lean = 0.06;
        p.props.push(cutlass(0.28, 0.26, 0.85 + 0.05 * bob, 0.3));
        break;
      }
      case 'helm':
        // At the wheel, putting it over as she turns.
        p.hands = this.#wheelHands(1, toFig);
        p.feet = [[0.02, -0.14], [-0.04, 0.14]];
        p.lean = 0.04;
        break;
      case 'gun':
        if (slot % 2 === 0) {
          // Sponging out and ramming home: in, out, in again.
          const reach = 0.28 * pulse(ph * 0.9);
          p.hands = [[0.25 + reach, -0.1, 0.62], [0.5 + reach, 0.06, 0.64]];
          p.feet = [[0.16, -0.12], [-0.12, 0.12]];
          p.lean = 0.05 + 0.3 * reach;
          p.props.push({ at: [0.8, 0], prims: [
            { line: [[0.05 + reach, 0, 0.6], [1.35 + reach, 0, 0.56]], col: ink('wood', 3), w: 2 },
            { dot: [1.42 + reach, 0, 0.56], r: 1.6, col: ink('white', 4) },
          ] });
        } else {
          // Fetching the next shot and heaving it up to the muzzle.
          const lift = pulse((ph * 0.55) % 1);
          const bx = 0.3 + 0.25 * lift;
          const bu = 0.3 + 0.45 * lift;
          p.hands = [[bx, -0.13, bu], [bx, 0.13, bu]];
          p.crouch = 0.6 * (1 - lift);
          p.lean = 0.1;
          p.props.push({ at: [bx, 0], prims: shot(ship.board.ammo[g.side], bx, bu) });
        }
        break;
      case 'standby':
        if (slot % 2 === 0) {
          // The gun captain: linstock at the ready, its match glowing and spitting sparks.
          const glow = Math.sin(ph * 13) > 0;
          const q = Math.floor(ph * 5) % 3;
          p.hands = [[0.3, 0.22, 0.68], [-0.02, -0.34, 0.5]];
          p.feet = [[0.14, -0.12], [-0.1, 0.12]];
          p.props.push({ at: [0.4, 0.2], prims: [
            { line: [[0.25, 0.22, 0.55], [0.62, 0.16, 1.2]], col: ink('wood', 1) },
            { dot: [0.64, 0.16, 1.26], r: glow ? 1.2 : 0.6, col: ink('fire', glow ? 1 : 2) },
            { dot: [0.64 + (q - 1) * 0.12, 0.16, 1.4 + q * 0.06], r: 0, col: ink('gold', 3) },
          ] });
        } else {
          // Crouched on the tackle, bouncing on his toes, ready to run her out.
          p.hands = [[0.38, -0.15, 0.4], [0.38, 0.15, 0.4]];
          p.feet = [[0.05, -0.14], [0.05, 0.14]];
          p.crouch = 0.45;
          p.lean = 0.12;
          p.hop = 0.03 * Math.abs(Math.sin(ph * 5));
        }
        break;
      case 'pump': {
        // Heaving on the brake: hauled up high as his end rises, then thrown
        // down with his whole weight, knees bent, as it falls; the men at the
        // two ends work against each other.
        const end = (c.x - g.x) * Math.cos(g.turn ?? 0) + (c.y - g.y) * Math.sin(g.turn ?? 0);
        const hv = this.#pumpBeat(g) * (end < 0 ? -1 : 1);
        const up = 0.62 + 0.3 * hv;
        p.hands = [[0.4, -0.16, up], [0.4, 0.16, up]];
        p.feet = [[0.14, -0.14], [-0.1, 0.14]];
        p.crouch = 0.3 - 0.3 * hv;
        p.lean = 0.2 - 0.12 * hv;
        p.hop = 0.03 * Math.max(0, hv);
        p.props.push({ at: [0.5, 0], prims: [{ line: [[0.4, -0.3, up], [0.4, 0.3, up]], col: ink('wood', 3), w: 2 }] });
        break;
      }
      case 'carpenter': {
        // On his knees: a slow lift of the maul, a quick blow, and a bonk.
        const beat = (ph * 1.6) % 1;
        const raise = beat < 0.7 ? beat / 0.7 : 1 - (beat - 0.7) / 0.3;
        const hu = 0.25 + 0.6 * raise;
        p.hands = [[0.42, -0.15, 0.2], [0.36, 0.16, hu]];
        p.feet = [[-0.25, -0.12], [-0.25, 0.12]];
        p.crouch = 1;
        p.lean = 0.12;
        if (g && !g.isPump) p.props.push({ at: [0.55, -0.05], prims: [{ box: [0.55, -0.05, 0], w: 7, h: 3, col: ink('wood', 5) }] });
        const prims = [
          { line: [[0.36, 0.16, hu], [0.5, 0.16, hu + 0.2]], col: ink('wood', 1) },
          { box: [0.52, 0.16, hu + 0.22], w: 4, h: 3, col: ink('iron', 2) },
        ];
        if (beat > 0.68 && beat < 0.88) prims.push({ dot: [0.62, 0.1, 0.1], r: beat < 0.78 ? 1.5 : 2.5, col: ink('gold', 3) });
        p.props.push({ at: [0.4, 0.18], prims });
        break;
      }
      case 'rigger': {
        // Hauling hand over hand on a line up to the masthead, leaning back on it.
        const sw = Math.sin(ph * 3.4);
        p.hands = [[0.3 + 0.14 * sw, -0.05, 0.85 + 0.22 * sw], [0.3 - 0.14 * sw, 0.05, 0.85 - 0.22 * sw]];
        p.feet = [[0.2, -0.12], [-0.16, 0.12]];
        p.lean = -0.1 - 0.06 * Math.abs(sw);
        p.crouch = 0.2 + 0.15 * Math.abs(sw);
        const reach = g ? Math.max(0.6, Math.hypot(g.x - c.x, c.y) * toFig) : 1;
        const top = Math.max(p.hands[0][0], p.hands[1][0]);
        p.props.push({ at: [-1, 0], prims: [
          { dot: [-0.38, 0.22, 0], r: 2.5, col: ink('wood', 4) },
          { dot: [-0.38, 0.22, 0], r: 1, col: ink('wood', 2) },
          { line: [[-0.3, 0.2, 0], [0.05, 0.05, 0.5], [top, 0, 0.88], [Math.min(reach, 2.5), 0, 1.9]], col: ink('wood', 5) },
        ] });
        break;
      }
      case 'surgeon': {
        if (g?.care?.drag) {
          // Shoving him along the deck to the rail, bent low over him, step by step.
          const st = Math.sin(ph * 7);
          p.hands = [[0.45, -0.12, 0.22], [0.45, 0.12, 0.22]];
          p.feet = [[0.06 + 0.1 * st, -0.12, 0.05 * Math.max(0, st)], [-0.14 - 0.1 * st, 0.12, 0.05 * Math.max(0, -st)]];
          p.crouch = 0.35;
          p.lean = 0.2;
          break;
        }
        // On his knees at the fallen man's side, his bag by him: hands locked,
        // pumping hard at his chest, then bending low to breathe for him.
        p.crouch = 1;
        p.feet = [[-0.1, -0.12], [-0.1, 0.12]];
        if ((ph * 0.3) % 1 < 0.72) {
          const push = pulse((ph * 3.2) % 1);
          p.hands = [[0.4, -0.03, 0.3 - 0.16 * push], [0.4, 0.03, 0.3 - 0.16 * push]];
          p.lean = 0.1 + 0.06 * push;
          p.crouch = 1 + 0.25 * push; // down onto his hands with his weight
        } else {
          p.hands = [[0.3, -0.2, 0.1], [0.3, 0.2, 0.1]];
          p.lean = 0.2;
          p.crouch = 1.35;
        }
        p.props.push({ at: [0.05, 0.42], prims: [
          { box: [0.05, 0.42, 0.06], w: 4, h: 3, col: ink('ink', 1) },
          { box: [0.05, 0.42, 0.13], w: 2, h: 1, col: ink('gold', 3) },
        ] });
        break;
      }
      case 'repel':
      case 'musket': {
        if (c.musket > 0 && c.firedAge > 0.45) {
          // Reloading: musket upright, the ramrod flying up and down.
          const ram = Math.abs(Math.sin(ph * 5)) * 0.25;
          p.hands = [[0.22, 0.12, 0.6], [0.26, 0.1, 1.05 + ram]];
          p.hands[1] = [0.22, 0.14, 1.45 + ram];
          p.props.push({ at: [0.3, 0.12], prims: [
            ...musket([0.22, 0.14, 0.05], [0.22, 0.14, 1.27]),
            { line: [[0.22, 0.14, 0.95 + ram], [0.22, 0.14, 1.45 + ram]], col: ink('white', 3) },
          ] });
        } else {
          // Taking aim over the rail; a kick and a flash as he fires.
          const kick = Math.max(0, 1 - c.firedAge / 0.25);
          p.hands = [[0.18, 0.1, 0.84], [0.55, 0.03, 0.88]];
          p.feet = [[0.18, -0.12], [-0.12, 0.12]];
          p.lean = 0.06 - 0.16 * kick;
          const prims = musket([-0.12, 0.14, 0.82], [1.1, 0.02, 0.94]);
          if (c.firedAge < 0.12) {
            prims.push({ dot: [1.25, 0.02, 0.95], r: 2.5, col: ink('fire', 1) });
            prims.push({ dot: [1.25, 0.02, 0.95], r: 1.2, col: ink('gold', 3) });
          }
          p.props.push({ at: [0.6, 0.05], prims });
        }
        if (c.firedAge < 1.3) {
          // The smoke of his last shot, drifting off over the side.
          const q = c.firedAge / 1.3;
          p.props.push({ at: [2, 0], prims: [{ dot: [1.25 + q * 0.7, 0, 0.95 + q * 0.6], r: Math.round(2 + q * 4), col: ink('white', q < 0.6 ? 4 : 3) }] });
        }
        break;
      }
      default: // waiting in the waist, each in his own way
        switch (IDLE[c.id % IDLE.length]) {
          case 'jig': {
            // Dancing a hornpipe: arms folded, kicking up his heels.
            const hop = Math.sin(ph * 7);
            p.hands = [[0.16, 0.1, 0.66, -1], [0.17, -0.1, 0.6, 1]];
            p.feet = [[0.05 + 0.2 * Math.max(0, hop), -0.12, 0.2 * Math.max(0, hop)], [0.05 + 0.2 * Math.max(0, -hop), 0.12, 0.2 * Math.max(0, -hop)]];
            p.hop = 0.1 * Math.abs(hop);
            break;
          }
          case 'hips':
            // Hands on hips, tapping a foot.
            p.hands = [[0.02, -0.33, 0.52], [0.02, 0.33, 0.52]];
            p.feet = [[0.08, -0.12, 0.07 * Math.max(0, Math.sin(ph * 6))], [0.02, 0.12]];
            break;
          case 'stretch': {
            // A great stretch and a yawn now and then.
            const q = (ph * 0.2) % 1;
            if (q < 0.22) {
              const u = pulse(q / 0.22);
              p.hands = [[0.04, -0.29 - 0.08 * u, 0.42 + 0.95 * u], [0.04, 0.29 + 0.08 * u, 0.42 + 0.95 * u]];
              p.hop = 0.04 * u;
            }
            break;
          }
          default:
            // Hands behind his back, looking about him.
            p.hands = [[-0.12, -0.15, 0.48], [-0.12, 0.15, 0.48]];
            p.look = Math.sin(ph * 0.8) * 1.1;
            break;
        }
        break;
    }
    return p;
  }

  /**
   * The captain: walking his deck with his hands clasped behind him, or at the
   * wheel conning her himself; when her guns fire he's out with his sword,
   * waving it over his head.
   */
  #captainPose(c, ship, ph, p, toFig) {
    if (!c.atPost) {
      const st = Math.sin(ph * 6);
      p.feet = [[0.2 * st, -0.11, 0.06 * Math.max(0, -st)], [-0.2 * st, 0.11, 0.06 * Math.max(0, st)]];
      p.hands = [[-0.14, -0.13, 0.5], [-0.14, 0.13, 0.5]];
      p.hop = 0.02 * Math.abs(Math.cos(ph * 6));
      return p;
    }
    p.hands = this.#wheelHands(1.12, toFig);
    p.feet = [[0.02, -0.15], [-0.04, 0.15]];
    p.lean = 0.04;
    if (ship.board.guns.some((g) => g.firedAge < SWORD_TIME)) {
      // Her guns are speaking: one hand keeps the wheel, the other waves his sword over his head.
      const fl = Math.sin(ph * 9) * 0.08;
      p.hands[1] = [0.3, 0.3, 1.0 + fl];
      p.props.push({ at: [0.6, 0.3], prims: [
        { line: [[0.3, 0.3, 1.0 + fl], [0.75, 0.32, 1.85 + fl * 2]], col: ink('white', 5) },
        { dot: [0.32, 0.3, 1.03 + fl], r: 1, col: ink('gold', 2) },
      ] });
    }
    return p;
  }

  /**
   * Swinging across to the enemy on a line from the rigging: hanging by one
   * hand with his feet tucked, cutlass out in the other, up off the deck in
   * the middle of the swing. The line runs up toward the yard he swung from,
   * leaning back toward it as he goes.
   */
  #swingPose(c, p, toFig) {
    const w = c.swing;
    const u = Math.min(1, w.t / GRAPPLE.swingTime);
    const lift = Math.sin(Math.PI * u) * 1.3;
    const grip = [0.05, -0.12, 1.85];
    p.hands = [grip, [0.32, 0.26, 1.15]];
    p.feet = [[0.2, -0.08, 0.18], [0.28, 0.1, 0.12]];
    p.hop = lift;
    p.lean = 0.05;
    p.crouch = 0.5;
    const span = Math.hypot(w.x1 - w.x0, w.y1 - w.y0) * toFig;
    const top = [grip[0] + (0.5 - u) * -span * 0.6, grip[1], 4 - lift];
    p.props.push({ at: [0, -0.12], prims: [{ line: [grip, top], col: ink('wood', 5) }] });
    p.props.push(cutlass(0.32, 0.26, 1.15, 0.5));
    return p;
  }

  /**
   * Where a manned pump's brake is in its stroke, -1 to 1. It keeps time with
   * the clock rather than the sim, so the men heave on while the captains plan.
   */
  #pumpBeat(pump) {
    return Math.sin(this.time * CREW.animRate * PUMP_BEAT + pump.id * 1.9);
  }

  /**
   * Hands on the wheel's spokes for the man at the helm (standing just abaft
   * it, facing forward), in his own frame. `scale` is his size (the captain's
   * a little larger). He shifts his grip as he puts the wheel over.
   */
  #wheelHands(scale, toFig) {
    const f = ((HELM.x - HELM.stand) * toFig) / scale - 0.04;
    const { r, h } = WHEEL;
    const turn = Math.max(-0.6, Math.min(0.6, this.wheel * 0.3));
    return [-1, 1].map((e) => {
      const a = Math.PI / 2 - e * 1.1 - turn; // ten to two: left hand to port, right to starboard
      return [f, (r * Math.cos(a)) / scale, (h + r * Math.sin(a)) / scale];
    });
  }

  /**
   * The ship's wheel standing on its pedestal, drawn upright like the men: a
   * spoked rim facing fore and aft, so it's seen face on when she heads up or
   * down the screen and edge on when she heads across it. It turns as she does.
   */
  #drawWheel(ctx, x, y, p, dev) {
    this.wheelView = viewFor(this.rot, this.wheelView);
    const step = Math.round(this.wheel / (Math.PI / 16)); // turned in steps of a sixteenth of a half turn
    const a0 = (step * Math.PI) / 16;
    const { r, h } = WHEEL;
    const prims = [];
    for (const e of [-1, 1]) prims.push({ line: [[-0.05, e * 0.1, 0], [-0.05, e * 0.1, h]], col: ink('wood', 1), w: 2 });
    prims.push({ line: [[-0.05, -0.16, 0.06], [-0.05, 0.16, 0.06]], col: ink('wood', 1), w: 2 });
    for (let i = 0; i < 8; i++) {
      const a = a0 + (i * Math.PI) / 4;
      const end = [0, 1.35 * r * Math.cos(a), h + 1.35 * r * Math.sin(a)];
      prims.push({ line: [[0, 0, h], end], col: ink('wood', 3) });
      prims.push({ dot: end, r: 0.7, col: ink('wood', 4) });
    }
    const rim = [];
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * TAU;
      rim.push([0, r * Math.cos(a), h + r * Math.sin(a)]);
    }
    prims.push({ line: rim, col: ink('wood', 2), w: 2 });
    prims.push({ dot: [0, 0, h], r: 1, col: ink('gold', 2) });
    // Heights fitted to the men's build, as their hands on the spokes are.
    for (const q of prims) {
      if (q.line) q.line = q.line.map(([f, s, u]) => [f, s, bodyHeight(u)]);
      if (q.dot) q.dot = [q.dot[0], q.dot[1], bodyHeight(q.dot[2])];
    }
    const sp = thingSprite(`wheel${step & 7}`, prims, this.wheelView);
    drawPicture(ctx, sp, dev(x - sp.ax * p), dev(y - sp.ay * p), dev(sp.w * p), dev(sp.h * p));
  }

  /** The planned end of a move: a pale outline of her hull and sails (smooth lines, like the rest of the plotting). */
  #ghost(ctx, ship, x, y, rot, s) {
    const T = (u, v) => [u * s, v * s];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    hullPath(ctx, T);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = Math.max(1.5, s * 0.16);
    ctx.stroke();
    for (const m of ship.board.masts) {
      if (!m.up) continue;
      const half = m.yard * Math.max(0.2, m.cloth) * 0.95;
      ctx.beginPath();
      ctx.moveTo(...T(m.x - 0.1, -half));
      ctx.quadraticCurveTo(...T(m.x - 0.1 + 2.5, 0), ...T(m.x - 0.1, half));
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** A cutlass in his hand at (f, s, u): the blade raised from the hilt and swung forward by `swing` (-1 back over his shoulder, 1 cutting down). */
function cutlass(f, s, u, swing) {
  const a = 1.1 - swing * 0.9; // the blade's angle up from forward
  const tip = [f + Math.cos(a) * 0.5, s + 0.02, u + Math.sin(a) * 0.5];
  return { at: [f + 0.3, s], prims: [
    { line: [[f, s, u], tip], col: ink('white', 4) },
    { line: [[f, s - 0.08, u], [f, s + 0.08, u]], col: ink('gold', 2) },
  ] };
}

/**
 * A musket from its butt to its muzzle (points in his frame): the same piece
 * whatever he's doing with it, aimed or stood up to load. A short wooden stock,
 * a pixel of iron at the lock, and a lighter iron barrel.
 */
function musket(butt, muzzle) {
  const at = (t) => butt.map((v, k) => v + (muzzle[k] - v) * t);
  return [
    { line: [at(0.36), muzzle], col: ink('iron', 2) },
    { line: [butt, at(0.4)], col: ink('wood', 2), w: 2 },
    { dot: at(0.38), r: 0, col: ink('iron', 3) },
  ];
}

/** A round shot, a chain shot or a canvas bag of grape, carried in both hands at (f, 0, u). */
function shot(ammo, f, u) {
  if (ammo === 'grape') return [{ dot: [f, 0, u], r: 2.5, col: ink('canvas', 1) }, { dot: [f, 0.04, u + 0.04], r: 0, col: ink('canvas', 0) }];
  if (ammo === 'chain') {
    return [
      { line: [[f, -0.13, u], [f, 0.13, u]], col: ink('iron', 3) },
      { dot: [f, -0.15, u], r: 1.5, col: ink('dusk', 1) },
      { dot: [f, 0.15, u], r: 1.5, col: ink('dusk', 1) },
    ];
  }
  return [{ dot: [f, 0, u], r: 2, col: ink('iron', 1) }, { dot: [f, -0.05, u + 0.05], r: 0, col: ink('iron', 3) }];
}

/** The nearest of `men` to `c`. */
function nearest(c, men) {
  let best = null;
  let bd = Infinity;
  for (const m of men) {
    const d = (m.x - c.x) ** 2 + (m.y - c.y) ** 2;
    if (d < bd) {
      bd = d;
      best = m;
    }
  }
  return best;
}

/** The hull as drawn for the planned end of a move, in ship-local units: near enough the outline hits are traced against (hitbox.js). */
function hullPath(ctx, T) {
  const p = (x, y) => T(x, y);
  ctx.beginPath();
  ctx.moveTo(...p(-16, -4.6));
  ctx.lineTo(...p(-14.5, -5.4));
  ctx.bezierCurveTo(...p(-6, -6), ...p(4, -6), ...p(9, -4.6));
  ctx.quadraticCurveTo(...p(14, -2.6), ...p(17.5, 0));
  ctx.quadraticCurveTo(...p(14, 2.6), ...p(9, 4.6));
  ctx.bezierCurveTo(...p(4, 6), ...p(-6, 6), ...p(-14.5, 5.4));
  ctx.lineTo(...p(-16, 4.6));
  ctx.closePath();
}

