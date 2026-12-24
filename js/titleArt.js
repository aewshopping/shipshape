// The start screen's picture: close under the side of a ship of the line on a
// fine day, her guns run out, her side running away toward the bow, with a
// blue sea, an island and fair weather clouds beyond her.
//
// It's painted a pixel of art to a pixel of canvas, about 200 across the
// screen's shorter side, and the page scales it up whole. She's built in the
// round, in metres (her length `s` toward the bow, `o` out from her side and
// `y` up from the water), and thrown on the picture in true perspective a
// speck at a time, the nearer over the further. All that's painted once a size;
// a frame, a few a second, only moves the clouds and the sea.

import { bigText, leaningText } from './pixelFont.js';

/** Art pixels wanted across the screen's shorter side, and the picture's frames a second. */
const ACROSS = 195;
const FPS = 8;
/** How fast the clouds go by, in art pixels a second. */
const DRIFT = 0.6;

/** Every colour of the scene, each a run from dark to light. The sky's goes from overhead to the horizon. */
const COLOURS = {
  sky: ['#2c7fd0', '#3a8edb', '#4c9ee4', '#62afec', '#7cc0f2', '#9ad1f6', '#b8e0f8'],
  cloud: ['#9dc0dd', '#bcd6ea', '#d8e8f4', '#eef6fb', '#ffffff'],
  isle: ['#2f6b4e', '#3f8450', '#5aa055', '#7fbb62', '#a9d27c'],
  haze: ['#7fa9c4', '#94bcd0', '#aacdd9'], // hills further off
  sand: ['#d8bf86', '#f3e2ae'],
  sea: ['#0f4f86', '#15609c', '#1d72b0', '#2a86c2', '#3f9cd0', '#62b4dc', '#8fcde8'],
  foam: ['#b9e0ee', '#e9f7fb'],
  black: ['#0d0f18', '#161a26', '#232936', '#343c4a', '#4c5664'],
  ochre: ['#6e4316', '#96611f', '#bd822b', '#dca23d', '#f0c05a', '#fbd880'],
  blue: ['#12275a', '#1b3a7c', '#27519f', '#386cbd', '#5288d2'],
  gold: ['#8a5a14', '#c98d22', '#f2c043', '#ffe489'],
  red: ['#5a1514', '#841f1a', '#ae3022', '#cf4a30'],
  wood: ['#3a2212', '#573519', '#784d24', '#9b6a35', '#bd8a4c', '#d9ac6c'],
  canvas: ['#9c8f78', '#bfb196', '#dccfb2', '#efe5cb', '#fbf5e2', '#ffffff'],
  iron: ['#08090e', '#14171f', '#252a35', '#3d4552', '#66707d', '#99a3ad'],
  rope: ['#33281d', '#5c4a33', '#8a7350'],
  man: ['#1a1c28', '#a4643c', '#d9975f', '#f2bd88'],
};

