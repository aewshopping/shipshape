// The campaign: the Mediterranean from Cyprus to Gibraltar, the places a fleet may call at and the ways between them, how far
// the player has come, and the battle that waits at each place. The Armament has beaten Nelson at the Nile and sails home for
// Gibraltar with it all before it; the player goes after it, a battle at every place he comes to.
//
// The land is a grid of square tiles (`TILES`), and a battle's map is read off the tiles about its place (`landAbout`), so what's
// seen on the campaign's map is what's fought beside: its coasts on the same sides, and the same kind of land. No DOM here;
// it's painted by `campaignArt.js` and shown by `campaignPage.js`.

import { CLIMES, CORNERS_OF_MAP, SIDES_OF_MAP, asMade, besides } from './atlas.js';
import { designOf, fit } from './shipyard.js';
import { streamOf } from './util.js';

/**
 * The chart, a letter a tile, north at the top: `.` sea. The kinds of coast are those a battle may be fought beside (`CLIMES`):
 * `l` limestone, `a` Aegean, `o` olives, `d` desert, `m` marsh. Inland, and only for the look of it: `p` plains, `f` forest,
 * `h` hills, `M` mountains, `r` a river. `V` is a volcano and `G` the Rock, coasts of olives both.
 */
export const TILES = [
  '..........fpppfpppfhhMMMMMMMhhfffppppffpffhMMMhhpppmm...fpf...',
  '..........pppfpppfhMMMhppppm.lhhfffpppppfhMMMhppppm.....ffh...',
  '..........pppphhhhMMMMMhrrrrr...lhhffpprrrpppppprrrrr....hh...',
  '..........pppfhhhhrMMMhhMMhpo...lhMhfhffhrrrrrrrrpr...........',
  '..........ppfhpphhrhMhl...ohMo...lhMhfhMhhhppfpphpp...........',
  'hhMhhMMhhhMhhpMhlmrmll....ohMo.....lhMhMhhMhpphhpo............',
  'fhhppphhhMMMMMMl........l..ohMo.....lMhMhhMMhphhpo............',
  'hpppppphpphhhhhl.......lh...ohMo.....lMhhMMMhhphho............',
  'hhpppppppphhhhpl........l....ohMpo....lhMhhhMMhhpo......fhhf..',
  'hhpppppppphphhl...............ohhpo...lhhMhhMhhppoo.ohhfhhfhhf',
  'hppppppppphhl..........lo......VhMhpo.lMhMho....a...ohhfhhhhMh',
  'fppppppphppo.....l.....oh........Mo.o..hMhpo..a...ahhhfhhhhMMh',
  'hpppppphppho...lh......ho........Mo..l.hMhho....ahhhhhpphhhhhh',
  'hpppppphpphl.l....................o.....hMha....ahhpphhpppphhh',
  'hppphhhhppo......................o.....l.hhha...ohhhppphhppphh',
  'hhhpphhhhho..................ohhV........lhha.a..ahhhphhhpphhh',
  'hhohhhMMho..............d.....oho........lhl...a.ahhhhphhhhMMh',
  '...oGoolo....ddhdddhddhddhd.....o.........l.......ahl.lMMho.oh',
  '...........dhhMhhMhhMhhhhhd....l.................a......o....h',
  '...dhh....dhMMhMMMhhMMhhhdd.................lMhl.........oho.h',
  '...dhhhMMMhhhMMMhhhhddddddd.............................oMo..h',
  '..dhhMMMhhMMMhhddddhdddddd..................................lM',
  '.dhhMMhMMMhddddddhhdddddddd.................................lh',
  'hhMMhMMhhddddddddhhddddddddd................................oh',
  'hhhMhhdddddddddddhhdddddddddhddd........dhhd...............ohh',
  'hhhhddddddddddddddhhdddddddddhddd......dhhddddd............dhd',
  'hhdddddddddddhhhdddddddddddddddhddd....ddddhddddddddmrmrmdddhd',
  'ddddddddddhhddddddddddddhhdddddddddddddddddddhddddddmrrrmddhhd',
  'ddddddhhddddddddddddddddddhhddddddddddddddddddddddddddrddddhhd',
];
export const ACROSS = TILES[0].length;
export const DOWN = TILES.length;

