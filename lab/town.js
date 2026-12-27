// A sample of Tripoli's town, castle and mole, laid where the plate of 1764 has them (js/ports.js): for the owner to pass before any of it goes in the
// game (GUIDES/map-types.md, step 4), so no rule knows of it. No picture is stored: every house is worked out. `paintTown` paints it a strip at a
// time from the northern edge down; run as a worker, this is told `{ when: 'day' or 'night', part, of }` and sends each strip of its share as it's done. lab/town.html shows it.
import { ART_UNIT as U, hash } from '../js/pixels.js';
import { RAMPS, SHADE, relight } from '../js/palette.js';
import { PORTS, placed } from '../js/ports.js';

const port = PORTS.tripoli, ring = (pts) => pts.map(([x, y]) => placed(port, x, y));

// ---------------------------------------------------------------- the plan, off the plate
const WALLS = ring([[132, 455], [180, 450], [234, 449], [241, 470], [250, 490], [272, 516], [298, 541], [286, 556], [304, 590], [238, 602], [222, 604], [200, 597], [142, 550], [122, 540], [130, 535]]);
const CASTLE = ring([[301, 540], [312, 539], [326, 552], [329, 565], [318, 573], [316, 588], [303, 586], [291, 562]]);
const MOLE = ring([[318, 418], [329, 426], [355, 474], [349, 480], [341, 474], [312, 428]]);
const MOSQUES = [[252, 520, 24, 17], [196, 480, 20, 15], [226, 568, 20, 14], [168, 520, 17, 13]].map(([x, y, w, h]) => { const [wx, wy] = placed(port, x, y); return { x: wx, y: wy, w, h }; });
const TURN = 0.62, C = Math.cos(TURN), S = Math.sin(TURN); // the lie of its lanes, along the harbour

/** How far inside a ring a point lies (below 0, outside), and how far along it the nearest place on it is. */
function inside(pts, x, y) {
  let near = Infinity, along = 0, run = 0, is = false;
  for (let k = 0; k < pts.length; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[(k + 1) % pts.length], ex = bx - ax, ey = by - ay, l = Math.sqrt(ex * ex + ey * ey);
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (l * l))), dx = x - ax - ex * t, dy = y - ay - ey * t, d = dx * dx + dy * dy;
    if (d < near) { near = d; along = run + t * l; }
    run += l;
    if ((ay > y) !== (by > y) && x < ax + (ex * (y - ay)) / ey) is = !is;
  }
  near = Math.sqrt(near);
  return { d: is ? near : -near, along };
}
/** Whether a point lies in the box about a ring, `pad` units beyond it: most of the picture is nowhere near the mole or the castle, and needn't be measured against them. */
const boxOf = (pts, pad) => [0, 1].flatMap((n) => [Math.min(...pts.map((p) => p[n])) - pad, Math.max(...pts.map((p) => p[n])) + pad]);
const by = ([x0, x1, y0, y1], x, y) => x > x0 && x < x1 && y > y0 && y < y1;
const NEAR_MOLE = boxOf(MOLE, 0), NEAR_CASTLE = boxOf(CASTLE, 5), NEAR_TOWN = boxOf(WALLS, 5), TOWERS = CASTLE.filter((_, k) => k % 2 === 0), OUT = { d: -Infinity, along: 0 };
const corner = (pts, x, y, half) => pts.some(([a, b]) => Math.max(Math.abs(x - a), Math.abs(y - b)) < half);
const none = { h: 0, m: null };
/** The top of a wall `d` in from its face: merlons along the outer edge, the walk behind. */
const wallTop = (h, d, along, m = 'wall') => ({ h: d < 0.8 ? h + (along % 2.2 < 1.3 ? 1 : 0.2) : h - 0.3, m, tone: d < 0.8 ? 4 : 3 });

