// What stands in Constantinople and on the shores about it (`town` and `country` of the Porte in ports.js), house by house: Stamboul on its point, behind the old sea walls of stone and red brick with a square tower every few paces;
// the Seraglio, the Sultan's palace, court behind court in its park at the end of it; Galata across the Golden Horn, stone-built, under its great round tower; the cannon foundry of Tophana; and Scutari over the
// Bosphorus with its cypresses. Nothing in it is another town's: wooden houses painted red and yellow, or left to the weather, their upper floors hung out over the lanes and their eaves over those, each
// in a scrap of garden; hans and baths under rows of little domes; and over them all the mosques, a great grey dome of lead on half domes on small ones, with minarets as thin as pencils. Every mosque looks the same
// way, to Mecca. `townArt.js` paints it, and to the rules it's only as high as `town.js` has it. (`barbary.js` and `provence.js` lend it only sums and small things.)
import { LANTERN, ball, cypress, joint, none, offLine, speck, wallTop } from './barbary.js';
import { ART_UNIT as U, hash } from './pixels.js';
import { nearLine, olive, plane, tiled } from './provence.js';
import { GOODS } from './quayArt.js';
import { STAIRS, byStairs } from './town.js';
import { boxOf, inBox, inRing } from './util.js';

/** Its colours, a ramp for each thing; `wooden` the paint on its houses and `stone` the render of Galata's, with the tone each is at its palest. */
const STYLE = {
  wooden: [['oxblood', 3], ['oxblood', 4], ['ochre', 4], ['ochre', 3], ['schist', 3], ['schist', 4], ['pond', 4], ['beach', 5], ['oxblood', 3], ['white', 4]],
  stone: [['beach', 5], ['schist', 5], ['rosy', 4], ['ochre', 5], ['schist', 4], ['tufa', 5]],
  of: { wall: 'schist', quay: 'schist', slab: 'lime', mosque: 'lime', holy: 'rosy', dome: 'lead', lead: 'lead', roof: 'madder', house: 'schist', lane: 'silt', yard: 'silt', garden: 'meadow', park: 'meadow', grave: 'meadow', marble: 'lime', timber: 'wood', stones: 'white', fount: 'shoal' },
};
const ROADS = 12;             // units a side of the parts of it its streets are looked for in
const SQ = 4;                 // units a side of the squares its surroundings are marked by
const HEAD = 1.7;             // how high the quays lie
const BERTH = 15;             // units from one bollard to the next
const LANE = { h: 0, m: 'lane', tone: 3 }, STREET = { h: 0, m: 'lane', tone: 4 }, COURT = { h: 0.05, m: 'yard', tone: 4 }; // (a path in the Seraglio, where nobody walks but its guards)
const BROAD = 2.7;            // units each side of its middle a street is broad
const BLOCK = { long: 27, deep: 20, lane: 2.1, lots: 3 }; // a block of houses, lane and all, along the lanes and across them, and the houses in a row of it (there are two, back to back)
const DEEP = 2;               // units within a ring of walls, a park or a quay that nothing of its edge is found
const LEAST = 0.8;            // units within the ward that every corner of a house must be
const WALL = { thick: 3, high: 5.6, tower: 7.8, every: 25, broad: 5.4, out: 2.6 }; // the sea walls: how thick and high, and their towers: how high, how far from one to the next, how broad and how far they stand out

const GREAT = { r: 3.9, high: 9.6 }; // a tower of the Seraglio's wall where a battery's built into it: half its breadth, eight-sided, and how high

const mod = (a, n) => ((a % n) + n) % n;
/** Half the way from the middle of the nearest of a row of things, `each` units apart, to `a`. */
const inRow = (a, each) => mod(a + each / 2, each) - each / 2;
const eight = (u, v) => Math.max(Math.abs(u), Math.abs(v), (Math.abs(u) + Math.abs(v)) * 0.72);

/** A dome covered in lead, `d` from the middle of it and `r` broad, springing at `h`: with the seams between the sheets, `turn` round it. */
const dome = (d, r, h, turn = 0, squat = 0.86) => ({ h: h + ball(d, r, squat), m: 'dome', tone: 3.7 - (r > 3 && d > r * 0.22 && mod(turn * (r > 5 ? 2.55 : 1.6), 1) < 0.14 ? 0.7 : 0) });
/** A flat roof of lead sheets. */
const leads = (h, u, v, more) => ({ h, m: 'lead', tone: joint(u + 90, v + 90, 2.4, 1.6) ? 2.4 : 3.2, ...more });
/** A roof hipped all round under tiles, `e` within its eaves and `s` along the nearest of them, no higher than `most` within. */
const hipped = (e, s, h, face, look, more, most = 9, r = undefined) => ({ h: h + Math.min(e, most) * 0.46, m: 'roof', ...(r && { r }), face: face[0], pale: face[1], look, tone: 3.1 - (r === 'lead' ? (mod(s, 1.3) < 0.2 ? 0.6 : 0) : tiled(s)) - (e < 0.25 ? 0.9 : 0), slope: true, ...more });
/** A cone, `d` from its middle: a tower's cap. */
const cone = (d, r, h, steep, ramp = 'lead') => ({ h: h + (r - d) * steep, m: 'lead', r: ramp, tone: 3.4, slope: true });

// ---------------------------------------------------------------- the mosques: `u` across, `v` toward Mecca from the middle of all of it
/**
 * A great mosque: its hall `half` broad each way under a dome `r` broad, on `semis` half domes (two fore and aft, or four), a small dome at each corner; a court before it as `deep` as it's told, arcaded all round under little domes, with a
 * fountain in the middle; and about it an outer court, walled, with planes in it, and the founder's tomb behind.
 */
function mosque(u, v, { half, r, semis = 2, deep = 0, hu, hv, tomb = true, holy = false }) {
  const mid = (deep ? hv - 11 - half : hv - 9 - half), q = v - mid, a = Math.abs(u), b = Math.abs(q), e = half - Math.max(a, b), stone = holy ? 'holy' : 'mosque';
  if (e > 0) {
    const d = Math.hypot(u, q), base = r + 1.1;
    if (d < r) return dome(d, r, 12.4, Math.atan2(q, u) * r);
    if (d < r + 0.8) return { h: 12.2, m: stone, tone: 5, look: 'drum' };
    const k = Math.hypot(a - base, b - base);
    if (k < 1.25) return dome(k, 1.25, 11.6, 0, 1.2); // the turrets that weigh the four piers down
    if (Math.max(a, b) < base) return { h: 10.8, m: stone, tone: 4 };
    const rs = r * 0.82, s = Math.hypot(u, b - base + 0.4), t = Math.hypot(a - base + 0.4, q);
    if (semis && s < rs) return dome(s, rs, 9, Math.atan2(b, u) * rs, 0.8);
    if (semis === 4 && t < rs) return dome(t, rs, 9, Math.atan2(q, a) * rs, 0.8);
    const c = Math.hypot(a - half + 2.7, b - half + 2.7);
    if (c < 1.9) return dome(c, 1.9, 8.2);
    return e < 0.55 ? { h: 8.6, m: stone, tone: 5, look: 'kulliye', u: a > b ? q : u } : leads(8, u, q);
  }
  if (deep && a < half && q < 0 && b < half + deep) {
    const w = b - half, edge = Math.min(half - a, deep - w, w);
    if (edge < 0.45) return { h: 5.8, m: stone, tone: 5, look: 'kulliye', u: half - a < Math.min(deep - w, w) ? q : u };
    if (a < 1.7 && deep - w < 2.4) return { h: 8.4, m: stone, tone: 5, look: 'kapu', u }; // the great door
    if (edge < 3.5) {
      // Domes in rows over the arcade, as many as there's room for each way.
      const n = Math.round((2 * half - 0.9) / 3.4), m = Math.round((deep - 0.9) / 3.4), i = mod((u + half - 0.45) / ((2 * half - 0.9) / n), 1) - 0.5, j = mod((w - 0.45) / ((deep - 0.9) / m), 1) - 0.5, o = Math.hypot(i * 3.4, j * 3.4);
      return o < 1.45 ? dome(o, 1.45, 5.3) : leads(5.3, u, q);
    }
    const f = eight(u, w - deep / 2);
    if (f < 1.9) return f < 1.7 ? dome(f, 1.7, 3.4, 0, 0.7) : { h: 3.4, m: stone, tone: 5, look: 'revak' };
    return { h: 0.8, m: 'slab', tone: joint(u + 90, q + 90, 2.4, 1.6) ? 3 : 4 };
  }
  // A porch of five domes before one that has no court.
  if (!deep && a < half - 0.6 && q < 0 && b < half + 3.6) { const o = Math.hypot(inRow(u, (2 * half - 1.2) / 5) * 1.1, b - half - 1.8); return o < 1.5 ? dome(o, 1.5, 5.2) : b > half + 3.1 ? { h: 5.2, m: stone, tone: 5, look: 'revak' } : leads(5, u, q); }
  // The outer court: its wall, the way in to it, grass and paths, and the founder in his tomb.
  const out = Math.min(hu - Math.abs(u), hv - Math.abs(v)), way = a < 2 || Math.abs(q) < 1.6;
  if (out < 0.7) return way ? LANE : { h: 2.6, m: 'mosque', tone: 5, look: 'grille', u: hu - Math.abs(u) < hv - Math.abs(v) ? v : u };
  if (tomb) { const t = eight(u - half * 0.42, q - half - 5.4); if (t < 2.7) return t < 2.4 ? dome(Math.hypot(u - half * 0.42, q - half - 5.4), 2.5, 5) : { h: 5, m: 'mosque', tone: 5, look: 'drum' }; }
  if (q > half + 1.4 && a < half && out > 1.6) return speck(u * 1.3 + 60, q * 1.3 + 60) > 0.955 ? { h: 1.2, m: 'stones', tone: 5 } : { h: 0.1, m: 'park', tone: speck(u, q) > 0.9 ? 3 : 2.4 }; // gravestones, among the roses
  return e > -2.4 || way || (deep && a < half + 2.4) ? { h: 0, m: 'lane', r: 'lime', tone: joint(u + 90, v + 90, 2.6, 1.7) ? 2 : 3 } : { h: 0.1, m: 'park', tone: speck(u, v) > 0.92 ? 2 : 1.4 };
}

