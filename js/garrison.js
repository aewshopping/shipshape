// What stands in Gibraltar (`town` in ports.js, its `wards`), house by house: a British garrison town, as it was put up again after the great siege had knocked it flat. Nothing in it is Tripoli's or Malta's: short terraces
// of plain rendered houses, ochre, cream, white and rose, with sash windows and green shutters, under red Spanish tiles with a chimney to each, along lanes that run up from the sea to the Rock; the Spanish church of St Mary's, with its
// square clock tower; the Convent, where the governor lives, about its cloister; barracks in long ranges, with galleries to them, on a parade; storehouses; and over it all the old keep the Moors built, which stood through every siege. The
// works about it are grey limestone, low and thick, cut for guns. `townArt.js` paints it, and to the rules it's only as high as `town.js` has it. (`barbary.js` and `knights.js` lend it only sums and small things.)
import { LANTERN, OUT, ball, cypress, foot, joint, none, offLine, speck, wallTop } from './barbary.js';
import { eight, rampart } from './knights.js';
import { ART_UNIT as U, hash } from './pixels.js';
import { STAIRS, byDockside, byStairs, wallRing } from './town.js';
import { boxOf, inBox, inRing } from './util.js';

/** Its colours, a ramp for each thing: `houses` their render, and the tone it's at its palest. */
const STYLE = {
  houses: [['ochre', 5], ['ochre', 4], ['beach', 5], ['beach', 5], ['white', 4], ['rosy', 5], ['ochre', 5], ['tufa', 5]],
  of: { wall: 'lime', quay: 'lime', slab: 'lime', church: 'ochre', convent: 'beach', barrack: 'beach', store: 'lime', keep: 'tufa', roof: 'tile', lane: 'beach', court: 'beach', awning: 'canvas', shot: 'iron' },
};
const SQ_OPEN = 4;            // units a side of the squares its empty surroundings are marked by...
const INNER = 12;             // units in from its walls, past which how far makes no odds to what stands there
const STRAYS = 10;            // ...and how far beyond its walls anything of it may stand
const STREET = 2.9;           // units each side of its middle that a main street is broad
const BLOCK = { long: 23, deep: 19, lane: 3 }; // a block of houses, lane and all, up from the sea and along it
const PU = BLOCK.long - BLOCK.lane, PV = BLOCK.deep - BLOCK.lane;
const PAVED = { h: 0, m: 'lane', tone: 4 };

/** A building under a pitched roof of red tiles, `a` units from its ridge and `half` of it broad, `e` within its walls, `h` to the eaves; its `m` its walls, and `look` their windows. The ridge is a course of paler tiles. */
const pitched = (a, half, e, h, m, look, x, y, k = 0) => (e < 0 ? null : e < 0.4 ? { h, m, tone: 5, look, k } : { h: h + 0.2 + (half - a) * 0.5, m: 'roof', tone: a < 0.3 ? 4 : 3 - (joint(x + 90, y + 90, 1.9, 1.05) ? 0.7 : 0), slope: true, k });
/** An orange tree `n` units from its middle. */
const orange = (n, x, y, r = 1.1) => (n < r ? { h: 2.2 + ball(n, r), m: 'leaves', r: speck(x, y) > 0.88 ? 'fire' : 'maquis', tone: 3 } : null);

