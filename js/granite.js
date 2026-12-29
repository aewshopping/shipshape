// A rocky tropic shore: ledges and low headlands of the island's own pale granite at the water's edge, stepped up from it, wet and
// dark where the sea washes them, with broken blocks heaped at the foot. Only for the look of it: where the rock lies is the
// chart's (`rockOf`). (Seen close up: lab/granite.html.)

import { ART_UNIT as U, hash } from './pixels.js';
import { AWASH, SKERRIES, fbm } from './chart.js';
import { onRelight } from './palette.js';
import { Sprite, bakeSolid, coarse, dither } from './land.js';
import { outline, ring } from './desert.js';

const SX = -0.6, SY = -0.8; // toward the sun, as land.js has it
const PATCH = 384;          // pixels of art a side of the patch of granite every ledge is filled from...
const FACE = 96;            // ...and of the one its faces are, which are all alike
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** How a ledge lies on the one below it: how far inside that one's edge it begins, how ragged (units), and how high it stands (pixels of art of its face). */
const LEDGES = [{ from: 0, ragged: 1.4, face: 0 }, { from: 1.6, ragged: 2.4, face: 3 }, { from: 5.5, ragged: 5, face: 4 }, { from: 10.5, ragged: 6, face: 4 }];
const BREADTH = 7;          // units from the edge of a rock to its middle, near enough
const WET = 0.045;          // the chart's height up to which the sea keeps the rock dark

/** The rocks painted this way, by name: its own colours, its three kinds of speck (each a ramp, its tone lit and dark) and their shares, and how many joints split it. */
const ROCKS = {
  granite: { specks: [0.035, 0.07, 0.985], pink: 'felds', joints: 26, spots: 0.74, lichen: 'lichen' },
  // (White limestone: pitted, not speckled with crystals, and split every way by the rain.)
  lime: { specks: [0.05, 0.075, 0.99], pink: 'limeBed', joints: 44, spots: 0.79, lichen: 'lichen' },
};
let patches = new Map(), kits = new Map();
onRelight(() => { patches = new Map(); kits = new Map(); });

