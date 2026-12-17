// The crew, drawn as pixel art. Up close each man is a little puppet: his head
// (his hat or his own hair, as his number says) and his body are drawn by
// hand, a pixel at a time, in four views (facing us, his back to us, and
// side-on either way); his arms, legs and whatever he holds are drawn from
// his pose in pixels of the same size, so every job aboard has its own
// movements. Light and shade are worked out after he's put together, always
// lit from the left like everything else, and the whole figure is outlined in
// a darker shade of whatever each edge of him is. He's slim: a small round head, a long striped jersey and short legs
// that hang straight from its edges. Further off he's one of three smaller
// hand-drawn pictures, then a dot.
//
// Key to the drawings:
//   .  nothing          a  hair             h  hat              H  hat band / turned-up brim
//   b  bobble           g  gold braid       S  skin             s  skin in shadow
//   E  eye              M  mouth            p  cheek            J  jersey
//   W  stripe           K  sleeve           k  sleeve, shadowed N  neckerchief
//   Q  white panel      L  belt             U  buckle           T  trousers
//   B  shoe             o  ink line         X  blood            x  blood, darkest
//   (on a pigtail, a is the hair and N its ribbon)
//   _  (on a hat) leave what's beneath

import { RAMPS, word } from './palette.js';
import { canvasOf, pictureOf, onShortage, retire } from './pixels.js';

const TAU = Math.PI * 2;

/** Pixels of art to a unit of a man's own frame, for the large figures (a hand stands about 1.4 units). */
export const FIG_K = 15;

// ---------- heads: 8 rows, 8 wide ----------
// A small round face on a slim man (a pixel for each eye), so most of his
// height is jersey and the stripes read from afar.
const HEAD = {
  front: ['........', '..aaaa..', '.aaaaaa.', '.aSSSSa.', '.SESSES.', '.SSSSSS.', '..SMMS..', '...SS...'],
  back: ['........', '..aaaa..', '.aaaaaa.', '.aaaaaa.', '.aaaaaa.', '.SaaaaS.', '..aaaa..', '...SS...'],
  // Side on, no longer than he is tall: six pixels with the nose, the back of his skull rounded off.
  side: ['........', '...aaa..', '..aaaaa.', '..aaSSS.', '..aSSES.', '..aSSSSS', '...SSMS.', '....SS..'],
};

// Hats, laid over the head: `_` leaves the head as it is.
const HATS = {
  hair: { front: [], back: [], side: [] },
  queue: { front: [], back: [], side: [] }, // his own hair, and a pigtail (QUEUE) down his back
  bobble: {
    front: ['...bb...', '..hhhh..', '.hhhhhh.', '.HHHHHH.'],
    back: ['...bb...', '..hhhh..', '.hhhhhh.', '.HHHHHH.'],
    side: ['...b....', '...hhh__', '..hhhhh_', '..HHHHH_'],
  },
  bandana: {
    front: ['________', '..hhhh..', '.hhhhhh.', '.h____h.'],
    back: ['________', '..hhhh..', '.hhhhhh.', '.hhhhhh.', '.hhhhhh.', '___hh___', '___h_h__'],
    side: ['________', '...hhh__', '..hhhhh_', '.hhh____', '.h______'],
  },
  straw: {
    front: ['..hhhh..', '..HHHH..', 'hhhhhhhh', '_ssssss_'],
    back: ['..hhhh..', '..HHHH..', 'hhhhhhhh'],
    side: ['...hhh..', '...HHH..', '.hhhhhhh', '_____ss_'],
  },
  captain: {
    front: ['...gg...', '..hhhh..', '.hhhhhh.', 'hggggggh'],
    back: ['........', '..hhhh..', '.hhhhhh.', 'hggggggh'],
    side: ['....g...', '...hhh..', '..hhhhh.', '.gggggg.'],
  },
};
const STYLES = ['hair', 'bobble', 'bandana', 'straw', 'bobble', 'queue', 'bandana', 'straw', 'hair'];

// A sailor's tarred pigtail, tied at the nape with a ribbon (his neckerchief's
// colour) and hanging down his back: rows from the head's sixth row, 8 wide like
// the head. Side on it hangs behind him; face on it's hidden.
const QUEUE = {
  back: ['...aa...', '...NN...', '...aa...', '....a...', '....a...', '...aa...'],
  side: ['.aa.....', '.NN.....', '.a......', '.a......', '.a......', 'aa......'],
};

// ---------- the smaller sets, for a man seen from further off: one drawing each ----------
// Slim like the puppet: a small head, a long striped jersey, short legs under
// the edges of it.
const MID = {
  front: ['..hhh..', '.hhhhh.', '.SESES.', '.SSMSS.', 'KJJNJJK', 'WWWWWWW', 'KJJJJJK', 'SWWWWWS', '.LLULL.', '.TT.TT.', '.TT.TT.', '.BB.BB.'],
  back: ['..hhh..', '.hhhhh.', '.aaaaa.', '.aaaaa.', 'KJJJJJK', 'WWWWWWW', 'KJJJJJK', 'SWWWWWS', '.LLLLL.', '.TT.TT.', '.TT.TT.', '.BB.BB.'],
  side: ['..hhh..', '.hhhhh.', '.aaSES.', '.aSSSSS', '.JJKN..', '.WWWW..', '.JJKJ..', '.WWSW..', '.LLLL..', '..TT...', '..TT...', '..BBB..'],
};
const TINY = {
  front: ['hh', 'SS', 'KK', 'TT'],
  back: ['hh', 'aa', 'KK', 'TT'],
  side: ['hh', 'SS', 'KK', 'TT'],
};
const SMALL = {
  front: ['.hhh.', '.SSS.', 'KJNJK', 'WWWWW', 'SJJJS', '.T.T.', '.B.B.'],
  back: ['.hhh.', '.aaa.', 'KJJJK', 'WWWWW', 'SJJJS', '.T.T.', '.B.B.'],
  side: ['.hhh.', '.aSS.', '.JKN.', '.WWW.', '.JSJ.', '..T..', '..BB.'],
};
// Where the pigtail shows in the smaller sets: [row, column] of each pixel of it.
const QUEUE_SMALL = {
  mid: { back: [[4, 3], [5, 3], [6, 3]], side: [[4, 0], [5, 0], [6, 0]] },
  small: { back: [[2, 2], [3, 2]], side: [[2, 0]] },
};

