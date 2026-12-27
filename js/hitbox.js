// Ship collision volumes: the hull (with stern / side / bow / deck faces)
// and the rigging above it. Coordinates are converted into the ship's local
// frame: x forward, y to starboard, h up.


export function toLocal(ship, x, y) {
  const c = Math.cos(ship.heading);
  const s = Math.sin(ship.heading);
  const dx = x - ship.x;
  const dy = y - ship.y;
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}

/** Half-width of her hull (`plan`) at local x (tapers to a point at the bow). */
function halfWidthAt(plan, lx) {
  const half = plan.length / 2;
  let w = plan.beam / 2 + 0.5;
  if (plan.fort) return w - 0.5; // a battery's corners are square
  const taper = half * 0.45;
  if (lx > taper) w *= 1 - ((lx - taper) / (half - taper)) * 0.85;
  return w;
}

/** Is a local point inside her hull's footprint? */
function insideFootprint(plan, lx, ly) {
  if (plan.splay) return plan.covers(lx, ly); // a bastion is no box
  const half = plan.length / 2;
  return lx >= -half && lx <= half && Math.abs(ly) <= halfWidthAt(plan, lx);
}

/**
 * Whether a ball at (x, y) is too far from her to strike hull or rigging: a cheap test, before the exact ones.
 * Her plan's `shotReach` is how far her footprint (as `insideFootprint` judges it) or her rigging reaches.
 */
export function beyondShot(ship, x, y) {
  const dx = x - ship.x;
  const dy = y - ship.y;
  const r = ship.plan.shotReach;
  return dx * dx + dy * dy > r * r;
}

/** Is a world point (x, y, height h) inside the hull? */
export function insideHull(ship, x, y, h = 0) {
  const plan = ship.plan;
  if (h > plan.top + (ship.stand ?? 0)) return false;
  const l = toLocal(ship, x, y);
  return insideFootprint(plan, l.x, l.y);
}

/**
 * Which face of the hull did something travelling from p0 to p1 enter through?
 * p0/p1 are world {x, y, h}. Uses a slab test against the hull's bounding box
 * (good enough to tell the stern, sides, bow and deck apart).
 */
export function entryFace(ship, p0, p1) {
  const a = toLocal(ship, p0.x, p0.y);
  const b = toLocal(ship, p1.x, p1.y);
  const plan = ship.plan;
  const half = plan.length / 2;
  const w = plan.beam / 2 + 0.5;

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
  const top = plan.top + (ship.stand ?? 0);
  if (p0.h > top && p1.h < p0.h) consider((p0.h - top) / (p0.h - p1.h), 'deck');

  if (plan.fort) {
    // Behind the end of its side walls, a battery is as open as at the back.
    return face === 'deck' ? face : plan.entry(a.x, a.y, b.x - a.x, b.y - a.y).face;
  }
  if (face === 'side') {
    // Where along the hull did it cross the side?
    const t = Math.max(0, Math.min(1, best));
    const lx = a.x + (b.x - a.x) * t;
    if (lx > half * plan.bowStart) face = 'bow';
    else if (lx < -half * 0.85) face = 'stern'; // the stern quarter galleries
  }
  return face;
}

/** Is a world point inside the rigging volume? */
export function insideRigging(ship, x, y, h) {
  const rig = ship.plan.rigging;
  if (h < rig.hMin || h > rig.hMax) return false;
  const l = toLocal(ship, x, y);
  return l.x >= rig.xMin && l.x <= rig.xMax && Math.abs(l.y) <= rig.halfWidth;
}

// ---------------------------------------------------------------- collisions

/**
 * Whether two hulls are further apart than `gap` at their nearest, judged
 * cheaply by their middles alone (each plan's `radius` is how far her furthest
 * corner lies from her middle): true only when they certainly are.
 */
export function hullsApart(a, b, gap = 0) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const far = a.plan.radius + b.plan.radius + gap;
  return dx * dx + dy * dy > far * far;
}

/**
 * Her hull outline in the world and the outward normal of each edge, worked out
 * once for wherever she lies and kept on her until she moves or turns (many
 * pairs of ships ask for it each step). Callers must not change it.
 */
