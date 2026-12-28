// The battle seen on a chart: what the glass shows drawn back past all its art. The whole map at once, very simply: the
// sea and its shallows, each kind of land in its own few flat colours, and a small mark for each ship, with the guns' arcs over
// them, and the course of the ship in hand to a mark like her own, hollow: her ghost. The land is the very picture the map page makes (sketch.js), of the land the battle is fought by, drawn finer; it's
// worked out a little at a time and kept as one small canvas while the battle lasts.

import { MAP } from './config.js';
import { DAY, lightNow } from './palette.js';
import { canvasOf, retire } from './pixels.js';
import { piecesOf, surveyed } from './sketch.js';

/** Pixels a side of the chart's picture of the land: first a rough one, there at once, then the one that's kept. */
const ACROSS = [100, 400];
/** ms a frame given to working it out: while it's being looked at, and while nobody's looking. */
const WORK = { seen: 8, unseen: 2 };
/** A ship's mark, pixels: this long, and this much more for each unit of her length; or her true length, if that's more. */
const MARK = { least: 9, unit: 0.13, line: 1.5 };
/** What a chart looks like by lamplight: laid over it at night. */
const LAMPLIGHT = 'rgba(6, 12, 40, 0.5)';
/** The colours of each side's marks, and of the line round them, to stand out from the sea and the land alike. */
const COLOURS = { player: ['#12398f', '#ffffff'], enemy: ['#d62f22', '#ffffff'], neutral: ['#f4f7fa', '#08182a'], none: ['#8793a0', '#08182a'] };

/** A path about (x, y), her head to `a`: long and pointed for a ship, a block for a battery. */
function markOf(ctx, x, y, a, long, fort) {
  const c = Math.cos(a), s = Math.sin(a), half = long / 2;
  const shape = fort ? [[0.8, -0.8], [0.8, 0.8], [-0.8, 0.8], [-0.8, -0.8]] : [[1.15, 0], [-0.85, 0.72], [-0.85, -0.72]];
  ctx.beginPath();
  for (const [u, v] of shape) ctx.lineTo(x + (c * u - s * v) * half, y + (s * u + c * v) * half);
  ctx.closePath();
}

/** How long a ship's mark is on the screen, pixels. */
export const markLength = (ship, cam) => Math.max(MARK.least + MARK.unit * ship.plan.length, ship.plan.length * cam.scale);

/** Where `ship` will be when the turn is done (`pose`): her mark over again, but pale and seen through. */
export function drawGhostMark(ctx, cam, ship, pose) {
  const p = cam.toScreen(pose.x, pose.y);
  ctx.save();
  ctx.lineJoin = 'round';
  markOf(ctx, p.x, p.y, pose.heading, markLength(ship, cam), false);
  for (const [width, stroke] of [[MARK.line + 2, 'rgba(8, 24, 42, 0.7)'], [MARK.line, '#ffffff']]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fill();
  ctx.restore();
}

export class ChartView {
  /** The chart of a battle's `land` (an `Island`, an `Archipelago`, or null on the open sea). */
  constructor(land) {
    this.cv = null;
    this.work = land ? this.#paint(piecesOf(land)) : null;
  }

  /** Whether there's more of it to draw. */
  get busy() { return !!this.work; }

  *#paint(pieces) {
    for (const across of ACROSS) {
      const pixels = yield* surveyed(pieces, across);
      this.cv = canvasOf(pixels, across, across, this.cv);
    }
  }

  /** Go on with the picture for a moment: a longer one while it's looked at (`seen`). */
  step(seen) {
    const until = performance.now() + (seen ? WORK.seen : WORK.unseen);
    while (this.work && performance.now() < until) if (this.work.next().done) this.work = null;
  }

  /** The battle's over: its canvas goes back. */
  furl() {
    retire(this.cv);
    this.cv = this.work = null;
  }

  /** The sea and the land, under all else. */
  drawGround(ctx, cam, w, h) {
    ctx.fillStyle = DAY.sea[2];
    ctx.fillRect(0, 0, w, h);
    if (this.cv?.width) {
      const p = cam.toScreen(-MAP.half, -MAP.half), side = 2 * MAP.half * cam.scale;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.cv, p.x, p.y, side, side);
      ctx.imageSmoothingEnabled = false;
    }
    if (lightNow() !== 'night') return;
    ctx.fillStyle = LAMPLIGHT;
    ctx.fillRect(0, 0, w, h);
  }

  /** The `ships` to be seen, each a mark in the colours she flies, headed as she is (grey, struck to nobody), and the `boats` between them, a dot each. */
  drawShips(ctx, cam, ships, boats) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineWidth = MARK.line;
    for (const s of ships) {
      const p = cam.toScreen(s.x, s.y);
      markOf(ctx, p.x, p.y, s.heading, markLength(s, cam), s.fort);
      [ctx.fillStyle, ctx.strokeStyle] = COLOURS[s.side ? (s.seemsNeutral ? 'neutral' : s.side) : 'none'];
      ctx.fill();
      ctx.stroke();
    }
    for (const b of boats) {
      const p = cam.toScreen(b.x, b.y);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      [ctx.fillStyle, ctx.strokeStyle] = COLOURS[b.team];
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}
