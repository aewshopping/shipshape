// A ship on the battle map: drawn by ShipArt from above in pixel art, shuddering when hit,
// lurching from her own broadsides, trailing a wake as broad as her stern,
// and going down when she founders.

import { ShipArt } from './shipArt.js';
import { rand } from './util.js';
import { RAMPS as R, DAY, onRelight } from './palette.js';
import { lanternX } from './sprites.js';
import { SHIP } from './config.js';

// The colours of what she throws off, as it ages, in the light of the moment.
let FOAM;
const tint = () => (FOAM = [R.white[5], R.white[5], R.sea[5], R.sea[4]]);
tint();
onRelight(tint);

// By night her stern lantern throws a warm light over her quarterdeck and the water astern: `LAMP.reach`
// world units out, at most `LAMP.glow` strong, with a bright heart `LAMP.heart` units across, flickering
// by `LAMP.flicker` of itself.
const LAMP = { reach: 16, glow: 0.42, heart: 2.2, flicker: 0.08, colour: DAY.fire[1] };
const LAMP_RGB = [1, 3, 5].map((i) => parseInt(LAMP.colour.slice(i, i + 2), 16)).join(', ');

// Her wake: foam thrown off right across her stern, `WAKE_STERN` units forward of her transom, about
// `WAKE_DENSITY` flecks for each unit she sails, spreading outward at `WAKE_SPREAD` units a second at
// her quarters. Each lasts from `WAKE_LIFE[0]` seconds when barely moving to `WAKE_LIFE[1]` at full
// speed, so the faster she goes the longer the wake she leaves astern.
const WAKE_STERN = 0.5;
const WAKE_DENSITY = 1.3;
const WAKE_SPREAD = 1.2;
const WAKE_LIFE = [0.8, 3.4];

// Her bow wave breaks on each side `BOW_WAVE.at` of the way from her middle to her stem, `BOW_WAVE.off` of her
// beam out from her planking there. Going down, she sends up bubbles over `BUBBLES` of her length and breadth.
const BOW_WAVE = { at: 0.74, off: 0.12 };
const BUBBLES = 0.82;

// How far from her middle anything of her is drawn: her hull and rig (to 23
// units), her men standing up the screen, her shadow, her lurch and her flags,
// in world units; then, in screen pixels, what's drawn a fixed size above her
// men (the sparks of a fight). Further off the screen than that she isn't drawn.
const SIGHT = 30;
const SIGHT_PX = 120;

export class ShipView {
  constructor(ship) {
    this.ship = ship;
    this.art = new ShipArt();
    this.roll = 0;          // sideways lurch from her own broadside, in world units
    this.rollVel = 0;
    this.shudder = 0;
    this.sinkVisual = 0;    // seconds since she began to founder (real time)
    this.wakeAcc = 0;
    this.gone = false;
    this.place = null;      // where she's drawn this frame, worked out with her shadow
    this.auto = false;      // left to her captain, as her enemy may know it: a mark beside her far-off flag
    this.hidden = false;    // not to be seen at all (the enemy deploying, unseen)
  }

  /** A broadside kicks her the other way (her bow guns, firing along her keel, don't roll her). */
  recoil(side) {
    if (side !== 'port' && side !== 'starboard') return;
    this.rollVel += (side === 'starboard' ? -1 : 1) * 3.2;
  }

  hit() {
    this.shudder = Math.min(1, this.shudder + 0.5);
  }

  update(dt, time, moving, fx) {
    const s = this.ship;
    // The lurch springs back.
    this.rollVel += (-this.roll * 28 - this.rollVel * 4.5) * dt;
    this.roll += this.rollVel * dt;
    this.shudder *= Math.exp(-5 * dt);
    if (s.sinking) {
      this.sinkVisual += dt;
      if (this.sinkVisual > 6 && !this.gone) this.gone = true;
    }
    if (s.escaped || s.exploded) this.gone = true; // over the horizon, or blown to pieces (`Blast`, fireArt.js)
    if (fx && !this.gone) this.#emit(dt, moving, fx);
  }

