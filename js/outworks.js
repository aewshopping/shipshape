// The works that guarded a fortress from the land (`outworks` of a port, ports.js), and those thrown up against it: Gibraltar's, as a plan of 1799 has them. Under the Rock lies the Inundation, a morass flooded and staked so that nobody
// could come at the gate but by a causeway along the beach; the dry ditch before the north wall; the King's, Queen's and Prince's Lines, ledges walled along the Rock's corner; and an old watch tower by the other sea. Then the neutral ground,
// bare but for what's left of the trenches of the great siege; and right across it the Spanish Lines, from a fort on one shore to a fort on the other. They look only to the land and never see the battle, so it's all for show: no
// rule reads any of it, and nobody walks there. `townArt.js` paints it as it does a town, in a picture of its own with little in it.

import { joint, none, offLine, speck } from './barbary.js';
import { wave } from './bluffs.js';
import { rampart } from './knights.js';
import { ART_UNIT as U, hash } from './pixels.js';
import { boxOf, inBox, inRing } from './util.js';

/** Its colours, a ramp for each thing. */
const STYLE = { of: { wall: 'tufa', stone: 'lime', bank: 'garrigue', ditch: 'tufa', water: 'pond', roof: 'tile', path: 'beach', stakes: 'wood' } };
const SQ_OPEN = 4;     // units a side of the squares its empty surroundings are marked by
const FACE = 1.6;      // units through the Spanish Lines' parapet, and...
const BANK = 4.2;      // ...from its face to the foot of the earth heaped up behind it
const MOAT = 3;        // units from its face to the far side of the ditch before it
const REDOUBT = 6.4;   // units from the middle of a redoubt on the Lines to each of its four points
const TRENCH = 1.7;    // units each side of its line that an old trench's bank is spread by now
const FOSSE = 2.6;     // half the breadth of the ditch before the north wall
const TOWER = 3.3;     // units from the middle of the old watch tower to its wall

/** A ring of points with its corners rounded off, as a shore goes. */
const eased = (ring) => ring.flatMap((b, n) => {
  const [a, c, d] = [-1, 1, 2].map((k) => ring[(n + k + ring.length) % ring.length]);
  return [0, 0.25, 0.5, 0.75].map((t) => [0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)));
});

const FELT = 2, NEAR = 3.5; // units between the points at which how far within a ring is worked out beforehand, and how near its line it's reckoned exactly
/** `inRing` for a ring asked about over and over: well away from its line, where nothing hangs on it to a hair, it's read off points worked out once. */
function felt(ring) {
  const b = boxOf(ring, NEAR + FELT), nx = Math.ceil((b.x1 - b.x0) / FELT) + 2, grid = Float32Array.from({ length: nx * (Math.ceil((b.y1 - b.y0) / FELT) + 2) }, (_, k) => inRing(ring, b.x0 + (k % nx) * FELT, b.y0 + Math.floor(k / nx) * FELT).d);
  return (x, y) => {
    if (!inBox(b, x, y)) return { d: -Infinity, along: 0 };
    const p = (x - b.x0) / FELT, q = (y - b.y0) / FELT, i = Math.floor(p), j = Math.floor(q), f = p - i, g = q - j, k = j * nx + i;
    const d = (grid[k] * (1 - f) + grid[k + 1] * f) * (1 - g) + (grid[k + nx] * (1 - f) + grid[k + nx + 1] * f) * g;
    return Math.abs(d) > NEAR ? { d, along: 0 } : inRing(ring, x, y);
  };
}

/** How far along the nearest of `lines` a point lies, how far off it, and on which hand: `v` above 0 to the right of it as it runs. Infinitely far past the end of one, which is cut off square. */
function byLine(lines, x, y) {
  let near = Infinity, v = 0, u = 0, run = 0;
  for (const pts of lines) for (let k = 0; k < pts.length - 1; k++) {
    const [ax, ay] = pts[k], ex = pts[k + 1][0] - ax, ey = pts[k + 1][1] - ay, l = Math.sqrt(ex * ex + ey * ey), s = ((x - ax) * ex + (y - ay) * ey) / (l * l), t = Math.max(0, Math.min(1, s)), past = (!k && s < 0) || (k === pts.length - 2 && s > 1), dx = x - ax - ex * t, dy = y - ay - ey * t, d = Math.sqrt(dx * dx + dy * dy);
    if (d < near && !past) { near = d; v = ex * dy - ey * dx < 0 ? -d : d; u = run + t * l; }
    run += l;
  }
  return { u, v, d: near };
}

