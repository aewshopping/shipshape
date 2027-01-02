// Fleets in line ahead, and where each side deploys before the battle. Rules
// only: no DOM, no canvas, so it runs in Node too.
//
// A fleet (a `Line`) is a flagship and the ships that follow her, one astern
// of another. The flagship's captain plots her course as any other; each ship
// astern of her sails the very track the flagship sailed (her wake, `trail`),
// putting her helm over where the flagship put hers, a quarter of her own length of
// water between her bow and the stern of the ship ahead. A ship that isn't in
// her station yet (the fleet just formed, or she was pushed out of it) sails
// for it: for where her station will be at the end of the turn. Once her
// course passes close enough, she comes up to it, stops there and swings to
// the line's heading; from the next turn she follows on.

import { FLEET, DEPLOY, HULLS, MAP, SHIP, TURN_TIME, arcOf, edgeGap, facingOf } from './config.js';
import { reachOf } from './bluffs.js';
import { MAPS } from './atlas.js';
import { commandFromUV, commandToward, followPath, holdSpeedU, maxTurnFor, pivots, poseAt, samplePath, speedAt, speedWindow, steerFactor, trackPose, windowOn } from './movement.js';
import { hullGap, hullsApart } from './hitbox.js';
import { portLand, sounding } from './chart.js';
import { PORTS, bearingOf, garrisonOf, placed } from './ports.js';
import { clamp, clamp01, lerp, streamOf, wrapAngle } from './util.js';

/**
 * How far astern of the ship ahead, centre to centre along the line, `ship`
 * keeps her station: the stern of the one ahead, a quarter of `ship`'s own length of
 * open water (or FLEET.gapLeast, if that's more), then `ship`'s bow.
 */
export function stationGap(ship) {
  const { length, lines } = ship.plan;
  return -lines.stern + Math.max(FLEET.gapLeast, FLEET.gap * length) + lines.stem;
}

/** Add a point to the end of a line on the sea, with its distance along it. */
function addPoint(pts, x, y) {
  const last = pts[pts.length - 1];
  pts.push({ x, y, s: last ? last.s + Math.hypot(x - last.x, y - last.y) : 0 });
}

/**
 * The nearest point to (x, y) of the line `pts`, looked for only between
 * `s0` and `s1` along it (a line that crosses itself has many near points):
 * { s, d (how far off it), heading (of the line there) }, or null.
 */
function project(pts, x, y, s0 = -Infinity, s1 = Infinity) {
  let best = null;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (b.s < s0 || a.s > s1) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-12) continue;
    const t = clamp01(((x - a.x) * dx + (y - a.y) * dy) / len2);
    const d = Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
    if (!best || d < best.d) best = { s: a.s + (b.s - a.s) * t, d, heading: Math.atan2(dy, dx) };
  }
  return best;
}

/** Every order of the items of `list` (few: a fleet's followers). */
function orders(list) {
  if (list.length <= 1) return [list.slice()];
  const out = [];
  list.forEach((x, i) => {
    for (const rest of orders([...list.slice(0, i), ...list.slice(i + 1)])) out.push([x, ...rest]);
  });
  return out;
}

/** The turn (net heading change) along a course worked out beforehand. */
function netTurn(path) {
  let turn = 0;
  for (let i = 1; i < path.poses.length; i++) turn += wrapAngle(path.poses[i].heading - path.poses[i - 1].heading);
  return turn;
}

/**
 * Fill in the `u`, `v` and `turn` of a command worked out from a track (a
 * follower's, or one lining up), so anyone reading it as an ordinary order
 * (the computer guessing at her next move, say) sees about what she means to do.
 */
function likeAnOrder(ship, cmd) {
  const w = speedWindow(ship);
  const turn = netTurn(cmd.path);
  const most = maxTurnFor((cmd.v0 + cmd.v1) / 2, ship.stats ?? SHIP, pivots(ship)) * steerFactor(ship);
  cmd.turn = turn;
  cmd.u = w.hi > w.lo ? clamp01((cmd.v1 - w.lo) / (w.hi - w.lo)) : 0.5;
  cmd.v = most > 1e-6 ? clamp(turn / most, -1, 1) : 0;
  return cmd;
}

export class Line {
  /** An empty fleet of `team`'s: a place for ships, which forms a line once it has a flagship and one more. */
  constructor(team) {
    this.team = team;
    this.flag = null;  // the flagship, who leads
    this.ships = [];   // the ships following her, in their order in the line
    this.trail = [];   // her wake: { x, y, s } where she has sailed, oldest first
  }

  /** Every ship in her, flagship first. */
  get members() {
    return this.flag ? [this.flag, ...this.ships] : [...this.ships];
  }

  /** A fleet only once it has a flagship and a ship to follow her. */
  get formed() {
    return !!this.flag && this.ships.length > 0;
  }

  has(ship) {
    return this.flag === ship || this.ships.includes(ship);
  }

  /** A copy of her as she stands (hidden away while the other captain plans, and put back). */
  clone() {
    const l = new Line(this.team);
    l.flag = this.flag;
    l.ships = [...this.ships];
    l.trail = this.trail.map((p) => ({ ...p }));
    return l;
  }

  /** How far astern of the flagship, centre to centre along the line, the station of each of `ships` (in that order) lies. */
  static depths(ships) {
    let d = 0;
    return ships.map((s) => (d += stationGap(s)));
  }

  /**
   * Make `flag` her flagship and `ships` the others, each taking the place in
   * the line nearest her. A new flagship starts a fresh wake, straight astern of her.
   */
  set(flag, ships) {
    const fresh = flag !== this.flag || !this.trail.length;
    this.flag = flag ?? null;
    this.ships = ships.filter((s) => s && s !== this.flag);
    if (!this.flag) {
      this.trail = [];
      return;
    }
    if (fresh) this.reset();
    this.assign();
  }

