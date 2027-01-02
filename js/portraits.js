// The faces of those who speak to the player in the campaign (`speaker.js`), head and shoulders, painted like
// all the rest in the day's palette and lit from the upper left. Each is built up in layers on a small sheet, from the back of
// the picture to the front: round things (`ball`) shaded by the way they face the sun, flat ones (`patch`), and what wants a hand
// to draw it (`rows`), a letter a pixel. Everyone has three looks: at rest, with the mouth open, and blinking.

import { DAY, word } from './palette.js';
import { canvasOf } from './pixels.js';

/** How many pixels of art a portrait is, each way. */
export const FACE = 48;

/** Which way the sun is from the sitter: up, to the left and a little to the front. */
const SUN = [-0.52, -0.55, 0.65];

/** A sheet to paint a portrait on: each pixel a `[ramp, tone]`. */
class Sheet {
  /** (To begin with, a plain dim wall, a little lighter behind the sitter, that dark hats show against.) */
  constructor() { this.px = Array.from({ length: FACE * FACE }, (_, i) => ['slate', Math.hypot((i % FACE) - 20, Math.floor(i / FACE) - 20) < 21 ? 2 : 1]); }

  dot(x, y, ramp, tone) {
    if (x < 0 || y < 0 || x >= FACE || y >= FACE) return;
    this.px[y * FACE + x] = [ramp, Math.max(0, Math.min(DAY[ramp].length - 1, tone))];
  }

  /** Something round, its middle at (cx, cy), in tones of `ramp` from `lo` in the shade to `hi` in the sun; `cut` says which of its pixels to leave out. */
  ball(cx, cy, rx, ry, ramp, lo, hi, cut = null) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const i = (x + 0.5 - cx) / rx, j = (y + 0.5 - cy) / ry, r = i * i + j * j;
      if (r > 1 || cut?.(x, y)) continue;
      const lit = i * SUN[0] + j * SUN[1] + Math.sqrt(1 - r) * SUN[2];
      this.dot(x, y, ramp, Math.round(lo + (hi - lo) * Math.max(0, Math.min(1, lit * 0.75 + 0.35))));
    }
  }

  /** A flat patch with corners at `pts`, in one tone, or by a tone for each pixel (`tone(x, y)`). */
  patch(pts, ramp, tone) {
    const ys = pts.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) for (let x = 0; x < FACE; x++) {
      const u = x + 0.5, v = y + 0.5;
      let within = false;
      for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
        const [p, q] = [pts[a], pts[b]];
        if (p[1] > v !== q[1] > v && u < ((q[0] - p[0]) * (v - p[1])) / (q[1] - p[1]) + p[0]) within = !within;
      }
      if (within) this.dot(x, y, ramp, typeof tone === 'function' ? tone(x, y) : tone);
    }
  }

  /** A patch and its mirror image on the other side of the picture, a tone darker there, away from the sun. */
  pair(pts, ramp, tone) {
    const of = (d) => (typeof tone === 'function' ? (x, y) => tone(x, y) - d : tone - d);
    this.patch(pts, ramp, of(0));
    this.patch(pts.map(([x, y]) => [FACE - x, y]), ramp, of(1));
  }

  /** Letters drawn by hand from (x, y): `key` gives the colour of each, and any not in it is left as it is. */
  rows(x, y, lines, key) {
    lines.forEach((line, j) => [...line].forEach((c, i) => { if (key[c]) this.dot(x + i, y + j, ...key[c]); }));
  }
}

/** The colours that features are drawn in, by letter. */
const KEY = {
  k: ['ink', 0], K: ['ink', 1], w: ['white', 5], g: ['white', 3], G: ['white', 1], b: ['blue', 1], n: ['hair', 0], r: ['hair', 1],
  1: ['skin', 1], 2: ['skin', 2], 3: ['skin', 3], 4: ['skin', 4], p: ['pink', 0], R: ['red', 1], B: ['blood', 1], y: ['gold', 2], Y: ['gold', 3], o: ['gold', 1], i: ['iron', 2], d: ['skin', 0],
};

