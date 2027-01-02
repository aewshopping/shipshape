// The boats ships carry (`BOATS`): each a rowing boat like any in the battle, at her longest, with a deck plan, oars,
// holes and water of her own (`Shipboard`), and the hands lent her by the ship she belongs to. What she's about is
// `op`, the party she carries (boarding.js, which launches, steers and hoists her); here is the boat herself, the
// places alongside a ship where boats lie, and how boats keep out of each other's way. Headless: no DOM, no canvas.

import { BOATS, DUTIES, HULLS, TRANSFER } from './config.js';
import { hullOverlap, toLocal } from './hitbox.js';
import { Shipboard } from './shipboard.js';
import { deriveStats, designOf, lengthRange } from './shipyard.js';
import { clamp01 } from './util.js';

/** Every ship's boat is built to one design: the rowing boat, as long as she comes. */
const DESIGN = designOf('rowboat', { extra: lengthRange(HULLS.rowboat)[1], crew: BOATS.crew });
const STATS = deriveStats(DESIGN);
/** Their deck plan, the same for them all. */
export const BOAT_PLAN = STATS.plan;

/** What her people do, first things first: her leaks, then the oars, then the wounded, and bailing for the rest; and with the water gaining on her, all of them bail before they row. */
const order = (...first) => Object.freeze([...first, ...DUTIES.filter((d) => !first.includes(d))]);
const PULLING = order('carpenters', 'oars', 'surgeon', 'bailers', 'idlers');
const SWAMPED = order('carpenters', 'bailers', 'oars', 'surgeon', 'idlers');

let boatId = 1;

/** A point of a ship's or boat's own frame, in the world. */
function toWorld(s, lx, ly) {
  const c = Math.cos(s.heading), n = Math.sin(s.heading);
  return { x: s.x + lx * c - ly * n, y: s.y + lx * n + ly * c };
}

/**
 * A ship's boat in the water. Her people are in `board.crew`, each still one of the crew of whatever ship he's from
 * (`c.home`), with `c.raft` this boat and his x, y in her frame. She's read by the painter (`ShipArt`) as if she were a ship.
 */
export class Boat {
  /** One of `mother`'s, for the party `op`, at place `k` alongside her (`placesBy`). */
  constructor(op, mother, k) {
    this.id = 1e5 + boatId++;
    this.isBoat = true;
    this.op = op;
    this.mother = mother;
    this.team = this.origin = op.team;
    this.state = 'load'; // 'load', taking in the party; 'row'; 'up', made fast while her people go up a ship's side; or 'take', lying off a shore to take men in
    this.place = { ship: mother, k }; // where alongside what ship she lies, or is making for
    this.fast = true;    // ...and whether she's made fast there, and goes as the ship goes
    this.clock = 0;      // seconds till the next man may leap, or till the last has
    this.fending = 0;    // seconds more of shoving off from a ship's side, along `shove`
    this.returning = false; // pulling back to the ship she came from (or the nearest of her side)
    this.retarget = null;   // the ship her captain has sent her to instead, to be taken up at her next stroke
    this.orders = { to: null }; // ...or will, as the ships sail (given while he plans)
    this.landing = null; // the way in to the battery she's making for, as first found
    this.age = 0;
    this.sunk = false;
    this.speed = this.turnRate = 0;
    this.stats = STATS;
    this.ammo = { port: 'round', starboard: 'round' };
    const b = this.board = new Shipboard(this.ammo, 1, 0, BOAT_PLAN, 'light', 1);
    Object.assign(b, { crew: [], captain: null, boat: this, team: op.team, dogged: true, strikeAt: 0, duties: PULLING });
    Object.assign(this, placeBy(mother, k));
  }

  get plan() {
    return BOAT_PLAN;
  }

  /** All in her, the fallen too. */
  get men() {
    return this.board.crew;
  }

  /** Her living. */
  get hands() {
    return this.board.crew.filter((c) => c.alive);
  }

  get forward() {
    return { x: Math.cos(this.heading), y: Math.sin(this.heading) };
  }

  get velocity() {
    if (this.fast) return this.place.ship.velocity;
    return { x: Math.cos(this.heading) * this.speed, y: Math.sin(this.heading) * this.speed };
  }

  /** Still afloat with someone alive in her. */
  get alive() {
    return !this.sunk && this.board.crew.some((c) => c.alive);
  }

  /** The side whose men she carries. */
  get side() {
    return this.sunk ? null : this.team;
  }

  /** Whether she passes for a neutral's, put over by a ship who does. */
  get guise() {
    return !!this.mother.guise;
  }

  /** How full of water she is: 1, and she's gone. */
  get floodFrac() {
    return this.board.floodFrac;
  }

  // (What else the painter asks of any ship.)
  get sinking() { return false; }
  get struck() { return false; }
  get surrendered() { return false; }
  get fort() { return false; }
  get stand() { return 0; }
  get stone() { return null; }

  /** A man's hers from now on, at (x, y) in her. */
  take(c, x, y) {
    Object.assign(c, { raft: this, aboard: null, prisoner: false, goal: null, nudge: null, task: null, fight: null, afoot: null, job: 'idle', x, y });
    if (!this.board.crew.includes(c)) this.board.crew.push(c);
    this.board.assignTimer = 0;
  }