/** The patches the ledges are filled from, dry, wet and the faces between, each with a plainer one for further out. */
export function rockFills(rock = 'granite') {
  if (patches.has(rock)) return patches.get(rock);
  const R = ROCKS[rock];
  const cells = 7, D = (p, q) => ring((p * cells) / PATCH, (q * cells) / PATCH, cells, 190, 3), e = 0.8 * U;
  const wrap = (v) => ((v % PATCH) + PATCH) % PATCH;
  // Two sets of straight joints across it, each pixel of one dark and the one behind it lit.
  const joint = new Int8Array(PATCH * PATCH);
  for (let n = 0; n < R.joints; n++) {
    const a = 0.35 + (n % 2) * (Math.PI / 2) + (hash(n, 0, 210) - 0.5) * 0.25;
    let x = hash(n, 1, 211) * PATCH, y = hash(n, 2, 212) * PATCH, way = a;
    for (let s = 0, len = (8 + hash(n, 3, 213) * 20) * U; s < len; s++) {
      if (s % 17 === 0) way = a + (hash(n, s, 214) - 0.5) * 0.35;
      x += Math.cos(way); y += Math.sin(way);
      const at = (i, j) => wrap(Math.floor(j)) * PATCH + wrap(Math.floor(i));
      joint[at(x, y)] = -1;
      if (!joint[at(x - SX, y - SY)]) joint[at(x - SX, y - SY)] = 1;
    }
  }
  const tone = (x, y) => {
    const slope = (D(x + SX * e, y + SY * e) - D(x - SX * e, y - SY * e)) * 9;
    // (A line of dither only where one tone meets the next.)
    return 3 + (slope > 0.38 ? 1 : slope > 0.3 ? 0.5 : slope > -0.34 ? 0 : slope > -0.42 ? -0.5 : -1);
  };
  const paint = (n, k, put) => {
    const sp = new Sprite(n, n, 0, 0);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const [ramp, t] = put(i, j, tone((i + 0.5) * k, (j + 0.5) * k));
      sp.set(i, j, ramp, dither(clamp(t, 0, 5), i, j));
    }
    return sp.done().cv;
  };
  const dry = (i, j, t) => {
    const s = joint[j * PATCH + i], c = hash(i, j, 192);
    if (s) return [rock, s < 0 ? 0 : Math.max(t, 4)];
    if (c < R.specks[0]) return [rock, t - 2];                  // mica
    if (c < R.specks[1]) return [R.pink, t > 3 ? 2 : 1];              // feldspar
    if (c > R.specks[2]) return [rock, 5];                      // quartz
    if (ring((i * 40) / PATCH, (j * 40) / PATCH, 40, 193, 2) > R.spots && hash(i >> 1, j >> 1, 194) > 0.4) return [R.lichen, hash(i, j, 195) > 0.6 ? 2 : 1];
    return [rock, t];
  };
  const wet = (i, j, t) => {
    if (joint[j * PATCH + i] < 0) return ['reef', 0];
    if (ring((i * 30) / PATCH, (j * 30) / PATCH, 30, 197, 2) > 0.66 && hash(i, j, 196) > 0.3) return ['weed', hash(i, j, 198) > 0.6 ? 2 : 1]; // weed on it
    return [rock, t > 3 ? 1 : 0.5];
  };
  // A face: dark, split from top to bottom, a paler block here and there.
  const face = (i, j) => [rock, (hash(i, 0, 199) > 0.8 ? 0 : 1) + (hash(Math.floor(i / 5), 1, 199) > 0.7 ? 1 : 0)];
  const of = (put, plain, n = PATCH) => ({ cv: paint(n, 1, put), plain: paint(n / 2, 2, plain) });
  patches.set(rock, { dry: of(dry, (i, j, t) => [rock, t]), wet: of(wet, (i, j, t) => [rock, t > 3 ? 1 : 0.5]), face: of(face, () => [rock, 1], FACE) });
  return patches.get(rock);
}

/** A block of granite `r` units across the middle and `hgt` high, its corners worn round, split by a joint or two; `wet`, dark where the sea washes it, and a `stack` standing alone in it. */
function bakeBlock(rock, r, seed, hgt, wet = false, stack = false) {
  const R = r * U, n = 6 + Math.floor(hash(seed, 9, 331) * 3), turn = hash(seed, 7, 331) * 6, long = 0.85 + hash(seed, 8, 331) * 0.3;
  const verts = Array.from({ length: n }, (_, k) => {
    const a = turn + ((k + hash(seed, k, 331) * 0.5) / n) * Math.PI * 2, d = stack ? 0.62 + hash(seed, k, 332) * 0.46 : 0.78 + hash(seed, k, 332) * 0.26;
    return [Math.cos(a) * R * d * long, Math.sin(a) * R * 0.75 * d];
  });
  const inside = (x, y) => {
    let c = false;
    for (let a = 0, b = n - 1; a < n; b = a++) {
      const [xa, ya] = verts[a], [xb, yb] = verts[b];
      if ((ya > y) !== (yb > y) && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) c = !c;
    }
    return c;
  };
  const a = hash(seed, 1, 334) * Math.PI, off = (hash(seed, 1, 335) - 0.5) * R * 0.7;
  const split = (x, y) => (r > 1.8 && (stack || hash(seed, 2, 335) > 0.5) ? y * 1.3 * Math.cos(a) - x * Math.sin(a) - off : 99);
  const sp = bakeSolid(2 * R + 4, 2 * R + 4, hgt, inside,
    (sp, i, j, dx, dy) => {
      const v = split(dx, dy);
      if (Math.abs(v) < 0.55) return sp.set(i, j, rock, 1);
      // Worn round: lit along the edges toward the sun, dimmer down those away from it.
      const sun = !inside(dx + SX * 2.4, dy + SY * 2.4) ? 1 : !inside(dx - SX * 2.4, dy - SY * 2.4) ? -1 : 0;
      const c = hash(i, j, seed + 338);
      if (!wet && c > 0.95) return sp.set(i, j, ROCKS[rock].pink, 1);
      if (!wet && fbm(i / 5, j / 5, seed + 339, 2) > 0.76) return sp.set(i, j, ROCKS[rock].lichen, 2);
      sp.set(i, j, rock, (wet ? 2 : 4) + (v > 0 && v < 90 ? (stack ? -1 : -0.5) : 0) + sun - (c < 0.06 ? 1 : 0));
    },
    (sp, i, j, dx, dy, f) => {
      const side = dx < -R * 0.35 ? 1 : dx > R * 0.35 ? -1 : 0;
      if (f < 0.28) return sp.set(i, j, wet ? 'reef' : rock, wet ? 1 : 0.6); // its foot, dark
      sp.set(i, j, rock, clamp((wet ? 1 : 1.7) + side + (hash(Math.floor((dx + 60) / 3), seed, 337) > 0.7 ? -0.7 : 0), 0, 3));
    });
  sp.radius = r;
  return sp;
}

