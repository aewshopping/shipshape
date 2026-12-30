// The picture on a ship's card: any ship there is, under sail on a fine day, seen from off her bow as she comes on. It's worked out from the very
// design she's built to (her lines, masts, guns and oars, `DeckPlan`), so a longer hull is longer here too and a gun lost leaves an empty port.
//
// She's built in the round in the rules' own units, `s` along her toward the bow, `o` out to starboard and `y` up from the water, and thrown on the picture
// a speck at a time, the nearer over the further, each speck a colour of the palette (always the day's). Painted once for each design and kept
// as a picture for the page, by one scratch canvas.

import { DAY, word } from './palette.js';
import { freshContext } from './pixels.js';
import { deriveStats, designOf, fit } from './shipyard.js';

/** The picture's size, in pixels of art. */
export const CARD_W = 104;
export const CARD_H = 96;
/** The horizon, and how far down the picture her waterline lies, in pixels. */
const HORIZON = 60, AFLOAT = 83;
/** Which way she lies: how far off her bow she's seen from, and from how high above her. */
const YAW = 0.7, HIGH = 0.17;
const [SIN, COS, UP, OVER] = [Math.sin(YAW), Math.cos(YAW), Math.cos(HIGH), Math.sin(HIGH)];
/** Where the light comes from, in her own frame: ahead, a little to port and high. */
const SUN = ((v) => v.map((c) => c / Math.hypot(...v)))([0.62, -0.18, 0.76]);

/** How each kind is painted: her side, the band along it and her rail, each a ramp and a shade; `rows`, how many rows of ports she shows. */
const PAINT = {
  sloop: { side: ['blue', 0], band: ['gold', 2], rail: ['wood', 4] },
  brig: { side: ['ink', 0], band: ['white', 4], rail: ['wood', 3] },
  bomb: { side: ['dusk', 0], band: ['red', 2], rail: ['gold', 1] },
  frigate: { side: ['ink', 0], band: ['gold', 1], rail: ['gold', 2] },
  line: { side: ['ink', 0], band: ['gold', 2], rail: ['gold', 3], rows: 2 },
  gunboat: { side: ['sap', 1], band: ['white', 4], rail: ['wood', 4] },
  galley: { side: ['red', 0], band: ['gold', 2], rail: ['red', 2] },
  rowboat: { side: ['wood', 3], band: ['white', 5], rail: ['blue', 2] },
  trawler: { side: ['teal', 0], band: ['white', 4], rail: ['wood', 4] },
  whaler: { side: ['wood', 1], band: ['white', 3], rail: ['wood', 4] },
  fluyt: { side: ['wood', 2], band: ['green', 1], rail: ['wood', 5] },
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mix = (a, b, t) => a + (b - a) * t;
/** A threshold from 0 to 1 for each pixel, to lay one shade into the next. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const dither = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
/** A number from 0 to 1, always the same for the same two. */
const chance = (a, b = 0) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };

/** The sheet she's thrown on: a colour and a depth for each pixel. */
class Sheet {
  constructor() {
    this.words = new Uint32Array(CARD_W * CARD_H);
    this.near = new Float32Array(CARD_W * CARD_H).fill(-Infinity);
  }

  /** A pixel in a ramp's shade (a fraction of one, dithered). */
  dot(x, y, ramp, tone, near = Infinity) {
    if (x < 0 || y < 0 || x >= CARD_W || y >= CARD_H) return;
    const at = y * CARD_W + x, r = DAY[ramp];
    if (near < this.near[at]) return;
    this.near[at] = near;
    this.words[at] = word(r[clamp(Math.floor(tone + dither(x, y)), 0, r.length - 1)]);
  }
}

/** A ship on her way to a sheet: where her points fall, and how surfaces, lines and people are put there. */
class Model {
  constructor(plan, sheet, tall) {
    this.sheet = sheet;
    const { stern, stem } = plan.lines, wide = (stem - stern) * SIN + plan.beam * COS;
    this.k = Math.min(88 / wide, 77 / tall, 7); // pixels to a unit: as big as the card has room for, but a boat never as big as a ship
    this.mid = (stern + stem) / 2;
    this.far = plan.length * 4.2;
    this.x0 = CARD_W / 2 + 3;
  }

  /** Where a point of hers falls: x, y on the picture and how near it is. */
  at([s, o, y]) {
    const a = s - this.mid, near = a * COS - o * SIN, k = (this.k * this.far) / (this.far - near);
    return [this.x0 - (a * SIN + o * COS) * k, AFLOAT - (y * UP - near * OVER) * k, near];
  }

