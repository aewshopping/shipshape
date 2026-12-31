// The lookout's glass: a flat top-down view of the sea. It keeps both ships
// (and where they can sail) in frame, easing as they move, or is trained on
// one ship, close in, and follows her wherever she sails. A player can also
// pinch and drag to look about for himself; then the glass stays where he put
// it. Pinching doesn't take it off a ship it follows; dragging the sea does.
// For a captain taking his turn it's laid on his ship as close as he last had it.
// Drawn back past the art's furthest it shows the battle on a chart (`charting`, chartView.js), out to the whole map.
// World x runs to the right and world y down the screen.

import { MAP } from './config.js';
import { damp } from './util.js';
import { settleScale, nearestScale } from './pixels.js';

/** Seconds after the last pinch or wheel before the glass settles to a whole number of screen pixels a pixel of art. */
const SETTLE_AFTER = 0.25;

/** World units across the view when the glass is first trained on a ship: her length and a little sea either side. */
const DETAIL_SPAN = 46;

/** World units up the screen at the furthest the glass draws back of itself to frame the action: the player may go further. */
const FRAMED = 960;
/** How much nearer than the whole of the map the art's still drawn, as a share of that scale: any further out it's a chart, so it's one only with nearly all the map in sight (the owner's). */
const NEARLY_ALL = 1.2;
/** How far past that the glass must be drawn, as a share of its scale, before it's the chart. */
const CHART_AT = 0.95;
/** Drawn right back on the chart: units left to see past the map's edge, and pixels of the screen under the cards at the top and the buttons at the bottom. */
const WHOLE = { past: 32, top: 64, bottom: 136 };
/** Units past the edge of the map the player may look. */
const LOOK_PAST = 60;

export class CameraRig {
  constructor() {
    this.x = 0;              // the world point at the middle of the screen
    this.y = 0;
    this.scale = 1;          // pixels per world unit
    this.goal = { x: 0, y: 0, scale: 1 };
    this.follow = null;      // the ship the glass is trained on, if any
    this.followScale = null; // how close it's drawn on her (the player may pinch it nearer or further)
    this.followAt = null;    // where she was at the last look, to carry the view along with her
    this.laid = null;        // { ship, scale } the glass is laid on for a captain's turn, until he looks about or the ships sail
    this.pad = { dx: 0, dy: 0 }; // pixels the clear sea's middle lies off the screen's (the panels at top and bottom)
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

  /** The world point under the middle of the screen (for the sound of the guns). */
  get target() {
    return { x: this.x, y: this.y };
  }

  /**
   * Train the glass on `ship` and follow her. Moving from one ship to another
   * keeps the zoom the player chose; trained afresh, it closes in to show her
   * in detail (`track` works out how close for the screen).
   */
  watch(ship) {
    if (!this.follow) this.followScale = null;
    this.laid = null;
    this.follow = ship;
    this.followAt = { x: ship.x, y: ship.y };
    this.manual = false;
  }

  /** Take the glass off the ship it follows, and leave it where it is for the player to look about. */
  unwatch() {
    this.follow = null;
    this.followAt = null;
    this.manual = true;
    this.goal = { x: this.goal.x, y: this.goal.y, scale: this.goal.scale };
  }

  /** How closely the player has the glass drawn: what it's settling to, not where it is on the way there. */
  get zoom() {
    if (this.zoomHeld > 0) return this.scale;
    return this.follow ? this.followScale ?? this.goal.scale : this.laid?.scale ?? this.goal.scale;
  }

  /**
   * Lay the glass on `ship` at once, at `scale`: following her (`follow`), or resting there until the player looks
   * about for himself or it's let go (`release`). `frame` or `track` then brings her to the middle of the clear sea.
   */
  layOn(ship, scale, follow = false) {
    this.resetLook();
    this.zoomHeld = 0;
    const s = this.#settled(scale);
    if (follow) {
      this.watch(ship);
      this.followScale = s;
    } else {
      this.laid = { ship, scale: s };
    }
    this.goal = { x: ship.x, y: ship.y, scale: s };
    this.x = ship.x;
    this.y = ship.y;
    this.scale = s;
  }

  /** The captain's turn is over: back to framing the action, unless he looked about or the glass follows a ship. */
  release() {
    this.laid = null;
  }

  /** Back to framing the action from far off (a new battle). */
  resetLook() {
    this.laid = null;
    this.manual = false;
    this.follow = null;
    this.followAt = null;
    this.followScale = null;
  }

  /**
   * Farthest and closest the glass can be drawn, in pixels per world unit:
   * from the whole of the map (`min`), on the chart, down to a sailor a few dozen
   * pixels tall (closer than that would only blow the pixels up); and the furthest the art is drawn (`far`).
   */
  get #limits() {
    const side = 2 * (MAP.half + WHOLE.past), min = Math.min(this.h / FRAMED, this.w / side, Math.max(this.h * 0.6, this.h - WHOLE.top - WHOLE.bottom) / side);
    return { min, far: Math.min(this.h / FRAMED, min * NEARLY_ALL), max: nearestScale(this.dpr) };
  }

  /** Whether it's drawn back so far that the battle is shown on a chart. */
  get charting() {
    return this.scale < this.#limits.far * CHART_AT;
  }