// ---------------------------------------------------------------- the great buildings, each on its block or two: `u` east from its middle and `v` south, half of it `hu` and `hv`; `x`, `y` the point itself
/** St Mary's: a tiled nave between lower aisles, and by its west front, on the street, the clock tower the king of Spain gave it, with a low tiled cap. */
function church(u, v, hu, hv, x, y) {
  const s = Math.min(3.1 - Math.abs(u + 7), 3.1 - Math.abs(v - 4.6));
  if (s > 0) return s < 0.5 ? { h: 12.6, m: 'church', tone: 5, look: 'clock', u: u + 7 } : { h: 12.4 + s * 0.8, m: 'roof', tone: 3, slope: true };
  const a = Math.abs(v + 1.2), e = Math.min(hu - 0.4 - u, u + 7.6, 6.4 - a);
  if (e < 0) return PAVED;
  if (a < 3.4) return pitched(a, 3.4, Math.min(3.5 - a, hu - 0.4 - u, u + 7.6), 7.6, 'church', 'windows', x, y);
  return pitched(a - 3.4, 3, e, 4, 'church', 'sashes', x, y, 3);
}
/** The Convent: two storeys all round a cloister with orange trees and a well in it, and the chapel down the north side, higher, with its bell. */
function convent(u, v, hu, hv, x, y) {
  const w = v + hv - 4.4, c = Math.abs(w);
  if (c < 4.4) return Math.abs(u + 8.4) < 1.1 && c < 1.1 ? { h: 11.8, m: 'convent', tone: 5, look: 'windows' } : pitched(c, 4, Math.min(4 - c, hu - Math.abs(u)), 7.4, 'convent', 'windows', x, y) ?? PAVED;
  const mid = 4.4, dv = v - mid, half = hv - mid, e = Math.min(hu - Math.abs(u), half - Math.abs(dv)), i = Math.min(e, 6.4 - e);
  if (e < 0) return PAVED;
  if (e < 6.4) return pitched(Math.abs(e - 3.2), 3.2, i, 5.6, 'convent', e < 3.2 ? 'sashes' : 'arches', x, y, 11);
  const r = Math.hypot(u, dv);
  if (r < 1.3) return r < 0.7 ? { h: 0.7, m: 'pool', tone: 1 } : { h: 1.2, m: 'slab', tone: 5 };
  return orange(Math.hypot(Math.abs(u) - 2.3, Math.abs(dv) - 2.6), x, y) ?? (Math.min(Math.abs(u), Math.abs(dv)) < 0.7 ? PAVED : { h: 0.4, m: 'beds', tone: speck(x, y) > 0.5 ? 2 : 1 });
}
/** Barracks: two long ranges three storeys high, a gallery to each floor, either side of a parade of beaten sand, with the pump in the middle of it. */
function barracks(u, v, hu, hv, x, y) {
  const a = Math.abs(v), mid = hv - 4;
  if (a > hv - 8) return pitched(Math.abs(a - mid), 4, Math.min(4 - Math.abs(a - mid), hu - Math.abs(u)), 8, 'barrack', 'gallery', x, y);
  return Math.max(Math.abs(u), a) < 0.8 ? { h: 2, m: 'slab', tone: 5 } : { h: 0.8, m: 'yard', tone: 4 };
}
/** The king's stores: two sheds side by side, high and blind, with great doors in the ends of them and a yard of casks between. */
function stores(u, v, hu, hv, x, y) {
  const a = Math.abs(v), mid = hv - 3.4;
  if (a > hv - 6.8) return pitched(Math.abs(a - mid), 3.4, Math.min(3.4 - Math.abs(a - mid), hu - Math.abs(u)), 5.4, 'store', 'doors', x, y);
  const i = Math.floor(u / 2.5), o = Math.hypot(u - (i + 0.5) * 2.5, v);
  return hash(i, 7, 61) < 0.45 && o < 1.1 && Math.abs(u) < hu - 1 ? { h: 1.7, m: 'timber', tone: o < 0.7 ? 4 : 2 } : { h: 0, m: 'court', tone: 3 };
}
/** The market: a paved square with trees down two sides of it, a fountain, and rows of booths under plain canvas. */
function market(u, v, hu, hv, x, y) {
  const r = eight(u, v), e = Math.min(hu - Math.abs(u), hv - Math.abs(v));
  if (r < 1.9) return r < 1.3 ? { h: 0.7, m: 'pool', tone: 3 } : { h: 1.1, m: 'slab', tone: 5 };
  const n = Math.floor((u + 60) / 4.4), t = u + 60 - n * 4.4;
  if (v < -4 && v > -6.4 && Math.abs(u) < 8.4 && t < 3.2) return { h: 2.4 + (1.2 - Math.abs(v + 5.2)) * 0.5, m: 'awning', tone: 1 };
  const tree = v > 0 && Math.abs(u) < 9 ? Math.hypot(((u + 62) % 4) - 2, v - 5.6) : 9;
  if (tree < 1.4) return { h: 2.6 + ball(tree, 1.4), m: 'leaves', r: 'maquis', tone: 3 };
  return { h: 0, m: 'lane', tone: Math.abs(e - 0.8) < 0.2 ? 3 : 4 };
}
// ---------------------------------------------------------------- what stands along the harbour (`dockside`), `u` along it and `v` across, `d` within its edge
const HEAD = 1.7; // how high the quays lie
/** A storehouse on a mole: blind stone walls with doors to the quay, under a red tiled roof. */
const shed = (u, v, d, x, y) => pitched(Math.abs(v), 3.2, d, HEAD + 3.4, 'store', 'doors', x, y);
/** A treadwheel crane: a timber house on a round stone foot, its jib reaching out over the water (`u`) with the fall hanging from the end of it. */
function crane(u, v) {
  const r = Math.hypot(u, v), a = Math.abs(v);
  if (u > 0.6 && u < 7.4 && a < 0.3) return { h: HEAD + 4 + u * 0.55, m: 'timber', tone: 4 };
  if (u > 7 && u < 7.6 && a < 0.6) return { h: HEAD + 7.4, m: 'timber', tone: 1 };
  if (Math.max(Math.abs(u), a) < 1.5) return { h: HEAD + 4.6 - Math.abs(v) * 0.7, m: 'roof', tone: v < 0 ? 3 : 2, slope: true };
  return r < 2.3 ? { h: HEAD + 0.5, m: 'slab', tone: 5 } : null;
}
/** A harbour light at a mole's end: a round white tower with a gallery about it, and the lantern over that. */
function light(u, v) {
  const r = Math.hypot(u, v);
  if (r < 0.75) return { h: HEAD + 9.4 - r * 0.8, m: 'house', r: r < 0.4 ? 'gold' : 'iron', tone: r < 0.4 ? 3 : 1 };
  if (r < 1.5) return { h: HEAD + 7, m: 'house', r: 'white', tone: r > 1.2 ? 5 : 3 };
  return r < 2.5 ? { h: HEAD + 0.6, m: 'slab', tone: 5 } : null;
}
/** A ship on the stocks, her stern to the water (below 0): her keel and frames all set up, planked as far as the turn of the bilge, shores along either side of her and the ways running down before her. */
function stocks(u, v, long) {
  const f = u / long + 0.5, a = Math.abs(v), half = 4.3 * Math.min(1, 0.72 + f * 1.6) * Math.sqrt(Math.max(0, 1 - Math.max(0, (f - 0.55) / 0.45) ** 2.2));
  if (f < 0) return f > -0.16 && a < 1.7 && a > 1 ? { h: Math.max(0.3, HEAD + 0.4 + f * 12), m: 'timber', tone: 2 } : null;
  if (f > 1) return null;
  if (a < half) {
    const rib = ((u % 1.5) + 1.5) % 1.5 < 0.62, side = half - a;
    if (side < 0.55) return { h: HEAD + (rib ? 6.4 : 5) + (f > 0.8 ? 1 : 0), m: 'timber', tone: rib ? 5 : 3 };
    if (a < 0.32) return { h: HEAD + 1.8, m: 'timber', tone: 4 };
    return rib ? { h: HEAD + 1 + 4 * (1 - side / half) ** 2, m: 'timber', tone: 4 } : { h: HEAD + 0.6, m: 'timber', tone: 0 };
  }
  return a < half + 1.5 && ((u % 3) + 3) % 3 < 0.45 ? { h: HEAD + 3.6 * (1 - (a - half) / 1.6), m: 'timber', tone: 3 } : null;
}
/** Baulks of timber stacked to season. */
const stack = (u, v, d) => (d < 0 ? null : { h: HEAD + 1.5 + (Math.abs(v) < 1.2 ? 0.7 : 0), m: 'timber', tone: ((v % 0.72) + 0.72) % 0.72 < 0.2 ? 1 : 3 + (Math.floor(v / 0.72) % 2 ? 0.6 : 0) });