  /** A curved surface, `p(u, v)` its points for u and v from 0 to 1 and `paint(u, v, light)` what each is painted, a ramp and a shade (or null for a gap), by how squarely it faces the sun. */
  skin(p, paint, lift = 0) {
    const corners = [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5], [0.5, 0], [0.5, 1]].map(([u, v]) => this.at(p(u, v)));
    const span = Math.hypot(...[0, 1].map((j) => Math.max(...corners.map((c) => c[j])) - Math.min(...corners.map((c) => c[j]))));
    const n = Math.max(3, Math.ceil(span * 1.8)), e = 0.01;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const u = i / n, v = j / n, here = p(u, v), a = p(Math.min(1, u + e), v), b = p(Math.max(0, u - e), v), c = p(u, Math.min(1, v + e)), d = p(u, Math.max(0, v - e));
      const U = a.map((q, m) => q - b[m]), V = c.map((q, m) => q - d[m]);
      const N = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]], len = Math.hypot(...N) || 1;
      const toward = N[0] * COS - N[1] * SIN + N[2] * OVER < 0 ? -1 : 1; // (whichever side of it is seen)
      const light = (toward * (N[0] * SUN[0] + N[1] * SUN[1] + N[2] * SUN[2])) / len;
      const col = paint(u, v, light);
      if (!col) continue;
      const [x, y, near] = this.at(here);
      this.sheet.dot(Math.floor(x), Math.floor(y), col[0], col[1], near + lift);
    }
  }

  /** A spar or a rope from one point to another, `thick` pixels through, sagging by `sag`. */
  line(a, b, ramp, tone, thick = 1, lift = 0.4, sag = 0) {
    const [p, q] = [this.at(a), this.at(b)], n = Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) * 1.5) + 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = mix(p[0], q[0], t), y = mix(p[1], q[1], t) + sag * 4 * t * (1 - t), near = mix(p[2], q[2], t) + lift;
      for (let k = 0; k < thick; k++) this.sheet.dot(Math.floor(x) + (Math.abs(p[0] - q[0]) < Math.abs(p[1] - q[1]) ? k : 0), Math.floor(y) + (Math.abs(p[0] - q[0]) < Math.abs(p[1] - q[1]) ? 0 : k), ramp, tone - (k === thick - 1 && thick > 1 ? 1 : 0), near);
    }
  }

  /** One of her people standing at a place, from the knees or the waist up. */
  man(at, n) {
    const [x, y, near] = this.at(at), X = Math.floor(x), Y = Math.floor(y), hats = [['blue', 1], ['red', 1], ['canvas', 2], ['wood', 1]], skin = ['skin', 1 + Math.floor(chance(n, 3) * 4)];
    const rows = [[hats[Math.floor(chance(n) * 4)], 1], [skin, 1], [['blue', 2], 1.5], [['white', 4], 1], [['blue', 2], 1]];
    rows.forEach(([[ramp, tone], half], j) => { for (let i = -Math.floor(half); i <= Math.floor(half); i++) if (half !== 1 || i < 1) this.sheet.dot(X + i, Y - 4 + j, ramp, tone, near + 0.6); });
  }
}

/** The day about her: sky, a few clouds, and the sea with the light on it. */
function layDay(sheet, seed) {
  for (let y = 0; y < CARD_H; y++) for (let x = 0; x < CARD_W; x++) {
    const tone = y < HORIZON ? 2.8 + (y / HORIZON) * 2.4 : 2.9 - ((y - HORIZON) / (CARD_H - HORIZON)) * 1.6, whole = Math.floor(tone);
    sheet.dot(x, y, 'sea', whole + clamp((tone - whole - 0.72) / 0.28, 0, 0.99), -Infinity); // (flat bands, laid one into the next only where they meet)
  }
  for (let n = 0; n < 5; n++) {
    const cx = chance(seed, n) * CARD_W, cy = 12 + chance(seed + 1, n) * 40, long = 9 + chance(seed + 2, n) * 13;
    for (let b = 0; b < 6; b++) {
      const x0 = cx + (chance(n, b) - 0.5) * long * 1.5, r = 2 + chance(b, n) * 4.5;
      for (let j = -r; j <= 1; j++) for (let i = -r * 1.5; i <= r * 1.5; i++) if ((i / 1.5) ** 2 + j * j < r * r) sheet.dot(Math.round(x0 + i), Math.round(cy + j), 'white', 4 + (j < -r * 0.3 ? 1 : 0), -Infinity);
    }
  }
  for (let y = HORIZON + 1; y < CARD_H; y++) for (let n = 0; n < 4; n++) {
    const near = (y - HORIZON) / (CARD_H - HORIZON), x0 = Math.floor(chance(y, n + seed) * CARD_W);
    if (chance(y, n + 9) < 0.55) for (let i = 0; i < 2 + near * 7; i++) sheet.dot(x0 + i, y, 'sea', n % 2 ? 1 + near * 0 : 4, -Infinity);
  }
}

