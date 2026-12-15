// The open sea, drawn flat in the same bright cartoon style as the ships: a
// cheerful blue, with little white wave crests dotted about. The crests are
// fixed to the sea (they slide past as the glass follows the ships), and new
// ones fade in between the old as the glass is pulled in close, so the sea
// never looks empty or crowded.

const TAU = Math.PI * 2;

/** A steady pseudo-random number in [0, 1) for a grid cell, so each crest keeps its place. */
function hash(i, j, k = 0) {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class Sea {
  constructor() {
    this.drift = 0; // how far the crests have run before the wind
  }

  /** Paint the sea over the whole screen. `cam` is the CameraRig, `w`×`h` the screen in pixels. */
  draw(ctx, cam, w, h, time, dt) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#2c98d4');
    g.addColorStop(1, '#2387c6');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    this.drift += dt * 1.2;
    // Crest spacing in world units: a power of two that keeps them 45–90 px apart.
    const s = cam.scale;
    const level = Math.log2(70 / s);
    const lo = Math.floor(level);
    const fade = level - lo; // the finer set fades out as the glass draws back
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#ffffff';
    this.#crests(ctx, cam, w, h, time, 2 ** lo, 0.55 * (1 - fade));
    this.#crests(ctx, cam, w, h, time, 2 ** (lo + 1), 0.55);
  }

  /** One set of crests, a jittered grid `step` world units apart. */
  #crests(ctx, cam, w, h, time, step, alpha) {
    if (alpha < 0.02) return;
    const s = cam.scale;
    const tl = cam.toWorld(-40, -40);
    const br = cam.toWorld(w + 40, h + 40);
    const drift = this.drift;
    const i0 = Math.floor((tl.x - drift) / step);
    const i1 = Math.ceil((br.x - drift) / step);
    const j0 = Math.floor(tl.y / step);
    const j1 = Math.ceil(br.y / step);
    const size = Math.min(16, Math.max(5, step * s * 0.17)); // a crest's half-width in pixels
    ctx.lineWidth = Math.max(1.6, size * 0.28);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        // Thin them a little, at random, so they don't read as a grid.
        const r = hash(i, j, step);
        if (r < 0.25) continue;
        const wx = (i + hash(i, j, 1)) * step + drift;
        const wy = (j + hash(j, i, 2)) * step;
        const p = cam.toScreen(wx, wy);
        // Each crest rises and falls, then a moment flat.
        const bob = Math.sin(time * 1.3 + r * TAU);
        const k = size * (0.75 + 0.25 * bob);
        // A little curl, or two side by side, like the waves in a child's picture book.
        ctx.moveTo(p.x - k, p.y);
        ctx.quadraticCurveTo(p.x - k * 0.5, p.y - k * 0.7, p.x, p.y);
        if (r > 0.6) ctx.quadraticCurveTo(p.x + k * 0.5, p.y - k * 0.7, p.x + k, p.y);
      }
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}
