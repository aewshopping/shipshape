// The maps the player may choose, and all he may change about one: the choices a map is made of (`CHOICES`), where each
// map has them to begin with (`MAPS`), and the one number a map goes by, which holds the map, his changes to it and the
// seed the rest is drawn from (`readChart`, `writeChart`). What each choice does to the land is `chart.js`'s and
// `coast.js`'s business. No DOM here.
//
// The number, read from the right: five figures of seed; one for the map (two, from the tenth on); then his changes, if he's made any, each as how
// far it stands from where that map has it, those likeliest to be changed first, so a small change makes a short number.
// It's kept as text and reckoned with BigInt, so it may be as long as it likes: there's always room for another choice, added
// last, and every number made before still reads as it did.

/** The highest seed: five figures. Any number up to it is a seed alone, for whichever map is chosen (as every chart was before maps could be changed). */
export const CODE_MAX = 99999;

/** The sides of the map a mainland may lie along, each a bit of the `coast` choice. */
export const SIDES_OF_MAP = { north: 1, east: 2, south: 4, west: 8 };
/** The corners of it a shoulder of land may fill, with sea along the rest of both its edges: more bits of the same choice. */
export const CORNERS_OF_MAP = { northeast: 16, southeast: 32, southwest: 64, northwest: 128 };
/** The two sides a corner lies between. */
export const besides = (corner) => [corner.slice(0, 5), corner.slice(5)];
/** Whether a corner is land already, as two sides that are meet in it: a piece of its own there means nothing. */
export const meetsIn = (coast, corner) => besides(corner).every((side) => coast & SIDES_OF_MAP[side]);

/**
 * The kinds of land a whole map may have, mainland and islands alike, in the order the number counts them (add one last): `word` its name on
 * the page, `look` how it's painted (`LOOKS`, land.js), `isle` its islands if that's not the same, `stone` what its rock is ('rock' if it doesn't
 * say), and `soil` what lies behind its beach if that's as low as the beach to shot; without, it's grown with trees that stop one.
 */
export const CLIMES = [
  { word: 'Tropical', look: 'jungle', isle: null },
  { word: 'Desert', look: 'desert', isle: 'sands', stone: 'sandstone', soil: 'desert' },
  { word: 'Limestone', look: 'limestone', stone: 'limestone' },
  { word: 'Aegean', look: 'aegean', stone: 'schist', soil: 'straw' },
  { word: 'Olives', look: 'olives', stone: 'tufa' },
  { word: 'Marsh', look: 'marsh', stone: 'oldrock', soil: 'reeds' },
];

/**
 * What a map is made of, in the order it's kept in the number: each choice's answers, from the least to the most, and for
 * the page its name (`word`) and when it means anything (`when`, by the choices as they stand). `of` is how many answers the number
 * has room for, if that's more than there are yet. `coast` alone isn't one of a row of answers, but any of the four sides and four corners together,
 * and `clime`'s are kinds of thing (`kinds`), not less and more.
 */
export const CHOICES = {
  clime: { word: 'Land', words: CLIMES.map((c) => c.word), of: 16, kinds: true, when: (m) => m.coast || m.isles },
  coast: { word: 'Mainland', of: 256 },
  isles: { word: 'Islands', words: ['None', 'One', 'Few', 'Several', 'Many'] },
  shoals: { word: 'Shoals', words: ['None', 'Few', 'Some', 'Many', 'Thick'] },
  rocks: { word: 'Shore rocks', words: ['None', 'Few', 'Some', 'Many', 'Thick'], when: (m) => m.coast || m.isles || m.shoals },
  green: { word: 'Foliage', words: ['Bare', 'Sparse', 'Some', 'Lush', 'Thick'], when: (m) => m.coast || m.isles },
  fauna: { word: 'Fauna', words: ['None', 'A few', 'Some', 'Plenty', 'Lots'], when: (m) => m.coast || m.isles },
  shore: { word: 'Shore', words: ['All beach', 'Beaches', 'Mixed', 'Rocky', 'All rock'], when: (m) => m.coast || m.isles },
  bays: { word: 'Coastline', words: ['Smooth', 'Gentle', 'Winding', 'Broken', 'Ragged'], when: (m) => m.coast || m.isles },
  size: { word: 'Island size', words: ['Tiny', 'Small', 'Middling', 'Large', 'Huge'], when: (m) => m.isles },
  room: { word: 'Sea room', words: ['Tight', 'Close', 'Fair', 'Wide', 'Widest'], when: (m) => m.coast },
  spits: { word: 'Sand spits', words: ['None', 'Few', 'Some', 'Many', 'Most'], when: (m) => m.coast },
  bars: { word: 'Shoal shape', words: ['Banks', 'Broad', 'Mixed', 'Long', 'Bars'], when: (m) => m.shoals },
  depth: { word: 'Shoal depth', words: ['Deepest', 'Deep', 'Mixed', 'Shallow', 'Awash'], when: (m) => m.shoals },
};
/** The order the page offers them in (`coast` is the picture's), those most looked for first. */
export const OFFERED = ['clime', 'isles', 'size', 'shoals', 'rocks', 'green', 'fauna', 'shore', 'bays', 'room', 'spits', 'bars', 'depth'];
/** Those that mean anything of a port, whose land is what it is. */
export const OF_A_PORT = ['green', 'fauna'];
const KEYS = Object.keys(CHOICES);
const size = (key) => CHOICES[key].of ?? CHOICES[key].words.length;
/** Whether `v` is one of a choice's answers. */
const answers = (key, v) => Number.isInteger(v) && v >= 0 && v < (CHOICES[key].words?.length ?? CHOICES[key].of);