/** What a tile is: its letter, or sea off the edge of the chart. */
export const tileAt = (x, y) => TILES[y]?.[x] ?? '.';
export const isLand = (x, y) => tileAt(x, y) !== '.';

/** The kind of land each coast is, by its letter (`CLIMES`, by name so its order there may change). */
const CLIME = Object.fromEntries(Object.entries({ l: 'Limestone', a: 'Aegean', o: 'Olives', d: 'Desert', m: 'Marsh', V: 'Olives', G: 'Olives' })
  .map(([k, word]) => [k, CLIMES.findIndex((c) => c.word === word)]));

/** The player's fleet, his whole campaign: mended and manned afresh before each battle, for now. */
export const FLEET = ['frigate', 'frigate', 'brig'].map((hull) => fit(designOf(hull)));

/** The hulls `list` names, as the shipyard first offers them. */
const squadron = (...list) => list.map((hull) => fit(designOf(hull)));

/**
 * The places, from the first to the last: where each lies (`at`, a tile of sea), its `name`, how many battles deep it is (`leg`),
 * the ships of the Armament that wait there (`enemy`), and what else is settled about a battle there: `night`, `wind`, or
 * choices of its map (`make`) the tiles can't say. `port` is a famous one, with a picture of its own.
 */
export const PLACES = {
  cyprus: { name: 'Cyprus', at: [57, 21], leg: 0 },
  lycia: { name: 'Lycian Shore', at: [54, 18], leg: 1, enemy: squadron('brig', 'brig', 'sloop') },
  nile: { name: 'Mouths of the Nile', at: [54, 25], leg: 1, enemy: squadron('frigate', 'gunboat', 'gunboat'), night: true, make: { shoals: 2 } },
  porte: { name: 'Sublime Porte', at: [50, 10], leg: 2, port: true, enemy: squadron('frigate', 'galley', 'gunboat'), make: { shoals: 0 } },
  cyclades: { name: 'The Cyclades', at: [46, 16], leg: 2, enemy: squadron('frigate', 'brig') },
  cyrene: { name: 'Cyrenaica', at: [42, 23], leg: 2, enemy: squadron('frigate', 'brig') },
  ionian: { name: 'Ionian Isles', at: [38, 14], leg: 3, enemy: squadron('frigate', 'brig', 'sloop') },
  sirte: { name: 'Gulf of Sirte', at: [36, 26], leg: 3, enemy: squadron('frigate', 'brig', 'sloop'), make: { shoals: 3 } },
  malta: { name: 'Malta', at: [32, 19], leg: 4, port: true, enemy: squadron('frigate', 'frigate', 'gunboat') },
  amalfi: { name: 'Amalfi Shore', at: [30, 11], leg: 5, enemy: squadron('frigate', 'brig', 'brig') },
  bon: { name: 'Cape Bon', at: [27, 17], leg: 5, enemy: squadron('frigate', 'galley', 'galley') },
  toulon: { name: 'Toulon', at: [20, 6], leg: 6, port: true, enemy: squadron('frigate', 'frigate', 'bomb'), wind: true },
  balearics: { name: 'Balearic Isles', at: [16, 13], leg: 6, enemy: squadron('frigate', 'frigate', 'brig') },
  barbary: { name: 'Barbary Shore', at: [17, 16], leg: 6, enemy: squadron('frigate', 'brig', 'galley'), wind: true },
  gibraltar: { name: 'Gibraltar', at: [5, 18], leg: 7, port: true, enemy: squadron('line', 'frigate', 'brig') },
};
/** A place as it's spoken of: "Malta", "the Gulf of Sirte". */
export const called = (place) => PLACES[place].name.replace(/^(The )?(?=.*(Shore|Mouths|Porte|Cyclades|Isles|Gulf))/, 'the ');

export const START = 'cyprus';
export const LAST = 'gibraltar';

