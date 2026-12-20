// Stand-in frigates for the terrain test: not the game's ships (those are far too large a set of modules to bring
// along), but pixel frigates of the same size and look, baked the same way, a picture for each of 16 headings to the
// sun, drawn turned. Each pair sails round a ring of open water in a running fight, firing as her guns bear: a
// rippling broadside, muzzle flashes, smoke, the shot flying, and splashes, splinters or sand where it falls.

import { hash, ART_UNIT as U, canvasOf } from 'game/pixels.js';
import { DAY, word } from 'game/palette.js';
import { ISO, landAt } from './terrain.js';

const SX = -0.6, SY = -0.8;
const BINS = 16;
const SPEED = 9;          // world units a second
const RELOAD = 7;         // seconds to load a broadside
const RANGE = 115;        // world units the guns reach
const ARC = 0.85;         // radians either side of the beam a broadside bears
const BALL_SPEED = 150;   // world units a second
const SPREAD = 6;         // world units, the scatter of the shot about her middle
const GUN_XS = [-10, -5.5, -1, 3.5, 8];
const MASTS = [{ x: 9, s: 6.6 }, { x: 0.5, s: 7.6 }, { x: -8.5, s: 5.4 }];
const WIND = 0.55;        // radians: the way the smoke drifts
const WX = Math.cos(WIND) * 2.2, WY = Math.sin(WIND) * 2.2;
const CAST = 0.45;

/**
 * The rings of open water the fights are sailed round: middle, and the two ships' radii. Each was slid in toward the
 * island until her outer ring just touched the edge of the shallows, so the fights are sailed along the reef.
 */
export const RINGS = [
  { x: 133, y: 139, r: [58, 82] },
  { x: -151, y: -103, r: [56, 80] },
  { x: 365, y: -217, r: [52, 74] },
  { x: 295, y: 103, r: [55, 78] },
  { x: -185, y: 197, r: [55, 78] },
  { x: -340, y: -255, r: [46, 66] },
];

const R = {
  ...DAY,
  sand: ['#8a5c34', '#b9854a', '#d7ab69', '#ebca8c', '#f7e2b0', '#fff3d6'],
  foam: ['#aeeeff', '#e2f6ff', '#ffffff'],
};

/** Her half breadth `x` units along her (bow at +17.5): fine at the bow, a square transom aft. */
function halfW(x) {
  if (x < -16.5 || x > 17.5) return 0;
  if (x > -1) return 4.8 * Math.pow(Math.max(0, 1 - ((x + 1) / 18.5) ** 2), 0.6);
  return 4.8 * (1 - 0.25 * ((x + 1) / 15.5) ** 2);
}

