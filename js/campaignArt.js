// The campaign's map as it's painted: the Mediterranean in square tiles, after the old games of empire, each tile
// `TILE` pixels of art across and textured by hand in the game's own colours. `paintSea` paints all that keeps still, once, on one
// canvas; `drawLive` draws what moves over it, the ways and places, the ships, smoke, dolphins and the light on the water.
//
// The sun stands in the upper left, as it does over a battle, so everything is lit there and shaded to the lower right. It's always day here.

import { ACROSS, DOWN, LAST, PLACES, TILES, WAYS, curveOf } from './campaign.js';
import { DAY, SHADE, word } from './palette.js';
import { canvasOf, hash, retire } from './pixels.js';

/** Pixels of art to a tile. */
export const TILE = 24;
export const WIDTH = ACROSS * TILE;
export const HEIGHT = DOWN * TILE;

const W = WIDTH;
const H = HEIGHT;
const clampTo = (v, n) => (v < 0 ? 0 : v >= n ? n - 1 : v);
/** A tile, the edge of the chart running on past it. */
const tile = (x, y) => TILES[clampTo(y, DOWN)][clampTo(x, ACROSS)];
const land = (x, y) => tile(x, y) !== '.';
/** The day's colours, as words of the picture (worked out once: a million pixels ask for one). */
const TONES = Object.fromEntries(Object.entries(DAY).map(([ramp, tones]) => [ramp, tones.map(word)]));
const col = (ramp, i) => { const t = TONES[ramp]; return t[i < 0 ? 0 : i >= t.length ? t.length - 1 : i]; };

/** Smooth noise, 0 to 1, a new value every pixel of (x, y). */
function noise(x, y, k) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const p = hash(i, j, k), q = hash(i + 1, j, k), r = hash(i, j + 1, k), s = hash(i + 1, j + 1, k);
  return p + (q - p) * a + (r - p) * b + (p - q - r + s) * a * b;
}

// ------------------------------------------------------------------ the ground

/** What a hill, mountain or river stands on: the commonest of the plainer ground about it. */
const GROUND = (() => {
  const plain = { p: 'p', f: 'p', l: 'l', a: 'a', o: 'o', d: 'd', m: 'm', V: 'o', G: 'l' };
  return Array.from({ length: DOWN }, (_, y) => Array.from({ length: ACROSS }, (_, x) => {
    if (plain[tile(x, y)]) return plain[tile(x, y)];
    if (y > 17 && x < 40) return 'd'; // (the Barbary shore's, whatever lies across the strait)
    const n = {};
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
      const g = TILES[y + j]?.[x + i], k = plain[g];
      if (k && k !== 'm') n[k] = (n[k] ?? 0) + 1 / (i * i + j * j);
    }
    return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'p';
  }));
})();

/** The colour of bare ground of each kind at a pixel: plain, but for a fine texture that repeats nowhere. */
const SOIL = {
  // Ripples of sand across the wind, now and then a stone.
  d(x, y) {
    const wave = (y + 0.3 * x + 5 * noise(x / 17, y / 13, 3)) % 6;
    return hash(x, y, 1) > 0.992 ? col('stone', 3) : wave < 1 ? col('desert', 3) : wave < 2.2 ? col('desert', 5) : col('desert', 4);
  },
  l(x, y) {
    const n = hash(x, y, 1);
    return n > 0.985 ? col('lime', 4) : n > 0.94 ? col('garrigue', 1) : n > 0.8 ? col('garrigue', 2) : col('garrigue', 3);
  },
  a(x, y) {
    const n = hash(x >> 1, y, 1);
    return n > 0.985 ? col('schist', 3) : n > 0.86 ? col('straw', 2) : n > 0.7 ? col('straw', 4) : col('straw', 3);
  },
  o(x, y) {
    const n = hash(x, y >> 1, 1);
    return n > 0.93 ? col('meadow', 1) : n > 0.78 ? col('meadow', 2) : col('meadow', 3);
  },
  p(x, y) {
    const n = hash(x, y >> 1, 1);
    return n > 0.94 ? col('turf', 3) : n > 0.86 ? col('turf', 5) : col('turf', 4);
  },
  m(x, y) {
    const n = hash(x, y >> 1, 1);
    return n > 0.8 ? col('sap', 2) : n > 0.6 ? col('sap', 4) : col('sap', 3);
  },
};
/** The strand under each kind of land: sand, or a marsh's mud. */
const STRAND = { m: ['silt', 3] };

/**
 * Whether a pixel is land. A tile of land fills its square but for a ragged edge along the sea and its corners rounded off, and
 * a corner of sea between two sides of land is filled in a little: the squares are still plain to see.
 */
function ashore(x, y) {
  const i = Math.floor(x / TILE), j = Math.floor(y / TILE), u = x - i * TILE, v = y - j * TILE;
  const rag = (along, k) => Math.floor(noise(along / 5, k, 7) * 3.4);
  const here = land(i, j), n = land(i, j - 1), s = land(i, j + 1), w = land(i - 1, j), e = land(i + 1, j);
  const up = v, down = TILE - 1 - v, left = u, right = TILE - 1 - u;
  const cut = (p, q, r) => p < r && q < r && (r - p - 0.5) ** 2 + (r - q - 0.5) ** 2 > r * r;
  if (here) {
    if ((!n && up < rag(x, j * 2)) || (!s && down < rag(x, j * 2 + 1)) || (!w && left < rag(y, i * 2 + 200)) || (!e && right < rag(y, i * 2 + 201))) return false;
    const r = 10;
    return !((!n && !w && cut(up, left, r)) || (!n && !e && cut(up, right, r)) || (!s && !w && cut(down, left, r)) || (!s && !e && cut(down, right, r)));
  }
  const r = 7;
  return (n && w && cut(up, left, r)) || (n && e && cut(up, right, r)) || (s && w && cut(down, left, r)) || (s && e && cut(down, right, r));
}