/** The ways between them, all westward, each `[from, to, ...the tiles of sea it bends through]`. */
export const WAYS = [
  ['cyprus', 'lycia', [55.2, 21.2], [54.4, 19.6]],
  ['cyprus', 'nile', [56, 23]],
  ['lycia', 'porte', [51.5, 19.3], [49, 19.6], [47.8, 18.2], [48, 16.5], [47.4, 14.6], [47, 13], [47.4, 11.6], [48.6, 11]],
  ['lycia', 'cyclades', [51.5, 19.3], [49, 19.4], [47, 17.7]],
  ['nile', 'cyclades', [51, 23], [49, 20.8], [48.2, 18.8], [47, 17.7]],
  ['nile', 'cyrene', [49, 24], [45, 22.8]],
  ['porte', 'ionian', [48.8, 10.9], [47.2, 11.4], [46.2, 13], [45.1, 14.6], [44.9, 16.4], [43.8, 17.8], [41.8, 18.3], [39.6, 17]],
  ['cyclades', 'ionian', [45.2, 17.6], [43.4, 18], [41.8, 18.3], [39.6, 17]],
  ['cyclades', 'sirte', [45.2, 17.6], [43.2, 18.4], [41.4, 20.6], [38, 24]],
  ['cyrene', 'sirte', [39, 23]],
  ['ionian', 'malta', [35, 17]],
  ['sirte', 'malta', [34, 22]],
  ['malta', 'amalfi', [30, 18.8], [28.4, 17], [28, 14.6], [28.8, 12.4]],
  ['malta', 'bon', [30, 18.8], [28.6, 18]],
  ['amalfi', 'toulon', [27.4, 10], [25.4, 9], [23.2, 9], [21.4, 7.4]],
  ['amalfi', 'balearics', [27, 13], [23, 14.2]],
  ['bon', 'balearics', [26.8, 15.2], [23, 14.8], [19, 14.4]],
  ['bon', 'barbary', [26.2, 15.6], [24, 15], [20.4, 15.7]],
  ['toulon', 'gibraltar', [17.4, 8.8], [14.2, 11], [13.8, 13.4], [12, 15.6], [9.4, 17.6]],
  ['balearics', 'gibraltar', [13, 15.2], [9.4, 17.6]],
  ['barbary', 'gibraltar', [12.8, 16.2], [9.4, 17.6]],
].map(([from, to, ...by]) => ({ from, to, by }));

/** The ways on from a place. */
export const waysFrom = (place) => WAYS.filter((w) => w.from === place);

/**
 * Where the Armament lies once the player has won so many battles: always two places ahead of him, till there's no sea left to
 * run into, and he brings its flagship to bay at Gibraltar.
 */
const FLIGHT = ['cyrene', 'sirte', 'malta', 'bon', 'barbary', LAST];

/** A way as a line of points in tiles, a smooth curve from place to place through its bends, `n` steps to each. */
export function curveOf({ from, to, by }, n = 12) {
  const mid = ([x, y]) => [x + 0.5, y + 0.5];
  const pts = [PLACES[from].at, ...by, PLACES[to].at].map(mid);
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [pts[i - 1] ?? pts[i], pts[i], pts[i + 1], pts[i + 2] ?? pts[i + 1]];
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)));
    }
  }
  out.push(pts.at(-1));
  return out;
}

/** The tiles of the piece of land each tile belongs to: how a small island is told from the main. */
const PIECES = (() => {
  const size = new Map(), key = (x, y) => y * ACROSS + x;
  for (let y = 0; y < DOWN; y++) for (let x = 0; x < ACROSS; x++) {
    if (!isLand(x, y) || size.has(key(x, y))) continue;
    const piece = [[x, y]], n = { tiles: 1 };
    size.set(key(x, y), n);
    for (const [i, j] of piece) for (const [u, v] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      if (!isLand(u, v) || size.has(key(u, v))) continue;
      size.set(key(u, v), n);
      n.tiles++;
      piece.push([u, v]);
    }
  }
  return (x, y) => size.get(key(x, y))?.tiles ?? 0;
})();
/** The most tiles there are in an island a battle is fought among, rather than beside as a coast. */
const ISLE = 5;
/** How far off, in tiles, an island is still in the battle, and what so many of them make on the `isles` slider. */
const NEAR = 3;
const islesFor = (n) => (n > 5 ? 4 : n > 2 ? 3 : Math.min(n, 2));

