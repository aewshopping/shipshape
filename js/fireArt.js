// Fire and explosions, as they're drawn: a ship's charred planking, the flames
// and embers on her deck and in her canvas, the smoke and sparks going up, the
// water flung over it, and her magazine going up. Pixel art like the rest of
// the map: every picture is painted once, from a formula, when a fire first
// needs it, and only stamped after that; there's one set for every ship, a
// bigger explosion being more blasts, never bigger pixels.
//
// Only for show. What burns, and what an explosion sets alight or stoves in,
// is decided in fire.js, shipboard.js and combat.js; the wreckage falling here
// lands where it will, and means nothing.

import { FIRE, MORTAR } from './config.js';
import { RAMPS as R, DAY, word, lightNow, onRelight, SHADE } from './palette.js';
import { ART_UNIT as U, SUN, canvasOf, paperOf, pixelsOf, retire, hash, sunBin, thinned, thickened } from './pixels.js';
import { ART, bake, lookOf, sunFor, GUN_CELL, SAIL_RAMP } from './sprites.js';
import { fallOf, shaded } from './shadows.js';
import { fortCovers, ruinOf, HIGH_RUIN } from './fortArt.js';
import { clamp, clamp01, lerp, rand } from './util.js';

const TAU = Math.PI * 2;
const LIFT = 0.5;      // how far up the screen a thing is drawn for each unit of its height, as effects.js has it

// ---------------------------------------------------------------- noise