/** The blocks that lie on it and at its foot, and those standing in the sea, painted at first need. */
export function blocks(rock = 'granite') {
  if (kits.has(rock)) return kits.get(rock);
  const dry = Array.from({ length: 12 }, (_, k) => bakeBlock(rock, 0.9 + (k % 6) * 0.55, k * 17 + 5, 1 + (k % 6) * 0.75));
  const washed = Array.from({ length: 8 }, (_, k) => bakeBlock(rock, 0.9 + (k % 4) * 0.55, k * 19 + 7, 0.8 + (k % 4) * 0.5, true));
  const awash = AWASH.map((a, k) => bakeBlock(rock, a.r * 1.15, k * 7 + 67, a.hgt, true));
  const skerries = SKERRIES.map((a, k) => bakeBlock(rock, a.r, k * 5 + 89, a.hgt * 1.5, false, true));
  kits.set(rock, { dry, washed, awash, skerries, sheets: [...dry, ...washed, ...awash, ...skerries] });
  return kits.get(rock);
}

/** The bytes of its patches and blocks, those painted. */
export const graniteBytes = () => patches.size * (PATCH * PATCH * 2 + FACE * FACE) * 5 + [...kits.values()].flatMap((k) => k.sheets).reduce((s, sp) => s + (sp.w * sp.h + sp.shadow.w * sp.shadow.h) * 4, 0);

