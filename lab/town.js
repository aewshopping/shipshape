// A sample of Tripoli's town, castle and mole, laid where the plate of 1764 has them (js/ports.js): for the owner to pass before any of it goes in the
// game (GUIDES/map-types.md, step 4), so no rule knows of it. No picture is stored: every house is worked out. `paintTown` paints it a strip at a
// time from the northern edge down; run as a worker, this is told `{ when: 'day' or 'night', part, of, look }` and sends each strip of its share as it's done. lab/town.html shows it.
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
const [KX, KY] = placed(port, 315, 562);                   // the middle of the castle's yard
const MA = Math.atan2(56, 37), MC = Math.cos(MA), MS = Math.sin(MA); // the way the mole runs out

/** Its colours, a ramp for each thing: `houses` their walls and `floors` their roofs, one of each to a house. `bright` is whitewash under a red castle; `old` is bare honey stone, a third of it washed. */
export const STYLES = {
  bright: { houses: ['white', 'white', 'white', 'white', 'lime', 'beach', 'earth'], floors: ['white', 'lime', 'lime', 'beach', 'beach', 'tufa'],
    of: { wall: 'tufa', castle: 'stone', quay: 'tufa', slab: 'tufa', shed: 'white', palace: 'white', dome: 'white', minaret: 'white', mosque: 'white' } },
  old: { houses: ['lime', 'lime', 'beach', 'beach', 'tufa', 'tufa', 'desert'], floors: ['lime', 'beach', 'beach', 'tufa', 'tufa', 'desert'],
    of: { wall: 'desert', castle: 'tufa', quay: 'tufa', slab: 'beach', shed: 'beach', palace: 'lime', dome: 'lime', minaret: 'lime', mosque: 'lime' } },
};
const OF = { lane: 'desert', yard: 'beach', tiles: 'fern', leaves: 'date', hedge: 'maquis', soil: 'earth', beds: 'meadow', pool: 'shoal', timber: 'wood', sacks: 'canvas', bales: 'straw', rock: 'oldrock' };
let style = STYLES.bright;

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
const NEAR_MOLE = boxOf(MOLE, 0), NEAR_CASTLE = boxOf(CASTLE, 9), NEAR_TOWN = boxOf(WALLS, 6), OUT = { d: -Infinity, along: 0 };
const none = { h: 0, m: null };
const box = (u, v, a, b, w, h) => Math.min(u - a, a + w - u, v - b, b + h - v);
const ball = (d, r, squat = 1) => Math.sqrt(Math.max(0, r * r - d * d)) * squat;
const speck = (x, y) => hash(Math.floor(x * U), Math.floor(y * U), 5);

/** The castle's bastions, one at every other corner, each turned to look out along the middle of it; and the town's towers, round. */
const BASTIONS = CASTLE.map(([x, y], k) => { const a = Math.atan2(y - KY, x - KX); return { x, y, c: Math.cos(a), s: Math.sin(a), k }; }).filter(({ k }) => k % 2 === 0);
const bastionAt = (x, y) => { let e = -Infinity; for (const B of BASTIONS) { const u = (x - B.x) * B.c + (y - B.y) * B.s, v = -(x - B.x) * B.s + (y - B.y) * B.c; e = Math.max(e, 5.4 - Math.max(Math.abs(u), Math.abs(v))); } return e; };
const towerAt = (x, y) => { let d = Infinity, at = null; for (const [a, b] of WALLS) { const r = Math.hypot(x - a, y - b); if (r < d) { d = r; at = [a, b]; } } return { d: 4.6 - d, turn: Math.atan2(y - at[1], x - at[0]) * 4.6 }; };