/** Where a choice stands on a map that says nothing of it. */
const PLAIN = { coast: 0, shoals: 2, rocks: 2, green: 2, fauna: 2, shore: 0, bays: 2, isles: 0, size: 1, room: 2, spits: 2, bars: 2, depth: 2, clime: 0 };
/**
 * The maps, by the names the settings keep, each with its figure in the number and where its choices stand to begin with. One `as`
 * another is no map of its own any more, only that one with other answers: its figure is still read, and still makes a shorter number of them.
 * A `port` is a real harbour (`ports.js`), drawn from an old plan: of its choices only those in `OF_A_PORT` mean anything.
 */
export const MAPS = {
  shoals: { figure: 1, shoals: 3 },
  island: { figure: 2, as: 'islands', isles: 1, size: 3 }, // (a map to itself, until its choices were the player's)
  islands: { figure: 3, isles: 3 },
  desert: { figure: 4, coast: SIDES_OF_MAP.south, shore: 2, clime: 1 },
  deep: { figure: 5, shoals: 0 },
  tripoli: { figure: 6, port: 'tripoli', coast: SIDES_OF_MAP.south, shoals: 0, clime: 1 },
  malta: { figure: 7, port: 'malta', coast: SIDES_OF_MAP.south, shoals: 0, clime: 2, green: 1 },
  gibraltar: { figure: 8, port: 'gibraltar', coast: SIDES_OF_MAP.east, shoals: 0, clime: 2, green: 1 },
  toulon: { figure: 9, port: 'toulon', coast: SIDES_OF_MAP.north | SIDES_OF_MAP.west, shoals: 0, clime: 2, green: 1 },
  porte: { figure: 10, port: 'porte', coast: SIDES_OF_MAP.east | SIDES_OF_MAP.west, shoals: 0, clime: 4, green: 2 },
};

/** The map a name stands for now. */
export const mapOf = (name) => MAPS[name].as ?? name;
/** The maps a player may choose, by name. */
export const CHARTED = Object.keys(MAPS).filter((k) => mapOf(k) === k);

/** Where a map's choices stand to begin with. */
export function asMade(map) {
  const { figure, as, ...own } = MAPS[map];
  return { ...PLAIN, ...own };
}

/** How many of a map's choices `make` has changed. */
export const changesTo = (map, make) => { const was = asMade(map); return KEYS.filter((k) => make[k] !== was[k]).length; };

/** Choices kept between visits, checked: any that won't do stand where the map has them. */
export function checkMake(map, make) {
  const was = asMade(map);
  return Object.fromEntries(KEYS.map((k) => [k, answers(k, make?.[k]) ? make[k] : was[k]]));
}

/** The figures of the number that hold its seed. */
const SEED = String(CODE_MAX).length;

/** The number a map goes by, as text: `map`, its choices and its seed. (The shortest there is, if the map has more than one figure.) */
export function writeChart({ map, make, seed }) {
  return Object.keys(MAPS).filter((k) => mapOf(k) === mapOf(map)).map((name) => {
    const was = asMade(name);
    let changes = 0n;
    for (const k of [...KEYS].reverse()) changes = changes * BigInt(size(k)) + BigInt((make[k] - was[k] + size(k)) % size(k));
    return `${changes || ''}${MAPS[name].figure}${String(seed).padStart(SEED, '0')}`;
  }).reduce((a, b) => (b.length < a.length ? b : a));
}

/**
 * What a number stands for (as text, or a plain number if it's a short one): `{ map, make, seed }`, or null if it's no chart's. One of
 * five figures or fewer is only a seed, for the map named, as it's made.
 */
export function readChart(number, map = 'island') {
  const text = String(number).replace(/^0+/, '');
  if (!/^\d+$/.test(text)) return null;
  const seed = Number(text.slice(-SEED));
  if (!seed) return null;
  if (text.length <= SEED) return { map: mapOf(map), make: asMade(map), seed };
  // (A map's figure is one, but where that's a nought there's another before it: 10, 20 and so on. A nought alone would be lost off the front of the number.)
  const wide = text.at(-SEED - 1) === '0' ? 2 : 1, figure = Number(text.slice(-SEED - wide, -SEED)), found = Object.keys(MAPS).find((k) => MAPS[k].figure === figure);
  if (!found) return null;
  let rest = BigInt(text.slice(0, -SEED - wide) || 0);
  const was = asMade(found), make = {};
  for (const k of KEYS) { const n = BigInt(size(k)); make[k] = (was[k] + Number(rest % n)) % size(k); rest /= n; }
  return rest || !KEYS.every((k) => answers(k, make[k])) ? null : { map: mapOf(found), make, seed };
}

/** The longest a number can be, in figures. */
export const FIGURES = String(KEYS.reduce((n, k) => n * BigInt(size(k)), 1n) - 1n).length + 2 + SEED;

/** A number as it's shown, in threes, so it can be read out; and read back from whatever was typed. */
export const spell = (number) => String(number).replace(/\B(?=(\d{3})+$)/g, ' ');
export const unspell = (text) => text.replace(/\D/g, '').replace(/^0+/, '');
