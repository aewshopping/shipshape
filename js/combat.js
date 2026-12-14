// Broadside cannon fire, cannonball flight, hits and ship collisions.
// Produces a list of events that the view and audio layers turn into effects.

import { GUNS, SHIP, COLLISION, SIDES, HIT_FACE, RAM } from './config.js';
import { arcTarget } from './ship.js';
import { entryFace, insideHull, insideRigging } from './hitbox.js';
import { gauss, rand } from './util.js';

const randInt = (lo, hi) => Math.floor(rand(lo, hi + 1));

let ballId = 1;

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
    this.#triggerBroadsides(ships);
    this.#updateQueue(dt, ships);
    this.#updateBalls(dt, ships);
    this.#rams(ships);
    this.#collisions(ships);
  }

  #triggerBroadsides(ships) {
    for (const ship of ships) {
      if (!ship.alive) continue;
      for (const side of SIDES) {
        if (ship.reload[side] > 0) continue;
        for (const target of ships) {
          if (target === ship || !target.alive) continue;
          const aim = arcTarget(ship.pose, side, target.pose);
          if (!aim) continue;
          this.#fire(ship, side, target, aim.off);
          break;
        }
      }
    }
  }

  #fire(ship, side, target, aimOffset) {
    ship.reload[side] = GUNS.reload;
    this.events.push({ type: 'broadside', ship, side });
    const slots = [];
    for (let i = 0; i < GUNS.perSide; i++) slots.push(i);
    slots.sort(() => Math.random() - 0.5);
    slots.forEach((slot, i) => {
      this.queue.push({ ship, side, target, slot, aimOffset, delay: i * GUNS.stagger + rand(0, 0.03) });
    });
  }

  #updateQueue(dt, ships) {
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i];
      q.delay -= dt;
      if (q.delay > 0) continue;
      this.queue.splice(i, 1);
      if (!q.ship.alive) continue; // a sinking ship's remaining guns fall silent
      this.#spawnBall(q);
    }
  }

  #spawnBall({ ship, side, target, slot, aimOffset }) {
    const f = ship.forward;
    const n = ship.sideNormal(side);
    const span = SHIP.length * 0.62;
    const along = -span / 2 + (span * slot) / Math.max(1, GUNS.perSide - 1);
    const ox = ship.x + f.x * along + n.x * (SHIP.beam / 2 + 0.8);
    const oy = ship.y + f.y * along + n.y * (SHIP.beam / 2 + 0.8);

    // Lead the target based on its current velocity.
    const tf = target.forward;
    let ax = target.x + tf.x * aimOffset;
    let ay = target.y + tf.y * aimOffset;
    let dist = Math.hypot(ax - ox, ay - oy);
    const v = target.velocity;
    for (let k = 0; k < 2; k++) {
      const t = dist / GUNS.ballSpeed;
      const px = target.x + tf.x * aimOffset + v.x * t;
      const py = target.y + tf.y * aimOffset + v.y * t;
      dist = Math.hypot(px - ox, py - oy);
      ax = px;
      ay = py;
    }

    // Lay the gun for the hull or, sometimes, high into the rigging.
    const high = Math.random() < GUNS.highAimChance;
    const rangeFrac = Math.min(1, dist / GUNS.range);
    let hAim = high ? rand(10, 24) : rand(1, 4.5);
    hAim += gauss() * 1.5 * rangeFrac;

    // Inaccuracy grows with range.
    const spread = GUNS.spreadBase + GUNS.spreadAtRange * rangeFrac;
    const ang = Math.atan2(ay - oy, ax - ox) + gauss() * spread;
    const d = Math.max(GUNS.minRange, dist * (1 + gauss() * GUNS.rangeError));
    const tAim = d / GUNS.ballSpeed;
    const h0 = GUNS.muzzleHeight;
    // Vertical speed so that the ball is at hAim when it reaches the aim point;
    // it then carries on until it strikes something or falls into the sea.
    const vh = (hAim - h0 + 0.5 * GUNS.gravity * tAim * tAim) / tAim;

    const ball = {
      id: ballId++,
      owner: ship,
      x: ox,
      y: oy,
      h: h0,
      vx: Math.cos(ang) * GUNS.ballSpeed,
      vy: Math.sin(ang) * GUNS.ballSpeed,
      vh,
      t: 0,
      throughSails: new Set(), // ships whose rigging this ball already tore through
    };
    this.balls.push(ball);
    this.events.push({ type: 'shot', ship, side, x: ox, y: oy, h: h0, dirX: n.x, dirY: n.y, slot });
  }

  #updateBalls(dt, ships) {
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      const p0 = { x: b.x, y: b.y, h: b.h };
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.h += b.vh * dt;
      b.vh -= GUNS.gravity * dt;
      b.t += dt;

      let consumed = false;
      for (const s of ships) {
        if (s === b.owner || s.sinkTime > 3) continue;

        if (insideHull(s, b.x, b.y, b.h)) {
          const face = entryFace(s, p0, b);
          let damage = 0;
          let sunk = false;
          if (s.alive) {
            damage = Math.round(randInt(GUNS.damageMin, GUNS.damageMax) * HIT_FACE[face]);
            sunk = s.damage(damage);
          }
          this.events.push({ type: 'hit', ship: s, by: b.owner, face, x: b.x, y: b.y, h: b.h, damage, vx: b.vx, vy: b.vy });
          if (sunk) this.events.push({ type: 'sunk', ship: s });
          consumed = true;
          break;
        }

        // Shot through the sails: canvas is torn, the ball carries on.
        if (!b.throughSails.has(s.id) && insideRigging(s, b.x, b.y, b.h)) {
          b.throughSails.add(s.id);
          const torn = s.alive ? s.damageSails(randInt(GUNS.sailDamageMin, GUNS.sailDamageMax)) : 0;
          this.events.push({ type: 'sailHit', ship: s, by: b.owner, x: b.x, y: b.y, h: b.h, damage: torn, vx: b.vx, vy: b.vy, dismasted: torn > 0 && s.dismasted });
        }
      }
      if (consumed) {
        this.balls.splice(i, 1);
        continue;
      }
      if (b.h <= 0 || b.t > 4) {
        this.balls.splice(i, 1);
        this.events.push({ type: 'splash', x: b.x, y: b.y });
      }
    }
  }

  /** A ship driving its prow into another ship's hull. */
  #rams(ships) {
    for (const a of ships) {
      if (!a.alive) continue;
      const f = a.forward;
      const tip = { x: a.x + f.x * RAM.prow, y: a.y + f.y * RAM.prow, h: 2 };
      const back = { x: tip.x - f.x * 5, y: tip.y - f.y * 5, h: 2 };
      for (const b of ships) {
        if (b === a || b.sinkTime > 2 || a.ramCooldown.has(b.id)) continue;
        if (!insideHull(b, tip.x, tip.y, 2)) continue;
        // Don't count a hull that is already overlapping from the side.
        if (insideHull(b, a.x, a.y, 2)) continue;

        const va = a.velocity;
        const vb = b.velocity;
        const closing = (va.x - vb.x) * f.x + (va.y - vb.y) * f.y;
        a.ramCooldown.set(b.id, RAM.cooldown);
        if (closing < RAM.minClosing) continue;

        const face = entryFace(b, back, tip);
        const damage = Math.round(closing * RAM.damagePerSpeed * RAM.face[face]);
        const selfDamage = Math.max(1, Math.round(damage * RAM.rammerShare));
        a.impact *= 1 - RAM.rammerSlow;
        b.impact *= RAM.victimSlow;
        a.collideCooldown = b.collideCooldown = COLLISION.cooldown;

        const sunkB = b.alive && b.damage(damage);
        const sunkA = a.damage(selfDamage);
        this.events.push({ type: 'ram', ship: b, by: a, face, damage, selfDamage, closing, x: tip.x, y: tip.y, h: 3 });
        if (sunkB) this.events.push({ type: 'sunk', ship: b });
        if (sunkA) this.events.push({ type: 'sunk', ship: a });
      }
    }
  }

  #collisions(ships) {
    const { radius, offset } = COLLISION;
    for (let i = 0; i < ships.length; i++) {
      for (let j = i + 1; j < ships.length; j++) {
        const a = ships[i];
        const b = ships[j];
        if (a.sinkTime > 2 || b.sinkTime > 2) continue;
        const ca = circles(a, offset);
        const cb = circles(b, offset);
        for (const p of ca) {
          for (const q of cb) {
            const dx = q.x - p.x;
            const dy = q.y - p.y;
            const d = Math.hypot(dx, dy);
            const overlap = radius * 2 - d;
            if (overlap <= 0) continue;
            const nx = d > 1e-6 ? dx / d : 1;
            const ny = d > 1e-6 ? dy / d : 0;
            a.x -= nx * overlap * 0.5;
            a.y -= ny * overlap * 0.5;
            b.x += nx * overlap * 0.5;
            b.y += ny * overlap * 0.5;
            if (a.collideCooldown <= 0 && b.collideCooldown <= 0) {
              a.collideCooldown = b.collideCooldown = COLLISION.cooldown;
              const x = (p.x + q.x) / 2;
              const y = (p.y + q.y) / 2;
              for (const s of [a, b]) {
                if (!s.alive) continue;
                const sunk = s.damage(COLLISION.damage);
                this.events.push({ type: 'hit', ship: s, by: s === a ? b : a, face: 'side', x, y, h: 3, damage: COLLISION.damage, scrape: true, vx: 0, vy: 0 });
                if (sunk) this.events.push({ type: 'sunk', ship: s });
              }
            }
          }
        }
      }
    }
  }
}

function circles(s, offset) {
  const f = s.forward;
  return [
    { x: s.x + f.x * offset, y: s.y + f.y * offset },
    { x: s.x, y: s.y },
    { x: s.x - f.x * offset, y: s.y - f.y * offset },
  ];
}
