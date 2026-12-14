// Steambirds-style movement: each turn a ship follows a single circular arc
// with constant speed and constant turn rate. The player chooses the arc by
// dragging the end point; slower (shorter) moves allow a sharper turn.

import { SHIP, TURN_TIME } from './config.js';
import { clamp01, lerp } from './util.js';

/** Max heading change achievable over a whole turn at the given speed. */
export function maxTurnFor(speed, stats = SHIP) {
  const t = clamp01((speed - stats.minSpeed) / (stats.maxSpeed - stats.minSpeed));
  return lerp(stats.turnAtMinSpeed, stats.turnAtMaxSpeed, t);
}

/**
 * Offset in the ship's local frame after `t` seconds of following `cmd`.
 * Local x points forward, local y points to starboard.
 */
export function arcLocal(speed, turn, t = TURN_TIME) {
  const dist = speed * t;
  const th = turn * (t / TURN_TIME);
  if (Math.abs(th) < 1e-6) return { x: dist, y: 0, h: 0 };
  const r = dist / th;
  return { x: r * Math.sin(th), y: r * (1 - Math.cos(th)), h: th };
}

/** World pose after `t` seconds of following `cmd` from `start` ({x,y,heading}). */
export function poseAt(start, cmd, t = TURN_TIME) {
  const l = arcLocal(cmd.speed, cmd.turn, t);
  const c = Math.cos(start.heading);
  const s = Math.sin(start.heading);
  return {
    x: start.x + l.x * c - l.y * s,
    y: start.y + l.x * s + l.y * c,
    heading: start.heading + l.h,
  };
}

/** Build a command from normalised controls: u in [0,1] speed, v in [-1,1] turn. */
export function commandFromUV(u, v, stats = SHIP) {
  const speed = lerp(stats.minSpeed, stats.maxSpeed, clamp01(u));
  return { speed, turn: Math.max(-1, Math.min(1, v)) * maxTurnFor(speed, stats), u, v };
}

/**
 * Find the reachable command whose end point is closest to a world target.
 * Coarse grid search followed by a few refinement passes; cheap enough to run
 * on every pointer move.
 */
export function commandToward(start, tx, ty, stats = SHIP) {
  const c = Math.cos(start.heading);
  const s = Math.sin(start.heading);
  const dx = tx - start.x;
  const dy = ty - start.y;
  const lx = dx * c + dy * s;
  const ly = -dx * s + dy * c;

  const err = (u, v) => {
    const cmd = commandFromUV(u, v, stats);
    const p = arcLocal(cmd.speed, cmd.turn);
    return (p.x - lx) ** 2 + (p.y - ly) ** 2;
  };

  let bu = 0.5;
  let bv = 0;
  let best = Infinity;
  const NU = 16;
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
  return commandFromUV(bu, bv, stats);
}
