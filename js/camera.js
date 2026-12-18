// The lookout's glass: a flat top-down view of the sea. It keeps both ships
// (and where they can sail) in frame, easing as they move, and can be pulled
// in closer on one ship. A player can also pinch and drag to look about for
// himself; then the glass stays where he put it until he asks for it back.
// World x runs to the right and world y down the screen.

import { damp } from './util.js';
import { settleScale, nearestScale } from './pixels.js';

/** Seconds after the last pinch or wheel before the glass settles to a whole number of screen pixels a pixel of art. */
const SETTLE_AFTER = 0.25;

/** How close the glass is drawn: 1 frames both ships, more pulls in on one of them. */
export const VIEWS = [
  { name: 'Both ships', zoom: 1 },
  { name: 'Close in', zoom: 2.4 },
  { name: 'On deck', zoom: 5.5 },
];

export class CameraRig {
  constructor() {
    this.x = 0;              // the world point at the middle of the screen
    this.y = 0;
    this.scale = 1;          // pixels per world unit
    this.goal = { x: 0, y: 0, scale: 1 };
    this.viewIndex = 0;
    this.shakeAmount = 0;    // pixels
    this.shakeX = 0;
    this.shakeY = 0;
    this.w = 1;
    this.h = 1;
    this.manual = false;     // the player has panned or zoomed: stop framing for him
    this.bounds = null;      // the box last framed: looking about stays near it
    this.zoomHeld = 0;       // seconds before a pinched zoom settles
    this.dpr = 1;            // the screen's own pixels to a CSS pixel
  }

  get view() {
    return VIEWS[this.viewIndex];
  }

  /** The world point under the middle of the screen (for the sound of the guns). */
  get target() {
    return { x: this.x, y: this.y };
  }

  /** The telescope: back to framing the action if he's been looking about, else the next view. */
  cycleView() {
    if (this.manual) this.manual = false;
    else this.viewIndex = (this.viewIndex + 1) % VIEWS.length;
    return this.view;
  }

  /** Back to framing the action from far off (a new battle). */
  resetLook() {
    this.manual = false;
    this.viewIndex = 0;
  }