  /** A fresh wake for her flagship: straight astern of her, as if she'd sailed in on her present heading. */
  reset() {
    const f = this.flag;
    if (!f) return;
    const back = (Line.depths(this.ships).pop() ?? 0) + FLEET.tail;
    this.trail = [];
    addPoint(this.trail, f.x - Math.cos(f.heading) * back, f.y - Math.sin(f.heading) * back);
    addPoint(this.trail, f.x, f.y);
  }

  /** Her wake up to where the flagship lies now. */
  #wake() {
    const pts = this.trail.slice();
    const f = this.flag;
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(f.x - last.x, f.y - last.y) > 1e-6) addPoint(pts, f.x, f.y);
    return pts;
  }

  /** Mark the flagship's wake as she sails (each step of the turn), forgetting what lies far astern of the last station. */
  record() {
    const f = this.flag;
    if (!f || !this.trail.length) return;
    const last = this.trail[this.trail.length - 1];
    if (Math.hypot(f.x - last.x, f.y - last.y) < FLEET.trailStep) return;
    addPoint(this.trail, f.x, f.y);
    const keep = last.s - ((Line.depths(this.ships).pop() ?? 0) + FLEET.tail);
    while (this.trail.length > 2 && this.trail[1].s < keep) this.trail.shift();
  }

  /**
   * Give each follower the station nearest her: of every order the line could
   * take, the one with the least water between each ship and her station.
   */
  assign(keep = 0) {
    if (!this.flag || this.ships.length < 2 || this.ships.length > 6) return;
    const pts = this.#wake();
    const now = pts[pts.length - 1].s;
    const cost = (order) => {
      const depths = Line.depths(order);
      return order.reduce((sum, s, k) => {
        const p = trackPose({ pts }, now - depths[k]);
        return sum + Math.hypot(s.x - p.x, s.y - p.y);
      }, 0);
    };
    let best = this.ships;
    let bestCost = cost(best) - keep;
    for (const order of orders(this.ships)) {
      const c = cost(order);
      if (c < bestCost) {
        bestCost = c;
        best = order;
      }
    }
    this.ships = best;
  }

  /**
   * Put her right again after the battle has had its way: ships that can't
   * keep station any more (sunk, struck, taken) leave her, and if her
   * flagship is lost the first ship astern that `canLead` takes her place,
   * on the wake she was following. Returns true if anything changed.
   */
  prune(canLead = () => true) {
    const ok = (s) => s.alive && !s.sinking && s.team === this.team;
    const ships = this.ships.filter(ok);
    let flag = this.flag && ok(this.flag) ? this.flag : null;
    if (ships.length === this.ships.length && flag === this.flag) return false;
    if (this.flag && !flag) {
      const i = ships.findIndex(canLead);
      if (i >= 0) {
        flag = ships.splice(i, 1)[0];
        this.#takeOver(flag);
      }
    }
    for (const s of this.ships) {
      if (ships.includes(s)) continue;
      s.inLine = false;
      s.pressing = false;
    }
    this.flag = flag;
    this.ships = ships;
    if (flag) this.assign();
    else this.trail = [];
    return true;
  }

  /** A follower becomes flagship: the wake she was following ends where she lies. */
  #takeOver(ship) {
    const near = project(this.trail, ship.x, ship.y);
    if (!near || near.d > FLEET.offLine) {
      this.flag = ship;
      this.reset();
      return;
    }
    this.trail = this.trail.filter((p) => p.s < near.s);
    addPoint(this.trail, ship.x, ship.y);
    if (this.trail.length < 2) {
      this.flag = ship;
      this.reset();
    }
  }

  /** Whether any of her ships is still making for her station. */
  get forming() {
    return this.ships.some((s) => !s.inLine && !s.orders?.anchor);
  }

  /**
   * The fastest the flagship may sail: no faster than the slowest of her
   * fleet can, so none is left astern, and while ships are still lining up
   * no faster than FLEET.formPace, so they can come up with her.
   */
  pace(heading = null) {
    // A ship in tow goes as fast as she's drawn, so she holds nobody back for want of canvas.
    const ships = this.ships.filter((s) => !(s.tied || s.orders?.anchor) || s === this.flag); // (nor does one left at anchor)
    // Against the wind, on the heading she'll end on: the slowest on it sets the pace.
    let v = Math.min(...ships.map((s) => (s.topSpeedAt ? s.topSpeedAt(heading) : (s.stats ?? SHIP).maxSpeed)));
    if (this.forming) v = Math.min(v, FLEET.formPace);
    return v;
  }

  /**
   * Hold the flagship's plotted course to the fleet's pace: the same helm,
   * no more way than the pace allows (or as little as she can, if she can't
   * shed it all this turn).
   */
  #holdToPace() {
    const f = this.flag;
    const cmd = f.command;
    if (cmd.path) return;
    const pace = this.pace(f.wind == null ? null : f.heading + cmd.turn);
    if (cmd.v1 <= pace + 1e-6) return;
    const w = windowOn(f, f.heading + cmd.turn);
    const u = w.hi > w.lo ? clamp01((pace - w.lo) / (w.hi - w.lo)) : 0;
    f.command = commandFromUV(Math.min(cmd.u ?? 1, u), cmd.v ?? 0, f);
  }

  /**
   * The coming turn's course for every ship following the flagship, from the
   * course plotted for her (`flag.command`, first held to the fleet's pace):
   * those in their station keep to her wake, the others line up, crowding on sail.
   */
  plan() {
    if (!this.formed) return;
    // Ships still lining up take whichever places are nearest them now (unless the line as it stands is
    // nearly as good: they don't swap places for a few units).
    if (this.forming) this.assign(FLEET.reorder);
    this.#holdToPace();
    const f = this.flag;
    const pts = this.#wake();
    const now = pts[pts.length - 1].s;
    // Her plotted course, on the end of her wake.
    for (let i = 1; i <= 30; i++) {
      const p = poseAt(f.pose, f.command, (i / 30) * TURN_TIME);
      const last = pts[pts.length - 1];
      if (Math.hypot(p.x - last.x, p.y - last.y) > 0.05) addPoint(pts, p.x, p.y);
    }
    const end = pts[pts.length - 1].s;
    const depths = Line.depths(this.ships);
    const way = f.command.v1;
    // Each in turn, keeping clear of the courses of those ahead of her (and of the flagship's).
    const others = [f];
    let check = null; // the last of those ahead who's to lie at anchor: the ships astern of her hold back behind her
    this.ships.forEach((ship, k) => {
      if (ship.alive && ship.orders?.anchor) {
        check = { at: Math.min(now - depths[k], project(pts, ship.x, ship.y)?.s ?? Infinity), depth: depths[k] };
        ship.pressing = false;
        ship.command = commandFromUV(0, 0, ship);
        others.push(ship);
        return;
      }
      const most = check ? check.at - (depths[k] - check.depth) : Infinity;
      if (ship.alive) ship.command = this.#station(ship, pts, Math.min(now - depths[k], most), Math.min(end - depths[k], most), check ? 0 : way, others);
      // Her wheel smashed, she can't follow: she runs straight on, out of the line.
      if (ship.alive && !ship.steers) {
        ship.pressing = false;
        ship.command = commandFromUV(holdSpeedU(ship), 0, ship);
      }
      others.push(ship);
    });
  }

  /**
   * Her course for the turn: along the line if she's in her station (`at`
   * along it now), else to where her station will be when the turn is done (`to`).
   */
  #station(ship, pts, at, to, way, others) {
    const near = project(pts, ship.x, ship.y, at - FLEET.window, at + FLEET.window);
    const off = near ? near.d : Infinity;
    const turned = near ? Math.abs(wrapAngle(ship.heading - near.heading)) : Math.PI;
    ship.inLine = ship.inLine
      ? off <= FLEET.offLine && turned <= FLEET.offHeading
      : off <= FLEET.onLine && turned <= FLEET.onHeading;
    ship.pressing = !ship.inLine;
    if (ship.inLine) return follow(ship, pts, near.s, at, way);
    return lineUp(ship, trackPose({ pts }, to), others);
  }

  /**
   * The turn sailed: a ship lining up that has come within a few units of her
   * station, near enough on the line's heading, is laid in it at the
   * flagship's speed, if there's clear water for her there (`ships`: every
   * ship on the sea). Returns the ships laid in their stations.
   */
  snap(ships) {
    if (!this.formed || !this.trail.length) return [];
    const pts = this.#wake();
    const now = pts[pts.length - 1].s;
    const depths = Line.depths(this.ships);
    const laid = [];
    this.ships.forEach((ship, k) => {
      if (ship.inLine || !ship.alive || ship.lash || ship.tied || ship.orders?.anchor || ship.sinking) return;
      const at = trackPose({ pts }, now - depths[k]);
      if (Math.hypot(at.x - ship.x, at.y - ship.y) > FLEET.snap) return;
      if (Math.abs(wrapAngle(at.heading - ship.heading)) > FLEET.snapHeading) return;
      const was = { x: ship.x, y: ship.y, heading: ship.heading };
      Object.assign(ship, { x: at.x, y: at.y, heading: at.heading });
      const clear = ships.every((o) => o === ship || !o.alive || hullsApart(ship, o, FLEET.snapClear) || hullGap(ship, o).dist >= FLEET.snapClear);
      if (!clear) {
        Object.assign(ship, was);
        return;
      }
      const v = Math.min(this.flag.speed, ship.topSpeedAt ? ship.topSpeedAt(ship.wind == null ? null : at.heading) : this.flag.speed);
      ship.speed = v;
      ship.ownSpeed = v;
      ship.inLine = true;
      ship.pressing = false;
      laid.push(ship);
    });
    return laid;
  }
}

