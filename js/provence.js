// What stands in Toulon (`town` in ports.js, its `wards`), house by house: a Provençal port with France's great southern arsenal beside it. Nothing in it is another town's: terraces of tall, narrow houses, ochre, rose and cream, no two
// of a height, with coloured shutters under low roofs of round red tiles that run on from one to the next; the Cours, a broad walk under plane trees, with the market in it; the cathedral, with its square bell tower and the iron cage for
// the bell on top of that; the town hall on the quay, whose balcony two stone giants carry; and the Champ de Bataille, where the garrison drills. About it all run the ramparts Vauban drew, low and thick, turfed behind, with a dry ditch and
// ravelins before them. In the arsenal is the ropewalk, longer than any ship, the general store, and ships of the line building; and by the narrows stands the Grosse Tour, great and round, two hundred and eighty years old. `townArt.js` paints
// it, and to the rules it's only as high as `town.js` has it. (`barbary.js`, `knights.js` and `outworks.js` lend it only sums and small things.)
import { LANTERN, cypress, joint, none, offLine, speck } from './barbary.js';
import { eight, rampart } from './knights.js';
import { gunAt, gunsAlong } from './outworks.js';
import { ART_UNIT as U, hash } from './pixels.js';
import { GOODS } from './quayArt.js';
import { STAIRS, byDockside, byStairs, wallRing } from './town.js';
import { boxOf, inBox, inRing } from './util.js';

/** Its colours, a ramp for each thing; `houses` their render, and the tone it's at its palest. */
const STYLE = {
  houses: [['ochre', 5], ['ochre', 4], ['rosy', 5], ['rosy', 4], ['beach', 5], ['beach', 5], ['ochre', 5], ['white', 5], ['rosy', 5], ['tufa', 5]],
  of: { wall: 'lime', quay: 'lime', slab: 'lime', church: 'lime', civic: 'beach', store: 'tufa', tower: 'tufa', roof: 'canal', slate: 'slate', lane: 'silt', walk: 'beach', turf: 'meadow', ditch: 'garrigue', path: 'beach', awning: 'canvas' },
};
const SQ_OPEN = 4;            // units a side of the squares its surroundings are marked by
const HEAD = 1.7;             // how high the quays lie
const BERTH = 15;             // units from one bollard to the next
const WALK = 4.4;             // how high the walk along the ramparts is...
const WORKS = { parapet: 1.5, walk: 4.2, bank: 8 }; // ...and how far in from their face the parapet, the walk and the turfed bank down behind it each go
const MOAT = { scarp: 0.9, floor: 6, edge: 6.8, way: 9.4, glacis: 12.4 }; // how far out from their face the foot of it, the ditch, its far side, the covered way and the bank before that go
const BLOCK = { long: 26.6, deep: 14.3, lane: 2.8, lot: 4.9 }; // a block of houses, lane and all, along the lanes and across them, and about how broad a house is
const LEAST = -0.4;           // units within the line round the houses that every corner of one must be (the first of them front right on it, along the quay)
const LANES = { h: 0, m: 'lane', tone: 3 }, COURS = { h: 0, m: 'lane', r: 'beach', tone: 4 };

/** Round tiles, run down a roof in rows: a darker line between each and the next, `s` along the ridge. */
export const tiled = (s) => (((Math.floor(s * U) % 3) + 3) % 3 === 0 ? 0.8 : 0);
/** A building under a low pitched roof, `a` units from its ridge, `half` of it broad and `s` along it, `e` within its walls, `h` to the eaves. The roof runs right out over the walls, which are `m`, with the `look` of their windows. */
export const pitched = (a, half, s, e, h, m, look, more = {}, r = 'canal') => (e < 0 ? null : { h: h + (half - a) * 0.42, m: 'roof', r, face: STYLE.of[m] ?? m, pale: 5, look, tone: (a < 0.25 ? 4.4 : 3.2) - (r === 'canal' ? tiled(s) : joint(s + 90, a + 90, 1.1, 0.9) ? 0.7 : 0) - (e < 0.2 ? 0.8 : 0), slope: true, ...more });

