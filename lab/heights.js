// A sample of ground that stands at three heights, for the owner to pass before any rule knows of it (PLANS/heights.md): the low ground there is now, a shelf
// (`level` 1) and a cliff's top (2). Each piece is a flat top with a rock face all round it. The top lies where it lies on the map, never moved up the picture, so it hides no
// ship behind it, and whatever stands on it is drawn where it stands; only its face is added, sloping out from the rim: short and bright on the side toward the sun, tall and
// dark on the south, where the glass sees most of it. lab/heights.html shows it.
import { ART_UNIT as U, hash } from '../js/pixels.js';
import { RAMPS, SHADE } from '../js/palette.js';

/** Units to a level: as high as a crag or a wood stands (`TERRAIN.crag`), so a gun on a shelf looks over either. */
export const STEP = 9;
const ISO = 0.35, CAST = 0.45, SX = -0.6, SY = -0.8; // as land.js has them
const LIFT = STEP * ISO * U, BACK = 8;                // pixels of face to a level: on the south side, and on the north
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

/** Points along the rim turned into a rough one: a rock's edge runs in short straight pieces, in and out. */
function broken(ring, seed, rough) {
  const out = [];
  ring.forEach(([ax, ay], k) => {
    const [bx, by] = ring[(k + 1) % ring.length], l = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(l / 5));
    for (let i = 0; i < n; i++) {
      const t = (i + (i ? (hash(k, i, seed) - 0.5) * 0.7 : 0)) / n, o = (hash(k, i, seed + 1) - 0.5) * 2 * rough;
      out.push([ax + (bx - ax) * t + ((by - ay) / l) * o, ay + (by - ay) * t - ((bx - ax) / l) * o]);
    }
  });
  return out;
}
/** How far outside a ring a point lies (below 0, inside), the way out from the nearest of it, and how far along it that is. */
function off(pts, x, y) {
  let near = Infinity, along = 0, run = 0, is = false, nx = 0, ny = 0;
  for (let k = 0; k < pts.length; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[(k + 1) % pts.length], ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey, l = Math.sqrt(l2);
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2)), dx = x - ax - ex * t, dy = y - ay - ey * t, d = dx * dx + dy * dy;
    if (d < near) { near = d; along = run + t * l; nx = ey / l; ny = -ex / l; }
    run += l;
    if ((ay > y) !== (by > y) && x < ax + (ex * (y - ay)) / ey) is = !is;
  }
  return { d: is ? -Math.sqrt(near) : Math.sqrt(near), along, nx, ny };
}

/** Low scrub, and here and there a stone (below 0), on a top: its tone at a point, lit from the upper left, or null for bare ground. */
function scrub(x, y, thick) {
  const G = 4.6, a = Math.floor(x / G), b = Math.floor(y / G);
  if (hash(a, b, 31) > thick) return null;
  const r = 0.45 + hash(a, b, 32) * 0.65, dx = x - (a + 0.25 + hash(a, b, 33) * 0.5) * G, dy = y - (b + 0.25 + hash(a, b, 34) * 0.5) * G, ragged = r * (0.8 + hash(Math.floor(x * U), Math.floor(y * U), 35) * 0.4);
  if (dx * dx + dy * dy * 1.4 > ragged * ragged) return null;
  const tone = 2 - ((dx + dy) / r) * 1.2;
  return hash(a, b, 36) < 0.25 ? -Math.max(1, tone + 1.6) : Math.max(0.01, tone);
}

/**
 * Paint the raised ground in a box of the world (`x`, `y`, `w`, `h` units): `pieces` of it, lowest first, each `{ ring, level, base, rock, top, built, stair }`: its rim
 * (clockwise), the level of its top and of the ground at its foot, the ramps of its face, its top and its scrub (`green`, `thick` from 0 to 1), whether it's masonry, and where along the rim a stair is cut.
 * Gives the picture and its shadow.
 */
