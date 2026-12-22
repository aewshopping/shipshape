// A line between two ships of one side, to tow by. It's thrown like the
// grappling irons, where the two hulls lie nearest and only while they pass
// slowly, and then simply holds: it isn't hauled in, the two don't share their
// way, and neither ship tows the other by any rule. Each sails as her captain
// ordered, and the line pulls on both whenever it comes taut. While it holds,
// their people fend the hulls off, so neither rams nor harms the other.
//
// What the line does to a ship's way is kept apart from what her sails give
// her: `drawn`, along her keel (forward, or back when she's held), and `slew`,
// how fast it swings her; a shove sideways goes into her `push`.
//
// Only the test bench (lab/towing.html) makes a line so far: the game's
// captains and the computer's know nothing of it.

import { GRAPPLE, SHIP, SIM_STEP, TOW, TURN_TIME } from './config.js';
import { hullGap, hullOverlap } from './hitbox.js';
import { speedAt } from './movement.js';

const clamp = (x, most) => Math.max(-most, Math.min(most, x));

/** Her weight on a line: her mass, but the further she's aground the more of the bottom goes with her. */
const weightOf = (s) => s.mass * (s.settled ? TOW.settled : s.ground ? 1 + TOW.aground * Math.max(s.ground.share, 0.25) : 1);

/** A place on ship `s` (in her frame) in the world, as an arm from her middle, and how fast it's moving. */
function placeOn(s, p) {
  const c = Math.cos(s.heading);
  const n = Math.sin(s.heading);
  const rx = p.x * c - p.y * n;
  const ry = p.x * n + p.y * c;
  const w = s.turnRate + s.slew;
  const v = s.velocity;
  return { x: s.x + rx, y: s.y + ry, rx, ry, vx: v.x + s.push.x - w * ry, vy: v.y + s.push.y + w * rx };
}

/** How readily ship `s` gives to a pull along (nx, ny) at the arm (rx, ry): along her keel, across it and round, and in all. */
function yieldsTo(s, nx, ny, rx, ry, side) {
  const f = s.forward;
  const along = nx * f.x + ny * f.y;
  const across = (-nx * f.y + ny * f.x) * side;
  const arm = rx * ny - ry * nx;
  const { length, beam } = s.plan;
  const turn = (TOW.swing * arm * 12) / (length ** 2 + beam ** 2);
  return { along, across, turn, give: along * along + (across * across) / side + turn * arm };
}

/** Put a pull of `k` into ship `s`'s way. */
function feel(s, y, k) {
  const f = s.forward;
  s.drawn += y.along * k;
  s.push.x -= f.y * y.across * k;
  s.push.y += f.x * y.across * k;
  s.slew = clamp(s.slew + y.turn * k, GRAPPLE.maxSwing);
}

/**
 * Change by `dv` how fast the places `pa` and `pb` (from `placeOn`) draw together along (nx, ny), which runs from a to
 * b: each ship takes her share as she weighs and as she lies to the pull. A `dv` below 0 thrusts them apart. `side`: how readily they give across their keels.
 */
function pull(a, pa, b, pb, nx, ny, dv, side = GRAPPLE.sideGive) {
  const ya = yieldsTo(a, nx, ny, pa.rx, pa.ry, side);
  const yb = yieldsTo(b, nx, ny, pb.rx, pb.ry, side);
  const wa = weightOf(a);
  const wb = weightOf(b);
  const ga = (2 * wb) / (wa + wb);
  const gb = (2 * wa) / (wa + wb);
  const k = dv / (ga * ya.give + gb * yb.give);
  feel(a, ya, ga * k);
  feel(b, yb, -gb * k);
}

/** A tow line between ships `a` and `b` of one side: wanted from the first, made fast once it can be thrown. */
export class Tow {
  constructor(a, b) {
    this.a = a;
    this.b = b;
    this.fast = false;
    this.ready = 0;    // seconds they've lain near and slow enough to throw it
    this.la = this.lb = null; // where it's made fast, each in her ship's frame
    this.length = 0;   // how much of it is out
    this.want = 0;     // ...and how much is wanted: it's veered or hauled to that
    this.strain = 0;   // the pull on it, 0 to 1 (for show)
  }

