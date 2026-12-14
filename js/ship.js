// Game-logic state of a single ship. Rendering lives in shipView.js.

import { SHIP, GUNS, TURN_TIME, SIDES } from './config.js';
import { commandFromUV, holdSpeedU, speedAt, speedCap } from './movement.js';

let nextId = 1;

export class Ship {
  constructor({ name, team, x, y, heading, stats = SHIP }) {
    this.id = nextId++;
    this.name = name;
    this.team = team; // 'player' | 'enemy'
    this.stats = stats;
    this.x = x;
    this.y = y;
    this.heading = heading;
    this.maxHealth = stats.maxHealth;
    this.health = stats.maxHealth;
    this.alive = true;     // false once health reaches zero
    this.sinking = false;
    this.sinkTime = 0;     // seconds of simulation since sinking began
    this.maxSails = stats.maxSails;
    this.sails = stats.maxSails;
    this.speed = stats.startSpeed; // actual current speed
    this.turnRate = 0;
    this.command = commandFromUV(holdSpeedU(this), 0, this);
    this.active = null;   // command being executed this turn
    this.turnTime = 0;
    this.impact = 1;      // speed multiplier after a collision this turn
    this.ramCooldown = new Map();
    this.reload = { port: 0, starboard: 0 };
    this.collideCooldown = 0;
    this.lastFired = { port: -99, starboard: -99 };
  }

  get pose() {
    return { x: this.x, y: this.y, heading: this.heading };
  }

  get forward() {
    return { x: Math.cos(this.heading), y: Math.sin(this.heading) };
  }

  /** Unit vector pointing out of the given side. Starboard is to the right of the bow. */
  sideNormal(side) {
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    return side === 'starboard' ? { x: -s, y: c } : { x: s, y: -c };
  }

  get sailFrac() {
    return this.sails / this.maxSails;
  }

  get dismasted() {
    return this.sails <= 0;
  }

  get velocity() {
    const f = this.forward;
    return { x: f.x * this.speed, y: f.y * this.speed };
  }

  /** Lock in the planned command for the turn that is about to play out. */
  beginTurn() {
    this.turnTime = 0;
    this.impact = 1;
    if (!this.alive) return;
    // The plan always starts from the speed the ship actually has now.
    this.active = { ...this.command, v0: this.speed };
  }

  step(dt) {
    this.turnTime += dt;
    if (this.sinking) {
      this.sinkTime += dt;
      const k = Math.exp(-1.2 * dt);
      this.speed *= k;
      this.turnRate *= k;
    } else if (this.active) {
      const cmd = this.active;
      const planned = speedAt(cmd, this.turnTime + dt * 0.5);
      let v = planned * this.impact;
      const cap = speedCap(this.sailFrac, this.stats);
      if (v > cap) {
        // Sails shot away mid-turn: lose way as fast as the ship can.
        v = Math.max(cap, this.speed - (this.stats.decel / TURN_TIME) * dt);
      }
      this.speed = v;
      // Keep to the planned track: turn in proportion to the distance sailed.
      this.turnRate = planned > 1e-6 ? (cmd.turn / TURN_TIME) * (v / planned) : 0;
    }
    const mid = this.heading + this.turnRate * dt * 0.5;
    this.x += Math.cos(mid) * this.speed * dt;
    this.y += Math.sin(mid) * this.speed * dt;
    this.heading += this.turnRate * dt;
    for (const side of SIDES) this.reload[side] = Math.max(0, this.reload[side] - dt);
    this.collideCooldown = Math.max(0, this.collideCooldown - dt);
    for (const [id, t] of this.ramCooldown) {
      if (t - dt <= 0) this.ramCooldown.delete(id);
      else this.ramCooldown.set(id, t - dt);
    }
  }

  damageSails(amount) {
    if (this.sails <= 0) return 0;
    const before = this.sails;
    this.sails = Math.max(0, this.sails - amount);
    return before - this.sails;
  }

  damage(amount) {
    if (!this.alive) return false;
    this.health = Math.max(0, this.health - amount);
    if (this.health <= 0) {
      this.alive = false;
      this.sinking = true;
      this.sinkTime = 0;
      return true; // sunk
    }
    return false;
  }

  reloadFraction(side) {
    return 1 - this.reload[side] / GUNS.reload;
  }
}

/** World-space points along a hull used for arc checks and aiming (bow, centre, stern). */
export function hullPoints(pose, length = SHIP.length) {
  const c = Math.cos(pose.heading);
  const s = Math.sin(pose.heading);
  const o = length * 0.33;
  return [
    { x: pose.x, y: pose.y, off: 0 },
    { x: pose.x + c * o, y: pose.y + s * o, off: o },
    { x: pose.x - c * o, y: pose.y - s * o, off: -o },
  ];
}

/**
 * Is the point (tx,ty) inside the broadside arc on `side` of a ship at `pose`?
 * Returns the distance if so, otherwise -1.
 */
export function inArc(pose, side, tx, ty) {
  const dx = tx - pose.x;
  const dy = ty - pose.y;
  const d = Math.hypot(dx, dy);
  if (d < GUNS.minRange || d > GUNS.range) return -1;
  const s = Math.sin(pose.heading);
  const c = Math.cos(pose.heading);
  const nx = side === 'starboard' ? -s : s;
  const ny = side === 'starboard' ? c : -c;
  const cos = (dx * nx + dy * ny) / d;
  return cos >= Math.cos(GUNS.arcHalf) ? d : -1;
}

/** First hull point of `target` that lies in the arc, or null. */
export function arcTarget(pose, side, targetPose) {
  for (const p of hullPoints(targetPose)) {
    const d = inArc(pose, side, p.x, p.y);
    if (d >= 0) return { ...p, dist: d };
  }
  return null;
}
