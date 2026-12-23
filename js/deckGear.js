// The kit of deck furniture: every piece of gear a ship may carry on her deck for looks, each drawn once here for any
// hull to use. A hull lists what she carries (`gear` in HULLS, config.js) and `deckAt` (sprites.js) paints it into her
// deck's picture. Only for the look of her: no rule reads it. How to draw a piece, and how one is let into the kit, is
// in SHIP-ART.md; `lab/gear.html` shows them all.
//
// A hull's list is of `[piece, x, y, options]`: `x` a share of her length from the middle of her lines, forward
// positive, `y` a share of her half-beam to starboard. Where two overlap, the first in the list lies on top. Options
// any piece takes: `turn`, quarter turns clockwise as seen from above. A piece may have options of its own.

import { ART_UNIT as U, hash } from './pixels.js';

/** How dark the deck is on the side of a piece away from the sun, and how far in from her rail that shadow is painted. */
const SHADOW = Object.freeze(['wood', 1]);
const SHADOW_IN = 0.85;

// ---------------------------------------------------------------- shading, shared by the pieces

/** A tone for the pixel (a, b) of a box `w` by `h`: `lit` on the edges facing the sun (s, t), `dark` on those away, else null. */
function edge(a, b, w, h, s, t, lit, dark) {
  let lean = null;
  const see = (v) => { if (lean === null || Math.abs(v) > Math.abs(lean)) lean = v; };
  if (a === 0) see(-s);
  if (a === w - 1) see(s);
  if (b === 0) see(-t);
  if (b === h - 1) see(t);
  return lean === null ? null : lean > 0 ? lit : dark;
}

/** Whether pixel (a, b) of a box `w` by `h` is one of its four corners, left off to round it. */
const corner = (a, b, w, h) => (a === 0 || a === w - 1) && (b === 0 || b === h - 1);

/** A spar or roll `h` pixels across, its length lying along a: 1 on its sunward side, -1 on the other, 0 between. */
const roll = (b, h, t) => Math.sign(Math.round(((2 * b + 1) / h - 1) * t * 1.6));

// ---------------------------------------------------------------- the pieces
//
// Each has `about`, what it is; `trial` while the owner hasn't yet passed it; and either
//   `px: [w, h]` and `at(a, b, s, t, o)`: a piece drawn to the pixel, (a, b) its pixel from its after port corner, which
//     is how a new piece should be made: it comes out the same wherever it's put; or
//   `box(o)` -> [x0, x1, y0, y1], the room it takes about its place in units, and `paint(p)`, for one that must know
//     where it lies: `p` has `x`, `y` from its place, `s`, `t` toward the sun, `i`, `j` the picture's pixel, `lx`, `ly`
//     in her own frame, `hw` her half-breadth there, `len` her length and `o` its options.
// Both return [ramp, tone] of palette.js, or null where the deck shows. `s` is toward the sun fore and aft and `t`
// athwartships. `over` marks a piece that hangs over her side, and `lies` where the rest of it lies on her deck.

/** The sunward side of something round, `r` across: how square on to the sun (x, y) from its middle lies. */
const facing = (p, r) => (p.x * p.s + p.y * p.t) / r;

/** A round tub of the catch or a box of it: fish, silver, one here and there catching the light. */
const fish = (p, k) => ['white', hash(p.i, p.j, k) < 0.3 ? 5 : (p.i + p.j) % 2 ? 3 : 2];

/** A beam trawl's shape: her rail to the beam `inboard`, the beam's and trawl heads' breadth, how far the net drapes, its loops and corks. */
const TRAWL = Object.freeze({ beam: 0.3, inboard: 0.75, head: 0.5, drape: 0.8, loop: 1.6, cork: 0.8 });
/** The cod end's half-lengths. */
const HEAP = Object.freeze({ rx: 1.3, ry: 0.9 });
/** A lobster pot's length and breadth, and the gap between two. */
const POT = Object.freeze({ w: 1.65, h: 1.2, gap: 0.15 });

