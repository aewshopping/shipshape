// The crew, drawn as pixel art. Up close each man is a little puppet: his head
// (his hat or his own hair, as his number says) and his body are drawn by
// hand, a pixel at a time, in four views (facing us, his back to us, and
// side-on either way); his arms, legs and whatever he holds are drawn from
// his pose in pixels of the same size, so every job aboard has its own
// movements. Light and shade are worked out after he's put together, always
// lit from the left like everything else, and the whole figure gets a dark ink
// outline. Further off he's one of three smaller hand-drawn pictures, then a dot.
//
// Key to the drawings:
//   .  nothing          a  hair             h  hat              H  hat band / turned-up brim
//   b  bobble           g  gold braid       S  skin             s  skin in shadow
//   E  eye              M  mouth            p  cheek            J  jersey
//   W  stripe           K  sleeve           k  sleeve, shadowed N  neckerchief
//   Q  collar flap      L  belt             U  buckle           T  trousers
//   B  shoe             o  ink line         X  blood            x  blood, darkest
//   _  (on a hat) leave what's beneath

import { RAMPS, word } from './palette.js';
import { canvasOf } from './pixels.js';

const TAU = Math.PI * 2;

/** Pixels of art to a unit of a man's own frame, for the large figures (a hand stands about 1.4 units). */
export const FIG_K = 15;

// ---------- heads: 10 rows, 14 wide ----------
const HEAD = {
  front: [
    '..............',
    '....aaaaaa....',
    '...aaaaaaaa...',
    '...aaSSSaaa...',
    '...aSSSSSSa...',
    '..SSSESSESSS..',
    '..SSSESSESSS..',
    '...SpSSSSpS...',
    '...SSSMMSSS...',
    '....SSSSSS....',
  ],
  back: [
    '..............',
    '....aaaaaa....',
    '...aaaaaaaa...',
    '...aaaaaaaa...',
    '...aaaaaaaa...',
    '..SaaaaaaaaS..',
    '..SaaaaaaaaS..',
    '...aaaaaaaa...',
    '....aaaaaa....',
    '....SSSSSS....',
  ],
  side: [
    '..............',
    '.....aaaaa....',
    '....aaaaaaa...',
    '...aaaaaaaaa..',
    '...aaaaaaSSS..',
    '...aaaSSSSES..',
    '...aaaSsSSESS.',
    '...aaSSSSSpSS.',
    '....aSSSSSMS..',
    '.....SSSSSS...',
  ],
};

// Hats, laid over the head: `_` leaves the head as it is.
const HATS = {
  hair: { front: [], back: [], side: [] },
  bobble: {
    front: ['______bb______', '____hhhhhh____', '___hhhhhhhh___', '___HHHHHHHH___'],
    back: ['______bb______', '____hhhhhh____', '___hhhhhhhh___', '___HHHHHHHH___'],
    side: ['___bb_________', '.....hhhhh____', '____hhhhhhh___', '___HHHHHHHHH__'],
  },
  bandana: {
    front: ['______________', '____hhhhhh____', '___hhhhhhhh___', '___hhhhhhhh___', '___h______h___'],
    back: ['______________', '____hhhhhh____', '___hhhhhhhh___', '___hhhhhhhh___', '___hhhhhhhh___', '______hh______', '______h_h_____'],
    side: ['______________', '.....hhhhh____', '____hhhhhhh___', '___hhhhhhhhh__', '__hhh_________', '.hh___________', '.h____________'],
  },
  straw: {
    front: ['.....hhhh.....', '....hhhhhh....', '....HHHHHH....', '.hhhhhhhhhhhh.', '___ssssssss___'],
    back: ['.....hhhh.....', '....hhhhhh....', '....HHHHHH....', '.hhhhhhhhhhhh.'],
    side: ['......hhhh....', '.....hhhhhh...', '.....HHHHHH...', '.hhhhhhhhhhhhh', '_________sss__'],
  },
  captain: {
    front: ['......gg......', '....hhhhhh....', '..hhhhhhhhhh..', '.hgggggggggggh', '_hh________hh_'],
    back: ['..............', '....hhhhhh....', '..hhhhhhhhhh..', '.hgggggggggggh', '_hh________hh_'],
    side: ['......g.......', '.....hhhh.....', '....hhhhhh....', '...hhhhhhhh...', '...gggggggg___'],
  },
};
const STYLES = ['hair', 'bobble', 'bandana', 'straw', 'bobble', 'hair', 'bandana', 'straw', 'hair'];

