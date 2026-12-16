// Ship collision volumes: the hull (with stern / side / bow / deck faces)
// and the rigging above it. Coordinates are converted into the ship's local
// frame: x forward, y to starboard, h up.

import { SHIP, HULL, RIGGING } from './config.js';

export function toLocal(ship, x, y) {
  const c = Math.cos(ship.heading);
  const s = Math.sin(ship.heading);
  const dx = x - ship.x;
  const dy = y - ship.y;
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}

/** Half-width of the hull at local x (tapers to a point at the bow). */
function halfWidthAt(lx) {
  const half = SHIP.length / 2;
  let w = SHIP.beam / 2 + 0.5;
  const taper = half * 0.45;
  if (lx > taper) w *= 1 - ((lx - taper) / (half - taper)) * 0.85;
  return w;
}

/** Is a local point inside the hull footprint? */
function insideFootprint(lx, ly) {
  const half = SHIP.length / 2;
  return lx >= -half && lx <= half && Math.abs(ly) <= halfWidthAt(lx);
}

/** Is a world point (x, y, height h) inside the hull? */
export function insideHull(ship, x, y, h = 0) {
  if (h > HULL.top) return false;
  const l = toLocal(ship, x, y);
  return insideFootprint(l.x, l.y);
}

/**
 * Which face of the hull did something travelling from p0 to p1 enter through?
 * p0/p1 are world {x, y, h}. Uses a slab test against the hull's bounding box
 * (good enough to tell the stern, sides, bow and deck apart).
 */
export function entryFace(ship, p0, p1) {
  const a = toLocal(ship, p0.x, p0.y);
  const b = toLocal(ship, p1.x, p1.y);
  const half = SHIP.length / 2;
  const w = SHIP.beam / 2 + 0.5;

  let best = -Infinity;
  let face = 'side';
  const consider = (t, f) => {
    if (t > best) { best = t; face = f; }
  };
  // Stern plane (x = -half) entered from behind.
  if (a.x < -half && b.x > a.x) consider((-half - a.x) / (b.x - a.x), 'stern');
  // Bow (x = +half) entered from ahead.
  if (a.x > half && b.x < a.x) consider((a.x - half) / (a.x - b.x), 'bow');
  // Sides.
  if (Math.abs(a.y) > w && Math.abs(b.y) < Math.abs(a.y)) {
    consider((Math.abs(a.y) - w) / (Math.abs(a.y) - Math.abs(b.y)), 'side');
  }
  // Deck, from above.
  if (p0.h > HULL.top && p1.h < p0.h) consider((p0.h - HULL.top) / (p0.h - p1.h), 'deck');

  if (face === 'side') {
    // Where along the hull did it cross the side?
    const t = Math.max(0, Math.min(1, best));
    const lx = a.x + (b.x - a.x) * t;
    if (lx > half * HULL.bowStart) face = 'bow';
    else if (lx < -half * 0.85) face = 'stern'; // the stern quarter galleries
  }
  return face;
}

/** Is a world point inside the rigging volume? */
export function insideRigging(ship, x, y, h) {
  if (h < RIGGING.hMin || h > RIGGING.hMax) return false;
  const l = toLocal(ship, x, y);
  return l.x >= RIGGING.xMin && l.x <= RIGGING.xMax && Math.abs(l.y) <= RIGGING.halfWidth;
}

// ---------------------------------------------------------------- collisions

/** World-space hull outline of a ship (convex, counter-clockwise in screen space). */
export function hullPolygon(ship) {
  const c = Math.cos(ship.heading);
  const s = Math.sin(ship.heading);
  return HULL.outline.map(([lx, ly]) => ({
    x: ship.x + lx * c - ly * s,
    y: ship.y + lx * s + ly * c,
    lx,
    ly,
  }));
}

function edgeNormals(poly) {
  // Outward normal for each edge, whichever way the polygon winds.
  let cx = 0;
  let cy = 0;
  for (const p of poly) { cx += p.x; cy += p.y; }
  cx /= poly.length;
  cy /= poly.length;
  return poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length];
    let nx = b.y - a.y;
    let ny = -(b.x - a.x);
    const len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;
    if ((a.x - cx) * nx + (a.y - cy) * ny < 0) { nx = -nx; ny = -ny; }
    return { x: nx, y: ny, i };
  });
}

