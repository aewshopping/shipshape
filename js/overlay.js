// Planning graphics painted flat on the sea: where each ship can reach, the
// course plotted, the ghost ship at its end, the broadside firing arcs and the
// markers showing where ordered broadsides would bear. Drawn in screen pixels
// on the battle map's canvas, in the same inked cartoon style as the ships.

import { levelAt } from './bluffs.js';
import { GUNS, RAISED, SIDES, BOW, facingOf, arcOf, nearestOf, TURN_TIME, RIGS } from './config.js';
import { commandFromUV, poseAt } from './movement.js';
import { ShipArt } from './shipArt.js';
import { paperOf, wanting } from './pixels.js';
import { sounding } from './chart.js';
import { drawGhostMark, markLength } from './chartView.js';

const TAU = Math.PI * 2;
const INK = 'rgba(20, 14, 9, 0.55)';

/** The course plotted, inked `ink` pixels wide and `line` within, in dashes: on the map, and finer on the chart, where a turn's sailing is short. */
const COURSE = { map: { ink: 7.5, line: 4.5, dash: [14, 9] }, chart: { ink: 4, line: 2, dash: [5, 3] } };
/** The ring you drag her by, on the chart (pixels): small, as the ships lie close together there, but a finger can still find it. */
const CHART_RING = 24;

export const SIDE_COLORS = { port: '#ff5d5d', starboard: '#3fe08a', bow: '#f2ecd8' }; // navigation-light colours, the bow guns' a masthead light's white
export const ENEMY_ARC_COLOR = '#ffbe3d';

/** Which way a battery's guns point, as a world angle, for a ship heading `h` (starboard is to her right, her bow guns ahead). */
const sideAngle = (side, h, plan) => h + facingOf(side, plan);

/**
 * The wash of a firing arc is painted once, for its colour and breadth, on a picture `r` pixels out from the guns, and only
 * stamped after that, turned and stretched to her reach: with a big squadron there are dozens on the screen, each covering
 * a good part of it, and filling each afresh took longer than drawing the ships. It's clear as far as `from` of the way out.
 * One no stronger than `least` at its rim (a battery loading, while the ships sail) can't be seen at all, and isn't drawn:
 * her reach is then told by its edge alone.
 */
const WASH = { r: 384, from: 0.55, least: 0.02 };
const washes = new Map();
function washOf(color, arc, from) {
  from = Math.round(from * 50) / 50;
  const key = `${color}|${arc}|${from}`;
  let w = washes.get(key);
  if (w && !wanting(w.cv)) return w;
  const { r } = WASH;
  const half = Math.ceil(Math.sin(Math.min(arc, Math.PI / 2)) * r) + 1;
  const x0 = Math.max(0, Math.floor(Math.cos(arc) * r * from) - 1); // nothing shows nearer her than that
  const { cv, g } = paperOf(r + 1 - x0, half * 2);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.translate(-x0, half);
  const wash = g.createRadialGradient(0, 0, r * from, 0, 0, r);
  wash.addColorStop(0, 'rgba(0,0,0,0)');
  wash.addColorStop(1, color);
  g.beginPath();
  g.arc(0, 0, r, -arc, arc);
  g.arc(0, 0, r * from, arc, -arc, true);
  g.closePath();
  g.fillStyle = wash;
  g.fill();
  w = { cv, x0, half };
  washes.set(key, w);
  return w;
}

/** Broadside wedges that follow a ship and show reload state. */
export class ArcDisplay {
  /** @param {string|{port:string,starboard:string}} color one colour or one per side */
  constructor(color, { baseOpacity = 0.2, sides = SIDES, range = GUNS.range, outline = true } = {}) {
    this.baseOpacity = baseOpacity;
    this.outline = outline;
    this.visible = true;
    this.pose = { x: 0, y: 0, heading: 0 };
    this.colors = typeof color === 'object' ? color : null;
    this.sides = {};
    for (const side of sides) {
      this.sides[side] = { color: typeof color === 'object' ? color[side] : color, range, frac: 1, fill: baseOpacity, edge: 0.9, shown: 1 };
    }
  }

