// How the land's pictures and shapes are stowed. A port's town, its forts and the rock over them are big pictures in a few
// dozen colours, most of any small square of them in two or three; kept as a canvas each pixel takes four bytes, and here
// about half of one. Nothing's lost by it: they come out pixel for pixel as they went in, only as much at a time as a tile
// of the map wants, on one scratch canvas they all share.

import { canvasOf, freshContext, paperOf } from './pixels.js';

const BLOCK = 16;           // pixels a side of the squares a picture's cut into, each with a short list of its own colours
const BITS = [0, 1, 2, 4];  // bits a pixel in a square of one colour, two, four or sixteen; one of more is kept as it is, a byte each
const PLAIN = 4;            // (what such a square is marked with)

/** A picture of numbers from 0 to 255, one a pixel (`v`, `w` by `h`), stowed. */
export class Packed {
  constructor(v, w, h) {
    const wide = Math.ceil(w / BLOCK), deep = Math.ceil(h / BLOCK), at = new Uint32Array(wide * deep), data = [], where = new Int16Array(256).fill(-1);
    for (let b = 0; b < deep; b++) for (let a = 0; a < wide; a++) {
      const x0 = a * BLOCK, y0 = b * BLOCK, x1 = Math.min(w, x0 + BLOCK), y1 = Math.min(h, y0 + BLOCK), list = [];
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const n = v[y * w + x]; if (where[n] < 0) { where[n] = list.length; list.push(n); } }
      const kind = list.length > 16 ? PLAIN : BITS.findIndex((k) => list.length <= 1 << k), bits = kind === PLAIN ? 8 : BITS[kind];
      at[b * wide + a] = data.length * 8 + kind;
      if (kind !== PLAIN) for (let k = 0; k < 1 << bits; k++) data.push(list[k] ?? 0);
      // (Every row is a whole number of bytes long, whatever the picture's edge cuts off.)
      if (bits) for (let y = y0; y < y0 + BLOCK; y++) for (let x = x0, byte = 0, n = 0; x < x0 + BLOCK; x++) {
        const c = x < x1 && y < y1 ? v[y * w + x] : list[0];
        byte |= (kind === PLAIN ? c : where[c]) << n;
        if ((n += bits) === 8) { data.push(byte); byte = n = 0; }
      }
      for (const n of list) where[n] = -1;
    }
    Object.assign(this, { w, h, wide, heads: at, data: Uint8Array.from(data) });
  }

  get bytes() { return this.heads.byteLength + this.data.byteLength; }

  /** The number at one pixel. */
  at(i, j) {
    const head = this.heads[Math.floor(j / BLOCK) * this.wide + Math.floor(i / BLOCK)], from = head >>> 3, kind = head & 7, x = i % BLOCK, y = j % BLOCK;
    if (!kind) return this.data[from];
    if (kind === PLAIN) return this.data[from + y * BLOCK + x];
    const bits = BITS[kind], n = x * bits;
    return this.data[from + (this.data[from + (1 << bits) + y * 2 * bits + (n >> 3)] >> (n & 7) & ((1 << bits) - 1))];
  }

  /** Take out the box of it `w` by `h` from (i0, j0), a row of `into` for each of its own. */
  read(i0, j0, w, h, into) {
    const { data, heads, wide } = this;
    for (let b = Math.floor(j0 / BLOCK); b * BLOCK < j0 + h; b++) for (let a = Math.floor(i0 / BLOCK); a * BLOCK < i0 + w; a++) {
      const head = heads[b * wide + a], from = head >>> 3, kind = head & 7, X = a * BLOCK, Y = b * BLOCK, x0 = Math.max(i0, X), x1 = Math.min(i0 + w, X + BLOCK), y1 = Math.min(j0 + h, Y + BLOCK), bits = BITS[kind];
      for (let y = Math.max(j0, Y); y < y1; y++) {
        let k = (y - j0) * w + x0 - i0;
        if (!kind) { into.fill(data[from], k, k + x1 - x0); continue; }
        if (kind === PLAIN) { for (let x = x0 - X, row = from + (y - Y) * BLOCK; x < x1 - X; x++) into[k++] = data[row + x]; continue; }
        const row = from + (1 << bits) + (y - Y) * 2 * bits, mask = (1 << bits) - 1;
        for (let n = (x0 - X) * bits; n < (x1 - X) * bits; n += bits) into[k++] = data[from + (data[row + (n >> 3)] >> (n & 7) & mask)];
      }
    }
    return into;
  }
}

const papers = [null, null];
/** A scratch canvas `w` by `h` at least, clear so far and a little beyond, shared by all that's put together piece by piece (`which`: there are two, for one laid on the other), or null with no canvas memory to be had: nothing on it lasts. */
export function scratch(w, h, which = 0) {
  let g = papers[which];
  if (!g || g.canvas.width < w || g.canvas.height < h) {
    const was = g?.canvas, wide = Math.max(w, was?.width ?? 300), deep = Math.max(h, was?.height ?? 300);
    if (was) was.width = was.height = 0;
    g = papers[which] = freshContext(wide, deep);
  } else g.clearRect(0, 0, w + ROUND, h + ROUND);
  return g;
}