// His wounds in the smaller sets, as [row, column, mark] changes to the drawing
// ('.' clears a pixel): `peg`, a wooden leg; `arm`, the right arm gone and its
// empty white sleeve hanging to the elbow, folded up and pinned across his chest. Side views face right.
const WOUNDS_SMALL = {
  mid: {
    peg: {
      front: [[10, 1, '.'], [10, 2, 'w'], [11, 1, '.'], [11, 2, 'w']],
      back: [[10, 4, 'w'], [10, 5, '.'], [11, 4, 'w'], [11, 5, '.']],
      side: [[10, 2, 'w'], [11, 2, 'w'], [11, 3, 'B'], [11, 4, 'B']],
    },
    arm: {
      front: [[4, 0, 'b'], [5, 0, 'b'], [6, 0, 'b'], [7, 0, '.'], [6, 1, 'b'], [5, 1, 'b'], [5, 2, 'b'], [4, 2, 'b'], [4, 3, 'g']],
      back: [[4, 6, 'b'], [5, 6, 'b'], [6, 6, '.'], [7, 6, '.']],
      side: [[4, 3, 'b'], [5, 3, 'b'], [6, 3, 'J'], [7, 3, 'W']],
    },
  },
  small: {
    peg: {
      front: [[6, 1, 'w']],
      back: [[6, 3, 'w']],
      side: [[5, 1, 'w'], [6, 1, 'w']],
    },
    arm: {
      front: [[2, 0, 'b'], [3, 0, 'b'], [4, 0, '.'], [3, 1, 'b'], [2, 2, 'b']],
      back: [[2, 4, 'b'], [3, 4, '.'], [4, 4, '.']],
      side: [[2, 2, 'b'], [3, 2, 'b'], [4, 2, 'J']],
    },
  },
};

// ---------- his colours, from his number ----------
const R = RAMPS;
const tri = (ramp, i) => [ramp[Math.max(0, i - 1)], ramp[i], ramp[Math.min(ramp.length - 1, i + 1)]];
const SKINS = [tri(R.skin, 3), tri(R.skin, 2), tri(R.skin, 1), tri(R.skin, 3)];
const HAIRS = [[R.ink[0], R.hair[0], R.wood[1]], [R.wood[0], R.hair[1], R.wood[3]], [R.wood[3], R.wood[5], R.wood[6]], [R.wood[0], R.wood[1], R.wood[2]], [R.white[1], R.white[3], R.white[4]]];
const HAT_COLS = [tri(R.blue, 2), tri(R.red, 2), tri(R.gold, 2), tri(R.green, 1), tri(R.white, 4), tri(R.fire, 1)];
const SCARVES = [tri(R.red, 2), tri(R.gold, 2), tri(R.green, 1), tri(R.white, 4)];
const TEAM_COLS = {
  player: { jersey: tri(R.blue, 2), coat: tri(R.blue, 1) },
  enemy: { jersey: tri(R.red, 2), coat: tri(R.red, 1) },
};

const lookCache = new Map();

/**
 * His look: his hat or hair, his skin and the colours he wears, and his
 * wounds (`wounds`: 1 a wooden leg, 2 an arm gone as well). Never his job:
 * only his number, his ship and what the surgeons have made of him.
 */
export function lookOf(c) {
  const { id, team } = c;
  const captain = !!c.captain;
  const wounds = c.wounds ?? 0;
  const key = `${team}|${id}|${captain}|${wounds}`;
  const known = lookCache.get(key);
  if (known) return known;
  const look = { ...makeLook(id, team, captain), wounds, tag: `${team}|${id}|${captain ? 1 : 0}|${wounds}` };
  lookCache.set(key, look);
  return look;
}

/** His look, made up the first time it's asked for. */
function makeLook(id, team, captain) {
  const T = TEAM_COLS[team] ?? TEAM_COLS.player;
  const style = captain ? 'captain' : STYLES[id % STYLES.length];
  const hair = HAIRS[(id * 7) % HAIRS.length];
  const skin = SKINS[id % SKINS.length];
  let hat = HAT_COLS[(id * 5) % HAT_COLS.length];
  if (style === 'straw') hat = tri(R.canvas, 2);
  if (style === 'hair' || style === 'queue') hat = hair;
  if (captain) hat = [R.ink[0], R.ink[1], R.iron[1]];
  const band = style === 'straw' ? tri(R.blue, 1) : [hat[0], hat[0], hat[1]];
  return {
    id, team, captain, style,
    a: hair, h: hat, H: band, b: tri(R.white, 4), g: tri(R.gold, 2),
    S: skin, s: [skin[0], skin[0], skin[1]],
    E: [R.ink[0], R.ink[0], R.ink[0]], M: [R.pink[0], R.pink[0], R.pink[0]],
    p: skin === SKINS[2] ? skin : [R.pink[0], R.pink[0], R.pink[0]],
    J: captain ? T.coat : T.jersey, W: captain ? T.coat : tri(R.white, 4),
    K: captain ? T.coat : T.jersey, k: captain ? [T.coat[0], T.coat[0], T.coat[0]] : [T.jersey[0], T.jersey[0], T.jersey[1]],
    N: captain ? tri(R.white, 4) : SCARVES[(id * 3) % SCARVES.length], Q: tri(R.white, 4),
    L: tri(R.wood, 1), U: tri(R.gold, 2), T: captain ? tri(R.white, 4) : tri(R.canvas, 2),
    B: [R.ink[0], R.iron[1], R.iron[2]], w: tri(R.wood, 3), o: [R.ink[0], R.ink[0], R.ink[0]],
    X: [R.blood[1], R.blood[1], R.blood[1]], x: [R.blood[0], R.blood[0], R.blood[0]],
    W2: tri(R.white, 4), // a captain's white gloves
  };
}

// Which marks belong together when working out light and shade along a row:
// a run of one part is lit at its left end and shadowed at its right.
const PART = { X: 5, x: 5, a: 1, h: 2, H: 2, b: 3, g: 2, S: 4, s: 4, E: 4, M: 4, p: 4, J: 5, W: 5, N: 5, Q: 5, K: 6, k: 6, L: 7, U: 7, T: 8, B: 9, w: 10 };
const FIXED_TONE = new Set(['X', 'x', 'E', 'M', 'p', 'U', 'o', 'g', 's', 'k', 'b']);

// His body from collar to belt, 5 pixels across and 8 deep: a long striped
// jersey with a bit of a belly side on. The arms are drawn from his pose.
const TORSO = {
  front: ['JJNJJ', 'JJNJJ', 'WWWWW', 'JJJJJ', 'WWWWW', 'JJJJJ', 'WWWWW', 'LLULL'],
  back: ['JJJJJ', 'JJJJJ', 'WWWWW', 'JJJJJ', 'WWWWW', 'JJJJJ', 'WWWWW', 'LLLLL'],
  side: ['.JJN.', 'JJJN.', 'WWWW.', 'JJJJJ', 'WWWWW', 'JJJJJ', 'WWWW.', 'LLLL.'],
};
// The bloodstain on a fallen man's shirt, over the torso.
const STAIN = ['.....', '..X..', '.XXX.', 'XXxX.', '.XxXX', '.XXX.', '..X..', '.....'];

