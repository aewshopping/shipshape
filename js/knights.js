// What stands in the towns of the Knights of Malta (`town` in ports.js, its `wards`), house by house, on the plan traced from its plate. A Christian town of the baroque, and nothing in it is Barbary's: streets as straight
// as a chessboard, tall houses of honey-coloured stone with rows of windows and closed wooden balconies, their roofs of flat stone slabs; St John's with its long nave, its two spires and no dome, and lesser churches each with
// an eight-sided dome of ribbed stone, a lantern and a cross; the Grand Master's palace and the knights' inns, washed with the red ochre the Order marked its public buildings by; paved squares with fountains; and about it all
// great pointed bastions with no battlements, but a thick parapet cut for guns. `townArt.js` paints it, and to the rules it's only as high as `town.js` has it. (`barbary.js` lends it only sums, a cypress and a lantern.)
import { LANTERN, OUT, ball, cypress, foot, joint, none, offLine, speck } from './barbary.js';
import { ART_UNIT as U, hash } from './pixels.js';
import { STAIRS, byStairs } from './town.js';
import { boxOf, inBox, inRing } from './util.js';

/** Its colours, a ramp for each thing; `houses` their walls, and `floors` their roofs, ramp and tone: slabs sealed with lime and crushed pottery, from pale to faintly red. */
const STYLE = {
  houses: ['tufa', 'tufa', 'tufa', 'beach', 'tufa'], floors: [['tufa', 4], ['beach', 4], ['limeBed', 2], ['limeBed', 1], ['tufa', 4], ['bed', 2], ['lime', 4]],
  of: { wall: 'tufa', quay: 'tufa', slab: 'lime', church: 'tufa', roof: 'limeBed', palace: 'tufa', dome: 'tufa', spire: 'tufa', shed: 'tufa', court: 'lime', lane: 'lime', awning: 'canvas' },
};
const SQ_OPEN = 4;            // units a side of the squares its empty surroundings are marked by...
const INNER = 12;             // units in from its walls, past which how far makes no odds to what stands there
const STRAYS = 10;            // ...and how far beyond its walls anything of it may stand
const STREET = 2.9;           // units each side of its middle that a main street is broad
const BASTION = { out: 7.4, half: 6, back: 7, rake: 0.7, clear: 12 }; // a bastion: how far its point stands out from the corner of the wall, half its breadth, how far it runs back in, and how its faces fall away
const BLOCK = { long: 34, deep: 22, lane: 3 }; // a block of houses, lane and all, along the streets and across them
const PU = BLOCK.long - BLOCK.lane, PV = BLOCK.deep - BLOCK.lane;
const STONE = { m: 'church', tone: 5 };

/** How far a point is from the middle of something eight-sided, to the flat of its nearest side. */
export const eight = (u, v) => { const a = Math.abs(u), b = Math.abs(v); return Math.max(a, b, (a + b) * Math.SQRT1_2); };
/** A spire of eight sides, `r` across from its middle to a side at its foot, `h` up. */
const spire = (u, v, r, h, tall) => ({ h: h + (r - eight(u, v)) * (tall / r), m: 'spire', tone: 4, slope: true });
/** A stone dome of eight sides on a drum with windows in it, ribbed at the corners, and its lantern. */
function dome(u, v, h) {
  const r = eight(u, v), R = 4.1;
  if (r > R + 0.7) return null;
  if (r > R) return { h, ...STONE, look: 'windows' };
  if (r < 0.95) return r < 0.6 ? { h: h + 7.6 - r, m: 'spire', tone: 5 } : { h: h + 5.8, ...STONE };
  const a = Math.abs(u), b = Math.abs(v), rib = Math.abs(a - b * 2.414) < 0.36 || Math.abs(b - a * 2.414) < 0.36;
  return { h: h + 0.4 + ball(r, R, 1.12), m: 'dome', tone: rib ? 5 : 4 };
}