/**
 * Contact between two ship hulls, found by testing each hull's outline
 * vertices against the other (convex) hull. Returns null if they don't touch,
 * otherwise the deepest penetration:
 *   striker / struck: the ship whose vertex pokes into the other's hull,
 *   point: that vertex (world x/y plus its local lx/ly on the striker),
 *   normal: outward normal of the struck edge (world),
 *   depth: penetration depth,
 *   edge: index of the struck edge on the struck ship's outline.
 */
export function hullContact(a, b) {
  const pa = hullPolygon(a);
  const pb = hullPolygon(b);
  let best = null;
  for (const [striker, sp, struck, tp] of [[a, pa, b, pb], [b, pb, a, pa]]) {
    const normals = edgeNormals(tp);
    for (const v of sp) {
      let maxD = -Infinity;
      let edge = -1;
      for (const n of normals) {
        const e = tp[n.i];
        const d = (v.x - e.x) * n.x + (v.y - e.y) * n.y; // signed distance outside this edge
        if (d > maxD) { maxD = d; edge = n.i; }
        if (maxD > 0) break; // outside: not penetrating
      }
      if (maxD >= 0) continue;
      const depth = -maxD;
      if (!best || depth > best.depth) {
        const n = normals[edge];
        best = { striker, struck, point: v, normal: { x: n.x, y: n.y }, depth, edge };
      }
    }
  }
  return best;
}

/**
 * How far two hulls overlap, by separating axes: each hull's outline is
 * convex, so they overlap only if their shadows overlap along every edge's
 * normal of both. Unlike the vertex test in `hullContact`, this also catches
 * hulls crossed like an X, no corner of either inside the other. Returns null
 * if they're clear, otherwise the shortest push that parts them: `depth` along
 * `normal`, a unit vector pointing from b toward a.
 */
export function hullOverlap(a, b) {
  const pa = hullPolygon(a);
  const pb = hullPolygon(b);
  let depth = Infinity;
  let normal = null;
  for (const n of [...edgeNormals(pa), ...edgeNormals(pb)]) {
    let minA = Infinity;
    let maxA = -Infinity;
    let minB = Infinity;
    let maxB = -Infinity;
    for (const p of pa) {
      const d = p.x * n.x + p.y * n.y;
      if (d < minA) minA = d;
      if (d > maxA) maxA = d;
    }
    for (const p of pb) {
      const d = p.x * n.x + p.y * n.y;
      if (d < minB) minB = d;
      if (d > maxB) maxB = d;
    }
    // Parting them along this axis: a goes down it (past b's low end) or up it (past b's high end).
    const down = maxA - minB;
    const up = maxB - minA;
    const o = Math.min(down, up);
    if (o <= 0) return null;
    if (o < depth) {
      depth = o;
      normal = down < up ? { x: -n.x, y: -n.y } : { x: n.x, y: n.y };
    }
  }
  return { depth, normal };
}

/** Classify an edge of the hull outline as stern, side or bow from its local normal. */
export function edgeFace(edgeIndex) {
  const o = HULL.outline;
  const a = o[edgeIndex];
  const b = o[(edgeIndex + 1) % o.length];
  const mx = (a[0] + b[0]) / 2;
  if (mx < -16) return 'stern';
  if (mx > 6) return 'bow';
  return 'side';
}

/** The point on segment a-b nearest to p. */
function nearestOnSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return { x: a.x + dx * t, y: a.y + dy * t };
}

/**
 * The narrowest gap between two hulls, where a man would jump or a grappling
 * iron be thrown: its width (0 where they touch) and the nearest point of each
 * hull, in the world (`pa`, `pb`) and in that ship's own frame (`la`, `lb`).
 */
export function hullGap(a, b) {
  const pa = hullPolygon(a);
  const pb = hullPolygon(b);
  let best = null;
  const tryPair = (v, poly, vOnA) => {
    for (let i = 0; i < poly.length; i++) {
      const q = nearestOnSegment(v, poly[i], poly[(i + 1) % poly.length]);
      const d = Math.hypot(q.x - v.x, q.y - v.y);
      if (!best || d < best.dist) best = vOnA ? { dist: d, pa: v, pb: q } : { dist: d, pa: q, pb: v };
    }
  };
  for (const v of pa) tryPair(v, pb, true);
  for (const v of pb) tryPair(v, pa, false);
  const touching = hullContact(a, b) != null;
  return {
    dist: touching ? 0 : best.dist,
    pa: { x: best.pa.x, y: best.pa.y },
    pb: { x: best.pb.x, y: best.pb.y },
    la: toLocal(a, best.pa.x, best.pa.y),
    lb: toLocal(b, best.pb.x, best.pb.y),
  };
}
