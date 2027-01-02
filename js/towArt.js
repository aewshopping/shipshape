// How a tow line looks (`tow.js` has its rules): the rope itself, in pixels
// like the ships, bent round a ship that fouls it; its two ends when it parts;
// and, while the captains plan, where it will bring the ships on it. The game and the bench (lab/towing.html) both draw it from here.

import { ART_UNIT, snapper } from './pixels.js';
import { RAMPS } from './palette.js';
import { hullPolygon } from './hitbox.js';

/** Pieces the rope is drawn in, end to end. */
const BENDS = 36;
/** Units a second a slack rope sinks into its bight; how many times over its pieces are made to follow each other a frame; and how small a stir isn't shown. */
const SINKS = 6;
const SETTLES = 14;
const STILL = 0.03;
/** Units of slack left in it when it starts to draw out straight. */
const TAUT = 0.6;

/** A place `at` on ship `s`, in her own frame, in the world. */
export function onShip(s, at) {
  const c = Math.cos(s.heading);
  const n = Math.sin(s.heading);
  return { x: s.x + at.x * c - at.y * n, y: s.y + at.x * n + at.y * c };
}

/** A rope through `pts` (on the screen), a pixel of art thick and one of shade under it, `lit` brighter when it's strained. */
export function rope(ctx, cam, pts, lit = false) {
  const p = cam.scale / ART_UNIT; // CSS pixels a pixel of art
  const dev = snapper(ctx);
  const run = (dy, col) => {
    ctx.fillStyle = col;
    for (let k = 1; k < pts.length; k++) {
      const [u, v] = [pts[k - 1], pts[k]];
      const m = Math.max(1, Math.ceil(Math.hypot(v.x - u.x, v.y - u.y) / p));
      for (let i = 0; i <= m; i++) {
        const x = u.x + ((v.x - u.x) * i) / m;
        const y = u.y + ((v.y - u.y) * i) / m + dy;
        ctx.fillRect(dev(Math.round(x / p) * p), dev(Math.round(y / p) * p), dev(p), dev(p));
      }
    }
  };
  run(p, RAMPS.wood[1]);
  run(0, lit ? RAMPS.wood[6] ?? RAMPS.wood[5] : RAMPS.wood[5]);
}

/** The bitts a rope is made fast to, at `q` on the screen. */
function bitts(ctx, cam, q) {
  const p = cam.scale / ART_UNIT;
  const dev = snapper(ctx);
  ctx.fillStyle = RAMPS.iron[1];
  ctx.fillRect(dev(q.x - p), dev(q.y - p), dev(2 * p), dev(2 * p));
}

/**
 * How each line lies on the water, only for show: `BENDS` pieces of rope end to end, as long in all as the line is, so
 * the slack seen in it is the slack there is. It hangs in a bight down the screen; a hull that comes against it pushes
 * it along before her, and draws it straight only as she uses up the slack.
 */
const lies = new WeakMap(); // tow line -> { nodes, at (the time it was last seen) }

/** The furthest hull `rim` (corners as { t, h }) reaches toward `way` (1 or -1 in h) abreast of `t`, or null if she isn't abreast of it. */
function reachOf(rim, t, way) {
  let most = null;
  rim.forEach((u, i) => {
    const v = rim[(i + 1) % rim.length];
    if (u.t > t === v.t > t) return;
    const h = (u.h + ((v.h - u.h) * (t - u.t)) / (v.t - u.t)) * way;
    if (most === null || h > most) most = h;
  });
  return most;
}

/** `BENDS` even pieces along `run`, corner to corner. */
function along(run) {
  const legs = run.slice(1).map((q, i) => Math.hypot(q.x - run[i].x, q.y - run[i].y));
  const long = legs.reduce((n, d) => n + d, 0);
  return Array.from({ length: BENDS + 1 }, (_, i) => {
    let d = (long * i) / BENDS;
    let j = 0;
    while (j < legs.length - 1 && d > legs[j]) d -= legs[j++];
    const f = legs[j] ? Math.min(1, d / legs[j]) : 0;
    return { x: run[j].x + (run[j + 1].x - run[j].x) * f, y: run[j].y + (run[j + 1].y - run[j].y) * f };
  });
}

