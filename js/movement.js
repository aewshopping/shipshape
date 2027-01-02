// Steambirds-style movement with momentum. Each turn a ship turns at a
// constant rate while its speed changes linearly from its current speed (v0)
// to the planned speed (v1). How far v1 may differ from v0 is limited, so
// speed has to be built up and shed over several turns. Slower moves allow
// sharper turns, down to normal sailing speed (minSpeed); below that she
// loses steerage, and a ship can come to a complete stop, where she can't
// turn at all. Damaged sails lower the top speed and, even more, how
// sharply she can turn.

import { SHIP, TURN_TIME, SIM_STEP, FLEET, OARS, WIND, RIGS } from './config.js';
import { clamp, clamp01, lerp, wrapAngle } from './util.js';

/**
 * Highest speed the ship's remaining sails can drive it at. A ship with oars adds what her rowers give
 * (`rowFrac` of the pull she was built for) to what her canvas does (`hands`, how much of it she has men to set),
 * as the power of each adds, not their speeds.
 */
export function speedCap(sailFrac, stats = SHIP, rowFrac = 1, hands = 1) {
  if (stats.oarSpeed) {
    const sail = sailFrac > 0 ? stats.sailSpeed * Math.pow(sailFrac, stats.sailSpeedExponent) * hands : 0;
    const oar = stats.oarSpeed * Math.cbrt(clamp01(rowFrac));
    return Math.cbrt(sail ** 3 + oar ** 3);
  }
  if (sailFrac <= 0) return 0;
  return stats.maxSpeed * Math.pow(sailFrac, stats.sailSpeedExponent);
}

/**
 * The share of her sail speed she keeps heading `heading` with the wind blowing from `from` (radians; null, no
 * wind): all of it outside her rig's `close` of the wind, less as she points higher, down to `1 − WIND.cap × foul`
 * dead into it.
 */
export function windKept(stats, from, heading) {
  const rig = stats.rig ?? RIGS.square; // `SHIP`'s own figures are a frigate's
  if (from == null || !rig.close) return 1;
  const off = Math.abs(wrapAngle(heading - from));
  if (off >= rig.close) return 1;
  return 1 - WIND.cap * rig.foul * (rig.close - off) / rig.close;
}

/**
 * Can she turn on the spot? A ship under oars with enough of her rowers at them can: they back water on one
 * side and pull on the other (`OARS.pivot`). No ship under sail alone can.
 */
export function pivots(ship) {
  const st = ship.stats || SHIP;
  return !!st.oarSpeed && (ship.rowFrac ?? 0) >= OARS.pivot;
}

/**
 * How much of her normal turning a ship can manage with the canvas she has
 * left (ship.steerFrac, 0-1). Falls away much faster than her speed does.
 */
export function steerFactor(ship) {
  const st = ship.stats || SHIP;
  // Oars steer her as well as canvas does.
  const f = Math.max(ship.steerFrac ?? 1, ship.rowFrac ?? 0);
  return st.steerMin + (1 - st.steerMin) * Math.pow(Math.max(0, f), st.steerExponent);
}

/**
 * Max heading change achievable over a whole turn at the given average speed. A ship that `pivot`s (her oars
 * manned) turns as sharply below normal sailing speed as at it, even lying still.
 */
