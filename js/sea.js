// The open sea, in the same bright colours as the ships. The water itself is
// three layers, the first two painted once and only stamped thereafter:
//  * the lie of the sea: faint patches of deeper blue and darker teal
//    through the bright blue, two layers of them drifting very slowly
//    across each other, so the patches swell, part and fade as you watch
//    (yet slowly enough that a ship can be seen to make way over them);
//  * the swell: long, faint bands of lighter water across the wind, rolling
//    slowly down it;
//  * little crests that grow, glint and fade in steps, drifting with the water.
// The crests are spaced by screen pixels, so the sea never looks empty or
// crowded at any zoom, however fine the pixels of art are drawn.

import { RAMPS, word, paletteEpoch, lightNow } from './palette.js';
import { ART_UNIT, snapper, hash, canvasOf } from './pixels.js';

const R = RAMPS;
const LENGTHS = [1, 3, 5, 3]; // a crest's length in pixels as it rises and falls

// The patches: a tile of `LIE` cells a side, each `LIE_CELL` world units, repeated without end (so the
// pattern comes round again only every 1,024 units, further than the glass can see across). The water's
// look is a smooth noise over it; below each of `DEEPS` it's a shade deeper blue, above each of `TEALS` a
// shade darker teal: flat bands of colour, like the soundings on a chart, each edge blended over
// `LIE_EDGE` of the noise (a few cells) so it stays smooth however far the tile is stretched.
const LIE = 512;
const LIE_CELL = 2;
const DEEPS = [0.41, 0.33];
const TEALS = [0.61, 0.69];
const LIE_EDGE = 0.014;
// The two layers of patches (the second the first mirrored, at half strength over it), each drifting at
// `LIE_DRIFT` world units a second, x and y, on the real clock.
const LIE_DRIFT = [
  [2, 1],
  [-1.2, 1.8],
];
const LIE_SPAN = LIE * LIE_CELL; // world units before the patches come round again
// The swell: crests `SWELL_LENGTH` cells apart (cells of `SWELL_CELL` world units), on a tile
// `SWELL_WAVES` crests wide and `SWELL_ROWS` cells long, rolling down the wind at `SWELL_SPEED` units a
// second. Its light is at most `SWELL_LIGHT` opaque, so it lightens whatever water lies beneath.
const SWELL_CELL = 2;
const SWELL_LENGTH = 30;
const SWELL_WAVES = 5;
const SWELL_ROWS = 512;
const SWELL_SPEED = 3.5;
const SWELL_LIGHT = 0.13;
const SWELL_MOON = 0.5; // and by night this share of it: the moon lights the swell more faintly than the sun

/**
 * Smooth noise that comes round every `pw` cells across and `ph` down (each
 * a whole number of knots), its knots `knot` cells apart, 0 to 1:
 * `noise(i, j)` for any whole cell. The knots are drawn once.
 */
function noiseOf(knot, pw, ph, seed) {
  const n = pw / knot;
  const m = ph / knot;
  const knots = new Float32Array(n * m);
  for (let b = 0; b < m; b++) for (let a = 0; a < n; a++) knots[b * n + a] = hash(a, b, seed + knot);
  // The smoothed step across a knot's span, the same for every span.
  const ease = new Float32Array(knot);
  for (let k = 0; k < knot; k++) {
    const f = k / knot;
    ease[k] = f * f * (3 - 2 * f);
  }
  return (i, j) => {
    i = ((i % pw) + pw) % pw;
    j = ((j % ph) + ph) % ph;
    const x0 = Math.floor(i / knot);
    const y0 = Math.floor(j / knot);
    const x1 = (x0 + 1) % n;
    const y1 = (y0 + 1) % m;
    const u = ease[i - x0 * knot];
    const v = ease[j - y0 * knot];
    const top = knots[y0 * n + x0] * (1 - u) + knots[y0 * n + x1] * u;
    const bottom = knots[y1 * n + x0] * (1 - u) + knots[y1 * n + x1] * u;
    return top * (1 - v) + bottom * v;
  };
}

