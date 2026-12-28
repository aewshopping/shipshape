// How a bluff looks (`bluffs.js` has its shape): a scarp whose face alone is steep, and rock, hung from its brow to its foot, with the ground behind falling gently back. The ground on top lies where it lies on
// the map, never lifted up the picture, so it hides no ship behind it, and whatever stands on it is drawn where it stands. Each is one picture, painted as its land is made and laid on the ground, under
// its shadows and the trees. `lab/heights.html` shows it, on a shore that looks north and on one that looks south.

import { wave } from './bluffs.js';
import { CAST, SX, SY } from './land.js';
import { RAISED } from './config.js';
import { ART_UNIT as U, canvasOf, hash, paperOf } from './pixels.js';
import { RAMPS, SHADE } from './palette.js';

const STEP = RAISED.step;
const LIFT = 17.3, BACK = 10.5;    // pixels of face to a level: on the south side, and on the north
const SHADED = 16;                 // units before its edge that its shadow and its fallen stones reach
const BROW = 17;                   // ...and units behind it that the scrub and stones of its brow do
const NEAR = 4, PIECE = 32;        // units a side of the squares felt for near the edge, and along each piece of its picture
/** What a bluff is made of on each kind of land, by its look (`LOOKS`): the ramps of its rock, its ground and its scrub, and how thickly that grows by the brow. The rest have the desert's, till the owner has passed one of their own. */
const MADE = { limestone: { rock: 'lime', top: 'garrigue', green: 'maquis', thick: 0.55 }, desert: { rock: 'stone', top: 'desert', green: 'scrub', thick: 0.2 } };
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const ease = (t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

/** Each pixel of a triangle whose corners carry values, with those values there. Its edges are its neighbours' too, so nothing shows between them. */
export function fill([a, b, c], W, H, each) {
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (Math.abs(area) < 1e-6) return;
  for (let j = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) - 0.5)); j <= Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); j++) for (let i = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) - 0.5)); i <= Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); i++) {
    const x = i + 0.5, y = j + 0.5, u = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / area, v = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / area, w = 1 - u - v;
    if (u >= -0.02 && v >= -0.02 && w >= -0.02) each(j * W + i, a[2].map((q, k) => q * u + b[2][k] * v + c[2][k] * w));
  }
}

/** Low scrub, and here and there a stone (below 0): its tone at a point, lit from the upper left, or null for bare ground. `grows` says whether one may stand with its middle at a point. */
function scrub(x, y, thick, grows) {
  const G = 4.6, a = Math.floor(x / G), b = Math.floor(y / G);
  if (hash(a, b, 31) > thick) return null;
  const cx = (a + 0.25 + hash(a, b, 33) * 0.5) * G, cy = (b + 0.25 + hash(a, b, 34) * 0.5) * G, r = 0.45 + hash(a, b, 32) * 0.65, dx = x - cx, dy = y - cy, ragged = r * (0.8 + hash(Math.floor(x * U), Math.floor(y * U), 35) * 0.4);
  if (dx * dx + dy * dy * 1.4 > ragged * ragged) return null;
  if (!grows(cx, cy)) return null; // (all of it or none, never one cut in half)
  const tone = 2 - ((dx + dy) / r) * 1.2;
  return hash(a, b, 36) < 0.25 ? -Math.max(1, tone + 1.6) : Math.max(0.01, tone);
}

/**
 * The ground on top of a bluff, on land of the look named `look`: its colour, palest where it's highest and fading into the land behind, a texel a unit, for the soft ground under everything. Quickly done, so it's there
 * with the first of the land.
 */
export function topOf(b, look) {
  const { back } = b, { top } = MADE[look] ?? MADE.desert, ink = RAMPS[top].map(rgb), at = (tone) => ink[Math.max(0, Math.min(ink.length - 1, tone))];
  const across = b.x1 - b.x0, down = b.y1 - b.y0, soft = new Uint8ClampedArray(across * down * 4);
  for (let j = 0, n = 0; j < down; j++) for (let i = 0; i < across; i++, n += 4) {
    const g = b.at(b.x0 + i + 0.5, b.y0 + j + 0.5);
    if (g.d < 0 || g.d > back || g.crest < 0.4) continue;
    const t = 2.4 + g.crest / STEP, lo = at(Math.floor(t)), hi = at(Math.floor(t) + 1), k = t - Math.floor(t);
    for (let q = 0; q < 3; q++) soft[n + q] = lo[q] + (hi[q] - lo[q]) * k;
    soft[n + 3] = 230 * ease(g.h / 13);
  }
  return { cv: canvasOf(soft, across, down), x0: b.x0, y0: b.y0 };
}