/**
 * In her station: she sails on along the line from where she is on it
 * (`from`), ending the turn at the flagship's speed (`way`), and a little
 * faster or slower to close up to her station (`at`, where it lies along the
 * line now) if she's fallen astern of it or run up on the ship ahead.
 */
function follow(ship, pts, from, at, way) {
  const w = speedWindow(ship);
  const v0 = w.v0;
  let v1 = clamp(way + (FLEET.closeUp * (at - from)) / TURN_TIME, w.lo, w.hi);
  // Her own piece of the line, measured from where she is on it.
  const ahead = ((v0 + v1) / 2) * TURN_TIME + 60;
  const track = { pts: [] };
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const next = pts[i + 1];
    if (next && next.s < from - 2) continue;
    if (p.s > from + ahead) break;
    track.pts.push({ x: p.x, y: p.y, s: p.s - from });
  }
  if (track.pts.length < 2) {
    // Nothing of the line ahead of her: straight on.
    const h = ship.heading;
    track.pts = [{ x: ship.x, y: ship.y, s: 0 }, { x: ship.x + Math.cos(h) * ahead, y: ship.y + Math.sin(h) * ahead, s: ahead }];
  }
  if (ship.wind != null && ship.topSpeedAt) {
    // No more way than she can make on the heading the line leads her to.
    const end = trackPose(track, ((v0 + v1) / 2) * TURN_TIME).heading;
    const into = windowOn(ship, end);
    v1 = clamp(v1, into.lo, into.hi);
  }
  const cmd = { v0, v1, track };
  cmd.path = followPath(ship.pose, cmd, steerFactor(ship), ship.stats ?? SHIP);
  return likeAnOrder(ship, cmd);
}

