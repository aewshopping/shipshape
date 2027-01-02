// A line between two ships of one side, to tow by. A hand told off for it
// throws it (`Combat.#tow`), where the two hulls lie nearest and only while they
// pass slowly, and then it's made fast at both ends and simply holds, nobody at
// it: it isn't hauled in, the two don't share their way, and neither ship tows
// the other by any rule. Each sails as her captain ordered, and the line pulls
// on both whenever it comes taut. While it holds, their people fend the hulls
// off, so neither rams nor harms the other.
//
// Any other ship that sails into the line fouls it: she carries the bight of
// it along on her hull, and the strain comes on all three, on each of the two
// where it's made fast, and on her where it bears. It parts under enough of
// it: a ship with any way on her goes through it, a boat is brought up by it.
//
// What the line does to a ship's way is kept apart from what her sails give
// her: `drawn`, along her keel (forward, or back when she's held), and `slew`,
// how fast it swings her; a shove sideways goes into her `push`.

import { GRAPPLE, SHIP, SIM_STEP, TOW, TURN_TIME } from './config.js';
import { hullGap, hullOverlap, hullPolygon } from './hitbox.js';
import { speedAt } from './movement.js';

const clamp = (x, most) => Math.max(-most, Math.min(most, x));

/** Her weight on a line: her mass, but aground or at anchor she's held as fast as if she were part of the bottom. */
const weightOf = (s) => s.mass * (s.held ? TOW.aground : 1);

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

