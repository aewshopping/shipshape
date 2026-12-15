// Broadside fire (only when ordered), cannonball flight, hull and rigging
// hits, and ship-to-ship collisions including rams. What a hit actually does
// is worked out on the struck ship's deck plan (shipboard.js). Produces a
// list of events that the view and audio layers turn into effects.

import { GUNS, SHIP, SIDES, RAM, AMMO, CREW, HOLD } from './config.js';
import { arcTarget } from './ship.js';
import { entryFace, insideHull, insideRigging, hullContact, edgeFace, toLocal } from './hitbox.js';
import { gauss, rand, clamp01, lerp } from './util.js';

let ballId = 1;

/** Damage multiplier for a ball that has travelled `dist`: close shots hit harder. */
export function rangeMult(dist) {
  return lerp(GUNS.closeMult, GUNS.farMult, clamp01(dist / GUNS.range));
}

/** Effective range of a shot type. */
export function ammoRange(key) {
  return GUNS.range * AMMO[key].range;
}

/** True when `side`'s guns bear on the target: some of its hull is inside the arc and in range. */
export function bears(pose, side, targetPose, ammo) {
  return arcTarget(pose, side, targetPose, ammoRange(ammo)) != null;
}

/**
 * Damage of a ram given the closing speed into the struck face.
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
    this.events = [];
  }

  reset() {
    this.balls.length = 0;
    this.queue.length = 0;
    this.events.length = 0;
  }

  /** Drain events produced since the last call. */
  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  update(dt, ships) {
    this.#orders(ships);
    this.#updateQueue(dt);
    this.#updateBalls(dt, ships);
    this.#collisions(ships);
    this.#fate(ships);
  }

  /**
   * "Fire as she bears": while a side is under orders, every gun on it that
   * is loaded fires once the enemy is in the arc, including guns whose crews
   * finish loading later in the turn.
   */
  #orders(ships) {
    for (const ship of ships) {
      if (!ship.alive) continue;
      const target = ships.find((s) => s !== ship && s.alive);
      if (!target) continue;
      for (const side of SIDES) {
        if (!ship.activeOrders[side]) continue;
        const guns = ship.board.readyGuns(side);
        if (!guns.length) continue;
        if (!bears(ship.pose, side, target.pose, ship.ammo[side])) continue;
        this.#fire(ship, side, target, guns);
      }
    }
  }

  #fire(ship, side, target, guns) {
    const ammo = ship.ammo[side];
    const range = ammoRange(ammo);
    // Gun captains train their pieces onto the enemy if it is inside the arc;
    // otherwise the broadside goes straight out from the beam.
    const aim = target ? arcTarget(ship.pose, side, target.pose, range * 1.05) : null;
    const steadiness = Math.abs(ship.turnRate);
    ship.board.fire(guns);
    this.events.push({ type: 'broadside', ship, side, ammo, guns: guns.length, onTarget: !!aim });
    guns.slice().sort(() => Math.random() - 0.5).forEach((gun, i) => {
      this.queue.push({
        ship, side, ammo, slot: gun.index, gx: gun.x, steadiness,
        target: aim ? target : null,
        aimOffset: aim ? aim.off : 0,
        delay: i * GUNS.stagger + rand(0, 0.03),
      });
    });
  }

  /** Has a ship's hold filled, or her crew fallen too low to fight? */
  #fate(ships) {
    for (const s of ships) {
      if (!s.alive) continue;
      if (s.board.water >= HOLD.capacity - 1e-6) {
        s.sink();
        this.events.push({ type: 'sunk', ship: s });
      } else if (s.board.crewAlive <= CREW.strikeAt || s.board.workingGuns <= CREW.strikeGuns) {
        s.strike();
        this.events.push({ type: 'struck', ship: s });
      }
    }
  }

  #updateQueue(dt) {
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i];
      q.delay -= dt;
      if (q.delay > 0) continue;
      this.queue.splice(i, 1);
      if (!q.ship.alive) continue; // a sinking ship's remaining guns fall silent
      this.#spawnBall(q);
    }
  }

  #spawnBall({ ship, side, ammo, slot, gx, steadiness, target, aimOffset }) {
    const kind = AMMO[ammo];
    const range = ammoRange(ammo);
    const f = ship.forward;
    const n = ship.sideNormal(side);
    const along = gx;
    const ox = ship.x + f.x * along + n.x * (SHIP.beam / 2 + 0.8);
    const oy = ship.y + f.y * along + n.y * (SHIP.beam / 2 + 0.8);
    const beamAngle = Math.atan2(n.y, n.x);

    let ang = beamAngle;
    let dist = range * 0.85;
    if (target && target.alive) {
      // Lead the target based on its current velocity.
      const tf = target.forward;
      const v = target.velocity;
      let ax = target.x + tf.x * aimOffset;
      let ay = target.y + tf.y * aimOffset;
      dist = Math.hypot(ax - ox, ay - oy);
      for (let k = 0; k < 2; k++) {
        const t = dist / GUNS.ballSpeed;
        ax = target.x + tf.x * aimOffset + v.x * t;
        ay = target.y + tf.y * aimOffset + v.y * t;
        dist = Math.hypot(ax - ox, ay - oy);
      }
      // Guns can only be trained so far round.
      let rel = Math.atan2(ay - oy, ax - ox) - beamAngle;
      rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      ang = beamAngle + Math.max(-GUNS.arcHalf, Math.min(GUNS.arcHalf, rel));
    }

    // Inaccuracy grows with range, with turning while firing, and for chain shot.
    const rangeFrac = Math.min(1, dist / GUNS.range);
    const spread = (GUNS.spreadBase + GUNS.spreadAtRange * rangeFrac + GUNS.spreadPerTurnRate * steadiness) * kind.spread;
    ang += gauss() * spread;
    const d = Math.max(GUNS.minRange, dist * (1 + gauss() * GUNS.rangeError * kind.spread));
    let hAim = rand(kind.aimHeight[0], kind.aimHeight[1]) + gauss() * 1.5 * rangeFrac;

    const tAim = d / GUNS.ballSpeed;
    const h0 = GUNS.muzzleHeight;
    // Vertical speed so that the ball is at hAim when it reaches the aim point;
    // it then carries on until it strikes something, falls in or is spent.
    const vh = (hAim - h0 + 0.5 * GUNS.gravity * tAim * tAim) / tAim;

    this.balls.push({
      id: ballId++,
      owner: ship,
      ammo,
      x: ox,
      y: oy,
      x0: ox,
      y0: oy,
      h: h0,
      vx: Math.cos(ang) * GUNS.ballSpeed,
      vy: Math.sin(ang) * GUNS.ballSpeed,
      vh,
      t: 0,
      maxDist: range * 1.1,
      spin: rand(0, Math.PI * 2),
      throughSails: new Set(), // ships whose rigging this ball already tore through
    });
    this.events.push({ type: 'shot', ship, side, ammo, x: ox, y: oy, h: h0, dirX: n.x, dirY: n.y, slot });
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
      const travel = Math.hypot(b.x - b.x0, b.y - b.y0);

      let consumed = false;
      for (const s of ships) {
        if (s === b.owner || s.sinkTime > 3) continue;

        if (insideHull(s, b.x, b.y, b.h)) {
          const face = entryFace(s, p0, b);
          const res = s.alive ? s.board.shotHit({ ...this.#local(s, b), h: b.h, ammo: b.ammo, rangeFrac: travel / GUNS.range }) : null;
          this.events.push({ type: 'hit', ship: s, by: b.owner, ammo: b.ammo, face, x: b.x, y: b.y, h: b.h, vx: b.vx, vy: b.vy, ...(res ?? {}) });
          consumed = true;
          break;
        }

        if (!b.throughSails.has(s.id) && insideRigging(s, b.x, b.y, b.h)) {
          b.throughSails.add(s.id);
          const res = s.alive ? s.board.riggingHit({ ...this.#local(s, b), ammo: b.ammo, rangeFrac: travel / GUNS.range }) : null;
          this.events.push({ type: 'sailHit', ship: s, by: b.owner, ammo: b.ammo, x: b.x, y: b.y, h: b.h, vx: b.vx, vy: b.vy, ...(res ?? { torn: 0, mastsDown: [] }) });
          if (!kind.passesSails) { consumed = true; break; } // chain shot tangles in the rigging
        }
      }
      if (consumed) {
        this.balls.splice(i, 1);
        continue;
      }
      if (b.h <= 0 || travel > b.maxDist || b.t > 4) {
        this.balls.splice(i, 1);
        this.events.push({ type: 'splash', x: b.x, y: b.y, spent: travel > b.maxDist });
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

  /** Hull-on-hull contacts: separate the ships and work out ram damage. */
  #collisions(ships) {
    for (let i = 0; i < ships.length; i++) {
      for (let j = i + 1; j < ships.length; j++) {
        const a = ships[i];
        const b = ships[j];
        if (a.sinkTime > 2 || b.sinkTime > 2) continue;
        const c = hullContact(a, b);
        if (!c) continue;
        const { striker, struck, normal } = c;

        // Closing speed of the striking point into the struck face.
        const vs = striker.velocity;
        const vt = struck.velocity;
        const closing = -((vs.x + striker.push.x - vt.x - struck.push.x) * normal.x
          + (vs.y + striker.push.y - vt.y - struck.push.y) * normal.y);

        // Separate the hulls along the struck face's normal.
        const sep = c.depth + 0.05;
        striker.x += normal.x * sep * 0.5;
        striker.y += normal.y * sep * 0.5;
        struck.x -= normal.x * sep * 0.5;
        struck.y -= normal.y * sep * 0.5;

        // Hulls that touched a moment ago are still grinding together, not a new blow.
        const grinding = striker.contacts.has(struck.id);
        striker.contacts.set(struck.id, 0.8);
        struck.contacts.set(striker.id, 0.8);
        if (grinding || closing < RAM.minClosing) continue;

        const face = edgeFace(c.edge);
        const prow = c.point.lx > RAM.strikerBow;
        const x = c.point.x;
        const y = c.point.y;

        // Momentum: the striker is checked, the victim is shoved.
        const frac = clamp01(closing / Math.max(1, striker.speed));
        striker.impact *= 1 - RAM.rammerSlow * frac;
        struck.impact *= 0.85;
        struck.push.x -= normal.x * closing * RAM.shove;
        struck.push.y -= normal.y * closing * RAM.shove;

        if (prow) {
          // The prow stoves in the struck hull below the waterline.
          const severity = ramDamage(closing, face, true) / RAM.maxDamage;
          const at = toLocal(struck, x, y);
          const res = struck.alive ? struck.board.rammed(at.x, at.y, severity) : { leak: 0, killed: 0, gunsLost: 0 };
          const selfLeak = HOLD.ramLeak * severity * RAM.rammerShare;
          if (striker.alive) striker.board.stove(c.point.lx, c.point.ly, selfLeak);
          this.events.push({ type: 'ram', ship: struck, by: striker, face, severity, closing, x, y, h: 3, selfLeak, ...res });
        } else {
          // Hulls sideswiping: both get a scrape, mostly above the waterline.
          const severity = ramDamage(closing, face, false) / RAM.maxDamage;
          for (const s of [struck, striker]) {
            if (!s.alive) continue;
            const at = toLocal(s, x, y);
            const res = s.board.stove(at.x, at.y, HOLD.ramLeak * severity * 0.3);
            this.events.push({ type: 'hit', ship: s, by: s === struck ? striker : struck, face: 'side', x, y, h: 3, scrape: true, vx: 0, vy: 0, ...res });
          }
        }
      }
    }
  }
}