function hullShape(ship) {
  const k = ship.hullCache;
  if (k && k.x === ship.x && k.y === ship.y && k.h === ship.heading) return k;
  const c = Math.cos(ship.heading);
  const s = Math.sin(ship.heading);
  const poly = ship.plan.outline.map(([lx, ly]) => ({
    x: ship.x + lx * c - ly * s,
    y: ship.y + lx * s + ly * c,
    lx,
    ly,
  }));
  const shape = { x: ship.x, y: ship.y, h: ship.heading, poly, normals: edgeNormals(poly) };
  ship.hullCache = shape;
  return shape;
}

/** World-space hull outline of a ship (convex, counter-clockwise in screen space). Shared: don't change it. */
export function hullPolygon(ship) {
  return hullShape(ship).poly;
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
  if (hullsApart(a, b)) return null;
  const A = hullShape(a);
  const B = hullShape(b);
  let best = null;
  for (const [striker, sp, struck, tp, normals] of [[a, A.poly, b, B.poly, B.normals], [b, B.poly, a, A.poly, A.normals]]) {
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
  if (hullsApart(a, b)) return null;
  const A = hullShape(a);
  const B = hullShape(b);
  const pa = A.poly;
  const pb = B.poly;
  let depth = Infinity;
  let normal = null;
  for (const n of [...A.normals, ...B.normals]) {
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

/** Classify an edge of `ship`'s hull outline as stern, side or bow. */
export function edgeFace(ship, edgeIndex) {
  return ship.plan.edgeFace(edgeIndex);
}

/** The place on ship `s`'s hull nearest to (x, y), and how far off it is (`d`, 0 on her deck). */
export function nearestOnHull(s, x, y) {
  const poly = hullPolygon(s);
  const best = { d: Infinity, x, y };
  if (insideHull(s, x, y)) return { d: 0, x, y };
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const [dx, dy] = [q.x - p.x, q.y - p.y];
    const t = Math.max(0, Math.min(1, ((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy || 1)));
    const d = Math.hypot(p.x + dx * t - x, p.y + dy * t - y);
    if (d < best.d) Object.assign(best, { d, x: p.x + dx * t, y: p.y + dy * t });
  });
  return best;
}

/**
 * The narrowest gap between two hulls, where a man would jump or a grappling
 * iron be thrown: its width (0 where they touch) and the nearest point of each
 * hull, in the world (`pa`, `pb`) and in that ship's own frame (`la`, `lb`).
 */
export function hullGap(a, b) {
  const pa = hullPolygon(a);
  const pb = hullPolygon(b);
  // Every corner of each hull against every edge of the other; the nearest pair wins.
  // (Worked in plain numbers, not little objects: many pairs of ships ask this each step.)
  let dist = Infinity;
  let near = Infinity; // its square, and a hair more
  let ax = 0;
  let ay = 0;
  let bx = 0;
  let by = 0;
  const tryPair = (v, poly, vOnA) => {
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % n];
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((v.x - p.x) * dx + (v.y - p.y) * dy) / len2));
      const nx = p.x + dx * t;
      const ny = p.y + dy * t;
      // (Most are plainly further off, by their squares: only a near one is measured to the last figure.)
      if ((nx - v.x) * (nx - v.x) + (ny - v.y) * (ny - v.y) > near) continue;
      const d = Math.hypot(nx - v.x, ny - v.y);
      if (d < dist) {
        near = d * d * (1 + 1e-9);
        dist = d;
        if (vOnA) { ax = v.x; ay = v.y; bx = nx; by = ny; } else { ax = nx; ay = ny; bx = v.x; by = v.y; }
      }
    }
  };
  for (const v of pa) tryPair(v, pb, true);
  for (const v of pb) tryPair(v, pa, false);
  const touching = hullContact(a, b) != null;
  return {
    dist: touching ? 0 : dist,
    pa: { x: ax, y: ay },
    pb: { x: bx, y: by },
    la: toLocal(a, ax, ay),
    lb: toLocal(b, bx, by),
  };
}
