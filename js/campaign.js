// The campaign: the Mediterranean from Cyprus to Gibraltar, the places a fleet may call at and the ways between them, how far
// the player has come, his ships and sailors, and the battle that waits at each place. The Armament has beaten Nelson at the
// Nile and makes for Gibraltar. It isn't hunting anybody, but if it's there first the war is lost. The player, alone on a beach in Cyprus with a rowing
// boat, sails faster than it does, and must be there before it, taking what neutrals and roving Frenchmen he can on the way; hold the Rock against
// it with the fleet he's made (or beat it at sea, if they meet and he can); and then fetch Nelson out of Toulon.
//
// It goes by turns: to sail to the next place and fight there is one, and to stop and repair the fleet is one. The Armament takes `MARCH` to a place.
//
// The land is a grid of square tiles (`TILES`), and a battle's map is read off the tiles about its place (`landAbout`), so what's
// seen on the campaign's map is what's fought beside: its coasts on the same sides, and the same kind of land. No DOM here;
// it's painted by `campaignArt.js` and shown by `campaignPage.js`.

import { CLIMES, CORNERS_OF_MAP, SIDES_OF_MAP, asMade, besides } from './atlas.js';
import { CREW, HULLS, SQUADRON_MAX } from './config.js';
import { deriveStats, designOf, fit } from './shipyard.js';
import { streamOf } from './util.js';

/**
 * The chart, a letter a tile, north at the top: `.` sea. The kinds of coast are those a battle may be fought beside (`CLIMES`):
 * `l` limestone, `a` Aegean, `o` olives, `d` desert, `m` marsh. Inland, and only for the look of it: `p` plains, `f` forest,
 * `h` hills, `M` mountains, `r` a river. `V` is a volcano and `G` the Rock, coasts of olives both.
 */
export const TILES = [
  '...............fpppfpppfhhMMMMMMMhhfffppppffpffhMMMhhpppmm....pf...',
  '...............pppfpppfhMMMhppppm..ohfffpppppfhMMMhppppmm....ffhh..',
  '...............pppphhhhMMMMMhrrrrr...lhhffpprrrpppppprrrr.....hho..',
  '...............pppfhhhhrMMMhhMMhpo...lhMhfhffhrrrrrrrrpr...........',
  '...............ppfhpphhrhMhl...ohMo...lhMhfhMhhhppfpphpp...........',
  '....lhMMhhMMhhhMhhpMhl.rll.....ohMo.....lhMhMhhMhpphhpo............',
  '....ophhppphhhMMMMMMl........l..ohMo.....lMhMhhMMhphhpo............',
  '....ohpppppphpphhhhhl.......lh...ohMo.....lMhhMMMhhphho............',
  '.....ohpppppppphhhhpl........l....ohMpo....lhMhhhMMhhpo......fhhf..',
  '.....ophppppppphphh................ohhpo...lhhMhhMhhppoo.ohhfhhfhhf',
  '.....ophppppppphhl..........lo.......VMhpo.lMhMho....o...ohhfhhhhMh',
  '.....ofpppppphppo.....l.....oh........Mo.o..hMhpo..a...ahhhfhhhhMMh',
  '....ohpppppphppho...lh......ho........Mo...lhMhho....ahhhhhpphhhhhh',
  '....oppppppphpphl.l....................o.....hMha....ahhpphhpppphhh',
  '.....ophphhhhppo......................o.....l.hhha...ohhhppphhppphh',
  '.....ohppphhhhho..................ohhV........lhha.a..ahhhphhhpphhh',
  '.....oohhhMMhl...............d.....oho........lhl...a.ahhhhphhhhMMh',
  '........oGo........dhdddhddhddhd.....o.........l.......ahl..MMho.oh',
  '.................hhMhhMhhMhhhhd.....l.................a...........h',
  '........dh.....dhMMhMMMhhMMhhhdd.................lMhl.........oh..h',
  '........dhhhMMMhhhMMMhhhhddddddd.............................oMo..h',
  '.......dhhMMMhhMMMhhddddhdddddd..................................lM',
  '......dhhMMhMMMhddddddhhdddddddd.................................lh',
  '.....dhMMhMMhhddddddddhhddddddddd................................oh',
  '....dhhhMhhdddddddddddhhdddddddddhddd........dhhd...............ohh',
  '....dhhhhddddddddddddddhhdddddddddhddd......dhhdddd.............dhd',
  '...ddhhdddddddddddhhhdddddddddddddddhddd....ddddhdddddd.dmrmrmdddhd',
  '...ddddddddddddhhddddddddddddhhddddddddddd.dddddddhddddddmrrrmddhhd',
  '...ddddddddhhddddddddddddddddddhhddddddddddddddddddddddddddrddddhhd',
];
export const ACROSS = TILES[0].length;
export const DOWN = TILES.length;