/** Smooth noise in [0, 1), coming round every `wrap` knots down if one is given. */
function vnoise(x, y, seed, wrap = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const w = wrap ? (k) => ((k % wrap) + wrap) % wrap : (k) => k;
  const a = hash(xi, w(yi), seed), b = hash(xi + 1, w(yi), seed), c = hash(xi, w(yi + 1), seed), d = hash(xi + 1, w(yi + 1), seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
const fbm = (x, y, seed) => (vnoise(x, y, seed) * 4 + vnoise(x * 2.03, y * 2.03, seed + 17) * 2 + vnoise(x * 4.1, y * 4.1, seed + 34)) / 7;

// ---------------------------------------------------------------- pictures

/** A sheet of `cols` by `rows` cells, `w` by `h` pixels each: `fn(col, row, i, j)` a pixel's colour, or null. */
function sheet(cols, rows, w, h, fn) {
  const words = new Uint32Array(cols * w * rows * h);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const col = fn(c, r, i, j);
    if (col) words[(r * h + j) * cols * w + c * w + i] = word(col);
  }
  return { cv: canvasOf(words, cols * w, rows * h), w, h };
}

const FLAME_SIZES = [[6, 9], [9, 13], [13, 20], [17, 29]];
const FLAME_FRAMES = 12;
const FLAME_KINDS = 3;
/** Tongues of flame, a few sizes, each a loop of frames: the noise climbs through them and comes round. They give their own light: the day's colours always. */
function paintFlames() {
  const hot = [[0.8, DAY.gold[3]], [0.58, DAY.gold[2]], [0.4, DAY.fire[2]], [0.23, DAY.fire[1]], [0.1, DAY.fire[0]]];
  return FLAME_SIZES.map(([w, h], s) => sheet(FLAME_FRAMES, FLAME_KINDS, w, h, (f, kind, i, j) => {
    const v = 1 - (j + 0.5) / h; // 0 at its foot, 1 at the tip
    const u = (i + 0.5 - w / 2) / (w / 2);
    const ph = f / FLAME_FRAMES;
    const seed = 300 + kind * 7 + s;
    const sway = v * 0.4 * Math.sin(TAU * (v * 0.8 - ph) + kind * 2);
    const n = vnoise(u * 1.7 + 9, v * 3.4 - ph * 4, seed, 4);
    const wide = 0.95 * (1 - v) ** 0.7 * Math.min(1, 0.55 + v * 3);
    const heat = 1.05 - Math.abs(u - sway) / Math.max(0.05, wide) * 0.8 + (n - 0.5) * 1.3 * (0.25 + v) - v * 0.55;
    for (const [t, c] of hot) if (heat > t) return c;
    return null;
  }));
}

const BALL_SIZES = [12, 20, 32, 46, 62]; // radius of a fireball at its full size, in pixels of art
const BALL_FRAMES = 16;
const BALL_KINDS = 2;
/**
 * A fireball of radius `rad`: white-hot, it swells, its billows swelling with it, cools through yellow, orange and
 * red from the rim inward to soot, and is eaten away in holes.
 */
function paintBall(rad) {
  const w = Math.ceil(rad * 2.6);
  const hot = [[0.98, DAY.white[5]], [0.8, DAY.gold[3]], [0.64, DAY.gold[2]], [0.49, DAY.fire[2]], [0.35, DAY.fire[1]], [0.24, DAY.fire[0]], [0.15, DAY.red[0]]];
  return sheet(BALL_FRAMES, BALL_KINDS, w, w, (f, kind, i, j) => {
    const t = f / (BALL_FRAMES - 1);
    const r = rad * (0.4 + 0.6 * (1 - (1 - Math.min(1, t * 1.9)) ** 2)) * (1 + 0.1 * t);
    const x = (i + 0.5 - w / 2) / r, y = (j + 0.5 - w / 2) / r;
    const d = Math.hypot(x, y);
    if (d > 1.3) return null;
    const seed = 500 + kind * 50 + rad;
    const rim = vnoise(x * 2.4 + 20, y * 2.4 + 20, seed);
    if (d + (rim - 0.5) * 0.5 > 1) return null;
    const n = fbm(x * 2.3 + 40, y * 2.3 + 40 + t * 0.7, seed + 5);
    if (t > 0.5 && fbm(x * 3 + 60, y * 3 + 60, seed + 9) < 0.18 + (t - 0.5) * 1.15) return null;
    const heat = 1.3 - d * 0.62 + (n - 0.5) * 1.5 - t * 1.35;
    for (const [k, c] of hot) if (heat > k) return c;
    // Soot, its billows lit from the sun's side.
    const lit = n - fbm((x + SUN.x * 0.12) * 2.3 + 40, (y + SUN.y * 0.12) * 2.3 + 40 + t * 0.7, seed + 5);
    return R.dusk[lit > 0.05 ? 2 : lit > -0.03 ? 1 : 0];
  });
}

const SMOKE_SIZES = [7, 10, 13, 17, 22, 28, 35, 43];
const SMOKE_KINDS = 3;
const SMOKE_STAGES = 6;
/** Black smoke: a heap of billows, each lit from the sun's side, eaten away in stages as it thins. */
function paintSmoke() {
  return SMOKE_SIZES.map((w) => sheet(SMOKE_STAGES, SMOKE_KINDS, w, w, (st, kind, i, j) => {
    const r = w / 2;
    let best = null;
    for (let k = 0; k < 7; k++) {
      const a = (k / 6) * TAU + hash(k, kind, 61);
      const off = k ? r * (0.42 + 0.14 * hash(k, kind, 62)) : 0;
      const lr = k ? r * (0.34 + 0.1 * hash(k, kind, 63)) : r * 0.55;
      const dx = i + 0.5 - r - Math.cos(a) * off, dy = j + 0.5 - r - Math.sin(a) * off;
      const d = Math.hypot(dx, dy) / lr;
      if (d >= 1) continue;
      const lit = ((dx * SUN.x + dy * SUN.y) / lr) * 0.8 + ((i - r) * SUN.x + (j - r) * SUN.y) / r * 0.7;
      if (best === null || lit > best) best = lit;
    }
    if (best === null) return null;
    const hole = 0.55 * vnoise(i / 2.6, j / 2.6, 70 + kind) + 0.45 * hash(i, j, 71 + kind);
    if (hole < [0, 0.2, 0.34, 0.46, 0.57, 0.68][st]) return null;
    return best > 0.75 ? R.dusk[3] : best > 0.2 ? R.dusk[2] : best > -0.35 ? R.dusk[1] : R.dusk[0];
  }));
}

/** A length of timber `len` pixels by `th`, its ends splintered. */
function paintTimber(len, th, seed) {
  return withShadow(sheet(1, 1, len, th, (c, r, i, j) => {
    const end = Math.min(i, len - 1 - i);
    if (end < 3 && hash(i, j, seed) < 0.45) return null;
    if (end < 5 && hash(i, j, seed + 1) < 0.5) return R.ink[0];
    return R.wood[j === 0 ? 5 : j === th - 1 ? 1 : 3];
  }));
}

/** A scrap of her canvas, torn anyhow, its edge charred. */
function paintRag(ramp, w, seed) {
  return withShadow(sheet(1, 1, w, w, (c, r, i, j) => {
    const x = (i + 0.5) / w * 2 - 1, y = (j + 0.5) / w * 2 - 1;
    const d = Math.hypot(x, y * 1.4) + (vnoise(i / 3, j / 3, seed) - 0.5) * 0.8;
    if (d > 0.85) return null;
    if (d > 0.68) return hash(i, j, seed) < 0.4 ? DAY.fire[1] : R.ink[0];
    const r2 = R[ramp];
    return r2[Math.max(0, r2.length - 1 - Math.floor(vnoise(i / 2.5 + 9, j / 2.5, seed) * 3))];
  }));
}

/** The same shape all one colour (`hex`). */
function flat(src, hex, sx = 0, sy = 0, w = src.width, h = src.height) {
  const { cv, g } = paperOf(w, h);
  g.drawImage(src, sx, sy, w, h, 0, 0, w, h);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = hex;
  g.fillRect(0, 0, w, h);
  return cv;
}
function withShadow(sp) {
  sp.shadow = flat(sp.cv, SHADE);
  return sp;
}

const TIMBERS = [7, 9, 11, 13, 15, 17, 19, 21];  // lengths of her broken planks, in pixels
const SPARS = [12, 18, 26, 36, 48, 62];          // and of her yards and topmasts
const RAGS = [8, 9, 11, 12, 14, 16];             // and how broad the scraps of canvas are
/** What she's blown into: one set of pictures painted beforehand and shared by every piece, so none is painted as she goes up. */
function wreckOf(ramp) {
  PIC.timbers ??= TIMBERS.map((w, i) => paintTimber(w, i % 3 ? 2 : 3, i));
  PIC.spars ??= SPARS.map((w, i) => paintTimber(w, 3, 70 + i));
  if (!PIC.rags.has(ramp)) PIC.rags.set(ramp, RAGS.map((w, i) => paintRag(ramp, w, i)));
  return { timbers: PIC.timbers, spars: PIC.spars, rags: PIC.rags.get(ramp) };
}
/** Blocks of dressed stone, blown out of a battery's walls. */
const blocksOf = () => PIC.blocks ??= [[4, 3], [5, 4], [6, 4], [7, 5], [9, 5]].map(([w, h], k) => withShadow(sheet(1, 1, w, h, (c, r, i, j) => {
  if ((i === 0 || i === w - 1) && (j === 0 || j === h - 1) && hash(i, j, 90 + k) < 0.7) return null;
  return R.schist[i === 0 || j === 0 ? 5 : i === w - 1 || j === h - 1 ? 1 : 3];
})));
const anyOf = (list) => list[Math.floor(Math.random() * list.length)];
/** The spar nearest `len` pixels long. */
const sparOf = (spars, len) => spars.reduce((a, b) => (Math.abs(b.w - len) < Math.abs(a.w - len) ? b : a));

const EMBER = 6;        // pixels across a square of embers, as a square of the fire is
const EMBER_FRAMES = 8;
const EMBER_LEVELS = 3; // from a dying square to a fierce one
/** Embers glowing in the charred planking of a burning square. */
const paintEmbers = () => sheet(EMBER_FRAMES, EMBER_LEVELS, EMBER, EMBER, (f, l, i, j) => (
  hash(i + f * 7, j + l * 11, 82) < 0.055 * (l + 1) ? DAY.fire[hash(i, j, 84) < 0.5 ? 0 : 1] : null));

/** A soft round light, to be added to what's beneath. */
function paintGlow() {
  const { cv, g } = paperOf(128, 128);
  const n = parseInt(DAY.fire[1].slice(1), 16);
  const rgb = `${n >> 16}, ${(n >> 8) & 255}, ${n & 255}`;
  const f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  f.addColorStop(0, `rgba(${rgb}, 1)`);
  f.addColorStop(0.35, `rgba(${rgb}, 0.45)`);
  f.addColorStop(1, `rgba(${rgb}, 0)`);
  g.fillStyle = f;
  g.fillRect(0, 0, 128, 128);
  return cv;
}

const PIC = { balls: new Map(), rags: new Map() };
/** The flames, embers, light and smoke, painted when a fire first wants them. */
function paintAll() {
  PIC.flames ??= paintFlames();
  PIC.embers ??= paintEmbers();
  PIC.glow ??= paintGlow();
  PIC.smoke ??= paintSmoke();
}
/** A fireball's sheet by its place in BALL_SIZES, painted at first need. */
function ballOf(k) {
  if (!PIC.balls.has(k)) PIC.balls.set(k, paintBall(BALL_SIZES[k]));
  return PIC.balls.get(k);
}
/**
 * A mortar's shell, as it's seen close to on the steps of a magazine: as big as it is in the air, then smaller the deeper it is (`SHELL_WIDE`), and each
 * in the light, in the shade of the steps, and nearly lost in the dark.
 */
const SHELL_WIDE = [7, 7, 6, 5];
function paintShells() {
  return SHELL_WIDE.map((n) => sheet(3, 1, n, n, (shade, _, i, j) => {
    const u = (i + 0.5) / (n / 2) - 1, v = (j + 0.5) / (n / 2) - 1, r = Math.hypot(u, v);
    if (r > 1.06) return null;
    const lit = -(u + v) * 0.6 - r * 0.35; // from the upper left, as everything is
    const tone = (lit > 0.34 ? 4 : lit > 0.06 ? 3 : lit > -0.5 ? 2 : r > 0.9 ? 0 : 1) - shade;
    return R.iron[Math.max(0, tone)];
  }));
}
/** The fireballs take a moment to paint: a size a frame, beforehand, once a fire is burning anywhere. */
function readyBall() {
  const k = BALL_SIZES.findIndex((s, i) => !PIC.balls.has(i));
  if (k >= 0) ballOf(k);
}
onRelight(() => {
  PIC.shells = PIC.smoke = PIC.blocks = PIC.gunShade = PIC.timbers = PIC.spars = null;
  PIC.rags.clear();
  PIC.balls.clear();
});

// ---------------------------------------------------------------- where things are drawn

/**
 * The map as things are stamped on it: its canvas, the view (`cam`), device pixels a CSS pixel (`pr`), and a pixel of
 * art (`d`), and the time.
 */
export function glassOf(ctx, cam, pr, time) {
  return { ctx, cam, pr, d: (cam.scale * pr) / U, time };
}

/** Device pixels of a point of the world, `z` over the sea. */
function dev(G, x, y, z = 0) {
  const p = G.cam.toScreen(x, y - z * LIFT);
  return [p.x * G.pr, p.y * G.pr];
}

/** A point of a ship's frame (`o`: where that frame lies) in the world. */
function toSea(o, lx, ly) {
  const c = Math.cos(o.heading), s = Math.sin(o.heading);
  return { x: o.x + lx * c - ly * s, y: o.y + lx * s + ly * c };
}

/** Stamp a tongue of flame with its foot at device pixels (x, y): `size` 0 to 1, `id` its own number. */
function flame(ctx, d, time, x, y, size, id) {
  const s = Math.min(FLAME_SIZES.length - 1, Math.floor(size * FLAME_SIZES.length));
  const { cv, w, h } = PIC.flames[s];
  const f = Math.floor(time * 13 + hash(id, 1, 91) * FLAME_FRAMES) % FLAME_FRAMES;
  const kind = Math.floor(hash(id, 2, 91) * FLAME_KINDS);
  ctx.drawImage(cv, f * w, kind * h, w, h, Math.round(x - (w / 2) * d), Math.round(y - (h - 2) * d), Math.ceil(w * d), Math.ceil(h * d));
}

// ---------------------------------------------------------------- a ship afire

const CHAR_STEPS = 10;      // steps a square's charring is shown in
const CHAR_BEAT = 8;        // times a second it's looked over for a change
const CATCH = 2.5;          // seconds for flames to run the length of a yard, and to die once her canvas is gone
const THROWN = 0.55;        // seconds a bucketful of water is in the air

/**
 * What a ship's picture remembers of her fire: her charred planking (a canvas on her pixels' grid, as her damage layer
 * is, painted again only where it has changed), and when each mast's canvas caught.
 */
export class Scorch {
  constructor() {
    this.cv = null;
    this.words = null;
    this.sails = new Map(); // mast id -> { from, to }: when its canvas caught, and when it was gone
    this.lit = null;
  }

  /** Her deck burnt as `F` (fire.js) has it, laid over her planking in her own frame, and embers glowing in it. */
  drawDeck(ctx, F, K, d, time) {
    paintAll();
    const S = K.cell;
    const cv = this.#charred(F, K, time);
    if (cv) ctx.drawImage(cv, -S.ox, -S.oy);
    if (d < 1) return;
    for (const c of F.lit) {
      if (c.v < 0.1 || !c.inner) continue;
      const f = Math.floor(time * 4 + hash(c.id, 6, 90) * EMBER_FRAMES) % EMBER_FRAMES;
      const l = Math.min(EMBER_LEVELS - 1, Math.floor(c.v * EMBER_LEVELS));
      ctx.drawImage(PIC.embers.cv, f * EMBER, l * EMBER, EMBER, EMBER, Math.round(c.x * U) - EMBER / 2, Math.round(c.y * U) - EMBER / 2, EMBER, EMBER);
    }
  }

  /** Her charring: scorched, then black. Only the squares charred (or relaid) a step further, and those they blend into, are painted again. */
  #charred(F, K, time) {
    const beat = Math.floor(time * CHAR_BEAT);
    if (this.lit !== lightNow() || this.fire !== F) {
      this.lit = lightNow();
      this.fire = F;
      this.shown = new Float32Array(F.cells.length); // how charred the picture of each square is
      this.words = null;
      this.at = null;
    }
    if (this.at === beat) return this.cv;
    this.at = beat;
    const { w, h, ox, oy } = K.cell;
    const due = new Set();
    for (const c of F.deck) {
      const to = Math.floor(c.char * CHAR_STEPS) / CHAR_STEPS;
      if (to === this.shown[c.id]) continue;
      this.shown[c.id] = to;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const n = F.at(c.i + a, c.j + b);
        if (n) due.add(n);
      }
    }
    if (!due.size) return this.words ? this.cv : null;
    const fresh = !this.words;
    if (fresh) {
      this.words = new Uint32Array(w * h);
      this.solid = pixelsOf(K.decks, 0, 0, w, h).data; // where she is, by its alpha
      this.grain = new Float32Array(w * h).fill(NaN); // the noise at each pixel, worked out once
    }
    const { solid, words, grain } = this;
    const C = { scorch: word(R.wood[1]), dark: word(R.wood[0]), black: word(R.ink[0]), ash: word(R.dusk[0]) };
    const dirty = { i0: w, j0: h, i1: 0, j1: 0 };
    // The pixels whose middles lie in a square; the outermost squares have those beyond them too (her rail and stem).
    const from = (v, o) => Math.ceil(v * U + o - 0.5);
    const half = FIRE.cell / 2;
    for (const c of due) {
      const i0 = c.i === 0 ? 0 : from(c.x - half, ox), i1 = c.i === F.nx - 1 ? w : from(c.x + half, ox);
      const j0 = c.j === 0 ? 0 : from(c.y - half, oy), j1 = c.j === F.ny - 1 ? h : from(c.y + half, oy);
      dirty.i0 = Math.min(dirty.i0, i0);
      dirty.j0 = Math.min(dirty.j0, j0);
      dirty.i1 = Math.max(dirty.i1, i1);
      dirty.j1 = Math.max(dirty.j1, j1);
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
        const k = j * w + i;
        if (!solid[k * 4 + 3]) continue;
        words[k] = 0;
        const v = this.#charAt(F, (i + 0.5 - ox) / U, (j + 0.5 - oy) / U);
        if (v <= 0.02) continue;
        if (Number.isNaN(grain[k])) grain[k] = (vnoise(i / 4, j / 4, 81) - 0.5) * 0.4;
        const l = v + grain[k];
        if (l < 0.08) continue;
        if (l < 0.2) { if ((i + j) & 1) words[k] = C.scorch; }
        else if (l < 0.5) words[k] = j % 3 === 2 ? C.dark : C.scorch;
        else if (l < 0.75) words[k] = j % 3 === 2 ? C.black : C.dark;
        else words[k] = j % 3 === 2 || hash(i, j, 85) < 0.5 ? C.black : C.ash;
      }
    }
    this.cv = canvasOf(words, w, h, this.cv, fresh ? null : dirty);
    return this.cv;
  }

  /** How charred her deck is shown at a point of it, blended between the squares. */
  #charAt(F, x, y) {
    const u = (x - F.plan.lines.stern) / FIRE.cell - 0.5, v = y / FIRE.cell + F.ny / 2 - 0.5;
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
    const g = (a, b) => this.shown[F.under[clamp(b, 0, F.ny - 1) * F.nx + clamp(a, 0, F.nx - 1)].id];
    return (g(i, j) * (1 - fu) + g(i + 1, j) * fu) * (1 - fv) + (g(i, j + 1) * (1 - fu) + g(i + 1, j + 1) * fu) * fv;
  }

  /**
   * The flames on her deck, to be drawn among her people, the nearer over the further: `{ px, py, flame }`, `at` giving
   * the canvas's pixels of a point of her frame. Far out (`d` under 1), only the bigger half of them.
   */
  tongues(F, at, d) {
    const out = [];
    const few = F.lit.length < 8; // a small fire shows every square of it
    for (const c of F.lit) {
      if (!few && hash(c.id, 0, 90) < (d < 1 ? 0.7 : 0.35)) continue;
      const [px, py] = at(c.x + (hash(c.id, 3, 90) - 0.5) * 0.8, c.y * 0.94 + (hash(c.id, 4, 90) - 0.5) * 0.6);
      out.push({ px, py, flame: c, size: Math.max(0.05, c.v * (0.42 + 0.57 * hash(c.id, 5, 90))) });
    }
    return out;
  }

  /** One of them. */
  drawTongue(ctx, t, d, time) {
    flame(ctx, d, time, t.px, t.py, t.size, t.flame.id);
  }

  /** Remember when each of her sails caught (called whether or not she's in sight). */
  mind(ship, time) {
    for (const m of ship.board.masts) {
      const s = this.sails.get(m.id);
      if (m.afire && (!s || s.to !== null)) this.sails.set(m.id, { from: time, to: null });
      else if (!m.afire && s && s.to === null) s.to = time;
    }
  }

  /** Her canvas alight, along what's left of it on each yard, over everything. */
  drawSails(ctx, ship, at, d, time) {
    if (!this.sails.size) return;
    paintAll();
    const fore = ship.plan.rig === 'fore';
    for (const m of ship.board.masts) {
      const s = this.sails.get(m.id);
      if (!s) continue;
      const dying = s.to === null ? 1 : 1 - (time - s.to) / CATCH;
      if (dying <= 0) {
        this.sails.delete(m.id);
        continue;
      }
      const caught = (time - s.from) / CATCH;
      const half = m.yard * (fore ? 1.6 : 1) * Math.max(0.25, m.cloth);
      const from = -half, to = fore ? 0 : half;
      const n = 3 + Math.round((to - from) * 0.8);
      for (let k = 0; k < n; k++) {
        if (hash(k, m.id, 95) > caught) continue; // they catch one after another
        const [x, y] = at(m.x + 0.5 + hash(k, m.id, 96) * 1.4, lerp(from, to, k / (n - 1)));
        const end = k === 0 || k === n - 1;
        flame(ctx, d, time, x, y, Math.min(0.99, (end ? 0.75 : 0.3 + 0.4 * hash(k, m.id, 97)) * dying), 900 + k + m.id * 40);
      }
    }
  }

  /** Water flung from the buckets, in the air. */
  drawWater(ctx, F, at, d) {
    const n = Math.max(1, Math.round(d));
    for (const w of F.throws) {
      if (w.age > THROWN) continue;
      for (let k = 0; k < 7; k++) {
        const t = clamp01(w.age / THROWN - k * 0.035 + 0.1);
        const [x, y] = at(lerp(w.x0, w.x1, t) + (hash(k, 1, 121) - 0.5) * t * 1.4, lerp(w.y0, w.y1, t) + (hash(k, 2, 121) - 0.5) * t * 1.4);
        ctx.fillStyle = k % 3 ? R.sea[5] : R.white[5];
        ctx.fillRect(Math.round(x), Math.round(y - (1.1 + 5 * t * (1 - t)) * U * d * LIFT - 2 * n), n, n);
      }
    }
  }
}