/**
 * Lining up: if any course she can sail this turn passes close enough to her
 * station (`at`, a pose), she sails it, takes the way off her as she comes
 * up to the station, stops there and swings to the line's heading; of those,
 * the one that leaves her least to swing, soonest. If none does, she makes
 * for it as near as she can.
 */
function lineUp(ship, at, others = []) {
  const N = 30;
  const dt = TURN_TIME / N;
  let best = null;
  for (let i = 0; i <= 8; i++) {
    for (let j = 0; j <= 24; j++) {
      const cmd = commandFromUV(i / 8, j / 12 - 1, ship);
      let prev = ship.pose;
      let dist = 0;
      for (let k = 0; k <= N; k++) {
        const p = k ? poseAt(ship.pose, cmd, k * dt) : prev;
        dist += Math.hypot(p.x - prev.x, p.y - prev.y);
        prev = p;
        if (Math.hypot(p.x - at.x, p.y - at.y) > FLEET.joinReach) continue;
        const plan = stopAt(ship, cmd, k * dt, dist, at);
        if (plan && (!best || plan.score < best.score)) best = plan;
        break;
      }
    }
  }
  if (!best) return approach(ship, at, others);
  return likeAnOrder(ship, best.cmd);
}

/**
 * Making for her station, too far off to come up to it this turn: the course
 * that ends nearest it, and, as she draws near, nearest the line's heading
 * too, so she slips into her place rather than across it.
 */
function approach(ship, at, others = []) {
  // Where her consorts will be through the turn, to keep clear of them.
  const marks = [1, 2, 3, 4].map((k) => (k / 4) * TURN_TIME);
  const theirs = others.map((o) => marks.map((t) => poseAt(o.pose, o.command, t)));
  let best = null;
  let bestCost = Infinity;
  for (let i = 0; i <= 8; i++) {
    for (let j = 0; j <= 24; j++) {
      const cmd = commandFromUV(i / 8, j / 12 - 1, ship);
      const p = poseAt(ship.pose, cmd);
      const d = Math.hypot(p.x - at.x, p.y - at.y);
      // Ending pointed at it, so she can reach it next turn; near it, lying along the line.
      const bearing = Math.abs(wrapAngle(Math.atan2(at.y - p.y, at.x - p.x) - p.heading));
      const aim = FLEET.aim * bearing * clamp01(d / FLEET.aimFrom);
      const square = FLEET.square * Math.abs(wrapAngle(p.heading - at.heading)) * clamp01(1 - d / FLEET.squareFrom);
      // Far off, she keeps steerage way: lying stopped with her station astern, she'd never come round to it.
      const steerage = d > FLEET.squareFrom ? Math.max(0, (ship.stats ?? SHIP).minSpeed - cmd.v1) * FLEET.steerage : 0;
      let crowd = 0;
      for (const path of theirs) {
        marks.forEach((t, m) => {
          const q = m === marks.length - 1 ? p : poseAt(ship.pose, cmd, t);
          const near = Math.hypot(q.x - path[m].x, q.y - path[m].y);
          if (near < FLEET.keepClear) crowd = Math.max(crowd, FLEET.crowd * (1 - near / FLEET.keepClear));
        });
      }
      const cost = d + aim + square + steerage + crowd;
      if (cost < bestCost) {
        bestCost = cost;
        best = cmd;
      }
    }
  }
  return best ?? commandToward(ship, at.x, at.y);
}

/**
 * Her course if she comes up to her station after sailing `dist` units of
 * `cmd` (`t` seconds of it): the way taken off her over the last FLEET.brake
 * units, then swinging to the line's heading where she lies. Null if that
 * can't all be done this turn.
 */
function stopAt(ship, cmd, t, dist, at) {
  const brake = Math.min(FLEET.brake, dist);
  // Where along her course she begins to take the way off her.
  const N = 120;
  const marks = [{ ...ship.pose, t: 0, d: 0 }];
  for (let k = 1; k <= N; k++) {
    const tk = (k / N) * t;
    const p = poseAt(ship.pose, cmd, tk);
    const last = marks[marks.length - 1];
    marks.push({ ...p, t: tk, d: last.d + Math.hypot(p.x - last.x, p.y - last.y) });
  }
  const total = marks[marks.length - 1].d;
  const byDist = (d) => {
    let i = 1;
    while (i < marks.length - 1 && marks[i].d < d) i++;
    const a = marks[i - 1];
    const b = marks[i];
    const k = b.d > a.d ? clamp01((d - a.d) / (b.d - a.d)) : 1;
    return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), heading: a.heading + wrapAngle(b.heading - a.heading) * k, t: lerp(a.t, b.t, k) };
  };
  const from = byDist(total - brake);
  const v = Math.max(2, speedAt(cmd, from.t));
  const stop = from.t + (brake > 0 ? (2 * brake) / v : 0);
  const there = byDist(total);
  const swing = wrapAngle(at.heading - there.heading);
  const done = stop + Math.abs(swing) / FLEET.pivot;
  if (done > TURN_TIME) return null;
  const path = samplePath((tt) => {
    if (tt <= from.t) return { ...poseAt(ship.pose, cmd, tt), speed: speedAt(cmd, tt) };
    if (tt <= stop) {
      const u = (tt - from.t) / (stop - from.t);
      const p = byDist(total - brake + brake * (1 - (1 - u) * (1 - u)));
      return { ...p, speed: v * (1 - u) };
    }
    const u = Math.abs(swing) > 1e-6 ? clamp01(((tt - stop) * FLEET.pivot) / Math.abs(swing)) : 1;
    return { x: lerp(there.x, at.x, u), y: lerp(there.y, at.y, u), heading: there.heading + swing * u, speed: 0 };
  });
  return {
    cmd: { v0: ship.speed, v1: 0, script: true, path },
    score: Math.abs(swing) + 0.15 * done + 0.1 * Math.hypot(there.x - at.x, there.y - at.y),
  };
}

// ------------------------------------------------------------- deployment