  /**
   * Farthest and closest the glass can be drawn, in pixels per world unit:
   * from the whole fight down to a sailor a few dozen pixels tall (closer
   * than that would only blow the pixels up).
   */
  get #limits() {
    return { min: this.h / 960, max: nearestScale(this.dpr) };
  }

  /**
   * The nearest scale to `s` that draws a pixel of art a whole number of
   * screen pixels across (or a whole fraction of one), so the pixel art is
   * crisp and even when the glass is still.
   */
  #settled(s) {
    const { min, max } = this.#limits;
    let want = settleScale(Math.min(max, s), this.dpr);
    if (want > max * 1.0001) want = max;
    return want < min * 0.999 ? settleScale(min * 1.5, this.dpr) : want;
  }

  /** Zoom by `factor` keeping the sea under the screen point (px, py) still. */
  zoomAt(factor, px, py) {
    const before = this.toWorld(px, py);
    const { min, max } = this.#limits;
    this.scale = Math.min(max, Math.max(min, this.scale * factor));
    this.zoomHeld = SETTLE_AFTER;
    const after = this.toWorld(px, py);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
    this.#hold();
  }

  /** Slide the view by (dx, dy) pixels, as if dragging the sea. */
  panBy(dx, dy) {
    this.x -= dx / this.scale;
    this.y -= dy / this.scale;
    this.#hold();
  }

  /** Keep the view where the player put it (but never far from the fight). */
  #hold() {
    this.manual = true;
    const b = this.bounds;
    if (b) {
      const m = 150; // world units he may look past the action
      this.x = Math.min(b.maxX + m, Math.max(b.minX - m, this.x));
      this.y = Math.min(b.maxY + m, Math.max(b.minY - m, this.y));
    }
    this.goal = { x: this.x, y: this.y, scale: this.zoomHeld > 0 ? this.scale : this.goal.scale };
  }

  setViewport(w, h) {
    this.w = w;
    this.h = h;
  }

  /**
   * Choose a centre and scale so the given world box ({minX,maxX,minY,maxY})
   * fits the screen inside the padding (in pixels). With the glass pulled in,
   * `focus` ({x, y}) is put in the middle instead, at a closer scale.
   */
  frame(box, { immediate = false, padTop = 90, padBottom = 110, padSide = 20, padLeft = padSide, padRight = padSide, focus = null } = {}) {
    this.bounds = box;
    if (this.manual) return;
    const usableW = Math.max(this.w * 0.45, this.w - padLeft - padRight);
    const usableH = Math.max(this.h * 0.4, this.h - padTop - padBottom);
    const halfW = Math.max(1, (box.maxX - box.minX) / 2);
    const halfH = Math.max(1, (box.maxY - box.minY) / 2);
    // Never so close that a ship fills the screen, nor so far that she's a speck.
    let scale = Math.min(usableW / (2 * halfW), usableH / (2 * halfH));
    scale = Math.min(this.h / 150, Math.max(this.h / 960, scale));
    const near = nearestScale(this.dpr);
    let cx = (box.minX + box.maxX) / 2;
    let cy = (box.minY + box.maxY) / 2;
    const zoom = this.view.zoom;
    if (zoom > 1 && focus) {
      scale = Math.min(scale * zoom, Math.min(this.w, this.h) / 40, near);
      cx = focus.x;
      cy = focus.y;
    }
    // Shift so the box sits in the middle of the unpadded area.
    this.goal.x = cx - (padLeft - padRight) / 2 / scale;
    this.goal.y = cy - (padTop - padBottom) / 2 / scale;
    this.goal.scale = this.#settled(scale);
    if (immediate) {
      this.x = this.goal.x;
      this.y = this.goal.y;
      this.scale = this.goal.scale;
    }
  }

  shake(amount) {
    this.shakeAmount = Math.min(6, this.shakeAmount + amount);
  }

  /** Ease toward the goal; the scale eases in proportion, so zooming feels even. */
  update(dt) {
    // Once the player stops pinching, ease onto the nearest whole pixel size.
    if (this.zoomHeld > 0) {
      this.zoomHeld -= dt;
      if (this.zoomHeld <= 0) this.goal.scale = this.#settled(this.scale);
    }
    const k = damp(3.2, dt);
    this.x += (this.goal.x - this.x) * k;
    this.y += (this.goal.y - this.y) * k;
    this.scale *= Math.exp(Math.log(this.goal.scale / this.scale) * k);
    this.shakeAmount *= Math.exp(-6 * dt);
    this.shakeX = (Math.random() - 0.5) * this.shakeAmount;
    this.shakeY = (Math.random() - 0.5) * this.shakeAmount;
  }

  /** True while the glass is still swinging toward its mark (so the picture must be redrawn). */
  get settling() {
    return Math.abs(this.goal.scale / this.scale - 1) > 0.002
      || Math.hypot(this.goal.x - this.x, this.goal.y - this.y) * this.scale > 0.3
      || this.shakeAmount > 0.05;
  }

  /** World point to screen pixels. */
  toScreen(x, y) {
    return {
      x: (x - this.x) * this.scale + this.w / 2 + this.shakeX,
      y: (y - this.y) * this.scale + this.h / 2 + this.shakeY,
    };
  }

  /** Screen pixels to a world point. */
  toWorld(px, py) {
    return {
      x: (px - this.w / 2 - this.shakeX) / this.scale + this.x,
      y: (py - this.h / 2 - this.shakeY) / this.scale + this.y,
    };
  }

  /**
   * Whether anything within `r` world units of (x, y), or `pad` screen pixels
   * further, could show on the screen: what can't needn't be drawn.
   */
  inSight(x, y, r, pad = 0) {
    const p = this.toScreen(x, y);
    const m = r * this.scale + pad;
    return p.x > -m && p.x < this.w + m && p.y > -m && p.y < this.h + m;
  }

  /** World units per screen pixel. */
  worldPerPixel() {
    return 1 / this.scale;
  }

  /** Set a 2D context to draw in world units (after its pixel ratio transform `dpr`). */
  apply(ctx, dpr) {
    const s = this.scale * dpr;
    ctx.setTransform(s, 0, 0, s, (this.w / 2 + this.shakeX - this.x * this.scale) * dpr, (this.h / 2 + this.shakeY - this.y * this.scale) * dpr);
  }
}
