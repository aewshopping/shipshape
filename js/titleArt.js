// The start screen's picture: two ships at anchor off an island on a calm
// sea, the sun going down behind them (or the moon up, if the battle to come
// is set for the night), side on, in the manner of the old adventure games.
//
// It's painted a pixel of art to a pixel of canvas, about 200 across the
// screen's shorter side, and the page scales it up whole. The sky and each
// ship are painted once a size into sheets of palette numbers; a frame, a
// dozen a second, only lays them together, with the sea below made from the
// same sheets turned upside down, broken up by the ripples and glinting where
// the light falls. So it costs the battery little, and nothing once a battle starts.

import { DAY } from './palette.js';
import { bigText, smallText } from './pixelFont.js';

/** Art pixels wanted across the screen's shorter side, and the picture's frames a second. */
const ACROSS = 195;
const FPS = 12;

/** Every colour of the scene, by evening and by moonlight. The sky's run from overhead to the horizon. */
const COLOURS = {
  sky: [
    ['#17123c', '#241850', '#3a1f68', '#57267a', '#7a2d80', '#a0367c', '#c5466f', '#e35f60', '#f58050', '#fda54d', '#ffc75e', '#ffe288'],
    ['#050820', '#070d2b', '#0a1438', '#0d1d48', '#112858', '#163569', '#1c447a', '#25568c', '#326b9d', '#4583ae', '#5f9dbf', '#83b8d0'],
  ],
  disc: [['#fffbe0', '#fff0a8', '#ffdc6c', '#ffc04a'], ['#f6fcff', '#dcedf2', '#bcd5e0', '#9bbccd']], // the sun, or the moon and her seas
  star: [['#c9a6d8', '#ffe9d6'], ['#7fa4cf', '#f2fbff']],
  cloud: [['#5a2a70', '#8a3a78', '#c9566c', '#ff9a5c', '#ffd88a'], ['#0d1a42', '#16295a', '#254279', '#4a76a5', '#a6cddd']], // dark to lit
  isle: [['#4d2258', '#6a2c62', '#8f3c66', '#c75f5e', '#33184a'], ['#0a1436', '#0f1d45', '#172b58', '#2f5580', '#060d28']], // slopes, their lit edge, palms
  far: [['#4a1f4c', '#6b2c56', '#96435c', '#d9795a', '#ffbe78'], ['#0a1232', '#101c44', '#1b2f5e', '#41698f', '#8fbccf']], // the ship beyond
  hull: [['#1a0c22', '#2c1329', '#47202f', '#6d3535', '#a35a3c', '#e89a55'], ['#04061a', '#080d28', '#101a3c', '#1c2e58', '#345580', '#7db0c8']],
  band: [['#8a4a34', '#c47a3e'], ['#22365e', '#3d628c']], // the paint along her gunports
  sail: [['#4b2348', '#74365a', '#a95262', '#dc8060', '#f9b56c', '#ffe09a'], ['#121d44', '#1d2f5d', '#30507f', '#527fa6', '#86b4c9', '#cfe8ee']],
  rope: [['#24102a', '#5c2f38'], ['#050a20', '#1c3055']],
  flag: [['#26389c', '#4d78e8', '#e8d8d8', '#c8323c'], ['#152566', '#2f55a8', '#a9c4da', '#7c2440']],
  lamp: [['#fff6c0', '#ffc83c', '#f0781e'], ['#fff6c0', '#ffc83c', '#f0781e']],
  men: [['#120818', '#c98a68', '#9fb4e6', '#ffd23a'], ['#03051a', '#8a86a0', '#6f94c8', '#ffd23a']], // dark, skin, shirt, gold
};
/** What the reflections sink into, near the horizon and close to; the glints, faint to bright. */
const DEEP = [['#6a3a78', '#141c56'], ['#1b3f73', '#040b2c']];
const GLINT = [['#e07a52', '#ffb454', '#ffe48a', '#fffdf0'], ['#39689a', '#6fa3c6', '#b8dcea', '#ffffff']];

/** Palette numbers by name, `PAL.hull + 2` (0 is nothing there), and the colours in that order, for each light. */
const PAL = {};
const TINTS = [[null], [null]];
for (const [name, looks] of Object.entries(COLOURS)) {
  PAL[name] = TINTS[0].length;
  looks.forEach((ramp, light) => TINTS[light].push(...ramp));
}

/** Two seas of water by depth of view, and how a ripple's face takes the light: turned away, flat, catching it. */
const DEPTHS = 6;
const FACES = 3;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const pack = ([r, g, b]) => (255 << 24 | Math.round(b) << 16 | Math.round(g) << 8 | Math.round(r)) >>> 0;
const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** The ordered dither: a threshold from 0 to 1 for each pixel, in a tile of 4 by 4. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const dither = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

/** A sine looked up in a table, `a` in 1024ths of a turn: the sea takes three for every pixel. */
const SINES = Float32Array.from({ length: 1024 }, (_, i) => Math.sin((i / 1024) * 2 * Math.PI));
const TURN = 1024 / (2 * Math.PI);
const sine = (a) => SINES[a & 1023];

