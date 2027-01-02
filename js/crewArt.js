// The crew, drawn as tiny pixel sprites: each man 5 pixels wide and 8 tall,
// standing upright on the screen whichever way his ship heads, seen from the
// front, the back or either side. Every look, view and attitude is painted
// once, when the game loads, into one atlas; a frame only stamps them.
//
// A man's look comes from his number, never his job: his hat (a cap, a straw
// hat or his own hair), his hair and his skin; his side's jersey with its white
// stripe; the captain's cocked hat, gold epaulettes and coat, and an admiral's
// broader ones, on a coat with no stripe and gold buttons. The surgeons'
// work shows too: a wooden leg, or two. His job only says how he stands
// (ShipArt picks the attitude): walking with a jerky two-step gait, heaving on
// a tackle or a pump brake, ramming home, kneeling at a leak or a fallen man,
// fighting with a cutlass, aiming or loading a musket, sitting in a boat or on
// a raft, rowing, dancing a jig; and the fallen lying along the deck.
//
// Key to the drawings: h hat, a hair (the back of his head), f skin, j jersey
// (the captain's coat), w its stripe, t trousers, k shoes, g gold, p a wooden
// leg, c a blade, i iron, m a musket's stock, r the rammer.

import { CREW } from './config.js';
import { RAMPS, DAY, word, lightNow, onRelight } from './palette.js';
import { freshContext, isBlank, paperOf, wanting } from './pixels.js';

const TAU = Math.PI * 2;

/** A cell of the atlas: every man fits 8 by 8. */
export const CELL = 8;