/** Whether a point is on a joint between two flagstones, `w` by `h` units, laid like bricks; most joints are too fine to see. */
function joint(u, v, w, h) {
  const j = Math.floor(v / h), a = u + (j % 2 ? w * 0.45 : 0) + hash(j, 3, 51) * w * 0.3, i = Math.floor(a / w), n = hash(i, j, 52);
  return (a - i * w < 0.19 && n < 0.5) || (v - j * h < 0.19 && n > 0.35 && n < 0.85);
}
/** The top of a wall `d` in from its face: merlons along the outer edge, and a paved walk sunk behind them. */
function wallTop(h, d, along, m) {
  if (d < 0.9) return { h: h + (((along % 2.6) + 2.6) % 2.6 < 1.5 ? 1.3 : 0.1), m, tone: 5 };
  return { h: h - 0.7, m, tone: joint(along, d, 2.9, 1.5) ? 3 : 4 };
}
/** The foot of a wall, leaning out to meet the ground: `d` is how far outside its face (below 0). */
const foot = (d, m, h, wide) => ({ h: h * (1 + d / wide), m, tone: 3.4, slope: true });
/** Boulders tipped along the sea's side of the castle, `near` its face (1) to scattered (0). */
function boulder(x, y, near) {
  let best = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const a = Math.floor(x / 2.6) + i, b = Math.floor(y / 2.6) + j;
    if (hash(a, b, 91) > near) continue;
    // Each a lump of four or five flat sides, turned its own way.
    const r = 0.7 + hash(a, b, 92) * 0.8, t = hash(a, b, 95) * 3, dx = x - (a + 0.25 + hash(a, b, 93) * 0.5) * 2.6, dy = y - (b + 0.25 + hash(a, b, 94) * 0.5) * 2.6, p = dx * Math.cos(t) + dy * Math.sin(t), q = dy * Math.cos(t) - dx * Math.sin(t);
    const d = Math.max(Math.abs(p) * 0.85, Math.abs(q), Math.abs(p) * 0.6 + q * 0.75);
    if (d < r) best = Math.max(best, 0.4 + Math.min(r - d, 0.55) * 2.2 + (p + q) * 0.25);
  }
  return best;
}

/** What stands in the castle, `u`, `v` units from the middle of its yard. */
function within(u, v, x, y) {
  // The Pasha's house, about a court with an arcade, and a look-out under a tiled roof at the corner of it.
  let e = box(u, v, -17, -21, 20, 17);
  if (e > 0) {
    const t = box(u, v, -17, -21, 6, 6), c = box(u, v, -9, -15, 9, 7);
    if (t > 0) return t < 0.6 ? { h: 10.5, m: 'palace', tone: 5, look: 'arches' } : { h: 10.4 + t * 1.1, m: 'tiles', tone: 4 };
    if (c > 0) return Math.hypot(u + 4.5, v + 11.5) < 1.5 ? { h: 1.1, m: Math.hypot(u + 4.5, v + 11.5) < 1 ? 'pool' : 'slab', tone: 3 } : { h: 0.8, m: 'slab', tone: (Math.floor(u) + Math.floor(v)) % 2 ? 4 : 5 };
    if (e < 0.5 && v > -16.4 || c > -0.5) return { h: 7.1, m: 'palace', tone: 5, look: c > -0.5 ? 'arches' : 'windows' };
    if (v < -16.4 && u > -10.6) return { h: v < -20.4 || v > -17 || u < -10 || u > 2.4 ? 9.4 : 8.9, m: 'palace', tone: v < -20.4 || v > -17 || u < -10 || u > 2.4 ? 5 : 4, look: 'windows' }; // (the women's rooms, a storey higher)
    const r = Math.hypot(u + 13, v + 7.6);
    return r < 2 ? { h: 6.5 + ball(r, 2), m: 'dome', tone: 5 } : { h: 6.5, m: 'palace', tone: 4, look: 'windows' };
  }
  // Its garden: beds and hedges in quarters about a basin.
  e = box(u, v, -26, -2, 13, 13);
  if (e > 0) {
    const a = u + 19.5, b = v - 4.5, r = Math.hypot(a, b), q = Math.min(Math.abs(a), Math.abs(b));
    if (r < 2.4) return r < 1.6 ? { h: 1, m: 'pool', tone: 3 } : { h: 1.3, m: 'slab', tone: 5 };
    if (e < 0.5) return { h: 1.7, m: 'slab', tone: 5 };
    if (e < 1.4 || q < 0.8 || r < 3.4) return { h: 0.8, m: 'slab', tone: 4 };
    return q < 1.5 || e < 2.1 ? { h: 1.7, m: 'hedge', tone: 3 + (speck(x, y) > 0.6 ? 1 : 0) } : { h: 0.9, m: 'beds', tone: 2 + (speck(x, y) > 0.5 ? 1 : 0) };
  }
  // The chapel, a dome on a square with a small one at each corner; the barrack, a row of vaults; the magazine by itself.
  e = box(u, v, 1, -3, 9, 9);
  if (e > 0) { const a = Math.abs(u - 5.5), b = Math.abs(v - 1.5), r = Math.hypot(a, b), c = Math.hypot(a - 3.3, b - 3.3); return r < 3.4 ? { h: 5 + ball(r, 3.4), m: 'dome', tone: 5 } : c < 1.1 ? { h: 5 + ball(c, 1.1), m: 'dome', tone: 5 } : { h: 5, m: 'palace', tone: 4 }; }
  e = box(u, v, -10, 0, 8.4, 17.6);
  if (e > 0) return { h: 3.6 + ball(((v % 4.4) - 2.2) * 0.9, 2.05, 0.9), m: 'shed', tone: 5, look: 'doors' };
  e = box(u, v, -20, 14.4, 8, 6);
  if (e > 0) return { h: 3.4 + ball(v - 17.4, 3, 0.8), m: 'shed', tone: 5, look: 'doors' };
  return { h: 0.8, m: 'yard', tone: joint(u + 90, v + 90, 2.3, 1.7) ? 2 : 3 };
}