  /** Does it join these two? */
  joins(a, b) {
    return this.fast && ((this.a === a && this.b === b) || (this.a === b && this.b === a));
  }

  /** Why it can't be thrown yet: 'far', 'fast', or null when it can. */
  get hindrance() {
    const { a, b } = this;
    if (hullGap(a, b).dist > GRAPPLE.reach) return 'far';
    const va = a.velocity;
    const vb = b.velocity;
    return Math.hypot(va.x - vb.x, va.y - vb.y) > GRAPPLE.maxRelSpeed ? 'fast' : null;
  }

  /** Can it still be held: both ships afloat and in the battle? */
  get holds() {
    return [this.a, this.b].every((s) => !s.sinking && !s.escaped);
  }

  /** How far apart its two ends are. */
  get span() {
    const pa = placeOn(this.a, this.la);
    const pb = placeOn(this.b, this.lb);
    return Math.hypot(pb.x - pa.x, pb.y - pa.y);
  }

  update(dt, events) {
    const { a, b } = this;
    if (!this.fast) {
      this.ready = this.hindrance ? 0 : this.ready + dt;
      if (this.ready < GRAPPLE.throwTime) return;
      const g = hullGap(a, b);
      this.la = g.la;
      this.lb = g.lb;
      this.length = this.want = Math.max(TOW.least, g.dist);
      this.fast = true;
      events?.push({ type: 'tow', a, b, x: (g.pa.x + g.pb.x) / 2, y: (g.pa.y + g.pb.y) / 2 });
    }
    this.length += clamp(this.want - this.length, TOW.veer * dt);
    this.#hold(dt);
    this.#fend(dt);
  }

  /**
   * The line itself: slack, it does nothing. Taut, it stops its ends drawing apart, giving a little at first
   * (`TOW.snatch`) so she's taken up rather than brought up all standing, and then not at all.
   */
  #hold(dt) {
    const { a, b } = this;
    const pa = placeOn(a, this.la);
    const pb = placeOn(b, this.lb);
    const dx = pb.x - pa.x;
    const dy = pb.y - pa.y;
    const d = Math.hypot(dx, dy);
    const over = d - this.length;
    let dv = 0;
    if (over > 0) {
      const nx = dx / d;
      const ny = dy / d;
      const parting = (pb.vx - pa.vx) * nx + (pb.vy - pa.vy) * ny;
      // Stretched, it draws them gently back to its length.
      dv = Math.max(0, parting + Math.min(TOW.recover, over));
      if (over < TOW.stretch) dv = Math.min(dv, TOW.snatch * dt);
      pull(a, pa, b, pb, nx, ny, dv);
    }
    const strain = over > 0 ? Math.min(1, dv / (TOW.snatch * dt)) : 0;
    this.strain += (strain - this.strain) * Math.min(1, 6 * dt);
  }

  /** Hands with spars at both rails keep the hulls from meeting; a ship too fast for them bumps, and does no harm. */
  #fend(dt) {
    const { a, b } = this;
    const near = (a.plan.length + b.plan.length) / 2 + TOW.fend;
    if (Math.hypot(a.x - b.x, a.y - b.y) > near) return;
    const g = hullGap(a, b);
    if (g.dist >= TOW.fend) return;
    let nx = g.pb.x - g.pa.x;
    let ny = g.pb.y - g.pa.y;
    if (g.dist > 0.01) {
      nx /= g.dist;
      ny /= g.dist;
    } else {
      const o = hullOverlap(a, b);
      if (!o) return;
      nx = -o.normal.x;
      ny = -o.normal.y;
    }
    const pa = placeOn(a, g.la);
    const pb = placeOn(b, g.lb);
    const parting = (pb.vx - pa.vx) * nx + (pb.vy - pa.vy) * ny;
    let dv = Math.max(0, TOW.offing * (1 - g.dist / TOW.fend) - parting);
    if (g.dist > TOW.bump) dv = Math.min(dv, TOW.shove * dt);
    pull(a, pa, b, pb, nx, ny, -dv, TOW.sheer);
  }
}

