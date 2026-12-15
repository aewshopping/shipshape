// The ship's condition panel: a top-down plan of one ship's deck, drawn on a
// 2D canvas in the same bright cut-out cartoon style as the battle map, but
// close enough to see every man. It shows the crew at work, the guns, pumps,
// masts, holes and the water in the hold, plus a few large read-outs. Hidden
// until the player opens it. Bow to the right, port at the top, starboard at
// the bottom.
//
// The ship herself is drawn by ShipArt (shipArt.js), the same painter the
// battle map uses; this panel only adds the sea about her and the labels.

import { ShipArt } from './shipArt.js';

export class DeckView {
  constructor() {
    this.panel = document.querySelector('#deck-panel');
    this.canvas = this.panel.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.tabs = [...this.panel.querySelectorAll('.deck-tab')];
    this.values = {};
    for (const el of this.panel.querySelectorAll('[data-k]')) this.values[el.dataset.k] = el;
    this.team = 'player';
    this.isOpen = false;
    this.onClose = null;
    this.size = { w: 0, h: 0, dpr: 1 };
    this.art = new ShipArt(); // the painter; it remembers which way each man is facing
    this.lastTime = null;
    this.frameDt = 0;
    this.seaFlow = 0;       // how far the wave crests have slid aft
    this.tabs.forEach((t) => t.addEventListener('click', () => this.show(t.dataset.team)));
    this.panel.querySelector('.deck-close').addEventListener('click', () => this.close());
  }

  /** Open the panel on a ship (or switch to it). */
  show(team = this.team) {
    this.team = team;
    this.isOpen = true;
    this.panel.classList.remove('hidden');
    document.body.classList.add('deck-open');
    for (const t of this.tabs) t.classList.toggle('on', t.dataset.team === team);
    this.resize();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.panel.classList.add('hidden');
    document.body.classList.remove('deck-open');
    this.onClose?.();
  }

  /** Open on `team`, or close if already showing it. */
  toggle(team = this.team) {
    if (this.isOpen && this.team === team) this.close();
    else this.show(team);
  }

  setNames(names) {
    for (const t of this.tabs) t.textContent = names[t.dataset.team];
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    if (w === this.size.w && h === this.size.h && dpr === this.size.dpr) return;
    this.size = { w, h, dpr };
    this.canvas.width = w * dpr;
    this.canvas.height = h * dpr;
  }

  update(ships, time) {
    if (!this.isOpen) return;
    const ship = ships.find((s) => s.team === this.team);
    if (!ship) return;
    this.resize();
    this.frameDt = this.lastTime == null ? 0 : Math.min(0.1, Math.max(0, time - this.lastTime));
    this.lastTime = time;
    this.#draw(ship, time);
    this.#stats(ship);
  }

  #set(key, text, cls) {
    const el = this.values[key];
    if (!el) return;
    if (el.textContent !== text) el.textContent = text;
    if (cls !== undefined && el.dataset.cls !== cls) {
      el.dataset.cls = cls;
      el.classList.remove('bad', 'warn');
      if (cls) el.classList.add(cls);
    }
  }

  #stats(ship) {
    const b = ship.board;
    const net = b.inflow - b.pumping;
    const arrow = net > 0.05 ? ' ▲' : net < -0.05 && b.water > 0.5 ? ' ▼' : '';
    const flood = b.floodFrac;
    this.#set('water', `${Math.round(flood * 100)}%${arrow}`, flood > 0.6 || net > 0.05 ? 'bad' : flood > 0.3 ? 'warn' : '');
    const crew = b.crewAlive;
    this.#set('crew', `${crew}/${b.complement}`, crew <= b.strikeAt + 4 ? 'bad' : crew < b.sailHands ? 'warn' : '');
    const guns = b.workingGuns;
    this.#set('guns', `${guns}/${b.guns.length}`, guns <= 3 ? 'bad' : guns < b.guns.length ? 'warn' : '');
    const sail = Math.round(ship.sailFrac * 100);
    this.#set('sails', `${sail}%`, sail < 35 ? 'bad' : sail < 80 ? 'warn' : '');
    let flow;
    if (ship.sinking) flow = 'Foundering!';
    else if (ship.struck) flow = 'Colours struck';
    else if (b.inflow < 0.05 && b.water < 0.5) flow = 'Hold dry';
    else flow = `Leaking ${b.inflow.toFixed(1)}/s · Pumping ${b.pumping.toFixed(1)}/s`;
    const pumps = b.workingPumps;
    if (!ship.sinking && !ship.struck && pumps < b.pumps.length) flow += pumps ? ' · 1 pump left' : ' · No pumps!';
    this.#set('flow', flow, net > 0.05 || !pumps ? 'bad' : '');
    const jobs = b.jobCounts();
    for (const j of ['gun', 'pump', 'carpenter', 'rigger', 'musket', 'idle']) this.#set(`job-${j}`, `${jobs[j] ?? 0}`);
    const cap = b.captain.alive;
    this.#set('captain', cap ? 'on deck' : 'killed', cap ? '' : 'bad');
  }

  /** The sea, the side labels, then the ship herself, bow to the right. */
  #draw(ship, time) {
    const { w, h, dpr } = this.size;
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Fit the hull (and some room for spars over the side) into the canvas.
    const s = Math.min((w - 24) / 36, (h - 10) / 15);
    const cx = w / 2 - 0.5 * s;
    const cy = h / 2;
    this.#sea(ctx, ship, time, (x, y) => [cx + x * s, cy + y * s], s);

    // Side labels, so port and starboard read at a glance.
    // (In the corners beside the bow, where the hull is narrow.)
    ctx.font = '800 15px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(8, 30, 55, 0.85)';
    ctx.textBaseline = 'top';
    ctx.strokeText('Port', w - 8, 5);
    ctx.fillStyle = '#ff9f9f';
    ctx.fillText('Port', w - 8, 5);
    ctx.textBaseline = 'bottom';
    ctx.strokeText('Starboard', w - 8, h - 4);
    ctx.fillStyle = '#8ff5bb';
    ctx.fillText('Starboard', w - 8, h - 4);
    ctx.textAlign = 'left';

    // Figures a little larger than life, so every man reads.
    this.art.draw(ctx, ship, { x: cx, y: cy, rot: 0, s, time, dt: this.frameDt, figureMin: 12, wake: true });
  }

  /** A bright cartoon sea, its wave crests sliding aft as she makes way. */
  #sea(ctx, ship, time, T, s) {
    const { w, h } = this.size;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#2c98d4');
    g.addColorStop(0.5, '#1f7fbf');
    g.addColorStop(1, '#2c98d4');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const step = 4.2; // deck units between crests
    this.seaFlow = (this.seaFlow + this.frameDt * (0.6 + Math.max(0, ship.speed) * 0.35)) % (step * 1000);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = Math.max(1.5, s * 0.16);
    ctx.lineCap = 'round';
    for (let row = -4; row <= 4; row++) {
      const y = row * 2.1 + 0.6;
      const off = (row * 1.7 + 10 * step - this.seaFlow) % step;
      for (let col = -6; col <= 6; col++) {
        const [px, py] = T(col * step + off, y + Math.sin(time * 1.5 + col + row) * 0.15);
        ctx.beginPath();
        ctx.arc(px, py, s * 0.55, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
    }
  }
}
