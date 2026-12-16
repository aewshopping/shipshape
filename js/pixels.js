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

/** ImageData words (one per pixel, little-endian RGBA) as a canvas of their own. */
export function canvasOf(words, w, h) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(words.buffer, words.byteOffset, w * h * 4), w, h), 0, 0);
  return cv;
}

/** A steady pseudo-random number in [0, 1) for a cell, so a crest or a splash keeps its place. */
export function hash(i, j, k = 0) {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