// ---------------------------------------------------------------- the great buildings: `u` along from the middle of each and `v` toward the harbour, half of it `hu` and `hv`
/** The town hall: three storeys of pale stone under a hipped slate roof, and in the middle of its front, on the quay, a frontispiece with a pediment. */
function hall(u, v, hu, hv) {
  const e = Math.min(hu - 0.3 - Math.abs(u), hv - Math.abs(v)), a = Math.abs(u);
  if (e < 0) return LANES;
  if (a < 2.6 && v > hv - 2.2) return { h: 11 + (2.6 - a) * 0.5, m: 'slate', face: 'beach', pale: 5, look: 'mairie', u, tone: a < 0.3 ? 4 : 2.6, slope: true };
  return e < 0.4 ? { h: 9.8, m: 'civic', tone: 5, look: 'mairie', u } : { h: 9.6 + Math.min(e, 4) * 0.6, m: 'slate', tone: 2.6 - (joint(u + 90, v + 90, 1.1, 0.9) ? 0.7 : 0), slope: true };
}
/** The cathedral of Sainte-Marie: a long nave, buttressed, with a round apse, the square bell tower at the corner of it, and before it a little square with a fountain. */
function cathedral(u, v, hu, hv) {
  const t = 3.2 - Math.max(Math.abs(u - hu + 4.2), Math.abs(v - 1.4));
  if (t > 0) return t < 0.6 ? { h: 19.4, m: 'church', tone: 5, look: 'clocher', u: u - hu + 4.2 } : { h: 18.4, m: 'church', tone: joint(u + 90, v + 90, 2, 1.4) ? 3 : 4 };
  const n = v + hv - 6.4, a = Math.abs(n), r = Math.hypot(u + hu - 5.6, n);
  if (u < 5.6 - hu ? r < 5.4 : a < 5.4 && u < hu - 0.4) return u < 5.6 - hu ? { h: 8.4 + (5.4 - r) * 0.42, m: 'roof', face: 'lime', pale: 5, tone: 3 - tiled(Math.atan2(n, u + hu - 5.6) * 4), slope: true } : pitched(a, 5.4, u, Math.min(5.4 - a, hu - 0.4 - u), 9.2, 'church', 'nef', { u });
  if (a < 6.6 && a > 5.3 && u > 6 - hu && u < hu - 1 && (((u + 40) % 4.4) + 4.4) % 4.4 < 0.9) return { h: 5.6 - (a - 5.4) * 1.6, m: 'church', tone: 4 };
  const f = eight(u + 3, v - hv + 4.4);
  if (f < 1.6) return f < 1.1 ? { h: 0.7, m: 'slab', r: 'shoal', tone: 3 } : { h: 1.1, m: 'slab', tone: 5 };
  return { h: 0, m: 'lane', r: 'lime', tone: joint(u + 90, v + 90, 2.6, 1.7) ? 2 : 3 };
}
/** The Place Puget: a square under plane trees, and in the middle of it a fountain so grown over that nobody can see its dolphins. */
function place(u, v) {
  const r = Math.hypot(u, v);
  if (r < 2.3) return r < 0.9 ? { h: 3 - r, m: 'leaves', r: 'fern', tone: 3 } : r < 1.8 ? { h: 0.7, m: 'slab', r: 'shoal', tone: r < 1.2 ? 2 : 3 } : { h: 1.1, m: 'slab', tone: 5 };
  return { ...COURS, tone: Math.abs(r - 3.4) < 0.2 ? 3 : 4 };
}
/** La Seyne's church: a plain nave, and a short tower with an arch for its bell. */
function chapel(u, v, hu, hv) {
  const t = 1.7 - Math.max(Math.abs(u - hu + 2.4), Math.abs(v - 1.6));
  if (t > 0) return t < 0.4 ? { h: 12, m: 'church', r: 'rosy', tone: 5, look: 'clocher', u: u - hu + 2.4 } : { h: 11.4 + t * 0.7, m: 'roof', tone: 3, slope: true };
  const a = Math.abs(v + 1);
  return pitched(a, 3.6, u, Math.min(3.6 - a, hu - 0.6 - Math.abs(u)), 6, 'rosy', 'nef', { u }) ?? LANES;
}
const GREAT = { hall, cathedral, place, chapel };

// ---------------------------------------------------------------- what stands in the arsenal and along the quays (`dockside`), `u` along it and `v` across, `d` within its edge
/** The ropewalk: a vaulted hall on arches, a floor of lofts over it, all of one long front, with a slated pavilion in the middle and one at each end. */
function rope(u, v, d, long) {
  const a = Math.abs(v), end = Math.min(Math.abs(u), long / 2 - Math.abs(u));
  if (end < 4) { const e = Math.min(d, 4 - end); return { h: HEAD + 8.6 + Math.min(e, 3) * 0.8, m: 'slate', face: 'tufa', pale: 5, look: 'corderie', u, tone: 2.8 - (joint(u + 90, v + 90, 1.1, 0.9) ? 0.7 : 0), slope: true }; }
  return pitched(a, 3.4, u, d, HEAD + 6.6, 'store', 'corderie', { u });
}
/** The general store: three floors of it, with a loft in the slates. */
function depot(u, v, d) {
  const a = Math.abs(v), e = Math.min(d, 4.6 - a), dormer = Math.abs((((u + 60) % 4) + 4) % 4 - 2) < 0.7 && a > 2 && a < 3.4;
  return { h: HEAD + 9 + Math.min(e, 4.6) * 0.7 + (dormer ? 0.9 : 0), m: 'slate', face: 'tufa', pale: 5, look: 'corderie', u: v, tone: dormer ? 4 : 2.6 - (joint(u + 90, v + 90, 1.1, 0.9) ? 0.7 : 0), slope: true };
}
/** A storehouse or a forge: blind walls, great doors, and tiles. */
const shed = (u, v, d) => pitched(Math.abs(v), 3.2, u, d, HEAD + 3.6, 'store', 'doors');
/** A ship of the line on the stocks, her stern to the water (below 0) with her windows in it already: planked up to her gun deck, her beams laid and half of her deck on them, and staging all about her. */
function liner(u, v, long) {
  const f = u / long + 0.5, a = Math.abs(v), half = 5.2 * Math.min(1, 0.78 + f * 1.1) * Math.sqrt(Math.max(0, 1 - Math.max(0, (f - 0.6) / 0.4) ** 2.4));
  if (f < 0) return f > -0.14 && a < 2.4 && a > 1.5 ? { h: Math.max(0.3, HEAD + 0.6 + f * 14), m: 'timber', tone: 2 } : null;
  if (f > 1) return null;
  if (a < half) {
    const side = half - a, high = HEAD + 8.6 + (f < 0.22 ? 2 : f > 0.86 ? 0.8 : 0), port = ((u % 3.1) + 3.1) % 3.1 < 1;
    if (side < 0.5 || (f < 0.02 && a < half)) return { h: high, m: 'timber', tone: f < 0.02 ? 5 : 4.6, look: f < 0.02 ? 'poupe' : undefined, u: v };
    if (side < 1) return { h: high - 0.8, m: 'timber', tone: port ? 1 : 3 }; // (the waterway, and the sills of her ports)
    if (f < 0.24) return { h: high - 0.6, m: 'timber', tone: joint(u + 90, v * 3 + 90, 5, 1.6) ? 3 : 5 }; // her poop, decked
    if (f > 0.6 && f < 0.84 && a > 1.6) return { h: high - 1.2, m: 'timber', tone: joint(u + 90, v * 3 + 90, 5, 1.6) ? 3 : 4.6 }; // ...and as much of the rest
    return ((u % 1.7) + 1.7) % 1.7 < 0.6 ? { h: high - 1.4, m: 'timber', tone: 4 } : a < 0.4 ? { h: high - 1.8, m: 'timber', tone: 3 } : { h: HEAD + 3, m: 'timber', tone: 0 };
  }
  // The staging: a plank walk along each side on posts, and shores out from her bilge.
  if (f < 0.94 && a > half + 0.5 && a < half + 1.3) return { h: HEAD + (Math.abs(((u % 4) + 4) % 4 - 2) < 0.25 ? 7.4 : 5.6), m: 'timber', tone: 5 };
  return a < half + 0.6 && ((u % 4) + 4) % 4 < 0.5 ? { h: HEAD + 4.6, m: 'timber', tone: 3 } : null;
}