/** What a tile is: its letter, or sea off the edge of the chart. */
export const tileAt = (x, y) => TILES[y]?.[x] ?? '.';
export const isLand = (x, y) => tileAt(x, y) !== '.';

/** The kind of land each coast is, by its letter (`CLIMES`, by name so its order there may change). */
const CLIME = Object.fromEntries(Object.entries({ l: 'Limestone', a: 'Aegean', o: 'Olives', d: 'Desert', m: 'Marsh', V: 'Olives', G: 'Olives' })
  .map(([k, word]) => [k, CLIMES.findIndex((c) => c.word === word)]));

/** Ships by name, as the shipyard first offers their kind: `['brig', 'Hasard']`, and any changes to her design. */
const ships = (...list) => list.map(([hull, name, changes]) => ({ ...fit(designOf(hull, changes)), name }));

/**
 * The places: where each lies (`at`, a tile of sea), its `name`, how many battles deep it is (`leg`), the French there (`enemy`: none at the Rock but the Armament, when it comes) and the
 * `neutral` ships to be had, the hands who `join` him there once it's won (`from`: who they are), and what else is settled about a
 * battle there: `night`, `wind`, or choices of its map (`make`) the tiles can't say. `port` is a famous one, with a picture of its own.
 */
export const PLACES = {
  cyprus: { name: 'Cyprus', at: [62, 21], leg: 0 },
  nile: { name: 'Mouths of the Nile', at: [59, 25], leg: 0 }, // (the Armament's anchorage: he's in no state to call)
  lycia: { name: 'Lycian Shore', at: [57, 18], leg: 1, enemy: ships(['rowboat', 'Puce', { crew: 2 }]), neutral: ships(['whaler', 'Groene Leeuw'], ['trawler', 'Zeester']) },
  crete: { name: 'Cretan Shore', at: [51, 20], leg: 1, enemy: ships(['rowboat', 'Moustique', { crew: 2 }]), neutral: ships(['trawler', 'Haring'], ['trawler', 'Zeehond'], ['fluyt', 'Drie Gezusters']) },
  porte: { name: 'Sublime Porte', at: [55, 10], leg: 2, port: true, enemy: ships(['sloop', 'Hirondelle']), neutral: ships(['fluyt', 'Oranjeboom']), join: 12, from: 'Turks', make: { shoals: 0 } },
  cyclades: { name: 'The Cyclades', at: [51, 16], leg: 2, enemy: ships(['gunboat', 'Guêpe']), neutral: ships(['fluyt', 'Windhond'], ['trawler', 'Meermin']) },
  cyrene: { name: 'Cyrenaica', at: [47, 23], leg: 2, enemy: ships(['sloop', 'Alouette']), neutral: ships(['whaler', 'Jonas']) },
  ionian: { name: 'Ionian Isles', at: [43, 14], leg: 3, enemy: ships(['brig', 'Hasard']), neutral: ships(['trawler', 'Kabeljauw']) },
  sirte: { name: 'Gulf of Sirte', at: [41, 26], leg: 3, enemy: ships(['sloop', 'Mouette'], ['gunboat', 'Frelon']), neutral: ships(['fluyt', 'Koopvaarder']), make: { shoals: 3 } },
  malta: { name: 'Malta', at: [37, 19], leg: 4, port: true, enemy: ships(['frigate', 'Carthage'], ['gunboat', 'Taon']), neutral: ships(['trawler', 'Bruinvis']), join: 20, from: 'Maltese' },
  amalfi: { name: 'Amalfi Shore', at: [35, 11], leg: 5, enemy: ships(['brig', 'Fortune'], ['brig', 'Sardine'], ['gunboat', 'Puceron']), neutral: ships(['fluyt', 'Goudvink']) },
  bon: { name: 'Cape Bon', at: [32, 17], leg: 5, enemy: ships(['galley', 'Sirène'], ['brig', 'Bécasse'], ['gunboat', 'Fauvette']), neutral: ships(['whaler', 'Walvis']) },
  catalan: { name: 'Catalan Shore', at: [19, 9], leg: 6, enemy: ships(['frigate', 'Vestale'], ['brig', 'Lodi']), neutral: ships(['fluyt', 'Gouden Leeuw']), wind: true },
  balearics: { name: 'Balearic Isles', at: [21, 13], leg: 6, enemy: ships(['frigate', 'Sensible'], ['sloop', 'Pie'], ['gunboat', 'Bourdon']), neutral: ships(['trawler', 'Zeemeeuw']), night: true },
  barbary: { name: 'Barbary Shore', at: [22, 16], leg: 6, enemy: ships(['frigate', 'Alceste'], ['galley', 'Hydre']), neutral: ships(['fluyt', 'Zwarte Ruiter']), wind: true },
  gibraltar: { name: 'Gibraltar', at: [10, 18], leg: 7, port: true, join: 30, from: 'the garrison' },
  toulon: { name: 'Toulon', at: [25, 6], leg: 8, port: true,
    enemy: ships(['line', 'Tonnant'], ['frigate', 'Junon'], ['bastion', 'Grosse Tour'], ['battery', 'Fort Lamalgue'], ['bomb', 'Volcan']) },
};
/** A place as it's spoken of: "Malta", "the Gulf of Sirte". */
export const called = (place) => PLACES[place].name.replace(/^(The )?(?=.*(Shore|Mouths|Porte|Cyclades|Isles|Gulf))/, 'the ');