/** What stands at a point of the world: `{ h, m, tone, k }`, how high, of what, how pale, and which house it is. */
function standing(x, y) {
  const mole = by(NEAR_MOLE, x, y) ? inside(MOLE, x, y) : OUT;
  if (mole.d > 0) return mole.d < 1.1 && x > MOLE[0][0] && mole.along < 100 ? { h: 2.9, m: 'quay', tone: 4 } : { h: 1.7, m: 'quay', tone: 3 };
  const close = by(NEAR_CASTLE, x, y), keep = close ? inside(CASTLE, x, y) : OUT;
  if (close && corner(TOWERS, x, y, 4.6)) return wallTop(9.5, 4.6 - Math.max(...CASTLE.map(([a, b]) => Math.max(Math.abs(x - a), Math.abs(y - b))).filter((v) => v < 4.6)), x + y, 'castle');
  if (keep.d > 0) {
    if (keep.d < 4) return wallTop(8, keep.d, keep.along, 'castle');
    // Within, the Pasha's house against the west wall about a court of its own, a domed chapel to it, a barrack along the south, and an open yard with palms.
    const [kx, ky] = placed(port, 315, 562), u = x - kx, v = y - ky, box = (a, b, w, h) => Math.min(u - a, a + w - u, v - b, b + h - v);
    for (const [k, [a, b, w, h, tall]] of [[-15, -19, 17, 15, 7], [-13, 3, 12, 8, 5.4], [-6, 15, 17, 7, 5]].entries()) {
      const e = box(a, b, w, h), court = k === 0 ? box(a + 5, b + 5, 7, 5.5) : -1;
      if (e > 0 && court < 0) return e < 0.45 || (court > -0.45 && k === 0) ? { h: tall + 0.5, m: 'roof', tone: 5, k: k * 3 } : { h: tall, m: 'roof', tone: 4, k: k * 3 };
    }
    const dome = Math.hypot(u - 9, v + 6);
    if (dome < 3.2) return { h: 4.4 + Math.sqrt(Math.max(0, 10.2 - dome * dome)) * 0.9, m: 'dome', tone: 5 };
    for (const [a, b] of [[4, 6], [9, 9], [12, 4], [-6.6, -11.4]]) { const d = Math.hypot(u - a, v - b); if (d < 1.6) return { h: 3 + (1.6 - d), m: 'leaves', tone: 2 + (hash(Math.floor(x * U), Math.floor(y * U), 5) > 0.5 ? 1 : 0) }; }
    return { h: 0.8, m: 'yard', tone: 3 };
  }
  if (!by(NEAR_TOWN, x, y)) return none;
  const town = inside(WALLS, x, y);
  if (corner(WALLS, x, y, 4)) return wallTop(7.2, 4 - Math.max(...WALLS.map(([a, b]) => Math.max(Math.abs(x - a), Math.abs(y - b))).filter((v) => v < 4)), x + y);
  if (town.d <= 0) return none;
  if (town.d < 3) return wallTop(5.6, town.d, town.along);
  if (town.d < 5.5) return { h: 0, m: 'lane', tone: 3 };
  for (const [k, M] of MOSQUES.entries()) {
    const u = (x - M.x) * C + (y - M.y) * S, v = -(x - M.x) * S + (y - M.y) * C, e = Math.min(M.w / 2 - Math.abs(u), M.h / 2 - Math.abs(v));
    const mu = u + M.w / 2 + 1.2, mv = v - M.h / 2 + 2, r = Math.max(Math.abs(mu), Math.abs(mv), (Math.abs(mu) + Math.abs(mv)) * 0.72);
    if (r < 2.3 && r > 1.6) return { h: 11.6, m: 'minaret', tone: 5 }; // the gallery he calls from
    if (r <= 1.6) return r < 1.35 ? { h: 14 + (1.35 - r) * 3.4, m: 'tiles', tone: 1 } : { h: 13.6, m: 'minaret', tone: 5 };
    if (e < -2.4) continue;
    if (e < 0) return { h: 0, m: 'lane', tone: 4 };
    if (e < 0.5) return { h: 5.2, m: 'mosque', tone: 5, k };
    // Its roof all small domes, in rows, and the great one over the middle.
    const big = Math.hypot(u - 2, v);
    if (big < 3.9) return { h: 5.4 + Math.sqrt(Math.max(0, 15.2 - big * big)) * 0.95, m: 'dome', tone: 5 };
    const a = ((u + 60) % 4.1) - 2.05, b = ((v + 61.5) % 4.1) - 2.05, d = Math.hypot(a, b);
    return d < 1.75 ? { h: 4.8 + Math.sqrt(Math.max(0, 3.07 - d * d)) * 0.85, m: 'dome', tone: 5 } : { h: 4.7, m: 'mosque', tone: 4, k };
  }
  // The houses, shoulder to shoulder in little blocks, with crooked lanes between.
  const u0 = x * C + y * S, v0 = -x * S + y * C, u = u0 + 2.6 * Math.sin(v0 / 31) + 1.1 * Math.sin(v0 / 9.3 + Math.floor(u0 / 60) * 2), BU = 27, bu = Math.floor(u / BU);
  const v = v0 + 2.2 * Math.sin(u0 / 37 + 2) + (hash(bu, 6, 9) - 0.5) * 0.16 * (u - bu * BU) + hash(bu, 5, 9) * 18, BV = 18.4, bv = Math.floor(v / BV), ru = u - bu * BU, rv = v - bv * BV;
  if (ru < 2.1 || rv < 1.9) {
    // Here and there a merchant's awning over the lane.
    const a = hash(Math.floor(u / 5), Math.floor(v / 5), 31);
    return a > 0.9 ? { h: 2.2, m: 'awning', tone: Math.floor((ru < 2.1 ? v : u) * 1.6) % 2, k: Math.floor(a * 1000) % 3 } : { h: 0, m: 'lane', tone: 3 };
  }
  const split = 7.4 + hash(bu, bv, 12) * 2.6, uu = ru - 2.1, two = split + 7.2 + hash(bu, bv, 13) * 2, lot = uu < split ? 0 : uu < two ? 1 : 2, l0 = [0, split, two][lot], l1 = [split, two, BU - 2.1][lot];
  const cut = 6.6 + hash(bu * 3 + lot, bv, 14) * 3.2, vv = rv - 1.9, row = vv < cut ? 0 : 1, w0 = row ? cut : 0, w1 = row ? BV - 1.9 : cut;
  const k = bu * 71 + bv * 13 + lot * 5 + row, H = (n) => hash(k, n, 77), e = Math.min(uu - l0, l1 - uu, vv - w0, w1 - vv), tall = 2.7 + H(1) * 2.4;
  const a = uu - (l0 + l1) / 2, b = vv - (w0 + w1) / 2;
  if (H(2) < 0.05) { const d = Math.hypot(a, b); return d < 2.6 ? { h: tall + Math.sqrt(Math.max(0, 6.8 - d * d)) * 0.8, m: 'dome', tone: 5 } : { h: tall, m: 'roof', tone: 4, k }; }
  if (e < 0.42) return { h: tall + 0.55, m: 'roof', tone: 5, k };
  if (H(3) < 0.36 && Math.abs(a) < 1.9 && Math.abs(b) < 1.6) {
    const d = Math.hypot(a, b);
    return H(4) < 0.45 && d < 1.3 ? { h: 2.4 + (1.3 - d), m: 'leaves', tone: 2 + (hash(Math.floor(x * U), Math.floor(y * U), 5) > 0.5 ? 1 : 0) } : { h: 0, m: 'yard', tone: 2 };
  }
  if (H(5) < 0.3 && a > 0.6 && a < 2.6 && b > 0.4 && b < 2.2) return { h: tall + 1.7, m: 'roof', tone: 5, k }; // the head of its stair
  return { h: tall, m: 'roof', tone: 4, k };
}