/**
 * A side's deployment zone: a box `depth` deep toward the enemy (who lies
 * along `facing`, radians) and `width` across, its middle at (x, y).
 */
export class Zone {
  constructor(x, y, facing, depth = DEPLOY.depth, width = DEPLOY.width) {
    this.x = x;
    this.y = y;
    this.facing = facing;
    this.depth = depth;
    this.width = width;
  }

  /** A world point as (a toward the enemy, b across), from the zone's middle. */
  local(x, y) {
    const c = Math.cos(this.facing);
    const s = Math.sin(this.facing);
    const dx = x - this.x;
    const dy = y - this.y;
    return { a: dx * c + dy * s, b: -dx * s + dy * c };
  }

  /** The world point at (a, b) from the zone's middle. */
  world(a, b) {
    const c = Math.cos(this.facing);
    const s = Math.sin(this.facing);
    return { x: this.x + a * c - b * s, y: this.y + a * s + b * c };
  }

  /** Whether a world point lies in the zone, `margin` in from its edges. */
  contains(x, y, margin = 0) {
    const l = this.local(x, y);
    return Math.abs(l.a) <= this.depth / 2 - margin && Math.abs(l.b) <= this.width / 2 - margin;
  }

  /** Its four corners, in order round it. */
  corners() {
    const a = this.depth / 2;
    const b = this.width / 2;
    return [this.world(-a, -b), this.world(a, -b), this.world(a, b), this.world(-a, b)];
  }

  /** The point in the zone nearest (x, y), `margin` in from its edges. */
  clamp(x, y, margin = 0) {
    const l = this.local(x, y);
    const a = this.depth / 2 - margin;
    const b = this.width / 2 - margin;
    return this.world(clamp(l.a, -a, a), clamp(l.b, -b, b));
  }
}

/**
 * The two sides' zones for a battle, on a line at `angle` (radians) from the
 * English side's to the French one's, open water (DEPLOY.gap) between them.
 */
export function deployZones(angle, squadrons = []) {
  // Room enough for the larger squadron laid in rows (`rowsOf`); both zones alike, so neither side has more sea.
  const { depth, width } = roomFor(squadrons);
  const off = DEPLOY.gap / 2 + depth / 2;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  return { player: new Zone(-ux * off, -uy * off, angle, depth, width), enemy: new Zone(ux * off, uy * off, angle + Math.PI, depth, width) };
}

/**
 * The neutrals' zone, for `ships`: off to one side of the field (`side` 1 or -1), level with the water between the two
 * sides' `zones` and facing in toward it, clear of them both.
 */
export function neutralZone(zones, ships, side = 1, coast = 0) {
  if (coast) {
    // Off a mainland they lie to seaward, on whichever side of the field looks least toward any of its shores.
    const toward = (z) => Math.max(...[[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0], [16, 0.7, -0.7], [32, 0.7, 0.7], [64, -0.7, 0.7], [128, -0.7, -0.7]].map(([bit, x, y]) => (coast & bit ? z.x * x + z.y * y : -Infinity)));
    const here = neutralZone(zones, ships, side), there = neutralZone(zones, ships, -side);
    return toward(here) > 0 && toward(there) < toward(here) ? there : here;
  }
  const { depth, width } = roomFor([ships]);
  const { facing, width: across } = zones.player;
  const mid = { x: (zones.player.x + zones.enemy.x) / 2, y: (zones.player.y + zones.enemy.y) / 2 };
  const out = facing + (side * Math.PI) / 2;
  const off = across / 2 + DEPLOY.aside + depth / 2;
  return new Zone(mid.x + Math.cos(out) * off, mid.y + Math.sin(out) * off, out + Math.PI, depth, width);
}

/**
 * Lay out the field of a battle: each side's zone, with its `squadrons` (`{ player, enemy, neutral }`, lists of ships) laid in them. A
 * `chart` (`readChart`, atlas.js) settles the bearing the fleets meet on and where any neutrals lie, so the same number is the
 * same battle to fight again; with none, any will do. Gives the zones, and `placing`, the run that goes on to place the land.
 */
export function layField({ player, enemy, neutral = [] }, chart = null) {
  const placing = chart ? streamOf(chart.seed, 'place') : Math.random;
  if (chart && MAPS[chart.map]?.port) return { zones: layHarbour({ player, enemy, neutral }, chart), placing };
  if (chart?.comes) return { zones: layMeeting({ player, enemy, neutral }, chart), placing };
  const zones = deployZones(placing() * Math.PI * 2, [player, enemy]);
  layDefault(player, zones.player);
  layDefault(enemy, zones.enemy);
  if (neutral.length) {
    zones.neutral = neutralZone(zones, neutral, (chart ? streamOf(chart.seed, 'neutral')() : Math.random()) < 0.5 ? 1 : -1, chart?.make.coast);
    layDefault(neutral, zones.neutral);
  }
  return { zones, placing };
}

/** The stretch of water each of `zones` keeps clear of land: the whole of it, or of one that takes in half the map or a port's offing, only the part ships are first laid in (`usual`). */
export const watersOf = (zones) => Object.values(zones).map((z) => z.usual ?? z);

/**
 * Lay out a battle of a campaign, on open sea or among islands: the player comes in from the side of the map `chart.comes`, the way he's sailed there, and the enemy lies across it from him.
 * Each may place his ships anywhere in his own half, but for the water between the two (`DEPLOY.gap`), and they're laid to begin with at the front of it (`usual`), as in any other battle. Any
 * neutrals lie in the water between, off to one side: to seaward, if there's a coast. Gives the zones.
 */