const GREAT = { church, convent, barracks, stores, market };

/** The Moors' castle, `d` within its outer walls and `along` them: battlements about a bare yard, and at the head of it the great square keep (`u`, `v` from the middle of that), its old tapia walls patched and pitted by two sieges' shot. */
function castle(u, v, d, along, x, y) {
  const t = 7.2 - Math.max(Math.abs(u), Math.abs(v));
  if (t > 0) {
    if (t < 1) return { ...wallTop(16.2, t, along, 'keep'), look: 'keep' };
    return Math.max(Math.abs(u + 3), Math.abs(v + 3)) < 1.6 ? { h: 17.6, m: 'keep', tone: 5 } : { h: 15.4, m: 'keep', tone: joint(x + 90, y + 90, 3, 1.6) ? 2.6 : 3.6 };
  }
  if (d < 2) return wallTop(6.4, d, along, 'keep');
  // (A shed or two against the wall inside, and a fig tree.)
  if (d < 5.4 && along % 34 < 11 && t < -3) return pitched(Math.abs(d - 3.7), 1.7, Math.min(1.7 - Math.abs(d - 3.7), along % 34, 11 - (along % 34)), 3, 'convent', 'doors', x, y) ?? { h: 0.8, m: 'yard', tone: 3 };
  return { h: 0.8, m: 'yard', tone: speck(x, y) > 0.95 ? 2 : 3 };
}

