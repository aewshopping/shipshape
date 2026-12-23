// How a tow line looks (`tow.js` has its rules): the rope itself, in pixels
// like the ships, bent round a ship that fouls it; its two ends when it parts;
// and, while the captains plan, where it will bring the ships on it. The game and the bench (lab/towing.html) both draw it from here.

import { ART_UNIT, snapper } from './pixels.js';
import { RAMPS } from './palette.js';

/** Pieces the rope is drawn in, end to end. */
const BENDS = 16;
/** How deep a slack rope hangs on the screen, of the bight its length would make. */
const HANG = 0.6;

/** A place `at` on ship `s`, in her own frame, in the world. */
function onShip(s, at) {
  const c = Math.cos(s.heading);
  const n = Math.sin(s.heading);
  return { x: s.x + at.x * c - at.y * n, y: s.y + at.x * n + at.y * c };
}

/** A rope through `pts` (on the screen), a pixel of art thick and one of shade under it, `lit` brighter when it's strained. */
function rope(ctx, cam, pts, lit = false) {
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

/** The line, from bitts to bitts: straight when it's taut, hanging in a bight when there's slack in it, and bent round any ship that has fouled it. */
export function drawTow(ctx, cam, tow) {
  const run = [onShip(tow.a, tow.la), ...(tow.bent ?? []), onShip(tow.b, tow.lb)];
  const legs = run.slice(1).map((q, i) => Math.hypot(q.x - run[i].x, q.y - run[i].y));
  const span = legs.reduce((n, d) => n + d, 0);
  // Its slack hangs in the two ends of it, clear of the hull it's bent round; all in one bight with none.
  const ends = legs.length === 1 ? 1 : 2;
  const slack = Math.sqrt(Math.max(0, tow.length ** 2 - span ** 2) * 0.375) * HANG * cam.scale;
  const pts = [cam.toScreen(run[0].x, run[0].y)];
  legs.forEach((d, i) => {
    const [a, b] = [cam.toScreen(run[i].x, run[i].y), cam.toScreen(run[i + 1].x, run[i + 1].y)];
    const sag = i === 0 || i === legs.length - 1 ? (slack * d * ends) / (legs[0] + (ends === 2 ? legs[legs.length - 1] : 0) || 1) / ends : 0;
    const bends = sag > 1 ? BENDS : 1;
    for (let k = 1; k <= bends; k++) {
      const t = k / bends;
      pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t + 4 * t * (1 - t) * sag });
    }
  });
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
    const cut = (bent ?? []).findIndex((q) => q.x === e.x && q.y === e.y);
    const past = (bent ?? []).slice(cut + 1).reverse();
    this.age = 0;
    this.ends = [[a, la, bent ? bent.slice(0, Math.max(0, cut)) : []], [b, lb, past]].map(([ship, on, by], k) => {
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