/** A square sail on a mast at `s`: its head at `top` and foot at `foot`, each so wide, bellied out ahead of her. */
function setSquare(m, s, top, foot, head, base, ramp, tone, belly = 0.24) {
  const p = (u, v) => { // v from the head down
    const half = mix(head, base, v), y = mix(top, foot, v) + Math.sin(Math.PI * u) * v * 0.5;
    return [s + 0.5 + Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.12 + v * 0.8)) * (top - foot) * belly, (u * 2 - 1) * half, y];
  };
  m.skin(p, (u, v, light) => (Math.abs((u * 5) % 1) < 0.09 && v > 0.04 ? [ramp, tone + light * 1.5 - 1] : [ramp, tone + light * 2.1 - 0.35]));
  m.line([s + 0.6, -head * 1.12, top + 0.15], [s + 0.6, head * 1.12, top + 0.15], 'wood', 1, 1, 1);
}

/** A sail with three corners (or four, `peak`), filled out to leeward. */
function setFore(m, [a, b, c, peak], ramp, tone, belly) {
  const p = (u, v) => {
    const edge = (P, Q, t) => P.map((q, j) => mix(q, Q[j], t));
    const l = edge(a, b, v), r = edge(peak ?? a, c, v), at = edge(l, r, u);
    at[1] += Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) * belly;
    return at;
  };
  m.skin(p, (u, v, light) => (Math.abs((v * 4) % 1) < 0.07 ? [ramp, tone + light * 1.4 - 1] : [ramp, tone + light * 2 - 0.2]));
}