/** How far each pixel is from the nearest whose `mask` isn't its own, in thirds of a pixel, by two passes over the picture. */
function offShore(mask) {
  const d = new Uint8Array(W * H).fill(255);
  // Each pass takes a pixel's distance from the four already passed: beside it, over it and at either corner.
  const pass = (from, to, by) => {
    let k = 0, m = 0, best = 0;
    const ask = (o, far) => { const q = mask[o] !== m ? far : d[o] + far; if (q < best) best = q; };
    for (k = from; k !== to; k += by) {
      const x = k % W, first = by > 0 ? x > 0 : x < W - 1, last = by > 0 ? x < W - 1 : x > 0, over = by > 0 ? k >= W : k < W * (H - 1);
      m = mask[k];
      best = d[k];
      if (first) ask(k - by, 3);
      if (over) {
        ask(k - by * W, 3);
        if (first) ask(k - by * W - by, 4);
        if (last) ask(k - by * W + by, 4);
      }
      d[k] = best;
    }
  };
  pass(0, W * H, 1);
  pass(W * H - 1, -1, -1);
  return d;
}

/** The nearest a pixel of a river's tile lies to its stream, which runs from the tile's middle to each neighbour that's a river too, or the sea. */
function toStream(i, j, u, v) {
  const mid = TILE / 2 - 0.5;
  let best = Infinity;
  const beside = [[1, 0], [0, -1], [0, 1], [-1, 0]], joins = beside.filter(([a, b]) => tile(i + a, j + b) === 'r');
  const mouth = joins.length < 2 ? beside.filter(([a, b]) => !land(i + a, j + b)).slice(0, 1) : [];
  for (const [a, b] of [...joins, ...mouth]) {
    const t = Math.max(0, Math.min(mid + 1, a * (u - mid) + b * (v - mid)));
    const bend = 2.2 * Math.sin((t / mid) * Math.PI) * (a + b > 0 ? 1 : -1);
    best = Math.min(best, Math.hypot(u - mid - a * t - b * bend, v - mid - b * t - a * bend));
  }
  return best;
}

// ------------------------------------------------------------ what stands on it

const DARKEN = (() => { const n = parseInt(SHADE.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map((c) => c / 255); })();

/** The picture being painted: its words, and the strokes everything standing on the land is made of. */
class Easel {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.px = new Uint32Array(w * h);
  }

  put(x, y, c) {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c;
  }

  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, c); }

  /** Lay a shadow on what's there already. */
  shade(x, y) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const k = y * this.w + x, c = this.px[k];
    if (c) this.px[k] = (0xff000000 | (((c >> 16) & 255) * DARKEN[2]) << 16 | (((c >> 8) & 255) * DARKEN[1]) << 8 | (c & 255) * DARKEN[0]) >>> 0;
  }

  /** A flat shadow, a low ellipse. */
  pool(cx, cy, rx, ry) {
    for (let j = -Math.ceil(ry); j <= ry; j++) for (let i = -Math.ceil(rx); i <= rx; i++) if ((i / rx) ** 2 + (j / ry) ** 2 <= 1) this.shade(cx + i, cy + j);
  }

  /** Something round, lit from the upper left: from tone `lo` of its ramp to `hi`. */
  ball(cx, cy, rx, ry, ramp, lo, hi) {
    for (let j = -Math.ceil(ry); j <= ry; j++) for (let i = -Math.ceil(rx); i <= rx; i++) {
      const a = i / rx, b = j / ry;
      if (a * a + b * b > 1) continue;
      const lit = 0.5 - 0.42 * a - 0.52 * b + (hash(cx + i, cy + j, 5) - 0.5) * 0.35;
      this.put(cx + i, cy + j, col(ramp, Math.max(lo, Math.min(hi, lo + Math.floor(lit * (hi - lo + 1))))));
    }
  }

  /** A hill or a mountain with its foot at (x, y): `w` from its middle to either side and `h` high, `steep` 1 for a peak and less for a round one. */
  rise(x, y, w, h, ramp, { steep = 0, snow = 0, seed = 0 } = {}) {
    this.pool(x + w * 0.45, y, w * 0.95, 2.4);
    for (let i = -w; i <= w; i++) {
      const t = Math.abs(i) / w;
      const round = Math.sqrt(1 - t * t), peak = 1 - t;
      const top = h * (round * (1 - steep) + peak * steep) + (steep ? (noise((x + i) / 2.5, seed, 9) - 0.5) * 4 * (1 - t) * steep : 0);
      for (let j = 0; j < top; j++) {
        // The spur that runs down from the top toward us parts the lit side from the shaded.
        const spur = (steep ? (noise(j / 3, seed + 3, 9) - 0.5) * 5 : 0) + (1 - j / h) * w * 0.22;
        const grain = hash(x + i, y - j, 4), face = i < spur;
        let tone = face ? (grain > 0.72 ? 3 : 4) : (grain > 0.75 ? 2 : 1);
        if (!steep) tone = face ? (i < -w * 0.45 || j > top - 2 ? 4 : 3) : j > top - 2 ? 3 : 2;
        if (steep && j > top - 1.4 && face) tone = 5;
        const capped = snow && j > h * (1 - snow) + (noise((x + i) / 2, seed + 5, 9) - 0.5) * 5;
        this.put(x + i, y - j, capped ? col('white', face ? (grain > 0.85 ? 4 : 5) : 3) : col(ramp, tone));
      }
    }
  }

  /** Rows of letters, each a colour by `key`, the top left at (x, y); mirrored if `flip`. */
  stamp(x, y, rows, key, flip = false) {
    rows.forEach((row, j) => [...row].forEach((ch, i) => { if (key[ch]) this.put(x + (flip ? row.length - 1 - i : i), y + j, key[ch]); }));
  }
}