  /** The batteries drawn: a ship's own (`board.batteries`), her bow guns' arc only if she has bow guns. Each keeps its colour, range and reload. */
  setSides(sides) {
    if (sides.length === Object.keys(this.sides).length && sides.every((s) => this.sides[s])) return;
    const any = Object.values(this.sides)[0];
    const next = {};
    for (const side of sides) next[side] = this.sides[side] ?? { ...any, color: this.colors?.[side] ?? any.color };
    this.sides = next;
  }

  /** Change the drawn range (e.g. shorter for grape): a number, or {port, starboard, bow}. */
  setRange(range) {
    for (const side of Object.keys(this.sides)) {
      this.sides[side].range = typeof range === 'number' ? range : range[side] ?? GUNS.range;
    }
  }

  /** Where she lies; `plan`, hers, for how far her guns train and the least her mortar can throw; and how high the ground under a battery stands (`RAISED`), for what lies too close beneath its guns. */
  setPose(x, y, heading, plan = this.pose.plan, stand = 0) {
    this.pose = { x, y, heading, plan, stand };
  }

  /** How plainly each battery's arc is drawn: `shown(side)` from 0, not at all, to 1. */
  setShown(shown) {
    for (const side of Object.keys(this.sides)) this.sides[side].shown = shown(side);
  }

  /** fracs: {port, starboard} reload fractions in [0,1]; 1 = loaded. */
  setReload(fracs, emphasis = 1) {
    for (const side of Object.keys(this.sides)) {
      const s = this.sides[side];
      const f = Math.max(0, Math.min(1, fracs[side] ?? 1));
      const loaded = f >= 1;
      s.frac = f;
      s.fill = this.baseOpacity * emphasis * (loaded ? 1 : 0.35);
      s.edge = (loaded ? 0.9 : 0.55) * emphasis;
    }
  }

