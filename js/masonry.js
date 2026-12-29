// How the fort looks that a port's battery is the front of (`Plinth`, bluffs.js): the battery's own walls carried on round it in the same stone, laid and lit just as `fortArt.js` has them, a flagged yard behind with a
// guardhouse in the corner of it, a gate, and a ramp down from there to a causeway. Built up on a reef or a mole's head, its walls go down in courses with boulders tipped about their foot. As a bluff is, it's drawn as if
// seen a little from the south: its top lies where it lies on the map, never lifted up the picture, so it hides no ship, and its walls hang down from its edges, the southern ones showing most. One small picture, painted as
// its land is made; the battery itself, with its guns and people, is drawn over it as it always is.

import { joint } from './barbary.js';
import { RAISED } from './config.js';
import { SX, SY } from './land.js';
import { course } from './fortArt.js';
import { ART_UNIT as U, SUN_FLAT, SUN_UP, hash } from './pixels.js';
import { pictured } from './packed.js';
import { RAMPS } from './palette.js';
import { inBox, inRing } from './util.js';

const CORDON = { at: 2.2, deep: 0.8 }; // the moulding round a fort that's built up: how far down from the top its lower edge is, and how deep it is, units of its height
const LEDGE = 1.2;               // units that the footing of a battery's walls stands out from them, where it's part of a quay
const WING = RAISED.fort.wall / 2;
const RATE = SUN_UP / SUN_FLAT;  // how much higher a thing must stand for each unit further off to throw its shadow this far, as a battery's walls do
const HOUSE = { u: 3.3, v: 5.6, half: 2.2, h: 3.2, dome: 1.6 }; // its guardhouse: how far in from the back and the left-hand wall its middle lies, half its breadth, and how high it and its dome stand, units
const ISO = 0.35;               // how far up the picture what stands is drawn, a unit of its height
const COURSE = 1.9;             // units of its height to a course of stone
const SKIRTS = RAISED.footing + 2; // units out from a fort's box past which there's none of its walls' foot, nor of the boulders about it
const OFF = { d: -99, wide: 1, nx: 0, ny: 0 }; // ...and so how a point out there lies
const DARK = [24, 20, 34], ON_SEA = 96, ON_LAND = 118; // its shadow, and how strong it lies on each, of 255
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

/** A boulder's tone at a point among those tipped about its foot, or null: each a lump of flat sides, lit from the upper left. */
function boulder(x, y, near) {
  let best = null;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const a = Math.floor(x / 1.7) + i, b = Math.floor(y / 1.7) + j;
    if (hash(a, b, 91) > near) continue;
    const r = 0.55 + hash(a, b, 92) * 0.5, t = hash(a, b, 95) * 3, dx = x - (a + 0.25 + hash(a, b, 93) * 0.5) * 1.7, dy = y - (b + 0.25 + hash(a, b, 94) * 0.5) * 1.7;
    const p = dx * Math.cos(t) + dy * Math.sin(t), q = dy * Math.cos(t) - dx * Math.sin(t), d = Math.max(Math.abs(p) * 0.85, Math.abs(q), Math.abs(p) * 0.6 + q * 0.75);
    if (d < r) best = Math.max(best ?? 0, 2.6 - ((dx + dy) / r) * 1.1);
  }
  return best;
}

/** What keeps off a fort, as an area of the land's rock is asked (`onRock`, land.js). */
export const footOf = (p) => ({ cx: (p.box.x0 + p.box.x1) / 2, cy: (p.box.y0 + p.box.y1) / 2, r: Math.hypot(p.box.x1 - p.box.x0, p.box.y1 - p.box.y0) / 2 + 5, edge: (x, y) => p.under(x, y) });