// ---------- the smaller sets, for a man seen from further off: one drawing each ----------
const MID = {
  front: ['..hhhh..', '.hhhhhh.', '.SESSES.', '.SpSSpS.', '..SMMS..', '.KJNNJK.', 'KKWWWWKK', 'KKJJJJKK', 'SSWWWWSS', '..LUUL..', '.TTTTTT.', '.BB..BB.'],
  back: ['..hhhh..', '.hhhhhh.', '.aaaaaa.', '.aaaaaa.', '..SSSS..', '.KQQQQK.', 'KKQQQQKK', 'KKJJJJKK', 'SSWWWWSS', '..LLLL..', '.TTTTTT.', '.BB..BB.'],
  side: ['..hhhh..', '.hhhhhh.', '.aaSSES.', '.aSSSSSS', '..SSSMS.', '..JJJN..', '..WkKW..', '..JkKJ..', '..WSSW..', '..LSSL..', '..TTTT..', '..BBBBB.'],
};
const TINY = {
  front: ['hh', 'SS', 'KK', 'TT'],
  back: ['hh', 'aa', 'KK', 'TT'],
  side: ['hh', 'SS', 'KK', 'TT'],
};
const SMALL = {
  front: ['.hhh.', '.SSS.', 'KWWWK', 'SJJJS', '.LLL.', '.T.T.', '.B.B.'],
  back: ['.hhh.', '.aaa.', 'KQQQK', 'SJJJS', '.LLL.', '.T.T.', '.B.B.'],
  side: ['.hhh.', '.aSS.', '.WKW.', '.JSJ.', '.LLL.', '.TT..', '.BBB.'],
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

/** His look: his hat or hair, his skin and the colours he wears. Never his job: only his number and his ship. */
export function lookOf(c) {
  const { id, team } = c;
  const captain = !!c.captain;
  const key = `${team}|${id}|${captain}`;
  const known = lookCache.get(key);
  if (known) return known;
  const look = makeLook(id, team, captain);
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
  if (style === 'hair') hat = hair;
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

// His body from collar to belt, 6 pixels across; the arms are drawn from his pose.
const TORSO = {
  front: ['JJNNJJ', 'JJNNJJ', 'WWNWWW', 'JJJJJJ', 'WWWWWW', 'JJJJJJ', 'LLUULL'],
  back: ['JJJJJJ', 'QQQQQQ', 'QQQQQQ', 'JJJJJJ', 'WWWWWW', 'JJJJJJ', 'LLLLLL'],
  side: ['.JJJNN', 'JJJJJN', 'WWWWWW', 'JJJJJJ', 'WWWWWW', 'JJJJJJ', 'LLLLLL'],
};
// The bloodstain on a fallen man's shirt, over the torso.
const STAIN = ['......', '..X...', '.XXXX.', 'XXxxX.', '.XxxXX', '.XXXX.', '..XX..'];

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
  if (blink || dead) {
    // Eyes shut: only the lower half of each eye shows, a line of ink.
    for (let j = 0; j < g.length - 1; j++) {
      for (let i = 0; i < g[j].length; i++) if (g[j][i] === 'E' && g[j + 1][i] === 'E') g[j][i] = 'S';
    }
  }
  if (dead && v === 'front') {
    // Struck down: eyes screwed shut (each a line two pixels long) and his mouth fallen open.
    for (const row of g) {
      const idx = row.map((ch, i) => (ch === 'E' ? i : -1)).filter((i) => i >= 0);
      for (const i of idx) row[i < 7 ? i - 1 : i + 1] = 'E';
      for (let i = 0; i < row.length; i++) if (row[i] === 'M') row[i] = 'o';
    }
  }
  return g;
}

/** His torso in a view: the collar flap behind, gold epaulettes on a captain, blood on a dead man. */
function torsoGrid(look, view, dead) {
  const v = view === 'front' || view === 'back' ? view : 'side';
  let g = TORSO[v].map((r) => r.split(''));
  if (view === 'left') g = g.map((r) => r.reverse());
  if (look.captain) {
    for (const row of g) for (let i = 0; i < row.length; i++) if (row[i] === 'Q') row[i] = 'J';
    g[0][0] = 'g';
    g[0][5] = 'g';
  }
  if (dead) {
    STAIN.forEach((row, j) => {
      for (let i = 0; i < 6; i++) if (row[i] !== '.' && 'JWNQ'.includes(g[j][i])) g[j][i] = row[i];
    });
  }
  return g;
}

/**
 * Light, shade and outline: along each row a run of one part is lit at its
 * left end and shadowed at its right (marks of a fixed tone keep theirs), then
 * the dark ink outline round the whole figure. `cols` holds each pixel's
 * colour triple, `parts` its part (0 for nothing), `fixed` whether its tone is set.
 */
function finish(cols, parts, fixed, w, h, outline = true) {
  const pix = new Uint32Array(w * h);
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
      pix[k] = word(cols[k][tone]);
    }
  }
  if (!outline) return pix;
  const inkw = word(RAMPS.ink[0]);
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && parts[y * w + x];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (parts[y * w + x]) continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) pix[y * w + x] = inkw;
    }
  }
  return pix;
}