function layMeeting({ player, enemy, neutral }, chart) {
  const side = chart.comes, facing = ALONG[side](0, 0)[2], fronts = deployZones(facing, [player, enemy]), deep = MAP.half - DEPLOY.offshore - DEPLOY.gap / 2, across = 2 * (MAP.half - DEPLOY.offshore);
  const zones = {
    player: Object.assign(new Zone(...ALONG[side](0, DEPLOY.offshore + deep / 2), deep, across), { usual: fronts.player }),
    enemy: Object.assign(new Zone(...ALONG[side](0, 2 * MAP.half - DEPLOY.offshore - deep / 2), deep, across), { usual: fronts.enemy }),
  };
  zones.enemy.facing += Math.PI;
  layDefault(player, fronts.player);
  layDefault(enemy, fronts.enemy);
  if (neutral.length) {
    const width = DEPLOY.gap - 2 * DEPLOY.clear, depth = Math.max(DEPLOY.width, rowsDepth(neutral, rowsOf(neutral, width)));
    const off = fronts.player.width / 2 + DEPLOY.aside + depth / 2, { x, y, facing: inward } = neutralZone(fronts, neutral, streamOf(chart.seed, 'neutral')() < 0.5 ? 1 : -1, chart.make.coast), far = Math.hypot(x, y);
    zones.neutral = new Zone((x / far) * off, (y / far) * off, inward, depth, width);
    layDefault(neutral, zones.neutral);
  }
  return zones;
}

/** Where a zone lies along each side of the map: its middle, `t` along the side and `d` in from it, and the way to the battle. */
const ALONG = {
  north: (t, d) => [t, d - MAP.half, Math.PI / 2], south: (t, d) => [t, MAP.half - d, -Math.PI / 2],
  west: (t, d) => [d - MAP.half, t, 0], east: (t, d) => [MAP.half - d, t, Math.PI],
};

/**
 * How far in from the side of the map a port is come at by (the way in being `facing`) the round shot of its batteries begins to reach, units: to
 * the furthest out that any gun of theirs carries, within its arc and by the height it stands at. Endless with no batteries.
 */
function coveredFrom(forts, land, facing) {
  const c = Math.cos(facing), s = Math.sin(facing);
  return Math.min(...forts.map((f) => {
    const off = Math.min(...f.board.batteries.map((side) => Math.max(0, Math.abs(wrapAngle(f.heading + facingOf(side, f.plan) - facing - Math.PI)) - arcOf(side, f.plan))));
    return MAP.half + f.x * c + f.y * s - reachOf('round', land.rise(f.x, f.y)) * Math.max(0, Math.cos(off));
  }));
}

/**
 * Lay out a battle for a port (`ports.js`). One side attacks it, coming in from the side of the map that lies to seaward; the other
 * (`chart.holds`, the French unless it says) holds it, and may lie anywhere in it (`open`), its batteries at their posts to begin with and its ships at anchor (`riding`), as any neutrals are. Gives the zones.
 */
function layHarbour({ neutral, ...sides }, chart) {
  const holder = chart.holds ?? 'enemy', comer = holder === 'enemy' ? 'player' : 'enemy', attack = sides[comer];
  const port = PORTS[MAPS[chart.map].port], land = portLand(MAPS[chart.map].port, chart.seed, chart.make), { side, along, width } = port.enter;
  let zones = null;
  const laid = [];
  const lay = (ship, [px, py, degrees]) => {
    const [x, y] = placed(port, px, py);
    const heading = wrapAngle((bearingOf(port, degrees) * Math.PI) / 180), on = ship.fort ? land.fortAt(x, y)?.seat(ship.plan) ?? 0 : 0; // (a battery's walls along the front of the fort it's part of)
    Object.assign(ship, { x: x + on * Math.cos(heading), y: y + on * Math.sin(heading), heading, inLine: false, riding: true, posted: !!ship.fort }); // (a battery's part of the port: its captain can't shift it as he deploys)
  };
  const fits = (s) => clearOf(s, laid) && (s.fort || (afloat(s, land) && land.clearance(s.x, s.y, s.draught) > s.plan.length * 0.6));
  /** Moor each of `ships` at the first of the `spots` she'll float at with nobody there, or else as near one of them as she can lie. */
  const moor = (ships, spots) => {
    for (const s of ships) {
      const at = spots.find((spot) => { lay(s, spot); return fits(s); });
      if (!at) search: for (let r = 1; r < 24; r++) for (const spot of spots) for (let k = 0; k < 8; k++) {
        lay(s, spot);
        s.x += r * 20 * [1, 0.7, 0, -0.7, -1, -0.7, 0, 0.7][k];
        s.y += r * 20 * [0, 0.7, 1, 0.7, 0, -0.7, -1, -0.7][k];
        if (fits(s) && (zones ? zones[holder].contains(s.x, s.y, s.plan.radius) : edgeGap(s.x, s.y) > s.plan.radius)) break search;
      }
      laid.push(s);
    }
  };
  const { ships, forts } = asBuilt(sides[holder]);
  // Each battery has the first post free whose fort is made for its shape, or else any.
  const pointed = ([, , , fort]) => fort?.shape === 'point', suits = (s) => [true, false].flatMap((yes) => port.posts.filter((p) => (pointed(p) === !!s.plan.splay) === yes));
  for (const s of forts) moor([s], [...suits(s), ...port.moorings]);
  // He may lie anywhere along the whole of that side, from the map's edge in to a line well clear of the furthest reach of any battery (`DEPLOY.standOff`), so he's soon
  // in action. He's laid to begin with at the front of it, where ships would come from (`usual`).
  const room = roomFor([attack]), covered = Math.round(coveredFrom(forts, land, ALONG[side](0, 0)[2]));
  const taken = Math.max(DEPLOY.offshore + room.depth, Math.min(MAP.half, covered - DEPLOY.standOff)), left = 2 * MAP.half - taken - DEPLOY.gap, deep = taken - DEPLOY.offshore;
  const usual = new Zone(...ALONG[side](along, taken - room.depth / 2), room.depth, Math.max(width, room.width));
  zones = {
    [comer]: Object.assign(new Zone(...ALONG[side](0, DEPLOY.offshore + deep / 2), deep, 2 * (MAP.half - DEPLOY.offshore)), { usual }),
    [holder]: new Zone(...ALONG[side](0, taken + DEPLOY.gap + left / 2), left, 2 * MAP.half),
  };
  zones[holder].facing += Math.PI; // (toward whoever comes in)
  zones[holder].open = true;
  layDefault(attack, usual);
  laid.push(...attack);
  moor(ships, [...(chart.berths ?? []), ...port.moorings]);
  if (chart.sally) for (const s of ships) s.riding = false; // (they've been waiting for him)
  moor(neutral, [...(chart.traders ?? []), ...port.traders]);
  if (neutral.length) zones.neutral = zones[holder];
  return zones;
}

