// A ship on the battle map: drawn by ShipArt from above in pixel art, shuddering when hit,
// lurching from her own broadsides, trailing a wake as broad as her stern,
// and going down when she founders.

import { ShipArt } from './shipArt.js';
import { rand } from './util.js';
import { RAMPS as R, DAY, onRelight } from './palette.js';
import { lanternX } from './sprites.js';
import { SHIP } from './config.js';
import { ART_UNIT, MEN_AT, freshContext, hash, snapper } from './pixels.js';
import { shaded } from './shadows.js';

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

/** A lamp's light on what's about it, `reach` units out from a point of the world. */
function glow(ctx, cam, x, y, reach, strength) {
  const p = cam.toScreen(x, y);
  const r = reach * cam.scale;
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
  g.addColorStop(0, `rgba(${LAMP_RGB}, ${strength})`);
  g.addColorStop(LAMP.heart / reach, `rgba(${LAMP_RGB}, ${strength * 0.75})`);
  g.addColorStop(0.45, `rgba(${LAMP_RGB}, ${strength * 0.25})`);
  g.addColorStop(1, `rgba(${LAMP_RGB}, 0)`);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
  ctx.restore();
}

/** A lamp that burns ashore (`Land.lamps`): its light on the ground about it, and its flame, hung `up` units over it. */
export function drawLamp(ctx, cam, time, { x, y, up, reach }) {
  if (!cam.inSight(x, y, reach, 0)) return;
  const seed = x * 3.7 + y, flicker = 1 + LAMP.flicker * (Math.sin(time * 9 + seed) * 0.6 + Math.sin(time * 21.3 + seed * 3) * 0.4);
  glow(ctx, cam, x, y, reach, LAMP.glow * flicker);
  const snap = snapper(ctx), s = cam.toScreen(x, y), p = cam.scale / ART_UNIT, side = Math.max(1, 2 * p);
  ctx.fillStyle = DAY.gold[3];
  ctx.fillRect(snap(s.x), snap(s.y - up * 0.35 * cam.scale) - snap(p), snap(side), snap(side));
}

/**
 * With the glass drawn back there may be thirty ships in sight, and each is some hundreds of stamps: planking, holes, guns,
 * every man a dot, a rig mast by mast. Hardly any of it stirs from one frame to the next, not by as much as the eye can see from up there. So
 * she's painted on a canvas of her own, and that's stamped whole until she has something new to show. A man walks a pixel or so of
 * the screen in `step` seconds with a pixel of art to one of the screen's, and in longer the further out the glass, so that's how
 * often she's painted: never oftener than every `beat[0]` seconds, nor seldomer than `beat[1]`. Flames are quicker: `flame` for `step`, and at
 * most `hot` seconds. As she swings between times her picture is turned with her, up to `swing` pixels at her stem and stern.
 * She's always painted at the size she's seen at, so she's as crisp as ever; only while the
 * glass is being drawn in or out, and for up to `settle` seconds after, is her picture stretched, up to `stretch` times. Each ship has her own
 * share of both, and her own moment to be painted: all painted in one frame, they'd hold it up, and the next lot too. It's never less than `least`
 * pixels in all: a browser may keep a smaller canvas off the graphics chip, and all that's stamped on it must then be fetched
 * back. More than `loose` times what she needs, it's cut down; not used for `idle` seconds, it's emptied. Close enough in for her men to be more than dots (`MEN_AT`), she's always drawn afresh: there are fewer
 * ships in sight, there's more of each to see stir, and pictures so big save nothing.
 */
const FAR = { step: 0.09, beat: [0.06, 0.25], flame: 0.06, hot: 0.125, swing: 6, stretch: 1.12, settle: 0.15, least: 66000, loose: 1.6, idle: 4 };

class FarPicture {
  constructor(ship) {
    this.ship = ship;
    this.cv = null;
    this.rx = 0;           // half the width and height of her picture, at the canvas's upper left; her shadow lies below it
    this.ry = 0;
    this.at = null;        // how she was last painted: { rot, s, pr }
    this.beat = 0;         // how long that will serve, in seconds, and when she's to be painted again
    this.due = 0;
    this.used = 0;
    this.owed = 0;         // seconds gone by since, for her guns' training and the like
    this.scale = 0;        // the glass's scale a frame ago, and when it was last drawn in or out
    this.zoomed = 0;
    this.lot = hash(ship.id, 1, 3); // her own share (0 to 1) of what's spread among the ships, so they're never all painted in one frame
    this.shade = null;     // how far about her her shadow lies, if it's in the picture: closer in it's laid as ever, to keep the canvas small
  }