/** Paint a frigate in her side's colours, lit for sun bin `bin`: her deck, rail, guns and rig, and their silhouettes. */
function paintFrigate(team, bin) {
  const h = (bin / BINS) * Math.PI * 2;
  const lx = SX * Math.cos(h) + SY * Math.sin(h), ly = -SX * Math.sin(h) + SY * Math.cos(h);
  const side = team === 'player' ? 'blue' : 'red';
  const sail = team === 'player' ? 'canvas' : 'dusk';
  const W = Math.ceil(42 * U), H = Math.ceil(17 * U);
  const ox = Math.round(17.5 * U), oy = Math.round(H / 2);
  const hull = new Uint32Array(W * H), rig = new Uint32Array(W * H);
  const put = (arr, i, j, ramp, t) => {
    if (i < 0 || j < 0 || i >= W || j >= H) return;
    const r = R[ramp];
    arr[j * W + i] = word(r[Math.max(0, Math.min(r.length - 1, Math.round(t)))]);
  };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5 - ox) / U, y = (j + 0.5 - oy) / U;
    const hw = halfW(x);
    // The bowsprit.
    if (x > 17 && x < 24 && Math.abs(y) < 0.35) { put(hull, i, j, 'wood', 3 + (y < 0 ? 1 : 0)); continue; }
    if (Math.abs(y) >= hw) continue;
    if (Math.abs(y) > hw - 2 / U || x < -16.5 + 1.5 / U) {
      const n = x < -16.5 + 1.5 / U ? -lx : Math.sign(y) * ly;
      put(hull, i, j, side, 2 + n * 1.6);
      continue;
    }
    const raised = x < -8 || x > 11;
    const row = Math.floor((y + 5) * U / 3);
    let t = raised ? 5 : 4;
    if (((j - oy) % 3 + 3) % 3 === 0) t--;
    if ((i + row * 7) % 23 === 0) t--;
    if (Math.abs(x + 8) < 0.5 / U * 2 || Math.abs(x - 11) < 0.5 / U * 2) t = 3;
    if (x > 1.5 && x < 4.5 && Math.abs(y) < 1.6) { put(hull, i, j, 'ink', 1); continue; }
    if (x > -4 && x < -1.5 && Math.abs(y) < 1.4) { put(hull, i, j, 'wood', ((i + j) % 2) ? 1 : 2); continue; }
    put(hull, i, j, 'wood', t);
  }
  // The guns, run out through her rail.
  for (const gx of GUN_XS) for (const s of [-1, 1]) {
    const hw = halfW(gx);
    for (let x = gx - 0.55; x <= gx + 0.55; x += 1 / U) for (let y = hw - 1.7; y <= hw - 0.7; y += 1 / U)
      put(hull, Math.floor(ox + x * U), Math.floor(oy + s * y * U), 'wood', 1);
    for (let y = hw - 1.5; y <= hw + 0.5; y += 1 / U) for (let k = 0; k < 2; k++)
      put(hull, Math.floor(ox + gx * U) + k, Math.floor(oy + s * y * U), 'iron', k === 0 ? 2 + (lx > 0 ? 1 : 0) : 1);
  }
  // The ensign on her port quarter.
  for (let x = -19.6; x < -17; x += 1 / U) for (let y = -2.9; y < -1.3; y += 1 / U)
    put(hull, Math.floor(ox + x * U), Math.floor(oy + y * U), Math.abs(y + 2.1) < 0.25 ? 'white' : side, Math.abs(y + 2.1) < 0.25 ? 5 : 2);
  // The rig: a square sail a mast, filled forward by the wind, its yard along its after edge, the top over the mast.
  for (const { x: mx, s } of MASTS) {
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = (i + 0.5 - ox) / U, y = (j + 0.5 - oy) / U;
      if (Math.abs(y) > s) continue;
      const f = y / s;
      const front = mx + 0.6 + 2.2 * (1 - f * f);
      if (x < mx - 0.2 || x > front) continue;
      const nx = 0.75, ny = 0.66 * f;
      const l = nx * lx + ny * ly;
      let t = 1.7 + 1.3 * l;
      if (Math.round((y + 10) * U) % 9 === 0) t -= 0.6;
      if (x < mx + 0.25) t = -1;
      if (t < 0) put(rig, i, j, 'wood', 1);
      else put(rig, i, j, sail, t);
    }
    for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++) if (di * di + dj * dj <= 4)
      put(rig, Math.round(ox + mx * U) + di, oy + dj, 'wood', 2 - (di * lx + dj * ly > 0 ? -1 : 0));
  }
  // Her hull and her rig apart, so her men can be drawn between them: on her deck, under her canvas.
  return { cv: canvasOf(hull, W, H), rig: canvasOf(rig, W, H), w: W, h: H, ox, oy };
}

/** The shape of her hull and of her rig, each a flat shadow colour, for her shadows on the water. */
function silhouettes() {
  const s = paintFrigate('player', 0);
  const W = s.w, H = s.h;
  const shade = word('#a9b0d2');
  const hull = new Uint32Array(W * H), rig = new Uint32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5 - s.ox) / U, y = (j + 0.5 - s.oy) / U;
    if (Math.abs(y) < halfW(x) || (x > 17 && x < 24 && Math.abs(y) < 0.35)) hull[j * W + i] = shade;
    for (const { x: mx, s: sp } of MASTS) {
      const f = y / sp;
      if (Math.abs(f) <= 1 && x >= mx - 0.2 && x <= mx + 0.6 + 2.2 * (1 - f * f)) rig[j * W + i] = shade;
    }
  }
  return { hull: canvasOf(hull, W, H), rig: canvasOf(rig, W, H) };
}

