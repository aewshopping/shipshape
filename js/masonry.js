// How a platform built to raise a battery looks (`Plinth`, bluffs.js): courses of dressed stone with boulders tipped about their foot, flagstones on top, and a stair up at the back. As a bluff is, it's drawn as if
// seen a little from the south: its top lies where it lies on the map, never lifted up the picture, so it hides no ship, and its walls hang down from its edges, the southern ones showing most. One small picture, painted as its
// land is made.

import { joint } from './barbary.js';
import { RAISED } from './config.js';
import { CAST, SX, SY } from './land.js';
import { ART_UNIT as U, canvasOf, hash, paperOf } from './pixels.js';
import { RAMPS } from './palette.js';
import { inRing } from './util.js';

const KERB = 0.95;              // units across the pale stones along its edge
const COURSE = 1.9;             // units of its height to a course of stone
const DARK = [24, 20, 34], ON_SEA = 96, ON_LAND = 118; // its shadow, and how strong it lies on each, of 255
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

/** A boulder's tone at a point among those tipped about its foot, or null: each a lump of flat sides, lit from the upper left. */
function boulder(x, y, near) {
  let best = null;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const a = Math.floor(x / 1.7) + i, b = Math.floor(y / 1.7) + j;
    if (hash(a, b, 91) > near) continue;
    const r = 0.55 + hash(a, b, 92) * 0.5, t = hash(a, b, 95) * 3, dx = x - (a + 0.25 + hash(a, b, 93) * 0.5) * 1.7, dy = y - (b + 0.25 + hash(a, b, 94) * 0.5) * 1.7;
    const p = dx * Math.cos(t) + dy * Math.sin(t), q = dy * Math.cos(t) - dx * Math.sin(t), d = Math.max(Math.abs(p) * 0.85, Math.abs(q), Math.abs(p) * 0.6 + q * 0.75);
    if (d < r) best = Math.max(best ?? 0, 2.6 - ((dx + dy) / r) * 1.1);
  }
  return best;
}

/** A platform painted, standing on land whose chart is `ch`: an area of the land's rock (land.js, `drawArea`), and the `soft` colour of its top for the ground under it, all that's seen of it far out. */
export function paintPlinth(p, ch) {
  const pad = 9, x0 = 2 * Math.floor((p.box.x0 - pad) / 2), y0 = 2 * Math.floor((p.box.y0 - pad) / 2), w = 11 * Math.ceil((p.box.x1 + pad - x0) / 2), h = 11 * Math.ceil((p.box.y1 + pad - y0) / 2);
  const im = new Uint8ClampedArray(w * h * 4), inks = Object.fromEntries([p.of, 'oldrock', 'weed'].map((k) => [k, RAMPS[k].map(rgb)]));
  const { deep, long } = RAISED.plinth, back = -deep / 2, side = long / 2;
  const put = (n, ramp, tone, a = 255) => { const c = Array.isArray(ramp) ? ramp : inks[ramp][Math.max(0, Math.min(inks[ramp].length - 1, Math.round(tone)))]; im.set([...c, a], n * 4); };
  for (let j = 0, n = 0; j < h; j++) for (let i = 0; i < w; i++, n++) {
    const x = x0 + (i + 0.5) / U, y = y0 + (j + 0.5) / U, { d, wide, nx, ny } = p.face(x, y);
    if (d > 0) {
      // Its top: flagstones laid the way it faces, within a kerb of paler ones, and the stair cut down into its back edge.
      const u = (x - p.x) * p.c + (y - p.y) * p.s, v = (y - p.y) * p.c - (x - p.x) * p.s, a = u - back, b = side - 3 - v;
      if (a < 2.6 && b > 0 && b < 7.5) { const step = Math.floor(b / 0.94); put(n, p.of, a > 2.2 || b > 7.1 ? 1 : 4.4 - step * 0.42 - (b - step * 0.94 < 0.2 ? 1 : 0)); } else if (d < KERB) put(n, p.of, joint(v + u, 0.5, 2.2, 9) ? 4 : 5); else if (d < KERB + 0.2) put(n, p.of, 2.6); else put(n, p.of, joint(v, u, 3.4, 2.1) ? 3 : 4 - (hash(Math.floor(v / 3.4), Math.floor(u / 2.1), 57) < 0.12 ? 0.6 : 0));
      continue;
    }
    const f = -d / wide, wet = ch.at(x, y) < 0.02, stone = f < 0.72 || -d > wide + 1.5 ? null : boulder(x, y, 0.95 - Math.max(0, -d - wide) * 0.45);
    if (stone !== null) { put(n, 'oldrock', stone - (f < 0.9 ? 0.4 : 0)); continue; }
    if (f < 1) {
      // Its walls, in courses, each stone's joints broken over the last; the lowest dark with weed where they stand in the sea.
      const { along } = inRing(p.ring, x, y), up = p.high * (1 - f), c = Math.floor(up / COURSE), sun = nx * SX + ny * SY, m = along + (c % 2) * 1.6, k = Math.floor(m / 3.2);
      let tone = 2.3 + sun * 1.5 + (hash(k, c, 41) < 0.25 ? 0.6 : 0);
      if (up - c * COURSE < COURSE * 0.24 || (m - k * 3.2 < 0.2 && hash(k, c, 43) < 0.7)) tone -= 0.9;
      if (up > p.high - 0.9) tone += 0.8;
      put(n, wet && f > 0.8 ? 'weed' : p.of, wet && f > 0.8 ? 1 : tone);
      continue;
    }
    // Its shadow, from the edge whose foot lies as far down the picture as its wall is tall.
    let shade = false;
    for (let z = p.high; z > 1 && !shade; z -= 1.2) for (let t = 0.3; t < z * CAST && !shade; t += 0.4) shade = p.rise(x + SX * t, y + SY * t - (z / p.high) * 2.6) > 0;
    if (shade) put(n, DARK, 0, wet ? ON_SEA : ON_LAND);
  }
  const cv = canvasOf(new Uint32Array(im.buffer), w, h), { cv: plain, g } = paperOf(Math.ceil(w / 2), Math.ceil(h / 2));
  g.drawImage(cv, 0, 0, w / 2, h / 2);
  return { cv, plain, x0, y0, w, h, cx: p.x, cy: p.y, r: Math.hypot(long, deep) / 2 + 5, edge: (x, y) => { const { d, wide } = p.face(x, y); return d + wide + 1.6; }, ring: p.ring, soft: [p.of, 4] };
}