// ---------------------------------------------------------------- painting it
const ISO = 0.35, CAST = 0.45, SX = -0.6, SY = -0.8; // as land.js has them
const OF = { wall: 'tufa', castle: 'tufa', quay: 'tufa', lane: 'desert', yard: 'desert', minaret: 'lime', mosque: 'lime', dome: 'lime', tiles: 'green', leaves: 'date' };
const HOUSES = ['lime', 'lime', 'lime', 'beach', 'beach', 'tufa'], CLOTHS = ['red', 'blue', 'tan'];
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));


const [X0, Y0] = placed(port, 112, 405), [X1, Y1] = placed(port, 362, 612);
/** Where the picture lies in the world, and its size in pixels of art. */
export const TOWN = { x: X0, y: Y0, w: X1 - X0, h: Y1 - Y0, W: Math.round((X1 - X0) * U), H: Math.round((Y1 - Y0) * U) };
/** Where its people may walk (`walk`), a square of `CELL` pixels of art at a time: nowhere a roof or an awning hides the ground, so nobody need be drawn behind one. */
export const CELL = 2, [LANE, DOOR, QUAY, YARD] = [1, 2, 3, 4], WIDE = Math.ceil(TOWN.W / CELL), DEEP = Math.ceil(TOWN.H / CELL);
/** Units each stands above the ground. */
export const RISE = { [LANE]: 0, [DOOR]: 0, [QUAY]: 1.7, [YARD]: 0.8 };
const { W, H } = TOWN, UP = 48, DOWN = 40; // rows to the north whose shadows may reach a row, and to the south whose roofs may