// ---------- painting a grid of marks ----------

/** A fixed colour from a ramp, for something a man holds: the same tone however the light falls. */
export function ink(ramp, i) {
  const c = RAMPS[ramp][i];
  return [c, c, c];
}

/** Lay a hat over a head: '_' keeps what's beneath. */
function overlay(base, top) {
  const out = base.map((r) => r.split(''));
  top.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] !== '_') out[j][i] = row[i];
  });
  return out;
}

/** His head in a view, with his hat; eyes turned (`look` -1, 0, 1), shut (`blink`), or a dead man's. */
function headGrid(look, view, { blink = false, eyes = 0, dead = false } = {}) {
  const v = view === 'front' || view === 'back' ? view : 'side';
  let g = overlay(HEAD[v], HATS[look.style][v]);
  if (view === 'left') g = g.map((r) => r.reverse());
  if (eyes && v === 'front') {
    for (const row of g) {
      const idx = row.map((ch, i) => (ch === 'E' ? i : -1)).filter((i) => i >= 0);
      for (const i of idx) row[i] = 'S';
      for (const i of idx) row[i + eyes] = 'E';
    }
  }
  if (blink && !dead) {
    // Eyes shut: each eye a pixel of lid, a shade darker than his skin.
    for (const row of g) for (let i = 0; i < row.length; i++) if (row[i] === 'E') row[i] = 's';
  }
  if (dead && v === 'front') {
    // Struck down: eyes screwed shut (each a line two pixels long) and his mouth fallen open.
    for (const row of g) {
      const idx = row.map((ch, i) => (ch === 'E' ? i : -1)).filter((i) => i >= 0);
      for (const i of idx) row[i < row.length / 2 ? i - 1 : i + 1] = 'E';
      for (let i = 0; i < row.length; i++) if (row[i] === 'M') row[i] = 'o';
    }
  }
  return g;
}

/** His torso in a view: his stripes, gold epaulettes on a captain, blood on a dead man. */
function torsoGrid(look, view, dead) {
  const v = view === 'front' || view === 'back' ? view : 'side';
  let g = TORSO[v].map((r) => r.split(''));
  if (view === 'left') g = g.map((r) => r.reverse());
  if (look.captain) {
    for (const row of g) for (let i = 0; i < row.length; i++) if (row[i] === 'Q') row[i] = 'J';
    g[0][0] = 'g';
    g[0][g[0].length - 1] = 'g';
  }
  if (dead) {
    STAIN.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] !== '.' && 'JWNQ'.includes(g[j][i])) g[j][i] = row[i];
    });
  }
  return g;
}

/**
 * Light, shade and outline: along each row a run of one part is lit at its
 * left end and shadowed at its right (marks of a fixed tone keep theirs), then
 * the outline round the whole figure, each pixel of it a shade darker than what it borders. `cols` holds each pixel's
 * colour triple, `parts` its part (0 for nothing), `fixed` whether its tone is set.
 */
function finish(cols, parts, fixed, w, h, outline = true) {
  const pix = new Uint32Array(w * h);
  // The words of the colours last met: a run of pixels mostly shares one triple.
  let last = null;
  let lastWords = null;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      const part = parts[k];
      if (!part) continue;
      let tone = 1;
      if (!fixed[k]) {
        const row = j * w;
        let a = i;
        while (a > 0 && parts[row + a - 1] === part) a--;
        let b = i;
        while (b < w - 1 && parts[row + b + 1] === part) b++;
        const run = b - a + 1;
        if (run >= 2 && i === b) tone = 0;
        else if (run >= 3 && i === a) tone = 2;
      }
      const col = cols[k];
      if (col !== last) {
        last = col;
        lastWords = [];
      }
      pix[k] = lastWords[tone] ??= word(col[tone]);
    }
  }
  if (!outline) return pix;
  // Each pixel round him takes the edge colour of what it borders (`rim`),
  // the lightest where it borders several, so a darker thing beside a lighter
  // (a wooden leg by his good one) keeps a pixel of the lighter's edge between.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (parts[k]) continue;
      // Left, right, above, below: the first of the lightest wins.
      let best = null;
      const beside = (n) => {
        if (!parts[n]) return;
        const r = rim(cols[n][0]);
        if (!best || r.lum > best.lum) best = r;
      };
      if (x > 0) beside(k - 1);
      if (x < w - 1) beside(k + 1);
      if (y > 0) beside(k - w);
      if (y < h - 1) beside(k + w);
      if (best) pix[k] = best.word;
    }
  }
  return pix;
}

// Where each colour stands in its ramp, to find the one a step darker.
const RAMP_AT = new Map(Object.entries(RAMPS).flatMap(([name, r]) => r.map((c, i) => [c, [r, i]])));
const rims = new Map();

/**
 * The outline beside a pixel whose shaded tone is `hex`: a step down its own
 * ramp, as the ship's timbers are outlined, rather than one ink for all.
 */
function rim(hex) {
  let r = rims.get(hex);
  if (r) return r;
  const [ramp, i] = RAMP_AT.get(hex) ?? [RAMPS.ink, 0];
  const c = ramp[Math.max(0, i - 1)];
  const n = parseInt(c.slice(1), 16);
  r = { word: word(c), lum: 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 0xff) + 0.11 * (n & 0xff) };
  rims.set(hex, r);
  return r;
}

// ---------- the puppet ----------

/** The angle on the screen a man faces in each view (0 to the right, down the screen positive). */
const VIEW_ANGLE = { front: Math.PI / 2, back: -Math.PI / 2, right: 0, left: Math.PI };
/** Parts that aren't the hand-drawn head and body, for light and shade. */
const LIMB = { legL: 20, legR: 21, armL: 22, armR: 23, shoe: 9, shoeFar: 12, hand: 4, prop: 30, peg: 13 };

// His build, in figure units: feet to hip, and the hip to his shoulders (the
// jersey's rows). Poses are worked out for a reference man with his hip at
// POSE_HIP and his shoulders at POSE_SHOULDER, and fitted to this build joint by
// joint (`bodyHeight`), so a hand held at the hip or the shoulder lands there.
const HIP = 0.42;
const TRUNK = (TORSO.front.length - 0.5) / FIG_K;
const POSE_HIP = 0.36;
const POSE_SHOULDER = 0.76;
// An empty sleeve, bright white with a grey fold down its shaded edge, so it
// shows against the white stripes of his jersey.
const SLEEVE = [RAMPS.white[2], RAMPS.white[5], RAMPS.white[5]];
const SHOULDER_W = 0.23; // half the width across his shoulders, so his arms hang from the jersey's edges
const LEG_W = 2;         // pixels across a leg (his arms and hands are one)