/** A mosque of the quarter: one dome on a square of stone and brick, a porch before it, and a yard. */
function mescit(u, v, { hu, hv }) {
  const e = 4.6 - Math.max(Math.abs(u), Math.abs(v - 0.6)), d = Math.hypot(u, v - 0.6);
  if (e > 0) return d < 3.9 ? dome(d, 3.9, 6.8, Math.atan2(v, u) * 3.9) : e < 0.45 ? { h: 6.6, m: 'mosque', tone: 5, look: 'banded', u } : leads(6.3, u, v);
  if (v < -3.9 && v > -6.6 && Math.abs(u) < 4.4) { const o = Math.hypot(inRow(u, 2.9), v + 5.3); return o < 1.2 ? dome(o, 1.2, 4) : { h: 3.9, m: 'lead', tone: 3 }; }
  const out = Math.min(hu - Math.abs(u), hv - Math.abs(v));
  return out < 0.5 && Math.abs(u) > 1.4 ? { h: 1.8, m: 'mosque', tone: 5 } : { h: 0, m: 'lane', r: 'silt', tone: 4 };
}

/** Saint Sophia: the old church, plastered and washed rose, its great flat dome on a drum between four buttresses as big as houses, half domes east and west, and every age's additions huddled about its foot. */
function sophia(u, v, { hu, hv }) {
  const a = Math.abs(u), q = v + 1, b = Math.abs(q), d = Math.hypot(u, q), e = Math.min(14.4 - a, 14 - b);
  if (e > 0) {
    if (d < 7) return dome(d, 7, 14.2, Math.atan2(q, u) * 7, 0.62);
    if (d < 8.2) return { h: 14, m: 'holy', tone: mod(Math.atan2(q, u) * 6.4, 1) < 0.45 ? 5 : 3.6, look: 'drum' };
    if (a > 7 && a < 12.6 && b > 5 && b < 8.6) return { h: 14.4 - (a - 7) * 0.28, m: 'holy', tone: 4.6, look: 'plain', slope: true }; // the buttresses
    if (Math.max(a, b) < 8.6) return { h: 12.4, m: 'holy', tone: 4 };
    const s = Math.hypot(u, b - 7.6);
    if (s < 6.2) return dome(s, 6.2, 9.6, Math.atan2(b, u) * 6.2, 0.78);
    const t = Math.hypot(a - 5.4, b - 11.4);
    if (t < 2.4) return dome(t, 2.4, 8.6);
    return e < 0.6 ? { h: 8.8, m: 'holy', tone: 5, look: 'kulliye', u: 14.4 - a < 14 - b ? q : u } : leads(8.2, u, q);
  }
  // The porches along its west front, and the sultans' tombs by the south side.
  if (a < 13 && q < -14 && q > -19) return Math.abs(q + 16.6) < 2 ? { h: 6.2 + ball(q + 16.6, 2, 0.6), m: 'lead', tone: 3.4, slope: true, face: 'rosy', pale: 5, look: 'revak' } : { h: 6, m: 'holy', tone: 5, look: 'revak' };
  for (const [x, y, r] of [[18.6, 5, 2.9], [18.8, 11.6, 2.5], [18.4, -2, 2.6]]) { const t = eight(u - x, q - y); if (t < r + 0.4) return t < r ? dome(Math.hypot(u - x, q - y), r, 6) : { h: 6, m: 'mosque', tone: 5, look: 'drum' }; }
  const out = Math.min(hu - a, hv - Math.abs(v));
  if (out < 0.7) return Math.abs(u + 8) < 2.4 || Math.abs(q) < 2 ? LANE : { h: 3, m: 'mosque', tone: 5, look: 'plain' };
  return e > -2.6 || q < -14 ? { h: 0, m: 'lane', r: 'lime', tone: joint(u + 90, v + 90, 2.6, 1.7) ? 2 : 3 } : { h: 0.1, m: 'park', tone: speck(u, v) > 0.92 ? 2 : 1.4 };
}