/** The Grosse Tour, `r` units from its middle and `R` to its wall: a drum of pale stone with walls seven yards through, openings for guns all round the platform on top of it, and a turret for the stair; a ditch about its foot. */
function grosseTour(dx, dy, R) {
  const r = Math.hypot(dx, dy), turn = (Math.atan2(dy, dx) / Math.PI) * 9 + 18.25;
  if (r > R + 1.4) return r < R + 2.4 ? { h: 0.9, m: 'tower', tone: 5 } : null;
  if (r > R) return { h: (R + 1.4 - r) * 1.2, m: 'tower', tone: 3, slope: true };
  if (Math.hypot(dx + R * 0.42, dy + R * 0.3) < 1.7) { const e = 1.7 - Math.hypot(dx + R * 0.42, dy + R * 0.3); return { h: 15 + e * 0.8, m: 'roof', face: 'tufa', pale: 5, tone: 3.4, slope: true }; }
  if (r > R - 0.45) return { h: turn % 1 < 0.28 ? 11.6 : 12.6, m: 'tower', tone: 5, look: 'grosse' };
  if (r > R - 2) return { h: turn % 1 < 0.28 ? 11.6 : 12.5, m: 'tower', tone: turn % 1 < 0.28 ? 2.4 : 4 };
  return { h: 11.2, m: 'tower', r: 'lime', tone: Math.abs(r - 2.6) < 0.25 ? 1.6 : joint(dx + 90, dy + 90, 2.4, 1.6) ? 2 : 3 };
}

// ---------------------------------------------------------------- what's drawn upright: planes, the iron cage over the cathedral's bell, and the colours
/** A plane tree, as flat pixels from its foot: a broad head of pale green in clumps, on a trunk with its bark coming off in patches. */
export function plane(seed) {
  const out = [], clumps = [[-4, -12, 4], [3, -13, 4.4], [0, -17, 4], [-1, -11, 4.6], [5, -10, 3]].map(([x, y, r], k) => [x + hash(seed, k, 1) * 2 - 1, y + hash(seed, k, 2) * 2 - 1, r]);
  for (let y = 0; y > -8; y--) for (const x of [-1, 0]) out.push([x, y, 'schist', (hash(x, y, seed) < 0.4 ? 5 : 3) - (x ? 0 : 1)]);
  for (let y = -23; y < -5; y++) for (let x = -10; x < 11; x++) {
    let best = -9;
    for (const [cx, cy, r] of clumps) { const dx = x - cx, dy = y - cy; if (Math.hypot(dx, dy) < r + hash(x, y, seed + 3) * 0.7 - 0.35) best = Math.max(best, 2.9 - ((dx * 0.6 + dy * 0.8) / r) * 1.7); }
    if (best > -9) out.push([x, y, 'sap', Math.max(1, best + (hash(x, y, seed + 5) > 0.8 ? 0.8 : 0))]);
  }
  return out;
}
/** An olive: grey, low and round on a twisted stem. */
export const olive = (seed) => Array.from({ length: 11 * 8 }, (_, k) => [(k % 11) - 5, -3 - Math.floor(k / 11)]).filter(([x, y]) => Math.hypot(x / 5.2, (y + 6.5) / 4) < 1 + hash(x, y, seed) * 0.2 - 0.1).map(([x, y]) => [x, y, 'olive', 2.6 - (x * 0.6 + (y + 6.5) * 0.8) * 0.32 + (hash(x, y, seed + 4) > 0.8 ? 1 : 0)]).concat([[0, 0, 'wood', 0], [0, -1, 'wood', 1], [-1, -2, 'wood', 1], [0, -2, 'wood', 0]]);
/** The cage of wrought iron that lets the mistral through, and the bell in it. */
const CAGE = [...['..k..', '..k..', '.kkk.', 'k.k.k', 'k.g.k', 'kgggk', 'kgggk', 'kkkkk', 'k...k'].flatMap((row, j, all) => [...row].flatMap((c, i) => (c === '.' ? [] : [[i - 2, j - all.length + 1, c === 'g' ? 'gold' : 'iron', 1]])))];
/** The colours of the Republic on a staff: blue at the hoist, white, red. */
const COLOURS = [...Array.from({ length: 20 }, (_, s) => [0, -s, 'wood', s > 18 ? 5 : 1]), ...Array.from({ length: 12 * 7 }, (_, k) => { const x = k % 12, y = Math.floor(k / 12), dip = x > 3 && x < 9 ? 1 : 0, part = Math.floor(x / 4); return [x + 1, y - 19 + dip, ['blue', 'white', 'red'][part], [1, 5, 2][part] - (x % 5 === 3 ? 1 : 0)]; })];

