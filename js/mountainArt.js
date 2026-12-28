// How a mountain looks (`Mountain`, bluffs.js, has its shape), as the Rock of Gibraltar is. It isn't drawn from the smooth shape the rules have, or it would lie on the land like a dollop of cream: rain is run down that shape for an age (`worn`), till it's cut
// into ridges and gullies as a real one is, its foot reaching out into the low ground in one place and drawn back in another. That ground is then seen as the houses are, from high up and a little to the south, so whatever is steep stands up and shows its
// face, and it's lit from the left, each part of it one plain tone.
//
// There are several ways for its rock to be broken (`ROCKS`) and colours for it to be (`STONES`), all of the one worn mountain, till the owner has chosen.
import { GRID, wave } from './bluffs.js';
import { SX, SY } from './land.js';
import { RAMPS, SHADE } from './palette.js';
import { ART_UNIT as U, canvasOf, hash, paperOf } from './pixels.js';

const PIECE = 32, TALL = 64;       // units of each piece of its picture, across and down
const LIFT = 0.6;                  // units up the picture that a thing stands for each unit of its height
const LONG = 1.15;                 // how long its shadow is for its height: longer than other things' (`CAST`), or its own slope would hide it all
const SHADED = 46;                 // units that its shadow reaches, at the most
const AGE = 60, WEAR = 0.12, SPREAD = 0.4, STEEPEST = 2.2, CREEP = 0.07; // how it's worn: the rounds of rain, how hard they cut, how much more a big stream does than a small one, how steep its sides may stand, units up for each along, and how fast what's loose creeps down them
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const clamp = (t, a = 0, b = 1) => (t < a ? a : t > b ? b : t);
const ease = (t) => { const k = clamp(t); return k * k * (3 - 2 * k); };
/** Noise over the ground, smooth, -1 to 1. */
function noise(x, y, seed) {
  const i = Math.floor(x), j = Math.floor(y);
  let u = x - i, v = y - j;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return ((hash(i, j, seed) * (1 - u) + hash(i + 1, j, seed) * u) * (1 - v) + (hash(i, j + 1, seed) * (1 - u) + hash(i + 1, j + 1, seed) * u) * v) * 2 - 1;
}

// ---------------------------------------------------------------- the lie of it

/**
 * The mountain as the weather has left it: how high it stands (`h`) at each point of its grid, that evened out (`broad`), and how far each stands above or below what's about it (`proud`). Every round, all the rain that falls on it runs down from point to
 * point by the steepest way, and cuts the deeper the more of it there is, while the whole mountain rises a little to make up for it.
 */
