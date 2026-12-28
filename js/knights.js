// What stands in the towns of the Knights of Malta (`town` in ports.js, its `wards`), house by house, on the plan traced from its plate: walls with a square bastion at each corner, straight streets of tall flat-roofed
// houses, churches with their two bell towers, a palace about its courts, and the quays. All of it is built of the one honey-coloured stone it stands on, as the forts are. As `barbary.js` is, which has what they share: `townArt.js`
// paints it, and to the rules it's only as high as `town.js` has it.
import { LANTERN, OUT, ball, box, cypress, foot, joint, none, offLine, speck, wallTop } from './barbary.js';
import { ART_UNIT as U, hash } from './pixels.js';
import { STAIRS, byStairs } from './town.js';
import { boxOf, inBox, inRing } from './util.js';

/** Its colours, a ramp for each thing: `houses` their walls and `floors` their roofs, one of each to a house. */
const STYLE = {
  houses: ['tufa', 'tufa', 'tufa', 'beach', 'wheat', 'lime'], floors: ['beach', 'beach', 'lime', 'tufa', 'lime'],
  of: { wall: 'tufa', quay: 'tufa', slab: 'lime', church: 'tufa', vault: 'beach', palace: 'beach', dome: 'stone', shed: 'tufa', court: 'lime' },
};
const SQ_OPEN = 4;            // units a side of the squares its empty surroundings are marked by...
const STRAYS = 10;            // ...and how far beyond its walls anything of it may stand
const STREET = 2.7;           // units each side of its middle that a main street is broad
const BASTION = 4.8;          // half the breadth of the bastion at each corner of its walls
const BLOCK = { long: 31, deep: 19.4, lane: 2.3 }; // a block of houses, lane and all, along the streets and across them
const CHURCH = { long: 24, broad: 13 };

/** What stands of a church, `u` along it from the middle toward its front and `v` across: two bell towers either side of the door, the nave under its vault with chapels along the sides, and the dome where the arms of it cross. */
function church(u, v, k) {
  const a = Math.abs(v), e = Math.min(CHURCH.long / 2 - Math.abs(u), CHURCH.broad / 2 - a);
  const t = 2.3 - Math.max(Math.abs(u - CHURCH.long / 2 + 2), Math.abs(a - CHURCH.broad / 2 + 1.6));
  if (t > 0) return t < 0.5 ? { h: 12.4, m: 'church', tone: 5, look: 'arches' } : { h: 12.4 + (t - 0.5) * 1.6, m: 'church', tone: 4 };
  if (e < -1.8) return null;
  if (e < 0) return { h: 0, m: 'lane', tone: 4 };
  const r = Math.hypot(u + 5, v);
  if (r < 4.6) return r < 0.8 ? { h: 13.6, m: 'church', tone: 5 } : r < 3.9 ? { h: 8.6 + ball(r, 3.9, 1.05), m: 'dome', tone: 4 } : { h: 9, m: 'church', tone: 5, look: 'arches' };
  if (a < 3.4 || (u > -8 && u < -2)) return a > 2.9 && u > -2 ? { h: 7.6, m: 'church', tone: 5, look: 'windows' } : { h: 7.2 + ball(a, 3.4, 0.35), m: 'vault', tone: 4 };
  return e < 0.5 ? { h: 5.2, m: 'church', tone: 5, k, look: 'windows' } : { h: 4.8, m: 'church', tone: 3 };
}

/** What stands of a palace about its middle: a long front, and two courts within it with an orange tree at each corner and a fountain. */
function palace(u, v, x, y) {
  const e = box(u, v, -13, -9, 26, 18);
  if (e < -2) return null;
  if (e < 0) return { h: 0, m: 'lane', tone: 4 };
  for (const at of [-6, 6]) {
    const c = box(u, v, at - 3.6, -5.2, 7.2, 10.4), a = Math.abs(u - at), b = Math.abs(v), r = Math.hypot(a, b);
    if (c > -0.5 && c < 0) return { h: 7.4, m: 'palace', tone: 5, look: 'arches' };
    if (c < 0) continue;
    if (r < 1.5) return r < 0.9 ? { h: 0.7, m: 'pool', tone: 3 } : { h: 1.1, m: 'slab', tone: 5 };
    const n = Math.hypot(a - 2.2, b - 3.6);
    return n < 1.1 ? { h: 2.4 + ball(n, 1.1), m: 'leaves', r: speck(x, y) > 0.86 ? 'gold' : 'maquis', tone: 3 } : { h: 0, m: 'court', tone: 3 };
  }
  return e < 0.5 ? { h: 7.4, m: 'palace', tone: 5, look: 'windows' } : { h: 7, m: 'palace', tone: joint(u + 90, v + 90, 3.4, 2.2) ? 3 : 4 };
}