  /** Where she's drawn this frame: her middle on screen, how she's turned, and how far she's gone down. */
  #placing(cam) {
    const s = this.ship;
    const c = Math.cos(s.heading);
    const sn = Math.sin(s.heading);
    // Her lurch is to port or starboard: across her heading.
    let ox = -sn * this.roll;
    let oy = c * this.roll;
    if (this.shudder > 0.01) {
      ox += (Math.random() - 0.5) * this.shudder * 0.8;
      oy += (Math.random() - 0.5) * this.shudder * 0.8;
    }
    const p = cam.toScreen(s.x + ox, s.y + oy);
    const sink = s.sinking ? Math.min(1, this.sinkVisual / 5.5) : 0;
    const rot = s.heading + (s.sinking ? Math.min(0.5, this.sinkVisual * 0.12) : 0);
    return { x: p.x, y: p.y, rot, s: cam.scale, sink };
  }

  /** Whether any of her could show on the screen through `cam`. */
  #inSight(cam) {
    return cam.inSight(this.ship.x, this.ship.y, SIGHT, SIGHT_PX);
  }

  /** Her shadow on the water (every ship's is drawn before any ship). */
  drawShadow(ctx, cam) {
    if (this.gone || this.hidden) return;
    this.place = this.#placing(cam);
    if (this.#inSight(cam)) this.art.drawShadow(ctx, this.ship, this.place);
  }

  /**
   * Draw her at `cam`'s scale (a very small scale draws her plainer). Off the
   * screen she isn't drawn, but her picture still keeps up with her.
   */
  draw(ctx, cam, time, dt) {
    if (this.gone) return;
    if (this.hidden) {
      this.place = null;
      return;
    }
    const at = this.place ?? this.#placing(cam);
    this.place = null;
    if (this.#inSight(cam)) this.art.draw(ctx, this.ship, { ...at, time, dt, auto: this.auto });
    else this.art.keep(this.ship, { ...at, time, dt });
  }

  /** The men crossing to her from another ship, over every hull (after every ship is drawn). */
  drawCrossing(ctx) {
    if (!this.gone && !this.hidden) this.art.drawCrossing(ctx);
  }

  /**
   * The light of her stern lantern, by night: added to what's drawn beneath
   * (her deck, the sea), so the boards and water near it are warmed and lit.
   * It goes down with her.
   */
  drawLight(ctx, cam, time) {
    if (this.gone || this.hidden || this.ship.plan.open) return; // an open boat carries no lantern
    const s = this.ship;
    const lx = lanternX(s.plan);
    const x = s.x + Math.cos(s.heading) * lx;
    const y = s.y + Math.sin(s.heading) * lx;
    if (!cam.inSight(x, y, LAMP.reach, 0)) return;
    const sink = s.sinking ? Math.min(1, this.sinkVisual / 5.5) : 0;
    this.lampSeed ??= Math.random() * 100; // each lantern flickers to its own time
    const flicker = 1 + LAMP.flicker * (Math.sin(time * 11 + this.lampSeed) * 0.6 + Math.sin(time * 23.7 + this.lampSeed * 3) * 0.4);
    const strength = LAMP.glow * (1 - sink) * flicker;
    if (strength <= 0.01) return;
    const p = cam.toScreen(x, y);
    const r = LAMP.reach * cam.scale;
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, `rgba(${LAMP_RGB}, ${strength})`);
    g.addColorStop(LAMP.heart / LAMP.reach, `rgba(${LAMP_RGB}, ${strength * 0.75})`);
    g.addColorStop(0.45, `rgba(${LAMP_RGB}, ${strength * 0.25})`);
    g.addColorStop(1, `rgba(${LAMP_RGB}, 0)`);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    ctx.restore();
  }

  /**
   * Foam at her bow, a wake from her whole breadth astern, as long as her way
   * makes it, and bubbles as she goes down.
   */
  #emit(dt, moving, fx) {
    const s = this.ship;
    const c = Math.cos(s.heading);
    const sn = Math.sin(s.heading);
    const speed = moving ? Math.max(0, s.speed + s.drawn) : 0;

    if (speed > 0.5 && !s.sinking) {
      const way = Math.min(1, speed / SHIP.maxSpeed);
      const aft = s.plan.lines.stern + WAKE_STERN; // just inside her transom
      const half = s.plan.halfWidth(aft);
      const bow = s.plan.lines.stem * BOW_WAVE.at;
      const cheek = s.plan.halfWidth(bow) + s.plan.beam * BOW_WAVE.off;
      this.wakeAcc += dt * (2 + speed * WAKE_DENSITY);
      while (this.wakeAcc >= 1) {
        this.wakeAcc -= 1;
        // Across her stern from quarter to quarter, the flecks off her quarters spreading
        // outward so the wake broadens as it falls astern.
        const u = rand(-1, 1);
        const out = u * WAKE_SPREAD + rand(-0.3, 0.3);
        const back = rand(0, 1.2);
        fx.emit({
          kind: 'foam',
          x: s.x + c * (aft - back) - sn * u * half,
          y: s.y + sn * (aft - back) + c * u * half,
          vx: -sn * out, vy: c * out,
          life: (WAKE_LIFE[0] + (WAKE_LIFE[1] - WAKE_LIFE[0]) * way) * rand(0.8, 1.1),
          size: rand(0.7, 1.1), endSize: 0.4, cols: FOAM,
        });
        // Her bow wave, rolling off each side of her stem now and then.
        if (Math.random() < 0.5) {
          const side = Math.random() < 0.5 ? -1 : 1;
          const off = 3 + speed * 0.15;
          fx.emit({
            kind: 'foam', x: s.x + c * bow - sn * side * cheek, y: s.y + sn * bow + c * side * cheek,
            vx: -sn * side * off - c * 2, vy: c * side * off - sn * 2,
            life: rand(1.6, 2.4), size: rand(0.5, 0.8), endSize: 0.3, cols: FOAM, drag: 0.6,
          });
        }
      }
    }

    // Bubbles while she goes down.
    if (s.sinking && Math.random() < dt * 30) {
      const along = rand(-0.5, 0.5) * s.plan.length * BUBBLES;
      const across = rand(-0.5, 0.5) * s.plan.beam * BUBBLES;
      fx.emit({
        kind: 'foam', x: s.x + c * along - sn * across, y: s.y + sn * along + c * across,
        vx: rand(-3, 3), vy: rand(-3, 3), life: rand(1, 2), size: rand(0.5, 0.9), endSize: rand(1, 1.6), cols: FOAM,
      });
    }
  }
}