let LOOKS = null;
/** Every picture of a frigate, painted once: both sides at every sun bin, and the shadows. */
export function bakeShips() {
  const t0 = performance.now();
  LOOKS = { player: [], enemy: [], ...silhouettes(), men: bakeMen() };
  for (let b = 0; b < BINS; b++) { LOOKS.player.push(paintFrigate('player', b)); LOOKS.enemy.push(paintFrigate('enemy', b)); }
  return performance.now() - t0;
}

class Frigate {
  constructor(team, ring, radius, phase) {
    Object.assign(this, { team, ring, radius, a: phase, x: 0, y: 0, heading: 0, load: { port: Math.random() * RELOAD, starboard: Math.random() * RELOAD }, wake: [], wakeT: 0 });
    this.men = muster();
    this.place();
  }
  place() {
    const r = this.ring;
    this.x = r.x + Math.cos(this.a) * this.radius;
    this.y = r.y + Math.sin(this.a) * this.radius;
    this.heading = this.a + Math.PI / 2;
  }
  get forward() { return { x: Math.cos(this.heading), y: Math.sin(this.heading) }; }
  /** From her own frame (bow +x, starboard +y) to the world. */
  world(lx, ly) {
    const c = Math.cos(this.heading), s = Math.sin(this.heading);
    return { x: this.x + lx * c - ly * s, y: this.y + lx * s + ly * c };
  }
  local(wx, wy) {
    const dx = wx - this.x, dy = wy - this.y, c = Math.cos(this.heading), s = Math.sin(this.heading);
    return { x: dx * c + dy * s, y: -dx * s + dy * c };
  }
}

/** The fights: a pair of frigates a ring, the player's inside, the enemy's outside, sailing the same way. */
export class Fleet {
  constructor(map, fx) {
    this.map = map;
    this.fx = fx;
    this.ships = [];
    this.balls = [];
    this.hits = 0;
    this.shots = 0;
    this.showMen = true;
    this.menMs = 0;
    this.menDrawn = 0;
  }

  /** Muster `n` ships (an even number), a pair to each ring in turn. */
  muster(n) {
    this.ships = [];
    for (let k = 0; k < n / 2; k++) {
      const ring = RINGS[k % RINGS.length];
      const a = k === 0 ? -Math.PI / 2 - 0.45 : hash(k, 3, 9) * Math.PI * 2; // the first pair starts in view, off the shore
      this.ships.push(new Frigate('player', ring, ring.r[0], a));
      this.ships.push(new Frigate('enemy', ring, ring.r[1], a + 0.15));
    }
  }