/** What a line has given or taken of her way dies away: her own sails gather what they lost, the water, or the bottom, stops the rest. */
export function easeTow(s, dt) {
  const lost = s.ground ? TOW.drag[s.ground.bottom] * (1 + s.ground.grip) : s.drawn > 0 ? TOW.water : TOW.ease;
  s.drawn = Math.abs(s.drawn) < 1e-3 ? 0 : s.drawn * Math.exp(-lost * dt);
  s.slew = Math.abs(s.slew) < 1e-5 ? 0 : s.slew * Math.exp(-TOW.swingDrag * dt);
}

/** Drawn along by a line, she carries the way she has, whatever her canvas would lose her: only the water takes it off (`v`, her speed by her order). */
export const carried = (s, v, dt) => (s.drawn > 0.05 && !s.ground ? Math.max(v, s.speed * Math.exp(-TOW.water * dt)) : v);

/** As her captain plans again, whatever the line has given or taken is simply the way she has: her next order starts from it. */
export function settleWay(s) {
  const way = s.speed + s.drawn;
  s.speed = Math.max(0, way);
  s.drawn = Math.min(0, way);
}

/** A ship reckoned ahead on paper: only what the line and her order need to know of her. */
class Reckoned {
  constructor(s) {
    Object.assign(this, { x: s.x, y: s.y, heading: s.heading, plan: s.plan, mass: s.mass, ground: s.ground, settled: s.settled,
      speed: s.speed, drawn: s.drawn, slew: s.slew, push: { ...s.push }, turnRate: 0, cmd: s.command });
  }

  get forward() { return { x: Math.cos(this.heading), y: Math.sin(this.heading) }; }

  get velocity() {
    const way = this.speed + this.drawn;
    return { x: Math.cos(this.heading) * way, y: Math.sin(this.heading) * way };
  }

  step(t, dt) {
    this.speed = this.ground ? 0 : carried(this, speedAt(this.cmd, t + dt / 2), dt);
    this.turnRate = this.ground ? 0 : this.cmd.turn / TURN_TIME;
    const v = this.velocity;
    this.x += (v.x + this.push.x) * dt;
    this.y += (v.y + this.push.y) * dt;
    this.heading += (this.turnRate + this.slew) * dt;
    const f = this.forward;
    const along = (this.push.x * f.x + this.push.y * f.y) * Math.exp(-SHIP.pushDrag * dt);
    const across = (this.push.y * f.x - this.push.x * f.y) * Math.exp(-SHIP.sideDrag * dt);
    this.push = { x: f.x * along - f.y * across, y: f.y * along + f.x * across };
    easeTow(this, dt);
  }
}

/**
 * Where the two ships on `tow` will lie at the end of the turn if each is given her plotted order, the line pulling
 * on them as it will: for each, her track every tenth of a second ({ x, y, heading }), the last where she ends.
 */
export function foresee(tow) {
  const a = new Reckoned(tow.a);
  const b = new Reckoned(tow.b);
  const line = Object.assign(new Tow(a, b), { fast: tow.fast, ready: tow.ready, la: tow.la, lb: tow.lb, length: tow.length, want: tow.want });
  const tracks = [[], []];
  const steps = Math.round(TURN_TIME / SIM_STEP);
  for (let i = 0; i <= steps; i++) {
    if (i % 6 === 0) [a, b].forEach((s, k) => tracks[k].push({ x: s.x, y: s.y, heading: s.heading }));
    if (i === steps) break;
    for (const s of [a, b]) s.step(i * SIM_STEP, SIM_STEP);
    line.update(SIM_STEP);
  }
  return tracks;
}
