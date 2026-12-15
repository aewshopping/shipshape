// Steambirds-style movement with momentum. Each turn a ship turns at a
// constant rate while its speed changes linearly from its current speed (v0)
// to the planned speed (v1). How far v1 may differ from v0 is limited, so
// speed has to be built up and shed over several turns. Slower moves allow
// sharper turns, down to normal sailing speed (minSpeed); below that she
// loses steerage, and a ship can come to a complete stop, where she can't
// turn at all. Damaged sails lower the top speed and, even more, how
// sharply she can turn.

import { SHIP, TURN_TIME } from './config.js';
import { clamp01, lerp } from './util.js';

/** Highest speed the ship's remaining sails can drive it at. */
export function speedCap(sailFrac, stats = SHIP) {
  if (sailFrac <= 0) return 0;
  return stats.maxSpeed * Math.pow(sailFrac, stats.sailSpeedExponent);
}

/**
 * How much of her normal turning a ship can manage with the canvas she has
 * left (ship.steerFrac, 0-1). Falls away much faster than her speed does.
 */
export function steerFactor(ship) {
  const st = ship.stats || SHIP;
  const f = ship.steerFrac ?? 1;
  return st.steerMin + (1 - st.steerMin) * Math.pow(Math.max(0, f), st.steerExponent);
}

/** Max heading change achievable over a whole turn at the given average speed. */
export function maxTurnFor(speed, stats = SHIP) {
  if (speed < stats.minSpeed) {
    // Below normal sailing speed there is less and less water flowing over
    // the rudder: a ship that's stopped can't turn at all, and one getting
    // under way again turns only a little until she has steerage way.
    const f = Math.max(0, speed) / stats.minSpeed;
    return stats.turnAtMinSpeed * f * f;
  }
  const t = clamp01((speed - stats.minSpeed) / (stats.maxSpeed - stats.minSpeed));
  return lerp(stats.turnAtMinSpeed, stats.turnAtMaxSpeed, t);
}

/**
 * Range of end-of-turn speeds available to a ship.
 * `ship` needs { speed, sailFrac, stats } and optionally topSpeed (sails and flooding).
 */
export function speedWindow(ship) {
  const st = ship.stats || SHIP;
  const v0 = ship.speed;
  const sf = ship.sailFrac ?? 1;
  const cap = ship.topSpeed ?? speedCap(sf, st);
  const accel = st.accel * Math.max(0.35, sf);
  let hi = Math.min(cap, v0 + accel);
  // She can shorten sail all the way to a stop and lie there as a gun platform.
  let lo = Math.max(0, v0 - st.decel);
  if (lo > hi) {
    // Either going too fast for the sails (shed speed as fast as possible)
    // or too slow to reach sailing speed this turn (gain as fast as possible).
    if (v0 - st.decel > cap) lo = hi = v0 - st.decel;
    else lo = hi = Math.min(cap, v0 + accel);
  }
  return { v0, lo: Math.max(0, lo), hi: Math.max(0, hi), cap };
}

/**
 * Build a command from normalised controls: u in [0,1] picks the end speed
 * within the ship's window, v in [-1,1] picks the turn.
 */
export function commandFromUV(u, v, ship) {
  const st = ship.stats || SHIP;
  const w = speedWindow(ship);
  u = clamp01(u);
  v = Math.max(-1, Math.min(1, v));
  const v1 = lerp(w.lo, w.hi, u);
  const turn = v * maxTurnFor((w.v0 + v1) / 2, st) * steerFactor(ship);
  return { v0: w.v0, v1, turn, u, v };
}

/** u value that keeps the current speed (or as close as allowed). */
export function holdSpeedU(ship) {
  const w = speedWindow(ship);
  return w.hi > w.lo ? clamp01((w.v0 - w.lo) / (w.hi - w.lo)) : 0.5;
}

/** Speed at time t into the turn. */
export function speedAt(cmd, t) {
  return lerp(cmd.v0, cmd.v1, clamp01(t / TURN_TIME));
}

const SIMPSON_N = 16;

/**
 * World pose after `t` seconds of following `cmd` from `start` ({x,y,heading}).
 * Integrates the linearly changing speed along the turning heading (Simpson's rule).
 */
export function poseAt(start, cmd, t = TURN_TIME) {
  const w = cmd.turn / TURN_TIME;
  const b = (cmd.v1 - cmd.v0) / TURN_TIME;
  const h = t / SIMPSON_N;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i <= SIMPSON_N; i++) {
    const tau = i * h;
    const sp = cmd.v0 + b * tau;
    const ang = start.heading + w * tau;
    const k = i === 0 || i === SIMPSON_N ? 1 : i % 2 ? 4 : 2;
    sx += k * sp * Math.cos(ang);
    sy += k * sp * Math.sin(ang);
  }
  return {
    x: start.x + (sx * h) / 3,
    y: start.y + (sy * h) / 3,
    heading: start.heading + w * t,
    speed: cmd.v0 + b * t,
  };
}

/**
 * Find the available command whose end point is closest to a world target.
 * Coarse grid search followed by a few refinement passes.
 */
export function commandToward(ship, tx, ty) {
  const start = ship.pose;
  const err = (u, v) => {
    const p = poseAt(start, commandFromUV(u, v, ship));
    return (p.x - tx) ** 2 + (p.y - ty) ** 2;
  };

  let bu = 0.5;
  let bv = 0;
  let best = Infinity;
  const NU = 8;
  const NV = 32;
  for (let i = 0; i <= NU; i++) {
    for (let j = 0; j <= NV; j++) {
      const u = i / NU;
      const v = (j / NV) * 2 - 1;
      const e = err(u, v);
      if (e < best) { best = e; bu = u; bv = v; }
    }
  }
  let su = 1 / NU;
  let sv = 2 / NV;
  for (let k = 0; k < 6; k++) {
    su *= 0.5;
    sv *= 0.5;
    let nu = bu;
    let nv = bv;
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        const u = clamp01(bu + a * su);
        const v = Math.max(-1, Math.min(1, bv + b * sv));
        const e = err(u, v);
        if (e < best) { best = e; nu = u; nv = v; }
      }
    }
    bu = nu;
    bv = nv;
  }
  return commandFromUV(bu, bv, ship);
}