  update(dt, time) {
    for (const s of this.ships) {
      // The inner ship sails a little faster round, so the two draw ahead and fall back in turn.
      const v = SPEED * (s.team === 'player' ? 1 : 1.18 + 0.1 * Math.sin(time * 0.07 + s.ring.x));
      s.a += (v / s.radius) * dt;
      s.place();
      this.#work(s, dt, time);
      s.wakeT -= dt;
      if (s.wakeT <= 0) {
        s.wakeT = 0.2;
        const st = s.world(-16.5, 0);
        s.wake.unshift({ x: st.x, y: st.y, h: s.heading, t: time });
        if (s.wake.length > 32) s.wake.pop();
      }
      for (const side of ['port', 'starboard']) {
        s.load[side] -= dt;
        if (s.load[side] > 0) continue;
        const foe = this.#bearing(s, side);
        if (!foe) continue;
        s.load[side] = RELOAD + Math.random() * 1.5;
        this.#broadside(s, side, foe);
      }
    }
    for (const b of this.balls) {
      b.t += dt;
      if (b.fuse > 0) { b.fuse -= dt; b.t = 0; continue; }
      const f = Math.min(1, b.t / b.T);
      b.x = b.x0 + (b.x1 - b.x0) * f;
      b.y = b.y0 + (b.y1 - b.y0) * f;
      b.z = 3 + 6 * f * (1 - f) - 3 * f;
      if (!b.flash) { b.flash = true; this.#muzzle(b); }
      if (f > 0.05 && landAt(this.map, b.x, b.y)) { this.fx.dust(b.x, b.y); b.done = true; continue; }
      if (f >= 1) { this.#fall(b); b.done = true; }
    }
    this.balls = this.balls.filter((b) => !b.done);
  }

  /** Her men about their work: the gun crews heaving while their side loads, the rest walking the deck. */
  #work(s, dt, time) {
    for (const m of s.men) {
      if (m.job === 'gun') {
        const left = s.load[m.side > 0 ? 'starboard' : 'port'];
        m.frame = left > 0.4 && left < RELOAD - 0.6 ? (Math.floor(time * 2.5 + m.seed * 4) % 2 ? WORK : STAND) : STAND;
        m.face = m.side;
        continue;
      }
      if (m.job !== 'walk') { m.frame = STAND; continue; }
      if (m.wait > 0) { m.wait -= dt; m.frame = STAND; continue; }
      const dx = m.tx - m.x, dy = m.ty - m.y, d = Math.hypot(dx, dy);
      if (d < 0.2) { m.wait = 0.8 + Math.random() * 2.5; deckSpot(m); continue; }
      const v = Math.min(d, 2.4 * dt);
      m.x += (dx / d) * v; m.y += (dy / d) * v;
      m.frame = Math.floor(time * 4 + m.seed * 2) % 2 ? WALK1 : WALK2;
      m.dir = Math.atan2(dy, dx);
    }
  }

  /** The enemy her `side` battery bears on, nearest first, if any. */
  #bearing(s, side) {
    let best = null, bd = RANGE;
    const sgn = side === 'starboard' ? 1 : -1;
    for (const o of this.ships) {
      if (o.team === s.team) continue;
      const l = s.local(o.x, o.y);
      const d = Math.hypot(l.x, l.y);
      if (d > bd || Math.sign(l.y) !== sgn) continue;
      if (Math.abs(Math.atan2(l.x, Math.abs(l.y))) > ARC) continue;
      best = o; bd = d;
    }
    return best;
  }

