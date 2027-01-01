// Paints a port's town (its plan in ports.js, and what stands on it house by house in `barbary.js`, `knights.js` for Malta's or `garrison.js` for Gibraltar's, `provence.js` for Toulon's, `ottoman.js` for Constantinople's): the light, the tilt, the shadows, the courses of the stone, and where its people may walk. It's kept not as a picture but as
// the number of each pixel's colour, a byte apiece, in squares with the empty ones left out (about 2 MB for Tripoli, against 32), and read out into the land's own tiles as they're painted (land.js). The numbers say
// nothing of the light, so one painting does for day and night. It takes some seconds, so it's done by a hand below (`townWorker.js`), or here between frames where there's none to be had.
// `node lab/town-check.mjs` proves it sound.

import { OF, townOf as barbary } from './barbary.js';
import { townOf as garrison } from './garrison.js';
import { townOf as maltese } from './knights.js';
import { townOf as farms } from './farms.js';
import { townOf as outworks } from './outworks.js';
import { townOf as provencal } from './provence.js';
import { townOf as ottoman } from './ottoman.js';
import { Packed, scratch } from './packed.js';
import { ART_UNIT as U, hash } from './pixels.js';
import { RAMPS, SHADE, paletteEpoch } from './palette.js';
import { asleep, onSleep } from './awake.js';
import { inBox } from './util.js';

/** What stands in a town, by the `style` of its plan: the Barbary Coast's, unless it says. */
const townOf = (plan) => ({ maltese, garrison, provencal, ottoman, bosphorus: ottoman, outworks, farms }[plan.style] ?? barbary)(plan);

const ISO = 0.35, CAST = 0.45, SX = -0.6, SY = -0.8; // as land.js has them
const CLOTHS = ['red', 'blue', 'tan', 'gold', 'green'];
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const SQUARE = 128;             // pixels a side of the squares it's kept in, and rows it's painted at a time
const STRIDE = 16;              // ...and pixels of a row looked over at a time for the open ground about it: fewer than the least square that's marked open has
const CAST_ON = 1;              // the number of a pixel where nothing stands but a shadow falls
/** How far up an arch reaches, `u` units from the middle of it: `half` its breadth, springing `foot` rows up and rising `rise` more. Below nothing beyond its side. */
const arch = (u, half, foot, rise) => (Math.abs(u) < half ? foot + rise * Math.sqrt(1 - (u / half) ** 2) : -1);
/**
 * What a gate shows on the front and back of it, by the look of it, at `u` units from its middle and `f` rows up from its foot: a ramp and a tone, or null for plain wall. The arch must end well below the roof, with stone
 * enough over it to carry what's there, or the gate looks as if its top had been sawn off.
 */
const GATEWAYS = {
  // Tripoli's: a round arch of red and pale stones by turns, a pale course over it, and the battlements above.
  gate(u, f, ramp, base) {
    if (f < arch(u, 1.15, 5, 3.4)) return ['ink', f < 3 ? 1 : 0];
    if (f < arch(u, 1.7, 5.4, 5)) return Math.floor(f < 6 ? f / 2 : Math.atan2(f - 5, u * 5.5) * 2.6 + 9) % 2 ? ['stone', 4] : [ramp, 5];
    return f === 11 || f === 12 ? [ramp, base + 1.2] : null;
  },
  // Malta's: a great arch in a frame of pale stone between flat pillars, a cornice right across, and over it a pediment, where the knights' arms hang (`ARMS` in knights.js).
  portal(u, f, ramp, base) {
    const a = Math.abs(u);
    if (f < arch(u, 1.45, 6, 3.8)) return ['ink', f < 3 ? 1 : 0];
    if (f < arch(u, 2.1, 6.4, 5.8)) return [ramp, base + (f > 11 && a < 0.4 ? 2 : 1.2)];
    if (f === 13 || f === 14) return [ramp, base + 1.5];
    return f < 13 && ((a > 2.7 && a < 3.4) || (a > 4.5 && a < 5.2)) ? [ramp, base + 0.9] : null;
  },
  // Gibraltar's: a low round arch of squared stones, a plain course over it, and the king's arms carved on the stone in the middle of the parapet.
  sallyport(u, f, ramp, base) {
    const a = Math.abs(u);
    if (f < arch(u, 1.3, 4, 3.2)) return ['ink', f < 3 ? 1 : 0];
    if (f < arch(u, 2.3, 4.6, 5)) return [ramp, base + (Math.floor(f < 5 ? f / 2 : Math.atan2(f - 4, u * 5.5) * 2.4 + 9) % 2 ? 1.4 : 0.5)];
    if (f === 11) return [ramp, base + 1.4];
    return a < 0.9 && f > 12 && f < 17 ? (a < 0.5 && f > 12 && f < 16 ? ['gold', 1] : [ramp, base + 1.6]) : null;
  },
  // Toulon's: an arch between pairs of rusticated pillars, a deep cornice, and a tall attic over the middle with the King's sun chipped off it and nothing yet put in its place.
  porte(u, f, ramp, base) {
    const a = Math.abs(u);
    if (f < arch(u, 1.3, 6, 3.4)) return ['ink', f < 3 ? 1 : 0];
    if (f === 12 || f === 13) return [ramp, base + 1.5 - (f === 12 ? 1.8 : 0)];
    if (f < 12) return a > 1.8 && (a < 2.5 || (a > 3 && a < 3.8)) ? [ramp, base + (f % 3 ? 1.1 : -0.4)] : f < arch(u, 1.8, 6.4, 4.6) ? [ramp, base + 1.2] : null;
    return a < 1 && f > 14 && f < 18 ? [ramp, base - 0.9] : null;
  },
};
/**
 * What Constantinople's walls show, by the look of them (`ottoman.js`), at a pixel of one: `c` pixels along it from the middle of whatever it's of, `t` rows down from the top of its `tall` ones and `f` up from its foot, `ramp` and `base` what the wall
 * is. A ramp and a tone, or null for plain wall. `p` is what stands there, and `low`, whether it stands on the ground.
 */
