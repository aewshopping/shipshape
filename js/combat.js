// Broadside fire (only when ordered), cannonball flight, hull and rigging
// hits, ship-to-ship collisions including rams, and ships and shot meeting the
// island's shore and rocks (`chart.js`). What a hit actually does
// is worked out on the struck ship's deck plan (shipboard.js). Produces a
// list of events that the view and audio layers turn into effects.

import { BOATS, TURN_TIME, SIM_STEP, GUNS, MORTAR, SHIP, BOW, arcOf, facingOf, RAM, AMMO, HOLD, MUSKET, TRANSFER, TERRAIN, MAP, GROUND, GRAPPLE, BLAST, FIRE, FORT, RAISED, isRound, edgeGap } from './config.js';
import { arcTarget } from './ship.js';
import { carryOf, flightPath, reachOf, tooSteep } from './bluffs.js';
import { sounding } from './chart.js';
import { entryFace, insideHull, insideRigging, hullContact, hullOverlap, hullGap, hullsApart, edgeFace, toLocal, beyondShot } from './hitbox.js';
import { burst, damped, debrisReach } from './fire.js';
import { gauss, rand, clamp01, lerp } from './util.js';
import { Boarding, entered, groupOf, muster, predictMeeting, throwOf } from './boarding.js';
import { TOW_HAND } from './shipboard.js';
import { RUN_OUT } from './fortPlan.js';
import { Tow, hindrance, lies } from './tow.js';

let ballId = 1;

/** How far from her middle, along her length, a gun captain will aim (her hull runs -16.5 to 17.5). */
const LAY_REACH = 12;
/** Shifts from a gun's chosen aim point to try if he can't train his gun onto it, nearest first. */
const LAY_SHIFTS = [0, 3, -3, 6, -6, 9, -9, 12, -12, 15, -15, 18, -18, 21, -21, 24, -24];
/** The spots along her hull (offsets from her middle) a gun captain picks among. */
const AIM_SPOTS = Array.from({ length: 29 }, (_, i) => -14 + i);
/**
 * Gun captains spread their fire: each aims at a part of her that the other
 * guns haven't just aimed at. A spot counts as covered for AIM.memory seconds
 * within AIM.spacing of where a gun aimed; a captain who can only bear on
 * covered spots waits up to AIM.patience seconds for a fresh part of her to
 * swing into his arc, then fires anyway. Chain shot ignores this and goes for the masts.
 */
const AIM = { memory: 2.5, spacing: 5, patience: 0.9 };
/** Clear water (units, beyond her half-beam) a gun captain wants between his line of fire and a friendly hull. */
const LINE_CLEAR = 4;
/** Units over a friend's masts (or a battery's walls) that a ball to or from raised ground must pass to be fired over her. */
const OVER_CLEAR = 3;
/** Points along a frigate's hull (from her middle), stretched to each ship's length, that a line of fire must clear. */
const HULL_MARKS = [-15, -7.5, 0, 7.5, 16];

/**
 * The way along her that guns are laid, a unit of a frigate's length for each unit of an aim's offset: along her keel,
 * but along the face of a battery, which is longer that way.
 */
function lineOf(target) {
  if (!target.plan?.fort) return target.forward;
  const k = (target.plan.mark ?? target.plan.beam) / SHIP.length;
  const f = target.forward;
  return { x: -f.y * k, y: f.x * k };
}

/**
 * The part of the target's hull opposite a gun: where the gun's line of fire,
 * straight out from the beam, crosses her centreline. Each gun of a broadside
 * has its own, so the shot is spread along her length instead of all landing
 * in one place. Returns an offset along her hull (+ toward her bow).
 */
function naturalAim(ox, oy, beamAngle, target) {
  const nx = Math.cos(beamAngle);
  const ny = Math.sin(beamAngle);
  const f = lineOf(target);
  const det = f.x * ny - nx * f.y;
  // Bow or stern on to the gun: the ball will rake her length wherever it's aimed.
  if (Math.abs(det) < 0.25) return 0;
  const dx = target.x - ox;
  const dy = target.y - oy;
  const u = (nx * dy - ny * dx) / det;
  return Math.max(-LAY_REACH, Math.min(LAY_REACH, u));
}

/**
 * Lay one gun, firing from (ox, oy), on a moving target: aim at `aimOff`
 * along her hull (the gun captain's choice; by default the part of her
 * opposite the gun) if the gun can be trained that far, otherwise at the
 * nearest part of her it can bear on, leading her by her present course and speed.
 * Returns the bearing, the distance to the aim point and how far (radians)
 * beyond the gun's training limit (`arc` either way) that is (0 if the gun bears).
 */
function layGun(ox, oy, beamAngle, target, aimOff = null, arc = GUNS.arcHalf) {
  const natural = aimOff ?? naturalAim(ox, oy, beamAngle, target);
  let best = null;
  for (const shift of LAY_SHIFTS) {
    const off = natural + shift;
    if (Math.abs(off - 0.5) > 15.5) continue;
    const lay = layAt(ox, oy, beamAngle, target, off, lineOf(target), target.velocity, arc);
    if (!best || lay.over < best.over) best = lay;
    if (lay.over === 0) break;
  }
  // Guns can only be trained so far round.
  const rel = Math.max(-arc, Math.min(arc, best.rel));
  return { ang: beamAngle + rel, dist: best.dist, over: best.over };
}

/**
 * Lay a gun on the spot `off` along the target's hull, leading her by her
 * present course and speed: the bearing relative to the beam, the distance,
 * and how far (radians) beyond the gun's training limit (`arc` either way)
 * that is. `tf` and `v` (her heading and way) may be given, worked out once
 * for many spots.
 */
function layAt(ox, oy, beamAngle, target, off, tf = target.forward, v = target.velocity, arc = GUNS.arcHalf) {
  let ax = target.x + tf.x * off;
  let ay = target.y + tf.y * off;
  let dist = Math.hypot(ax - ox, ay - oy);
  for (let k = 0; k < 3; k++) {
    const t = dist / GUNS.ballSpeed;
    ax = target.x + tf.x * off + v.x * t;
    ay = target.y + tf.y * off + v.y * t;
    dist = Math.hypot(ax - ox, ay - oy);
  }
  let rel = Math.atan2(ay - oy, ax - ox) - beamAngle;
  rel = Math.atan2(Math.sin(rel), Math.cos(rel));
  return { rel, dist, over: Math.max(0, Math.abs(rel) - arc) };
}

/**
 * Where a gun is laid to strike gun `g` of a battery: on its barrel, just behind the neck of its embrasure (`FORT.laid`), so that a ball
 * that comes in by the gap strikes the gun and not the cheek of the wall. As an offset from the battery's middle, in the world and in its own frame (`lx`, `ly`).
 */
function markOn(target, g) {
  const a = facingOf(g.side, target.plan), out = RUN_OUT - FORT.laid, lx = g.x + Math.cos(a) * out, ly = g.y + Math.sin(a) * out;
  const c = Math.cos(target.heading), s = Math.sin(target.heading);
  return { x: lx * c - ly * s, y: lx * s + ly * c, lx, ly };
}

/**
 * Whether a gun at (ox, oy) plainly can't be laid on any part of the target within `range`, however she's led: judged once
 * by a circle about everywhere `layAt` could put the mark, before trying each spot along her. True only when it's certain.
 */
function neverBears(ox, oy, beamAngle, target, v, arc, range) {
  const dx = target.x - ox;
  const dy = target.y - oy;
  const d = Math.sqrt(dx * dx + dy * dy);
  const way = Math.sqrt(v.x * v.x + v.y * v.y);
  if (way > GUNS.ballSpeed / 2) return false;
  const most = AIM_SPOTS[AIM_SPOTS.length - 1];
  const about = most + (way * (d + most)) / (GUNS.ballSpeed - way) + 0.01;
  if (d <= about) return false;
  if (d - about > range) return true;
  const rel = Math.atan2(dy, dx) - beamAngle;
  return Math.abs(Math.atan2(Math.sin(rel), Math.cos(rel))) - Math.asin(about / d) > arc + 1e-6;
}

/** Where a gun at local (gx, gy) on `side` fires from, in world space: over her side, or a bow gun's run out over her bow; a battery's, from the neck of its embrasure, within the wall. */
function muzzle(ship, side, gx, gy = 0) {
  if (side === BOW) return toWorld(ship, gx + (ship.fort ? RUN_OUT : 1.3), gy);
  if (ship.plan.splay) {
    const a = facingOf(side, ship.plan);
    return toWorld(ship, gx + Math.cos(a) * RUN_OUT, gy + Math.sin(a) * RUN_OUT);
  }
  const f = ship.forward;
  const n = ship.sideNormal(side);
  return {
    x: ship.x + f.x * gx + n.x * (ship.plan.beam / 2 + 0.8),
    y: ship.y + f.y * gx + n.y * (ship.plan.beam / 2 + 0.8),
  };
}

/** Seconds a mortar shell is in the air, thrown `dist` units. */
const flightOf = (dist) => lerp(MORTAR.flight[0], MORTAR.flight[1], clamp01((dist - MORTAR.minRange) / (ammoRange('shell') - MORTAR.minRange)));

/** Where a mortar at `o` is laid for `target`: where he'll be, holding his course and speed, when the shell comes down; and how far off (`dist`). */
function shellAim(o, target) {
  const v = target.velocity;
  let x = target.x;
  let y = target.y;
  for (let k = 0; k < 3; k++) {
    const t = flightOf(Math.hypot(x - o.x, y - o.y));
    x = target.x + v.x * t;
    y = target.y + v.y * t;
  }
  return { x, y, dist: Math.hypot(x - o.x, y - o.y) };
}

/** Whether a shell coming down at (x, y) of a plan's own frame strikes the steps to a battery's magazine with any part of it. */
function onSteps(plan, x, y) {
  const S = plan.fort ? plan.steps : null;
  if (!S) return false;
  return Math.hypot(Math.max(0, Math.abs(x - S.x) - S.l / 2), Math.max(0, Math.abs(y - S.y) - S.w / 2)) < MORTAR.girth;
}

/** What a mortar is laid on: a ship, or the steps to the magazine of a battery, its one weak spot. */
function markOf(target) {
  if (!target.fort || !target.board.powder) return target;
  return { ...toWorld(target, target.plan.steps.x, target.plan.steps.y), velocity: target.velocity };
}

/** World position of a point in a ship's local frame. */
function toWorld(ship, lx, ly) {
  const c = Math.cos(ship.heading);
  const s = Math.sin(ship.heading);
  return { x: ship.x + lx * c - ly * s, y: ship.y + lx * s + ly * c };
}

