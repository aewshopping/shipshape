// The farms that stand about in the country round a town (`farms` of a port, ports.js), few and far apart: Provence's, of three kinds. A mas, the farmhouse, two floors of rendered stone under round tiles, with its barn built on
// at one end and a lean-to at the other; a bergerie, the sheepfold, long and low and blind, with a walled pen before it; and a pigeonnier, a tall square dovecote with a cottage at its foot. All turn their backs to the mistral and
// look about south, and have a few trees by them. They stand well inland and are only for the look of it: no rule reads any of them. `townArt.js` paints them, in a picture of their own with hardly anything in it.

import { cypress, none, speck } from './barbary.js';
import { ART_UNIT as U, hash } from './pixels.js';
import { olive, pitched, plane, tiled } from './provence.js';
import { boxOf, inBox } from './util.js';

/** Its colours, a ramp for each thing; and the render of a farmhouse, with the tone it's at its palest. */
const STYLE = { of: { wall: 'tufa', stone: 'tufa', roof: 'canal', lane: 'beach' } };
const RENDER = [['ochre', 5], ['beach', 5], ['rosy', 5]];
const SQ_OPEN = 32; // units a side of the squares its surroundings are marked by

/** How far within a box a point lies, `u0` to `u1` along and `v0` to `v1` across. */
const within = (u, v, u0, u1, v0, v1) => Math.min(u - u0, u1 - u, v - v0, v1 - v);
/** A roof of round tiles over walls of rough stone (`pitched`, provence.js), unbroken from its ridge to its eaves. */
const under = (a, half, s, e, h, look, more) => pitched(a, half, s, e, h, 'store', look, { whole: true, ...more });
/** The trodden ground before a door, `long` and `deep`: its edge wanders, and it wears away into the grass. */
const trodden = (u, v, long, deep, k) => (Math.hypot(u / long, v / deep) < 0.8 + Math.sin(u * 0.9 + k) * 0.08 + Math.sin(v * 1.3 - u * 0.5 + k * 2) * 0.09 - speck(u + 40, v + 40) * 0.24 ? { h: 0, m: 'lane', tone: speck(u + 90, v + 90) > 0.93 ? 2 : 3 } : null);

/** The farmhouse: `u` along it from its middle, `v` toward its front. */
function mas(u, v, k) {
  const [ramp, pale] = RENDER[k % RENDER.length];
  let e = within(u, v, -6.6, 6.2, -3.2, 3.2);
  if (e >= 0) {
    if (Math.abs(v + 0.7) < 0.55 && Math.abs(u - 4.6) < 0.6) return { h: 9.6, m: 'stone', r: ramp, tone: pale }; // its chimney
    return { ...under(Math.abs(v), 3.2, u, e, 6.8, 'mas', { u: u + 0.2, k }), face: ramp, pale };
  }
  // The barn at its east end, a step lower and set back a little, and a lean-to for the cart at the other.
  e = within(u, v, 6.2, 13.4, -3.4, 2.4);
  if (e >= 0) return under(Math.abs(v + 0.5), 2.9, u, e, 4.6, 'grange', { u: u - 9.8 });
  e = within(u, v, -10, -6.6, -2.6, 2.2);
  if (e >= 0) return { h: 2.9 + (u + 10) * 0.42, m: 'roof', face: 'tufa', pale: 5, look: 'grange', u: u + 8.3, tone: 3.2 - tiled(v) - (e < 0.2 ? 0.8 : 0), slope: true, whole: true };
  const w = Math.hypot(u + 3.4, v - 8.2);
  if (w < 1.1) return w < 0.55 ? { h: 0.7, m: 'stone', r: 'ink', tone: 0 } : { h: 1.2, m: 'stone', tone: 5 }; // the well
  return trodden(u - 1.5, v - 3.4, 11.5, 6.4, k);
}

/** The sheepfold: a barn with its back to the wind, and its pen before it, shut in by a wall of loose stones with a gap for the gate. */
function bergerie(u, v, k) {
  let e = within(u, v, -9.6, 9.6, -5.6, -0.2);
  if (e >= 0) return under(Math.abs(v + 2.9), 2.7, u, e, 3.9, 'bergerie', { u });
  const wander = Math.sin(u * 0.7 + k) * 0.25 + Math.sin(v * 0.9 + k) * 0.2;
  e = within(u, v, -8.4 + wander, 7.2 + wander, -1, 8 + wander);
  if (e < 0) return null;
  if (e < 0.75 && v > -0.2 && !(Math.abs(u - 2.6) < 1.5 && v > 4)) return { h: 1.5 + hash(Math.floor(u * 1.6), Math.floor(v * 1.6), 5) * 0.35, m: 'stone', tone: 3.4 + hash(Math.floor(u * 2.4), Math.floor(v * 2.4), 6) * 1.6 };
  if (within(u, v, -5.6, -2.4, 4.6, 5.8) >= 0) return within(u, v, -5.3, -2.7, 4.85, 5.55) >= 0 ? { h: 0.6, m: 'stone', r: 'pond', tone: 3 } : { h: 0.9, m: 'stone', tone: 5 }; // the trough
  return { h: 0, m: 'lane', r: 'silt', tone: speck(u + 90, v + 90) > 0.86 ? 2 : 3 };
}