/** A height in a pose (in figure units, for the reference man) fitted to his build. */
export function bodyHeight(u) {
  if (u <= POSE_HIP) return (u / POSE_HIP) * HIP;
  if (u <= POSE_SHOULDER) return HIP + ((u - POSE_HIP) / (POSE_SHOULDER - POSE_HIP)) * TRUNK;
  return HIP + TRUNK + (u - POSE_SHOULDER) * 0.75;
}

/** The view nearest to a screen angle, holding the last one until he's turned well past the halfway mark. */
export function viewFor(angle, last) {
  const a = Math.atan2(Math.sin(angle), Math.cos(angle));
  if (last) {
    const d = Math.atan2(Math.sin(a - VIEW_ANGLE[last]), Math.cos(a - VIEW_ANGLE[last]));
    if (Math.abs(d) < Math.PI / 4 + 0.15) return last;
  }
  const q = Math.round(a / (Math.PI / 2));
  return q === 0 ? 'right' : q === 1 ? 'front' : q === -1 ? 'back' : 'left';
}

const figures = new Map(); // drawing key -> sprite, the longest unused first
const FIGURES_MAX = 3000;  // pictures of men kept
onShortage(() => figures.clear());

/**
 * A man in a pose, as a sprite: { cv, w, h, ax, ay } with his feet at (ax, ay).
 * `pose` is the pose the ship's painter worked out (hands, feet, hop, lean,
 * crouch, look and props, in his own frame: forward, to his right, up, in
 * figure units), `view` the way he's seen, `K` pixels to a figure unit. Props
 * are lists of pixel shapes: { line: [points], col, w } (a stroke `w` pixels
 * wide), { dot: point, r, col } and { box: point, w, h, col }, each colour a
 * triple (`ink()` for a fixed one). Pictures are kept by what they show, so a
 * man who strikes the same attitude again costs nothing to draw.
 */