/** Trees, each with its foot at (x, y). */
const TREES = {
  oak(e, x, y, ramp = 'sap') {
    e.pool(x + 2, y, 3.5, 1.4);
    e.rect(x, y - 2, 1, 3, col('wood', 0));
    e.ball(x, y - 5, 3.4, 3.4, ramp, 1, 4);
  },
  fir(e, x, y) {
    e.pool(x + 2, y, 3, 1.3);
    e.put(x, y, col('wood', 0));
    for (let j = 0; j < 9; j++) {
      const half = Math.floor(((j % 3) + 1 + j / 3) * 0.62);
      for (let i = -half; i <= half; i++) e.put(x + i, y - 9 + j, col('maquis', i < 0 ? 3 : i === 0 ? 2 : 1));
    }
  },
  pine(e, x, y) {
    e.pool(x + 3, y, 4, 1.4);
    e.rect(x, y - 5, 1, 6, col('wood', 1));
    e.ball(x, y - 6, 4.4, 2.6, 'pine', 1, 4);
  },
  cypress(e, x, y) {
    e.pool(x + 2, y, 2.5, 1.1);
    for (let j = 0; j < 9; j++) for (let i = -1; i <= 1; i++) if (i === 0 || (j > 1 && j < 8)) e.put(x + i, y - 8 + j, col('cypress', i < 0 ? 3 : i ? 1 : 2));
  },
  olive(e, x, y) {
    e.pool(x + 1.5, y, 2.6, 1.2);
    e.put(x, y, col('wood', 1));
    e.ball(x, y - 2, 2.4, 2, 'olive', 1, 4);
  },
  palm(e, x, y) {
    e.pool(x + 3, y, 3.2, 1.2);
    for (let j = 0; j < 7; j++) e.put(x + (j > 3 ? 1 : 0), y - j, col('wood', j % 2 ? 2 : 1));
    const fronds = [[-4, -5], [-3, -6], [-3, -7], [-2, -7], [-1, -8], [0, -8], [1, -8], [2, -8], [3, -8], [4, -7], [5, -6], [5, -5], [-1, -7], [1, -7], [2, -7], [3, -7], [-2, -5], [4, -5], [1, -9]];
    for (const [i, j] of fronds) e.put(x + i, y + j, col('date', i < 0 ? 3 : i > 2 ? 1 : 2));
  },
};

const HOUSE = ['.rrr.', 'rrrrR', 'wwwsS', 'wdwsS'];
/** A handful of houses: `roof` and `wall` their ramps, white and flat-roofed on the southern shore. */
function houses(e, x, y, wall = 'canvas', roof = 'red') {
  const flat = roof === 'white';
  const key = { r: flat ? col('white', 4) : col('tan', 3), R: flat ? col('white', 2) : col('tan', 2), w: col(wall, 5), s: col(wall, 2), S: col(wall, 1), d: col('ink', 1) };
  e.pool(x + 4, y + 3, 11, 2);
  for (const [i, j] of [[-3, -5], [3, -4], [-7, -1], [-1, 0], [5, 1]]) e.stamp(x + i, y + j - 1, HOUSE, key);
}