export function paintHeights(pieces, { x: X, y: Y, w, h }) {
  const W = Math.round(w * U), H = Math.round(h * U), im = new ImageData(W, H), un = new ImageData(W, H), inks = Object.fromEntries(Object.entries(RAMPS).map(([k, r]) => [k, r.map(rgb)]));
  const all = pieces.map((p, k) => { const pts = p.built ? p.ring : broken(p.ring, k * 7 + 11, 1.5); return { ...p, k, pts, x0: Math.min(...pts.map((q) => q[0])) - 9, x1: Math.max(...pts.map((q) => q[0])) + 9, y0: Math.min(...pts.map((q) => q[1])) - 9, y1: Math.max(...pts.map((q) => q[1])) + 9 }; });
  const level = new Uint8Array(W * H), at = new Array(W * H).fill(null);
  for (const p of all) for (let j = Math.max(0, Math.floor((p.y0 - Y) * U)); j < Math.min(H, (p.y1 - Y) * U); j++) for (let i = Math.max(0, Math.floor((p.x0 - X) * U)); i < Math.min(W, (p.x1 - X) * U); i++) {
    const x = X + (i + 0.5) / U, y = Y + (j + 0.5) / U, o = off(p.pts, x, y), n = j * W + i, rise = p.level - p.base;
    if (o.d <= 0) { level[n] = p.level; at[n] = { p, o, f: -1 }; continue; }
    const deep = (rise * (BACK + (LIFT - BACK) * Math.max(0, o.ny))) / U;
    if (o.d < deep && level[n] < p.level) { at[n] = { p, o, f: o.d / deep }; level[n] = p.base; }
  }
  const ink = (ramp, tone) => inks[ramp][Math.max(0, Math.min(inks[ramp].length - 1, Math.round(tone)))];
  const put = (d, n, c, k = 1) => { for (let q = 0; q < 3; q++) d[n * 4 + q] = c[q] * (Array.isArray(k) ? k[q] : k); d[n * 4 + 3] = 255; };
  const shade = rgb(SHADE), dim = shade.map((v) => v / 255);
  // A shadow falls from the rim, and the rim's foot lies as far down the picture as its face is tall.
  const shaded = (i, j, low) => {
    for (let t = 2; t < 2 * STEP * CAST * U + 2; t += 1.5) for (let l = 2; l > low; l--) {
      if (t > (l - low) * STEP * CAST * U) break;
      const p = Math.round(i + SX * t), q = Math.round(j + SY * t - (l - low) * LIFT * 0.8);
      if (p >= 0 && q >= 0 && p < W && level[q * W + p] >= l) return true;
    }
    return false;
  };
  for (let j = 0, n = 0; j < H; j++) for (let i = 0; i < W; i++, n++) {
    const a = at[n];
    if (!a) { if (shaded(i, j, 0)) put(un.data, n, shade); continue; }
    const { p, o, f } = a, s = o.along;
    let ramp = p.rock, tone;
    if (f < 0) {
      // The top: a band of bare rock along the rim, its very edge catching the sun, and beyond it ground a shade paler for each level.
      const e = -o.d, rim = p.built ? 1.1 : 1.6 + hash(Math.floor(s / 2.3), p.k, 5) * 1.5;
      if (e < 0.3) tone = 5; else if (p.built && e < 1.1) tone = 4;
      else if (e < rim) tone = 4 - (hash(Math.floor(s / 1.7), Math.floor(e / 0.9), 6) < 0.22 ? 1 : 0);
      else { ramp = p.top; tone = 2.4 + p.level + (hash(i, j, 8) > 0.965 ? -1 : 0); }
      const tuft = e > 3.5 && !p.built ? scrub(X + (i + 0.5) / U, Y + (j + 0.5) / U, p.thick) : null;
      if (tuft !== null) { ramp = tuft < 0 ? p.rock : p.green; tone = Math.abs(tuft); }
      put(im.data, n, ink(ramp, tone), shaded(i, j, p.level) ? dim : 1);
      continue;
    }
    // The face: lit by the way it looks, split by cracks that run down it, with a bed or two across.
    const facet = p.built ? 0 : (hash(Math.floor(s / 3.1), p.k, 21) - 0.5) * 0.9, sun = o.nx * SX + o.ny * SY, tall = (p.level - p.base) * STEP;
    tone = 2.5 + sun * 1.7 + facet;
    if (p.built) { const c = Math.floor((f * tall) / 1.9); if ((f * tall) % 1.9 < 0.4) tone -= 0.7; else if (hash(Math.floor((s + (c % 2) * 1.6) / 3.2), c, 23) < 0.2) tone += 0.7; if (f < 0.12) tone += 0.9; }
    else {
      // A level to a tier: at the foot of each but the last a ledge juts, bright, with its own shadow under it, so a captain can count them.
      const tier = (f * tall) / STEP, down = (tier % 1) * STEP;
      if (tier >= 1 && down < 1.6) tone = 4.4 + sun * 0.8; else if (tier >= 1 && down < 2.9) tone -= 1.4;
      const c = Math.floor(s / 4.3), bed = 2.5 + hash(c, p.k, 24) * 4;
      if (Math.abs(down - bed) < 0.45 && hash(c, p.k, 28) < 0.6) tone += 0.9;
      if ((s % 3.1) / 3.1 < 0.09 && hash(Math.floor(s / 3.1), p.k, 25) < 0.7 && f < 0.5 + hash(Math.floor(s / 3.1), 1, 26)) tone -= 1.2;
      if (f > 0.86) tone += hash(Math.floor(s / 1.3), p.k, 27) < 0.4 ? 0.8 : -0.6; // fallen stones along its foot
    }
    if (p.stair && Math.abs(s - p.stair) < 1.7) { ramp = 'beach'; tone = Math.floor(f * tall * 1.1) % 2 ? 4 : 2; }
    put(im.data, n, ink(ramp, tone));
  }
  const made = (px) => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.getContext('2d').putImageData(px, 0, 0); return cv; };
  return { cv: made(im), under: made(un), x: X, y: Y, w, h };
}
