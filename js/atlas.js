// The maps the player may choose, and all he may change about one: the choices a map is made of (`CHOICES`), where each
// map has them to begin with (`MAPS`), and the one number a map goes by, which holds the map, his changes to it and the
// seed the rest is drawn from (`readChart`, `writeChart`). What each choice does to the land is `chart.js`'s and
// `coast.js`'s business. No DOM here.
//
// The number, read from the right: five figures of seed; one for the map; then his changes, if he's made any, each as how
// far it stands from where that map has it, those likeliest to be changed first, so a small change makes a short number.

/** The highest seed: five figures. Any number up to it is a seed alone, for whichever map is chosen (as every chart was before maps could be changed). */
export const CODE_MAX = 99999;

/** The sides of the map a mainland may lie along, each a bit of the `coast` choice. */
export const SIDES_OF_MAP = { north: 1, east: 2, south: 4, west: 8 };

/**
 * What a map is made of, in the order it's kept in the number: each choice's answers, from the least to the most, and for
 * the page its name (`word`) and when it means anything (`when`, by the choices as they stand). `coast` alone isn't one of a
 * row of answers, but any of the four sides together.
 */
export const CHOICES = {
  coast: { word: 'Mainland', of: 16 },
  shoals: { word: 'Shoals', words: ['None', 'Few', 'Some', 'Many', 'Thick'] },
  rocks: { word: 'Shore rocks', words: ['None', 'Few', 'Some', 'Many', 'Thick'], when: (m) => m.coast || m.isles || m.shoals },
  green: { word: 'Foliage', words: ['Bare', 'Sparse', 'Some', 'Lush', 'Thick'], when: (m) => m.coast || m.isles },
  shore: { word: 'Shore', words: ['All beach', 'Beaches', 'Mixed', 'Rocky', 'All rock'], when: (m) => m.coast || m.isles },
  bays: { word: 'Coastline', words: ['Smooth', 'Gentle', 'Winding', 'Broken', 'Ragged'], when: (m) => m.coast || m.isles },
  isles: { word: 'Islands', words: ['None', 'One', 'Few', 'Several', 'Many'] },
  size: { word: 'Island size', words: ['Tiny', 'Small', 'Middling', 'Large', 'Huge'], when: (m) => m.isles },
  room: { word: 'Sea room', words: ['Tight', 'Close', 'Fair', 'Wide', 'Widest'], when: (m) => m.coast },
  spits: { word: 'Sand spits', words: ['None', 'Few', 'Some', 'Many', 'Most'], when: (m) => m.coast },
  bars: { word: 'Shoal shape', words: ['Banks', 'Broad', 'Mixed', 'Long', 'Bars'], when: (m) => m.shoals },
  depth: { word: 'Shoal depth', words: ['Deepest', 'Deep', 'Mixed', 'Shallow', 'Awash'], when: (m) => m.shoals },
  clime: { word: 'Land', words: ['Tropical', 'Desert'], of: 8, when: (m) => m.coast || m.isles }, // (the whole map's, mainland and islands alike; `of` leaves room for more kinds of land to come, all there is in the number)
};
/** The order the page offers them in (`coast` is the picture's), those most looked for first. */
export const OFFERED = ['clime', 'isles', 'size', 'shoals', 'rocks', 'green', 'shore', 'bays', 'room', 'spits', 'bars', 'depth'];
const KEYS = Object.keys(CHOICES);
const size = (key) => CHOICES[key].of ?? CHOICES[key].words.length;
/** Whether `v` is one of a choice's answers. */
const answers = (key, v) => Number.isInteger(v) && v >= 0 && v < (CHOICES[key].words?.length ?? CHOICES[key].of);

/** Where a choice stands on a map that says nothing of it. */
const PLAIN = { coast: 0, shoals: 2, rocks: 2, green: 2, shore: 0, bays: 2, isles: 0, size: 1, room: 2, spits: 2, bars: 2, depth: 2, clime: 0 };
/**
 * The maps, by the names the settings keep, each with its figure in the number and where its choices stand to begin with. One `as`
 * another is no map of its own any more, only that one with other answers: its figure is still read, and still makes a shorter number of them.
 */
export const MAPS = {
  shoals: { figure: 1, shoals: 3 },
  island: { figure: 2, as: 'islands', isles: 1, size: 3 }, // (a map to itself, until its choices were the player's)
  islands: { figure: 3, isles: 3 },
  desert: { figure: 4, coast: SIDES_OF_MAP.south, shore: 2, clime: 1 },
  deep: { figure: 5, shoals: 0 },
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

/** The number a map goes by: `map`, its choices and its seed. (The shortest there is, if the map has more than one figure.) */
export function writeChart({ map, make, seed }) {
  return Math.min(...Object.keys(MAPS).filter((k) => mapOf(k) === mapOf(map)).map((name) => {
    const was = asMade(name);
    let changes = 0;
    for (const k of [...KEYS].reverse()) changes = changes * size(k) + (((make[k] - was[k]) % size(k)) + size(k)) % size(k);
    return (changes * 10 + MAPS[name].figure) * (CODE_MAX + 1) + seed;
  }));
}

/**
 * What a number stands for: `{ map, make, seed }`, or null if it's no chart's. One of five figures or fewer is only a
 * seed, for the map named, as it's made.
 */
export function readChart(number, map = 'island') {
  if (!Number.isSafeInteger(number) || number < 1) return null;
  if (number <= CODE_MAX) return { map: mapOf(map), make: asMade(map), seed: number };
  const seed = number % (CODE_MAX + 1);
  let rest = Math.floor(number / (CODE_MAX + 1));
  const figure = rest % 10, found = Object.keys(MAPS).find((k) => MAPS[k].figure === figure);
  if (!seed || !found) return null;
  rest = Math.floor(rest / 10);
  const was = asMade(found), make = {};
  for (const k of KEYS) { make[k] = (was[k] + (rest % size(k))) % size(k); rest = Math.floor(rest / size(k)); }
  return rest || !KEYS.every((k) => answers(k, make[k])) ? null : { map: mapOf(found), make, seed };
}

/** The longest a number can be, in figures. */
export const FIGURES = String(KEYS.reduce((n, k) => n * size(k), 1) * 10 * (CODE_MAX + 1)).length;

/** A number as it's shown, in threes, so it can be read out; and read back from whatever was typed. */
export const spell = (number) => String(number).replace(/\B(?=(\d{3})+$)/g, ' ');
export const unspell = (text) => Number(text.replace(/\D/g, ''));