/**
 * Two ships meeting dead: along the line of the blow (`normal`, a unit vector
 * either way along it) both hulls come to the same speed, the mean of the two
 * weighed by each one's mass (`footing`: one aground hardly budges), as momentum is kept. Two equal ships head to head
 * both stop; driven into an equal's side, the rammer keeps half her way and
 * shoves her victim bodily aside with the other half; a ship of the line driven
 * into a gunboat hardly feels it, and the gunboat is flung aside. A ship's speed
 * is only ever along her heading, so what the blow does across her heading
 * becomes a shove (`push`, which dies away), and what it does along it checks
 * her way (`impact`, for the rest of the turn) or, from astern, shoves her on.
 */
function shareMomentum(a, b, normal) {
  const vel = (s) => ({ x: s.velocity.x + s.push.x, y: s.velocity.y + s.push.y });
  const va = vel(a);
  const vb = vel(b);
  const an = va.x * normal.x + va.y * normal.y;
  const bn = vb.x * normal.x + vb.y * normal.y;
  const total = a.footing + b.footing;
  const mean = an * (a.footing / total) + bn * (b.footing / total);
  for (const [s, vn] of [[a, an], [b, bn]]) bringTo(s, normal, mean - vn);
}

/**
 * Change a ship's way along `normal` by `dv`: what's across her heading becomes a shove (`push`), what's along it
 * checks her way (`impact`) or, from astern, shoves her on. `adrift`: a ship nobody sails (struck, or going down)
 * loses that way outright, since nothing plans it.
 */
function bringTo(s, normal, dv, adrift = false) {
  const f = s.forward;
  const along = dv * (normal.x * f.x + normal.y * f.y);
  s.push.x += normal.x * dv - f.x * along;
  s.push.y += normal.y * dv - f.y * along;
  if (along >= 0) {
    s.push.x += f.x * along;
    s.push.y += f.y * along;
  } else if (s.speed > 0.01) {
    const k = clamp01((s.speed + along) / s.speed);
    s.impact *= k;
    if (adrift) s.speed *= k;
  }
}

/**
 * Part two hulls that overlap, by the shortest push that does it, shared
 * between them as they weigh (`footing`): half to each between equals, nearly all to a
 * boat against a ship of the line. Returns whether they had to be.
 */
function parted(a, b) {
  const o = hullOverlap(a, b);
  if (!o) return false;
  const depth = o.depth + 0.05;
  const total = a.footing + b.footing;
  const sa = depth * (b.footing / total);
  const sb = depth * (a.footing / total);
  a.x += o.normal.x * sa;
  a.y += o.normal.y * sa;
  b.x -= o.normal.x * sb;
  b.y -= o.normal.y * sb;
  return true;
}

/** Damage multiplier for a ball that has travelled `dist`: close shots hit harder. */
export function rangeMult(dist) {
  return lerp(GUNS.closeMult, GUNS.farMult, clamp01(dist / GUNS.range));
}

/** Effective range of a shot type. */
export function ammoRange(key) {
  return GUNS.range * AMMO[key].range;
}

/**
 * True when `side`'s guns bear on the target: some of its hull is inside the arc and in range, and (with an
 * island, `land`) no land stands between.
 */
export function bears(pose, side, targetPose, ammo, land = null) {
  return arcTarget(pose, side, targetPose, reachOf(ammo, pose.stand), land) != null;
}

/**
 * Damage of a ram given the closing speed into the struck face, as between
 * two equal ships: the struck hull takes it times `struck.giveTo(striker)`.
 * Squarer, faster blows do disproportionately more.
 */
export function ramDamage(closing, face, prow = true) {
  if (closing < RAM.minClosing) return 0;
  const base = RAM.maxDamage * Math.pow(closing / SHIP.maxSpeed, RAM.exponent);
  return base * (prow ? RAM.face[face] : RAM.scrapeMult);
}

export class Combat {
  constructor() {
    this.balls = [];
    this.queue = [];   // cannons waiting to fire (ripple broadside)
    this.tumbling = []; // shells bounding down the steps to a battery's magazine: { ship, left (seconds till it goes up), lit (it has burst down there) }
    this.events = [];
    this.time = 0;
    this.aims = new Map(); // firing ship and her target -> [{ off, t }]: where her guns have lately aimed on her
    this.waiting = new Map(); // gun -> { target, since }: when it first bore on her but held for a fresh spot
    this.boarding = new Boarding(); // grapples, boarders, prisoners and rafts
    this.ranged = new Map(); // a mortar's ship -> { target, fix, v, x, y }: the one enemy her gunners have been ranging on, and how well they have him (`#fixOn`)
    this.leapDue = 0; // seconds until fire may next leap from one ship to another
    this.beside = new Map(); // two ships' ids -> seconds they have lain close alongside, one of them afire
    this.tows = []; // tow lines between ships of one side (`Tow`, tow.js)
    this.heaving = new Map(); // ship id -> her hand about to throw one: seconds he's stood ready (`t`), and where he judges she'll meet her consort (`at`, `age` seconds ago)
    this.land = null; // the island lying off the battle (`Island`, chart.js), if there is one
    this.way = null;  // the one way the player may leave it by, in a battle of the campaign that has one (`WayOut`, wayout.js)
  }

  reset() {
    this.balls.length = 0;
    this.queue.length = 0;
    this.tumbling.length = 0;
    this.events.length = 0;
    this.aims.clear();
    this.waiting.clear();
    this.ranged.clear();
    this.beside.clear();
    this.tows.length = 0;
    this.heaving.clear();
    this.way = null;
    this.boarding.reset();
  }

  /** Let every battery know the land it stands on, and so how high (`Ship.stand`): asked for as soon as the ships and the land are laid, before anything's planned. */
  standOn(ships) {
    if (this.posts?.land !== this.land) this.posts = Object.assign(ships.filter((s) => s.fort), { land: this.land });
    for (const s of this.posts) Object.assign(s, { grounds: this.land, posts: this.posts });
    this.boarding.land = this.land; // (the ways ashore are shown as the first turn's planned)
  }

  /** Drain events produced since the last call. */
  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  update(dt, ships) {
    this.time += dt;
    // A ship that has got clear away is out of it: nothing hits her, and she touches nobody.
    if (ships.some((s) => s.escaped)) ships = ships.filter((s) => !s.escaped);
    if (this.land) this.standOn(ships);
    this.#sightFoes(ships);
    this.#orders(ships);
    this.#muskets(ships, dt);
    this.#updateQueue(dt);
    this.#updateBalls(dt, ships);
    this.#collisions(ships);
    this.#ashore(ships, true);
    this.#ground(ships);
    this.boarding.land = this.land;
    this.boarding.update(dt, ships, this.events);
    this.#tow(dt, ships);
    this.#keepApart(ships);
    this.#ashore(ships, false);
    this.#fate(ships);
    this.#atEdge(ships);
    this.#firesLeap(dt, ships);
    // A magazine the fire has reached goes up in the same turn, however little of it is left.
    for (const s of ships) {
      const fuse = s.board.blaze?.fuse ?? null;
      if (fuse !== null && !s.sinking && (fuse <= 0 || s.turnTime >= TURN_TIME - SIM_STEP / 2)) this.explode(s, ships);
    }
    this.#tumble(dt, ships);
    for (const s of ships) s.underCaptain(); // (whoever fell in it)
    // Her anchors gone down, or hove up.
    for (const s of ships) {
      if (s.atAnchor === s.anchorTold) continue;
      s.anchorTold = s.atAnchor;
      if (!s.sinking) this.events.push({ type: 'anchor', ship: s, down: s.atAnchor });
    }
  }

  /** Whether a shell is on its way down to a battery's magazine: the turn isn't over till it has gone up (`tumbleOn`). */
  get tumbles() { return this.tumbling.length > 0; }

  /** The turn's time is up with a shell still on the steps: that alone goes on for `dt` seconds, and everything else stands still. */
  tumbleOn(dt, ships) {
    this.#tumble(dt, ships.filter((s) => !s.escaped));
  }