/** The fire's light on the sea and her deck by night, gathered into a few lamps along her length: added to what's beneath. */
export function drawFirelight(G, ship) {
  const F = ship.board.blaze;
  if (!F?.alight || !PIC.glow) return;
  const L = ship.plan.lines, n = Math.max(2, Math.round(ship.plan.length / 7));
  const lamps = Array.from({ length: n }, () => ({ v: 0, x: 0, y: 0 }));
  for (const c of F.lit) {
    const q = lamps[clamp(Math.floor(((c.x - L.stern) / ship.plan.length) * n), 0, n - 1)];
    q.v += c.v;
    q.x += c.x * c.v;
    q.y += c.y * c.v;
  }
  lamps.forEach((q, i) => {
    if (!q.v) return;
    const o = toSea(ship, q.x / q.v, q.y / q.v);
    const full = Math.min(1, q.v / 18);
    const flick = 1 + 0.12 * Math.sin(G.time * 9 + i * 2) + 0.08 * Math.sin(G.time * 21 + i);
    glow(G, o.x, o.y, 8 + 14 * full, (0.16 + 0.24 * full) * flick);
  });
}

/** Add a round light at (x, y) of the world, reaching `reach` units, at most `strength`. */
function glow(G, x, y, reach, strength) {
  if (!G.cam.inSight(x, y, reach, 0)) return;
  const { ctx } = G;
  const [X, Y] = dev(G, x, y);
  const r = reach * G.cam.scale * G.pr;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = clamp01(strength);
  ctx.drawImage(PIC.glow, X - r, Y - r, r * 2, r * 2);
  ctx.restore();
}

// ---------------------------------------------------------------- smoke, and everything going up

const SMOKE_MAX = 260; // puffs in the air over the whole battle

/** All the battle's fires and explosions as they're seen: the smoke and sparks over burning ships, and each `Blast`. */
export class Fireworks {
  /** `fx`: the map's own particles (`Effects`), for sparks, splashes and foam. */
  constructor(fx) {
    this.fx = fx;
    this.clear();
  }

  clear() {
    for (const b of [...(this.blasts ?? []), ...(this.ruins ?? [])]) b.retire();
    this.tumbles = []; // shells on their way down to a magazine
    this.ruins = []; // of batteries blown up, standing till the battle's over
    this.smoke = [];
    this.blasts = [];
    this.due = new Map(); // ship -> puffs owing
    this.wind = 0;
  }

  /** Whether anything here is moving. */
  get busy() {
    return this.smoke.length > 0 || this.tumbles.length > 0 || this.blasts.some((b) => !b.over) || this.ruins.some((r) => r.alight);
  }

  /** Whether a ship blown up has yet to go down, or the worst of a battery's explosion is yet to be seen. */
  get blowing() {
    return this.blasts.some((b) => b.blown && b.sunk < 1);
  }

  /** Which way the wind carries the smoke, in radians on the map. */
  blow(angle) {
    this.wind = angle;
  }

  puff(p) {
    if (this.smoke.length >= SMOKE_MAX) this.smoke.shift();
    this.smoke.push({ z: 2, vx: 0, vy: 0, vz: 3, age: 0, life: 3, from: 1.5, to: 4, wind: 2.5, kind: Math.floor(Math.random() * SMOKE_KINDS), lot: Math.random(), ship: null, ...p });
  }

  /** The fire has reached her magazine (or, `shelled`, a shell has burst in it): flames spout from her till she goes. */
  fuse(ship, scorch, shelled = false) {
    if (!this.blasts.some((b) => b.ship === ship)) this.blasts.push(Object.assign(new (ship.fort ? FortBlast : Blast)(ship, scorch, this), { shelled }));
  }

  /** A shell has come down on the steps to a battery's magazine, as told by `e` (`downSteps`): off it goes down them. `knock(force)` at each step it strikes. */
  downSteps(e, knock) {
    this.tumbles.push(new Tumble(e, this, knock));
  }

  /** And up she goes. `shake(amount)` shakes the view. */
  explode(ship, scorch, shake) {
    this.fuse(ship, scorch);
    this.blasts.find((b) => b.ship === ship).blow(shake);
  }

