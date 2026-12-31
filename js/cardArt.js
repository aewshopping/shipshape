// The picture on a ship's card: each kind of ship coming on under sail, seen from off her bow, in the same big flat pixels as the captains on theirs. A card's to be known at a glance, so she's drawn as what's most her own: her size, how many masts and
// what's set on them, and colours no other kind has, with the one thing that makes her what she is made much of (a mortar, a row of oars, a whale), and behind her a quiet sky of a colour no other kind has (`SCENES`). What she's lost (`hurt`) shows: empty ports, and a mast cut short.
//
// Each is put together by hand on a grid of `CARD_W` by `CARD_H` cells, every cell one colour of the palette (always the day's), nothing shaded finer than that.

import { DAY, word } from './palette.js';
import { freshContext } from './pixels.js';

/** The picture's size, in pixels of art. */
export const CARD_W = 24;
export const CARD_H = 25; // (with sea enough below her for her guns and hands to be written on)
/** The row her waterline lies on, and the one the sky ends at. */
const WATER = 19, SKY = 14;

/** A grid of cells to be coloured, the later over the earlier. */
class Grid {
  constructor() { this.words = new Uint32Array(CARD_W * CARD_H); }

  /** The cells from column `x` to `x2` of rows `y` to `y2`, all of one colour (a ramp and a tone). */
  box(x, y, x2, y2, [ramp, tone]) {
    for (let j = Math.max(0, y); j <= Math.min(CARD_H - 1, y2); j++) for (let i = Math.max(0, x); i <= Math.min(CARD_W - 1, x2); i++) this.words[j * CARD_W + i] = word(DAY[ramp][tone]);
  }

  dot(x, y, col) { this.box(x, y, x, y, col); }

  /** Cells drawn as rows of letters from (x, y), `key` giving each letter's colour. */
  draw(x, y, rows, key) { rows.forEach((row, j) => [...row].forEach((ch, i) => { if (key[ch]) this.dot(x + i, y + j, key[ch]); })); }
}

const WOOD = ['wood', 1], PALE = ['wood', 4], INK = ['ink', 0], WHITE = ['white', 5], GUN = ['iron', 0];
const CANVAS = { lit: ['canvas', 3], shade: ['canvas', 2], seam: ['canvas', 1] };

/**
 * Her hull, her stem toward us at the left and her side running away to the right: from column `x` to `x2`, her rail at row `y` (`stern`, rows higher at her stern, and `bow`, at her bow), painted `side` with `band`s across it (each `[row, colour]`) and a `rail`.
 * Every port in `ports` (`[column, row]`) has a gun in it, but those in `gone`.
 */
