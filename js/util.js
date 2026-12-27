export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const clamp01 = (v) => clamp(v, 0, 1);
export const lerp = (a, b, t) => a + (b - a) * t;

/** Wrap an angle to (-PI, PI]. */
export function wrapAngle(a) {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

export const rand = (lo, hi) => lo + Math.random() * (hi - lo);

/** Approximately normal random number (mean 0, sd 1). */
export function gauss() {
  return (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.2247;
}

/** Exponential smoothing factor that is frame-rate independent. */
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

/**
 * A run of numbers in [0, 1) of its own, the same run every time from the same `seed` (a whole number): for what
 * must come out the same again, such as an island from its chart code, and never disturbed by `Math.random`.
 */
export function seeded(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A run of its own (`seeded`) for one feature of a seed, by the feature's name, so adding a feature never changes another's. */
export function streamOf(seed, name) {
  let h = Math.imul(seed | 0, 2654435761) ^ 0x5bd1e995;
  for (let k = 0; k < name.length; k++) h = Math.imul(h ^ name.charCodeAt(k), 2246822519) ^ (h >>> 13);
  return seeded(h);
}

/** A steady pseudo-random number in [0, 1) for a cell, so a crest or a splash keeps its place. */
export function hash(i, j, k = 0) {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** How far within a ring of points (`[x, y]`) a point lies (`d`, below 0 outside it), and how far along it from its first the nearest place on it is (`along`). */
export function inRing(ring, x, y) {
  let near = Infinity, along = 0, run = 0, inside = false;
  for (let k = 0; k < ring.length; k++) {
    const [ax, ay] = ring[k], [bx, by] = ring[(k + 1) % ring.length], ex = bx - ax, ey = by - ay, l = Math.sqrt(ex * ex + ey * ey);
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (l * l || 1))), dx = x - ax - ex * t, dy = y - ay - ey * t, d = dx * dx + dy * dy;
    if (d < near) { near = d; along = run + t * l; }
    run += l;
    if ((ay > y) !== (by > y) && x < ax + (ex * (y - ay)) / ey) inside = !inside;
  }
  return { d: inside ? Math.sqrt(near) : -Math.sqrt(near), along };
}

/** The box about a ring of points, `pad` units beyond it. */
export function boxOf(ring, pad = 0) {
  const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
  return { x0: Math.min(...xs) - pad, y0: Math.min(...ys) - pad, x1: Math.max(...xs) + pad, y1: Math.max(...ys) + pad };
}
/** Whether a point lies in a box. */
export const inBox = (b, x, y) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1;