/**
 * A dead sperm whale lying on its side, drawn to the pixel along a `spine` ([a, b] in pixels of its box, snout first,
 * tail last), `half` its half-breadth at its thickest, `belly` the side its belly lies to (1 to the right of its way
 * from snout to tail, -1 to the left): `at` for a piece of the kit. Which part of it each pixel shows, and how it slopes
 * there, are worked out once; only its light changes with the sun.
 */
function whale({ px: [w, h], spine, half, belly }) {
  let map = null;
  const lay = () => {
    // Its backbone as a run of short steps, a smooth curve through the points given.
    const line = [];
    const P = [spine[0], ...spine, spine[spine.length - 1]];
    for (let k = 1; k < P.length - 2; k++) {
      for (let n = 0; n < 24; n++) {
        const u = n / 24;
        line.push([0, 1].map((c) => 0.5 * (2 * P[k][c] + (P[k + 1][c] - P[k - 1][c]) * u
          + (2 * P[k - 1][c] - 5 * P[k][c] + 4 * P[k + 1][c] - P[k + 2][c]) * u * u
          + (3 * P[k][c] - P[k - 1][c] - 3 * P[k + 1][c] + P[k + 2][c]) * u ** 3)));
      }
    }
    line.push(spine[spine.length - 1]);
    const far = [0];
    for (let k = 1; k < line.length; k++) far.push(far[k - 1] + Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]));
    const long = far[far.length - 1];
    // Which way it runs at the tail, its flukes spread across that.
    const [q, z] = [line[line.length - 7], line[line.length - 1]];
    const run = Math.hypot(z[0] - q[0], z[1] - q[1]);
    const [tx, ty] = [(z[0] - q[0]) / run, (z[1] - q[1]) / run];
    map = new Array(w * h).fill(null);
    for (let b = 0; b < h; b++) {
      for (let a = 0; a < w; a++) {
        const along = (a + 0.5 - z[0]) * tx + (b + 0.5 - z[1]) * ty;
        const across = Math.abs((a + 0.5 - z[0]) * -ty + (b + 0.5 - z[1]) * tx);
        const lead = 0.8 * across - 2.2; // the flukes' leading edges, swept back, and the notch between them behind
        const trail = 5.4 + 0.22 * across - (across < 1.6 ? 2.6 : 0);
        if (along > lead && along < trail) {
          map[b * w + a] = { part: along - lead < 1.2 ? 'edge' : 'fluke', nx: -tx, ny: -ty };
          continue;
        }
        let near = Infinity;
        let k = 0;
        line.forEach(([x, y], n) => { const d = Math.hypot(a + 0.5 - x, b + 0.5 - y); if (d < near) { near = d; k = n; } });
        const [p0, p1] = [line[Math.max(0, k - 2)], line[Math.min(line.length - 1, k + 2)]];
        const step = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        const [dx, dy] = [(p1[0] - p0[0]) / step, (p1[1] - p0[1]) / step];
        const [rx, ry] = [a + 0.5 - line[k][0], b + 0.5 - line[k][1]];
        const s = (far[k] + (k === 0 ? rx * dx + ry * dy : 0)) / long;
        if (k === line.length - 1 || s < 0) continue;
        const v = (rx * -dy + ry * dx) * belly; // across it, toward its belly
        // Blunt and square at the snout, thick to beyond the flipper, then a long taper to the small of its tail.
        const girth = half * (s < 0.06 ? 0.8 + 0.2 * Math.sqrt(s / 0.06) : s < 0.42 ? 1 : 1 - 0.8 * ((s - 0.42) / 0.58) ** 1.15);
        const jaw = s > 0.05 && s < 0.27; // its long thin jaw, hung a little open under its great head
        const low = jaw ? girth * 0.95 : s <= 0.05 ? girth * 0.5 : girth;
        if (v > low || v < -girth) continue;
        const e = v / girth;
        let part = e > 0.42 && s > 0.27 && s < 0.86 ? 'belly' : 'back';
        if (jaw) part = e > 0.68 ? 'jaw' : e > 0.4 ? 'mouth' : 'back';
        const flip = (s - 0.33) * long; // the flipper laid back along its flank
        if (flip > 0 && flip < 8 && Math.abs(v - (0.12 * half + 0.35 * flip)) < 1.7 - 0.12 * flip) part = 'flipper';
        if (Math.abs(s - 0.285) * long < 0.75 && Math.abs(e - 0.18) * girth < 0.75) part = 'eye';
        map[b * w + a] = { part, e, nx: -dy * belly * e, ny: dx * belly * e, s };
      }
    }
  };
  return (a, b, s, t) => {
    if (!map) lay();
    const m = map[b * w + a];
    if (!m) return null;
    const lit = m.nx * s + m.ny * t;
    const tone = lit > 0.55 ? 2 : lit > -0.45 ? 1 : 0;
    switch (m.part) {
      case 'eye': return ['white', 5];
      case 'mouth': return ['ink', 0];
      case 'jaw': return ['white', (a + b) % 3 ? 3 : 5];
      case 'belly': return ['white', lit > 0.3 ? 4 : lit > -0.6 ? 3 : 2];
      case 'flipper': return ['iron', 0];
      case 'edge': return ['iron', lit > 0 ? 3 : 0];
      case 'fluke': return ['iron', 1];
      default: return ['iron', lit > 0.8 ? 3 : tone];
    }
  };
}