/** A pair of epaulettes, gold, on shoulders at the height `y`. */
function epaulettes(s, y) {
  for (const side of [0, 1]) {
    const at = (x) => (side ? FACE - 1 - x : x);
    for (let x = 1; x < 11; x++) for (let j = 0; j < 4; j++) if (!(j === 0 && (x < 3 || x > 9))) s.dot(at(x), y + j, 'gold', (j === 0 ? 3 : 2) - (side && j ? 1 : 0) - (j === 3 ? 1 : 0));
    for (let x = 0; x < 11; x++) for (let j = 4; j < 8 - (x % 2); j++) s.dot(at(x), y + j, 'gold', x % 2 ? 0 : side ? 1 : 2);
  }
}

/** A face: the neck, ears, head and jaw, all to one breadth and length, in skin from `lo` to `hi`. */
function head(s, { x = 24, y = 25, wide = 10, long = 12, jaw = 8, lo = 1, hi = 4 }) {
  s.ball(x, y + long + 1, jaw - 2, 6, 'skin', lo, hi - 1);
  s.ball(x - wide - 0.4, y + 1.5, 2, 3, 'skin', lo, hi);
  s.ball(x + wide + 0.4, y + 1.5, 2, 3, 'skin', lo, hi - 1);
  s.ball(x, y, wide, long, 'skin', lo, hi);
  s.ball(x, y + long * 0.5, jaw, long * 0.58, 'skin', lo, hi);
}