/** A little barrack, `u`, `v` from its middle: a roof of red tiles on pale walls. */
function barrack(u, v, hu, hv) {
  const e = Math.min(hu - Math.abs(u), hv - Math.abs(v));
  return e < 0 ? null : e < 0.4 ? { h: 3, m: 'stone', r: 'beach', tone: 5, look: 'house', k: 3 } : { h: 3.2 + (hv - Math.abs(v)) * 0.5, m: 'roof', tone: 3 - (joint(u + 90, v + 90, 1.9, 1.05) ? 0.7 : 0), slope: true };
}

/** One of the forts at the ends of the Lines: a thick wall with openings for guns, and a barrack and a magazine in its yard. */
function fort({ within, middle: [mx, my] }, x, y) {
  const { d, along } = within(x, y);
  if (d < 0) return d > -MOAT ? { h: 0, m: 'ditch', tone: d > -1 ? 1 : 2 } : null;
  if (d < 3.2) return { ...rampart(5.6, d, along), r: 'tufa' };
  return barrack(x - mx, y - my + 2.6, 6.4, 2.4) ?? barrack(x - mx + 1, y - my - 5, 2.2, 1.7) ?? { h: 0.6, m: 'path', tone: speck(x, y) > 0.95 ? 2 : 3 };
}

/** The Lines themselves: the parapet, the earth behind it and the ditch before; and the two redoubts astride them. */
function lines({ walls, redoubts }, x, y) {
  for (const [a, b] of redoubts) {
    const e = REDOUBT - Math.abs(x - a) - Math.abs(y - b);
    if (e > 0) return e < 1.8 ? { h: 5, m: 'wall', tone: 5 } : { h: 3.6, m: 'path', tone: 3 };
    if (e > -2.6) return { h: 0, m: 'ditch', tone: 2 };
  }
  const { u, v, d } = byLine(walls, x, y);
  if (v >= 0) return d < MOAT ? { h: 0, m: 'ditch', tone: d > MOAT - 0.4 ? 3 : 1.6 } : null;
  if (d < FACE) return { h: d < 0.8 ? 4.6 : 4.2, m: 'wall', tone: joint(u, d, 3.4, 9) ? 3 : 5 };
  return d < BANK ? { h: 3.4 * (1 - (d - FACE) / (BANK - FACE)), m: 'bank', tone: 2, slope: true } : null;
}

/** What's left of the trenches of the siege: long banks, slumped and grown over, with a hollow on the side they were dug from. */
function trench(runs, x, y) {
  const { u, v, d } = byLine(runs, x, y), w = TRENCH * (1 + wave(u / 7, 5) * 0.35), h = 0.75 + wave(u / 11, 6) * 0.45;
  if (d < w && h > 0.2) return { h: h * (1 - (d / w) ** 2), m: 'bank', tone: 2.2, slope: true };
  return v > 0 && d < w + 1 && h > 0.45 ? { h: 0, m: 'ditch', r: 'garrigue', tone: 1 } : null;
}

/** The Inundation: still, muddy water as deep as a man, reeds here and there about its edge, with rows of stakes standing in it. */
function flood({ within, stakes }, x, y) {
  const { d: in_, along } = within(x, y), d = in_ + wave(along / 6, 9) * 0.9 + wave(along / 1.9, 10) * 0.3;
  if (d < -1.5) return null;
  if (d < 0.9 && wave(along / 8, 12) > 0.25 && hash(Math.floor(x * 5.5), Math.floor(y * 2.2), 14) < 0.3) return { h: 1.2, m: 'bank', r: 'reed', tone: 1 + speck(x, y) * 2.5 };
  if (d < 0) return d > -0.7 - wave(along / 4, 11) * 0.7 ? { h: 0, m: 'bank', r: 'silt', tone: d > -0.4 ? 1.6 : 3 } : null;
  const s = byLine(stakes, x, y);
  if (s.d < 0.16) return ((s.u % 0.9) + 0.9) % 0.9 < 0.45 ? { h: 1.5, m: 'stakes', tone: 2 } : { h: 0, m: 'water', tone: 0 };
  // (A few glints on it, and darker toward the middle.)
  const deep = d - 4 - wave(x / 8, 8) * 2 - wave(y / 6, 13) * 1.6;
  return { h: 0, m: 'water', tone: hash(Math.floor(x * 1.4), Math.floor(y * 5.5), 17) > 0.985 ? 3.6 : deep > 1 || (deep > 0 && (Math.floor(x * 5.5) + Math.floor(y * 5.5)) % 2) ? 1 : 2 };
}