// ---------------------------------------------------------------- the great buildings, each filling a block: `u` along it from its middle and `v` across, `x`, `y` the point itself
const steps = (e) => (e < 0 ? { h: 0, m: 'lane', tone: 3 } : null);
/** St John's, the Order's own church: a long plain nave under a low ridge, buttressed over the chapels down either side, and a severe front between two bell towers with pointed caps. No dome. */
function cathedral(u, v) {
  const a = Math.abs(v), t = 3 - Math.max(Math.abs(u - 9.2), Math.abs(a - 6));
  if (t > 0) return eight(u - 9.2, a - 6) < 2.3 ? spire(u - 9.2, a - 6, 2.3, 12.6, 5.6) : { h: 12.4, ...STONE, look: 'belfry' };
  const e = Math.min(u + 15.5, 12.2 - u, 9 - a);
  if (e < 0) return steps(e);
  if (u > 10.8) return a < 3 ? { h: 10.6 - a * 0.5, ...STONE, look: 'front' } : steps(-1);
  if (a < 4.1) return a > 3.6 ? { h: 8.6, ...STONE, look: 'windows' } : { h: 8.8 + (3.6 - a) * 0.5, m: 'roof', tone: a < 0.3 ? 2 : joint(u + 90, v + 90, 3, 1.2) ? 0.4 : 1.4 };
  if (((u + 40.4) % 4.4) < 0.9) return { h: 5.4 + Math.max(0, 7 - a) * 0.8, ...STONE }; // the buttresses
  return e < 0.5 ? { h: 5.9, ...STONE, look: 'palazzo' } : { h: 5.2, m: 'roof', tone: 1 };
}
/** A lesser church: a cross on the ground, its dome over the middle, a front with a pediment and a bell tower or a pair, and low chapels in the corners. */
function church(u, v, k) {
  const a = Math.abs(v), pair = k % 2, at = [u - 9.6, pair ? a - 5.6 : v + 5.6], t = 1.9 - Math.max(Math.abs(at[0]), Math.abs(at[1]));
  if (t > 0) return eight(...at) < 1.5 ? spire(...at, 1.5, 11, 2.6) : { h: 10.8, ...STONE, look: 'belfry' };
  const top = dome(u + 4, v, 9);
  if (top) return top;
  const e = Math.min(u + 15.5, 11 - u, 8.6 - a);
  if (e < 0) return steps(e);
  if (u > 9.8) return a < 3.7 ? { h: 9.2 - a * 0.45, ...STONE, look: 'front' } : { h: 6, ...STONE, look: 'palazzo' };
  const nave = Math.max(3.7 - a, Math.min(4 - Math.abs(u + 4), 8.6 - a));
  if (nave > 0) return nave < 0.45 ? { h: 7.6, ...STONE, look: 'windows' } : { h: 7.6 + Math.min(nave, 2) * 0.4, m: 'roof', tone: 1.6 };
  return e < 0.45 ? { h: 5.3, ...STONE, look: 'palazzo' } : { h: 4.8, m: 'roof', tone: 1 };
}
/** A palace or an inn of the knights: long red-washed fronts with pale dressings and a cornice, about a court or two (`courts`, where along it) with an arcade round and orange trees in it. */
function palazzo(u, v, x, y, courts, h) {
  const e = Math.min(PU / 2 - Math.abs(u), PV / 2 - Math.abs(v)), wall = (h) => ({ h, m: 'palace', tone: 5, face: 'stone', look: 'palazzo' });
  for (const at of courts) {
    const a = Math.abs(u - at), b = Math.abs(v), c = Math.min(4.4 - a, 5 - b), r = Math.hypot(a, b);
    if (c < -0.5) continue;
    if (c < 0) return { h: h - 0.1, m: 'palace', tone: 5, face: 'stone', look: 'arches' };
    if (r < 1.5) return r < 0.9 ? { h: 0.7, m: 'pool', tone: 3 } : { h: 1.1, m: 'slab', tone: 5 };
    const n = Math.hypot(a - 2.7, b - 3.3);
    return n < 1.1 ? { h: 2.2 + ball(n, 1.1), m: 'leaves', r: speck(x, y) > 0.88 ? 'gold' : 'maquis', tone: 3 } : { h: 0, m: 'court', tone: 3 };
  }
  if (e < 0.55) return wall(h + 0.4);
  // Over the front of a palace its look-out, a square turret with a pointed cap; on any, the heads of the stairs.
  const t = [u, v - 7], w = Math.max(Math.abs(t[0]), Math.abs(t[1]));
  if (courts.length > 1 && w < 2.1) return w < 1.6 ? spire(...t, 1.6, h + 4.6, 1.8) : { h: h + 4.4, ...STONE, look: 'windows' };
  if ([[-12.6, -6], [12.6, 6]].some(([a, b]) => Math.abs(u - a) < 1.8 && Math.abs(v - b) < 1.4)) return { h: h + 1.8, m: 'house', r: 'tufa', tone: 5 };
  return { h, m: 'roof', tone: joint(u + 90, v + 90, 3.4, 2.2) ? 0.4 : 1.4 };
}
/** A paved square, its border and its fountain. With `stalls`, a row of booths under plain canvas down two sides of it. */
function square(u, v, stalls) {
  const r = eight(u, v), e = Math.min(PU / 2 - Math.abs(u), PV / 2 - Math.abs(v));
  if (r < 2.6) return r < 0.6 ? { h: 2.8, m: 'slab', tone: 5 } : r < 2 ? { h: 0.7, m: 'pool', tone: 3 } : { h: 1.1, m: 'slab', tone: 5 };
  const n = Math.floor((u + 60) / 4.6), t = u + 60 - n * 4.6;
  if (stalls && Math.abs(v) > 5 && Math.abs(v) < 7.6 && Math.abs(u) < 12.8 && t < 3.4) return { h: 2.4 + (1.3 - Math.abs(Math.abs(v) - 6.3)) * 0.5, m: 'awning', tone: 1 };
  return { h: 0, m: 'lane', tone: Math.abs(e - 1.6) < 0.25 || Math.min(Math.abs(Math.abs(u) - Math.abs(v)), Math.abs(u), Math.abs(v)) < 0.16 ? 3 : 4 };
}
/** The garden of the Barrakka: beds and orange trees within a range of open arches, on the height over the harbour. */
function barrakka(u, v, x, y) {
  const e = Math.min(PU / 2 - Math.abs(u), PV / 2 - Math.abs(v)), a = Math.abs(u), b = Math.abs(v);
  if (e < 0) return null;
  if (e < 1.1) return { h: 5, ...STONE, look: 'arches' };
  if (eight(u, v) < 2) return eight(u, v) < 1.4 ? { h: 0.7, m: 'pool', tone: 3 } : { h: 1.1, m: 'slab', tone: 5 };
  const n = Math.hypot(((a + 0.6) % 4) - 2, b - 4.4); // orange trees in rows
  if (a > 2.4 && a < 11 && n < 1.1) return { h: 2.2 + ball(n, 1.1), m: 'leaves', r: speck(x, y) > 0.88 ? 'gold' : 'maquis', tone: 3 };
  if (e < 3.4 || a < 1.3 || b < 1.1) return { h: 0, m: 'lane', tone: 3 };
  return { h: 0.5, m: 'beds', tone: 1 + (speck(x, y) > 0.4 ? 1 : 0) + (speck(x, y) > 0.85 ? 1 : 0) };
}
/** What each word of a ward's `great` stands for. */
const GREAT = {
  cathedral, church,
  barrakka: (u, v, k, x, y) => barrakka(u, v, x, y),
  palace: (u, v, k, x, y) => palazzo(u, v, x, y, [-7, 7], 8.6),
  inn: (u, v, k, x, y) => palazzo(u, v, x, y, [0], 8),
  square: (u, v) => square(u, v, false), market: (u, v) => square(u, v, true),
};

