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

/** Skin tones and hats (null: bare-headed) for the crew, chosen by each man's number. */
const SKIN = ['#f1c9a5', '#d9a77c', '#b07a4f', '#7a4d2c', '#e8b892'];
const HATS = ['#22252e', null, '#7a2424', null, '#24344d', '#22252e', null];

const FLASH_TIME = 0.25;   // seconds a muzzle flash lasts
const SMOKE_TIME = 1.6;    // seconds a gun's smoke hangs about after she fires

/**
 * A gun going off, drawn in a frame whose origin is the muzzle and whose +x
 * points out of it: a flash that blooms and dies, then smoke rolling away.
 */
function gunFiring(ctx, size, age) {
  if (age > SMOKE_TIME) return;
  for (let k = 0; k < 3; k++) {
    const grow = Math.min(1, (age + k * 0.1) / SMOKE_TIME);
    const a = 0.55 * (1 - grow) * Math.min(1, age / 0.05 + 0.3);
    ctx.fillStyle = `rgba(235, 232, 225, ${a})`;
    ctx.beginPath();
    ctx.arc(size * (0.5 + grow * (k + 1) * 1.1), size * (k - 1) * grow * 0.7, size * (0.4 + grow * 0.8), 0, Math.PI * 2);
    ctx.fill();
  }
  if (age < FLASH_TIME) {
    const t = age / FLASH_TIME;
    const r = size * (0.7 + 0.9 * t);
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha = alpha * (1 - t * t);
    ctx.fillStyle = '#ff9a1f';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.6);
    ctx.lineTo(r * 2.1, 0);
    ctx.lineTo(0, r * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff3b8';
    ctx.beginPath();
    ctx.arc(r * 0.4, 0, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = alpha;
  }
}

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
    this.poses = new Map(); // which way each man is facing, eased from frame to frame
    this.lastTime = null;
    this.frameDt = 0;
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
    this.#set('crew', `${crew}/${CREW.count}`, crew <= CREW.strikeAt + 4 ? 'bad' : crew < CREW.sailHands ? 'warn' : '');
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

  /**
   * The enemy's guns going off: each where it really stands, if that is on the
   * plan, or else at the edge of the plan on the line it fired along, so a
   * broadside from alongside shows as a row of guns firing in from the edge.
   */
  #drawFoeGuns(b, T, R, s, color) {
    const { w, h } = this.size;
    const [ox, oy] = T(0, 0);
    const len = R(1.9);
    const pad = Math.max(14, len * 0.75);
    // The visible sea, in ship units, inset so the muzzle and most of the barrel show
    // (the rest of her gun is off the edge of the plan, as she is).
    const x0 = (pad - ox) / s, x1 = (w - pad - ox) / s;
    const y0 = (pad - oy) / s, y1 = (h - pad - oy) / s;
    const ctx = this.ctx;
    const wid = Math.max(5, R(0.95));
    for (const f of b.foeGuns) {
      if (f.age > SMOKE_TIME) continue;
      let px = f.x, py = f.y;
      if (px < x0 || px > x1 || py < y0 || py > y1) {
        // Where her line of fire enters the plan (slab test on the inset rectangle).
        let tIn = 0, tOut = Infinity;
        for (const [p, d, lo, hi] of [[f.x, f.dx, x0, x1], [f.y, f.dy, y0, y1]]) {
          if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) tIn = Infinity; continue; }
          const ta = (lo - p) / d, tb = (hi - p) / d;
          tIn = Math.max(tIn, Math.min(ta, tb));
          tOut = Math.min(tOut, Math.max(ta, tb));
        }
        if (!(tIn <= tOut)) continue; // her shot never crosses the plan
        px = f.x + f.dx * tIn;
        py = f.y + f.dy * tIn;
      }
      const [x, y] = T(px, py);
      const kick = Math.max(0, 1 - f.age / 0.6);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(f.dy, f.dx));
      // The gun, in her colours, its barrel along her line of fire, leaping back as it fires.
      ctx.globalAlpha = Math.min(1, (SMOKE_TIME - f.age) / 0.5);
      ctx.save();
      ctx.translate(-kick * R(0.7), 0);
      ctx.fillStyle = '#1a1a1a';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      for (const [rx, ry, rw, rh] of [[-len - wid * 0.9, -wid * 0.8, wid * 1.6, wid * 1.6], [-len, -wid / 2, len, wid]]) {
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
      }
      ctx.restore();
      gunFiring(ctx, R(1.3), f.age);
      ctx.restore();
    }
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
    const firing = []; // [x, y, out, age] of each gun's muzzle as she fires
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
      // A gun that has just fired leaps back inboard (her flash and smoke go on after the barrel).
      const kick = g.working ? Math.max(0, 1 - g.firedAge / 0.6) : 0;
      ctx.fillStyle = !g.working ? '#8a8a8a' : loaded ? '#121212' : '#3a3a3a';
      ctx.fillRect(-wid / 2, (out > 0 ? 0 : -len) - out * kick * R(0.7), wid, len);
      ctx.restore();
      if (g.working && g.firedAge < SMOKE_TIME) firing.push([x, y + out * (len - kick * R(0.7)), out, g.firedAge]);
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
      } else if (loaded && g.loaded === 'grape') {
        // Grape: a little cluster of balls.
        ctx.fillStyle = '#9fe08a';
        const r = Math.max(1.6, wid * 0.2);
        for (const [ox, oy] of [[-1, -0.6], [1, -0.6], [0, 0.9]]) {
          ctx.beginPath();
          ctx.arc(x + ox * r * 1.2, y + oy * r * 1.2, r, 0, Math.PI * 2);
          ctx.fill();
        }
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

    for (const [x, y, out, age] of firing) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((Math.PI / 2) * out);
      gunFiring(ctx, R(1.2), age);
      ctx.restore();
    }

    // Shot through the ship: a fading streak along each ball's path
    // (a thin one for a musket ball).
    for (const t of b.traces) {
      const a = Math.max(0, 1 - t.age / 4);
      ctx.strokeStyle = t.musket ? `rgba(255, 240, 220, ${a * 0.8})`
        : t.grape ? `rgba(255, 150, 90, ${a * 0.75})`
        : t.below ? `rgba(120, 210, 255, ${a})` : `rgba(255, 120, 60, ${a})`;
      ctx.lineWidth = t.musket || t.grape ? 1.3 : Math.max(2, s * 0.22);
      ctx.beginPath();
      ctx.moveTo(...T(t.x0, t.y0));
      ctx.lineTo(...T(t.x1, t.y1));
      ctx.stroke();
    }

    // The fallen, lying where they dropped, then the living at their work.
    const k = Math.max(s * 1.3, 11); // figure scale: pixels per deck unit, a little larger than life so they read
    for (const c of b.crew) if (!c.alive) this.#drawFallen(ctx, T(c.x, c.y), k, c, b, time);
    for (const c of b.crew) if (c.alive) this.#drawHand(ctx, T(c.x, c.y), k, c, ship, time);
    // A red ring flashes where a man has just been hit.
    for (const d of b.casualties) {
      if (d.age > 1.2) continue;
      const [x, y] = T(d.x, d.y);
      ctx.strokeStyle = `rgba(255, 60, 50, ${1 - d.age / 1.2})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, k * (0.5 + d.age * 0.6), 0, Math.PI * 2);
      ctx.stroke();
    }
    // The enemy's guns going off, over everything else.
    this.#drawFoeGuns(b, T, R, s, ship.team === 'player' ? '#ff5a4e' : '#3fb6ff');
  }

  /** Which way a man faces: where he's running, or toward his work. */
  #facing(c, ship, dt) {
    const key = `${ship.id}:${c.id}`;
    let pose = this.poses.get(key);
    const t = c.task;
    let tx = null;
    let ty = null;
    if (t && !c.atPost) {
      tx = t.x;
      ty = t.y;
    } else if (t?.target && (c.job === 'gun' || c.job === 'standby' || c.job === 'pump' || c.job === 'carpenter')) {
      tx = t.target.x;
      ty = t.target.y;
    } else if (c.job === 'rigger' && t?.target) {
      tx = t.target.x;
      ty = 0;
    } else if (c.job === 'musket') {
      tx = c.x;
      ty = c.y + (Math.sign(c.y) || 1) * 5; // out over the rail
    }
    const want = tx == null || Math.hypot(tx - c.x, ty - c.y) < 0.05 ? (pose?.ang ?? -Math.PI / 2) : Math.atan2(ty - c.y, tx - c.x);
    if (!pose) {
      pose = { ang: want };
      this.poses.set(key, pose);
    }
    const diff = Math.atan2(Math.sin(want - pose.ang), Math.cos(want - pose.ang));
    pose.ang += diff * Math.min(1, dt * 10);
    return pose.ang;
  }

  /**
   * One of the crew, seen from above: shoulders in his job's colour, head and
   * hands, and a small working animation that depends on his job.
   */
  #drawHand(ctx, [x, y], k, c, ship, time) {
    const dt = this.frameDt;
    const ang = this.#facing(c, ship, dt);
    const ph = time + c.id * 0.73; // each man keeps his own rhythm
    const color = JOB_COLORS[c.job] ?? JOB_COLORS.idle;
    const skin = SKIN[c.id % SKIN.length];
    let sway = 0;
    let bob = 0;
    let hands; // [forward, across] for each hand, in deck units
    let musket = null; // [x0, y0, x1, y1]
    let tool = null;
    const running = c.task && !c.atPost;
    if (running) {
      const swing = Math.sin(ph * 12) * 0.28;
      hands = [[0.05 + swing, -0.42], [0.05 - swing, 0.42]];
      bob = Math.sin(ph * 24) * 0.04;
    } else {
      switch (c.job) {
        case 'gun': { // ramming home and sponging out
          const push = Math.sin(ph * 5) * 0.16;
          hands = [[0.42 + push, -0.14], [0.42 + push, 0.14]];
          bob = push * 0.3;
          break;
        }
        case 'standby': // braced by a loaded gun
          hands = [[0.22, -0.3], [0.22, 0.3]];
          bob = Math.sin(ph * 1.6) * 0.02;
          break;
        case 'pump': { // heaving on the pump brake
          const heave = Math.sin(ph * 5.5);
          hands = [[0.42 + heave * 0.12, -0.2], [0.42 + heave * 0.12, 0.2]];
          bob = heave * 0.08;
          break;
        }
        case 'carpenter': { // holding a plank and hammering
          const strike = Math.max(0, Math.sin(ph * 9));
          hands = [[0.38, -0.22], [0.2 + strike * 0.26, 0.24]];
          tool = [0.2 + strike * 0.26, 0.24];
          break;
        }
        case 'rigger': { // hauling on a line, hand over hand
          const haul = Math.sin(ph * 3.2) * 0.2;
          hands = [[0.32 + haul, -0.18], [0.32 - haul, 0.18]];
          break;
        }
        case 'musket':
          if (c.musket > 0) {
            // Reloading: musket upright, ramrod going up and down.
            const ram = Math.abs(Math.sin(ph * 4)) * 0.18;
            hands = [[0.2, 0.18], [0.38 + ram, 0.12]];
            musket = [0.08, 0.22, 0.42, 0.16];
          } else {
            hands = [[0.2, 0.16], [0.55, 0.08]];
            musket = [-0.1, 0.2, 1.0, 0.04];
          }
          break;
        default: // waiting: shifting from foot to foot
          hands = [[0.02, -0.44], [0.02, 0.44]];
          sway = Math.sin(ph * 1.3) * 0.12;
          break;
      }
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang + sway);
    ctx.translate(bob * k, 0);
    const outline = 'rgba(0, 0, 0, 0.6)';
    // Arms, then hands.
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.8, k * 0.13);
    ctx.lineCap = 'round';
    for (const [hx, hy] of hands) {
      ctx.beginPath();
      ctx.moveTo(0, Math.sign(hy) * k * 0.34);
      ctx.lineTo(hx * k, hy * k);
      ctx.stroke();
    }
    if (musket) {
      ctx.strokeStyle = '#1e140c';
      ctx.lineWidth = Math.max(1.8, k * 0.1);
      ctx.beginPath();
      ctx.moveTo(musket[0] * k, musket[1] * k);
      ctx.lineTo(musket[2] * k, musket[3] * k);
      ctx.stroke();
      if (c.firedAge < 0.15) {
        ctx.fillStyle = '#ffcf5a';
        ctx.beginPath();
        ctx.arc(musket[2] * k, musket[3] * k, k * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = skin;
    for (const [hx, hy] of hands) {
      ctx.beginPath();
      ctx.arc(hx * k, hy * k, Math.max(1.2, k * 0.08), 0, Math.PI * 2);
      ctx.fill();
    }
    if (tool) {
      ctx.fillStyle = '#4a4a4a';
      ctx.fillRect(tool[0] * k - k * 0.06, tool[1] * k - k * 0.12, k * 0.14, k * 0.24);
    }
    // Shoulders.
    ctx.fillStyle = color;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(2, k * 0.2), Math.max(3.6, k * 0.4), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Head, some in a hat or headscarf.
    const hr = Math.max(2.2, k * 0.19);
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(k * 0.04, 0, hr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const hat = HATS[c.id % HATS.length];
    if (hat) {
      ctx.fillStyle = hat;
      ctx.beginPath();
      ctx.arc(k * 0.0, 0, hr * 0.85, Math.PI * 0.5, Math.PI * 1.5);
      ctx.fill();
    }
    ctx.restore();
  }

  /** A man who has fallen: lying on the deck, still stirring, a pool of blood spreading under him. */
  #drawFallen(ctx, [x, y], k, c, b, time) {
    const ph = time + c.id * 1.31;
    const stir = 0.1 + 0.5 * Math.exp(-c.deadFor / 4); // thrashes at first, then stirs feebly
    const skin = SKIN[c.id % SKIN.length];
    ctx.save();
    ctx.translate(x, y);
    // Blood.
    const pool = Math.min(1, 0.3 + c.deadFor / 3);
    ctx.fillStyle = 'rgba(120, 12, 12, 0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 0, k * 0.55 * pool, k * 0.38 * pool, c.fallAng, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(c.fallAng + Math.sin(ph * 2.2) * stir * 0.08);
    const cloth = '#8a7f74';
    ctx.lineCap = 'round';
    // Legs.
    ctx.strokeStyle = '#4a4038';
    ctx.lineWidth = Math.max(1.8, k * 0.13);
    for (const side of [-1, 1]) {
      const kick = Math.sin(ph * 5 + side) * stir * 0.25;
      ctx.beginPath();
      ctx.moveTo(-k * 0.3, side * k * 0.1);
      ctx.lineTo(-k * 0.78, side * k * (0.16 + kick));
      ctx.stroke();
    }
    // Arms flung out, twitching.
    ctx.strokeStyle = cloth;
    for (const side of [-1, 1]) {
      const twitch = Math.sin(ph * 6.3 + side * 2) * stir * 0.35;
      ctx.beginPath();
      ctx.moveTo(k * 0.2, side * k * 0.16);
      ctx.lineTo(k * (0.38 + twitch * 0.3), side * k * (0.48 + twitch));
      ctx.stroke();
    }
    // Body.
    ctx.fillStyle = cloth;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(3.4, k * 0.36), Math.max(2, k * 0.19), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Head, rolling a little.
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(k * 0.5, Math.sin(ph * 3.1) * stir * k * 0.06, Math.max(2.1, k * 0.18), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