/** The whale laid along her side, its tail bent outboard over her rail. `lies` is where its body lies on her deck, in pixels of its box. */
const WHALE = Object.freeze({ px: [60, 33], spine: [[59, 6.5], [43, 6.5], [27, 7], [17, 11.5], [13, 22]], half: 6, belly: -1, lies: [20, 60, 0, 13] });

export const PIECES = Object.freeze({
  whale: {
    about: 'A dead sperm whale along her starboard side, its flukes hung out over her rail (`turn` it twice for her port side)',
    over: true,
    px: WHALE.px,
    lies: WHALE.lies,
    at: whale(WHALE),
  },

  tryworks: {
    about: 'Try-works: a brick furnace with two iron pots set in it, one with its lid on, where a whaler boils her blubber down to oil',
    trial: true,
    px: [17, 11],
    at(a, b, s, t) {
      for (const x of [4, 12]) {
        const r = Math.hypot(a - x, b - 5);
        if (r > 3.3) continue;
        if (r > 2.5) return ['iron', (a - x) * s + (b - 5) * t > 1 ? 3 : 1]; // the pot's rim
        if (x === 4) return ['wood', a === x ? 6 : b % 2 ? 4 : 5]; // one with its lid on, a batten across it (two open looked like eyes)
        return hash(a, b, 41) < 0.3 ? ['canvas', 3] : ['gold', (a + b) % 3 ? 1 : 0]; // the oil, pieces of blubber afloat in it
      }
      const rim = edge(a, b, 17, 11, s, t, 4, 0);
      if (rim !== null) return ['tan', rim];
      if (b % 3 === 0 || (a + (Math.floor(b / 3) % 2) * 2) % 5 === 0) return ['canvas', 0]; // the mortar between its bricks
      return ['tan', hash(a, b, 43) < 0.25 ? 3 : 2];
    },
  },

  trawl: {
    about: 'A beam trawl along her starboard rail, a share of her length `long`, its net hung over her side',
    over: true,
    box: (o, len) => [-o.long * len / 2 - TRAWL.head, o.long * len / 2 + TRAWL.head, null, null],
    paint({ i, j, x, ly, s, t, hw, len, o }) {
      const T = TRAWL;
      const x0 = -o.long * len / 2;
      const x1 = -x0;
      const mesh = (i + j) % 3 === 0 || (i - j + 3000) % 3 === 0;
      // The trawl heads, iron frames at the ends of the beam, standing out across her rail.
      const inner = hw - T.inboard - T.beam;
      for (const hx of [x0 - T.head / 2, x1 + T.head / 2]) {
        if (Math.abs(x - hx) < T.head / 2 && ly > inner - 0.35 && ly < hw + 0.6) {
          const rim = Math.abs(x - hx) > T.head / 2 - 0.2 || ly < inner - 0.15 || ly > hw + 0.4;
          if (!rim) return ['iron', 0];
          return ['iron', (x - hx) * s + 0.3 * t > 0 ? 3 : 1];
        }
      }
      if (x <= x0 || x >= x1) return null;
      // The beam itself, a long round spar inboard of her rail, lit along its sunward side.
      if (ly > inner && ly < inner + T.beam) {
        const u = (ly - inner) / T.beam - 0.5;
        return ['wood', u * t > 0.15 ? 5 : u * t < -0.15 ? 1 : 3];
      }
      // Its net, hung from the beam over her rail in loops, the floats along its hem.
      const out = hw + T.drape * (0.3 + 0.7 * Math.abs(Math.sin((Math.PI * (x - x0)) / T.loop)));
      if (ly < inner + T.beam || ly >= out) return null;
      if (out - ly < 0.22) return (x - x0) % T.cork < 0.3 ? ['wood', 6] : ['tan', 1];
      return mesh ? ['tan', ly > hw ? 2 : t > 0 ? 4 : 3] : null; // the sea, her rail and her deck through the mesh
    },
  },

  net: {
    about: 'A net thrown down in a heap, in folds, a float caught here and there among them',
    box: () => [-HEAP.rx, HEAP.rx, -HEAP.ry, HEAP.ry],
    paint({ i, j, x, y, lx, ly, s, t }) {
      const ex = x / HEAP.rx;
      const ey = y / HEAP.ry;
      const a = Math.atan2(ey, ex);
      const rim = 1 + 0.16 * Math.sin(3 * a + 0.7) + 0.1 * Math.sin(5 * a + 2); // thrown down anyhow, not coiled
      const r = (ex * ex + ey * ey) / (rim * rim);
      if (r >= 1) return null;
      if (hash(i, j, 91) < 0.06) return ['wood', 6];
      // Its folds lit on their sunward sides, the heap's as a whole too, dark in the creases.
      const mesh = (i + j) % 3 === 0 || (i - j + 3000) % 3 === 0;
      const fold = Math.sin(lx * 4.2 + ly * 2.6 + 1.5 * Math.sin(ly * 3));
      const lit = (ex * s + ey * t) * 0.8 * Math.sqrt(1 - r) + 0.45 * fold;
      if (r > 0.82) return ['tan', mesh ? 1 : 0];
      if (!mesh) return ['tan', fold < -0.6 ? 0 : 1];
      return ['tan', lit > 0.3 ? 4 : lit > -0.15 ? 3 : 2];
    },
  },

  pots: {
    about: 'Lobster pots, a stack `cols` fore and aft by `rows` across, to port and aft of its place',
    box: ({ cols = 2, rows = 2 }) => [-cols * (POT.w + POT.gap) + POT.gap, 0, -rows * (POT.h + POT.gap) + POT.gap, 0],
    paint({ x, y, s, t, o: { cols = 2, rows = 2 } }) {
      // Rounded creels on wooden bases, their hoops pale across them, the net between, and the eye they're baited through.
      const px = -x;
      const py = -y;
      if (px < 0 || py < 0) return null;
      const col = Math.floor(px / (POT.w + POT.gap));
      const row = Math.floor(py / (POT.h + POT.gap));
      const u = px - col * (POT.w + POT.gap);
      const v = py - row * (POT.h + POT.gap);
      if (col >= cols || row >= rows || u >= POT.w || v >= POT.h) return null;
      const pi = Math.floor(u * U);
      const pj = Math.floor(v * U);
      const ni = Math.floor(POT.w * U) - 1;
      const nj = Math.floor(POT.h * U) - 1;
      const endI = pi === 0 || pi >= ni;
      const endJ = pj === 0 || pj >= nj;
      if (endI && endJ) return null; // its corners rounded off
      if (endJ) return ['wood', (pj === 0 ? -t : t) > 0.3 ? 3 : 1]; // the base boards, either side
      if (endI) return ['wood', 2]; // its ends, boarded
      if (pi === ni / 2 && (pj === Math.floor(nj / 2) || pj === Math.ceil(nj / 2))) return ['ink', 0];
      if (pi % 2) return ['wood', (pj < nj / 2) === (t < 0) ? 6 : 4];
      return ['tan', pj === 1 || pj === nj - 1 ? 1 : 3];
    },
  },

  buoy: {
    about: 'A marker buoy, red with a white band',
    box: () => [-0.42, 0.42, -0.42, 0.42],
    paint(p) {
      if (Math.hypot(p.x, p.y) >= 0.42) return null;
      const lit = facing(p, 0.42);
      return Math.abs(p.x) < 0.12 ? ['white', lit > 0 ? 5 : 3] : ['red', lit > 0.3 ? 3 : lit < -0.3 ? 1 : 2];
    },
  },

  coil: {
    about: 'A rope coiled down flat',
    box: () => [-0.7, 0.7, -0.7, 0.7],
    paint(p) {
      // Rings of hemp, lit on the sunward side, the dark of the deck at its heart.
      const r = Math.hypot(p.x, p.y);
      if (r >= 0.7) return null;
      if (r < 0.15) return ['wood', 1];
      return ['canvas', Math.floor(r * U) % 2 ? (facing(p, r) > 0.3 ? 2 : 1) : 0];
    },
  },

  capstan: {
    about: 'A capstan: its drum, an iron cap, and four bars across it to heave round on',
    box: () => [-0.65, 0.65, -0.65, 0.65],
    paint(p) {
      const r = Math.hypot(p.x, p.y);
      if (r >= 0.65) return null;
      const lit = facing(p, 1) > 0;
      if (r < 0.17) return ['iron', lit ? 4 : 2];
      if (r < 0.4) return ['wood', r > 0.28 ? 0 : lit ? 3 : 1];
      if (Math.min(Math.abs(p.x - p.y), Math.abs(p.x + p.y)) < 0.13) return ['wood', (p.x + p.y) * p.s > 0 ? 5 : 1];
      return null;
    },
  },

  fishbox: {
    about: 'A box of boards, full of fish',
    box: () => [-0.525, 0.525, -0.475, 0.475],
    paint(p) {
      const [dx, dy] = [Math.abs(p.x), Math.abs(p.y)];
      if (dx > 0.525 || dy > 0.475) return null;
      if (dx > 0.525 - 0.18 || dy > 0.475 - 0.18) return ['wood', facing(p, 1) > 0 ? 5 : 0];
      return fish(p, 95);
    },
  },

  basket: {
    about: 'A wicker basket of fish',
    box: () => [-0.65, 0.65, -0.65, 0.65],
    paint(p) {
      const r = Math.hypot(p.x, p.y);
      if (r > 0.65) return null;
      return r > 0.45 ? ['wood', facing(p, 1) > 0 ? 2 : 1] : fish(p, 93);
    },
  },

  cask: {
    about: 'A cask of water, beef or beer, standing on end, or with `blubber`, its head off and packed with that',
    px: [7, 7],
    at(a, b, s, t, o) {
      const x = a - 3;
      const y = b - 3;
      const r = Math.hypot(x, y);
      if (r > 3.3) return null;
      if (r > 2.5) return ['wood', x * s + y * t > 0.8 ? 6 : x * s + y * t < -0.8 ? 0 : 3]; // the ends of its staves
      if (r > 1.9) return ['iron', 1]; // its hoop, driven down inside the rim
      if (o.blubber) return (a + 2 * b) % 4 === 0 ? ['skin', 4] : ['canvas', x * s + y * t < -0.8 ? 2 : 3]; // slabs of it, white and a little pink
      return ['wood', y === 0 ? 1 : 2]; // the boards of its head, darker than the deck's
    },
  },

  tarpaulin: {
    about: 'Cargo or stores under a canvas cover, roped down',
    px: [17, 11],
    at(a, b, s, t) {
      if (corner(a, b, 17, 11)) return null;
      const rim = edge(a, b, 17, 11, s, t, 2, 0);
      if (a === 4 || a === 12 || (b === 5 && a > 4 && a < 12)) return ['wood', rim === 0 ? 0 : 1]; // its lashings
      if (rim !== null) return ['canvas', rim];
      // Bulging over what's under it: bright toward the sun, a fold or two where it's drawn in at the lashings.
      const lit = ((a - 8) / 8) * s + ((b - 5) / 5) * t;
      const tuck = a === 3 || a === 5 || a === 11 || a === 13;
      return ['canvas', Math.max(0, (lit > 0.35 ? 3 : lit > -0.45 ? 2 : 1) - (tuck ? 1 : 0))];
    },
  },

  coop: {
    about: 'A hen coop, the hens looking out between the bars',
    px: [13, 7],
    at(a, b, s, t) {
      const rim = edge(a, b, 13, 7, s, t, 5, 1);
      if (rim !== null) return ['wood', rim];
      if (a % 3 === 0) return ['wood', 4]; // the bars
      const hen = Math.floor(a / 3); // one to a space between bars, the third space empty
      if (hen !== 2 && b === (hen % 2 ? 2 : 4)) return a % 3 === 1 ? ['white', 5] : ['red', 2];
      if (hen !== 2 && b === (hen % 2 ? 3 : 5)) return ['white', a % 3 === 1 ? 4 : 5];
      return ['ink', 0];
    },
  },

  spars: {
    about: 'Spare spars, lashed together',
    px: [35, 8],
    at(a, b, s, t) {
      const which = b < 3 ? 0 : b < 6 ? 1 : 2; // two topmasts and a boom, not all of a length
      const [from, to] = [[0, 32], [2, 35], [5, 30]][which];
      if (a < from || a >= to) return null;
      if (a === 8 || a === 9 || a === 25 || a === 26) return ['canvas', a % 2 ? 1 : 2]; // the lashings
      if (a === from || a === to - 1) return ['wood', 6]; // sawn ends
      const h = which === 2 ? 2 : 3;
      return ['wood', [1, 2, 4][1 + roll(b - which * 3, h, t)]];
    },
  },
});