/** What stands on the mole, `d` in from its edge: a parapet to seaward, a row of storehouses behind it, and goods on the open quay. */
function onMole(d, x, y) {
  const a = (x - MOLE[0][0]) * MC + (y - MOLE[0][1]) * MS, b = -(x - MOLE[0][0]) * MS + (y - MOLE[0][1]) * MC; // along it, and toward the port
  const slab = joint(a + 90, b + 90, 3.4, 2.2);
  if (d < 1.2) return b < 0 && a > 8 ? { h: 1.7 + (((a % 2.6) + 2.6) % 2.6 < 1.5 ? 2.2 : 1.2), m: 'quay', tone: 5 } : { h: 1.9, m: 'quay', tone: 5 };
  const n = Math.floor((a - 14) / 19), t = a - 14 - n * 19;
  if (n >= 0 && n < 4 && t < 15.5 && b > 4 && b < 11.4) return { h: 5 + ball(b - 7.7, 3.7, 0.75), m: 'shed', tone: 5, look: 'doors' };
  // At the end of it the harbour light.
  const lamp = Math.hypot(a - 97, b - 9);
  if (lamp < 3.4) return lamp < 1.3 ? { h: 12.6 + ball(lamp, 1.3), m: 'tiles', tone: 4 } : lamp < 1.9 ? { h: 9.6, m: 'lamp', r: 'gold', tone: 2 } : { h: lamp > 2.9 ? 9.4 : 8.8, m: 'minaret', tone: lamp > 2.9 ? 5 : 4 };
  // Casks, bales and sacks, landed in heaps between the sheds and the water.
  if (a > 12 && a < 92 && b > 12.6 && d > 1.2 && hash(Math.floor(a / 10.4), 3, 62) < 0.62) {
    const i = Math.floor(a / 2.6), j = Math.floor((b - 12.6) / 2.6), w = hash(i, j, 61), du = a - (i + 0.5) * 2.6, dv = b - 12.6 - (j + 0.5) * 2.6, q = Math.max(Math.abs(du), Math.abs(dv)), o = Math.hypot(du, dv);
    if (j < 2 && d + dv > 3.2) { // (none of it over the edge)
      if (w < 0.3 && o < 1.1) return { h: 3.4, m: 'timber', tone: o < 0.7 ? 4 : 2 };
      if (w > 0.3 && w < 0.55 && q < 1.2) return { h: 3.2, m: 'bales', tone: Math.abs(du) < 0.2 ? 2 : 4 };
      if (w > 0.55 && w < 0.75 && o < 1.25) return { h: 1.9 + ball(o, 1.25, 0.9), m: 'sacks', tone: 3 };
    }
  }
  return { h: 1.7, m: 'quay', tone: slab ? 3 : 4 };
}