  /** `dt` seconds on: `ships` those that may be burning, `seen(ship)` whether she's to be seen at all. */
  step(dt, ships, seen = () => true) {
    const burning = ships.filter((s) => s.board.blaze?.alight && !s.sinking && !s.exploded && seen(s));
    if (burning.length) {
      paintAll();
      readyBall();
    }
    // The bigger the fire the more of it, and from anywhere it burns; many ships burning share what may be in the air.
    const share = Math.min(1, 3 / burning.length);
    for (const s of burning) {
      const hot = s.board.blaze.lit;
      let due = (this.due.get(s) ?? 0) + dt * share * Math.min(16, 1 + hot.length * 0.35);
      for (; due >= 1; due--) {
        const c = hot[Math.floor(Math.random() * hot.length)];
        if (c.v < 0.25) continue;
        const o = toSea(s, c.x, c.y);
        const big = 0.45 + 0.55 * Math.min(1, hot.length / 12);
        this.puff({ ship: s, x: o.x, y: o.y, z: 5 * big, vz: rand(4, 7), life: rand(2.4, 3.8) * big, from: rand(1.3, 2) * big, to: rand(3.2, 5.5) * big, wind: 4 });
      }
      this.due.set(s, due);
      // Sparks going up with it.
      if (Math.random() < dt * Math.min(20, hot.length * 0.5)) {
        const c = hot[Math.floor(Math.random() * hot.length)];
        const o = toSea(s, c.x, c.y);
        this.fx.emit({ kind: 'spark', x: o.x, y: o.y, z: 3, vx: rand(-1, 1), vy: rand(-1, 1), vz: rand(6, 13), life: rand(0.7, 1.5), size: 0.45, cols: [DAY.gold[3], DAY.fire[2], DAY.fire[1], DAY.fire[0]], wind: 6 });
      }
    }
    const wx = Math.cos(this.wind), wy = Math.sin(this.wind);
    const slow = Math.exp(-0.7 * dt), sink = Math.exp(-0.35 * dt);
    let n = 0;
    for (const p of this.smoke) {
      p.age += dt;
      if (p.age >= p.life) continue;
      if (p.age > 0) {
        p.vx = p.vx * slow + wx * p.wind * dt;
        p.vy = p.vy * slow + wy * p.wind * dt;
        p.vz *= sink;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
      }
      this.smoke[n++] = p;
    }
    this.smoke.length = n;
    for (const t of this.tumbles) t.step(dt);
    this.tumbles = this.tumbles.filter((t) => !t.over);
    for (const b of this.blasts) b.step(dt);
    for (const r of this.ruins) r.step(dt);
    this.blasts = this.blasts.filter((b) => {
      const done = b.over || (!b.blown && !b.ship.exploded && (b.ship.sinking || (!b.shelled && b.ship.board.blaze.fuse === null))); // the sea reached her magazine first
      if (done) b.retire();
      return !done;
    });
  }

  /** The shadows of the ruins, on the layer with every other (`layShadows`). */
  drawShadows(ctx, cam, pr) {
    for (const r of this.ruins) r.drawShadow(ctx, cam, pr);
  }

  /** The ruins, and what lies on the water, under every ship. */
  drawLow(G) {
    this.#stamped(G, () => {
      for (const r of this.ruins) r.draw(G);
      for (const b of this.blasts) b.drawLow(G);
    });
  }

  /** The light of the explosions, and by `night` of what's left burning. */
  drawLights(G, night) {
    for (const b of this.blasts) b.drawLight(G, night);
    if (night) for (const r of this.ruins) r.drawLight(G);
  }

  /** The smoke and everything in the air, over every ship. */
  drawHigh(G) {
    if (!this.smoke.length && !this.blasts.length && !this.tumbles.length) return;
    this.#stamped(G, () => {
      for (const t of this.tumbles) t.draw(G);
      for (const b of this.blasts) b.drawFlash(G);
      this.#drawSmoke(G);
      for (const b of this.blasts) b.drawHigh(G);
    });
  }

  /** Draw in the canvas's own pixels, crisp, leaving it as it was found. */
  #stamped({ ctx }, fn) {
    const m = ctx.getTransform();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    fn();
    ctx.setTransform(m);
  }

  #drawSmoke(G) {
    const { ctx, d, cam } = G;
    if (this.smoke.length && !PIC.smoke) paintAll();
    ctx.imageSmoothingEnabled = d < 1;
    const share = thinned(d), thick = thickened(share);
    for (const p of this.smoke) {
      if (p.age <= 0 || p.lot >= share || !cam.inSight(p.x, p.y - p.z * LIFT, p.to, 0)) continue;
      const t = p.age / p.life;
      const px = lerp(p.from, p.to, 1 - (1 - t) ** 2) * U * thick;
      let s = 0;
      while (s < SMOKE_SIZES.length - 1 && SMOKE_SIZES[s + 1] <= px) s++;
      const { cv, w } = PIC.smoke[s];
      const st = Math.min(SMOKE_STAGES - 1, Math.floor(clamp01((t - 0.15) / 0.85) * SMOKE_STAGES));
      const [x, y] = dev(G, p.x, p.y, p.z);
      ctx.drawImage(cv, st * w, p.kind * w, w, w, Math.round(x - (w * d) / 2), Math.round(y - (w * d) / 2), w * d, w * d);
    }
    ctx.imageSmoothingEnabled = false;
  }
}

// ---------------------------------------------------------------- a shell on the steps

const KERB = 0.36;          // units: the kerb about the steps of a magazine (`STEPS`, fortArt.js)
const TREADS = 5;           // how many of the steps it strikes on its way down
const FUSE_SPARKS = [DAY.gold[3], DAY.fire[2], DAY.fire[1], DAY.fire[0]];

/**
 * A mortar's shell that has come down on the steps to a battery's magazine: it strikes, bounds up off them, comes down
 * again at the head of the flight, and goes knocking on from step to step, turning over and over with its fuse spitting,
 * in at the door at the foot of them. It's all over by the time the rules say it has burst down there (`MORTAR.stairs`).
 * Where the battery lies is asked for afresh each time it's drawn, though it never goes anywhere.
 */
class Tumble {
  constructor(e, works, knock) {
    this.ship = e.ship;
    this.works = works;
    this.knock = knock;
    this.t = 0;
    this.spin = rand(0, TAU);
    this.spark = 0;
    const S = e.ship.plan.steps;
    const head = S.x - S.l / 2 + KERB, foot = S.x + S.l / 2 - KERB;
    const tread = (foot - head) / TREADS;
    const side = S.w / 2 - KERB - 0.75; // what room it has to either side on the steps
    const aim = clamp(e.ly - S.y, -side, side);
    // Where it strikes, and where after each bound; `up`, how high it goes between them, and `s`, what share of the time each takes.
    this.hops = [{ x: e.lx, y: e.ly, s: 0, up: 0, deep: 0 }];
    for (let k = 0; k < TREADS; k++) {
      this.hops.push({
        x: head + (k + 0.6) * tread, y: S.y + (k % 2 ? -1 : 1) * Math.min(side, 0.3) * (1 - k / TREADS) + aim * 0.5 ** (k + 1),
        s: k ? 1 - k * 0.07 : 2.1, up: k ? 3.1 - k * 0.45 : 7, deep: k + 1,
      });
    }
    this.hops.push({ x: foot + 1.6, y: S.y, s: 0.7, up: 0.2, deep: TREADS + 2 }); // and in at the door, under the wall
    const all = this.hops.reduce((n, h) => n + h.s, 0);
    let at = 0;
    for (const h of this.hops) { at += (h.s / all) * MORTAR.stairs; h.at = at; }
    this.foot = foot;
    this.struck = 0;
  }

  /** Whether it has gone in. */
  get over() { return this.t >= MORTAR.stairs || this.ship.exploded; }

  step(dt) {
    this.t += dt;
    while (this.struck < this.hops.length - 1 && this.t >= this.hops[this.struck].at) {
      const h = this.hops[this.struck];
      const o = toSea(this.ship, h.x, h.y);
      this.knock?.(h.deep ? 0.75 - h.deep * 0.08 : 1);
      // Chips of the steps, and a puff of dust off them; the most where it came down.
      const many = h.deep ? 3 : 12;
      for (let i = 0; i < many; i++) {
        const a = rand(0, TAU), v = rand(2, h.deep ? 5 : 9);
        this.works.fx.emit({ kind: 'chip', x: o.x, y: o.y, z: 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rand(6, h.deep ? 11 : 20), life: rand(0.35, 0.8), size: rand(0.4, 0.9), cols: this.ship.plan.wall === 'wood' ? [R.wood[4], R.wood[3]] : [4, 2].map((tone) => (R[this.ship.stone] ?? R.schist)[tone]), gravity: 42 });
      }
      this.struck++;
    }
    const s = this.at();
    this.spin += dt * 15;
    // Its fuse spits sparks as it goes, till it's lost in the dark.
    this.spark += dt * 45;
    for (; this.spark >= 1; this.spark--) {
      const o = toSea(this.ship, s.x, s.y);
      if (s.deep < TREADS) this.works.fx.emit({ kind: 'spark', x: o.x, y: o.y, z: s.z + 1, vx: rand(-3, 3), vy: rand(-3, 3), vz: rand(2, 8), life: rand(0.15, 0.4), size: 0.36, cols: FUSE_SPARKS, gravity: 14 });
    }
  }