/** The lie of the sea: the deeps and the teal through the bright blue, every cell solid. */
function paintLie() {
  const tones = [R.deep[0], R.deep[1], R.sea[3], R.teal[1], R.teal[0]].map((hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 0xff, n & 0xff];
  });
  const marks = [...DEEPS].reverse().concat(TEALS); // where each tone gives way to the next
  const words = new Uint32Array(LIE * LIE);
  const k = LIE / 1024; // the knots are laid out for a tile of 1,024 cells
  const a = noiseOf(64 * k, LIE, LIE, 11);
  const b = noiseOf(32 * k, LIE, LIE, 12);
  const c = noiseOf(16 * k, LIE, LIE, 13);
  const d = noiseOf(8 * k, LIE, LIE, 14);
  for (let j = 0; j < LIE; j++) {
    for (let i = 0; i < LIE; i++) {
      const n = a(i, j) * 0.5 + b(i, j) * 0.3 + c(i, j) * 0.14 + d(i, j) * 0.06;
      // How far up the tones it lies, whole numbers on the flats and blended across each edge.
      let t = 0;
      for (const m of marks) t += Math.min(1, Math.max(0, (n - m) / (2 * LIE_EDGE) + 0.5));
      const lo = tones[Math.floor(t)];
      const hi = tones[Math.min(tones.length - 1, Math.floor(t) + 1)];
      const f = t - Math.floor(t);
      const mix = (q) => Math.round(lo[q] + (hi[q] - lo[q]) * f);
      words[j * LIE + i] = ((0xff << 24) | (mix(2) << 16) | (mix(1) << 8) | mix(0)) >>> 0;
    }
  }
  return canvasOf(words, LIE, LIE);
}

/**
 * The swell: across the wind (which blows toward +x) a band of light every
 * `SWELL_LENGTH` cells, bowed and wavering along its length, steep on its lee
 * side, and coming and going along the crest so no two lines run alike. The
 * light is white, more or less see-through.
 */
function paintSwell() {
  const w = SWELL_LENGTH * SWELL_WAVES;
  const h = SWELL_ROWS;
  const white = word(R.white[5]) & 0xffffff;
  const words = new Uint32Array(w * h);
  const fine = noiseOf(16, SWELL_WAVES * 16, SWELL_ROWS, 21);
  const broad = noiseOf(64, SWELL_WAVES * 64, SWELL_ROWS, 22);
  for (let j = 0; j < h; j++) {
    const bow = 12 * Math.sin((2 * Math.PI * j) / h) + 5 * Math.sin((6 * Math.PI * j) / h + 1) + 2 * Math.sin((10 * Math.PI * j) / h + 2);
    for (let i = 0; i < w; i++) {
      const x = (((i - bow) % w) + w) % w;
      const wave = Math.floor(x / SWELL_LENGTH);
      const phase = (x % SWELL_LENGTH) / SWELL_LENGTH; // from the trough, rising to the crest at 0.7
      const rise = phase < 0.7 ? phase / 0.7 : Math.max(0, 1 - (phase - 0.7) / 0.15);
      // Each crest on its own knots, so it waxes and wanes along its length apart from its neighbours.
      const along = fine(wave * 16, j) * 0.5 + broad(wave * 64, j) * 0.5;
      const lit = rise ** 3 * Math.min(1, Math.max(0, along * 2.5 - 0.75));
      words[j * w + i] = ((Math.round(lit * 255) << 24) | white) >>> 0;
    }
  }
  return canvasOf(words, w, h);
}

export class Sea {
  constructor() {
    this.drift = 0; // how far the crests have run before the wind
    this.swell = 0; // and the swell
    this.blow = 0;  // which way the wind blows (radians: toward +x unless the battle has a wind of its own)
  }

