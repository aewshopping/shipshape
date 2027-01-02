// Shipshape's own palette: bright and cheerful colours in ramps from dark to
// light. Every pixel of the pixel art on the map is one of these, with no
// half-transparent edges. A shape is outlined in a darker colour from its own
// ramp, the crew too.
//
// By night every colour is the day's seen by the moon (`moonlit`): darker,
// greyer and bluer, worked out from it rather than chosen afresh, so no art
// is drawn twice. Only what gives its own light (flame, sparks, the lantern, a
// gun's flash) is painted from `DAY`, and so burns as bright by night. `RAMPS` is the palette in use:
// `relight` swaps it, and tells everything that painted with the old one to
// paint afresh (`onRelight`).

/** What a shadow does to the colour it falls on: multiplied over it (`layShadows`), by day and by night alike. */
export const SHADE = '#a9b0d2';

/** The palette by daylight. */
export const DAY = Object.freeze({
  ink:   ['#1e1530', '#3a2a52'],                                              // eyes, shoes, the darkest shadow
  sea:   ['#0e3a85', '#1560bf', '#1d84d6', '#2ba9ec', '#62cdf6', '#aeeeff'],  // deep water to the brightest crest
  white: ['#5a6178', '#7f88a0', '#a7b0c4', '#cbd2e0', '#e9edf5', '#ffffff'],  // smoke, foam, stripes
  wood:  ['#4a2213', '#71351a', '#9c5226', '#c77b38', '#e6a553', '#f8c96e', '#ffe6a3'], // hull, deck, spars
  canvas:['#a58c68', '#d2ba8f', '#efdfbd', '#fffaee'],                        // the English ships' sails, trousers
  dusk:  ['#2b283b', '#424058', '#5f5c78', '#827f9c'],                        // the French ships' tarred sails
  tan:   ['#4c1912', '#7a281b', '#a33e29', '#c75b3a', '#e5845a'],             // a fisherman's tanned sails and nets
  blue:  ['#13287a', '#1d45bd', '#2f6dff', '#62a0ff', '#a6ccff'],             // the French
  red:   ['#651325', '#a91f2c', '#ea3a2e', '#ff7050', '#ffab8f'],             // the English, and the player; and port
  green: ['#15724a', '#31cf7c', '#a2f5c3'],                                   // starboard
  saffron: ['#7a3406', '#c9620c', '#ff9a14', '#ffb84a', '#ffdca0'],           // the shirts of the people of Malta, up in arms
  gold:  ['#8c5a12', '#d99a1c', '#ffd23a', '#fff38a'],                        // braid, warnings, the muzzle flash
  fire:  ['#b9411b', '#ff7c22', '#ffb43c'],                                   // flame and sparks
  skin:  ['#5b3322', '#8f5b37', '#c98a5c', '#eeb58b', '#ffd9b5'],
  hair:  ['#2a1a12', '#a84c1d'],
  iron:  ['#1b1a27', '#363c58', '#58628a', '#8893bd', '#c3cbe8'],             // guns, shot, buckles
  blood: ['#4f0b17', '#8e1323'],
  violet:['#3c1f7a', '#7a3fd0'],                                              // a captain's coat
  pink:  ['#e0656f'],                                                         // cheeks and mouths
  deep:  ['#2193df', '#269ee6'],                                              // patches of deeper water
  teal:  ['#2199cf', '#26a1dc'],                                              // and of darker, greener water
  // The land (land.js, TERRAIN.md): each material its own ramp.
  beach: ['#8a5c34', '#b9854a', '#d7ab69', '#ebca8c', '#f7e2b0', '#fff3d6'],  // sand, wet to sun-bleached
  turf:  ['#174a33', '#226b3c', '#338f43', '#4ea648', '#79bf55', '#b0db68'],  // grass
  jungle:['#0c2d22', '#134330', '#1c5e3c', '#287a46', '#3d9950', '#68b85c'],  // the jungle's crowns
  sap:   ['#1b3a1b', '#2c5824', '#43782c', '#619838', '#86b64a', '#b2d468'],  // other trees of a jungle mainland: a yellower green...
  teak:  ['#212f1b', '#374824', '#52632d', '#6f803a', '#909d4d', '#b6bb6a'],  // ...a dry olive...
  fern:  ['#0b2b27', '#114238', '#195a48', '#257557', '#3d946b', '#69b689'],  // ...a bluer...
  flame: ['#5c2323', '#913428', '#c84e32', '#ee783c', '#ffa650'],             // ...and one in flower
  granite:['#4f4446', '#75686a', '#978a88', '#b4a8a2', '#cec3bb', '#ece6df'], // pink-grey granite of the heights
  felds: ['#a8766a', '#c99484', '#e0b2a0'],                                   // its pink feldspar
  lichen:['#8f7a4a', '#ad9658', '#c6b06c'],                                   // lichen on it
  reef:  ['#2c2838', '#47405a', '#665e78', '#8a829a', '#b0a9bc', '#d6d1de'],  // the rocks in the sea
  // A desert coast's.
  desert:['#8f5b32', '#b57a45', '#cd9758', '#dcac6a', '#e8c07f', '#f3d59c'],  // ochre sand, wind-blown
  stone: ['#4a2527', '#713830', '#975039', '#b96e4b', '#d38e63', '#e9b487'],  // red-brown sandstone
  bed:   ['#b98d62', '#d3ab7c', '#e8c99c'],                                   // the pale beds in it
  date:  ['#22402f', '#3a5c3d', '#567a4a', '#7a9a5c', '#a5ba7c'],             // a date palm's dusty fronds
  scrub: ['#54552f', '#74733c', '#95914f', '#b5ad6c'],                        // dry scrub
  // The Mediterranean's coasts (mediterranean.js).
  lime:  ['#6d6a6c', '#979290', '#bbb5ac', '#d8d2c5', '#ebe6d9', '#fdfaf0'],  // white limestone
  slab:  ['#2b3040', '#3d4256', '#5d5a68', '#857a7f', '#a8978f', '#c4b2a6', '#dccdbf'], // a mountain's bare rock, warm in the sun, with slate in its shadows
  limeBed:['#c9a37c', '#dcbf98', '#ead6b4'],                                  // the warm stains on it
  garrigue:['#66713f', '#858c52', '#a5a56a', '#c2bb85', '#dbd2a5'],           // its stony ground, thinly green
  maquis:['#17332b', '#234a37', '#336345', '#4d7f50', '#76a062', '#a4c17c'],  // dark evergreen scrub
  pine:  ['#143026', '#1f4a30', '#33683a', '#558a43', '#83ad52', '#b3cd70'],  // a pine's needles, warm in the sun
  cypress:['#0f2723', '#173a2e', '#235138', '#356c44', '#528a52'],            // the darkest of trees
  straw: ['#74683a', '#958649', '#b3a25a', '#cbbb71', '#ded092', '#eee4b5'],  // the Aegean's hills, burnt dry
  schist:['#4b443f', '#6b635b', '#8d857a', '#ada597', '#cac3b3', '#e4ded0'],  // their grey rock and dry-stone walls
  pond:  ['#2a5560', '#386c74', '#4f878a', '#7fb0a6', '#b4d4c4'],             // still water ashore, over mud
  thorn: ['#4c5236', '#6a7046', '#8b8f5a', '#acad75', '#cbc998'],             // cushions of thorn
  thyme: ['#7d4a86', '#a869ab', '#d095c9'],                                   // ...and those in flower
  earth: ['#6e3b27', '#8c4f32', '#a9663f', '#c17f50', '#d59a68', '#e6b888'],  // red tilled earth
  meadow:['#4f6a35', '#6d8742', '#8da052', '#abb566', '#c6c882'],             // dry pasture
  olive: ['#38473a', '#53654c', '#728361', '#94a37d', '#b7c19f', '#d8ddc4'],  // an olive's grey leaves
  vine:  ['#254a22', '#38692a', '#558b34', '#7cab45', '#a9c961'],
  wheat: ['#a87f33', '#c69c45', '#dcb75c', '#ecce7d', '#f7e3a4'],
  tufa:  ['#6b4c30', '#936c43', '#b78f5c', '#d1ae78', '#e5ca99', '#f4e2ba'],  // honey-coloured stone
  tile:  ['#6a2f22', '#8c4230', '#ab5840', '#c5725a', '#da937a', '#ecb8a0'],  // red roof tiles
  canal: ['#6f3324', '#96482c', '#b8623a', '#d07f50', '#e29f72', '#f0c19a'],  // the round tiles of Provence, warmer
  slate: ['#2c3345', '#434d63', '#5d6a82', '#7b89a0', '#a1aec0', '#c6d0dc'],  // slates
  ochre: ['#8a6434', '#b08548', '#cfa561', '#e3c07f', '#f0d7a2', '#faebc8'],  // render on a wall: ochre...
  rosy:  ['#8a5a4c', '#b07c69', '#cf9e88', '#e4bda8', '#f1d6c6', '#faeae0'],  // ...and rose
  // Constantinople's (ottoman.js).
  lead:  ['#3a4354', '#556174', '#75838f', '#98a6ad', '#bdc8ca', '#e2e8e4'],  // the sheets of lead on its domes
  madder:['#5a2529', '#7d3733', '#a04c40', '#bb6751', '#d1866b', '#e4aa8f'],  // its flat red tiles
  oxblood:['#4b1b1d', '#6c2927', '#8f3b33', '#ab5446', '#c4745f'],            // the paint on its wooden houses
  judas: ['#7b3563', '#a64c82', '#cc72a4', '#e8a2c5'],                        // a Judas tree in flower
  silt:  ['#574d3f', '#756a55', '#948870', '#b1a68b', '#cbc2a7', '#e1dac2'],  // a delta's grey mud and sand
  reed:  ['#4a5330', '#667139', '#869045', '#a7ac59', '#c8c679', '#e2dca0'],  // reeds
  plume: ['#8d6f55', '#b3937a', '#d3b9a0'],                                   // ...their heads
  samphire:['#6d3a35', '#96503f', '#7e8a49', '#a3a85c'],                      // glasswort, red and green on the salt
  blush: ['#efb9b4', '#f8d9cf'],                                              // a flamingo
  oldrock:['#3c3531', '#574d45', '#75695c', '#958773', '#b3a58c', '#cfc3a9'], // low brown shore rock
  shoal: ['#1f9fdc', '#2bb5e6', '#4ccbe8', '#78dde6', '#a9ece2'],             // shallow water over the bottom
  weed:  ['#1f4a3c', '#2f6248', '#4a7a4e'],                                   // weed and coral seen through it
  foam:  ['#aeeeff', '#e2f6ff', '#ffffff'],                                   // surf and white water
  shade: [SHADE],                                                             // never seen itself: a shadow's silhouette, to be multiplied
});
for (const ramp of Object.values(DAY)) Object.freeze(ramp);

