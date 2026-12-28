// What stands in a Barbary town (`town` in ports.js), house by house, on the plan traced from its plate: its walls and towers, its castle, its mosques, its lanes and markets, and its mole. No picture is stored: each house is
// worked out. `townArt.js` paints it, and to the rules it's only as high as `town.js` has it. The look is the owner's choice: a white town under a red castle. Another country's towns want a file like this of their own,
// as Malta's have (`knights.js`), which shares its walls, quays and small things
// (`GUIDES/port-types.md`).
import { ART_UNIT as U, hash } from './pixels.js';
import { boxOf, inBox, inRing } from './util.js';
import { LIGHT, SHEDS, STAIRS, byStairs, wallRing } from './town.js';

/** Its colours, a ramp for each thing: `houses` their walls and `floors` their roofs, one of each to a house. `bright` is whitewash under a red castle, the owner's choice for Tripoli. */
export const STYLES = {
  bright: { houses: ['white', 'white', 'white', 'white', 'lime', 'beach', 'earth'], floors: ['white', 'lime', 'lime', 'beach', 'beach', 'tufa'],
    of: { wall: 'tufa', castle: 'stone', quay: 'tufa', slab: 'tufa', shed: 'white', palace: 'white', dome: 'white', minaret: 'white', mosque: 'white' } },
};
export const OF = { lane: 'desert', yard: 'beach', tiles: 'fern', leaves: 'date', hedge: 'maquis', soil: 'earth', beds: 'meadow', pool: 'shoal', timber: 'wood', sacks: 'canvas', bales: 'straw', rock: 'oldrock' };
export const OUT = { d: -Infinity, along: 0 };
export const none = { h: 0, m: null };
const SQ_OPEN = 4;              // units a side of the squares its empty surroundings are marked by...
const STRAYS = { castle: 15, walls: 10, quay: 0.1 }; // ...and how far beyond its castle, its walls and its quays anything of it may stand: a bastion and the boulders by it, a tower or a gate, nothing
const STREET = 2.7;             // units each side of its middle that a main street is broad
export const box = (u, v, a, b, w, h) => Math.min(u - a, a + w - u, v - b, b + h - v);
export const ball = (d, r, squat = 1) => Math.sqrt(Math.max(0, r * r - d * d)) * squat;
export const speck = (x, y) => hash(Math.floor(x * U), Math.floor(y * U), 5);