// ---------------------------------------------------------------- laying them out

/** Each plan's gear, laid out on her once: her pieces, their places, and the room each takes. */
const LAID = new WeakMap();

/** Her gear laid out. Kept by her plan, not by the list, which every length of a hull shares. */
function laid(P) {
  let list = LAID.get(P);
  if (list) return list;
  const L = P.lines;
  const len = L.stem - L.stern;
  const mid = (L.stem + L.stern) / 2;
  list = P.gear.map(([name, x, y, o = {}]) => {
    const piece = PIECES[name];
    if (!piece) throw new Error(`No such piece of deck gear: ${name}`);
    const at = { name, piece, o, len, x: mid + x * len, y: y * L.beam, turn: (((o.turn ?? 0) % 4) + 4) % 4 };
    if (piece.px) {
      const [w, h] = at.turn % 2 ? [piece.px[1], piece.px[0]] : piece.px;
      // Her picture's pixels run from her middle, so a piece set on them is never cut through one.
      Object.assign(at, { w, h, a0: Math.round(at.x * U - w / 2), b0: Math.round(at.y * U - h / 2) });
      at.box = [at.a0 / U, (at.a0 + w) / U, at.b0 / U, (at.b0 + h) / U];
    } else {
      const [x0, x1, y0, y1] = piece.box(o, len);
      at.box = y0 === null ? [at.x + x0, at.x + x1, null, null] : [at.x + x0, at.x + x1, at.y + y0, at.y + y1];
    }
    return at;
  });
  LAID.set(P, list);
  return list;
}

