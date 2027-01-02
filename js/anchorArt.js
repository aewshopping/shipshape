// How a ship's anchors look (`orders.anchor`; `Ship.atAnchor` has the rules):
// one flung from her bow and one from her stern on the end of a cable, in an
// arc like a tow line's, and a ring where each goes in; then the cable running
// out after it, slanting down till it's lost in the deep. Hove up, it all comes
// back the way it went. In pixels, like the tow line (`towArt.js`), whose rope it is.

import { ART_UNIT, snapper } from './pixels.js';
import { RAMPS } from './palette.js';
import { onShip, rope } from './towArt.js';

/** Seconds an anchor is in the air, and then its cable running out; and how much quicker, or slower, each is undone. */
const FLIES = 0.7;
const RUNS = 1.3;
const WEIGHS = 1.2;
/** For a frigate, in units: how far off her side an anchor goes in, how far its cable's seen going down beyond, and how high it's flung. */
const OUT = 7;
const DOWN = 9;
const HIGH = 4;
/** How far off her keel each cable leads (radians): the bow's to port, the stern's to starboard, clear of her bowsprit and her ensign. */
const LEADS = [-0.55, Math.PI - 0.55];

/** An anchor, hung upright from its ring: `w` its stock, a letter a pixel of art. */
const ANCHOR = [
  '...o...',
  '..o.o..',
  '.wwwww.',
  '...i...',
  '...i...',
  'l..i..l',
  'll.i.ll',
  '.lliil.',
  '...l...',
];

/** Where each of a ship's two cables leaves her, in her own frame, and the way it leads from there. */
function hawses(ship) {
  const { plan } = ship;
  const { stern, stem } = plan.lines;
  const bow = stem - 0.07 * plan.length, aft = stern + 0.4;
  return [[bow, -plan.halfWidth(bow) * 0.8], [aft, plan.halfWidth(aft) * 0.75]].map(([x, y], k) => ({ x, y, ux: Math.cos(LEADS[k]), uy: Math.sin(LEADS[k]) }));
}

/** Every ship's anchors, in a battle. */
export class Anchors {
  constructor() {
    this.out = new Map(); // ship -> how far they've gone down: 0 stowed, 1 in the water, 2 all their cable out
    this.time = 0;
  }

  /** Whether any are on their way down or up. */
  get busy() {
    return [...this.out].some(([s, f]) => f < 2 || !s.atAnchor);
  }

  /** After `dt` seconds: those of the `ships` ordered let go or hove up; each that strikes the water makes its splash in `effects`. */
  update(dt, ships, effects) {
    this.time += dt;
    for (const s of ships) {
      const was = this.out.get(s);
      if (s.sinking || s.escaped) {
        this.out.delete(s); // gone with her
        continue;
      }
      if (!s.atAnchor && was === undefined) continue;
      // (One at anchor when she's first seen has been there all night.)
      if (was === undefined && !this.seen?.has(s)) {
        this.out.set(s, 2);
        continue;
      }
      const f = was ?? 0;
      const rate = (f < 1 ? 1 / FLIES : 1 / RUNS) * (s.atAnchor ? 1 : -WEIGHS);
      const now = Math.max(0, Math.min(2, f + rate * dt));
      if ((f < 1) !== (now < 1)) for (const h of hawses(s)) {
        const at = onShip(s, this.#reach(s, h, 1));
        effects.splash(at.x, at.y, s.plan.length < 20);
      }
      if (now > 0) this.out.set(s, now);
      else this.out.delete(s);
    }
    this.seen = new Set(ships);
  }

  /** The place `f` of the way to where the anchor at `h` goes in (1), or beyond, where its cable's lost to sight (2), in her own frame. */
  #reach(ship, h, f) {
    const k = Math.max(0.5, Math.min(1.25, ship.plan.length / 34));
    const d = k * (OUT * Math.min(1, f) + DOWN * Math.max(0, f - 1));
    return { x: h.x + h.ux * d, y: h.y + h.uy * d };
  }

