// A jungle mainland's look: palms along the beach, trees behind it closing into one unbroken roof of leaves inland, streams coming
// down to the sea, mangroves standing in the shallows of the lagoons, and granite points and bald granite domes (granite.js). Painted
// with the land painter's own tools (`LOOKS` in land.js) from a coast's recipe (coast.js). On trial: no map has it till the owner has
// passed each piece close up (lab/jungle.html).

import { ART_UNIT as U, hash } from './pixels.js';
import { fbm } from './chart.js';
import { DRAUGHT } from './config.js';
import { STRIP } from './coast.js';
import { onRelight } from './palette.js';
import { LOOKS, Sprite, bakeTree, band, dither, lit, mix, onRock, smooth } from './land.js';
import { ring } from './desert.js';
import { blocks, graniteBytes, graniteShore, plantGranite } from './granite.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ROOF = 118;           // units inland where the trees close into one roof, a patch laid over and over (well short of `STRIP`)
const ROOF_PATCH = 704;     // pixels of art a side of that patch: 128 units
const ROOF_CELL = 6;        // units a side of the squares its edge runs by, hidden under the trees along it
const UNDER = 128;          // pixels a side of the patch of soft green under it, two units to a pixel

let kit = null, roof = null, under = null;
onRelight(() => { kit = roof = under = null; });

/** A mangrove `r` units across: a low round crown standing clear of the water on a cage of thin arching roots. */
function bakeMangrove(r, seed) {
  const crown = bakeTree({ r, hc: 2.6, seed, trunk: false, ramp: 'wood' }), foot = Math.round(1.1 * U);
  const sp = new Sprite(crown.w, crown.h + 4, crown.ox, crown.oy), R = r * U;
  for (let k = 0; k < 9; k++) {
    const to = ((k + 0.5) / 9) * 2 - 1, x1 = to * R * 0.95, y1 = Math.sqrt(1 - to * to) * R * 0.3 * (k % 2 ? 1 : 0.2) + 2;
    for (let s = 0; s <= 1; s += 0.03) sp.set(sp.ox + x1 * Math.min(1, s * 1.5) * 0.9 + x1 * 0.1 * s, sp.oy - foot * 1.9 * (1 - s * s) + y1 * s, 'plank', k % 3 ? 1 : 2);
  }
  for (let k = 0; k < crown.words.length; k++) if (crown.words[k]) sp.words[k] = crown.words[k];
  sp.done();
  sp.shadow = crown.shadow;
  return sp;
}

/** All that stands on it, painted at first need: the tropics' own trees and rocks, a few giants, and mangroves. */
function sprites() {
  if (kit) return kit;
  const own = LOOKS.tropic.sprites();
  const giants = Array.from({ length: 4 }, (_, k) => bakeTree({ r: 5 + (k % 2) * 0.7, hc: 4, seed: k * 11 + 201, trunk: false })); // (its height above the roof, on which its shadow falls)
  const mangroves = Array.from({ length: 6 }, (_, k) => bakeMangrove(1.5 + (k % 3) * 0.45, k * 7 + 231));
  const within = own.trees.map((t) => Object.assign(Object.create(t), { shadow: null })); // (those in under the roof: no shadow of theirs falls on the leaves)
  return (kit = { ...own, within, awash: blocks().awash, skerries: blocks().skerries, giants, mangroves, sheets: [...own.sheets, ...giants, ...mangroves] });
}

/** The roof of leaves: one square of crowns crowded together, its edges meeting, and the same at half the pixels for further out. */
function roofPatch() {
  if (roof) return roof;
  const P = ROOF_PATCH, sp = new Sprite(P, P, 0, 0), { trees } = sprites(), wrap = (v) => ((v % P) + P) % P, step = P / 30, list = [];
  for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) sp.set(i, j, 'wood', 0);
  for (let b = 0; b < 30; b++) for (let a = 0; a < 30; a++) list.push({ x: (a + hash(a, b, 411)) * step, y: (b + hash(a, b, 412)) * step, t: trees[Math.floor(hash(a, b, 413) * trees.length)] });
  // Nearest last, and over its edges too: those nearest its top edge come round again at its foot, over what stands there.
  const all = [...list, ...list.map((k) => ({ ...k, y: k.y + P })), ...list.map((k) => ({ ...k, y: k.y - P }))].filter((k) => k.y > -P / 8 && k.y < P * 1.12).sort((p, q) => p.y - q.y);
  for (const { x, y, t } of all) {
    const i0 = Math.round(x) - t.ox, j0 = Math.round(y) - t.oy;
    // (Its crown alone: nothing's seen of a trunk in there.)
    for (let j = Math.max(0, -j0); j < Math.min(t.oy - 6, P - j0); j++) for (let i = 0; i < t.w; i++) { const w = t.words[j * t.w + i]; if (w) sp.words[(j0 + j) * P + wrap(i0 + i)] = w; }
  }
  const half = new Sprite(P / 2, P / 2, 0, 0);
  for (let j = 0; j < P / 2; j++) for (let i = 0; i < P / 2; i++) {
    let r = 0, g = 0, b = 0;
    for (const k of [0, 1, P, P + 1]) { const w = sp.words[j * 2 * P + i * 2 + k]; r += w & 255; g += (w >> 8) & 255; b += (w >> 16) & 255; }
    half.words[j * (P / 2) + i] = ((255 << 24) | ((b >> 2) << 16) | ((g >> 2) << 8) | (r >> 2)) >>> 0;
  }
  sp.done(); half.done();
  return (roof = { cv: sp.cv, plain: half.cv });
}