/** Whether a point is on a joint between two flagstones, `w` by `h` units, laid like bricks; most joints are too fine to see. */
export function joint(u, v, w, h) {
  const j = Math.floor(v / h), a = u + (j % 2 ? w * 0.45 : 0) + hash(j, 3, 51) * w * 0.3, i = Math.floor(a / w), n = hash(i, j, 52);
  return (a - i * w < 0.19 && n < 0.5) || (v - j * h < 0.19 && n > 0.35 && n < 0.85);
}
/** How far a point lies from the nearer of the `lines`, each a run of points. */
export function offLine(lines, x, y) {
  let near = Infinity;
  for (const pts of lines) for (let k = 0; k < pts.length - 1; k++) {
    const [ax, ay] = pts[k], ex = pts[k + 1][0] - ax, ey = pts[k + 1][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey))), dx = x - ax - ex * t, dy = y - ay - ey * t;
    near = Math.min(near, dx * dx + dy * dy);
  }
  return Math.sqrt(near);
}
/** The top of a wall `d` in from its face: merlons along the outer edge, and a paved walk sunk behind them. */
export function wallTop(h, d, along, m) {
  if (d < 0.9) return { h: h + (((along % 2.6) + 2.6) % 2.6 < 1.5 ? 1.3 : 0.1), m, tone: 5 };
  return { h: h - 0.7, m, tone: joint(along, d, 2.9, 1.5) ? 3 : 4 };
}
/** The foot of a wall, leaning out to meet the ground: `d` is how far outside its face (below 0). */
export const foot = (d, m, h, wide) => ({ h: h * (1 + d / wide), m, tone: 3.4, slope: true });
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
export function cypress(seed) {
  const out = [], tall = 20 + Math.floor(hash(seed, 1, 311) * 8);
  for (let s = 0; s <= tall; s++) {
    const w = Math.max(0.4, 3.1 * Math.sin(Math.min(1, (1 - s / tall) * 1.25 + 0.12) * 1.9) ** 0.8);
    for (let i = -Math.round(w); i <= Math.round(w); i++) out.push([i, -s, 'cypress', 2 - (i / (w + 0.5)) * 1.5 + (hash(i + 9, s, seed) > 0.7 ? 0.8 : 0)]);
  }
  return out;
}
/** The lantern on its post, by a gate or at the back of a battery: `[dx, dy, ramp, tone]` from its foot. */
export const LANTERN = [...Array.from({ length: 8 }, (_, s) => [0, -s, 'wood', 1]), ...[[0, -8], [1, -8], [0, -9], [1, -9]].map(([x, y]) => [x, y, 'gold', 3]), [0, -10, 'iron', 1], [1, -10, 'iron', 1]];
/** The Pasha's colours on their staff: a white crescent on red. */
const COLOURS = [...Array.from({ length: 27 }, (_, s) => [0, -s, 'wood', s % 2 ? 1 : 2]), [0, -27, 'gold', 2], ...['rrRrrrRRrrrr', 'rrrwwrRRrrrr', 'rrwwrrrRRrr', 'rrwrrrrRRrrr', 'rrwwrrrRRrrrr', 'rrrwwrRRrrrr', 'rrrrrrRRrrr']
  .flatMap((l, y) => [...l].map((c, x) => [x + 1, y - 26, c === 'w' ? 'white' : 'red', c === 'w' ? 5 : c === 'R' ? 3 : 2]))];
/**
 * A town laid out from its `plan` (`town` of a port's recipe) in the frame of its land: `standing(x, y)`, what stands at a point of it, and `planted`, the palms and cypresses in its gardens and its castle, and the
 * colours over it.
 */