/** The knights' arms over a gate, a white cross on a red shield: `[dx, dy, ramp, tone]` from the point of it. It hangs upright whichever way the wall slants, or its cross would be lost in the slope. */
const ARMS = ['rrwrr', 'rrwrr', 'wwwww', 'rrwrr', 'rrwrr', ' rwr '].flatMap((row, j) => [...row].flatMap((c, i) => (c === ' ' ? [] : [[i - 2, j - 5, c === 'w' ? 'white' : 'red', c === 'w' ? 5 : 2]])));
/** A cross of wrought iron, on the point of a church's front or its lantern: `[dx, dy, ramp, tone]` from its foot; and where they stand on each, `u`, `v` and how high. */
const CROSS = [[0, 0], [0, -1], [0, -2], [0, -3], [0, -4], [-1, -3], [1, -3]].map(([x, y]) => [x, y, 'iron', 1]);
const CROSSES = { cathedral: () => [[11.5, 0, 10.6], [9.2, 6, 18], [9.2, -6, 18]], church: () => [[10.4, 0, 9.2], [-4, 0, 16.4]] };

/** What stands in the Lazaretto, where ships' people out of the Levant lie their forty days: long sheds side by side under pitched roofs, with a yard between each two. */
function lazaretto(u, v, d) {
  const n = Math.floor((v + 200) / 13), q = v + 200 - n * 13;
  if (d > 3.5 && q < 7 && Math.abs(u) < 26) return { h: 4 + (3.5 - Math.abs(q - 3.5)) * 0.45, m: 'shed', tone: 4, look: 'doors', slope: true };
  return { h: 0, m: 'court', r: 'beach', tone: joint(u + 90, v + 90, 3.4, 2.2) ? 2 : 3 };
}
/** The top of a rampart `d` in from its face: a thick parapet with a broad opening cut in it here and there for a gun, and the walk behind. No battlements. */
export const rampart = (h, d, along) => {
  if (d < 1.5) { const n = ((along % 8.5) + 8.5) % 8.5; return { h: n < 1.3 ? h - 0.4 : h + 0.9 - d * 0.25, m: 'wall', tone: n < 1.3 ? 3 : 5 }; }
  return { h: h - 0.7, m: 'wall', tone: joint(along, d, 2.9, 1.5) ? 3 : 4 };
};