export const START = 'cyprus';
/** Where the Armament is bound, and where Nelson lies, the last place of all. */
export const ROCK = 'gibraltar';
export const LAST = 'toulon';

/**
 * The ways between them, each `[from, to, ...the tiles of sea it bends through]`: westward to the Rock, and back to Toulon. Those `AFTER` it's
 * beaten are open only then: he needn't go by the Rock with nothing coming there.
 */
const AFTER = [
  ['amalfi', 'toulon', [32, 9.6], [30.2, 9], [27, 8.6]],
  ['catalan', 'toulon', [21, 9.4], [24, 8.4]],
  ['balearics', 'toulon', [23.6, 12.6], [24.6, 10.4], [24.8, 8]],
  ['barbary', 'toulon', [24.4, 14.4], [24.6, 11], [24.8, 8]],
  ['gibraltar', 'toulon', [14.8, 18], [19, 15], [22.6, 14], [24.4, 11], [24.6, 8]],
];
export const WAYS = [
  ['cyprus', 'lycia', [60.2, 21.4], [58.6, 19.6]],
  ['cyprus', 'crete', [59, 22], [55, 21.2]],
  ['lycia', 'porte', [55.6, 19.4], [54, 19.8], [52.8, 18.2], [53, 16.5], [52.4, 14.6], [52, 13], [52.2, 11.6], [53.6, 11]],
  ['lycia', 'cyclades', [55.6, 19.4], [53.8, 19.2], [52, 17.7]],
  ['crete', 'cyclades', [53.2, 20], [53.4, 18.6], [52, 17.7]],
  ['crete', 'cyrene', [49, 21.6]],
  ['porte', 'ionian', [53.4, 11], [52, 11.6], [51.2, 13], [50.1, 14.6], [49.9, 16.4], [48.8, 17.8], [46.8, 18.3], [44.6, 17]],
  ['cyclades', 'ionian', [50.2, 17.6], [48.4, 18], [46.8, 18.3], [44.6, 17]],
  ['cyclades', 'sirte', [50.2, 17.6], [48.2, 18.4], [46.4, 20.6], [43, 24]],
  ['cyrene', 'sirte', [44, 23]],
  ['ionian', 'malta', [40, 17]],
  ['sirte', 'malta', [39, 22]],
  ['malta', 'amalfi', [35, 18.8], [33.4, 17], [33, 14.6], [33.8, 12.4]],
  ['malta', 'bon', [35, 18.8], [33.6, 18]],
  ['amalfi', 'catalan', [32, 9.6], [30.2, 9], [26, 9.4]],
  ['amalfi', 'balearics', [32, 13], [28, 14.2]],
  ['bon', 'balearics', [31.8, 15.2], [28, 14.8], [24, 14.4]],
  ['bon', 'barbary', [31.2, 15.6], [29, 15], [25.4, 15.7]],
  ['catalan', 'gibraltar', [18.8, 11], [18.8, 13.6], [16.6, 15.6], [14.4, 17.6]],
  ['balearics', 'gibraltar', [18, 15.2], [14.4, 17.6]],
  ['barbary', 'gibraltar', [17.6, 16.2], [14.4, 17.6]],
  ...AFTER,
].map((w) => ({ from: w[0], to: w[1], by: w.slice(2), after: AFTER.includes(w) }));