// ---------------------------------------------------------------- the Seraglio: `v` from the last court, on the point, down to the Imperial Gate, `u` to the Marmara side
/** What stands in a row of rooms round a court, `e` in from its outer wall, `s` along: a roof of lead on an arcade, with a chimney here and there. */
const rooms = (e, s, h, deep = 4.4) => (e < 0.4 ? { h: h + 0.2, m: 'mosque', tone: 5, look: 'kulliye', u: s } : mod(s, 7.3) < 0.9 && Math.abs(e - deep / 2) < 0.45 ? { h: h + 3, m: 'mosque', tone: 5 } : { h: h + Math.min(e, deep - e) * 0.5, m: 'lead', tone: mod(s, 1.4) < 0.2 ? 2.6 : 3.3, slope: true, face: 'lime', pale: 5, look: 'revak' });
/** A pavilion under broad eaves, `e` within them: a tent of lead, with a gilt ball on it. */
const pavilion = (e, s, h, half, face = ['fern', 3]) => (half - e < 0.35 ? { h: h + half * 0.62 + 0.8, m: 'lead', r: 'gold', tone: 2 } : hipped(e, s, h, face, 'kiosk', { u: s }, 9, 'lead'));
function seraglio(u, v, { hu, hv }) {
  const a = Math.abs(u), side = hu - a;
  if (v > hv) return null;
  // The Imperial Gate, and the wall of the first court.
  if (v > hv - 5.4 && a < 6) { const e = Math.min(6 - a, hv - v, v - hv + 5.4); return e < 0.7 && a > 1.6 ? { h: 12, m: 'mosque', tone: 5, look: 'imperial', u } : { h: a < 1.8 ? 12.6 : 11.2, m: 'mosque', tone: a < 1.8 ? 5 : 4, look: 'imperial', u }; }
  if (v > 22 && (side < 1.2 || hv - v < 1.2)) return wallTop(5.4, Math.min(side, hv - v), v + u, 'wall');
  if (v > 24.6) {
    // The first court, where any man may walk: Saint Irene, the old church, by the west wall; the Mint behind it; the bakeries along the other; and planes.
    const x = u + hu - 13, y = v - 55, d = Math.hypot(x, y - 1), e = Math.min(6.4 - Math.abs(x), 9 - Math.abs(y));
    if (e > 0) return d < 4.2 ? dome(d, 4.2, 11, Math.atan2(y, x) * 4.2) : d < 4.9 ? { h: 11, m: 'house', r: 'tile', tone: 4, look: 'drum' } : e < 0.4 ? { h: 7.6, m: 'house', r: 'tile', tone: 4.4, look: 'banded', u: x } : { h: 7.4 + (6.4 - Math.abs(x)) * 0.25, m: 'lead', tone: 3.3, slope: true };
    if (u < 7 - hu + 6 && v > 26 && v < 43) { const s = Math.min(u + hu - 2, 11 - u - hu, v - 27, 42 - v); if (s > 0) return rooms(s, v, 5.4, 9); }
    if (u > hu - 9 && u < hu - 2 && v > 28 && v < hv - 6) return rooms(Math.min(u - hu + 9, hu - 2 - u), v, 5, 7);
    if (a < 2.4 || Math.abs(v - 43 + u * 0.2) < 1.4) return COURT;
    return { h: 0.1, m: 'park', tone: speck(u, v) > 0.92 ? 2 : 1.4 };
  }
  // The Gate of Salutation: two towers with pointed caps, and a battlement between.
  const t = Math.hypot(a - 4.6, v - 22);
  if (t < 2.7) return t < 2.3 ? cone(t, 2.4, 11.4, 2.3) : { h: 11.2, m: 'mosque', tone: 5, look: 'slits' };
  if (Math.abs(v - 22) < 2 && a < 4) return wallTop(8.6, Math.min(v - 20, 24 - v), u, 'mosque').tone === 5 ? { h: 8.8, m: 'mosque', tone: 5, look: 'kapu', u } : { h: 7.8, m: 'mosque', tone: 4, look: 'kapu', u };
  if (v > 21 && v < 24.6) return v < 23 ? wallTop(6, Math.min(v - 21, 23 - v) + 0.4, u, 'wall') : COURT;
  if (side < 0.8) return { h: 5, m: 'wall', tone: 5, look: 'plain' };
  if (v > -24) {
    // The second court. Down the east of it the kitchens, ten great domes and ten chimneys, for five thousand dinners a day; in the west corner the Divan, where the viziers sit, under the Tower of Justice; paths and cypresses between.
    if (u > hu - 15) {
      const y = mod(v + 24, 4.5) - 2.25, x = u - hu + 9.6, o = Math.hypot(x, y), c = Math.hypot(u - hu + 4, y);
      if (c < 1.55) return c < 1.1 ? { h: 12.6 + (1.1 - c), m: 'lead', tone: 2.4 } : { h: 9 + (1.55 - c) * 6, m: 'mosque', tone: 4.6, slope: true }; // each chimney
      if (o < 2) return dome(o, 2, 6.8);
      if (u > hu - 13) return u < hu - 12.4 ? { h: 6.8, m: 'mosque', tone: 5, look: 'kulliye', u: v } : leads(6.6, u, v);
      return v > 19.4 ? COURT : { h: 4.2, m: 'lead', tone: mod(v, 1.4) < 0.2 ? 2.4 : 3.2, look: 'revak', face: 'lime', pale: 5 };
    }
    const tx = u + hu - 14.6, ty = v + 14.4, k = Math.max(Math.abs(tx), Math.abs(ty));
    if (k < 2.5) return k < 1.9 ? { h: 18.4 + (1.9 - k) * 2.6, m: 'lead', tone: 3.2, slope: true } : { h: 18.2, m: 'mosque', tone: 5, look: 'justice', u: Math.abs(tx) > Math.abs(ty) ? ty : tx };
    if (u > 17 - hu && u < 28 - hu && v > -20 && v < -8) { const x = u + hu - 22.5, y = mod(v + 20, 6) - 3, o = Math.hypot(x, y), e = Math.min(5.5 - Math.abs(x), v + 20, -8 - v); return o < 2.5 ? dome(o, 2.5, 6.6) : e < 0.5 ? { h: 6.4, m: 'mosque', tone: 5, look: 'revak' } : leads(6.2, u, v); }
    if (u < 13 - hu) return harem(u + hu, v);
    if (v > -3 && u < 16 - hu) return { h: 5, m: 'lead', tone: mod(v, 1.4) < 0.2 ? 2.4 : 3.2, look: 'revak', face: 'lime', pale: 5 }; // the stables' wall
    const path = Math.min(Math.abs(u), Math.abs(u + (v - 20) * 0.42), Math.abs(u - (v - 20) * 0.2));
    return path < 1.3 || v < -21 ? COURT : { h: 0.1, m: 'park', tone: speck(u, v) > 0.92 ? 2 : 1.4 };
  }
  if (u < 13 - hu && v > -52) return harem(u + hu, v);
  if (v > -52) {
    // The Gate of Felicity, under a canopy and a little dome, and the third court, the pages' school about it: the throne room right within, the library in the middle, the treasury at the east corner.
    if (v > -27.4) { const d = Math.hypot(u, v + 25); return d < 1.8 ? dome(d, 1.8, 7.6) : a < 5 ? { h: 7 + Math.min(5 - a, v + 27.4, 1.5) * 0.4, m: 'lead', tone: 3.3, slope: true, face: 'fern', pale: 3, look: 'kiosk', u } : rooms(Math.min(v + 27.4, -24 - v), u, 5.4, 3.4); }
    let e = Math.min(6.4 - a, 4.6 - Math.abs(v + 33.4));
    if (e > 0) return pavilion(e, u, 5.4, 4.6, ['rosy', 5]);
    e = Math.max(Math.min(5 - a, 2 - Math.abs(v + 43)), Math.min(2 - a, 4.4 - Math.abs(v + 43)));
    if (e > 0) { const d = Math.hypot(u, v + 43); return d < 1.9 ? dome(d, 1.9, 7.2) : leads(6, u, v, { face: 'lime', pale: 5, look: 'kulliye', u }); }
    const w = Math.min(hu - 0.8 - u, v + 52);
    if (w < 6) { const o = Math.hypot(inRow(hu - 0.8 - u < v + 52 ? v : u, 6), w - 3); return u > hu - 7 && v < -34 && o < 2.5 ? dome(o, 2.5, 6.4) : rooms(w, hu - 0.8 - u < v + 52 ? v : u, 5.8, 6); }
    return { h: 0.1, m: 'park', tone: speck(u, v) > 0.92 ? 2 : 1.4 };
  }
  // The last court, terraces over the park: the Bagdad kiosk, all blue tiles, by its marble pool; another at the other corner; and tulips.
  const edge = Math.min(side, v + hv);
  if (edge < 0.9) return { h: 4.4, m: 'marble', tone: 5, look: 'kulliye', u };
  const k = eight(u + 15, v + 64);
  if (k < 6.4) return k < 3.2 ? dome(Math.hypot(u + 15, v + 64), 3.2, 9.4, Math.atan2(v + 64, u + 15) * 3.2) : hipped(6.4 - k, Math.atan2(v + 64, u + 15) * 5, 7.4, ['blue', 3], 'kiosk', { u }, 9, 'lead');
  const m = Math.max(Math.abs(u - 17), Math.abs(v + 65) * 1.1);
  if (m < 4.8) return pavilion(4.8 - m, u, 7, 4.8, ['white', 5]);
  if (Math.abs(u + 1) < 4.4 && Math.abs(v + 64) < 3.6) return Math.abs(u + 1) < 3.7 && Math.abs(v + 64) < 2.9 ? { h: 2.6, m: 'fount', tone: 3 } : { h: 3, m: 'marble', tone: 5 };
  if (v > -58 && a > 3 && mod(u, 2.6) < 1.5) return { h: 2.8, m: 'garden', r: speck(u, v) > 0.7 ? ['red', 'gold', 'judas'][mod(Math.floor(u / 2.6), 3)] : 'fern', tone: speck(u, v) > 0.7 ? 2 : 3 };
  return { h: 2.4, m: 'marble', tone: joint(u + 90, v + 90, 2.4, 2.4) ? 3 : 4 };
}
/** The harem: a warren of rooms, some leaded and some tiled, domes over the baths and the Sultan's hall, and light let in by little courts. `x` in from the park. */
function harem(x, v) {
  const i = Math.floor(x / 4.5), j = Math.floor(v / 5.6), p = x - i * 4.5, q = v - j * 5.6, n = hash(i, j, 131), e = Math.min(p, 4.5 - p, q, 5.6 - q), high = 5.4 + Math.floor(hash(i, j, 132) * 4) * 1.1, d = Math.hypot(p - 2.25, q - 2.8);
  if (n < 0.16) return e < 0.4 ? { h: 5, m: 'mosque', tone: 5 } : { h: 0.8, m: 'marble', tone: 3 };
  if (n < 0.46 && d < 2) return dome(d, 2, high);
  if (mod(v * 7 + i, 5.6 * 7) < 6 && Math.abs(p - 1) < 0.45) return { h: high + 2.8, m: 'mosque', tone: 5 };
  return n < 0.75 ? { h: high + Math.min(e, 1.6) * 0.5, m: 'lead', tone: mod(p, 1.4) < 0.2 ? 2.6 : 3.3, slope: true, face: 'lime', pale: 5, look: 'kulliye', u: x } : hipped(e, p, high, ['rosy', 5], 'konak', { k: i + j * 7, u: p, w: 4.5 }, 3);
}