/** What the ground is to walk on at a pixel of the picture: nothing (0) where something hides it, or there's no room to stand. */
function footing(i, j, row) {
  const p = row(j).at[i], kind = p.m === 'lane' ? LANE : p.m === 'quay' && p.h < 2 ? QUAY : p.m === 'yard' && p.h ? YARD : 0;
  if (!kind) return 0;
  const lift = Math.round(p.h * ISO * U);
  for (const side of [-1, 1]) if (row(j).at[i + side]?.m !== p.m) return 0;
  for (let t = 1; t < DOWN; t++) if (Math.round(row(j + t).high[i] * ISO * U) >= t + lift) return 0;
  // Right under a house's wall there's a door to go in at.
  return kind === LANE && j > 3 && row(j - 3).at[i].m === 'roof' ? DOOR : kind;
}

/** One strip of the picture, rows `a` to `b`: the town's pixels, and those of its shadow on the ground outside. `row(j)` gives a row of what stands there. */
function strip(a, b, row) {
  const im = new Uint8ClampedArray(W * (b - a) * 4), un = new Uint8ClampedArray(W * (b - a) * 4), shade = rgb(SHADE), dark = shade.map((v) => v / 255);
  const tops = []; // (how high it stands, row by row, for all the rows a shadow may come from, and the highest of them all)
  let top = 0;
  for (let j = Math.max(0, a - UP); j < b + DOWN; j++) { tops[j] = row(j).high; for (const h of tops[j]) if (h > top) top = h; }
  const shaded = (i, j, up) => {
    for (let t = 1; t < UP; t++) {
      const p = Math.round(i + SX * t), q = Math.round(j + SY * t);
      const over = up + t / (CAST * U) + 0.15;
      if (p < 0 || q < 0 || over > top) return false;
      if (tops[q][p] > over) return true;
    }
    return false;
  };
  const put = (i, j, ramp, tone, dim) => {
    if (j < a || j >= b) return;
    const r = inks[ramp], c = r[Math.max(0, Math.min(r.length - 1, Math.round(tone)))], k = ((j - a) * W + i) * 4;
    for (let q = 0; q < 3; q++) im[k + q] = c[q] * (dim ? dark[q] : 1);
    im[k + 3] = 255;
  };
  for (let j = a; j < b + DOWN; j++) {
    const here = row(j), next = row(j + 1);
    for (let i = 0; i < W; i++) {
      const p = here.at[i];
      if (!p.m) {
        if (j < b && shaded(i, j, 0)) un.set([...shade, 255], ((j - a) * W + i) * 4);
        continue;
      }
      const up = Math.round(p.h * ISO * U), ramp = p.m === 'roof' ? HOUSES[Math.abs(p.k * 7) % HOUSES.length] : p.m === 'awning' ? (p.tone ? 'canvas' : CLOTHS[p.k]) : OF[p.m];
      let tone = p.m === 'awning' ? 2 : p.tone;
      if (p.m === 'dome' || p.m === 'tiles') tone += Math.max(-2.4, Math.min(1, ((j > 1 && i > 0 ? row(j - 2).high[i - 1] : p.h) - (i < W - 1 ? row(j + 2).high[i + 1] : p.h)) * 1.5)) - (p.m === 'dome' ? 0.6 : 0);
      else if (p.m === 'lane' || p.m === 'yard' || p.m === 'quay') tone += hash(i, j, 8) > 0.94 ? -1 : 0;
      if (p.m === 'quay' && p.h < 2 && (j % 7 === 0 || (i + (Math.floor(j / 7) % 2) * 5) % 11 === 0)) tone -= 0.6;
      put(i, j - up, ramp, tone, j - up < b && shaded(i, j, p.h));
      // Its face to the south, down to whatever stands before it.
      const low = Math.round(next.high[i] * ISO * U), tall = up - low;
      for (let t = 1; t <= tall; t++) { // (to the very foot of it: a row short, and whatever lies behind shows through)
        let r = ramp, k = p.m === 'awning' ? 1 : tone - 1.7;
        if (p.m === 'roof' && tall > 5) {
          const c = (i + Math.abs(p.k) * 3) % 13;
          if (c < 2 && t > 2 && t < 5 && hash(Math.floor(i / 13), p.k, 6) < 0.5) { r = 'ink'; k = 1; } else if (c > 6 && c < 9 && tall - t < 4 && low === 0 && hash(Math.floor(i / 13), p.k, 7) < 0.45) { r = 'wood'; k = 1; }
        } else if (p.m === 'minaret' && i % 3 === 0 && t % 7 === 4) { r = 'ink'; k = 1; } else if (['wall', 'castle', 'quay'].includes(p.m) && (t % 4 === 0 || (i + (Math.floor(t / 4) % 2) * 4) % 8 === 0)) k -= 0.7;
        put(i, j - up + t, r, k, false);
      }
    }
  }
  const walk = new Uint8Array(WIDE * Math.ceil((b - a) / CELL));
  for (let j = a; j < b; j += CELL) for (let i = 0; i < W; i += CELL) walk[((j - a) / CELL) * WIDE + i / CELL] = footing(i, j, row);
  return { im, un, walk };
}

