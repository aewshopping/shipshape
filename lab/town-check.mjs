// Proves the sample town is sound (lab/town.js): that wherever something stands, something is painted, so no sea shows behind a wall; and that it can
// be kept as colour numbers, a byte a pixel, in squares of `SQUARE` pixels with the empty ones left out (GUIDES/map-types.md, Ports). Half a minute.
//
//   node lab/town-check.mjs            both styles by day, and the first by night
import { STYLES, TOWN, paintTown, standing } from './town.js';

const SQUARE = 128, { W, H, x: X, y: Y } = TOWN, UNIT = TOWN.w / W;
const stood = new Uint8Array(W * H);
for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) stood[k] = standing(X + (i + 0.5) * UNIT, Y + (j + 0.5) * UNIT).m ? 1 : 0;

let amiss = 0;
for (const [when, look] of [...Object.keys(STYLES).map((s) => ['day', s]), ['night', Object.keys(STYLES)[0]]]) {
  const colours = new Set(), squares = new Set();
  let bare = 0, first = null;
  const start = Date.now();
  paintTown(when, (from, to, { im, un }) => {
    const px = new Uint32Array(im.buffer), shade = new Uint32Array(un.buffer);
    for (let j = from, k = 0; j < to; j++) for (let i = 0; i < W; i++, k++) {
      if (px[k]) colours.add(px[k]);
      if (px[k] || shade[k]) squares.add(Math.floor(j / SQUARE) * 1000 + Math.floor(i / SQUARE));
      if (!px[k] && stood[j * W + i]) { bare++; first ??= [i, j]; }
    }
  }, 0, 1, 96, look);
  const fits = colours.size < 254; // (a number for nothing there, and one for the shadow on the ground)
  if (bare || !fits) amiss++;
  console.log(`${look} by ${when}: ${bare ? `${bare} pixels show what's behind, the first at ${first}` : 'nothing shows through'}; ${colours.size} colours${fits ? '' : ', too many for a byte'}; ${squares.size} squares, ${((squares.size * SQUARE * SQUARE) / 1048576).toFixed(1)} MB; ${((Date.now() - start) / 1000).toFixed(1)} s`);
}
console.log(amiss ? 'Something is amiss.' : 'All sound.');
process.exit(amiss ? 1 : 0);
