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