  /** Where it is now, in the battery's own frame: `z` over the steps, and how many of them `deep`. */
  at() {
    const k = Math.max(1, this.hops.findIndex((h) => h.at > this.t));
    const a = this.hops[k - 1], b = this.hops[k];
    const f = clamp01((this.t - a.at) / (b.at - a.at));
    return { x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), z: 4 * b.up * f * (1 - f), deep: lerp(a.deep, b.deep, f) };
  }

  /** The dark at the foot of the steps lit up by its fuse, its shadow on them, and the shell. */
  draw(G) {
    const { ctx, d } = G;
    const s = this.at();
    const o = toSea(this.ship, s.x, s.y);
    const sink = s.deep * 0.3; // how far below the yard the step is that it's over
    PIC.shells ??= paintShells();
    const cells = PIC.shells[Math.min(PIC.shells.length - 1, Math.floor((s.deep / (TREADS + 1)) * PIC.shells.length))];
    const shade = s.deep < 3.6 ? 0 : s.deep < 5 ? 1 : 2;
    const n = Math.max(1, Math.round(cells.w * d)), p = Math.max(1, d);
    ctx.save();
    // What's gone in under the wall at the foot of the steps isn't seen: nothing past the last of them.
    if (s.deep > 1) {
      const S = this.ship.plan.steps, w = S.w / 2, back = S.l / 2 + 30;
      const on = (x, y) => dev(G, ...Object.values(toSea(this.ship, x, y)));
      ctx.beginPath();
      for (const [x, y] of [[this.foot - back, -w - 4], [this.foot, -w - 4], [this.foot, w + 4], [this.foot - back, w + 4]]) ctx.lineTo(...on(x, S.y + y));
      ctx.closePath();
      ctx.clip();
    }
    const [gx, gy] = dev(G, o.x, o.y);
    const [x, y] = dev(G, o.x, o.y, s.z - sink * 0.5);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = SHADE;
    const wide = Math.max(1, Math.round(n * (1 - Math.min(0.4, s.z * 0.04)))), fall = s.z * 0.5 * d;
    const px = (k) => Math.max(1, Math.round(k / p)) * p, sx = Math.round(gx + fall), sy = Math.round(gy + fall + n * 0.3);
    const [w1, h1, w2, h2] = [px(wide), px(wide * 0.45), px(wide * 0.6), px(wide * 0.2)];
    ctx.fillRect(Math.round(sx - w1 / 2), Math.round(sy - h1 / 2), w1, h1);
    for (const end of [-1, 1]) ctx.fillRect(Math.round(sx - w2 / 2), Math.round(sy + (end * h1) / 2 - (end < 0 ? h2 : 0)), w2, h2);
    ctx.globalCompositeOperation = 'source-over';
    const X = Math.round(x - n / 2), Y = Math.round(y - n / 2);
    ctx.drawImage(cells.cv, shade * cells.w, 0, cells.w, cells.h, X, Y, n, n);
    // Its fuse, seen as it comes round: on this side of it the plug and the flame, on the far side only the glare past its edge.
    const way = this.ship.heading, up = Math.sin(this.spin), along = Math.cos(this.spin);
    const fx = x + Math.cos(way) * along * n * 0.5, fy = y + Math.sin(way) * along * n * 0.5 - Math.max(0, up) * n * 0.22;
    if (up > -0.35) {
      const sq = (u, v, k, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(u - (k * p) / 2), Math.round(v - (k * p) / 2), Math.round(k * p), Math.round(k * p)); };
      const beat = Math.floor(this.t * 24);
      sq(fx, fy, 3, DAY.fire[beat % 2]);
      sq(fx, fy, 2, DAY.gold[2]);
      sq(fx + ((beat % 3) - 1) * p, fy - 2 * p, 1, DAY.gold[3]);
    }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- the magazine

const SINK_STEPS = 30;  // steps her halves go down in
const DROWNED = 0.13;   // how far under (a share of the whole way down) nothing more of her is seen
const BANDS = 48;       // bands her pixels are sorted into by when the sea takes them
const bandOf = (at) => clamp(Math.floor((at / 1.2) * BANDS), 0, BANDS - 1);

const pointOf = ({ x, y }) => ({ x, y });

/**
 * Her magazine going up. Everything is measured off the ship: `long`, how her length stretches the time it all takes
 * (a big ship's explosion is a slow one), and `power`, the powder she carries for her size, by her guns. A battery's is
 * a thing of its own (`FortBlast`), sharing the fireballs, the smoke and what falls from the sky.
 */
class Blast {
  /** `scorch`: her charring as it was drawn (`Scorch`), so her wreck shows it; `works`: the battle's `Fireworks`. */
  constructor(ship, scorch, works) {
    this.ship = ship;
    this.scorch = scorch;
    this.works = works;
    this.fx = works.fx;
    paintAll();
    this.plan = ship.plan;
    this.stone = ship.stone;
    this.at = null;     // where she lay as she went
    this.t = -FIRE.fuse; // seconds: below 0, the flames jetting from her hatch and ports, until she's told to go (`blow`)
    this.flash = 0;     // seconds of the first white instant left, all else stopped
    this.balls = [];
    this.bits = [];
    this.halves = null;
    this.bin = sunBin(ship.heading); // how her wreck is lit: as she lay, for she turns too little after to show
    this.measure();
    this.lay();
    this.jet = 0;
    this.over = false;
  }

  /** How big it is: `span`, how far she reaches from end to end; `mag`, where her magazine lies in her own frame. */
  measure() {
    const P = this.plan;
    this.span = P.length;
    this.long = Math.sqrt(P.length / 34);
    this.power = clamp(Math.sqrt(this.ship.board.guns.length / (P.length * (10 / 34))), 0.6, 1.1);
    this.mag = { x: lerp(P.lines.stern, P.lines.stem, 0.4), y: 0 }; // low down abaft her middle
    // Its fireballs' size, by her beam, and how many, by her length: more of them for a bigger ship, never stretched.
    this.radius = (P.lines.beam * 1.5 + P.length * 0.06) * this.power * U;
    this.count = Math.max(2, Math.round((P.length / 8.5) * this.power));
  }

  /** Whether she's gone. */
  get blown() { return this.t >= 0; }

  /** Hand back her pictures. */
  retire() {
    for (const cv of [...(this.halves ?? []).map((h) => h.cv), ...(this.white ?? [])]) retire(cv);
    this.halves = this.white = null;
  }

  ball(x, y, z, r, late = 0, life = 1) {
    let k = 0;
    BALL_SIZES.forEach((s, i) => { if (Math.abs(s - r) < Math.abs(BALL_SIZES[k] - r)) k = i; });
    this.balls.push({ x, y, z, k, age: -late, life: life * this.long * rand(0.9, 1.2), kind: Math.floor(Math.random() * BALL_KINDS), rise: rand(3, 6) });
  }

  step(dt) {
    if (this.flash > 0) {
      this.flash -= dt;
      return;
    }
    const before = this.t;
    this.t += dt;
    if (before < 0) this.t = Math.min(this.t, -1e-6); // it's for the rules to say when
    if (this.light0 !== lightNow()) this.lay();
    this.todo.shift()?.();
    if (this.t < 0) this.jets(dt);
    for (const b of this.balls) {
      b.age += dt;
      if (b.age > 0) b.z += b.rise * dt;
    }
    this.balls = this.balls.filter((b) => b.age < b.life);
    this.#stepBits(dt);
    this.stepWreck(dt);
    if (this.t > 9 * this.long && !this.over) this.over = true;
  }