/** The famous places and the sights, each about the foot of its tile's middle. */
const SIGHTS = {
  town(e, x, y) { houses(e, x, y); },
  white(e, x, y) {
    houses(e, x, y, 'white', 'white');
    e.rect(x + 8, y - 11, 2, 12, col('white', 4));
    e.rect(x + 9, y - 11, 1, 12, col('white', 2));
    e.put(x + 8, y - 12, col('green', 0));
  },
  /** The Sublime Porte: a great dome among lesser ones, and four minarets. */
  porte(e, x, y) {
    e.pool(x + 4, y + 3, 16, 3);
    e.rect(x - 9, y - 5, 19, 8, col('beach', 4));
    e.rect(x + 4, y - 5, 6, 8, col('beach', 2));
    for (let i = -7; i <= 7; i += 3) e.rect(x + i, y - 1, 1, 3, col('wood', 1));
    for (const [i, j, r] of [[-6, -5, 3.4], [7, -5, 3.4], [0, -8, 6.4]]) {
      for (let v = 0; v <= r; v++) for (let u = -Math.floor(r); u <= r; u++) if (u * u + v * v <= r * r) e.put(x + i + u, y + j - v, col('lime', u + v * -0.6 < -r * 0.45 ? 5 : u > r * 0.35 ? 1 : 3));
      e.rect(x + i, y + j - Math.floor(r) - 2, 1, 2, col('gold', 2));
    }
    for (const i of [-12, -9, 10, 13]) {
      const h = Math.abs(i) > 11 ? 15 : 18;
      e.rect(x + i, y - h, 1, h + 3, col('white', 5));
      e.rect(x + i + 1, y - h, 1, h + 3, col('white', 2));
      e.rect(x + i - 1, y - h + 4, 4, 1, col('white', 1));
      e.put(x + i, y - h - 1, col('lime', 1));
      e.put(x + i, y - h - 2, col('gold', 2));
    }
  },
  /** Malta: a star fort of honey-coloured stone that fills the island. */
  malta(e, x, y) {
    e.pool(x + 3, y + 5, 12, 3);
    for (let j = -4; j <= 5; j++) {
      const half = 9 - Math.abs(j) * 0.4;
      for (let i = -half; i <= half; i++) e.put(x + i, y + j, col('tufa', j > 2 ? (i > 3 ? 1 : 2) : 4));
    }
    for (const i of [-9, 6]) { e.rect(x + i, y - 3, 5, 9, col('tufa', 3)); e.rect(x + i, y - 4, 5, 2, col('tufa', 5)); e.rect(x + i + 4, y - 2, 1, 8, col('tufa', 1)); }
    for (let i = -8; i < 10; i += 2) e.put(x + i, y - 5, col('tufa', 4));
    e.rect(x - 2, y - 8, 5, 8, col('tufa', 5));
    e.rect(x + 1, y - 8, 2, 8, col('tufa', 2));
    e.ball(x, y - 9, 2.6, 2.4, 'red', 1, 3);
    for (const i of [-6, -3, 3]) e.put(x + i, y + 3, col('ink', 0));
  },
  /** Toulon: the arsenal, its long roofs, and masts laid up behind them. */
  toulon(e, x, y) {
    e.pool(x + 4, y + 3, 14, 3);
    for (const i of [-8, -2, 5]) {
      e.rect(x + i, y - 16, 1, 14, col('wood', 1));
      e.rect(x + i - 2, y - 12, 5, 1, col('wood', 2));
      e.rect(x + i - 3, y - 8, 7, 1, col('wood', 2));
    }
    for (const [i, w, j] of [[-11, 9, 0], [-1, 12, 1]]) {
      for (let v = 0; v < 3; v++) e.rect(x + i + v, y - 5 + v + j - 1, w - v, 1, col('tan', 3 - (v > 1)));
      e.rect(x + i, y - 3 + j, w, 5, col('tufa', 5));
      e.rect(x + i + w - 3, y - 3 + j, 3, 5, col('tufa', 3));
      for (let u = 1; u < w - 1; u += 2) e.rect(x + i + u, y - 1 + j, 1, 3, col('ink', 1));
    }
    e.rect(x + 9, y - 9, 4, 12, col('tufa', 4));
    e.rect(x + 12, y - 9, 1, 12, col('tufa', 2));
    e.rect(x + 8, y - 10, 6, 1, col('tufa', 5));
  },
  /** The Rock: long and grey, steepest to the east, with a battery at its foot. */
  rock(e, x, y) {
    e.pool(x + 4, y + 4, 12, 3);
    for (let i = -11; i <= 10; i++) {
      const top = i < 5 ? 7 + (i + 11) * 0.85 + noise(i / 2, 1, 9) * 2 : 20 - (i - 5) * 3;
      for (let j = -3; j < top; j++) {
        const n = hash(i, j, 6);
        e.put(x + i, y - j, j < 1 + n * 3 && i < 4 ? col('maquis', 2 + (n > 0.5)) : i > 4 ? col('lime', n > 0.6 ? 2 : 1) : col('lime', n > 0.8 ? 2 : j > top - 2 ? 5 : n > 0.5 ? 3 : 4));
      }
    }
    e.rect(x - 9, y + 1, 11, 3, col('tufa', 4));
    for (let i = -8; i < 2; i += 3) e.put(x + i, y + 2, col('ink', 0));
  },
  pyramids(e, x, y) {
    for (const [i, j, r] of [[6, -3, 6], [-4, 2, 10]]) {
      e.pool(x + i + r * 0.6, y + j, r * 0.8, 2);
      for (let v = 0; v <= r; v++) for (let u = -(r - v); u <= r - v; u++) e.put(x + i + u, y + j - v, col('desert', u < (r - v) * 0.25 ? (v % 3 ? 5 : 4) : v % 3 ? 1 : 2));
    }
  },
  temple(e, x, y) {
    e.pool(x + 3, y + 2, 9, 2);
    for (let v = 0; v < 4; v++) e.rect(x - 7 + v * 2, y - 7 - v, 15 - v * 4, 1, col('lime', v ? 5 : 4));
    for (let i = -6; i <= 6; i += 3) { e.rect(x + i, y - 6, 1, 7, col('lime', 5)); e.rect(x + i + 1, y - 6, 1, 7, col('lime', 2)); }
    e.rect(x - 7, y + 1, 15, 2, col('lime', 3));
  },
  pharos(e, x, y) {
    houses(e, x - 3, y + 1, 'white', 'white');
    e.rect(x + 6, y - 13, 4, 15, col('white', 5));
    e.rect(x + 8, y - 13, 2, 15, col('white', 2));
    e.rect(x + 5, y - 14, 6, 1, col('white', 3));
    e.rect(x + 7, y - 17, 2, 3, col('gold', 2));
  },
  mill(e, x, y) {
    e.pool(x + 3, y + 2, 6, 1.6);
    for (let j = 0; j < 9; j++) { const half = 2 + (j > 5); e.rect(x - half, y - 6 + j, half + 1, 1, col('white', 5)); e.rect(x + 1, y - 6 + j, half, 1, col('white', 2)); }
    e.rect(x - 1, y - 9, 3, 3, col('wood', 1));
    e.rect(x, y + 1, 1, 2, col('wood', 0));
  },
  camels(e, x, y) {
    const rows = ['.....h.h..', 'c...hhhhh.', 'cc.hhhhhhh', '.cchhhhhhs', '...h.h.h.s', '...h.h.h.s'], key = { c: col('wood', 4), h: col('wood', 4), s: col('wood', 2) };
    for (const [i, j] of [[-10, -6], [2, 0]]) { e.pool(x + i + 6, y + j + 6, 5, 1.2); e.stamp(x + i, y + j, rows, key); }
  },
};
/** Where each sight is. (The ports a voyage may call at, first.) */
const SEEN = [
  ['porte', 50, 9], ['malta', 31, 18], ['toulon', 20, 5], ['rock', 4, 17],
  ['town', 28, 1], ['town', 15, 8], ['town', 29, 7], ['town', 22, 4], ['town', 49, 14], ['town', 30, 16], ['town', 3, 12],
  ['white', 16, 17], ['white', 26, 18], ['white', 31, 24], ['white', 42, 25], ['white', 59, 24], ['pharos', 52, 26],
  ['temple', 44, 14], ['pyramids', 53, 28], ['mill', 7, 12], ['mill', 5, 11], ['camels', 21, 25], ['camels', 45, 27], ['camels', 9, 26], ['camels', 34, 27],
];