/** Palette numbers by name, `PAL.black + 2` (0 is nothing there), how many shades each has, and the colours in that order. */
const PAL = {};
const SHADES = {};
const TINTS = [null];
for (const [name, ramp] of Object.entries(COLOURS)) {
  PAL[name] = TINTS.length;
  SHADES[name] = ramp.length;
  TINTS.push(...ramp);
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const pack = ([r, g, b]) => (255 << 24 | Math.round(b) << 16 | Math.round(g) << 8 | Math.round(r)) >>> 0;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** The ordered dither: a threshold from 0 to 1 for each pixel, in a tile of 4 by 4. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const dither = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

/** A number from 0 to 1 that's always the same for the same place. */
function chance(a, b = 0) {
  let h = Math.imul(a + 0x3d, 0x9e3779b1) ^ Math.imul(b + 0x71, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** The colour `v` shades up the ramp `name` at a pixel, dithered to the next. */
const shade = (name, v, x, y) => PAL[name] + clamp(Math.floor(v + dither(x, y) * 0.8), 0, SHADES[name] - 1);

/** A sheet of palette numbers. */
class Sheet {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h);
  }

  dot(x, y, c) {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c;
  }
}

// ------------------------------------------------------------------ the ship

/** How she lies to the eye: her side `off` metres to the left of it and `ahead` before it, running away along `DIR`, seen from `eye` above the water. */
const LIE = { off: 6, ahead: 8, eye: 3 };
const DIR = [0.6, 0.8];
/** Her ports: this far apart along each deck, the sill's height, and the port's breadth and height. */
const DECKS = [
  { y: 1.95, from: -4.6, name: 'lower' },
  { y: 4.35, from: -3.05, name: 'upper' },
];
const PORT = { every: 3.1, wide: 1.05, high: 0.95, last: 27 };
/** Where her two masts seen here stand, her middle line in from her side, and her stem. */
const MASTS = [13, 27];
const KEEL = -6.4;
const STEM = 33;

/** Her side at `s` along her and `y` up: how far out it lies (fullest above the water, tumbling home above, and rounding in to the bow). */
function sideAt(s, y) {
  const home = y < 2.4 ? 0.03 * (2.4 - y) ** 2 : 0.03 * (y - 2.4) ** 2;
  const bow = s > 19 ? ((s - 19) / (STEM - 19)) ** 2.3 * (6.4 - 0.12 * Math.min(y, 8)) : 0;
  return -home - bow;
}

/** How much her rail and planks rise toward the bow at `s`: her sheer. */
const sheer = (s) => 0.0011 * Math.max(0, s - 6) ** 2;

/** The nearest port of a deck to `s`: how far along from its middle, and which. */
function nearestPort(deck, s) {
  const k = Math.round((s - deck.from) / PORT.every);
  const at = deck.from + k * PORT.every;
  return at > PORT.last ? null : { at, off: s - at };
}

/**
 * The paint on her side at `s`, `y` (above her sheer line): the ramp's name and shade, in broad daylight. `fine`: she's
 * near enough there to see her planks.
 */
function paintAt(s, y, fine) {
  // Her ports, and the shadow a gun throws down and aft of itself.
  for (const d of DECKS) {
    const p = nearestPort(d, s);
    if (!p) continue;
    const x = p.off;
    const h = y - d.y;
    if (Math.abs(x) < PORT.wide / 2 && h > 0 && h < PORT.high) return x > PORT.wide / 2 - 0.12 || h < 0.1 ? ['red', 1.4] : ['black', 0];
    if (Math.abs(x) < PORT.wide / 2 + 0.1 && h > -0.1 && h < PORT.high + 0.1) return ['black', 1];
    if (x < 0.25 && x > -1.25 && Math.abs(h + 0.1 - x * 0.55) < 0.2) return y > d.y - 0.35 ? ['ochre', 1.3] : ['black', 0];
  }
  const seam = fine && ((y * 3.4) % 1 + 1) % 1 < 0.2;
  const grain = fine && chance(Math.floor(y * 3.4), Math.floor(s / 4 + (Math.floor(y * 3.4) % 3) / 3)) * 0.7;
  if (y < 0.35) return ['black', 0.2]; // wet
  if (y < 1.5) return ['black', seam ? 0.6 : 1.5 + (grain || 0) * 0.6];
  if (y < 3.25) return ['ochre', seam ? 2.2 : 3 + (grain || 0)];
  if (y < 3.4) return ['black', 3];
  if (y < 3.95) return ['black', seam ? 0.8 : 1.8];
  if (y < 5.65) return ['ochre', seam ? 2.4 : 3.2 + (grain || 0)];
  if (y < 5.8) return ['black', 3];
  if (y < 6.25) return ['black', 1.8];
  if (y < 6.42) return ['gold', 2.4];
  if (y < 7.35) return ['blue', seam ? 1.4 : 2.3 + (grain || 0) * 0.6];
  if (y < 7.52) return ['gold', 2.6];
  return ['wood', 3.5];
}

/** A picture taken of things built in metres: each speck thrown where the eye would see it, the nearer over the further. */
class Model {
  constructor(sheet, { cx, horizon, f }) {
    this.sheet = sheet;
    this.cx = cx;
    this.horizon = horizon;
    this.f = f;
    this.far = new Float32Array(sheet.w * sheet.h).fill(Infinity);
  }

  /** Where a speck of her comes on the picture, and how far off it is. */
  see(s, o, y) {
    const X = -LIE.off + s * DIR[0] + o * DIR[1];
    const Z = LIE.ahead + s * DIR[1] - o * DIR[0];
    return { x: this.cx + (X / Z) * this.f, y: this.horizon - ((y - LIE.eye) / Z) * this.f, z: Z };
  }

  /** One speck of her, in shade `v` of a ramp; `lift` brings it a little nearer, so a line isn't lost in what it lies on. */
  dot(s, o, y, name, v, lift = 0) {
    const p = this.see(s, o, y);
    if (p.z < 0.6) return;
    const x = Math.round(p.x);
    const j = Math.round(p.y);
    const { w, h, px } = this.sheet;
    if (x < 0 || j < 0 || x >= w || j >= h) return;
    const i = j * w + x;
    if (p.z - lift >= this.far[i]) return;
    this.far[i] = p.z - lift;
    px[i] = shade(name, v, x, j);
  }

  /** How many specks a metre leaves no gaps at `s`, `o`. */
  grain(s, o) {
    return (this.f / Math.max(1.5, this.see(s, o, 3).z)) * 1.5;
  }

  /** A rope or spar from `a` to `b`, each `[s, o, y]`. */
  line(a, b, name, v, lift = 0.3) {
    const p = this.see(...a);
    const q = this.see(...b);
    const n = Math.min(900, Math.ceil(Math.hypot(p.x - q.x, p.y - q.y) * 1.6) + 1);
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      this.dot(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, name, v, lift);
    }
  }

  /** A round spar, gun or roll of canvas from `a` to `b`, `thick(f)` its radius along it, lit from above and to the right; `look(f, turn)` its ramp and a shade to add. */
  round(a, b, thick, look) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const long = Math.hypot(...d);
    const k = d.map((v) => v / long);
    // Two ways square to it: one as near upright as it goes.
    let up = [0 - k[0] * k[2], 0 - k[1] * k[2], 1 - k[2] * k[2]];
    if (Math.hypot(...up) < 0.1) up = [0, 1, 0];
    const m = Math.hypot(...up);
    up = up.map((v) => v / m);
    const side = [k[1] * up[2] - k[2] * up[1], k[2] * up[0] - k[0] * up[2], k[0] * up[1] - k[1] * up[0]];
    const per = Math.max(this.grain(a[0], a[1]), this.grain(b[0], b[1]));
    const n = Math.ceil(long * per);
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const r = thick(f);
      const around = Math.max(8, Math.ceil(2 * Math.PI * r * per));
      for (let j = 0; j < around; j++) {
        const t = (j / around) * 2 * Math.PI;
        const n3 = up.map((v, q) => v * Math.cos(t) + side[q] * Math.sin(t));
        const light = 0.55 * n3[2] + 0.5 * n3[1] + 0.25 * n3[0];
        const [name, base, swing] = look(f, t);
        this.dot(a[0] + d[0] * f + n3[0] * r, a[1] + d[1] * f + n3[1] * r, a[2] + d[2] * f + n3[2] * r, name, base + swing * light);
      }
    }
  }
}