// ---------------------------------------------------------------- the rest of what's great
/** The covered bazaar: street upon street under one roof, vault beside vault, with the two old strongrooms in the middle, all domes. */
function bazaar(u, v, { hu, hv }) {
  const e = Math.min(hu - Math.abs(u), hv - Math.abs(v)), ragged = 1.4 * hash(Math.floor((u + 90) / 7), Math.floor((v + 90) / 7), 141);
  if (e < ragged) return LANE;
  for (const [x, y, a, b] of [[-7, 3, 3, 2], [15, -6, 2, 2]]) { const p = u - x, q = v - y; if (Math.abs(p) < a * 2.6 && Math.abs(q) < b * 2.6) { const o = Math.hypot(mod(p, 2.6 * 2 * 0.9999) - 2.6, mod(q, 5.2 * 0.9999) - 2.6); return o < 2.2 ? dome(o, 2.2, 7.4) : leads(7.2, u, v, { face: 'schist', pale: 4 }); } }
  const across = hash(Math.floor((u + 90) / 14), Math.floor((v + 90) / 11), 142) < 0.5, s = across ? v : u, o = inRow(s, 3.7), main = Math.abs(across ? inRow(u, 14) : inRow(v, 11)) < 0.9;
  if (e < ragged + 0.4) return { h: 5, m: 'house', tone: 4.6, look: 'arcade', u: hu - Math.abs(u) < hv - Math.abs(v) ? v : u };
  if (main) return { h: 5.6, m: 'lead', tone: mod(across ? v : u, 3) < 0.8 ? 1.6 : 3.4 }; // a street's own roof, with its skylights
  return { h: 4.6 + ball(o, 1.85, 0.7), m: 'roof', tone: 3.2 - tiled(across ? u : v), slope: true };
}
/** A han, where merchants lodge and their goods with them: two storeys of rooms about a court, every room with its little dome and its chimney. */
function han(u, v, { hu, hv }) {
  const e = Math.min(hu - 1 - Math.abs(u), hv - 1 - Math.abs(v)), s = hu - Math.abs(u) < hv - Math.abs(v) ? v : u;
  if (e < 0) return LANE;
  if (e < 0.4) return { h: 7.4, m: 'house', r: 'schist', tone: 4.6, look: 'banded', u: s };
  if (e < 4.2) { const o = Math.hypot(inRow(s, 3.8), e - 2.2); return o < 1.5 ? dome(o, 1.5, 7) : e < 1.2 && Math.abs(Math.abs(inRow(s, 3.8)) - 1.9) < 0.4 ? { h: 9.4, m: 'mosque', tone: 5 } : leads(7, u, v, { face: 'schist', pale: 5, look: 'revak' }); }
  const f = Math.max(Math.abs(u), Math.abs(v));
  return f < 1.5 ? { h: 3 + (1.5 - f), m: 'lead', tone: 3.4, slope: true, face: 'lime', pale: 5 } : { h: 0, m: 'lane', r: 'schist', tone: joint(u + 90, v + 90, 1.6, 1.2) ? 2 : 3 };
}
/** A bath: a great dome and small ones all over bull's eyes of glass. */
function hamam(u, v, { hu, hv }) {
  const e = Math.min(hu - 1 - Math.abs(u), hv - 1 - Math.abs(v));
  if (e < 0) return LANE;
  const d = Math.hypot(u + hu - 5, v), o = Math.hypot(mod(u - 1.6, 4.4) - 2.2, inRow(v, 4.4)), eye = speck(Math.floor(u * 1.5) + 80, Math.floor(v * 1.5) + 80) > 0.72 && mod(u * 1.5, 1) < 0.34 && mod(v * 1.5, 1) < 0.34;
  const at = d < 3.8 ? dome(d, 3.8, 6, Math.atan2(v, u + hu - 5) * 3.8) : u > 1.6 && o < 1.9 ? dome(o, 1.9, 5) : null;
  if (at) return eye ? { ...at, m: 'lead', r: 'white', tone: 5 } : at;
  return e < 0.4 ? { h: 5, m: 'house', r: 'rosy', tone: 4.6, look: 'plain' } : leads(4.8, u, v);
}
/** The Sublime Porte: the Grand Vizier's own palace, where the business of the empire is done, a great rambling house of painted wood about two courts, and the gate it's called by, under a canopy that curls at its edges like a wave. */
function porte(u, v, { hu, hv }) {
  const a = Math.abs(u), y = hv - v;
  if (y < 6 && a < 6) { const curl = 5.6 - y + Math.sin(a * 1.5) * 0.7; if (curl > 0 || y > 2) return y < 5.4 && a < 5.6 ? { h: 8.6 + Math.min(5.6 - a, 5.4 - y, y) * 0.6 - Math.abs(Math.sin(a * 1.3)) * 0.4, m: 'lead', tone: 3.5, slope: true, face: 'gold', pale: 2, look: 'sublime', u } : STREET; }
  if (y < 2) return y < 1 || a > hu - 1 ? { h: 3.4, m: 'mosque', tone: 5, look: 'grille', u } : STREET;
  const e = Math.min(hu - 0.6 - a, y - 7, v + hv - 0.6);
  if (e < 0) return STREET;
  const x = a - hu / 2, d = Math.min(e, 6.4 - e), mid = Math.min(3.4 - a, e + 3);
  if (e < 6.4 || mid > 0) { const o = Math.max(e < 6.4 ? d : -1, mid); return hipped(o, e < 6.4 && hu - 0.6 - a === e ? v : u, 8, ['ochre', 5], 'konak', { k: 6, u: u + 60, w: 7 }, 3); }
  return Math.hypot(x, v - 2) < 1.5 ? { h: 1, m: 'fount', tone: 3 } : { h: 0.1, m: 'park', tone: speck(u, v) > 0.92 ? 2 : 1.4 };
}
/** The Hippodrome, the Atmeidan now, where the pages throw the jerid on horseback: a long bare square, with what's left of the emperors' columns down the middle. */
function hippodrome(u, v) {
  for (const [y, r] of [[-15, 1.9], [0, 1], [14, 1.7]]) { const k = Math.max(Math.abs(u), Math.abs(v - y)); if (k < r) return { h: 1.2, m: 'marble', tone: k > r - 0.4 ? 5 : 4 }; }
  return { h: 0, m: 'lane', r: 'beach', tone: speck(u, v) > 0.96 ? 2 : 3 };
}
/** A palace of the pashas on the water, or a great man's house in the hills: long and low, all windows, red under broad eaves, with its garden behind. */
function yali(u, v, { hu, hv, k = 0 }) {
  const y = v - hv + 5, a = Math.abs(u), wing = Math.abs(a - hu + 5), e = Math.max(Math.min(hu - 1 - a, 4.4 - Math.abs(y)), Math.min(3.8 - wing, 5.4 - Math.abs(y + 1.4)), Math.min(3.4 - a, 5.2 - Math.abs(y)));
  if (e > 0) return hipped(e, Math.abs(y) > 3 ? u : y, 6.6 + (a < 3.4 ? 1 : 0), [['oxblood', 4], ['ochre', 5], ['white', 5], ['rosy', 5]][k % 4], 'konak', { k: k * 3 + 1, u: u + 60, w: 8 }, 3.2);
  const out = Math.min(hu - a, v + hv);
  if (v > hv - 1 || out < 0) return null;
  if (y > 4) return { h: 0.8, m: 'marble', tone: 4 };
  if (out < 0.6) return { h: 2.4, m: 'wall', tone: 5, look: 'plain' };
  return a < 1 || Math.abs(v + hv - 9) < 0.9 ? { h: 0, m: 'lane', r: 'beach', tone: 4 } : { h: 0.1, m: 'park', tone: speck(u, v) > 0.92 ? 2 : 1.4 };
}
/** A kiosk of the Sultan's at the water's edge, on a terrace of its own. */
const kiosk = (u, v, { hu, hv }) => { const e = Math.min(hu - 1.4 - Math.abs(u), hv - 1.4 - Math.abs(v)); return e > 0 ? pavilion(e, Math.abs(u) > Math.abs(v) ? v : u, 7.4, Math.min(hu, hv) - 1.4, ['oxblood', 4]) : { h: 2.6, m: 'marble', tone: 5 }; };
/** The Tower of Galata: the Genoese built it, and now a watch is kept from it for fires, under its tall pointed cap. */
function kule(u, v) {
  const r = Math.hypot(u, v);
  if (r < 4.5) return { h: 17.4 + (4.5 - r) * 1.55, m: 'lead', tone: 3.4 - (mod(Math.atan2(v, u) * 4, 1) < 0.16 ? 0.7 : 0), slope: true };
  return r < 5.3 ? { h: 17, m: 'house', r: 'schist', tone: 5, look: 'kule' } : r < 6.6 ? { h: (6.6 - r) * 1.8, m: 'wall', tone: 3, slope: true } : STREET;
}
/** Leander's Tower, the Maiden's to the Turks, alone on its rock in the mouth of the Bosphorus: a square white tower with a lantern for ships, and a battlemented house at its foot. */
function maiden(u, v) {
  const t = 2.9 - Math.max(Math.abs(u + 1.6), Math.abs(v + 1)), e = Math.min(7.4 - Math.abs(u), 5 - Math.abs(v));
  if (t > 0) return t > 1.2 ? { h: 15.6 + (t - 1.2) * 1.5, m: 'lead', tone: 3.4, slope: true } : t > 0.9 ? { h: 14.4, m: 'mosque', r: 'gold', tone: 2 } : { h: 13, m: 'mosque', r: 'white', tone: 5, look: 'justice', u: u + 1.6 };
  if (e > 0) return u > 2.2 && Math.min(u - 2.2, 6.4 - u, 3.8 - Math.abs(v)) > 0 ? hipped(Math.min(u - 2.2, 6.4 - u, 3.8 - Math.abs(v)), v, 6, ['white', 5], 'kulliye', { u }) : e < 0.9 ? { h: 4 + (mod(u + v, 2.2) < 1.2 ? 1 : 0), m: 'wall', r: 'white', tone: 5 } : { h: 3, m: 'marble', tone: 4 };
  return Math.min(8.4 - Math.abs(u), 6 - Math.abs(v)) > 0 ? { h: 1.4, m: 'wall', tone: 3.6 } : null;
}
/** A lighthouse. */
function light(u, v) {
  const r = eight(u, v);
  return r < 1.1 ? { h: 12.4 + (1.1 - r) * 1.6, m: 'lead', tone: 3.4, slope: true } : r < 1.6 ? { h: 11.4, m: 'mosque', r: 'gold', tone: 2 } : r < 2.6 ? { h: 10, m: 'mosque', r: 'white', tone: 5, look: 'slits' } : r < 3.8 ? { h: 1.4, m: 'wall', tone: 4 } : null;
}
/** Tophana, the cannon foundry: a hall under two rows of domes with the furnaces' chimneys standing up between them, and before it new guns laid out in ranks. */
function foundry(u, v, { hu, hv }) {
  const y = v + hv - 8, a = Math.abs(u), e = Math.min(hu - 1 - a, 7 - Math.abs(y));
  if (e > 0) {
    const p = inRow(u, 7), q = Math.abs(y) - 3.4, o = Math.hypot(p, q);
    if (Math.abs(Math.abs(p) - 3.5) < 0.9 && Math.abs(y) < 0.9) return { h: 13.4, m: 'house', r: 'tile', tone: 4 };
    return o < 3 ? dome(o, 3, 7.6, Math.atan2(q, p) * 3) : e < 0.5 ? { h: 7.6, m: 'mosque', tone: 5, look: 'banded', u } : leads(7.2, u, v);
  }
  return y > 0 ? { h: HEAD, m: 'quay', tone: joint(u + 90, v + 90, 2.6, 1.8) ? 2 : 3 } : LANE;
}
/** The Arsenal's galley sheds: long roofs of tile side by side, each over a slip, open to the water at the near end. */
function sheds(u, v, { hu, hv }) {
  const o = inRow(u, 7.4), e = Math.min(hu - Math.abs(u), hv - Math.abs(v));
  if (e < 0) return null;
  return v > hv - 1.2 ? (Math.abs(o) < 2.8 ? { h: 0.4, m: 'timber', tone: mod(v, 1) < 0.3 ? 1 : 2 } : { h: HEAD, m: 'quay', tone: 4 }) : { h: 5 + (3.7 - Math.abs(o)) * 0.55, m: 'roof', tone: (Math.abs(o) < 0.3 ? 4.2 : 3.1) - tiled(v), slope: true, face: 'tufa', pale: 5, look: 'slip', u: o };
}
/** A ship of the Sultan's on the stocks: planked to her gun deck, with staging about her. */
function stocks(u, v, { hv }) {
  const f = v / (2 * hv) + 0.5, a = Math.abs(u), half = 4.4 * Math.sqrt(Math.max(0, 1 - Math.max(0, (0.34 - f) / 0.34) ** 2.2)) * (f > 0.8 ? 0.86 : 1);
  if (a < half) { const s = half - a; return s < 0.5 || f > 0.97 ? { h: 8, m: 'timber', tone: 5, look: 'plain' } : f > 0.7 ? { h: 7.6, m: 'timber', tone: mod(u, 0.9) < 0.2 ? 3 : 4.4 } : mod(v, 1.8) < 0.6 ? { h: 7, m: 'timber', tone: 4 } : { h: 3, m: 'timber', tone: 0 }; }
  return a > half + 0.5 && a < half + 1.4 && f > 0.06 && f < 0.94 ? { h: mod(v, 4) < 0.5 ? 6.6 : 5, m: 'timber', tone: 5 } : { h: 0, m: 'lane', r: 'beach', tone: speck(u, v) > 0.9 ? 2 : 3 };
}
/** A windmill, round and white, under a cap of thatch. */
function mill(u, v) { const r = Math.hypot(u, v); return r < 3.2 ? { h: 8.4 + (3.2 - r) * 1.1, m: 'roof', r: 'straw', tone: 2.6 - (mod(Math.atan2(v, u) * 7, 1) < 0.3 ? 0.6 : 0), slope: true, face: 'white', pale: 5, look: 'slits' } : r < 5.4 ? { h: 0, m: 'lane', tone: speck(u, v) > 0.9 ? 2 : 3 } : null; }
/** A fountain of marble and gilt under a roof as broad as a tent. */
const fountain = (u, v) => { const k = eight(u, v); return k < 3.6 ? (k < 0.9 ? dome(k, 0.9, 6.4) : hipped(3.6 - k, u, 4.4, ['white', 5], 'kiosk', { u }, 9, 'lead')) : STREET; };
/** An aqueduct the Emperor Valens built, two tiers of arches, still bringing the city its water. */
const aqueduct = (u, v) => (Math.abs(v) < 1.5 ? { h: 9.6, m: 'house', r: 'schist', tone: Math.abs(v) < 0.4 ? 2.4 : 5, look: 'valens', u } : null);
/** A square with one old column in it. */
const column = (u, v) => { const k = Math.max(Math.abs(u), Math.abs(v)); return k < 1.6 ? { h: 1.6, m: 'marble', tone: k > 1.2 ? 5 : 4 } : STREET; };
/** Saint Paul's of the Dominicans, a mosque since the Moors came from Spain: a long tiled barn, and a square belfry with a spire for its minaret. */
function arab(u, v, { hu, hv }) {
  const t = 2.2 - Math.max(Math.abs(u - hu + 3), Math.abs(v + hv - 4));
  if (t > 0) return { h: 14.4 + t * 2.4, m: 'lead', tone: 3.4, slope: true, face: 'tile', pale: 4, look: 'justice', u: u - hu + 3 };
  const e = Math.min(hu - 1 - Math.abs(u), hv - 1 - Math.abs(v)); return e < 0 ? LANE : { h: 7 + (hv - 1 - Math.abs(v)) * 0.5, m: 'roof', tone: 3.2 - tiled(u) - (e < 0.2 ? 0.8 : 0), slope: true, face: 'tile', pale: 4, look: 'kulliye', u };
}