/** What a piece drawn to the pixel shows at (a, b) of its turned box, the sun toward (sx, sy) in her frame. */
function turned(g, a, b, sx, sy) {
  const [w, h] = g.piece.px;
  if (g.turn === 0) return g.piece.at(a, b, sx, sy, g.o);
  if (g.turn === 1) return g.piece.at(b, h - 1 - a, sy, -sx, g.o);
  if (g.turn === 2) return g.piece.at(w - 1 - a, h - 1 - b, -sx, -sy, g.o);
  return g.piece.at(w - 1 - b, a, -sy, sx, g.o);
}

/**
 * What of her gear shows at pixel (i, j) of her picture, (lx, ly) in her own frame, the sun toward (sx, sy) and `hw`
 * her half-breadth there: [ramp, tone], or null. A piece drawn to the pixel throws a pixel's shadow away from the sun.
 */
export function gearAt(P, i, j, lx, ly, sx, sy, hw) {
  const list = laid(P);
  const a = Math.floor(lx * U);
  const b = Math.floor(ly * U);
  for (const g of list) {
    if (g.piece.px) {
      const u = a - g.a0;
      const v = b - g.b0;
      if (u < 0 || v < 0 || u >= g.w || v >= g.h || (!g.piece.over && Math.abs(ly) > hw)) continue;
      const m = turned(g, u, v, sx, sy);
      if (m) return m;
    } else {
      const m = g.piece.paint({ i, j, x: lx - g.x, y: ly - g.y, lx, ly, s: sx, t: sy, hw, len: g.len, o: g.o });
      if (m) return m;
    }
  }
  if (hw - Math.abs(ly) < SHADOW_IN) return null;
  const da = Math.round(sx);
  const db = Math.round(sy);
  for (const g of list) {
    if (!g.piece.px) continue;
    const u = a + da - g.a0;
    const v = b + db - g.b0;
    if (u >= 0 && v >= 0 && u < g.w && v < g.h && turned(g, u, v, sx, sy)) return SHADOW;
  }
  return null;
}