const FRONTS = {
  // A mosque's: pale stone, a cornice, and round-headed windows in two rows, the upper small.
  kulliye(c, t, f, tall, ramp, base) {
    const n = mod(c, 8) - 3, a = Math.abs(n);
    if (t === 1) return [ramp, base + 1.1];
    if (t === 2) return [ramp, base - 0.6];
    return (tall > 9 && t > 3 && t < 7 && a < (t === 4 ? 1 : 2)) || (f > 1 && f < 6 && a < (f === 5 ? 1 : 2)) ? ['ink', (t > 3 && t < 6) || f > 3 ? 0 : 1] : null;
  },
  // The drum of a dome: windows all round it, close together.
  drum(c, t, f, tall, ramp, base, i) { return t === 1 ? [ramp, base + 1] : t < 5 && i % 4 < 2 ? ['ink', 1] : null; },
  // An arcade: pointed arches on thin columns, dark within.
  revak(c, t, f, tall, ramp, base, i) { const n = i % 7; return t < 3 ? [ramp, base + (t === 1 ? 1 : 0.2)] : n && !(t === 3 && n !== 3 && n !== 4) && !(t === 4 && (n === 1 || n === 6)) ? ['ink', t < 6 ? 0 : 1] : [ramp, base + 0.8]; },
  // Shops under low arches.
  arcade(c, t, f, tall, ramp, base) { const n = mod(c, 9) - 4; return t === 1 ? [ramp, base + 1] : f < arch(n / U, 0.6, 3, 2.4) ? ['ink', f < 2 ? 1 : 0] : null; },
  // A wall with a grating in each of its windows, to see the garden through.
  grille(c, t, f, tall, ramp, base) { const n = mod(c, 9); return t === 1 ? [ramp, base + 1.2] : f > 0 && n > 1 && n < 7 ? (n % 2 ? ['iron', 1] : ['fern', 2]) : null; },
  // Stone and red brick by turns, as the emperors built and the Turks after them.
  banded(c, t, f, tall, ramp, base, i, j) {
    if (t === 1) return [ramp, base + 0.9];
    if (tall > 9 && f % 5 > 2) return ['tile', f % 5 === 3 ? 2 : 3];
    const n = Math.floor(f / 5), h = hash(Math.floor((i + n * 3) / 6), n, 47);
    return f > 6 && f < 10 && i % 13 === 6 ? ['ink', 0] : [ramp, base + (h < 0.2 ? -0.8 : h < 0.35 ? 0.6 : 0)];
  },
  plain(c, t, f, tall, ramp, base) { return t === 1 ? [ramp, base + 0.9] : null; },
  // A great door: a tall niche hung with stalactites, a little arch at the foot of it, and a gilt line of writing over it.
  kapu(c, t, f, tall, ramp, base) {
    const a = Math.abs(c);
    if (t === 1) return [ramp, base + 1.2];
    if (f < arch(c / U, 0.62, 4, 3)) return ['ink', f < 3 ? 1 : 0];
    if (f < arch(c / U, 1.25, 7, 6) && f < tall - 2) return a + (f % 2) & 1 && f > 8 ? [ramp, base - 1.8] : [ramp, base - 0.8];
    return f === tall - 3 && a < 7 ? ['gold', 1] : null;
  },
  // The Imperial Gate: a great block of marble with a dark deep arch, writing over it in gold, and a niche on either side.
  imperial(c, t, f, tall, ramp, base) {
    const a = Math.abs(c);
    if (t < 3) return [ramp, base + (t === 1 ? 1.2 : 0.3)];
    if (f < arch(c / U, 1.35, 8, 4.6)) return ['ink', f < 4 ? 1 : 0];
    if (f < arch(c / U, 1.75, 8.6, 6.4)) return [ramp, base + 1.2];
    if (t > 4 && t < 7 && a < 9) return t === 5 && a % 3 ? ['gold', 2] : ['fern', 1];
    return a > 14 && a < 20 && f < 9 && f > 1 ? (f === 8 && (a === 15 || a === 19) ? null : [ramp, base - 1.7]) : null;
  },
  // A pavilion: all windows, between thin painted posts, in the shadow of its eaves.
  kiosk(c, t, f, tall, ramp, base) { const n = mod(c, 5); return t < 3 ? [ramp, 0] : f < 2 ? ['lime', f ? 4 : 2] : n === 0 || t === 5 ? [ramp, base + 0.6] : ['ink', t < 7 ? 0 : 1]; },
  // A wooden house: deep shadow under the eaves, the upper floor all windows, some behind a lattice, hung out over a plain floor below with a door in it.
  konak(c, t, f, tall, ramp, base, i, j, p) {
    const wide = Math.max(6, Math.round(p.w * U)), x = Math.floor(p.u * U), n = mod(x, 4), k = Math.floor(x / 4), up = Math.min(6, Math.max(4, tall - 5));
    if (t === 1) return [ramp, Math.max(0, base - 2)];
    if (t <= up) { if (t > 2 && t < 6 && n && n < 3 && x > 0 && x < wide - 1) return hash(k, p.k, 7) < 0.3 ? ['wood', (n + t) % 2 ? 3 : 1] : t === 5 ? ['white', 4] : ['ink', t === 3 ? 0 : 1]; return [ramp, base + 0.5]; }
    if (t === up + 1) return [ramp, Math.max(0, base - 1.8)];
    if (f < 4 && Math.abs(x - wide * (0.25 + hash(p.k, 3, 8) * 0.5)) < 1.6) return ['wood', f === 3 ? 2 : 0];
    return hash(p.k, 5, 8) < 0.55 ? ['schist', 3.4 - (f === 0 ? 1 : 0)] : [ramp, base - 0.2];
  },
  // One of Galata's: tall and narrow, stone to the eaves on rows of brackets, with iron shutters.
  galata(c, t, f, tall, ramp, base, i, j, p) {
    const x = Math.floor(p.u * U), n = mod(x, 6), k = Math.floor(x / 6);
    if (t === 1) return [ramp, base - 1.4];
    if (t === 2) return x % 2 ? [ramp, base + 1] : [ramp, base - 0.8];
    if (t % 6 === 2) return [ramp, base + 0.7];
    if (f < 4 && n > 1 && n < 5 && hash(k, p.k, 8) < 0.4) return ['wood', n === 3 ? 0 : 1];
    return t % 6 > 3 - (t > 6 ? 0 : 0) && n > 1 && n < 4 && f > 1 ? (hash(k + t - (t % 6), p.k, 7) < 0.25 ? ['iron', 2] : ['ink', 1]) : null;
  },
  // The Sublime Porte: a tall gate of green and gold, its doors standing open, between barred windows.
  sublime(c, t, f, tall, ramp, base) {
    const a = Math.abs(c);
    if (t < 3) return ['gold', t === 1 ? 0 : 2];
    if (f < arch(c / U, 1.5, 7, 3)) return ['ink', f < 3 ? 1 : 0];
    if (a < 11) return [a === 10 || f > 11 ? 'gold' : 'fern', a === 10 || f > 11 ? 1 : 3];
    return f > 2 && f < 9 && a % 6 > 1 ? ['ink', f % 2] : ['lime', 4 - (f ? 0 : 1.5)];
  },
  // The Tower of Galata: rough courses, a ring of round-headed windows under the cap and another lower down, and slits.
  kule(c, t, f, tall, ramp, base, i, j) {
    const n = Math.floor(f / 3), h = hash(Math.floor((i + (n % 2) * 3) / 6), n, 48);
    if (t === 1 || t === 11 || t === 18) return [ramp, base + 1];
    if (t > 3 && t < 9 && i % 6 > 1 && i % 6 < (t === 4 ? 4 : 5)) return ['ink', t < 6 ? 0 : 1];
    if ((t > 12 && t < 16 && i % 9 === 4) || (f > 7 && f < 11 && i % 15 === 7)) return ['ink', 0];
    return h < 0.3 ? [ramp, base + (h < 0.15 ? -0.8 : 0.6)] : null;
  },
  // A square tower: a pair of windows under its cap on each side, and a string course under those.
  justice(c, t, f, tall, ramp, base) { const a = Math.abs(c); return t === 1 || t === 11 ? [ramp, base + 1] : t > 3 && t < 10 && a > 1 && a < 6 && !(t === 4 && (a === 2 || a === 5)) ? ['ink', t < 6 ? 0 : 1] : a < 2 && f > 4 && f < 8 ? ['ink', 1] : null; },
  // The open end of a galley shed, with her stern in it.
  slip(c, t, f, tall, ramp, base) { const a = Math.abs(c); return t === 1 ? [ramp, base + 1] : a > 15 || (t < 4 && a > 12) ? null : f < 6 && a < 8 - (f < 2 ? 3 : 0) ? ['wood', f === 5 ? 5 : f === 4 ? 1 : 3 - a / 5] : ['ink', 0]; },
  // An aqueduct: arch over arch, with the sky through them.
  valens(c, t, f, tall, ramp, base, i) {
    const n = mod(c, 14) - 7;
    if (t === 1 || t === 9) return [ramp, base + 0.9];
    if (f < arch(n / U, 0.75, 4, 3) || (t > 3 && t < 9 && f - (tall - 8) < arch(n / U, 0.7, 2, 2.6))) return ['silt', 1];
    const h = hash(Math.floor(i / 5), Math.floor(f / 3), 49); return h < 0.3 ? [ramp, base + (h < 0.15 ? -0.8 : 0.5)] : null;
  },
};
const mod = (a, n) => ((a % n) + n) % n;
const UP = 56, DOWN = 48;       // rows to the north whose shadows may reach a row, and to the south whose roofs may
const STAND = 64;               // pixels a side of the pieces its trees are looked for in
const BIT = 32;                 // pixels a side of the pieces it's asked in whether there's anything there at all
/** Whether nobody walks about in it: a fortress's outworks, the farms in the country round a town, and the villages over the water from Constantinople. */
const quiet = (plan) => ['outworks', 'farms', 'bosphorus'].includes(plan.style);
const STREET = 3;               // units
const HANDS = { phone: 4, desk: 8 }; // hands at most set to painting a port: a phone, held in the hand, runs hot with more
const LOT = 4;                  // strips given to a hand at a time: fewer, and much of each lot would be worked out again for the next
const WASH = [10, 26, 52, 92];  // what a shadow is on open water: a wash of this over it, as near as may be to what `SHADE` makes of it
/** Where its people may walk (`walk`), a square of `CELL` pixels of art at a time: nowhere a roof or an awning hides the ground, so nobody need be drawn behind one. */
export const CELL = 2, [LANE, DOOR, QUAY, YARD] = [1, 2, 3, 4];
/** Units each stands above the ground. */
export const RISE = { [LANE]: 0, [DOOR]: 0, [QUAY]: 1.7, [YARD]: 0.8 };
/** What's lit by how it leans to the sun. */
const ROUND = new Set(['dome', 'tiles', 'shed', 'sacks', 'leaves', 'rock', 'hedge']);