/** The dry ditch before the north wall, its far side faced with stone, and the bridge over it to the gate. */
function fosse({ line, bridge }, x, y) {
  const { u, v, d } = byLine([line], x, y), across = Math.abs(x - bridge[0]);
  if (across < 2.2 && Math.abs(v) < FOSSE + 0.6) return across > 1.8 ? { h: 1.2, m: 'stakes', tone: 3 } : { h: 0.3, m: 'stakes', tone: ((y * 1.8) % 1 + 1) % 1 < 0.25 ? 2 : 3.4 };
  if (d > FOSSE) return null;
  if (v < 0.9 - FOSSE) return { h: 0, m: 'stone', tone: joint(u, v + 9, 2.4, 0.5) ? 1 : 2 }; // (its far side, looked at slantwise)
  return { h: 0, m: 'ditch', tone: v < 1.6 - FOSSE ? 0 : v > FOSSE - 0.4 ? 3 : 1 };
}

/** The old watch tower the Moors or the Spaniards left: round, plain and battlemented, on a knoll of its own. */
function tower([a, b], x, y) {
  const d = Math.hypot(x - a, y - b);
  if (d < TOWER) return { h: d < TOWER - 0.8 ? 10.6 : Math.floor(Math.atan2(y - b, x - a) * 2.6 + 20) % 2 ? 12.4 : 11.4, m: 'stone', tone: d < TOWER - 0.8 ? 3 : 5 };
  return d < TOWER + 1.8 ? { h: (TOWER + 1.8 - d) * 0.9, m: 'stone', tone: 2.6, slope: true } : null;
}

/** A ledge walled along the side of the Rock: a trodden way with a breast-high wall on its outer edge, cut for guns. */
function ledge(runs, x, y) {
  const { u, v, d } = byLine(runs, x, y);
  if (v < 0) return d < 0.9 ? { h: 2.6, m: 'stone', tone: 4 } : null;
  if (d < 0.7) return { h: ((u % 7) + 7) % 7 < 1.2 ? 1.6 : 2.8, m: 'stone', tone: 5 };
  return d < 3 ? { h: 0.6, m: 'path', tone: speck(x, y) > 0.95 ? 2 : 3 } : null;
}

/** A palisade: stakes close together, with a rail along them. */
const paling = (runs, x, y) => { const { u, d } = byLine(runs, x, y); return d < 0.2 ? { h: ((u % 0.75) + 0.75) % 0.75 < 0.42 ? 2 : 1.3, m: 'stakes', tone: 2.4 } : null; };

/** Where guns stand along the inside of a ring of walls, `deep` in from its face, one to every `every` units of it from `first`, on those sides that `faces(nx, ny)` picks by the way in from them. */
export function gunsAlong(ring, faces, every, first, deep) {
  const out = [], middle = ring.reduce(([a, b], [x, y]) => [a + x / ring.length, b + y / ring.length], [0, 0]);
  let run = 0;
  ring.forEach(([ax, ay], k) => {
    const [bx, by] = ring[(k + 1) % ring.length], l = Math.hypot(bx - ax, by - ay), ex = (bx - ax) / l, ey = (by - ay) / l, side = (middle[0] - ax) * -ey + (middle[1] - ay) * ex < 0 ? -1 : 1, nx = -ey * side, ny = ex * side;
    if (faces(nx, ny)) for (let n = Math.ceil((run + 2 - first) / every); n * every + first < run + l - 2; n++) { const s = n * every + first - run; out.push([ax + ex * s + nx * deep, ay + ey * s + ny * deep]); }
    run += l;
  });
  return out;
}

/** A garrison gun on its truck carriage as it's seen on a wall, its muzzle down the picture (`way` 1) or up it (-1): iron on brown wood, by its pixels. */
const GUN = { '-1': [' ii ', ' ii ', ' ii ', ' ii ', 'wIIw', 'wiiw', 'wiiw', 'k  k'], 1: ['k  k', 'wiiw', 'wiiw', 'wIIw', ' ii ', ' ii ', ' ii ', ' kk '] };
const METAL = { i: ['iron', 1], I: ['iron', 3], w: ['wood', 2], k: ['ink', 0] };
const GUNS = Object.fromEntries(Object.entries(GUN).map(([way, rows]) => [way, rows.flatMap((row, j) => [...row].flatMap((c, i) => (METAL[c] ? [[i - 2, j - 6, ...METAL[c]]] : [])))]));
/** One of them for a town's painter to stamp (`planted`), `x`, `y` in the frame of its picture and `h` up. */
export const gunAt = (x, y, h, ISO, way) => ({ i: Math.round(x * U), j: Math.round(y * U), up: Math.round(h * ISO * U), h, tall: 0.7, r: 2, px: GUNS[way] });