/** The towns of a `plan` (`town` of a port's recipe), laid out in the frame of its land: all that `barbary.js`'s own gives of its town. */
export function townOf(plan) {
  const { gates: GATES, streets } = plan;
  const WARDS = plan.wards.map((w) => {
    const [mx, my] = w.axis, great = Object.entries(w.great ?? {}).map(([at, what], k) => ({ at, what, k }));
    const bastions = w.plain ? [] : w.walls.map(([x, y], k) => { const [ax, ay] = w.walls.at(k - 1), [bx, by] = w.walls[(k + 1) % w.walls.length], p = Math.hypot(ax - x, ay - y), q = Math.hypot(bx - x, by - y); let c = -(ax - x) / p - (bx - x) / q, s = -(ay - y) / p - (by - y) / q; const l = Math.hypot(c, s) * (inRing(w.walls, x + c * 0.1, y + s * 0.1).d > 0 ? -1 : 1); c /= l; s /= l; return { x, y, c, s }; }).filter((B) => !GATES.some((G) => Math.hypot(B.x - G.x, B.y - G.y) < BASTION.clear)); // (none on a corner by a gate, or the two would stand in one another)
    return { ...w, mx, my, near: boxOf(w.walls, STRAYS), bastions, great: new Map(great.map((g) => [g.at, g])) };
  });
  /** The middle of a block of a ward, in the world, or a point `u`, `v` from it. */
  const middle = (w, at, u = 0, v = 0) => { const [i, j] = at.split(',').map(Number), mid = (n, long) => (n < 0 ? -1 : 1) * (STREET + (n < 0 ? -1 - n : n) * long + (long - BLOCK.lane) / 2), a = mid(i, BLOCK.long) + u, b = mid(j, BLOCK.deep) + v; return { x: w.mx + a * w.c - b * w.s, y: w.my + a * w.s + b * w.c }; };
  const QUAYS = plan.quays.map((ring) => ({ ring, box: boxOf(ring) }));
  /** How far within the nearest bastion a point lies, and where: `p` out from the corner of the wall toward its point, `q` to one side. */
  const bastionAt = (w, x, y) => { let e = -Infinity, at = null; for (const B of w.bastions) { const p = (x - B.x) * B.c + (y - B.y) * B.s, q = (y - B.y) * B.c - (x - B.x) * B.s, d = Math.min((BASTION.out - Math.abs(q) * BASTION.rake - p) / 1.22, BASTION.half - Math.abs(q), p + BASTION.back); if (d > e) { e = d; at = [p, q]; } } return { e, at }; };

  const onQuay = (x, y) => {
    let q = OUT;
    for (const { ring, box: near } of QUAYS) if (inBox(near, x, y)) { const o = inRing(ring, x, y); if (o.d > q.d) q = o; }
    const { d, along } = q;
    if (d <= 0) return none;
    if (d < 1.2) return { h: 1.9, m: 'quay', tone: 5 };
    if (d > 1.5 && d < 2.4 && ((along % 13) + 13) % 13 < 0.9) return { h: 3, m: 'timber', tone: 2 };
    // Casks, bales and sacks, landed in heaps here and there, out of the way of the gates and the steps.
    const i = Math.floor(along / 2.6), j = Math.floor((d - 3) / 2.6), w = hash(i, j, 63), du = along - (i + 0.5) * 2.6, dv = d - 3 - (j + 0.5) * 2.6, s = Math.max(Math.abs(du), Math.abs(dv)), o = Math.hypot(du, dv);
    if (d > 3 && j < 2 && hash(Math.floor(along / 10.4), 5, 64) < 0.3 && ![...GATES, ...plan.stairs].some((G) => Math.hypot(x - G.x, y - G.y) < 13)) {
      if (w < 0.3 && o < 1.1) return { h: 3.4, m: 'timber', tone: o < 0.7 ? 4 : 2 };
      if (w > 0.3 && w < 0.6 && s < 1.2) return { h: 2.9, m: 'bales', tone: Math.abs(du) < 0.2 ? 2 : 4 };
      if (w > 0.6 && w < 0.8 && o < 1.25) return { h: 1.9 + ball(o, 1.25, 0.8), m: 'sacks', tone: 3 };
    }
    return { h: 1.7, m: 'quay', tone: joint(x + 900, y + 900, 3.4, 2.2) ? 3 : 4 };
  };

  /** What stands at a gate, `u` along the wall from the middle of it and `v` out from the wall: a heavy front, higher than the wall, the arch through it, and over the arch a pitched roof of stone that ends in a pediment. */
  const atGate = (u, v) => {
    if (Math.abs(u) < 3 && v < 1.4 && v > -3.6) return { h: 12.4 - Math.abs(u) * 1.4, m: 'wall', tone: v > 0.7 || v < -2.9 ? 5 : 4, slope: true, look: 'portal', u };
    if (Math.abs(u) < 5.4 && v < 1.4 && v > -3.6) return { h: v > 0.5 || v < -2.8 || Math.abs(u) > 4.6 ? 8.6 : 8, m: 'wall', tone: v > 0.5 || v < -2.8 || Math.abs(u) > 4.6 ? 5 : 4, look: 'portal', u };
    return Math.abs(u) < 6 && v > -6 && v < 3 ? { h: 0, m: 'lane', tone: 4 } : null; // (trodden ground before it and behind)
  };

  /** Whether there's room within the walls for a house whose middle is at `p`, `q` of a block, half of it `half` across the narrow way: a sliver of one isn't built. Kept, as every point of it asks. */
  const ROOM = new Map();
  const roomFor = (w, k, bu, bv, p, q, half) => {
    const key = `${w.name}${k}`;
    let ok = ROOM.get(key);
    if (ok == null) { const { x, y } = middle(w, `${bu},${bv}`, p - PU / 2 - (w.old ? (hash(bv, 3, 21) - 0.5) * 22 : 0), q - PV / 2); ROOM.set(key, ok = inRing(w.walls, x, y).d > half * 0.6 + 4); }
    return ok;
  };

  /** What stands within the walls of ward `w`, `d` in from their inner foot. */
  const inWard = (w, x, y, d) => {
    const U0 = (x - w.mx) * w.c + (y - w.my) * w.s, V0 = -(x - w.mx) * w.s + (y - w.my) * w.c;
    if (w.lazaretto) return lazaretto(U0, V0, d);
    const off = offLine(streets, x, y);
    if (off < STREET) return { h: 0, m: 'lane', tone: 3.6 };
    // The town's laid out from where its two main streets cross, in blocks each way. In an old one the cross lanes don't meet over the street.
    const across = Math.abs(V0) - STREET, j = Math.floor(across / BLOCK.deep), bv = V0 < 0 ? -1 - j : j, q0 = across - j * BLOCK.deep;
    const u1 = U0 + (w.old ? (hash(bv, 3, 21) - 0.5) * 22 : 0), along = Math.abs(u1) - STREET, i = Math.floor(along / BLOCK.long), bu = u1 < 0 ? -1 - i : i, p0 = along - i * BLOCK.long;
    if (across < 0 || along < 0 || p0 > PU || q0 > PV) return { h: 0, m: 'lane', tone: 3 };
    const p = u1 < 0 ? PU - p0 : p0, q = V0 < 0 ? PV - q0 : q0, g = w.great.get(`${bu},${bv}`);
    const stands = g && GREAT[g.what](p - PU / 2, q - PV / 2, g.k, x, y);
    if (stands) return stands;
    if (d < 2.4) return { h: 0, m: 'lane', tone: 3 };
    // The houses, back to back, three or so to a side of the block and all much of a height; a garden in the place of one here and there.
    const s1 = 9 + hash(bu, bv, 12) * 3, s2 = s1 + 8.6 + hash(bu, bv, 13) * 2.4, lot = p < s1 ? 0 : p < s2 ? 1 : 2, l0 = [0, s1, s2][lot], l1 = [s1, s2, PU][lot];
    const cut = PV / 2 + (hash(bu * 3 + lot, bv, 14) - 0.5) * 2.4, row = q < cut ? 0 : 1, w0 = row ? cut : 0, w1 = row ? PV : cut;
    const k = bu * 71 + bv * 13 + lot * 5 + row, H = (n) => hash(k, n, 77), e = Math.min(p - l0, l1 - p, q - w0, w1 - q, off - STREET, d - 2.4), a = p - (l0 + l1) / 2, b = q - (w0 + w1) / 2;
    if (!roomFor(w, k, bu, bv, (l0 + l1) / 2, (w0 + w1) / 2, Math.min(l1 - l0, w1 - w0) / 2)) return { h: 0, m: 'lane', tone: 3 };
    if (H(2) < 0.045) {
      if (e < 0.5) return { h: 2.4, m: 'garden', r: 'tufa', tone: 5 };
      return e < 1.5 || Math.min(Math.abs(a), Math.abs(b)) < 0.6 ? { h: 0, m: 'lane', r: 'tufa', tone: 3 } : { h: 0.5, m: 'beds', tone: 1 + (speck(x, y) > 0.4 ? 1 : 0) + (speck(x, y) > 0.85 ? 1 : 0) };
    }
    const tall = 5.8 + H(1) * 0.9 + (H(6) < 0.3 ? 1.1 : 0), ramp = STYLE.houses[Math.floor(H(7) * STYLE.houses.length)], [floor, pale] = STYLE.floors[Math.floor(H(8) * STYLE.floors.length)];
    const house = (h, tone) => ({ h, m: 'house', r: ramp, tone, k, look: 'galleries' });
    if (e < 0.45) return house(tall + 0.5, 5);
    // A well of light in the middle of some, a head to the stair, the lid of a cistern, a line of washing.
    if (H(3) < 0.34 && Math.abs(a) < 1.6 && Math.abs(b) < 1.5) return { h: 0, m: 'court', tone: 1 };
    if (H(5) < 0.45 && p - l0 > 0.4 && p - l0 < 3.2 && q - w0 > 0.4 && q - w0 < 2.6) return { h: tall + 1.6, m: 'house', r: ramp, tone: 5, k };
    if (H(9) < 0.1 && Math.abs(b) < 0.3 && a > 1.8 && a < 4) return { h: tall + 0.9, m: 'linen', r: 'white', tone: 5 };
    return { h: tall, m: 'house', r: floor, tone: pale - (joint(p + 90, q + 90, 4, 2.6) ? 0.6 : 0), k };
  };

  // The water, beach and country about them with nothing of them anywhere near, marked once, a square of `SQ_OPEN` units at a time, as `barbary.js` does: all but a little of the picture lies there.
  const about = boxOf([...plan.wards.flatMap((w) => w.walls), ...plan.quays.flat()], STRAYS + 2), across = Math.ceil((about.x1 - about.x0) / SQ_OPEN);
  const RINGS = [...plan.wards.map((w) => [w.walls, STRAYS]), ...plan.quays.map((q) => [q, 0.1]), ...plan.stairs.map(({ x, y }) => [[[x - 6, y - 6], [x + 6, y - 6], [x + 6, y + 6], [x - 6, y + 6]], 0])];
  const OPEN = Uint8Array.from({ length: across * Math.ceil((about.y1 - about.y0) / SQ_OPEN) }, (_, k) => {
    const x = about.x0 + ((k % across) + 0.5) * SQ_OPEN, y = about.y0 + (Math.floor(k / across) + 0.5) * SQ_OPEN;
    return RINGS.every(([ring, strays]) => inRing(ring, x, y).d < -(strays + SQ_OPEN * 0.71)) ? 1 : 0;
  });
  // And which of them lie wholly among a ward's houses, clear of its walls, gates and steps: its number and one, or 0. There nothing has to be asked but what the blocks hold.
  const WITHIN = Uint8Array.from(OPEN, (open, k) => {
    if (open) return 0;
    const x = about.x0 + ((k % across) + 0.5) * SQ_OPEN, y = about.y0 + (Math.floor(k / across) + 0.5) * SQ_OPEN;
    if ([...plan.stairs, ...GATES].some((s) => Math.max(Math.abs(x - s.x), Math.abs(y - s.y)) < 9 + SQ_OPEN)) return 0;
    return 1 + WARDS.findIndex((w) => inRing(w.walls, x, y).d > INNER + SQ_OPEN * 0.71 && bastionAt(w, x, y).e < -SQ_OPEN);
  });
  const squareOf = (x, y) => Math.floor((y - about.y0) / SQ_OPEN) * across + Math.floor((x - about.x0) / SQ_OPEN);
  /** Whether a point is known to have nothing of the towns near it. */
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
    for (const w of WARDS) {
      if (!inBox(w.near, x, y)) continue;
      const { d, along } = inRing(w.walls, x, y), { e, at } = bastionAt(w, x, y);
      if (e > 0) {
        // A bastion, a level floor behind its parapet, and at the point of it a stone sentry box with a pointed cap.
        const [p, q] = at, r = eight(p - BASTION.out + 1.9, q);
        return r < 1.1 ? { h: 9.2 + (1.1 - r) * 1.3, m: 'spire', tone: 5, slope: true } : p > -BASTION.back + 1.5 || e > 1.5 ? rampart(6.6, Math.min(e, p + BASTION.back > e ? e : 9), p > 0 ? Math.abs(q) * 1.22 + 2 : p + 60) : { h: 5.9, m: 'wall', tone: 4 };
      }
      const out = Math.max(e, d);
      if (out <= 0) { if (out > -1.4) return foot(out, 'wall', 2.8, 1.4); continue; }
      if (w.plain) return d < 0.9 ? { h: 3.2, m: 'wall', tone: 5 } : inWard(w, x, y, d - 0.9);
      return d < 3 ? rampart(5.8, d, along) : inWard(w, x, y, d - 3);
    }
    return onQuay(x, y);
  };

  const posts = GATES.flatMap((G) => [-1, 1].map((k) => ({ x: G.x + G.c * 3.4 - G.s * k * 4.2, y: G.y + G.s * 3.4 + G.c * k * 4.2 })));
  /** Cypresses in the gardens, and the lanterns by the gates, the same for every worker. */
  const planted = (X0, Y0, w, h, ISO) => {
    const spires = [0, 1, 2].map(cypress), all = [], put = (x, y, h, tall, r, px) => all.push({ i: Math.round((x - X0) * U), j: Math.round((y - Y0) * U), up: Math.round(h * ISO * U), h, tall, r, px });
    for (let b = 0; b * 4.6 < h; b++) for (let a = 0; a * 4.6 < w; a++) {
      const x = X0 + (a + 0.2 + hash(a, b, 71) * 0.6) * 4.6, y = Y0 + (b + 0.2 + hash(a, b, 72) * 0.6) * 4.6, n = hash(a, b, 73);
      if (n < 0.3 && standing(x, y).m === 'beds') put(x, y, 0.5, 7, 3, spires[Math.floor(n * 97) % 3]);
    }
    for (const { x, y } of posts) put(x, y, 0, 1.4, 1, LANTERN);
    for (const G of GATES) { const v = G.s > 0 ? 1.6 : -3.8; put(G.x + G.c * v, G.y + G.s * v, 7.6, 0, 0, ARMS); } // (on whichever side of it is seen)
    for (const w of WARDS) for (const { at, what, k } of w.great.values()) for (const [u, v, h] of CROSSES[what]?.(k) ?? []) { const p = middle(w, at, u, v); put(p.x, p.y, h, 0, 0, CROSS); }
    return all.sort((p, q) => p.j - q.j);
  };
  // By night a lantern burns either side of each gate, before each church and in each square, and at the head of the steps where the boats come.
  const lamps = [...posts.map((p) => ({ ...p, up: 4.4, reach: 9 })), ...WARDS.flatMap((w) => [...w.great.values()].flatMap(({ at, what }) => (what === 'cathedral' || what === 'church' ? [{ ...middle(w, at, 14), up: 3.4, reach: 10 }] : what === 'square' || what === 'market' ? [{ ...middle(w, at, 3), up: 3.4, reach: 14 }] : []))), ...plan.stairs.map((s) => ({ x: s.x - s.c * 6, y: s.y - s.s * 6, up: 3.4, reach: 12 }))];
  return { standing, open, planted, style: STYLE, lamps, keeps: () => false, box: about };
}
