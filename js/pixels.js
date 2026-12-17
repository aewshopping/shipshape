// The rules of the pixel art, shared by everything drawn on the map. Art is
// drawn a pixel at a time at a few levels of detail, eight to each doubling of
// zoom, and placed and turned at the screen's own resolution, so ships slide
// and swing smoothly while their pixels stay crisp squares. Up close a pixel
// of art is PIXEL CSS pixels across; as the glass pulls back the pixels grow
// finer, down to PIXEL_FAR, so a ship seen whole keeps her men, guns and
// fittings. Once the glass is still it settles on an exact level of detail.

/** CSS pixels to a pixel of art up close (from FULL_AT pixels of art a unit, about a ship and a half across a phone). */
export const PIXEL = 4;
/** CSS pixels to a pixel of art with the glass pulled right back. */
export const PIXEL_FAR = 1.5;
/** The level of detail (pixels of art a unit) from which a pixel of art is a full PIXEL across. */
export const FULL_AT = 4;
/** Levels of detail to each doubling of zoom: a pixel never strays more than 4% from its size. */
export const LEVELS = 8;
/** The tallest a sailor is drawn, in pixels of art: it caps the detail, and so the closest the glass can come. */
export const DETAIL_PX = 24;
/** The finest level of detail, in pixels of art a world unit: where a sailor (2.5 units) stands DETAIL_PX tall. */
export const ART_CAP = 2 ** (Math.floor(Math.log2(DETAIL_PX / 2.5) * LEVELS + 1e-9) / LEVELS);
/** The coarsest level painted at all (a ship is then a marker). */
export const ART_MIN = 1 / 8;

/**
 * The sun stands high in the upper left of the screen, wherever the ships go:
 * the side of a hull facing it is lit, the far side shaded, and shadows fall
 * down and to the right on the water. SUN points toward it across the sea.
 */
const SX = -0.6;
const SY = -0.8;
export const SUN = Object.freeze({ x: SX, y: SY, angle: Math.atan2(SY, SX) });
export const SUN_UP = Math.sin((52 * Math.PI) / 180); // how high it stands
export const SUN_FLAT = Math.cos((52 * Math.PI) / 180);
/** A ship or a gun is lit for one of this many headings relative to the sun. */
export const BINS = 16;

const TAU = Math.PI * 2;

// The scales (CSS pixels a world unit) where the pixels stop growing finer: between them
// a pixel of art grows with the square root of the zoom, so detail still rises steadily.
const FULL_SCALE = FULL_AT * PIXEL;
const FAR_SCALE = FULL_SCALE * (PIXEL_FAR / PIXEL) ** 2;

/** How many CSS pixels across a pixel of art is, at `s` CSS pixels a world unit. */
export function pixelSize(s) {
  return Math.min(PIXEL, Math.max(PIXEL_FAR, PIXEL * Math.sqrt(s / FULL_SCALE)));
}

/** The level of detail (pixels of art a world unit) for a view at `s` CSS pixels a unit. */
export function artLevel(s) {
  return Math.min(ART_CAP, Math.max(ART_MIN, 2 ** (Math.round(Math.log2(s / pixelSize(s)) * LEVELS) / LEVELS)));
}

/** The scale (CSS pixels a world unit) at which `art` is drawn exactly: where the glass settles. */
export function scaleFor(art) {
  if (art * PIXEL >= FULL_SCALE) return art * PIXEL;
  if (art * PIXEL_FAR <= FAR_SCALE) return art * PIXEL_FAR;
  return (art * PIXEL) ** 2 / FULL_SCALE;
}

/** Which of the BINS sun angles lights a thing turned `heading` radians on the map. */
export function sunBin(heading) {
  return ((Math.round(((SUN.angle - heading) / TAU) * BINS) % BINS) + BINS) % BINS;
}

/** The sun's direction for a bin, in the lit thing's own frame. */
export function sunOf(bin) {
  const a = (bin / BINS) * TAU;
  return { x: Math.cos(a), y: Math.sin(a) };
}

/**
 * A function that snaps a length in CSS pixels to whole device pixels for
 * this canvas, so squares stay crisp wherever they fall.
 */
export function snapper(ctx) {
  const d = Math.abs(ctx.getTransform().a) || 1;
  return (v) => Math.round(v * d) / d;
}

// Canvases a cache has finished with, kept to be painted over rather than
// thrown away. A phone's browser frees a canvas's memory only when its
// garbage is next collected, and the crew alone can wear out dozens of
// pictures a frame up close, so canvases cast off in that number fill the
// little memory it allows for them and the next one can't be made. Resizing
// a kept canvas frees its old pixels at once.
const spare = new Map(); // `${w}x${h}` -> spare canvases of that size ('0x0': emptied)
let spares = 0;
const SPARE_MAX = 256;       // canvases kept spare
const SPARE_PIXELS = 250000; // pixels they may keep between them (a spare past that is kept emptied)
let sparePixels = 0;
/** What to clear out when a canvas can't be had. */
const flushers = [];

/**
 * Register `fn`, which forgets a cache of pictures, to be called when canvas
 * memory runs out. It must only drop them, never retire them: one may be in
 * the middle of being drawn.
 */
export function onShortage(fn) {
  flushers.push(fn);
}