/** What stands on a tile with nothing else to show for itself: trees, crops, rocks, hills or a mountain, by its kind. */
function furnish(e, i, j) {
  const x = i * TILE + 12, y = j * TILE + 13, g = GROUND[j][i], k = tile(i, j);
  const roll = (n) => hash(i, j, 20 + n);
  const spread = (n, draw) => {
    // Scattered evenly: a place in each of `n` cells of the tile, so none hides another.
    const at = [[-6, -5], [5, -6], [-1, 0], [-7, 6], [6, 5], [1, 9]].slice(0, n);
    for (const [q, [u, v]] of at.entries()) draw(x + u + Math.round((roll(q) - 0.5) * 4), y + v + Math.round((roll(q + 9) - 0.5) * 3), q);
  };
  const stones = (n, ramp) => spread(n, (u, v) => { e.pool(u + 1, v, 2.4, 1); e.ball(u, v - 1, 1.9, 1.5, ramp, 2, 5); });
  if (k === 'M') {
    const ramp = g === 'd' ? 'stone' : g === 'a' ? 'schist' : g === 'l' || (g === 'o' && i > 30) ? 'lime' : 'granite';
    const snow = j < 4 && i < 30 ? 0.5 : j < 9 || (g === 'd' && i < 9) ? 0.32 : roll(1) > 0.5 ? 0.24 : 0;
    const tall = 15 + Math.round(roll(2) * 5), lean = roll(3) > 0.5 ? 1 : -1;
    e.rise(x + lean * 6, y + 3, 7, tall - 6, ramp, { steep: 1, snow: snow * 0.7, seed: i * 7 + j });
    e.rise(x - lean * 3, y + 9, 10, tall, ramp, { steep: 1, snow, seed: i + j * 5 });
  } else if (k === 'h') {
    const ramp = { d: 'stone', a: 'straw', l: 'garrigue', o: 'meadow', p: 'turf' }[g] ?? 'turf';
    const low = g === 'd' ? 1 : 0;
    const lean = roll(1) > 0.5 ? 1 : -1;
    e.rise(x + lean * 3, y + 1, 8, 9 - low, ramp);
    e.rise(x - lean * 3, y + 9, 9, 9 - low * 2, ramp);
    if (g !== 'd' && roll(4) > 0.55) TREES[g === 'p' ? 'oak' : g === 'l' ? 'pine' : 'cypress'](e, x + lean * 8, y + 10);
  } else if (k === 'f') {
    const north = j < 5;
    spread(6, (u, v, q) => (north ? (roll(q + 3) > 0.45 ? TREES.fir(e, u, v) : TREES.oak(e, u, v)) : roll(q + 3) > 0.5 ? TREES.pine(e, u, v) : TREES.oak(e, u, v, 'pine')));
  } else if (k === 'p') {
    if (roll(1) > 0.62) field(e, x, y, roll(2) > 0.5 ? ['wheat', 'turf', 'earth'] : ['earth', 'wheat', 'wheat']);
    else if (roll(1) > 0.25) spread(2, (u, v) => TREES.oak(e, u, v));
  } else if (k === 'o') {
    if (roll(1) > 0.7) field(e, x, y, ['vine', 'vine', 'earth']);
    else if (roll(1) > 0.5) { TREES.cypress(e, x - 5, y + 2); TREES.cypress(e, x - 1, y + 5); TREES.olive(e, x + 6, y + 3); } else {
      for (const v of [-5, 1, 7]) for (const u of [-6, 0, 6]) TREES.olive(e, x + u, y + v);
    }
  } else if (k === 'l') {
    if (roll(1) > 0.4) spread(3, (u, v, q) => (q === 1 ? stoneAt(e, u, v, 'lime') : TREES.pine(e, u, v)));
    else stones(3, 'lime');
  } else if (k === 'a') {
    if (roll(1) > 0.55) { houses(e, x, y + 1, 'white', 'white'); e.rect(x, y - 7, 3, 2, col('blue', 2)); } else {
      spread(4, (u, v, q) => (q % 2 ? e.ball(u, v, 2, 1.6, q > 2 ? 'thyme' : 'thorn', 0, 4) : TREES.olive(e, u, v)));
    }
  } else if (k === 'm') {
    e.ball(x - 3, y - 3, 5, 2.4, 'shoal', 2, 3);
    spread(5, (u, v) => { for (const [a, h] of [[-2, 4], [-1, 6], [0, 5], [1, 7], [2, 4]]) { e.rect(u + a, v - h, 1, h, col('reed', a < 0 ? 4 : 2)); if (h > 5) e.put(u + a, v - h - 1, col('plume', 1)); } });
  } else if (k === 'd') {
    if (roll(1) > 0.88) { TREES.palm(e, x - 4, y + 1); TREES.palm(e, x + 4, y + 5); } else if (roll(1) > 0.6) dune(e, x + Math.round(roll(2) * 6) - 3, y + 3);
    else if (roll(1) > 0.5) spread(3, (u, v) => e.ball(u, v, 1.8, 1.4, 'scrub', 0, 3));
  } else if (k === 'V') {
    e.rise(x, y + 7, 13, 18, 'granite', { steep: 0.8, seed: i });
    for (const [u, v] of [[-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2], [0, 3], [1, 4]]) e.put(x + u, y - 9 + v, col('fire', v > 1 ? 0 : 1 + ((u & 1) ^ (v & 1))));
  }
}

const stoneAt = (e, x, y, ramp) => { e.pool(x + 1, y, 3, 1.2); e.ball(x, y - 1, 2.6, 2.1, ramp, 2, 5); };

/** A dune: one long crest, sunlit before it and in shade behind. */
function dune(e, x, y) {
  for (let i = -9; i <= 9; i++) {
    const top = Math.round(4 * (1 - (i / 9) ** 2));
    for (let j = 0; j < top; j++) e.put(x + i, y - j, col('desert', i < 1 + j ? 5 : 2));
  }
}

/** Three strips of land under the plough, each a crop in furrows, and a tree at the hedge. */
function field(e, x, y, crops) {
  for (let v = -9; v < 9; v++) for (let u = -10; u < 10; u++) {
    const strip = u < -3 + (v >> 3) ? 0 : u < 4 + (v >> 3) ? 1 : 2, crop = crops[strip];
    if (v < -9 + hash(x + u, y, 31) * 3 || v > 8 - hash(x + u, y, 32) * 3 || hash(x + u, y + v, 33) > 0.97) continue;
    const furrow = strip === 1 ? (v + 90) % 3 : (u + (v >> 2) + 90) % 3;
    if (crop === 'vine') e.put(x + u, y + v, furrow ? col('earth', 4) : col('vine', v % 2 ? 2 : 3));
    else e.put(x + u, y + v, col(crop, crop === 'turf' ? (furrow ? 3 : 2) : furrow ? 3 : crop === 'wheat' ? 4 : 2));
  }
  TREES.oak(e, x + 8, y + 9);
}

/**
 * Everything that keeps still, on a canvas `WIDTH` by `HEIGHT`: the sea shelving up to the land, the ground a tile at a
 * time, and all that stands on it. About a third of a second on a desktop.
 */
