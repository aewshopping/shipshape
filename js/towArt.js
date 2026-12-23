// How a tow line looks (`tow.js` has its rules): the rope itself, in pixels
// like the ships, and, while the captains plan, where it will bring the ships
// on it. The game and the bench (lab/towing.html) both draw it from here.

import { ART_UNIT, snapper } from './pixels.js';
import { RAMPS } from './palette.js';

/** Pieces the rope is drawn in, end to end. */
const BENDS = 16;
/** How deep a slack rope hangs on the screen, of the bight its length would make. */
const HANG = 0.6;

/** The line, from bitts to bitts: straight when it's taut, hanging in a bight when there's slack in it. */
export function drawTow(ctx, cam, tow) {
  const p = cam.scale / ART_UNIT; // CSS pixels a pixel of art
  const dev = snapper(ctx);
  const [a, b] = [[tow.a, tow.la], [tow.b, tow.lb]].map(([s, at]) => {
    const c = Math.cos(s.heading);
    const n = Math.sin(s.heading);
    return cam.toScreen(s.x + at.x * c - at.y * n, s.y + at.x * n + at.y * c);
  });
  const sag = Math.sqrt(Math.max(0, tow.length ** 2 - tow.span ** 2) * 0.375) * HANG * cam.scale;
  const pts = Array.from({ length: BENDS + 1 }, (_, k) => {
    const t = k / BENDS;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t + 4 * t * (1 - t) * sag };
  });
  const run = (dy, col) => {
    ctx.fillStyle = col;
    for (let k = 0; k < BENDS; k++) {
      const [u, v] = [pts[k], pts[k + 1]];
      const m = Math.max(1, Math.ceil(Math.hypot(v.x - u.x, v.y - u.y) / p));
      for (let i = 0; i <= m; i++) {
        const x = u.x + ((v.x - u.x) * i) / m;
        const y = u.y + ((v.y - u.y) * i) / m + dy;
        ctx.fillRect(dev(Math.round(x / p) * p), dev(Math.round(y / p) * p), dev(p), dev(p));
      }
    }
  };
  run(p, RAMPS.wood[1]);
  run(0, tow.strain > 0.02 ? RAMPS.wood[6] ?? RAMPS.wood[5] : RAMPS.wood[5]);
  ctx.fillStyle = RAMPS.iron[1];
  for (const q of [a, b]) ctx.fillRect(dev(q.x - p), dev(q.y - p), dev(2 * p), dev(2 * p));
}

/** Where a line will bring a ship of `plan`, from `foresee`: her track dotted in white, and her hull drawn whole where she'll end. */
export function drawForeseen(ctx, cam, plan, track) {
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  for (let i = 3; i < track.length - 1; i += 3) {
    const p = cam.toScreen(track[i].x, track[i].y);
    ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
  }
  const end = track[track.length - 1];
  const c = Math.cos(end.heading);
  const n = Math.sin(end.heading);
  const { stern, stem } = plan.lines;
  const rim = Array.from({ length: 25 }, (_, i) => stern + ((stem - stern) * i) / 24);
  ctx.beginPath();
  for (const [lx, ly] of [...rim.map((x) => [x, plan.halfWidth(x)]), ...rim.reverse().map((x) => [x, -plan.halfWidth(x)])]) {
    const p = cam.toScreen(end.x + lx * c - ly * n, end.y + lx * n + ly * c);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}