/** Pencils of minarets: `[u, v, galleries]` from the middle of a mosque of the measures in `S`. */
const about = ({ half, deep = 0, hv }) => { const m = (deep ? hv - 11 - half : hv - 9 - half); return { m, near: m - half - 0.4, far: m - half - deep }; };
const four = (g) => (S) => { const { near, far } = about(S); return [-1, 1].flatMap((k) => [[k * (S.half + 0.9), near, g], [k * (S.half + 0.9), far, g - 1]]); };
const planes = (S) => { const { m } = about(S), at = S.hu - 3; return [-1, 1].flatMap((k) => [-0.8, -0.35, 0.1, 0.5, 0.85].map((f) => ['plane', k * at, f * S.hv])).filter(([, , v]) => Math.abs(v - m) > 2.6); };
/**
 * Everything great, by its kind: what stands at a point of it, half its breadth and depth, whatever else it goes by, the minarets it has, and what's planted or set up in it, `[what, u, v]`.
 */
const SIGHTS = {
  suleiman: { at: mosque, hu: 27, hv: 34, half: 12, r: 6.6, semis: 2, deep: 17, spires: four(3), trees: planes },
  ahmed: { at: mosque, hu: 26, hv: 33, half: 12, r: 6, semis: 4, deep: 16, spires: (S) => { const { m } = about(S); return [...four(3)(S), [-S.half - 0.9, m + S.half - 0.6, 3], [S.half + 0.9, m + S.half - 0.6, 3]]; }, trees: planes },
  bayezid: { at: mosque, hu: 24, hv: 28, half: 10.4, r: 5.2, semis: 2, deep: 14, spires: (S) => { const { near } = about(S); return [-1, 1].map((k) => [k * (S.half + 3), near, 1]); }, trees: planes },
  valide: { at: mosque, hu: 20, hv: 27, half: 10.4, r: 5.2, semis: 4, deep: 14, spires: (S) => { const { near } = about(S); return [-1, 1].map((k) => [k * (S.half + 0.9), near, 3]); }, trees: planes },
  osmania: { at: mosque, hu: 16, hv: 20, half: 8.4, r: 6.4, semis: 0, deep: 8, tomb: false, spires: (S) => { const { near } = about(S); return [-1, 1].map((k) => [k * (S.half + 0.9), near, 2]); } },
  cami: { at: mosque, hu: 16, hv: 19.4, half: 7.6, r: 4.4, semis: 2, deep: 0, spires: (S) => { const { near } = about(S); return [[S.half + 0.9, near, 2]]; }, trees: (S) => [['plane', -S.hu + 3.4, -S.hv + 4], ['plane', S.hu - 3.4, -S.hv + 4], ['cypress', -S.hu + 3, 8], ['cypress', S.hu - 3, 12], ['cypress', S.hu - 3, 6]] },
  mescit: { at: mescit, hu: 8, hv: 8.4, spires: () => [[5.4, -4.2, 1]], trees: (S) => [['cypress', -6.6, 5.6], ...(S.k % 2 ? [['plane', -6.2, -6.6]] : [])] },
  sophia: { at: sophia, hu: 23, hv: 21.4, spires: () => [[-15.6, -15, 1], [15.6, -15, 1], [-15.6, 14.6, 1], [15.6, 14.6, 1]], trees: () => [['plane', -19.6, -6], ['plane', -19.6, 4], ['cypress', -19, 12], ['cypress', 21, 17], ['plane', 19.4, -11]] },
  seraglio: { at: seraglio, hu: 33, hv: 75, trees: () => [
    ...[[-8, 32], [10, 33], [-7, 50], [9, 46], [18, 36], [16, 54], [-6, 63], [12, 64], [19, 62]].map(([u, v]) => ['plane', u, v]),
    ...[[-13, 12], [-9, 2], [-5, 12], [5, 8], [10, 14], [12, 2], [9, -8], [4, -14], [-5, -16], [12, -16], [-14, 16], [6, 17]].map(([u, v]) => ['cypress', u, v]),
    ...[[-14, -34], [14, -34], [-13, -45], [13, -44], [-9, -30], [10, -40]].map(([u, v]) => ['cypress', u, v]), ['judas', 8, -70], ['judas', -6, -56], ['judas', 26, -58]] },
  bazaar: { at: bazaar, hu: 33, hv: 21 }, spices: { at: bazaar, hu: 15, hv: 8 }, han: { at: han, hu: 12, hv: 12 }, hamam: { at: hamam, hu: 11, hv: 6.4 },
  porte: { at: porte, hu: 21, hv: 19, trees: () => [['plane', -11, -4], ['plane', 11, 6], ['cypress', 10, -6]] },
  hippodrome: { at: hippodrome, hu: 8.4, hv: 32, trees: () => [['obelisk', 0, -14.4], ['serpent', 0, 0.2], ['built', 0, 14.6], ...[-26, -8, 7, 22].map((v) => ['plane', -6.6, v])] },
  yali: { at: yali, hu: 15, hv: 13, trees: () => [['cypress', -12, -10], ['cypress', 12, -9], ['judas', -6, -8], ['plane', 7, -9], ['cypress', -9, -4.4]] },
  kiosk: { at: kiosk, hu: 6.4, hv: 5.4 }, kule: { at: kule, hu: 7, hv: 7 }, maiden: { at: maiden, hu: 8.4, hv: 6 }, light: { at: light, hu: 3.8, hv: 3.8 },
  foundry: { at: foundry, hu: 15.4, hv: 15, trees: () => [-9, -3, 3, 9].flatMap((u) => [2.4, 7].map((v) => ['gun', u, v])) },
  sheds: { at: sheds, hu: 25.8, hv: 11 }, stocks: { at: stocks, hu: 6.6, hv: 17 }, mill: { at: mill, hu: 5.4, hv: 5.4, trees: () => [['sails', 0, 3.3]] },
  fountain: { at: fountain, hu: 4, hv: 4 }, aqueduct: { at: aqueduct, hu: 60, hv: 1.5 }, column: { at: column, hu: 5, hv: 5, trees: () => [['burnt', 0, 0.4]] }, arab: { at: arab, hu: 12, hv: 7 },
};