const BARE = { h: 0, m: null };
/** Whether a point is a fort's, or right by its foot, where the town keeps off, all but the castle's own walls (`keeps`), and the quay its ramp comes down to. */
const kept = (clear, keeps, x, y) => clear.some((p) => (p.causeway ? p.under(x, y) > -0.8 : p.rise(x, y) || p.skirts(x, y) || p.onSteps(x, y, 0.6))) && !keeps(x, y);
/** The same where a harbour is built quays all round (`sheer`): the paving runs right up to the foot of a fort, and so does any wall that runs into it, but nobody leaves goods against it. */
const WALL_CAST = 2.2; // units the shadow reaches of the walls of a battery that's level with the quay, which alone stand up from it
const SLAB = { h: 1.7, m: 'quay', tone: 3 };
const paved = (clear, p, x, y) => {
  if (clear.some((f) => (f.high ? f.under(x, y) > 0.7 : f.holds(x, y) || f.walled(x, y) || f.onSteps(x, y, 0.6)))) return BARE;
  if (p.m === 'wall') return p;
  const q = (p.m === 'quay' && p.h < 2) || p.m === 'park' ? p : SLAB;
  // (A fort's walls throw their shadow on it. They're no part of the town's own picture, so they're asked here.)
  if (clear.some((f) => f.high && f.shades(x, y))) return { ...q, dim: true };
  for (let t = 0.4; t < WALL_CAST; t += 0.5) if (clear.some((f) => !f.high && f.walled(x + SX * t, y + SY * t))) return { ...q, dim: true };
  return q;
};

/** How far each step toward the sun takes a shadow across the picture, and up it. */
const SUNWARD = Array.from({ length: UP }, (_, t) => [Math.round(SX * t), Math.round(SY * t)]), WEST = SUNWARD.map(([x]) => x), NORTH = SUNWARD.map(([, y]) => y);
/** ...and how much higher whatever stands there must be for its shadow to reach back. */
const CLIMB = Array.from({ length: UP }, (_, t) => t / (CAST * U));

/** What stands at a point, the forts let be. (Most points have nothing there at all, so that's asked first.) */
const clearOf = (standing, clear, keeps, sheer) => (x, y) => {
  const p = standing(x, y);
  if (!p.m) return p;
  if (kept(clear, keeps, x, y)) return sheer ? paved(clear, p, x, y) : BARE;
  return sheer && p.m === 'quay' && p.h < 2 && clear.some((f) => f.high && f.shades(x, y)) ? { ...p, dim: true } : p; // (the shadow of a fort that's built up reaches further over a quay than the ground kept clear about it)
};

/** Where a town's picture lies in its land's frame (`x`, `y`, its corner), on whole pixels of art, and its size in them (`W`, `H`). */
export function frameOf(box) {
  const x = 2 * Math.floor(box.x0 / 2), y = 2 * Math.floor(box.y0 / 2);
  return { x, y, W: 11 * Math.ceil((box.x1 - x) / 2), H: 11 * Math.ceil((box.y1 - y) / 2) };
}

/** Paint the whole of a town from its `plan`, a strip at a time (`painterOf`): a generator, so whoever calls it may stop for breath. */
export const paintTown = (plan, clear, done) => painterOf(plan, clear)(done);

/**
 * A painter for the town of a `plan`, keeping off the platforms in `clear` (`Plinth`s): he lays it out once, and may then be asked for any strips of it, in any order, from the first of `strips` to the last. He hands each
 * strip to `done({ from, squares, walk, table })`: the squares of it, null where one's empty, and `table`, the colour each number stands for from 2 up, `[ramp, tone, dim]`, as far as it's got.
 */