/** What stands at a point of the world: `{ h, m, tone, r, k, look }`, how high, of what, how pale, its ramp if it has one of its own, which house it is, and what its walls show. */
export function standing(x, y) {
  const mole = by(NEAR_MOLE, x, y) ? inside(MOLE, x, y) : OUT;
  if (mole.d > 0) return onMole(mole.d, x, y);
  if (by(NEAR_CASTLE, x, y)) {
    const keep = inside(CASTLE, x, y), e = bastionAt(x, y);
    if (e > 0) return e < 0.9 ? wallTop(10.6, e, x * 0.8 + y * 0.8, 'castle') : { h: 9.9, m: 'castle', tone: (e > 3 && e < 3.2) || (e < 3 && joint(x * 0.8 + y * 0.6 + 900, y * 0.8 - x * 0.6 + 900, 2.6, 1.6)) ? 3 : 4 };
    if (keep.d > 0) return keep.d < 4 ? wallTop(8.4, keep.d, keep.along, 'castle') : within(x - KX, y - KY, x, y);
    const out = Math.max(e, keep.d);
    if (out > -2) return foot(out, 'castle', 4.6, 2);
    if (out > -8 && x > KX - 2) { const h = boulder(x, y, 0.8 + (out + 2) * 0.13); if (h > 0) return { h, m: 'rock', tone: 3, slope: true }; }
  }
  if (!by(NEAR_TOWN, x, y)) return none;
  const town = inside(WALLS, x, y), tower = towerAt(x, y);
  if (tower.d > 0) return wallTop(7.8, tower.d, tower.turn, 'wall');
  if (town.d <= 0) { const out = Math.max(town.d, tower.d); return out > -1.2 ? foot(out, 'wall', 2.6, 1.2) : none; }
  if (town.d < 3) return wallTop(5.8, town.d, town.along, 'wall');
  if (town.d < 5.5) return { h: 0, m: 'lane', tone: 3 };
  for (const [k, M] of MOSQUES.entries()) {
    const u = (x - M.x) * C + (y - M.y) * S, v = -(x - M.x) * S + (y - M.y) * C, e = Math.min(M.w / 2 - Math.abs(u), M.h / 2 - Math.abs(v));
    const mu = u + M.w / 2 + 1.2, mv = v - M.h / 2 + 2, r = Math.max(Math.abs(mu), Math.abs(mv), (Math.abs(mu) + Math.abs(mv)) * 0.72);
    if (r < 2.4 && r > 1.6) return { h: 13.6, m: 'minaret', tone: 5, look: 'slits' }; // the gallery he calls from
    if (r <= 1.6) return r < 1.35 ? { h: 16.4 + (1.35 - r) * 3.4, m: 'tiles', tone: 4 } : { h: 16, m: 'minaret', tone: 5 };
    if (e < -2.4) continue;
    if (e < 0) return { h: 0, m: 'lane', tone: 4 };
    if (e < 0.5) return { h: 6.4, m: 'mosque', tone: 5, k, look: 'arches' };
    // Its roof all small domes, in rows, and the great one, tiled, over the middle.
    const big = Math.hypot(u - 2, v);
    if (big < 4.4) return big < 3.9 ? { h: 7.4 + ball(big, 3.9, 1.05), m: 'tiles', tone: 4 } : { h: 7.6, m: 'mosque', tone: 5 };
    const a = ((u + 60) % 4.1) - 2.05, b = ((v + 61.5) % 4.1) - 2.05, d = Math.hypot(a, b);
    return d < 1.75 ? { h: 5.9 + ball(d, 1.75, 0.9), m: 'dome', tone: 5 } : { h: 5.8, m: 'mosque', tone: 3, k };
  }
  // The houses, shoulder to shoulder in little blocks, with crooked lanes between, and here and there a garden or a market instead.
  const u0 = x * C + y * S, v0 = -x * S + y * C, u = u0 + 2.6 * Math.sin(v0 / 31) + 1.1 * Math.sin(v0 / 9.3 + Math.floor(u0 / 60) * 2), BU = 27, bu = Math.floor(u / BU);
  const v = v0 + 2.2 * Math.sin(u0 / 37 + 2) + (hash(bu, 6, 9) - 0.5) * 0.16 * (u - bu * BU) + hash(bu, 5, 9) * 18, BV = 18.4, bv = Math.floor(v / BV), ru = u - bu * BU, rv = v - bv * BV;
  if (ru < 2.4 || rv < 2) {
    // Here and there a merchant's awning over the lane, or an arch that props one house against the next.
    const at = ru < 2.4 ? v : u, a = hash(Math.floor(u / 5), Math.floor(v / 5), 31);
    if (a > 0.93) return { h: 2.4, m: 'awning', tone: Math.floor(at * 1.6) % 2, k: Math.floor(a * 1000) % 3 };
    const n = Math.floor(at / 8.3), prop = hash(n, ru < 2.4 ? bu : bv, 33);
    if (prop > 0.72 && at - n * 8.3 < 0.9) return { h: 3, m: 'arch', r: 'beach', tone: 5 };
    return { h: 0, m: 'lane', tone: 3 };
  }
  const kind = hash(bu, bv, 55), p = ru - 2.4, q = rv - 2, PU = BU - 2.4, PV = BV - 2;
  if (kind < 0.05) {
    // A walled garden: a well in the middle, and beds in rows with the water let in between them.
    const e = Math.min(p, PU - p, q, PV - q), w = Math.hypot(p - PU / 2, q - PV / 2);
    if (e < 0.5) return { h: 1.9, m: 'garden', r: 'beach', tone: 5 };
    if (w < 2) return w < 1.2 ? { h: 0.6, m: 'pool', tone: 2 } : { h: 1, m: 'slab', tone: 5 };
    if (e < 1.8 || w < 3.2 || Math.abs(p - PU / 2) < 0.8) return { h: 0, m: 'lane', tone: 4 };
    return q % 2.1 < 1.3 ? { h: 0.5, m: 'beds', tone: 1 + (speck(x, y) > 0.4 ? 1 : 0) + (speck(x, y) > 0.85 ? 1 : 0) } : { h: 0, m: 'soil', tone: 2 };
  }
  if (kind < 0.1) {
    // The market: stalls in rows under their cloths.
    const i = Math.floor(p / 5), j = Math.floor(q / 5.4), a = p - i * 5, b = q - j * 5.4;
    if (hash(bu * 9 + i, bv * 7 + j, 56) < 0.82 && a > 0.7 && a < 4.4 && b > 0.8 && b < 3.6) return { h: 2.7 - Math.abs(b - 2.2) * 0.35, m: 'awning', tone: Math.floor(a * 1.35) % 2, k: Math.floor(hash(bu + i, bv + j, 57) * 5) };
    return { h: 0, m: 'lane', tone: 4 };
  }
  const split = 7.4 + hash(bu, bv, 12) * 2.6, two = split + 7.2 + hash(bu, bv, 13) * 2, lot = p < split ? 0 : p < two ? 1 : 2, l0 = [0, split, two][lot], l1 = [split, two, PU][lot];
  const cut = 6.6 + hash(bu * 3 + lot, bv, 14) * 3.2, row = q < cut ? 0 : 1, w0 = row ? cut : 0, w1 = row ? PV : cut;
  const k = bu * 71 + bv * 13 + lot * 5 + row, H = (n) => hash(k, n, 77), e = Math.min(p - l0, l1 - p, q - w0, w1 - q), a = p - (l0 + l1) / 2, b = q - (w0 + w1) / 2;
  const tall = 2.8 + H(1) * 1.8 + (H(6) < 0.3 ? 2 : 0), r = style.houses[Math.floor(H(7) * style.houses.length)], roof = style.floors[Math.floor(H(8) * style.floors.length)];
  const house = (h, tone, extra) => ({ h, m: 'house', r, tone, k, look: 'house', ...extra }), floor = { h: tall, m: 'house', r: roof, tone: 4, k };
  if (H(2) < 0.07) { const d = Math.hypot(a, b); return d < 2.7 ? { h: tall + ball(d, 2.7, 0.95), m: 'dome', tone: 5 } : house(tall, 4); }
  if (H(2) < 0.17) return e < 0.35 ? house(tall + 0.2, 5) : house(tall + 0.1 + ball(((p - l0) % ((l1 - l0) / 2)) - (l1 - l0) / 4, (l1 - l0) / 4, 0.8), 5, { vault: true }); // two rooms under vaults
  if (e < 0.4) return house(tall + 0.6, 5);
  if (H(3) < 0.34 && Math.abs(a) < 2 && Math.abs(b) < 1.7) {
    const d = Math.hypot(a, b);
    return H(4) < 0.5 && d < 1.35 ? { h: 2.2 + ball(d, 1.35), m: 'leaves', tone: 2 + (speck(x, y) > 0.5 ? 1 : 0) } : { h: 0, m: 'court', r: 'beach', tone: 2 };
  }
  // An upper room over half of the house, or only the head of its stair; and on the open roof a rug hung out to air, or a trellis of vines.
  if (H(5) < 0.26) { const g = Math.min(e, l1 - p, 9) - 0.4, far = q - w0; if (far < (w1 - w0) * 0.52) return house(tall + (far < 0.9 || g < 0.45 || far > (w1 - w0) * 0.52 - 0.5 ? 3 : 2.6), far < 0.9 || g < 0.45 || far > (w1 - w0) * 0.52 - 0.5 ? 5 : 4); } else if (H(5) < 0.5 && a > 0.6 && a < 2.6 && b > 0.2 && b < 2) return house(tall + 1.8, 5);
  if (H(9) < 0.22 && a > -2.6 && a < -0.2 && b > 0.3 && b < 1.9) return { h: tall + 0.1, m: 'rug', r: ['red', 'blue', 'tan', 'green'][Math.floor(H(10) * 4)], tone: a < -2.3 || a > -0.5 ? 2 : Math.abs(b - 1.1) < 0.3 ? 3 : 1 };
  if (H(9) > 0.9 && a > -2.8 && a < 0.4 && b > 0 && b < 2.4) return { h: tall + 1.6, m: 'leaves', r: 'vine', tone: 2 + (speck(x, y) > 0.45 ? 1 : 0) };
  return floor;
}