/** Her hull and all that's on it. `T`, how high her side is amidships. */
function buildHull(m, plan, kind, T, gone) {
  const { stern, stem } = plan.lines, L = stem - stern, look = PAINT[kind], open = plan.open, bold = plan.masts.length ? 1 : 0.6;
  const { quarterdeck: qd, forecastle: fc } = plan.deck;
  const raised = (s) => (qd !== null && s < qd ? 1 : 0) * T * 0.3 + (fc !== null && s > fc ? 1 : 0) * T * 0.2;
  const sheer = (s) => { const t = (s - m.mid) / (L / 2); return T * (1 + bold * (t > 0 ? 0.26 : 0.2) * t * t); };
  const rail = (s) => sheer(s) + raised(s);
  /** A point of her side: `u` from her stern to her stem, `v` from the water up to her rail; `d` −1 to port. */
  const side = (d) => (u, v) => {
    const s0 = mix(stern, stem, u), fore = clamp((s0 - (stem - L * 0.3)) / (L * 0.3), 0, 1);
    const half = plan.halfWidth(Math.min(s0, stem - 0.01)) * mix(0.84, 1, Math.min(1, v * 1.7)) * (1 - fore * (1 - v) * 0.4);
    return [s0 - (1 - v) * fore * L * 0.05, d * half, v * rail(s0)];
  };
  const rows = look.rows ?? 1, guns = plan.guns.map((g) => g.x ?? g);
  for (const d of [1, -1]) m.skin(side(d), (u, v, light) => {
    const s = mix(stern, stem, u), y = (v * rail(s)) / sheer(s);
    if (d > 0) return ['wood', 2 + light]; // (the inside of her far side)
    if (v > 0.965) return [look.rail[0], look.rail[1] + light];
    if (y < 0.09) return ['wood', 0.4];
    if (open || plan.bowGuns.length && !plan.masts.length) return y > 0.62 && y < 0.8 ? [look.band[0], look.band[1] + light * 0.8 - 0.4] : [look.side[0], look.side[1] + light * 1.6 - (Math.abs((y * 6) % 1) < 0.16 ? 1 : 0)];
    const banded = rows > 1 ? (y > 0.3 && y < 0.5) || (y > 0.62 && y < 0.82) : y > 0.5 && y < 0.76;
    if (banded) return [look.band[0], look.band[1] + light * 0.9 - 0.4];
    return [look.side[0], look.side[1] + (light > 0.45 ? 0.6 : 0)];
  });
  // Her decks, each a step up from the last, with a bulwark round it.
  const deckAt = (s) => rail(s) - (open ? T * 0.55 : Math.min(1.1, T * 0.3));
  m.skin((u, v) => { const s = mix(stern + 0.2, stem - L * 0.03, u); return [s, (v * 2 - 1) * plan.halfWidth(s) * 0.93, deckAt(s)]; }, (u, v, light) => ['wood', 3.2 + light - (Math.abs((v * 9) % 1) < 0.16 ? 0.9 : 0)]);
  for (const s of [qd, fc]) if (s !== null) m.skin((u, v) => [s, (u * 2 - 1) * plan.halfWidth(s) * 0.95, mix(deckAt(s - (s === qd ? -0.1 : 0.1)), rail(s + (s === qd ? -0.1 : 0.1)), v)], () => ['wood', 1.2]);
  // Guns run out through their ports, a lid over each; an empty port for one that's gone.
  const put = (s, y, gun) => {
    const o = -plan.halfWidth(s) * 1.01, r = Math.max(0.42, T * 0.085), at = y * sheer(s);
    m.skin((u, v) => [s + (u * 2 - 1) * r * 1.1, o, at + (v * 2 - 1) * r], () => ['ink', 0], 0.5);
    m.skin((u, v) => [s + (u * 2 - 1) * r * 1.1, o - v * r * 1.5, at + r + v * r * 0.5], () => ['red', 1.4], 0.6);
    if (gun) { m.line([s, o, at], [s, o - T * 0.3, at], 'iron', 1, 2, 0.8); m.line([s, o - T * 0.27, at], [s, o - T * 0.31, at], 'iron', 3, 2, 0.9); }
  };
  guns.forEach((s, k) => { put(s, rows > 1 ? 0.72 : 0.63, !gone.has(k)); });
  if (rows > 1) guns.forEach((s) => put(s, 0.4, true));
  for (const g of plan.bowGuns) {
    if (plan.mortar) {
      m.skin((u, v) => [g.x + Math.cos(u * 7) * 1.2, g.y + Math.sin(u * 7) * 1.2, deckAt(g.x) + v * 1.9], (u, v, light) => ['iron', 1 + light * 2], 0.6);
      continue;
    }
    const y = deckAt(g.x) + T * 0.34, big = g.weight !== 'light';
    m.line([g.x - 1.6, g.y, y], [Math.max(g.x + (big ? 2.4 : 1.4), stem * 0.98), g.y, y], 'iron', 2, big ? 3 : 2, 1.5);
  }
  // Her stem, and what's carried on it.
  m.line([stem - L * 0.05, 0, 0], [stem, 0, rail(stem)], 'wood', 1, 2, 0.5);
  if (plan.masts.length) {
    m.line([stem - 0.3, 0, rail(stem) * 0.72], [stem + L * 0.055, 0, rail(stem) * 1.02], 'gold', 2, 2, 0.8);
    m.line([stem + L * 0.05, 0, rail(stem) * 1.0], [stem + L * 0.05, 0, rail(stem) * 1.16], 'gold', 3, 2, 0.9);
  }
  return { rail, deckAt, side: side(-1) };
}

