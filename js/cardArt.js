// The picture on a ship's card: each kind of ship coming on under sail, seen from off her bow, in the same big flat pixels as the captains on theirs. A card's to be known at a glance, so she's drawn as what's most her own: her size, how many masts and
// what's set on them, and colours no other kind has, with the one thing that makes her what she is made much of (a mortar, a row of oars, a whale), and behind her two colours no other kind has either (`BACKS`).
// What she's lost isn't drawn (the owner's: nobody could see the difference): her card says she's hurt, and counts the guns she has left (deckPage.js).
//
// Each is put together by hand on a grid of `CARD_W` by `CARD_H` cells, every cell one flat colour (of the palette, always the day's, but for what's behind her), nothing shaded finer than that. She lies wholly within columns 1 to 22 and rows 1 to `KEEL`, with nothing drawn on the cells about them: a clear cell all
// round her (the owner's), the one below her being just above the strip her guns and hands are written on.

import { DAY, word } from './palette.js';
import { freshContext } from './pixels.js';

/** The picture's size, in pixels of art. */
const CARD_W = 24, CARD_H = 25;
/** The lowest row of her. */
const KEEL = 18;

/** A grid of cells to be coloured, the later over the earlier. */
class Grid {
  constructor() { this.words = new Uint32Array(CARD_W * CARD_H); }

  /** The cells from column `x` to `x2` of rows `y` to `y2`, all of one colour (a ramp and a tone). */
  box(x, y, x2, y2, [ramp, tone]) {
    for (let j = y; j <= y2; j++) for (let i = x; i <= x2; i++) this.words[j * CARD_W + i] = word(DAY[ramp][tone]);
  }

  dot(x, y, col) { this.box(x, y, x, y, col); }

  /** Cells drawn as rows of letters from (x, y), `key` giving each letter's colour. */
  draw(x, y, rows, key) { rows.forEach((row, j) => [...row].forEach((ch, i) => { if (key[ch]) this.dot(x + i, y + j, key[ch]); })); }
}

const WOOD = ['wood', 1], PALE = ['wood', 4], INK = ['ink', 0], WHITE = ['white', 5], GUN = ['iron', 0];
/** The letters iron and timber are drawn in: iron lit (`l`) to shaded (`d`), a dark mouth (`k`), timber lit and not. */
const METAL = { k: INK, l: ['iron', 4], L: ['iron', 3], m: ['iron', 2], d: ['iron', 1], W: ['wood', 4], w: ['wood', 2] };
const CANVAS = { lit: ['canvas', 3], shade: ['canvas', 2] };

/**
 * Her hull, her stem toward us at the left and her side running away to the right: from column `x` to `x2`, her rail at row `y` (`stern`, rows higher at her stern, and `bow`, at her bow) and her lowest row `foot`, painted `side` with `band`s across it (each `[row, colour]`) and a `rail`.
 * Every port in `ports` (`[column, row]`) has a gun in it.
 */
function hull(g, { x, x2, y, foot = KEEL, bow = 1, stern = 1, side, dark, rail, bands = [], ports = [] }) {
  for (let j = Math.min(y - bow, y - stern); j <= foot; j++) {
    const lean = Math.max(0, Math.floor((j - (y - bow)) / 2)), l = x + lean, r = x2 - Math.max(0, Math.floor((j - y) / 3));
    for (let i = l; i <= r; i++) {
      const top = i < x + 5 ? y - bow : i > x2 - 5 ? y - stern : y;
      if (j < top) continue;
      const near = i > l + 1; // (the two cells ahead of her stem are her other bow, in the shade)
      const band = bands.find(([row]) => row === j);
      g.dot(i, j, j === top ? rail : i === l + 1 && j > top ? PALE : !near ? dark : band ? band[1] : side);
    }
  }
  for (const [i, j] of ports) { g.dot(i, j, INK); g.dot(i, j + 1, GUN); }
}

/** A mast at column `x` from row `foot` up to `top`. */
const mast = (g, x, top, foot) => g.box(x, top, x, foot, WOOD);

/** Square sails on a mast at `x`, one over another: each `[top row, bottom row, half its width]`, bellied toward us, shaded down the side away from the sun, on a yard. */
function square(g, x, sails, cloth = CANVAS) {
  for (const [top, foot, half] of sails) {
    g.box(x - half, top, x + half, top, WOOD);
    for (let j = top + 1; j <= foot; j++) {
      g.box(x - half + (j === foot ? 1 : 0), j, x + half, j, cloth.lit);
      g.box(x + half, j, x + half, j, cloth.shade);
    }
    g.box(x - half + 1, foot, x + half, foot, cloth.shade);
  }
}

