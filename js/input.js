// Pointer input for planning. Works with mouse, pen and touch via Pointer
// Events. On pointer down the game decides what was grabbed (a fire marker,
// the ghost ship, or open sea); drags are then reported in world space.

export class PlanInput {
  /**
   * @param {HTMLElement} el
   * @param {object} h handlers
   * @param {() => boolean} h.enabled
   * @param {(cx:number, cy:number) => {x:number,y:number}|null} h.pick screen -> world ground point
   * @param {(cx:number, cy:number, world:{x:number,y:number}) => {kind:string, offset?:{x:number,y:number}}|null} h.grab
   * @param {(cx:number, cy:number) => boolean} h.hover is the pointer over something grabbable?
   * @param {(kind:string, p:{x:number,y:number}) => void} h.onDrag target point in world
   * @param {(kind:string) => void} h.onStart
   * @param {() => void} h.onEnd
   */
  constructor(el, h) {
    this.el = el;
    this.h = h;
    this.pointerId = null;
    this.kind = null;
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
    const g = this.h.grab(p.x, p.y, world);
    if (!g) return;
    e.preventDefault();
    this.pointerId = e.pointerId;
    try { this.el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    this.kind = g.kind;
    this.offset = g.offset || { x: 0, y: 0 };
    this.el.classList.add('grabbing');
    this.h.onStart(this.kind);
    this.h.onDrag(this.kind, { x: world.x + this.offset.x, y: world.y + this.offset.y });
  }

  #move(e) {
    if (e.pointerId !== this.pointerId) {
      if (e.pointerType === 'mouse' && this.pointerId === null && this.h.enabled()) {
        const p = this.#local(e);
        this.el.style.cursor = this.h.hover(p.x, p.y) ? 'grab' : '';
      }
      return;
    }
    e.preventDefault();
    const p = this.#local(e);
    const world = this.h.pick(p.x, p.y);
    if (world) this.h.onDrag(this.kind, { x: world.x + this.offset.x, y: world.y + this.offset.y });
  }

  #up(e) {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.kind = null;
    this.el.classList.remove('grabbing');
    this.h.onEnd();
  }

  cancel() {
    if (this.pointerId !== null) {
      try { this.el.releasePointerCapture(this.pointerId); } catch { /* ignore */ }
      this.pointerId = null;
      this.kind = null;
      this.el.classList.remove('grabbing');
      this.h.onEnd();
    }
  }
}