// ---------------------------------------------------------------- what's drawn upright: palms and cypresses
/** A date palm (after desert.js's own, as flat pixels): `[dx, dy, ramp, tone]` from its foot, the furthest off first. */
function palm(seed) {
  const out = [], lift = Math.round((8 + hash(seed, 1, 301) * 4) * 0.35 * U), lean = (hash(seed, 2, 301) - 0.5) * 7, L = 13 + hash(seed, 3, 301) * 3;
  for (let s = 0; s <= lift; s++) for (let i = 0; i <= 1; i++) out.push([Math.round(lean * (s / lift) ** 2) + i, -s, 'desert', (i ? 1 : 2) - (s % 3 === 0 ? 1 : 0)]);
  const n = 15, fronds = Array.from({ length: n }, (_, k) => ({ a: (k / n) * Math.PI * 2 + hash(seed, k, 303) * 0.25, len: L * (0.74 + hash(seed, k, 304) * 0.3) })).sort((p, q) => Math.sin(p.a) - Math.sin(q.a));
  for (const { a, len } of fronds) for (let s = 1; s <= len; s += 0.6) {
    const f = s / len, x = lean + Math.cos(a) * s, y = -lift + Math.sin(a) * s * 0.8 - Math.sin(f * Math.PI) * 2.4 + f * f * 4.5, jag = Math.floor(s) % 2 && f > 0.2 && f < 0.92 ? 1 : 0;
    for (let q = -jag; q <= jag; q++) out.push([Math.round(x - Math.sin(a) * q), Math.round(y + Math.cos(a) * q), 'date', 1.9 - (Math.cos(a) * 0.6 + Math.sin(a) * 0.8) * 1.2 + (q === 0 ? 0.7 : -0.5) - (f > 0.88 ? 0.7 : 0)]);
  }
  return out;
}
/** A cypress: a dark spindle, lit down its left side. */
function cypress(seed) {
  const out = [], tall = 20 + Math.floor(hash(seed, 1, 311) * 8);
  for (let s = 0; s <= tall; s++) {
    const w = Math.max(0.4, 3.1 * Math.sin(Math.min(1, (1 - s / tall) * 1.25 + 0.12) * 1.9) ** 0.8);
    for (let i = -Math.round(w); i <= Math.round(w); i++) out.push([i, -s, 'cypress', 2 - (i / (w + 0.5)) * 1.5 + (hash(i + 9, s, seed) > 0.7 ? 0.8 : 0)]);
  }
  return out;
}
/** The Pasha's colours on their staff: a white crescent on red. */
const COLOURS = [...Array.from({ length: 27 }, (_, s) => [0, -s, 'wood', s % 2 ? 1 : 2]), [0, -27, 'gold', 2], ...['rrRrrrRRrrrr', 'rrrwwrRRrrrr', 'rrwwrrrRRrr', 'rrwrrrrRRrrr', 'rrwwrrrRRrrrr', 'rrrwwrRRrrrr', 'rrrrrrRRrrr']
  .flatMap((l, y) => [...l].map((c, x) => [x + 1, y - 26, c === 'w' ? 'white' : 'red', c === 'w' ? 5 : c === 'R' ? 3 : 2]))];