function worn(b) {
  if (b.worn) return b.worn;
  const { nx, ny, h: h0, d } = b.lie, size = nx * ny, h = new Float32Array(size), rise = new Float32Array(size), to = new Int32Array(size), run = new Float32Array(size), rain = new Float32Array(size), first = new Int32Array(size), next = new Int32Array(size), inside = [];
  for (let n = 0; n < size; n++) {
    const i = n % nx, j = Math.floor(n / nx);
    if (d[n] <= 0 || !i || !j || i === nx - 1 || j === ny - 1) continue;
    inside.push(n);
    h[n] = h0[n] + noise(i / 5, j / 5, b.seed) * 14 + hash(i, j, b.seed + 1) * 1.2;
    // (Some of it rises faster than the rest, so its peaks, saddles and spurs are of every size and not a row of ribs.)
    rise[n] = (h0[n] * 0.035 + 0.12) * (1 + noise(i / 15, j / 15, b.seed + 2) * 0.6 + noise(i / 7, j / 7, b.seed + 3) * 0.35);
  }
  const about = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]], step = Int32Array.from(about, ([p, q]) => p + q * nx), away = Float32Array.from(about, ([p, q]) => Math.sqrt(p * p + q * q) * GRID), order = new Int32Array(size), was = new Float32Array(size);
  const deep = Float32Array.from({ length: inside.length + 1 }, (_, k) => WEAR * (k * GRID * GRID) ** SPREAD); // how hard the rain of so many points cuts
  for (let r = 0; r < AGE; r++) {
    first.fill(-1);
    let count = 0;
    for (const n of inside) {
      let best = 0, low = n, far = 1;
      const z = h[n];
      for (let q = 0; q < 8; q++) { const s = (z - h[n + step[q]]) / away[q]; if (s > best) { best = s; low = n + step[q]; far = away[q]; } }
      to[n] = low; run[n] = far; rain[n] = 1;
      if (low === n) order[count++] = n; else { next[n] = first[low]; first[low] = n; }
    }
    // Every point after the one it runs down to: from the hollows and the low ground up.
    for (let n = 0; n < size; n++) if (!(d[n] > 0) && first[n] >= 0) for (let m = first[n]; m >= 0; m = next[m]) order[count++] = m;
    for (let k = 0; k < count; k++) for (let m = first[order[k]]; m >= 0; m = next[m]) order[count++] = m;
    for (let k = count - 1; k >= 0; k--) { const n = order[k]; if (to[n] !== n) rain[to[n]] += rain[n]; }
    for (let k = 0; k < count; k++) {
      const n = order[k], q = to[n];
      h[n] += rise[n];
      if (q === n) continue;
      const cut = deep[rain[n]] / run[n];
      h[n] = Math.min((h[n] + cut * h[q]) / (1 + cut), h[q] + STEEPEST * run[n]);
    }
    // And earth and stones creep down it, that fill the little gullies up and leave the great ones: a few broad spurs, not a comb of them.
    if (r % 3 === 0 && r < AGE - 6) { was.set(h); for (const n of inside) h[n] += CREEP * (was[n - 1] + was[n + 1] + was[n - nx] + was[n + nx] - 4 * was[n]); }
  }
  // As high as it was meant to be, take it all in all.
  let meant = 0, is = 0;
  for (const n of inside) { meant += h0[n]; is += h[n]; }
  for (const n of inside) h[n] *= meant / is;
  const even = (v, rounds) => { const a = v.slice(); for (let r = 0; r < rounds; r++) { const was = a.slice(); for (let n = nx + 1; n < size - nx - 1; n++) a[n] = (was[n - 1] + was[n + 1] + was[n - nx] + was[n + nx] + was[n] * 2) / 6; } return a; };
  const all = even(h, 14);
  return (b.worn = { nx, ny, h, broad: even(h, 1), proud: h.map((z, n) => z - all[n]) });
}

/** What reads one of those grids at a point, 0 off it. */
const reader = (b, v, G = GRID, nx = b.lie.nx, ny = b.lie.ny) => {
  const { x0, y0 } = b;
  return (x, y) => {
    const u = (x - x0) / G, t = (y - y0) / G, i = Math.floor(u), j = Math.floor(t);
    if (i < 0 || j < 0 || i >= nx - 1 || j >= ny - 1) return 0;
    const n = j * nx + i, a = u - i, c = t - j;
    return (v[n] * (1 - a) + v[n + 1] * a) * (1 - c) + (v[n + nx] * (1 - a) + v[n + nx + 1] * a) * c;
  };
};

// ---------------------------------------------------------------- the ways it may be broken