/** The South Barracks, outside the walls toward the New Mole: the great barrack in one long front with a pavilion at each end, its parade before it, and the officers' quarters across that, with a row of trees. */
function southBarracks(u, v, hu, hv, x, y) {
  const a = Math.abs(u), n = v + hv - 7;
  const e = Math.min(5 - Math.abs(n), hu - 3 - a), end = Math.min(6.2 - Math.abs(n), hu - 2 - a, a - (hu - 11));
  if (end > 0) return pitched(Math.abs(n), 6.2, end, 9.4, 'barrack', 'sashes', x, y, 4);
  if (e > 0) return pitched(Math.abs(n), 5, e, 8, 'barrack', 'gallery', x, y);
  const s = v - hv + 6.6, half = Math.min(3.6 - Math.abs(s), 8 - Math.abs(a - 11));
  if (half > 0) return pitched(Math.abs(s), 3.6, half, 5.4, 'convent', 'sashes', x, y, 9);
  const tree = Math.hypot(((u + 62.5) % 5) - 2.5, v - hv + 13);
  if (tree < 1.7 && a < hu - 4) return { h: 3 + ball(tree, 1.7), m: 'leaves', r: 'maquis', tone: 3 };
  return { h: 0.8, m: 'yard', tone: v < hv - 16 && Math.abs(Math.min(hu - 4 - a, hv - 16 - v, v + hv - 14)) < 0.25 ? 3 : 4 };
}