export function paintSea() {
  const e = new Easel(W, H), { px } = e;
  const mask = new Uint8Array(W * H);
  for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k++) mask[k] = ashore(x, y) ? 1 : 0;
  const far = offShore(mask);
  for (let y = 0, k = 0; y < H; y++) {
    for (let x = 0; x < W; x++, k++) {
      const off = far[k] / 3, i = Math.floor(x / TILE), j = Math.floor(y / TILE);
      // The squares the chart is drawn in, ruled in dots.
      const ruled = (x % TILE === 0 && y % 4 === 0) || (y % TILE === 0 && x % 4 === 0);
      if (!mask[k]) {
        // The land's edge as it falls to the water on the sides away from the sun, then foam, and the shallows deepening by steps, each dithered into the next.
        const depth = off + ((x + y) & 1 ? 0.9 : -0.9) + (noise(x / 9, y / 9, 2) - 0.5) * 4;
        if (y > 1 && (mask[k - W] || mask[k - 2 * W])) px[k] = col('beach', mask[k - W] ? 1 : 0);
        else if (off < 2.4) px[k] = col('foam', off < 1.4 ? 2 : 0);
        else if (depth < 5) px[k] = col('shoal', 3);
        else if (depth < 9) px[k] = col('shoal', 2);
        else if (depth < 15) px[k] = col('shoal', 1);
        else if (ruled) px[k] = col('sea', 2);
        else px[k] = depth > 44 ? col('deep', 0) : depth > 26 ? col('deep', 1) : col('sea', 3);
        continue;
      }
      // The ground of whichever tile this is, its border with the next one ragged; a filled corner takes its neighbour's.
      const wx = Math.floor((x + (noise(x / 3, y / 3, 11) - 0.5) * 5) / TILE), wy = Math.floor((y + (noise(x / 3, y / 3, 12) - 0.5) * 5) / TILE);
      const near = [[wx, wy], [i, j], [i, j - 1], [i, j + 1], [i - 1, j], [i + 1, j]].find(([a, b]) => land(a, b)) ?? [i, j];
      const [a, b] = [clampTo(near[0], ACROSS), clampTo(near[1], DOWN)], g = GROUND[b][a];
      const [strand, tone] = STRAND[g] ?? ['beach', 4];
      if (off < 1.4) px[k] = col(strand, tone + 1);
      else if (off < 3.2 + noise(x / 4, y / 4, 13) * 1.6) px[k] = col(strand, tone);
      else {
        px[k] = SOIL[g](x, y);
        if (ruled) e.shade(x, y);
      }
      if (tile(i, j) === 'r') {
        const run = toStream(i, j, x - i * TILE, y - j * TILE);
        if (run < 2.4) px[k] = col('shoal', run < 1 ? 3 : 2);
        else if (run < 3.4) px[k] = col(g === 'd' ? 'sap' : 'turf', 2);
        else if (g === 'd' && run < 8 + noise(x / 4, y / 4, 14) * 3) px[k] = col('sap', 3 + (hash(x, y, 15) > 0.6));
      }
    }
  }
  // What stands on the land, the furthest first, so the nearer overlaps it.
  const seen = new Map(SEEN.map(([kind, i, j]) => [j * ACROSS + i, kind]));
  for (let j = 0; j < DOWN; j++) for (let i = 0; i < ACROSS; i++) {
    const kind = seen.get(j * ACROSS + i);
    if (kind) SIGHTS[kind](e, i * TILE + 12, j * TILE + 15);
    else if (land(i, j)) furnish(e, i, j);
  }
  wrecks(e, 51 * TILE + 8, 25 * TILE + 8);
  return canvasOf(px, W, H);
}

/** What's left of Nelson's squadron off the Nile: masts canted over the water, and wreckage about them. */
function wrecks(e, x, y) {
  for (const [i, j, lean] of [[0, 0, 1], [13, 6, -1], [-9, 9, 1]]) {
    for (let k = 0; k < 10; k++) e.put(x + i + Math.round(k * 0.4 * lean), y + j - k, col('wood', k > 7 ? 2 : 1));
    for (let u = -3; u <= 3; u++) e.put(x + i + Math.round(6 * 0.4 * lean) + u, y + j - 6 + Math.round(u * 0.4 * lean), col('wood', 1));
    e.rect(x + i + (lean > 0 ? 0 : -3), y + j - 5, 3, 3, col('canvas', 1));
    for (let u = -4; u <= 4; u++) e.put(x + i + u, y + j + 1, col('foam', (u & 1) + 1));
    e.rect(x + i + 4, y + j + 2, 3, 1, col('wood', 3));
  }
}

// ---------------------------------------------------------------------- ships

/** A ship's box, in pixels of art, and the line she floats at. */
const SHIP = { w: 34, h: 34, line: 30 };

/** A ship under sail, seen from her side, standing to the west: `sails`, `flag` and `band` the ramps of her canvas, colours and side; `n` which way her flags lie. */
function paintShip(sails, flag, band, n) {
  const e = new Easel(SHIP.w, SHIP.h);
  const wood = (i) => col('wood', i);
  const spar = (x0, y0, x1, y1, c) => { const m = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let k = 0; k <= m; k++) e.put(x0 + ((x1 - x0) * k) / m, y0 + ((y1 - y0) * k) / m, c); };
  spar(6, 23, 0, 18, wood(1));
  const masts = [[10, 6, 0.9], [17, 2, 1], [24, 8, 0.75]];
  for (const [x, top] of masts) spar(x, top, x, 24, wood(1));
  // Her sails, topgallant to course, each bellied out to leeward and shaded toward its after edge.
  for (const [x, top, size] of masts) {
    let y = top + 2;
    for (const [tall, half] of [[4, 2.6], [6, 3.6], [7, 4.4]]) {
      const h = Math.round(tall * size), w = half * size;
      for (let j = 0; j < h && y + j < 23; j++) {
        const belly = 1.8 * Math.sin(((j + 0.5) / h) * Math.PI);
        for (let i = -Math.round(w); i <= Math.round(w); i++) {
          const t = i / w;
          e.put(x + i - belly, y + j, j === h - 1 ? col(sails, 0) : col(sails, t < 0 ? 3 : t < 0.6 ? 2 : 1));
        }
      }
      y += h + 1;
    }
  }
  spar(1, 18, 7, 13, wood(1)); // her forestay, with a jib set on it
  for (let k = 0; k < 6; k++) e.rect(2 + k, 19 - k, 1, k, col(sails, 2));
  // Her hull: a rail, a band of her side's colour, her gun ports, and black at the water.
  for (let x = 5; x < 31; x++) {
    const rise = x > 24 ? 3 : x < 9 ? 1 : 0, top = 24 - rise, foot = SHIP.line + 1 - (x < 8 ? 8 - x : x > 28 ? x - 28 : 0);
    for (let y = top; y < foot; y++) {
      const d = y - top;
      e.put(x, y, d === 0 ? wood(5) : d === 1 ? col(band, 2) : y > SHIP.line - 2 ? col('iron', 0) : y === 27 ? (x % 4 === 1 ? col('ink', 0) : wood(4)) : wood(3));
    }
  }
  e.rect(28, 23, 2, 2, col('gold', 2)); // the windows of her stern
  // Her pennant and ensign.
  for (let k = 0; k < 7; k++) e.put(18 + k, 1 + Math.round(Math.sin((k + n * 2) * 0.9) * 0.8), col(flag, k > 4 ? 3 : 2));
  spar(31, 14, 30, 21, wood(2));
  for (let k = 0; k < 6; k++) {
    const dip = Math.round(Math.sin((k + n * 2) * 0.8) * 0.8);
    e.rect(32 - k, 13 + dip, 1, 4, col(flag, 2));
    e.put(32 - k, 15 + dip, col('white', 5));
  }
  return canvasOf(e.px, e.w, e.h);
}