/** The Armament: every ship of it, wherever it's met. Those he sinks or takes are gone from it for good. */
export const ARMAMENT = ships(['line', 'Orient'], ['line', 'Franklin'], ['line', 'Guerrier'], ['frigate', 'Diane'], ['frigate', 'Justice'], ['brig', 'Salamine']);
/** Its road to the Rock, place by place, the turns it takes from each to the next (he takes one), and so the turn it's there. */
const ROAD = ['nile', 'crete', 'cyrene', 'sirte', 'malta', 'bon', 'barbary', ROCK];
export const MARCH = 2;
export const COMES = MARCH * (ROAD.length - 1);
/** The way it goes from each of them: his own, but for the first. */
export const MARCHES = ROAD.slice(1).map((to, k) => WAYS.find((w) => w.from === ROAD[k] && w.to === to) ?? { from: ROAD[k], to, by: [[55.6, 23]] });
/** The place it lies at in a turn, or null while it's at sea between two. */
const calls = (turn) => (turn % MARCH ? null : ROAD[Math.min(turn / MARCH, ROAD.length - 1)]);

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

/** Hands a ship can't fight without: a couple more than she'd strike at. (One can take a boat out.) */
export const leastHands = ({ hull }) => (HULLS[hull].dogged ? 1 : Math.round(CREW.strikeFrac * HULLS[hull].start.crew) + 2);
/** Hands her kind is built to sail with, and the most she has berths for. */
export const fullHands = ({ hull }) => HULLS[hull].start.crew;
const berths = new Map();
export const mostHands = (d) => {
  const key = [d.hull, d.extra, d.guns, d.gunWeight].join();
  if (!berths.has(key)) berths.set(key, deriveStats(fit(designOf(d.hull, d))).berths);
  return berths.get(key);
};
/** What a ship's worth in a fight, to say which should have sailors first. */
const worth = (d) => HULLS[d.hull].length * HULLS[d.hull].beam * (HULLS[d.hull].civilian ? 0.25 : 1) * (1 + 0.15 * Math.max(0, (d.guns ?? 0) - (d.hurt?.guns.length ?? 0)) + (HULLS[d.hull].slide || HULLS[d.hull].mortar ? 1 : 0));

/** Nelson's men, prisoners in the hold of every Frenchman since the Nile: the share of her own crew there are of them, set free if she's taken. */
const HELD = 0.4;

/** The batteries of the Rock, his to command when the Armament comes. */
const GARRISON = ships(['bastion', "King's Bastion", { extra: 1, crew: 24 }], ['battery', 'Grand Battery', { extra: 1, furnace: true, crew: 22 }],
  ['battery', "Devil's Tongue Battery", { crew: 18 }], ['battery', 'Europa Battery', { crew: 18 }]);

/** The one ship nobody can take from him. */
const BOAT = { ...fit(designOf('rowboat')), name: 'Wren' };

/**
 * The battle at a place, as the muster page would give it: the same map each time it's fought in the same campaign. `men` is who
 * sails in each of his ships (`Campaign.companies`). If the Armament will be there when he is, it's the Armament he fights, and nobody else has
 * stayed to see it; and at the Rock its batteries come after his ships. `enemy` is empty where there's nobody to fight.
 */