  #broadside(s, side, foe) {
    const sgn = side === 'starboard' ? 1 : -1;
    GUN_XS.forEach((gx, k) => {
      const m = s.world(gx, sgn * (halfW(gx) + 0.6));
      const fuse = k * 0.09 + Math.random() * 0.12;
      const lead = Math.hypot(foe.x - m.x, foe.y - m.y) / BALL_SPEED + fuse;
      const fw = foe.forward;
      const v = SPEED * 1.1;
      const tx = foe.x + fw.x * v * lead + gaussish() * SPREAD * 1.6, ty = foe.y + fw.y * v * lead + gaussish() * SPREAD;
      const d = Math.hypot(tx - m.x, ty - m.y);
      this.balls.push({ x0: m.x, y0: m.y, x1: tx, y1: ty, x: m.x, y: m.y, z: 3, t: 0, T: d / BALL_SPEED, fuse, foe, from: s, nx: -Math.sin(s.heading) * sgn, ny: Math.cos(s.heading) * sgn });
      this.shots++;
    });
  }

  #muzzle(b) {
    this.fx.flash(b.x0, b.y0, b.nx, b.ny);
    this.fx.smoke(b.x0, b.y0, b.nx, b.ny);
  }

  /** Where a ball falls: into her if it strikes her hull, else into the sea. */
  #fall(b) {
    for (const o of this.ships) {
      const l = o.local(b.x, b.y);
      if (Math.abs(l.y) < halfW(l.x) + 0.3) { this.hits++; this.fx.splinters(b.x, b.y, b.x1 - b.x0, b.y1 - b.y0); return; }
    }
    this.fx.splash(b.x, b.y);
  }

  /** Every ship's shadow, under every ship. */
  drawShadows(ctx, cam) {
    const p = cam.scale / U;
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = p < 1;
    let n = 0;
    for (const s of this.ships) {
      if (!cam.inSight(s.x, s.y, 30)) continue;
      for (const [cv, hgt] of [[LOOKS.hull, 1.6], [LOOKS.rig, 11]]) {
        const at = cam.toScreen(s.x - SX * hgt * CAST, s.y - SY * hgt * CAST);
        stampTurned(ctx, cv, LOOKS.player[0], at, s.heading, p);
      }
      n++;
    }
    ctx.globalCompositeOperation = 'source-over';
    return n;
  }

  /** Every ship in sight, turned to her heading and lit for it. */
  draw(ctx, cam, dpr) {
    const p = cam.scale / U;
    this.menMs = 0;
    this.menDrawn = 0;
    ctx.imageSmoothingEnabled = p < 1;
    let n = 0;
    const order = this.ships.filter((s) => cam.inSight(s.x, s.y, 30)).sort((a, b) => a.y - b.y);
    for (const s of order) {
      const bin = ((Math.round((s.heading / (Math.PI * 2)) * BINS) % BINS) + BINS) % BINS;
      const look = LOOKS[s.team][bin];
      const at = cam.toScreen(s.x, s.y);
      stampTurned(ctx, look.cv, look, at, s.heading, p);
      const t0 = performance.now();
      if (this.showMen) this.menDrawn += drawMen(ctx, cam, s, p, dpr);
      this.menMs += performance.now() - t0;
      stampTurned(ctx, look.rig, look, at, s.heading, p);
      n++;
    }
    ctx.imageSmoothingEnabled = false;
    return n;
  }

  /** The shot in flight: a ball, lifted by its height, and its shadow on the water below. */
  drawBalls(ctx, cam, dpr) {
    const p = Math.max(cam.scale / U, 1 / dpr);
    const dev = (v) => Math.round(v * dpr) / dpr;
    const sh = new Path2D(), ball = new Path2D(), streak = new Path2D();
    for (const b of this.balls) {
      if (b.fuse > 0 || !cam.inSight(b.x, b.y, 4)) continue;
      const s = cam.toScreen(b.x, b.y);
      const lift = b.z * ISO * cam.scale;
      sh.rect(dev(s.x), dev(s.y), dev(2 * p), dev(p));
      ball.rect(dev(s.x), dev(s.y - lift), dev(2 * p), dev(2 * p));
      const dx = (b.x1 - b.x0), dy = (b.y1 - b.y0), d = Math.hypot(dx, dy) || 1;
      for (let k = 1; k <= 3; k++) streak.rect(dev(s.x - (dx / d) * k * 2 * p), dev(s.y - lift - (dy / d) * k * 2 * p), dev(p), dev(p));
    }
    ctx.fillStyle = '#a9b0d2';
    ctx.globalCompositeOperation = 'multiply';
    ctx.fill(sh);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = DAY.white[4]; ctx.fill(streak);
    ctx.fillStyle = DAY.iron[0]; ctx.fill(ball);
  }

  /** The foam of her wake, and the bow wave, as crisp marks on the water. */
  drawWakes(ctx, cam, dpr, time) {
    const p = cam.scale / U;
    if (p * dpr < 0.5) return 0;
    const q = Math.max(p, 1 / dpr);
    const dev = (v) => Math.round(v * dpr) / dpr;
    const white = new Path2D(), pale = new Path2D();
    let n = 0;
    for (const s of this.ships) {
      if (!cam.inSight(s.x, s.y, 60)) continue;
      s.wake.forEach((w, k) => {
        const age = time - w.t;
        const spread = 0.6 + age * 0.55;
        const nx = -Math.sin(w.h), ny = Math.cos(w.h);
        for (const sg of [-1, 1]) {
          if (hash(k + Math.round(w.t * 5), sg, 3) < age / 6.5) continue;
          const at = cam.toScreen(w.x + nx * spread * sg, w.y + ny * spread * sg);
          (age < 2 ? white : pale).rect(dev(at.x), dev(at.y), dev(2 * q), dev(q));
          n++;
        }
        if (k % 2 === 0 && age < 3) {
          const at = cam.toScreen(w.x, w.y);
          pale.rect(dev(at.x), dev(at.y), dev(q), dev(q));
        }
      });
      for (const sg of [-1, 1]) for (let k = 0; k < 4; k++) {
        const at = cam.toScreen(...Object.values(s.world(15 - k * 1.6, sg * (halfW(15 - k * 1.6) + 0.5 + k * 0.25))));
        (k < 2 ? white : pale).rect(dev(at.x), dev(at.y), dev(q), dev(q));
      }
    }
    ctx.fillStyle = R.foam[1]; ctx.fill(pale);
    ctx.fillStyle = R.foam[2]; ctx.fill(white);
    return n;
  }
}