/** The town of a `plan` (`town` of a port's recipe), laid out in the frame of its land: all that `barbary.js`'s own gives of its town. */
export function townOf(plan) {
  const { gates: GATES, streets, roads } = plan;
  const inWorld = (w, u, v) => ({ x: w.axis[0] + u * w.c - v * w.s, y: w.axis[1] + u * w.s + v * w.c });
  const inTown = (w, x, y) => [(x - w.axis[0]) * w.c + (y - w.axis[1]) * w.s, (y - w.axis[1]) * w.c - (x - w.axis[0]) * w.s];
  const WARDS = plan.wards.map((w) => ({
    ...w, within: w.houses ?? (w.rampart ? null : w.walls), greats: Object.entries(w.great ?? {}).map(([what, [u, v, hu, hv]]) => ({ what, u, v, hu, hv })), room: new Map(),
    face: w.rampart ? w.walls.slice(w.rampart[0], w.rampart[1] + 1) : null, fences: (w.fence ?? []).map((of) => of.map((k) => w.walls[k])),
  }));
  const TREES = Array.from({ length: 5 }, (_, k) => plane(k * 7 + 1)), OLIVES = [1, 2, 3].map(olive);

  /** What stands at a gate, `u` along the wall from the middle of it and `v` out from it: a tall block of rusticated stone with an attic over the arch, and trodden ground either side. */
  const atGate = (u, v) => {
    const a = Math.abs(u);
    if (a < 4.4 && v < 1.6 && v > -4.4) { const edge = v > 1 || v < -3.8 || a > 3.8; return { h: a < 2.2 ? 11 : edge ? 9.2 : 8.4, m: 'wall', tone: edge || a < 2.2 ? 5 : 4, look: 'porte', u }; }
    return a < 5 && v > -6 && v < 3 ? { h: 0, m: 'lane', tone: 3 } : null;
  };

  /** Whether there's room for a house, `u0` to `u1` along its lane and `v0` to `v1` across, in a ward: every corner of it among the houses, and none of it on anything great. Kept, as every point of it asks. */
  const roomFor = (w, k, u0, u1, v0, v1) => {
    let ok = w.room.get(k);
    if (ok == null) {
      ok = [[u0, v0], [u1, v0], [u0, v1], [u1, v1]].every(([u, v]) => { const { x, y } = inWorld(w, u, v); return inRing(w.within, x, y).d > LEAST; }) && !w.greats.some((g) => u1 > g.u - g.hu + 0.1 && u0 < g.u + g.hu - 0.1 && v1 > g.v - g.hv + 0.1 && v0 < g.v + g.hv - 0.1);
      w.room.set(k, ok);
    }
    return ok;
  };

  /** What stands among the houses of ward `w`. */
  const among = (w, x, y) => {
    const [u, v0] = inTown(w, x, y);
    for (const g of w.greats) if (Math.abs(u - g.u) <= g.hu && Math.abs(v0 - g.v) <= g.hv) return GREAT[g.what](u - g.u, v0 - g.v, g.hu, g.hv);
    // Laid out from where the Cours comes down to the quay: rows of blocks, each two terraces back to back. The lanes behind the first of them wander a little.
    const v = v0 + Math.sin(u / 11 + v0 / 23) * 0.6 * Math.min(1, Math.abs(v0) / 14), j = Math.floor(v / BLOCK.deep), q = v - j * BLOCK.deep, a = Math.abs(u) - w.cours;
    if (a < 0) return w.plain ? LANES : { ...COURS, tone: Math.abs(a + 1) < 0.2 ? 3 : 4 };
    if (q < BLOCK.lane) return LANES;
    const slip = j < -3 ? hash(j, u < 0 ? 1 : 2, 21) * 14 : 0, i = Math.floor((a + slip) / BLOCK.long), p = a + slip - i * BLOCK.long, s0 = i ? 0 : slip, s1 = BLOCK.long - BLOCK.lane;
    if (p > s1 || s1 - s0 < 3) return LANES;
    const row = q < (BLOCK.deep + BLOCK.lane) / 2 ? 0 : 1, id = (u < 0 ? 40 : 0) + i * 7 + j * 131 + row * 3, many = Math.max(1, Math.round((s1 - s0) / BLOCK.lot)), cut = (n) => s0 + ((s1 - s0) * n) / many + (n && n < many ? (hash(id, n, 13) - 0.5) * 1.6 : 0);
    let lot = Math.min(many - 1, Math.floor(((p - s0) / (s1 - s0)) * many));
    if (p < cut(lot)) lot--; else if (p > cut(lot + 1)) lot++;
    const l0 = cut(lot), l1 = cut(lot + 1), k = id * 11 + lot, H = (n) => hash(k, n, 87), half = (BLOCK.deep - BLOCK.lane) / 4, q0 = BLOCK.lane + row * half * 2, side = u < 0 ? -1 : 1, U = (b) => side * (b - slip + i * BLOCK.long + w.cours);
    if (!roomFor(w, k, Math.min(U(l0), U(l1)), Math.max(U(l0), U(l1)), j * BLOCK.deep + q0, j * BLOCK.deep + q0 + half * 2)) return null;
    const m = q - q0, e = Math.min(p - l0, l1 - p), front = j === -1 && row && !w.plain, along = side > 0 ? p - l0 : l1 - p;
    if (!front && H(2) < 0.05) return e < 0.35 || m < 0.35 || m > half * 2 - 0.35 ? { h: 2.6, m: 'garden', r: 'beach', tone: 5 } : { h: 0.4, m: 'beds', tone: speck(x, y) > 0.5 ? 2 : 1 }; // a yard, with a fig tree in it
    const [ramp, pale] = STYLE.houses[Math.floor(H(7) * STYLE.houses.length)], tall = (w.plain ? 4.6 : front ? 8.4 : 6) + H(1) * (w.plain ? 1.8 : front ? 1.8 : 3), face = { face: ramp, pale, look: 'shutters', k, u: along, w: l1 - l0 };
    if (H(3) < 0.6 && Math.abs(m - half) < 0.5 && p - l0 > 0.3 && p - l0 < 1.1) return { h: tall + half * 0.42 + 1.4, m: 'house', r: ramp, tone: pale, k }; // its chimney
    if (!w.plain && H(5) < 0.1) return e < 0.3 || m > half * 2 - 0.3 || m < 0.3 ? { h: tall + 1, m: 'house', r: ramp, tone: pale, ...face, face: undefined } : { h: tall, m: 'roof', tone: joint(along + 90, m + 90, 1.4, 1.4) ? 3.4 : 4.2 }; // a terrace on the roof, here and there, to take the air on
    return { h: tall + (half - Math.abs(m - half)) * 0.42, m: 'roof', tone: (Math.abs(m - half) < 0.25 ? 4.4 : 2.7 + H(8) * 0.9) - tiled(along) - (e < 0.18 ? 1 : 0), slope: true, ...face };
  };

  /** The ramparts, `d` in from their face and `along` it: a parapet cut for guns, the walk behind it, and a bank of turf down to the town. */
  const onWall = (d, along) => {
    if (d < WORKS.parapet) return { ...rampart(WALK + 1.2, d, along) };
    if (d < WORKS.walk) return { h: WALK, m: 'path', tone: speck(along * 3, d * 3) > 0.95 ? 3 : 4 };
    return { h: WALK * (1 - (d - WORKS.walk) / (WORKS.bank - WORKS.walk)), m: 'turf', tone: 2.6, slope: true };
  };

  /** What stands within the walls of ward `w`. */
  const inWard = (w, x, y) => {
    const { d } = inRing(w.walls, x, y);
    if (d <= 0) return null;
    if (w.plain) {
      // (A village's lanes run out into the country about it, with no line to them.)
      const at = among(w, x, y);
      return at && at.h ? at : d < 2.6 + Math.sin(x * 0.31 + y * 0.17) + Math.sin(y * 0.43 - x * 0.12) * 1.2 ? null : LANES;
    }
    for (const line of w.fences) if (offLine([line], x, y) < 0.7) return { h: 4.2, m: 'wall', tone: 5 };
    const { d: off, along } = nearLine(w.face, x, y);
    if (off < WORKS.bank) return onWall(off, along);
    if (w.within && inRing(w.within, x, y).d > 0) { const at = among(w, x, y); if (at) return at; }
    if (w.champ) { const e = inRing(w.champ, x, y).d; if (e > 0) return e < 0.5 ? { h: 1, m: 'slab', tone: 5 } : { h: 0.8, m: 'yard', tone: speck(x, y) > 0.96 ? 3 : 4 }; }
    // Under the ramparts a road runs round inside them; and what's left over, chiefly in the bastions, is grass.
    if (off < WORKS.bank + 2.8 || offLine(streets, x, y) < 2.6 || (w.within && inRing(w.within, x, y).d > -1.6)) return LANES;
    return { h: 0.1, m: 'turf', tone: speck(x, y) > 0.9 ? 3 : 2.4 };
  };

  // Before each curtain between two bastions the ditch fills all the room there is, from shoulder to shoulder; and it runs round each ravelin too.
  const THROATS = (plan.curtains ?? []).map((k) => plan.moat.slice(k, k + 4)), RAVELINS = plan.ravelins ?? [];
  const outer = (rings, x, y) => rings.reduce((d, ring) => Math.min(d, -inRing(ring, x, y).d), Infinity);
  /** How far out before the ramparts a point lies, as the ditch goes, and how far along them. */
  const before = (x, y) => { const { d, along } = nearLine(plan.moat, x, y); return { along, d: Math.min(d, Math.max(MOAT.scarp + 0.1, outer(THROATS, x, y) + 1.4), Math.max(MOAT.scarp + 0.1, outer(RAVELINS, x, y) + 2)) }; };
  /** What lies there: the ditch, its far side, the covered way, and the open bank before that, with a ravelin standing in it before each gate; and a bridge where a road goes out over them. */
  const beyond = (x, y) => {
    if (WARDS.some((w) => !w.plain && inRing(w.walls, x, y).d > 0)) return null;
    const { d, along } = before(x, y);
    if (d > MOAT.glacis) return null;
    if (offLine(roads, x, y) < 2) return d < MOAT.edge && outer(RAVELINS, x, y) > 0 ? { h: 0.3, m: 'lane', r: 'wood', tone: ((((x + y) * 1.4) % 1) + 1) % 1 < 0.3 ? 3 : 4 } : { h: 0, m: 'lane', r: 'beach', tone: 3 };
    for (const ring of RAVELINS) { const r = inRing(ring, x, y); if (r.d > -0.9) return r.d < 0 ? { h: 1.4 * (1 + r.d / 0.9), m: 'wall', tone: 3, slope: true } : r.d < 1.2 ? rampart(4.2, r.d, r.along) : r.d < 2.8 ? { h: 3, m: 'path', tone: 4 } : { h: 3, m: 'turf', tone: 2.6 }; }
    if (d < MOAT.scarp) return { h: 1.6 * (1 - d / MOAT.scarp), m: 'wall', tone: 3, slope: true };
    if (d < MOAT.floor) return { h: 0, m: 'ditch', tone: speck(x, y) > 0.92 ? 2 : 1 };
    if (d < MOAT.edge) return { h: 0, m: 'wall', tone: joint(along, 9, 2.4, 50) ? 2 : 3.4 };
    if (d < MOAT.way) return { h: 0, m: 'path', tone: speck(x, y) > 0.95 ? 2 : 3 };
    return { h: 1.2 * (1 - (d - MOAT.way) / (MOAT.glacis - MOAT.way)), m: 'turf', tone: 2.6, slope: true };
  };

  const DOCKS = (plan.dockside ?? []).map((s) => ({ ...s, box: boxOf([[s.x, s.y]], Math.max(8, s.long * 0.62 + 6)) })), BUILT = { rope: (s, u, v, d) => rope(u, v, d, s.long), hall: (s, u, v, d) => depot(u, v, d), shed: (s, u, v, d) => shed(u, v, d), liner: (s, u, v) => liner(u, v, s.long) };
  /** A flight of steps up from a boat. */
  const onSteps = (s, x, y) => {
    const { out, along } = byStairs(s, x, y), t = ((out + STAIRS.deep) / (STAIRS.deep + STAIRS.out)) * STAIRS.steps, k = Math.floor(t);
    if (k >= STAIRS.steps || k < 0 || Math.abs(along) > STAIRS.half + 0.6) return null;
    return Math.abs(along) > STAIRS.half ? { h: 1.9, m: 'quay', tone: 5 } : { h: 1.6 * (1 - k / STAIRS.steps) + 0.1, m: 'quay', tone: t - k > 0.6 ? 1 : 4.6 - k * 0.15 };
  };
  const paving = (x, y) => {
    let d = -Infinity;
    for (const ring of plan.quays) d = Math.max(d, inRing(ring, x, y).d);
    if (d <= 0) return null;
    return d < 1 ? { h: 1.9, m: 'quay', tone: 5 } : { h: HEAD, m: 'quay', tone: joint(x + 900, y + 900, 2.6, 1.8) ? 2 : 3 };
  };

  // Every piece of it, the first that has anything at a point having it: the box it lies in, how far off it a point is, near enough, and what stands there.
  const piece = (pts, pad, off, at) => ({ box: boxOf(pts, pad), off: (x, y) => off(x, y) - pad, at });
  const inside = (ring, pad, at) => piece(ring, pad, (x, y) => -inRing(ring, x, y).d, at), round = (p, pad, at) => piece([[p.x, p.y]], pad, (x, y) => Math.hypot(x - p.x, y - p.y), at);
  const pieces = [
    ...plan.stairs.map((s) => round(s, 7, (x, y) => onSteps(s, x, y))),
    ...GATES.map((G) => round(G, 8, (x, y) => atGate((x - G.x) * G.s - (y - G.y) * G.c, (x - G.x) * G.c + (y - G.y) * G.s))),
    ...(plan.tower ? [round({ x: plan.tower.x, y: plan.tower.y }, plan.tower.r + 2.4, (x, y) => grosseTour(x - plan.tower.x, y - plan.tower.y, plan.tower.r))] : []),
    ...WARDS.map((w) => inside(w.walls, 0, (x, y) => inWard(w, x, y))),
    ...DOCKS.filter((s) => BUILT[s.what]).map((s) => ({ box: s.box, off: (x, y) => Math.max(Math.abs((x - s.x) * s.c + (y - s.y) * s.s) - s.long * 0.66, Math.abs((y - s.y) * s.c - (x - s.x) * s.s) - 7), at: (x, y) => { const { u, v, in: d } = byDockside(s, x, y); return s.what === 'liner' || d > 0 ? BUILT[s.what](s, u, v, d) : null; } })),
    ...(plan.seawalls ?? []).map((line) => wallRing(line)).map((ring) => inside(ring, 0, (x, y) => { const { d, along } = inRing(ring, x, y); return d > 0 ? rampart(HEAD + 3.6, d, along) : null; })),
    ...plan.quays.map((ring) => inside(ring, 0, paving)),
    ...(plan.moat ? [piece([...plan.moat, ...RAVELINS.flat()], MOAT.glacis, (x, y) => before(x, y).d, beyond)] : []),
  ];
  const box = pieces.reduce((b, p) => ({ x0: Math.min(b.x0, p.box.x0 - 3), y0: Math.min(b.y0, p.box.y0 - 6), x1: Math.max(b.x1, p.box.x1 + 3), y1: Math.max(b.y1, p.box.y1 + 3) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
  // What may stand in each square of it: nothing in most. Where a square lies wholly among a ward's houses, clear of its ramparts, only what's there is asked.
  const across = Math.ceil((box.x1 - box.x0) / SQ_OPEN), down = Math.ceil((box.y1 - box.y0) / SQ_OPEN), near = Array.from({ length: across * down }, () => []);
  for (const p of pieces) for (let j = Math.max(0, Math.floor((p.box.y0 - box.y0) / SQ_OPEN)); j < down && j * SQ_OPEN + box.y0 < p.box.y1; j++) for (let i = Math.max(0, Math.floor((p.box.x0 - box.x0) / SQ_OPEN)); i < across && i * SQ_OPEN + box.x0 < p.box.x1; i++) {
    if (p.off(box.x0 + (i + 0.5) * SQ_OPEN, box.y0 + (j + 0.5) * SQ_OPEN) < SQ_OPEN * 0.71) near[j * across + i].push(p);
  }
  for (const w of WARDS) if (w.within && !w.plain) {
    const core = { at: (x, y) => among(w, x, y) ?? LANES };
    near.forEach((list, k) => { const x = box.x0 + ((k % across) + 0.5) * SQ_OPEN, y = box.y0 + (Math.floor(k / across) + 0.5) * SQ_OPEN; if (list.length === 1 && inRing(w.within, x, y).d > SQ_OPEN * 0.71 && nearLine(w.face, x, y).d > WORKS.bank + SQ_OPEN) near[k] = [core]; });
  }
  const by = (x, y) => (inBox(box, x, y) ? near[Math.floor((y - box.y0) / SQ_OPEN) * across + Math.floor((x - box.x0) / SQ_OPEN)] : null);
  const standing = (x, y) => { for (const p of by(x, y) ?? []) { const at = p.at(x, y); if (at) return at; } return none; };

  const posts = GATES.flatMap((G) => [-1, 1].map((k) => ({ x: G.x + G.c * 3.4 - G.s * k * 4, y: G.y + G.s * 3.4 + G.c * k * 4 })));
  const [TOWN] = WARDS, CATHEDRAL = TOWN.greats.find((g) => g.what === 'cathedral'), HALL = TOWN.greats.find((g) => g.what === 'hall'), SQUARE = TOWN.greats.find((g) => g.what === 'place');
  /** Its trees, guns and colours, the lanterns by its gates, and all that stands about on the quays: the same for every worker. */
  const planted = (X0, Y0, w, h, ISO) => {
    const spires = [0, 1, 2].map(cypress), all = [], put = (x, y, h, tall, r, px) => all.push({ i: Math.round((x - X0) * U), j: Math.round((y - Y0) * U), up: Math.round(h * ISO * U), h, tall, r, px });
    const tree = (x, y, n) => put(x, y, 0, 3.6, 7, TREES[Math.floor(n * 997) % TREES.length]);
    const inTownAt = (u, v, n) => { const { x, y } = inWorld(TOWN, u, v); if (standing(x, y).m === 'lane') tree(x, y, n); };
    // Down both sides of the Cours, all round the Place, and in ranks along the Champ de Bataille.
    for (let v = -90, n = 0; v < -5; v += 5.4, n++) for (const side of [-1, 1]) if (v < -44 || v > -39) inTownAt(side * (TOWN.cours - 1.7), v, hash(n, side + 2, 5));
    for (let k = 0; k < 8; k++) inTownAt(SQUARE.u + (k % 4) * 6 - 9, SQUARE.v + (k < 4 ? -3 : 3.6), hash(k, 3, 6));
    if (TOWN.champ) { const [a, b, c, d] = TOWN.champ; for (let r = 0; r < 4; r++) for (let k = 0; k < 8; k++) { const s = (k + 0.6) / 8.2, t = [0.1, 0.27, 0.76, 0.93][r], x = (a[0] + (b[0] - a[0]) * s) * (1 - t) + (d[0] + (c[0] - d[0]) * s) * t, y = (a[1] + (b[1] - a[1]) * s) * (1 - t) + (d[1] + (c[1] - d[1]) * s) * t; put(x, y, 0.8, 3.6, 7, TREES[Math.floor(hash(r, k, 7) * 97) % TREES.length]); } }
    // In the yards a fig or a cypress; on the grass within the ramparts, olives and cypresses.
    for (let b = 0; b * 5.4 < h; b++) for (let a = 0; a * 5.4 < w; a++) {
      const x = X0 + (a + 0.2 + hash(a, b, 71) * 0.6) * 5.4, y = Y0 + (b + 0.2 + hash(a, b, 72) * 0.6) * 5.4, n = hash(a, b, 73);
      if (!by(x, y)?.length) continue;
      const at = standing(x, y);
      if (at.m === 'beds' && n < 0.7) put(x, y, 0.4, 2, 4, OLIVES[Math.floor(n * 97) % 3]);
      else if (at.m === 'turf' && at.h < 0.2 && n < 0.6) n < 0.4 ? put(x, y, 0, 2, 5, OLIVES[Math.floor(n * 97) % 3]) : put(x, y, 0, 7, 3, spires[Math.floor(n * 97) % 3]);
    }
    for (const { x, y } of posts) put(x, y, 0, 1.4, 1, LANTERN);
    // The guns on the ramparts, along the faces that look to the land.
    for (const w of WARDS) if (w.face) for (const [x, y] of gunsAlong(w.walls, (nx, ny) => ny > 0.75, 4.25, 0.6, 2.4)) { const at = standing(x, y); if (at.m === 'path' && at.h > 3 && GATES.every((G) => Math.hypot(x - G.x, y - G.y) > 7)) all.push(gunAt(x - X0, y - Y0, WALK, ISO, -1)); }
    // The cage over the cathedral's bell, and the colours on the town hall, the tower and the arsenal's gate.
    const over = (g, u, v, up, tall, px) => { const { x, y } = inWorld(TOWN, g.u + u, g.v + v); put(x, y, up, tall, 1, px); };
    if (CATHEDRAL) over(CATHEDRAL, CATHEDRAL.hu - 4.2, 1.4, 18.4, 4, CAGE);
    if (HALL) over(HALL, 0, HALL.hv - 1.4, 12.2, 6, COLOURS);
    if (plan.tower) put(plan.tower.x, plan.tower.y, 11.2, 6, 1, COLOURS);
    const set = (what, x, y) => all.push({ ...GOODS[what], i: Math.round((x - X0) * U), j: Math.round((y - Y0) * U), up: Math.round(HEAD * ISO * U), h: HEAD });
    for (const s of DOCKS) if (GOODS[s.what]) set(s.what === 'crane' && s.c > 0 ? 'craneRight' : s.what, s.x, s.y);
    for (const { what, x, y } of plan.goods ?? []) set(what, x, y);
    for (const line of plan.bollards ?? []) for (let k = 0; k < line.length - 1; k++) {
      const [ax, ay] = line[k], ex = line[k + 1][0] - ax, ey = line[k + 1][1] - ay, long = Math.sqrt(ex * ex + ey * ey), n = Math.max(1, Math.round(long / BERTH));
      for (let m = 0; m <= n; m++) if (m || !k) set('bollard', ax + (ex * m) / n, ay + (ey * m) / n);
    }
    return all.sort((p, q) => p.j - q.j);
  };
  // By night a lantern burns either side of each gate, along the Cours, before the cathedral, the town hall and in the Place, on the Champ de Bataille, and at the head of the steps where the boats come.
  const lamps = [
    ...posts.map((p) => ({ ...p, up: 4.4, reach: 9 })), ...[-14, -34, -56, -76].map((v) => ({ ...inWorld(TOWN, 0, v), up: 3.4, reach: 13 })),
    ...[[CATHEDRAL, 4, 9], [HALL, 0, 7.4], [SQUARE, 0, 3]].filter(([g]) => g).map(([g, u, v]) => ({ ...inWorld(TOWN, g.u + u, g.v + v), up: 3.4, reach: 12 })),
    ...(TOWN.champ ? [{ x: TOWN.champ.reduce((s, p) => s + p[0] / 4, 0), y: TOWN.champ.reduce((s, p) => s + p[1] / 4, 0), up: 3.4, reach: 14 }] : []),
    ...plan.stairs.map((s) => ({ x: s.x - s.c * 6, y: s.y - s.s * 6, up: 3.4, reach: 12 })),
  ];
  return { standing, open: (x, y) => !by(x, y)?.length, planted, style: STYLE, lamps, keeps: () => false, box };
}

/** How far a point lies from a line of points, and how far along it that is. */
export function nearLine(pts, x, y) {
  let near = Infinity, along = 0, run = 0;
  for (let k = 0; k < pts.length - 1; k++) {
    const [ax, ay] = pts[k], ex = pts[k + 1][0] - ax, ey = pts[k + 1][1] - ay, l = Math.sqrt(ex * ex + ey * ey), t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (l * l))), dx = x - ax - ex * t, dy = y - ay - ey * t, d = dx * dx + dy * dy;
    if (d < near) { near = d; along = run + t * l; }
    run += l;
  }
  return { d: Math.sqrt(near), along };
}