const ROUND = 32; // pixels taken out all round what a tile shows of a picture, for what's smoothed over its edge

/** A picture of few colours, stowed: for one painted once and kept as long as the land it's on. */
export class Picture {
  /** Of `words`, a pixel each as a canvas has them (`canvasOf`), `w` by `h`. Null if it has too many colours for it. */
  static of(words, w, h) {
    const known = new Map(), inks = [], v = new Uint8Array(w * h);
    for (let k = 0, last = -1, n = 0; k < v.length; k++) {
      const c = words[k];
      if (c !== last) { last = c; n = known.get(c); if (n === undefined) { if (inks.length > 255) return null; known.set(c, n = inks.length); inks.push(c); } }
      v[k] = n;
    }
    return Object.assign(new Picture(), { w, h, stowed: new Packed(v, w, h), inks: Uint32Array.from(inks) });
  }

  get bytes() { return this.stowed.bytes + this.inks.byteLength; }

  /**
   * Lay it on `ctx`, its corner at (x, y) and `wide` by `high` there, but only what shows between `x0`, `y0` and `x1`, `y1` of it. `far`: from a copy of it at half the size, smoothed, for the glass drawn out.
   */
  lay(ctx, x, y, wide, high, { x0, y0, x1, y1 }, far) {
    const p = wide / this.w, q = high / this.h, even = (n) => 32 * Math.floor(n / 32); // (so it's halved, and halved again, just as the whole of it would be)
    const i0 = Math.max(0, even((x0 - x) / p) - ROUND), j0 = Math.max(0, even((y0 - y) / q) - ROUND), w = Math.min(this.w, even((x1 - x) / p) + 2 * ROUND) - i0, h = Math.min(this.h, even((y1 - y) / q) + 2 * ROUND) - j0;
    if (w <= 0 || h <= 0) return;
    const g = scratch(w, h);
    if (!g) return;
    const numbers = this.stowed.read(i0, j0, w, h, new Uint8Array(w * h)), im = new ImageData(w, h), words = new Uint32Array(im.data.buffer), { inks } = this;
    for (let k = 0; k < words.length; k++) words[k] = inks[numbers[k]];
    g.putImageData(im, 0, 0);
    if (!far) { ctx.drawImage(g.canvas, 0, 0, w, h, x + i0 * p, y + j0 * q, w * p, h * q); return; }
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2), half = scratch(hw, hh, 1);
    if (!half) return;
    half.drawImage(g.canvas, 0, 0, w, h, 0, 0, w / 2, h / 2);
    const u = wide / Math.ceil(this.w / 2), v = high / Math.ceil(this.h / 2);
    ctx.drawImage(half.canvas, 0, 0, hw, hh, x + (i0 / 2) * u, y + (j0 / 2) * v, hw * u, hh * v);
  }
}

/** What a picture painted as `words`, `w` by `h`, is kept as: stowed (`stowed`), or, if it has too many colours for that, a canvas of its own (`cv`) and one of half the size (`plain`). */
export function pictured(words, w, h) {
  const stowed = Picture.of(words, w, h);
  if (stowed) return { stowed };
  const cv = canvasOf(words, w, h), { cv: plain, g } = paperOf(Math.ceil(w / 2), Math.ceil(h / 2));
  g.drawImage(cv, 0, 0, w / 2, h / 2);
  return { cv, plain };
}

const LATELY = 30000;       // runs of pixels, of all the shapes together, whose paths are kept ready to be filled again
const lately = new Map();   // each shape whose path is kept -> it, the longest since it was filled first
let many = 0;               // (the runs of them all)

/** A shape in rows of pixels, to be filled with a patch: only its runs are kept (8 bytes each, where a browser's own path of them takes 40), and a path made of them as it's wanted. */
export class Shape {
  #runs = [];

  /** Add a run of pixels `w` long from (x, y), or as many rows of it as `h`. */
  rect(x, y, w, h) { this.#runs.push(x, y, w, h); }

  /** Nothing more is to be added to it. */
  done() { this.#runs = Int16Array.from(this.#runs); return this; }

  get bytes() { return this.#runs.byteLength; }

  /** The path of it, to be filled at once and not held on to. */
  path() {
    let path = lately.get(this);
    if (path) lately.delete(this);
    else {
      const v = this.#runs;
      path = new Path2D();
      for (let k = 0; k < v.length; k += 4) path.rect(v[k], v[k + 1], v[k + 2], v[k + 3]);
      many += v.length / 4;
    }
    lately.set(this, path);
    for (const old of lately.keys()) { if (many <= LATELY || old === this) break; lately.delete(old); many -= old.#runs.length / 4; }
    return path;
  }
}