/** A sail with three corners, its upright edge at column `x` from row `top` to `foot`, running out `reach` columns at its foot, to the right or (less than nothing) the left. */
function corner(g, x, top, foot, reach, cloth = CANVAS) {
  for (let j = top; j <= foot; j++) {
    const n = Math.round((Math.abs(reach) * (j - top + 1)) / (foot - top + 1));
    if (!n) continue;
    g.box(reach > 0 ? x : x - n + 1, j, reach > 0 ? x + n - 1 : x, j, cloth.lit);
    g.dot(reach > 0 ? x + n - 1 : x, j, cloth.shade);
  }
  g.box(reach > 0 ? x : x + reach + 1, foot, reach > 0 ? x + reach - 1 : x, foot, cloth.shade);
}

/** Oars from her side, one from each of `xs`, at row `y`, reaching out below her. */
const oars = (g, xs, y) => { for (const x of xs) { g.dot(x, y, PALE); g.dot(x - 1, y + 1, WOOD); g.dot(x - 2, y + 2, WOOD); } };
/** Her pennant, flying from the head of a mast. */
const pennant = (g, x, y, col = ['red', 2], long = 3) => g.box(x + 1, y, x + long, y, col);
/** One of her people, seen over her rail. */
const hand = (g, x, y, skin, hat = ['blue', 1], shirt = ['white', 5]) => { g.dot(x, y, hat); g.dot(x, y + 1, ['skin', skin]); g.dot(x, y + 2, shirt); };

/** A gunboat's one great gun from the side, her muzzle to the left with a heavy ring about it, lit along the top, on its carriage. */
const CANNON = [
  'lL........',
  'lLllllllL.',
  'LmLLLLLLmL',
  'mdmmmmmmdm',
  'mdddddddd.',
  'dd.WWWWWW.',
  '..wwwwwwww',
];

/**
 * A mortar cocked up at half a right angle to throw to the left: short, fat and quite straight, a heavy ring about its black mouth, lit along the top, its breech round and sunk between the cheeks of its bed.
 * (Every row's as wide as the last and one cell on, so its sides are true: keep them so.)
 */
const MORTAR = [
  '...kk......',
  '..kkll.....',
  '.kkllL.....',
  'kkllLdm....',
  'kllLdmmm...',
  '.LLddmmmm..',
  '..ddddmmmm.',
  '...ddddmmm.',
  '.WWWddddWW.',
  'wwwwwwwwwww',
];

