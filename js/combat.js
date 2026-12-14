// Broadside cannon fire, cannonball flight, hits and ship collisions.
// Produces a list of events that the view and audio layers turn into effects.

import { GUNS, SHIP, COLLISION, SIDES } from './config.js';
import { arcTarget } from './ship.js';
import { gauss, rand } from './util.js';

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

    // Inaccuracy grows with range.
    const rangeFrac = Math.min(1, dist / GUNS.range);
    const spread = GUNS.spreadBase + GUNS.spreadAtRange * rangeFrac;
    const ang = Math.atan2(ay - oy, ax - ox) + gauss() * spread;
    const d = Math.max(GUNS.minRange, dist * (1 + gauss() * GUNS.rangeError) + 6);
    const tFlight = d / GUNS.ballSpeed;
    const h0 = GUNS.muzzleHeight;
    const vh = (0.5 * GUNS.gravity * tFlight * tFlight - h0) / tFlight;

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
      tFlight,
    };
    this.balls.push(ball);
    this.events.push({ type: 'shot', ship, side, x: ox, y: oy, h: h0, dirX: n.x, dirY: n.y, slot });
  }

  #updateBalls(dt, ships) {
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.h += b.vh * dt;
      b.vh -= GUNS.gravity * dt;
      b.t += dt;

      let hit = null;
      for (const s of ships) {
        if (s === b.owner || s.sinkTime > 3) continue;
        if (hitsHull(s, b.x, b.y, b.h)) { hit = s; break; }
      }
      if (hit) {
        this.balls.splice(i, 1);
        if (hit.alive) {
          const dmg = Math.round(rand(GUNS.damageMin, GUNS.damageMax + 0.99) - 0.49);
          const sunk = hit.damage(dmg);
          this.events.push({ type: 'hit', ship: hit, by: b.owner, x: b.x, y: b.y, h: b.h, damage: dmg, vx: b.vx, vy: b.vy });
          if (sunk) this.events.push({ type: 'sunk', ship: hit });
        } else {
          this.events.push({ type: 'hit', ship: hit, by: b.owner, x: b.x, y: b.y, h: b.h, damage: 0, vx: b.vx, vy: b.vy });
        }
        continue;
      }
      if (b.t >= b.tFlight || b.h <= 0) {
        this.balls.splice(i, 1);
        this.events.push({ type: 'splash', x: b.x, y: b.y });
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
                this.events.push({ type: 'hit', ship: s, by: s === a ? b : a, x, y, h: 3, damage: COLLISION.damage, ram: true, vx: 0, vy: 0 });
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
    { x: s.x - f.x * offset, y: s.y - f.y * offset },
  ];
}

/** Rough hull shape test: a rectangle with a tapered bow. */
export function hitsHull(ship, x, y, h) {
  if (h > 10) return false;
  const c = Math.cos(ship.heading);
  const s = Math.sin(ship.heading);
  const dx = x - ship.x;
  const dy = y - ship.y;
  const lx = dx * c + dy * s;
  const ly = -dx * s + dy * c;
  const half = SHIP.length / 2;
  if (lx < -half || lx > half) return false;
  let w = SHIP.beam / 2 + 0.5;
  if (lx > half * 0.45) w *= 1 - (lx - half * 0.45) / (half * 0.55) * 0.85;
  return Math.abs(ly) <= w;
}
