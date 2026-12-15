// Turns combat events into cartoon smoke, flashes, splashes and flying
// splinters, and draws the balls in flight. Everything is a little flat shape
// on the battle map's canvas: puffs of smoke are white with an inked rim (the
// rims of overlapping puffs merge into one cloud), flashes are yellow stars,
// spray is white drops thrown up and falling back.
//
// A particle lives in world units: x, y on the sea, z its height above it
// (drawn a little up the screen, so a splash leaps and falls back).

import { rand } from './util.js';

const TAU = Math.PI * 2;
const INK = '#1e140d';
/** How far up the screen a particle is drawn for each unit of height (a gentle cheat on top-down). */
const LIFT = 0.5;
const CAPACITY = 1600; // particles in each layer, at most

/** A star (for flashes): `n` points between radii r0 and r1. */
function starPath(ctx, x, y, r0, r1, n, rot) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i / (n * 2)) * TAU;
    const r = i % 2 ? r0 : r1;
    if (i) ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    else ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

export class Effects {
  constructor() {
    // Layers, drawn at different depths: on the water (under the ships), and
    // in the air (over them).
    this.surface = [];
    this.air = [];
    this.balls = [];
  }

  /**
   * Add a particle. `kind`: 'foam' (on the water), 'puff' (smoke), 'flash',
   * 'spark', 'drop' (spray), 'chip' (a splinter), 'rag' (torn canvas), 'ring'
   * (a ripple). Sizes are world-unit diameters, from `size` to `endSize`.
   */
  emit(p) {
    const q = {
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, age: 0, size: 1, endSize: p.size ?? 1,
      color: '#ffffff', alpha: 1, endAlpha: 0, drag: 0, gravity: 0, spin: rand(0, TAU), turn: rand(-8, 8), fadeIn: 0, ...p,
    };
    const layer = q.kind === 'foam' || q.kind === 'ring' ? this.surface : this.air;
    if (layer.length >= CAPACITY) layer.shift();
    layer.push(q);
  }

  muzzle(e) {
    const x = e.x + e.dirX * 1.5;
    const y = e.y + e.dirY * 1.5;
    const z = e.h;
    this.emit({ kind: 'flash', x, y, z, life: 0.16, size: 7, endSize: 11, color: '#ffe14d', alpha: 1, endAlpha: 0.2 });
    for (let i = 0; i < 6; i++) {
      const sp = rand(10, 26);
      this.emit({
        kind: 'puff', x, y, z,
        vx: e.dirX * sp + rand(-3, 3), vy: e.dirY * sp + rand(-3, 3), vz: rand(0.5, 2),
        life: rand(1.6, 2.6), size: rand(3, 5), endSize: rand(10, 15),
        color: '#fbf8f0', alpha: 0.95, endAlpha: 0, drag: 1.6,
      });
    }
  }

  /** A musket going off at the rail: a little flash and a puff of smoke. */
  musket(e) {
    const x = e.x + e.dirX * 0.8;
    const y = e.y + e.dirY * 0.8;
    this.emit({ kind: 'flash', x, y, z: 4, life: 0.1, size: 2.2, endSize: 3.5, color: '#ffe14d', alpha: 1, endAlpha: 0.2 });
    this.emit({
      kind: 'puff', x, y, z: 4,
      vx: e.dirX * 6 + rand(-1, 1), vy: e.dirY * 6 + rand(-1, 1), vz: rand(0.3, 1),
      life: rand(1, 1.6), size: 1.4, endSize: rand(4, 5.5),
      color: '#fbf8f0', alpha: 0.85, endAlpha: 0, drag: 1.8,
    });
  }