  /**
   * The nearest scale to `s` that draws a pixel of art a whole number of
   * screen pixels across (or a whole fraction of one), so the pixel art is
   * crisp and even when the glass is still. On the chart, any will do.
   */
  #settled(s) {
    const { min: least, far: min, max } = this.#limits;
    if (s < min * CHART_AT) return Math.max(least, s);
    let want = settleScale(Math.min(max, s), this.dpr);
    if (want > max * 1.0001) want = max;
    for (let k = 1.1; want < min * 0.999; k *= 1.1) want = settleScale(min * k, this.dpr); // (the next one nearer, so letting go never turns it to a chart)
    return want;
  }

  /**
   * Zoom by `factor` keeping the sea under the screen point (px, py) still;
   * or, following a ship, keeping her still, and still following her.
   */
  zoomAt(factor, px, py) {
    if (this.follow) {
      const p = this.toScreen(this.follow.x, this.follow.y);
      px = p.x;
      py = p.y;
    }
    const before = this.toWorld(px, py);
    const { min, max } = this.#limits;
    this.scale = Math.min(max, Math.max(min, this.scale * factor));
    this.zoomHeld = SETTLE_AFTER;
    const after = this.toWorld(px, py);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
    if (this.follow) {
      this.followScale = this.scale;
      this.goal.scale = this.scale;
    } else {
      this.#hold();
    }
  }

  /**
   * Slide the view by (dx, dy) pixels, as if dragging the sea. Dragging takes
   * the glass off a ship it follows; the drift of two fingers' middle as they
   * pinch (`pinch`) doesn't.
   */
  panBy(dx, dy, pinch = false) {
    if (this.follow) {
      if (pinch) return;
      this.unwatch();
    }
    this.x -= dx / this.scale;
    this.y -= dy / this.scale;
    this.#hold();
  }

  /** Keep the view where the player put it: anywhere on the map, or near the fight wherever that is. */
  #hold() {
    this.manual = true;
    this.laid = null;
    const b = this.bounds;
    if (b) {
      const m = 150; // world units he may look past the action
      const edge = MAP.half + LOOK_PAST;
      this.x = Math.min(Math.max(b.maxX + m, edge), Math.max(Math.min(b.minX - m, -edge), this.x));
      this.y = Math.min(Math.max(b.maxY + m, edge), Math.max(Math.min(b.minY - m, -edge), this.y));
    }
    this.goal = { x: this.x, y: this.y, scale: this.zoomHeld > 0 ? this.scale : this.goal.scale };
    // On the chart, whichever way the whole of the map fits the screen it settles in the middle of it, clear of the cards and buttons.
    if (!this.charting) return;
    const side = 2 * MAP.half * this.scale, spare = this.h - side, covered = WHOLE.top + WHOLE.bottom;
    if (side <= this.w) this.goal.x = 0;
    if (spare > 0) this.goal.y = (this.h / 2 - side / 2 - (spare < covered ? (spare * WHOLE.top) / covered : WHOLE.top + (spare - covered) / 2)) / this.scale;
  }

  /**
   * Following a ship: keep her in the middle of the clear sea between the
   * panels (the padding, in pixels, as for `frame`), the first time at a
   * scale that shows her whole with a little sea either side. `box` is the
   * action, which looking about afterwards stays near.
   */
  track(box, { padTop = 90, padBottom = 110, padSide = 20, padLeft = padSide, padRight = padSide } = {}) {
    this.bounds = box;
    this.pad = { dx: (padLeft - padRight) / 2, dy: (padTop - padBottom) / 2 };
    if (this.followScale == null) {
      // Mostly by the width: she lies more often across the screen than up it.
      const clear = Math.min(this.w - padLeft - padRight, (this.h - padTop - padBottom) * 1.25);
      this.followScale = this.#settled(Math.max(this.w * 0.45, clear) / DETAIL_SPAN);
    }
    if (this.zoomHeld <= 0) this.goal.scale = this.followScale;
  }

  setViewport(w, h) {
    this.w = w;
    this.h = h;
  }

  /**
   * Choose a centre and scale so the given world box ({minX,maxX,minY,maxY})
   * fits the screen inside the padding (in pixels). Laid on a ship for her captain's turn, the glass stays on
   * her, but for a choice of ships he must see (`choosing`).
   */
  frame(box, { immediate = false, choosing = false, padTop = 90, padBottom = 110, padSide = 20, padLeft = padSide, padRight = padSide } = {}) {
    this.bounds = box;
    if (this.manual || this.follow) return;
    if (this.laid && !choosing) {
      const { ship, scale } = this.laid;
      this.goal = { x: ship.x - (padLeft - padRight) / 2 / scale, y: ship.y - (padTop - padBottom) / 2 / scale, scale };
      if (immediate) Object.assign(this, this.goal);
      return;
    }
    const usableW = Math.max(this.w * 0.45, this.w - padLeft - padRight);
    const usableH = Math.max(this.h * 0.4, this.h - padTop - padBottom);
    const halfW = Math.max(1, (box.maxX - box.minX) / 2);
    const halfH = Math.max(1, (box.maxY - box.minY) / 2);
    // Never so close that a ship fills the screen, nor so far that she's a speck.
    let scale = Math.min(usableW / (2 * halfW), usableH / (2 * halfH));
    scale = Math.min(this.h / 150, Math.max(this.h / FRAMED, scale));
    const cx = (box.minX + box.maxX) / 2;
    const cy = (box.minY + box.maxY) / 2;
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
      if (this.zoomHeld <= 0) {
        this.goal.scale = this.#settled(this.scale);
        if (this.follow) this.followScale = this.goal.scale;
      }
    }
    if (this.follow) {
      // Carried along with her as she sails, so she never lags behind; the easing only brings her to the middle.
      const s = this.follow;
      this.x += s.x - this.followAt.x;
      this.y += s.y - this.followAt.y;
      this.followAt = { x: s.x, y: s.y };
      this.goal.x = s.x - this.pad.dx / this.goal.scale;
      this.goal.y = s.y - this.pad.dy / this.goal.scale;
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