  /** The shells on the steps of a battery: each bounds on down, bursts among the powder, and a moment later the whole battery goes up. */
  #tumble(dt, ships) {
    if (!this.tumbling.length) return;
    for (const t of this.tumbling) {
      t.left -= dt;
      if (t.ship.sinking) continue; // (its magazine has gone up already, by another shell or by fire)
      if (!t.lit && t.left <= MORTAR.spout) {
        t.lit = true;
        this.events.push({ type: 'magazine', ship: t.ship, shelled: true, x: t.ship.x, y: t.ship.y });
      }
      if (t.left <= 0) this.explode(t.ship, ships);
    }
    this.tumbling = this.tumbling.filter((t) => t.left > 0 && !t.ship.sinking);
  }

  /** Each ship's enemies still fighting, nearest first (`ship.foes`, and the nearest, `ship.foe`), once any lookout of theirs has seen what there is to see. */
  #sightFoes(ships) {
    const saw = this.boarding.watch?.look(ships);
    if (saw) this.events.push({ type: 'sighted', by: saw, x: saw.x, y: saw.y });
    for (const s of ships) {
      if (!s.alive) continue;
      const foes = ships.filter((o) => o !== s && o.alive && s.knowsFoe(o));
      if (foes.length > 1) foes.sort((p, q) => Math.hypot(p.x - s.x, p.y - s.y) - Math.hypot(q.x - s.x, q.y - s.y));
      s.foes = foes;
      if (foes.length) s.foe = foes[0];
    }
  }

  /**
   * "Fire as she bears": while a side is under orders, each gun on it that
   * is loaded and manned fires the moment it can be trained on an enemy's
   * hull within range (the one her captain has marked, if it bears on her, `orders.target`; else the nearest that it
   * does), including guns whose
   * crews finish loading, or arrive, later on. Guns that bear at the same
   * moment go off together in a ripple. No gun captain fires with a ship of
   * his own side, or a prize full of his shipmates, in his line of fire, nor
   * on a ship that has struck. With no ship to bear on, a gun or two may try
   * for an enemy's boat pulling across (`#atBoats`).
   */
  #orders(ships) {
    const boats = this.boarding.boats;
    for (const ship of ships) {
      if (!ship.alive) continue;
      const enemyBoats = ship.neutral || ship.unaware ? [] : boats.filter((b) => b.alive && b.state !== 'ashore' && b.side !== ship.side && !b.guise);
      if (!ship.foes?.length && !enemyBoats.length) continue;
      // Ships not to be fired on: friends, neutrals (or any who passes for one), and any ship out of the fight that isn't going down.
      const blockers = ships.filter((o) => o !== ship && o.sinkTime < 3 && !(o.alive && ship.knowsFoe(o)));
      for (const side of ship.board.batteries) {
        if (!ship.ordered(side)) continue;
        const manned = ship.board.mannedGuns(side);
        if (!manned.length) continue;
        if (side === BOW && ship.plan.mortar) {
          this.#layMortar(ship, manned[0], blockers);
          continue;
        }
        const range = reachOf(ship.ammo[side], ship.stand);
        const n = ship.sideNormal(side);
        const beam = Math.atan2(n.y, n.x);
        let fired = false;
        for (const target of this.#firstOf(ship)) {
          if (Math.hypot(target.x - ship.x, target.y - ship.y) > range + (ship.plan.long + target.plan.long) / 2) continue;
          const guns = [];
          for (const g of manned) {
            const o = muzzle(ship, side, g.x, g.y);
            if (target.fort && target.board.workingGuns) {
              const mark = this.#chooseGun(ship, side, o, beam, target, range, blockers);
              if (mark) guns.push({ gun: g, mark });
              continue;
            }
            const off = this.#chooseAim(ship, side, g, o, beam, target, range, blockers);
            if (off != null) guns.push({ gun: g, off });
          }
          if (guns.length) {
            this.#fire(ship, side, target, guns);
            fired = true;
            break;
          }
        }
        if (!fired && enemyBoats.length) this.#atBoats(ship, side, manned, enemyBoats, range, beam, blockers);
      }
    }
  }

  /** Her enemies in the order her gun captains would have them: any her captain has marked to be fired on first, then the nearest first. */
  #firstOf(ship) {
    const foes = ship.foes ?? [];
    const mark = ship.activeOrders.target;
    return mark && foes.length > 1 && foes.includes(mark) ? [mark, ...foes.filter((o) => o !== mark)] : foes;
  }

  /**
   * How well her gunners have `target`'s range (0 not at all, 1 as well as they ever will): what the shells they've
   * thrown at him have taught them, less what's lost by his altering his way since the last, or their own ship moving.
   * They keep the range of one mark at a time: a shell at another, and all they'd learnt of the first is lost.
   */
  #fixOn(ship, target) {
    const m = this.ranged.get(ship.id);
    if (m?.target !== target.id) return 0;
    const v = target.velocity;
    return m.fix * Math.max(0, 1 - Math.hypot(v.x - m.v.x, v.y - m.v.y) / MORTAR.dodge)
      * Math.max(0, 1 - Math.hypot(ship.x - m.x, ship.y - m.y) / MORTAR.shift);
  }

  /**
   * How far astray, in units (sd, either way), a shell from her mortar at `target` would fall now, `dist` off: nearer
   * for all her gunners have learnt of his range and for the time she's lain stopped (`steady`).
   */
  shellSpread(ship, target, dist = Math.hypot(target.x - ship.x, target.y - ship.y)) {
    const near = clamp01((dist - MORTAR.minRange) / (ammoRange('shell') - MORTAR.minRange));
    const learnt = 1 - (1 - this.#fixOn(ship, target)) * (1 - MORTAR.still * (ship.steady ?? 0));
    return (lerp(MORTAR.first, MORTAR.best, learnt) + MORTAR.under * Math.min(1, ship.speed / MORTAR.underWay)
      + MORTAR.turning * Math.abs(ship.turnRate)) * lerp(MORTAR.close, 1, near);
  }

  /**
   * Her mortar loaded and manned, and her captain's order to fire standing: it's laid on whichever enemy within its arc
   * and range it has the best chance with (the steadiest mark whose range her gunners have best), over land or
   * anything else that lies between, but never where a friend, or a ship out of the fight, lies near the mark.
   */
  #layMortar(ship, gun, blockers) {
    const best = this.mortarMark(ship, blockers);
    if (!best) return;
    const { target, spread } = best;
    this.#fire(ship, BOW, target, [{ gun, off: 0 }]);
    this.queue[this.queue.length - 1].spread = spread;
    // Where this one falls will teach them something, unless he's too brisk a mark.
    const fix = this.#fixOn(ship, target);
    this.ranged.set(ship.id, {
      target: target.id, fix: fix + (1 - fix) * MORTAR.learn * Math.max(0, 1 - target.speed / MORTAR.brisk), v: target.velocity, x: ship.x, y: ship.y,
    });
  }

  /**
   * The enemy her mortar would be laid on now, how far astray a shell might fall, and what it's laid on (`{ target, spread, at }`), or null;
   * never one near any of `blockers`. `first`, the one her captain has marked, before any other if it can be reached.
   */
  mortarMark(ship, blockers = [], foes = ship.foes ?? [], first = ship.activeOrders.target) {
    const gun = ship.plan.mortar;
    const o = muzzle(ship, BOW, gun.x - 1.3, gun.y);
    let best = null;
    for (const target of foes) {
      const aim = shellAim(o, markOf(target));
      const off = Math.atan2(aim.y - o.y, aim.x - o.x) - ship.heading;
      if (aim.dist < MORTAR.minRange || aim.dist > ammoRange('shell') || Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > MORTAR.arcHalf) continue;
      const spread = this.shellSpread(ship, target, aim.dist);
      if (blockers.some((b) => Math.hypot(b.x - aim.x, b.y - aim.y) < spread * MORTAR.friend + b.plan.long / 2)) continue;
      if (target === first) return { target, spread, at: markOf(target) };
      const odds = spread + 0.5 * target.speed;
      if (!best || odds < best.odds) best = { target, spread, odds, at: markOf(target) };
    }
    return best;
  }

  /** A shell thrown from her mortar at `target`, to fall somewhere about where he'll be by then. */
  #lob({ ship, gun, side, ammo, slot, crew, target, spread }) {
    const { x: ox, y: oy } = muzzle(ship, BOW, gun.x - 1.3, gun.y);
    const aim = shellAim({ x: ox, y: oy }, markOf(target));
    const x = aim.x + gauss() * Math.SQRT2 * spread; // (`gauss` comes out at 0.71 of a full sd)
    const y = aim.y + gauss() * Math.SQRT2 * spread;
    const d = Math.hypot(x - ox, y - oy) || 1;
    const T = flightOf(d), h0 = GUNS.muzzleHeight + ship.stand;
    this.balls.push({
      id: ballId++, owner: ship, crew, ammo, x: ox, y: oy, x0: ox, y0: oy, h: h0, ...this.#overGround(ship, target, d),
      vx: (x - ox) / T, vy: (y - oy) / T, vh: 0.5 * GUNS.gravity * T - (h0 - (target.stand ?? 0)) / T, t: 0, flight: T, blast: gun.w.blast, spin: rand(0, Math.PI * 2),
    });
    this.events.push({ type: 'shot', ship, side, ammo, x: ox, y: oy, h: GUNS.muzzleHeight, dirX: (x - ox) / d, dirY: (y - oy) / d, slot });
  }

  /**
   * A shell in the air: over everything on its way, until it comes down on a ship's deck, a boat or the land, where it
   * bursts (but not on the steps to a battery's magazine, `#tumble`), or in the sea, where it only throws up a column of water. Whether it's done.
   */
  #shellDown(b, ships) {
    if (b.vh > 0) return false;
    for (const s of ships) {
      if (s === b.owner || s.sinkTime > 3) continue;
      if (b.h > s.plan.top * MORTAR.deck + s.stand) {
        if (s.fort && insideHull(s, b.x, b.y, s.stand)) return false; // (over a battery, there's nothing to stop it short of the battery itself)
        continue;
      }
      if (!insideHull(s, b.x, b.y, b.h)) continue;
      const l = toLocal(s, b.x, b.y);
      if (!s.sinking && s.board.powder && onSteps(s.plan, l.x, l.y)) {
        // On the steps to its magazine: it goes down them instead of bursting, and there's no stopping it.
        this.tumbling.push({ ship: s, left: MORTAR.stairs + MORTAR.spout, lit: false });
        s.alarm(b.owner);
        this.events.push({ type: 'downSteps', ship: s, by: b.owner, x: b.x, y: b.y, h: Math.max(0, b.h - s.stand), lx: l.x, ly: l.y });
        return true;
      }
      const res = s.sinking ? {} : s.board.shellHit({ lx: l.x, ly: l.y, by: b.crew, blast: b.blast });
      s.alarm(b.owner);
      this.events.push({ type: 'burst', ship: s, by: b.owner, x: b.x, y: b.y, h: Math.max(0, b.h - s.stand), blast: b.blast, ...res });
      this.#breached(s, res);
      return true;
    }
    if (b.h > 0 && !(this.land && this.land.top(b.x, b.y) > b.h)) return false;
    for (const boat of this.boarding.boats) {
      if (boat.sunk || !insideHull(boat, b.x, b.y, b.h)) continue;
      const l = toLocal(boat, b.x, b.y);
      const res = this.boarding.boatHit(boat, { lx: l.x, ly: l.y, by: b.crew, blast: b.blast }, this.events, true);
      this.events.push({ type: 'boatHit', boat, by: b.owner, ammo: b.ammo, x: b.x, y: b.y, h: 0, vx: 0, vy: 0, ...res });
      return true;
    }
    if (this.land && this.land.top(b.x, b.y) > b.h) this.events.push({ type: 'burst', ship: null, by: b.owner, ground: this.land.ground(b.x, b.y), x: b.x, y: b.y, h: Math.max(0, b.h - this.land.rise(b.x, b.y)), blast: b.blast });
    else this.events.push({ type: 'plume', x: b.x, y: b.y });
    return true;
  }

  /**
   * A boat full of the enemy's hands pulling across within range: no more
   * than `TRANSFER.gunsAt` of her guns try for each boat at a time (a small
   * mark, and not worth a broadside), each laid on her as she goes.
   */
  #atBoats(ship, side, manned, boats, range, beam, blockers) {
    for (const boat of boats) {
      if (Math.hypot(boat.x - ship.x, boat.y - ship.y) > range + ship.plan.long) continue;
      const key = `${ship.id}>b${boat.id}`;
      const recent = (this.aims.get(key) ?? []).filter((a) => this.time - a.t < AIM.memory);
      const guns = [];
      for (const g of manned) {
        if (recent.length + guns.length >= TRANSFER.gunsAt) break;
        const o = muzzle(ship, side, g.x, g.y);
        const lay = layAt(o.x, o.y, beam, boat, 0, boat.forward, boat.velocity, arcOf(side, ship.plan));
        if (lay.over > 0 || lay.dist > range || lay.dist < GUNS.minRange) continue;
        if (tooSteep(ship.stand, 0, lay.dist)) continue;
        if (this.#fouled(o, beam + lay.rel, lay.dist, ship.ammo[side], blockers, ship.stand)) continue;
        if (this.#screened(o, beam + lay.rel, lay.dist, ship.stand)) continue;
        guns.push({ gun: g, off: 0 });
      }
      if (!guns.length) continue;
      for (const g of guns) recent.push({ off: 0, t: this.time });
      this.aims.set(key, recent);
      this.#fire(ship, side, boat, guns);
      manned = manned.filter((g) => !guns.some((x) => x.gun === g));
      if (!manned.length) return;
    }
  }

  /**
   * Would a ball from `o` toward a point `dist` off along `ang` pass close by
   * any of `blockers` on its way (grape spreading as it goes)? Between a gun and a mark one of which stands on raised ground (`from` and `to`, how high) it may go clean over them.
   */
  #fouled(o, ang, dist, ammo, blockers, from = 0, to = 0) {
    if (!blockers.length) return false;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const spread = AMMO[ammo].fan ? Math.tan(AMMO[ammo].fan / 2) : 0;
    const flight = from || to ? flightPath(GUNS.muzzleHeight + from, GUNS.muzzleHeight + to, dist) : null;
    for (const b of blockers) {
      const { x: fx, y: fy } = b.plan.fort ? { x: -Math.sin(b.heading), y: Math.cos(b.heading) } : { x: Math.cos(b.heading), y: Math.sin(b.heading) };
      const broad = b.plan.fort ? b.plan.length : b.plan.beam;
      // Along her whole length, and a little beyond the aim, where a shot that misses flies on.
      const stretch = b.plan.long / SHIP.length;
      for (const mark of HULL_MARKS) {
        const k = mark * stretch;
        const p = { x: b.x + fx * k, y: b.y + fy * k };
        const along = (p.x - o.x) * dx + (p.y - o.y) * dy;
        if (along < 0 || along > dist * 1.3 + 6) continue;
        if (flight && flight(along) > (b.plan.fort ? b.plan.top : b.plan.rigging.hMax) + b.stand + OVER_CLEAR) continue;
        const across = Math.abs((p.x - o.x) * dy - (p.y - o.y) * dx);
        if (across < broad / 2 + LINE_CLEAR + along * spread) return true;
      }
    }
    return false;
  }

  /** Would the island stand in the way of a ball from `o` toward a point `dist` off along `ang`, the gun and the mark standing `from` and `to` up (`RAISED`)? */
  #screened(o, ang, dist, from = 0, to = 0) {
    return !!this.land?.screened(o.x, o.y, o.x + Math.cos(ang) * dist, o.y + Math.sin(ang) * dist, from, to);
  }

  /**
   * Where along the target's hull this gun's captain will aim, if he fires
   * now, or null if his gun doesn't bear (or he's holding for a fresh spot).
   * Round and grape go for a part of her the other guns haven't just hit,
   * nearest the part opposite him; chain goes for a standing mast, the
   * nearest that the other guns haven't just fired at.
   * The choice is recorded at once, so the next gun along picks another spot.
   */
  #chooseAim(ship, side, gun, o, beam, target, range, blockers = []) {
    const v = target.velocity;
    const arc = arcOf(side, ship.plan);
    if (neverBears(o.x, o.y, beam, target, v, arc, range)) {
      if (this.waiting.get(gun)?.target === target) this.waiting.delete(gun);
      return null;
    }
    const ammo = ship.ammo[side];
    const natural = naturalAim(o.x, o.y, beam, target);
    const masts = ammo === 'chain' ? target.board.masts.filter((m) => m.up).map((m) => m.x) : null;
    const key = blockers.length || ship.foes?.length > 1 ? `${ship.id}>${target.id}` : ship;
    const recent = (this.aims.get(key) ?? []).filter((a) => this.time - a.t < AIM.memory);
    let best = null;
    const tf = lineOf(target);
    for (const off of AIM_SPOTS) {
      const lay = layAt(o.x, o.y, beam, target, off, tf, v, arc);
      if (lay.over > 0 || lay.dist > range || lay.dist < GUNS.minRange) continue;
      if (tooSteep(ship.stand, target.stand, lay.dist)) continue;
      if (this.#fouled(o, beam + lay.rel, lay.dist, ammo, blockers, ship.stand, target.stand)) continue;
      if (this.#screened(o, beam + lay.rel, lay.dist, ship.stand, target.stand)) continue;
      let score;
      let fresh = true;
      if (masts?.length) {
        // Chain: the nearest standing mast, sharing the fire out among them.
        score = -Math.min(...masts.map((x) => Math.abs(off - x) + 4 * recent.filter((a) => Math.abs(a.off - x) < 2).length));
      } else {
        const gap = Math.min(AIM.spacing, ...recent.map((a) => Math.abs(off - a.off)));
        fresh = gap >= AIM.spacing * 0.5;
        score = gap - 0.05 * Math.abs(off - natural);
      }
      if (!best || score > best.score) best = { off, score, fresh };
    }
    if (!best) {
      if (this.waiting.get(gun)?.target === target) this.waiting.delete(gun);
      return null;
    }
    if (!best.fresh) {
      // Every part of her he can reach has just been hit: wait a moment for more of her to bear.
      const w = this.waiting.get(gun);
      if (w?.target !== target) this.waiting.set(gun, { target, since: this.time });
      if (w?.target !== target || this.time - w.since < AIM.patience) return null;
    }
    this.waiting.delete(gun);
    recent.push({ off: best.off, t: this.time });
    this.aims.set(key, recent);
    return best.off;
  }

  /**
   * Which gun of the battery `target` this gun's captain will aim at, if he fires now, or null if he can lay his own on none of
   * them. Walls stop most of what strikes them, so he never fires at the battery at large:
   * only at a gun still on its carriage, and at one he can see in at, by its embrasure or where its section is down, before
   * any the wall hides. Of those he takes the one least fired at just now by her other guns, the nearest to straight before him:
   * the choice is recorded at once, so the next gun along picks another. He never waits for a fresh one, as he may for a ship
   * (`#chooseAim`): a battery won't swing, and two balls at one gun are none too many.
   */
  #chooseGun(ship, side, o, beam, target, range, blockers) {
    const { board, plan } = target, arc = arcOf(side, ship.plan), ammo = ship.ammo[side];
    const key = `${ship.id}>g${target.id}`;
    const recent = (this.aims.get(key) ?? []).filter((a) => this.time - a.t < AIM.memory);
    const shared = (g) => recent.filter((a) => a.mark === g).length;
    let best = null;
    for (const g of board.guns) {
      if (!g.working) continue;
      const at = markOn(target, g), lay = layAt(o.x, o.y, beam, target, 1, at, target.velocity, arc);
      if (lay.over > 0 || lay.dist > range || lay.dist < GUNS.minRange) continue;
      if (tooSteep(ship.stand, target.stand, lay.dist)) continue;
      if (this.#fouled(o, beam + lay.rel, lay.dist, ammo, blockers, ship.stand, target.stand)) continue;
      if (this.#screened(o, beam + lay.rel, lay.dist, ship.stand, target.stand)) continue;
      const a = beam + lay.rel - target.heading, dx = Math.cos(a), dy = Math.sin(a), from = plan.entry(at.lx - dx * 60, at.ly - dy * 60, dx, dy);
      const score = (board.wallMet(from.x, from.y, dx, dy) ? 100 : 0) + shared(g) * 10 + Math.abs(lay.rel);
      if (!best || score < best.score) best = { g, score };
    }
    if (!best) return null;
    recent.push({ mark: best.g, t: this.time });
    this.aims.set(key, recent);
    return best.g;
  }

  /** Fire these guns ({ gun, off }: each with the spot along her hull it's laid on, or for a battery `mark`, the gun of it), all of which bear on `target`. */
  #fire(ship, side, target, guns) {
    const ammo = ship.ammo[side];
    const aim = !!target;
    const steadiness = Math.abs(ship.turnRate);
    // Each gun throws what's in her: of a battery's guns ordered to fire heated shot, some may have had to load cold.
    const shot = guns.map((g) => (isRound(ammo) ? g.gun.loaded ?? ammo : ammo));
    const load = new Map(guns.map((g, i) => [g, shot[i]]));
    ship.board.fire(guns.map((g) => g.gun));
    this.events.push({ type: 'broadside', ship, side, ammo, guns: guns.length, onTarget: aim });
    if (!target?.seemsNeutral) this.boarding.unmask(ship, this.events); // her guns turned on an enemy, or his boat
    guns.slice().sort(() => Math.random() - 0.5).forEach((g, i) => {
      const { gun, off, mark = null } = g;
      this.queue.push({
        ship, side, ammo: load.get(g), gun, slot: gun.index, gx: gun.x, gy: gun.y, steadiness,
        crew: ship.board.gunCrew(gun), // her gun's crew as she fires: they share whatever the ball does
        aimOff: mark ? null : off + gauss() * 0.8,
        mark,
        target: aim ? target : null,
        delay: i * GUNS.stagger + rand(0, 0.03),
      });
    });
  }

  /**
   * Musketry: each marksman at the rail (or standing to repel boarders) with
   * a loaded musket picks an enemy within range, on the enemy's deck or a
   * boarder on his own, and fires; never into a fight hand to hand. The ball
   * is traced across the deck the man he aimed at stands on, and strikes the
   * first man in its path, friend or foe; so with one of his own side in the way he picks another man, or holds his fire till it's clear. A ship holding her fire holds her
   * muskets too, but her people still shoot boarders on her own deck. Neutrals ply no muskets, and nobody fires on
   * them, or on a ship who passes for one, unless his captain has marked her.
   */
  #muskets(ships, dt) {
    for (const ship of ships) {
      if (!ship.alive || ship.neutral) continue;
      const shooters = ship.board.marksmen();
      if (!shooters.length) continue;
      // Enemies on any deck within musket shot, while she fires, and always her own (boarders).
      const firing = ship.ordered(BOW);
      const decks = !firing ? [] : ships.filter((s) => s !== ship && !s.sinking && Math.hypot(s.x - ship.x, s.y - ship.y) <= MUSKET.range + (ship.plan.long + s.plan.long) / 2);
      decks.push(ship);
      const targets = [];
      for (const deck of decks) {
        for (const c of deck.board.onDeck()) {
          // Never at the people of a ship that has struck: they're out of the fight.
          if (c.team === deck.team && deck.seemsNeutral && !ship.knowsFoe(deck)) continue;
          if (c.alive && c.team !== ship.team && !c.fight && !c.crossing && !(deck.surrendered && c.team === deck.team)) targets.push({ c, deck, ...toWorld(deck, c.x, c.y) });
        }
      }
      // And men coming up on foot to storm a battery, with nothing in between: at those coming for his own he fires whatever his orders, as at boarders.
      for (const r of this.boarding.rafts) {
        if (!r.march || !(firing || r.men[0]?.transfer?.to === ship) || Math.hypot(r.x - ship.x, r.y - ship.y) > MUSKET.range + ship.plan.long) continue;
        for (const c of r.men) if (c.alive && c.team !== ship.team && c.afoot && !(this.land && this.#walled(ship, c.afoot))) targets.push({ c, deck: null, x: c.afoot.x, y: c.afoot.y });
      }
      if (!targets.length) continue;
      const sway = MUSKET.spread + MUSKET.turnSpread * Math.abs(ship.turnRate);
      for (const m of shooters) {
        const from = toWorld(ship, m.x, m.y);
        const inRange = targets.filter((t) => Math.hypot(t.x - from.x, t.y - from.y) <= MUSKET.range);
        if (!inRange.length) continue;
        if (m.look > 0) { m.look -= dt; continue; } // (he had no clear shot a moment ago)
        const clear = (t) => {
          if (!t.deck) return true;
          const o = toLocal(t.deck, from.x, from.y), d = Math.hypot(t.c.x - o.x, t.c.y - o.y) || 1;
          return t.deck.board.clearShot({ ox: o.x, oy: o.y, dx: (t.c.x - o.x) / d, dy: (t.c.y - o.y) / d, dist: d, team: m.team, sway, by: m });
        };
        let t = inRange[Math.floor(Math.random() * inRange.length)];
        if (!clear(t)) {
          const open = inRange.filter(clear);
          if (!open.length) { m.look = MUSKET.look; continue; }
          t = open[Math.floor(Math.random() * open.length)];
        }
        const dist = Math.hypot(t.x - from.x, t.y - from.y);
        const ang = Math.atan2(t.y - from.y, t.x - from.x) + gauss() * sway;
        m.musket = MUSKET.reload * rand(0.8, 1.2);
        m.firedAge = 0;
        // Into the frame of the deck he's firing across.
        const deck = t.deck;
        if (!deck) {
          const [dx, dy] = [Math.cos(ang), Math.sin(ang)];
          const res = this.boarding.musketAfoot({ x: from.x, y: from.y, dx, dy, dist, level: Math.abs(gauss() * sway * dist) < MUSKET.manHeight / 2, by: m });
          this.events.push({ type: 'musket', ship: null, by: ship, x: from.x, y: from.y, dirX: dx, dirY: dy, ...res });
          continue;
        }
        const o = toLocal(deck, from.x, from.y);
        const rel = ang - deck.heading;
        // Too high or too low and it misses everyone; that gets likelier with distance.
        const level = Math.abs(gauss() * sway * dist) < MUSKET.manHeight / 2;
        const res = deck.board.musketHit({ ox: o.x, oy: o.y, dx: Math.cos(rel), dy: Math.sin(rel), dist, level, by: m });
        if (deck !== ship && !deck.seemsNeutral) this.boarding.unmask(ship, this.events);
        deck.alarm(ship);
        this.events.push({ type: 'musket', ship: deck, by: ship, x: from.x, y: from.y, dirX: Math.cos(ang), dirY: Math.sin(ang), ...res });
      }
    }
  }

  /** Whether the walls of a town, or its houses, stand between a ship or battery and a point ashore, `p`. */
  #walled(ship, p) {
    const n = Math.ceil(Math.hypot(p.x - ship.x, p.y - ship.y) / 3);
    for (let k = 1; k < n; k++) if (this.land.top(lerp(ship.x, p.x, k / n), lerp(ship.y, p.y, k / n)) > RAISED.climb + ship.stand + TERRAIN.beach && !this.land.rise(lerp(ship.x, p.x, k / n), lerp(ship.y, p.y, k / n))) return true;
    return false;
  }

  /**
   * Whether her hold is full and she goes down: unless she's on the bottom, where she settles (`ship.settled`,
   * an event the first time) and lies there, still fighting, until she's pumped out.
   */
  #founders(s) {
    if (s.fort) return false;
    if (!s.settled) s.resting = false;
    if (s.board.water < s.plan.hold - 1e-6) return false;
    if (!s.ground) return true;
    if (!s.resting) {
      s.resting = true;
      this.events.push({ type: 'settled', ship: s, x: s.x, y: s.y });
    }
    return false;
  }

  /**
   * Her magazine goes up. Nothing is left of her, and few of the people aboard live to be picked up. Burning wreckage
   * comes down all about: each square of every deck within its reach takes its chance of being set alight, a good one
   * near by and hardly any at the edge. (What's seen falling is only for show: these rolls are what count.) A ship
   * close to her is stove in and flung away as if she'd been rammed by her, the two weighed against each other as in
   * a ram. And the blast itself fells men in the open near her, on any deck or in a boat, the fewer the further off
   * (`BLAST.kill`).
   */
  explode(s, ships) {
    const size = burst(s);
    const { killed, saved } = this.boarding.blowUp(s, ships, this.events);
    s.explode();
    this.events.push({ type: 'exploded', ship: s, x: s.x, y: s.y, size, killed, saved });
    const reach = debrisReach(s);
    // How likely it is to kill a man in the open at a place, by how far that lies from her side.
    const deadly = (x, y) => {
      const l = toLocal(s, x, y);
      const along = Math.max(s.plan.lines.stern, Math.min(s.plan.lines.stem, l.x));
      const off = Math.hypot(l.x - along, Math.max(0, Math.abs(l.y) - s.plan.halfWidth(along)));
      return BLAST.kill.find(([far]) => off < far * size)?.[1] ?? 0;
    };
    this.boarding.blastBoats(deadly, this.events);
    this.boarding.blastAfoot(s, deadly, this.events);
    for (const o of ships) {
      if (o === s || o.sinking) continue;
      const gap = hullGap(s, o);
      if (gap.dist < BLAST.ram * size) this.#blasted(o, s, gap, 1 - gap.dist / (BLAST.ram * size));
      const felled = o.board.blastMen((x, y) => { const w = toWorld(o, x, y); return deadly(w.x, w.y); });
      if (felled) this.events.push({ type: 'felled', ship: o, by: s, killed: felled, x: o.x, y: o.y });
      if (Math.hypot(o.x - s.x, o.y - s.y) > reach + o.plan.long) continue;
      let fires = 0;
      for (const c of o.board.deckSquares()) {
        const w = toWorld(o, c.x, c.y);
        const near = 1 - Math.hypot(w.x - s.x, w.y - s.y) / reach;
        if (near > 0 && Math.random() < s.packed * BLAST.light * near ** BLAST.fade && o.board.ignite(c.x, c.y)) fires++;
      }
      if (fires) this.events.push({ type: 'debris', ship: o, by: s, fires, x: o.x, y: o.y });
    }
  }

  /**
   * Fire leaps from a burning ship to one touching her, or as good as (`FIRE.leap`): each burning square at her rail may
   * set light to the squares of the other's deck across from it, just as to those beside it on her own (`Blaze.step`),
   * a little the readier down the wind, and the slower for the water in the hold of the ship it leaps to. It takes
   * lying alongside: a ship sailing by doesn't catch, and the danger builds the longer they lie together.
   */
  #firesLeap(dt, ships) {
    this.leapDue = Math.max(0, this.leapDue - dt);
    if (this.leapDue > 0 || !ships.some((s) => s.board.blaze?.alight)) return;
    this.leapDue = FIRE.beat;
    const reach = FIRE.cell * 1.3 + FIRE.leap; // from the middle of one square to the middle of the other, at the widest
    const there = (s) => !s.sinking && !s.escaped;
    for (const s of ships) {
      if (!there(s) || !s.board.blaze?.alight) continue;
      for (const o of ships) {
        if (o === s || !there(o)) continue;
        const pair = `${s.id}>${o.id}`;
        const v = s.velocity;
        const u = o.velocity;
        if (o.board.awash || hullsApart(s, o, FIRE.leap) || Math.hypot(v.x - u.x, v.y - u.y) > FIRE.passing || hullGap(s, o).dist > FIRE.leap) {
          this.beside.delete(pair);
          continue;
        }
        const lain = (this.beside.get(pair) ?? 0) + FIRE.beat;
        this.beside.set(pair, lain);
        o.board.deckSquares();
        const F = o.board.blaze;
        const fresh = !F.alight;
        const rate = FIRE.spread * FIRE.beat * damped(o.floodFrac) * Math.min(1, lain / FIRE.beside);
        const caught = [];
        for (const c of s.board.blaze.lit) {
          if (!c.side) continue;
          const from = toWorld(s, c.x, c.y);
          const l = toLocal(o, from.x, from.y);
          const q = F.cellAt(l.x, l.y);
          if (Math.hypot(q.x - l.x, q.y - l.y) > reach) continue;
          const to = toWorld(o, q.x, q.y);
          // The wind is known by where it blows from.
          const lean = s.wind == null ? 1 : 1 - FIRE.wind * Math.cos(Math.atan2(to.y - from.y, to.x - from.x) - s.wind);
          if (Math.random() < rate * c.v * lean) caught.push(q);
          for (const [n] of q.next) if (n.side && Math.random() < rate * c.v * lean * FIRE.corner) caught.push(n);
        }
        let fires = 0;
        for (const q of caught) if (o.board.ignite(q.x, q.y)) fires++;
        if (fires && fresh) this.events.push({ type: 'caught', ship: o, by: s, x: o.x, y: o.y });
      }
    }
  }

  /** The blast of `by` strikes a ship lying near her, `force` (0-1) of what it would alongside: the rules of a ram, dealt by the air and sea. */
  #blasted(o, by, gap, force) {
    const dx = gap.pb.x - gap.pa.x || o.x - by.x;
    const dy = gap.pb.y - gap.pa.y || o.y - by.y;
    const d = Math.hypot(dx, dy) || 1;
    const severity = by.packed * BLAST.blow * force * o.giveTo(by);
    const shove = BLAST.shove * force * (o.held ? 1 / GROUND.hold : 1) * o.giveTo(by);
    if (!o.settled) {
      o.push.x += (dx / d) * shove;
      o.push.y += (dy / d) * shove;
    }
    if (!o.alive) return;
    const at = toLocal(o, gap.pb.x, gap.pb.y);
    const res = o.board.rammed(at.x, at.y, severity);
    this.events.push({ type: 'blasted', ship: o, by, severity, x: gap.pb.x, y: gap.pb.y, h: 3, ...res });
  }

  /**
   * Has a ship's hold filled, or her crew fallen too low to fight, or has she
   * got clear away? (And has her captain fallen, or the man at her helm?)
   */
  #fate(ships) {
    for (const s of ships) {
      // Scuttled where she can't go down, she only settles: her people shut the sea cocks and stay aboard her.
      if (s.scuttled && s.settled && !s.sinking) s.scuttled = s.board.opened = false;
      if (!s.alive && !s.surrendered && !(s.board.blaze && !s.sinking && !s.escaped)) continue; // (taken and afire, her fire is still told of)
      // Her surgeons' work: a man brought round, or a body over the side (or, out of a battery that stands ashore, laid on the ground behind it).
      for (const n of s.board.notices.splice(0)) {
        const w = toWorld(s, n.x, n.y);
        if (n.type === 'revived') this.boarding.wake(n.man, s);
        if (n.type === 'overboard' && s.fort && this.boarding.ashoreAt(w.x, w.y)) {
          this.boarding.slain.push({ c: n.man, x: w.x, y: w.y });
          continue;
        }
        this.events.push({ ...n, ship: s, x: w.x, y: w.y });
      }
      // Struck, her people still pump and plug; but if the sea beats them she goes down all the same.
      if (!s.alive) {
        if (s.surrendered && this.#founders(s)) {
          s.sink();
          this.events.push({ type: 'sunk', ship: s });
        }
        continue;
      }
      if (s.board.captain && !s.board.captain.alive && !s.board.captainMourned) {
        s.board.captainMourned = true;
        this.events.push({ type: 'captain', ship: s });
      }
      const helmed = s.board.helmed;
      if (s.board.helmWas && !helmed) this.events.push({ type: 'helm', ship: s, wrecked: !s.board.helm.working });
      s.board.helmWas = helmed;
      if (this.#founders(s)) {
        s.sink();
        this.events.push({ type: 'sunk', ship: s });
      } else if (s.fort && this.#silenced(s)) {
        s.strike();
        this.events.push({ type: 'struck', ship: s, silenced: true });
      } else if (!(s.silent !== null && this.boarding.mustering(s)) && this.#tooFew(s)) {
        // Every ship of her side grappled with her strikes too: they stood or fell together.
        // With the enemy alongside or aboard, she is carried and her people made prisoner
        // (even by boarders whose own ship has gone down under them).
        for (const [o, by] of muster(s).mates.filter((m) => !m.unyielding && (!m.fort || entered(m))).map((m) => [m, this.boarding.captorOf(m)])) {
          if (by) this.boarding.carry(o, by, this.events);
          else {
            o.strike();
            this.events.push({ type: 'struck', ship: o });
          }
        }
      } else if (this.#clearAway(s)) {
        s.escape();
        this.events.push({ type: 'escaped', ship: s });
      }
    }
  }

  /**
   * Whether a battery with its last gun gone gives up now. First its people are sent away to the nearest other battery with
   * berths for any of them, or a ship whose boats will fetch them, and it holds on till they're off, or `FORT.leaveBy` seconds at most (`BOATS.recall` with boats coming). With the enemy inside
   * its walls it's fought out hand to hand instead. (One with its guns spiked was never expected to fire. Ordered burnt, it's to be blown up, guns or no guns.)
   */
  #silenced(s) {
    if (s.board.workingGuns || s.board.condemned || s.spiked) return false;
    if (s.silent === null) {
      s.silent = 0;
      this.events.push({ type: 'silenced', ship: s, x: s.x, y: s.y });
      this.boarding.evacuate(s, this.events);
    }
    s.silent += SIM_STEP;
    if (s.board.onDeck().some((c) => c.alive && !c.prisoner && c.team !== s.team)) return false;
    return s.silent >= (this.boarding.awaitingBoats(s) ? BOATS.recall : FORT.leaveBy) || !this.boarding.mustering(s);
  }

  /**
   * Whether her side has too few hands left to fight her: on her own, `strikeAt` or fewer; grappled with others of her
   * side, no more than all their limits added together among them all. Grappled with the enemy, though, or with boarders on her deck, it's the two
   * sides' whole numbers set against each other that decide it (`outnumbered`, in boarding.js), and never her own
   * alone; nor does a ship strike with an enemy she has carried still alongside. (Burning by her captain's order, she's meant to be
   * left: she fights on while there's a man aboard.) A rowing boat never strikes while a man of hers lives, and a battery never does for want of hands: with nobody
   * left in it, it's taken by the first enemy inside.
   */
  #tooFew(s) {
    if (s.group?.some((o) => o.sinking && !o.rafted)) return false; // a ship of the group has just gone, and her people are on their way over
    if (s.unyielding) return false;
    if (s.fort && !entered(s)) return false;
    const m = muster(s);
    if (m.hands && (m.foes || groupOf(s).some((o) => !o.alive && o.team !== s.team))) return false;
    return m.hands <= m.least;
  }

  /**
   * Whether she gets clear away this step: her middle off the edge of the map (any edge, unless there's only the one way out for her side, `way`), no line holding her,
   * no enemy standing on her deck, and none of her people crossing between ships or on another deck (she waits for them).
   * A boat of hers already away doesn't keep her: its men pull on for wherever they were sent, and a boat that
   * was making for her turns back for a friend (`#haven` in boarding.js). On a tow line she waits over the edge for
   * her consort to be brought over it too, and they get away together.
   */
  #clearAway(s) {
    if (edgeGap(s.x, s.y) >= 0 || !this.#mayLeave(s)) return false;
    return !this.tows.some((t) => { const o = t.other(s); return o && !o.escaped && edgeGap(o.x, o.y) >= 0; });
  }

  /** Whether nothing of the fight or her people's comings and goings keeps her on the map. */
  #mayLeave(s) {
    if (s.lash || (this.way && s.team === 'player' && !this.way.off(s))) return false;
    for (const c of s.board.onDeck()) if (c.alive && !c.prisoner && c.team !== s.team) return false;
    return !s.board.crew.some((c) => c.alive && !c.prisoner && !c.raft && (c.crossing || (c.aboard && c.aboard !== s.board)));
  }

  #updateQueue(dt) {
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i];
      q.delay -= dt;
      if (q.delay > 0) continue;
      this.queue.splice(i, 1);
      if (!q.ship.alive || !q.gun.working) continue; // a sinking ship's guns, or one just dismounted, fall silent
      if (q.ammo === 'shell') {
        this.#lob(q);
        continue;
      }
      this.#spawnBall(q);
    }
  }

  #spawnBall({ ship, side, ammo, gun, slot, gx, gy, steadiness, target, aimOff, mark = null, crew = null }) {
    const bore = gun.w.leak; // a heavier ball opens a bigger hole
    const hit = gun.w.hit; // ...more often, and dismounts a gun more surely
    const kind = AMMO[ammo];
    const carry = carryOf(ship.stand, ammo); // from raised ground round shot goes further, and tells as much at the end of its reach as any
    const range = reachOf(ammo, ship.stand);
    const n = ship.sideNormal(side);
    const { x: ox, y: oy } = muzzle(ship, side, gx, gy);
    const beamAngle = Math.atan2(n.y, n.x);

    let ang = beamAngle;
    let dist = range * 0.85;
    if (target?.isBoat && target.alive) {
      // A boat: laid on her middle, as near as the gun will train.
      const arc = arcOf(side, ship.plan);
      const lay = layAt(ox, oy, beamAngle, target, 0, target.forward, target.velocity, arc);
      ang = beamAngle + Math.max(-arc, Math.min(arc, lay.rel));
      dist = lay.dist;
    } else if (mark && target.alive) {
      // A battery: laid on the gun of it he chose.
      const arc = arcOf(side, ship.plan), lay = layAt(ox, oy, beamAngle, target, 1, markOn(target, mark), target.velocity, arc);
      ang = beamAngle + Math.max(-arc, Math.min(arc, lay.rel));
      dist = lay.dist;
    } else if (target && target.alive) {
      const lay = layGun(ox, oy, beamAngle, target, aimOff, arcOf(side, ship.plan));
      ang = lay.ang;
      dist = lay.dist;
    }

    // Inaccuracy grows with range, and with turning while firing.
    const rangeFrac = Math.min(1, dist / (GUNS.range * carry));
    const spread = (GUNS.spreadBase + GUNS.spreadAtRange * rangeFrac + GUNS.spreadPerTurnRate * steadiness) * kind.spread * ship.board.boon('spread');
    ang += gauss() * spread;
    const d = Math.max(GUNS.minRange, dist * (1 + gauss() * GUNS.rangeError * kind.spread));
    // A boat sits low in the water: the guns are depressed to skim it. A ship's side is laid for as it
    // stands out of the water: her own freeboard, not a frigate's, or grape laid over a frigate's
    // bulwarks would fly clean over a gunboat. The scatter is the same, so a low hull is a smaller mark.
    const freeboard = target?.plan?.freeboard ?? 1;
    let hAim = target?.isBoat ? rand(0.2, target.plan.top * 0.9) : rand(kind.aimHeight[0], kind.aimHeight[1]) * freeboard;
    hAim += gauss() * 1.5 * rangeFrac;

    const h0 = GUNS.muzzleHeight + ship.stand;
    if (target?.stand) hAim += target.stand;
    const over = this.#overGround(ship, target, dist);
    // Grape shot leaves the muzzle as a fan of small balls; other shot is one ball.
    const count = kind.pellets ?? 1;
    for (let k = 0; k < count; k++) {
      // Grape spreads evenly across its fan, each ball jittered within its share of it.
      const a = count > 1 ? ang + kind.fan * ((k + rand(0.1, 0.9)) / count - 0.5) : ang;
      const dk = count > 1 ? d * rand(0.92, 1.08) : d;
      const hk = count > 1 ? hAim + gauss() * 0.7 : hAim;
      const tAim = dk / GUNS.ballSpeed;
      // Vertical speed so that the ball is at hAim when it reaches the aim point;
      // it then carries on until it strikes something, falls in or is spent.
      const vh = (hk - h0 + 0.5 * GUNS.gravity * tAim * tAim) / tAim;
      if (ship.fort && this.#intoOwnWall(ship, ammo, ox, oy, a)) continue;
      this.balls.push({
        id: ballId++,
        owner: ship,
        crew,
        ammo,
        bore,
        hit,
        x: ox,
        y: oy,
        x0: ox,
        y0: oy,
        h: h0,
        vx: Math.cos(a) * GUNS.ballSpeed,
        vy: Math.sin(a) * GUNS.ballSpeed,
        vh,
        t: 0,
        maxDist: range * 1.1,
        full: GUNS.range * carry, // how far a round shot from her carries, against which what it has flown is judged
        ...over,
        spin: rand(0, Math.PI * 2),
        throughSails: new Set(), // ships whose rigging this ball already tore through
      });
    }
    // The flash and smoke go the way she was laid, not square out of her side.
    this.events.push({ type: 'shot', ship, side, ammo, x: ox, y: oy, h: GUNS.muzzleHeight, dirX: Math.cos(ang), dirY: Math.sin(ang), slot });
  }

  /**
   * Whether a ball fired from a battery's gun at (ox, oy) along `a` strikes its own wall on the way out, laid as far
   * round as the gun goes and flying wide, or at the edge of a fan of grape: there it stops, and leaves its mark.
   */
  #intoOwnWall(ship, ammo, ox, oy, a) {
    const { x, y } = toLocal(ship, ox, oy);
    const res = ship.board.ownWall({ x, y, dx: Math.cos(a - ship.heading), dy: Math.sin(a - ship.heading), ammo });
    if (!res) return false;
    this.events.push({ type: 'hit', by: ship, ammo, face: 'bow', h: GUNS.muzzleHeight, vx: Math.cos(a) * GUNS.ballSpeed, vy: Math.sin(a) * GUNS.ballSpeed, ...res, ship, ...toWorld(ship, res.x, res.y) });
    return true;
  }

  /**
   * What a ball fired from raised ground or at a battery on it carries: the bluffs whose ground is no bar to it (`past`: the one it leaves, and the one it's aimed at, until it has come as far as its mark, `mark`), as `Island.screened`
   * has it; and how high the ground is at each end (`from`, `to`), for the drawing. Nothing, for a ball between ships.
   */
  #overGround(ship, target, dist) {
    const from = ship.stand, to = target?.stand ?? 0;
    if (!from && !to) return null;
    return { past: [from ? this.land.bluffAt(ship.x, ship.y) : null, to ? this.land.bluffAt(target.x, target.y) : null], mark: dist, from, to };
  }

  /** The bluffs whose ground a ball that has gone `travel` still passes over: the one it left, till it's clear of it, and its mark's, till it's there. */
  #passing(b, travel) {
    if (b.past[0] && this.land.bluffAt(b.x, b.y) !== b.past[0]) b.past[0] = null;
    if (b.past[1] && travel > b.mark) b.past[1] = null;
    return b.past;
  }

  /** Tell of a section of a battery's walls coming down, if what struck it (`res`) was the last it could stand. */
  #breached(s, res) {
    if (res?.breached == null) return;
    const w = s.board.walls[res.breached];
    this.events.push({ type: 'breached', ship: s, wall: w, ...toWorld(s, (w.x0 + w.x1) / 2, (w.y0 + w.y1) / 2) });
  }

  #updateBalls(dt, ships) {
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      const kind = AMMO[b.ammo];
      const p0 = { x: b.x, y: b.y, h: b.h };
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.h += b.vh * dt;
      b.vh -= GUNS.gravity * dt;
      b.t += dt;
      if (kind.mortar) {
        if (this.#shellDown(b, ships)) this.balls.splice(i, 1);
        continue;
      }
      const travel = Math.hypot(b.x - b.x0, b.y - b.y0);

      let consumed = false;
      for (const s of ships) {
        if (s === b.owner || s.sinkTime > 3 || beyondShot(s, b.x, b.y)) continue;

        if (insideHull(s, b.x, b.y, b.h)) {
          const face = entryFace(s, p0, b);
          // The gun it came from, in her frame, so the deck plan draws each ball's path from its own gun.
          const from = toLocal(s, b.x0, b.y0);
          const res = s.alive ? s.board.shotHit({ ...this.#local(s, b), h: s.stand ? Math.max(0, b.h - s.stand) : b.h, face, ammo: b.ammo, rangeFrac: travel / b.full, from, by: b.crew, bore: b.bore, hit: b.hit }) : null;
          s.alarm(b.owner);
          this.events.push({ type: 'hit', ship: s, by: b.owner, ammo: b.ammo, face, x: b.x, y: b.y, h: s.stand ? Math.max(0, b.h - s.stand) : b.h, vx: b.vx, vy: b.vy, ...(res ?? {}) });
          this.#breached(s, res);
          consumed = true;
          break;
        }

        if (!b.throughSails.has(s.id) && insideRigging(s, b.x, b.y, b.h)) {
          b.throughSails.add(s.id);
          const res = s.alive ? s.board.riggingHit({ ...this.#local(s, b), ammo: b.ammo, rangeFrac: travel / b.full, by: b.crew }) : null;
          s.alarm(b.owner);
          this.events.push({ type: 'sailHit', ship: s, by: b.owner, ammo: b.ammo, x: b.x, y: b.y, h: b.h, vx: b.vx, vy: b.vy, ...(res ?? { torn: 0, mastsDown: [] }) });
          if (!kind.passesSails) { consumed = true; break; } // chain shot tangles in the rigging
        }
      }
      // A boat in its path, low on the water: any boat but one of the gun's own side.
      if (!consumed && b.h >= 0) {
        for (const boat of this.boarding.boats) {
          if (boat.sunk || boat.side === b.owner.team || beyondShot(boat, b.x, b.y) || !insideHull(boat, b.x, b.y, b.h)) continue;
          const shot = { ...this.#local(boat, b), h: b.h, face: entryFace(boat, p0, b), ammo: b.ammo, rangeFrac: travel / b.full, from: toLocal(boat, b.x0, b.y0), by: b.crew, bore: b.bore, hit: b.hit };
          const res = this.boarding.boatHit(boat, shot, this.events);
          this.events.push({ type: 'boatHit', boat, by: b.owner, ammo: b.ammo, x: b.x, y: b.y, h: b.h, vx: b.vx, vy: b.vy, ...res });
          consumed = true;
          break;
        }
      }
      // The island: a ball lower than whatever stands there (the beach, the jungle, a rock) strikes it.
      if (!consumed && this.land && this.land.top(b.x, b.y, b.past ? this.#passing(b, travel) : null) > b.h) {
        this.events.push({ type: 'landHit', ground: this.land.ground(b.x, b.y), ammo: b.ammo, x: b.x, y: b.y, h: Math.max(0, b.h - this.land.rise(b.x, b.y)), vx: b.vx, vy: b.vy });
        consumed = true;
      }
      if (consumed) {
        this.balls.splice(i, 1);
        continue;
      }
      if (b.h <= 0 || travel > b.maxDist || b.t > 4) {
        this.balls.splice(i, 1);
        this.events.push({ type: 'splash', x: b.x, y: b.y, spent: travel > b.maxDist, small: b.ammo === 'grape' });
      }
    }
  }

  /** A ball's position and direction of travel in a ship's local frame. */
  #local(ship, b) {
    const l = toLocal(ship, b.x, b.y);
    const c = Math.cos(ship.heading);
    const sn = Math.sin(ship.heading);
    const sp = Math.hypot(b.vx, b.vy) || 1;
    return { lx: l.x, ly: l.y, dx: (b.vx * c + b.vy * sn) / sp, dy: (-b.vx * sn + b.vy * c) / sp };
  }

  /**
   * The solid ground behind an island's beach, and its skerries, are hulls that never give (the sand itself only
   * drags on her: `#ground`). A ship whose hull lies on either is put back by the shortest way out, and her way into the land is taken off, all of it whatever she weighs.
   * Driven onto it (`strike`, the first touch after a while clear, closing faster than a bump) she strikes as if she
   * had rammed, or been rammed by, a hull of endless weight with that face of hers: on a rock she's holed below the
   * waterline, on the land she only strains her seams. Grinding along it after, she's only
   * held off it, losing way (and her people may warp her head round: `Ship.step`, while `contacts` has 'shore').
   * Run again once the ships have been parted and hauled, with no blows (`strike` false).
   */
  #ashore(ships, strike) {
    const land = this.land;
    if (!land) return;
    for (const s of ships) {
      if (s.sinkTime > 2 || s.fort) continue;
      let on = land.touches(s);
      if (!on.length) continue;
      const first = on.reduce((p, q) => (q.depth > p.depth ? q : p));
      // Off them all together: on rocks to either side of her, each push is shared with the rest (she may hang
      // wedged between them).
      for (let k = 0; on.length && k < 4; k++, on = land.touches(s)) {
        const w = on.length > 1 ? 0.5 : 1;
        for (const c of on) {
          s.x += c.nx * c.depth * w;
          s.y += c.ny * c.depth * w;
        }
      }
      const n = { x: first.nx, y: first.ny };
      const closing = -((s.velocity.x + s.push.x) * n.x + (s.velocity.y + s.push.y) * n.y);
      if (closing > 0) bringTo(s, n, closing, !s.alive || !s.active);
      if (!strike) continue;
      const grinding = s.contacts.has('shore');
      s.contacts.set('shore', 0.8);
      if (grinding || closing < RAM.minClosing) continue;
      const half = s.plan.length / 2;
      const face = first.lx > RAM.strikerBow * s.plan.length / SHIP.length ? 'bow' : first.lx < -half * 0.75 ? 'stern' : 'side';
      const ground = first.rock ? 'rock' : 'sand';
      const severity = (ramDamage(closing, face, true) / RAM.maxDamage) * TERRAIN.give * (ground === 'rock' ? TERRAIN.rock : TERRAIN.sand);
      const res = s.alive ? s.board.stove(first.lx, first.ly, HOLD.ramLeak * severity) : { leak: 0 };
      // (`stone` is the kind of rock it was, for what it throws up.)
      this.events.push({ type: 'ashore', ship: s, ground, stone: ground === 'rock' ? land.ground(first.x, first.y) : ground, face, severity, closing, x: first.x, y: first.y, h: 2, ...res });
    }
  }

  /**
   * Whether each ship's keel touches the bottom (`ship.ground`, `sounding`): the depth under her against her draught
   * (`DRAUGHT`). `Ship.step` then
   * takes her way off and holds her, and other ships can hardly shift her (`GROUND`, `Ship.footing`). Running onto it hard strains her seams; any fresh touch is an
   * `aground` event.
   */
  #ground(ships) {
    const land = this.land;
    for (const s of ships) {
      if (!land || s.sinking || s.escaped || s.fort) {
        s.ground = null;
        continue;
      }
      const draught = s.draught;
      // No bank as shallow as she draws anywhere near: nothing to sound.
      if (land.far(s.x, s.y, s.plan.radius + 1, draught)) {
        s.ground = null;
        continue;
      }
      const worst = sounding(land, s, draught);
      if (!worst) {
        s.ground = null;
        continue;
      }
      const fresh = !s.ground && !s.contacts.has('ground');
      s.ground = worst;
      s.contacts.set('ground', 0.8);
      if (!fresh) continue;
      // Rock strikes as the shore does (`#ashore`): a ram from a hull of endless weight, at her speed. Sand only
      // strains her seams, and only if she ran onto it hard.
      let severity;
      if (worst.bottom === 'rock') {
        const face = worst.lx > RAM.strikerBow * s.plan.length / SHIP.length ? 'bow' : worst.lx < -s.plan.length * 0.375 ? 'stern' : 'side';
        severity = (ramDamage(s.speed, face, true) / RAM.maxDamage) * TERRAIN.give * TERRAIN.rock;
      } else severity = Math.max(0, (s.speed - GROUND.hurt) / (SHIP.maxSpeed - GROUND.hurt)) * GROUND.sand;
      const res = s.alive && severity > 0 ? s.board.stove(worst.lx, worst.ly, HOLD.ramLeak * severity) : { leak: 0 };
      this.events.push({ type: 'aground', ship: s, ground: worst.bottom, stone: worst.bottom === 'rock' ? land.ground(worst.x, worst.y) : worst.bottom, severity, speed: s.speed, x: worst.x, y: worst.y, h: 1, ...res });
    }
  }

  /**
   * A ship at the edge of the map that may not leave it yet (held by a line, an enemy on her deck, her people
   * away, or struck) is held there: her middle put back on the edge and her way off it taken away.
   */
  #atEdge(ships) {
    for (const s of ships) {
      if (s.escaped || edgeGap(s.x, s.y) >= 0) continue;
      if (s.tied && s.alive && this.#mayLeave(s)) continue; // she may stand on over it to tow her consort off
      const adrift = !s.alive || !s.active;
      for (const axis of ['x', 'y']) {
        const off = Math.abs(s[axis]) - MAP.half;
        if (off <= 0) continue;
        const out = Math.sign(s[axis]);
        s[axis] -= out * off;
        const n = axis === 'x' ? { x: -out, y: 0 } : { x: 0, y: -out };
        const closing = -((s.velocity.x + s.push.x) * n.x + (s.velocity.y + s.push.y) * n.y);
        if (closing > 0) bringTo(s, n, closing, adrift);
      }
    }
  }

  /**
   * Lines hauled taut can't pull one hull through another: once the
   * grapples have had their pull, any ships they've drawn into each other are
   * parted again, hull holding hull off.
   */
  #keepApart(ships) {
    for (let i = 0; i < ships.length; i++) {
      for (let j = i + 1; j < ships.length; j++) {
        if (ships[i].under || ships[j].under) continue;
        parted(ships[i], ships[j]);
      }
    }
  }

  /**
   * The tow lines between ships of one side (`tow.js`): each holds while either ship's captain orders it and neither
   * is lost to their side, nor they are grappled together. A ship ordered to throw one tells off a hand for it (`TOW_HAND`), besides any grapplers she has out:
   * he waits at the rail where the two will lie nearest, and throws once he's stood ready there a moment, with
   * her in reach and not passing too fast. Then it's made fast, and he goes back to his duties.
   */
  #tow(dt, ships) {
    for (let i = this.tows.length - 1; i >= 0; i--) {
      const t = this.tows[i];
      if (t.holds && !this.boarding.linkOf(t.a, t.b) && (t.a.activeOrders.tow === t.b || t.b.activeOrders.tow === t.a)) continue;
      this.tows.splice(i, 1);
      const at = toWorld(t.a, t.la.x, t.la.y);
      if (![t.a, t.b].some((s) => s.sinking || s.escaped)) this.events.push({ type: 'castOff', ship: t.a, foe: t.b, x: at.x, y: at.y });
    }
    for (const s of ships) {
      const o = s.activeOrders.tow;
      if (!o || !s.alive || s.sinking || !o.alive || o.sinking || o.escaped || o.team !== s.team || this.boarding.linkOf(s, o) || this.tows.some((t) => t.joins(s, o))) {
        this.heaving.delete(s.id);
        continue;
      }
      this.#heaveLine(dt, s, o, ships);
    }
    // Another ship across one bends it round her, or carries it away: the order stands, and a hand will throw another as soon as he can.
    for (const t of [...this.tows]) {
      const parted = t.fouled(dt, ships);
      if (t.foul?.fresh) this.events.push({ type: 'fouled', ship: t.foul.ship, tow: t, x: t.bent[0].x, y: t.bent[0].y });
      if (!parted) continue;
      this.tows.splice(this.tows.indexOf(t), 1);
      this.events.push({ type: 'parted', ship: t.a, foe: t.b, tow: t, ...parted });
    }
    for (const s of ships) s.tied = this.tows.some((t) => t.other(s));
    for (const t of this.tows) t.update(dt);
  }

  /** Ship `s`'s grappler, ordered to throw a line to her consort `o`: where he waits for her, and the throw. */
  #heaveLine(dt, s, o, ships) {
    let h = this.heaving.get(s.id);
    if (h?.to !== o) this.heaving.set(s.id, h = { to: o, t: 0, at: null, age: Infinity });
    const gap = hullGap(s, o);
    let spot = gap.dist <= throwOf(s) ? gap.la : null;
    if (!spot && (h.age += dt) >= 0.1) {
      h.age = 0;
      h.at = predictMeeting(s, o)?.la ?? null;
    }
    spot ??= h.at ?? (gap.dist <= GRAPPLE.ready ? gap.la
      : gap.dist <= GRAPPLE.standBy ? { x: 0, y: (toLocal(s, o.x, o.y).y >= 0 ? 1 : -1) * s.plan.beam / 2 } : null);
    if (spot) s.melee.line = spot;
    const men = s.board.crew.filter((c) => c.alive && !c.prisoner && !c.raft && !c.aboard && !c.fight && c.task?.key === TOW_HAND);
    const near = men.some((c) => Math.hypot(c.x - gap.la.x, c.y - gap.la.y) <= GRAPPLE.toss);
    h.t = near || men.some((c) => c.atPost) ? h.t + dt : 0;
    if (!near || h.t < GRAPPLE.throwTime || hindrance(s, o, gap.dist)) return;
    if (ships.some((x) => x !== s && x !== o && !x.sinking && lies(x, gap.pa, gap.pb))) return; // not over another ship's deck
    this.tows.push(new Tow(s, o, gap));
    this.heaving.delete(s.id);
    this.events.push({ type: 'tow', ship: s, to: o, x: (gap.pa.x + gap.pb.x) / 2, y: (gap.pa.y + gap.pb.y) / 2 });
  }

  /** Hull-on-hull contacts: separate the ships and work out ram damage. */
  #collisions(ships) {
    for (let i = 0; i < ships.length; i++) {
      for (let j = i + 1; j < ships.length; j++) {
        const a = ships[i];
        const b = ships[j];
        if (a.under || b.under) continue;
        // Lashed alongside or locked together, the hulls are as good as touching: when they
        // part, the first bump is the same hulls grinding, not a fresh blow. Grappled but not
        // yet met, the line holds nothing off: the first meeting can be a ram.
        const link = this.boarding.linkOf(a, b);
        if (link?.alongside) {
          a.contacts.set(b.id, 0.8);
          b.contacts.set(a.id, 0.8);
        }
        if (!hullOverlap(a, b)) continue;
        // On a tow line their people fend off: hulls that do meet are only parted (`#keepApart`).
        if (this.tows.some((t) => t.joins(a, b))) continue;
        // Consorts hauling each other alongside do the same, and lie there with no blow struck.
        if (link && !link.ram && a.alive && b.alive && a.side === b.side) {
          parted(a, b);
          link.alongside = true;
          continue;
        }
        // The corner of one hull driven into the other, if there is one: that makes a blow.
        const c = hullContact(a, b);
        parted(a, b);

        // Hulls that touched a moment ago are still grinding together, not a new blow;
        // ships lashed together only grind, and hulls crossed with no corner driven in only scrape past.
        const grinding = a.contacts.has(b.id) || !!link?.alongside;
        a.contacts.set(b.id, 0.8);
        b.contacts.set(a.id, 0.8);
        // The hulls have met: from now on the grappled ships grind alongside.
        if (link) link.alongside = true;
        if (grinding || !c) continue;
        const { striker, struck, normal } = c;

        // Closing speed of the striking point into the struck face.
        const vs = striker.velocity;
        const vt = struck.velocity;
        const closing = -((vs.x + striker.push.x - vt.x - struck.push.x) * normal.x
          + (vs.y + striker.push.y - vt.y - struck.push.y) * normal.y);
        if (closing < RAM.minClosing) continue;

        const face = edgeFace(c.struck, c.edge);
        // Hulls lying side by side, or nearly, only grind along each other, however they come together: it takes
        // a hull driven in at an angle (`RAM.bite`) to stove one in, and her bow to ram.
        const bite = Math.sin(RAM.bite);
        const square = (s) => Math.abs(s.forward.x * normal.x + s.forward.y * normal.y) >= bite;
        const prow = square(striker) && c.point.lx > RAM.strikerBow * c.striker.plan.length / SHIP.length;
        const holes = square(striker) || square(struck);
        const x = c.point.x;
        const y = c.point.y;

        // Momentum: along the line of the blow (the way her bow was driving, for a ram;
        // square to the hulls, for a scrape) the hulls come to one speed, as they weigh. Then the
        // rammer's bow crushes in, costing her way in proportion to the damage she does and to
        // the weight of the hull she stoves in: a light hull gives way before a heavy bow.
        // The blow as it would be between equal ships; each hull then takes it as the other
        // weighs against her (`giveTo`): a heavy bow stoves in a light hull the worse, and a
        // light one crumples on a heavy side. Between equals both are the blow itself.
        shareMomentum(striker, struck, prow ? striker.forward : normal);
        const blow = ramDamage(closing, face, prow) / RAM.maxDamage;
        const [harder, softer] = prow ? [striker.board.boon('ram'), striker.board.boon('stem')] : [1, 1]; // (what a captain who's a hand at it makes of a ram)
        const severity = blow * struck.giveTo(striker) * harder;
        const recoil = blow * striker.giveTo(struck) * softer;
        if (prow) striker.impact *= Math.max(0, 1 - RAM.crush * recoil);
        // A hard blow locks the hulls together for a turn, bow to bow as surely as bow to side
        // (however strong her bows, the headrigging fouls); a glancing one doesn't.
        const force = ramDamage(closing, 'side', true) / RAM.maxDamage;
        if (prow && force >= RAM.tangleAt && !struck.fort) this.boarding.tangle(striker, struck, c.point, this.events);

        if (prow) {
          // The prow stoves in the struck hull below the waterline.
          const at = toLocal(struck, x, y);
          const res = struck.alive ? struck.board.rammed(at.x, at.y, severity) : { leak: 0, killed: 0, gunsLost: 0, pumpsLost: 0, helmLost: false };
          const selfLeak = HOLD.ramLeak * recoil * RAM.rammerShare;
          if (striker.alive) striker.board.stove(c.point.lx, c.point.ly, selfLeak);
          struck.alarm(striker);
          if (striker.guise && striker.side !== struck.side && !struck.seemsNeutral) this.boarding.unmask(striker, this.events);
          this.events.push({ type: 'ram', ship: struck, by: striker, face, severity, closing, x, y, h: 3, selfLeak, ...res });
        } else {
          // Hulls sideswiping: both get a scrape, mostly above the waterline.
          for (const s of [struck, striker]) {
            if (!s.alive) continue;
            const at = toLocal(s, x, y);
            const res = s.board.stove(at.x, at.y, holes ? HOLD.ramLeak * (s === struck ? severity : recoil) * 0.3 : 0);
            this.events.push({ type: 'hit', ship: s, by: s === struck ? striker : struck, face: 'side', x, y, h: 3, scrape: true, vx: 0, vy: 0, ...res });
          }
        }
      }
    }
  }
}
