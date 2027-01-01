// Clouds drifting high over the battle, seen only with the glass drawn right
// back: the higher you look down from, the more of them come between you and
// the sea. They are for the look of it alone; nothing in the rules knows of
// them. Each is pixel art, puffs of white lit from the sun's side, its edges
// broken into a dither so the sea shows through, and a dithered shadow of it
// on the water down and to the right, away from the sun. Painted once, at
// first need, at a coarse grain (a pixel of cloud is `GRAIN` world units:
// they are only ever seen from far off), so they cost almost nothing.

import { MAP } from './config.js';
import { RAMPS as R, SHADE as TINT, word, onRelight, lightNow } from './palette.js';
import { SUN, canvasOf, hash } from './pixels.js';

// How high the glass must be before any cloud shows: the clouds come in as the screen's height spans from
// `SHOW_FROM` world units to `SHOW_FULL` (the farthest the glass draws back of itself is 960), and at their thickest
// are drawn `THICKNESS` opaque, so a ship beneath one can still be made out.
const SHOW_FROM = 450;
const SHOW_FULL = 700;
const THICKNESS = 0.6;
// The sky: `COUNT` clouds scattered over a square `FIELD` units across, repeated without end, all
// drifting with the wind at about `DRIFT` units a second, a little faster or slower each.
const FIELD = 2000;
const COUNT = 22;
const DRIFT = 2.6;
// Being nearer the eye than the sea, they slide past a little faster as the glass pans (`PARALLAX`),
// and cast their shadows `SHADOW` units away from the sun, `SHADE` as strong as the clouds are thick.
const PARALLAX = 1.15;
const SHADOW = 70;
const SHADE = 0.6;
// By the moon their shadows are fainter: this share of the day's.
const MOON_SHADE = 0.45;
// World units to a pixel of cloud, and the shapes painted.
const GRAIN = 1.5;
const SHAPES = 5;

let sheet = null;
// A change of light: the clouds are painted afresh, moonlit or sunlit, at their next showing.
onRelight(() => {
  sheet = null;
});

/**
 * A cloud seen from above: puffs heaped on one another, a dome each, lit on
 * the sun's side and shaded on the far one, the thin edges dithered. Returns
 * the cloud and its shadow, each a picture `w`×`h` pixels of cloud.
 */
function paintCloud(n) {
  const rnd = (k) => hash(n, k, 91);
  const W = 70 + rnd(1) * 60; // pixels of cloud across, then deep
  const H = W * (0.45 + rnd(2) * 0.2);
  const w = Math.ceil(W + H * 1.4);
  const h = Math.ceil(H * 1.9);
  const puffs = [];
  const count = 6 + Math.floor(rnd(3) * 5);
  for (let k = 0; k < count; k++) {
    const along = (rnd(10 + k) - 0.5) * 0.8;
    // The biggest heaps in the middle, smaller ones toward the ends.
    const r = H * (0.28 + 0.25 * (1 - Math.abs(along) * 2) * rnd(20 + k) + 0.1);
    puffs.push({ x: w / 2 + along * W, y: h / 2 + (rnd(30 + k) - 0.5) * H * 0.45, r });
  }
  const cloud = new Uint32Array(w * h);
  const shadow = new Uint32Array(w * h);
  const tones = [R.white[3], R.white[4], R.white[5]].map(word);
  const dark = word(TINT); // multiplied over what it falls on (`drawCloudShadows`)
  const height = (x, y) => {
    let best = 0;
    for (const p of puffs) {
      const d2 = (x - p.x) ** 2 + (y - p.y) ** 2;
      if (d2 < p.r * p.r) best = Math.max(best, Math.sqrt(p.r * p.r - d2) / p.r);
    }
    return best;
  };
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const z = height(i + 0.5, j + 0.5);
      if (z <= 0) continue;
      const k = j * w + i;
      const odd = (i + j) % 2 === 1;
      // The shadow is thin all over: every other pixel.
      if (odd) shadow[k] = dark;
      // The thin edge of a puff is broken up, so the sea shows through it.
      if (z < 0.22 && odd) continue;
      if (z < 0.1 && (i % 2 || j % 2)) continue;
      // Lit by the slope toward the sun.
      const gx = height(i + 1.5, j + 0.5) - height(i - 0.5, j + 0.5);
      const gy = height(i + 0.5, j + 1.5) - height(i + 0.5, j - 0.5);
      const lit = -(gx * SUN.x + gy * SUN.y) * 4 + z * 0.6;
      cloud[k] = tones[lit > 0.55 ? 2 : lit > -0.05 ? 1 : 0];
    }
  }
  return { cloud: canvasOf(cloud, w, h), shadow: canvasOf(shadow, w, h), w, h };
}