let inks = null;
/** Paint it all by the light of `when`, handing each strip to `done(from, to, { im, un, walk })`; or only the `part`th share of it, `of` so many, as each stands by itself. */
export function paintTown(when, done, part = 0, of = 1, deep = 96) {
  relight(when);
  inks = Object.fromEntries(Object.entries(RAMPS).map(([k, r]) => [k, r.map(rgb)]));
  const kept = new Map();
  const row = (j) => {
    let r = kept.get(j);
    if (!r) {
      r = { at: new Array(W), high: new Float32Array(W) };
      for (let i = 0; i < W; i++) r.high[i] = (r.at[i] = standing(X0 + (i + 0.5) / U, Y0 + (j + 0.5) / U)).h;
      kept.set(j, r);
    }
    return r;
  };
  const strips = Math.ceil(H / deep);
  for (let k = Math.floor((strips * part) / of); k < Math.floor((strips * (part + 1)) / of); k++) {
    const a = k * deep, b = Math.min(H, a + deep);
    done(a, b, strip(a, b, row));
    for (const j of kept.keys()) if (j < b - UP - 2) kept.delete(j);
  }
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data: { when, part, of } }) => paintTown(when, (from, to, it) => self.postMessage({ when, from, to, ...it }, [it.im.buffer, it.un.buffer, it.walk.buffer]), part, of);
}