  /** A beat before: fire spouting from her hatch and her gunports. */
  jets(dt) {
    this.jet += dt;
    if (this.jet < 0.07) return;
    this.jet = 0;
    const P = this.plan;
    const h = toSea(this.ship, P.deck.hatch ? P.deck.hatch.x : this.mag.x, 0);
    this.ball(h.x, h.y, rand(1, 6), 12, 0, 0.4);
    if (P.guns.length) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const gx = P.guns[Math.floor(Math.random() * P.guns.length)];
      const o = toSea(this.ship, gx, side * P.halfWidth(gx));
      const a = this.ship.heading + (side * Math.PI) / 2;
      this.fx.muzzle({ x: o.x, y: o.y, h: 2, dirX: Math.cos(a), dirY: Math.sin(a) });
    }
  }

  /** She goes up. `shake(amount)` shakes the view. */
  blow(shake) {
    if (this.blown) return;
    this.t = 0;
    const s = this.ship;
    this.at = { x: s.x, y: s.y, heading: s.heading };
    this.flash = 0.1;
    shake?.(6 * clamp(this.long * this.power, 0.5, 1));
    this.bursts();
    // The blast blows away what smoke hung about her.
    this.works.smoke = this.works.smoke.filter((p) => p.ship !== s);
    this.smokeUp();
    this.foam();
    this.wreckage();
    this.breakUp();
  }

  /** The blasts, rippling out along her keel from the magazine. */
  bursts() {
    const P = this.plan, L = P.lines, k = this.long;
    for (let n = 0; n < this.count; n++) {
      const u = (n + 0.5) / this.count;
      const lx = lerp(L.stern * 0.85, L.stem * 0.8, u);
      const far = Math.abs(lx - this.mag.x) / P.length;
      const o = toSea(this.at, lx, rand(-0.3, 0.3) * L.beam);
      this.ball(o.x, o.y, rand(1, 4), this.radius * lerp(1.1, 0.65, far * 1.6), far * 0.7 * k);
      // And smaller ones thrown off to either side.
      for (const side of [-1, 1]) {
        const q = toSea(this.at, lx + rand(-2, 2), side * L.beam * rand(1, 1.8));
        this.ball(q.x, q.y, rand(1, 6), this.radius * rand(0.3, 0.55), far * 0.7 * k + rand(0.08, 0.3) * k, 0.8);
      }
    }
  }

  /** Broken in two at the magazine, each half going its own way. */
  breakUp() {
    const k = this.long;
    this.halves = [-1, 1].map((side) => ({ side, ...this.at, way: side * rand(1.4, 2) / k, spin: side * rand(0.05, 0.13), cv: null, step: -1 }));
  }

  /** The column of smoke: thick over the magazine, climbing slowly, the higher and longer the bigger she is. */
  smokeUp() {
    const k = this.long, big = this.radius / U;
    const n = Math.round(46 * k * this.power + 12);
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const o = this.smokeAt(u);
      const a = rand(0, TAU);
      this.works.puff({
        x: o.x, y: o.y, z: rand(1, 5), age: -(0.3 + u * 1.5) * k, vx: Math.cos(a) * rand(1, 4), vy: Math.sin(a) * rand(1, 4), vz: rand(7, 16) * k,
        life: rand(4, 7.5) * k, from: big * rand(0.35, 0.6), to: big * rand(0.75, 1.15), wind: 3,
      });
    }
  }

  /** Where in her a puff of it rises, `u` (0 to 1) the later: nearer her magazine as it goes on. */
  smokeAt(u) {
    const L = this.plan.lines;
    return toSea(this.at, clamp(this.mag.x + rand(-0.42, 0.42) * this.span * (1 - u * 0.6), L.stern, L.stem), rand(-1, 1) * L.beam);
  }

  /** A ring of foam driven out over the sea from her whole outline, and the water boiling after it. */
  foam() {
    const P = this.plan;
    const n = Math.round(110 * this.long);
    for (let ring = 0; ring < 2; ring++) for (let i = 0; i < n; i++) {
      const lx = lerp(P.lines.stern, P.lines.stem, (i + Math.random()) / n);
      const side = i % 2 ? 1 : -1;
      const o = toSea(this.at, lx, side * P.halfWidth(lx));
      const a = this.at.heading + side * (Math.PI / 2 - (lx / P.length) * 2.6);
      this.driven(o, a, ring);
    }
  }

  /** A fleck of that foam, from `o` of the world the way `a`: the first ring of it, or the second. */
  driven(o, a, ring) {
    const k = this.long;
    const v = (ring ? 11 : 21) * this.power * k * rand(0.9, 1.1);
    this.fx.emit({ kind: 'foam', x: o.x, y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 1.1 / k, life: rand(1.1, 1.8) * k, size: rand(1, 2), endSize: 0.5, cols: [R.white[5], R.white[5], R.sea[5], R.sea[4]] });
  }

  /** Her timbers, her spars and canvas, and every gun she still had, thrown up. */
  wreckage() {
    const P = this.plan, b = this.ship.board, L = P.lines;
    const add = (...bit) => this.fling(...bit);
    const { timbers, spars, rags } = wreckOf(P.canvas ?? SAIL_RAMP[this.ship.origin ?? this.ship.team] ?? SAIL_RAMP.player);
    const n = Math.round(P.length * 1.1);
    for (let i = 0; i < n; i++) {
      const lx = rand(L.stern, L.stem);
      add(lx, rand(-1, 1) * P.halfWidth(lx), anyOf(timbers), { afire: Math.random() < 0.3 });
    }
    for (const g of b.guns) if (!g.over) add(g.x, g.y, { gun: true }, { sinks: true });
    for (const m of b.masts) {
      const yard = m.yard * 1.5 * U;
      add(m.x, rand(-1, 1), sparOf(spars, yard), { afire: true, spin: rand(-2.5, 2.5) });
      add(m.x + 1, rand(-1, 1), sparOf(spars, yard * 0.7), { spin: rand(-2.5, 2.5) });
      for (let i = 0; i < 2 + Math.round(m.yard * m.cloth); i++) add(m.x, rand(-1, 1) * m.yard, anyOf(rags), { drag: 1.3, light: true });
    }
    this.sparks(() => toSea(this.at, rand(L.stern, L.stem) * 0.7, 0));
  }

  /** Send a piece of her flying from (lx, ly) of her frame, away from the magazine: `sp` its picture, `o` anything else about it. */
  fling(lx, ly, sp, o = {}) {
    const k = this.long;
    const q = toSea(this.at, lx, ly);
    const a = Math.atan2(ly - this.mag.y, (lx - this.mag.x) * 0.7) + this.at.heading + rand(-0.6, 0.6);
    const v = rand(4, 15) * this.power * k;
    this.bits.push({ x: q.x, y: q.y, z: 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rand(13, 27) * k * this.power, turn: rand(0, TAU), spin: rand(-5, 5), sp, age: -rand(0, 0.25), afloat: 0, drag: 0.2, ...o });
  }

  /** The sparks of it, from places given by `from`. */
  sparks(from) {
    const k = this.long;
    for (let i = 0; i < 60 * k; i++) {
      const a = rand(0, TAU), v = rand(6, 32) * k, o = from();
      this.fx.emit({ kind: 'spark', x: o.x, y: o.y, z: 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rand(4, 24) * k, life: rand(0.6, 1.7) * k, size: rand(0.5, 1), cols: [DAY.gold[3], DAY.gold[2], DAY.fire[1], DAY.fire[0]], drag: 0.8, gravity: 14 });
    }
  }

  #stepBits(dt) {
    const wx = Math.cos(this.works.wind), wy = Math.sin(this.works.wind);
    for (const q of this.bits) {
      q.age += dt;
      if (q.age < 0 || q.done) continue;
      if (q.afloat) {
        q.afloat += dt;
        q.x += wx * 0.35 * dt;
        q.y += wy * 0.35 * dt;
        q.turn += q.spin * dt;
        if (q.afloat > 22 + (q.turn % 1) * 6) q.done = true;
        continue;
      }
      const f = Math.exp(-q.drag * dt);
      q.vx *= f;
      q.vy *= f;
      q.vz = q.vz * f - (q.light ? 7 : 13) * dt;
      if (q.light) { q.vx += wx * 3 * dt; q.vy += wy * 3 * dt; }
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      q.turn += q.spin * dt;
      if (q.afire && Math.random() < dt * 9) this.works.puff({ x: q.x, y: q.y, z: q.z, vz: 1, life: rand(0.7, 1.3), from: 1.2, to: 2.2 });
      if (q.z > 0) continue;
      q.z = 0;
      if (this.lands(q)) { q.done = true; continue; }
      if (q.sinks) this.fx.splash(q.x, q.y);
      else this.fx.splash(q.x, q.y, true);
      if (q.sinks || (q.light && Math.random() < 0.5)) q.done = true;
      q.afloat = 0.001;
      q.spin *= 0.03;
    }
    this.bits = this.bits.filter((q) => !q.done);
  }

  /** Whether a piece come down has fallen on something, and not into the sea. */
  lands() { return false; }

  /** What's left of her, `dt` seconds on: her halves parting as they go down. */
  stepWreck(dt) {
    if (!this.halves) return;
    const f = Math.exp(-0.25 * dt);
    for (const h of this.halves) {
      h.way *= f;
      h.spin *= f;
      h.x += Math.cos(this.at.heading) * h.way * dt;
      h.y += Math.sin(this.at.heading) * h.way * dt;
      h.heading += h.spin * dt;
      const q = this.sunk;
      if (q <= 0 || q >= 1) continue;
      // The sea boiling along where she goes under.
      if (Math.random() < dt * 26) {
        const L = this.plan.lines, end = h.side < 0 ? L.stern : L.stem;
        const lx = lerp(this.mag.x, end, clamp01((q * 1.05 - 0.35) / 0.55));
        const o = toSea(h, lx, rand(-1, 1) * this.plan.halfWidth(lx));
        this.fx.emit({ kind: 'foam', x: o.x, y: o.y, vx: rand(-2, 2), vy: rand(-2, 2), drag: 1.5, life: rand(0.8, 1.8), size: rand(0.8, 1.6), endSize: 0.5, cols: [R.white[5], R.sea[5], R.sea[4]] });
      }
    }
  }

  /** How far her halves have gone down, 0 to 1: at 1 the turn may go on. */
  get sunk() { return clamp01((this.t - 0.8 * this.long) / (6 * this.long)); }

  /**
   * Get ready, one thing a frame while the flames jet, what the blast will want at once: her deck's pixels, read back
   * from their sheet this once, each half of her broken off it, and her shape in white.
   */
  lay() {
    this.light0 = lightNow();
    this.src = null;
    this.parts = {};
    this.white = null;
    for (const h of this.halves ?? []) h.step = -1;
    this.todo = [() => this.#deck(), () => this.#part(-1), () => this.#part(1), () => this.shape()];
  }

  #deck() {
    const K = lookOf(this.plan, this.stone);
    const { w, h } = K.cell;
    return this.src ??= new Uint32Array(pixelsOf(K.decks, this.bin * w, 0, w, h).data.buffer);
  }

  shape() {
    const K = lookOf(this.plan, this.stone), S = K.cell, C = K.rigCell;
    return this.white ??= [flat(K.extras, DAY.gold[3], ...K.hullShadow, S.w, S.h), flat(K.extras, DAY.white[5], ...K.rigShadow, C.w, C.h)];
  }

  /**
   * One half of her deck (`side`) while it's dry, black about the break, with the order the sea will take its pixels
   * in: `at`, how far down she must be, and `bands`, the pixels sorted into bands of it.
   */
  #part(side) {
    if (this.parts[side]) return this.parts[side];
    const src = this.#deck();
    const { w, h: H, ox } = lookOf(this.plan, this.stone).cell;
    const burnt = this.scorch?.words;
    const words = new Uint32Array(w * H), at = new Float32Array(w * H);
    const L = this.plan.lines;
    const black = word(R.ink[0]), dark = word(R.wood[0]);
    const bands = Array.from({ length: BANDS }, () => []);
    for (let j = 0; j < H; j++) {
      const jag = (hash(j >> 1, 7, 101) - 0.5) * 2 + (vnoise(j / 7, 3, 102) - 0.5) * 4; // the break, splintered along her planks
      for (let i = 0; i < w; i++) {
        const k = j * w + i;
        if (!src[k]) continue;
        const off = ((i + 0.5 - ox) / U - this.mag.x - jag) * side; // units from the break toward her end
        if (off < 0) continue;
        const sooty = off / 5 + (vnoise(i / 3, j / 3, 105) - 0.5) * 0.8;
        words[k] = sooty < 0.35 ? black : sooty < 0.75 ? dark : burnt?.[k] || (vnoise(i / 5, j / 5, 106) + hash(i, j, 107) * 0.25 > 0.86 ? dark : src[k]);
        at[k] = 0.3 + (off / Math.abs((side < 0 ? L.stern : L.stem) - this.mag.x)) * 0.6 + (vnoise(i / 6, j / 6, 103) - 0.5) * 0.18;
        bands[bandOf(at[k])].push(k);
      }
    }
    return this.parts[side] = { words, at, bands };
  }

  /** A half of her as she goes down: only the pixels about the water's edge are painted again, as it comes up a step. */
  #half(h, K) {
    const step = Math.floor(this.sunk * SINK_STEPS);
    if (h.step === step) return h.cv;
    const { words, at, bands } = this.#part(h.side);
    const { w, h: H } = K.cell;
    const foam = word(R.white[5]), pale = word(R.sea[5]), under = word(R.sea[1]);
    const level = (step / SINK_STEPS) * 1.1;
    const was = (Math.max(0, h.step) / SINK_STEPS) * 1.1;
    const dirty = { i0: w, j0: H, i1: 0, j1: 0 };
    for (let b = bandOf(was - DROWNED); b <= bandOf(level); b++) for (const k of bands[b]) {
      const deep = level - at[k];
      if (deep <= 0) continue;
      const i = k % w, j = (k - i) / w;
      words[k] = deep > DROWNED ? 0 : deep > 0.035 ? ((i + j) & 1 ? under : 0) : hash(i, j, 104 + step) < 0.6 ? foam : pale;
      if (i < dirty.i0) dirty.i0 = i;
      if (i >= dirty.i1) dirty.i1 = i + 1;
      if (j < dirty.j0) dirty.j0 = j;
      if (j >= dirty.j1) dirty.j1 = j + 1;
    }
    h.cv = canvasOf(words, w, H, h.cv, h.step < 0 ? null : dirty);
    h.step = step;
    return h.cv;
  }

  /** What floats, and what falls from the sky's shadow on the sea, under everything. */
  drawLow(G) {
    if (!this.blown) return;
    for (const q of this.bits) {
      if (q.age < 0) continue;
      if (q.afloat) this.#stamp(G, q, q.x, q.y + Math.sin(G.time * 2 + q.turn) * 0.08, 0, false);
      else if (this.flash <= 0) this.#stamp(G, q, q.x - SUN.x * q.z * 0.4, q.y - SUN.y * q.z * 0.4, 0, true);
    }
    this.drawWreck(G);
  }

  /** Her two halves as they go down, still burning. */
  drawWreck(G) {
    if (!this.halves || this.sunk >= 1) return;
    const { ctx, d, time } = G;
    const K = lookOf(this.plan, this.stone);
    const S = K.cell;
    for (const h of this.halves) {
      const cv = this.#half(h, K);
      const [x, y] = dev(G, h.x, h.y);
      const c = Math.cos(h.heading) * d, s = Math.sin(h.heading) * d;
      ctx.setTransform(c, s, -s, c, x, y);
      ctx.drawImage(cv, -S.ox, -S.oy);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      // Still burning about the break, until the sea reaches it, and along what's yet dry.
      const L = this.plan.lines, end = h.side < 0 ? L.stern : L.stem;
      const wet = clamp01((this.sunk * 1.1 - 0.3) / 0.6);
      const n = Math.round(Math.abs(end - this.mag.x) * 0.9);
      const list = [];
      for (let i = 0; i < n; i++) {
        const u = hash(i, h.side + 2, 111) ** 1.5 * 0.9;
        if (u < wet + 0.06) continue;
        const lx = lerp(this.mag.x + h.side * 2, end, u);
        const o = toSea(h, lx, (hash(i, h.side + 2, 112) - 0.5) * 1.6 * this.plan.halfWidth(lx));
        const [fx0, fy0] = dev(G, o.x, o.y);
        list.push([fx0, fy0, 0.3 + 0.69 * hash(i, h.side + 2, 113), 1500 + i + h.side * 99]);
      }
      list.sort((a, b) => a[1] - b[1]);
      for (const f of list) flame(ctx, d, time, ...f);
    }
  }

  /** One piece of wreckage at (x, y) of the sea, `z` over it; `shade` only its shadow. */
  #stamp(G, q, x, y, z, shade) {
    const { ctx, d } = G;
    const [X, Y] = dev(G, x, y, z);
    const c = Math.cos(q.turn) * d, s = Math.sin(q.turn) * d;
    ctx.setTransform(c, s, -s, c, X, Y);
    ctx.globalCompositeOperation = shade ? 'multiply' : 'source-over'; // a shadow darkens sea and sand alike
    if (q.sp.gun) {
      const G = GUN_CELL;
      PIC.gunShade ??= flat(ART.bits, SHADE, 0, ART.gunY, G.w, G.h);
      if (shade) ctx.drawImage(PIC.gunShade, -G.ox, -G.oy);
      else ctx.drawImage(ART.bits, sunBin(q.turn) * G.w, ART.gunY, G.w, G.h, -G.ox, -G.oy, G.w, G.h);
    } else ctx.drawImage(shade ? q.sp.shadow : q.sp.cv, -q.sp.w / 2, -q.sp.h / 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!shade && q.afire && q.afloat < 6) flame(ctx, d, G.time, X, Y + 2 * d, 0.1, Math.floor(q.spin * 1000) & 1023);
  }

  /** Everything in the air: the fireballs, the spent ones first so a fresh one shows through their soot, then her timbers over them. */
  drawHigh(G) {
    if (this.flash > 0) return;
    const { ctx, d } = G;
    for (const b of [...this.balls].sort((p, q) => q.age / q.life - p.age / p.life)) {
      if (b.age < 0) continue;
      const { cv, w } = ballOf(b.k);
      const f = Math.min(BALL_FRAMES - 1, Math.floor((b.age / b.life) ** 0.8 * BALL_FRAMES));
      const [x, y] = dev(G, b.x, b.y, b.z);
      ctx.drawImage(cv, f * w, b.kind * w, w, w, Math.round(x - (w * d) / 2), Math.round(y - (w * d) / 2), w * d, w * d);
    }
    for (const q of this.bits) if (q.age >= 0 && !q.afloat) this.#stamp(G, q, q.x, q.y, q.z, false);
  }

  /** The first instant: her whole shape gone white, and nothing else (never the whole screen, which would hurt the eyes). */
  drawFlash(G) {
    if (this.flash <= 0) return;
    const { ctx, d } = G;
    const K = lookOf(this.plan, this.stone);
    const S = K.cell, C = K.rigCell;
    const [x, y] = dev(G, this.at.x, this.at.y);
    const c = Math.cos(this.at.heading) * d, s = Math.sin(this.at.heading) * d;
    ctx.setTransform(c, s, -s, c, x, y);
    const [hull, rig] = this.shape();
    ctx.drawImage(hull, -S.ox, -S.oy);
    ctx.drawImage(rig, -C.ox, -C.oy);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** The light of it on the sea about her, day or night, and by night of her halves still burning. */
  drawLight(G, night) {
    const o = toSea(this.at ?? { ...pointOf(this.ship), heading: this.ship.heading }, this.mag.x, this.mag.y);
    const s = (this.t < 0 ? 0.25 : Math.exp(-this.t / (0.55 * this.long))) * this.power;
    if (s > 0.01) glow(G, o.x, o.y, this.span * (this.blown ? 1.7 : 0.5), s * (night ? 0.95 : 0.55));
    if (night && this.halves && this.sunk < 1) glow(G, o.x, o.y, this.span * 0.7, 0.35 * (1 - this.sunk) * (1 + 0.15 * Math.sin(G.time * 11)));
  }
}