/** A number from 0 to 1 that's always the same for the same place. */
function chance(a, b = 0) {
  let h = Math.imul(a + 0x3d, 0x9e3779b1) ^ Math.imul(b + 0x71, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** A sheet of palette numbers the size of the picture, with a pen for it. */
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

  box(x, y, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.dot(x + i, y + j, c);
  }

  /** A straight line; `every` leaves gaps, for ropes seen far off. */
  line(x0, y0, x1, y1, c, every = 1) {
    const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i += every) this.dot(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
  }
}

/** A value `y` for `x` along a run of `[x, y]` points, eased between them. */
function along(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    if (x > x1) continue;
    const [x0, y0] = points[i - 1];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return points[points.length - 1][1];
}

/**
 * The great ship, bow to the right, `x` her sternpost and `y` her waterline:
 * a frigate at anchor with her courses furled and her topsails loosed to dry.
 * About 150 pixels from taffrail to jib boom and 112 to her main truck.
 */
function paintShip(s, x, y) {
  const at = (px, py, c) => s.dot(x + px, y - py, c);
  const line = (x0, y0, x1, y1, c, every) => s.line(x + x0, y - y0, x + x1, y - y1, c, every);
  const { hull: H, band, sail: S, rope: R, lamp: L, men: M } = PAL;
  const masts = [
    { x: 24, foot: 24, top: 84, yards: [[42, 12, 'furl'], [62, 9, 'loose']] },
    { x: 57, foot: 18, top: 112, yards: [[46, 18, 'furl'], [74, 14, 'loose'], [95, 9, 'furl']] },
    { x: 90, foot: 20, top: 102, yards: [[43, 16, 'furl'], [68, 13, 'loose'], [87, 8, 'furl']] },
  ];

  // Stays, forward from each masthead, under everything; the fore ones to the bowsprit.
  for (const [a, b, c, d] of [[24, 72, 56, 44], [24, 46, 55, 22], [57, 104, 89, 80], [57, 78, 89, 44], [57, 48, 86, 24],
    [90, 98, 146, 37], [90, 78, 132, 33], [90, 46, 118, 28]]) line(a, b, c, d, R + 1);
  // The jib furled along its stay's foot.
  for (let i = 0; i < 16; i++) at(121 + i, 32 + i * 0.3, i % 4 ? S + 2 : R);

  // Shrouds: a fan from each top to her side, rattled down, and the lighter ones above.
  for (const m of masts) {
    const top = m.yards[0][0] + 3;
    for (const [off, c] of [[-10, R], [-7, R + 1], [-4, R], [-1, R + 1], [3, R]]) line(m.x, top, m.x + off, m.foot - 3, c);
    for (let h = m.foot; h < top - 3; h += 3) {
      const f = (top - h) / (top - m.foot);
      for (let i = Math.ceil(-9 * f); i <= 3 * f; i++) if ((i + h) % 2 === 0) at(m.x + i, h, R);
    }
    const next = m.yards[1][0] + 6;
    line(m.x, next, m.x - 5, top, R);
    line(m.x, next, m.x + 4, top, R + 1);
    line(m.x, m.top - 6, m.x - 15, m.foot, R + 1, 2); // her backstay
  }

  // Masts, from the deck up: lower mast, top, topmast, topgallant, truck.
  for (const m of masts) {
    const top = m.yards[0][0] + 3;
    const next = m.yards[1][0] + 6;
    for (let h = m.foot - 4; h < m.top; h++) {
      const w = h < top ? 3 : h < next ? 2 : 1;
      for (let i = 0; i < w; i++) at(m.x + i - (w > 2 ? 1 : 0), h, i === w - 1 ? H + 4 : H + 2);
    }
    for (let i = -4; i <= 5; i++) {
      at(m.x + i, top, H + 1);
      at(m.x + i, top + 1, i > 2 ? H + 5 : H + 3);
    }
    for (let i = -1; i <= 2; i++) at(m.x + i, next, H + 1);
    at(m.x, m.top, L + 1);
  }

  // The yards and what hangs from them, the light coming through the canvas from behind.
  for (const m of masts) {
    m.yards.forEach(([h, half, state], tier) => {
      if (state === 'loose') {
        // A topsail loosed: hanging in its gear, hauled up a little in three bights.
        const deep = 15 - tier;
        for (let i = -half; i <= half; i++) {
          const u = (i + half) / (2 * half);
          const bight = Math.abs(Math.sin(u * Math.PI * 3));
          const foot = deep - 5 + 5 * bight - 2 * Math.abs(u - 0.5);
          for (let j = 1; j <= foot; j++) {
            // Folds run down from the bunts; the nearer her lit edge, the more light comes through.
            const fold = Math.sin(u * Math.PI * 6 + j * 0.12);
            let v = 2.7 + 1.3 * fold - (j / deep) * 0.7 + (u - 0.5) * 1.6;
            if (j > foot - 1.2) v -= 1.6;
            at(m.x + i, h - j, S + clamp(Math.floor(v + dither(x + m.x + i, y + j)), 0, 5));
          }
        }
        for (const u of [0.33, 0.67]) line(m.x - half + 2 * half * u, h, m.x - half + 2 * half * u, h - deep + 6, S);
      } else {
        // Furled: a roll along the yard, fat in the bunt, tied down with gaskets.
        for (let i = -half + 1; i < half; i++) {
          const fat = 1.4 + 1.8 * (1 - (i / half) ** 2) + (chance(i, h) > 0.7 ? 0.6 : 0);
          for (let j = 0; j < fat; j++) at(m.x + i, h + 1 + j, i % 4 === 0 ? S : j >= fat - 1 ? S + 4 : S + 2);
        }
      }
      for (let i = -half - 2; i <= half + 2; i++) at(m.x + i, h, i > half - 3 ? H + 4 : H + 1);
      line(m.x, h + 9, m.x - half - 1, h + 1, R + 1); // the lifts that hold it level
      line(m.x, h + 9, m.x + half + 1, h + 1, R + 1);
    });
  }
  // The spanker, brailed up to the mizzen under its gaff.
  line(25, 46, 5, 55, H + 1);
  line(25, 28, -4, 31, H + 2);
  for (let i = 0; i < 18; i++) {
    const fat = 2 + 3 * Math.sin((i / 18) * Math.PI);
    for (let j = 0; j < fat; j++) at(22 - j - i * 0.1, 30 + i, j >= fat - 1 ? S + 4 : i % 5 === 0 ? S : S + 2);
  }

  // Her hull: the sheer of her rail, the stem's curve, and her stern raked over the water.
  const rail = [[-5, 32], [30, 28.6], [31, 24], [40, 20.6], [76, 19.6], [77, 23.4], [104, 25], [113, 27]];
  const stem = [[0, 107], [6, 109], [14, 110], [20, 112], [27, 116]];
  const stern = [[0, 5], [5, 3], [12, 1], [20, -2], [32, -5]];
  for (let h = 0; h <= 33; h++) {
    for (let i = Math.ceil(along(stern, h)); i <= along(stem, h); i++) {
      const top = along(rail, i);
      if (h > top) continue;
      const sheer = h - (top - along([[0, 20.6], [60, 19.6], [113, 22]], i)) * 0.25; // her planks follow her sheer
      let c = H + 1;
      const k = Math.round(sheer);
      if (h < 3) c = H; // the wet of her wale
      else if (k === 6 || k === 7) c = H + 2;
      else if (k === 8) c = H;
      else if (k >= 10 && k <= 14) c = k === 14 ? band + 1 : band;
      else if (k === 16 || k === 20 || k === 24) c = H + 3;
      else if (k > 16) c = H + 2;
      if (h > top - 1) c = i > 76 || i < 31 ? H + 5 : H + 4; // the last light along her rail
      else if (i >= along(stem, h) - 1) c = H + 4;
      at(i, h, c);
    }
  }
  // Gunports, their lids triced up, a muzzle in each.
  for (let i = 17; i <= 99; i += 9) {
    s.box(x + i, y - 13, 4, 4, H);
    s.box(x + i, y - 15, 4, 1, H + 4);
    at(i + 1, 10.5, H + 3);
    at(i + 2, 10.5, H + 3);
  }
  // Her channels, where the shrouds come down, and the ladder up her side.
  for (const m of masts) s.box(x + m.x - 11, y - m.foot + 3, 16, 1, H + 4);
  for (let h = 3; h < 19; h += 2) s.box(x + 49, y - h, 3, 1, H + 4);
  // The cabin's quarter gallery, lamps lit within.
  s.box(x - 1, y - 27, 13, 9, H + 3);
  s.box(x - 1, y - 28, 13, 1, H + 5);
  s.box(x, y - 18, 11, 1, H + 5);
  for (const i of [0, 4, 8]) {
    s.box(x + i, y - 25, 3, 5, L + 1);
    s.box(x + i, y - 25, 3, 1, L);
    s.box(x + i + 1, y - 25, 1, 5, L + 2);
  }
  // Knee of the head and the gilded figure under the bowsprit.
  for (let i = 0; i < 9; i++) for (let j = 0; j < 7 - i * 0.6; j++) at(112 + i, 21 + i * 0.7 - j, j < 1 ? H + 5 : H + 2);
  for (const [i, h, c] of [[120, 27, 1], [121, 28, 0], [122, 28, 1], [121, 26, 1], [122, 26, 1], [121, 25, 2], [120, 25, 2], [122, 24, 2], [121, 23, 2]]) at(i, h, L + c);
  // Bowsprit and jib boom, steeved up over the water.
  for (let i = 0; i <= 26; i++) for (let j = 0; j < 3; j++) at(107 + i, 25 + i * 0.36 - j, j ? H + 2 : H + 5);
  for (let i = 0; i <= 18; i++) at(130 + i, 32 + i * 0.32, H + 3);
  line(126, 30, 127, 20, H + 2); // the dolphin striker
  line(127, 20, 147, 37, R + 1);
  line(127, 20, 112, 14, R + 1);
  // Stern lantern on its bracket.
  s.box(x - 9, y - 40, 4, 1, H + 1);
  s.box(x - 9, y - 39, 4, 4, L + 1);
  s.box(x - 8, y - 38, 2, 2, L);
  s.box(x - 9, y - 35, 4, 1, H + 1);
  line(-7, 34, -3, 31, H + 1);
  // The hands about her deck, taking the evening air; the admiral by the taffrail.
  for (const [i, h, c] of [[13, 30, 3], [36, 21, 2], [45, 20, 2], [48, 20, 0], [66, 19, 2], [72, 19, 0], [83, 23, 2], [99, 24, 2]]) {
    s.box(x + i, y - h - 3, 2, 3, c === 3 ? PAL.flag : M + c);
    s.box(x + i, y - h - 5, 2, 2, M + 1);
    s.box(x + i - (c === 3 ? 1 : 0), y - h - 6, c === 3 ? 4 : 2, 1, M);
    if (c === 3) for (const e of [0, 1]) at(i + e, h + 3, M + 3);
  }
  // Her cable, growing out ahead to the anchor.
  for (let i = 0; i <= 18; i++) at(109 + i, 13 - i * 0.55 - Math.sin((i / 18) * Math.PI) * 2, R + (i % 2));
}

/** The other ship, a brig lying further out with everything furled, bow to the left, her stern at `x` and waterline at `y`. */
function paintFar(s, x, y) {
  const at = (px, py, c) => s.dot(x - px, y - py, c);
  const line = (x0, y0, x1, y1, c, every) => s.line(x - x0, y - y0, x - x1, y - y1, c, every);
  const { far: F, lamp: L } = PAL;
  for (const [m, top] of [[14, 40], [31, 44]]) {
    line(m, top - 3, m + 16, m === 31 ? 14 : 18, F + 1);
    line(m, top * 0.5, m - 5, 8, F + 1);
    line(m, top * 0.5, m + 3, 8, F + 1);
    line(m, top - 6, m - 8, 9, F + 1, 2);
    for (let h = 6; h < top; h++) at(m, h, h < top * 0.55 ? F : F + 1);
    if (top) for (let h = 6; h < top * 0.5; h++) at(m + 1, h, F + 2);
    for (const [f, half] of [[0.44, 8], [0.66, 6], [0.86, 4]]) {
      for (let i = -half; i <= half; i++) {
        at(m + i, top * f, F);
        if (Math.abs(i) < half - 1) at(m + i, top * f + 1, Math.abs(i) < half / 2 ? F + 3 : F + 2);
        if (Math.abs(i) < half / 2) at(m + i, top * f + 2, F + 4);
      }
    }
  }
  for (let h = 0; h <= 11; h++) {
    for (let i = Math.round(2 - h * 0.25); i <= 41 + h * 0.4; i++) {
      const top = along([[-1, 10.6], [10, 8.6], [11, 7.4], [34, 7], [35, 8.4], [46, 9.6]], i);
      if (h > top) continue;
      at(i, h, h > top - 1 ? F + 4 : h === 4 ? (i % 5 === 2 ? F : F + 2) : h === 5 ? F + 2 : h < 2 ? F : F + 1);
    }
  }
  line(44, 10, 58, 15, F + 1);
  line(31, 40, 57, 15, F + 1, 2);
  for (const i of [1, 3]) at(i, 7, L + 1);
  at(-2, 12, L);
  at(-2, 11, L + 1);
}

/** A palm on the shore, leaning by `lean`, its fronds drooping all round. */
function paintPalm(s, x, y, tall, lean, c) {
  let tx = x;
  for (let i = 0; i <= tall; i++) {
    tx = x + lean * (i / tall) ** 2;
    s.dot(tx, y - i, c);
  }
  const long = Math.max(3, tall * 0.42);
  for (const [dx, up] of [[-1, 0.1], [-0.75, 0.55], [-0.2, 0.8], [0.35, 0.8], [0.8, 0.5], [1, 0.05]]) {
    for (let i = 0; i <= long; i++) {
      const f = i / long;
      const py = y - tall - up * long * f + 0.95 * long * f * f * 0.9;
      s.dot(tx + dx * long * f, py, c);
      if (i > 1 && i < long) s.dot(tx + dx * long * f, py + 1, c);
    }
  }
}

/** The start screen's picture, on its own canvas behind the start screen, the muster and the shipyard. */
export class TitleScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.light = 0;
    this.time = 0;
    this.wait = 0;
    this.logo = true; // the name across the sky; not behind the other screens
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
    document.documentElement.style.setProperty('--art', `${scale}px`); // the buttons' pixels match
    if (w === this.w && h === this.h) return;
    this.w = this.canvas.width = w;
    this.h = this.canvas.height = h;
    this.stale = true;
    this.wait = 0;
  }

  /** By the evening sun (`'day'`) or the moon (`'night'`). */
  setLight(weather) {
    const light = weather === 'night' ? 1 : 0;
    if (light === this.light) return;
    this.light = light;
    this.stale = true;
    this.wait = 0;
  }

  /** Show or take down the name across the sky. */
  setLogo(on) {
    this.logo = on;
    this.wait = 0;
  }

  /** Paint the sheets and work out the sea's colours, for this size and light. */
  #paint() {
    this.stale = false;
    const { w, h, light } = this;
    const tall = h > w;
    this.horizon = Math.round(h * (tall ? 0.575 : 0.6));
    const hz = this.horizon;
    // The great ship to the left of a wide picture, the name and the buttons in the clear beside her masts; filling a narrow one.
    this.ship = { x: Math.round(tall ? Math.max(10, (w - 164) / 2) : Math.max(32, w * 0.5 - 134)), y: hz + Math.round(tall ? 22 : 18) };
    this.middle = Math.round(tall ? w / 2 : clamp(this.ship.x + 198, w / 2, w - 86));
    document.documentElement.style.setProperty('--title-x', `${((this.middle - w / 2) * parseFloat(this.canvas.style.width)) / w}px`);
    this.sun = light
      ? { x: this.ship.x + 74, y: hz - Math.round(tall ? 74 : 62), r: 22 }
      : { x: this.ship.x + 73, y: hz - 11, r: 30 };
    this.far = { x: Math.round(tall ? w + 8 : Math.min(w - 26, w * 0.88)), y: hz + 4 };

    const sky = new Sheet(w, h);
    this.#paintSky(sky);
    this.#paintIsle(sky);
    const far = new Sheet(w, h);
    paintFar(far, this.far.x, this.far.y);
    const near = new Sheet(w, h);
    paintShip(near, this.ship.x, this.ship.y);
    this.layers = [{ px: near.px, y: this.ship.y, bob: 0 }, { px: far.px, y: this.far.y }, { px: sky.px, y: hz }];

    // The colours, and each as the sea gives it back: sunk toward the deep the nearer it lies, a ripple's face lighter or darker.
    this.tints = Uint32Array.from(TINTS[light], (c) => (c ? pack(rgb(c)) : 0));
    const [off, close] = DEEP[light].map(rgb);
    this.sea = Array.from({ length: DEPTHS * FACES }, (_, k) => {
      const d = Math.floor(k / FACES) / (DEPTHS - 1);
      const face = (k % FACES) - 1;
      const deep = mix(off, close, d);
      return Uint32Array.from(TINTS[light], (c) => {
        if (!c) return 0;
        const v = mix(rgb(c), deep, 0.3 + 0.3 * d + (face < 0 ? 0.24 : face > 0 ? -0.1 : 0));
        return pack(face > 0 ? mix(v, [255, 235, 215], 0.07) : v);
      });
    });
    this.glints = GLINT[light].map((c) => pack(rgb(c)));
    this.image = this.ctx.createImageData(w, h);
    this.out = new Uint32Array(this.image.data.buffer);
    this.live = new Uint8Array(w * h);
    this.#paintLogo();
  }

  /** The sky in dithered bands, brighter about the sun, with stars overhead, the disc itself, and streaks of cloud lit from it. */
  #paintSky(s) {
    const { w, h, sun, light, horizon: hz } = this;
    const { sky, disc, star, cloud } = PAL;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const f = Math.min(1, y / hz);
        const near = Math.hypot((x - sun.x) * (light ? 1 : 0.62), y - sun.y);
        const v = light ? 7.2 * f ** 1.5 + 4.2 * Math.exp(-((near / 40) ** 2)) : 9.4 * f ** 1.35 + 3.2 * Math.exp(-((near / 62) ** 2));
        s.px[y * w + x] = sky + clamp(Math.floor(v + dither(x, y) * 0.9), 0, 11);
      }
    }
    this.stars = [];
    for (let i = 0; i < (w * hz) / (light ? 230 : 520); i++) {
      const x = Math.floor(chance(i, 1) * w);
      const y = Math.floor(chance(i, 2) ** 1.5 * hz * (light ? 0.8 : 0.42));
      if (Math.hypot(x - sun.x, y - sun.y) < sun.r + 8) continue;
      s.dot(x, y, star + (chance(i, 3) > 0.7 ? 1 : 0));
      if (chance(i, 4) > 0.75) this.stars.push([x, y, i]);
    }
    for (let y = -sun.r; y <= sun.r; y++) {
      for (let x = -sun.r; x <= sun.r; x++) {
        if (x * x + y * y > (sun.r + 0.3) ** 2 || sun.y + y > hz) continue;
        let v = light ? 0.35 + (Math.hypot(x, y) / sun.r) ** 3 : 1.6 + (y / sun.r) * 2.2;
        if (light) for (const [a, b, r] of [[-7, -5, 7], [4, -9, 5], [7, 3, 6], [-4, 8, 5], [-12, 4, 4], [1, -1, 3]]) if (Math.hypot(x - a, (y - b) * 1.15) < r) v += 1.1;
        s.dot(sun.x + x, sun.y + y, disc + clamp(Math.floor(v + dither(x + 64, y + 64)), 0, 3));
      }
    }
    // Clouds: long banks, their tops in shadow and their feet alight at evening, the other way about under the moon.
    const tall = h > w;
    const banks = tall
      ? [[0.16, 0.42, 70, 11], [0.95, 0.5, 80, 12], [0.02, 0.66, 60, 8], [0.72, 0.7, 60, 5], [0.98, 0.8, 70, 7], [0.4, 0.86, 50, 3], [0.6, 0.12, 60, 5]]
      : [[0.06, 0.36, 100, 13], [0.86, 0.3, 120, 14], [0.02, 0.62, 80, 9], [0.7, 0.55, 80, 6], [0.95, 0.68, 90, 8], [0.62, 0.8, 70, 4], [0.45, 0.14, 90, 5]];
    banks.forEach(([fx, fy, long, deep], n) => {
      const cx = fx * w;
      const foot = Math.round(fy * hz);
      // Heaped in round puffs, the biggest toward the middle, on a flat foot that trails away in wisps.
      const puffs = [];
      for (let k = 0; k < long / 7; k++) {
        const at = (chance(k, n + 40) - 0.5) * long * 0.86;
        puffs.push([at, deep * (0.3 + 0.75 * chance(k, n + 60)) * (1 - ((2 * at) / long) ** 2)]);
      }
      for (let i = -long / 2; i < long / 2; i++) {
        const u = (2 * i) / long;
        const up = puffs.reduce((m, [at, r]) => (Math.abs(i - at) < r * 1.5 ? Math.max(m, Math.sqrt(r * r - ((i - at) / 1.5) ** 2)) : m), 1.2 * (1 - u * u));
        const down = deep * 0.22 * (1 - Math.abs(u)) * (1 + Math.sin(i * 0.16 + n * 3));
        const x = Math.round(cx + i);
        const lit = clamp(1.4 - Math.abs(x - sun.x) / 130, 0, 1.2);
        for (let j = -Math.round(up); j <= down; j++) {
          if (up < 0.6 && j < 0) continue;
          const g = (j + up) / (up + down + 0.01);
          const v = (light ? 1 - g : g) * 3 + lit * 1.3 - 0.4;
          s.dot(x, foot + j, cloud + clamp(Math.floor(v + dither(x, foot + j)), 0, 4));
        }
      }
    });
  }

  /** The island off to the right, jungle on its hills, palms along its spit and a few lamps lit in the village; low land far off to the left. */
  #paintIsle(s) {
    const { w, h, sun, horizon: hz } = this;
    const { isle, lamp } = PAL;
    const tall = h > w;
    const shape = (x, hills, seed) => hills.reduce((t, [at, wide, up]) => Math.max(t, up * Math.exp(-(((x - at) / wide) ** 2))), 0)
      + (Math.sin(x * 0.7 + seed) + Math.sin(x * 1.9 + seed)) * 0.6;
    const land = (from, to, hills, seed, tone) => {
      for (let x = from; x < to; x++) {
        const up = shape(x, hills, seed);
        if (up < 1) continue;
        const slope = (shape(x + 1, hills, seed) - shape(x - 1, hills, seed)) * (x > sun.x ? 1 : -1);
        for (let j = 0; j <= up; j++) {
          const edge = up - j < 1.4 && slope > -0.4;
          const v = tone + (slope > 0 ? 0.5 : 0) + (up - j < up * 0.3 ? 0.3 : 0);
          s.dot(x, hz - j, edge ? isle + 3 : isle + clamp(Math.floor(v + dither(x, j) * 0.7), 0, 2));
        }
      }
      // The jungle: round crowns, lit on their shoulders, the lower over the higher.
      for (let k = 0, n = (to - from) * 1.6; k < n; k++) {
        const x = Math.round(from + chance(k, seed + 70) * (to - from));
        const up = shape(x, hills, seed);
        const j = Math.round((1 - k / n) * up * 0.92);
        if (j < 2 || up < 4) continue;
        const r = up > 14 ? 2 : 1;
        for (let i = -r; i <= r; i++) for (let q = 0; q <= r; q++) if (Math.abs(i) + q <= r + 0.5) s.dot(x + i, hz - j + r - q, isle + (q >= r - (Math.abs(i) >> 1) ? 2 : q ? 1 : 0));
      }
    };
    land(0, w, tall ? [[2, 16, 9]] : [[8, 34, 11], [46, 20, 5]], 4, 1.2);
    const x0 = w - (tall ? 44 : 78);
    land(Math.round(x0 - 30), w, tall ? [[w - 2, 18, 30], [w - 24, 12, 9]] : [[w - 14, 30, 40], [w - 52, 22, 18], [w - 84, 14, 5]], 1, 0.2);
    for (const [i, up, lean] of tall ? [[26, 12, -4], [33, 9, 3]] : [[-8, 16, -6], [-1, 11, 4], [8, 14, -4], [20, 10, 3]]) paintPalm(s, x0 + i, hz - 1, up, lean, isle + 4);
    this.lamps = [];
    for (const [i, j] of tall ? [[18, 3], [24, 5], [31, 3], [37, 8]] : [[24, 3], [31, 5], [38, 3], [47, 6], [58, 4], [64, 10]]) {
      s.box(x0 + i - 1, hz - j - 1, 3, 1, isle + 4);
      s.dot(x0 + i, hz - j, lamp + 1);
      this.lamps.push([x0 + i, hz - j]);
    }
  }

  /** The name in gilded letters on a slight arch, edged and shadowed, and the motto beneath, on a sheet of colours of their own. */
  #paintLogo() {
    const { w, h } = this;
    const text = bigText('SHIPSHAPE');
    const motto = smallText('BROADSIDES ON THE OPEN SEA');
    const tall = h > w;
    const px = this.lettering = new Uint32Array(w * h);
    const x0 = Math.round(this.middle - text.w / 2);
    const y0 = Math.max(tall ? 14 : 9, Math.round(h * (tall ? 0.07 : 0.05)));
    const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = pack(rgb(c)); };
    const arch = (n) => Math.round(((n - 4) / 4) ** 2 * 5);
    const on = new Set(text.dots.map(([x, y, n]) => (y + arch(n)) * 1000 + x));
    const has = (x, y) => on.has(y * 1000 + x);
    const all = text.dots.map(([x, y, n]) => [x, y + arch(n), y]);
    for (const [x, y] of all) for (let j = 1; j <= 3; j++) for (let i = -1; i <= 1; i++) put(x0 + x + i, y0 + y + j + 1, '#1d0b24');
    for (const [x, y] of all) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) put(x0 + x + i, y0 + y + j, '#3d1424');
    const gild = ['#fff8cf', '#ffeb8c', '#ffd84a', '#ffbf2e', '#f79a22', '#e0701f', '#b84a24'];
    for (const [x, y, row] of all) {
      let v = (row / 23) * 5.2 + dither(x, y) * 0.9;
      if (!has(x, y - 1) || !has(x - 1, y)) v = Math.max(0, v - 2.2);
      else if (!has(x, y + 1) || !has(x + 1, y)) v += 1.5;
      put(x0 + x, y0 + y, gild[clamp(Math.floor(v), 0, 6)]);
    }
    const mx = Math.round(this.middle - motto.w / 2);
    const my = y0 + 38;
    for (const [x, y] of motto.dots) for (let j = -1; j <= 2; j++) for (let i = -1; i <= 1; i++) put(mx + x + i, my + y + j, '#2a1030');
    for (const [x, y] of motto.dots) put(mx + x, my + y, y < 3 ? '#fff3c4' : '#ffcf7a');
  }

  /** Time goes by: a new frame when it's due. */
  frame(dt) {
    this.time += dt;
    this.wait -= dt;
    if (!this.w || this.wait > 0 || (this.still && !this.stale && this.drawn === this.#key())) return;
    this.wait = 1 / FPS;
    if (this.stale) this.#paint();
    this.drawn = this.#key();
    this.#draw(Math.floor(this.time * FPS) / FPS);
  }

  /** What the picture shows but for its motion, so a still one is painted only when that changes. */
  #key() {
    return `${this.w}x${this.h}:${this.light}:${this.logo}`;
  }

  /** Lay the sheets together at time `t`: the sky and ships, what moves on them, then the sea. */
  #draw(t) {
    const { w, h, out, tints, layers, horizon: hz, ship } = this;
    const [near, far, sky] = layers;
    near.bob = Math.sin(t * 0.8) > 0.35 ? 1 : 0; // she lifts to the swell, barely
    const live = this.live;
    live.fill(0);
    this.#moving(t, near.bob);
    for (let y = 0; y < ship.y; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const j = i + near.bob * w;
        const c = live[i] || near.px[j] || far.px[i] || (y <= hz ? sky.px[i] : 0);
        if (c) out[i] = tints[c];
        else if (y > hz) out[i] = 0;
      }
    }
    this.#drawSea(t);
    if (this.logo) for (let i = 0; i < this.lettering.length; i++) if (this.lettering[i]) out[i] = this.lettering[i];
    this.ctx.putImageData(this.image, 0, 0);
  }

  /** Mark on the `live` sheet what stirs above the water: stars, lamps, her ensign and pennant, and a pair of gulls. */
  #moving(t, bob) {
    const { w, h, ship, sun, light } = this;
    const { flag, star, lamp, hull } = PAL;
    const live = this.live;
    const put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && x < w && y >= 0 && y < h) live[y * w + x] = c; };
    for (const [x, y, i] of this.stars) {
      const k = Math.sin(t * (1 + chance(i, 5) * 2) + i);
      if (k > 0.75) put(x, y, star + 1);
      if (k > 0.96) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(x + a, y + b, star);
    }
    for (const [n, [x, y]] of this.lamps.entries()) put(x, y, lamp + (Math.sin(t * 5 + n * 2.3) + Math.sin(t * 8.3 + n) > 1.1 ? 2 : Math.sin(t * 2 + n) > 0 ? 0 : 1));
    const X = ship.x;
    const Y = ship.y - bob;
    // The ensign on its staff, hanging half out in the last of the breeze.
    for (let i = 0; i <= 20; i++) put(X - 5 - i * 0.35, Y - 32 - i, hull + 2);
    for (let i = 0; i < 17; i++) {
      const wave = Math.sin(i * 0.55 - t * 3.2) * (0.4 + i * 0.07);
      for (let j = 0; j < 11; j++) {
        const canton = i < 7 && j < 6;
        const c = canton ? (i === 3 || j === 2 || j === 3 ? flag + 3 : flag + 2) : Math.cos(i * 0.55 - t * 3.2) > 0.2 ? flag + 1 : flag;
        put(X - 13 - i + (j * 0.35 | 0), Y - 52 + j + i * 0.28 + wave, c);
      }
    }
    // The admiral's long pennant from her main truck, gold at the edges.
    for (let i = 0; i < 30; i++) {
      const y = Y - 111 + i * 0.16 + Math.sin(i * 0.33 - t * 3.6) * (0.5 + i * 0.05);
      const wide = i > 24 ? 1 : i > 12 ? 2 : 3;
      for (let j = 0; j < wide; j++) put(X + 56 - i, y + j, i < 5 ? flag + 2 : j === 0 && i % 3 ? lamp + 1 : Math.cos(i * 0.33 - t * 3.6) > 0 ? flag + 1 : flag);
    }
    // Gulls, gone to roost by night.
    if (!light) {
      for (const [n, a, r, up] of [[0, 0.16, 46, 60], [1, 0.12, 60, 74]]) {
        const p = t * a + n * 2.4;
        const x = sun.x + 40 + Math.cos(p) * r;
        const y = this.horizon - up + Math.sin(p * 1.7) * 9;
        const flap = Math.sin(t * 7 + n) > 0 && Math.sin(t * 0.9 + n) > -0.2 ? 1 : 0;
        put(x, y, hull);
        for (const e of [-1, 1]) {
          put(x + e, y - 1 + flap, hull);
          put(x + 2 * e, y - 1 + (flap ? 1 : -1), hull);
          put(x + 3 * e, y + (flap ? 2 : -1), hull);
        }
      }
    }
  }

  /**
   * The sea at time `t`, a pixel at a time: what stands above it, upside
   * down about its own waterline, thrown to and fro by the ripples (long and
   * thin by the horizon, broader close to), then the light's path across it.
   */
  #drawSea(t) {
    const { w, h, out, sea, layers, horizon: hz, sun, glints, ship, live, light } = this;
    const [near, far, sky] = layers;
    const depth = h - hz;
    const lift = hz / depth; // the whole sky fits in the sea below it
    for (let y = hz + 1; y < h; y++) {
      const d = y - hz;
      const f = d / depth;
      const row = Math.floor(d < 24 ? d : 24 + (d - 24) / 2); // ripples a pixel deep far off, two close to
      const p1 = chance(row, 11) * 6.3;
      const p2 = chance(row, 12) * 6.3;
      const kx = (0.34 - 0.22 * f) * (0.75 + 0.5 * chance(row, 13));
      const wide = 0.6 + 4.2 * f;
      const speed = 1.1 + chance(row, 14) * 0.9;
      const a1 = kx * TURN;
      const b1 = (p1 + t * speed) * TURN;
      const a2 = kx * 0.43 * TURN;
      const b2 = -(p2 + t * speed * 0.6) * TURN;
      const path = 9 + d * 0.42; // half the width of the light's path here
      const dash = 3 + Math.floor(f * 5 + chance(row, 17) * 2);
      const slip = Math.floor(chance(row, 15) * 40 + t * (chance(row, 16) - 0.5) * 3);
      let last = null;
      let bright = 0;
      let twinkle = 0;
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (y < ship.y && out[i] && (near.px[i + near.bob * w] || far.px[i] || live[i])) continue; // a hull stands here, not the sea
        const r1 = sine(x * a1 + b1);
        const r2 = sine(x * a2 + b2);
        const wave = r1 + r2;
        const sx = clamp(x + Math.round(wave * wide * 0.5), 0, w - 1);
        const sy = Math.round(r2 * (0.4 + 2.6 * f));
        let c = 0;
        let shaded = false;
        if (y >= ship.y - 1) {
          const m = 2 * ship.y - y - 1 + sy;
          if (m >= 0 && m < ship.y) c = near.px[m * w + sx];
          if (!c && m >= 0) { const q = live[m * w + sx]; if (q && m < hz - 20) c = q; }
          shaded = c > 0;
        }
        if (!c && y >= far.y) {
          const m = 2 * far.y - y - 1 + (sy >> 1);
          if (m >= 0 && m < far.y) c = far.px[m * w + sx];
        }
        if (!c) c = sky.px[clamp(Math.round(hz - d * lift * 0.9 - 1 + sy), 0, hz) * w + sx];
        const face = wave > 1.15 ? 2 : wave < -1.05 ? 0 : 1;
        const deep = clamp(Math.floor(f * (DEPTHS - 1) + dither(x, y) * 0.95), 0, DEPTHS - 1);
        out[i] = sea[deep * FACES + face][c];

        // The light's path: dashes that wink on and off, thick down the middle, thin under her hull's reflection.
        const cell = Math.floor((x + slip) / dash);
        if (cell !== last) {
          last = cell;
          const off = (cell * dash + dash / 2 - slip - sun.x) / path;
          bright = Math.exp(-off * off * 1.4) * (light ? 0.76 : 0.84) * (1 - 0.35 * f);
          twinkle = 0.5 + 0.5 * Math.sin(t * (2 + 3 * chance(cell, row + 90)) + chance(cell, row) * 6.3);
        }
        const v = (shaded ? bright * 0.42 : bright + 0.05) - twinkle * 0.8 - 0.12;
        if (v > 0) {
          // Each dash tapers: shorter on the ripple's lower edge, its ends a shade duller.
          const end = (x + slip) - cell * dash;
          const tip = Math.min(end, dash - 1 - end);
          const under = d >= 24 && (d - 24) % 2 === 1;
          if (under && tip < 1) continue;
          out[i] = glints[clamp(Math.floor(v * 6 + 0.4) - (tip < 1 || under ? 1 : 0), 0, 3)];
        }
      }
    }
    this.#sparkle(t);
  }

  /** Stars of light flashing off the water: a point, a cross, a long cross, and out. */
  #sparkle(t) {
    const { w, h, out, horizon: hz, sun, glints } = this;
    const depth = h - hz;
    const put = (x, y, c) => { if (x >= 0 && x < w && y > hz && y < h) out[y * w + x] = c; };
    const many = Math.round((w * depth) / 900);
    for (let i = 0; i < many; i++) {
      const life = 1.1 + chance(i, 21) * 1.6;
      const turn = Math.floor(t / life + chance(i, 22));
      const at = (t / life + chance(i, 22) - turn) * life;
      const k = Math.floor(at * FPS);
      if (k > 6) continue;
      const f = chance(i * 7 + turn, 23) ** 1.3;
      const y = Math.round(hz + 3 + f * (depth - 6));
      const spread = i % 3 ? 14 + f * depth * 0.6 : w;
      const x = Math.round(sun.x + (chance(i * 5 + turn, 24) - 0.5) * 2 * spread);
      const arm = [0, 1, 2, 3, 2, 1, 0][k] * (f > 0.3 ? 1 : 0.6);
      put(x, y, glints[3]);
      for (let j = 1; j <= arm; j++) {
        const c = j === Math.floor(arm) ? glints[1] : glints[2];
        put(x + j, y, c);
        put(x - j, y, c);
        if (j < arm || arm < 2) { put(x, y + j, c); put(x, y - j, c); }
      }
    }
  }
}