/** All of it by the `plan`, in the frame of its land: as much as `townArt.js` asks of what stands in a town (`barbary.js`). */
export function townOf(works) {
  const lake = eased(works.flood.ring);
  const plan = { ...works, flood: { ...works.flood, within: felt(lake) }, forts: works.forts.map((f) => ({ ...f, within: felt(f.ring) })) };
  // Each piece with the box it lies in, how far off it a point is, near enough, and what stands there: the first that has anything at a point has it.
  const about = (pts, pad, off, at) => ({ box: boxOf(pts, pad), off: (x, y) => off(x, y) - pad, at });
  const along = (runs, pad, at) => about(runs.flat(), pad, (x, y) => offLine(runs, x, y), at), inside = (ring, pad, at) => about(ring, pad, (x, y) => -inRing(ring, x, y).d, at), round = ([a, b], pad, at) => about([[a, b]], pad, (x, y) => Math.hypot(x - a, y - b), at);
  const pieces = [
    ...plan.guards.map(([a, b]) => round([a, b], 4, (x, y) => barrack(x - a, y - b, 3, 1.9))),
    ...plan.paling.map((run) => along([run], 0.3, (x, y) => paling([run], x, y))),
    ...plan.forts.map((f) => inside(f.ring, MOAT, (x, y) => fort(f, x, y))),
    ...plan.lines.redoubts.map((at) => round(at, REDOUBT + 2.6, (x, y) => lines(plan.lines, x, y))),
    along(plan.lines.walls, BANK, (x, y) => lines(plan.lines, x, y)),
    inside(lake, 1.5, (x, y) => flood(plan.flood, x, y)),
    along([plan.fosse.line], FOSSE + 0.6, (x, y) => fosse(plan.fosse, x, y)),
    round(plan.tower, TOWER + 1.8, (x, y) => tower(plan.tower, x, y)),
    ...plan.ledges.map((run) => along([run], 3, (x, y) => ledge([run], x, y))),
    // (The road to Spain runs through the trenches.)
    ...plan.trenches.map((run) => along([run], TRENCH * 1.35 + 1, (x, y) => { const at = trench([run], x, y); return at && offLine([plan.road], x, y) < 4 ? null : at; })),
  ];
  const box = pieces.reduce((b, p) => ({ x0: Math.min(b.x0, p.box.x0 - 3), y0: Math.min(b.y0, p.box.y0 - 6), x1: Math.max(b.x1, p.box.x1 + 3), y1: Math.max(b.y1, p.box.y1 + 3) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
  // What may stand in each square of it: nothing in most, as nearly all of the picture is bare ground.
  const across = Math.ceil((box.x1 - box.x0) / SQ_OPEN), down = Math.ceil((box.y1 - box.y0) / SQ_OPEN), near = Array.from({ length: across * down }, () => []);
  for (const p of pieces) for (let j = Math.floor((p.box.y0 - box.y0) / SQ_OPEN); j < down && j * SQ_OPEN + box.y0 < p.box.y1; j++) for (let i = Math.floor((p.box.x0 - box.x0) / SQ_OPEN); i < across && i * SQ_OPEN + box.x0 < p.box.x1; i++) {
    if (p.off(box.x0 + (i + 0.5) * SQ_OPEN, box.y0 + (j + 0.5) * SQ_OPEN) < SQ_OPEN * 0.71) near[j * across + i].push(p);
  }
  const by = (x, y) => (inBox(box, x, y) ? near[Math.floor((y - box.y0) / SQ_OPEN) * across + Math.floor((x - box.x0) / SQ_OPEN)] : null);
  const standing = (x, y) => { for (const p of by(x, y) ?? []) { const at = p.at(x, y); if (at) return at; } return none; };
  /** The guns on the forts, one to each opening of the walls that look south to the Rock. */
  const planted = (X0, Y0, w, h, ISO) => plan.forts.flatMap(({ ring }) => gunsAlong(ring, (nx, ny) => ny < -0.4, 8.5, 0.6, 2.4)).map(([x, y]) => gunAt(x - X0, y - Y0, 4.9, ISO, 1)).sort((p, q) => p.j - q.j);
  return { standing, open: (x, y) => !by(x, y)?.length, planted, style: STYLE, lamps: [], keeps: () => false, box };
}