/** Stamp a ship's picture with its origin at screen point `at`, turned to `heading`. */
function stampTurned(ctx, cv, look, at, heading, p) {
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(heading);
  ctx.drawImage(cv, -look.ox * p, -look.oy * p, look.w * p, look.h * p);
  ctx.restore();
}

const gaussish = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;

// ---------------------------------------------------------------- the smoke, flashes and splashes
/**
 * Particles: squares of the palette, each passing through its colours as it ages, some lifted off the water
 * (`z`, drawn up the screen as the trees are). Kept in one array and drawn in one path a colour.
 */
export class Effects {
  constructor() { this.list = []; }
  add(x, y, o) { this.list.push({ x, y, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, t: 0, size: 1, grow: 0, ...o }); }

  flash(x, y, nx, ny) {
    for (let k = 0; k < 7; k++) this.add(x + nx * k * 0.5, y + ny * k * 0.5, { z: 2.5, life: 0.09 + Math.random() * 0.08, cols: [DAY.white[5], DAY.gold[3], DAY.gold[2], DAY.fire[1]], size: 2 + (k < 3 ? 1 : 0) });
  }
  smoke(x, y, nx, ny) {
    for (let k = 0; k < 9; k++) {
      const v = 3 + Math.random() * 9;
      this.add(x + nx * 1.5, y + ny * 1.5, {
        z: 2.5, vx: nx * v + (Math.random() - 0.5) * 3, vy: ny * v + (Math.random() - 0.5) * 3, vz: 0.6 + Math.random() * 0.8, drag: 1.2,
        wind: true, life: 2.2 + Math.random() * 2.2, size: 2 + Math.random() * 2, grow: 1.6,
        cols: [DAY.white[5], DAY.white[4], DAY.white[4], DAY.white[3], DAY.white[3]],
      });
    }
  }
  splash(x, y) {
    for (let k = 0; k < 12; k++) {
      const a = Math.random() * Math.PI * 2, v = Math.random() * 2;
      this.add(x, y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 7 + Math.random() * 9, g: 26, life: 0.6 + Math.random() * 0.5, size: 1 + (k < 4 ? 1 : 0), cols: [R.foam[2], R.foam[1], R.foam[0]] });
    }
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      this.add(x, y, { vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, drag: 2, life: 0.9, cols: [R.foam[2], R.foam[1], R.foam[0]] });
    }
  }
  splinters(x, y, dx, dy) {
    const d = Math.hypot(dx, dy) || 1;
    for (let k = 0; k < 10; k++) {
      const v = 3 + Math.random() * 8;
      this.add(x, y, { z: 2, vx: (dx / d) * v + (Math.random() - 0.5) * 6, vy: (dy / d) * v + (Math.random() - 0.5) * 6, vz: 3 + Math.random() * 6, g: 22, drag: 0.5, life: 0.6 + Math.random() * 0.5, cols: [DAY.wood[5], DAY.wood[3], DAY.wood[2]] });
    }
    for (let k = 0; k < 4; k++) this.add(x, y, { z: 2, vx: (Math.random() - 0.5) * 3, vy: (Math.random() - 0.5) * 3, vz: 1, drag: 1, wind: true, life: 1.4 + Math.random(), size: 2, grow: 1.2, cols: [DAY.white[3], DAY.white[2], DAY.white[1]] });
  }
  dust(x, y) {
    for (let k = 0; k < 9; k++) {
      const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * 3;
      this.add(x, y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 2 + Math.random() * 3, g: 6, drag: 1.5, wind: true, life: 1 + Math.random() * 0.8, size: 1 + Math.random() * 2, grow: 0.8, cols: [R.sand[4], R.sand[3], R.sand[2]] });
    }
  }

  update(dt) {
    for (const q of this.list) {
      q.t += dt;
      const k = Math.exp(-q.drag * dt);
      q.vx *= k; q.vy *= k;
      q.x += (q.vx + (q.wind ? WX : 0)) * dt;
      q.y += (q.vy + (q.wind ? WY : 0)) * dt;
      q.vz -= q.g * dt;
      q.z = Math.max(0, q.z + q.vz * dt);
      q.size += q.grow * dt;
    }
    this.list = this.list.filter((q) => q.t < q.life);
  }

  /** Every particle in sight, a path a colour, so a frame fills each colour once. Returns how many. */
  draw(ctx, cam, dpr) {
    const p = Math.max(cam.scale / U, 1 / dpr);
    const dev = (v) => Math.round(v * dpr) / dpr;
    const paths = new Map();
    let n = 0;
    for (const q of this.list) {
      if (!cam.inSight(q.x, q.y, 6)) continue;
      const f = q.t / q.life;
      const col = q.cols[Math.min(q.cols.length - 1, Math.floor(f * q.cols.length))];
      // Smoke thins away as it goes, by shrinking rather than fading: no half-clear pixels.
      const size = Math.max(1, Math.round(q.size * (f > 0.7 ? (1 - f) / 0.3 : 1)));
      const s = cam.toScreen(q.x, q.y);
      let path = paths.get(col);
      if (!path) paths.set(col, (path = new Path2D()));
      path.rect(dev(s.x - (size * p) / 2), dev(s.y - q.z * ISO * cam.scale - (size * p) / 2), dev(size * p), dev(size * p));
      n++;
    }
    for (const [col, path] of paths) { ctx.fillStyle = col; ctx.fill(path); }
    return n;
  }
}