  /** A ball falling into the sea (`small` for a grape-shot ball). */
  splash(x, y, small = false) {
    if (small) {
      for (let i = 0; i < 3; i++) {
        this.emit({
          kind: 'drop', x, y, z: 0.4, vx: rand(-2, 2), vy: rand(-2, 2), vz: rand(8, 14),
          life: rand(0.45, 0.7), size: rand(0.9, 1.4), endSize: 0.8, color: '#ffffff', alpha: 1, endAlpha: 0.4, gravity: 50,
        });
      }
      this.emit({ kind: 'ring', x, y, life: 0.6, size: 1.5, endSize: 5, color: '#ffffff', alpha: 0.8, endAlpha: 0 });
      return;
    }
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * TAU;
      const r = rand(2, 8);
      this.emit({
        kind: 'drop', x, y, z: 0.5, vx: Math.cos(a) * r, vy: Math.sin(a) * r, vz: rand(14, 28),
        life: rand(0.7, 1.1), size: rand(1.4, 2.4), endSize: 1.2, color: '#ffffff', alpha: 1, endAlpha: 0.5, gravity: 50,
      });
    }
    this.emit({ kind: 'foam', x, y, life: 1.4, size: 5, endSize: 9, color: '#ffffff', alpha: 0.9, endAlpha: 0 });
    this.emit({ kind: 'ring', x, y, life: 1.3, size: 4, endSize: 18, color: '#ffffff', alpha: 0.9, endAlpha: 0 });
    this.emit({ kind: 'ring', x, y, life: 1.6, size: 2, endSize: 11, color: '#ffffff', alpha: 0.7, endAlpha: 0 });
  }

  /** A ball striking a hull (`light` for a grape-shot ball: a spatter of splinters). */
  hit(e, light = false) {
    const x = e.x;
    const y = e.y;
    const z = Math.max(2.5, e.h);
    const sp = Math.hypot(e.vx, e.vy) || 1;
    const dx = e.vx / sp;
    const dy = e.vy / sp;
    if (light) {
      this.emit({ kind: 'spark', x, y, z, life: 0.12, size: 2.5, endSize: 4, color: '#ffe14d', alpha: 1, endAlpha: 0.2 });
      for (let i = 0; i < 2; i++) {
        this.emit({
          kind: 'chip', x, y, z, vx: dx * rand(4, 14) + rand(-6, 6), vy: dy * rand(4, 14) + rand(-6, 6), vz: rand(4, 12),
          life: rand(0.5, 0.9), size: rand(0.8, 1.3), color: '#c8995a', alpha: 1, endAlpha: 1, gravity: 45,
        });
      }
      return;
    }
    this.emit({ kind: 'flash', x, y, z, life: 0.22, size: 9, endSize: 14, color: '#ffd23f', alpha: 1, endAlpha: 0.2 });
    for (let i = 0; i < 14; i++) {
      this.emit({
        kind: 'chip', x, y, z, vx: dx * rand(5, 25) + rand(-12, 12), vy: dy * rand(5, 25) + rand(-12, 12), vz: rand(8, 24),
        life: rand(0.8, 1.4), size: rand(1.2, 2.2), color: Math.random() < 0.5 ? '#6b4423' : '#c8995a', alpha: 1, endAlpha: 1, gravity: 45,
      });
    }
    for (let i = 0; i < 4; i++) {
      this.emit({
        kind: 'puff', x, y, z, vx: rand(-4, 4), vy: rand(-4, 4), vz: rand(1, 3),
        life: rand(1.2, 2), size: rand(3, 5), endSize: rand(9, 13), color: '#8d847c', alpha: 0.9, endAlpha: 0, drag: 0.8,
      });
    }
  }

  /** Canvas and splinters of the yards fluttering down from a hit in the rigging. */
  sailHit(e) {
    const sp = Math.hypot(e.vx, e.vy) || 1;
    const cloth = e.ship.team === 'enemy' ? '#4a4852' : '#fff8e6';
    for (let i = 0; i < 10; i++) {
      this.emit({
        kind: 'rag', x: e.x, y: e.y, z: e.h,
        vx: (e.vx / sp) * rand(4, 14) + rand(-6, 6), vy: (e.vy / sp) * rand(4, 14) + rand(-6, 6), vz: rand(0, 6),
        life: rand(1.4, 2.4), size: rand(1.6, 2.8), color: cloth, alpha: 1, endAlpha: 0.4, gravity: 9, drag: 1.4,
      });
    }
    for (let i = 0; i < 4; i++) {
      this.emit({
        kind: 'chip', x: e.x, y: e.y, z: e.h, vx: rand(-8, 8), vy: rand(-8, 8), vz: rand(2, 10),
        life: rand(0.9, 1.3), size: rand(1, 1.5), color: '#6b4423', alpha: 1, endAlpha: 1, gravity: 40,
      });
    }
  }

  /** A prow driving into a hull: a big burst of timber and spray. */
  ram(e) {
    const hitLike = { x: e.x, y: e.y, h: 3, vx: 0, vy: 0 };
    this.hit(hitLike);
    this.hit(hitLike);
    this.splash(e.x, e.y);
  }

  sunk(x, y) {
    for (let i = 0; i < 3; i++) this.splash(x + rand(-10, 10), y + rand(-10, 10));
  }

  /** Keep the balls in flight to draw them ({x, y, h, ammo, spin, t} from combat). */
  syncBalls(balls) {
    this.balls = balls;
  }

  update(dt) {
    for (const layer of [this.surface, this.air]) {
      let n = 0;
      for (const p of layer) {
        p.age += dt;
        if (p.age >= p.life) continue;
        const k = Math.exp(-p.drag * dt);
        p.vx *= k;
        p.vy *= k;
        p.vz = p.vz * k - p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.z < 0 && p.gravity > 0) {
          // Back into the sea (or onto the deck): gone.
          continue;
        }
        p.spin += p.turn * dt;
        layer[n++] = p;
      }
      layer.length = n;
    }
  }

  /** Foam and ripples, under the ships. */
  drawSurface(ctx, cam) {
    const s = cam.scale;
    for (const p of this.surface) {
      const t = p.age / p.life;
      const a = p.alpha + (p.endAlpha - p.alpha) * t;
      const r = Math.max(0.8, ((p.size + (p.endSize - p.size) * t) / 2) * s);
      const q = cam.toScreen(p.x, p.y);
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(q.x, q.y, r, 0, TAU);
      if (p.kind === 'ring') {
        ctx.lineWidth = Math.max(1.2, 0.5 * s);
        ctx.strokeStyle = p.color;
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Balls, smoke, spray and splinters, over the ships. */
  drawAir(ctx, cam) {
    const s = cam.scale;
    this.#drawBalls(ctx, cam);
    // Smoke: every puff's inked rim first, then all the fills over them, so
    // overlapping puffs merge into one cloud with a single outline.
    const puffs = [];
    for (const p of this.air) {
      if (p.kind !== 'puff') continue;
      const t = p.age / p.life;
      const fade = p.fadeIn > 0 ? Math.min(1, p.age / p.fadeIn) : 1;
      const q = cam.toScreen(p.x, p.y - p.z * LIFT);
      puffs.push({ q, r: Math.max(1.5, ((p.size + (p.endSize - p.size) * t) / 2) * s), a: (p.alpha + (p.endAlpha - p.alpha) * t) * fade, c: p.color });
    }
    const rim = Math.max(1.2, Math.min(2.5, 0.3 * s));
    for (const u of puffs) {
      ctx.globalAlpha = u.a * 0.55;
      ctx.beginPath();
      ctx.arc(u.q.x, u.q.y, u.r + rim, 0, TAU);
      ctx.fillStyle = INK;
      ctx.fill();
    }
    for (const u of puffs) {
      ctx.globalAlpha = u.a;
      ctx.beginPath();
      ctx.arc(u.q.x, u.q.y, u.r, 0, TAU);
      ctx.fillStyle = u.c;
      ctx.fill();
    }
    // Everything else.
    for (const p of this.air) {
      if (p.kind === 'puff') continue;
      const t = p.age / p.life;
      const a = p.alpha + (p.endAlpha - p.alpha) * t;
      const r = Math.max(0.9, ((p.size + (p.endSize - p.size) * t) / 2) * s);
      const q = cam.toScreen(p.x, p.y - p.z * LIFT);
      ctx.globalAlpha = a;
      switch (p.kind) {
        case 'flash':
        case 'spark':
          starPath(ctx, q.x, q.y, r * 0.5, r, p.kind === 'flash' ? 8 : 5, p.spin);
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.lineWidth = Math.max(1, rim * 0.8);
          ctx.strokeStyle = '#ff7a1a';
          ctx.stroke();
          break;
        case 'chip':
        case 'rag': {
          // A splinter (a short stick) or a scrap of canvas, tumbling.
          const c = Math.cos(p.spin);
          const sn = Math.sin(p.spin);
          const l = r * (p.kind === 'chip' ? 1.2 : 1);
          const w = p.kind === 'chip' ? r * 0.35 : r * 0.7;
          ctx.beginPath();
          ctx.moveTo(q.x + c * l - sn * w, q.y + sn * l + c * w);
          ctx.lineTo(q.x - c * l - sn * w, q.y - sn * l + c * w);
          ctx.lineTo(q.x - c * l + sn * w, q.y - sn * l - c * w);
          ctx.lineTo(q.x + c * l + sn * w, q.y + sn * l - c * w);
          ctx.closePath();
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = INK;
          ctx.stroke();
          break;
        }
        default: // spray
          ctx.beginPath();
          ctx.arc(q.x, q.y, r, 0, TAU);
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = 'rgba(30, 110, 170, 0.8)';
          ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Each ball in flight: its shadow on the water, and the ball itself lifted by its height. */
  #drawBalls(ctx, cam) {
    const s = cam.scale;
    for (const b of this.balls) {
      const g = cam.toScreen(b.x, b.y);
      const q = cam.toScreen(b.x, b.y - b.h * LIFT);
      const grape = b.ammo === 'grape';
      const r = Math.max(grape ? 1.3 : 2.2, (grape ? 0.42 : 1.0) * s);
      ctx.fillStyle = 'rgba(10, 40, 70, 0.3)';
      ctx.beginPath();
      ctx.ellipse(g.x, g.y, r, r * 0.7, 0, 0, TAU);
      ctx.fill();
      if (b.ammo === 'chain') {
        // Two balls and a length of chain, tumbling end over end.
        const a = b.spin + b.t * 18;
        const l = Math.max(3, 1.6 * s);
        const dx = Math.cos(a) * l;
        const dy = Math.sin(a) * l;
        ctx.strokeStyle = '#6b5a4a';
        ctx.lineWidth = Math.max(1.2, 0.5 * s);
        ctx.beginPath();
        ctx.moveTo(q.x - dx, q.y - dy);
        ctx.lineTo(q.x + dx, q.y + dy);
        ctx.stroke();
        for (const k of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(q.x + dx * k, q.y + dy * k, r * 0.8, 0, TAU);
          ctx.fillStyle = '#1b1715';
          ctx.fill();
        }
        continue;
      }
      ctx.beginPath();
      ctx.arc(q.x, q.y, r, 0, TAU);
      ctx.fillStyle = '#1b1715';
      ctx.fill();
      if (!grape && r > 2.5) {
        ctx.beginPath();
        ctx.arc(q.x - r * 0.35, q.y - r * 0.35, r * 0.3, 0, TAU);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.fill();
      }
    }
  }

  clear() {
    this.surface.length = 0;
    this.air.length = 0;
    this.balls = [];
  }
}