/** Her side, plank by plank, up to her rail, and the hammocks stowed along it. */
function buildSide(m) {
  for (let s = -5; s <= STEM; ) {
    const o0 = sideAt(s, 3);
    const per = m.grain(s, o0);
    const fine = per > 9;
    for (let y = 0; y <= 7.6; y += 1 / per) {
      const [name, v] = paintAt(s, y, fine);
      // Her side turns from the light as it rounds in toward the bow, and under the turn of her wale.
      const turned = s > 21 ? (s - 21) * 0.11 : 0;
      m.dot(s, sideAt(s, y), y + sheer(s), name, v - turned);
    }
    if (s < 29) {
      for (let t = 0; t <= Math.PI; t += 1 / (per * 0.4)) {
        const roll = Math.abs((((s / 0.42) % 1) + 1) % 1 - 0.5) * 2; // each hammock lashed up tight beside the next
        m.dot(s, sideAt(s, 7.6) - 0.3 + 0.32 * Math.cos(t), 7.6 + sheer(s) + (0.3 + 0.36 * Math.sin(t)) - 0.1 * roll ** 3, 'canvas', 1.6 + 2.6 * Math.sin(t) - 1.8 * roll ** 3);
      }
    }
    s += 1 / (per * 1.3);
  }
}

/** Her guns, run out as far as they'll go, and their port lids triced up. */
function buildGuns(m) {
  for (const d of DECKS) {
    for (let at = d.from; at <= PORT.last; at += PORT.every) {
      const lift = sheer(at);
      const y = d.y + PORT.high * 0.5 + lift;
      const o = sideAt(at, d.y + 0.5);
      const r = d.name === 'lower' ? 0.23 : 0.2;
      const long = d.name === 'lower' ? 1.75 : 1.5;
      const swell = (f) => r * (f > 0.93 ? 1.22 : f > 0.86 ? 1.32 : f > 0.82 ? 1.12 : 1.16 - 0.24 * f);
      m.round([at, o - 0.3, y], [at, o + long, y + 0.04], swell, (f) => ['iron', f > 0.86 ? 2.1 : 1.7, 2.7]);
      // Her muzzle's face, and the bore.
      const per = m.grain(at, o + long);
      for (let a = -r * 1.2; a <= r * 1.2; a += 0.7 / per) {
        for (let b = -r * 1.2; b <= r * 1.2; b += 0.7 / per) {
          const q = Math.hypot(a, b);
          if (q < r * 1.2) m.dot(at + a, o + long + 0.02, y + 0.04 + b, 'iron', q < r * 0.62 ? 0 : 3.1 + (b / r) * 0.9, 0.05);
        }
      }
      // The lid: hinged along the port's head and hauled up by its lanyards, red within.
      const g = m.grain(at, o);
      for (let a = -PORT.wide / 2; a <= PORT.wide / 2; a += 0.7 / g) {
        for (let b = 0; b <= PORT.high; b += 0.7 / g) {
          const f = b / PORT.high;
          const edge = Math.abs(a) > PORT.wide / 2 - 0.09 || f > 0.9;
          m.dot(at + a, o + 0.04 + 0.86 * b, d.y + PORT.high + lift + 0.42 * b, 'red', edge ? 1 : 2.4 - f * 0.4);
          m.dot(at + a, o + 0.04 + 0.86 * b - 0.03, d.y + PORT.high + lift + 0.42 * b + 0.09, 'ochre', 4);
        }
      }
      for (const a of [-0.35, 0.35]) m.line([at + a, o + 0.75, d.y + PORT.high + lift + 0.42], [at + a, sideAt(at, d.y + 2) + 0.03, d.y + PORT.high + lift + 0.95], 'rope', 0.6);
    }
  }
}