/** The pictures of what moves, made as the page opens (`flags` ways a flag lies, for each ship). */
export function paintShips() {
  const both = (...look) => [0, 1, 2, 3].map((n) => paintShip(...look, n));
  return { player: both('canvas', 'blue', 'blue'), enemy: both('dusk', 'red', 'red') };
}

/** Give up the pictures `paintShips` made. */
export function giveUp(ships) {
  for (const cv of Object.values(ships).flat()) retire(cv);
}

/** A ship by herself, lying still at (x, y) on another page's picture of the chart. */
export const shipOn = (g, looks, x, y) => drawShip(g, looks, x, y, 0, false, false);

/** A ship on the map at (x, y) on her waterline, facing east if `east`, on the swell at `time`. */
function drawShip(g, looks, x, y, time, east, smooth) {
  const bob = Math.round(Math.sin(time * 2.1 + x * 0.05) * 0.9), n = Math.floor(time * 6) % looks.length;
  const left = Math.round(x - SHIP.w / 2), top = Math.round(y - SHIP.line) + bob;
  // Her wake along her side, and streaming out astern as she sails.
  g.fillStyle = DAY.foam[1];
  for (let k = 0; k < 13; k++) if ((k + Math.floor(time * 5)) % 3) g.fillRect(left + 4 + k * 2, Math.round(y) + 1, 2, 1);
  if (smooth) for (let k = 0; k < 9; k++) if ((k + Math.floor(time * 9)) % 3) g.fillRect(Math.round(x) + (east ? -1 : 1) * (15 + k * 3), Math.round(y) + (k % 2), 2, 1);
  g.save();
  if (east) { g.translate(left + SHIP.w, top); g.scale(-1, 1); g.drawImage(looks[n], 0, 0); } else g.drawImage(looks[n], left, top);
  g.restore();
}

// ------------------------------------------------------------- what moves over it

/** The ways as dots along them, a step apart, and the length of each, in pixels of art. */
const TRACKS = new Map(WAYS.map((way) => {
  const pts = curveOf(way).map(([x, y]) => [x * TILE, y * TILE]);
  const run = [0];
  for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return [way, { pts, run, length: run.at(-1) }];
}));

/** The point `s` pixels along a way. */
function along({ pts, run }, s) {
  let i = 1;
  while (i < run.length - 1 && run[i] < s) i++;
  const t = Math.max(0, Math.min(1, (s - run[i - 1]) / (run[i] - run[i - 1] || 1)));
  return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
}

/** Where a place lies, in pixels of art. */
export const spotOf = (place) => PLACES[place].at.map((v) => (v + 0.5) * TILE);
/** How long a way is, in pixels of art. */
export const lengthOf = (way) => TRACKS.get(way).length;

/** A dot on the chart: a disc of radius `r` with a dark rim. */
function disc(g, x, y, r, fill, rim) {
  for (const [q, c] of [[r + 1, rim], [r, fill]]) {
    g.fillStyle = c;
    for (let j = -q; j <= q; j++) {
      const half = Math.floor(Math.sqrt(q * q + q * 0.6 - j * j));
      g.fillRect(x - half, y + j, half * 2 + 1, 1);
    }
  }
}

/** A flag planted at a place: its foot at (x, y). */
function flagAt(g, x, y, ramp, time) {
  g.fillStyle = DAY.ink[0];
  g.fillRect(x, y - 14, 1, 14);
  for (let k = 0; k < 9; k++) {
    const dip = Math.round(Math.sin(k * 0.8 - time * 5) * 0.8);
    g.fillStyle = DAY[ramp][k > 6 ? 1 : 2];
    g.fillRect(x + 1 + k, y - 14 + dip, 1, 6);
    g.fillStyle = DAY.white[5];
    g.fillRect(x + 1 + k, y - 12 + dip, 1, 1);
  }
}

/** Dolphins' and smoke's own places. */
const SMOKES = [[32, 15], [31, 10]].map(([x, y]) => [x * TILE + 12, y * TILE + 3]);
const PODS = [[23, 11.6], [37, 20.4], [52, 21.7], [11, 14.4], [6, 3.4], [55.4, 6.2], [32, 5.6]].map(([x, y]) => [x * TILE, y * TILE]);
const MILLS = SEEN.filter(([kind]) => kind === 'mill').map(([, x, y]) => [x * TILE + 12, y * TILE + 7]);

/**
 * Draw all that moves, over the painted sea: `campaign` as it stands; `chosen`, the place picked out, if any; `ships`
 * (`paintShips`); `sailing`, the way his fleet is on and how far along it she's got (`way`, `s`), or null; `box`, what of the map is in sight. `time` in seconds.
 */