/**
 * A battery's magazine going up. All of it is laid out by what the battery covers, whatever shape that is: the blasts
 * run out from the magazine till they've been everywhere it reaches, and as they pass they leave a ruin where it stood
 * (`Ruin`): it never breaks apart or shifts.
 */
class FortBlast extends Blast {
  measure() {
    const P = this.plan;
    const { stern, stem, beam } = P.lines;
    this.mag = { x: P.steps.x, y: P.steps.y };
    // Every place in it, and round its edge, a unit or so apart; and which way is out from there.
    this.spots = [];
    this.rim = [];
    const e = 1.2;
    for (let x = stern + 0.5; x < stem; x += 1) for (let y = 0.5 - beam; y < beam; y += 1) {
      if (!fortCovers(P, x, y)) continue;
      this.spots.push({ x, y });
      let nx = 0, ny = 0;
      for (let k = 0; k < 8; k++) {
        const c = Math.cos((k * Math.PI) / 4), s = Math.sin((k * Math.PI) / 4);
        if (!fortCovers(P, x + c * e, y + s * e)) { nx += c; ny += s; }
      }
      if (nx || ny) this.rim.push({ x, y, a: Math.atan2(ny, nx) });
    }
    this.far = Math.max(...this.spots.map((p) => Math.hypot(p.x - this.mag.x, p.y - this.mag.y)));
    this.span = Math.max(2 * beam, stem - stern);
    this.long = clamp(Math.sqrt(this.span / 34), 0.75, 1.3);
    this.power = 0.9;
    const wide = clamp(Math.sqrt(this.spots.length) * 0.42, 6, 10.5);
    this.radius = wide * U;
    this.speed = 45; // units a second the blasts run out at
    // Where they go off: at the magazine, then all over it, none much inside another.
    this.fires = [{ ...this.mag, r: 1.15 }];
    for (const p of [...this.spots].sort(() => Math.random() - 0.5)) {
      if (this.fires.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > wide * 0.75)) this.fires.push({ ...p, r: rand(0.6, 0.85) });
    }
  }

  retire() {
    super.retire();
    if (this.ruin && !this.works.ruins.includes(this.ruin)) this.ruin.retire();
  }

  /** Get ready, a little a frame while the flames jet: the ruin it will leave, and its shape in white. */
  lay() {
    this.light0 = lightNow();
    this.white = null;
    this.ruin ??= new Ruin(this.ship, this.works);
    this.todo = [() => this.shape()];
  }

  /** A beat before: fire spouting up the steps of the magazine. */
  jets(dt) {
    this.ruin.ready();
    this.jet += dt;
    if (this.jet < 0.07) return;
    this.jet = 0;
    const o = toSea(this.ship, this.mag.x + rand(-0.8, 0.8), this.mag.y + rand(-0.8, 0.8));
    this.ball(o.x, o.y, rand(1, 6), 12, 0, 0.4);
  }

  bursts() {
    for (const p of this.fires) {
      const late = Math.hypot(p.x - this.mag.x, p.y - this.mag.y) / this.speed;
      const o = toSea(this.at, p.x, p.y);
      this.ball(o.x, o.y, rand(1, 4), this.radius * p.r, late);
      for (let k = 0; k < 2; k++) {
        const q = toSea(this.at, p.x + rand(-4, 4), p.y + rand(-4, 4));
        this.ball(q.x, q.y, rand(1, 6), this.radius * rand(0.3, 0.5), late + rand(0.08, 0.3), 0.8);
      }
    }
  }

  /** The smoke rises from all over it, and at the last from about the crater. */
  smokeAt(u) {
    let p = anyOf(this.spots);
    for (let k = 0; k < 3 * u; k++) {
      const q = anyOf(this.spots);
      if (Math.hypot(q.x - this.mag.x, q.y - this.mag.y) < Math.hypot(p.x - this.mag.x, p.y - this.mag.y)) p = q;
    }
    return toSea(this.at, p.x, p.y);
  }

  foam() {
    for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 110 * this.long; i++) {
      const p = anyOf(this.rim);
      this.driven(toSea(this.at, p.x, p.y), this.at.heading + p.a + rand(-0.5, 0.5), ring);
    }
  }

  /** Blocks of its walls (or logs), the planks of its platform and some of its guns, thrown up. */
  wreckage() {
    const { timbers } = wreckOf(SAIL_RAMP.player);
    const stone = this.plan.wall === 'stone';
    const n = Math.min(150, Math.round(this.spots.length * 0.22));
    for (let i = 0; i < n; i++) {
      const p = anyOf(this.spots);
      const late = Math.hypot(p.x - this.mag.x, p.y - this.mag.y) / this.speed;
      // Only a few are alight, or their smoke would crowd out the rest.
      if (stone && i % 3) this.fling(p.x, p.y, anyOf(blocksOf()), { sinks: true, age: -late });
      else this.fling(p.x, p.y, anyOf(timbers), { afire: i < 14, age: -late });
    }
    for (const g of this.ruin.flung) this.fling(g.x, g.y, { gun: true }, { sinks: true });
    this.sparks(() => { const p = anyOf(this.spots); return toSea(this.at, p.x, p.y); });
  }

  /** What falls back on the ruin lies there with the rest of it. */
  lands(q) {
    const c = Math.cos(this.at.heading), s = Math.sin(this.at.heading);
    const dx = q.x - this.at.x, dy = q.y - this.at.y;
    return fortCovers(this.plan, dx * c + dy * s, dy * c - dx * s);
  }

  /** The ruin takes its place, and stays when all this is over. */
  breakUp() {
    this.ruin.stand(this.at, this.mag, this.speed);
    this.works.ruins.push(this.ruin);
  }

  stepWreck() {}

  /** How much of the show is over, 0 to 1: at 1 the turn may go on. */
  get sunk() { return clamp01(this.t / 3.5); }

  /** What the blasts haven't come to yet stands as it was (the ruin is drawn only as far as they've got). */
  drawWreck(G) {
    const { reach } = this.ruin;
    if (this.flash > 0 || reach > this.far + 4) return;
    const { ctx, d } = G;
    const K = lookOf(this.plan, this.stone), S = K.cell;
    const [x, y] = dev(G, this.at.x, this.at.y);
    const c = Math.cos(this.at.heading) * d, s = Math.sin(this.at.heading) * d;
    ctx.save();
    ctx.setTransform(c, s, -s, c, x, y);
    ctx.beginPath();
    ctx.rect(-S.ox, -S.oy, S.w, S.h);
    ctx.arc(this.mag.x * U, this.mag.y * U, reach * U, 0, TAU, true);
    ctx.clip();
    ctx.drawImage(K.decks, this.bin * S.w, 0, S.w, S.h, -S.ox, -S.oy, S.w, S.h);
    ctx.restore();
  }
}