/** A mast: her channel and shrouds, the mast itself to its top and above, the course hauled up to its yard, and a topsail set over it. */
function buildMast(m, at) {
  const lift = sheer(at);
  const deck = 6.6 + lift;
  const top = 17.5 + lift;
  // The channel: a broad plank standing out from her side, its deadeyes along it.
  const g = m.grain(at - 2, 0);
  const side = (s) => sideAt(s, 6);
  for (let s = at - 5.2; s <= at + 0.8; s += 0.7 / g) {
    for (let o = 0; o <= 0.95; o += 0.7 / g) m.dot(s, side(s) + o, 6.05 + lift, 'black', 0.6);
    for (let y = 0; y <= 0.2; y += 0.7 / g) m.dot(s, side(s) + 0.95, 6.05 + lift + y, 'black', 3.2);
  }
  const shrouds = [];
  for (let k = 0; k < 7; k++) {
    const s = at + 0.4 - k * 0.85;
    const foot = [s, side(s) + 0.9, 6.3 + lift];
    m.round([s, side(s) + 0.9, 6.3 + lift], [s, side(s) + 0.9, 6.62 + lift], () => 0.12, () => ['black', 1.6, 2]);
    m.round([s, side(s) + 0.84, 7.15 + lift], [s, side(s) + 0.84, 7.45 + lift], () => 0.12, () => ['black', 1.6, 2]);
    m.line([s, side(s) + 0.9, 6.05 + lift], [s, side(s) + 0.1, 4.0 + lift], 'black', 1);
    const head = [at - 0.2, KEEL + 0.4, top - 0.6];
    m.line(foot, head, 'rope', 0.4);
    shrouds.push([foot, head]);
  }
  // Ratlines across them, all the way up.
  for (let r = 1; r < 26; r++) {
    const f = 0.1 + r * 0.033;
    const pt = ([a, b]) => a.map((v, i) => v + (b[i] - v) * f);
    m.line(pt(shrouds[0]), pt(shrouds[6]), 'rope', 1.2, 0.2);
  }
  // Lower mast, hooped; the top, with its rim; then the topmast.
  m.round([at, KEEL, deck - 2], [at, KEEL, top + 1.6], (f) => 0.5 - 0.1 * f, (f) => ((f * 11) % 1 < 0.1 ? ['black', 1.5, 1.6] : ['ochre', 2.6, 2.3]));
  m.round([at + 0.6, KEEL, top], [at + 0.6, KEEL, 34 + lift], (f) => 0.3 - 0.08 * f, () => ['wood', 3, 2]);
  const gt = m.grain(at, KEEL);
  for (let a = -2.6; a <= 2.6; a += 0.7 / gt) {
    for (let b = -1.8; b <= 1.8; b += 0.7 / gt) m.dot(at + b, KEEL + a, top + 0.2, 'wood', 0.7);
    for (let y = 0.2; y < 0.65; y += 0.7 / gt) { m.dot(at - 1.8, KEEL + a, top + y, 'black', 2.4); }
  }
  // Her course, hauled up in its gear and gathered along the yard.
  const yard = 15.4 + lift;
  m.round([at + 1, KEEL - 11, yard], [at + 1, KEEL + 11, yard], (f) => 0.3 - 0.16 * Math.abs(2 * f - 1), () => ['black', 2.2, 2.2]);
  m.round([at + 1, KEEL - 9.6, yard - 0.55], [at + 1, KEEL + 9.6, yard - 0.55],
    (f) => 0.34 + 0.34 * (1 - Math.abs(2 * f - 1)) + 0.07 * Math.sin(f * 60),
    (f) => ((f * 15) % 1 < 0.06 ? ['rope', 1, 1] : ['canvas', 2.5 + 0.5 * Math.sin(f * 60), 2]));
  // Her topsail, drawing: a belly of canvas from the yard above down to the ends of the lower one.
  const head = 31.5 + lift;
  const foot = yard + 1.1;
  const per = m.grain(at, KEEL + 8);
  for (let v = 0; v <= 1; v += 0.75 / (per * 15)) {
    const half = 6.4 + 3.6 * v;
    for (let u = -1; u <= 1; u += 0.8 / (per * half)) {
      const arch = 1.3 * (1 - u * u) * v ** 3; // its foot, cut in a hollow
      const y = head + (foot - head) * v + arch;
      const belly = 2.6 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.08)) * (1 - 0.6 * u * u);
      const cloth = (((u + 1) * 8) % 1) < 0.05;
      const reef = [0.16, 0.3, 0.44].some((r) => Math.abs(v - r) < 0.005);
      const lit = 3.4 + 0.9 * Math.cos(v * 3) + 0.8 * u - (cloth || reef ? 0.9 : 0) - (v > 0.985 ? 1.2 : 0);
      m.dot(at + 1.2 + belly, KEEL + u * half, y, 'canvas', lit);
    }
  }
  m.round([at + 1, KEEL - 7.2, head + 0.2], [at + 1, KEEL + 7.2, head + 0.2], (f) => 0.24 - 0.12 * Math.abs(2 * f - 1), () => ['black', 2.2, 2.2]);
  for (const e of [-1, 1]) {
    m.line([at + 1, KEEL + e * 10.8, yard], [at, KEEL, top + 3], 'rope', 0.8); // its lifts
    m.line([at + 1, KEEL + e * 10.8, yard], [at - 11, KEEL + e * 2, 9 + lift], 'rope', 0.8); // and braces
  }
}