/**
 * Hand back a canvas no picture uses any more (nothing may draw it after
 * this): it's kept to be painted again, or emptied of its pixels at once.
 */
export function retire(cv) {
  if (!cv) return;
  const n = cv.width * cv.height;
  if (spares >= SPARE_MAX || sparePixels + n > SPARE_PIXELS) cv.width = cv.height = 0;
  if (spares >= SPARE_MAX) return;
  sparePixels += cv.width * cv.height;
  const key = `${cv.width}x${cv.height}`;
  const list = spare.get(key);
  if (list) list.push(cv);
  else spare.set(key, [cv]);
  spares++;
}

/** A spare canvas, one `w` by `h` if there is one, else any; null if none. */
function takeSpare(w, h) {
  let key = `${w}x${h}`;
  let list = spare.get(key);
  if (!list) {
    if (!spares) return null;
    [key, list] = spare.entries().next().value;
  }
  const cv = list.pop();
  if (!list.length) spare.delete(key);
  spares--;
  sparePixels -= cv.width * cv.height;
  return cv;
}

/** Forget every cache of pictures and empty the spares: canvas memory has run out. */
function shortage() {
  for (const fn of flushers) fn();
  for (const list of spare.values()) for (const cv of list) cv.width = cv.height = 0;
  spare.clear();
  spares = 0;
  sparePixels = 0;
}

/**
 * A 2D context for a canvas `w` by `h`: a spare one if there is one, else a
 * new one. Its pixels are left as they were: paint over all it shows. Null if
 * canvas memory has run out (`retry`: once everything has been cleared out).
 */
function contextFor(w, h, retry = false) {
  if (retry) shortage();
  const cv = takeSpare(w, h) ?? document.createElement('canvas');
  // A spare of the right size needs no clearing: every pixel of it is painted over.
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  return cv.getContext('2d');
}

/**
 * ImageData words (one per pixel, little-endian RGBA) as a canvas of their
 * own, or painted into `into` (a canvas the caller owns) if one is given.
 * `dirty` ({ i0, j0, i1, j1 }, pixels, the far edges outside it) is all that
 * has changed in `words` since they were last painted into `into`, if it's
 * still their size: only that much is painted again (nothing, if it's empty).
 */
export function canvasOf(words, w, h, into = null, dirty = null) {
  const img = new ImageData(new Uint8ClampedArray(words.buffer, words.byteOffset, w * h * 4), w, h);
  if (into) {
    const same = into.width === w && into.height === h;
    if (!same) {
      into.width = w;
      into.height = h;
    }
    const g = into.getContext('2d');
    if (g) {
      if (!same || !dirty) g.putImageData(img, 0, 0);
      else if (dirty.i1 > dirty.i0 && dirty.j1 > dirty.j0) g.putImageData(img, 0, 0, dirty.i0, dirty.j0, dirty.i1 - dirty.i0, dirty.j1 - dirty.j0);
      return into;
    }
  }
  // Out of canvas memory: clear out every cache of pictures and try again,
  // rather than fail the frame (they're painted afresh as they're wanted).
  const g = contextFor(w, h) ?? contextFor(w, h, true);
  if (!g) {
    // Still none: a blank picture this once, and the map goes on being drawn.
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    return cv;
  }
  g.putImageData(img, 0, 0);
  return g.canvas;
}

/** How much a crew picture's canvas is rounded up to, each way, so a spare one nearly always fits it. */
const SLOT = 8;

/**
 * ImageData words as a picture in a canvas rounded up to a whole number of
 * SLOTs each way, the picture in its upper left: most spares then fit it
 * without being resized. Draw it with `drawPicture`, never whole.
 */
export function pictureOf(words, w, h) {
  const cw = Math.ceil(w / SLOT) * SLOT;
  const ch = Math.ceil(h / SLOT) * SLOT;
  const g = contextFor(cw, ch) ?? contextFor(cw, ch, true);
  if (!g) return canvasOf(words, w, h);
  g.putImageData(new ImageData(new Uint8ClampedArray(words.buffer, words.byteOffset, w * h * 4), w, h), 0, 0);
  return g.canvas;
}

/** Draw a picture `{ cv, w, h }` (its canvas may be larger: `pictureOf`) into the box at (x, y), `w` by `h`. */
export function drawPicture(ctx, sp, x, y, w, h) {
  ctx.drawImage(sp.cv, 0, 0, sp.w, sp.h, x, y, w, h);
}

/** An empty box of pixels, to be grown over what changes ({ i0, j0, i1, j1 }, the far edges outside it). */
export function noBox() {
  return { i0: Infinity, j0: Infinity, i1: -Infinity, j1: -Infinity };
}

/** Grow box `b` over the pixels from (i0, j0) up to, not including, (i1, j1). */
export function growBox(b, i0, j0, i1, j1) {
  if (i0 < b.i0) b.i0 = i0;
  if (j0 < b.j0) b.j0 = j0;
  if (i1 > b.i1) b.i1 = i1;
  if (j1 > b.j1) b.j1 = j1;
  return b;
}

/** A steady pseudo-random number in [0, 1) for a cell, so a crest or a splash keeps its place. */
export function hash(i, j, k = 0) {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