export function painterOf(plan, clear) {
  const { standing, open, planted, style, box, keeps } = townOf(plan), { x: X0, y: Y0, W, H } = frameOf(box), WIDE = Math.ceil(W / CELL);
  const at = clearOf(standing, clear, keeps, plan.sheer), trees = planted(X0, Y0, W / U, H / U, ISO).filter((t) => t.up || !kept(clear, keeps, X0 + t.i / U, Y0 + t.j / U)); // (nothing grows up through a fort)
  const table = [], codes = new Map();
  /** The number of a colour. (Asked for every pixel, so it's looked up by the ramp and then a number, never by a name made up on the spot.) */
  const codeOf = (ramp, tone, dim) => {
    let of = codes.get(ramp);
    if (!of) codes.set(ramp, of = []);
    const n = tone * 2 + (dim ? 1 : 0);
    return (of[n] ??= Math.min(255, table.push([ramp, tone, !!dim]) + 1));
  };
  /** A tree's leaves, hiding what's behind and shading what's under. */
  const hides = (t, i, j) => Math.abs(t.i - i) < (t.wide ? t.wide + 3 : 9) && j < t.j + 3 && j > t.j - (t.wide ? t.high + 4 : 34);
  // (There may be thousands of them, so they're looked for a stand at a time: those whose feet lie in the same piece of the picture, or the next.)
  const stands = new Map(), standOf = (v) => Math.floor(v / STAND);
  for (const t of trees) for (let b = standOf(t.j - (t.wide ? t.high + 4 : 34)); b <= standOf(t.j + 3); b++) for (let a = standOf(t.i - (t.wide ? t.wide + 3 : 9)); a <= standOf(t.i + (t.wide ? t.wide + 3 : 9)); a++) { const n = b * 4096 + a; if (!stands.has(n)) stands.set(n, []); stands.get(n).push(t); }
  const under = (i, j) => !!stands.get(standOf(j) * 4096 + standOf(i))?.some((t) => hides(t, i, j));

  /** What the ground is to walk on at a pixel of the picture: nothing (0) where something hides it, or there's no room to stand. */
  function footing(i, j, row) {
    const p = row(j).at[i], kind = p.m === 'lane' ? LANE : p.m === 'quay' && p.h < 2 ? QUAY : p.m === 'yard' && p.h ? YARD : 0;
    if (!kind || under(i, j)) return 0;
    const lift = Math.round(p.h * ISO * U);
    for (const side of [-1, 1]) if (row(j).at[i + side]?.m !== p.m) return 0;
    for (let t = 1; t < DOWN; t++) if (Math.round(row(j + t).high[i] * ISO * U) >= t + lift) return 0;
    // Right under a house's wall there's a door to go in at.
    return kind === LANE && j > 3 && (row(j - 3).at[i].m === 'house' || row(j - 3).at[i].look === 'shutters') ? DOOR : kind;
  }


  /** One strip of the picture, rows `a` to `b`, a pixel to a byte: the number of its colour (`codeOf`), `CAST_ON` where only the shadow of something lies, or 0. `row(j)` gives a row of what stands there. */
  function* strip(a, b, row) {
    const im = new Uint8Array(W * (b - a));
    const from = Math.max(0, a - UP), across = Math.ceil(W / BIT), peaks = new Float32Array(across * Math.ceil((b + DOWN - from) / BIT));
    const tops = new Float32Array(W * (b + DOWN - from)); // (how high it stands, row by row, for all the rows a shadow may come from; and the highest of it in each piece `BIT` pixels a side, and then in those any shadow on that piece may come from)
    for (let j = from; j < b + DOWN; j++) { const { cast, tall } = row(j), n = Math.floor((j - from) / BIT) * across; tops.set(cast, (j - from) * W); for (let k = 0; k < across; k++) if (tall[k] > peaks[n + k]) peaks[n + k] = tall[k]; }
    const over = peaks.map((_, n) => { let most = 0; for (let v = 0; v <= 2; v++) for (let u = 0; u <= Math.min(2, n % across); u++) most = Math.max(most, peaks[n - v * across - u] ?? 0); return most; });
    const topAt = (i, j) => over[Math.floor((j - from) / BIT) * across + Math.floor(i / BIT)];
    // (Asked of nearly every pixel, and up to `UP` more looked at for each, so the steps toward the sun are reckoned beforehand, as how far back in `tops` each lies.)
    const steps = SUNWARD.map(([x, y]) => y * W + x);
    const shaded = (i, j, up) => {
      const top = topAt(i, j), here = (j - from) * W + i, sky = up + 0.15;
      for (let t = 1; t < UP; t++) {
        const over = sky + CLIMB[t];
        if (over > top || i + WEST[t] < 0 || j + NORTH[t] < 0) return false;
        if (tops[here + steps[t]] > over) return true;
      }
      return false;
    };
    const put = (i, j, ramp, tone, dim) => {
      if (j < a || j >= b || i < 0 || i >= W) return;
      im[(j - a) * W + i] = codeOf(ramp, Math.max(0, Math.min(RAMPS[ramp].length - 1, Math.round(tone))), dim);
    };
    const high = (i, j) => row(Math.max(0, j)).high[Math.max(0, Math.min(W - 1, i))];
    /** Which way a wall looks, by where the higher ground lies about its foot: from -1, square to the west and so toward the sun, to 1, away from it. */
    const looks = (i, j, mid) => {
      let x = 0, y = 0;
      for (let n = -6; n <= 6; n += 2) for (let m = -6; m <= 6; m += 2) if (high(i + m, j + n) > mid) { x -= m; y -= n; }
      return x / (Math.hypot(x, y) || 1);
    };
    /** How squarely what's round faces the sun at a point: 0 as level ground does, below it turned away. */
    const sunOn = (i, j) => {
      const x = ((high(i - 1, j) - high(i + 1, j)) * U) / 2, y = ((high(i, j - 1) - high(i, j + 1)) * U) / 2;
      return (x * SX * 0.82 + y * SY * 0.82 + 0.57) / Math.sqrt(x * x + y * y + 1) - 0.57;
    };
    let next = trees.findIndex((t) => t.j >= a);
    for (let j = a; j < b + DOWN; j++) {
      yield;
      const here = row(j), after = row(j + 1);
      for (let i = 0; i < W; i++) {
        if (i % BIT === 0 && !here.full[i / BIT] && !topAt(i, j)) { i += BIT - 1; continue; } // (nothing in all that piece of the row, nor any shadow on it)
        const p = here.at[i];
        if (!p.m) {
          if (j < b && !im[(j - a) * W + i] && shaded(i, j, 0) && !clear.some((p) => p.rise(X0 + i / U, Y0 + j / U) || (!p.high && p.skirts(X0 + i / U, Y0 + j / U)))) im[(j - a) * W + i] = CAST_ON;
          continue;
        }
        const up = Math.round(p.h * ISO * U), ramp = p.r ?? (p.m === 'awning' ? (p.tone ? 'canvas' : CLOTHS[p.k]) : style.of[p.m] ?? OF[p.m]);
        const round = ROUND.has(p.m) || p.vault || p.slope;
        let tone = p.m === 'awning' ? 2 + (p.tone ? 1 : 0) : p.tone;
        // What's round is lit by how it leans to the sun; the flat keeps the tone it was given, but for grit underfoot.
        if (round) tone += sunOn(i, j) * (p.slope ? 1.6 : 2.6);
        else if (p.m === 'lane' || p.m === 'soil') tone += hash(i, j, 8) > 0.95 ? -1 : 0;
        const dim = j - up < b && (p.dim || shaded(i, j, p.h));
        put(i, j - up, ramp, tone, dim);
        // Its face to the south, down to whatever stands before it: the paler the more it looks to the west, and darkest at its foot.
        const low = Math.round(after.high[i] * ISO * U), tall = up - low;
        if (tall < 1) continue;
        const bent = round && tall < 7, side = tall > 3 && !bent ? looks(i, j, (p.h + after.high[i]) / 2) : 0, base = p.m === 'awning' ? 1 : bent ? tone - (p.slope ? 0 : 0.3) : Math.min(p.pale ?? p.tone, 4.4) - 1.2 - side * 0.9;
        for (let t = 1; t <= tall; t++) {
          let r = p.whole && tall < 4 ? ramp : p.face ?? ramp, k = base - (t === tall && tall > 4 && after.at[i].m ? 0.7 : 0);
          const f = tall - t; // rows above its foot
          if (FRONTS[p.look]) [r, k] = FRONTS[p.look](Math.round((p.u ?? 0) * U), t, f, tall, ramp === style.of.roof || p.face ? r : ramp, base, i, j, p) ?? [r, k]; else if (p.look === 'galleries' && tall > 5) {
            // A Maltese front: a cornice, tall dark windows in rows, here and there the closed wooden balcony on the first floor in its painter's colour, and a door in the street.
            const at = i + Math.abs(p.k) * 5, c = ((at % 7) + 7) % 7, n = Math.floor(at / 7), out = c < 5 && t > 5 && t < 11 && tall > 11 && hash(n, p.k, 6) < 0.24;
            if (t === 2) k -= 0.8; else if (out) { r = ['fern', 'fern', 'red', 'blue', 'wood', 'fern'][Math.abs(p.k) % 6]; k = t === 6 ? 3 : t === 10 ? 0 : c % 2 && t < 9 ? 0 : 1; } else if ((c === 1 || c === 2) && ((t > 3 && t < 7) || (t > 8 && t < 12 && f > 1)) && hash(n, p.k, 7) < 0.85) { r = c === 1 ? 'ink' : 'wood'; k = c === 1 ? 1 : 0; } else if (c > 3 && c < 6 && f < 4 && low === 0 && hash(n, p.k, 8) < 0.35) { r = 'wood'; k = c === 4 ? 1 : 0; }
            if (c < 5 && t > 1 && t < 6 && hash(n, p.k, 6) < 0.5) { r = ['fern', 'fern', 'red', 'blue', 'wood'][Math.abs(p.k) % 5]; k = t === 2 ? 3 : t === 5 ? 0 : c % 2 ? 1 : 2; } else if (c > 6 && c < 9 && t > 2 && t < 6 && hash(n, p.k, 7) < 0.7) { r = 'ink'; k = 1; } else if (c > 8 && c < 12 && f < 4 && low === 0 && hash(n, p.k, 8) < 0.4) { r = f === 3 ? ramp : 'wood'; k = f === 3 ? base + 1 : c === 9 ? 1 : 0; }
          } else if (p.look === 'sashes' && tall > 5) {
            // A rendered front: a pale course under the eaves, rows of sash windows each between its green shutters, and a door in the street with a pale surround.
            const at = i + Math.abs(p.k) * 5, c = ((at % 9) + 9) % 9, n = Math.floor(at / 9), lit = (t > 2 && t < 6) || (t > 7 && t < 11 && f > 1);
            if (t === 1) k += 0.9; else if (c > 2 && c < 5 && f < 4 && low === 0 && hash(n, p.k, 8) < 0.5) { r = f === 3 ? 'white' : 'wood'; k = f === 3 ? 4 : c === 3 ? 1 : 0; } else if (lit && c > 1 && c < 6 && hash(n, p.k, 7) < 0.9) { r = c === 2 || c === 5 ? 'fern' : 'ink'; k = c === 2 || c === 5 ? 3 : t % 5 === 3 ? 0 : 1; }
          } else if (p.look === 'shutters' && tall > 5) {
            // A tall Provençal front, only a room or two broad: a course of tiles under the eaves, windows floor by floor between shutters all of the house's own colour, some of them shut, and at the foot a door and a shop.
            const wide = Math.max(8, Math.round(p.w * U)), many = wide > 20 ? 3 : 2, c = Math.floor(p.u * U), n = Math.floor((c * many) / wide), b = c - Math.round(((n + 0.5) * wide) / many) + 3, row = Math.floor((t - 3) / 5), z = (t - 3) % 5, own = [['blue', 3], ['fern', 3], ['white', 1], ['fern', 4], ['red', 0], ['blue', 2], ['wood', 2], ['pond', 2]][Math.abs(p.k) % 8];
            if (t === 1) { r = 'canal'; k = 1.6; } else if (t === 2) k += 0.8; else if (f < 5 && low === 0) {
              if (b > 0 && b < 6 && f < 4) { const shop = hash(n, p.k, 8) < 0.45; r = shop ? (f === 3 ? own[0] : 'ink') : b === 1 || b === 5 ? ramp : 'wood'; k = shop ? (f === 3 ? own[1] : b % 4 ? 0 : 1) : b === 1 || b === 5 ? base + 0.6 : b === 2 ? 1 : 0; }
            } else if (row >= 0 && z < 4 && z > 0 && b > -1 && b < 6) { const shut = hash(n + row * 5, p.k, 7) < 0.22; if (b > 1 && b < 4 && !shut) { r = 'ink'; k = z === 1 ? 0 : 1; } else { r = own[0]; k = own[1] - (shut && z === 3 ? 0.6 : 0) - (b > 3 ? 0.5 : 0); } }
          } else if (p.look === 'mairie' && tall > 12) {
            // The town hall: tall windows in pale frames, a deep cornice, and in the middle a balcony on the backs of two stone giants, either side of the door.
            const c = Math.round(p.u * U), a = Math.abs(c), at = ((c % 8) + 8) % 8, mid = a < 14, up = f - 7;
            if (t < 3) k += t === 1 ? 1 : -0.4; else if (mid && f > 6 && f < 9) { r = f === 8 ? 'iron' : ramp; k = f === 8 ? (c % 2 ? 1 : 3) : base + 1.2; } else if (mid && f < 7) { if (a < 4) { r = 'wood'; k = f === 6 ? 3 : c === 0 ? 0 : 1; } else if (a > 5 && a < 10) { r = 'lime'; k = (a === 6 || a === 9 ? 1 : 3) + (f > 4 && a > 6 && a < 9 ? 1.4 : 0) - (f < 2 ? 1 : 0); } } else if (f === 8) k += 1; else if ((f > 1 && f < 7) || (up > 2 && up < 8) || (up > 9 && up < 13)) { if (at > 1 && at < 6) { r = at > 2 && at < 5 ? 'ink' : ramp; k = r === 'ink' ? 1 : base + 1.2; } }
          } else if (p.look === 'nef' && tall > 6) {
            // A nave: round windows high up in it, each in a ring of pale stone.
            const c = Math.round((((p.u + 43.95) % 4.4) - 2.2) * U), o = Math.hypot(c, t - 7); if (t === 1) k += 0.9; else if (o < 2.2) { r = 'ink'; k = o < 1 ? 1 : 0; } else if (o < 3.2) k += 1;
          } else if (p.look === 'clocher' && tall > 10) {
            // A Provençal bell tower: a pair of tall openings for the bells, courses, and a clock on the great one.
            const c = Math.round(p.u * U), a = Math.abs(c), o = Math.hypot(c, t - 19);
            if (t === 1 || t === 13 || t === 26) k += 1; else if (t === 2 || t === 14) k -= 0.6; else if (t > 3 && t < 11 && (tall > 24 ? a > 1 && a < 7 : a < 3) && !(t === 4 && (a === 2 || a === 6))) { r = 'ink'; k = t < 6 ? 0 : 1; } else if (tall > 24 && o < 3.6) { r = o > 2.6 ? 'gold' : (c === 0 && t < 20 && t > 16) || (t === 19 && c > 0 && c < 3) ? 'ink' : 'white'; k = r === 'gold' ? 1 : r === 'ink' ? 0 : 5; }
          } else if (p.look === 'corderie' && tall > 10) {
            // The ropewalk and the stores: round arches all along the ground, a course over them, and square windows above.
            const c = ((Math.round(p.u * U) % 9) + 9) % 9 - 4; if (t === 1) k += 0.9; else if (f < arch(c / U, 0.6, 5, 3)) { r = 'ink'; k = f < 3 ? 1 : 0; } else if (f === 9) k += 1; else if (Math.abs(c) < 2 && t % 6 > 2 && f > 10) { r = t % 6 === 3 ? 'ink' : 'blue'; k = t % 6 === 3 ? 0 : 1; }
          } else if (p.look === 'poupe' && tall > 10) {
            // The stern of a ship of the line: two rows of windows with their quarter galleries, gilt between, and her bare planks below.
            const c = Math.round(p.u * U), a = Math.abs(c); if (t === 1 || t === 7) { r = 'gold'; k = 1; } else if (t < 13 && t > 2 && t !== 8) { r = a % 4 === 1 || t === 6 || t === 12 ? 'wood' : 'ink'; k = r === 'wood' ? 4 : 1; } else if (t === 13) { r = 'gold'; k = 0; } else k = base - (t % 3 === 0 ? 0.8 : 0) - (a > 18 ? 1 : 0);
          } else if (p.look === 'mas' && tall > 9) {
            // A farmhouse: five windows on the upper floor between shutters all of one colour, some of them shut, and below two either side of a door with a pale surround.
            const c = Math.round(p.u * U), n = Math.floor((c + 35) / 14), b = ((c + 35) % 14 + 14) % 14 - 7, a = Math.abs(b), up = t > 3 && t < 7, [own, dye] = [['blue', 3], ['fern', 3], ['wood', 3]][p.k % 3];
            if (t === 1) { r = 'canal'; k = 1.6; } else if (t === 2) k += 0.8; else if (n < 0 || n > 4) k += 0; else if (n === 2 && f < 6) { if (a < 4) { r = f === 5 || a === 3 ? 'white' : 'wood'; k = f === 5 || a === 3 ? 3 : b === 0 ? 0 : 1; } } else if ((up || (f > 1 && f < 5)) && a < 5) { const shut = hash(n + (up ? 5 : 0), p.k, 7) < 0.25; r = a < 2 && !shut ? 'ink' : a < 4 ? own : r; k = a < 2 && !shut ? 1 : a < 4 ? dye - (b > 0 ? 0.6 : 0) : k; }
          } else if (p.look === 'grange' && tall > 4) {
            // A barn or a cottage: rough stone, a broad door under a round arch, a hatch to the loft over it, and a small window to one side.
            const c = Math.round(p.u * U), a = Math.abs(c); if (t === 1) { r = 'canal'; k = 1.6; } else if (f < arch(c / U, 0.75, 4, 2)) { r = 'wood'; k = a === 4 ? 2 : c === 0 ? 0 : 1; } else if (c > 8 && c < 12 && f > 2 && f < 6) { r = f === 5 ? 'wood' : 'ink'; k = f === 5 ? 3 : 1; } else if (hash(Math.floor(c / 4 + (Math.floor(f / 2) % 2) / 2), Math.floor(f / 2), 41) < 0.24) k -= 0.6;
          } else if (p.look === 'bergerie' && tall > 4) {
            // A sheepfold: one low arch, and slits no wolf can get in by.
            const c = Math.round(p.u * U), o = ((c % 17) + 17) % 17; if (t === 1) { r = 'canal'; k = 1.6; } else if (f < arch((c - 14) / U, 0.95, 3, 2.4)) { r = 'ink'; k = f < 3 ? 1 : 0; } else if (Math.abs(c - 14) > 8 && o === 8 && f > 2 && f < 6) { r = 'ink'; k = 0; } else if (hash(Math.floor(c / 5 + (Math.floor(f / 2) % 2) / 2), Math.floor(f / 2), 43) < 0.26) k -= 0.6;
          } else if (p.look === 'colombier' && tall > 10) {
            // A dovecote: two rows of holes with a ledge to each, the band of glazed tiles below them, and a door at its foot.
            const c = Math.round(p.u * U), a = Math.abs(c); if (t === 1) { r = 'canal'; k = 1.6; } else if ((t === 4 || t === 7) && a < 9 && a % 3 === 1) { r = 'ink'; k = 0; } else if ((t === 5 || t === 8) && a < 10) k += 0.9; else if ((t === 11 || t === 12) && a < 12) { r = (c + t) % 2 ? 'blue' : 'fern'; k = 2; } else if (f < 6 && a < 3) { r = 'wood'; k = f === 5 ? 3 : a === 2 ? 2 : 1; } else if (t === 16 && a < 2) { r = 'ink'; k = 0; }
          } else if (p.look === 'grosse' && tall > 12) {
            // The Grosse Tour: courses of great blocks, a band under the guns, and an opening for a gun low down here and there.
            const n = Math.floor(t / 4), c = Math.floor(i / 9 + (n % 2) / 2); if (t === 5 || t === 6) k += t === 5 ? 1 : -0.7; else if (f > 5 && f < 9 && i % 14 < 3) { r = 'ink'; k = 0; } else if (t % 4 === 0) k -= 0.35; else if (hash(c, n, 41) < 0.2) k += hash(c, n, 42) < 0.5 ? 0.6 : -0.6;
          } else if (p.look === 'gallery' && tall > 8) {
            // A barrack: a gallery to every floor, dark behind pale posts and a rail.
            const row = t % 5; if (t < 2) k += 0.8; else if (row && i % 7) { r = row === 4 ? 'fern' : 'ink'; k = row === 4 ? 2 : 1; } else k += 0.5;
          } else if (p.look === 'clock' && tall > 12) {
            // The church's tower: the white face of its clock, a pair of round-headed openings for the bells over it, and courses.
            const c = Math.round(p.u * 5.5), a = Math.abs(c), o = Math.hypot(c, t - 14);
            if (t === 1 || t === 10 || t === 18) k += 0.9; else if (t > 2 && t < 9 && a > 1 && a < 6 && !(t === 3 && (a === 2 || a === 5))) { r = 'ink'; k = t < 5 ? 0 : 1; } else if (o < 3) { r = c === 0 && t < 15 && t > 11 ? 'ink' : 'white'; k = r === 'ink' ? 0 : 5; }
          } else if (p.look === 'keep' && tall > 12) {
            // The Moors' keep: rammed earth in broad bands, a few slits, and the scars of shot.
            const n = Math.floor(t / 6), h = hash(Math.floor(i / 5), n, 45); if (t % 6 === 0) k -= 0.5; if (h < 0.16) k += h < 0.08 ? -0.9 : 0.7; if (i % 17 === 5 && t % 14 > 7 && t % 14 < 12) { r = 'ink'; k = 1; }
          } else if (GATEWAYS[p.look] && tall > 11) { [r, k] = GATEWAYS[p.look](p.u, f, ramp, base) ?? [r, k]; } else if (p.look === 'house' && tall > 6) {
            const c = (i + Math.abs(p.k) * 3) % 13, n = Math.floor((i + Math.abs(p.k) * 3) / 13);
            if (c < 2 && t > 2 && t < 6 && hash(n, p.k, 6) < 0.55) { r = t === 3 ? ramp : 'ink'; k = t === 3 ? base - 1 : 1; } else if (c > 5 && c < 9 && f < 5 && low === 0 && hash(n, p.k, 7) < 0.5) { r = f === 4 ? ramp : ['wood', 'blue', 'wood', 'green'][Math.abs(p.k) % 4]; k = f === 4 ? base + 1 : c === 6 ? 1 : 0; }
          } else if (p.look === 'palazzo' && tall > 6) {
            // Great fronts: a pale cornice and quoins, and windows in rows, each in a pale frame.
            const c = i % 8, up = t > 3 && t < 9 ? t - 3 : t > 10 && t < 16 && f > 0 ? t - 10 : 0;
            if (t < 3) { r = ramp; k = t === 1 ? base + 0.8 : base; } else if (up && c > 1 && c < 6) { r = c > 2 && c < 5 && up > 1 ? 'ink' : ramp; k = r === 'ink' ? (up === 2 ? 0 : 1) : base + 1; }
          } else if (p.look === 'belfry' && tall > 10) {
            // A bell tower: a tall round-headed opening near the top, and a string course under it.
            const c = i % 9; if (t > 3 && t < 13 && c > 2 && c < 7 && !(t === 4 && (c === 3 || c === 6))) { r = 'ink'; k = t < 6 ? 0 : 1; } else if (t === 15 || t === 2) k += 0.9;
          } else if (p.look === 'front' && tall > 8) {
            const c = i % 11; if (t === 5 || t === 1) k += 0.9; else if (c > 3 && c < 8 && f < 8 && !(f === 7 && (c === 4 || c === 7))) { r = 'wood'; k = c === 5 ? 1 : 0; } else if (c === 0) k += 0.6;
          } else if (p.look === 'windows' && t > 3 && t < 9 && i % 8 < 3) { r = t === 4 && i % 8 !== 1 ? ramp : i % 8 === 0 ? 'blue' : 'ink'; k = r === ramp ? base : r === 'blue' ? 1 : 0; } else if (p.look === 'arches' && t > 2 && i % 6 > 0 && !(t < 5 && (i % 6 === 1 || i % 6 === 5)) && t < 11) { r = ramp; k = Math.min(1, base - 2); } else if (p.look === 'doors' && f < 6 && low < 4 && tall > 6 && i % 12 < 4 && !(f === 5 && (i % 12 === 0 || i % 12 === 3))) { r = 'wood'; k = i % 12 === 1 ? 1 : 0; } else if (p.look === 'slits' && i % 4 === 0 && t % 8 > 4) { r = 'ink'; k = 1; } else if ((p.m === 'wall' || p.m === 'castle' || p.m === 'quay') && tall > 3) {
            // Courses of stone, picked out here and there and no more; a band under the walk; and loops to fire through.
            const n = Math.floor(t / 4), c = Math.floor((i + (n % 2) * 5) / 10);
            if (t === 4) k += 0.8; else if (p.m !== 'quay' && tall > 14 && t > 7 && t < 11 && i % 15 === 4) { r = 'ink'; k = 1; } else if (hash(c, n + j, 41) < 0.16) k += (hash(c, n, 42) < 0.5 ? 0.7 : -0.7);
          }
          put(i, j - up + t, r, k, dim && bent);
        }
      }
      for (; next >= 0 && next < trees.length && trees[next].j <= j; next++) for (const [x, y, r, k] of trees[next].px) put(trees[next].i + x, trees[next].j - trees[next].up + y, r, k, false);
    }
    const walk = new Uint8Array(quiet(plan) ? 0 : WIDE * Math.ceil((b - a) / CELL)); // (nobody walks about a fortress's outworks)
    if (walk.length) for (let j = a; j < b; j += CELL) for (let i = 0; i < W; i += CELL) walk[((j - a) / CELL) * WIDE + i / CELL] = footing(i, j, row);
    return { im, walk };
  }

  const rows = new Map();
  let blank = null;
  // The trees (and the goods) that shade each row of it, and whether there are any near enough to a row to show or throw a shadow on it: thousands of them, asked once.
  const shading = new Map(), wooded = new Uint8Array(H + 2 * UP + DOWN);
  for (const t of trees) {
    for (let j = t.wide ? Math.floor(t.j - t.deep) + 1 : Math.ceil(t.j - t.r); j <= (t.wide ? t.j : t.j + t.r); j++) { if (!shading.has(j)) shading.set(j, []); shading.get(j).push(t); }
    wooded.fill(1, Math.max(0, t.j - UP + 1), Math.max(0, t.j + UP));
  }
  const row = (j) => {
    let r = rows.get(j);
    if (!r) {
      // (`full`, whether there's anything in each piece of it `BIT` long, and `tall`, the most any of it stands.)
      const many = Math.ceil(W / BIT), y = Y0 + (j + 0.5) / U;
      // (A row with nothing on it at all is the same as any other: there are a good many of them among a fortress's outworks.)
      let any = !!wooded[j];
      for (let i = 0; i < W && !any; i += STRIDE) any = !open(X0 + (i + 0.5) / U, y) || !open(X0 + (i + 0.5 + STRIDE) / U, y);
      if (!any) { blank ??= { at: new Array(W).fill(BARE), high: new Float32Array(W), full: new Uint8Array(many), tall: new Float32Array(many), cast: new Float32Array(W) }; rows.set(j, blank); return blank; }
      r = { at: new Array(W).fill(BARE), high: new Float32Array(W), full: new Uint8Array(many), tall: new Float32Array(many) };
      for (let i = 0; i < W; i++) {
        const x = X0 + (i + 0.5) / U;
        if (i % STRIDE === 0 && i + STRIDE <= W && open(x, y) && open(x + STRIDE / U, y)) { i += STRIDE - 1; continue; }
        const p = at(x, y);
        if (p.m) { r.at[i] = p; r.high[i] = p.h; r.full[Math.floor(i / BIT)] = 1; }
      }
      r.cast = r.high.slice(); // (and the trees as they shade the ground: a head on a stem; and the goods on the quays, `wide`, square to the ground)
      for (const t of shading.get(j) ?? []) { const w = t.wide ? 0 : Math.round(Math.sqrt(t.r * t.r - (t.j - j) ** 2)), [from, to] = t.wide ? [t.from, t.to] : [-w, w]; for (let i = Math.max(0, t.i + from); i <= Math.min(W - 1, t.i + to); i++) r.cast[i] = Math.max(r.cast[i], t.h + t.tall); }
      for (let i = 0; i < W; i++) { const k = Math.floor(i / BIT); if (r.cast[i] > r.tall[k]) r.tall[k] = r.cast[i]; }
      rows.set(j, r);
    }
    return r;
  };
  return function* (done, [first, last] = [0, Infinity]) {
    for (const j of rows.keys()) if (j < first * SQUARE - UP - 8 || j > first * SQUARE + DOWN + 1) rows.delete(j); // (what's left of the strips he did before, unless these follow on)
    for (let from = first * SQUARE; from < Math.min(H, last * SQUARE); from += SQUARE) {
      const to = Math.min(H, from + SQUARE), { im, walk } = yield* strip(from, to, row), squares = [];
      for (let i0 = 0; i0 < W; i0 += SQUARE) {
        const s = new Uint8Array(SQUARE * SQUARE), w = Math.min(SQUARE, W - i0);
        for (let j = 0; j < to - from; j++) s.set(im.subarray(j * W + i0, j * W + i0 + w), j * SQUARE);
        squares.push(s.some((v) => v) ? s : null);
      }
      done({ from, squares, walk, table: table.slice() });
      for (const j of rows.keys()) if (j < to - UP - 8) rows.delete(j);
    }
  };
}