/** The dovecote: a tower with its holes high up in the front, a course of glazed tiles below them that no rat can climb, and a cottage against its west side. */
function pigeonnier(u, v, k) {
  const a = Math.max(Math.abs(u - 2.6), Math.abs(v + 0.4)), [ramp, pale] = RENDER[(k + 1) % RENDER.length];
  if (a <= 2.5) return { h: 12.4 + (2.5 - a) * 0.75, m: 'roof', face: ramp, pale, look: 'colombier', u: u - 2.6, tone: 3.6 - tiled(Math.abs(u - 2.6) > Math.abs(v + 0.4) ? v : u) - (a > 2.3 ? 0.8 : 0), slope: true, whole: true };
  const e = within(u, v, -7.4, 0.1, -2.7, 2.3);
  if (e >= 0) return Math.abs(u + 5.9) < 0.5 && Math.abs(v + 0.9) < 0.5 ? { h: 6.6, m: 'stone', tone: 5 } : under(Math.abs(v + 0.2), 2.5, u, e, 4.2, 'grange', { u: u + 3.7 });
  return trodden(u + 0.6, v - 3, 8, 4.6, k);
}

/** Each kind: what stands at a point of it, how far from its middle it reaches, and the trees by it, `[what, u, v]`. */
const KINDS = {
  mas: { at: mas, reach: 17, trees: [['plane', 4.6, 7.4], ['cypress', -9.4, -6.6], ['cypress', -6.6, -7.2], ['cypress', -3.8, -6.9], ['cypress', -12.2, -5.4], ['olive', 15.4, 5.6]] },
  bergerie: { at: bergerie, reach: 14, trees: [['olive', 11.6, 3.4], ['olive', 10.2, 7.6], ['cypress', -12, -4.6]] },
  pigeonnier: { at: pigeonnier, reach: 13, trees: [['cypress', 7.4, -2.2], ['olive', -9.8, 4.2], ['olive', -7.6, 7.8], ['olive', 7.6, 5.4]] },
};

/** All of them by the `plan` (`{ farms }`, each `{ what, x, y, c, s }`), in the frame of its land: as much as `townArt.js` asks of what stands in a town (`barbary.js`). */
export function townOf({ farms }) {
  const all = farms.map((f, k) => ({ ...f, k, ...KINDS[f.what], box: boxOf([[f.x, f.y]], KINDS[f.what].reach) }));
  const box = boxOf(all.flatMap(({ box: b }) => [[b.x0, b.y0], [b.x1, b.y1]]), 6);
  // The farm in each square, if there's one: they stand too far apart for two.
  const near = new Map(), square = (v) => Math.floor(v / SQ_OPEN);
  for (const f of all) for (let j = square(f.box.y0); j <= square(f.box.y1); j++) for (let i = square(f.box.x0); i <= square(f.box.x1); i++) near.set(j * 4096 + i, f);
  const by = (x, y) => { const f = near.get(square(y) * 4096 + square(x)); return f && inBox(f.box, x, y) ? f : null; };
  const standing = (x, y) => { const f = by(x, y); return f?.at((x - f.x) * f.c + (y - f.y) * f.s, (y - f.y) * f.c - (x - f.x) * f.s, f.k) ?? none; };
  const planted = (X0, Y0, w, h, ISO) => {
    const PLANTS = { plane: [plane, 3.6, 7], olive: [olive, 2, 5], cypress: [cypress, 7, 3] };
    return all.flatMap((f) => f.trees.map(([what, u, v], n) => {
      const [draw, tall, r] = PLANTS[what], x = f.x + u * f.c - v * f.s, y = f.y + u * f.s + v * f.c;
      return { i: Math.round((x - X0) * U), j: Math.round((y - Y0) * U), up: 0, h: 0, tall, r, px: draw((f.k * 5 + n) % (what === 'cypress' ? 3 : 90)) };
    })).sort((p, q) => p.j - q.j);
  };
  return { standing, open: (x, y) => !by(x, y), planted, style: STYLE, lamps: [], keeps: () => false, box };
}