export function drawLive(g, { campaign, chosen, ships, sailing, box, time }) {
  g.clearRect(0, 0, W, H);
  const seen = (x, y, pad = 40) => x > box.x - pad && y > box.y - pad && x < box.x + box.w + pad && y < box.y + box.h + pad;
  // The light on the water: a crest or two a tile, each there for a while and gone.
  for (let j = Math.max(0, Math.floor(box.y / TILE)); j < Math.min(DOWN, (box.y + box.h) / TILE); j++) {
    for (let i = Math.max(0, Math.floor(box.x / TILE)); i < Math.min(ACROSS, (box.x + box.w) / TILE); i++) {
      if (land(i, j)) continue;
      const beat = time * 0.35 + hash(i, j, 30) * 7, n = Math.floor(beat), t = beat - n;
      if (t > 0.62) continue;
      const x = i * TILE + 5 + Math.floor(hash(i, j, n) * 12), y = j * TILE + 5 + Math.floor(hash(j, i, n) * 13), wide = t < 0.12 || t > 0.5 ? 3 : 7;
      g.fillStyle = DAY.sea[4];
      g.fillRect(x - (wide >> 1), y, wide, 1);
      if (wide > 3) { g.fillRect(x - 5, y + 1, 2, 1); g.fillRect(x + 4, y + 1, 2, 1); }
    }
  }
  // Dolphins, two to a pod, leaping one after the other.
  for (const [q, [x, y]] of PODS.entries()) {
    if (!seen(x, y)) continue;
    for (const k of [0, 1]) {
      const t = (time * 0.55 + q * 0.37 + k * 0.16) % 2.4;
      if (t > 1) continue;
      const u = x + (t - 0.5) * 26 - k * 9, v = y - Math.sin(t * Math.PI) * 9, tilt = (0.5 - t) * 5;
      for (let a = -4; a <= 4; a++) {
        const top = Math.round(v + (a / 4) * -tilt + (a * a) / 9);
        g.fillStyle = DAY.iron[2];
        g.fillRect(Math.round(u + a), top, 1, a === -4 || a === 4 ? 1 : 2);
        g.fillStyle = DAY.white[3];
        if (Math.abs(a) < 3) g.fillRect(Math.round(u + a), top + 2, 1, 1);
      }
      g.fillStyle = DAY.foam[2];
      if (t < 0.12 || t > 0.88) for (const a of [-4, -1, 2, 5]) g.fillRect(Math.round(u + a), Math.round(y) - (a & 1), 2, 1);
    }
  }
  // Smoke from the volcanoes, drawn out down the wind.
  for (const [x, y] of SMOKES) for (let k = 0; k < 7 && seen(x, y); k++) {
    const t = (time * 0.16 + k / 7) % 1, r = 1 + Math.round(t * 3);
    if (t > 0.9) continue;
    disc(g, Math.round(x + t * 16 + Math.sin(k * 2 + time) * 1.2), Math.round(y - t * 20), r, DAY.white[t < 0.3 ? 2 : t < 0.6 ? 3 : 4], DAY.white[t < 0.3 ? 1 : t < 0.6 ? 2 : 3]);
  }
  for (const [x, y] of MILLS) for (let k = 0; k < 4 && seen(x, y); k++) {
    const a = time * 0.8 + (k * Math.PI) / 2;
    for (let r = 1; r < 9; r++) {
      g.fillStyle = r > 3 ? DAY.canvas[k & 1 ? 2 : 1] : DAY.wood[1];
      g.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), r > 3 ? 2 : 1, r > 3 ? 2 : 1);
    }
  }

  // The ways: gold for those open to him now, his own track in blue, white for all he might yet come to, and nothing where he can't.
  const ahead = new Set([campaign.at]);
  for (const w of WAYS) if (ahead.has(w.from)) ahead.add(w.to); // (they're set down from east to west)
  for (const way of WAYS) {
    const mine = campaign.sailed(way), open = way.from === campaign.at, track = TRACKS.get(way);
    if (!mine && !ahead.has(way.from)) continue;
    const picked = open && way.to === chosen, size = open ? 3 : 2, step = open ? 8 : 9;
    const flow = picked ? (time * 14) % step : 0;
    for (let s = 11 + flow; s < track.length - 9; s += step) {
      const [x, y] = along(track, s).map(Math.round);
      if (!seen(x, y, 4)) continue;
      g.fillStyle = open ? DAY.ink[0] : DAY.sea[1];
      g.fillRect(x - 1, y, size, size);
      g.fillStyle = mine ? DAY.blue[4] : picked ? DAY.gold[3] : open ? DAY.gold[2] : DAY.sea[5];
      g.fillRect(x - 1, y - 1, size, size);
    }
  }

  // The places.
  const next = campaign.next;
  for (const [key, place] of Object.entries(PLACES)) {
    const [x, y] = spotOf(key).map(Math.floor);
    if (!seen(x, y)) continue;
    const won = campaign.log.includes(key);
    if (won) {
      disc(g, x, y, 4, DAY.blue[2], DAY.ink[0]);
      if (key !== campaign.at) flagAt(g, x, y, 'blue', time);
    } else if (next.includes(key)) {
      if (key === chosen) disc(g, x, y, 10, DAY.canvas[3], DAY.ink[0]); // (a white ring round the one he's bound for)
      disc(g, x, y, key === chosen ? 7 : 6 + Math.round(Math.sin(time * 4) * 0.5 + 0.5), DAY.gold[2], DAY.ink[0]);
      disc(g, x, y, 2, DAY.gold[3], DAY.gold[1]);
    } else if (ahead.has(key)) disc(g, x, y, place.port ? 5 : 4, DAY.canvas[2], DAY.ink[1]);
    else disc(g, x, y, 3, DAY.sea[2], DAY.sea[1]);
    if (key === LAST && !won) flagAt(g, x, y - 5, 'red', time);
  }

  // The Armament, its flagship and a consort either side of her, lying off its place; then his own fleet, over everything.
  if (!campaign.over) {
    const [x, y] = spotOf(campaign.armament), east = false;
    if (seen(x, y, 60)) {
      drawShip(g, ships.enemy, x + 27, y - 9, time + 1, east, false);
      drawShip(g, ships.enemy, x + 13, y - 2, time, east, false);
    }
  }
  let [x, y] = spotOf(campaign.at), east = false;
  if (sailing) {
    const track = TRACKS.get(sailing.way);
    [x, y] = along(track, sailing.s);
    const [u] = along(track, sailing.s + 14), [v] = along(track, sailing.s - 14);
    east = u > v;
  }
  drawShip(g, ships.player, x, y + 2, time, east, !!sailing);
}