// ---------- the puppet ----------

/** The angle on the screen a man faces in each view (0 to the right, down the screen positive). */
const VIEW_ANGLE = { front: Math.PI / 2, back: -Math.PI / 2, right: 0, left: Math.PI };
/** Parts that aren't the hand-drawn head and body, for light and shade. */
const LIMB = { legL: 20, legR: 21, armL: 22, armR: 23, shoe: 9, hand: 4, prop: 30 };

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

const figures = new Map(); // drawing key -> sprite, oldest first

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
  const depth = (f, s) => f * fy + s * fx;
  const { hands, feet, hop = 0, lean = 0, crouch = 0, props = [] } = pose;
  const cap = look.captain;
  const leg = 0.36 * (1 - 0.5 * crouch);
  const hip = leg + hop;
  const sh = hip + 0.4;
  const head = sh + 0.21;
  const ops = []; // { d, kind, ... } in pixels from his feet
  // Legs, from the hip down, knees bent forward as he crouches; a shoe at the end of each.
  feet.forEach(([ff, fs, fu = 0], i) => {
    const e = i ? 1 : -1;
    const a = P(lean * 0.3, e * 0.1, hip);
    const b = P(ff, fs, fu + hop);
    const pts = [a];
    if (crouch > 0.1) {
      const m = P((lean * 0.3 + ff) / 2 + 0.16 * crouch, (e * 0.1 + fs) / 2, (hip + fu + hop) / 2);
      pts.push(m);
    }
    pts.push([b[0], b[1] - 1]);
    const d = -10 + depth(ff, fs) + i * 0.001;
    ops.push({ d, kind: 'line', pts, w: 3, col: look.T, part: i ? LIMB.legR : LIMB.legL });
    if (cap) ops.push({ d: d + 0.0001, kind: 'line', pts: [[b[0], b[1] - 3], [b[0], b[1] - 1]], w: 3, col: look.B, part: LIMB.shoe });
    const toe = fx;
    ops.push({ d: d + 0.0002, kind: 'box', x: b[0] - 1 + (toe > 0 ? 0 : toe < 0 ? -1 : 0), y: b[1] - 1, w: fx ? 4 : 3, h: 2, col: look.B, part: LIMB.shoe });
  });
  // Arms, from the shoulder to the hand.
  const sw = 0.2;
  hands.forEach(([hf, hs, hu, from], i) => {
    const e = from ?? (i ? 1 : -1);
    const a = P(lean, e * (sw - 0.03), sh - 0.08);
    const b = P(hf + lean * 0.5, hs, hu + hop);
    const d = depth(hf, hs) + 0.001 * i;
    ops.push({ d, kind: 'line', pts: [a, b], w: 2, col: look.K, part: i ? LIMB.armR : LIMB.armL });
    ops.push({ d: d + 0.0001, kind: 'box', x: b[0] - 1, y: b[1] - 1, w: 2, h: 2, col: cap ? look.W2 : look.S, part: LIMB.hand });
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
  // His body and head, drawn by hand.
  const [tx, ty] = P(lean, 0, sh + 0.03);
  const [hx, hy] = P(lean, 0, head);
  const eyes = view === 'front' && Math.abs(pose.look ?? 0) > 0.45 ? Math.sign(pose.look) : 0;
  ops.push({ d: 0, kind: 'grid', g: torsoGrid(look, view, dead), x: tx - 3, y: ty });
  ops.push({ d: 0.00001, kind: 'grid', g: headGrid(look, view, { blink, eyes, dead }), x: hx - 7, y: hy - 7 });
  // Kept by what it shows.
  let key = `${look.team}|${look.id}|${cap ? 1 : 0}|${view}|${dead ? 1 : 0}|${blink ? 1 : 0}|${eyes}|${hx},${hy},${tx},${ty}`;
  for (const o of ops) {
    if (o.kind === 'line') key += `|l${o.w}${o.col[1]}${o.pts.join(';')}@${o.d > 0 ? 1 : 0}`;
    else if (o.kind === 'box') key += `|b${o.x},${o.y},${o.w},${o.h}${o.col[1]}`;
    else if (o.kind === 'dot') key += `|d${o.x},${o.y},${o.r}${o.col[1]}`;
  }
  let sp = figures.get(key);
  if (sp) return sp;
  sp = rasterize(look, ops);
  if (figures.size > 3000) figures.delete(figures.keys().next().value);
  figures.set(key, sp);
  return sp;
}

/** Draw the shapes of a figure into a grid of its own size, then light and outline it. */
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
          for (let j = 0; j < o.w; j++) for (let i = 0; i < o.w; i++) put(x + i, y + j, o.col, o.part, o.fixed);
        }
      }
    }
  }
  const pix = finish(cols, parts, fixed, w, h);
  return { cv: canvasOf(pix, w, h), w, h, ax: -x0, ay: -y0, pix };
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
  const key = `${look.team}|${look.id}|${look.captain ? 1 : 0}|${set}|${view}|${dead ? 1 : 0}|${lie ? 1 : 0}`;
  let sp = smalls.get(key);
  if (sp) return sp;
  const S = set === 'mid' ? MID : set === 'small' ? SMALL : TINY;
  const v = lie ? 'front' : view === 'back' ? 'back' : view === 'front' ? 'front' : 'side';
  let g = S[v].map((r) => r.split(''));
  if (view === 'left' && !lie) g = g.map((r) => r.reverse());
  if (dead) {
    const spots = set === 'mid' ? [[6, 3], [6, 4], [7, 2], [7, 3], [7, 4], [7, 5], [8, 3], [8, 4]] : set === 'small' ? [[2, 2], [3, 1], [3, 2], [3, 3]] : [[2, 0], [2, 1]];
    for (const [j, i] of spots) if (g[j][i] !== '.') g[j][i] = set === 'mid' && j === 7 && (i === 3 || i === 4) ? 'x' : 'X';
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
      front: ['..hhhh..', '.hhhhhh.', '.SESSES.', '.SpSSpS.', '..SMMS..', '.KJNNJK.', 'KKWWWWKK', 'KKJJJJKK', 'SSWWWWSS', '.TLUULT.', 'TTTTTTTT', 'BB....BB'],
      back: ['..hhhh..', '.hhhhhh.', '.aaaaaa.', '.aaaaaa.', '..SSSS..', '.KQQQQK.', 'KKQQQQKK', 'KKJJJJKK', 'SSWWWWSS', '.TLLLLT.', 'TT....TT'],
      side: ['..hhhh....', '.hhhhhh...', '.aaSSES...', '.aSSSSSS..', '..SSSMS...', '..JJJN....', '..WkKW....', '..JkKJ....', '..WSSW....', '..LLTTTTTB', '..TTTTTTTB'],
    },
    reach: {
      front: ['.......S', '.......K', '..hhhh.K', '.hhhhhhK', '.SESSESK', '.SpSSpSK', '..SMMSK.', '.KJNNJK.', 'KKWWWWK.', 'KKJJJJ..', 'SSWWWW..', '.TLUULT.', 'TTTTTTTT', 'BB....BB'],
      back: ['.......S', '.......K', '..hhhh.K', '.hhhhhhK', '.aaaaaaK', '.aaaaaaK', '..SSSSK.', '.KQQQQK.', 'KKQQQQK.', 'KKJJJJ..', 'SSWWWW..', '.TLLLLT.', 'TT....TT'],
      side: ['........S.', '.......K..', '..hhhh.K..', '.hhhhhhK..', '.aaSSESK..', '.aSSSSSK..', '..SSSMK...', '..JJJK....', '..WkKW....', '..JkKJ....', '..WSSW....', '..LLTTTTTB', '..TTTTTTTB'],
    },
    lie: ['..hhhh..', '.hhhhhh.', '.SESSES.', '.SpSSpS.', '..SMMS..', '.KJNNJK.', 'KKWWWWKK', 'KKJJJJKK', 'SSWWWWSS', '..LUUL..', '.TTTTTT.', '.TT..TT.', '.TT..TT.', '.BB..BB.'],
  },
  small: {
    sit: {
      front: ['.hhh.', '.SSS.', 'KWWWK', 'SJJJS', 'TLLLT', 'B...B'],
      back: ['.hhh.', '.aaa.', 'KQQQK', 'SJJJS', 'TLLLT'],
      side: ['.hhh..', '.aSS..', '.WKW..', '.JSJ..', '.LTTTB'],
    },
    reach: {
      front: ['....S', '.hhhK', '.SSSK', 'KWWW.', 'SJJJ.', 'TLLLT', 'B...B'],
      back: ['....S', '.hhhK', '.aaaK', 'KQQQ.', 'SJJJ.', 'TLLLT'],
      side: ['....S.', '.hhhK.', '.aSSK.', '.WKW..', '.JSJ..', '.LTTTB'],
    },
    lie: ['.hhh.', '.SSS.', 'KWWWK', 'SJJJS', '.LLL.', '.T.T.', '.T.T.', '.B.B.'],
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
  const key = `${look.team}|${look.id}|${look.captain ? 1 : 0}`;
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
  const key = `${look.team}|${look.id}|${look.captain ? 1 : 0}`;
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
 * The pool of blood round a fallen man, painted flat on her deck in her own
 * frame at `art` pixels a unit (so it turns with her), `t` (0 to 1) of the way
 * to its full size `size` pixels across: an irregular blot outlined in the
 * darkest red, splashes thrown out round it, and a glint, upper left. `onDeck`
 * says whether a point in her frame is on her deck: the blood stops at her
 * bulwarks. { cv, w, h }, the man at the middle.
 */
export function bloodPool(seed, t, size, art, at, onDeck) {
  const grow = Math.min(1, 0.3 + t * 0.7);
  const rx = Math.max(1.5, size * 0.55 * grow);
  const ry = rx * 0.6;
  const reach = Math.ceil(size * 0.8);
  const w = reach * 2 + 2;
  const h = reach * 2 + 2;
  const pix = new Uint32Array(w * h);
  const cx = w / 2;
  const cy = h / 2;
  const deck = (x, y) => onDeck(at.x + (x + 0.5 - cx) / art, at.y + (y + 0.5 - cy) / art);
  const inside = (x, y) => {
    const dx = (x + 0.5 - cx) / rx;
    const dy = (y + 0.5 - cy) / ry;
    const a = Math.atan2(dy, dx);
    const wob = 1 + 0.14 * Math.sin(a * 3 + seed) + 0.09 * Math.sin(a * 5 + seed * 2) + 0.06 * Math.sin(a * 8 + seed * 3);
    return dx * dx + dy * dy < wob * wob && deck(x, y);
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
      if (x >= 0 && y >= 0 && x < w && y < h && !pix[y * w + x] && deck(x, y)) pix[y * w + x] = big && ox + oy === 0 ? mid : dark;
    }
  }
  if (rx >= 4) {
    const gx = Math.round(cx - rx * 0.45);
    const gy = Math.round(cy - ry * 0.4);
    for (let i = 0; i < Math.max(1, Math.round(rx / 4)); i++) if (pix[gy * w + gx + i] === mid) pix[gy * w + gx + i] = glint;
  }
  return { cv: canvasOf(pix, w, h), w, h };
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