/** Everything she carries aloft: `T` her side's height, `short` which of her masts are only jury rigs. */
function rigShip(m, plan, { rail, deckAt }, ramp, tone, short) {
  const { stern, stem } = plan.lines, L = stem - stern, tops = [];
  const sprit = [stem + L * (plan.rig === 'fore' ? 0.3 : 0.24), 0, rail(stem) + L * 0.11];
  if (plan.masts.length && plan.rig !== 'lateen') m.line([stem - L * 0.1, 0, rail(stem) - 0.3], sprit, 'wood', 3, 2, 0.6);
  const order = [...plan.masts.keys()].sort((a, b) => plan.masts[a].x - plan.masts[b].x);
  for (const k of order) {
    const { x, yard } = plan.masts[k], base = deckAt(x), jury = short.has(k) ? 0.58 : 1;
    if (plan.rig === 'square') {
      const H = (yard * 3.7 + 1) * jury, y = (f) => base + H * f;
      m.line([x, 0, base], [x, 0, y(1)], 'wood', 3, 2);
      if (jury < 1) setSquare(m, x, y(0.9), y(0.25), yard * 0.6, yard * 0.75, ramp, tone);
      else {
        setSquare(m, x, y(0.4), y(0.12), yard * 0.98, yard * 1.02, ramp, tone);
        setSquare(m, x, y(0.7), y(0.42), yard * 0.72, yard * 0.95, ramp, tone);
        setSquare(m, x, y(0.92), y(0.72), yard * 0.5, yard * 0.68, ramp, tone);
      }
      for (const o of [-1, 1]) for (const back of [0.5, 1.6]) m.line([x - back, o * plan.halfWidth(x) * 0.98, rail(x)], [x, 0, y(0.55)], 'wood', 0, 1, -0.3);
      tops.push([x, 0, y(1)]);
    } else if (plan.rig === 'fore') {
      const main = k === order.at(-1), H = L * (main ? 0.98 : 0.62) * jury, aft = x - L * (main ? 0.46 : 0.26), out = L * 0.13;
      m.line([x, 0, base], [x, 0, base + H], 'wood', 3, 2);
      setFore(m, [[x - 0.3, 0, base + H * 0.66], [x - 0.3, 0, base + H * 0.14], [aft, out, base + H * 0.12], [mix(x, aft, 0.72), out * 0.8, base + H * 0.96]], ramp, tone, 1.1);
      m.line([x, 0, base + H * 0.12], [aft, out, base + H * 0.1], 'wood', 2, 1, 0.8);
      if (main) {
        setSquare(m, x, base + H * 0.98, base + H * 0.76, L * 0.13, L * 0.17, ramp, tone);
        setFore(m, [[x, 0, base + H * 0.74], [stem, 0, rail(stem) + 0.6], [x + L * 0.05, L * 0.03, base + H * 0.16]], ramp, tone, 0.9);
        setFore(m, [[x + 0.3, 0, base + H * 0.86], sprit, [stem - L * 0.12, L * 0.05, rail(stem) + L * 0.05]], ramp, tone + 0.3, 1.2);
      }
      for (const o of [-1, 1]) m.line([x - 0.6, o * plan.halfWidth(x) * 0.98, rail(x)], [x, 0, base + H * 0.66], 'wood', 0, 1, -0.3);
      tops.push([x, 0, base + H]);
    } else {
      const H = L * 0.62 * jury;
      m.line([x, 0, base], [x, 0, base + H], 'wood', 3, 2);
      const low = [x + L * 0.3, -0.6, base + H * 0.12], high = [x - L * 0.3, 1.4, base + H * 1.5];
      setFore(m, [high, low, [x - L * 0.34, 2.6, base + H * 0.14]], ramp, tone, 1.8);
      m.line(low, high, 'wood', 2, 1, 1.2);
      tops.push([x, 0, base + H]);
    }
  }
  if (plan.rig === 'square') {
    const front = plan.masts[order.at(-1)], H = front.yard * 3.7 + 1, b = deckAt(front.x), clew = (f) => [mix(front.x, stem, 0.55 + f * 0.2), L * 0.05, rail(stem) + 1 + f];
    setFore(m, [[front.x + 0.5, 0, b + H * 0.82], sprit, clew(0.8)], ramp, tone + 0.3, 1.2);
    setFore(m, [[front.x + 0.5, 0, b + H * 0.55], [stem, 0, rail(stem) + 0.8], clew(0)], ramp, tone, 1);
    // A ship's mizzen has her driver, besides.
    if (plan.masts.length > 2) { const z = plan.masts[order[0]], d = deckAt(z.x), h = z.yard * 3.7; setFore(m, [[z.x - 0.3, 0, d + h * 0.36], [z.x - 0.3, 0, d + h * 0.1], [stern - L * 0.04, 1.6, d + h * 0.1], [stern + L * 0.02, 1.4, d + h * 0.46]], ramp, tone, 0.9); }
  }
  // Her pennant from the tallest of them, streaming ahead of her with the wind behind, and her ensign aft.
  const high = tops.sort((a, b) => b[2] - a[2])[0];
  if (high) m.skin((u, v) => [high[0] + u * L * 0.24, Math.sin(u * 6) * 0.5, high[2] - 0.2 - v * mix(1.3, 0.2, u) - u * 0.6], (u) => (u < 0.25 ? ['white', 5] : ['red', 2]), 0.5);
}