  /** ...and no longer: he's off wherever he's going. */
  leave(c) {
    const k = this.board.crew.indexOf(c);
    if (k >= 0) this.board.crew.splice(k, 1);
    if (c.raft === this) c.raft = null;
    this.board.assignTimer = 0;
  }

  /** `dt` seconds of her people's work: the oars, her leaks, the water in her and the wounded. */
  work(dt) {
    const wet = this.floodFrac;
    if (wet > BOATS.bailAt) this.swamped = true;
    else if (wet < BOATS.bailTo) this.swamped = false;
    this.board.duties = this.swamped ? SWAMPED : PULLING;
    this.board.update(dt);
  }

  /** The speed they can pull her at now: by how many of those who might are at the oars, and how much water they have to pull along with her. */
  get pace() {
    const most = Math.min(BOAT_PLAN.benches.length, this.hands.filter((c) => !c.crossing).length);
    return most ? TRANSFER.boatSpeed * Math.cbrt(this.board.rowing / most) * (1 - BOATS.flooded * this.floodFrac) : 0;
  }
}

/** How many places there are for boats alongside `ship`: as many a side as she's long enough for, those to port first. */
export const placesBy = (ship) => 2 * Math.max(1, Math.floor(ship.plan.length / BOATS.berth));

/** Place `k` alongside her: where a boat lies there, in the world, her head the way the ship's is, and `out`, straight away from her side. `off` units further out. */
export function placeBy(ship, k, off = 0) {
  const n = placesBy(ship) / 2, { stern, stem } = ship.plan.lines, side = k < n ? -1 : 1;
  const x = (stern + stem) / 2 + ((k % n) - (n - 1) / 2) * BOATS.berth;
  // Clear of her widest along the boat's own length.
  let wide = 0;
  for (const u of [-5, -2.5, 0, 2.5, 5]) wide = Math.max(wide, ship.plan.halfWidth(Math.max(stern, Math.min(stem, x + u))));
  const y = side * (wide + BOAT_PLAN.beam / 2 + TRANSFER.besideGap + off);
  const s = Math.sin(ship.heading), c = Math.cos(ship.heading);
  return { ...toWorld(ship, x, y), heading: ship.heading, out: { x: -s * side, y: c * side } };
}

/** Whether place `k` alongside `ship` is free for a boat: no other boat's, with no hull of `ships` lying there, nor the `land`. */
export function placeFree(ship, k, { boats, ships, land, by = null }) {
  if (boats.some((b) => b !== by && !b.sunk && b.place?.ship === ship && b.place.k === k)) return false;
  const at = { ...placeBy(ship, k), plan: BOAT_PLAN };
  if (land && !land.far(at.x, at.y) && land.clearance(at.x, at.y) < BOAT_PLAN.beam / 2) return false;
  return !ships.some((s) => s !== ship && !s.under && !s.escaped && hullOverlap(at, s));
}

/** How a cox bears away from the other `boats` on his way: `turn` radians off the course he'd steer, to his right unless the other's well over on that side, and the share of her pace (`slow`) he lets her make, astern of one going his way. */
export function giveWay(boat, boats) {
  let turn = 0, slow = 1;
  for (const o of boats) {
    if (o === boat || o.sunk || (o.fast && boat.place && o.place?.ship === boat.place.ship)) continue;
    const l = toLocal(boat, o.x, o.y), d = Math.hypot(l.x, l.y);
    if (l.x < 0 || d > BOATS.shy || Math.abs(l.y) > 5.5) continue;
    if (!o.fast && o.speed > 1 && Math.cos(o.heading - boat.heading) > 0.5) {
      if (Math.abs(l.y) < 3) slow = Math.min(slow, Math.max(0.3, clamp01((d - 11) / 5)));
    } else turn += (l.y > 1.5 ? -1 : 1) * 0.9 * (1 - d / BOATS.shy);
  }
  return { turn: Math.max(-1.2, Math.min(1.2, turn)), slow };
}

/** Boats too near each other shove apart, each half the way, but one made fast to a ship stays where she is. */
export function keepApart(boats) {
  const spots = (b) => [-BOATS.ends, 0, BOATS.ends].map((x) => toWorld(b, x, 0));
  for (let i = 0; i < boats.length; i++) for (let j = i + 1; j < boats.length; j++) {
    const a = boats[i], b = boats[j];
    if (a.fast && b.fast) continue;
    if (Math.hypot(a.x - b.x, a.y - b.y) > 2 * (BOATS.ends + BOATS.apart)) continue;
    let most = 0, nx = 0, ny = 0;
    for (const p of spots(a)) for (const q of spots(b)) {
      const d = Math.hypot(p.x - q.x, p.y - q.y), in_ = 2 * BOATS.apart - d;
      if (in_ > most) { most = in_; nx = d > 1e-6 ? (p.x - q.x) / d : 1; ny = d > 1e-6 ? (p.y - q.y) / d : 0; }
    }
    if (!most) continue;
    const ga = a.fast ? 0 : b.fast ? 1 : 0.5;
    a.x += nx * most * ga;
    a.y += ny * most * ga;
    b.x -= nx * most * (1 - ga);
    b.y -= ny * most * (1 - ga);
  }
}
