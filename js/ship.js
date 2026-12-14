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
    this.push = { x: 0, y: 0 }; // sideways shove from a collision, decays
    // Guns: seconds until each side is loaded, what each side holds, and
    // which shot the crew loads next.
    this.reload = { port: 0, starboard: 0 };
    this.loaded = { port: 'round', starboard: 'round' };
    this.ammo = { port: 'round', starboard: 'round' }; // shot chosen for each battery
    // Standing orders for the coming turn: "fire as she bears" on each side.
    this.orders = { port: false, starboard: false };
    this.activeOrders = { port: false, starboard: false };
    this.contacts = new Map(); // ship id -> seconds of contact memory left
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
  /**
   * Seconds into the coming turn at which `side` can fire the currently
   * selected shot (Infinity if not this turn).
   */
  readyAt(side) {
    let t;
    if (this.loaded[side] === this.ammo[side]) t = 0;
    else if (this.loaded[side]) t = GUNS.switchTime; // must draw the other shot first
    else t = this.reload[side];
    return t <= TURN_TIME ? t : Infinity;
  }

  /** Seconds until `side` is loaded with the selected shot (for display). */
  readyIn(side) {
    if (this.loaded[side] === this.ammo[side]) return 0;
    if (this.loaded[side]) return GUNS.switchTime;
    return this.reload[side];
  }

  beginTurn() {
    this.turnTime = 0;
    this.impact = 1;
    this.activeOrders = { port: false, starboard: false };
    if (!this.alive) return;
    for (const side of SIDES) {
      // Changing shot means drawing the old charge and reloading.
      if (this.loaded[side] && this.loaded[side] !== this.ammo[side]) {
        this.loaded[side] = null;
        this.reload[side] = GUNS.switchTime;
      }
      this.activeOrders[side] = !!this.orders[side] && Number.isFinite(this.readyAt(side));
    }
    this.orders = { port: false, starboard: false };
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
    this.x += this.push.x * dt;
    this.y += this.push.y * dt;
    const k = Math.exp(-1.6 * dt);
    this.push.x *= k;
    this.push.y *= k;
    for (const [id, t] of this.contacts) {
      if (t <= dt) this.contacts.delete(id);
      else this.contacts.set(id, t - dt);
    }
    for (const side of SIDES) {
      if (this.reload[side] > 0) {
        this.reload[side] = Math.max(0, this.reload[side] - dt);
        if (this.reload[side] === 0 && !this.loaded[side] && this.alive) this.loaded[side] = this.ammo[side];
      }
    }
  }

  /** Mark a side as fired: it is empty and starts reloading. */
  fired(side) {
    this.loaded[side] = null;
    this.reload[side] = GUNS.reload;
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

  /** 1 when loaded, otherwise progress through the reload. */
  reloadFraction(side) {
    if (this.loaded[side]) return 1;
    return Math.max(0, 1 - this.reload[side] / GUNS.reload);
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
export function inArc(pose, side, tx, ty, range = GUNS.range) {
  const dx = tx - pose.x;
  const dy = ty - pose.y;
  const d = Math.hypot(dx, dy);
  if (d < GUNS.minRange || d > range) return -1;
  const s = Math.sin(pose.heading);
  const c = Math.cos(pose.heading);
  const nx = side === 'starboard' ? -s : s;
  const ny = side === 'starboard' ? c : -c;
  const cos = (dx * nx + dy * ny) / d;
  return cos >= Math.cos(GUNS.arcHalf) ? d : -1;
}

/** First hull point of `target` that lies in the arc, or null. */
export function arcTarget(pose, side, targetPose, range = GUNS.range) {
  for (const p of hullPoints(targetPose)) {
    const d = inArc(pose, side, p.x, p.y, range);
    if (d >= 0) return { ...p, dist: d };
  }
  return null;
}