/** Put a pull of `k` into ship `s`'s way. Aground or at anchor, she doesn't stir for it. */
function feel(s, y, k) {
  if (s.held) return;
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

/** Pull ship `s` toward `to` (a unit vector) with a strain of `k` (her mass times the way it gives her), at `at`, a place in the world her hull bears on. */
function tug(s, at, to, k) {
  feel(s, yieldsTo(s, to.x, to.y, at.x - s.x, at.y - s.y, GRAPPLE.sideGive), k / weightOf(s));
}

/** Which way `q` lies from `p` (a unit vector), and how far. */
function bearing(p, q) {
  const d = Math.hypot(q.x - p.x, q.y - p.y);
  return { x: (q.x - p.x) / (d || 1), y: (q.y - p.y) / (d || 1), d };
}

/** Whether ship `s` lies across the straight line from `p` to `q`, any part of her hull. */
export function lies(s, p, q) {
  const to = bearing(p, q);
  const along = (s.x - p.x) * to.x + (s.y - p.y) * to.y;
  const off = (s.y - p.y) * to.x - (s.x - p.x) * to.y;
  if (Math.abs(off) > s.plan.radius || along < -s.plan.radius || along > to.d + s.plan.radius) return false;
  // Where her sides cut it, if they do.
  let from = Infinity;
  let till = -Infinity;
  const hull = hullPolygon(s).map((v) => ({ t: (v.x - p.x) * to.x + (v.y - p.y) * to.y, h: (v.y - p.y) * to.x - (v.x - p.x) * to.y }));
  hull.forEach((u, i) => {
    const v = hull[(i + 1) % hull.length];
    if (u.h > 0 === v.h > 0) return;
    const t = u.t + ((v.t - u.t) * u.h) / (u.h - v.h);
    from = Math.min(from, t);
    till = Math.max(till, t);
  });
  return till > 0 && from < to.d;
}

/** Why a line can't be thrown between these two yet: 'far', 'fast' (they're passing too fast), or null when it can. */
export function hindrance(a, b, gap = hullGap(a, b).dist) {
  if (gap > GRAPPLE.reach * (a.board?.boon('irons') ?? 1)) return 'far';
  const va = a.velocity;
  const vb = b.velocity;
  return Math.hypot(va.x - vb.x, va.y - vb.y) > GRAPPLE.maxRelSpeed ? 'fast' : null;
}

/** A tow line from ship `a`, whose hand threw it, to `b` of her own side, made fast where they lie nearest (`gap`, from `hullGap`). */
export class Tow {
  constructor(a, b, gap) {
    this.a = a;
    this.b = b;
    this.la = gap.la; // where it's made fast, each in her ship's frame
    this.lb = gap.lb;
    this.length = Math.max(TOW.least, gap.dist); // how much of it is out
    this.want = this.length; // ...and how much is wanted: it's veered or hauled to that
    this.strain = 0;   // the pull on it, 0 to 1 (for show)
    this.foul = null;  // a ship that has sailed into it: { ship, side: which side of it she came from, over: how far it's stretched round her (below 0, slack), fresh: just now, second: another ship, the same }
    this.bent = null;  // ...and the places it's bent round her hull, from a's end to b's
  }

  /** Does it join these two? */
  joins(a, b) {
    return (this.a === a && this.b === b) || (this.a === b && this.b === a);
  }

  /** The ship at the other end from `s`, or null if she isn't on it. */
  other(s) {
    return this.a === s ? this.b : this.b === s ? this.a : null;
  }

  /** Can it still be held: both ships afloat, fighting on the same side and in the battle? */
  get holds() {
    return this.a.team === this.b.team && [this.a, this.b].every((s) => s.alive && !s.sinking && !s.escaped);
  }

  /** How far apart its two ends are. */
  get span() {
    const pa = placeOn(this.a, this.la);
    const pb = placeOn(this.b, this.lb);
    return Math.hypot(pb.x - pa.x, pb.y - pa.y);
  }

  update(dt) {
    this.length += clamp(this.want - this.length, TOW.veer * dt);
    if (!this.foul) this.#hold(dt);
    this.#fend(dt);
  }

  /**
   * Whether any of `ships` but the two on it has sailed into it, and what comes of it. She fouls it when her hull comes
   * across it, and clears it when she's back on the side she came from, or it has slid off the end of her. Till then it
   * runs from one ship to the other round her. While there's slack in it she only pushes the bight of it along before her;
   * once there's none left, it draws the two of them toward her and holds her back, the harder the more it's stretched,
   * till it parts (`TOW.load`, `TOW.parts`). One ship is all it will stand: with a second in it too, it goes as soon as it
   * comes taut. Returns { by, x, y } where it parted, else null.
   */
  fouled(dt, ships) {
    const pa = placeOn(this.a, this.la);
    const pb = placeOn(this.b, this.lb);
    if (this.foul) this.foul.fresh = false;
    for (const s of ships) {
      if (s === this.a || s === this.b || s.sinking || s.escaped || this.foul?.ship === s || this.foul?.second?.ship === s || this.foul?.second || !lies(s, pa, pb)) continue;
      const to = bearing(pa, pb);
      const foul = { ship: s, side: Math.sign((s.y - pa.y) * to.x - (s.x - pa.x) * to.y) || 1, over: 0, fresh: !this.foul, second: null };
      if (this.foul) this.foul.second = foul;
      else this.foul = foul;
    }
    if (!this.foul) return null;
    const { ship } = this.foul;
    const round = (f) => (f.ship.sinking || f.ship.escaped ? [] : this.#round(pa, pb, f.ship, f.side));
    this.bent = round(this.foul);
    if (!this.bent.length) {
      // Clear of her: but the second ship in it, if there is one, has it still.
      this.foul = this.foul.second;
      this.bent = null;
      return null;
    }
    const first = this.bent[0];
    const last = this.bent[this.bent.length - 1];
    const lengthOf = (bent) => [...bent, pb].reduce((n, q, i) => n + bearing(i ? bent[i - 1] : pa, q).d, 0);
    const over = lengthOf(this.bent) - this.length;
    if (this.foul.second) {
      const bent = round(this.foul.second);
      if (!bent.length) this.foul.second = null;
      else if (over + lengthOf(bent) - bearing(pa, pb).d > 0) return { by: this.foul.second.ship, x: bent[0].x, y: bent[0].y };
    }
    if (over > TOW.parts) return { by: ship, x: first.x, y: first.y };
    // Easing, it pulls the less: hemp has little spring in it.
    const pull = over > 0 ? TOW.load * (over / TOW.parts) * (over < this.foul.over ? TOW.spring : 1) : 0;
    this.foul.over = over;
    if (pull) {
      const [na, nb] = [bearing(pa, first), bearing(pb, last)];
      tug(this.a, pa, na, pull * dt);
      tug(this.b, pb, nb, pull * dt);
      tug(ship, first, { x: -na.x, y: -na.y }, pull * dt);
      tug(ship, last, { x: -nb.x, y: -nb.y }, pull * dt);
    }
    this.strain += (pull / TOW.load - this.strain) * Math.min(1, 12 * dt);
    return null;
  }

  /** The corners of ship `s`'s hull it bends round, pushed from the side `side` of it, as a cord pulled tight from `pa` to `pb` round her would lie: none, and she's clear. */
  #round(pa, pb, s, side) {
    const to = bearing(pa, pb);
    const cord = [{ ...pa, t: 0, h: 0 }];
    const past = hullPolygon(s)
      .map((v) => ({ x: v.x, y: v.y, t: (v.x - pa.x) * to.x + (v.y - pa.y) * to.y, h: -side * ((v.y - pa.y) * to.x - (v.x - pa.x) * to.y) }))
      .filter((v) => v.h > 0 && v.t > 0 && v.t < to.d)
      .sort((u, v) => u.t - v.t);
    for (const v of [...past, { ...pb, t: to.d, h: 0 }]) {
      while (cord.length > 1) {
        const [u, w] = cord.slice(-2);
        if ((w.t - u.t) * (v.h - u.h) - (w.h - u.h) * (v.t - u.t) < 0) break; // it stands out beyond the straight way past it
        cord.pop();
      }
      cord.push(v);
    }
    return cord.slice(1, -1);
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
    const near = (a.plan.long + b.plan.long) / 2 + TOW.fend;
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

/**
 * What a line has given or taken of her way dies away: her own sails gather what they lost, and the water stops the
 * rest, or the bottom or her anchors, all of it at once. Dragged stern first, her broad transom and her rudder hold her back far harder than her bow does.
 */
export function easeTow(s, dt) {
  if (s.held) {
    s.drawn = s.slew = 0;
    return;
  }
  const way = s.speed + s.drawn;
  if (Math.abs(s.drawn) < 1e-3) s.drawn = 0;
  else if (way < 0) s.drawn = way * Math.exp(-TOW.astern * dt) - s.speed;
  else s.drawn *= Math.exp(-(s.drawn > 0 ? TOW.water : TOW.ease) * dt);
  s.slew = Math.abs(s.slew) < 1e-5 ? 0 : s.slew * Math.exp(-TOW.swingDrag * dt);
}

/** Drawn along by a line, she carries the way she has, whatever her canvas would lose her: only the water takes it off (`v`, her speed by her order). */
export const carried = (s, v, dt) => (s.drawn > 0.05 && !s.ground && !s.anchored ? Math.max(v, s.speed * Math.exp(-TOW.water * dt)) : v);

/** As her captain plans again, whatever the line has given or taken is simply the way she has: her next order starts from it. */
export function settleWay(s) {
  const way = s.speed + s.drawn;
  s.speed = Math.max(0, way);
  s.drawn = Math.min(0, way);
}

/** A ship reckoned ahead on paper: only what the line and her order need to know of her. */
class Reckoned {
  constructor(s) {
    Object.assign(this, { x: s.x, y: s.y, heading: s.heading, plan: s.plan, mass: s.mass, ground: s.ground, anchored: !!s.orders.anchor, held: !!s.ground || (s.atAnchor && s.orders.anchor), settled: s.settled,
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
 * Where the ships on `tows` will lie at the end of the turn if each is given her plotted order, the lines pulling on
 * them as they will: a Map from each ship to her track every tenth of a second ({ x, y, heading }), the last where she ends.
 */
export function foresee(tows) {
  const paper = new Map();
  for (const t of tows) for (const s of [t.a, t.b]) if (!paper.has(s)) paper.set(s, new Reckoned(s));
  const lines = tows.map((t) => Object.assign(new Tow(paper.get(t.a), paper.get(t.b), { la: t.la, lb: t.lb, dist: 0 }), { length: t.length, want: t.want, strain: t.strain }));
  const tracks = new Map([...paper.keys()].map((s) => [s, []]));
  const steps = Math.round(TURN_TIME / SIM_STEP);
  for (let i = 0; i <= steps; i++) {
    if (i % 6 === 0) for (const [s, r] of paper) tracks.get(s).push({ x: r.x, y: r.y, heading: r.heading });
    if (i === steps) break;
    for (const r of paper.values()) r.step(i * SIM_STEP, SIM_STEP);
    for (const l of lines) l.update(SIM_STEP);
  }
  return tracks;
}