export function figureSprite(look, pose, view, { K = FIG_K, blink = false, dead = false } = {}) {
  const ang = VIEW_ANGLE[view];
  const fx = Math.round(Math.cos(ang));
  const fy = Math.round(Math.sin(ang));
  const P = (f, s, u) => [Math.round((f * fx - s * fy) * K), Math.round((f * fy + s * fx - u) * K)];
  const Pu = (f, s, u) => [(f * fx - s * fy) * K, (f * fy + s * fx - u) * K]; // unrounded
  const depth = (f, s) => f * fy + s * fx;
  const fit = ([f, s, u, x]) => [f, s, bodyHeight(u), x];
  const hands = pose.hands.map(fit);
  const feet = pose.feet.map(([f, s, u = 0]) => [f, s, bodyHeight(u)]);
  const props = (pose.props ?? []).map((pr) => ({ ...pr, prims: pr.prims.map((q) => (
    q.line ? { ...q, line: q.line.map(fit) } : q.dot ? { ...q, dot: fit(q.dot) } : q.box ? { ...q, box: fit(q.box) } : q)) }));
  const { hop = 0, lean = 0, crouch = 0 } = pose;
  const cap = look.captain;
  const hip = HIP * (1 - 0.5 * crouch) + hop;
  const sh = hip + TRUNK;
  const tg = torsoGrid(look, view, dead);
  const eyes = view === 'front' && Math.abs(pose.look ?? 0) > 0.45 ? Math.sign(pose.look) : 0;
  const hg = headGrid(look, view, { blink, eyes, dead });
  const [tx, ty] = P(lean, 0, sh + 0.03);
  const tw = tg[0].length;
  const ops = []; // { d, kind, ... } in pixels from his feet
  // Legs, from the hip down, and a shoe at the end of each.
  feet.forEach(([ff, fs, fu = 0], i) => {
    const e = i ? 1 : -1;
    // Each leg hangs straight down from its own edge of his jersey (both from its
    // middle, seen side on). Side on, how far apart his feet stand athwart him
    // shows as a pixel of depth at most, so both feet stay on the deck.
    const q = fx ? 0.25 : 1;
    const H = [lean * 0.3, e * 0.1 * q, hip];
    const left = tx - (tw >> 1);
    const ax = fx ? tx - (LEG_W >> 1) : (P(...H)[0] < tx ? left : left + tw - LEG_W);
    // A leg is as long as it is: a foot out of reach is drawn lifted toward the
    // hip, and one within reach bends the knee forward, thigh and shin alike.
    const L = HIP * 1.04;
    let F = [ff, fs * q, fu + hop];
    let v = [F[0] - H[0], F[1] - H[1], F[2] - H[2]];
    let dist = Math.hypot(...v);
    if (dist > L) {
      v = v.map((c) => (c * L) / dist);
      F = [H[0] + v[0], H[1] + v[1], H[2] + v[2]];
      dist = L;
    }
    const bend = Math.sqrt(Math.max(0, (L * L - dist * dist) / 4));
    const lf = Math.hypot(v[0], v[2]) || 1;
    let nf = -v[2] / lf;
    let nu = v[0] / lf;
    if (nf < 0) { nf = -nf; nu = -nu; }
    const kn = [(H[0] + F[0]) / 2 + nf * bend, (H[1] + F[1]) / 2, (H[2] + F[2]) / 2 + nu * bend];
    const uh = Pu(...H);
    const uk = Pu(...kn);
    const uf = Pu(...F);
    const a = [ax, Math.round(uh[1])];
    const b = [ax + Math.round(uf[0] - uh[0]), Math.round(uf[1])];
    const pts = [a];
    if (bend * K >= 0.6) pts.push([ax + Math.round(uk[0] - uh[0]), Math.round(uk[1])]);
    pts.push([b[0], b[1] - 1]);
    // Side on, the leading leg is drawn nearer and the trailing one behind it in
    // shadow, so a bent knee shows in front and the two legs read apart. (Seen in
    // profile, which leg is his left can't be told anyway.)
    let far = false;
    if (fx) {
      const other = feet[1 - i][0];
      far = ff < other || (ff === other && e * fx < 0);
    }
    const d = fx ? -10 + (far ? 0 : 0.5) + i * 0.001 : -10 + depth(ff, fs) + i * 0.001;
    const trews = far ? [look.T[0], look.T[0], look.T[1]] : look.T;
    if (look.wounds >= 1 && i === 1) {
      // His wooden leg: his trouser leg cut off high on the thigh and strapped
      // round the top of a long dark turned peg, a pixel thick, that stumps on
      // the deck where his foot was, a pixel's outline from his good leg. No shoe.
      const knee = [Math.round(a[0] + (b[0] - a[0]) * 0.25), Math.round(a[1] + (b[1] - a[1]) * 0.25)];
      ops.push({ d, kind: 'line', pts: [a, knee], w: LEG_W, col: trews, part: LIMB.legR });
      const W = RAMPS.wood;
      ops.push({ d: d + 0.0001, kind: 'box', x: knee[0], y: knee[1] + 1, w: LEG_W, h: 1, col: [W[0], W[0], W[0]], part: LIMB.peg, fixed: true });
      const px = knee[0] + (knee[0] + 1 <= tx ? 1 : 0); // under the inner half of his thigh
      const foot = [px + (b[0] - knee[0]), b[1]];
      ops.push({ d: d + 0.0002, kind: 'line', pts: [[px, knee[1] + 2], foot], w: 1, col: far ? [W[1], W[1], W[1]] : [W[1], W[2], W[3]], part: LIMB.peg });
      ops.push({ d: d + 0.0003, kind: 'box', x: foot[0], y: foot[1], w: 1, h: 1, col: [W[0], W[0], W[0]], part: LIMB.peg, fixed: true });
      return;
    }
    ops.push({ d, kind: 'line', pts, w: LEG_W, col: trews, part: i ? LIMB.legR : LIMB.legL });
    // A shoe of fixed tones (shaded like the rest, its toe went to ink and was lost
    // in the outline), the far one a shade darker. Side on: a sole from his heel,
    // flush with the back of his leg, to a toe cap a pixel past his shin, catching
    // the light. Face or back on: a pixel of shoe under each leg. A captain has boots.
    const I = RAMPS.iron;
    const shoe = far ? [I[1], I[1], I[1]] : [I[2], I[2], I[2]];
    const part = far ? LIMB.shoeFar : LIMB.shoe;
    if (cap) ops.push({ d: d + 0.0001, kind: 'box', x: b[0], y: b[1] - 3, w: LEG_W, h: 3, col: far ? [look.B[0], look.B[0], look.B[0]] : look.B, part });
    if (fx) {
      const heel = fx > 0 ? b[0] : b[0] - 1;
      ops.push({ d: d + 0.0002, kind: 'box', x: heel, y: b[1], w: LEG_W + 1, h: 1, col: shoe, part, fixed: true });
      if (!far) ops.push({ d: d + 0.0003, kind: 'box', x: fx > 0 ? heel + LEG_W : heel, y: b[1], w: 1, h: 1, col: [I[3], I[3], I[3]], part, fixed: true });
    } else ops.push({ d: d + 0.0002, kind: 'box', x: b[0], y: b[1], w: LEG_W, h: 1, col: shoe, part, fixed: true });
  });
  // Arms, from the shoulder to the hand: a pixel thick, and a pixel of hand.
  hands.forEach(([hf, hs, hu, from], i) => {
    const e = from ?? (i ? 1 : -1);
    const a = P(lean, e * (SHOULDER_W - 0.03), sh - 0.08);
    if (look.wounds >= 2 && i === 1) {
      // His right arm gone, as Lord Nelson's was: the empty sleeve, white,
      // hanging from his shoulder to the elbow, then folded sharply back up at
      // 45 degrees across his chest, a grey crease under the fold so it shows
      // against his white stripes, and pinned high with a gold pin. Face on or
      // from behind the upper sleeve hangs just outside his jersey, so the fold
      // shows (from behind, only that); side on it's laid out in profile, as
      // his side-on depth would otherwise stretch it down over his hip, and on
      // his far side it's out of sight. (`ShipArt#pose` has him do everything
      // left-handed, so whatever he holds is in the hand he has.)
      if (fx < 0) return;
      const [top, elbow, pin] = fx
        ? [P(lean - 0.06, 0, sh - 0.06), P(lean - 0.06, 0, sh - 0.34), P(lean + 0.12, 0, sh - 0.16)]
        : [P(lean, SHOULDER_W + 0.03, sh - 0.08), P(lean + 0.04, SHOULDER_W + 0.03, sh - 0.34), P(lean + 0.06, -0.06, sh + 0.01)];
      const d = depth(0.2, 0) + 0.002;
      const W = RAMPS.white;
      const down = ([x, y]) => [x, y + 1];
      ops.push({ d, kind: 'line', pts: [top, elbow], w: 2, col: SLEEVE, part: LIMB.armR });
      ops.push({ d: d + 0.0001, kind: 'line', pts: [down(elbow), down(pin)], w: 1, col: [W[2], W[2], W[2]], part: LIMB.armR, fixed: true });
      ops.push({ d: d + 0.0002, kind: 'line', pts: [elbow, pin], w: 1, col: [W[5], W[5], W[5]], part: LIMB.armR, fixed: true });
      ops.push({ d: d + 0.0003, kind: 'box', x: pin[0], y: pin[1], w: 1, h: 1, col: look.g, part: LIMB.hand, fixed: true });
      return;
    }
    const b = P(hf + lean * 0.5, hs, hu + hop);
    const d = depth(hf, hs) + 0.001 * i;
    ops.push({ d, kind: 'line', pts: [a, b], w: 1, col: look.K, stripe: { col: look.W, y0: ty }, part: i ? LIMB.armR : LIMB.armL });
    ops.push({ d: d + 0.0001, kind: 'box', x: b[0], y: b[1], w: 1, h: 1, col: cap ? look.W2 : look.S, part: LIMB.hand });
  });
  // Whatever he holds: it moves with him.
  const held = ([f, s, u]) => P(f + lean * 0.5, s, u + hop);
  for (const prop of props) {
    const d = depth(...prop.at) + 0.0005;
    for (const q of prop.prims) {
      if (q.line) ops.push({ d, kind: 'line', pts: q.line.map(held), w: q.w ?? 1, col: q.col, part: LIMB.prop, fixed: true });
      else if (q.dot) { const [x, y] = held(q.dot); ops.push({ d, kind: 'dot', x, y, r: q.r, col: q.col, part: LIMB.prop, fixed: true }); }
      else if (q.box) { const [x, y] = held(q.box); ops.push({ d, kind: 'box', x: x - (q.w >> 1), y: y - (q.h >> 1), w: q.w, h: q.h, col: q.col, part: LIMB.prop, fixed: true }); }
    }
  }
  // His body and head, drawn by hand, the head sitting on his collar.
  const hx = tx - (hg[0].length >> 1);
  const hy = ty - hg.length + 1;
  ops.push({ d: 0, kind: 'grid', g: tg, x: tx - (tw >> 1), y: ty });
  ops.push({ d: 0.00001, kind: 'grid', g: hg, x: hx, y: hy });
  if (look.style === 'queue' && view !== 'front') {
    let g = QUEUE[view === 'back' ? 'back' : 'side'].map((r) => r.split(''));
    if (view === 'left') g = g.map((r) => r.reverse());
    ops.push({ d: 0.00002, kind: 'grid', g, x: hx, y: hy + 5 });
  }
  // Kept by what it shows.
  let key = `${look.tag}|${view}|${dead ? 1 : 0}|${blink ? 1 : 0}|${eyes}|${hx},${hy},${tx},${ty}`;
  for (const o of ops) {
    if (o.kind === 'line') {
      // As `pts.join(';')` would write them, without the arrays it makes on the way (every man, every frame).
      key += `|l${o.w}${o.col[1]}`;
      for (let i = 0; i < o.pts.length; i++) key += `${i ? ';' : ''}${o.pts[i][0]},${o.pts[i][1]}`;
      key += `@${o.d > 0 ? 1 : 0}`;
    }
    else if (o.kind === 'box') key += `|b${o.x},${o.y},${o.w},${o.h}${o.col[1]}`;
    else if (o.kind === 'dot') key += `|d${o.x},${o.y},${o.r}${o.col[1]}`;
  }
  let sp = figures.get(key);
  if (sp) {
    // Kept as the freshest, so the attitudes struck every frame are the last thrown out.
    figures.delete(key);
    figures.set(key, sp);
    return sp;
  }
  sp = rasterize(look, ops);
  if (figures.size >= FIGURES_MAX) {
    const [oldest, old] = figures.entries().next().value;
    figures.delete(oldest);
    retire(old.cv);
  }
  figures.set(key, sp);
  return sp;
}