/** A fort painted, standing on land whose chart is `ch`: an area of the land's rock (land.js, `drawArea`). `pace` lets a frame in between one row and the next. */
export async function paintPlinth(p, ch, pace) {
  const pad = 3 + RAISED.footing + p.high * RAISED.shade * 0.8, x0 = 2 * Math.floor((p.box.x0 - pad) / 2), y0 = 2 * Math.floor((p.box.y0 - pad) / 2), w = 11 * Math.ceil((p.box.x1 + pad - x0) / 2), h = 11 * Math.ceil((p.box.y1 + pad - y0) / 2);
  const im = new Uint8ClampedArray(w * h * 4), inks = Object.fromEntries([p.of, p.recipe.floor ?? p.of, 'oldrock', 'weed', 'white', 'ink', 'wood', 'stone', 'tile'].map((k) => [k, RAMPS[k].map(rgb)]));
  const { wall: WALL, kerb: KERB, parapet: HIGH, steps: STEPS } = RAISED.fort;
  const lodging = (p.high || p.recipe.sheer) && p.recipe.gate !== 'right'; // (one built against a castle has no need of a guardhouse)
  const put = (n, ramp, tone, a = 255) => { const c = Array.isArray(ramp) ? ramp : inks[ramp][Math.max(0, Math.min(inks[ramp].length - 1, Math.round(tone)))]; n *= 4; im[n] = c[0]; im[n + 1] = c[1]; im[n + 2] = c[2]; im[n + 3] = a; };
  /** The top of one of its walls, `wall` in from its face and `along` it, that looks toward the sun by `sun`, seen from above as the battery's are: dressed blocks, bright along the edge toward the sun and dark along the other. */
  const atop = (n, wall, thick, along, sun) => {
    const b = Math.floor(wall * U), last = Math.round(thick * U) - 1;
    let tone = 4 + course(Math.floor(along * U + 500), b, 9, 4, 7) * (b === 0 ? 0 : 1);
    if (b === 0) tone += sun > 0.25 ? 1 : sun < -0.25 ? -1.5 : 0; else if (b >= last) tone += sun < -0.25 ? 1 : sun > 0.25 ? -1.5 : 0;
    if (p.recipe.banded && wall < 0.9) tone = ((along % 2.6) + 2.6) % 2.6 < 1.5 ? 5 : 1.6; // (battlements, as the city's walls have)
    put(n, p.of, tone);
  };
  /** Whether a wall of its own stands between a point and the sun, `up` units above the yard. */
  const shaded = (x, y, up = 0) => { for (let t = 0.3; t * RATE + up < HIGH; t += 0.4) if (p.walled(x + SX * t, y + SY * t)) return true; return false; };
  /** Where a point lies from the middle of the guardhouse, square to the fort: inside it, over 0. */
  const house = (x, y) => { const [u, v] = p.local(x, y); return HOUSE.half - Math.max(Math.abs(u + p.back - HOUSE.u), Math.abs(v + p.half - WALL - HOUSE.v)); };
  /** What shows of the guardhouse at a point: [tone, ramp], or null. White, with a dome, as the town's are; or of the fort's own stone under a ridged roof (`lodge: 'ridge'`), as Malta's, or one of the town's own tiles ('tile'), as Gibraltar's. */
  const { lodge: kind, sheer } = p.recipe, ridged = kind === 'ridge' || kind === 'tile', walls = ridged ? p.of : 'white';
  const lodge = (x, y) => {
    const [u, v] = p.local(x, y + (HOUSE.h + 0.6) * ISO), r = Math.hypot(u + p.back - HOUSE.u, v + p.half - WALL - HOUSE.v);
    if (!ridged && r < HOUSE.dome) { const [a, b] = p.local(x + 3, y + 4), [e, f] = p.local(x, y); return [4.4 - ((u + p.back - HOUSE.u) * (a - e) + (v + p.half - WALL - HOUSE.v) * (b - f)) / 5 / HOUSE.dome * 1.6 - (r > HOUSE.dome - 0.25 ? 0.6 : 0), 'white']; }
    const e = house(x, y + HOUSE.h * ISO);
    if (e > 0 && ridged) { const [, q] = p.local(x, y + HOUSE.h * ISO), a = q + p.half - WALL - HOUSE.v; return [Math.abs(a) < 0.2 ? 5 : e < 0.25 ? 4 : a < 0 === (p.c * SY - p.s * SX > 0) ? 2 : 3, kind === 'tile' ? 'tile' : 'stone']; }
    if (e > 0) return [e < 0.4 ? 5 : 4, 'white'];
    for (let t = 0.1; t < HOUSE.h * ISO; t += 0.15) if (house(x, y + t) > 0) { const [, q] = p.local(x, y + t); return Math.abs(q + p.half - WALL - HOUSE.v) < 0.55 && t < 0.9 ? [0, 'wood'] : [2.6, walls]; }
    return null;
  };
  const paving = p.recipe.floor ?? p.of;
  const { fort, cast } = p, clear = { x0: fort.x0 - SKIRTS, y0: fort.y0 - SKIRTS, x1: fort.x1 + SKIRTS, y1: fort.y1 + SKIRTS };
  for (let j = 0, n = 0; j < h; j++, await pace()) for (let i = 0; i < w; i++, n++) {
    const x = x0 + (i + 0.5) / U, y = y0 + (j + 0.5) / U, at = p.within(x, y), way = p.onWay(x, y), wing = p.wings.length ? p.onWing(x, y) : null, off = !(way?.d > -1.6) && !(wing?.d > -LEDGE) && !inBox(clear, x, y);
    if (off && !inBox(cast, x, y)) continue; // (nothing of it so far off, nor its shadow)
    if (wing?.d > 0 && !(at.d > 0 && at.wall < at.thick)) { atop(n, wing.across, 2 * WING, wing.along, wing.nx * SX + wing.ny * SY); continue; }
    if (at.d > 0) {
      const { wall, thick, behind, along, nu, nv, u, v } = at, sun = (nu * p.c - nv * p.s) * SX + (nu * p.s + nv * p.c) * SY;
      if (wall < thick && !at.open) {
        atop(n, wall, thick, along, sun);
        continue;
      }
      const lodged = lodging && lodge(x, y);
      if (lodged) { put(n, lodged[1], lodged[0]); continue; }
      let dim = shaded(x, y) ? 1.5 : 0;
      if (!dim && lodging) for (let t = 0.3; t * RATE < HOUSE.h && !dim; t += 0.4) if (house(x + SX * t, y + SY * t) > 0) dim = 1.5;
      if (behind < KERB && !at.open) { put(n, p.of, (behind < 0.25 ? 5 : 4) - (behind > KERB - 0.2 ? 1.5 : 0) - dim * 0.7); continue; } // a low kerb across the back
      if (!p.high) { if (sheer) put(n, paving, (joint(x + 900, y + 900, 2.6, 1.8) ? 2 : 3) - dim); else if (dim) put(n, DARK, 0, ON_LAND); continue; } // (its yard is only the ground it stands on: the paving of the quay, laid just as that is, or bare earth)
      put(n, paving, (joint(v + 90, u + 90, 3.4, 2.1) ? 3 : 4) - (sheer ? 1 : 0) - dim); // (in the same stone as the quay, if it's part of one)
      continue;
    }
    if (way?.d > 0) {
      // The ramp down from its gate, in broad steps, and the causeway beyond, paved, with a kerb to it.
      const dim = p.holds(x + SX * 1.2, y + SY * 1.2) || p.holds(x + SX * 3, y + SY * 3) ? 1.3 : 0;
      if (way.ramp) { const step = Math.floor(way.along / 0.95); put(n, p.of, way.d < 0.4 ? 5 - dim : 4.4 - (step / (p.ramp / 0.95)) * 1.2 - (way.along - step * 0.95 < 0.22 ? 1.4 : 0) - dim); } else put(n, p.of, (way.d < 0.55 ? 5 : way.d < 0.75 ? 2.6 : joint(x + 900, y + 900, 2.6, 1.7) ? 3 : 4) - dim);
      continue;
    }
    const step = p.onSteps(x, y);
    if (step) {
      // Each step a pale edge and a darker tread, falling darker toward its foot, between two low cheeks of stone.
      const k = Math.floor(Math.max(0, step.a) / STEPS.tread), rim = Math.max(0, step.a) - k * STEPS.tread;
      put(n, p.of, step.b > STEPS.half - 0.55 ? (step.b > STEPS.half - 0.2 ? 3 : 5) : rim < 0.24 ? 5 : rim > STEPS.tread - 0.24 ? 1 : 3.8 - k * 0.45);
      continue;
    }
    if (p.onSteps(x + SX * 0.7, y + SY * 0.7) || p.onSteps(x + SX * 0.35, y + SY * 0.35)) { put(n, DARK, 0, ON_LAND); continue; }
    if (!p.high && sheer && (at.d > -LEDGE || wing?.d > -LEDGE)) { put(n, p.of, p.holds(x, y - LEDGE) || p.walled(x, y - LEDGE) ? 1.4 : 3); continue; } // the footing course under its walls, dark on the south, and what shows of the quay between its picture and the town's
    const soft = () => ON_LAND + (ON_SEA - ON_LAND) * Math.max(0, Math.min(1, 0.5 - ch.at(x, y) / 0.08)); // how dark its shadow is, on land or on water: from the one to the other by degrees, or a line shows across it where the beach goes under
    if (!p.high) { if (sheer ? p.shades(x, y) : shaded(x, y, 0)) put(n, DARK, 0, soft()); continue; }
    const { d, wide, nx, ny } = off ? OFF : p.face(x, y), f = -d / wide, wet = ch.at(x, y) < 0.02, stone = f < 0.72 || -d > wide + 1.5 || way?.d > -1.5 || sheer ? null : boulder(x, y, 0.95 - Math.max(0, -d - wide) * 0.45);
    if (stone !== null) { put(n, 'oldrock', stone - (f < 0.9 ? 0.4 : 0)); continue; }
    if (f < 1) {
      // Its walls, in courses, each stone's joints broken over the last; the lowest dark with weed where they stand in the sea.
      const { along } = inRing(p.ring, x, y), up = p.high * (1 - f), c = Math.floor(up / COURSE), sun = nx * SX + ny * SY, m = along + (c % 2) * 1.6, k = Math.floor(m / 3.2);
      let tone = 2.6 + sun * 1.5 - f * 0.7 + (hash(k, c, 41) < 0.25 ? 0.6 : 0);
      if (up - c * COURSE < COURSE * 0.24 || (m - k * 3.2 < 0.2 && hash(k, c, 43) < 0.7)) tone -= 0.9;
      // (A moulding runs round it a little under the top, as engineers of the time built them: pale, with a line of shadow below.)
      if (up > p.high - CORDON.at && up < p.high - CORDON.at + CORDON.deep) tone = 3.6 + sun; else if (up > p.high - CORDON.at - 0.4 && up < p.high - CORDON.at) tone -= 1;
      const brick = p.recipe.banded && c % 2 === 1 && up - c * COURSE > COURSE * 0.3; // (every other course of brick)
      put(n, wet && f > 0.8 ? 'weed' : brick ? 'tile' : p.of, wet && f > 0.8 ? 1 : tone);
      continue;
    }
    // The causeway's own side, no higher than a man, showing to the south.
    const over = way && way.d > -1.3 ? p.onWay(x, y - 1) : null;
    if (over?.d > 0) { put(n, wet ? 'weed' : p.of, wet && over.d < 0.45 ? 1 : 1.6); continue; }
    // Its shadow, from the edge whose foot lies as far down the picture as its wall is tall.
    if (p.shades(x, y)) put(n, DARK, 0, soft());
  }
  return { ...pictured(new Uint32Array(im.buffer), w, h), x0, y0, w, h, ...footOf(p) };
}