// ---------------------------------------------------------------- her people
// Upright pixel sailors, 5 by 8 pixels of art as the game's are, stood on her top-down deck: a striped shirt in her
// side's colours, white trousers, a tarred hat (a red cap for the enemy). Drawn as the game draws hers: a stamp from
// one sheet a man, upright on the screen whichever way she heads, the nearer over the further.
const STAND = 0, WALK1 = 1, WALK2 = 2, WORK = 3;
const FIGURES = {
  front: [
    ['.hhh.', '.sss.', 'aSSSa', 'aWWWa', 'sSSSs', '.TTT.', '.T.T.', '.k.k.'],
    ['.hhh.', '.sss.', 'aSSSa', 'aWWWa', 'sSSSs', '.TTT.', 'T...T', 'k...k'],
    ['.hhh.', '.sss.', 'aSSSa', 'aWWWa', 'sSSSs', '.TTT.', '.TT..', '.kk..'],
    ['shhhs', 'asssa', 'aSSSa', '.WWW.', '.SSS.', '.TTT.', '.T.T.', 'kk.kk'],
  ],
  back: [
    ['.hhh.', '.rrr.', 'aSSSa', 'aWWWa', 'sSSSs', '.TTT.', '.T.T.', '.k.k.'],
    ['.hhh.', '.rrr.', 'aSSSa', 'aWWWa', 'sSSSs', '.TTT.', 'T...T', 'k...k'],
    ['.hhh.', '.rrr.', 'aSSSa', 'aWWWa', 'sSSSs', '.TTT.', '..TT.', '..kk.'],
    ['shhhs', 'arrra', 'aSSSa', '.WWW.', '.SSS.', '.TTT.', '.T.T.', 'kk.kk'],
  ],
};
const LOOKS_A_SIDE = 3;
const cell = (team, look, view, frame) => (((team * LOOKS_A_SIDE + look) * 2 + view) * 4 + frame);

