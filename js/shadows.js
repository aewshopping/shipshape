// Shadows on the sea and the land: the ships', and their boats' and rafts'.
// They're stamped as flat silhouettes in one colour (`SHADE`) on a layer of
// their own, which is multiplied over the map once, so a shadow is whatever it
// falls on, darker (sea, shoal, sand or leaves).

import { SUN, freshContext } from './pixels.js';

// The layer: one canvas, kept, only ever grown, for every caller. `boxes` are the parts of it stamped since it was last
// cleared, in its pixels ([left, top, right, bottom], none lying over another), so only those need clearing and laying.
let layer = null;
let boxes = [];

/** The way shadows fall, a unit long: straight away from the sun. */
const FALL = { x: -SUN.x / Math.hypot(SUN.x, SUN.y), y: -SUN.y / Math.hypot(SUN.x, SUN.y) };

/** How far something `up` units above the water throws its shadow, `k` pixels to a unit. */
export const fallOf = (up, k) => ({ x: FALL.x * up * k, y: FALL.y * up * k });

/**
 * Lay shadows on `ctx` as one block: `stamp(g)` draws them all, in one flat
 * colour, on the layer, each telling where it lies (`shaded`), and that is
 * multiplied over what's beneath, once. So a shadow is no darker where a
 * sail's falls on the hull's or two ships lie alongside. Always one call for
 * everything afloat. Ships far apart are each laid in a box of their own, so
 * the sea between them costs nothing.
 */
export function layShadows(ctx, stamp) {
  const { width: w, height: h } = ctx.canvas;
  const cv = layer ??= freshContext(w, h)?.canvas;
  if (!cv) return; // (no canvas memory: no shadows for now)
  if (cv.width < w || cv.height < h) {
    cv.width = Math.max(cv.width, w);
    cv.height = Math.max(cv.height, h);
    boxes = [];
  }
  const g = cv.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (const [x0, y0, x1, y1] of boxes) g.clearRect(x0, y0, x1 - x0, y1 - y0);
  boxes = [];
  g.setTransform(ctx.getTransform()); // the same frame as the map's, so a ship is placed as she is on it
  stamp(g);
  if (!boxes.length) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'multiply';
  for (const b of boxes) {
    const x = Math.max(0, b[0]);
    const y = Math.max(0, b[1]);
    const bw = Math.min(w, b[2]) - x;
    const bh = Math.min(h, b[3]) - y;
    if (bw > 0 && bh > 0) ctx.drawImage(cv, x, y, bw, bh, x, y, bw, bh);
  }
  ctx.restore();
}

/**
 * Something's been stamped on the layer within `rx` pixels of x and `ry` of y.
 * A box that touches others is made one with them, or what lies in both would
 * be laid twice, and darker.
 */
export function shaded(x, y, rx, ry = rx) {
  let b = [Math.floor(x - rx), Math.floor(y - ry), Math.ceil(x + rx), Math.ceil(y + ry)];
  for (let i = 0; i < boxes.length; i++) {
    const o = boxes[i];
    if (o[0] >= b[2] || o[2] <= b[0] || o[1] >= b[3] || o[3] <= b[1]) continue;
    b = [Math.min(o[0], b[0]), Math.min(o[1], b[1]), Math.max(o[2], b[2]), Math.max(o[3], b[3])];
    boxes.splice(i, 1);
    i = -1; // grown, it may touch one already passed
  }
  boxes.push(b);
}