  /**
   * Each wedge drawn lightly, like a bearing pencilled on a chart, so it marks
   * where her guns bear without covering the sea: a faint wash that gathers
   * only toward the edge of her reach, a short tick at each end of it, and the
   * edge itself a fine line, drawn solid as far as the guns are loaded (from the
   * beam outward) and dotted beyond.
   */
  draw(ctx, cam) {
    if (!this.visible) return;
    if (!cam.inSight(this.pose.x, this.pose.y, Math.max(...Object.values(this.sides).map((d) => d.range)), 4)) return;
    const c = cam.toScreen(this.pose.x, this.pose.y);
    const s = cam.scale;
    ctx.lineCap = 'round';
    for (const side of Object.keys(this.sides)) {
      const d = this.sides[side];
      if (!d.shown) continue;
      const fill = d.fill * d.shown;
      const edge = d.edge * d.shown;
      const mid = sideAngle(side, this.pose.heading, this.pose.plan);
      const arc = arcOf(side, this.pose.plan);
      const near = levelAt(this.pose.stand) > 1 ? RAISED.blind : nearestOf(side, this.pose.plan);
      const a0 = mid - arc;
      const a1 = mid + arc;
      const r0 = Math.max(4, near > GUNS.minRange ? near : 0) * s;
      const r1 = d.range * s;
      if (r1 <= r0) continue;
      // The wash: clear near her, gathering toward the edge of her reach.
      if (fill > WASH.least) {
        const w = washOf(d.color, arc, (r0 + (r1 - r0) * WASH.from) / r1);
        const k = r1 / WASH.r;
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(mid);
        ctx.imageSmoothingEnabled = true;
        ctx.globalAlpha = fill;
        ctx.drawImage(w.cv, w.x0 * k, -w.half * k, w.cv.width * k, w.cv.height * k);
        ctx.restore();
      }
      if (!this.outline) continue;
      ctx.strokeStyle = d.color;
      // A tick in from each end of the edge, where the bearing lines would run.
      const tick = Math.min(r1 - r0, Math.max(8, r1 * 0.08));
      ctx.globalAlpha = edge * 0.7;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (const a of [a0, a1]) {
        ctx.moveTo(c.x + Math.cos(a) * r1, c.y + Math.sin(a) * r1);
        ctx.lineTo(c.x + Math.cos(a) * (r1 - tick), c.y + Math.sin(a) * (r1 - tick));
      }
      ctx.stroke();
      // Too near for a mortar, or for guns on a cliff: a dotted line where their shot begins to fall.
      if (near > GUNS.minRange) {
        ctx.globalAlpha = edge * 0.55;
        ctx.setLineDash([1, 5]);
        ctx.beginPath();
        ctx.arc(c.x, c.y, r0, a0, a1);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // The edge: solid as far as she's loaded, dotted where she isn't yet.
      const half = arc * d.frac;
      if (half < arc - 0.001) {
        ctx.globalAlpha = edge * 0.55;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([1, 5]);
        ctx.beginPath();
        ctx.arc(c.x, c.y, r1, a0, a1);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (half > 0.001) {
        ctx.globalAlpha = edge * 0.85;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(c.x, c.y, r1, mid - half, mid + half);
        ctx.stroke();
      }
    }
    if (this.outline && this.pose.plan?.blind) this.#blind(ctx, c, s);
    ctx.globalAlpha = 1;
  }

  /**
   * The blind ground close under the point of a bastion, where neither side's guns will bear (`plan.blind`): a fine line from
   * the first gun of each side to where they meet, as far as her shot carries. The arcs, struck from her middle, would hide it.
   */
  #blind(ctx, c, s) {
    const { x, y, to } = this.pose.plan.blind;
    const cos = Math.cos(this.pose.heading) * s;
    const sin = Math.sin(this.pose.heading) * s;
    ctx.lineWidth = 1.5;
    for (const [side, sign] of [['port', -1], ['starboard', 1]]) {
      const d = this.sides[side];
      if (!d?.shown) continue;
      const far = Math.min(to, d.range);
      const off = (sign * y * (to - far)) / (to - x);
      ctx.globalAlpha = 0.8 * d.edge * d.shown;
      ctx.strokeStyle = d.color;
      ctx.beginPath();
      ctx.moveTo(c.x + x * cos - sign * y * sin, c.y + x * sin + sign * y * cos);
      ctx.lineTo(c.x + far * cos - off * sin, c.y + far * sin + off * cos);
      ctx.stroke();
    }
  }
}

/** The region covering every end point a ship can reach this turn. */
class ReachFan {
  constructor(color, opacity) {
    this.NU = 6;
    this.NV = 24;
    this.color = color;
    this.opacity = opacity;
    this.visible = true;
    this.points = []; // (NU+1)×(NV+1) end points, by speed then rudder
  }

  setShip(ship) {
    const pose = ship.pose;
    this.points = [];
    for (let i = 0; i <= this.NU; i++) {
      for (let j = 0; j <= this.NV; j++) {
        this.points.push(poseAt(pose, commandFromUV(i / this.NU, (j / this.NV) * 2 - 1, ship)));
      }
    }
  }

