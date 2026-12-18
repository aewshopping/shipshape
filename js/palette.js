// Shipshape's own palette: bright and cheerful colours in ramps from dark to
// light. Every pixel of the pixel art on the map is one of these, with no
// half-transparent edges. A shape is outlined in a darker colour from its own
// ramp, the crew too.

export const RAMPS = Object.freeze({
  ink:   ['#1e1530', '#3a2a52'],                                              // eyes, shoes, the darkest shadow
  sea:   ['#0e3a85', '#1560bf', '#1d84d6', '#2ba9ec', '#62cdf6', '#aeeeff'],  // deep water to the brightest crest
  white: ['#5a6178', '#7f88a0', '#a7b0c4', '#cbd2e0', '#e9edf5', '#ffffff'],  // smoke, foam, stripes
  wood:  ['#4a2213', '#71351a', '#9c5226', '#c77b38', '#e6a553', '#f8c96e', '#ffe6a3'], // hull, deck, spars
  canvas:['#a58c68', '#d2ba8f', '#efdfbd', '#fffaee'],                        // the Kestrel's sails, trousers
  dusk:  ['#2b283b', '#424058', '#5f5c78', '#827f9c'],                        // the Black Gannet's tarred sails
  blue:  ['#13287a', '#1d45bd', '#2f6dff', '#62a0ff', '#a6ccff'],             // the Kestrel, and the player
  red:   ['#651325', '#a91f2c', '#ea3a2e', '#ff7050', '#ffab8f'],             // the Black Gannet, and port
  green: ['#15724a', '#31cf7c', '#a2f5c3'],                                   // starboard
  gold:  ['#8c5a12', '#d99a1c', '#ffd23a', '#fff38a'],                        // braid, warnings, the muzzle flash
  fire:  ['#b9411b', '#ff7c22', '#ffb43c'],                                   // flame and sparks
  skin:  ['#5b3322', '#8f5b37', '#c98a5c', '#eeb58b', '#ffd9b5'],
  hair:  ['#2a1a12', '#a84c1d'],
  iron:  ['#1b1a27', '#363c58', '#58628a', '#8893bd', '#c3cbe8'],             // guns, shot, buckles
  blood: ['#4f0b17', '#8e1323'],
  pink:  ['#e0656f'],                                                         // cheeks and mouths
  deep:  ['#2193df', '#269ee6'],                                              // patches of deeper water
  teal:  ['#2199cf', '#26a1dc'],                                              // and of darker, greener water
});

/** Every colour in the palette, in ramp order. */
export const PALETTE = Object.freeze(Object.values(RAMPS).flat());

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

/** The palette as ImageData words, to check a sprite against. */
export const PALETTE_WORDS = new Set(PALETTE.map(word));

/** A colour of a ramp by index, held to the ramp's ends. */
export function shade(ramp, i) {
  const r = RAMPS[ramp];
  return r[Math.max(0, Math.min(r.length - 1, i))];
}