/** Where a piece's body lies on her deck (`lies`, in pixels of its own box), turned as it's laid: [x0, x1, y0, y1] in her frame. */
function bodyOf(g) {
  const [w, h] = g.piece.px;
  let [a0, a1, b0, b1] = g.piece.lies;
  if (g.turn === 1) [a0, a1, b0, b1] = [h - b1, h - b0, a0, a1];
  else if (g.turn === 2) [a0, a1, b0, b1] = [w - a1, w - a0, h - b1, h - b0];
  else if (g.turn === 3) [a0, a1, b0, b1] = [b0, b1, w - a1, w - a0];
  return [(g.a0 + a0) / U, (g.a0 + a1) / U, (g.b0 + b0) / U, (g.b0 + b1) / U];
}

/** The room each piece of her gear takes, for the builder's trials: `{ name, x, y, l, w }` in her own frame, only what lies on her deck (`lies`) of one that hangs over her side. */
export function gearBoxes(P) {
  if (!P.gear?.length) return [];
  return laid(P).filter((g) => !g.piece.over || g.piece.lies).map((g) => [g.name, g.piece.lies ? bodyOf(g) : g.box]).map(([name, [x0, x1, y0, y1]]) => ({ name, x: (x0 + x1) / 2, y: (y0 + y1) / 2, l: x1 - x0, w: y1 - y0 }));
}