  /** Fill the reach and dash round its rim. */
  draw(ctx, cam) {
    if (!this.visible || !this.points.length) return;
    const { NU, NV } = this;
    const at = (i, j) => cam.toScreen(this.points[i * (NV + 1) + j].x, this.points[i * (NV + 1) + j].y);
    // Each strip between two speeds, so a fan that folds over itself still fills.
    ctx.fillStyle = this.color;
    ctx.globalAlpha = this.opacity;
    ctx.beginPath();
    for (let i = 0; i < NU; i++) {
      let p = at(i, 0);
      ctx.moveTo(p.x, p.y);
      for (let j = 1; j <= NV; j++) { p = at(i, j); ctx.lineTo(p.x, p.y); }
      for (let j = NV; j >= 0; j--) { p = at(i + 1, j); ctx.lineTo(p.x, p.y); }
      ctx.closePath();
    }
    ctx.fill('nonzero');
    // The rim: full sail at the far edge, the hardest turns at the sides.
    ctx.globalAlpha = Math.min(1, this.opacity * 4);
    ctx.strokeStyle = this.color;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    let p = at(0, 0);
    ctx.moveTo(p.x, p.y);
    for (let i = 1; i <= NU; i++) { p = at(i, 0); ctx.lineTo(p.x, p.y); }
    for (let j = 1; j <= NV; j++) { p = at(NU, j); ctx.lineTo(p.x, p.y); }
    for (let i = NU - 1; i >= 0; i--) { p = at(i, NV); ctx.lineTo(p.x, p.y); }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
}

/**
 * Planning overlay for one ship: her reach, the course plotted, the ghost at
 * its end and bearing markers. In a squadron only the ship whose course is
 * being plotted (`primary`: the ship in hand, or the flagship of her fleet)
 * shows her reach, the enemy's, her arcs and the big ring, and only the ship
 * in hand (`marks`) where her guns would bear; the others show their course
 * and ghost, with a smaller ring to take them in hand by if they have a
 * course of their own (`grip`).
 */
export class PlanOverlay {
  constructor(team) {
    this.team = team;
    this.fan = new ReachFan('#ffffff', 0.13);
    this.enemyFans = [];
    this.art = new ShipArt();
    this.ship = null;

    // Faint arcs at the planned end point.
    this.ghostArcs = new ArcDisplay('#ffffff', { baseOpacity: 0.06, outline: false });

    // Bearing markers: where a side ordered to fire as she bears would first
    // bear if the enemy held its course: that side's arc, drawn from the point on her course.
    this.markers = {};
    for (const side of [...SIDES, BOW]) {
      const arc = new ArcDisplay(SIDE_COLORS[side], { baseOpacity: 0.24, sides: [side] });
      this.markers[side] = { arc, time: null, pose: null };
    }

    this.samples = [];
    this.endPose = null;
    this.handleRadius = 24;
    this.dragging = null; // 'ghost' | null
    this.visible = true;
    this.primary = true;  // the ship whose course is plotted: her reach, the gold ring, her arcs at the ghost
    this.marks = true;    // the ship in hand: where her guns would bear (a follower in a fleet has these, not the ring)
    this.grip = true;     // a course of her own to drag: a fleet's follower, or a ship her captain sails, has none
    this.reveal = false;
    this.time = 0;
  }

  /**
   * Reveal mode, for watching a two-player turn: only the course that was
   * plotted and the ghost at its end, so both captains see what the other meant to do.
   */
  setReveal(on) {
    this.reveal = on;
    this.#placeMarkers();
  }

  /** Work out where the ship and her enemies (a list) could reach this turn. */
  setStart(ship, enemies = []) {
    this.ship = ship;
    this.ghostArcs.setSides(ship.board.batteries);
    this.fan.setShip(ship);
    this.enemyFans = enemies.filter((e) => e?.alive && !e.fort).map((e) => {
      const f = new ReachFan(ENEMY_ARC_COLOR, enemies.length > 1 ? 0.07 : 0.1);
      f.setShip(e);
      return f;
    });
  }

  /** Update the course, ghost and arcs for a command. */
  setPlan(pose, cmd, { worldPerPx = 1, reload, range = GUNS.range, land = null } = {}) {
    const end = poseAt(pose, cmd);
    this.endPose = end;

    // Sample the course by time; speed changes along it.
    const N = 90;
    const samples = [];
    const cum = [0];
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * TURN_TIME;
      samples.push({ ...poseAt(pose, cmd, t), t });
      if (i > 0) cum.push(cum[i - 1] + Math.hypot(samples[i].x - samples[i - 1].x, samples[i].y - samples[i - 1].y));
    }
    this.samples = samples;
    this.cum = cum;
    // Where she'd first touch the island's shore or a rock on it (`land`), or take the ground in water shallower than
    // she draws (`sounding`): the course is inked gold from there.
    this.strike = -1;
    this.strikeAt = null;
    if (land && this.ship) {
      const draught = this.ship.draught;
      for (let i = 0; i < samples.length; i += 3) {
        const at = { x: samples[i].x, y: samples[i].y, heading: samples[i].heading, plan: this.ship.plan };
        const t = land.touch(at) ?? (land.far(at.x, at.y, at.plan.radius + 1, draught) ? null : sounding(land, at, draught));
        if (t) {
          this.strike = i;
          this.strikeAt = t;
          break;
        }
      }
    }