// ---------------------------------------------------------------- what's drawn upright
/** A minaret: a shaft no thicker than a mast, with `n` galleries round it, under a long grey point with a gilt crescent on it. */
function minaret(n) {
  const out = [], tall = 26 + n * 3, put = (x, y, r, k) => out.push([x, y, r, k]);
  for (let s = 0; s < tall; s++) for (let x = -2; x <= 2; x++) if (s < 6 || Math.abs(x) < 2) put(x, -s, 'lime', (s < 6 ? [5, 4, 4, 3, 1] : [0, 5, 4, 2, 0])[x + 2]);
  for (let g = 0; g < n; g++) { const s = tall - 5 - g * 8; for (let x = -3; x <= 3; x++) { put(x, -s, 'lime', x < 1 ? 5 : 3); put(x, -s + 1, 'lime', x < 1 ? 3 : 1); if (Math.abs(x) < 3) put(x, -s + 2, 'lime', x < 1 ? 2 : 1); } put(0, -s - 2, 'ink', 1); }
  for (let s = 0; s < 11; s++) { const w = s < 1 ? 2 : s < 6 ? 1 : 0; for (let x = -w; x <= w; x++) put(x, -tall - s, 'lead', x < 0 ? 4 : x ? 1 : 3); }
  put(0, -tall - 11, 'gold', 2); put(0, -tall - 12, 'gold', 3);
  return out;
}
/** A Judas tree in flower. */
export const judas = (seed) => plane(seed).filter(([x, y]) => y > -19 && Math.abs(x) < 8 && !(y > -3 && x)).map(([x, y, r, k]) => [x, Math.min(0, y + 3), r === 'sap' ? 'judas' : 'wood', r === 'sap' ? k - 0.6 : 1]);
const post = (w, tall, ramp, tones) => Array.from({ length: tall }, (_, s) => Array.from({ length: w }, (_, x) => [x - (w >> 1), -s, ramp, tones[x]])).flat();
/** The Egyptian obelisk, rose granite with its writing; the serpents' column, their heads gone; the rough built one; and the one that's been through too many fires, hooped with iron. */
const OBELISK = [...post(5, 34, 'felds', [2, 2, 1, 1, 0]).map(([x, y, r, k]) => [x, y, x === 0 && y % 4 && y < -3 ? 'granite' : r, x === 0 && y % 4 && y < -3 ? 1 : k]), ...post(3, 2, 'felds', [2, 1, 0]).map(([x, y, r, k]) => [x, y - 34, r, k]), [0, -36, 'felds', 2]];
const SERPENT = post(3, 11, 'pond', [3, 2, 0]).map(([x, y, r, k]) => [x, y, r, mod(x + y, 3) === 0 ? 0 : k]), BUILT = post(5, 27, 'schist', [4, 4, 3, 2, 1]).map(([x, y, r, k]) => [x, y, r, hash(x, y, 9) > 0.75 ? k - 1 : k]);
const BURNT = post(5, 29, 'stone', [3, 3, 2, 1, 0]).map(([x, y, r, k]) => [x, y, y % 6 === 0 ? 'iron' : r, y % 6 === 0 ? 1 : k]);
/** The sails of a windmill, eight of them set out on spars. */
const SAILS = (() => { const out = []; for (let k = 0; k < 8; k++) { const c = Math.cos((k * Math.PI) / 4 + 0.2), s = Math.sin((k * Math.PI) / 4 + 0.2); for (let r = 1; r < 13; r++) { out.push([Math.round(c * r), Math.round(-14 + s * r), 'wood', 1]); if (r > 5) out.push([Math.round(c * r - s * 1.5), Math.round(-14 + s * r + c * 1.5), 'canvas', 2 + (r % 3 ? 1 : 0)]); } } return out; })();
/** A new gun lying on the ground. */
const GUN = [...'0123456789'].flatMap((_, x) => [[x - 5, 0, 'gold', 0], [x - 5, -1, 'gold', x < 2 || x > 8 ? 2 : 1], ...(x < 8 ? [[x - 5, -2, 'gold', 2]] : [])]);
/** The Sultan's colours: a gold crescent and star on red. */
const COLOURS = [...Array.from({ length: 22 }, (_, s) => [0, -s, 'wood', s % 2 ? 1 : 2]), [0, -22, 'gold', 3], ...['rrrrRRRrrrrr', 'rrrwwrRRRrrrr', 'rrwwrrrRrRrrr', 'rrwwrrrwrrrr', 'rrwwrrrRrRrrr', 'rrrwwrRRRrrr', 'rrrrRRRrrrr'].flatMap((l, y) => [...l].map((c, x) => [x + 1, y - 21, c === 'w' ? 'white' : 'red', c === 'w' ? 5 : c === 'R' ? 1 : 2]))];

