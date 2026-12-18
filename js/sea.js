// The open sea, in the same pixel art as the ships: one bright blue, with
// little crests that grow, glint and fade in steps, drifting with the water.
// The crests are fixed to the sea (they slide past as the glass follows the
// ships) and spaced by screen pixels, so the sea never looks empty or crowded
// at any zoom, however fine the pixels of art are drawn.

import { RAMPS } from './palette.js';
import { ART_UNIT, snapper, hash } from './pixels.js';

const R = RAMPS;
const LENGTHS = [1, 3, 5, 3]; // a crest's length in pixels as it rises and falls

export class Sea {
  constructor() {
    this.drift = 0; // how far the crests have run before the wind
  }

  /** Paint the sea over the whole screen. `cam` is the CameraRig, `w`×`h` the screen in pixels. */
  draw(ctx, cam, w, h, time, dt) {
    ctx.fillStyle = R.sea[3];
    ctx.fillRect(0, 0, w, h);
    this.drift += dt * 1.2;
    const s = cam.scale;
    const pr = Math.abs(ctx.getTransform().a) || 1;
    const p = Math.max(s / ART_UNIT, 1 / pr); // CSS pixels a pixel of art, never finer than the screen's own
    const dev = snapper(ctx);
    // Crests about 72 to 144 screen pixels apart, however fine the pixels: a power of two in world units.
    const step = 2 ** Math.ceil(Math.log2(72 / s));
    const tl = cam.toWorld(-40, -40);
    const br = cam.toWorld(w + 40, h + 40);
    const drift = this.drift;
    for (let i = Math.floor((tl.x - drift) / step); i <= Math.ceil((br.x - drift) / step); i++) {
      for (let j = Math.floor(tl.y / step); j <= Math.ceil(br.y / step); j++) {
        const r = hash(i, j, step);
        if (r < 0.3) continue;
        const f = Math.floor(time * 4 + r * 40) % 6;
        if (f >= 4) continue; // a moment of flat water between crests
        const L = LENGTHS[f] + (r > 0.8 ? 2 : 0);
        const at = cam.toScreen((i + hash(j, i, 7)) * step + drift, (j + hash(i + 3, j, 5)) * step);
        ctx.fillStyle = f === 2 ? R.sea[5] : R.sea[4];
        ctx.fillRect(dev(at.x - (L * p) / 2), dev(at.y), dev(L * p), dev(p));
        if (f === 2 && L >= 5) ctx.fillRect(dev(at.x - p), dev(at.y - p), dev(3 * p), dev(p));
      }
    }
  }
}