/** Where they stand, the same for every worker: in the gardens and by the water. Each `{ i, j, up, tall, r, px }`, its foot in pixels of the picture, how far the ground there is raised, and what it casts. */
function planted() {
  const palms = [0, 1, 2, 3, 4, 5].map(palm), spires = [0, 1, 2].map(cypress), all = [];
  const put = (x, y, h, k, spire) => all.push({ i: Math.round((x - X0) * U), j: Math.round((y - Y0) * U), up: Math.round(h * ISO * U), h, tall: spire ? 7 : 8.5, r: spire ? 3 : 6, px: spire ? spires[k % 3] : palms[k % 6] });
  for (let b = 0; b * 4.6 < TOWN.h; b++) for (let a = 0; a * 4.6 < TOWN.w; a++) {
    const x = X0 + (a + 0.2 + hash(a, b, 71) * 0.6) * 4.6, y = Y0 + (b + 0.2 + hash(a, b, 72) * 0.6) * 4.6, p = standing(x, y), n = hash(a, b, 73);
    if ((p.m === 'beds' && n < 0.62) || (p.m === 'soil' && n < 0.5)) put(x, y, p.h, Math.floor(n * 97), n < 0.12);
  }
  for (const [u, v, spire] of [[9, -11, 0], [13, -7, 0], [-23.6, 1, 1], [-15.4, 1, 1], [-23.6, 9, 1], [-15.4, 9, 1], [2.4, 11, 0], [-24, -8, 0], [-1, 9, 0]]) put(KX + u, KY + v, 0.8, Math.floor(u + 40), spire);
  const B = BASTIONS[1];
  all.push({ i: Math.round((B.x - X0) * U), j: Math.round((B.y - Y0) * U), up: Math.round(9.9 * ISO * U), h: 9.9, tall: 3, r: 1, px: COLOURS });
  return all.sort((p, q) => p.j - q.j);
}