    this.ghostArcs.setRange(range);
    this.ghostArcs.setPose(end.x, end.y, end.heading, this.ship?.plan);
    if (reload) this.ghostArcs.setReload(reload, 1);

    this.handleRadius = Math.max(22, worldPerPx * 38);
    this.range = range;
    this.#placeMarkers();
  }

  /** Pose on the planned course at time t (interpolated from samples). */
  poseAtTime(t) {
    const s = this.samples;
    if (!s.length) return null;
    const f = Math.max(0, Math.min(1, t / TURN_TIME)) * (s.length - 1);
    const i = Math.min(s.length - 2, Math.floor(f));
    const k = f - i;
    const a = s[i];
    const b = s[i + 1];
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, heading: a.heading + (b.heading - a.heading) * k };
  }

  /** Predicted bearing times: {port: t|null, starboard: t|null, bow: t|null} */
  setOrders(orders) {
    for (const side of [...SIDES, BOW]) this.markers[side].time = orders[side] ?? null;
    this.#placeMarkers();
  }

  #placeMarkers() {
    for (const side of [...SIDES, BOW]) {
      const m = this.markers[side];
      const on = m.time != null && this.samples.length > 0 && !this.reveal && this.marks;
      m.arc.visible = on;
      if (!on) { m.pose = null; continue; }
      const p = this.poseAtTime(m.time);
      m.pose = p;
      m.arc.setRange(this.range[side] ?? this.range);
      m.arc.setPose(p.x, p.y, p.heading, this.ship?.plan);
      m.arc.setReload({ [side]: 1 }, 1);
    }
  }

  update(time) {
    this.time = time;
  }

  /** How big the ring you drag her by is drawn, in pixels of the screen. */
  ringOn(cam) {
    return cam.charting ? CHART_RING : this.handleRadius * cam.scale;
  }

  /** Where she and her enemy could reach: drawn first, under everything else. */
  drawFans(ctx, cam) {
    if (!this.visible || this.reveal || !this.primary) return;
    for (const f of this.enemyFans) f.draw(ctx, cam);
    this.fan.draw(ctx, cam);
  }

  /** The course, the arcs at its end and where the guns would bear (unless the captain has put the `arcs` away), the ghost (on the chart, a mark like her own) and her handle. */
  draw(ctx, cam, arcs = true) {
    if (!this.visible || !this.endPose) return;
    const time = this.time;
    const end = this.endPose;
    if (arcs) {
      if (!this.reveal && this.primary) this.ghostArcs.draw(ctx, cam);
      for (const side of [...SIDES, BOW]) this.markers[side].arc.draw(ctx, cam);
    }
    this.#course(ctx, cam);

    // The ghost: where she'll be when the turn is done, pencilled in lightly and held still.
    const g = cam.toScreen(end.x, end.y);
    if (this.ship && cam.charting) drawGhostMark(ctx, cam, this.ship, end);
    else if (this.ship) {
      ctx.globalAlpha = 0.7;
      this.art.draw(ctx, this.ship, { x: g.x, y: g.y, rot: end.heading, s: cam.scale, time, ghost: true });
      ctx.globalAlpha = 1;
    }
    if (this.reveal || (!this.primary && !this.grip)) return;

    // The ring you drag her by: a fine gold line with four short ticks off her bow, stern and
    // beams, like a compass ring, breathing in its brightness rather than its size; brighter
    // while held. A ship not in hand has a fainter white one. A dark hairline under each
    // keeps it clear of a bright sea.
    const held = this.dragging === 'ghost';
    const r = this.ringOn(cam) * (this.primary ? (held ? 1.06 : 1) : 0.7);
    const ticks = this.primary ? Math.max(5, r * 0.18) : 0;
    const path = () => {
      ctx.beginPath();
      ctx.arc(g.x, g.y, r, 0, TAU);
      for (let k = 0; k < 4; k++) {
        const a = end.heading + (k * Math.PI) / 2;
        if (!ticks) break;
        ctx.moveTo(g.x + Math.cos(a) * r, g.y + Math.sin(a) * r);
        ctx.lineTo(g.x + Math.cos(a) * (r + ticks), g.y + Math.sin(a) * (r + ticks));
      }
    };
    ctx.lineCap = 'round';
    if (this.primary && this.ship?.wind != null) this.#wind(ctx, g, r + ticks * 0.5, ticks);
    path();
    ctx.globalAlpha = this.primary ? 0.35 : 0.25;
    ctx.lineWidth = this.primary ? 4.5 : 3.5;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.globalAlpha = !this.primary ? 0.6 : held ? 1 : 0.8 + Math.sin(time * 3) * 0.12;
    ctx.lineWidth = this.primary ? 2.5 : 1.8;
    ctx.strokeStyle = !this.primary ? '#ffffff' : held ? '#ffd76a' : '#ffcf5a';
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /**
   * The wind on her ring (`g` its middle on the screen, `r` its radius): a pale band over the arc of headings
   * that would slow her, deeper toward the eye of the wind, and a vane outside it on the windward side, pointing
   * the way the wind blows. A ship under oars alone has the vane only.
   */
  #wind(ctx, g, r, ticks) {
    const from = this.ship.wind;
    const close = (this.ship.stats?.rig ?? RIGS.square).close ?? 0;
    if (close > 0) {
      for (const [span, alpha] of [[close, 0.3], [close * 0.5, 0.3]]) {
        ctx.beginPath();
        ctx.arc(g.x, g.y, r, from - span, from + span);
        ctx.globalAlpha = alpha;
        ctx.lineWidth = Math.max(5, ticks);
        ctx.strokeStyle = '#dceaf2';
        ctx.stroke();
      }
    }
    // The vane: a shaft from beyond the ring toward her, with its head at the ring.
    const cx = Math.cos(from);
    const cy = Math.sin(from);
    const out = r + ticks + 22;
    const tip = r + ticks + 3;
    const head = 6;
    const vane = () => {
      ctx.beginPath();
      ctx.moveTo(g.x + cx * out, g.y + cy * out);
      ctx.lineTo(g.x + cx * tip, g.y + cy * tip);
      for (const k of [-1, 1]) {
        ctx.moveTo(g.x + cx * tip, g.y + cy * tip);
        ctx.lineTo(g.x + cx * (tip + head) - cy * k * head * 0.8, g.y + cy * (tip + head) + cx * k * head * 0.8);
      }
    };
    vane();
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#eef6fa';
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /**
   * The course plotted: a bold dashed line, inked like the ships, stopping short of the ghost; gold from where
   * she'd run onto the island, with a cross on the shore where her hull would strike it.
   */
  #course(ctx, cam) {
    const s = this.samples;
    if (s.length < 2) return;
    const cum = this.cum;
    const total = cum[cum.length - 1];
    const pen = cam.charting ? COURSE.chart : COURSE.map;
    // From her stem to the stern of her ghost: on the chart, of the marks that stand for them.
    const half = cam.charting && this.ship ? markLength(this.ship, cam) / 2 / cam.scale : 0;
    const start = half || 16;
    const stop = total - (half || 17);
    const strike = this.strike >= 0 ? cum[this.strike] : Infinity;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const line = (from, to, colour) => {
      if (to <= from) return;
      ctx.beginPath();
      let first = true;
      for (let i = 0; i < s.length; i++) {
        if (cum[i] < from || cum[i] > to) continue;
        const p = cam.toScreen(s[i].x, s[i].y);
        if (first) { ctx.moveTo(p.x, p.y); first = false; } else ctx.lineTo(p.x, p.y);
      }
      ctx.setLineDash(pen.dash);
      ctx.lineWidth = pen.ink;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = pen.line;
      ctx.strokeStyle = colour;
      ctx.stroke();
      ctx.setLineDash([]);
    };
    if (stop > start) {
      line(start, Math.min(stop, strike), '#ffffff');
      line(Math.max(start, strike), stop, '#ffcf5a');
    }
    if (this.strike < 0) return;
    const p = cam.toScreen(this.strikeAt.x, this.strikeAt.y);
    const k = cam.charting ? 4 : 7;
    ctx.beginPath();
    ctx.moveTo(p.x - k, p.y - k);
    ctx.lineTo(p.x + k, p.y + k);
    ctx.moveTo(p.x + k, p.y - k);
    ctx.lineTo(p.x - k, p.y + k);
    ctx.lineWidth = cam.charting ? 4 : 7;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = cam.charting ? 2 : 3.5;
    ctx.strokeStyle = '#ffcf5a';
    ctx.stroke();
  }
}

