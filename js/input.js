// Pointer input for plotting a course. Works with mouse, pen and touch via
// Pointer Events. Dragging the ghost's ring keeps the grab offset; touching
// anywhere else on the sea moves the end point straight to the finger.

export class PlanInput {
  /**
   * @param {HTMLElement} el
   * @param {object} h handlers
   * @param {() => boolean} h.enabled
   * @param {(cx:number, cy:number) => {x:number,y:number}|null} h.pick screen -> world ground point
   * @param {() => {x:number,y:number,r:number}|null} h.handle handle position/radius in CSS px
   * @param {() => {x:number,y:number}|null} h.handleWorld handle position in world
   * @param {(p:{x:number,y:number}) => void} h.onDrag target point in world
   * @param {() => void} h.onStart
   * @param {() => void} h.onEnd
   */
  constructor(el, h) {
    this.el = el;
    this.h = h;
    this.pointerId = null;
    this.offset = { x: 0, y: 0 };

    el.addEventListener('pointerdown', (e) => this.#down(e));
    el.addEventListener('pointermove', (e) => this.#move(e));
    el.addEventListener('pointerup', (e) => this.#up(e));
    el.addEventListener('pointercancel', (e) => this.#up(e));
    el.addEventListener('lostpointercapture', (e) => this.#up(e));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  get active() {
    return this.pointerId !== null;
  }

  #local(e) {
    const r = this.el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  #down(e) {
    if (this.pointerId !== null || !this.h.enabled()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const p = this.#local(e);
    const world = this.h.pick(p.x, p.y);
    if (!world) return;
    e.preventDefault();
    this.pointerId = e.pointerId;
    try { this.el.setPointerCapture(e.pointerId); } catch { /* ignore */ }

    const handle = this.h.handle();
    const hw = this.h.handleWorld();
    const grabbed = handle && hw && Math.hypot(p.x - handle.x, p.y - handle.y) <= handle.r + 16;
    this.offset = grabbed ? { x: hw.x - world.x, y: hw.y - world.y } : { x: 0, y: 0 };
    this.el.classList.add('grabbing');
    this.h.onStart();
    this.h.onDrag({ x: world.x + this.offset.x, y: world.y + this.offset.y });
  }

  #move(e) {
    if (e.pointerId !== this.pointerId) {
      // Hover feedback for mice.
      if (e.pointerType === 'mouse' && this.pointerId === null && this.h.enabled()) {
        const p = this.#local(e);
        const handle = this.h.handle();
        const over = handle && Math.hypot(p.x - handle.x, p.y - handle.y) <= handle.r + 16;
        this.el.style.cursor = over ? 'grab' : '';
      }
      return;
    }
    e.preventDefault();
    const p = this.#local(e);
    const world = this.h.pick(p.x, p.y);
    if (world) this.h.onDrag({ x: world.x + this.offset.x, y: world.y + this.offset.y });
  }

  #up(e) {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.el.classList.remove('grabbing');
    this.h.onEnd();
  }

  cancel() {
    if (this.pointerId !== null) {
      try { this.el.releasePointerCapture(this.pointerId); } catch { /* ignore */ }
      this.pointerId = null;
      this.el.classList.remove('grabbing');
      this.h.onEnd();
    }
  }
}