/** What's left of a battery blown up, standing where it stood for the rest of the battle, and a while burning. */
class Ruin {
  constructor(ship, works) {
    this.plan = ship.plan;
    this.stone = ship.stone;
    this.works = works;
    this.at = { x: ship.x, y: ship.y, heading: ship.heading };
    // Of its guns, those near the magazine are flung away; the rest lie about where they stood.
    this.flung = [];
    this.guns = [];
    const m = this.plan.steps;
    for (const g of ship.board.guns) {
      if (g.over) continue;
      if (Math.random() < 0.25 + 0.75 * Math.exp(-Math.max(0, Math.hypot(g.x - m.x, g.y - m.y) - 6) / 6)) this.flung.push(g);
      else this.guns.push({ x: g.x + rand(-2, 1), y: g.y + rand(-1.2, 1.2), turn: rand(0, TAU) });
    }
    this.t = 0;
    this.owing = 0;
    this.burns = [];
    this.#begin();
  }

  #begin() {
    bake();
    this.light0 = lightNow();
    const colour = (ramp, tone) => word(R[ramp][Math.min(R[ramp].length - 1, tone)]);
    this.art = ruinOf(this.plan, ...sunFor(sunBin(this.at.heading)), colour, word(SHADE), this.stone);
    this.done = false;
  }

  /** Paint a little more of it: whether it's all done. */
  ready() {
    if (this.done) return true;
    const A = this.art;
    if (!A.step()) return false;
    this.done = true;
    this.cv = canvasOf(A.words, A.w, A.h, this.cv);
    this.low = canvasOf(A.low, A.w, A.h, this.low);
    this.high = canvasOf(A.high, A.w, A.h, this.high);
    // Its guns, thrown down among the stones.
    const g = this.cv.getContext('2d');
    if (g) {
      const C = GUN_CELL;
      g.imageSmoothingEnabled = false;
      for (const q of this.guns) {
        g.setTransform(Math.cos(q.turn), Math.sin(q.turn), -Math.sin(q.turn), Math.cos(q.turn), Math.round(A.ox + q.x * U), Math.round(A.oy + q.y * U));
        g.drawImage(ART.bits, sunBin(this.at.heading + q.turn) * C.w, ART.gunY, C.w, C.h, -C.ox, -C.oy, C.w, C.h);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    this.spots = A.burns;
    this.art = { w: A.w, h: A.h, ox: A.ox, oy: A.oy };
    return true;
  }

  /** It's left standing at `at`, from `mag` outward, `speed` units a second, as the blasts run through it. What's in it to burn takes light, the nearest the magazine the likeliest; timber more, and longer, than stone. */
  stand(at, mag, speed) {
    Object.assign(this, { at, mag, speed });
    while (!this.ready());
    const wood = this.plan.wall === 'wood';
    const n = Math.round(this.spots.length * (wood ? 0.24 : 0.14));
    this.burns = this.spots.map((p) => ({ ...p, by: Math.random() * (0.3 + p.near) })).sort((p, q) => q.by - p.by).slice(0, n)
      .map((p, id) => ({ x: p.x, y: p.y, id: 3000 + id, size: rand(0.35, 0.95), out: rand(5, wood ? 38 : 22) }));
  }

  /** How far from the magazine it's to be seen yet. */
  get reach() { return this.t * this.speed; }

  /** Whether anything in it still burns or smoulders. */
  get alight() { return this.burns.length > 0; }

  retire() {
    for (const cv of [this.cv, this.low, this.high]) retire(cv);
    this.cv = this.low = this.high = null;
  }

  step(dt) {
    this.t += dt;
    if (!this.burns.length) return;
    this.burns = this.burns.filter((f) => f.out > this.t);
    this.owing += dt * Math.min(7, 1 + this.burns.length * 0.3);
    for (; this.owing >= 1 && this.burns.length; this.owing--) {
      const f = anyOf(this.burns);
      const o = toSea(this.at, f.x, f.y);
      const big = 0.5 + 0.5 * f.size * clamp01((f.out - this.t) / 6);
      this.works.puff({ x: o.x, y: o.y, z: 3 * big, vz: rand(4, 7), life: rand(2.4, 3.8) * big, from: rand(1.3, 2) * big, to: rand(3.2, 5.5) * big, wind: 4 });
    }
  }

  /** Whether any of it is in sight. */
  #seen(cam) { return cam.inSight(this.at.x, this.at.y, this.plan.long + 4, 0); }

  /** Its shadow, stamped on the shadows' layer: its rubble's, close in, and what still stands of its walls throwing a longer one. */
  drawShadow(ctx, cam, pr) {
    if (!this.done || !this.#seen(cam)) return;
    const d = (cam.scale * pr) / U;
    const A = this.art;
    const p = cam.toScreen(this.at.x, this.at.y);
    const x = p.x * pr, y = p.y * pr;
    const c = Math.cos(this.at.heading) * d, s = Math.sin(this.at.heading) * d;
    const m = ctx.getTransform();
    const { x: ux, y: uy } = fallOf(1, cam.scale * pr);
    const half = [Math.abs(c) * A.ox + Math.abs(s) * A.oy, Math.abs(s) * A.ox + Math.abs(c) * A.oy];
    shaded(x, y, half[0] + HIGH_RUIN.high * Math.abs(ux) + 2, half[1] + HIGH_RUIN.high * Math.abs(uy) + 2);
    ctx.imageSmoothingEnabled = d < 1;
    for (const [cv, high] of [[this.low, HIGH_RUIN.low], [this.high, HIGH_RUIN.high]]) {
      const n = Math.ceil(high / 0.4);
      for (let k = 1; k <= n; k++) {
        ctx.setTransform(c, s, -s, c, Math.round(x + (ux * high * k) / n), Math.round(y + (uy * high * k) / n));
        ctx.drawImage(cv, -A.ox, -A.oy);
      }
    }
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(m);
  }

  /** The ruin itself, as far as the blasts have run, and the flames in it. */
  draw(G) {
    if (this.light0 !== lightNow()) {
      this.#begin();
      while (!this.ready());
    }
    if (!this.#seen(G.cam)) return;
    const { ctx, d } = G;
    const [x, y] = dev(G, this.at.x, this.at.y);
    const c = Math.cos(this.at.heading) * d, s = Math.sin(this.at.heading) * d;
    ctx.setTransform(c, s, -s, c, x, y);
    const { reach, mag } = this;
    const partly = reach < 2 * this.plan.long;
    if (partly) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(mag.x * U, mag.y * U, reach * U, 0, TAU);
      ctx.clip();
    }
    ctx.imageSmoothingEnabled = d < 1;
    ctx.drawImage(this.cv, -this.art.ox, -this.art.oy);
    if (partly) ctx.restore();
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const list = (partly ? this.burns.filter((f) => Math.hypot(f.x - mag.x, f.y - mag.y) < reach - 3) : this.burns).map((f) => {
      const o = toSea(this.at, f.x, f.y);
      return [...dev(G, o.x, o.y), f.size * clamp01((f.out - this.t) / 8 + 0.1), f.id];
    });
    list.sort((a, b) => a[1] - b[1]);
    for (const f of list) flame(ctx, d, G.time, ...f);
  }

  /** The light of its fires by night. */
  drawLight(G) {
    if (!this.burns.length) return;
    // Gathered about a few of them, each lighting its own part of it.
    const every = Math.ceil(this.burns.length / 5);
    this.burns.forEach((f, i) => {
      if (i % every) return;
      const o = toSea(this.at, f.x, f.y);
      glow(G, o.x, o.y, 11, (0.16 + 0.14 * clamp01((f.out - this.t) / 10)) * (1 + 0.12 * Math.sin(G.time * 9 + i)));
    });
  }
}