export function battleAt(place, campaign) {
  const { at, enemy = [], neutral = [], night = false, wind = false, make = {} } = PLACES[place];
  const met = campaign.meets(place), garrison = place === ROCK && met ? GARRISON : [];
  return {
    ships: { player: [...campaign.sailing.map((s) => ({ ...s, crew: s.hands })), ...structuredClone(garrison)], enemy: structuredClone(met ? campaign.armament : enemy), neutral: met ? [] : structuredClone(neutral) },
    men: campaign.companies.aboard,
    weather: night ? 'night' : 'day', wind, terrain: MAP,
    maps: { [MAP]: { ...asMade(MAP), ...PLAIN, ...landAbout(at), ...make } },
    chart: { code: 1 + Math.floor(streamOf(campaign.seed, place)() * 99999), kept: true },
  };
}

/** What's been knocked about in a ship: her guns lost and the masts she carries only a jury rig for, by number (`Shipboard.hurts`), or null if she's sound. */
const hurtOf = (h) => (h?.guns?.length || h?.masts?.length ? { guns: [...h.guns], masts: [...h.masts] } : null);
const sound = ({ hurt, ...ship }) => ship;

/**
 * A campaign: its `seed`, which every battle's map comes from; the `log`, the places he's come to, the last where he lies now; the `turn`s gone by;
 * `sunk`, the names of the Armament's ships that are gone, `met`, the last turn he fought it, and whether it's `beaten`; his `fleet`, the ships he's taken, each a design with her
 * `name`, the `hands` who'll sail in her next battle (none: she stays out of it) and what's `hurt` in her, if anything is;
 * his `men`, each `{ name, captain, admiral, battles, wounds }` (nothing yet known of one who hasn't fought); and the `news` of the last battle, for the page to tell.
 */
export class Campaign {
  constructor({ seed = 1 + Math.floor(Math.random() * 99999), log = [START], turn = 0, sunk = [], met = -1, beaten = false, fleet, men, news = null } = {}) {
    Object.assign(this, { seed, log, turn, sunk, met, beaten, news });
    this.men = men ?? [{}];
    this.fleet = fleet ?? [{ ...BOAT, hands: 1 }];
  }

  /** One kept between visits, checked: null if it isn't a voyage that could have been made. */
  static from(saved) {
    const { seed, log, turn, sunk, met, beaten, fleet, men, news } = saved ?? {};
    const count = (n) => Number.isInteger(n), counts = (list) => Array.isArray(list) && list.every(count);
    if (!count(seed) || !count(turn) || !count(met) || !Array.isArray(sunk) || !Array.isArray(log) || log[0] !== START) return null;
    if (!log.every((place, i) => !i || WAYS.some((w) => w.from === log[i - 1] && w.to === place))) return null;
    if (!Array.isArray(men) || !men.length || !Array.isArray(fleet) || !fleet.length) return null;
    if (!fleet.every((s) => HULLS[s?.hull] && !HULLS[s.hull].fort && typeof s.name === 'string' && count(s.hands) && (!s.hurt || (counts(s.hurt.guns) && counts(s.hurt.masts))))) return null;
    const ships = fleet.map(({ hurt, ...s }) => ({ ...fit(designOf(s.hull, s)), name: s.name, hands: s.hands, ...(hurt ? { hurt } : {}) }));
    const c = new Campaign({ seed, log, turn, sunk, met, beaten: !!beaten, men, news: news ?? null, fleet: ships });
    if (!c.sailing.length || c.ashore < 0) c.muster();
    return c;
  }

  /** What's kept of it. */
  toJSON() {
    const { seed, log, turn, sunk, met, beaten, fleet, men, news } = this;
    return { seed, log, turn, sunk, met, beaten, fleet, men, news };
  }

  get at() { return this.log.at(-1); }
  /** Won outright: Nelson's out of Toulon. */
  get over() { return this.at === LAST; }

  // ------------------------------------------------------------- the Armament