/** Paint every sailor once into one sheet: each side, each look, front and back, each frame. */
function bakeMen() {
  const n = 2 * LOOKS_A_SIDE * 2 * 4;
  const W = n * 5, H = 8;
  const words = new Uint32Array(W * H);
  const skins = [DAY.skin[3], DAY.skin[2], DAY.skin[1]];
  const hairs = [DAY.hair[0], DAY.hair[1], DAY.hair[0]];
  for (let team = 0; team < 2; team++) for (let look = 0; look < LOOKS_A_SIDE; look++) {
    const side = team === 0 ? DAY.blue : DAY.red;
    const col = {
      h: team === 0 ? DAY.ink[1] : DAY.red[1 + (look % 2)], s: skins[look], r: hairs[look],
      a: side[2], S: side[2], W: DAY.white[5], T: DAY.canvas[2 - (look === 2 ? 1 : 0)], k: DAY.ink[0],
    };
    ['front', 'back'].forEach((view, v) => FIGURES[view].forEach((rows, f) => {
      const x0 = cell(team, look, v, f) * 5;
      rows.forEach((row, j) => [...row].forEach((ch, i) => { if (col[ch]) words[j * W + x0 + i] = word(col[ch]); }));
    }));
  }
  return canvasOf(words, W, H);
}

/** Her company: three hands at each gun, a helmsman and an officer aft, and the rest about the deck. */
function muster() {
  const men = [];
  let seed = 0;
  const man = (o) => men.push({ frame: STAND, face: 1, wait: 0, dir: 0, look: men.length % LOOKS_A_SIDE, seed: hash(seed++, 5, 11), ...o });
  for (const gx of GUN_XS) for (const sg of [-1, 1]) {
    const hw = halfW(gx);
    man({ job: 'gun', side: sg, x: gx - 0.9, y: sg * (hw - 2.1) });
    man({ job: 'gun', side: sg, x: gx + 0.9, y: sg * (hw - 2.1) });
    man({ job: 'gun', side: sg, x: gx, y: sg * (hw - 3.1) });
  }
  man({ job: 'helm', x: -13, y: 0 });
  man({ job: 'helm', x: -11.5, y: -2 });
  for (let k = 0; k < 14; k++) { const m = { job: 'walk' }; deckSpot(m); m.x = m.tx; m.y = m.ty; m.wait = Math.random() * 3; man(m); }
  return men;
}

/** Somewhere on her deck to walk to, clear of her rail. */
function deckSpot(m) {
  const x = -13 + Math.random() * 27;
  const w = Math.max(0, halfW(x) - 1.8);
  m.tx = x; m.ty = (Math.random() * 2 - 1) * w;
}

/**
 * Her men in sight, upright, nearest last. Far out (under a screen pixel a pixel of art) each is a dot of his shirt's
 * colour, as the game draws them. Returns how many.
 */
function drawMen(ctx, cam, s, p, dpr) {
  const c = Math.cos(s.heading), sn = Math.sin(s.heading);
  const dev = (v) => Math.round(v * dpr) / dpr;
  const team = s.team === 'player' ? 0 : 1;
  const list = s.men.map((m) => {
    const at = cam.toScreen(s.x + m.x * c - m.y * sn, s.y + m.x * sn + m.y * c);
    return { m, x: at.x, y: at.y };
  }).sort((a, b) => a.y - b.y);
  if (p * dpr < 1) {
    ctx.fillStyle = team === 0 ? DAY.blue[3] : DAY.red[2];
    const d = 1 / dpr;
    for (const { x, y } of list) ctx.fillRect(dev(x), dev(y), d, d);
    return list.length;
  }
  ctx.imageSmoothingEnabled = false;
  const sheet = LOOKS.men;
  for (const { m, x, y } of list) {
    // Which way he faces on the screen: toward the bottom of it shows his face.
    const ang = m.job === 'gun' ? s.heading + (m.face > 0 ? Math.PI / 2 : -Math.PI / 2) : m.job === 'walk' ? s.heading + m.dir : s.heading;
    const view = Math.sin(ang) >= -0.2 ? 0 : 1;
    const k = cell(team, m.look, view, m.frame);
    ctx.drawImage(sheet, k * 5, 0, 5, 8, dev(x - 2.5 * p), dev(y - 7.5 * p), dev(5 * p), dev(8 * p));
  }
  return list.length;
}