/** Her oars, all out together, and the water stirred at each blade. */
function shipOars(m, plan, { rail }, T) {
  for (const { x } of (plan.benches ?? []).filter((b) => (b.side ?? b.y) < 0)) {
    const o = -plan.halfWidth(x), reach = Math.min(plan.beam * 0.95, 4.4);
    m.line([x, o * 0.95, rail(x) * 0.86], [x + reach * 0.35, o - reach, 0.1], 'wood', 4, 1, 1);
    m.line([x + reach * 0.27, o - reach * 0.8, T * 0.16], [x + reach * 0.35, o - reach, 0.05], 'wood', 5, 2, 1.1);
    for (let i = 0; i < 3; i++) m.sheet.dot(...m.at([x + reach * 0.35 + i * 0.3, o - reach - i * 0.2, 0]).slice(0, 2).map(Math.floor), 'foam', 2, Infinity);
  }
}

/** The water she throws aside: white at her stem and along her side, spreading as it goes aft, over her reflection. */
function layWake(m, side, L) {
  const { sheet } = m;
  // What's above the water shows darkly in it.
  for (let x = 0; x < CARD_W; x++) {
    let foot = -1;
    for (let y = CARD_H - 1; y > HORIZON; y--) if (sheet.near[y * CARD_W + x] > -Infinity && sheet.near[y * CARD_W + x] < Infinity) { foot = y; break; }
    if (foot > 0) for (let j = 1; j < 7; j++) if ((x + j) % 3 || j < 3) sheet.dot(x, foot + j, 'sea', j < 3 ? 0 : 1, -Infinity);
  }
  for (let i = 0; i < 700; i++) {
    const u = 1 - chance(i, 1) ** 1.5 * 0.95, aft = 1 - u, out = chance(i, 2) ** 2 * (0.3 + aft * L * 0.1), [s, o] = side(u, 0), [x, y] = m.at([s, o - out, 0.12 + (aft < 0.12 ? chance(i, 4) * L * 0.045 : 0)]);
    if (chance(i, 3) > aft * 0.75) sheet.dot(Math.floor(x), Math.floor(y), 'foam', 1 + chance(i, 5) * 1.4);
  }
}

/** The picture of a ship of this design (hurt or whole) as an array of colours, `CARD_W` by `CARD_H`. */
export function paintCard(design) {
  const { plan } = deriveStats(fit(designOf(design.hull, design))), T = plan.masts.length ? plan.top * 0.95 : plan.open ? 1.15 : 2.1;
  const yard = Math.max(0, ...plan.masts.map((k) => k.yard)), L = plan.length;
  const tall = !plan.masts.length ? L * 0.5 : T + (plan.rig === 'square' ? yard * 3.7 + 2.5 : plan.rig === 'fore' ? L : L * 0.95);
  const sheet = new Sheet(), m = new Model(plan, sheet, tall), { guns = [], masts = [] } = design.hurt ?? {};
  layDay(sheet, design.name ? [...design.name].reduce((n, c) => n + c.charCodeAt(0), 0) % 50 : L);
  const built = buildHull(m, plan, design.hull, T, new Set(guns.filter((g) => g < plan.guns.length)));
  const [ramp, tone] = plan.canvas ? [plan.canvas, 2.4] : ['canvas', 1.9];
  rigShip(m, plan, built, ramp, tone, new Set(masts));
  shipOars(m, plan, built, T);
  // Some of her people, about her deck.
  const many = plan.open ? 3 : clamp(Math.round(L / 4), 3, 9);
  for (let n = 0; n < many; n++) { const s = mix(plan.lines.stern + L * 0.1, plan.lines.stem - L * 0.22, (n + 0.5) / many); m.man([s, (chance(n, L) - 0.7) * plan.halfWidth(s), built.deckAt(s) + (plan.open ? 0.3 : 0.4)], n + L); }
  layWake(m, built.side, L);
  return sheet.words;
}

const PICTURES = new Map();
let paper = null;
/** The picture of a ship of this design as an image for the page, made once: the same ship, the same picture. */
export function shipCard(design) {
  const { hull, extra, guns, gunWeight, mortar, name, hurt } = design, key = JSON.stringify([hull, extra, guns, gunWeight, mortar, name, hurt?.guns, hurt?.masts]);
  if (!PICTURES.has(key)) {
    paper ??= freshContext(CARD_W, CARD_H);
    if (!paper) return ''; // (no room to paint it: left till it's next wanted)
    paper.putImageData(new ImageData(new Uint8ClampedArray(paintCard(design).buffer), CARD_W, CARD_H), 0, 0);
    PICTURES.set(key, paper.canvas.toDataURL());
  }
  return PICTURES.get(key);
}