/** The town of a `plan` (`town`, or `country`, of a port's recipe), laid out in the frame of its land: all that `barbary.js`'s own gives of its town. */
export function townOf(plan) {
  const { gates: GATES = [], market, streets = [], stairs = [], quays = [], seawalls = [], groves = [], towers = [] } = plan;
  const TREES = { plane: Array.from({ length: 5 }, (_, k) => plane(k * 7 + 2)), olive: [1, 2, 3].map(olive), cypress: [0, 1, 2].map(cypress), judas: [1, 2, 3].map(judas), obelisk: [OBELISK], serpent: [SERPENT], built: [BUILT], burnt: [BURNT], gun: [GUN], sails: [SAILS], spire: [1, 2, 3].map(minaret) };
  const TALL = { plane: [3.6, 7], olive: [2, 5], cypress: [7, 3], judas: [3, 6], obelisk: [17, 2], serpent: [5, 1], built: [13, 2], burnt: [14, 2], gun: [0.6, 3], sails: [6, 1], spire: [19, 2] }; // how high each stands, to cast a shadow, and how far from its middle it reaches, pixels

  const sights = (plan.sights ?? []).map((s, k) => { const S = { ...SIGHTS[s.what], ...s, k }; if (s.long) S.hu = s.long / 2; return { ...S, box: boxOf([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [s.x + i * S.hu * s.c - j * S.hv * s.s, s.y + i * S.hu * s.s + j * S.hv * s.c])) }; });
  const onSight = (S, x, y) => [(x - S.x) * S.c + (y - S.y) * S.s, (y - S.y) * S.c - (x - S.x) * S.s];
  const inWorld = (S, u, v) => [S.x + u * S.c - v * S.s, S.y + u * S.s + v * S.c];
  const WARDS = (plan.wards ?? []).map((w, n) => ({ ...w, n, lots: new Map(), faces: (w.rampart ?? []).map(([a, b]) => w.walls.slice(a, b + 1)), box: boxOf(w.walls), paints: STYLE[w.built ?? 'wooden'], tall: w.built ? 7.4 : 5, green: w.green ?? 0.12 }));

  // How far a point lies from the middle of the nearest street, or further off than anyone need know: asked of nearly every point, so only of the streets in its own part of the town (`ROADS` units a side).
  const roads = new Map(), roadsAt = (i, j) => { const n = (i + 512) * 1024 + j + 512; if (!roads.has(n)) { const x = (i + 0.5) * ROADS, y = (j + 0.5) * ROADS; roads.set(n, streets.flatMap((s) => s.slice(1).map((b, k) => [s[k], b])).filter((s) => offLine([s], x, y) < ROADS * 0.71 + BROAD + 1)); } return roads.get(n); };
  const offStreet = (x, y) => { const near = roadsAt(Math.floor(x / ROADS), Math.floor(y / ROADS)); return near.length ? offLine(near, x, y) : Infinity; };

  /** One lot of a block, kept: whether there's room on it for a house (all of it within the ward, clear of anything great, and of the streets), and what's built there. */
  const lotOf = (w, i, j, row, n) => {
    const key = ((i + 512) * 1024 + j + 512) * 8 + row * 4 + n;
    let lot = w.lots.get(key);
    if (lot) return lot;
    const id = key + w.n * 7919, H = (k) => hash(id, k, 151), wide = (BLOCK.long - BLOCK.lane) / BLOCK.lots, cut = (k) => (k ? (k === BLOCK.lots ? BLOCK.long - BLOCK.lane : wide * k + (hash(key - n + k, 3, 152) - 0.5) * 2) : 0);
    const l0 = cut(n), l1 = cut(n + 1), deep = (BLOCK.deep - BLOCK.lane) / 2, s0 = H(1) < 0.45 && !w.built ? 0.5 + H(2) * 1.6 : 0, s1 = H(3) < 0.45 && !w.built ? 0.5 + H(4) * 1.6 : 0, back = w.built ? 0.2 : 0.8 + H(5) * 2.6;
    // Whatever of the lot there's room to build on: all of it, else half its front, else a corner; what's left is garden.
    const m = (l0 + l1) / 2, small = 3.4 + H(13) * 1.2, fit = [[l0 + s0, l1 - s1, 0, deep - back], [l0, m, 0, deep - back], [m, l1, 0, deep - back], [l0, l1, 0, small + 1.6], [l0, l0 + small + 1, 0, small], [l1 - small - 1, l1, 0, small], [l0, l0 + small + 1, deep - small, deep], [l1 - small - 1, l1, deep - small, deep]].find(([p0, p1, q0, q1]) =>
      [[p0, q0], [p1, q0], [p0, q1], [p1, q1], [(p0 + p1) / 2, (q0 + q1) / 2]].every(([p, q]) => {
        const [x, y] = unwarp(w, i * BLOCK.long + BLOCK.lane + p, j * BLOCK.deep + BLOCK.lane + (row ? 2 * deep - q : q));
        return inRing(w.walls, x, y).d > LEAST && w.faces.every((f) => nearLine(f, x, y).d > WALL.thick + 2.6) && offStreet(x, y) > BROAD + 0.5 && !groves.some((g) => inRing(g, x, y).d > -1) && !sights.some((S) => { const [u, v] = onSight(S, x, y); return Math.abs(u) < S.hu + 1.2 && Math.abs(v) < S.hv + 1.2; });
      }));
    // (What's near enough to its middle to matter to any point of it, and whether it's well within the ward.)
    const [mx, my] = unwarp(w, i * BLOCK.long + BLOCK.lane + m, j * BLOCK.deep + BLOCK.lane + (row ? 1.5 : 0.5) * deep), by = sights.filter((S) => { const [u, v] = onSight(S, mx, my); return Math.abs(u) < S.hu + 13 && Math.abs(v) < S.hv + 13; });
    lot = { l0, l1, deep, fit, by, inner: inRing(w.walls, mx, my).d > 14, walls: w.faces.filter((f) => nearLine(f, mx, my).d < 18), bare: H(6) < w.green, id, face: w.paints[Math.floor(H(7) * w.paints.length)], h: w.tall + H(8) * 1.6 + (H(9) < 0.2 ? 1.8 : 0), kiosk: H(10) < 0.13, flue: H(11) < 0.5, tone: H(12) * 0.8 - 0.4 };
    w.lots.set(key, lot);
    return lot;
  };
  // Its lanes wander: where a point lies along and across them, and (near enough) back again.
  const warp = (w, x, y) => { const u0 = (x - w.axis[0]) * w.c + (y - w.axis[1]) * w.s, v0 = (y - w.axis[1]) * w.c - (x - w.axis[0]) * w.s; return [u0 + 2.6 * Math.sin(v0 / 27) + 0.9 * Math.sin(v0 / 9.1), v0 + 2.8 * Math.sin(u0 / 35 + 1) + 0.8 * Math.sin(u0 / 11.7)]; };
  const unwarp = (w, u, v) => { let u0 = u, v0 = v; for (let k = 0; k < 4; k++) { u0 = u - 2.6 * Math.sin(v0 / 27) - 0.9 * Math.sin(v0 / 9.1); v0 = v - 2.8 * Math.sin(u0 / 35 + 1) - 0.8 * Math.sin(u0 / 11.7); } return [w.axis[0] + u0 * w.c - v0 * w.s, w.axis[1] + u0 * w.s + v0 * w.c]; };

  /** What stands among the houses of ward `w`. */
  const among = (w, x, y) => {
    const [u, v] = warp(w, x, y), i = Math.floor(u / BLOCK.long), j = Math.floor(v / BLOCK.deep), p = u - i * BLOCK.long - BLOCK.lane, q0 = v - j * BLOCK.deep - BLOCK.lane;
    if (p < 0 || q0 < 0) return LANE;
    const deep = (BLOCK.deep - BLOCK.lane) / 2, row = q0 < deep ? 0 : 1, q = row ? 2 * deep - q0 : q0;
    let n = Math.min(BLOCK.lots - 1, Math.floor((p * BLOCK.lots) / (BLOCK.long - BLOCK.lane))), lot = lotOf(w, i, j, row, n);
    if (p < lot.l0) lot = lotOf(w, i, j, row, --n); else if (p >= lot.l1) lot = lotOf(w, i, j, row, ++n);
    const { fit } = lot;
    if (!fit || lot.bare) {
      if (offStreet(x, y) < BROAD) return STREET;
      if (w.plain && !lot.inner && inRing(w.walls, x, y).d < 3 + Math.sin(x * 0.3 + y * 0.2) * 1.5) return null;
      if (!fit && (lot.walls.some((f) => nearLine(f, x, y).d < WALL.thick + 2) || lot.by.some((S) => { const [a, b] = onSight(S, x, y); return Math.abs(a) < S.hu + 1.6 && Math.abs(b) < S.hv + 1.6; }))) return LANE;
    }
    const [p0, p1, q1, q2] = fit ?? [0, 0, 0, 0], e = Math.min(p - p0, p1 - p, q - q1, q2 - q);
    if (lot.bare || !fit || e < 0) {
      if (offStreet(x, y) < BROAD) return STREET;
      if (w.plain && !lot.inner && inRing(w.walls, x, y).d < 1.5) return null;
      return Math.min(p - lot.l0, lot.l1 - p, q) < 0.4 && fit ? { h: 1.8, m: 'house', r: 'silt', tone: 5 } : { h: 0.1, m: 'garden', tone: speck(x, y) > 0.9 ? 2 : 1.4 };
    }
    const a = p - (p0 + p1) / 2, b = q - (q1 + q2) / 2, near = Math.min(p - p0, p1 - p) === e ? q : p;
    if (lot.kiosk && q2 - q1 > 5 && Math.abs(a) < 1.2 && Math.abs(b) < 1.1) return { h: lot.h + 2.9 + (1.2 - Math.max(Math.abs(a), Math.abs(b))) * 0.6, m: 'roof', tone: 3.6, slope: true, face: lot.face[0], pale: lot.face[1] }; // a room on the roof to take the air in
    if (lot.flue && Math.abs(a - 1.6) < 0.45 && Math.abs(b - (row ? -0.9 : 0.9)) < 0.45) return { h: lot.h + 2.6, m: 'house', r: 'lime', tone: 4.6 };
    const at = hipped(e, near, lot.h, lot.face, w.built ? 'galata' : 'konak', { k: lot.id % 997, u: p - p0, w: p1 - p0 });
    at.tone += lot.tone;
    return at;
  };

  /** The sea wall of a ward, `d` from the middle of the line of it and `along` it; and its towers. */
  const onWall = (d, along) => { const a = Math.abs(inRow(along, WALL.every)), t = Math.min(WALL.broad / 2 - a, WALL.thick / 2 + WALL.out - Math.abs(d)); return t > 0 ? { ...wallTop(WALL.tower, t, along + d, 'wall'), look: 'banded', u: along } : Math.abs(d) < WALL.thick / 2 ? { ...wallTop(WALL.high, WALL.thick / 2 - Math.abs(d), along, 'wall'), look: 'banded', u: along } : null; };
  /** A gate through it, `u` along the wall from the middle and `v` out from it. */
  const atGate = (u, v) => { const a = Math.abs(u); return a < 3.8 && Math.abs(v) < 2.6 ? { h: a < 2 ? 9.4 : 8.4, m: 'wall', tone: a < 2 || a > 3.2 ? 5 : 4, look: 'kapu', u } : a < 3.4 && Math.abs(v) < 5 ? STREET : null; };
  const ground = (w, x, y) => {
    const at = among(w, x, y);
    if (w.plain) return at;
    return at ?? LANE;
  };
  /** What there is in the Seraglio's park, outside its courts: grass and paths, walled from the city. */
  const PARKS = [...(plan.castle ? [plan.castle] : []), ...(plan.parks ?? [])].map((ring) => ({ ring, wall: [...ring, ring[0]] }));
  const lawn = (x, y) => (offStreet(x, y) < 1.8 ? STREET : { h: 0.1, m: 'park', tone: speck(x, y) > 0.92 ? 2 : 1.4 });
  const inPark = (P, x, y) => { const { d } = inRing(P.ring, x, y); if (d < 0) return null; if (P.wall && nearLine(P.wall, x, y).d < 1.5) { const { d: off, along } = nearLine(P.wall, x, y); return onWall(off, along); } return lawn(x, y); };
  const onSteps = (s, x, y) => {
    const { out, along } = byStairs(s, x, y), t = ((out + STAIRS.deep) / (STAIRS.deep + STAIRS.out)) * STAIRS.steps, k = Math.floor(t);
    if (k >= STAIRS.steps || k < 0 || Math.abs(along) > STAIRS.half + 0.6) return null;
    return Math.abs(along) > STAIRS.half ? { h: 1.9, m: 'quay', tone: 5 } : { h: 1.6 * (1 - k / STAIRS.steps) + 0.1, m: 'quay', tone: t - k > 0.6 ? 1 : 4.6 - k * 0.15 };
  };
  const slab = (x, y) => ({ h: HEAD, m: 'quay', tone: joint(x + 900, y + 900, 2.6, 1.8) ? 2 : 3 });
  const paving = (x, y) => { let d = -Infinity; for (const ring of quays) d = Math.max(d, inRing(ring, x, y).d); return d <= 0 ? null : d < 1 ? { h: 1.9, m: 'quay', tone: 5 } : slab(x, y); };
  /** A burial ground: grass, and headstones leaning every way under the cypresses, each with its turban. */
  const grave = (ring) => (x, y) => { if (inRing(ring, x, y).d < 1.4 + Math.sin(x * 0.23) + Math.sin(y * 0.31)) return null; const i = Math.floor(x / 2.1), j = Math.floor(y / 2.3), a = mod(x, 2.1) - hash(i, j, 162) * 1.6, b = mod(y, 2.3) - hash(i, j, 163) * 1.8; return hash(i, j, 161) < 0.45 && a > 0 && a < 0.42 && b > 0 && b < 0.4 ? { h: 1.3, m: 'stones', tone: hash(i, j, 164) < 0.3 ? 3 : 5 } : { h: 0.05, m: 'grave', tone: speck(x, y) > 0.9 ? 1 : 0.6 }; };

  /** The market on the quay: stalls in rows under striped cloths. */
  const stalls = (x, y) => { const u = x - market[0], v = y - market[1], a = mod(u, 5.4), b = mod(v, 5.6); return Math.hypot(u - a + 2.7, v - b + 2.4) < market[2] && a > 0.6 && a < 4.4 && b > 1 && b < 3.8 ? { h: HEAD + 2.7 - Math.abs(b - 2.4) * 0.35, m: 'awning', tone: Math.floor(a * 1.35) % 2, k: Math.floor(hash(Math.floor(u / 5.4), Math.floor(v / 5.6), 57) * 5) } : null; };

  // (`deep`, what there is well within a ring, `DEEP` or more from any of it: nothing of its edge need be looked for there, and nearly all of the city's so.)
  // Every piece of it, the first that has anything at a point having it: the box it lies in, how far off it a point is, near enough, and what stands there.
  const piece = (pts, pad, off, at) => ({ box: boxOf(pts, pad), off: (x, y) => off(x, y) - pad, at });
  const inside = (ring, pad, at) => piece(ring, pad, (x, y) => -inRing(ring, x, y).d, at), round = (p, pad, at) => piece([[p.x, p.y]], pad, (x, y) => Math.hypot(x - p.x, y - p.y), at);
  const pieces = [
    ...(market ? [round({ x: market[0], y: market[1] }, market[2] + 2, stalls)] : []),
    ...stairs.map((s) => round(s, 7, (x, y) => onSteps(s, x, y))),
    ...GATES.map((G) => round(G, 6, (x, y) => atGate((x - G.x) * G.s - (y - G.y) * G.c, (x - G.x) * G.c + (y - G.y) * G.s))),
    ...towers.map(([x, y]) => round({ x, y }, GREAT.r, (a, b) => { const d = Math.max(Math.abs(a - x), Math.abs(b - y), (Math.abs(a - x) + Math.abs(b - y)) * 0.72); return d < GREAT.r ? { ...wallTop(GREAT.high, GREAT.r - d, a - x + b - y, 'wall'), look: 'banded', u: a } : null; })),
    ...sights.map((S) => ({ box: S.box, off: (x, y) => { const [u, v] = onSight(S, x, y); return Math.max(Math.abs(u) - S.hu, Math.abs(v) - S.hv); }, at: (x, y) => { const [u, v] = onSight(S, x, y); return Math.abs(u) < S.hu && Math.abs(v) < S.hv ? S.at(u, v, S) : null; }, sight: true })),
    ...WARDS.flatMap((w) => w.faces.map((face) => [w, face])).map(([w, face]) => piece(face, WALL.thick / 2 + WALL.out, (x, y) => nearLine(face, x, y).d, (x, y) => { const { d, along } = nearLine(face, x, y); return onWall(d, along) ?? (d < WALL.thick / 2 + 2.6 && inRing(w.walls, x, y).d > 0 ? LANE : null); })),
    ...PARKS.map((P) => ({ ...inside(P.ring, 0, (x, y) => inPark(P, x, y)), deep: { sure: true, at: lawn } })),
    ...groves.map((ring) => inside(ring, 0, grave(ring))),
    ...WARDS.map((w) => ({ ...inside(w.walls, 0, (x, y) => (inRing(w.walls, x, y).d > 0 ? ground(w, x, y) : null)), deep: { sure: true, at: (x, y) => ground(w, x, y) } })),
    ...seawalls.map((line) => piece(line, 1.4, (x, y) => nearLine(line, x, y).d, (x, y) => { const { d, along } = nearLine(line, x, y); return d < 1.4 ? wallTop(HEAD + 3.4, 1.4 - d, along, 'wall') : null; })),
    ...quays.map((ring) => ({ ...inside(ring, 0, paving), deep: { sure: true, at: slab } })),
  ];
  const box = pieces.reduce((b, p) => ({ x0: Math.min(b.x0, p.box.x0 - 3), y0: Math.min(b.y0, p.box.y0 - 8), x1: Math.max(b.x1, p.box.x1 + 3), y1: Math.max(b.y1, p.box.y1 + 3) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
  // What may stand in each square of it: nothing in most. Well inside a piece that is `sure` of itself (a ward's houses, a lawn, a quay), only it is asked, by its `deep`, and nothing under it.
  const across = Math.ceil((box.x1 - box.x0) / SQ), down = Math.ceil((box.y1 - box.y0) / SQ), near = Array.from({ length: across * down }, () => []);
  for (const p of pieces) {
    for (let j = Math.max(0, Math.floor((p.box.y0 - box.y0) / SQ)); j < down && j * SQ + box.y0 < p.box.y1; j++) for (let i = Math.max(0, Math.floor((p.box.x0 - box.x0) / SQ)); i < across && i * SQ + box.x0 < p.box.x1; i++) {
      const off = p.off(box.x0 + (i + 0.5) * SQ, box.y0 + (j + 0.5) * SQ), n = j * across + i;
      // (What's well within a ring always has something there, so nothing after it in the list is ever asked.)
      if (off < SQ * 0.71 && !near[n].at(-1)?.sure) near[n].push(p.deep && off < -SQ * 0.71 - DEEP ? p.deep : p);
    }
  }
  const by = (x, y) => (inBox(box, x, y) ? near[Math.floor((y - box.y0) / SQ) * across + Math.floor((x - box.x0) / SQ)] : null);
  const standing = (x, y) => { const list = by(x, y); if (list) for (let k = 0; k < list.length; k++) { const at = list[k].at(x, y); if (at) return at; } return none; };

  const posts = GATES.flatMap((G) => [-1, 1].map((k) => ({ x: G.x + G.c * 3.4 - G.s * k * 3.4, y: G.y + G.s * 3.4 + G.c * k * 3.4 })));
  /** Its trees, its minarets, the lanterns by its gates, and all that stands about on the quays: the same for every worker. */
  const planted = (X0, Y0, w, h, ISO) => {
    const all = [], put = (what, x, y, up, n = 0) => { const [tall, r] = TALL[what], pics = TREES[what]; all.push({ i: Math.round((x - X0) * U), j: Math.round((y - Y0) * U), up: Math.round(up * ISO * U), h: up, tall, r, px: pics[Math.floor(n * 9973) % pics.length], high: what === 'spire' ? 48 : 0 }); };
    for (const S of sights) {
      for (const [what, u, v] of S.trees?.(S) ?? []) { const [x, y] = inWorld(S, u, v), at = standing(x, y); if (!['plane', 'cypress', 'judas'].includes(what) || at.h < 3) put(what, x, y, at.h, hash(S.k, Math.round(u * 7 + v), 171)); }
      for (const [u, v, n] of S.spires?.(S) ?? []) { const [x, y] = inWorld(S, u, v); put('spire', x, y, 0, (n - 0.5) / 9973); }
    }
    // In the gardens and the parks, whatever grows there; and cypresses thick over the graves.
    for (let b = 0; b * 4.8 < h; b++) for (let a = 0; a * 4.8 < w; a++) {
      const x = X0 + (a + 0.15 + hash(a, b, 71) * 0.7) * 4.8, y = Y0 + (b + 0.15 + hash(a, b, 72) * 0.7) * 4.8, n = hash(a, b, 73), m = hash(a, b, 74), list = by(x, y);
      if (!list?.length || list[0].sight) continue;
      const at = standing(x, y);
      if (at.m === 'garden' && n < 0.5) put(n < 0.06 ? 'judas' : n < 0.18 ? 'cypress' : n < 0.24 ? 'plane' : 'olive', x, y, 0, m);
      else if (at.m === 'grave' && n < 0.8) put('cypress', x, y, 0, m);
      else if (at.m === 'park' && n < 0.34) put(n < 0.05 ? 'judas' : n < 0.17 ? 'plane' : 'cypress', x, y, 0, m);
    }
    const flat = (x, y, up, tall, r, px) => all.push({ i: Math.round((x - X0) * U), j: Math.round((y - Y0) * U), up: Math.round(up * ISO * U), h: up, tall, r, px });
    for (const { x, y } of posts) flat(x, y, 0, 1.4, 1, LANTERN);
    for (const [x, y, up] of plan.flags ?? []) flat(x, y, up, 5, 1, COLOURS);
    const set = (what, x, y) => all.push({ ...GOODS[what], i: Math.round((x - X0) * U), j: Math.round((y - Y0) * U), up: Math.round(HEAD * ISO * U), h: HEAD });
    for (const { what, x, y } of plan.goods ?? []) set(what, x, y);
    for (const line of plan.bollards ?? []) for (let k = 0; k < line.length - 1; k++) {
      const [ax, ay] = line[k], ex = line[k + 1][0] - ax, ey = line[k + 1][1] - ay, long = Math.sqrt(ex * ex + ey * ey), n = Math.max(1, Math.round(long / BERTH));
      for (let m = 0; m <= n; m++) if (m || !k) set('bollard', ax + (ex * m) / n, ay + (ey * m) / n);
    }
    return all.sort((p, q) => p.j - q.j);
  };
  // By night lanterns burn at the gates, at the head of the steps, down the main streets and before each of the mosques, and the two lights for ships.
  const lamps = [
    ...posts.map((p) => ({ ...p, up: 4.4, reach: 9 })), ...stairs.map((s) => ({ x: s.x - s.c * 6, y: s.y - s.s * 6, up: 3.4, reach: 12 })),
    ...sights.flatMap((S) => { const at = (u, v, up, reach) => { const [x, y] = inWorld(S, u, v); return { x, y, up, reach }; }; return S.what === 'seraglio' ? [at(0, S.hv + 2, 4, 13), at(0, 27, 4, 13), at(0, -20, 4, 13)] : S.what === 'light' ? [at(0, 0, 12, 24)] : S.what === 'maiden' ? [at(-1.6, -1, 15, 24)] : S.spires && S.what !== 'mescit' ? [at(0, S.hv + 1.5, 3.4, 14)] : S.what === 'yali' ? [at(0, S.hv - 2, 4, 12)] : []; }),
  ];
  return { standing, open: (x, y) => !by(x, y)?.length, planted, style: STYLE, lamps, keeps: () => false, box };
}