// Face on (looking down the screen at us), 5 pixels wide or the full 8.
const FRONT = {
  stand: ['.hhh.', '.fff.', 'jjjjj', 'fwwwf', '.jjj.', '.ttt.', '.t.t.', '.k.k.'],
  walk1: ['.hhh.', '.fff.', 'jjjjj', 'fwww.', '.jjjf', '.ttt.', '.t.t.', '.k...'],
  walk2: ['.hhh.', '.fff.', 'jjjjj', '.wwwf', 'fjjj.', '.ttt.', '.t.t.', '...k.'],
  work1: ['.hhh.', 'fffff', 'jjjjj', 'jwwwj', '.jjj.', '.ttt.', '.t.t.', '.k.k.'],
  work2: ['.hhh.', '.fff.', 'jjjjj', 'jwwwj', 'fjjjf', '.ttt.', '.t.t.', '.k.k.'],
  ram: ['.hhh.', '.fff.', 'jjjjj', 'jwwwj', 'fjjjf', '.ttt.', '.t.t.', '.k.k.'],
  kneel1: ['.....', '.....', '.hhh.', '.fff.', 'jjjjj', 'jwwwj', 'fjjjf', 'ttttt'],
  kneel2: ['....i', '...im', '.hhhf', '.fffj', 'jjjjj', 'jwwwj', 'fjjj.', 'ttttt'],
  reach: ['.....', '....f', '.hhhj', '.fffj', 'jjjjj', 'jwwwj', 'fjjj.', 'ttttt'],
  fight1: ['..hhh.c.', '..fff.c.', '.jjjjjf.', '.fwwwj..', '..jjj...', '..ttt...', '.t...t..', '.k...k..'],
  fight2: ['..hhh...', '..fff...', '.jjjjj..', '.fwwwjf.', '..jjj..c', '..ttt..c', '.t...t..', '.k...k..'],
  aim: ['..hhh...', '..fff...', '.jjijj..', '.jfmfj..', '..jjj...', '..ttt...', '..t.t...', '..k.k...'],
  load: ['..hhh.i.', '..fff.m.', '.jjjjfm.', '.fwwwjm.', '..jjj.m.', '..ttt...', '..t.t...', '..k.k...'],
  sit: ['.....', '.....', '.hhh.', '.fff.', 'jjjjj', 'fwwwf', 'ttttt', 'k...k'],
  row: ['.....', '.....', '.hhh.', '.fff.', 'jfjfj', 'jwwwj', 'ttttt', 'k...k'],
  // A jig: a knee up and an arm flung high, first one side then the other, and between them down on both feet, arms folded.
  jig1: ['.fhhh...', '.jfff...', '.jjjjj..', '..wwwj..', '..jjjf..', '..tttt..', '..t..k..', '..k.....'],
  jig2: ['..hhhf..', '..fffj..', '.jjjjj..', '.jwww...', '.fjjj...', '.tttt...', '.k..t...', '....k...'],
  jig3: ['..hhh...', '..fff...', '.jjjjj..', '.jfwfj..', '..jjj...', '..ttt...', '..ttt...', '..k.k...'],
  // Leaping a gap, arms flung up and legs wide.
  leap: ['.f...f..', '.jhhhj..', '.jfffj..', '..jjj...', '..www...', '.ttttt..', '.t...t..', 'k.....k.'],
  // Shimmying along a rope that runs up or down the screen, hanging beneath it (`HANG`): head foremost toward us,
  // face up, hands and heels to it by turns.
  shimmy1: ['...k....', '..tk....', '..tt....', '..www...', '.jjjjj..', '.fjjjf..', '..fff...', '..hhh...'],
  shimmy2: ['........', '...k....', '..ttt...', '..www...', '..jjj...', '.jfffj..', '.fhhhj..', '...f....'],
};
// Side on, facing to the right; the left is the same, flipped.
const SIDE = {
  stand: ['.hhh.', '.aff.', '.jjj.', '.wfw.', '.jjj.', '.tt..', '.tt..', '.kkk.'],
  walk1: ['.hhh.', '.aff.', '.jjj.', '.www.', 'fjjjf', '.tt..', 't..t.', 'k..kk'],
  walk2: ['.hhh.', '.aff.', '.jjj.', '.wfw.', '.jjj.', '.tt..', '.tt..', '.kkk.'],
  // Heaving: arms out before him, then hauling back, leaning on it.
  work1: ['..hhh...', '..aff...', '..jjj...', '..wwwff.', '..jjj...', '..tt....', '.t..t...', '.k..kk..'],
  work2: ['.hhh....', '.aff....', '..jjj...', '..wwf...', '..jjj...', '..tt....', '.t..t...', '.k..kk..'],
  // Ramming home: lunging at the gun, the rammer out before him.
  ram: ['..hhh...', '..aff...', '..jjj...', '..wwwfrr', '..jjj...', '..tt....', '.t..t...', '.k..kk..'],
  kneel1: ['........', '........', '..hhh...', '..aff...', '..jjjj..', '..wwwf..', '.tttt...', '.k..t...'],
  kneel2: ['.....i..', '.....m..', '..hhhf..', '..aff...', '..jjj...', '..www...', '.tttt...', '.k..t...'],
  reach: ['........', '.....f..', '..hhhj..', '..aff...', '..jjj...', '..www...', '.tttt...', '.k..t...'],
  fight1: ['..hhh.c.', '..aff.c.', '..jjjf..', '..www...', '..jjj...', '..tt....', '.t..t...', '.k..kk..'],
  fight2: ['..hhh...', '..aff...', '..jjj...', '..wwwfcc', '..jjj...', '..tt....', '.t..t...', '.k..kk..'],
  aim: ['..hhh...', '..aff...', '..jjfmmi', '..www...', '..jjj...', '..tt....', '.t..t...', '.k..kk..'],
  load: ['..hhh.i.', '..aff.m.', '..jjjfm.', '..www.m.', '..jjj...', '..tt....', '..tt....', '..kkk...'],
  sit: ['........', '........', '..hhh...', '..aff...', '..jjj...', '..wwf...', '..tttt..', '.....kk.'],
  row: ['........', '........', '.hhh....', '.aff....', '..jjj...', '..wwf...', '..tttt..', '.....kk.'],
  jig1: ['..hhh.f.', '..aff.j.', '..jjjj..', '..www...', '..jjj...', '..ttt...', '..t..k..', '..k.....'],
  jig2: ['..hhh...', '..aff...', '..jjj...', '..wwwjf.', '..jjj...', '..ttt...', '.k..t...', '....k...'],
  jig3: ['..hhh...', '..aff...', '..jjj...', '..wff...', '..jjj...', '..tt....', '..tt....', '..kk....'],
  leap: ['.....f..', '..hhhj..', '..aff...', '.fjjj...', '..www...', '.tttt...', 'kt...t..', '......k.'],
  // Hanging beneath a rope that runs across the screen, head foremost: heels hooked over it behind him, hands ahead,
  // now stretched out along it, now drawn up.
  shimmy1: ['k.....f.', '.t...j..', '.tt.jj..', '..ttwjff', '...jwjff', '......hh', '........', '........'],
  shimmy2: ['..k.f...', '..t.j...', '.tt.jj..', '.tttwjff', '...jwjff', '......hh', '........', '........'],
};
/** The attitudes of a man on a rope, and the row of his picture the rope runs along when it lies across the screen. */
const HANG = { shimmy1: 1, shimmy2: 1 };
/** Every attitude, in the atlas's order. */
export const FRAMES = Object.keys(FRONT);
const FRAME = Object.fromEntries(FRAMES.map((f, i) => [f, i]));
/** The ways a man is seen: facing us, his back to us, facing right, facing left. */
export const VIEWS = ['front', 'back', 'right', 'left'];
const VIEW = Object.fromEntries(VIEWS.map((v, i) => [v, i]));
// The fallen, lying along the deck (8 by 3), head to the right, or flipped.
const DEAD = ['....h...', 'kttjwjfh', 'k.tjwjff'];
const LOOKS = CREW.looks;
const CAPTAIN = LOOKS; // the last looks of each side: a captain's
const ADMIRAL = LOOKS + 1; // and her admiral's
const MATE = LOOKS + 2; // and the campaign's first mate, who's to be known wherever he is
const ALL_LOOKS = LOOKS + 3;
/**
 * The campaign's captains (captains.js), by key. Every one of them wears a captain's cocked hat and long coat with gold on the shoulders (the owner's), so they're all captains at a glance, but each in colours
 * nobody else wears, so they're known on their cards and on deck alike: `j` the coat and `w` the waistcoat under it, `h` the hat and `u` the cockade in it, `a` the hair, `f` the skin and `t` the breeches; and `back`, what's behind them on their card, in two shades of it (`backdrop`): a colour from across the wheel from the coat (the owner's),
 * well clear of the skin, the gold on the shoulders and the breeches, so they stand out from it. They're all on the player's side, so they're painted once each, after the three sides' looks.
 */