/** Each kind of ship. */
const SHIPS = {
  /** Two men and their oars. */
  rowboat(g) {
    hand(g, 9, 9, 1, ['red', 2]); hand(g, 14, 9, 4, ['blue', 2]);
    g.box(9, 11, 10, 13, ['white', 5]); g.box(14, 11, 15, 13, ['red', 2]);
    hull(g, { x: 4, x2: 19, y: 14, foot: 17, side: ['wood', 3], dark: ['wood', 1], rail: ['wood', 5], bands: [[16, ['wood', 2]]] });
    for (const [x, y] of [[4, 15], [3, 16], [2, 17], [1, 18], [12, 15], [11, 16], [10, 17], [9, 18], [20, 15], [21, 16], [22, 17]]) g.dot(x, y, ['wood', 0]);
  },
  /** All gun: one great piece over the bow, and oars. */
  gunboat(g) {
    hand(g, 14, 10, 2, ['red', 1]); hand(g, 17, 9, 0, ['red', 1]); hand(g, 20, 9, 3, ['red', 1]);
    hull(g, { x: 4, x2: 22, y: 13, foot: 16, side: ['turf', 3], dark: ['turf', 0], rail: ['turf', 5] });
    g.draw(1, 6, CANNON, METAL);
    oars(g, [10, 13, 16, 19], 16);
  },
  /** One tall mast, and every sail on it a triangle. */
  sloop(g) {
    corner(g, 10, 3, 12, -8);
    corner(g, 12, 2, 12, 9);
    mast(g, 11, 1, 14); pennant(g, 11, 1, ['blue', 2]);
    hull(g, { x: 3, x2: 20, y: 14, side: ['blue', 2], dark: ['blue', 0], rail: ['gold', 2], ports: [[8, 16], [11, 16], [14, 16], [17, 16]] });
  },
  /** Two masts of square sails, over a black side with a white band. */
  brig(g) {
    for (const [x, top] of [[16, 2], [8, 1]]) {
      mast(g, x, top, 14); pennant(g, x, top);
      square(g, x, [[top + 1, top + 4, 2], [top + 5, top + 8, 3], [top + 9, 12, 3]]);
    }
    hull(g, { x: 3, x2: 21, y: 14, side: INK, dark: ['ink', 1], rail: ['wood', 3], bands: [[16, WHITE]], ports: [[8, 16], [11, 16], [14, 16], [17, 16]] });
  },
  /** Three masts, a gold band, and a longer side. */
  frigate(g) {
    for (const [x, top, wide] of [[18, 3, 2], [12, 1, 3], [6, 2, 3]]) {
      mast(g, x, top, 14); pennant(g, x, top, ['gold', 2]);
      square(g, x, [[top + 1, top + 3, wide - 1], [top + 4, top + 7, wide], [top + 8, 12, wide]]);
    }
    hull(g, { x: 1, x2: 22, y: 14, stern: 2, side: ['red', 1], dark: ['red', 0], rail: ['gold', 2], bands: [[16, ['gold', 2]]], ports: [[5, 16], [8, 16], [11, 16], [14, 16], [17, 16]] });
  },
  /** Two rows of guns: a wall of a ship, with no room on the card for more of her. */
  line(g) {
    for (const [x, top, wide] of [[18, 3, 2], [12, 1, 3], [6, 2, 3]]) {
      mast(g, x, top, 12); pennant(g, x, top, ['violet', 1]);
      square(g, x, [[top + 1, top + 4, wide], [top + 5, 9, wide]]);
    }
    hull(g, { x: 1, x2: 22, y: 11, stern: 2, side: INK, dark: ['ink', 1], rail: ['gold', 2], bands: [[12, ['gold', 1]], [13, ['gold', 2]], [15, ['gold', 1]], [16, ['gold', 2]]] });
    for (const x of [6, 9, 12, 15, 18]) { g.dot(x, 13, INK); g.dot(x, 12, ['red', 2]); g.dot(x, 16, INK); g.dot(x, 15, ['red', 2]); }
  },
  /** Long, low and red, with one striped sail like a wing and oars from end to end. */
  galley(g) {
    const luff = (j) => 5 + Math.round((11 - j) * 0.95);
    for (let j = 1; j <= 11; j++) {
      for (let i = luff(j); i <= 17 + Math.round((j - 1) / 3); i++) g.dot(i, j, (i + 40 - j) % 4 < 2 ? ['red', 2] : WHITE);
      g.dot(luff(j) - 1, j, WOOD); // her long slanting yard
    }
    mast(g, 12, 5, 13);
    hull(g, { x: 3, x2: 22, y: 13, foot: 16, bow: 0, stern: 3, side: ['red', 1], dark: ['red', 0], rail: ['gold', 2] });
    g.box(1, 15, 5, 15, ['gold', 1]); // her beak
    g.box(1, 12, 6, 12, ['iron', 1]); g.box(3, 11, 6, 11, ['iron', 2]);
    oars(g, [7, 9, 11, 13, 15, 17, 19, 21], 16);
  },
  /** A great mortar in the middle of her, a shell on its way, and her masts set aft out of its road. */
  bomb(g) {
    for (const [x, top, sails, long] of [[20, 4, [[5, 7, 1], [8, 12, 2]], 2], [16, 1, [[2, 6, 1], [7, 12, 2]], 3]]) {
      mast(g, x, top, 14); pennant(g, x, top, ['fire', 1], long);
      square(g, x, sails, { lit: ['white', 4], shade: ['white', 3] });
    }
    hull(g, { x: 1, x2: 22, y: 14, side: ['violet', 1], dark: ['violet', 0], rail: ['fire', 1], bands: [[16, ['violet', 0]]], ports: [[13, 15], [17, 15]] });
    g.draw(3, 4, MORTAR, METAL);
    g.draw(1, 1, ['.kkf', 'klkk', 'kkkk', '.kk.'], { ...METAL, f: ['fire', 1] });
  },
  /** Tan sails, a blue-green side, and her nets hung out. */
  trawler(g) {
    const tan = { lit: ['tan', 3], shade: ['tan', 2] };
    corner(g, 9, 3, 11, -7, tan); corner(g, 11, 2, 11, 7, tan); mast(g, 10, 1, 14);
    corner(g, 19, 6, 11, 4, tan); mast(g, 18, 5, 14);
    hull(g, { x: 2, x2: 21, y: 13, bow: 2, side: ['fern', 4], dark: ['fern', 1], rail: ['white', 5] });
    g.draw(10, 14, ['nnnnnnn', 'n.n.n.n', '.n.n.n.', '..n.n..'], { n: ['straw', 5] });
  },
  /** A whale alongside, his flukes in the air. */
  whaler(g) {
    for (const [x, top] of [[18, 2], [11, 1]]) {
      mast(g, x, top, 13);
      square(g, x, [[top + 1, top + 4, 2], [top + 5, 10, 3]], { lit: ['canvas', 2], shade: ['canvas', 0] });
    }
    hull(g, { x: 5, x2: 22, y: 13, foot: 17, side: ['wood', 2], dark: ['wood', 0], rail: ['wood', 4], bands: [[15, ['wood', 1]]] });
    g.draw(1, 7, ['bb...bb', 'bbb.bbb', '.bbbbb.', '..bbb..', '..bb...', '..bb...', '..bb...', '..bb...', '..bbb..', '...bbb.', '...bbbb'], { b: ['iron', 1] });
    g.draw(5, 16, ['.....bbbbbbbbb...', '..bbbbbbbbbbbwbb.', '..lllllllllllll..'], { b: ['iron', 1], l: ['iron', 3], w: WHITE });
  },
  /** Round as a cheese, orange as a Dutchman's scarf, with bales on deck. */
  fluyt(g) {
    for (const [x, wide] of [[17, 3], [8, 4]]) {
      mast(g, x, 1, 11); pennant(g, x, 1, ['fire', 1]);
      square(g, x, [[2, 4, 2], [5, 9, wide]]);
      g.box(x - wide + 1, 7, x + wide - 1, 7, ['fire', 1]); // a broad stripe across her courses
    }
    hull(g, { x: 3, x2: 21, y: 12, stern: 3, side: ['fire', 1], dark: ['fire', 0], rail: ['green', 0], bands: [[14, ['green', 0]], [17, ['wood', 2]], [18, ['wood', 2]]] });
    g.box(20, 13, 22, 13, ['fire', 1]); g.box(20, 14, 22, 14, ['green', 0]); g.box(20, 15, 22, 16, ['fire', 1]); g.box(19, 17, 21, 18, ['wood', 2]); // (broader below than above)
    g.dot(9, 15, INK); g.dot(15, 15, INK);
    g.draw(10, 10, ['.bb', 'bbb'], { b: ['wood', 5] });
  },
};