/** The slab or block of rock that a point is part of, put into `c`: its middle, and `r`, a number of its own. (Asked for every pixel, nearly always of the same few pieces as the last time, so `c` keeps what was worked out for those.) */
const cut = {
  // Slabs that stand on end side by side, broad ones and narrow, each broken across at heights of its own.
  slab(x, y, c) {
    const W = 8.4, X = (x + wave(y / 24, 6) * 1.3) / W, J = Math.floor(X);
    if (J !== c.J) { c.J = J; c.set = hash(J, 8, 15); c.row = NaN; }
    const row = Math.floor(y / 26 + c.set);
    if (row !== c.row) { c.row = row; c.many = 2 + Math.floor(hash(J, row, 14) * 2.99); c.bend = (hash(J, row, 13) - 0.5) * 0.6; c.id = NaN; }
    const part = X - J, i = Math.min(c.many - 1, Math.floor((part + c.bend * part * (1 - part)) * c.many)), id = J * 5 + i;
    if (id !== c.id) { c.id = id; c.long = 7 + hash(id, row, 12) * 9; c.off = hash(id, row, 16); c.j = NaN; }
    const j = Math.floor(y / c.long + c.off);
    if (j !== c.j) { c.j = j; c.x = (J + (i + 0.5) / c.many) * W; c.y = (j + 0.5 - c.off) * c.long; c.r = hash(id, j + row * 31, 17); }
  },
  // Blocks of no one shape, longer down the slope than across it.
  block(x, y, c) {
    const W = 4.4, L = 6, i0 = Math.floor(x / W), j0 = Math.floor(y / L);
    if (i0 !== c.i || j0 !== c.j) {
      c.i = i0; c.j = j0;
      c.about = [-1, 0, 1].flatMap((q) => [-1, 0, 1].map((k) => { const i = i0 + k, j = j0 + q; return { i, j, x: (i + 0.1 + hash(i, j, 18) * 0.8) * W, y: (j + 0.1 + hash(i, j, 19) * 0.8) * L, r: hash(i, j, 17) }; }));
    }
    let near = Infinity, best = null;
    for (const p of c.about) { const u = (x - p.x) / W, v = (y - p.y) / L, q = Math.abs(u) * 1.1 + Math.abs(v) + Math.abs(u + v) * 0.4; if (q < near) { near = q; best = p; } }
    c.x = best.x; c.y = best.y; c.r = best.r; c.a = best.i; c.b = best.j;
  },
};
/** Each way: how its rock is `cut` (not at all, if it has none), how far one piece stands above another (`step`), how much each leans its own way (`lean`), how much its tone is its own (`own`), and, if only its faces are cut and the slopes toward the sun are left whole, how steep one is that is (`faces`). The first is the one the game has. */
export const ROCKS = {
  slabs: { cut: cut.slab, step: 3, lean: 0, own: 1, faces: 0.12 },
  crags: { cut: cut.block, step: 2, lean: 0.9, own: 0 },
  ridges: { cut: null },
};
/** The ramps its rock may be. */
export const STONES = { warm: 'slab', grey: 'crag' };
let chosen = ROCKS.slabs, stone = STONES.warm;
/** Paint mountains another way from now on (`ROCKS`, `STONES`): for the bench, and until one is settled on. */
export const paintRock = (way, of) => { chosen = ROCKS[way] ?? ROCKS.slabs; stone = STONES[of] ?? STONES.warm; };

/** How light ground is that rises by `gx` to the east and `gy` to the south for each unit along: from the left, and a little from the front, with a faint light on what's turned from that so it isn't all one dark. */
function lightOf(gx, gy) {
  const l = (0.62 * gx + 0.32 * gy + 0.6) / Math.sqrt(gx * gx + gy * gy + 1);
  return 1.45 + (l > 0 ? l * 4.4 : 0) + clamp((0.3 - l) / 0.3) * (clamp(-gx * 0.25, 0, 0.7) + clamp(-gy * 0.45, -0.7, 0.9));
}

/** How high it is at a point, the ragged edges put back that its grid is too coarse for: worked out once at points a half a unit apart, as it's asked for many times over. */
function ragged(b) {
  if (b.ragged) return b.ragged;
  const H = reader(b, worn(b).h), { d, nx: gx } = b.lie, G = 0.5, k = GRID / G, nx = Math.ceil((b.x1 - b.x0) / G) + 1, ny = Math.ceil((b.y1 - b.y0) / G) + 1, v = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!(d[Math.floor(j / k) * gx + Math.floor(i / k)] > -5)) continue;
    const x = b.x0 + i * G, y = b.y0 + j * G;
    v[j * nx + i] = H(x + noise(x / 7, y / 7, 51) * 2.4 + noise(x / 2.4, y / 2.4, 52) * 0.5, y + noise(x / 7, y / 7, 53) * 2.4 + noise(x / 2.4, y / 2.4, 54) * 0.5);
  }
  return (b.ragged = reader(b, v, G, nx, ny));
}