/** A town painted, or being painted: what the land's painter reads out into its tiles. */
export class TownPicture {
  #ink = null;
  #numbers;

  constructor(plan, clear) {
    const { standing, lamps, box, keeps } = townOf(plan);
    Object.assign(this, { plan, clear, lamps, standing: clearOf(standing, clear, keeps, plan.sheer), ...frameOf(box) });
    Object.assign(this, { cols: Math.ceil(this.W / SQUARE), wide: Math.ceil(this.W / CELL), deep: Math.ceil(this.H / CELL), rows: Math.ceil(this.H / SQUARE), squares: [], table: [], paces: [] }); // (`paces`, where its people may walk, a strip at a time)
    this.box = { x0: this.x, y0: this.y, x1: this.x + this.W / U, y1: this.y + this.H / U };
    this.strips = new Uint8Array(this.rows); // (which of its strips are painted)
    this.#numbers = new Map();
  }

  /** Whether it's all painted. */
  get done() { return this.strips.every((v) => v); }

  /** How many of its strips are still to be painted. */
  get left() { return this.strips.reduce((n, v) => n - v, this.rows); }

  /** Take in a strip painted: every hand numbers the colours as he comes to them, so his numbers are changed for ours. */
  take({ from, squares, walk, table }) {
    const ours = new Uint8Array(256);
    ours[CAST_ON] = CAST_ON;
    table.forEach((c, n) => {
      const key = c.join();
      if (!this.#numbers.has(key)) this.#numbers.set(key, Math.min(255, this.table.push(c) + 1));
      ours[n + 2] = this.#numbers.get(key);
    });
    const at = from / SQUARE;
    squares.forEach((s, i) => { if (s) for (let k = 0; k < s.length; k++) s[k] = ours[s[k]]; this.squares[at * this.cols + i] = s && new Packed(s, SQUARE, SQUARE); });
    if (walk.length) this.paces[at] = new Packed(walk, this.wide, walk.length / this.wide);
    this.#ink = null;
    this.strips[at] = 1;
  }

  /** Give it up, half painted or not. */
  stop() { this.stopped = true; this.dropped?.(); }

  get bytes() { return [...this.squares, ...this.paces].reduce((n, s) => n + (s?.bytes ?? 0), 0); }

  /** What its people may do on square `k` of its ground (`footing`): 0 if they can't walk there. */
  walk(k) { const j = Math.floor(k / this.wide), n = SQUARE / CELL; return this.paces[Math.floor(j / n)]?.at(k % this.wide, j % n) ?? 0; }

  /** Every square they may walk on, with what it is, handed to `fn(square, what)`. */
  eachPace(fn) {
    const { wide } = this, row = new Uint8Array(wide);
    this.paces.forEach((p, n) => { for (let j = 0; j < p.h; j++) p.read(0, j, wide, 1, row).forEach((g, i) => { if (g) fn((n * (SQUARE / CELL) + j) * wide + i, g); }); });
  }

  /** Whether all of it that's seen in a box is painted. */
  ready(x0, y0, x1, y1) {
    const b = this.box;
    if (x1 < b.x0 || x0 > b.x1) return true;
    for (let k = Math.max(0, Math.floor(((y0 - b.y0) * U) / SQUARE)); k < this.rows && b.y0 + (k * SQUARE) / U < y1; k++) if (!this.strips[k]) return false;
    return true;
  }

  /** Whether anything of it stands at a point, or within `by` units: nothing else grows there, or wanders in. */
  on(x, y, by = 0) {
    if (!inBox(this.box, x, y)) return false;
    return !![[0, 0], [by, 0], [-by, 0], [0, by], [0, -by]].slice(0, by ? 5 : 1).some(([a, b]) => this.standing(x + a, y + b).m);
  }

  /** Whether it covers all of the ground in a box, felt for at points no more than `STREET` units apart (the least of its lanes is broader): nobody will ever see what lies there. */
  covers(x0, y0, x1, y1) {
    const b = this.box, nx = Math.ceil((x1 - x0) / STREET), ny = Math.ceil((y1 - y0) / STREET);
    if (x0 < b.x0 || y0 < b.y0 || x1 > b.x1 || y1 > b.y1) return false;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) if (!this.standing(x0 + ((x1 - x0) * i) / nx, y0 + ((y1 - y0) * j) / ny).m) return false;
    return true;
  }

