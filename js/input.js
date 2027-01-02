// Pointer input on the battle map. Works with mouse, pen and touch via
// Pointer Events.
//
// * Drag the ghost ship's ring to plot the course (while planning).
// * Tap open sea to send the ghost toward that point (while planning).
// * Tap a ship to take her in hand, or to show her on her side's card.
// * Drag the sea with one finger (or the mouse) to look about.
// * Pinch with two fingers to zoom in or out, moving them together to pan;
//   the mouse wheel zooms too.
//
// Plotting is reported in world space; looking about in screen pixels.

/** How far (pixels) a finger may wander before a tap becomes a drag. */
const TAP_SLOP = 8;
/** ...and how far on a ghost that a tap may choose a ship beneath: less, as there he may be moving her only a little. */
const STILL = 4;

export class PlanInput {
  /**
   * @param {HTMLElement} el
   * @param {object} h handlers
   * @param {() => boolean} h.enabled may the course be plotted now?
   * @param {() => boolean} h.canLook may the view be panned and zoomed now?
   * @param {(cx:number, cy:number) => {x:number,y:number}|null} h.pick screen -> world point on the sea
   * @param {(cx:number, cy:number, world:{x:number,y:number}) => {kind:string, offset?:{x:number,y:number}, taps?:boolean}|null} h.grab `taps`: pressed and let go without moving, it's a tap
   * @param {(cx:number, cy:number) => boolean} h.hover is the pointer over something grabbable?
   * @param {(cx:number, cy:number) => boolean} [h.tap] a tap: true if it fell on a ship (and was dealt with)
   * @param {(kind:string, p:{x:number,y:number}) => void} h.onDrag target point in world
   * @param {(kind:string) => void} h.onStart
   * @param {() => void} h.onEnd
   * @param {() => void} h.onCancel a plot abandoned (a second finger came down): put the course back
   * @param {(dx:number, dy:number, pinch:boolean) => void} h.onPan the view dragged by (dx, dy) pixels (`pinch`: the drift of two fingers pinching)
   * @param {(factor:number, cx:number, cy:number) => void} h.onZoom zoom by `factor` about a screen point
   * @param {() => void} h.onLookEnd a pan or zoom is finished
   */
  constructor(el, h) {
    this.el = el;
    this.h = h;
    this.pointers = new Map(); // id -> {x, y} of each finger (or the mouse) on the map
    this.mode = null;          // 'plot' | 'tap' | 'pan' | 'pinch' | null
    this.kind = null;
    this.offset = { x: 0, y: 0 };
    this.start = null;         // where a tap began, or a plot that may yet be one
    this.taps = false;         // whether the plot begun may yet be one
    this.pinch = null;         // {d, mx, my}: the fingers' spread and middle, last move

    el.addEventListener('pointerdown', (e) => this.#down(e));
    el.addEventListener('pointermove', (e) => this.#move(e));
    el.addEventListener('pointerup', (e) => this.#up(e, false));
    el.addEventListener('pointercancel', (e) => this.#up(e, true));
    el.addEventListener('lostpointercapture', (e) => this.#up(e, true));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => this.#wheel(e), { passive: false });
  }

  /** True while a finger (or the mouse button) is down on the map. */
  get active() {
    return this.pointers.size > 0;
  }

  #local(e) {
    const r = this.el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  /** The spread of the first two fingers and the point midway between them. */
  #spread() {
    const [a, b] = [...this.pointers.values()];
    return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
  }

  #down(e) {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    const plot = this.h.enabled();
    const look = this.h.canLook();
    if (!plot && !look) return;
    const p = this.#local(e);
    if (this.pointers.size >= 2) return; // a third finger: ignore it
    e.preventDefault();
    this.pointers.set(e.pointerId, p);
    try { this.el.setPointerCapture(e.pointerId); } catch { /* ignore */ }

    if (this.pointers.size === 2) {
      // A second finger: whatever the first was doing, this is a pinch now.
      if (!look) return;
      if (this.mode === 'plot') this.#endPlot(true);
      this.mode = 'pinch';
      this.pinch = this.#spread();
      return;
    }

    // One finger (or the mouse). The left button on the ghost plots; anything
    // else waits to see whether it's a tap or a drag.
    const world = this.h.pick(p.x, p.y);
    const g = plot && world && (e.pointerType !== 'mouse' || e.button === 0) ? this.h.grab(p.x, p.y, world) : null;
    if (g && g.kind === 'ghost') {
      this.mode = 'plot';
      this.kind = g.kind;
      this.offset = g.offset || { x: 0, y: 0 };
      this.start = { ...p, button: 0 };
      this.taps = !!g.taps;
      this.el.classList.add('grabbing');
      this.h.onStart(this.kind);
      if (!this.taps) this.h.onDrag(this.kind, { x: world.x + this.offset.x, y: world.y + this.offset.y }); // (nothing's plotted by what may yet be a tap)
    } else {
      this.mode = 'tap';
      this.start = { ...p, button: e.pointerType === 'mouse' ? e.button : 0 };
    }
  }

  #move(e) {
    if (!this.pointers.has(e.pointerId)) {
      if (e.pointerType === 'mouse' && !this.active && this.h.enabled()) {
        const p = this.#local(e);
        this.el.style.cursor = this.h.hover(p.x, p.y) ? 'grab' : '';
      }
      return;
    }
    e.preventDefault();
    const p = this.#local(e);
    const last = this.pointers.get(e.pointerId);
    this.pointers.set(e.pointerId, p);
    switch (this.mode) {
      case 'plot': {
        if (Math.hypot(p.x - this.start.x, p.y - this.start.y) > STILL) this.taps = false;
        const world = this.h.pick(p.x, p.y);
        if (world && !this.taps) this.h.onDrag(this.kind, { x: world.x + this.offset.x, y: world.y + this.offset.y });
        break;
      }
      case 'tap':
        if (Math.hypot(p.x - this.start.x, p.y - this.start.y) > TAP_SLOP && this.h.canLook()) {
          this.mode = 'pan';
          this.el.classList.add('grabbing');
          this.h.onPan(p.x - this.start.x, p.y - this.start.y);
        }
        break;
      case 'pan':
        this.h.onPan(p.x - last.x, p.y - last.y);
        break;
      case 'pinch': {
        const s = this.#spread();
        this.h.onPan(s.mx - this.pinch.mx, s.my - this.pinch.my, true);
        this.h.onZoom(s.d / this.pinch.d, s.mx, s.my);
        this.pinch = s;
        break;
      }
      default:
        break;
    }
  }

  #up(e, cancelled) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    const mode = this.mode;
    if (mode === 'pinch') {
      // One finger left: carry on panning with it.
      if (this.pointers.size === 1) {
        this.mode = 'pan';
        return;
      }
    }
    if (this.pointers.size) return;
    this.mode = null;
    this.el.classList.remove('grabbing');
    if (mode === 'plot') {
      const tapped = this.taps && !cancelled;
      this.#endPlot(tapped);
      if (tapped) this.h.tap?.(this.start.x, this.start.y);
    } else if (mode === 'pan' || mode === 'pinch') this.h.onLookEnd();
    else if (mode === 'tap' && !cancelled && this.start.button === 0 && this.h.tap?.(this.start.x, this.start.y)) {
      // A tap on a ship: dealt with.
    } else if (mode === 'tap' && !cancelled && this.start.button === 0 && this.h.enabled()) {
      // A tap on open sea: send the ghost toward it.
      const world = this.h.pick(this.start.x, this.start.y);
      if (world) {
        this.h.onStart('sea');
        this.h.onDrag('sea', world);
        this.h.onEnd();
      }
    }
  }

  #endPlot(abandon) {
    this.kind = null;
    this.el.classList.remove('grabbing');
    if (abandon) this.h.onCancel();
    this.h.onEnd();
  }

  #wheel(e) {
    if (!this.h.canLook()) return;
    e.preventDefault();
    const p = this.#local(e);
    // A notch of the wheel is about 100 pixels; trackpads send many small ones.
    const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    this.h.onZoom(Math.exp(-dy * 0.0015), p.x, p.y);
    this.h.onLookEnd();
  }

  /** Drop whatever is in hand (a new battle, or the handover screen coming up). */
  cancel() {
    for (const id of this.pointers.keys()) {
      try { this.el.releasePointerCapture(id); } catch { /* ignore */ }
    }
    this.pointers.clear();
    const mode = this.mode;
    this.mode = null;
    this.el.classList.remove('grabbing');
    if (mode === 'plot') this.#endPlot(false);
  }
}