/** What each kind of ship is seen against (the owner's): two flat colours, the lighter in the upper left and the darker in the lower right, bright and cheerful but no louder than she is, and well away from her own sails and side. */
const BACKS = {
  rowboat: ['#a5e0bd', '#7fcaa0'], gunboat: ['#f8d06c', '#eeb54b'], sloop: ['#f7a38c', '#ea836e'], brig: ['#f4adc3', '#e38aa7'], frigate: ['#7bb5ea', '#5594d6'], line: ['#6cc596', '#4aa878'],
  galley: ['#5cc3d8', '#3da3bf'], bomb: ['#c3d770', '#a4bf54'], trawler: ['#b5dcf0', '#8fc3e2'], whaler: ['#5dbdb1', '#40a096'], fluyt: ['#cda0de', '#b181c8'],
};

/** The picture of a kind of ship as an array of colours, `CARD_W` by `CARD_H`. */
export function paintCard(kind) {
  const g = new Grid(), [above, below] = BACKS[kind].map(word);
  for (let j = 0; j < CARD_H; j++) for (let i = 0; i < CARD_W; i++) g.words[j * CARD_W + i] = i + j < CARD_W ? above : below;
  SHIPS[kind](g);
  return g.words;
}

const PICTURES = new Map();
let paper = null;
/** The picture of a kind of ship as an image for the page, made once. */
export function shipCard({ hull: kind }) {
  if (!PICTURES.has(kind)) {
    paper ??= freshContext(CARD_W, CARD_H);
    if (!paper) return ''; // (no room to paint it: left till it's next wanted)
    paper.putImageData(new ImageData(new Uint8ClampedArray(paintCard(kind).buffer), CARD_W, CARD_H), 0, 0);
    PICTURES.set(kind, paper.canvas.toDataURL());
  }
  return PICTURES.get(kind);
}