export function townOf(plan) {
  const { walls: WALLS, castle: CASTLE, mole: MOLE, mosques: MOSQUES, yard: [KX, KY], gates: GATES, market: [SX, SY, SQ] } = plan, style = STYLES.bright;
  const C = Math.cos(plan.lanes), S = Math.sin(plan.lanes); // the lie of its lanes, along the harbour
  const MA = Math.atan2(plan.quay[1], plan.quay[0]), MC = Math.cos(MA), MS = Math.sin(MA); // the way the mole runs out
  // (Most of the picture is nowhere near the mole or the castle, and needn't be measured against them.)
  const NEAR_MOLE = boxOf(MOLE), NEAR_CASTLE = boxOf(CASTLE, 9), NEAR_TOWN = boxOf(WALLS, 6);

  /** The castle's bastions, one at every other corner, each turned to look out along the middle of it; and the town's towers, round. */
  const BASTIONS = CASTLE.map(([x, y], k) => { const a = Math.atan2(y - KY, x - KX); return { x, y, c: Math.cos(a), s: Math.sin(a), k }; }).filter(({ k }) => k % 2 === 0);
  const bastionAt = (x, y) => { let e = -Infinity; for (const B of BASTIONS) { const u = (x - B.x) * B.c + (y - B.y) * B.s, v = -(x - B.x) * B.s + (y - B.y) * B.c; e = Math.max(e, 5.4 - Math.max(Math.abs(u), Math.abs(v))); } return e; };
  const towerAt = (x, y) => { let d = Infinity, at = null; for (const [a, b] of WALLS) { const r = Math.hypot(x - a, y - b); if (r < d) { d = r; at = [a, b]; } } return { d: 4.6 - d, turn: Math.atan2(y - at[1], x - at[0]) * 4.6 }; };

  /** What stands in the castle, `u`, `v` units from the middle of its yard. */
  const within = (u, v, x, y) => {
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
  };

  /** What stands on the mole, `d` in from its edge: a parapet to seaward, a row of storehouses behind it, and goods on the open quay. */
  const onMole = (d, x, y) => {
    const a = (x - MOLE[0][0]) * MC + (y - MOLE[0][1]) * MS, b = -(x - MOLE[0][0]) * MS + (y - MOLE[0][1]) * MC; // along it, and toward the port
    const slab = joint(a + 90, b + 90, 3.4, 2.2);
    if (d < 1.2) return b < 0 && a > 8 ? { h: 1.7 + (((a % 2.6) + 2.6) % 2.6 < 1.5 ? 2.2 : 1.2), m: 'quay', tone: 5 } : { h: 1.9, m: 'quay', tone: 5 };
    const n = Math.floor((a - SHEDS.from) / SHEDS.every), t = a - SHEDS.from - n * SHEDS.every;
    if (SHEDS.rows.includes(n) && t < SHEDS.long && b > SHEDS.b0 && b < SHEDS.b1) return { h: 5 + ball(b - 7.7, 3.7, 0.75), m: 'shed', tone: 5, look: 'doors' };
    // By the first of them the harbour light. (The end of it is the battery's.)
    const lamp = Math.hypot(a - LIGHT.a, b - LIGHT.b);
    if (lamp < LIGHT.r) return lamp < 1.3 ? { h: 12.6 + ball(lamp, 1.3), m: 'tiles', tone: 4 } : lamp < 1.9 ? { h: 9.6, m: 'lamp', r: 'gold', tone: 2 } : { h: lamp > 2.9 ? 9.4 : 8.8, m: 'minaret', tone: lamp > 2.9 ? 5 : 4 };
    // Casks, bales and sacks, landed in heaps between the sheds and the water.
    if (a > 30 && a < 66 && b > 12.6 && d > 1.2 && hash(Math.floor(a / 10.4), 3, 62) < 0.62) {
      const i = Math.floor(a / 2.6), j = Math.floor((b - 12.6) / 2.6), w = hash(i, j, 61), du = a - (i + 0.5) * 2.6, dv = b - 12.6 - (j + 0.5) * 2.6, q = Math.max(Math.abs(du), Math.abs(dv)), o = Math.hypot(du, dv);
      if (j < 2 && d + dv > 3.2) { // (none of it over the edge)
        if (w < 0.3 && o < 1.1) return { h: 3.4, m: 'timber', tone: o < 0.7 ? 4 : 2 };
        if (w > 0.3 && w < 0.55 && q < 1.2) return { h: 3.2, m: 'bales', tone: Math.abs(du) < 0.2 ? 2 : 4 };
        if (w > 0.55 && w < 0.75 && o < 1.25) return { h: 1.9 + ball(o, 1.25, 0.9), m: 'sacks', tone: 3 };
      }
    }
    return { h: 1.7, m: 'quay', tone: slab ? 3 : 4 };
  };

  // The quays: paved as the mole is, a pale kerb to the water, posts to make fast to along it, and goods landed in heaps here and there. Where one runs into another, or into the mole, there's no edge between them.
  const QUAYS = plan.quays.map((ring) => ({ ring, box: boxOf(ring) })), SEAWALL = wallRing(plan.seawall), NEAR_WALL = boxOf(SEAWALL), OUTER = plan.seawall.reduce((s, [x, y], k, all) => s + (k ? Math.hypot(x - all[k - 1][0], y - all[k - 1][1]) : 0), 0);
  const quayAt = (x, y) => QUAYS.reduce((best, { ring, box }) => { if (!inBox(box, x, y)) return best; const q = inRing(ring, x, y); return q.d > best.d ? q : best; }, OUT);
  const onQuay = ({ d, along }, x, y) => {
    if (inBox(NEAR_WALL, x, y)) { const w = inRing(SEAWALL, x, y); if (w.d > 0) return w.along < OUTER ? wallTop(6.4, w.d, w.along, 'wall') : { h: 5.7, m: 'wall', tone: w.d < 0.6 ? 5 : 4 }; }
    if (d <= 0) return null;
    if (d < 1.2) return { h: 1.9, m: 'quay', tone: 5 };
    if (d > 1.5 && d < 2.4 && ((along % 13) + 13) % 13 < 0.9) return { h: 3, m: 'timber', tone: 2 };
    const i = Math.floor(along / 2.6), j = Math.floor((d - 3) / 2.6), w = hash(i, j, 63), du = along - (i + 0.5) * 2.6, dv = d - 3 - (j + 0.5) * 2.6, q = Math.max(Math.abs(du), Math.abs(dv)), o = Math.hypot(du, dv);
    if (d > 3 && j < 2 && hash(Math.floor(along / 10.4), 5, 64) < 0.22 && !GATES.some((G) => Math.hypot(x - G.x, y - G.y) < 16) && offLine(plan.streets, x, y) > 4) {
      if (w < 0.3 && o < 1.1) return { h: 3.4, m: 'timber', tone: o < 0.7 ? 4 : 2 };
      if (w > 0.3 && w < 0.6 && q < 1.2) return { h: 3.2, m: 'bales', tone: Math.abs(du) < 0.2 ? 2 : 4 };
      if (w > 0.6 && w < 0.8 && o < 1.25) return { h: 1.9 + ball(o, 1.25, 0.9), m: 'sacks', tone: 3 };
    }
    return { h: 1.7, m: 'quay', tone: joint(x * MC + y * MS + 900, y * MC - x * MS + 900, 3.4, 2.2) ? 3 : 4 };
  };

  /** What stands at a gate, `u` along the wall from the middle of it and `v` out from the wall: a square tower either side, and a lower house between them over the way through. */
  const atGate = (u, v, x) => {
    const e = 2.7 - Math.max(Math.abs(Math.abs(u) - 4.3), Math.abs(v + 0.9));
    if (e > 0) return wallTop(9, e, u + v, 'wall');
    if (Math.abs(u) < 2 && v < 0.9 && v > -3.4) { const edge = v > 0 || v < -2.5; return { h: edge ? (Math.abs(Math.abs(u) - 1) < 0.45 ? 7.7 : 8.6) : 7.2, m: 'wall', tone: edge ? 5 : 4, look: 'gate', u }; }
    return Math.abs(u) < 7 && v > -5.6 && v < 2.4 && (v > 1.5 || v < -3.4) ? { h: 0, m: 'lane', tone: 4 } : null; // (trodden ground before it and behind)
  };

  // The water and beach about it with nothing of it anywhere near, marked once, a square of `SQ_OPEN` units at a time: most points asked about lie there, and needn't be measured against all of it.
  const about = boxOf([...WALLS, ...CASTLE, ...MOLE, ...plan.quays.flat(), ...SEAWALL], 12), across = Math.ceil((about.x1 - about.x0) / SQ_OPEN), RINGS = [[WALLS, STRAYS.walls], [CASTLE, STRAYS.castle], ...[MOLE, SEAWALL, ...plan.quays].map((ring) => [ring, STRAYS.quay]), ...plan.stairs.map(({ x, y }) => [[[x - 6, y - 6], [x + 6, y - 6], [x + 6, y + 6], [x - 6, y + 6]], 0])];
  const OPEN = Uint8Array.from({ length: across * Math.ceil((about.y1 - about.y0) / SQ_OPEN) }, (_, k) => {
    const x = about.x0 + ((k % across) + 0.5) * SQ_OPEN, y = about.y0 + (Math.floor(k / across) + 0.5) * SQ_OPEN;
    return RINGS.every(([ring, strays]) => inRing(ring, x, y).d < -(strays + SQ_OPEN * 0.71)) ? 1 : 0;
  });
  /** Whether a point is known to have nothing of the town near it. */
  const open = (x, y) => inBox(about, x, y) && OPEN[Math.floor((y - about.y0) / SQ_OPEN) * across + Math.floor((x - about.x0) / SQ_OPEN)] === 1;

  /** What stands at a point of the world: `{ h, m, tone, r, k, look }`, how high, of what, how pale, its ramp if it has one of its own, which house it is, and what its walls show. */
  const standing = (x, y) => {
    if (open(x, y)) return none;
    // Steps cut into the side of a quay, down to the boats: each a tread lower than the last, with its edge worn dark.
    for (const s of plan.stairs) {
      if (Math.abs(x - s.x) > 8 || Math.abs(y - s.y) > 8) continue;
      const { out, along } = byStairs(s, x, y), t = ((out + STAIRS.deep) / (STAIRS.deep + STAIRS.out)) * STAIRS.steps, k = Math.floor(t);
      if (k >= STAIRS.steps || k < 0 || Math.abs(along) > STAIRS.half + 0.6) continue;
      if (Math.abs(along) > STAIRS.half) return { h: 1.9, m: 'quay', tone: 5 };
      return { h: 1.6 * (1 - k / STAIRS.steps) + 0.1, m: 'quay', tone: t - k > 0.6 ? 1 : 4.6 - k * 0.15 };
    }
    const mole = inBox(NEAR_MOLE, x, y) ? inRing(MOLE, x, y) : OUT;
    const quay = quayAt(x, y), onIt = () => onQuay(quay, x, y) ?? none;
    if (mole.d > 0) return mole.d < 1.2 && quay.d > 1.2 ? onIt() : onMole(mole.d, x, y);
    if (inBox(NEAR_CASTLE, x, y)) {
      const keep = inRing(CASTLE, x, y), e = bastionAt(x, y);
      if (e > 0) return e < 0.9 ? wallTop(10.6, e, x * 0.8 + y * 0.8, 'castle') : { h: 9.9, m: 'castle', tone: (e > 3 && e < 3.2) || (e < 3 && joint(x * 0.8 + y * 0.6 + 900, y * 0.8 - x * 0.6 + 900, 2.6, 1.6)) ? 3 : 4 };
      if (keep.d > 0) return keep.d < 4 ? wallTop(8.4, keep.d, keep.along, 'castle') : within(x - KX, y - KY, x, y);
      const out = Math.max(e, keep.d);
      if (out > -2) return foot(out, 'castle', 4.6, 2);
      if (out > -5 && x > KX - 2) { const h = boulder(x, y, 0.8 + (out + 2) * 0.13); if (h > 0) return { h, m: 'rock', tone: 3, slope: true }; }
    }
    if (!inBox(NEAR_TOWN, x, y)) return onIt();
    for (const G of GATES) if (Math.abs(x - G.x) < 9 && Math.abs(y - G.y) < 9) {
      const g = atGate((x - G.x) * G.s - (y - G.y) * G.c, (x - G.x) * G.c + (y - G.y) * G.s, x);
      if (g) return g;
    }
    const town = inRing(WALLS, x, y);
    if (town.d < -6) return onIt(); // (clear of its towers too, which stand on its corners)
    const tower = town.d < 4.7 ? towerAt(x, y) : OUT;
    if (tower.d > 0) return wallTop(7.8, tower.d, tower.turn, 'wall');
    if (town.d <= 0) { const out = Math.max(town.d, tower.d); return out > -1.2 ? foot(out, 'wall', 2.6, 1.2) : onIt(); }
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
    // Its main streets, broad enough for a laden camel to pass another, and the market square where they meet, stalls about the sides of it under their cloths and a well in the middle.
    const sx = x - SX, sy = y - SY, way = Math.min(offLine(plan.streets, x, y) - STREET, Math.hypot(sx, sy) - SQ);
    if (way < 0) {
      const r = Math.hypot(sx, sy), n = Math.floor(((Math.atan2(sy, sx) / Math.PI + 1) / 2) * 11), t = (((Math.atan2(sy, sx) / Math.PI + 1) / 2) * 11 - n) * 2 * Math.PI * r / 11;
      if (r < 1.5) return r < 0.9 ? { h: 0.6, m: 'pool', tone: 2 } : { h: 1, m: 'slab', tone: 5 };
      if (r > SQ - 3.6 && r < SQ - 1 && t > 0.7 && t < 4.2 && offLine(plan.streets, x, y) > STREET) return { h: 2.7, m: 'awning', tone: Math.floor(t * 1.35) % 2, k: n % 5 };
      return { h: 0, m: 'lane', tone: 4 };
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
      const e = Math.min(p, PU - p, q, PV - q, way), w = Math.hypot(p - PU / 2, q - PV / 2);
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
    const k = bu * 71 + bv * 13 + lot * 5 + row, H = (n) => hash(k, n, 77), e = Math.min(p - l0, l1 - p, q - w0, w1 - q, way), a = p - (l0 + l1) / 2, b = q - (w0 + w1) / 2;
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
  };

  /** Where they stand, the same for every worker: in the gardens and by the water. Each `{ i, j, up, tall, r, px }`, its foot in pixels of the picture, how far the ground there is raised, and what it casts. */
  const planted = (X0, Y0, w, h, ISO) => {
    const palms = [0, 1, 2, 3, 4, 5].map(palm), spires = [0, 1, 2].map(cypress), all = [];
    const put = (x, y, h, k, spire) => all.push({ i: Math.round((x - X0) * U), j: Math.round((y - Y0) * U), up: Math.round(h * ISO * U), h, tall: spire ? 7 : 8.5, r: spire ? 3 : 6, px: spire ? spires[k % 3] : palms[k % 6] });
    for (let b = 0; b * 4.6 < h; b++) for (let a = 0; a * 4.6 < w; a++) {
      const x = X0 + (a + 0.2 + hash(a, b, 71) * 0.6) * 4.6, y = Y0 + (b + 0.2 + hash(a, b, 72) * 0.6) * 4.6, p = standing(x, y), n = hash(a, b, 73);
      if ((p.m === 'beds' && n < 0.62) || (p.m === 'soil' && n < 0.5)) put(x, y, p.h, Math.floor(n * 97), n < 0.12);
    }
    for (const [u, v, spire] of [[9, -11, 0], [13, -7, 0], [-23.6, 1, 1], [-15.4, 1, 1], [-23.6, 9, 1], [-15.4, 9, 1], [2.4, 11, 0], [-24, -8, 0], [-1, 9, 0]]) put(KX + u, KY + v, 0.8, Math.floor(u + 40), spire);
    const B = BASTIONS[1];
    all.push({ i: Math.round((B.x - X0) * U), j: Math.round((B.y - Y0) * U), up: Math.round(9.9 * ISO * U), h: 9.9, tall: 3, r: 1, px: COLOURS });
    for (const { x, y } of posts) all.push({ i: Math.round((x - X0) * U), j: Math.round((y - Y0) * U), up: 0, h: 0, tall: 1.4, r: 1, px: LANTERN });
    return all.sort((p, q) => p.j - q.j);
  };

  // By night a lantern burns either side of each gate, at the castle's bastions and over its yard, and the harbour light on the mole: `up`, how high each hangs, and `reach`, how far it throws, in units.
  const posts = GATES.flatMap((G) => [-1, 1].map((k) => ({ x: G.x + G.c * 3 - G.s * k * 3.4, y: G.y + G.s * 3 + G.c * k * 3.4 })));
  const lamps = [...posts.map((p) => ({ ...p, up: 4.4, reach: 9 })), ...BASTIONS.map(({ x, y }) => ({ x, y, up: 11, reach: 13 })), { x: KX + 5, y: KY + 9, up: 3, reach: 10 },
    { x: MOLE[0][0] + LIGHT.a * MC - LIGHT.b * MS, y: MOLE[0][1] + LIGHT.a * MS + LIGHT.b * MC, up: 11, reach: 24 }];

  /** Whether a point is the castle's own ground: a fort built against it stops at its wall. */
  const keeps = (x, y) => inBox(NEAR_CASTLE, x, y) && (inRing(CASTLE, x, y).d > 0 || bastionAt(x, y) > 0);

  return { standing, open, planted, style, lamps, keeps, box: about };
}
