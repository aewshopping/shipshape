// A ship on the battle map: drawn by ShipArt from above in pixel art, shuddering when hit,
// lurching from her own broadsides, trailing a wake as broad as her stern,
// and going down when she founders.

import { ShipArt } from './shipArt.js';
import { rand } from './util.js';
import { RAMPS as R } from './palette.js';
import { SHIP } from './config.js';
import { deckHalfWidth } from './shipboard.js';

// The colours of what she throws off, as it ages.
const FOAM = [R.white[5], R.white[5], R.sea[5], R.sea[4]];

// Her wake: foam thrown off right across her stern, `WAKE_STERN` units aft of her middle, about
// `WAKE_DENSITY` flecks for each unit she sails, spreading outward at `WAKE_SPREAD` units a second at
// her quarters. Each lasts from `WAKE_LIFE[0]` seconds when barely moving to `WAKE_LIFE[1]` at full
// speed, so the faster she goes the longer the wake she leaves astern.
const WAKE_STERN = -16;
const WAKE_DENSITY = 1.3;
const WAKE_SPREAD = 1.2;
const WAKE_LIFE = [0.8, 3.4];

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
  }

  /** A broadside kicks her the other way. */
  recoil(side) {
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
    if (this.gone) return;
    this.place = this.#placing(cam);
    if (this.#inSight(cam)) this.art.drawShadow(ctx, this.ship, this.place);
  }

  /**
   * Draw her at `cam`'s scale (a very small scale draws her plainer). Off the
   * screen she isn't drawn, but her picture still keeps up with her.
   */
  draw(ctx, cam, time, dt) {
    if (this.gone) return;
    const at = this.place ?? this.#placing(cam);
    this.place = null;
    if (this.#inSight(cam)) this.art.draw(ctx, this.ship, { ...at, time, dt });
    else this.art.keep(this.ship, { ...at, time, dt });
  }

  /**
   * Foam at her bow, a wake from her whole breadth astern, as long as her way
   * makes it, and bubbles as she goes down.
   */
  #emit(dt, moving, fx) {
    const s = this.ship;
    const c = Math.cos(s.heading);
    const sn = Math.sin(s.heading);
    const speed = moving ? s.speed : 0;

    if (speed > 0.5 && !s.sinking) {
      const way = Math.min(1, speed / SHIP.maxSpeed);
      const half = deckHalfWidth(WAKE_STERN);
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
          x: s.x + c * (WAKE_STERN - back) - sn * u * half,
          y: s.y + sn * (WAKE_STERN - back) + c * u * half,
          vx: -sn * out, vy: c * out,
          life: (WAKE_LIFE[0] + (WAKE_LIFE[1] - WAKE_LIFE[0]) * way) * rand(0.8, 1.1),
          size: rand(0.7, 1.1), endSize: 0.4, cols: FOAM,
        });
        // Her bow wave, rolling off each side of her stem now and then.
        if (Math.random() < 0.5) {
          const side = Math.random() < 0.5 ? -1 : 1;
          const off = 3 + speed * 0.15;
          fx.emit({
            kind: 'foam', x: s.x + c * 13 - sn * side * 4, y: s.y + sn * 13 + c * side * 4,
            vx: -sn * side * off - c * 2, vy: c * side * off - sn * 2,
            life: rand(1.6, 2.4), size: rand(0.5, 0.8), endSize: 0.3, cols: FOAM, drag: 0.6,
          });
        }
      }
    }

    // Bubbles while she goes down.
    if (s.sinking && Math.random() < dt * 30) {
      fx.emit({
        kind: 'foam', x: s.x + rand(-14, 14) * c, y: s.y + rand(-14, 14) * sn,
        vx: rand(-3, 3), vy: rand(-3, 3), life: rand(1, 2), size: rand(0.5, 0.9), endSize: rand(1, 1.6), cols: FOAM,
      });
    }
  }
}