/** What trees, beasts and small things keep off of a bluff, its face and its brow, as an area of the land's rock is asked (`onRock`, land.js): they have the slope behind. */
export const faceOf = (b) => ({ cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, r: Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2, edge: (x, y) => { const g = b.at(x, y); return g.crest < 0.8 ? -9 : Math.min(g.d + 6, 11 - g.d); } });

/**
 * The crisp picture of a bluff's face, its brow and its shadow, as areas of the land's rock (land.js, `drawArea`), a piece to each stretch of it so little is kept that's empty. `pace` lets a frame in between one
 * stretch of the work and the next.
 */
export async function paintBluff(b, look, pace, works = []) {
  const { seed } = b, { rock, top, green, thick } = MADE[look] ?? MADE.desert, lie = (x, y) => b.at(x, y);
  // Each point of its edge, and where the foot of the face lies below it: every piece of the face hangs between two of these and the two feet under them, so wherever it turns the whole of it joins.
  // (Its stones spill a little further here than there.)
  const edge = b.edge.map((p) => {
    const deep = (((BACK + (LIFT - BACK) * ease((p.ny + 0.35) / 1.35)) * p.h) / STEP / U) * (1 + wave(p.s / 4.2, seed + 2) * 0.2);
    return { ...p, fx: p.x + p.nx * deep, fy: p.y + p.ny * deep };
  });
  const X = b.x0, Y = b.y0, across = b.x1 - X, down = b.y1 - Y, W = across * U, H = down * U;
  const inks = Object.fromEntries([rock, top, green].map((k) => [k, RAMPS[k].map(rgb)])), ink = (ramp, tone) => inks[ramp][Math.max(0, Math.min(inks[ramp].length - 1, Math.round(tone)))];
  // The rest is worked out only near the edge (`near`, a square of `NEAR` units at a time).
  const im = new Uint8ClampedArray(W * H * 4), high = new Float32Array(W * H), cols = Math.ceil(across / NEAR), near = new Uint8Array(cols * Math.ceil(down / NEAR));
  for (let n = 0; n < near.length; n++) { const g = lie(X + ((n % cols) + 0.5) * NEAR, Y + (Math.floor(n / cols) + 0.5) * NEAR); near[n] = g.crest > 0.2 && g.d > -SHADED - NEAR && g.d < BROW + NEAR ? 1 : 0; }
  const put = (n, c, a = 255) => { for (let q = 0; q < 3; q++) im[n * 4 + q] = c[q]; im[n * 4 + 3] = a; };
  /** Each pixel near the edge, a row at a time. */
  const each = async (fn) => {
    for (let j = 0; j < H; j++, await pace()) {
      const row = Math.floor((j + 0.5) / U / NEAR) * cols;
      for (let i = 0; i < W; i++) if (near[row + Math.floor((i + 0.5) / U / NEAR)]) fn(i, j, j * W + i);
    }
  };
  const room = (x, y) => { const g = lie(x, y); return g.crest > 3 && g.d > 4.5 && g.d < BROW - 2 && !works.some((w) => w.under(x, y) > -1.5); };
  // Bare rock along the brow, and the scrub and stones behind it.
  await each((i, j, n) => {
    const x = X + (i + 0.5) / U, y = Y + (j + 0.5) / U, g = lie(x, y);
    if (g.crest < 0.4 || g.d < -1 || g.d > BROW) return;
    if (g.d < 4) {
      const { s, d } = b.from(x, y), brow = (1.1 + wave(s / 2.6, seed + 5) * 0.7 + wave(s / 11, seed + 6) * 0.9) * Math.min(1, g.crest / 6); // (by the edge itself, where a hair's breadth shows)
      if (d < 0) return;
      high[n] = g.crest;
      if (d < brow) put(n, ink(rock, d < 0.3 ? 5 : 4 - (hash(Math.floor(s / 1.7), Math.floor(d / 0.9), 6) < 0.2 ? 1 : 0)));
      return;
    }
    high[n] = g.h;
    const tuft = scrub(x, y, thick, room);
    if (tuft !== null) put(n, ink(tuft < 0 ? rock : green, Math.abs(tuft)));
  });
  // Its shadow on the low ground, from the edge, whose foot lies as far down the picture as its face is tall (what multiplying by SHADE does to pale ground, near enough).
  const deep = 1 - Math.min(...rgb(SHADE)) / 255, dark = rgb(SHADE).map((v) => Math.max(0, (190 * (v / 255) - 190 * (1 - deep)) / deep));
  const shaded = (i, j) => {
    for (let z = 18; z > 1; z -= 1.5) for (let t = 2; t < z * CAST * U; t += 1.5) { const p = Math.round(i + SX * t), q = Math.round(j + SY * t - (z / STEP) * LIFT * 0.8); if (p >= 0 && q >= 0 && p < W && high[q * W + p] >= z - 0.2) return true; }
    return false;
  };
  await each((i, j, n) => { if (high[n]) return; const { d } = lie(X + i / U, Y + j / U); if (d > -SHADED && d < 1 && shaded(i, j)) put(n, dark, 255 * deep); });
  // Its face, piece by piece, each hung between two points of the edge and their feet.
  for (let k = 0; k < edge.length - 1; k++) {
    const a = edge[k], b = edge[k + 1];
    if (a.h < 0.3 && b.h < 0.3) continue;
    const to = (x, y, p, f) => [(x - X) * U, (y - Y) * U, [f, p.s, p.h, p.nx * SX + p.ny * SY]], quad = [to(a.x, a.y, a, 0), to(b.x, b.y, b, 0), to(b.fx, b.fy, b, 1), to(a.fx, a.fy, a, 1)];
    for (const tri of [[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]]) fill(tri, W, H, (n, [f, s, tall, sun]) => {
      const up = tall * (1 - f), lean = s + up * 0.12; // units above its foot
      let ramp = rock, tone = 2.5 + sun * 1.5 + wave(lean / 3.3, seed + 3) * 0.9 + wave(lean / 1.1, seed + 4) * 0.35;
      // A bed of harder rock juts about a level up, wandering and broken, with its own shadow under it, so a captain sees two tiers; and a thin one here and there.
      const two = ease((tall - STEP - 2) / 4), over = up - STEP + 0.6 - wave(s / 7, seed + 7) * 1.9 - wave(s / 2.4, seed + 11) * 0.7, wide = (0.95 + wave(s / 5, seed + 10) * 0.95) * two;
      if (over > 0 && over < wide * 1.5) tone = 4 + sun * 0.7; else if (over <= 0 && over > -wide * 1.7) tone -= 1.3;
      const bed = up - 4.4 - wave(s / 17, seed + 8) * 2;
      if (Math.abs(bed) < 0.4 && wave(s / 6, seed + 9) > 0) tone += 0.8;
      // Cracks from the brow, of their own lengths; and stones and earth fallen along its foot, so it ends in no hard line.
      const c = Math.floor(lean / 2.7);
      if (lean / 2.7 - c < 0.11 && hash(c, seed, 25) < 0.55 && f < 0.3 + hash(c, seed, 26) * 0.6) tone -= 1.2;
      const low = up / Math.min(3.2, tall * 0.4 + 0.3);
      if (low < 1) { const lump = hash(Math.floor(s / 0.9), Math.floor(up / 0.8), seed + 27); if (lump > 0.35 + low) tone += 1.1; else if (lump < 0.25) tone -= 0.7; }
      if (f < 0.05) tone = Math.max(tone, 3.6);
      put(n, ink(ramp, tone));
    });
  }
  // Cut into pieces, each no taller than what there is of it.
  const areas = [], wide = PIECE * U, { edge: edgeAt } = faceOf(b); // (to what grows, only the face and the strip by the brow are rock)
  for (let i0 = 0; i0 < W; i0 += wide) {
    await pace();
    const w = Math.min(wide, W - i0);
    let j0 = H, j1 = 0;
    for (let j = 0; j < H; j++) for (let i = i0; i < i0 + w; i++) if (im[(j * W + i) * 4 + 3]) { j0 = Math.min(j0, j); j1 = j + 1; break; }
    if (j0 >= j1) continue;
    j0 = 11 * Math.floor(j0 / 11); // (two units: a whole number of the map's pixels, and of the smaller picture's)
    const h = Math.min(H - j0, 2 * Math.ceil((j1 - j0) / 2)), part = new Uint8ClampedArray(w * h * 4);
    for (let j = 0; j < h; j++) part.set(im.subarray(((j0 + j) * W + i0) * 4, ((j0 + j) * W + i0 + w) * 4), j * w * 4);
    const cv = canvasOf(part, w, h), { cv: plain, g } = paperOf(w >> 1, h >> 1), x0 = X + i0 / U, y0 = Y + j0 / U;
    g.drawImage(cv, 0, 0, w >> 1, h >> 1);
    areas.push({ cv, plain, x0, y0, w, h, cx: x0 + w / U / 2, cy: y0 + h / U / 2, r: Math.hypot(w, h) / U / 2, edge: edgeAt });
  }
  return areas;
}

/** Whether what's planted at a point near a bluff has a place there: of the blocks a rocky place is heaped with, only a few small ones, fallen to the foot of its face. */
export function grows(bluff, x, y, sp, blocks) {
  if (!blocks?.includes(sp) || x < bluff.x0 || y < bluff.y0 || x > bluff.x1 || y > bluff.y1) return true;
  const { d, crest } = bluff.at(x, y);
  if (crest < 0.8) return true;
  return Math.abs(d) >= 14 || (d < -1.5 && sp.w < 20 && (Math.floor(x * 7) & 3) === 0);
}