/** The depth and width of a zone with room for any of `squadrons`, laid in rows. */
function roomFor(squadrons) {
  let width = DEPLOY.width;
  let depth = DEPLOY.depth;
  for (;;) {
    const need = Math.max(0, ...squadrons.map((all) => {
      const { ships, forts } = asBuilt(all);
      return (ships.length ? rowsDepth(ships, rowsOf(ships, width)) : 0) + fortDepth(fortRows(forts, width));
    }));
    depth = Math.max(DEPLOY.depth, need);
    if (depth <= width * DEPLOY.squat) break;
    width *= 1.15;
  }
  return { depth, width };
}

/**
 * What `team` fights with on the land of `chart`, of the `designs` it chose. In a port neither side brings a battery, and the one that holds it (`chart.holds`, the
 * French unless it says) always has the port's own after its ships, `chart.hands` in each if they're short of them.
 */
export function garrisoned(designs, chart, team) {
  if (!MAPS[chart?.map]?.port) return designs;
  return [...designs.filter((d) => !HULLS[d.hull]?.fort), ...(team === (chart.holds ?? 'enemy') ? garrisonOf(chart.map, chart.hands) : [])];
}

/** A squadron parted into its `ships` and its `forts`, which lie apart as they're first laid: a battery keeps no line. */
function asBuilt(all) {
  return { ships: all.filter((s) => !s.fort), forts: all.filter((s) => s.fort) };
}

/** `forts` shared out into rows side by side, as many to a row as `width` holds. */
function fortRows(forts, width) {
  const rows = [];
  let used = 0;
  for (const s of forts) {
    const takes = s.plan.beam + 2 * DEPLOY.clear;
    if (!rows.length || used + takes > width - 2 * DEPLOY.margin) {
      rows.push([]);
      used = 0;
    }
    rows[rows.length - 1].push(s);
    used += takes;
  }
  return rows;
}

/** The depth of water rows of batteries take, with room to turn any of them about. */
function fortDepth(rows) {
  return rows.reduce((d, row) => d + 2 * row[0].plan.radius + DEPLOY.margin, rows.length ? DEPLOY.margin : 0);
}

/** A row's length, bow of the first to stern of the last, its ships in line ahead at their stations. */
function rowLength(row) {
  if (!row.length) return 0;
  const first = row[0].plan.lines;
  const last = row[row.length - 1].plan.lines;
  return first.stem + (Line.depths(row.slice(1)).pop() ?? 0) - last.stern;
}

/** `ships` shared out into rows in line ahead, as many to a row as `width` holds (keeping clear of its ends). */
function rowsOf(ships, width) {
  const rows = [[]];
  for (const s of ships) {
    const row = rows[rows.length - 1];
    if (row.length && rowLength([...row, s]) > width - 2 * DEPLOY.margin) rows.push([s]);
    else row.push(s);
  }
  return rows;
}

/** The depth of water `rows` take, one behind another, with the zone's margin either side. */
function rowsDepth(ships, rows) {
  return rows.length * rowGap(ships) + 2 * DEPLOY.margin;
}

/** Keel to keel between rows: the broadest ship's beam and clear water either side. */
const rowGap = (ships) => Math.max(...ships.map((s) => s.plan.beam)) + 2 * DEPLOY.clear + DEPLOY.margin;

/** Whether all of a ship's hull lies within `zone`. */
export function inZone(ship, zone) {
  const c = Math.cos(ship.heading);
  const s = Math.sin(ship.heading);
  return ship.plan.outline.every(([lx, ly]) => zone.contains(ship.x + lx * c - ly * s, ship.y + lx * s + ly * c));
}

/** Whether `ship` lies clear of each of `others`, by DEPLOY.clear at least. */
export function clearOf(ship, others) {
  return others.every((o) => o === ship || hullsApart(ship, o, DEPLOY.clear) || hullGap(ship, o).dist >= DEPLOY.clear);
}

/**
 * Whether `ship` floats where she lies: no bank of the `land` (or null) under her keel, nor any rock. A battery needs no
 * depth of water, but stands only in the sea, clear of the land; or, in a port, on the shore too, near the water, off its bare rock and out of its town; and on any
 * fort built there for one.
 */
export function afloat(ship, land) {
  if (ship.fort && land?.survey?.recipe.port) {
    const { survey } = land, x = ship.x - land.dx, y = ship.y - land.dy, inland = survey.lie.far.at(x, y);
    if (survey.works.some((w) => w.holds(x, y))) return true;
    return !survey.town?.tall(x, y) && inland > -DEPLOY.shore && inland < 2 * DEPLOY.shore && !survey.stony(x, y);
  }
  if (ship.fort) return !land || !land.touches(ship).length;
  return !land || (!sounding(land, ship, ship.draught) && !land.touches(ship).length);
}