function hull(g, { x, x2, y, bow = 1, stern = 1, side, dark, rail, bands = [], ports = [], gone = new Set() }) {
  for (let j = Math.min(y - bow, y - stern); j <= WATER; j++) {
    const lean = Math.max(0, Math.floor((j - (y - bow)) / 2)), l = x + lean, r = x2 - Math.max(0, Math.floor((j - y) / 3));
    for (let i = l; i <= r; i++) {
      const top = i < x + 5 ? y - bow : i > x2 - 5 ? y - stern : y;
      if (j < top) continue;
      const near = i > l + 1; // (the two cells ahead of her stem are her other bow, in the shade)
      const band = bands.find(([row]) => row === j);
      g.dot(i, j, j === top ? rail : i === l + 1 && j > top ? PALE : !near ? dark : band ? band[1] : side);
    }
  }
  ports.forEach(([i, j], k) => { g.dot(i, j, INK); if (!gone.has(k)) g.dot(i, j + 1, GUN); });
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

/** Oars from her side, one from each of `xs`, at row `y`, blades in the water. */
const oars = (g, xs, y) => { for (const x of xs) { g.dot(x, y, PALE); g.dot(x - 1, y + 1, PALE); g.dot(x - 2, y + 2, ['wood', 6]); } };
/** Her pennant, flying from the head of a mast. */
const pennant = (g, x, y, col = ['red', 2]) => g.box(x + 1, y, x + 3, y, col);
/** One of her people, seen over her rail. */
const hand = (g, x, y, skin, hat = ['blue', 1], shirt = ['white', 5]) => { g.dot(x, y, hat); g.dot(x, y + 1, ['skin', skin]); g.dot(x, y + 2, shirt); };

/**
 * A mortar cocked up at half a right angle to throw to the left: short, fat and quite straight, a heavy ring about its black mouth, lit along the top, its breech round and sunk between the cheeks of its bed.
 * (Every row's as wide as the last and one cell on, so its sides are true: keep them so.)
 */
const MORTAR = [
  '...kk......',
  '..kkll.....',
  '.kkllL.....',
  'kkllLkm....',
  'kllLkmmm...',
  '.LLkdmmmm..',
  '..kdddmmmm.',
  '...ddddmmm.',
  '.WWWddddWW.',
  'wwwwwwwwwww',
];

/** Each kind of ship: `(grid, gone, short)`, the ports with no gun in them and the masts, from her bow, cut down to jury rigs. */
const SHIPS = {
  /** Two men and their oars. */
  rowboat(g) {
    hand(g, 9, 11, 1, ['red', 2]); hand(g, 14, 11, 4, ['blue', 2]);
    g.box(9, 13, 10, 14, ['white', 5]); g.box(14, 13, 15, 14, ['red', 2]);
    hull(g, { x: 5, x2: 18, y: 16, side: ['wood', 3], dark: ['wood', 1], rail: ['wood', 5], bands: [[18, ['wood', 2]]] });
    for (const [x, y] of [[4, 17], [3, 18], [2, 19], [1, 20], [12, 17], [11, 18], [10, 19], [9, 20], [19, 16], [20, 17], [21, 18]]) g.dot(x, y, ['wood', 6]);
  },
  /** All gun: one great piece over the bow, and oars. */
  gunboat(g, gone) {
    for (const x of [13, 16, 19]) hand(g, x, 11, x % 4, ['red', 1]);
    hull(g, { x: 5, x2: 21, y: 15, side: ['turf', 3], dark: ['turf', 0], rail: ['turf', 5] });
    if (!gone.has(0)) g.draw(2, 11, ['kk.......', 'kbkkkkkk.', 'kbiiiiibk', 'kbbbbbbbk', 'kbkkkkkk.', 'kk.ww.ww.'], { k: INK, b: ['iron', 2], i: ['iron', 4], w: WOOD });
    oars(g, [11, 14, 17, 20], 18);
  },
  /** One tall mast, and every sail on it a triangle. */
  sloop(g, gone, short) {
    const top = short.has(0) ? 7 : 1;
    corner(g, 10, top + 2, 13, -9);
    corner(g, 12, top + 1, 13, 10);
    mast(g, 11, top, 15); pennant(g, 11, top, ['blue', 2]);
    hull(g, { x: 4, x2: 20, y: 15, side: ['blue', 2], dark: ['blue', 0], rail: ['gold', 2], ports: [[9, 17], [12, 17], [15, 17], [18, 17]], gone });
  },
  /** Two masts of square sails, over a black side with a white band. */
  brig(g, gone, short) {
    for (const [k, x] of [[1, 16], [0, 8]]) {
      const cut = short.has(k), top = cut ? 7 : k ? 2 : 1;
      mast(g, x, top, 15); pennant(g, x, top);
      square(g, x, cut ? [[8, 12, 2]] : [[top + 1, top + 4, 2], [top + 5, 8 + top, 3], [top + 9, 13, 3]]);
    }
    hull(g, { x: 3, x2: 21, y: 15, side: INK, dark: ['ink', 1], rail: ['wood', 3], bands: [[17, WHITE]], ports: [[8, 17], [11, 17], [14, 17], [17, 17]], gone });
  },
  /** Three masts, a gold band, and a longer side. */
  frigate(g, gone, short) {
    for (const [k, x] of [[2, 19], [1, 13], [0, 7]]) {
      const cut = short.has(k), top = cut ? 6 : [2, 0, 3][k];
      mast(g, x, top, 15); pennant(g, x, top, ['gold', 2]);
      square(g, x, cut ? [[8, 11, 2]] : [[top + 1, top + 3, k === 2 ? 1 : 2], [top + 4, top + 7, k === 2 ? 2 : 3], [top + 8, 13, k === 2 ? 2 : 3]]);
    }
    hull(g, { x: 1, x2: 23, y: 15, stern: 2, side: ['red', 1], dark: ['red', 0], rail: ['gold', 2], bands: [[17, ['gold', 2]]], ports: [[6, 17], [9, 17], [12, 17], [15, 17], [18, 17]], gone });
  },
  /** Two rows of guns: a wall of a ship, with no room on the card for more of her. */
  line(g, gone, short) {
    for (const [k, x] of [[2, 19], [1, 13], [0, 6]]) {
      const cut = short.has(k), top = cut ? 4 : [1, 0, 2][k];
      mast(g, x, top, 13); pennant(g, x, top, ['violet', 1]);
      square(g, x, cut ? [[6, 9, 2]] : [[top + 1, top + 4, k === 2 ? 2 : 3], [top + 5, 10, k === 2 ? 2 : 3]]);
    }
    hull(g, { x: 0, x2: 23, y: 12, bow: 1, stern: 2, side: INK, dark: ['ink', 1], rail: ['gold', 2], bands: [[13, ['gold', 1]], [14, ['gold', 2]], [16, ['gold', 1]], [17, ['gold', 2]]] });
    const ports = [6, 9, 12, 15, 18, 21];
    ports.forEach((x, k) => { g.dot(x, 14, INK); if (!gone.has(k)) g.dot(x, 13, ['red', 2]); g.dot(x, 17, INK); g.dot(x, 16, ['red', 2]); });
  },
  /** Long, low and red, with one striped sail like a wing and oars from end to end. */
  galley(g, gone, short) {
    const stripes = (x, y) => ((x + 40 - y) % 4 < 2 ? ['red', 2] : WHITE), high = short.has(0) ? 7 : 1;
    for (let j = high; j <= 13; j++) for (let i = 5 + Math.round((13 - j) * 0.95); i <= 17 + Math.round((j - high) / 3); i++) g.dot(i, j, stripes(i, j));
    for (let j = high; j <= 13; j++) g.dot(4 + Math.round((13 - j) * 0.95), j, WOOD); // her long slanting yard
    mast(g, 12, high + 4, 15); 
    hull(g, { x: 3, x2: 23, y: 15, bow: 0, stern: 3, side: ['red', 1], dark: ['red', 0], rail: ['gold', 2] });
    g.box(0, 17, 5, 17, ['gold', 1]); // her beak
    if (!gone.has(0)) { g.box(2, 14, 6, 14, GUN); g.box(3, 13, 6, 13, ['iron', 2]); }
    oars(g, [8, 10, 12, 14, 16, 18, 20, 22], 18);
  },
  /** A great mortar in the middle of her, a shell on its way, and her masts set aft out of its road. */
  bomb(g, gone, short) {
    for (const [k, x] of [[1, 21], [0, 16]]) {
      const cut = short.has(k), top = cut ? 7 : k ? 4 : 1;
      mast(g, x, top, 15); pennant(g, x, top, ['fire', 1]);
      square(g, x, cut ? [[8, 12, 1]] : k ? [[5, 8, 1], [9, 13, 2]] : [[2, 6, 1], [7, 13, 2]], { lit: ['white', 4], shade: ['white', 3] });
    }
    hull(g, { x: 1, x2: 22, y: 15, side: ['violet', 1], dark: ['violet', 0], rail: ['fire', 1], bands: [[17, ['violet', 0]]], ports: [[13, 16], [17, 16]] });
    g.draw(2, 5, MORTAR, { k: INK, l: ['iron', 4], L: ['iron', 3], m: ['iron', 2], d: ['iron', 1], W: ['wood', 4], w: ['wood', 2] });
    g.draw(0, 0, ['...f', '.kk.', 'kikk', 'kkkk', '.kk.'], { k: INK, f: ['fire', 1], i: ['iron', 4] });
  },
  /** Tan sails, a blue-green side, and her nets hung out. */
  trawler(g, gone, short) {
    const tan = { lit: ['tan', 3], shade: ['tan', 2] };
    corner(g, 9, short.has(0) ? 7 : 3, 12, -7, tan);
    corner(g, 11, short.has(0) ? 6 : 2, 12, 7, tan);
    mast(g, 10, short.has(0) ? 5 : 1, 15);
    corner(g, 20, 7, 12, 4, tan); mast(g, 19, 6, 15);
    hull(g, { x: 3, x2: 21, y: 14, bow: 2, side: ['fern', 4], dark: ['fern', 1], rail: ['white', 5] });
    g.draw(10, 15, ['nnnnnnn', 'n.n.n.n', '.n.n.n.', '..n.n..'], { n: ['straw', 5] });
  },
  /** A whale alongside, his flukes in the air. */
  whaler(g, gone, short) {
    for (const [k, x] of [[1, 18], [0, 10]]) {
      const cut = short.has(k), top = cut ? 6 : 1 + k;
      mast(g, x, top, 14);
      square(g, x, cut ? [[7, 11, 2]] : [[top + 1, top + 4, 2], [top + 5, 11, 3]], { lit: ['canvas', 2], shade: ['canvas', 0] });
    }
    hull(g, { x: 5, x2: 23, y: 14, side: ['wood', 2], dark: ['wood', 0], rail: ['wood', 4], bands: [[16, ['wood', 1]]] });
    g.draw(0, 9, ['bb...bb', 'bbb.bbb', '.bbbbb.', '..bbb..', '...bb..', '...bb..', '...bb..', '...bbb.', '....bbb'], { b: ['iron', 1] });
    g.draw(9, 17, ['...bbbbbbbb..', '.bbbbbbbbbbbb', 'lllllllllllll'], { b: ['iron', 1], l: ['iron', 3] });
  },
  /** Round as a cheese, orange as a Dutchman's scarf, with bales on deck. */
  fluyt(g, gone, short) {
    const cloth = { lit: ['canvas', 3], shade: ['canvas', 2] };
    for (const [k, x] of [[1, 17], [0, 8]]) {
      const cut = short.has(k), top = cut ? 6 : 1;
      mast(g, x, top, 12); pennant(g, x, top, ['fire', 1]);
      square(g, x, cut ? [[7, 10, 2]] : [[2, 4, 2], [5, 10, 4 - k]], cloth);
      if (!cut) g.box(x - 3 + k, 7, x + 3 - k, 8, ['fire', 1]); // a broad stripe across her courses
    }
    hull(g, { x: 3, x2: 21, y: 13, bow: 1, stern: 3, side: ['fire', 1], dark: ['fire', 0], rail: ['green', 0], bands: [[15, ['green', 0]], [18, ['wood', 2]]] });
    g.box(20, 14, 22, 14, ['fire', 1]); g.box(20, 16, 22, 17, ['fire', 1]); g.box(20, 15, 22, 15, ['green', 0]); g.box(20, 18, 21, 18, ['wood', 2]); // (broader below than above)
    [[9, 16], [15, 16]].forEach(([x, y]) => g.dot(x, y, INK));
    g.draw(10, 11, ['.bb', 'bbb'], { b: ['wood', 5] });
  },
};

/** What may stand in a sky, one to a card and no more, each `(grid, colour, column)`, flat and large: a sun, high or half set, a hill, a peak, a bank of cloud. */
const SKIES = {
  sun(g, col, x = 12) { for (let j = 0; j <= SKY; j++) for (let i = 0; i < CARD_W; i++) if (Math.hypot(i - x, j - 6) <= 5.4) g.dot(i, j, col); },
  setting(g, col, x = 12) { for (let j = 0; j <= SKY; j++) for (let i = 0; i < CARD_W; i++) if (Math.hypot(i - x, j - SKY - 1) <= 9.4) g.dot(i, j, col); },
  hill(g, col, x = 18) { for (let i = 0; i < CARD_W; i++) g.box(i, 7 + Math.round(((i - x) / 6.5) ** 2), i, SKY, col); },
  peak(g, col, x = 17) { for (let i = 0; i < CARD_W; i++) g.box(i, 2 + Math.abs(i - x), i, SKY, col); },
  cloud(g, col) { g.box(0, 9, CARD_W - 1, SKY, col); g.box(0, 6, 9, 8, col); g.box(18, 7, CARD_W - 1, 8, col); },
  haze(g, col) { g.box(0, 8, CARD_W - 1, SKY, col); },
};

/**
 * What each kind of ship is seen against (the owner's: very simple and quiet, so nothing takes the eye from her): one flat `sky` of a dull colour well away from her own sails and side, one large thing in it (`what` of `SKIES`, at `x`) only a shade
 * from it, and a flat `sea` with a little `foam` about her. No two are alike in colour.
 */
const SCENES = {
  rowboat: { sky: ['felds', 2], what: 'setting', x: 12, tone: ['felds', 1], sea: ['lead', 2], foam: ['lead', 4] },
  gunboat: { sky: ['ochre', 3], what: 'hill', x: 20, tone: ['ochre', 2], sea: ['pond', 2], foam: ['pond', 4] },
  sloop: { sky: ['pond', 3], what: 'sun', x: 18, tone: ['pond', 4], sea: ['pond', 1], foam: ['pond', 4] },
  brig: { sky: ['dusk', 3], what: 'haze', tone: ['felds', 1], sea: ['dusk', 2], foam: ['slate', 4] },
  frigate: { sky: ['slate', 2], what: 'cloud', tone: ['slate', 3], sea: ['slate', 1], foam: ['slate', 4] },
  line: { sky: ['oxblood', 1], what: 'setting', x: 12, tone: ['madder', 1], sea: ['slate', 1], foam: ['slate', 3] },
  galley: { sky: ['pond', 1], what: 'hill', x: 3, tone: ['pond', 2], sea: ['pond', 0], foam: ['pond', 3] },
  bomb: { sky: ['straw', 2], what: 'haze', tone: ['straw', 3], sea: ['lead', 1], foam: ['lead', 3] },
  trawler: { sky: ['schist', 4], what: 'sun', x: 19, tone: ['schist', 5], sea: ['lead', 2], foam: ['lead', 5] },
  whaler: { sky: ['lead', 3], what: 'peak', x: 15, tone: ['lead', 4], sea: ['lead', 2], foam: ['lead', 5] },
  fluyt: { sky: ['olive', 3], what: 'hill', x: 12, tone: ['olive', 2], sea: ['olive', 1], foam: ['olive', 4] },
};

/** The picture of a ship of this design (hurt or whole) as an array of colours, `CARD_W` by `CARD_H`. */
export function paintCard({ hull: kind, hurt }) {
  const g = new Grid(), { guns = [], masts = [] } = hurt ?? {};
  const { sky, what, x: at, tone, sea, foam } = SCENES[kind];
  g.box(0, 0, CARD_W - 1, SKY, sky);
  SKIES[what](g, tone, at);
  g.box(0, SKY + 1, CARD_W - 1, CARD_H - 1, sea);
  // Her guns are numbered from one end of a side and then the other side: the ones shown are the first side's, or whichever side's lost most.
  const each = kind === 'line' ? 7 : kind === 'frigate' ? 5 : 4, half = (n) => guns.filter((k) => Math.floor(k / each) === n).map((k) => k % each), gone = new Set([half(0), half(1)].sort((a, b) => b.length - a.length)[0]);
  SHIPS[kind](g, gone, new Set(masts));
  // The sea about her, and what she throws aside.
  g.box(0, WATER + 1, CARD_W - 1, CARD_H - 1, sea);
  if (['galley', 'gunboat', 'rowboat'].includes(kind)) for (const x of kind === 'galley' ? [6, 8, 10, 12, 14, 16, 18, 20] : kind === 'gunboat' ? [9, 12, 15, 18] : [1, 9, 21]) g.dot(x, WATER + 1, ['wood', 6]);
  for (const [x, x2, y] of [[3, 7, WATER], [9, 10, WATER], [13, 15, WATER], [19, 20, WATER], [2, 5, WATER + 1]]) if (y > WATER || !['rowboat'].includes(kind)) g.box(x, y, x2, y, foam);
  return g.words;
}

const PICTURES = new Map();
let paper = null;
/** The picture of a ship of this design as an image for the page, made once: the same ship, the same picture. */
export function shipCard(design) {
  const { hull: kind, hurt } = design, key = JSON.stringify([kind, hurt?.guns, hurt?.masts]);
  if (!PICTURES.has(key)) {
    paper ??= freshContext(CARD_W, CARD_H);
    if (!paper) return ''; // (no room to paint it: left till it's next wanted)
    paper.putImageData(new ImageData(new Uint8ClampedArray(paintCard(design).buffer), CARD_W, CARD_H), 0, 0);
    PICTURES.set(key, paper.canvas.toDataURL());
  }
  return PICTURES.get(key);
}