  /** The tiles, painted at first need in the light of the moment, and the patterns that repeat them. */
  #tiles(ctx) {
    if (this.lie && this.epoch === paletteEpoch()) return;
    this.epoch = paletteEpoch();
    this.lie = ctx.createPattern(paintLie(), 'repeat');
    this.rolls = ctx.createPattern(paintSwell(), 'repeat');
  }

  /**
   * Fill the screen with `pattern`, a cell `cell` world units, its corner at
   * world `x0`, `y0`; `flip` mirrors it left for right, and `turn` (radians) turns it about that corner.
   */
  #lay(ctx, cam, w, h, pattern, cell, x0, y0, flip = false, turn = 0) {
    const at = cam.toScreen(x0, y0);
    const k = cam.scale * cell;
    const c = Math.cos(turn) * k;
    const s = Math.sin(turn) * k;
    pattern.setTransform(new DOMMatrix([flip ? -c : c, flip ? -s : s, -s, c, at.x, at.y]));
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, w, h);
  }

  /** Paint the sea over the whole screen. `cam` is the CameraRig, `w`×`h` the screen in pixels. */
  draw(ctx, cam, w, h, time, dt) {
    this.#tiles(ctx);
    this.drift += dt * 1.2;
    this.swell = (this.swell + dt * SWELL_SPEED) % (SWELL_CELL * SWELL_LENGTH * SWELL_WAVES);
    const s = cam.scale;
    const pr = Math.abs(ctx.getTransform().a) || 1;
    // Blended as they're stretched, so the bands meet in a soft edge rather than steps. The second layer
    // is the first mirrored, so where the two cross the patches seem to change their shape.
    ctx.imageSmoothingEnabled = true;
    const [a, b] = LIE_DRIFT.map(([vx, vy]) => [(vx * time) % LIE_SPAN, (vy * time) % LIE_SPAN]);
    this.#lay(ctx, cam, w, h, this.lie, LIE_CELL, a[0], a[1]);
    ctx.globalAlpha = 0.5;
    this.#lay(ctx, cam, w, h, this.lie, LIE_CELL, b[0], b[1], true);
    ctx.globalAlpha = SWELL_LIGHT * (lightNow() === 'night' ? SWELL_MOON : 1);
    // The swell's bands lie across the wind, rolling down it.
    const bx = Math.cos(this.blow);
    const by = Math.sin(this.blow);
    this.#lay(ctx, cam, w, h, this.rolls, SWELL_CELL, this.swell * bx, this.swell * by, false, this.blow);
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = false;

    const p = Math.max(s / ART_UNIT, 1 / pr); // CSS pixels a pixel of art, never finer than the screen's own
    const dev = snapper(ctx);
    // Crests about 72 to 144 screen pixels apart, however fine the pixels: a power of two in world units.
    const step = 2 ** Math.ceil(Math.log2(72 / s));
    const tl = cam.toWorld(-40, -40);
    const br = cam.toWorld(w + 40, h + 40);
    // The crests drift down the wind.
    const dx = this.drift * bx;
    const dy = this.drift * by;
    for (let i = Math.floor((tl.x - dx) / step); i <= Math.ceil((br.x - dx) / step); i++) {
      for (let j = Math.floor((tl.y - dy) / step); j <= Math.ceil((br.y - dy) / step); j++) {
        const r = hash(i, j, step);
        if (r < 0.3) continue;
        const f = Math.floor(time * 4 + r * 40) % 6;
        if (f >= 4) continue; // a moment of flat water between crests
        const L = LENGTHS[f] + (r > 0.8 ? 2 : 0);
        const at = cam.toScreen((i + hash(j, i, 7)) * step + dx, (j + hash(i + 3, j, 5)) * step + dy);
        ctx.fillStyle = f === 2 ? R.sea[5] : R.sea[4];
        ctx.fillRect(dev(at.x - (L * p) / 2), dev(at.y), dev(L * p), dev(p));
        if (f === 2 && L >= 5) ctx.fillRect(dev(at.x - p), dev(at.y - p), dev(3 * p), dev(p));
      }
    }
  }
}