  /** How far she has swung since she was painted, in radians. */
  #swung(rot) {
    return Math.atan2(Math.sin(rot - this.at.rot), Math.cos(rot - this.at.rot));
  }

  /** Paint her again if it's time: `place` where she's drawn (`ShipView`), on a map of `pr` pixels to a CSS pixel. False if there's no canvas memory to paint her in. */
  ready(art, place, pr, time) {
    const { ship, at } = this;
    if (this.scale !== place.s) this.zoomed = time;
    this.scale = place.s;
    this.used = time;
    if (at && at.pr === pr && this.cv.width) {
      const k = place.s / at.s;
      const stretch = 1 + (FAR.stretch - 1) * (0.4 + 0.6 * this.lot);
      const right = k === 1 || (k < stretch && k > 1 / stretch && time >= this.zoomed && time - this.zoomed <= FAR.settle * this.lot);
      if (right && time < this.due && time >= this.due - this.beat && Math.abs(this.#swung(place.rot)) * ship.plan.radius * place.s * pr < FAR.swing) return true;
    }
    const d = (place.s * pr) / ART_UNIT;
    const shade = d < 1;
    const { rx, ry } = ShipArt.reach(ship, d, place.rot);
    const w = rx * 2;
    const h = Math.max(ry * (shade ? 4 : 2), Math.ceil(FAR.least / w));
    this.cv ??= freshContext(w, h)?.canvas;
    if (!this.cv) return false;
    const cv = this.cv;
    const g = cv.getContext('2d');
    if (cv.width < w || cv.height < h || cv.width * cv.height > w * h * FAR.loose) {
      cv.width = w;
      cv.height = h;
    } else {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
    }
    this.rx = rx;
    this.ry = ry;
    const beat = Math.min(FAR.beat[1], Math.max(FAR.beat[0], FAR.step / d));
    this.beat = ship.board.blaze?.alight ? Math.min(FAR.hot, Math.max(FAR.beat[0], FAR.flame / d)) : beat;
    this.due = time + this.beat * (at?.s === place.s && time < this.due + this.beat ? 1 : this.lot); // (at a new size, or just come into sight, each at a moment of her own)
    this.at = { rot: place.rot, s: place.s, pr };
    g.setTransform(pr, 0, 0, pr, 0, 0);
    this.shade = shade ? art.drawShadow(g, ship, { ...place, x: rx / pr, y: (ry * 3) / pr, told: false }) : null;
    art.draw(g, ship, { ...place, x: rx / pr, y: ry / pr, time, dt: this.owed, mark: false });
    this.owed = 0;
    return true;
  }

  /** Stamp her, or her `shadow` (false if it isn't in the picture), with her middle at (x, y). */
  stamp(ctx, { x, y, s, rot }, shadow = false) {
    const { rx, ry, at } = this;
    if (shadow && !this.shade) return false;
    const m = ctx.getTransform();
    const k = s / at.s;
    const X = Math.round(x * m.a + m.e);
    const Y = Math.round(y * m.d + m.f);
    if (shadow) shaded(X, Y, this.shade.rx * k + FAR.swing, this.shade.ry * k + FAR.swing);
    const swung = this.#swung(rot);
    const turned = Math.abs(swung) * this.ship.plan.radius * s * at.pr >= 0.5; // (by less than half a pixel, she's as well left as she is)
    if (turned) ctx.setTransform(Math.cos(swung), Math.sin(swung), -Math.sin(swung), Math.cos(swung), X, Y);
    else ctx.setTransform(1, 0, 0, 1, X, Y);
    ctx.imageSmoothingEnabled = k !== 1;
    ctx.drawImage(this.cv, 0, shadow ? ry * 2 : 0, rx * 2, ry * 2, -rx * k, -ry * k, rx * 2 * k, ry * 2 * k);
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(m);
    return true;
  }

  /** Not wanted this frame: let go of its pixels, once it hasn't been for a while. */
  rest(time) {
    this.owed = 0;
    if (!this.cv?.width || time - this.used < FAR.idle) return;
    this.cv.width = this.cv.height = 0;
    this.at = null;
  }
}

export class ShipView {
  constructor(ship) {
    this.ship = ship;
    this.art = new ShipArt();
    this.far = new FarPicture(ship); // how she's shown from far off
    this.roll = 0;          // sideways lurch from her own broadside, in world units
    this.rollVel = 0;
    this.shudder = 0;
    this.sinkVisual = 0;    // seconds since she began to founder (real time)
    this.wakeAcc = 0;
    this.gone = ship.escaped; // (one still to come)
    this.place = null;      // where she's drawn this frame, worked out with her shadow
    this.auto = false;      // left to her captain, as her enemy may know it: a mark beside her far-off flag
    this.hidden = false;    // not to be seen at all (the enemy deploying, unseen)
  }

  /** A broadside kicks her the other way (her bow guns, firing along her keel, don't roll her). */
  recoil(side) {
    if (this.ship.fort || (side !== 'port' && side !== 'starboard')) return; // (a battery's walls stand fast)
    this.rollVel += (side === 'starboard' ? -1 : 1) * 3.2;
  }

  /** A blow shakes her (never a battery: it's built on the ground). */
  hit() {
    if (this.ship.fort) return;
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

  /** Her shadow on the water (every ship's is drawn before any ship), at the clock's `time`. */
  drawShadow(ctx, cam, time) {
    if (this.gone || this.hidden) return;
    this.place = this.#placing(cam);
    if (!this.#inSight(cam)) return;
    if (time !== undefined && this.#fromFar(ctx, time) && this.far.stamp(ctx, this.place, true)) return;
    this.art.drawShadow(ctx, this.ship, this.place);
  }

  /** Whether she's stamped from her far-off picture this frame, and that picture made ready. (Not going down, when all of her changes, nor with no canvas memory for one.) */
  #fromFar(ctx, time) {
    const pr = Math.abs(ctx.getTransform().a) || 1;
    if ((this.place.s * pr) / ART_UNIT >= MEN_AT || this.ship.sinking || this.ship.isBoat) return false; // (a boat's soon drawn, and not for long)
    return this.far.ready(this.art, this.place, pr, time);
  }

  /**
   * Draw her at `cam`'s scale (far out, from a picture of her: `FarPicture`). Off the
   * screen she isn't drawn, but her picture still keeps up with her.
   */
  draw(ctx, cam, time, dt) {
    if (this.gone) {
      this.far.rest(Infinity);
      return;
    }
    if (this.hidden) {
      this.place = null;
      return;
    }
    const at = this.place ??= this.#placing(cam);
    if (!this.#inSight(cam)) {
      this.far.rest(time);
      this.art.keep(this.ship, { ...at, time, dt });
    } else if (this.#fromFar(ctx, time)) {
      this.far.owed += dt;
      this.far.stamp(ctx, at);
      this.art.moved(ctx, this.ship, at);
      this.art.drawMark(ctx, this.ship, { ...at, auto: this.auto });
    } else {
      this.far.rest(time);
      this.art.draw(ctx, this.ship, { ...at, time, dt, auto: this.auto, mark: !this.ship.isBoat });
    }
    this.place = null;
  }

  /** She isn't drawn this frame, the battle being shown on a chart: her picture keeps up with her all the same. */
  keep(cam, time, dt) {
    if (this.gone || this.hidden) return;
    this.far.rest(time);
    this.art.keep(this.ship, { ...this.#placing(cam), time, dt });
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
    // A battery's light is its furnaces' fires, if it has any.
    if (this.ship.fort) for (const f of this.ship.board.furnaces) if (f.working) this.#lamp(ctx, cam, time, f.x, f.y);
    if (!this.ship.fort) this.#lamp(ctx, cam, time, lanternX(this.ship.plan), 0);
  }

  /** The light of a lamp, or a fire, at (`lx`, `ly`) in her own frame. */
  #lamp(ctx, cam, time, lx, ly) {
    if (this.gone || this.hidden || this.ship.plan.open) return; // an open boat carries no lantern
    const s = this.ship;
    const x = s.x + Math.cos(s.heading) * lx - Math.sin(s.heading) * ly;
    const y = s.y + Math.sin(s.heading) * lx + Math.cos(s.heading) * ly;
    if (!cam.inSight(x, y, LAMP.reach, 0)) return;
    const sink = s.sinking ? Math.min(1, this.sinkVisual / 5.5) : 0;
    this.lampSeed ??= Math.random() * 100; // each lantern flickers to its own time
    const flicker = 1 + LAMP.flicker * (Math.sin(time * 11 + this.lampSeed) * 0.6 + Math.sin(time * 23.7 + this.lampSeed * 3) * 0.4);
    const strength = LAMP.glow * (1 - sink) * flicker;
    if (strength <= 0.01) return;
    glow(ctx, cam, x, y, LAMP.reach, strength);
  }

  /**
   * Foam at her bow, a wake from her whole breadth astern, as long as her way
   * makes it, and bubbles as she goes down.
   */
  #emit(dt, moving, fx) {
    const s = this.ship;
    const c = Math.cos(s.heading);
    const sn = Math.sin(s.heading);
    const speed = moving ? Math.max(0, s.speed + (s.drawn ?? 0)) : 0;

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