/** Her head: the bowsprit steeved up over the water, its stays, and the rail and gilded figure beneath it. */
function buildHead(m) {
  const lift = sheer(STEM);
  m.round([STEM - 2, KEEL, 6 + lift], [STEM + 15, KEEL, 13 + lift], (f) => 0.5 - 0.3 * f, () => ['ochre', 2.4, 2.3]);
  m.round([STEM - 0.6, KEEL, 2 + lift], [STEM + 3, KEEL, 5.6 + lift], () => 0.35, () => ['black', 1.4, 2]);
  m.round([STEM + 2.6, KEEL + 0.1, 4.4 + lift], [STEM + 3.4, KEEL + 0.1, 6.4 + lift], (f) => 0.5 - 0.15 * f, () => ['gold', 1.7, 1.8]);
  const mast = [MASTS[1], KEEL];
  for (const [y, far] of [[17, 8], [29, 14], [36, 15]]) m.line([...mast, y + lift], [STEM + far, KEEL, 6 + lift + (far + 2) * 0.41], 'rope', 1.2);
}

/** The hands at her rail, seen over the hammocks: `[s, coat, hat]`. */
function buildHands(m) {
  for (const [s, coat, hat] of [[3.6, 'blue', 1], [7.1, 'red', 0], [8.6, 'canvas', 0], [16.2, 'canvas', 0], [19.4, 'blue', 0]]) {
    const o = sideAt(s, 7.6) - 0.9;
    const y = 7.9 + sheer(s);
    const per = m.grain(s, o);
    for (let a = -0.36; a <= 0.36; a += 0.6 / per) {
      for (let b = 0; b <= 1.25; b += 0.6 / per) {
        if (b < 0.66) m.dot(s + a, o, y + b, coat, (coat === 'canvas' ? 3.4 : 2) + a * 2);
        else if (b < 1.02) { if (Math.abs(a) < 0.17) m.dot(s + a, o, y + b, 'man', 2 + a * 5); }
        else if (Math.abs(a) < (hat ? 0.36 - (b - 1.02) * 0.6 : 0.2)) m.dot(s + a, o, y + b, hat && b < 1.08 ? 'gold' : hat ? 'black' : 'wood', hat ? 1.4 : 1);
      }
    }
  }
}

// --------------------------------------------------------------- the picture