/** Draw the shapes of a figure into a grid of its own size, then light and outline it. */
/**
 * The colour of a line at row `y`: a sleeve (`stripe`) carries his jersey's
 * stripes on round his arm, white on the rows the body's are white.
 */
function striped(o, y) {
  if (!o.stripe) return o.col;
  const r = y - o.stripe.y0;
  return r !== 0 && r % 2 === 0 ? o.stripe.col : o.col;
}

function rasterize(look, ops) {
  // How big: every shape's reach, and a pixel all round for the outline.
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const grow = (x, y, r = 0) => {
    x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r);
    x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r);
  };
  for (const o of ops) {
    if (o.kind === 'line') for (const [x, y] of o.pts) grow(x, y, o.w);
    else if (o.kind === 'box') { grow(o.x, o.y); grow(o.x + o.w, o.y + o.h); }
    else if (o.kind === 'dot') grow(o.x, o.y, Math.ceil(o.r) + 1);
    else { grow(o.x, o.y); grow(o.x + o.g[0].length, o.y + o.g.length); }
  }
  x0 = Math.floor(x0) - 1;
  y0 = Math.floor(y0) - 1;
  const w = Math.ceil(x1) - x0 + 2;
  const h = Math.ceil(y1) - y0 + 2;
  const cols = new Array(w * h);
  const parts = new Uint8Array(w * h);
  const fixed = new Uint8Array(w * h);
  const put = (x, y, col, part, fx) => {
    const i = x - x0;
    const j = y - y0;
    if (i < 0 || j < 0 || i >= w || j >= h) return;
    const k = j * w + i;
    cols[k] = col;
    parts[k] = part;
    fixed[k] = fx ? 1 : 0;
  };
  ops.sort((a, b) => a.d - b.d);
  for (const o of ops) {
    if (o.kind === 'grid') {
      o.g.forEach((row, j) => row.forEach((ch, i) => {
        if (ch === '.' || ch === '_') return;
        put(o.x + i, o.y + j, look[ch], PART[ch], FIXED_TONE.has(ch));
      }));
    } else if (o.kind === 'box') {
      for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) put(o.x + i, o.y + j, o.col, o.part, o.fixed);
    } else if (o.kind === 'dot') {
      const r = o.r;
      const n = Math.ceil(r);
      for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (i * i + j * j <= r * r + 0.5) put(o.x + i, o.y + j, o.col, o.part, o.fixed);
    } else {
      const lo = Math.floor((o.w - 1) / 2);
      for (let s = 0; s < o.pts.length - 1; s++) {
        const [ax, ay] = o.pts[s];
        const [bx, by] = o.pts[s + 1];
        const n = Math.max(1, Math.abs(bx - ax), Math.abs(by - ay));
        for (let t = 0; t <= n; t++) {
          const x = Math.round(ax + ((bx - ax) * t) / n) - lo;
          const y = Math.round(ay + ((by - ay) * t) / n) - lo;
          for (let j = 0; j < o.w; j++) for (let i = 0; i < o.w; i++) put(x + i, y + j, striped(o, y + j), o.part, o.fixed);
        }
      }
    }
  }
  const pix = finish(cols, parts, fixed, w, h);
  return { cv: pictureOf(pix, w, h), w, h, ax: -x0, ay: -y0, pix };
}

// ---------- the smaller pictures, for a man seen from further off ----------

const smalls = new Map();

/**
 * A man from one of the hand-drawn smaller sets (`mid` 14 px, `small` 9,
 * `tiny` 4), in a view; a dead one lies on his side, his shirt bloodied,
 * and `lie` lays a living one down (spent, on a raft).
 * { cv, w, h, ax, ay }, his feet (or his middle, if he's down) at (ax, ay).
 */
export function smallSprite(look, set, view, dead = false, lie = dead) {
  const key = `${look.tag}|${set}|${view}|${dead ? 1 : 0}|${lie ? 1 : 0}`;
  let sp = smalls.get(key);
  if (sp) return sp;
  const S = set === 'mid' ? MID : set === 'small' ? SMALL : TINY;
  const v = lie ? 'front' : view === 'back' ? 'back' : view === 'front' ? 'front' : 'side';
  let g = S[v].map((r) => r.split(''));
  if (look.style === 'queue' && !lie) for (const [j, i] of QUEUE_SMALL[set]?.[v] ?? []) g[j][i] = 'a';
  const scars = WOUNDS_SMALL[set];
  if (scars && look.wounds >= 1) for (const [j, i, ch] of scars.peg[v]) g[j][i] = ch;
  if (scars && look.wounds >= 2) for (const [j, i, ch] of scars.arm[v]) g[j][i] = ch;
  if (view === 'left' && !lie) g = g.map((r) => r.reverse());
  if (dead) {
    const spots = set === 'mid' ? [[5, 3], [6, 2], [6, 3], [6, 4], [7, 2], [7, 3]] : set === 'small' ? [[3, 2], [4, 1], [4, 2], [4, 3]] : [[2, 0], [2, 1]];
    for (const [j, i] of spots) if (g[j][i] !== '.') g[j][i] = set === 'mid' && j === 6 && i === 3 ? 'x' : 'X';
  }
  const outline = set !== 'tiny';
  const m = outline ? 1 : 0;
  let w = g[0].length + 2 * m;
  let h = g.length + 2 * m;
  const cols = new Array(w * h);
  const parts = new Uint8Array(w * h);
  const fixed = new Uint8Array(w * h);
  g.forEach((row, j) => row.forEach((ch, i) => {
    if (ch === '.') return;
    const k = (j + m) * w + i + m;
    cols[k] = look[ch];
    parts[k] = PART[ch];
    fixed[k] = FIXED_TONE.has(ch) ? 1 : 0;
  }));
  let pix = finish(cols, parts, fixed, w, h, outline);
  let ax = w / 2;
  let ay = h - m;
  if (lie) {
    ({ pix, w, h } = quarter({ pix, w, h }, look.id % 2 === 0));
    ax = w / 2;
    ay = h / 2;
  }
  sp = { cv: canvasOf(pix, w, h), w, h, ax, ay };
  smalls.set(key, sp);
  return sp;
}