  /** Draw those of `ships`, under the ships themselves: each cable comes from beneath her rail. */
  draw(ctx, cam, ships) {
    const p = cam.scale / ART_UNIT; // CSS pixels a pixel of art
    const dev = snapper(ctx);
    for (const s of ships) {
      const f = this.out.get(s);
      if (f === undefined) continue;
      for (const [k, h] of hawses(s).entries()) {
        const put = (at, lift = 0) => { const w = onShip(s, at), q = cam.toScreen(w.x, w.y); return { x: q.x, y: q.y - lift * cam.scale }; };
        const from = put(h);
        if (p * Math.abs(ctx.getTransform().a) < 1) {
          this.#far(ctx, f < 1 ? [0, 0.25, 0.5, 0.75, 1].map((u) => put(this.#reach(s, h, f * u), HIGH * Math.sin(Math.PI * f * u))) : [from, put(this.#reach(s, h, 1))], f < 1 ? null : put(this.#reach(s, h, f)));
          continue;
        }
        if (f < 1) {
          // In the air: a hump of rope behind it.
          const arc = (u) => put(this.#reach(s, h, f * u), HIGH * Math.sin(Math.PI * f * u) * Math.min(1, s.plan.length / 34));
          rope(ctx, cam, [0, 0.25, 0.5, 0.75, 1].map(arc));
          this.#anchor(ctx, arc(1), p, dev);
          continue;
        }
        const dip = put(this.#reach(s, h, 1));
        this.#sunk(ctx, dip, put(this.#reach(s, h, f)), p, dev);
        rope(ctx, cam, [from, dip]);
        this.#ripple(ctx, dip, p, dev, k);
      }
    }
  }

  /** From far off, a pixel of art smaller than one of the screen: a fine stroke through `pts` for the cable, and a fainter one on from there down to `deep`, or the anchor a dot at the end of it. */
  #far(ctx, pts, deep) {
    const end = pts[pts.length - 1];
    const line = (through, col, w) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      through.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.stroke();
    };
    if (deep) line([end, deep], RAMPS.sea[1], 0.7);
    line(pts, RAMPS.wood[4], 1);
    if (deep) return;
    ctx.fillStyle = RAMPS.iron[1];
    ctx.fillRect(end.x - 1, end.y - 1, 2, 2);
  }

  /** The cable under water, from `a` to `b`: paler in the sea's own colours the deeper it goes, and then broken, till there's no more to be seen. */
  #sunk(ctx, a, b, p, dev) {
    const n = Math.round(Math.hypot(b.x - a.x, b.y - a.y) / p);
    for (let i = 1; i <= n; i++) {
      const deep = i / n;
      if (deep > 0.45 && i % 2) continue;
      if (deep > 0.75 && i % 4) continue;
      ctx.fillStyle = deep < 0.3 ? RAMPS.sea[0] : RAMPS.sea[1];
      ctx.fillRect(dev(Math.round((a.x + (b.x - a.x) * deep) / p) * p), dev(Math.round((a.y + (b.y - a.y) * deep) / p) * p), dev(p), dev(p));
    }
  }

  /** A little water stirred about the cable where it goes in. */
  #ripple(ctx, at, p, dev, k) {
    const beat = (this.time * 0.45 + k * 0.5) % 1;
    const r = 1 + Math.floor(beat * 3);
    ctx.fillStyle = RAMPS.sea[beat < 0.5 ? 5 : 4];
    const x = Math.round(at.x / p), y = Math.round(at.y / p);
    for (const [i, j] of [[-r - 1, 0], [r + 1, 0], [-r, 1], [r, 1], [-r, -1], [r, -1]]) ctx.fillRect(dev((x + i) * p), dev((y + j) * p), dev(p), dev(p));
  }

  /** An anchor hung from `at`. */
  #anchor(ctx, at, p, dev) {
    const cols = { o: RAMPS.iron[2], i: RAMPS.iron[1], l: RAMPS.iron[3], w: RAMPS.wood[3] };
    const x = Math.round(at.x / p) - 3, y = Math.round(at.y / p);
    ANCHOR.forEach((row, j) => [...row].forEach((c, i) => {
      if (c === '.') return;
      ctx.fillStyle = cols[c];
      ctx.fillRect(dev((x + i) * p), dev((y + j) * p), dev(p), dev(p));
    }));
  }
}