/** The start screen's picture, on its own canvas behind the start screen. */
export class TitleScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.time = 0;
    this.wait = 0;
    this.shown = true; // the muster page covers it
    this.still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.w = this.h = 0;
  }

  /** Fit the picture to a screen of `vw` by `vh`, a pixel of art a whole number of the page's pixels. */
  resize(vw, vh) {
    const scale = Math.max(1, Math.round(Math.min(vw, vh) / ACROSS));
    const w = Math.ceil(vw / scale);
    const h = Math.ceil(vh / scale);
    this.canvas.style.width = `${w * scale}px`;
    this.canvas.style.height = `${h * scale}px`;
    if (w === this.w && h === this.h) return;
    this.w = this.canvas.width = w;
    this.h = this.canvas.height = h;
    this.stale = true;
    this.wait = 0;
  }

  /** The start screen is up (`on`), or a page has covered it and nothing need be drawn. */
  show(on) {
    this.shown = on;
    this.wait = 0;
  }

  /** Paint everything that keeps still, for this size. */
  #paint() {
    this.stale = false;
    const { w, h } = this;
    const tall = h > w;
    const horizon = this.horizon = Math.round(h * (tall ? 0.6 : 0.62));
    const f = tall ? Math.min(h * 0.47, w * 0.78) : h * 0.72;
    this.view = { cx: tall ? w * 0.5 : w * 0.44, horizon, f };
    // The name over her on a tall screen, in the clear sky to the right of her on a wide one.
    this.middle = Math.round(tall ? w / 2 : Math.max(w / 2, w - 90));

    this.sky = new Sheet(w, h);
    for (let y = 0; y <= horizon; y++) for (let x = 0; x < w; x++) this.sky.px[y * w + x] = shade('sky', 6.4 * (y / horizon) ** 1.2 - 0.2, x, y);
    this.clouds = new Sheet(w + 140, horizon + 1); // wider than the picture, and going round
    this.#paintClouds(this.clouds);
    this.land = new Sheet(w, h);
    this.#paintIsle(this.land);
    this.ship = new Sheet(w, h);
    const m = new Model(this.ship, this.view);
    buildSide(m);
    buildGuns(m);
    for (const at of MASTS) buildMast(m, at);
    buildHead(m);
    buildHands(m);
    this.#layWater(m);

    this.tints = Uint32Array.from(TINTS, (c) => (c ? pack(rgb(c)) : 0));
    const water = rgb(COLOURS.sea[1]);
    this.sunk = Uint32Array.from(TINTS, (c) => (c ? pack(rgb(c).map((v, i) => v + (water[i] - v) * 0.52)) : 0)); // as the sea gives it back
    this.image = this.ctx.createImageData(w, h);
    this.out = new Uint32Array(this.image.data.buffer);
    this.#paintLogo();
  }

  /** Fair weather clouds: heaps of round puffs on flat feet, white in the sun and blue-grey beneath, smaller toward the horizon. */
  #paintClouds(s) {
    const { w, h } = s;
    const heaps = [[0.1, 0.34, 84, 30], [0.5, 0.2, 60, 18], [0.8, 0.42, 96, 34], [0.33, 0.66, 56, 15], [0.62, 0.74, 70, 16], [0.97, 0.7, 48, 12], [0.12, 0.84, 50, 8], [0.45, 0.9, 60, 7], [0.82, 0.9, 64, 8]];
    heaps.forEach(([fx, fy, long, tall], n) => {
      const foot = Math.round(fy * h);
      const cx = fx * w;
      const puffs = [];
      const many = Math.round(6 + long / 6);
      for (let k = 0; k < many; k++) {
        const u = (k + 0.5) / many * 2 - 1;
        const r = tall * (0.24 + 0.2 * chance(k, n + 9)) * (1 - 0.45 * u * u);
        const rise = (tall - r * 1.6) * (1 - Math.abs(u) ** 1.6) * (0.35 + 0.65 * chance(k, n + 31));
        puffs.push([cx + u * (long / 2 - r * 0.6), foot - rise - r * 0.4, r]);
      }
      for (let y = foot - tall - 3; y <= foot; y++) {
        for (let x = Math.floor(cx - long / 2 - 4); x <= cx + long / 2 + 4; x++) {
          let best = -1;
          for (const [px, py, r] of puffs) {
            const dx = (x - px) / r;
            const dy = (y - py) / r;
            const q = dx * dx + dy * dy;
            if (q > 1) continue;
            // Each puff is a ball in the sun, from above and to the right.
            const v = 0.5 * dx - 0.75 * dy + 0.45 * Math.sqrt(1 - q);
            best = Math.max(best, 0.5 + 0.5 * v);
          }
          if (best < 0) continue;
          const low = clamp((y - (foot - tall * 0.34)) / (tall * 0.34), 0, 1);
          s.dot(((x % w) + w) % w, y, shade('cloud', 1.2 + best * 3.9 - low * 2.6, x, y));
        }
      }
    });
  }

  /** An island a few miles off beyond her bow, green to its beach, with hills in the haze behind it. */
  #paintIsle(s) {
    const { w, horizon: hz } = this;
    const { x } = new Model(s, this.view).see(26, 0, 3);
    const hill = (at, list) => list.reduce((t, [c, wide, up]) => Math.max(t, up * Math.exp(-(((at - c) / wide) ** 2))), 0);
    const room = w - x;
    const back = [[x + room * 0.5, 26, 11], [x + room * 1.02, 22, 15], [x - 20, 40, 9]];
    const front = [[x + room * 0.62, 15, 19], [x + room * 0.86, 12, 12], [x + room * 0.4, 10, 8]];
    for (let i = Math.round(x - 40); i < w; i++) {
      const up = hill(i, back) + Math.sin(i * 0.31) * 0.7;
      for (let j = 0; j < up; j++) s.dot(i, hz - j, shade('haze', 0.4 + (hill(i + 1, back) < hill(i - 1, back) ? 1.3 : 0.3), i, j));
    }
    for (let i = Math.round(x); i < w; i++) {
      const up = hill(i, front) + (Math.sin(i * 0.9) + Math.sin(i * 0.37)) * 0.6;
      if (up < 1.2) continue;
      const slope = hill(i - 1, front) - hill(i + 1, front); // the right-hand slopes face the sun
      for (let j = 0; j <= up; j++) {
        const crown = chance(i >> 1, j >> 1) * 1.1;
        s.dot(i, hz - j, j < 1.5 ? PAL.sand + (j ? 1 : 0) : shade('isle', 1.4 + slope * 1.6 + crown + (up - j < 1.5 ? 0.8 : 0), i, j));
      }
    }
    // A few palms along its beach.
    for (const [f, tall, lean] of [[0.3, 7, 2], [0.36, 9, -2], [0.98, 8, -2]]) {
      const px = x + room * f;
      if (hill(px, front) < 1.2) continue;
      for (let i = 0; i <= tall; i++) s.dot(px + lean * (i / tall) ** 2, hz - 1 - i, PAL.wood + 2);
      for (const [a, b] of [[-3, 1], [-2, 0], [-1, -1], [0, -1], [1, -1], [2, 0], [3, 1], [-3, 2], [3, 2], [1, 0], [-1, 0]]) s.dot(px + lean + a, hz - 1 - tall + b, PAL.isle + (b < 0 ? 2 : 0));
    }
  }

  /**
   * What each pixel of water needs to be drawn from: how far off it is, and what of her side the eye sees in it if it lay
   * flat (`mirror`, a palette number, or 0 where it holds only sky), and how near her side it washes (`wash`, metres).
   */
  #layWater(m) {
    const { w, h, horizon: hz } = this;
    const { cx, f } = this.view;
    this.mirror = new Uint8Array(w * h);
    this.wash = new Float32Array(w * h).fill(99);
    const D = LIE.off * DIR[1] + LIE.ahead * DIR[0]; // the eye's distance from the plane of her side
    for (let y = hz + 1; y < h; y++) {
      const Z = (f * LIE.eye) / (y - hz);
      for (let x = 0; x < w; x++) {
        const X = ((x - cx) * Z) / f;
        const o = (X + LIE.off) * DIR[1] - (Z - LIE.ahead) * DIR[0];
        const s = (X + LIE.off) * DIR[0] + (Z - LIE.ahead) * DIR[1];
        const i = y * w + x;
        if (s < STEM) this.wash[i] = o - sideAt(s, 0);
        if (o >= D || o < sideAt(s, 0)) continue;
        // The sight line, thrown up off the water, climbs to her side as it fell to the water.
        const share = o / (D - o);
        const up = LIE.eye * share;
        const along = s + share * s;
        if (along > STEM - 5 || up > 8.4) continue;
        const [name, v] = up > 7.6 ? ['canvas', 2] : paintAt(along, up, false);
        this.mirror[i] = shade(name, v - 0.6, x, y);
      }
    }
  }

  /** The name in gilded letters on a slight arch, edged and shadowed, and the motto beneath, on a sheet of colours of their own. */
  #paintLogo() {
    const { w, h } = this;
    const text = bigText('SHIPSHAPE');
    const motto = leaningText('"ALWAYS GO AT THEM"');
    const tall = h > w;
    const px = this.lettering = new Uint32Array(w * h);
    const x0 = Math.round(this.middle - text.w / 2);
    const y0 = Math.max(tall ? 14 : 9, Math.round(h * (tall ? 0.07 : 0.05)));
    const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = pack(rgb(c)); };
    const arch = (n) => Math.round(((n - 4) / 4) ** 2 * 5);
    const on = new Set(text.dots.map(([x, y, n]) => (y + arch(n)) * 1000 + x));
    const has = (x, y) => on.has(y * 1000 + x);
    const all = text.dots.map(([x, y, n]) => [x, y + arch(n), y]);
    for (const [x, y] of all) for (let j = 1; j <= 3; j++) for (let i = -2; i <= 2; i++) put(x0 + x + i, y0 + y + j + 1, '#14243f');
    for (const [x, y] of all) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (Math.abs(i) + Math.abs(j) < 4) put(x0 + x + i, y0 + y + j, '#1c3158');
    const gild = ['#fff8cf', '#ffeb8c', '#ffd84a', '#ffbf2e', '#f79a22', '#e0701f', '#b84a24'];
    for (const [x, y, row] of all) {
      let v = (row / 23) * 5.2 + dither(x, y) * 0.9;
      if (!has(x, y - 1) || !has(x - 1, y)) v = Math.max(0, v - 2.2);
      else if (!has(x, y + 1) || !has(x + 1, y)) v += 1.5;
      put(x0 + x, y0 + y, gild[clamp(Math.floor(v), 0, 6)]);
    }
    const mx = Math.round(this.middle - motto.w / 2);
    const my = y0 + 38;
    for (const [x, y] of motto.dots) for (let j = -1; j <= 2; j++) for (let i = -1; i <= 1; i++) put(mx + x + i, my + y + j, '#1c3158');
    for (const [x, y] of motto.dots) put(mx + x, my + y, '#fff8e0');
  }

  /** Time goes by: a new frame when it's due. */
  frame(dt) {
    this.time += dt;
    this.wait -= dt;
    if (!this.w || !this.shown || this.wait > 0 || (this.still && !this.stale)) return;
    this.wait = 1 / FPS;
    if (this.stale) this.#paint();
    this.#draw(this.still ? 0 : this.time);
  }

  /** Lay the sheets together at time `t`: sky, clouds, land and ship, then the sea. */
  #draw(t) {
    const { w, h, out, tints, sky, clouds, land, ship, horizon: hz, lettering } = this;
    const by = Math.floor(t * DRIFT);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const c = ship.px[i] || (y <= hz ? land.px[i] || clouds.px[y * clouds.w + (((x - by) % clouds.w) + clouds.w) % clouds.w] || sky.px[i] : 0);
        out[i] = c ? tints[c] : 0;
      }
    }
    this.#drawSea(t);
    for (let i = 0; i < lettering.length; i++) if (lettering[i]) out[i] = lettering[i];
    this.ctx.putImageData(this.image, 0, 0);
  }

  /**
   * The sea at time `t`: a light swell running in, each wave darker on its face and paler on its back, more finely
   * drawn the further off, her side broken up in it close by, and a line of foam where it laps her.
   */
  #drawSea(t) {
    const { w, h, out, tints, sunk, ship, mirror, wash, horizon: hz } = this;
    const { cx, f } = this.view;
    for (let y = hz + 1; y < h; y++) {
      const Z = (f * LIE.eye) / (y - hz);
      const near = clamp((y - hz) / (h - hz), 0, 1);
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (ship.px[i]) continue;
        const X = ((x - cx) * Z) / f;
        // Three runs of waves across one another, in metres; far off, only the longest tells.
        const a = Math.sin(X * 0.55 + Z * 1.1 + t * 0.9 + Math.sin(X * 0.23 + t * 0.2) * 1.4);
        const b = Math.sin(X * 1.9 - Z * 2.3 + t * 1.4 + Math.sin(Z * 0.7) * 1.2);
        const c = Math.sin(X * 0.9 + Z * 5.2 - t * 1.1 + Math.sin(X * 0.8) * 1.6);
        const fine = clamp(1.5 - Z / 26, 0, 1);
        const d = Math.sin(X * 4.3 + Z * 3.1 + t * 1.7 + a) * Math.sin(X * 1.3 - Z * 6.7 - t * 0.8 + b);
        const v = a * 0.7 + (b * 0.5 + c * 0.7) * fine + d * 0.8 * clamp(1.6 - Z / 9, 0, 1);
        const lap = wash[i];
        if (lap < 0.2 + 0.14 * Math.sin(X * 2.1 + Z * 1.7 + t * 1.3) + 0.1 * b) {
          out[i] = tints[PAL.foam + (lap < 0.12 ? 1 : 0)];
          continue;
        }
        // Her side, seen where a wave lies flat enough, thrown sideways by the ripples.
        const m = mirror[y * w + clamp(x + Math.round(v * (1 + 3 * near)), 0, w - 1)];
        if (m && v > -0.5 && v < 0.6) { out[i] = sunk[m]; continue; }
        const base = m ? 1.5 : 4.1 - 2 * Math.sqrt(near);
        out[i] = tints[shade('sea', base + v * (0.6 + 0.6 * near), x, y)];
      }
    }
  }
}