// ---------- castaways on a raft, seen from further off: sitting, lying, reaching ----------

// Each a hand-drawn picture in the smaller sets, legs and all: sitting with his
// legs out before him, lying full length, or kneeling with an arm thrown up.
// The side views face right (mirrored for left); lying, he's drawn standing and
// turned a quarter round.
const CAST = {
  mid: {
    sit: {
      front: ['..hhh..', '.hhhhh.', '.SESES.', '.SSMSS.', 'KJJNJJK', 'WWWWWWW', 'KJJJJJK', 'SWWWWWS', 'TLLULLT', 'TT...TT', 'BB...BB'],
      back: ['..hhh..', '.hhhhh.', '.aaaaa.', '.aaaaa.', 'KJJJJJK', 'WWWWWWW', 'KJJJJJK', 'SWWWWWS', 'TLLLLLT', 'TT...TT'],
      side: ['..hhh...', '.hhhhh..', '.aaSES..', '.aSSSSS.', '.JJKN...', '.WWWW...', '.JJKJ...', '.WWSW...', '.LLTTTTB', '.TTTTTTB'],
    },
    reach: {
      front: ['......S', '......W', '..hhh.K', '.hhhhhW', '.SESESK', '.SSMSW.', 'KJJNJK.', 'WWWWWW.', 'KJJJJJ.', 'SWWWWW.', 'TLLULLT', 'TT...TT', 'BB...BB'],
      back: ['......S', '......W', '..hhh.K', '.hhhhhW', '.aaaaaK', '.aaaaW.', 'KJJJJK.', 'WWWWWW.', 'KJJJJJ.', 'SWWWWW.', 'TLLLLLT', 'TT...TT'],
      side: ['.......S', '......W.', '..hhh.K.', '.hhhhhW.', '.aaSESK.', '.aSSSSW.', '.JJJNK..', '.WWWW...', '.JJJJ...', '.WWWW...', '.LLTTTTB', '.TTTTTTB'],
    },
    lie: ['..hhh..', '.hhhhh.', '.SESES.', '.SSMSS.', 'KJJNJJK', 'WWWWWWW', 'KJJJJJK', 'SWWWWWS', '.LLULL.', '.TT.TT.', '.TT.TT.', '.TT.TT.', '.BB.BB.'],
  },
  small: {
    sit: {
      front: ['.hhh.', '.SSS.', 'KJNJK', 'WWWWW', 'SJJJS', 'TLLLT', 'B...B'],
      back: ['.hhh.', '.aaa.', 'KJJJK', 'WWWWW', 'SJJJS', 'TLLLT'],
      side: ['.hhh..', '.aSS..', '.JKN..', '.WWW..', '.JSJ..', '.LTTTB'],
    },
    reach: {
      front: ['....S', '.hhhK', '.SSSW', 'KJNJ.', 'WWWW.', 'SJJJ.', 'TLLLT', 'B...B'],
      back: ['....S', '.hhhK', '.aaaW', 'KJJJ.', 'WWWW.', 'SJJJ.', 'TLLLT'],
      side: ['....S.', '.hhhK.', '.aSSW.', '.JKN..', '.WWW..', '.JSJ..', '.LTTTB'],
    },
    lie: ['.hhh.', '.SSS.', 'KJNJK', 'WWWWW', 'SJJJS', '.T.T.', '.T.T.', '.B.B.'],
  },
  tiny: {
    sit: { front: ['hh', 'SS', 'KK', 'TB'], back: ['hh', 'aa', 'KK', 'TT'], side: ['hh.', 'SS.', 'KK.', 'TTB'] },
    reach: { front: ['.S.', 'hhK', 'SS.', 'KK.', 'TB.'], back: ['.S.', 'hhK', 'aa.', 'KK.', 'TT.'], side: ['..S', 'hhK', 'SS.', 'KK.', 'TTB'] },
    lie: ['hh', 'SS', 'KK', 'TT', 'BB'],
  },
};

const castaways = new Map();

/**
 * A castaway on a raft in one of the smaller sets (`mid`, `small`, `tiny`):
 * `how` is 'sit' (or slumped), 'reach' (kneeling, an arm thrown up) or 'lie'
 * (flat out, spent). { cv, w, h, ax, ay }: (ax, ay) is where he sits on the
 * raft, under his middle.
 */
export function castawaySprite(look, set, how, view) {
  const key = `${look.team}|${look.id}|${look.captain ? 1 : 0}|${set}|${how}|${view}`;
  let sp = castaways.get(key);
  if (sp) return sp;
  const S = CAST[set] ?? CAST.tiny;
  const v = view === 'back' ? 'back' : view === 'front' ? 'front' : 'side';
  let g = (how === 'lie' ? S.lie : S[how === 'reach' ? 'reach' : 'sit'][v]).map((r) => r.split(''));
  if (how !== 'lie' && view === 'left') g = g.map((r) => r.reverse());
  const outline = set !== 'tiny';
  const m = outline ? 1 : 0;
  const gw = Math.max(...g.map((r) => r.length));
  let w = gw + 2 * m;
  let h = g.length + 2 * m;
  const cols = new Array(w * h);
  const parts = new Uint8Array(w * h);
  const fixed = new Uint8Array(w * h);
  g.forEach((row, j) => row.forEach((ch, i) => {
    if (ch === '.') return;
    const k = (j + m) * w + i + m;
    cols[k] = look[ch];
    parts[k] = PART[ch];
    fixed[k] = FIXED_TONE.has(ch) ? 1 : 0;
  }));
  let pix = finish(cols, parts, fixed, w, h, outline);
  // He sits under the middle of his head, whichever way his legs go.
  let best = -1;
  let ax = w / 2;
  g.forEach((row, j) => {
    const cols2 = row.map((ch, i) => (ch === 'h' || ch === 'a' ? i : -1)).filter((i) => i >= 0);
    if (cols2.length > best) {
      best = cols2.length;
      ax = m + (cols2[0] + cols2[cols2.length - 1] + 1) / 2;
    }
  });
  let ay = h - m;
  if (how === 'lie') {
    ({ pix, w, h } = quarter({ pix, w, h }, look.id % 2 === 0));
    ax = w / 2;
    ay = h / 2;
  }
  sp = { cv: canvasOf(pix, w, h), w, h, ax, ay };
  castaways.set(key, sp);
  return sp;
}