/** The shapes, painted at first need, and where each cloud of the field lies and how it drifts. */
function sky() {
  if (sheet) return sheet;
  const shapes = [];
  for (let n = 0; n < SHAPES; n++) shapes.push(paintCloud(n));
  const clouds = [];
  for (let k = 0; k < COUNT; k++) {
    clouds.push({
      shape: shapes[k % SHAPES],
      x: hash(k, 1, 7) * FIELD,
      y: hash(k, 2, 7) * FIELD,
      drift: DRIFT * (0.8 + hash(k, 3, 7) * 0.4),
      size: 0.85 + hash(k, 4, 7) * 0.5,
    });
  }
  sheet = { clouds };
  return sheet;
}

/** Which way the wind carries them (radians): toward +x unless the battle has a wind of its own. */
let blow = [1, 0];

/** Set the clouds drifting toward `angle` (radians, on the sea plane). */
export function cloudsBlow(angle) {
  blow = [Math.cos(angle), Math.sin(angle)];
}

/** How thick the clouds are drawn through `cam`, from 0 (the glass too low to see any) to `THICKNESS`. */
export function cloudCover(cam) {
  const span = cam.h / cam.scale;
  const t = Math.min(1, Math.max(0, (span - SHOW_FROM) / (SHOW_FULL - SHOW_FROM)));
  return t * t * (3 - 2 * t) * THICKNESS;
}

/**
 * Each cloud in sight, as `fn(cloud, x, y, s, left)`: its middle on the screen,
 * pixels of screen to a pixel of cloud, and how much of it is left as it drifts off over the edge of the map, where all else fades away too; the copies of the field repeated over
 * the sea. `lift` is how far above the sea it's reckoned (1 the clouds, 0 their shadows).
 */
function eachInSight(cam, time, lift, fn) {
  const { clouds } = sky();
  const par = 1 + (PARALLAX - 1) * lift;
  const s = cam.scale * par;
  const ox = lift ? 0 : -SUN.x * SHADOW;
  const oy = lift ? 0 : -SUN.y * SHADOW;
  const half = { x: cam.w / 2 / s, y: cam.h / 2 / s };
  for (const c of clouds) {
    const pw = (c.shape.w * GRAIN * c.size) / 2;
    const ph = (c.shape.h * GRAIN * c.size) / 2;
    // Where it lies in the field now, then the nearest copy of the field to the middle of the view.
    const fx = c.x + c.drift * time * blow[0] + ox;
    const fy = c.y + c.drift * time * blow[1] + oy;
    const kx = Math.round((cam.x - fx) / FIELD);
    const ky = Math.round((cam.y - fy) / FIELD);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const wx = fx + (kx + dx) * FIELD;
        const wy = fy + (ky + dy) * FIELD;
        if (Math.abs(wx - cam.x) > half.x + pw || Math.abs(wy - cam.y) > half.y + ph) continue;
        // How far out its further side lies over the sea beneath, as it's seen.
        const past = Math.max(Math.abs(cam.x + (wx - cam.x) * par) + pw * par, Math.abs(cam.y + (wy - cam.y) * par) + ph * par) - MAP.half;
        const left = Math.min(1, 1 - past / MAP.fade);
        if (left > 0) fn(c, cam.w / 2 + (wx - cam.x) * s, cam.h / 2 + (wy - cam.y) * s, s * GRAIN * c.size, left);
      }
    }
  }
}

/**
 * Stamp each cloud (or its shadow) in sight, a pixel of cloud a whole number
 * of the screen's own pixels across and set on them, so its dither stays an
 * even weave and never shimmers into a moiré.
 */
function stamp(ctx, cam, time, lift, pick) {
  const dpr = Math.abs(ctx.getTransform().a) || 1, alpha = ctx.globalAlpha;
  eachInSight(cam, time, lift, (c, x, y, p, left) => {
    ctx.globalAlpha = alpha * left;
    const q = Math.max(1, Math.round(p * dpr)) / dpr;
    const sw = c.shape.w * q;
    const sh = c.shape.h * q;
    ctx.drawImage(pick(c.shape), Math.round((x - sw / 2) * dpr) / dpr, Math.round((y - sh / 2) * dpr) / dpr, sw, sh);
  });
}

/** Their shadows on the water, under the ships: drawn straight after the sea. */
export function drawCloudShadows(ctx, cam, time) {
  const cover = cloudCover(cam);
  if (cover <= 0.01) return;
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = (cover / THICKNESS) * SHADE * (lightNow() === 'night' ? MOON_SHADE : 1);
  stamp(ctx, cam, time, 0, (shape) => shape.shadow);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

/** The clouds themselves, over everything on the sea (but under the bearing markers). */
export function drawClouds(ctx, cam, time) {
  const cover = cloudCover(cam);
  if (cover <= 0.01) return;
  ctx.globalAlpha = cover;
  stamp(ctx, cam, time, 1, (shape) => shape.cloud);
  ctx.globalAlpha = 1;
}