/** What the painters ask of a mountain: how high its rock stands at a point (`high`), and what's seen there (`seen`), a ramp and a tone put into `ink` (no ramp, `''`, where it's only the ground under it). */
function faceOf(b, way) {
  const { h, broad, proud } = worn(b), H = reader(b, h), B = reader(b, broad), P = reader(b, proud), R = ragged(b), of = stone, c = { x: 0, y: 0, r: 0, a: 0, b: 0, k: 1 }, ink = { ramp: of, tone: 0 };
  /** How high a piece of rock stands at its middle, which way it leans and how much, and how far it's cut from the rest (`k`). */
  const lean = () => {
    if (c.x === c.wx && c.y === c.wy) return; // (the same piece as the last time)
    c.wx = c.x; c.wy = c.y; c.h = H(c.x, c.y);
    c.gx = (B(c.x + 1.2, c.y) - B(c.x - 1.2, c.y)) / 2.4; c.gy = (B(c.x, c.y + 1.2) - B(c.x, c.y - 1.2)) / 2.4; c.k = way.faces ? ease((Math.max(-c.gy, -c.gx * 0.75) - way.faces) * 2.2) : 1; if (way.lean) { c.gx += (hash(c.a, c.b, 20) - 0.5) * way.lean; c.gy += (hash(c.a, c.b, 21) - 0.5) * way.lean; }
  };
  const high = (x, y) => {
    const z = R(x, y);
    if (z <= 1.5 || !way.cut) return z;
    way.cut(x, y, c); lean();
    const k = ease((z - 1.5) / 5) * c.k, gy = way.lean ? c.gy : clamp(c.gy, -0.6, 0.6) * 0.35, gx = way.lean ? c.gx : c.gx * 0.5;
    return Math.max(0, z * (1 - k) + k * (c.h + (c.r - 0.5) * way.step + gx * (x - c.x) + gy * (y - c.y)));
  };
  /** (`z` is how high it is there; `gx`, `gy` how it rises about there; `lit` whether the sun's on it; `up`, whether it's a face that stands up; and `joint`, whether the rock falls away close on its right.) */
  const seen = (x, y, z, gx, gy, lit, up, joint) => {
    // The green of the low ground runs up its gullies, and leaves the ridges between them bare.
    if (z < 13 && (z < 0.6 + clamp(-P(x, y) / 3.2) * 9 + noise(x / 5, y / 5, 61) * 1.2 + noise(x / 1.6, y / 1.6, 62) * 0.7 || z < 0.35)) {
      ink.ramp = (lit || z < 1) && z < 1.8 + noise(x / 3, y / 3, 63) * 1.4 ? '' : 'garrigue'; // (right down by its foot it's the land's own ground that's seen)
      const tone = 2.1 + clamp(gx, -1.4, 1) * 0.75 + clamp(gy, -1, 1) * 0.3;
      ink.tone = lit ? tone : Math.min(tone, 1.6) - 1.1;
      return ink;
    }
    let tone;
    if (way.cut) { way.cut(x, y, c); lean(); }
    if (way.cut && c.k > 0.5) {
      tone = lightOf(c.gx, c.gy) + (c.r - 0.5) * way.own + (c.gx > -0.5 ? clamp(-c.gy * 1.1, 0, 1.2) : 0) - (up ? 0.3 : 0) - (joint ? 1.6 : 0);
    } else {
      // (Mostly by the broad lie of it, or its shaded side is all blotches.)
      const bx = (B(x + 1, y) - B(x - 1, y)) / 2, by = (B(x, y + 1) - B(x, y - 1)) / 2, k = bx < -0.1 ? 0.7 : 0.35;
      tone = lightOf(gx * (1 - k) + bx * k, gy * (1 - k) + by * k);
    }
    ink.ramp = of;
    ink.tone = lit ? tone : Math.min(tone, 2.3) - 0.7;
    return ink;
  };
  return { high, seen };
}

/**
 * Its picture, `u` pixels to a unit, a strip of `wide` of them across at a time: `strip(i0, put)` works out one of them, in order from the west, and gives each pixel that there's anything on to `put(i, j, ramp, tone)`, with the ramp null for its shadow on
 * the low ground. Each column of it is gone up from the south, and only what isn't hidden by something nearer is seen.
 */