export function maxTurnFor(speed, stats = SHIP, pivot = false) {
  if (speed < stats.minSpeed) {
    if (pivot) return stats.turnAtMinSpeed;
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
  // Crowding on sail to take her station in a fleet: more way, and gained faster.
  const press = ship.pressing ? FLEET.press : 1;
  const cap = (ship.topSpeed ?? speedCap(sf, st, ship.rowFrac ?? 1)) * press;
  // What drives her gathers way: her canvas, or her oars if they pull harder.
  const drive = st.oarSpeed ? Math.max(st.sailSpeed ? sf : 0, ship.rowFrac ?? 1) : sf;
  const accel = st.accel * Math.max(0.35, drive) * press;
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
 * The same, for a turn that ends heading `heading` with the wind she has (`ship.wind`): she can't make the way
 * there that she would on another heading, so the most she may end at is held to what she can make on it (carrying
 * her way through the eye of the wind as she goes about). Her sails aback take way off her too: the least comes down
 * by as much, so she has the same choice of speeds into the wind as off it, down to a stop.
 */
export function windowOn(ship, heading, w = speedWindow(ship)) {
  if (ship.wind == null || !ship.topSpeedAt) return w;
  const hi = Math.min(w.hi, Math.max(w.lo, ship.topSpeedAt(heading) * (ship.pressing ? FLEET.press : 1)));
  return hi < w.hi ? { ...w, lo: Math.max(0, w.lo - (w.hi - hi)), hi } : w;
}

/**
 * Build a command from normalised controls: u in [0,1] picks the end speed
 * within the ship's window, v in [-1,1] picks the turn.
 */
export function commandFromUV(u, v, ship) {
  if (ship.fort) return { v0: 0, v1: 0, turn: 0, u: 0, v: 0 }; // a battery stands where it was built
  const st = ship.stats || SHIP;
  const w = speedWindow(ship);
  if (ship.orders?.anchor) return { v0: w.v0, v1: 0, turn: 0, u: 0, v: 0 }; // ordered to anchor, she comes straight to a stop, and there she stays
  u = clamp01(u);
  v = ship.steers === false ? 0 : Math.max(-1, Math.min(1, v)); // her wheel smashed, she only runs straight on
  let v1 = lerp(w.lo, w.hi, u);
  const pivot = pivots(ship);
  const most = (v1) => maxTurnFor((w.v0 + v1) / 2, st, pivot) * steerFactor(ship);
  let turn = v * most(v1);
  const into = windowOn(ship, ship.heading + turn, w);
  if (into.hi < w.hi) {
    // Into the wind she's slower (`windowOn`), and her turning follows from the slower speed.
    v1 = lerp(into.lo, into.hi, u);
    turn = v * most(v1);
  }
  return pivot ? { v0: w.v0, v1, turn, u, v, pivot } : { v0: w.v0, v1, turn, u, v };
}

/** u value that keeps the current speed (or as close as allowed). */
export function holdSpeedU(ship) {
  const w = windowOn(ship, ship.heading);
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
  // A course worked out beforehand (a ship in a fleet's line, or lining up): read off it.
  if (cmd.path) return { ...pathPose(cmd.path, t), plan: start.plan };
  if (start.stand) return { x: start.x, y: start.y, heading: start.heading, speed: 0, plan: start.plan, stand: start.stand }; // a battery on raised ground, which goes nowhere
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
    plan: start.plan, // her form, so a guess at where she'll be knows how long she is
  };
}

/**
 * Find the available command whose end point is closest to a world target.
 * Coarse grid search followed by a few refinement passes.
 */
export function commandToward(ship, tx, ty) {
  const start = ship.pose;
  // A ship that turns on her oars can be plotted round where she lies, where every turn ends at one point:
  // she also tries to end facing the point, the harder the further it is from her (up to half her length).
  // Where nothing else chooses, she turns no more than she must.
  const pivot = pivots(ship);
  const half = (ship.stats ?? SHIP).length / 2;
  const lean = pivot ? Math.min(1, Math.hypot(tx - start.x, ty - start.y) / half) * half * half : 0;
  const face = Math.atan2(ty - start.y, tx - start.x);
  const err = (u, v) => {
    const p = poseAt(start, commandFromUV(u, v, ship));
    const miss = (p.x - tx) ** 2 + (p.y - ty) ** 2;
    return pivot ? miss + lean * wrapAngle(p.heading - face) ** 2 + 0.01 * v * v : miss;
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

// ------------------------------------------------------------ fleets in line
//
// A ship keeping station in a line doesn't sail one steady arc a turn: she
// follows the track the ship ahead sailed, putting her helm over where the
// flagship did. Her helmsman steers for a point a little ahead of her on that
// track (pure pursuit), never harder than her turning allows (FLEET.slack).
// A track is { pts: [{ x, y, s }], where s is the distance along it.

/** The point `s` along a track, and the heading of the track there (straight on beyond either end). */
export function trackPose(track, s) {
  const p = track.pts;
  const n = p.length;
  if (n === 1) return { x: p[0].x, y: p[0].y, heading: track.heading ?? 0 };
  let lo = 0;
  let hi = n - 1;
  if (s <= p[0].s) hi = 1;
  else if (s >= p[n - 1].s) lo = n - 2;
  else {
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (p[mid].s <= s) lo = mid;
      else hi = mid;
    }
  }
  const a = p[lo];
  const b = p[hi];
  const len = b.s - a.s || 1e-9;
  const k = (s - a.s) / len;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, heading: Math.atan2(b.y - a.y, b.x - a.x) };
}

/**
 * How hard a follower turns (radians a second) to keep to `track`, sailing at
 * `speed` with her bow at `pose`, `along` units sailed along it this turn:
 * she steers for the point a little further on, as hard as her canvas (`steer`)
 * and her speed let her.
 */
export function followTurn(pose, speed, track, along, steer = 1, stats = SHIP) {
  if (speed <= 1e-6) return 0;
  const look = Math.max(FLEET.look, speed * FLEET.lookTime);
  const p = trackPose(track, along + look);
  const dx = p.x - pose.x;
  const dy = p.y - pose.y;
  const d = Math.hypot(dx, dy) || 1e-6;
  const err = wrapAngle(Math.atan2(dy, dx) - pose.heading);
  const max = (maxTurnFor(speed, stats) / TURN_TIME) * steer * FLEET.slack;
  return clamp((speed * 2 * Math.sin(err)) / d, -max, max);
}

/** Poses sampled this often (seconds) along a course worked out beforehand. */
const PATH_STEP = SIM_STEP * 3;

/** The pose `t` seconds into a course worked out beforehand ({ dt, poses }). */
export function pathPose(path, t) {
  const ps = path.poses;
  const f = clamp(t / path.dt, 0, ps.length - 1);
  const i = Math.min(ps.length - 2, Math.floor(f));
  const k = f - i;
  const a = ps[i];
  const b = ps[i + 1] ?? a;
  return {
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
    heading: a.heading + wrapAngle(b.heading - a.heading) * k,
    speed: a.speed + (b.speed - a.speed) * k,
  };
}

/**
 * Where a follower will sail this turn under `cmd` (her speeds, and the
 * `track` she keeps to), worked out just as `Ship.step` sails her, with
 * nothing in her way: for her ghost, her plotted course and anyone guessing.
 */
export function followPath(start, cmd, steer = 1, stats = SHIP) {
  let { x, y, heading } = start;
  let along = 0;
  const poses = [{ x, y, heading, speed: cmd.v0 }];
  const dt = SIM_STEP;
  const steps = Math.round(TURN_TIME / dt);
  const every = Math.round(PATH_STEP / dt);
  for (let i = 1; i <= steps; i++) {
    const v = speedAt(cmd, (i + 0.5) * dt);
    const rate = followTurn({ x, y, heading }, v, cmd.track, along, steer, stats);
    const h = heading + rate * dt * 0.5;
    x += Math.cos(h) * v * dt;
    y += Math.sin(h) * v * dt;
    heading += rate * dt;
    along += v * dt;
    if (i % every === 0) poses.push({ x, y, heading, speed: v });
  }
  return { dt: PATH_STEP, poses };
}

/** A course sampled from timed poses: `at(t)` gives the pose `t` seconds in. */
export function samplePath(at) {
  const poses = [];
  const n = Math.round(TURN_TIME / PATH_STEP);
  for (let i = 0; i <= n; i++) poses.push(at(i * PATH_STEP));
  return { dt: PATH_STEP, poses };
}