// ---------------------------------------------------------------- painting it
const ISO = 0.35, CAST = 0.45, SX = -0.6, SY = -0.8; // as land.js has them
const CLOTHS = ['red', 'blue', 'tan', 'gold', 'green'];
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));


const [X0, Y0] = placed(port, 112, 405), [X1, Y1] = placed(port, 362, 612);
/** Where the picture lies in the world, and its size in pixels of art. */
export const TOWN = { x: X0, y: Y0, w: X1 - X0, h: Y1 - Y0, W: Math.round((X1 - X0) * U), H: Math.round((Y1 - Y0) * U) };
/** Where its people may walk (`walk`), a square of `CELL` pixels of art at a time: nowhere a roof or an awning hides the ground, so nobody need be drawn behind one. */
export const CELL = 2, [LANE, DOOR, QUAY, YARD] = [1, 2, 3, 4], WIDE = Math.ceil(TOWN.W / CELL), DEEP = Math.ceil(TOWN.H / CELL);
/** Units each stands above the ground. */
export const RISE = { [LANE]: 0, [DOOR]: 0, [QUAY]: 1.7, [YARD]: 0.8 };
const { W, H } = TOWN, UP = 56, DOWN = 48; // rows to the north whose shadows may reach a row, and to the south whose roofs may

/** A tree's leaves, hiding what's behind and shading what's under. */
const under = (i, j) => trees.some((t) => Math.abs(t.i - i) < 9 && j < t.j + 3 && j > t.j - 34);

/** What the ground is to walk on at a pixel of the picture: nothing (0) where something hides it, or there's no room to stand. */
function footing(i, j, row) {
  const p = row(j).at[i], kind = p.m === 'lane' ? LANE : p.m === 'quay' && p.h < 2 ? QUAY : p.m === 'yard' && p.h ? YARD : 0;
  if (!kind || under(i, j)) return 0;
  const lift = Math.round(p.h * ISO * U);
  for (const side of [-1, 1]) if (row(j).at[i + side]?.m !== p.m) return 0;
  for (let t = 1; t < DOWN; t++) if (Math.round(row(j + t).high[i] * ISO * U) >= t + lift) return 0;
  // Right under a house's wall there's a door to go in at.
  return kind === LANE && j > 3 && row(j - 3).at[i].m === 'house' ? DOOR : kind;
}

/** What's lit by how it leans to the sun. */
const ROUND = new Set(['dome', 'tiles', 'shed', 'sacks', 'leaves', 'rock', 'hedge']);