function viewOf(b, u, wide, way = chosen) {
  const { high, seen } = faceOf(b, way), { nx, ny, d } = b.lie, E = Math.max(1, Math.round(0.55 * u)), M = E + 1, down = Math.ceil((b.y1 - b.y0) * u), cols = wide + 2 * M, h = new Float32Array(cols * down), sh = new Float32Array(cols * down), lead = -SY / -SX, whole = Math.floor(lead), part = lead - whole, drop = Math.sqrt(1 + lead * lead) / u / LONG;
  let last = null; // the shadow over the last column but its margin of the strip before, and how high that was
  /** The rows of a column between which there's any mountain. */
  const reach = (i) => {
    const a = Math.floor(i / u / GRID);
    let j0 = ny, j1 = -1;
    for (let k = Math.max(0, a - 2); k <= Math.min(nx - 1, a + 3); k++) { let j = 0; while (j < j0 && !(d[j * nx + k] > 0)) j++; j0 = Math.min(j0, j); j = ny - 1; while (j > j1 && !(d[j * nx + k] > 0)) j--; j1 = Math.max(j1, j); }
    return j1 < 0 ? null : [Math.max(0, Math.floor((j0 - 3) * GRID * u)), Math.min(down, Math.ceil((j1 + 3) * GRID * u))];
  };
  // (The two are kept a column after another, as they're gone through.)
  return (i0, put) => {
    h.fill(0); sh.fill(-9);
    let from = down, to = 0;
    for (let k = 0; k < cols; k++) {
      const i = i0 + k - M, x = b.x0 + (i + 0.5) / u, r = reach(i), n = k * down;
      if (!r) continue;
      from = Math.min(from, r[0]); to = Math.max(to, r[1]);
      for (let j = r[0]; j < r[1]; j++) h[n + j] = high(x, b.y0 + (j + 0.5) / u);
    }
    // How high the edge of the shadow passes over each point, from the column before.
    const bottom = Math.min(down, to + SHADED * u);
    for (let k = last ? 0 : 1; k < cols; k++) {
      const n = k * down, v = n - down;
      let q = -9;
      for (let j = Math.max(whole + 1, from); j < bottom; j++) { const p = k ? Math.max(h[v + j - whole], sh[v + j - whole]) : last[j - whole]; sh[n + j] = p * (1 - part) + q * part - drop; q = p; }
    }
    last = new Float32Array(down);
    for (let j = 0, n = (wide - 1) * down; j < down; j++) last[j] = Math.max(h[n + j], sh[n + j]);
    for (let k = M; k < M + wide; k++) {
      const i = i0 + k - M, x = b.x0 + (i + 0.5) / u, X = E * down;
      let low = bottom; // the furthest up the picture that anything's been seen yet
      for (let j = bottom - 1; j >= from; j--) {
        const n = k * down + j, z = h[n];
        if (z <= 0.02) { if (j < low) { if (sh[n] > 0.5) put(i, j, null, 0); low = j; } continue; }
        const top = Math.max(0, Math.round(j - z * LIFT * u));
        if (top >= low) continue;
        const above = j >= E ? h[n - E] : 0, below = j + E < down ? h[n + E] : 0, { ramp, tone } = seen(x, b.y0 + (j + 0.5) / u, z, ((h[n + X] - h[n - X]) * u) / 2 / E, ((below - above) * u) / 2 / E, sh[n] < z + 0.4, low - top > u, h[n + down] < z - 1.2 || h[n + (M - 1) * down] < z - 1.6);
        if (ramp) for (let q = top; q < low; q++) put(i, q, ramp, tone); else if (sh[n] > z + 0.4) for (let q = top; q < low; q++) put(i, q, null, 0);
        low = top;
      }
    }
  };
}

// ---------------------------------------------------------------- the pictures

