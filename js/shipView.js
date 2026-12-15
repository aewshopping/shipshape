// A ship on the battle map: drawn by ShipArt from above, shuddering when hit,
// lurching from her own broadsides, trailing foam, smoking when badly hurt,
// and going down when she founders.

import { ShipArt } from './shipArt.js';
import { rand } from './util.js';

export class ShipView {
  constructor(ship) {
    this.ship = ship;
    this.art = new ShipArt();
    this.roll = 0;          // sideways lurch from her own broadside, in world units
    this.rollVel = 0;
    this.shudder = 0;
    this.sinkVisual = 0;    // seconds since she began to founder (real time)
    this.wakeAcc = 0;
    this.smokeAcc = 0;
    this.gone = false;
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

  /** Draw her at `cam`'s scale (a very small scale draws her plainer). */
  draw(ctx, cam, time, dt) {
    if (this.gone) return;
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
    this.art.draw(ctx, s, { x: p.x, y: p.y, rot, s: cam.scale, time, dt, sink });
  }

  /** Foam at her bow and stern, smoke when she's hurt, bubbles as she goes down. */
  #emit(dt, moving, fx) {
    const s = this.ship;
    const c = Math.cos(s.heading);
    const sn = Math.sin(s.heading);
    const speed = moving ? s.speed : 0;

    if (speed > 0.5 && !s.sinking) {
      this.wakeAcc += dt * (8 + speed * 0.9);
      while (this.wakeAcc >= 1) {
        this.wakeAcc -= 1;
        fx.emit({
          kind: 'foam', x: s.x - c * 16 + rand(-1.5, 1.5), y: s.y - sn * 16 + rand(-1.5, 1.5),
          vx: rand(-1, 1), vy: rand(-1, 1), life: rand(2.2, 3.2), size: rand(4, 6), endSize: rand(9, 13),
          color: '#ffffff', alpha: 0.6, endAlpha: 0,
        });
        for (const side of [-1, 1]) {
          const out = 3 + speed * 0.15;
          fx.emit({
            kind: 'foam', x: s.x + c * 13 - sn * side * 4, y: s.y + sn * 13 + c * side * 4,
            vx: -sn * side * out - c * 2, vy: c * side * out - sn * 2,
            life: rand(1.6, 2.4), size: rand(2, 3), endSize: rand(5, 7),
            color: '#ffffff', alpha: 0.85, endAlpha: 0, drag: 0.6,
          });
        }
      }
    }

    // Smoke and fire as she fills and loses her guns.
    const hurt = Math.max(s.floodFrac, 1 - s.board.workingGuns / s.board.guns.length);
    if (hurt > 0.4 || s.sinking) {
      const heavy = hurt > 0.7 || s.sinking;
      this.smokeAcc += dt * (heavy ? 9 : 3.5);
      while (this.smokeAcc >= 1) {
        this.smokeAcc -= 1;
        const off = rand(-10, 6);
        const x = s.x + c * off + rand(-2, 2);
        const y = s.y + sn * off + rand(-2, 2);
        fx.emit({
          kind: 'puff', x, y, z: 4, vx: rand(-1.5, 1.5) - c * speed * 0.4, vy: rand(-1.5, 1.5) - sn * speed * 0.4, vz: rand(3, 6),
          life: rand(2, 3.4), size: rand(3, 5), endSize: rand(12, 18),
          color: heavy ? '#5d5550' : '#a39d97', alpha: heavy ? 0.9 : 0.75, endAlpha: 0, drag: 0.3, fadeIn: 0.2,
        });
        if (heavy && Math.random() < 0.5) {
          fx.emit({
            kind: 'spark', x, y, z: 4, vx: rand(-1, 1), vy: rand(-1, 1), vz: rand(2, 5),
            life: rand(0.4, 0.8), size: rand(2.5, 4), endSize: 1, color: '#ffb030', alpha: 1, endAlpha: 0,
          });
        }
      }
    }

    // Bubbles while she goes down.
    if (s.sinking && Math.random() < dt * 30) {
      fx.emit({
        kind: 'foam', x: s.x + rand(-14, 14) * c, y: s.y + rand(-14, 14) * sn,
        vx: rand(-3, 3), vy: rand(-3, 3), life: rand(1, 2), size: rand(2, 4), endSize: rand(7, 11),
        color: '#ffffff', alpha: 0.85, endAlpha: 0,
      });
    }
  }
}