/** The tone of the soft green under the roof, seen for itself only from far off, `n` its noise. */
const shade = (n, m) => band('wood', 1.5 + (n - 0.5) * 2.2 + (m - 0.5) * 1.2);

/** The patch of it laid wherever the ground's all under the roof. */
function back({ survey }, x0, y0, x1, y1) {
  for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) if (survey.lie.far.at(x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * j) / 8) < STRIP + 14) return null;
  if (!under) {
    const sp = new Sprite(UNDER, UNDER, 0, 0);
    for (let j = 0; j < UNDER; j++) for (let i = 0; i < UNDER; i++) {
      const c = shade(ring((i * 30) / UNDER, (j * 30) / UNDER, 30, 421, 2), ring((i * 6) / UNDER, (j * 6) / UNDER, 6, 422, 2));
      sp.words[j * UNDER + i] = ((255 << 24) | (Math.round(c[2]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[0])) >>> 0;
    }
    under = sp.done().cv;
  }
  return { cv: under, coarse: 2 };
}

/** The roof wherever it lies in the box `B`, as a shape filled with its patch, and over it every area of bare granite. */
function areas(survey, ch, B) {
  const x0 = Math.floor(B.minX / ROOF_CELL) * ROOF_CELL, y0 = Math.floor(B.minY / ROOF_CELL) * ROOF_CELL, nx = Math.ceil((B.maxX - x0) / ROOF_CELL), ny = Math.ceil((B.maxY - y0) / ROOF_CELL);
  const path = new Path2D(), c = ROOF_CELL * U;
  let any = false;
  for (let j = 0; j < ny; j++) for (let i = 0, from = -1; i <= nx; i++) {
    const on = i < nx && survey.lie.far.at(x0 + (i + 0.5) * ROOF_CELL, y0 + (j + 0.5) * ROOF_CELL) > ROOF;
    if (on && from < 0) from = i;
    else if (!on && from >= 0) { path.rect(from * c, j * c, (i - from) * c, c); from = -1; any = true; }
  }
  const phase = [x0, y0].map((v) => (((v * U) % ROOF_PATCH) + ROOF_PATCH) % ROOF_PATCH);
  const leaves = { x0, y0, w: nx * c, h: ny * c, r: -1e9, cx: 0, cy: 0, edge: () => -1, phase, soft: null, path: () => path, fill: roofPatch };
  return [...(any ? [leaves] : []), ...graniteShore(survey, ch, B)];
}

/** How damp the ground lies, 0 to 1: the jungle grows where it's damp, and where it isn't there are clearings, fewer the further inland. */
const damp = (survey, x, y, off) => fbm(x / 35, y / 35, survey.recipe.paint.wet, 3) + 0.4 * smooth(70, ROOF - 12, off);

/** The colour of the dry ground: a pale beach, then grass or the jungle's floor, with the streams running down through it. */
function land({ survey, ch }, x, y, h) {
  const off = survey.lie.far.at(x, y), l = lit(ch, x, y) * 9;
  const g = off < STRIP ? survey.lie.gully(x, y) : -9;
  if (g > -0.5) {
    const s = g + (fbm(x / 4, y / 4, 431, 2) - 0.5) * 0.5;
    // Clear over sand where it crosses the beach, green with leaves in under the trees; narrow, so no captain takes it for a channel.
    const leaf = smooth(20, 55, off) * 0.45;
    if (s > 0.58) return mix(band('shoal', s > 0.76 ? 1.9 : 2.8), band('grass', 1), leaf);
    if (s > 0.36) return mix(band('sand', 1.2), band('wood', 1), leaf * 2);
  }
  const sand = band('sand', h < 0.035 ? 2.6 : 3.8 + l * 0.5 + (fbm(x / 14, y / 14, 53, 2) - 0.5) * 0.9);
  if (h < 0.075) return sand;
  if (off > ROOF) return shade(fbm(x / 8.5, y / 8.5, 421, 2), fbm(x / 43, y / 43, 422, 2));
  const m = damp(survey, x, y, off);
  const green = m > 0.48 && h > 0.13 ? band('wood', 1.6 + l * 0.8) : band('grass', 2.6 + l * 1.3 + (m - 0.5) * 2.2 + (fbm(x / 10, y / 10, 63, 2) - 0.5) * 1.2);
  return mix(sand, green, smooth(0.09, 0.125, h + (fbm(x / 4, y / 4, 65, 2) - 0.5) * 0.05));
}