/** The line as it lies now, from a's end to b's, after `time` (seconds, on any clock) has run and `ships` have moved. */
function layOf(tow, ships, time) {
  const pa = onShip(tow.a, tow.la);
  const pb = onShip(tow.b, tow.lb);
  const d = Math.hypot(pb.x - pa.x, pb.y - pa.y) || 0.01;
  const long = Math.max(tow.length + Math.max(0, tow.foul?.over ?? 0), d);
  let lay = lies.get(tow);
  if (!lay) {
    // As it falls from the hand: in the bight its slack makes.
    const sag = Math.sqrt(Math.max(0, long ** 2 - d ** 2) * 0.375);
    const nodes = Array.from({ length: BENDS + 1 }, (_, i) => {
      const f = i / BENDS;
      return { x: pa.x + (pb.x - pa.x) * f, y: pa.y + (pb.y - pa.y) * f + 4 * f * (1 - f) * sag };
    });
    lies.set(tow, lay = { nodes, at: time });
  }
  const dt = Math.min(0.1, Math.max(0, time - lay.at));
  lay.at = time;
  // Reckoned along the straight line between its ends (`t`) and across it (`h`).
  const [ux, uy] = [(pb.x - pa.x) / d, (pb.y - pa.y) / d];
  const flat = (q) => ({ t: (q.x - pa.x) * ux + (q.y - pa.y) * uy, h: (q.y - pa.y) * ux - (q.x - pa.x) * uy });
  const nodes = lay.nodes.map(flat);
  const middle = (d + long) / 2;
  const hulls = [];
  for (const s of ships) {
    if (s === tow.a || s === tow.b || s.sinking || s.escaped) continue;
    if (Math.hypot(s.x - (pa.x + pb.x) / 2, s.y - (pa.y + pb.y) / 2) > middle + s.plan.radius) continue;
    // Which side of the rope she's on: she pushes it away from there.
    const c = flat(s);
    let near = nodes[0];
    for (const q of nodes) if (Math.abs(q.t - c.t) < Math.abs(near.t - c.t)) near = q;
    hulls.push({ way: c.h > near.h ? -1 : 1, rim: hullPolygon(s).map(flat) });
  }
  const piece = long / BENDS;
  for (let i = 1; i < BENDS; i++) {
    nodes[i].t += uy * SINKS * dt;
    nodes[i].h += ux * SINKS * dt;
  }
  Object.assign(nodes[0], { t: 0, h: 0 });
  Object.assign(nodes[BENDS], { t: d, h: 0 });
  // No piece can stretch: each follows the next, from one end and then the other, and none lies on a deck.
  const follow = (p, q) => {
    const k = Math.hypot(q.t - p.t, q.h - p.h);
    if (k <= piece) return;
    q.t = p.t + ((q.t - p.t) * piece) / k;
    q.h = p.h + ((q.h - p.h) * piece) / k;
  };
  for (let k = 0; k < SETTLES; k++) {
    for (let i = 1; i < BENDS; i++) follow(nodes[i - 1], nodes[i]);
    for (let i = BENDS - 1; i > 0; i--) follow(nodes[i + 1], nodes[i]);
    for (const { way, rim } of hulls) {
      for (let i = 1; i < BENDS; i++) {
        const h = reachOf(rim, nodes[i].t, way);
        if (h !== null && nodes[i].h * way < h) nodes[i].h = h * way;
      }
    }
  }
  const now = nodes.map(({ t, h }) => ({ x: pa.x + t * ux - h * uy, y: pa.y + t * uy + h * ux }));
  // With the last of the slack gone it's drawn hard out: straight, from bitts to bitts or round the hull that has fouled it.
  const slack = Math.max(0, tow.foul ? -tow.foul.over : tow.length - d);
  if (slack < TAUT && !tow.foul?.second) {
    const hard = along([pa, ...(tow.bent ?? []), pb]);
    now.forEach((q, i) => {
      q.x += (hard[i].x - q.x) * (1 - slack / TAUT);
      q.y += (hard[i].y - q.y) * (1 - slack / TAUT);
    });
  }
  // Lying still, it's left as it was, not to shimmer.
  if (now.some((q, i) => Math.hypot(q.x - lay.nodes[i].x, q.y - lay.nodes[i].y) > STILL)) lay.nodes = now;
  return lay.nodes;
}

/** The line, from bitts to bitts, as it lies at `time` among `ships`: any of them that comes against it pushes it before her. */
export function drawTow(ctx, cam, tow, ships, time) {
  const pts = layOf(tow, ships, time).map((q) => cam.toScreen(q.x, q.y));
  rope(ctx, cam, pts, tow.strain > 0.02);
  for (const q of [pts[0], pts[pts.length - 1]]) bitts(ctx, cam, q);
}

/** Pieces each end of a parted line is drawn, and moves, in. */
const LINKS = 14;
/** How fast its broken ends fly back at first, units a second, and how far to either side they lash. */
const RECOIL = 24;
const LASH = 18;
/** Seconds they fly before they drop in the sea; and then seconds her people take to haul them in. */
const FLIES = 0.6;
const HAULED = 2.4;