  /** Whether its picture hides a point, or comes within a pixel of the south of it: once it's painted, as it's read off the picture itself. */
  hides(x, y) {
    if (!inBox(this.box, x, y)) return false;
    const i = Math.floor((x - this.x) * U), j = Math.floor((y - this.y) * U), at = (j) => this.squares[Math.floor(j / SQUARE) * this.cols + Math.floor(i / SQUARE)]?.at(i % SQUARE, j % SQUARE) > CAST_ON;
    return at(j) || at(j + 1);
  }

  /** Its colours in the light there is, by their numbers. */
  get #inks() {
    if (this.#ink && this.epoch === paletteEpoch()) return this.#ink;
    this.epoch = paletteEpoch();
    const dark = rgb(SHADE).map((v) => v / 255), out = new Uint8Array(256 * 3);
    this.table.forEach(([ramp, tone, dim], n) => rgb(RAMPS[ramp][tone]).forEach((v, q) => { out[(n + 2) * 3 + q] = v * (dim ? dark[q] : 1); }));
    return (this.#ink = out);
  }

  /**
   * Lay on `ctx` as much of it as `cam` sees (a tile's own look, land.js): the town itself, or with `cast` only its shadow on the ground (`'land'`, to be multiplied by, or `'sea'`, a wash). Far out, several of its pixels are
   * averaged into each one laid, so it goes soft and never shimmers.
   */
  lay(ctx, cam, dpr, cast = null) {
    const p = cam.scale / U, k = 2 ** Math.max(0, Math.floor(Math.log2(1 / (p * dpr)) + 0.01));
    const a = cam.toWorld(0, 0), b = cam.toWorld(cam.w, cam.h), step = 2 * k;
    const i0 = Math.max(0, step * Math.floor(((a.x - this.x) * U - step) / step)), j0 = Math.max(0, step * Math.floor(((a.y - this.y) * U - step) / step));
    const w = Math.ceil((Math.min(this.W, (b.x - this.x) * U + step) - i0) / k), h = Math.ceil((Math.min(this.H, (b.y - this.y) * U + step) - j0) / k);
    if (w <= 0 || h <= 0) return;
    const im = new Uint8ClampedArray(w * h * 4), inks = this.#inks, flat = cast === 'sea' ? WASH : cast ? [...rgb(SHADE), 255] : null, share = 1 / (k * k);
    let any = false;
    const sum = k > 1 ? new Uint32Array(w * h * 4) : null;
    const j1 = Math.min(this.H, j0 + h * k), i1 = Math.min(this.W, i0 + w * k), out = new Uint8Array(SQUARE * SQUARE);
    for (let b = Math.floor(j0 / SQUARE); b * SQUARE < j1; b++) for (let c = Math.floor(i0 / SQUARE); c < this.cols && c * SQUARE < i1; c++) {
      const s = this.squares[b * this.cols + c];
      if (!s) continue;
      const X = c * SQUARE, Y = b * SQUARE, x0 = Math.max(i0, X), y0 = Math.max(j0, Y), wide = Math.min(X + SQUARE, i1) - x0, deep = Math.min(Y + SQUARE, j1) - y0;
      s.read(x0 - X, y0 - Y, wide, deep, out);
      for (let y = 0, e = 0; y < deep; y++) {
        const r = Math.floor((y0 + y - j0) / k) * w;
        for (let x = x0 - i0; x < x0 - i0 + wide; x++) {
          const n = out[e++];
          if (!n || (n === CAST_ON) !== !!cast) continue;
          any = true;
          const q = (r + Math.floor(x / k)) * 4;
          if (sum) { sum[q + 3]++; if (!flat) { sum[q] += inks[n * 3]; sum[q + 1] += inks[n * 3 + 1]; sum[q + 2] += inks[n * 3 + 2]; } } else if (flat) { im[q] = flat[0]; im[q + 1] = flat[1]; im[q + 2] = flat[2]; im[q + 3] = flat[3]; } else { im[q] = inks[n * 3]; im[q + 1] = inks[n * 3 + 1]; im[q + 2] = inks[n * 3 + 2]; im[q + 3] = 255; }
        }
      }
    }
    if (!any) return;
    if (sum) for (let q = 0; q < sum.length; q += 4) if (sum[q + 3]) { const n = sum[q + 3]; for (let e = 0; e < 3; e++) im[q + e] = flat ? flat[e] : sum[q + e] / n; im[q + 3] = (flat?.[3] ?? 255) * n * share; }
    const paper = scratch(w, h);
    if (!paper) return;
    paper.putImageData(new ImageData(im, w, h), 0, 0);
    const o = cam.toScreen(this.x, this.y), dev = (n) => Math.round(n * dpr) / dpr;
    ctx.imageSmoothingEnabled = p * dpr < 1;
    ctx.drawImage(paper.canvas, 0, 0, w, h, dev(o.x) + i0 * p, dev(o.y) + j0 * p, w * k * p, h * k * p);
    ctx.imageSmoothingEnabled = false;
  }
}

/**
 * Have some pictures painted (a port's town, and what lies about it), the whole lot by the same few hands below: the strips nearest `sight()`, a point of their land's frame, first, and each hand given the next as soon as
 * he's done, so none stands idle while another's still at the thick of a city. Or here, `pace` letting a frame in now and then, if there are no hands to be had. Resolves once they're all done, or given up.
 */
export async function paintPictures(pictures, pace, sight = () => ({ x: 0, y: 0 })) {
  const left = pictures.flatMap((of, n) => Array.from({ length: Math.ceil(of.rows / LOT) }, (_, k) => ({ of, n, strips: [k * LOT, Math.min(of.rows, (k + 1) * LOT)] })));
  /** How far a lot of strips lies from what's looked at. */
  const off = ({ of: { box }, strips: [a, b] }, at) => { const y = box.y0 + (a * SQUARE) / U, z = box.y0 + (b * SQUARE) / U; return Math.hypot(Math.max(box.x0 - at.x, 0, at.x - box.x1), Math.max(y - at.y, 0, at.y - z)); };
  const next = () => {
    const at = sight(), fit = left.filter((l) => !l.of.stopped);
    if (!fit.length) return null;
    const best = fit.reduce((p, q) => (off(q, at) < off(p, at) ? q : p));
    left.splice(left.indexOf(best), 1);
    return best;
  };
  const hands = [], dismiss = () => { for (const { hand, go } of hands.splice(0)) { hand.terminate(); go(); } };
  const leave = onSleep((away) => { for (const { hand } of hands) hand.postMessage({ hush: away }); });
  for (const p of pictures) p.dropped = () => { if (pictures.every((q) => q.stopped || q.done)) dismiss(); };
  const many = Math.max(1, Math.min(globalThis.matchMedia?.('(pointer: fine)').matches ? HANDS.desk : HANDS.phone, (navigator.hardwareConcurrency || 2) - 1));
  try {
    await Promise.all(Array.from({ length: many }, () => new Promise((go, no) => {
      const hand = new Worker(new URL('./townWorker.js', import.meta.url), { type: 'module' });
      let job = null, due = 0;
      const give = () => { job = next(); if (!job) return go(); due = job.strips[1] - job.strips[0]; hand.postMessage({ n: job.n, strips: job.strips }); };
      hand.onmessage = ({ data }) => { if (!job.of.stopped) job.of.take(data); if (!--due) give(); };
      hand.onerror = no;
      hands.push({ hand, go });
      hand.postMessage({ plans: pictures.map(({ plan, clear }) => ({ plan, clear: clear.map((p) => p.recipe) })) });
      if (asleep()) hand.postMessage({ hush: true });
      give();
    })));
  } catch {
    dismiss();
    for (const p of pictures) for (const _ of p.stopped || p.done ? [] : paintTown(p.plan, p.clear, (part) => p.take(part))) { await pace(); if (p.stopped) break; }
  }
  leave();
  dismiss();
}