/** Whether a point of the shallows lies in a lagoon, behind a spit of sand. */
function sheltered({ lie, recipe }, x, y) {
  if (lie.gully(x, y) > -1.6) return false; // (a stream keeps its own mouth clear)
  return recipe.spits.some((s) => x > s.x0 && x < s.x1 && y > s.line.y[Math.round((x + 1104) / 4)] + 16);
}

/** What stands on it. */
function plant(site, put) {
  const { survey, ch, areas: all, sprites: { palms, trees, within, bushes, giants, mangroves } } = site, r = survey.recipe, B = survey.bounds, { lie } = survey;
  plantGranite(site, put);
  const seen = (x, y) => x > B.minX && x < B.maxX && y > B.minY && y < B.maxY;
  survey.scatter(4.6, r.dunes + 21, (x, y, f, n) => {
    if (!seen(x, y)) return;
    const h = ch.at(x, y), off = lie.far.at(x, y);
    if (h < 0.14 || off > ROOF + 14 || lie.gully(x, y) > -0.35 || onRock(all, x, y, 3, 6)) return;
    const m = damp(survey, x, y, off), thick = smooth(75, ROOF - 14, off);
    if (m > 0.48 ? f < 0.5 + 0.5 * thick : f < 0.03) put(x, y, (off > ROOF - 12 ? within : trees)[n % trees.length]);
    else if (m <= 0.48 && f < 0.25) put(x, y, bushes[n % bushes.length]);
  });
  survey.scatter(5.4, r.dunes + 31, (x, y, f, n) => {
    if (!seen(x, y)) return;
    const h = ch.at(x, y);
    if (h > 0.06 && h < 0.145 && lie.far.at(x, y) < 60 && f < 0.6 && lie.gully(x, y) < 0.2 && !onRock(all, x, y, 1, 6)) put(x, y, palms[n % palms.length]);
  });
  // The giants stand up out of the roof here and there, so no eye picks out that it's one patch over and over.
  survey.scatter(19, r.dunes + 41, (x, y, f, n) => { if (seen(x, y) && f < 0.75 && lie.far.at(x, y) > ROOF + 8 && !onRock(all, x, y, 6, 10)) put(x, y, giants[n % giants.length]); });
  // Mangroves, only where no ship floats, so none can sail through them.
  survey.scatter(3.1, r.dunes + 51, (x, y, f, n) => {
    if (!seen(x, y)) return;
    const h = ch.at(x, y);
    if (h > -0.004 || h < -DRAUGHT.shallow * 0.85 || f > 0.8 || fbm(x / 26, y / 26, r.dunes + 52, 2) < 0.47 || onRock(all, x, y, 2, 6) || !sheltered(survey, x, y)) return;
    put(x, y, mangroves[n % mangroves.length]);
  });
}

const STONE = [['granite', 4, 0, 0], ['granite', 1, 1, 1]], PEBBLE = [['granite', 3, 0, 0]];

/** What small thing lies on the ground, close in: the tropics' own, and stones along the banks of a stream, but nothing in it. */
function tuft(site, x, y, h, r) {
  if (h < 0.03 || site.survey.lie.far.at(x, y) > ROOF) return null;
  const g = site.survey.lie.gully(x, y);
  if (g > 0.15) return g > 0.55 ? null : r > 0.96 ? STONE : r > 0.88 ? PEBBLE : null;
  return LOOKS.tropic.tuft(site, x, y, h, r);
}

/** The bytes of its patches, those painted, and the granite's. */
const shared = () => (roof ? ROOF_PATCH * ROOF_PATCH * 5 : 0) + (under ? UNDER * UNDER * 4 : 0) + graniteBytes();

/** A jungle mainland's look, as `LOOKS` has them. */
export const jungle = { sprites, areas, plant, land, tuft, back, shared };