/** What the land keeps of it, for the soft ground under everything and what's seen of it far out: its colours, a texel a unit. (Quickly done, with its rock left whole, so there's something of it to be seen at once.) */
export function mountainTop(b, works = []) {
  const across = b.x1 - b.x0, down = b.y1 - b.y0, soft = new Uint8ClampedArray(across * down * 4), inks = {};
  viewOf(b, 1, across, ROCKS.ridges)(0, (i, j, ramp, tone) => {
    if (!ramp || works.some((w) => w.under(b.x0 + i + 0.5, b.y0 + j + 0.5) > -2)) return;
    const k = (inks[ramp] ??= RAMPS[ramp].map(rgb)), n = (j * across + i) * 4;
    soft.set(k[clamp(Math.round(tone), 0, k.length - 1)], n);
    soft[n + 3] = 255;
  });
  return { cv: canvasOf(soft, across, down), x0: b.x0, y0: b.y0 };
}

/** What trees, beasts and small things keep off of it, as an area of the land's rock is asked (`onRock`, land.js): all of it, and what lies hidden behind it. */
export const mountainOf = (b) => ({ cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, r: Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2, edge: (x, y) => {
  if (x < b.x0 || y < b.y0 || x > b.x1 || y > b.y1) return -9;
  let on = b.at(x, y).d + 1;
  for (let t = 4; t < 28 && on < 2; t += 4) on = Math.max(on, b.rise(x, y + t) * LIFT - t);
  return on;
} });

/** Its crisp picture, as areas of the land's rock (land.js, `drawArea`). `pace` lets a frame in between one stretch of the work and the next; `height` is the chart's, to keep its shadow off the sea. */
export async function mountainPicture(b, pace, works, height) {
  const X = b.x0, Y = b.y0, { edge } = mountainOf(b), areas = [], word = ([r, g, l], a = 255) => ((a << 24) | (l << 16) | (g << 8) | r) >>> 0, inks = {};
  worn(b);
  await pace();
  // (What multiplying by SHADE does to pale ground, near enough.)
  const deep = 1 - Math.min(...rgb(SHADE)) / 255, dark = word(rgb(SHADE).map((v) => Math.max(0, (190 * (v / 255) - 190 * (1 - deep)) / deep)), Math.round(255 * deep));
  const wide = Math.round(PIECE * U), high = Math.round(TALL * U), down = Math.ceil((b.y1 - Y) * U), strip = viewOf(b, U, wide), im = new Uint32Array(wide * down);
  for (let i0 = 0; i0 < (b.x1 - X) * U; i0 += wide) {
    im.fill(0);
    strip(i0, (i, j, ramp, tone) => {
      if (!ramp) { if (height(X + (i + 0.5) / U, Y + (j + 0.5) / U) > 0) im[j * wide + i - i0] = dark; return; }
      const k = (inks[ramp] ??= RAMPS[ramp].map((c) => word(rgb(c))));
      im[j * wide + i - i0] = k[clamp(Math.round(tone), 0, k.length - 1)];
    });
    await pace();
    for (let j0 = 0; j0 < down; j0 += high) {
      const tall = Math.min(high, down - j0);
      let a0 = wide, a1 = 0, b0 = tall, b1 = 0;
      for (let j = 0; j < tall; j++) for (let i = 0; i < wide; i++) if (im[(j0 + j) * wide + i]) { if (i < a0) a0 = i; if (i >= a1) a1 = i + 1; if (j < b0) b0 = j; b1 = j + 1; }
      if (a0 >= a1) continue;
      // (No more of it kept than there's anything in.)
      a0 = 22 * Math.floor(a0 / 22); b0 = 22 * Math.floor(b0 / 22);
      const w = Math.min(wide - a0, 2 * Math.ceil((a1 - a0) / 2)), h = 2 * Math.ceil((b1 - b0) / 2), of = new Uint32Array(w * h);
      for (let j = 0; j < h && j0 + b0 + j < down; j++) of.set(im.subarray((j0 + b0 + j) * wide + a0, (j0 + b0 + j) * wide + a0 + w), j * w);
      const cv = canvasOf(of, w, h), { cv: plain, g } = paperOf(w >> 1, h >> 1), x0 = X + (i0 + a0) / U, y0 = Y + (j0 + b0) / U;
      g.drawImage(cv, 0, 0, w >> 1, h >> 1);
      areas.push({ of: b, cv, plain, x0, y0, w, h, cx: x0 + w / U / 2, cy: y0 + h / U / 2, r: Math.hypot(w, h) / U / 2, edge });
    }
    await pace();
  }
  return areas;
}
