// The ship's condition panel: a top-down plan of one ship's deck, drawn on a
// 2D canvas, with the crew at work, guns, pumps, masts, holes and the water
// in the hold, plus a few large read-outs. Hidden until the player opens it.
// Bow to the right, port at the top, starboard at the bottom.

import { CREW } from './config.js';

const JOB_COLORS = {
  gun: '#ffb347',
  standby: '#ffb347',
  pump: '#5ec8ff',
  carpenter: '#ffe066',
  rigger: '#ffffff',
  musket: '#e76bff',
  idle: '#9aa7b4',
};

/** The hull as drawn: the same curves as the 3D model, in ship-local units. */
function hullPath(ctx, T) {
  const p = (x, y) => T(x, y);
  ctx.beginPath();
  ctx.moveTo(...p(-16, -4.6));
  ctx.lineTo(...p(-14.5, -5.4));
  ctx.bezierCurveTo(...p(-6, -6), ...p(4, -6), ...p(9, -4.6));
  ctx.quadraticCurveTo(...p(14, -2.6), ...p(17.5, 0));
  ctx.quadraticCurveTo(...p(14, 2.6), ...p(9, 4.6));
  ctx.bezierCurveTo(...p(4, 6), ...p(-6, 6), ...p(-14.5, 5.4));
  ctx.lineTo(...p(-16, 4.6));
  ctx.closePath();
}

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
    this.#set('crew', `${crew}`, crew <= CREW.strikeAt + 4 ? 'bad' : crew < CREW.sailHands ? 'warn' : '');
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
  }

  #draw(ship, time) {
    const { w, h, dpr } = this.size;
    const ctx = this.ctx;
    const b = ship.board;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Fit the hull (and some room for spars over the side) into the canvas.
    const s = Math.min((w - 24) / 36, (h - 10) / 15);
    const cx = w / 2 - 0.5 * s;
    const cy = h / 2;
    const T = (x, y) => [cx + x * s, cy + y * s];
    const R = (u) => Math.max(1, u * s);

    // Side labels, so port and starboard read at a glance.
    // (In the corners beside the bow, where the hull is narrow.)
    ctx.font = '700 15px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ff8f8f';
    ctx.fillText('Port', w - 8, 5);
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#7ff0ae';
    ctx.fillText('Starboard', w - 8, h - 4);
    ctx.textAlign = 'left';

    // Hull and deck.
    hullPath(ctx, T);
    ctx.fillStyle = '#b88a58';
    ctx.fill();
    ctx.save();
    hullPath(ctx, T);
    ctx.clip();
    ctx.strokeStyle = 'rgba(80, 50, 20, 0.35)';
    ctx.lineWidth = 1;
    for (let y = -6; y <= 6; y += 1.1) {
      ctx.beginPath();
      ctx.moveTo(...T(-17, y));
      ctx.lineTo(...T(18, y));
      ctx.stroke();
    }
    // Quarterdeck and forecastle.
    ctx.fillStyle = 'rgba(255, 230, 190, 0.18)';
    ctx.fillRect(...T(-16, -4.6), 8 * s, 9.2 * s);
    ctx.fillRect(...T(8, -3.6), 5 * s, 7.2 * s);
    // Water in the hold shows through as the deck darkens and floods.
    const flood = b.floodFrac;
    if (flood > 0.005) {
      ctx.fillStyle = `rgba(30, 120, 220, ${0.12 + flood * 0.6})`;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = `rgba(190, 235, 255, ${0.15 + flood * 0.35})`;
      ctx.lineWidth = 1.5;
      for (let k = 0; k < 4; k++) {
        const y = -4.5 + k * 3;
        ctx.beginPath();
        for (let x = -17; x <= 18; x += 1) {
          const yy = y + Math.sin(x * 0.7 + time * 2 + k) * 0.35;
          const [px, py] = T(x, yy);
          if (x === -17) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }
    ctx.restore();

    // Rails: red to port, green to starboard, like the fire buttons.
    hullPath(ctx, T);
    ctx.lineWidth = Math.max(3, s * 0.45);
    ctx.strokeStyle = '#5b3a1e';
    ctx.stroke();
    ctx.save();
    hullPath(ctx, T);
    ctx.clip();
    ctx.lineWidth = Math.max(2, s * 0.3);
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#ff6b6b';
    ctx.beginPath();
    ctx.moveTo(...T(-16, -4.6));
    ctx.lineTo(...T(-14.5, -5.4));
    ctx.bezierCurveTo(...T(-6, -6), ...T(4, -6), ...T(9, -4.6));
    ctx.quadraticCurveTo(...T(14, -2.6), ...T(17.5, 0));
    ctx.stroke();
    ctx.strokeStyle = '#3fe08a';
    ctx.beginPath();
    ctx.moveTo(...T(-16, 4.6));
    ctx.lineTo(...T(-14.5, 5.4));
    ctx.bezierCurveTo(...T(-6, 6), ...T(4, 6), ...T(9, 4.6));
    ctx.quadraticCurveTo(...T(14, 2.6), ...T(17.5, 0));
    ctx.stroke();
    ctx.restore();

    // Holes: open leaks ripple, patched ones are boarded over.
    for (const hole of b.holes) {
      const [x, y] = T(hole.x, hole.y);
      const r = R(hole.size * 0.75);
      if (!hole.below) {
        ctx.fillStyle = 'rgba(40, 25, 15, 0.8)';
        ctx.beginPath();
        ctx.arc(x, y, Math.max(2, r * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else if (hole.patched) {
        ctx.fillStyle = '#7a5530';
        ctx.fillRect(x - r, y - r * 0.7, r * 2, r * 1.4);
        ctx.strokeStyle = '#3d2610';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x - r, y - r * 0.7, r * 2, r * 1.4);
      } else {
        ctx.fillStyle = '#06263a';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        const ph = (time * 1.4 + hole.id * 0.37) % 1;
        ctx.strokeStyle = `rgba(120, 210, 255, ${1 - ph})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, r + ph * R(1.6), 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Pumps (a wrecked one is crossed out until the carpenters rebuild it).
    for (const p of b.pumps) {
      const [x, y] = T(p.x, p.y);
      const r = R(0.75);
      ctx.fillStyle = '#5c6670';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      if (!p.working) {
        if (p.repair > 0) {
          // Carpenters at work: a ring fills as the pump is rebuilt.
          ctx.strokeStyle = '#ffe066';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(x, y, r * 1.6, -Math.PI / 2, -Math.PI / 2 + p.repair * Math.PI * 2);
          ctx.stroke();
        }
        ctx.strokeStyle = '#ff5a4e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x - r * 1.2, y - r * 1.2);
        ctx.lineTo(x + r * 1.2, y + r * 1.2);
        ctx.moveTo(x + r * 1.2, y - r * 1.2);
        ctx.lineTo(x - r * 1.2, y + r * 1.2);
        ctx.stroke();
        continue;
      }
      ctx.strokeStyle = p.crew ? '#5ec8ff' : '#2b3138';
      ctx.lineWidth = Math.max(2, s * 0.2);
      ctx.stroke();
      ctx.beginPath();
      const a = p.spin;
      ctx.moveTo(x - Math.cos(a) * r * 1.3, y - Math.sin(a) * r * 1.3);
      ctx.lineTo(x + Math.cos(a) * r * 1.3, y + Math.sin(a) * r * 1.3);
      ctx.stroke();
    }

    // Masts and their canvas (a sail drawn across the yard, paler as it's torn).
    for (const m of b.masts) {
      const [x, y] = T(m.x, 0);
      if (m.up) {
        const [x0, y0] = T(m.x - 0.3, -m.yard);
        ctx.fillStyle = 'rgba(40, 30, 20, 0.35)';
        ctx.fillRect(x0, y0, R(1.1), R(m.yard * 2));
        const len = m.yard * 2 * m.cloth;
        const [x1, y1] = T(m.x - 0.3, -len / 2);
        ctx.fillStyle = 'rgba(255, 248, 230, 0.85)';
        ctx.fillRect(x1, y1, R(1.1), R(len));
        ctx.fillStyle = '#5b3a1e';
        ctx.beginPath();
        ctx.arc(x, y, R(0.75), 0, Math.PI * 2);
        ctx.fill();
      } else {
        // The wreck of the mast over the side until it's cut away, then a stump.
        if (m.fallAge < 8) {
          ctx.strokeStyle = '#5b3a1e';
          ctx.lineWidth = R(0.6);
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(...T(m.x + 2, m.fallSide * 7.2));
          ctx.stroke();
        }
        const r = R(0.75);
        ctx.fillStyle = '#3d2610';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ff5a4e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x - r, y - r);
        ctx.lineTo(x + r, y + r);
        ctx.moveTo(x + r, y - r);
        ctx.lineTo(x - r, y + r);
        ctx.stroke();
      }
    }

    // Guns: barrels pointing outboard. Loaded (with a dot for the shot),
    // loading (a ring filling up), or dismounted (askew, crossed out).
    for (const g of b.guns) {
      const [x, y] = T(g.x, g.y);
      const out = Math.sign(g.y);
      const len = R(1.9);
      const wid = Math.max(4, R(0.85));
      ctx.save();
      ctx.translate(x, y);
      if (!g.working) ctx.rotate(0.6 * out);
      ctx.fillStyle = g.working ? '#4a3420' : '#6b6b6b';
      ctx.fillRect(-wid * 0.75, -wid * 0.75, wid * 1.5, wid * 1.5);
      const loaded = g.working && g.loaded === b.ammo[g.side];
      ctx.fillStyle = !g.working ? '#8a8a8a' : loaded ? '#121212' : '#3a3a3a';
      ctx.fillRect(-wid / 2, out > 0 ? 0 : -len, wid, len);
      ctx.restore();
      if (!g.working) {
        const r = wid;
        ctx.strokeStyle = '#ff5a4e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x - r, y - r);
        ctx.lineTo(x + r, y + r);
        ctx.moveTo(x + r, y - r);
        ctx.lineTo(x - r, y + r);
        ctx.stroke();
      } else if (loaded) {
        ctx.fillStyle = g.loaded === 'chain' ? '#c49cff' : '#e8e8e8';
        ctx.beginPath();
        ctx.arc(x, y, Math.max(2.5, wid * 0.38), 0, Math.PI * 2);
        ctx.fill();
      } else if (g.progress > 0) {
        ctx.strokeStyle = '#ffcf5a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x, y, wid * 0.9, -Math.PI / 2, -Math.PI / 2 + g.progress * Math.PI * 2);
        ctx.stroke();
      }
    }

    // Shot through the ship: a fading streak along each ball's path
    // (a thin one for a musket ball).
    for (const t of b.traces) {
      const a = Math.max(0, 1 - t.age / 4);
      ctx.strokeStyle = t.musket ? `rgba(255, 240, 220, ${a * 0.8})` : t.below ? `rgba(120, 210, 255, ${a})` : `rgba(255, 120, 60, ${a})`;
      ctx.lineWidth = t.musket ? 1.5 : Math.max(2, s * 0.22);
      ctx.beginPath();
      ctx.moveTo(...T(t.x0, t.y0));
      ctx.lineTo(...T(t.x1, t.y1));
      ctx.stroke();
    }

    // Crew, coloured by job.
    const cr = Math.max(3.5, R(0.42));
    for (const c of b.crew) {
      if (!c.alive) continue;
      const [x, y] = T(c.x, c.y);
      ctx.fillStyle = JOB_COLORS[c.job] ?? JOB_COLORS.idle;
      ctx.beginPath();
      ctx.arc(x, y, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    // Recent casualties.
    for (const d of b.casualties) {
      const a = Math.max(0, 1 - d.age / 4);
      const [x, y] = T(d.x, d.y);
      ctx.strokeStyle = `rgba(255, 60, 50, ${a})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x - cr, y - cr);
      ctx.lineTo(x + cr, y + cr);
      ctx.moveTo(x + cr, y - cr);
      ctx.lineTo(x - cr, y + cr);
      ctx.stroke();
    }
  }
}