/** One strip of the picture, rows `a` to `b`: the town's pixels, and those of its shadow on the ground outside. `row(j)` gives a row of what stands there. */
function strip(a, b, row) {
  const im = new Uint8ClampedArray(W * (b - a) * 4), un = new Uint8ClampedArray(W * (b - a) * 4), shade = rgb(SHADE), dark = shade.map((v) => v / 255);
  const tops = []; // (how high it stands, row by row, for all the rows a shadow may come from, and the highest of them all)
  let top = 0;
  for (let j = Math.max(0, a - UP); j < b + DOWN; j++) { tops[j] = row(j).cast; for (const h of tops[j]) if (h > top) top = h; }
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
    if (j < a || j >= b || i < 0 || i >= W) return;
    const r = inks[ramp], c = r[Math.max(0, Math.min(r.length - 1, Math.round(tone)))], k = ((j - a) * W + i) * 4;
    for (let q = 0; q < 3; q++) im[k + q] = c[q] * (dim ? dark[q] : 1);
    im[k + 3] = 255;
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
    const here = row(j), after = row(j + 1);
    for (let i = 0; i < W; i++) {
      const p = here.at[i];
      if (!p.m) {
        if (j < b && shaded(i, j, 0)) un.set([...shade, 255], ((j - a) * W + i) * 4);
        continue;
      }
      const up = Math.round(p.h * ISO * U), ramp = p.r ?? (p.m === 'awning' ? (p.tone ? 'canvas' : CLOTHS[p.k]) : style.of[p.m] ?? OF[p.m]);
      const round = ROUND.has(p.m) || p.vault || p.slope;
      let tone = p.m === 'awning' ? 2 + (p.tone ? 1 : 0) : p.tone;
      // What's round is lit by how it leans to the sun; the flat keeps the tone it was given, but for grit underfoot.
      if (round) tone += sunOn(i, j) * (p.slope ? 1.6 : 2.6);
      else if (p.m === 'lane' || p.m === 'soil') tone += hash(i, j, 8) > 0.95 ? -1 : 0;
      const dim = j - up < b && shaded(i, j, p.h);
      put(i, j - up, ramp, tone, dim);
      // Its face to the south, down to whatever stands before it: the paler the more it looks to the west, and darkest at its foot.
      const low = Math.round(after.high[i] * ISO * U), tall = up - low;
      if (tall < 1) continue;
      const bent = round && tall < 7, side = tall > 3 && !bent ? looks(i, j, (p.h + after.high[i]) / 2) : 0, base = p.m === 'awning' ? 1 : bent ? tone - (p.slope ? 0 : 0.3) : Math.min(p.tone, 4.4) - 1.2 - side * 0.9;
      for (let t = 1; t <= tall; t++) {
        let r = ramp, k = base - (t === tall && tall > 4 && after.at[i].m ? 0.7 : 0);
        const f = tall - t; // rows above its foot
        if (p.look === 'house' && tall > 6) {
          const c = (i + Math.abs(p.k) * 3) % 13, n = Math.floor((i + Math.abs(p.k) * 3) / 13);
          if (c < 2 && t > 2 && t < 6 && hash(n, p.k, 6) < 0.55) { r = t === 3 ? ramp : 'ink'; k = t === 3 ? base - 1 : 1; } else if (c > 5 && c < 9 && f < 5 && low === 0 && hash(n, p.k, 7) < 0.5) { r = f === 4 ? ramp : ['wood', 'blue', 'wood', 'green'][Math.abs(p.k) % 4]; k = f === 4 ? base + 1 : c === 6 ? 1 : 0; }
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
  const walk = new Uint8Array(WIDE * Math.ceil((b - a) / CELL));
  for (let j = a; j < b; j += CELL) for (let i = 0; i < W; i += CELL) walk[((j - a) / CELL) * WIDE + i / CELL] = footing(i, j, row);
  return { im, un, walk };
}

let inks = null, trees = [];
/** Paint it all by the light of `when`, handing each strip to `done(from, to, { im, un, walk })`; or only the `part`th share of it, `of` so many, as each stands by itself. */
export function paintTown(when, done, part = 0, of = 1, deep = 96, look = 'bright') {
  relight(when);
  style = STYLES[look];
  trees = planted();
  inks = Object.fromEntries(Object.entries(RAMPS).map(([k, r]) => [k, r.map(rgb)]));
  const kept = new Map();
  const row = (j) => {
    let r = kept.get(j);
    if (!r) {
      r = { at: new Array(W), high: new Float32Array(W) };
      for (let i = 0; i < W; i++) r.high[i] = (r.at[i] = standing(X0 + (i + 0.5) / U, Y0 + (j + 0.5) / U)).h;
      r.cast = r.high.slice(); // (and the trees as they shade the ground: a head on a stem)
      for (const t of trees) if (Math.abs(t.j - j) <= t.r) { const w = Math.round(Math.sqrt(t.r * t.r - (t.j - j) ** 2)); for (let i = Math.max(0, t.i - w); i <= Math.min(W - 1, t.i + w); i++) r.cast[i] = Math.max(r.cast[i], t.h + t.tall); }
      kept.set(j, r);
    }
    return r;
  };
  const strips = Math.ceil(H / deep);
  for (let k = Math.floor((strips * part) / of); k < Math.floor((strips * (part + 1)) / of); k++) {
    const a = k * deep, b = Math.min(H, a + deep);
    done(a, b, strip(a, b, row));
    for (const j of kept.keys()) if (j < b - UP - 8) kept.delete(j);
  }
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data: { when, part, of, look } }) => paintTown(when, (from, to, it) => self.postMessage({ when, look, from, to, ...it }, [it.im.buffer, it.un.buffer, it.walk.buffer]), part, of, 96, look);
}