/** Every ledge and headland of rock at the shore in the box `B` of the chart, each its shapes, one ledge upon another, and what each is filled with (`layers`). */
export function graniteShore(survey, ch, B, rock = 'granite') {
  return (survey.recipe.outcrops ?? []).filter((o) => o.x > B.minX - 20 && o.x < B.maxX + 20 && o.y > B.minY - 20 && o.y < B.maxY + 20).map((o) => {
    const M = o.rx * 1.4, rocky = survey.rockyNear(o.x, o.y, M + 12), deep = (x, y) => rocky(x, y) * BREADTH; // (the same for every rock, as where two meet each draws its share of both)
    // How far inside a ledge's edge a point lies: from the rock's own edge, and up from the water.
    // (`k` numbers the points `outline` asks after, alike for every ledge of the rock, so each is only looked into once.)
    let known = [];
    const lies = (x, y, k) => (k === undefined ? deep(x, y) : (known[k] ??= deep(x, y)));
    const inner = (from) => (x, y, k) => Math.min((ch.at(x, y) - 0.008) * 14 - (from > 2 ? from * 0.22 : 0), lies(x, y, k) - from);
    const edgeOf = ({ from, ragged }, k) => { const deepIn = inner(from); return (x, y) => deepIn(x, y) + (coarse(x, y, 1.6 + k, 371 + k) - 0.5) * ragged; };
    const edge = edgeOf(LEDGES[0], 0);
    let ax = Infinity, ay = Infinity, bx = -Infinity, by = -Infinity;
    for (let y = o.y - M; y <= o.y + M; y++) for (let x = o.x - M; x <= o.x + M; x++) {
      if (edge(x, y) <= -0.7) continue;
      ax = Math.min(ax, x - 1); bx = Math.max(bx, x + 1); ay = Math.min(ay, y - 1); by = Math.max(by, y + 1);
    }
    if (ax > bx) return null; // wholly under water
    ax = 2 * Math.floor(ax / 2); ay = 2 * Math.floor(ay / 2); // (whole pixels of art, so the patch lies alike under all of them)
    const w = 2 * Math.ceil(((bx - ax) * U) / 2), h = 2 * Math.ceil(((by - ay) * U) / 2), layers = [];
    let held = 0, left = LEDGES.length + 1;
    const shape = (edge, inner, ragged) => { // (its edge wanders no further than half of `ragged`, and a little for what lies between the points felt)
      let kept = null;
      return () => {
        if (kept) return kept.path();
        kept = outline(edge, inner, ax, ay, w, h, ragged / 2 + 0.4);
        held += kept.bytes;
        if (!--left) known = []; // (all of them worked out)
        return kept.path();
      };
    };
    LEDGES.forEach((L, k) => {
      const path = shape(edgeOf(L, k), inner(L.from), L.ragged);
      // Each face lies down the screen from its ledge, and a lit edge along the side toward the sun.
      for (let f = L.face; f > 0; f--) layers.push({ path, fill: () => rockFills(rock).face, by: [1, f] });
      layers.push({ path, fill: () => (k ? rockFills(rock).dry : rockFills(rock).wet), by: [0, k ? -1 : 0] });
    });
    // What the sea keeps wet of the lowest ledge is only its rim: above that it's dry.
    const above = (x, y) => {
      const up = (ch.at(x, y) - WET + (coarse(x, y, 2.2, 377) - 0.5) * 0.03) * 60;
      return up > 0 ? Math.min(edge(x, y), up) : up; // (only which side of it a point lies is asked)
    };
    layers.splice(1, 0, { path: shape(above, (x, y, k) => Math.min(inner(0)(x, y, k), (ch.at(x, y) - WET) * 60), 1.8), fill: () => rockFills(rock).dry, by: [0, 0] });
    return { x0: ax, y0: ay, w, h, edge, cx: o.x, cy: o.y, r: M, phase: [(((ax * U) % PATCH) + PATCH) % PATCH, (((ay * U) % PATCH) + PATCH) % PATCH], soft: [rock, 3], path: layers[0].path, layers, held: () => held };
  }).filter(Boolean);
}

/** What stands on it: blocks in heaps toward the water, fewer the higher, and a bush in a crack here and there. */
export function plantGranite({ survey, ch, areas, sprites: { bushes } }, put, rock = 'granite') {
  const { dry, washed } = blocks(rock), seed = survey.recipe.grain ?? survey.recipe.dunes ?? survey.recipe.paint.jungle; // (a mainland's has none of its own)
  survey.scatter(3, seed + 11, (x, y, f, n) => {
    const a = areas.find((k) => k.layers && Math.hypot(x - k.cx, y - k.cy) < k.r && k.edge(x, y) > 0.3);
    if (!a) return;
    const h = ch.at(x, y), low = h < WET + 0.02;
    const heap = fbm(x / 9, y / 9, seed + 12, 2) - 0.46, big = clamp(Math.floor(heap * 20 + (f - 0.5) * 3 + (low ? 1 : 0)), 0, low ? 3 : 5);
    if (f < (low ? (heap > 0 ? 0.62 : 0.2) : heap > 0.06 ? 0.34 : 0.04)) put(x, y, low ? washed[big + (n % 2) * 4] : dry[big + (n % 2) * 6]);
    else if (a.edge(x, y) > 5 && f > 0.94) put(x, y, bushes[n % 2]);
  });
}