/** How far off her side the line about a ship who may be chosen lies, in world units. */
const HULL_RING = 1.2;

/** The colours of each side's ring: the cards' red and blue, a shade lighter so they read on a blue sea. */
const SHOWN_COLORS = { player: '#ff8a7c', enemy: '#8fd6ff', neutral: '#e6edf2' };

/**
 * A ring on the water round a ship on show on her side's card, in four arcs
 * like a gunner's sights, so the captain can find on the map the ship whose
 * figures he's reading. Drawn as finely as the ring you drag a ship by: a thin
 * line of her side's colour over a dark hairline. `bold` for the ship the
 * condition panel shows; `fresh` runs from 1 down to 0 as the ring closes in
 * on a ship just chosen. `ship` may be the raft of one gone down, `team` her side.
 */
export function drawShownRing(ctx, cam, ship, { team = ship.team, bold = false, fresh = 0 } = {}) {
  const p = cam.toScreen(ship.x, ship.y);
  const ease = fresh * fresh;
  const r = Math.max(18, 23 * cam.scale) * (1 + 0.7 * ease) + (bold ? 2 : 0);
  const w = bold ? 3 : 2.5;
  const fade = 1 - ease * 0.6;
  ctx.lineCap = 'round';
  for (const [width, colour, alpha] of [[w + 2, INK, 0.35], [w, SHOWN_COLORS[team] ?? '#ffffff', bold ? 1 : 0.85]]) {
    ctx.globalAlpha = alpha * fade;
    ctx.lineWidth = width;
    ctx.strokeStyle = colour;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = (k * TAU) / 4 + Math.PI / 4 + ease;
      ctx.moveTo(p.x + Math.cos(a - 0.5) * r, p.y + Math.sin(a - 0.5) * r);
      ctx.arc(p.x, p.y, r, a - 0.5, a + 0.5);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.lineCap = 'butt';
}

/**
 * How far a squadron that hasn't noticed him can see: one dashed line about the water all of them can see between them, `radius` units from each of `ships`, so
 * he can keep outside it. No line is drawn where another of them sees past it.
 */
export function drawLookout(ctx, cam, ships, radius) {
  ctx.save();
  ctx.beginPath();
  for (const s of ships) {
    const others = ships.filter((o) => o !== s), steps = 120;
    let on = false;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2, x = s.x + Math.cos(a) * radius, y = s.y + Math.sin(a) * radius;
      if (others.some((o) => Math.hypot(o.x - x, o.y - y) < radius)) { on = false; continue; }
      const p = cam.toScreen(x, y);
      if (on) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
      on = true;
    }
  }
  ctx.setLineDash([9, 8]);
  for (const [width, colour] of [[4, 'rgba(8, 24, 40, 0.5)'], [2, 'rgba(255, 244, 220, 0.8)']]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = colour;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * A line close about a ship's hull, that she may be picked out from one lying near her: round each a captain may choose
 * for an order, and the ship the order is for. In her side's colour, or `colour`.
 */
export function drawHullRing(ctx, cam, ship, colour = null) {
  const { stern, stem } = ship.plan.lines;
  const off = Math.max(4, HULL_RING * cam.scale) / cam.scale;
  const rim = Array.from({ length: 25 }, (_, i) => stern + ((stem - stern) * i) / 24);
  const side = [[stern - off, 0], ...rim.map((x, i) => {
    // Square off her side there, wherever it runs.
    const [a, b] = [rim[Math.max(0, i - 1)], rim[Math.min(24, i + 1)]];
    const [dx, dy] = [b - a, ship.plan.halfWidth(b) - ship.plan.halfWidth(a)];
    const len = Math.hypot(dx, dy);
    return [x - (dy / len) * off - (i ? 0 : off * 0.7), ship.plan.halfWidth(x) + (dx / len) * off];
  }), [stem + off, 0]];
  const c = Math.cos(ship.heading);
  const n = Math.sin(ship.heading);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const [x, y] of [...side, ...side.slice(1, -1).reverse().map(([u, v]) => [u, -v])]) {
    const p = cam.toScreen(ship.x + x * c - y * n, ship.y + x * n + y * c);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  for (const [width, stroke, alpha] of [[5, INK, 0.6], [2.5, colour ?? SHOWN_COLORS[ship.team] ?? '#ffffff', 1]]) {
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  ctx.restore();
}

/** An enemy marked to be fired on first: a gunner's cross in gold over her, lines drawn in toward her middle from a fine ring. */
export function drawMark(ctx, cam, ship) {
  const p = cam.toScreen(ship.x, ship.y);
  const r = Math.max(13, 9 * cam.scale);
  ctx.save();
  ctx.lineCap = 'round';
  for (const [width, colour, alpha] of [[5, INK, 0.5], [2.5, '#ffcf5a', 1]]) {
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.strokeStyle = colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TAU);
    for (let k = 0; k < 4; k++) {
      const x = Math.cos(k * TAU / 4);
      const y = Math.sin(k * TAU / 4);
      ctx.moveTo(p.x + x * r * 1.4, p.y + y * r * 1.4);
      ctx.lineTo(p.x + x * r * 0.45, p.y + y * r * 0.45);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * The way a landing party goes to a battery, by points of the screen: dashes along the `course` its boat pulls, a ring where she lands them, and dots,
 * closer, along their `path` from there on foot, to a barb at the back of it. `faint` for a way this ship's wouldn't take.
 */
export function drawWayAshore(ctx, { course = null, path, faint = false }) {
  const trace = (pts) => { ctx.beginPath(); pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); };
  const b = path.at(-1), c = path.findLast((p) => Math.hypot(p.x - b.x, p.y - b.y) > 4) ?? path[0], d = Math.hypot(b.x - c.x, b.y - c.y) || 1, ux = (b.x - c.x) / d, uy = (b.y - c.y) / d;
  const [land] = path;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [width, colour, alpha] of faint ? [[5, INK, 0.5], [2.5, '#fff3c4', 0.9]] : [[7, INK, 0.75], [4, '#ffd35e', 1]]) {
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.strokeStyle = ctx.fillStyle = colour;
    if (course) { ctx.setLineDash([10, 10]); trace(course); ctx.stroke(); }
    ctx.setLineDash(colour === INK ? [] : [0.1, faint ? 6 : 8]); // the dots on a dark line of their own, to show on sand
    trace(path);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(land.x, land.y, faint ? 5 : 7, 0, TAU);
    ctx.stroke();
    const w = width / 2, l = faint ? 7 : 9, s = faint ? 4 : 5;
    ctx.beginPath();
    ctx.moveTo(b.x + ux * w, b.y + uy * w);
    ctx.lineTo(b.x - ux * (l + w) - uy * (s + w), b.y - uy * (l + w) + ux * (s + w));
    ctx.lineTo(b.x - ux * (l + w) + uy * (s + w), b.y - uy * (l + w) - ux * (s + w));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** How many times a mortar's spread (sd, either way) the ring that holds half its shells reaches: the median of such a scatter. */
export const HALF_FALL = 1.18;

/** The ring half a mortar's shells would fall in, `r` pixels round its mark: fine white dashes over a dark hairline. */
export function drawFallRing(ctx, x, y, r) {
  ctx.save();
  for (const [width, colour, alpha] of [[3, INK, 0.3], [1.5, '#ffffff', 0.85]]) {
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.strokeStyle = colour;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}