const COATS = {
  griet: { j: ['fire', 1], w: ['white', 4], h: ['blue', 0], u: ['fire', 2], a: ['gold', 2], f: ['skin', 4], t: ['blue', 1], back: '#54bcde' },
  pike: { j: ['iron', 2], w: ['white', 5], h: ['ink', 0], u: ['white', 5], a: ['hair', 1], f: ['skin', 3], t: ['white', 4], back: '#b35e3b' },
  eleni: { j: ['green', 0], w: ['gold', 3], h: ['jungle', 0], u: ['white', 5], a: ['ink', 0], f: ['skin', 2], t: ['white', 5], back: '#dea2e5' },
  kemal: { j: ['green', 1], w: ['white', 5], h: ['white', 4], u: ['red', 2], a: ['ink', 0], f: ['skin', 1], t: ['red', 2], back: '#a26cb4' },
  ivan: { j: ['white', 4], w: ['blue', 1], h: ['green', 0], u: ['gold', 2], a: ['wood', 4], f: ['skin', 4], t: ['green', 0], back: '#8a3020' },
  avery: { j: ['turf', 3], w: ['wood', 4], h: ['wood', 1], u: ['turf', 5], a: ['ink', 0], f: ['skin', 0], t: ['wood', 2], back: '#a090d6' },
  flint: { j: ['ink', 0], w: ['fire', 1], h: ['fire', 0], u: ['fire', 2], a: ['white', 5], f: ['skin', 3], t: ['iron', 3], back: '#76ab4c' },
  zorzi: { j: ['gold', 1], w: ['blood', 1], h: ['blood', 1], u: ['gold', 2], a: ['hair', 0], f: ['skin', 3], t: ['ink', 0], back: '#4777bc' },
  rahma: { j: ['sea', 3], w: ['gold', 2], h: ['blue', 1], u: ['gold', 2], a: ['ink', 0], f: ['skin', 1], t: ['canvas', 3], back: '#e88792' },
  matteo: { j: ['blood', 1], w: ['white', 5], h: ['ink', 0], u: ['red', 2], a: ['white', 3], f: ['skin', 2], t: ['ink', 0], back: '#2a9f8a' },
  carmela: { j: ['pink', 0], w: ['white', 5], h: ['blood', 0], u: ['pink', 0], a: ['hair', 0], f: ['skin', 2], t: ['white', 4], back: '#2c864c' },
  tarrant: { j: ['blue', 3], w: ['blue', 0], h: ['gold', 2], u: ['blue', 0], a: ['ink', 0], f: ['skin', 0], t: ['blue', 0], back: '#da7e67' },
  jordi: { j: ['wood', 2], w: ['canvas', 3], h: ['red', 2], u: ['gold', 3], a: ['ink', 0], f: ['skin', 2], t: ['wood', 0], back: '#55cebb' },
  hawke: { j: ['violet', 1], w: ['white', 5], h: ['violet', 0], u: ['white', 5], a: ['fire', 1], f: ['skin', 4], t: ['white', 4], back: '#718a29' },
};
/** The player's own, his coat being red. */
const OWN_BACK = '#279da4';
/** A colour made lighter (`by` over 0) or darker, so far toward white or black. */
const shifted = (hex, by) => `#${[1, 3, 5].map((k) => { const c = parseInt(hex.slice(k, k + 2), 16); return Math.round(by > 0 ? c + (255 - c) * by : c * (1 + by)).toString(16).padStart(2, '0'); }).join('')}`;
/** What's behind a captain on their card, as a picture for the page's CSS: their colour in two shades, the lighter in the upper right, parted by steps from the upper left to the lower right (the ships' run the other way: the owner's). 20 cells by 10, each as big as one of theirs (the last row like the one above it, as only a sliver of it is seen). */
export function backdrop({ key }) {
  const back = COATS[key]?.back ?? OWN_BACK, steps = Array.from({ length: 10 }, (_, j) => `H${2 * Math.min(j, 8) + 1}V${j + 1}`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10" shape-rendering="crispEdges"><path fill="${shifted(back, 0.12)}" d="M0 0H20V10H0Z"/><path fill="${shifted(back, -0.1)}" d="M0 0${steps}H0Z"/></svg>`;
  return `url(data:image/svg+xml,${encodeURIComponent(svg)})`;
}
const CARDED = Object.keys(COATS);
const WOUNDS = 3;      // none, a wooden leg, two
/** Whose shirts they wear: a side's, or those of a people with a quarrel of their own (`c.livery`). */
const TEAM_RAMP = { player: 'red', enemy: 'blue', neutral: 'white', sultan: 'fern', malta: 'saffron' };
const TEAMS = Object.keys(TEAM_RAMP);
const shirtOf = (c) => (TEAM_RAMP[c.livery] ? c.livery : c.team);

/** Pad a 5-wide row to the 8-wide cell, the man in its columns 1 to 5. */
function pad(r) {
  return r.length === CELL ? r : `.${r}..`;
}

/** The back of him: the front, his face his hair. */
function backOf(rows) {
  const out = rows.map(pad);
  const head = out.findIndex((r) => r.includes('h'));
  const j = head + 1;
  // Only the face between his ears: hands raised beside it stay.
  out[j] = [...out[j]].map((ch, i) => (ch === 'f' && i > 1 && i < 5 ? 'a' : ch)).join('');
  return out;
}

/**
 * The captain's own figure on a sailor's frame: his cocked hat a pixel wider
 * each way, gold epaulettes on his shoulders and, side on, his coat buttoned
 * across (no stripe).
 */
function captainRows(view, rows) {
  const out = rows.map((r) => [...r]);
  const head = out.findIndex((r) => r.includes('h'));
  const hat = out[head];
  const first = hat.indexOf('h');
  const last = hat.lastIndexOf('h');
  if (view === 'right') {
    if (first > 0 && hat[first - 1] === '.') hat[first - 1] = 'h';
  } else {
    if (first > 0 && hat[first - 1] === '.') hat[first - 1] = 'h';
    if (last < CELL - 1 && hat[last + 1] === '.') hat[last + 1] = 'h';
  }
  const sh = out.findIndex((r, j) => j > head + 1 && r.includes('j'));
  if (sh >= 0) {
    const row = out[sh];
    const a = row.indexOf('j');
    const b = row.lastIndexOf('j');
    if (view === 'right') row[a] = 'g';
    else if (b - a >= 3) { row[a] = 'g'; row[b] = 'g'; }
  }
  if (view === 'right') for (let j = 0; j < 5; j++) out[j] = out[j].map((ch) => (ch === 'w' ? 'j' : ch));
  return out.map((r) => r.join(''));
}

/**
 * An admiral's figure on his captain's: his epaulettes twice as broad, out
 * beyond his shoulders, and gold buttons down the front of a coat all of one
 * colour, his side's, with none of the white of a sailor's jersey. His hat is plain black.
 */
function admiralRows(view, rows) {
  const out = captainRows(view, rows).map((r) => [...r.replace(/w/g, 'j')]);
  const head = out.findIndex((r) => r.includes('h'));
  const sh = out.findIndex((r, j) => j > head + 1 && r.includes('g'));
  if (sh < 0) return out.map((r) => r.join(''));
  const row = out[sh];
  const l = row.indexOf('g');
  if (view === 'right') {
    row[l + 1] = 'g'; // over the near shoulder
    if (out[sh + 1][l + 2] === 'j') out[sh + 1][l + 2] = 'g'; // his lapel
  } else {
    const r = row.lastIndexOf('g');
    if (l > 0 && row[l - 1] === '.') row[l - 1] = 'g';
    if (r > l && r < CELL - 1 && row[r + 1] === '.') row[r + 1] = 'g';
    if (view === 'front') for (const j of [sh + 1, sh + 2]) if (out[j]?.[3] === 'j') out[j][3] = 'g';
  }
  return out.map((r) => r.join(''));
}

/** One of the campaign's captains: a captain's figure, with a cockade in the hat, and a long coat, open down the front, its skirts hanging either side of the breeches. */
function cardedRows(view, rows) {
  const out = captainRows(view, rows).map((r) => [...r]), head = out.findIndex((r) => r.includes('h')), hips = out.findIndex((r, j) => j > head + 2 && r.includes('t'));
  const hat = out[head], first = hat.indexOf('h'), last = hat.lastIndexOf('h');
  if (view === 'front') {
    hat[(first + last) >> 1] = 'u';
    // The coat hangs open down the front of the waistcoat.
    const chest = out.findIndex((r) => r.includes('w')), mid = (first + last) >> 1;
    if (chest > 0) {
      out[chest] = out[chest].map((ch, i) => (ch === 'w' && i !== mid ? 'j' : ch));
      for (const j of [chest - 1, chest + 1]) if (out[j]?.[mid] === 'j') out[j][mid] = 'w';
    }
  }
  if (view === 'right') hat[last - 1] = 'u';
  if (hips > 0) for (const [i, on] of [[out[hips].indexOf('t'), -1], [out[hips].lastIndexOf('t'), 1]]) if (out[hips][i + on] === '.' && (view !== 'right' || on < 0)) out[hips][i + on] = 'j'; // (side on, only the tails behind)
  return Object.assign(out.map((r) => r.join('')), { hanging: rows.hanging });
}

/** Which columns of the cell his wooden leg stands in, for a view: his right leg (the leading one side on). */
const PEG = { front: (i) => i <= 2, back: (i) => i >= 4, right: (i) => i >= 3 };

/** A wooden leg for each wound: below the knee his trouser and shoe are a peg, the foot gone. */
function pegRows(view, rows, wounds) {
  if (!wounds) return rows;
  const out = rows.map((r) => [...r]);
  if (rows.hanging) return rows.map((r) => r.replace(/k/g, 'p')); // his heels are over the rope, wherever in the picture they are
  const leg = wounds >= 2 ? () => true : PEG[view];
  for (let j = 6; j < CELL; j++) {
    for (let i = 0; i < CELL; i++) {
      if (!leg(i)) continue;
      const ch = out[j][i];
      if (ch === 't' && j < CELL - 1) out[j][i] = 'p';
      else if (ch === 'k' || (ch === 't' && j === CELL - 1)) out[j][i] = out[j - 1][i] === 't' || out[j - 1][i] === 'p' ? 'p' : '.';
    }
  }
  return out.map((r) => r.join(''));
}

/** One man's colours, [ramp, tone] for each mark: from his number and side, never his job. */
function lookColours(team, look) {
  const T = TEAM_RAMP[team], coat = COATS[CARDED[look - ALL_LOOKS]];
  const base = { w: ['white', 4], k: ['ink', 0], g: ['gold', 2], p: ['wood', 3], c: ['white', 5], i: ['iron', 2], m: ['wood', 2], r: ['wood', 4] };
  if (coat) { const { back, ...worn } = coat; return { ...base, ...worn }; }
  if (look === MATE) return { ...base, h: ['iron', 1], a: ['hair', 1], f: ['skin', 3], j: [T, 2], w: ['blue', 1], t: ['blue', 0] };
  if (look >= CAPTAIN) return { ...base, h: ['ink', 0], a: ['white', 3], f: ['skin', 3], j: [T, team === 'player' ? 1 : 0], t: ['white', 4] };
  const skins = [3, 2, 1, 4];
  const hairs = [['ink', 0], ['hair', 0], ['wood', 3], ['hair', 1], ['white', 2], ['wood', 1]];
  const caps = [['blue', 1], ['red', 1], ['gold', 2], ['green', 0], ['white', 4], ['fire', 1]];
  const hair = hairs[(look * 5) % hairs.length];
  const hat = look % 3 === 0 ? caps[(look * 5) % caps.length] : look % 3 === 1 ? ['canvas', 2] : hair;
  return { ...base, h: hat, a: hair, f: ['skin', skins[look % skins.length]], j: [T, 2], t: ['canvas', 2] };
}

const ATLAS = { cv: null, ms: 0 };

/**
 * The crew atlas: for each side, look and wounds a row of cells, every view
 * of every attitude, then the fallen lying either way. `ramps`, the palette
 * to paint with. Left blank for want of canvas memory, it's painted again when
 * there's some.
 */
export function bakeCrew(ramps = RAMPS) {
  if (ATLAS.cv && !wanting(ATLAS.cv)) return ATLAS;
  const t0 = performance.now();
  ATLAS.cv = paintCrew(ramps);
  ATLAS.ms = performance.now() - t0;
  return ATLAS;
}

// A change of light: the crew are painted afresh at their next muster.
onRelight(() => {
  if (ATLAS.cv) ATLAS.cv.width = ATLAS.cv.height = 0;
  ATLAS.cv = null;
});

/** The crew atlas painted with `ramps`, as a canvas of its own. */
function paintCrew(ramps) {
  const cols = VIEWS.length * FRAMES.length + 2;
  const rows = (TEAMS.length * ALL_LOOKS + CARDED.length) * WOUNDS;
  const w = cols * CELL;
  const h = rows * CELL;
  const words = new Uint32Array(w * h);
  const put = (x, y, ch, C) => {
    if (ch === '.') return;
    const [r, t] = C[ch];
    const ramp = ramps[r];
    words[y * w + x] = word(ramp[Math.max(0, Math.min(ramp.length - 1, t))]);
  };
  TEAMS.forEach((team, ti) => {
    for (let look = 0; look < ALL_LOOKS + (ti ? 0 : CARDED.length); look++) {
      const C = lookColours(team, look);
      for (let wounds = 0; wounds < WOUNDS; wounds++) {
        const y0 = rowOf(team, look, wounds) * CELL;
        VIEWS.forEach((view, vi) => {
          const base = view === 'left' ? 'right' : view;
          FRAMES.forEach((f, fi) => {
            let r = base === 'right' ? SIDE[f].map(pad)
              : base === 'front' ? FRONT[f].map(pad)
              : f in HANG ? [...FRONT[f]].reverse() // on a rope running up the screen he's the other way up, his face to the sky still
              : backOf(FRONT[f]);
            if (f in HANG) r = Object.assign(r, { hanging: true });
            if (look === CAPTAIN) r = captainRows(base, r);
            else if (look >= ALL_LOOKS) r = cardedRows(base, r);
            else if (look === ADMIRAL) r = admiralRows(base, r);
            r = pegRows(base, r, wounds);
            const x0 = (vi * FRAMES.length + fi) * CELL;
            for (let j = 0; j < CELL; j++) {
              for (let i = 0; i < CELL; i++) put(x0 + i, y0 + j, r[j][view === 'left' ? CELL - 1 - i : i], C);
            }
          });
        });
        // The fallen, lying head to the right and to the left, a wooden leg showing.
        const dead = DEAD.map((r, j) => (j >= 1 && j <= wounds ? `p${r.slice(1)}` : r));
        for (let flip = 0; flip < 2; flip++) {
          const x0 = (VIEWS.length * FRAMES.length + flip) * CELL;
          for (let j = 0; j < 3; j++) {
            for (let i = 0; i < CELL; i++) put(x0 + i, y0 + 5 + j, dead[j][flip ? CELL - 1 - i : i], C);
          }
        }
      }
    }
  });
  const { cv, g } = paperOf(w, h);
  g.putImageData(new ImageData(new Uint8ClampedArray(words.buffer), w, h), 0, 0);
  return cv;
}

/** His row of the atlas. */
function rowOf(team, look, wounds) {
  if (look >= ALL_LOOKS) return (TEAMS.length * ALL_LOOKS + look - ALL_LOOKS) * WOUNDS + Math.min(WOUNDS - 1, wounds);
  const ti = Math.max(0, TEAMS.indexOf(team));
  return (ti * ALL_LOOKS + look) * WOUNDS + Math.min(WOUNDS - 1, wounds);
}

/** His look's number: one of the campaign's captains' (`c.key`), an admiral's, the first mate's (`c.mate`), the captain's own, or a sailor's from his number. */
export function lookOf(c) {
  return COATS[c.key] ? ALL_LOOKS + CARDED.indexOf(c.key) : c.admiral ? ADMIRAL : c.mate ? MATE : c.captain ? CAPTAIN : sailorLook(c);
}
/** ...and a sailor's own: the campaign's keep theirs from battle to battle (`c.look`). */
export const sailorLook = (c) => c.look ?? (c.id * 7 + 3) % LOOKS;

/** The view nearest to an angle on the screen (0 facing right, π/2 facing down at us), holding `last` until he's turned well past it. */
export function viewFor(angle, last) {
  const a = ((angle % TAU) + TAU) % TAU;
  const of = (v) => (v === 'right' ? 0 : v === 'front' ? 1 : v === 'left' ? 2 : 3);
  if (last) {
    const d = Math.atan2(Math.sin(a - (of(last) * Math.PI) / 2), Math.cos(a - (of(last) * Math.PI) / 2));
    if (Math.abs(d) < Math.PI / 4 + 0.15) return last;
  }
  const q = Math.round(a / (Math.PI / 2)) % 4;
  return ['right', 'front', 'left', 'back'][q];
}

/**
 * Stamp a man with his feet at (x, y) on a canvas set to its own pixels, `d`
 * of them to a pixel of art: `c` the man (his side, number and wounds),
 * `view` how he's seen, `frame` his attitude.
 */
export function drawMan(ctx, c, x, y, d, view, frame) {
  const cv = bakeCrew().cv;
  const row = rowOf(shirtOf(c), lookOf(c), c.wounds ?? 0) * CELL;
  const col = (VIEW[view] * FRAMES.length + FRAME[frame]) * CELL;
  const ax = view === 'left' ? 4.5 : 3.5;
  ctx.drawImage(cv, col, row, CELL, CELL, Math.round(x - ax * d), Math.round(y - CELL * d), CELL * d, CELL * d);
}

/**
 * Stamp a man hanging beneath a rope, the place on it he's at (x, y): `view`
 * is the way he's going, head foremost (the rope itself is drawn over him).
 */
export function drawHanging(ctx, c, x, y, d, view, frame) {
  const upright = view === 'front' || view === 'back';
  drawMan(ctx, c, x, y + (upright ? CELL / 2 : CELL - HANG[frame] - 0.5) * d, d, view, frame);
}

/** Stamp a man lying along the deck, his middle at (x, y), head to the right or (`flip`) the left. */
export function drawFallen(ctx, c, x, y, d, flip) {
  const cv = bakeCrew().cv;
  const row = rowOf(shirtOf(c), lookOf(c), c.wounds ?? 0) * CELL;
  const col = (VIEWS.length * FRAMES.length + (flip ? 1 : 0)) * CELL;
  ctx.drawImage(cv, col, row + 5, CELL, 3, Math.round(x - 4 * d), Math.round(y - 2 * d), CELL * d, 3 * d);
}

/** A man too far off for a face: a dot of his jersey (gold for the captain, blood for the fallen), `n` pixels square. */
export function dotColour(c) {
  if (!c.alive) return RAMPS.blood[1];
  if (c.captain) return RAMPS.gold[2];
  return RAMPS[TEAM_RAMP[shirtOf(c)] ?? 'red'][2];
}

/** Portraits already made, by side, look and wounds. */
const PORTRAITS = new Map();
let portraitPaper = null;

/**
 * A man's picture for the page (the crew lists, the surgeons' work): his
 * cell of the atlas, face on and standing (the fallen too, as the surgeons
 * hope to see him again), as an image URL of 8 by 8 pixels to be drawn pixelated. Made once for each
 * look in one scratch canvas, never a canvas each. The page is read by
 * daylight whatever the hour on the map, so the portraits are always the
 * day's: by night, every one is made at once from a day's atlas painted for
 * the purpose and let go straight after.
 */
export function portrait(c) {
  const look = lookOf(c);
  const wounds = c.wounds ?? 0;
  const key = `${shirtOf(c)}|${look}|${wounds}`;
  const url = PORTRAITS.get(key);
  if (url) return url;
  if (lightNow() === 'day') sitFor(bakeCrew().cv, [[shirtOf(c), look, wounds]]);
  else {
    const cv = paintCrew(DAY);
    const all = [];
    for (const team of TEAMS) for (let l = 0; l < ALL_LOOKS + (team === TEAMS[0] ? CARDED.length : 0); l++) for (let w = 0; w < WOUNDS; w++) all.push([team, l, w]);
    sitFor(cv, all);
    cv.width = cv.height = 0;
  }
  return PORTRAITS.get(key) ?? '';
}

/** Make the portraits of each [side, look, wounds] in `who` from the atlas `cv`. */
function sitFor(cv, who) {
  portraitPaper ??= freshContext(CELL, CELL);
  const ctx = portraitPaper;
  if (!ctx || isBlank(cv)) return; // (no canvas memory: left to be made when they're next wanted)
  for (const [team, look, wounds] of who) {
    const key = `${team}|${look}|${wounds}`;
    if (PORTRAITS.has(key)) continue;
    ctx.clearRect(0, 0, CELL, CELL);
    ctx.drawImage(cv, (VIEW.front * FRAMES.length + FRAME.stand) * CELL, rowOf(team, look, wounds) * CELL, CELL, CELL, 0, 0, CELL, CELL);
    PORTRAITS.set(key, ctx.canvas.toDataURL());
  }
}