  /** What's left of it, as it would fight. */
  get armament() { return ARMAMENT.filter((s) => !this.sunk.includes(s.name)); }
  /** Turns till it's at the Rock. */
  get left() { return Math.max(0, COMES - this.turn); }
  /** Lost outright: it's at the Rock, and he isn't. */
  get lost() { return !this.beaten && !this.left && this.at !== ROCK; }
  /** Whether it will be at `place` when he is: next turn, or if he lies there already, now. */
  meets(place) { return !this.beaten && calls(this.turn + (place === this.at ? 0 : 1)) === place; }
  /** Whether it's come up with him where he lies, and must be fought before anything else. (Once fought, they leave one another alone that turn.) */
  get facing() { return this.meets(this.at) && this.met !== this.turn; }
  /** Whether it will, if he stays a turn. */
  get coming() { return !this.beaten && calls(this.turn + 1) === this.at; }
  /** Whether he holds the Rock, with nothing to do but wait for it. */
  get waiting() { return this.at === ROCK && !this.beaten && !this.facing; }

  /** Whether a way is open to anybody yet, and the ways he may take now. */
  opens(way) { return !way.after || this.beaten; }
  get ways() { return this.lost || this.facing ? [] : WAYS.filter((w) => w.from === this.at && this.opens(w)); }
  get next() { return this.ways.map((w) => w.to); }
  /** Every place he might yet come to, where he is among them. (The ways are set down from east to west.) */
  get ahead() {
    const all = new Set([this.at]);
    for (const w of WAYS) if (all.has(w.from) && (this.opens(w) || w.from === ROCK)) all.add(w.to);
    return all;
  }
  /** Whether a way has been sailed. */
  sailed({ from, to }) { const i = this.log.indexOf(from); return i >= 0 && this.log[i + 1] === to; }

  // ------------------------------------------------------------------- repairs

  /** Guns and masts to be replaced in all the fleet. */
  get hurt() {
    const all = this.fleet.map((s) => s.hurt).filter(Boolean);
    return { guns: all.reduce((n, h) => n + h.guns.length, 0), masts: all.reduce((n, h) => n + h.masts.length, 0) };
  }
  get mendable() { const { guns, masts } = this.hurt; return !this.lost && !this.over && !this.facing && guns + masts > 0; }

  /** Stop where he lies for a turn, and make every ship as good as new. */
  repair() {
    this.turn++;
    this.fleet = this.fleet.map(sound);
    this.news = { place: this.at, outcome: 'mended' };
  }

  /** Hold the Rock till the Armament's there: there's time to repair the fleet, if there's any time at all. */
  wait() {
    if (this.left) this.fleet = this.fleet.map(sound);
    this.turn = Math.max(this.turn, COMES);
    this.news = { place: ROCK, outcome: 'waited' };
  }

  // ---------------------------------------------------------------- his fleet

  /** The ships that sail to the next battle, and the sailors not told off to any. */
  get sailing() { return this.fleet.filter((s) => s.hands); }
  get ashore() { return this.men.length - this.fleet.reduce((n, s) => n + s.hands, 0); }

  /** Who sails in each of the `sailing`, her captain first: the admiral in the first of them, a captain in each while there are any, else the first hand, who's promoted. Then who's `ashore`. */
  get companies() {
    const captains = this.men.filter((m) => m.captain).sort((a, b) => !!b.admiral - !!a.admiral), hands = this.men.filter((m) => !m.captain);
    const heads = this.sailing.map(() => captains.shift() ?? hands.shift());
    const rest = [...captains, ...hands];
    const aboard = this.sailing.map((s, k) => [heads[k], ...rest.splice(0, s.hands - 1)]);
    return { aboard, ashore: rest };
  }

  /** Sailors he's short of, to man `ship` as well as those that sail already, with no more in any than she needs. */
  short(ship) {
    return Math.max(0, leastHands(ship) + this.sailing.reduce((n, s) => n + (s === ship ? 0 : leastHands(s)), 0) - this.men.length);
  }

  /** Bring a ship to the next battle, or leave her out of it, and share the sailors out again. One must always sail. */
  turnOut(ship) {
    const out = this.sailing;
    if (ship.hands ? out.length === 1 : this.short(ship) || out.length >= SQUADRON_MAX - GARRISON.length) return;
    this.#share(ship.hands ? out.filter((s) => s !== ship) : this.fleet.filter((s) => s.hands || s === ship));
  }

  /** Give a ship `n` hands more, or fewer, of those ashore. */
  crew(ship, n) {
    const to = Math.max(leastHands(ship), Math.min(mostHands(ship), ship.hands + Math.min(n, this.ashore)));
    if (ship.hands) ship.hands = to;
  }