/** Those who speak: how each is painted, given what the mouth (`talk`) and the eyes (`blink`) are doing. */
const SITTERS = {
  /** Thomas Softy, first mate: big, ruddy, ginger and easily worried. */
  softy(s, { talk, blink }) {
    s.ball(24, 52, 25, 14, 'red', 0, 2); // his jacket
    s.patch([[17, 38], [31, 38], [28, 48], [20, 48]], 'white', 4); // his shirt, striped
    for (const y of [42, 44, 46]) s.patch([[17, y], [31, y], [31, y + 1], [17, y + 1]], 'red', 2);
    s.pair([[9, 41], [18, 37], [21, 48], [12, 48]], 'red', 1);
    s.pair([[17, 37], [19, 38], [22, 48], [20, 48]], 'red', 3);
    head(s, { y: 25, wide: 12, long: 12, jaw: 10.5 });
    s.ball(18, 40.6, 7, 3, 'blue', 1, 3, (x, y) => y < 38 + (x - 14) * 0.3); // the neckerchief
    s.ball(30, 40.6, 7, 3, 'blue', 0, 2, (x, y) => y < 38 + (34 - x) * 0.3);
    s.ball(24, 42.4, 2.8, 2.4, 'blue', 1, 4);
    s.patch([[23, 44], [27, 44], [30, 48], [25, 48]], 'blue', 1);
    s.rows(12, 39, ['..w..........w....', '................', '...w...w..w...w.w.'], KEY);
    // Whiskers, and hair under the hat.
    for (const [cx, hi] of [[12.6, 1], [35.4, 1]]) s.ball(cx, 26, 2.6, 8, 'hair', 0, hi);
    s.ball(14.5, 31.5, 3.2, 3.6, 'hair', 1, 1);
    s.ball(33.5, 31.5, 3.2, 3.6, 'hair', 0, 1);
    s.rows(11, 20, ['.rn', 'rrn', 'rnr', '.rr', 'rrn', '.nr', 'rrr', 'rnr', '.rrn', '.rrr', '..nrr', '..rrn'], KEY);
    s.rows(34, 20, ['nr.', 'nrr', 'rnn', 'rr.', 'nrr', 'rn.', 'rrn', 'rnn', 'nrn.', 'rrn.', 'rnn', 'nr'], KEY);
    // His hat: round, tarred and shiny, with a ribbon.
    s.ball(24, 15, 13, 11.4, 'iron', -0.6, 1.6, (x, y) => y > 15);
    s.rows(15, 7, ['...ii', '..ii', '.ii', '.i'], KEY);
    s.patch([[11, 14], [37, 14], [37, 17], [11, 17]], 'blue', (x) => (x > 30 ? 1 : 2));
    s.patch([[7, 17], [41, 17], [43, 20], [5, 20]], 'ink', (x, y) => (y === 17 ? 1 : 0));
    s.rows(36, 15, ['bb.', 'bbb', '.bb', '.bbb', '..bb', '..b'], KEY);
    // His face: brows up in the middle, a round red nose, red cheeks.
    s.ball(16.5, 28.5, 3, 2.2, 'pink', 0, 0);
    s.ball(31.5, 28.5, 3, 2.2, 'pink', 0, 0);
    s.rows(15, 20, ['....rr....rr......', '..rrr......rrr....', '.rr..........rr...', '..................', ...(blink
      ? ['..................', '.222..........222.', '.1111........1111.']
      : ['.1111........1111.', '.wwkb........bkww.', '.wwkk........kkww.', '..222........222..'])], KEY);
    s.ball(24, 27, 3.2, 2.8, 'pink', 0, 0);
    s.rows(22, 25, ['.443', '43', '3', '....1', '.111'], KEY);
    s.rows(19, 32, talk ? ['..11111111', '.kBBBBBBBk', '..kwwwwwk.', '..kBBBBBk.', '...22222..'] : ['1........1', '.1......1.', '..kkkkkk..', '...2222...'], KEY);
  },

  /** Amiral Bouillabaisse, who has the Armament. */
  bouillabaisse(s, { talk, blink }) {
    s.ball(24, 53, 25, 16, 'blue', 0, 1);
    s.pair([[14, 39], [20, 36], [22, 48], [12, 48]], 'red', 2); // lapels, laced
    s.pair([[13, 39], [15, 39], [13, 48], [11, 48]], 'gold', 2);
    s.patch([[19, 36], [29, 36], [27, 48], [21, 48]], 'white', (x, y) => (x < 24 ? 5 : 4) - ((x + y) % 4 ? 0 : 1));
    epaulettes(s, 38);
    head(s, { y: 23, wide: 9.4, long: 12, jaw: 7 });
    s.pair([[12, 36.6], [18, 38], [21, 42], [13, 43]], 'red', 2); // a high collar
    s.pair([[12, 36.6], [18, 38], [18, 39.2], [12, 37.8]], 'gold', 2);
    s.patch([[18, 37.4], [30, 37.4], [28, 42], [20, 42]], 'white', (x, y) => (y % 2 ? 4 : 5) - (x > 25 ? 1 : 0)); // a stock
    // Black hair, brushed forward.
    s.ball(14.8, 21, 2.4, 7, 'ink', 0, 1);
    s.ball(33.2, 21, 2.4, 7, 'ink', 0, 1);
    s.rows(15, 18, ['kkkkk.k', 'kkk.k', 'kk.k', 'kk', 'k'], KEY);
    s.rows(27, 18, ['k.kkkkk', '..k.kkk', '...k.kk', '.....kk', '......k'], KEY);
    // A vast hat, athwart, with gold lace and a cockade.
    s.patch([[1, 17], [3, 11], [10, 6], [18, 2], [24, 0.4], [30, 2], [38, 6], [45, 11], [47, 17], [40, 18.6], [24, 16.6], [8, 18.6]], 'ink', (x, y) => (x + y * 2 < 34 ? 1 : 0));
    s.patch([[1, 17], [3, 11], [10, 6], [18, 2], [24, 0.4], [24, 2.4], [18, 4], [11, 7.6], [4.6, 12], [3, 17.6]], 'gold', (x) => (x % 3 ? 2 : 3));
    s.patch([[47, 17], [45, 11], [38, 6], [30, 2], [24, 0.4], [24, 2.4], [30, 4], [37, 7.6], [43.4, 12], [45, 17.6]], 'gold', (x) => (x % 3 ? 1 : 2));
    s.ball(24, 9, 4, 4, 'blue', 1, 2);
    s.ball(24, 9, 2.9, 2.9, 'white', 4, 5);
    s.ball(24, 9, 1.6, 1.6, 'red', 2, 2);
    s.rows(23, 13, ['yy', 'oy', 'yy'], KEY);
    // The face: brows like gulls, one of them raised, a great beak, and moustaches to match.
    s.rows(16, 20, ['.............kkk.', '.kkkk.......kkkkk', 'kkkkkk.....kkk..k', '.....k.....k.....', ...(blink
      ? ['..................', '.2222.......2222.', '.1111.......1111.']
      : ['.1111.......1111.', '.wkkw.......wkkw.', '..kk.........kk..', '..11.........11..'])], KEY);
    s.rows(21, 21, ['..43', '..431', '..431', '..431', '.4431', '.44331', '444331', '444331', '.14411', '..1.1.'], KEY);
    s.rows(11, 27, ['.kk....................kk.', 'k..k..................k..k', 'k......................k.k', 'kk.....kkkk....kkkk.....kk', '.kkk.kkkkkkkkkkkkkkkk.kkk.', '..kkkkkkkkk.kk.kkkkkkkkk..', '....kkkkk........kkkkk....'], KEY);
    s.rows(20, 33, talk ? ['.kBBBBk.', '.kwwwwk.', '..kBBk..', '...kkk..', '...kkk..', '....k...'] : ['...BB...', '..kBBk..', '........', '...kk...', '..kkkk..', '...kk...'], KEY);
  },

  /** Rear-Admiral Nelson, a year in Toulon and thinner for it. */
  nelson(s, { talk, blink }) {
    s.ball(24, 54, 24, 17, 'blue', 0, 1);
    s.pair([[13, 40], [19, 36], [22, 48], [12, 48]], 'white', (x) => (x % 5 ? 4 : 3)); // white lapels
    s.pair([[12, 40.4], [13.6, 39.6], [12.6, 48], [11, 48]], 'gold', 2);
    s.rows(15, 41, ['y', '', '', 'y', '', '', 'y'], KEY);
    s.rows(32, 41, ['o', '', '', 'o', '', '', 'o'], KEY);
    epaulettes(s, 39);
    s.patch([[19, 35], [29, 35], [27, 48], [21, 48]], 'white', (x, y) => ((x + y) % 3 ? 5 : 4));
    // Stars on his breast.
    s.rows(33, 42, ['..g..', '.gwg.', 'gwyyg', '.gyg.', '..g..'], KEY);
    head(s, { y: 24.5, wide: 8.6, long: 12.6, jaw: 6.4, lo: 2 });
    s.pair([[13, 36], [18, 37], [20, 42], [13, 42]], 'blue', 1);
    s.pair([[13, 36], [18, 37], [18, 38.2], [13, 37.2]], 'gold', 2);
    s.patch([[18, 37], [30, 37], [29, 41], [19, 41]], 'white', (x) => (x > 25 ? 4 : 5));
    // Hair gone white, loose about the ears.
    s.ball(14.6, 23, 3, 9, 'white', 2, 5);
    s.ball(33.4, 23, 3, 9, 'white', 1, 4);
    s.rows(13, 18, ['.wwwwwww', '.wwgwww', '.gwwgw', '.wwww', '.gww', '.wwg', '.wg', '.gww', 'wwg', '.wwg', 'wgw', '.w'], KEY);
    s.rows(28, 18, ['gwgwwgg', '.gwwgwg', '...gwwg', '....gwg', '.....gg', '....ggw', '.....gg', '....ggg', '....gwg.', '....gg.', '...ggg', '....g'], KEY);
    // His hat, athwart, with the diamond plume the Sultan gave him.
    s.patch([[3, 17.6], [5, 12], [12, 7], [19, 3.4], [24, 2.4], [29, 3.4], [36, 7], [43, 12], [45, 17.6], [39, 19], [24, 17], [9, 19]], 'ink', (x, y) => (x + y * 2 < 38 ? 1 : 0));
    s.patch([[3, 17.6], [5, 12], [12, 7], [19, 3.4], [24, 2.4], [24, 3.6], [19, 4.8], [12.6, 8.2], [6.4, 12.8], [4.6, 18]], 'gold', 2);
    s.patch([[45, 17.6], [43, 12], [36, 7], [29, 3.4], [24, 2.4], [24, 3.6], [29, 4.8], [35.4, 8.2], [41.6, 12.8], [43.4, 18]], 'gold', 1);
    s.rows(20, 1, ['w...w...w', '.g..w..g.', '..w.g.w..', 'w..www..w', '.gwwywwg.', '..wyYyw..', '...wyw...', '....g....'], KEY);
    // A lean, tired, clever face; one eye clouded.
    s.rows(16, 21, ['..............GG', '.GGGG......GGG..', 'G..........G....', ...(blink
      ? ['................', '.2222......2222.', '..111......111..']
      : ['.1111......1111.', '.wbkw......gGGg.', '..bb........GG..', '..22........22..'])], KEY);
    s.rows(22, 22, ['.43', '.43', '.43', '.432', '.432', '4432', '44332', '.1221'], KEY);
    s.rows(16, 29, ['.2..........2.', '.22........22.', '..2........2..'], KEY);
    s.rows(20, 32, talk ? ['.111111', 'kBBBBBk', '.kwwwk.', '..222..'] : ['........', 'kkkkkkk1', '.22222..', '........'], KEY);
  },

  /** All hands, by the one of them nearest: brown, unshaven, short of a tooth, in a straw hat, with two more behind him. */
  hands(s, { talk, blink }) {
    for (const [cx, cy, hat] of [[6, 24, 'blue'], [43, 22, 'green']]) { // (those behind, out of the light)
      s.ball(cx, cy + 18, 12, 11, hat === 'blue' ? 'tan' : 'blue', 0, 1);
      s.ball(cx, cy, 6.4, 8, 'skin', 0, 2);
      s.ball(cx, cy - 5, 7, 6, hat, 0, 1, (x, y) => y > cy - 3);
      s.rows(cx - 4, cy - 1, talk ? ['.d...d.', '.......', '..1....', '.ddddd.', '.dBBBd.', '..ddd..'] : ['.d...d.', '.......', '..1....', '.d...d.', '..ddd..'], KEY);
    }
    s.ball(24, 53, 22, 15, 'white', 2, 5); // his shirt, striped
    for (const y of [41, 44, 47]) for (let x = 3; x < 45; x++) if (((x - 24) / 21) ** 2 + ((y - 53) / 14) ** 2 < 1) for (const j of [0, 1]) if (y + j < FACE) s.dot(x, y + j, 'blue', x < 28 ? 2 : 1);
    head(s, { y: 25, wide: 10.4, long: 12, jaw: 9, lo: 0, hi: 3 });
    s.ball(24, 40, 8, 2.8, 'red', 1, 3); // a red kerchief, knotted at the side
    s.patch([[29, 40], [33, 41], [35, 47], [31, 46]], 'red', 1);
    s.rows(13, 22, ['rr', 'rr', 'rr', '.rr', '.rr', '..r'], KEY);
    s.rows(33, 22, ['rn', 'nn', 'rn', 'nn.', 'rn.', 'n..'], KEY);
    // A straw hat, pushed well back.
    s.ball(24, 15, 10.6, 11, 'tan', 1, 4, (x, y) => y > 14);
    for (let y = 5; y < 14; y += 2) for (let x = 14; x < 35; x += 3) s.dot(x + (y % 4 ? 1 : 0), y, 'tan', 2);
    s.patch([[14, 12], [34, 12], [34, 15], [14, 15]], 'red', (x) => (x > 28 ? 1 : 2));
    s.patch([[7, 15], [41, 15], [44, 18.4], [4, 18.4]], 'tan', (x, y) => (y === 15 ? 4 : (x + y) % 3 ? 3 : 2));
    // Creased eyes, a broken nose, stubble, and a grin with a gap in it.
    s.rows(15, 20, ['..rrrr......rrrr..', '.rr..........rrr..', ...(blink || talk
      ? ['..................', '..dddd......dddd..', '.d....d....d....d.']
      : ['..dddd......dddd..', '..wkkw......wkkw..', '.d.22........22.d.'])], KEY);
    s.rows(21, 23, ['..32', '..321', '..331', '...321', '..3321', '.33221', '.33221', '..1d1'], KEY);
    for (let y = 30; y < 38; y++) for (let x = 16; x < 33; x++) if ((x * 3 + y * 5) % 4 === 0 && ((x - 24) / 9) ** 2 + ((y - 30) / 7.6) ** 2 < 1) s.dot(x, y, 'skin', 0);
    s.rows(18, 31, talk ? ['k..........k', '.kwwwkwwwwk.', '.kBBBBBBBBk.', '.kBBBBBBBBk.', '..kBRRRRBk..', '...kkkkkk...'] : ['k..........k', '.kwwwkwwwwk.', '..kwwkwwwk..', '...kkkkkk...'], KEY);
  },

  /** The Governor of Gibraltar: a soldier, some time ago. */
  governor(s, { talk, blink }) {
    s.ball(24, 53, 26, 17, 'red', 0, 2);
    s.pair([[13, 40], [19, 37], [22, 48], [11, 48]], 'blue', 1); // facings
    s.pair([[12, 40.4], [13.8, 39.4], [12, 48], [10, 48]], 'gold', 2);
    s.rows(15, 42, ['yyy', '', '', 'yyy'], KEY);
    s.rows(30, 42, ['ooo', '', '', 'ooo'], KEY);
    epaulettes(s, 38);
    s.ball(24, 45, 6, 9, 'white', 3, 5);
    // A powdered wig, with a roll over each ear.
    s.ball(24, 17, 14, 15, 'white', 2, 5);
    head(s, { y: 25, wide: 11, long: 11, jaw: 11, lo: 2 });
    s.ball(24, 34, 9, 4, 'skin', 2, 3); // his chins
    s.ball(24, 32.4, 6, 3.4, 'skin', 2, 4);
    s.patch([[16, 37], [32, 37], [30, 41], [18, 41]], 'white', (x) => (x > 26 ? 4 : 5));
    s.rows(20, 41, ['.wgwwgw.', 'wwgwgwwg', '.wgwwgw.', '..gwwg'], KEY);
    s.ball(24, 11.4, 11.4, 7.4, 'white', 3, 5);
    for (const [cx, hi, lo] of [[10.6, 5, 2], [37.4, 4, 1]]) for (const cy of [20.4, 25.4, 30.4]) { s.ball(cx, cy, 3.8, 2.6, 'white', lo, hi); s.dot(Math.floor(cx), Math.floor(cy), 'white', lo); }
    s.rows(14, 8, ['...gggg......gggg', '..g....ggggggg...g', '.g.....g.....g....g'], KEY);
    s.ball(16.6, 28, 3, 2.4, 'pink', 0, 0);
    s.ball(31.4, 28, 3, 2.4, 'pink', 0, 0);
    s.rows(15, 20, ['..gwwg......gwwg..', '.gww..........wwg.', '..................', ...(blink
      ? ['..................', '..222........222..', '..1111......1111..']
      : ['..1111......1111..', '..wbkw......wkbw..', '...11........11...', '..2............2..'])], KEY);
    s.ball(24, 27, 2.6, 3, 'pink', 0, 0);
    s.rows(22, 24, ['.43', '.443', '443', '43', '....1', '.111'], KEY);
    s.rows(19, 31, talk ? ['..111111', '.kBBBBBBk', '..kBBBBk.', '...2222..'] : ['1........1', '.kkkkkkkk.', '...2222...', '..........'], KEY);
  },

  /** An officer of the Sultan's artillery, from the batteries of the Golden Horn. */
  bey(s, { talk, blink }) {
    s.ball(24, 53, 25, 16, 'green', 0, 0);
    s.pair([[8, 42], [17, 36], [22, 48], [8, 48]], 'fern', 2);
    s.pair([[14, 38], [19, 35], [23.6, 48], [18, 48]], 'tan', (x, y) => ((x * 3 + y * 5) % 7 < 3 ? 3 : 2)); // fur down the front of his coat
    s.patch([[20, 36], [28, 36], [25, 48], [23, 48]], 'gold', (x, y) => (y % 3 ? 2 : 1));
    head(s, { y: 25, wide: 9.6, long: 12, jaw: 7.4, lo: 0, hi: 3 });
    // A full beard, going grey, and moustaches.
    s.ball(24, 35, 9.4, 8, 'ink', 0, 1, (x, y) => y < 31 && x > 16 && x < 31);
    s.rows(15, 26, ['k', 'kk', 'kk', 'kkk', 'kkk', 'kkkk', '.kkkk'], KEY);
    s.rows(29, 26, ['...k', '..kk', '..kk', '.kkk', '.kkk', 'kkkk', 'kkkk'], KEY);
    s.rows(19, 37, ['.K....K..', 'K..K...K.', '..K..K...', '...K..K..', '....K....'], KEY);
    // The turban: wound close, round a red cap, with a jewel.
    s.ball(24, 6, 6, 6, 'red', 1, 3);
    s.ball(24, 13, 16, 9, 'white', 2, 5);
    const fold = (from, to, bow) => { for (let x = from; x <= to; x++) { const f = (x - from) / (to - from); s.dot(x, Math.round(bow(f)), 'white', x > 30 ? 1 : 2); } };
    fold(10, 26, (f) => 17 - 11 * f ** 1.4);
    fold(13, 32, (f) => 20 - 12 * f ** 1.2);
    fold(20, 38, (f) => 20 - 9 * f ** 1.1);
    fold(9, 18, (f) => 12 - 6 * f);
    fold(24, 37, (f) => 6 + 5 * f ** 1.6);
    s.rows(22, 11, ['.oyo', 'oyYyo', 'yRRRy', 'oRYRo', '.oyo', '..o'], KEY);
    s.rows(23, 3, ['.w.', 'wgw', 'gwg', '.w.', '.g.', '.w.', '.g.', '.y.'], KEY);
    // Steady dark eyes under straight brows.
    s.rows(15, 21, ['.kkkkk......kkkkk.', '..kkkk......kkkk..', ...(blink
      ? ['..................', '..1111......1111..', '..dddd......dddd..']
      : ['..dddd......dddd..', '..wkkw......wkkw..', '...kk........kk...', '..11..........11..'])], KEY);
    s.rows(21, 22, ['..32', '..321', '..321', '..321', '.3321', '.33221', '.33221', '..1d1'], KEY);
    s.rows(15, 30, ['k................k', 'kk...kkk..kkk...kk', '.kkkkkkkkkkkkkkkk.', '..kkkkkk..kkkkkk..'], KEY);
    s.rows(20, 33, talk ? ['.BBBBBB', '..BwwB.', '..BBBB.'] : ['...22...', '..BBBB..', '........'], KEY);
  },
};

const drawn = new Map();
/** The portrait of `who` (one of the `SITTERS`), as a canvas `FACE` across: at rest, or with the mouth open (`talk`) or blinking (`blink`). Painted once. */
export function faceOf(who, { talk = false, blink = false } = {}) {
  const key = `${who}${talk ? ' talk' : ''}${blink ? ' blink' : ''}`;
  if (!drawn.has(key)) {
    const s = new Sheet();
    SITTERS[who](s, { talk, blink });
    drawn.set(key, canvasOf(Uint32Array.from(s.px, ([ramp, tone]) => word(DAY[ramp][tone])), FACE, FACE));
  }
  return drawn.get(key);
}