/** Turn a painted picture a quarter round (clockwise if `cw`), for a man lying where he fell. */
export function quarter({ pix, w, h }, cw) {
  const out = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = cw ? h - 1 - y : y;
      const ny = cw ? x : w - 1 - x;
      out[ny * h + nx] = pix[y * w + x];
    }
  }
  return { pix: out, w: h, h: w };
}

const fallen = new Map();

/** A large figure lying where he fell: flat on his back, arms flung out, his shirt soaked red. */
export function fallenSprite(look) {
  const key = look.tag;
  let sp = fallen.get(key);
  if (sp) return sp;
  const pose = { hands: [[0, -0.5, 0.72], [0, 0.48, 0.82]], feet: [[0, -0.18], [0, 0.17]] };
  const up = figureSprite(look, pose, 'front', { dead: true });
  const q = quarter(up, look.id % 2 === 0);
  sp = { cv: canvasOf(q.pix, q.w, q.h), w: q.w, h: q.h, ax: q.w / 2, ay: q.h / 2 };
  fallen.set(key, sp);
  return sp;
}

const lying = new Map();

/** A large figure alive but spent, lying flat on his back with an arm over his eyes or flung out (on a raft). */
export function lyingSprite(look) {
  const key = look.tag;
  let sp = lying.get(key);
  if (sp) return sp;
  const pose = look.id % 3
    ? { hands: [[0.06, -0.08, 0.78], [0, 0.42, 0.5]], feet: [[0, -0.16], [0, 0.05]] }
    : { hands: [[0, -0.36, 0.3], [0, 0.36, 0.3]], feet: [[0, -0.12], [0, 0.12]] };
  const up = figureSprite(look, pose, 'front', { blink: true });
  const q = quarter(up, look.id % 2 === 0);
  sp = { cv: canvasOf(q.pix, q.w, q.h), w: q.w, h: q.h, ax: q.w / 2, ay: q.h / 2 };
  lying.set(key, sp);
  return sp;
}

/**
 * The pool of blood round a fallen man, as pixels flat on her deck in her own
 * frame (so it turns with her), `t` (0 to 1) of the way to its full size
 * `size` pixels across: an irregular blot outlined in the darkest red,
 * splashes thrown out round it, and a glint, upper left. A bigger pool covers
 * a smaller one of the same man, so it can be painted over as it spreads.
 * { pix, w, h } (0 where there's no blood), the man at the middle; the ship's
 * painter lays it on her planking only, so it runs under her guns and fittings
 * and stops at her bulwarks.
 */
export function bloodPool(seed, t, size) {
  const key = `${seed}|${t}|${size}`;
  let bp = pools.get(key);
  if (bp) return bp;
  bp = paintPool(seed, t, size);
  if (pools.size >= 400) pools.delete(pools.keys().next().value);
  pools.set(key, bp);
  return bp;
}

// Pools already painted: each is laid again whenever her flooding rises or the glass changes its detail.
const pools = new Map();

/** A pool of blood painted pixel by pixel (`bloodPool` keeps them). */
function paintPool(seed, t, size) {
  const grow = Math.min(1, 0.3 + t * 0.7);
  const rx = Math.max(1.5, size * 0.55 * grow);
  const ry = rx * 0.6;
  const reach = Math.ceil(size * 0.8);
  const w = reach * 2 + 2;
  const h = reach * 2 + 2;
  const pix = new Uint32Array(w * h);
  const cx = w / 2;
  const cy = h / 2;
  const inside = (x, y) => {
    const dx = (x + 0.5 - cx) / rx;
    const dy = (y + 0.5 - cy) / ry;
    const a = Math.atan2(dy, dx);
    const wob = 1 + 0.14 * Math.sin(a * 3 + seed) + 0.09 * Math.sin(a * 5 + seed * 2) + 0.06 * Math.sin(a * 8 + seed * 3);
    return dx * dx + dy * dy < wob * wob;
  };
  const dark = word(RAMPS.blood[0]);
  const mid = word(RAMPS.blood[1]);
  const glint = word(RAMPS.red[1]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      pix[y * w + x] = edge ? dark : mid;
    }
  }
  // Splashes thrown out round it as he fell: little blots, the same from the first moment.
  let r = Math.floor(seed * 9301 + 49297) % 233280;
  const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
  for (let n = Math.round(size / 4); n > 0; n--) {
    const a = rnd() * TAU;
    const d = size * (0.45 + rnd() * 0.25);
    const bx = Math.round(cx + Math.cos(a) * d);
    const by = Math.round(cy + Math.sin(a) * d * 0.6);
    const big = rnd() > 0.5;
    for (const [ox, oy] of big ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0], [1, 0]]) {
      const x = bx + ox;
      const y = by + oy;
      if (x >= 0 && y >= 0 && x < w && y < h && !pix[y * w + x]) pix[y * w + x] = big && ox + oy === 0 ? mid : dark;
    }
  }
  if (rx >= 4) {
    const gx = Math.round(cx - rx * 0.45);
    const gy = Math.round(cy - ry * 0.4);
    for (let i = 0; i < Math.max(1, Math.round(rx / 4)); i++) if (pix[gy * w + gx + i] === mid) pix[gy * w + gx + i] = glint;
  }
  return { pix, w, h };
}

const things = new Map();

/**
 * Something standing on deck that isn't a man (the ship's wheel), drawn from
 * pixel shapes like a man's props: `prims` in the thing's frame (forward,
 * to starboard, up, in figure units), seen in `view`. Kept by `key`.
 * { cv, w, h, ax, ay } with its foot at (ax, ay).
 */
export function thingSprite(key, prims, view, K = FIG_K) {
  const k = `${key}|${view}|${K}`;
  let sp = things.get(k);
  if (sp) return sp;
  const ang = VIEW_ANGLE[view];
  const fx = Math.round(Math.cos(ang));
  const fy = Math.round(Math.sin(ang));
  const P = ([f, s, u]) => [Math.round((f * fx - s * fy) * K), Math.round((f * fy + s * fx - u) * K)];
  const ops = [];
  prims.forEach((q, i) => {
    const d = i * 0.001;
    if (q.line) ops.push({ d, kind: 'line', pts: q.line.map(P), w: q.w ?? 1, col: q.col, part: 40 + (q.part ?? 0), fixed: true });
    else if (q.dot) { const [x, y] = P(q.dot); ops.push({ d, kind: 'dot', x, y, r: q.r, col: q.col, part: 40 + (q.part ?? 0), fixed: true }); }
  });
  sp = rasterize({}, ops);
  things.set(k, sp);
  return sp;
}