/** The town of a `plan` (`town` of a port's recipe), laid out in the frame of its land: all that `barbary.js`'s own gives of its town. */
export function townOf(plan) {
  const { gates: GATES, streets } = plan;
  const side = (n, long) => (n < 0 ? -1 : 1) * (STREET + (n < 0 ? -1 - n : n) * long + (long - BLOCK.lane) / 2);
  // Each great building's middle, `u`, `v` from where the main streets cross, and half its breadth and depth: `rows` blocks of it, one behind another, southward from the first.
  const WARDS = plan.wards.map((w) => ({ ...w, near: boxOf(w.walls, STRAYS), taken: new Set(Object.entries(w.great ?? {}).flatMap(([at, [, rows = 1]]) => { const [i, j] = at.split(',').map(Number); return Array.from({ length: rows }, (_, n) => `${i},${j + n}`); })), great: Object.entries(w.great ?? {}).map(([at, [what, rows = 1]]) => { const [i, j] = at.split(',').map(Number), v0 = side(j, BLOCK.deep), v1 = side(j + rows - 1, BLOCK.deep); return { what, u: side(i, BLOCK.long), v: (v0 + v1) / 2, hu: PU / 2, hv: (v1 - v0 + PV) / 2 }; }) }));
  const inWorld = (w, u, v) => ({ x: w.axis[0] + u * w.c - v * w.s, y: w.axis[1] + u * w.s + v * w.c });
  const DOCKS = (plan.dockside ?? []).map((d) => ({ ...d, box: boxOf([[d.x, d.y]], Math.max(8, d.long * 0.75)) })), MOLES = (plan.seawalls ?? []).map((line) => ({ ring: wallRing(line), box: boxOf(wallRing(line)) }));
  const QUAYS = plan.quays.map((ring) => ({ ring, box: boxOf(ring) })), KEEP = plan.castle ? { ring: plan.castle, box: boxOf(plan.castle, 2) } : null;
  const [keepX, keepY] = plan.castle ? [KEEP.box.x1 - 11, KEEP.box.y0 + 13] : [0, 0];

  const CLEAR = [...[...GATES, ...plan.stairs].map((s) => [s.x, s.y]), ...plan.roads.map(([at]) => at)]; // (where people come and go)
  const onQuay = (x, y) => {
    for (const { ring, box: near } of MOLES) if (inBox(near, x, y)) { const { d, along } = inRing(ring, x, y); if (d > 0) return rampart(HEAD + 3.6, d, along); }
    let clear = true; // (no goods lie against anything that stands there)
    for (const s of DOCKS) {
      if (!inBox(s.box, x, y)) continue;
      const { u, v, in: d } = byDockside(s, x, y), at = s.what === 'shed' ? shed(u, v, d, x, y) : s.what === 'crane' ? crane(u, v) : s.what === 'light' ? light(u, v) : s.what === 'ship' ? stocks(u, v, s.long) : stack(u, v, d);
      if (at) return at;
      if (d > -4) clear = false;
    }
    let q = OUT;
    for (const { ring, box: near } of QUAYS) if (inBox(near, x, y)) { const o = inRing(ring, x, y); if (o.d > q.d) q = o; }
    const { d, along } = q;
    if (d <= 0) return none;
    if (d < 1.2) return { h: 1.9, m: 'quay', tone: 5 };
    if (d > 1.5 && d < 2.4 && ((along % 13) + 13) % 13 < 0.9) return { h: 2.8, m: 'timber', tone: 1 };
    // Casks, shot in piles and spare spars, here and there along it, out of the way of the gates and the steps.
    const n = Math.floor(along / 9.6), a = along - (n + 0.5) * 9.6, w = hash(n, 5, 64);
    if (clear && d > 2.8 && d < 6 && !CLEAR.some(([a, b]) => Math.hypot(x - a, y - b) < 13)) {
      const i = Math.floor(a / 2.4), o = Math.hypot(a - (i + 0.5) * 2.4, d - 4.3);
      if (w < 0.16 && Math.abs(a) < 3.6 && o < 1.1) return { h: 3.4, m: 'timber', tone: o < 0.7 ? 4 : 2 };
      if (w > 0.16 && w < 0.26) { const s = Math.max(Math.abs(a) - 0.7, Math.abs(d - 4.3)); if (s < 1.2) return { h: 1.9 + (1.2 - s) * 1.1, m: 'shot', tone: Math.floor(along / 0.55) % 2 ? 1 : 2, slope: true }; }
      if (w > 0.26 && w < 0.38 && Math.abs(a) < 4.2 && d > 3.2 && d < 5.4 && (d - 3.2) % 0.75 < 0.55) return { h: 2.3, m: 'timber', tone: 3 };
    }
    return { h: 1.7, m: 'quay', tone: joint(x + 900, y + 900, 3.4, 2.2) ? 2 : 3 };
  };

  /** What stands at a gate, `u` along the wall from the middle of it and `v` out from the wall: a block of squared stone, higher than the wall, the arch through it under a flat parapet with a carved stone in the middle, and trodden ground either side. */
  const atGate = (u, v) => {
    const a = Math.abs(u);
    if (a < 4.8 && v < 1.4 && v > -3.6) return { h: a < 1.4 ? 9.4 : v > 0.4 || v < -2.6 || a > 4 ? 8.4 : 7.6, m: 'wall', tone: v > 0.4 || v < -2.6 || a > 4 || a < 1.4 ? 5 : 4, look: 'sallyport', u };
    return a < 6 && v > -4.6 && v < 3 ? { h: 0, m: 'lane', tone: 4 } : null;
  };

  /** Whether there's room within the walls for a house whose middle is at `u`, `v` of a ward: a sliver of one isn't built. Kept, as every point of it asks. */
  const ROOM = new Map();
  const roomFor = (w, k, u, v, half) => {
    let ok = ROOM.get(k);
    if (ok == null) { const { x, y } = inWorld(w, u, v); ROOM.set(k, ok = inRing(w.walls, x, y).d > half * 0.7 + 4 && !(KEEP && inRing(KEEP.ring, x, y).d > -half)); }
    return ok;
  };

  /** What stands within the walls of ward `w`, `d` in from their inner foot. */
  const inWard = (w, x, y, d) => {
    const U0 = (x - w.axis[0]) * w.c + (y - w.axis[1]) * w.s, V0 = -(x - w.axis[0]) * w.s + (y - w.axis[1]) * w.c;
    if (w.barracks) return southBarracks(U0, V0, w.barracks[0], w.barracks[1], x, y);
    if (offLine(streets.slice(0, 2), x, y) < STREET - 0.6 || offLine(streets.slice(2), x, y) < 1) return { h: 0, m: 'lane', tone: 3.6 }; // (a little within the lines the blocks are laid to, which bend: a street never cuts the front off a house)
    for (const g of w.great) if (Math.abs(U0 - g.u) <= g.hu && Math.abs(V0 - g.v) <= g.hv) return GREAT[g.what](U0 - g.u, V0 - g.v, g.hu, g.hv, x, y);
    // Laid out from where its two main streets cross, in blocks each way, the lanes up from the sea bending a little as the ground lets them.
    const bent = V0 + Math.sin(U0 / 9 + V0 / 60) * 0.5, across = Math.abs(bent) - STREET, j = Math.floor(across / BLOCK.deep), bv = bent < 0 ? -1 - j : j, q0 = across - j * BLOCK.deep;
    const along = Math.abs(U0) - STREET, i = Math.floor(along / BLOCK.long), bu = U0 < 0 ? -1 - i : i, p0 = along - i * BLOCK.long;
    if (across < 0 || along < 0) return { h: 0, m: 'lane', tone: 3.6 };
    if (p0 > PU || q0 > PV || d < 2.2 || w.taken.has(`${bu},${bv}`)) return { h: 0, m: 'lane', tone: 3 };
    const p = U0 < 0 ? PU - p0 : p0, q = bent < 0 ? PV - q0 : q0;
    // Two rows of houses back to back, two or three to a row, each with its yard behind it if there's the depth for one.
    const row = q < PV / 2 ? 0 : 1, many = hash(bu * 2 + row, bv, 12) < 0.45 ? 2 : 3, cut = [0, ...Array.from({ length: many - 1 }, (_, n) => ((n + 1) * PU) / many + (hash(bu * 3 + n, bv * 2 + row, 13) - 0.5) * 2.2), PU];
    const lot = p < cut[1] ? 0 : p < cut[2] ? 1 : 2, l0 = cut[lot], l1 = cut[lot + 1], k = bu * 71 + bv * 13 + lot * 5 + row, H = (n) => hash(k, n, 87);
    const deep = 6.6 + H(4) * 1.2, front = row ? PV - q : q, a = p - (l0 + l1) / 2; // (how far back from the lane in front of it)
    if (!roomFor(w, k, side(bu, BLOCK.long) - PU / 2 + (l0 + l1) / 2, side(bv, BLOCK.deep) + (row ? PV / 4 : -PV / 4), Math.min(l1 - l0, PV / 2) / 2)) return { h: 0, m: 'lane', tone: 3 };
    if (H(2) < 0.07) {
      // A walled garden in the place of a house, with an orange tree or two.
      const e = Math.min(p - l0, l1 - p, front, PV / 2 - front);
      if (e < 0.45) return { h: 2.4, m: 'garden', r: 'beach', tone: 5 };
      return orange(Math.hypot(Math.abs(a) - 1.7, front - 4), x, y) ?? { h: 0.4, m: 'beds', tone: 1 + (speck(x, y) > 0.4 ? 1 : 0) + (speck(x, y) > 0.85 ? 1 : 0) };
    }
    if (front > deep) return { h: 0, m: 'court', tone: 1 };
    const [ramp, pale] = STYLE.houses[Math.floor(H(7) * STYLE.houses.length)], tall = H(6) < 0.28 ? 3.9 : 5.7 + H(1) * 0.9, e = Math.min(p - l0, l1 - p, front, deep - front), wall = (h) => ({ h, m: 'house', r: ramp, tone: pale, k, look: 'sashes' });
    // Its chimney, at one end of the ridge.
    if (Math.abs(front - deep / 2) < 0.6 && p - l0 > 0.5 && p - l0 < 1.6) return { h: tall + deep / 4 + 1.7, m: 'house', r: 'white', tone: 4, k };
    if (H(3) < 0.22) {
      // A flat roof here and there, behind a parapet, as the Genoese build them.
      return e < 0.45 ? wall(tall + 0.9) : H(5) < 0.5 && Math.abs(a) < 1.5 && Math.abs(front - 4.6) < 0.25 ? { h: tall + 1, m: 'linen', r: 'white', tone: 5 } : { h: tall, m: 'house', r: 'tile', tone: 4 - (joint(p + 90, q + 90, 2, 2) ? 0.6 : 0), k };
    }
    return e < 0.4 ? wall(tall) : { ...pitched(Math.abs(front - deep / 2), deep / 2, e, tall, 'house', null, x, y, k), r: 'tile', tone: (Math.abs(front - deep / 2) < 0.28 ? 4 : 2.6 + H(8)) - (joint(x + 90, y + 90, 1.9, 1.05) ? 0.7 : 0) };
  };

  // The water, beach and country about it with nothing of it anywhere near, marked once, a square of `SQ_OPEN` units at a time, as `barbary.js` does: all but a little of the picture lies there.
  const about = boxOf([...plan.wards.flatMap((w) => w.walls), ...plan.quays.flat(), ...(plan.castle ?? [])], STRAYS + 2), across = Math.ceil((about.x1 - about.x0) / SQ_OPEN);
  const square = (at, by) => at.map(({ x, y }) => [[[x - by, y - by], [x + by, y - by], [x + by, y + by], [x - by, y + by]], 0]);
  const RINGS = [...plan.wards.map((w) => [w.walls, w.plain ? 2 : STRAYS]), ...(KEEP ? [[KEEP.ring, 2]] : []), ...plan.quays.map((q) => [q, 0.1]), ...square(DOCKS.filter((s) => s.what === 'crane'), 8), ...square(plan.stairs, 6), ...square(GATES, 8)];
  const middleOf = (k) => [about.x0 + ((k % across) + 0.5) * SQ_OPEN, about.y0 + (Math.floor(k / across) + 0.5) * SQ_OPEN];
  const OPEN = Uint8Array.from({ length: across * Math.ceil((about.y1 - about.y0) / SQ_OPEN) }, (_, k) => { const [x, y] = middleOf(k); return RINGS.every(([ring, strays]) => inRing(ring, x, y).d < -(strays + SQ_OPEN * 0.71)) ? 1 : 0; });
  // And which of them lie wholly among a ward's houses, clear of its walls, gates and steps: its number and one, or 0. There nothing has to be asked but what the blocks hold.
  const WITHIN = Uint8Array.from(OPEN, (open, k) => {
    const [x, y] = middleOf(k);
    if (open || (KEEP && inRing(KEEP.ring, x, y).d > -SQ_OPEN * 2) || [...plan.stairs, ...GATES].some((s) => Math.max(Math.abs(x - s.x), Math.abs(y - s.y)) < 9 + SQ_OPEN)) return 0;
    return 1 + WARDS.findIndex((w) => inRing(w.walls, x, y).d > INNER + SQ_OPEN * 0.71);
  });
  const squareOf = (x, y) => Math.floor((y - about.y0) / SQ_OPEN) * across + Math.floor((x - about.x0) / SQ_OPEN);
  /** Whether a point is known to have nothing of the town near it. */
  const open = (x, y) => inBox(about, x, y) && OPEN[squareOf(x, y)] === 1;

  /** What stands at a point of the world: `{ h, m, tone, r, k, look }`, as `barbary.js` has it. */
  const standing = (x, y) => {
    if (inBox(about, x, y)) { const at = squareOf(x, y); if (OPEN[at]) return none; if (WITHIN[at]) return inWard(WARDS[WITHIN[at] - 1], x, y, INNER); }
    for (const s of plan.stairs) {
      if (Math.abs(x - s.x) > 8 || Math.abs(y - s.y) > 8) continue;
      const { out, along } = byStairs(s, x, y), t = ((out + STAIRS.deep) / (STAIRS.deep + STAIRS.out)) * STAIRS.steps, k = Math.floor(t);
      if (k >= STAIRS.steps || k < 0 || Math.abs(along) > STAIRS.half + 0.6) continue;
      if (Math.abs(along) > STAIRS.half) return { h: 1.9, m: 'quay', tone: 5 };
      return { h: 1.6 * (1 - k / STAIRS.steps) + 0.1, m: 'quay', tone: t - k > 0.6 ? 1 : 4.6 - k * 0.15 };
    }
    for (const G of GATES) if (Math.abs(x - G.x) < 9 && Math.abs(y - G.y) < 9) {
      const g = atGate((x - G.x) * G.s - (y - G.y) * G.c, (x - G.x) * G.c + (y - G.y) * G.s);
      if (g) return g;
    }
    if (KEEP && inBox(KEEP.box, x, y)) {
      const { d, along } = inRing(KEEP.ring, x, y);
      if (d > 0) return castle(x - keepX, y - keepY, d, along, x, y);
      if (d > -1.2 && !WARDS.some((w) => inRing(w.walls, x, y).d > 0)) return foot(d, 'keep', 2.6, 1.2);
    }
    for (const w of WARDS) {
      if (!inBox(w.near, x, y)) continue;
      const { d, along } = inRing(w.walls, x, y);
      if (d <= 0) { if (d > -1.4 && !w.plain) return foot(d, 'wall', 2.8, 1.4); continue; }
      if (w.plain) return d < 0.8 ? { h: 2.6, m: 'wall', tone: 5 } : inWard(w, x, y, d - 0.8);
      return d < 3 ? rampart(5.4, d, along) : inWard(w, x, y, d - 3);
    }
    return onQuay(x, y);
  };

  const posts = GATES.flatMap((G) => [-1, 1].map((k) => ({ x: G.x + G.c * 3.4 - G.s * k * 4.2, y: G.y + G.s * 3.4 + G.c * k * 4.2 })));
  /** Cypresses in the gardens, and the lanterns by the gates, the same for every worker. */
  const planted = (X0, Y0, w, h, ISO) => {
    const spires = [0, 1, 2].map(cypress), all = [], put = (x, y, h, tall, r, px) => all.push({ i: Math.round((x - X0) * U), j: Math.round((y - Y0) * U), up: Math.round(h * ISO * U), h, tall, r, px });
    for (let b = 0; b * 4.6 < h; b++) for (let a = 0; a * 4.6 < w; a++) {
      const x = X0 + (a + 0.2 + hash(a, b, 71) * 0.6) * 4.6, y = Y0 + (b + 0.2 + hash(a, b, 72) * 0.6) * 4.6, n = hash(a, b, 73);
      if (n < 0.2 && standing(x, y).m === 'beds') put(x, y, 0.5, 7, 3, spires[Math.floor(n * 97) % 3]);
    }
    for (const { x, y } of posts) put(x, y, 0, 1.4, 1, LANTERN);
    return all.sort((p, q) => p.j - q.j);
  };
  // By night a lantern burns either side of each gate, in the market, before the church, the Convent and each of the barracks, and at the head of the steps where the boats come.
  const LIT = { market: [3, 3], church: [-9, 8.8], convent: [11, 4.4], barracks: [4, 0] };
  const lamps = [...posts.map((p) => ({ ...p, up: 4.4, reach: 9 })), ...WARDS.flatMap((w) => [...w.great.flatMap((g) => (LIT[g.what] ? [{ ...inWorld(w, g.u + LIT[g.what][0], g.v + LIT[g.what][1]), up: 3.4, reach: 12 }] : [])), ...(w.barracks ? [{ ...inWorld(w, 0, 2), up: 3.4, reach: 14 }] : [])]), ...plan.stairs.map((s) => ({ x: s.x - s.c * 6, y: s.y - s.s * 6, up: 3.4, reach: 12 })), ...DOCKS.filter((s) => s.what === 'light').map((s) => ({ x: s.x, y: s.y, up: HEAD + 9, reach: 26 }))];
  return { standing, open, planted, style: STYLE, lamps, keeps: () => false, box: about };
}
