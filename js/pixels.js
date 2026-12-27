// The rules of the pixel art, shared by everything drawn on the map. Every
// picture is painted once, at ART_UNIT pixels of art to a world unit (a sailor
// is 8 pixels tall, a frigate about 190 long), and kept; a frame only stamps
// them. The glass draws a pixel of art a whole number of the screen's own
// pixels across, so they stay crisp squares, and further out than one, a
// fraction of one: the ships drawn smaller, the men as dots.

/** Pixels of art to a world unit: a frigate's 34 units are 187 pixels from stern to stem. */
export const ART_UNIT = 5.5;
/** The most CSS pixels a pixel of art is drawn across, the glass right in. */
export const ART_MAX = 4;
/** Below this many of the screen's own pixels to a pixel of art, the men are drawn as dots. */
export const MEN_AT = 2;
/** Fractions of a screen pixel a pixel of art may be drawn, further out than one. */
const FAR = [1 / 1.5, 1 / 2, 1 / 3, 1 / 4, 1 / 6, 1 / 8, 1 / 12, 1 / 16];

/** Screen (device) pixels to a pixel of art, at `s` CSS pixels a unit and `dpr` device pixels a CSS pixel. */
export function artPixel(s, dpr) {
  return (s * dpr) / ART_UNIT;
}

/**
 * The nearest scale to `s` (CSS pixels a unit) that draws a pixel of art a
 * whole number of screen pixels across, or a whole fraction of one, so the
 * art is crisp and even when the glass is still.
 */
export function settleScale(s, dpr) {
  const d = artPixel(s, dpr);
  let best = d;
  let err = Infinity;
  const top = Math.max(1, Math.floor(ART_MAX * dpr + 1e-9));
  const fit = (q) => {
    const e = Math.abs(Math.log(q / d));
    if (e < err) { err = e; best = q; }
  };
  for (let k = 1; k <= top; k++) fit(k);
  for (const q of FAR) fit(q);
  return (best * ART_UNIT) / dpr;
}

/** The closest the glass comes, in CSS pixels a unit: a pixel of art the most whole screen pixels it may be. */
export function nearestScale(dpr) {
  return (Math.max(1, Math.floor(ART_MAX * dpr + 1e-9)) * ART_UNIT) / dpr;
}

/**
 * Smoke, spray and foam thin out as the glass is drawn back past a pixel of the screen to a pixel of art. A speck can't
 * be drawn finer than a pixel, so from far off each covers more of the sea than it should, and those of twenty ships crowd
 * into the space one had: fewer of them look just the same, and are the less to draw. The share of them shown at `d` pixels
 * of the screen to one of art, each of them showing while its own lot (0 to 1) is under it; and how much bigger the puffs
 * of smoke left are drawn, to make as thick a bank.
 */
export const thinned = (d) => (d >= 1 ? 1 : Math.max(0.35, d));
export const thickened = (share) => share ** -0.45;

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

/** Which of the BINS sun angles lights a thing turned `heading` radians on the map. */
export function sunBin(heading) {
  return ((Math.round(((SUN.angle - heading) / TAU) * BINS) % BINS) + BINS) % BINS;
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
 * Register `fn`, which gives up what pictures it can, to be called when canvas
 * memory runs out. It must empty them (a width of 0 frees a canvas's memory at
 * once), never retire them, and spare any that may be in the middle of being
 * drawn, as an emptied canvas can't be stamped.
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

/** Give up every picture that can be spared, and empty the spare canvases: canvas memory has run out. */
function shortage() {
  for (const fn of flushers) fn();
  for (const list of spare.values()) for (const cv of list) cv.width = cv.height = 0;
  spare.clear();
  spares = 0;
  sparePixels = 0;
}

/**
 * The 2D context of a new canvas `w` by `h`, for a picture painted on it stroke
 * by stroke. With no canvas memory left, what can be spared is given up and
 * it's tried once more: null if there's still none to be had.
 */
export function freshContext(w, h) {
  for (let tries = 0; tries < 2; tries++) {
    if (tries) shortage();
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const g = cv.getContext('2d');
    if (g) return g;
    cv.width = cv.height = 0;
  }
  return null;
}

/** The canvases left blank for want of memory, and when each is next worth trying again. */
const blanks = new WeakMap();
const TRY_AGAIN = 2000; // milliseconds between tries
/** A scrap of canvas, had while there was memory for it, to take the paint meant for a blank one. */
let scrap = null;

/**
 * A new canvas `w` by `h` and the context to paint it with: { cv, g }. There's
 * always one of each, so no painter need fear a phone short of memory: at the
 * worst the canvas is a blank one, which can be stamped but shows nothing, and
 * the paint goes on a scrap. A picture that's kept should be painted afresh
 * once it's `wanting`.
 */
export function paperOf(w, h) {
  scrap ??= freshContext(1, 1);
  const g = freshContext(w, h);
  if (g) return { cv: g.canvas, g };
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  blanks.set(cv, performance.now() + TRY_AGAIN);
  return { cv, g: scrap };
}

/** Whether a picture was left blank for want of canvas memory (`paperOf`). */
export const isBlank = (cv) => blanks.has(cv);

/** Whether a picture was left blank (`paperOf`) and there's now the memory to paint it: tried only now and then. */
export function wanting(cv) {
  const due = blanks.get(cv);
  if (due === undefined || performance.now() < due) return false;
  const g = freshContext(cv.width, cv.height);
  if (g) g.canvas.width = g.canvas.height = 0; // (it was only to see)
  else blanks.set(cv, performance.now() + TRY_AGAIN);
  return !!g;
}

/** The pixels of a box of a picture, `w` by `h` from (x, y), as ImageData: clear ones, if it was left blank. */
export function pixelsOf(cv, x, y, w, h) {
  return cv.getContext('2d')?.getImageData(x, y, w, h) ?? new ImageData(w, h);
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

// A steady pseudo-random number for a cell: kept in util.js, where the rules (the island's chart) can reach it too.
export { hash } from './util.js';