/** A start screen button's face: its words in gold on a ship's plank, nailed at the ends, `wide` pixels of art (or as wide as its words need). */
export function paintPlank(canvas, words, wide = 0) {
  const text = smallText(words);
  const w = canvas.width = Math.max(wide, text.w + 20);
  const h = canvas.height = 24;
  const ctx = canvas.getContext('2d');
  const box = (x, y, a, b, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, a, b); };
  const { wood, gold } = DAY;
  box(1, 0, w - 2, h, '#1d0b24');
  box(0, 1, w, h - 2, '#1d0b24');
  box(1, 1, w - 2, h - 4, wood[2]);
  box(1, 1, w - 2, 1, wood[5]);
  box(1, 2, w - 2, 1, wood[3]);
  box(1, h - 5, w - 2, 2, wood[1]);
  box(1, h - 3, w - 2, 2, wood[0]);
  // The grain: short strokes, lighter and darker, always the same for the same words.
  for (let i = 0; i < w / 5; i++) box(2 + Math.floor(chance(i, w) * (w - 14)), 4 + Math.floor(chance(i, 31) * (h - 11)), 3 + Math.floor(chance(i, 32) * 8), 1, chance(i, 33) > 0.5 ? wood[1] : wood[3]);
  for (const x of [3, w - 5]) for (const y of [4, h - 8]) { box(x, y, 2, 2, gold[0]); box(x, y, 1, 1, gold[3]); }
  const x0 = Math.round((w - text.w) / 2);
  const y0 = 7;
  for (const [x, y] of text.dots) box(x0 + x - 1, y0 + y - 1, 3, 4, '#3a160f');
  for (const [x, y] of text.dots) box(x0 + x, y0 + y, 1, 1, y < 2 ? gold[3] : y < 5 ? gold[2] : gold[1]);
}