  /** Man his best ships, as many as there are full crews for. */
  muster() {
    if (!this.fleet.some((s) => leastHands(s) <= this.men.length)) this.fleet.push({ ...BOAT, hands: 0 }); // (there's always a boat to be had on some beach)
    this.fleet.sort((a, b) => worth(b) - worth(a));
    const out = [];
    let left = this.men.length;
    for (const s of this.fleet) {
      if (out.length && (left < fullHands(s) || HULLS[s.hull].open || out.length >= SQUADRON_MAX - GARRISON.length)) continue;
      if (left < leastHands(s)) continue;
      out.push(s);
      left -= fullHands(s);
    }
    this.#share(out);
  }

  /** Share the sailors among the ships that sail, each by her size: what she can't do without, then a full crew, then as many as she'll berth. */
  #share(out) {
    for (const s of this.fleet) s.hands = out.includes(s) ? leastHands(s) : 0;
    for (let left = this.ashore; left > 0; left--) {
      const want = out.filter((s) => s.hands < mostHands(s)).sort((a, b) => a.hands / fullHands(a) - b.hands / fullHands(b))[0];
      if (!want) break;
      want.hands++;
    }
  }

  // --------------------------------------------------------- how a battle ended

  /** Come to a place with nobody there to fight: the Rock, ahead of the Armament or with it beaten. */
  arrive(place) {
    const { join = 0, from } = PLACES[place];
    this.turn++;
    this.log.push(place);
    this.men.push(...Array.from({ length: join }, () => ({})));
    this.news = { place, outcome: 'come', joined: join, from };
    this.muster();
  }

  /**
   * Reckon up the battle at `place`: `outcome` 'won', 'away' (he got clear with something, and sails on) or 'lost'; `lost`, the names of his
   * own ships gone; `hurts`, by name, what's hurt in those he still has; `taken`, those he took, each a design with her name, what's `hurt` in her and whether she was `french`; `men`, who's left of all that sailed;
   * and `beat`, the names of the enemy's ships sunk or taken.
   * Of the two battles he can't go round, one lost or fled from is as if it had never been: it's to be fought again.
   */
  settle(place, { outcome, lost, hurts = {}, taken, men, beat = [] }) {
    const met = this.meets(place), here = place === this.at;
    if (here ? !this.facing : !this.next.includes(place)) return;
    if (this.#stand(place) && outcome !== 'won') { this.news = { place, outcome: 'again' }; return; }
    const { join = 0, from } = PLACES[place], had = this.men.length;
    const freed = taken.reduce((n, s) => n + (s.french ? Math.round(HELD * fullHands(s)) : 0), 0);
    const stayed = this.companies.ashore;
    const still = this.fleet.filter((s) => !lost.includes(s.name)).map((s) => (s.name in hurts ? { ...s, hurt: hurtOf(hurts[s.name]) } : s));
    this.fleet = [...still, ...taken.map(({ french, ...s }) => ({ ...s, hands: 0, hurt: hurtOf(s.hurt) }))].map((s) => (s.hurt ? s : sound(s)));
    const joined = outcome === 'won' && !here ? join : 0;
    this.men = [...men, ...stayed, ...Array.from({ length: freed + joined }, () => ({}))];
    if (!this.men.length) this.men.push({}); // (the admiral always comes ashore somewhere)
    if (!here) this.turn++;
    if (!here && outcome !== 'lost') this.log.push(place);
    if (met) {
      this.met = this.turn;
      this.sunk = [...this.sunk, ...beat];
      this.beaten = outcome === 'won' || !this.armament.length;
    }
    this.news = { place, outcome, met, lost: lost.length, taken: taken.map((s) => ({ hull: s.hull })), freed, joined, from, men: this.men.length - had };
    this.muster();
  }

  /** The two battles there's no going round: the Armament's at the Rock, and Toulon. */
  #stand(place) { return place === ROCK || place === LAST; }

  /** A battle broken off: his ships are his still, but the turn is gone. */
  breakOff(place) {
    const stand = this.#stand(place), met = this.meets(place);
    if (!stand && place !== this.at) this.turn++;
    if (!stand && met) this.met = this.turn;
    this.news = { place, outcome: stand ? 'again' : 'off' };
  }
}