/** What stands in the Lazaretto, where ships' people out of the Levant lie their forty days: long vaulted sheds side by side, with a yard between each two. */
function lazaretto(u, v, d) {
  const n = Math.floor((v + 200) / 13), q = v + 200 - n * 13;
  if (d > 3.5 && q < 7 && Math.abs(u) < 26) return { h: 3.6 + ball(q - 3.5, 3.5, 0.7), m: 'shed', tone: 5, look: 'doors' };
  return { h: 0, m: 'court', r: 'beach', tone: joint(u + 90, v + 90, 3.4, 2.2) ? 2 : 3 };
}

/** The towns of a `plan` (`town` of a port's recipe), laid out in the frame of its land: all that `barbary.js`'s own gives of its town. */
export function townOf(plan) {
  const { gates: GATES, market: [SX, SY, SQ], streets } = plan;
  const WARDS = plan.wards.map((w) => {
    const mx = w.walls.reduce((s, p) => s + p[0], 0) / w.walls.length, my = w.walls.reduce((s, p) => s + p[1], 0) / w.walls.length;
    return { ...w, mx, my, near: boxOf(w.walls, STRAYS), bastions: w.plain ? [] : w.walls.map(([x, y], k) => { const [ax, ay] = w.walls.at(k - 1), [bx, by] = w.walls[(k + 1) % w.walls.length], p = Math.hypot(ax - x, ay - y), q = Math.hypot(bx - x, by - y), a = Math.atan2(-(ay - y) / p - (by - y) / q, -(ax - x) / p - (bx - x) / q) + Math.PI / 4; return { x, y, c: Math.cos(a), s: Math.sin(a) }; }) };
  });
  const QUAYS = plan.quays.map((ring) => ({ ring, box: boxOf(ring) }));
  const bastionAt = (w, x, y) => { let e = -Infinity, at = null; for (const B of w.bastions) { const u = (x - B.x) * B.c + (y - B.y) * B.s, v = -(x - B.x) * B.s + (y - B.y) * B.c, d = BASTION - Math.max(Math.abs(u), Math.abs(v)); if (d > e) { e = d; at = [u, v]; } } return { e, at }; };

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

  /** What stands at a gate, `u` along the wall from the middle of it and `v` out from the wall: a heavy front with a cornice, higher than the wall, and the arch through it. */
  const atGate = (u, v) => {
    if (Math.abs(u) < 5.4 && v < 1.4 && v > -3.6) return { h: v > 0.5 || v < -2.8 || Math.abs(u) > 4.6 ? 8.6 : 8, m: 'wall', tone: v > 0.5 || v < -2.8 || Math.abs(u) > 4.6 ? 5 : 4, look: 'gate', u };
    return Math.abs(u) < 6 && v > -6 && v < 3 ? { h: 0, m: 'lane', tone: 4 } : null; // (trodden ground before it and behind)
  };

  /** What stands within the walls of ward `w`, `d` in from their inner foot. */
  const inWard = (w, x, y, d) => {
    const U0 = (x - w.mx) * w.c + (y - w.my) * w.s, V0 = -(x - w.mx) * w.s + (y - w.my) * w.c;
    if (w.lazaretto) return lazaretto(U0, V0, d);
    // The streets, and the square before the palace, stalls along two sides of it and a fountain in the middle.
    const off = offLine(streets, x, y), sx = x - SX, sy = y - SY, r = Math.hypot(sx, sy), su = sx * w.c + sy * w.s, sv = -sx * w.s + sy * w.c, edge = SQ - Math.max(Math.abs(su), Math.abs(sv)), way = Math.min(off - STREET, -edge);
    if (way < 0) {
      if (r < 1.9) return r < 0.5 ? { h: 2.6, m: 'slab', tone: 5 } : r < 1.4 ? { h: 0.7, m: 'pool', tone: 3 } : { h: 1.1, m: 'slab', tone: 5 };
      const n = Math.floor((su + 90) / 5.4), t = su + 90 - n * 5.4;
      if (edge > 1.4 && edge < 4 && Math.abs(sv) > Math.abs(su) && t > 0.8 && t < 4.4 && off > STREET + 0.6 && hash(n, sv > 0 ? 1 : 2, 58) < 0.7) return { h: 2.7, m: 'awning', tone: Math.floor(t * 1.35) % 2, k: (n + (sv > 0 ? 2 : 0)) % 5 };
      return { h: 0, m: 'lane', r: 'beach', tone: 4 };
    }
    for (const [k, c] of w.churches.entries()) {
      const dx = x - c.x, dy = y - c.y, stands = church((dx * c.c + dy * c.s) / c.size, (-dx * c.s + dy * c.c) / c.size, k);
      if (stands) return stands;
    }
    if (w.palace) {
      const dx = x - w.palace[0], dy = y - w.palace[1], stands = palace(dx * w.c + dy * w.s, -dx * w.s + dy * w.c, x, y);
      if (stands) return stands;
    }
    if (d < 2.4) return { h: 0, m: 'lane', tone: 3 };
    // The houses, in blocks as straight as a chessboard, back to back; a garden in the place of one here and there.
    const u = U0 + 900, v = V0 + 900, bu = Math.floor(u / BLOCK.long), bv = Math.floor(v / BLOCK.deep), p = u - bu * BLOCK.long - BLOCK.lane, q = v - bv * BLOCK.deep - BLOCK.lane, PU = BLOCK.long - BLOCK.lane, PV = BLOCK.deep - BLOCK.lane;
    if (p < 0 || q < 0) return { h: 0, m: 'lane', tone: 3 };
    if (hash(bu, bv, 55) < 0.06) {
      const e = Math.min(p, PU - p, q, PV - q, way, d - 2.4), a = Math.abs(p - PU / 2), b = Math.abs(q - PV / 2);
      if (e < 0.5) return { h: 1.9, m: 'garden', r: 'tufa', tone: 5 };
      if (Math.hypot(a, b) < 1.8) return Math.hypot(a, b) < 1.1 ? { h: 0.6, m: 'pool', tone: 2 } : { h: 1, m: 'slab', tone: 5 };
      return e < 1.8 || Math.min(a, b) < 0.8 ? { h: 0, m: 'lane', tone: 4 } : { h: 0.5, m: 'beds', tone: 1 + (speck(x, y) > 0.4 ? 1 : 0) + (speck(x, y) > 0.85 ? 1 : 0) };
    }
    const s1 = 8 + hash(bu, bv, 12) * 3, s2 = s1 + 8 + hash(bu, bv, 13) * 2.4, lot = p < s1 ? 0 : p < s2 ? 1 : 2, l0 = [0, s1, s2][lot], l1 = [s1, s2, PU][lot];
    const cut = PV / 2 + (hash(bu * 3 + lot, bv, 14) - 0.5) * 2.4, row = q < cut ? 0 : 1, w0 = row ? cut : 0, w1 = row ? PV : cut;
    const k = bu * 71 + bv * 13 + lot * 5 + row, H = (n) => hash(k, n, 77), e = Math.min(p - l0, l1 - p, q - w0, w1 - q, way, d - 2.4), a = p - (l0 + l1) / 2, b = q - (w0 + w1) / 2;
    const tall = 4 + H(1) * 1.4 + (H(6) < 0.3 ? 1.4 : 0), ramp = STYLE.houses[Math.floor(H(7) * STYLE.houses.length)], roof = STYLE.floors[Math.floor(H(8) * STYLE.floors.length)];
    const house = (h, tone) => ({ h, m: 'house', r: ramp, tone, k, look: 'galleries' });
    if (e < 0.45) return house(tall + 0.5, 5);
    // A court let down into the middle of some; on the flat roofs the head of the stair, a cistern, washing on the line.
    if (H(3) < 0.4 && Math.abs(a) < 2.1 && Math.abs(b) < 1.8) return H(4) < 0.35 && Math.hypot(a, b) < 1.3 ? { h: 2.2 + ball(Math.hypot(a, b), 1.3), m: 'leaves', r: 'maquis', tone: 3 } : { h: 0, m: 'court', tone: 1 };
    if (H(5) < 0.4 && p - l0 > 0.4 && p - l0 < 3.4 && q - w0 > 0.4 && q - w0 < 3) return { h: tall + 1.7, m: 'house', r: ramp, tone: 5, k };
    if (H(9) < 0.14 && a > 0.4 && a < 2.8 && Math.abs(b - 1.6) < 0.7) return { h: tall + 0.1, m: 'rug', r: ['red', 'blue', 'white', 'white'][Math.floor(H(10) * 4)], tone: a < 0.7 || a > 2.5 ? 2 : 3 };
    return { h: tall, m: 'house', r: roof, tone: 4, k };
  };

  // The water, beach and country about them with nothing of them anywhere near, marked once, a square of `SQ_OPEN` units at a time, as `barbary.js` does: all but a little of the picture lies there.
  const about = boxOf([...plan.wards.flatMap((w) => w.walls), ...plan.quays.flat()], STRAYS + 2), across = Math.ceil((about.x1 - about.x0) / SQ_OPEN);
  const RINGS = [...plan.wards.map((w) => [w.walls, STRAYS]), ...plan.quays.map((q) => [q, 0.1]), ...plan.stairs.map(({ x, y }) => [[[x - 6, y - 6], [x + 6, y - 6], [x + 6, y + 6], [x - 6, y + 6]], 0])];
  const OPEN = Uint8Array.from({ length: across * Math.ceil((about.y1 - about.y0) / SQ_OPEN) }, (_, k) => {
    const x = about.x0 + ((k % across) + 0.5) * SQ_OPEN, y = about.y0 + (Math.floor(k / across) + 0.5) * SQ_OPEN;
    return RINGS.every(([ring, strays]) => inRing(ring, x, y).d < -(strays + SQ_OPEN * 0.71)) ? 1 : 0;
  });

  /** What stands at a point of the world: `{ h, m, tone, r, k, look }`, as `barbary.js` has it. */
  const standing = (x, y) => {
    if (inBox(about, x, y) && OPEN[Math.floor((y - about.y0) / SQ_OPEN) * across + Math.floor((x - about.x0) / SQ_OPEN)]) return none;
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
        // A bastion, a level floor behind its parapet, and at the point of it a stone sentry box.
        const r = Math.hypot(at[0] - BASTION + 1, at[1] - BASTION + 1);
        return r < 1.3 ? { h: 9.4 + ball(r, 1.3), m: 'shed', tone: 5 } : e < 1 ? wallTop(7.6, e, at[0] + at[1], 'wall') : { h: 6.8, m: 'wall', tone: joint(at[0] + 90, at[1] + 90, 2.6, 1.6) ? 3 : 4 };
      }
      const out = Math.max(e, d);
      if (out <= 0) { if (out > -1.4) return foot(out, 'wall', 2.8, 1.4); continue; }
      if (w.plain) return d < 0.9 ? { h: 3.2, m: 'wall', tone: 5 } : inWard(w, x, y, d - 0.9);
      return d < 3 ? wallTop(5.8, d, along, 'wall') : inWard(w, x, y, d - 3);
    }
    return onQuay(x, y);
  };

  const posts = GATES.flatMap((G) => [-1, 1].map((k) => ({ x: G.x + G.c * 3.4 - G.s * k * 4.2, y: G.y + G.s * 3.4 + G.c * k * 4.2 })));
  /** Cypresses in the gardens, and the lanterns by the gates, the same for every worker. */
  const planted = (X0, Y0, w, h, ISO) => {
    const spires = [0, 1, 2].map(cypress), all = [], put = (x, y, h, tall, r, px) => all.push({ i: Math.round((x - X0) * U), j: Math.round((y - Y0) * U), up: Math.round(h * ISO * U), h, tall, r, px });
    for (let b = 0; b * 4.6 < h; b++) for (let a = 0; a * 4.6 < w; a++) {
      const x = X0 + (a + 0.2 + hash(a, b, 71) * 0.6) * 4.6, y = Y0 + (b + 0.2 + hash(a, b, 72) * 0.6) * 4.6, n = hash(a, b, 73);
      if (n < 0.4 && standing(x, y).m === 'beds') put(x, y, 0.5, 7, 3, spires[Math.floor(n * 97) % 3]);
    }
    for (const { x, y } of posts) put(x, y, 0, 1.4, 1, LANTERN);
    return all.sort((p, q) => p.j - q.j);
  };
  // By night a lantern burns either side of each gate, before each church, in the square, and at the head of the steps where the boats come.
  const lamps = [...posts.map((p) => ({ ...p, up: 4.4, reach: 9 })), ...WARDS.flatMap((w) => w.churches.map((c) => ({ x: c.x + (c.c * CHURCH.long * c.size) / 2 + c.c * 2, y: c.y + (c.s * CHURCH.long * c.size) / 2 + c.s * 2, up: 3.4, reach: 10 }))), { x: SX, y: SY, up: 3.4, reach: 14 }, ...plan.stairs.map((s) => ({ x: s.x - s.c * 6, y: s.y - s.s * 6, up: 3.4, reach: 12 }))];
  return { standing, planted, style: STYLE, lamps, keeps: () => false, box: about };
}