/** Lay `ships` in line astern of `flag`, each in her station on the flagship's heading. */
export function layAstern(flag, ships) {
  const depths = Line.depths(ships);
  ships.forEach((s, k) => {
    s.heading = flag.heading;
    s.x = flag.x - Math.cos(flag.heading) * depths[k];
    s.y = flag.y - Math.sin(flag.heading) * depths[k];
    s.inLine = true;
  });
  flag.inLine = false;
}

/**
 * Form a fleet in line astern of `flag` while deploying, inside `zone`, clear of the rest of her side (`side`) and
 * every ship afloat (`land`):
 * where the flagship lies if it fits there, else the whole line moved as little as will bring it in, on her heading
 * or, failing that, along the zone or across its corners. Returns false, leaving the ships wherever the last try put them, if
 * there's no room for it anywhere: the caller puts them back.
 */
export function fitLine(flag, ships, zone, side, land = null) {
  const members = [flag, ...ships];
  const start = { x: flag.x, y: flag.y, heading: flag.heading };
  const fits = () => members.every((s) => inZone(s, zone) && clearOf(s, side) && afloat(s, land));
  // Along the zone either way, then corner to corner (a little longer), the nearest her own heading first.
  const diagonal = Math.atan2(zone.depth, zone.width);
  const along = [1, -1].flatMap((k) => [zone.facing + k * Math.PI / 2, zone.facing + k * (Math.PI / 2 - diagonal), zone.facing + k * (Math.PI / 2 + diagonal)])
    .sort((p, q) => Math.abs(wrapAngle(p - start.heading)) - Math.abs(wrapAngle(q - start.heading)));
  for (const heading of [start.heading, ...along]) {
    Object.assign(flag, start, { heading });
    layAstern(flag, ships);
    if (fits()) return true;
    // How far the line may move along each of the zone's axes and keep every hull in it.
    let lo = { a: -Infinity, b: -Infinity };
    let hi = { a: Infinity, b: Infinity };
    for (const s of members) {
      const c = Math.cos(s.heading);
      const n = Math.sin(s.heading);
      for (const [lx, ly] of s.plan.outline) {
        const q = zone.local(s.x + lx * c - ly * n, s.y + lx * n + ly * c);
        lo = { a: Math.max(lo.a, -zone.depth / 2 - q.a), b: Math.max(lo.b, -zone.width / 2 - q.b) };
        hi = { a: Math.min(hi.a, zone.depth / 2 - q.a), b: Math.min(hi.b, zone.width / 2 - q.b) };
      }
    }
    if (lo.a > hi.a || lo.b > hi.b) continue; // too long for the zone this way
    // Every move in reach that keeps her in the zone, the shortest first, until one leaves her clear of the rest.
    const moves = [];
    const step = DEPLOY.fitStep;
    for (let a = Math.ceil(lo.a / step) * step; a <= hi.a; a += step) {
      for (let b = Math.ceil(lo.b / step) * step; b <= hi.b; b += step) moves.push({ a, b, d: a * a + b * b });
    }
    moves.push({ a: clamp(0, lo.a, hi.a), b: clamp(0, lo.b, hi.b), d: -1 }); // the least move of all, first
    moves.sort((p, q) => p.d - q.d);
    const placed = members.map((s) => ({ s, x: s.x, y: s.y }));
    const across = { x: -Math.sin(zone.facing), y: Math.cos(zone.facing) };
    const ahead = { x: Math.cos(zone.facing), y: Math.sin(zone.facing) };
    for (const m of moves) {
      for (const { s, x, y } of placed) {
        s.x = x + ahead.x * m.a + across.x * m.b;
        s.y = y + ahead.y * m.a + across.y * m.b;
      }
      if (fits()) return true;
    }
  }
  return false;
}

/**
 * A side's ships as they first lie in their zone: in line ahead along it,
 * the line's middle at the zone's, turned in a little toward the enemy; its
 * batteries, if any, in front of them.
 */
export function layDefault(all, zone) {
  const { ships, forts } = asBuilt(all);
  if (forts.length) {
    // Batteries first, side by side across the front of the zone with their guns to the enemy; the ships behind them.
    const rows = fortRows(forts, zone.width);
    let a = zone.depth / 2;
    for (const row of rows) {
      const deep = 2 * row[0].plan.radius + DEPLOY.margin;
      const takes = (s) => s.plan.beam + 2 * DEPLOY.clear;
      let b = -row.reduce((w, s) => w + takes(s), 0) / 2;
      for (const s of row) {
        Object.assign(s, zone.world(a - deep / 2, b + takes(s) / 2), { heading: zone.facing, inLine: false });
        b += takes(s);
      }
      a -= deep;
    }
    const left = zone.depth - fortDepth(rows);
    const mid = zone.world((left - zone.depth) / 2, 0);
    zone = new Zone(mid.x, mid.y, zone.facing, left, zone.width);
  }
  if (!ships.length) return;
  const heading = zone.facing + Math.PI / 2 - DEPLOY.turnIn;
  const half = (Line.depths(ships.slice(1)).pop() ?? 0) / 2;
  const [flag, ...rest] = ships;
  flag.heading = heading;
  flag.x = zone.x + Math.cos(heading) * half;
  flag.y = zone.y + Math.sin(heading) * half;
  layAstern(flag, rest);
  for (const s of ships) s.inLine = false;
  if (ships.every((s) => inZone(s, zone))) return;
  // Too many for one line: rows of them in line ahead across the zone, the flagship's row nearest the enemy.
  const rows = rowsOf(ships, zone.width);
  const gap = rowGap(ships);
  rows.forEach((row, i) => {
    const a = ((rows.length - 1) / 2 - i) * gap;
    const across = zone.facing + Math.PI / 2;
    const lead = rowLength(row) / 2 - row[0].plan.lines.stem;
    const p = zone.world(a, lead);
    row[0].heading = across;
    row[0].x = p.x;
    row[0].y = p.y;
    layAstern(row[0], row.slice(1));
  });
  for (const s of ships) s.inLine = false;
}