/**
 * A tow line that has parted, only for show: each end springs back toward the ship it's fast to, lashing about, falls
 * in the sea, and is hauled in over her rail by her people.
 */
export class Parted {
  /** `e`: the event (`Combat.#tow`): the line, `tow`, as it lay when it went, and where, (x, y). */
  constructor(e) {
    const { a, b, la, lb, bent } = e.tow;
    const at = { x: e.x, y: e.y };
    // The way it lay, or (never yet drawn) the way it's bent, either side of the break.
    const lay = lies.get(e.tow)?.nodes.slice(1, -1) ?? bent ?? [];
    let cut = 0;
    lay.forEach((q, i) => { if (Math.hypot(q.x - at.x, q.y - at.y) < Math.hypot(lay[cut].x - at.x, lay[cut].y - at.y)) cut = i; });
    this.age = 0;
    this.ends = [[a, la, lay.slice(0, cut)], [b, lb, lay.slice(cut + 1).reverse()]].map(([ship, on, by], k) => {
      const run = [onShip(ship, on), ...by, at];
      const legs = run.slice(1).map((q, i) => Math.hypot(q.x - run[i].x, q.y - run[i].y));
      const long = legs.reduce((n, d) => n + d, 0);
      const nodes = Array.from({ length: LINKS + 1 }, (_, i) => {
        let d = (long * i) / LINKS;
        let j = 0;
        while (j < legs.length - 1 && d > legs[j]) d -= legs[j++];
        const f = legs[j] ? Math.min(1, d / legs[j]) : 0;
        const [p, q] = [run[j], run[j + 1]];
        const [ux, uy] = legs[j] ? [(p.x - q.x) / legs[j], (p.y - q.y) / legs[j]] : [0, 0];
        // The nearer the break, the harder it's flung: back along itself, and in a wave from side to side.
        const share = i / LINKS;
        const side = Math.sin(share * 7 + k * 2) * LASH * share;
        return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, vx: ux * RECOIL * share - uy * side, vy: uy * RECOIL * share + ux * side };
      });
      return { ship, on, long, nodes };
    });
  }

  /** Both ends are in. */
  get done() {
    return this.age > FLIES + HAULED || !this.ends.length;
  }

  update(dt) {
    this.age += dt;
    this.ends = this.ends.filter((e) => !e.ship.sinking && !e.ship.escaped);
    const drag = Math.exp(-(this.age < FLIES ? 1.5 : 7) * dt);
    const out = 1 - Math.max(0, this.age - FLIES) / HAULED; // how much of it is still over the side
    for (const { ship, on, long, nodes } of this.ends) {
      const was = nodes.map(({ x, y }) => ({ x, y }));
      for (const n of nodes) {
        n.x += n.vx * dt;
        n.y += n.vy * dt;
      }
      Object.assign(nodes[0], onShip(ship, on));
      // It can't stretch: each piece follows the one before, the ship's end first.
      const most = (long * Math.max(0, out)) / LINKS;
      for (let i = 1; i < nodes.length; i++) {
        const [p, q] = [nodes[i - 1], nodes[i]];
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d <= most) continue;
        q.x = p.x + ((q.x - p.x) * most) / d;
        q.y = p.y + ((q.y - p.y) * most) / d;
      }
      if (dt > 0) nodes.forEach((n, i) => Object.assign(n, { vx: ((n.x - was[i].x) / dt) * drag, vy: ((n.y - was[i].y) / dt) * drag }));
    }
  }

  draw(ctx, cam) {
    for (const { nodes } of this.ends) {
      const pts = nodes.map((n) => cam.toScreen(n.x, n.y));
      rope(ctx, cam, pts);
      bitts(ctx, cam, pts[0]);
    }
  }
}

/** Where a line will bring a ship of `plan`, from `foresee`: her track dotted in white, and her hull drawn whole where she'll end. */
export function drawForeseen(ctx, cam, plan, track) {
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  for (let i = 3; i < track.length - 1; i += 3) {
    const p = cam.toScreen(track[i].x, track[i].y);
    ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
  }
  const end = track[track.length - 1];
  const c = Math.cos(end.heading);
  const n = Math.sin(end.heading);
  const { stern, stem } = plan.lines;
  const rim = Array.from({ length: 25 }, (_, i) => stern + ((stem - stern) * i) / 24);
  ctx.beginPath();
  for (const [lx, ly] of [...rim.map((x) => [x, plan.halfWidth(x)]), ...rim.reverse().map((x) => [x, -plan.halfWidth(x)])]) {
    const p = cam.toScreen(end.x + lx * c - ly * n, end.y + lx * n + ly * c);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}