// Moonlight: how much of each colour's own hue is left (the rest goes to grey), the moon's tint, how bright
// the darkest and the brightest come out, and the blue of the night that even black takes on.
const MOON = { colour: 0.5, tint: [0.66, 0.76, 1], dark: 0.34, bright: 0.74, sky: [9, 13, 30] };
// The ramps that keep more of their colour by night, so the two sides and port and starboard still tell apart.
const KEEP = { blue: 0.85, red: 0.85, green: 0.8, saffron: 1.1 };
// The water darker still, so the ships stand out on it by the moon.
const DIM = { sea: 0.82, deep: 0.82, teal: 0.82, shoal: 0.82 };

/** A colour as the moon shows it. */
function moonlit(hex, colour, dim = 1) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 0xff, n & 0xff];
  const lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  const k = (MOON.dark + (MOON.bright - MOON.dark) * (lum / 255)) * dim;
  const out = c.map((v, i) => Math.round(Math.min(255, (lum + (v - lum) * colour) * MOON.tint[i] * k + MOON.sky[i])));
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** The palette by moonlight. */
export const NIGHT = Object.freeze(Object.fromEntries(Object.entries(DAY).map(([name, ramp]) => [
  name,
  name === 'shade' ? ramp : Object.freeze(ramp.map((hex) => moonlit(hex, KEEP[name] ?? MOON.colour, DIM[name]))),
])));