/**
 * What the tiles about a place make of a battle's map (`CHOICES`, atlas.js): the main within a tile of it on any side is a coast on
 * that side, or in a corner if that's all there is of it; the small islands near are its islands; and the land is of the kind there's most of.
 */
export function landAbout([x, y]) {
  const main = (i, j) => PIECES(x + i, y + j) > ISLE;
  const beside = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
  const corners = { northeast: [1, -1], southeast: [1, 1], southwest: [-1, 1], northwest: [-1, -1] };
  let coast = 0;
  for (const [side, [i, j]] of Object.entries(beside)) if (main(i, j)) coast |= SIDES_OF_MAP[side];
  for (const [corner, [i, j]] of Object.entries(corners)) {
    if (main(i, j) && !besides(corner).some((side) => coast & SIDES_OF_MAP[side])) coast |= CORNERS_OF_MAP[corner];
  }
  let isles = 0;
  const kinds = new Map();
  for (let j = -NEAR; j <= NEAR; j++) for (let i = -NEAR; i <= NEAR; i++) {
    const off = Math.max(Math.abs(i), Math.abs(j)), kind = CLIME[tileAt(x + i, y + j)];
    const small = isLand(x + i, y + j) && !main(i, j);
    if (small) isles++;
    // What lies close by tells the most.
    if (kind !== undefined) kinds.set(kind, (kinds.get(kind) ?? 0) + (small ? 1.5 : 1) / off ** 2);
  }
  const clime = [...kinds].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  return { coast, isles: islesFor(isles), clime };
}

/** The map a campaign's battles are made from, all sea till the tiles say what's about it, and how a coast there is laid. */
const MAP = 'islands';
const PLAIN = { shoals: 1, shore: 2, size: 1, bays: 2, fauna: 3 };

/** The battle at a place in the campaign numbered `seed`, as the muster page would give it: the same each time it's fought. */
export function battleAt(place, seed) {
  const { at, enemy, night = false, wind = false, make = {} } = PLACES[place];
  return {
    ships: { player: structuredClone(FLEET), enemy: structuredClone(enemy), neutral: [] },
    weather: night ? 'night' : 'day', wind, terrain: MAP,
    maps: { [MAP]: { ...asMade(MAP), ...PLAIN, ...landAbout(at), ...make } },
    chart: { code: 1 + Math.floor(streamOf(seed, place)() * 99999), kept: true },
  };
}

/** A campaign: its `seed`, which every battle's map comes from, and the `log`, the places the player has come to, the last where he lies now. */
export class Campaign {
  constructor({ seed = 1 + Math.floor(Math.random() * 99999), log = [START] } = {}) {
    this.seed = seed;
    this.log = log;
  }

  /** One kept between visits, checked: null if it isn't a voyage that could have been made. */
  static from(saved) {
    const { seed, log } = saved ?? {};
    if (!Number.isInteger(seed) || !Array.isArray(log) || log[0] !== START) return null;
    return log.every((place, i) => !i || WAYS.some((w) => w.from === log[i - 1] && w.to === place)) ? new Campaign({ seed, log }) : null;
  }

  get at() { return this.log.at(-1); }
  /** Battles won. */
  get won() { return this.log.length - 1; }
  get over() { return this.at === LAST; }
  /** Where the Armament lies. */
  get armament() { return FLIGHT[Math.min(this.won, FLIGHT.length - 1)]; }
  /** The places he may sail to next. */
  get next() { return waysFrom(this.at).map((w) => w.to); }
  /** Whether a way has been sailed, or leads on from here. */
  sailed({ from, to }) { const i = this.log.indexOf(from); return i >= 0 && this.log[i + 1] === to; }

  /** The battle at `place` won: the fleet lies there now. */
  win(place) {
    if (this.next.includes(place)) this.log.push(place);
  }
}
