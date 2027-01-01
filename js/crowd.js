// A crowd of sailors on a card or in the pool (`deckPage.js`): every man of them the very picture of him on the battle's map, wooden legs and all, drawn small and standing
// in rows, filled from the top (the owner's), as close as it takes for all of them to be seen. And which of them a finger's on.

import { drawMan } from './crewArt.js';

/** CSS pixels to a pixel of a sailor's picture, about; how many of those he's wide and tall. */
const DOT = 2;
const WIDE = 5;
const TALL = 8;
/** How far apart they stand, in the same, side by side and one row from the next, from the most there's ever room for to the closest they're packed: one row no more than just over another's feet till there's no help for it, as that hides a wooden leg. */
const PACKED = [[6, 9], [5.5, 9], [5, 9], [5, 8], [5, 7], [4.5, 7], [4, 7], [4, 6], [3.5, 6], [3, 6], [3, 5], [2.5, 4], [2, 3]];

export class Crowd {
  constructor(canvas) {
    this.canvas = canvas;
    this.men = [];
    this.places = [];
  }

  /** Draw `men` (the campaign's), the first of them at the top left. */
  show(men) {
    const cv = this.canvas, pr = window.devicePixelRatio || 1, W = Math.round(cv.clientWidth * pr), H = Math.round(cv.clientHeight * pr);
    this.men = men;
    this.places = [];
    if (!W || !H) return; // (out of sight: drawn when it's shown)
    if (cv.width !== W || cv.height !== H) Object.assign(cv, { width: W, height: H });
    const ctx = cv.getContext('2d');
    if (!ctx) return; // (no canvas memory: the numbers under it will have to do)
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = false;
    const d = Math.max(1, Math.round(DOT * pr));
    const colsAt = (across) => Math.max(1, Math.floor((W / d - WIDE - 2) / across) + 1);
    const [across, down] = PACKED.find(([x, y]) => TALL + 2 + (Math.ceil(men.length / colsAt(x)) - 1) * y <= H / d) ?? PACKED.at(-1);
    const cols = colsAt(across), left = (W - ((cols - 1) * across + WIDE) * d) / 2 + (WIDE / 2) * d;
    men.forEach((m, k) => {
      const x = left + (k % cols) * across * d, y = (TALL + 1 + Math.floor(k / cols) * down) * d;
      this.places[k] = { x: x / pr, y: (y - (TALL / 2) * d) / pr };
      drawMan(ctx, { ...m, team: 'player' }, x, y, d, 'front', 'stand');
    });
  }

  /** Which of them is nearest to where `e`, a tap, fell (by the keyboard, the first). */
  nearest({ clientX, clientY, detail }) {
    if (!detail) return 0;
    const box = this.canvas.getBoundingClientRect(), far = (p) => Math.hypot(p.x - (clientX - box.left), p.y - (clientY - box.top));
    return this.places.reduce((best, p, k) => (far(p) < far(this.places[best]) ? k : best), 0);
  }

  /** Give its canvas's memory up, as the page goes. */
  strike() { this.canvas.width = this.canvas.height = 0; }
}