/** The palette in use: the day's, or the night's. Its ramps are swapped whole, never changed. */
export const RAMPS = { ...DAY };

let light = 'day';
let epoch = 0;
const relights = [];

/** 'day' or 'night': which palette is in use. */
export function lightNow() {
  return light;
}

/** A number that changes whenever the palette does, for a cache to check its pictures against. */
export function paletteEpoch() {
  return epoch;
}

/** Call `fn` whenever the palette changes, to forget the pictures painted with the old one. */
export function onRelight(fn) {
  relights.push(fn);
}

/** Paint by day or by night (`which`, 'day' or 'night') from now on. */
export function relight(which) {
  if (which === light) return;
  light = which;
  epoch++;
  Object.assign(RAMPS, which === 'night' ? NIGHT : DAY);
  for (const fn of relights) fn();
}

const words = new Map(); // '#rrggbb' -> its word, worked out once (the painters ask for one a pixel)

/** '#rrggbb' to the little-endian word an ImageData's Uint32Array holds, fully opaque. */
export function word(hex) {
  let w = words.get(hex);
  if (w === undefined) {
    const n = parseInt(hex.slice(1), 16);
    w = ((0xff << 24) | ((n & 0xff) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
    words.set(hex, w);
  }
  return w;
}

/** A colour of a ramp by index, held to the ramp's ends. */
export function shade(ramp, i) {
  const r = RAMPS[ramp];
  return r[Math.max(0, Math.min(r.length - 1, i))];
}
