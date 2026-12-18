// The buttons' pictures, in pixels like the map: brass lit from the upper
// left for the ship's gear (the speaking trumpet, the telescope, the sound and
// restart buttons), dark iron for the shot. Each is painted once into an SVG
// of square cells, drawn crisp at a whole number of screen pixels a cell.

/** Brass, dark to light, and the dark line round it, as on the speaking trumpet. */
const BRASS = { out: '#3a2300', deep: '#7a4a00', shade: '#c27a0e', body: '#f0a21c', lit: '#fff0a8' };
/** Iron shot, its dark line, its shaded side and the gleam on it. */
const IRON = { out: '#0c0f12', dark: '#262b30', body: '#3a4148', lit: '#5a636b', shine: '#c9d3db' };
const CREAM = '#e8e0c8';
const RED = { body: '#e0453a', dark: '#8a2a2a' };

/**
 * Paint a picture `W` by `H` cells from layers, each a function of a cell
 * (x, y) giving its colour or null; a later layer lies over an earlier one.
 */
function paint(W, H, ...layers) {
  const rects = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let col = null;
      for (const at of layers) col = at(x, y) ?? col;
      if (col) rects.push(`<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${col}"/>`);
    }
  }
  return `<svg viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">${rects.join('')}</svg>`;
}

/**
 * A solid shape in brass: `inside(x, y)` says which cells it covers. Its rim
 * is drawn dark; within, the cells along its top catch the light, those below
 * `mid` lie in shade, and `deep(x, y)` marks any darker band or mouth.
 */
function brass(inside, { mid = Infinity, deep = () => false } = {}) {
  return (x, y) => {
    if (!inside(x, y)) return null;
    if (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)) return BRASS.out;
    if (deep(x, y)) return BRASS.deep;
    if (!inside(x, y - 2)) return BRASS.lit;
    return y > mid ? BRASS.shade : BRASS.body;
  };
}

/** A round shot of radius `r` at (cx, cy): dark rim, shaded to the lower right, a gleam at the upper left. */
function ball(cx, cy, r) {
  const inside = (x, y) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r;
  return (x, y) => {
    if (!inside(x, y)) return null;
    if (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)) return IRON.out;
    const dx = x + 0.5 - cx;
    const dy = y + 0.5 - cy;
    if (Math.hypot(dx + r * 0.38, dy + r * 0.38) < Math.max(0.75, r * 0.26)) return IRON.shine;
    if (Math.hypot(dx + r * 0.3, dy + r * 0.3) < r * 0.5) return IRON.lit;
    return dx + dy > r * 0.55 ? IRON.dark : IRON.body;
  };
}

/** Cells listed as [x, y] pairs, all in one colour. */
function cells(list, col) {
  const set = new Set(list.map(([x, y]) => `${x},${y}`));
  return (x, y) => (set.has(`${x},${y}`) ? col : null);
}

/** The speaking trumpet (crew orders): its mouthpiece at the left, the bell to the right, on a lanyard. */
export const TRUMPET = (() => {
  const W = 16;
  const mid = 5.5;
  // Half the width of the horn at each column: the mouthpiece, the long tube, then the flare of the bell.
  const half = (x) => (x === 0 ? 2.6 : x < 6 ? 1.6 : 1.6 + ((x - 5) / 10) ** 1.6 * 4.1);
  const inside = (x, y) => x >= 0 && x < W && Math.abs(y + 0.5 - mid - 0.5) <= half(x);
  const lanyard = cells([[3, 8], [4, 9], [5, 10], [6, 10], [7, 10], [8, 9]], CREAM);
  return paint(W, 12, brass(inside, { mid: mid + 0.5, deep: (x) => x === W - 1 }), lanyard);
})();

/** The telescope: a brass glass drawn out in three lengths, the eyepiece at the lower left. */
export const TELESCOPE = (() => {
  const ax = 2.6;
  const ay = 13.4;
  const len = Math.hypot(10.6, 10.6);
  const ux = 10.6 / len;
  const uy = -10.6 / len;
  // Each length a little wider than the last; t runs 0 at the eyepiece to 1 at the object glass.
  const r = (t) => (t < 0.3 ? 1.75 : t < 0.6 ? 2.35 : 3.05);
  const along = (x, y) => ((x + 0.5 - ax) * ux + (y + 0.5 - ay) * uy) / len;
  const across = (x, y) => (x + 0.5 - ax) * -uy + (y + 0.5 - ay) * ux;
  const inside = (x, y) => {
    const t = along(x, y);
    return t > -0.06 && t < 1.06 && Math.abs(across(x, y)) <= r(t);
  };
  // The brass bands where one length slides into the next, and the object glass.
  const deep = (x, y) => {
    const t = along(x, y);
    return Math.abs(t - 0.3) < 0.045 || Math.abs(t - 0.6) < 0.045;
  };
  const glass = (x, y) => (inside(x, y) && along(x, y) > 0.99 && inside(x + 1, y + 1) && inside(x - 1, y - 1) ? '#9fd8ff' : null);
  return paint(16, 16, brass(inside, { mid: 8, deep }), glass);
})();

/** The speaker of the sound button: a brass horn facing right, with (`on`) sound coming off it, or a red cross. */
function speaker(on) {
  const cy = 8;
  const inside = (x, y) => {
    const dy = Math.abs(y + 0.5 - cy);
    return (x >= 1 && x <= 4 && dy <= 2.6) || (x >= 4 && x <= 8 && dy <= 2.6 + (x - 4) * 1.1);
  };
  const horn = brass(inside, { mid: cy, deep: (x) => x === 8 });
  const waves = (x, y) => {
    const dx = x + 0.5 - 6;
    const dy = y + 0.5 - cy;
    const d = Math.hypot(dx, dy);
    const ang = Math.abs(Math.atan2(dy, dx));
    return dx > 0 && ang < 0.85 && ((d > 4.3 && d < 5.4) || (d > 7 && d < 8.1)) ? CREAM : null;
  };
  const cross = (x, y) => {
    const dx = x - 12.5;
    const dy = y + 0.5 - cy;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) return null;
    if (Math.abs(Math.abs(dx) - Math.abs(dy)) < 0.5) return RED.body;
    return Math.abs(Math.abs(dx) - Math.abs(dy) + 1) < 0.5 && dy > -3 ? RED.dark : null;
  };
  return paint(16, 16, horn, on ? waves : cross);
}
export const SOUND_ON = speaker(true);
export const SOUND_OFF = speaker(false);

/** Restart: a brass arrow bent round on itself, its head at the top pointing on round. */
export const RESTART = (() => {
  const cx = 7.5;
  const cy = 9;
  const ring = (x, y) => {
    const dx = x + 0.5 - cx;
    const dy = y + 0.5 - cy;
    const d = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx) * 180 / Math.PI; // 0 to the right, -90 straight up
    return d >= 3 && d <= 6.1 && !(a > -95 && a < 5);
  };
  // The arrowhead: its back across the top of the ring, its point to the right.
  const head = (x, y) => {
    const px = x + 0.5;
    const py = y + 0.5;
    if (px < 6.8 || px > 13.6) return false;
    return Math.abs(py - 4.5) <= (13.6 - px) * 0.62;
  };
  const inside = (x, y) => ring(x, y) || head(x, y);
  return paint(16, 16, brass(inside, { mid: 9 }));
})();

/** Each kind of shot, for the shot buttons: a round ball; two half-balls joined by a chain (for the rigging); a cluster of small balls (grape). */
export const SHOT_ICONS = {
  round: paint(16, 16, ball(8, 8, 6.6)),
  chain: (() => {
    const left = ball(5, 8, 4.8);
    const right = ball(11, 8, 4.8);
    // Only the outer half of each ball, its flat face toward the chain.
    const half = (at, keep) => (x, y) => (keep(x) ? at(x, y) : null);
    const faces = (x, y) => ((x === 4 || x === 11) && left(4, y) === null && right(11, y) === null ? null : (x === 4 || x === 11) && Math.abs(y + 0.5 - 8) < 4.5 ? IRON.out : null);
    // Two links between them, one seen flat and one edge on.
    const link = cells([[6, 6], [5, 7], [7, 7], [6, 8], [8, 7], [9, 7], [10, 7]], IRON.out);
    const gleam = cells([[6, 7]], IRON.shine);
    return paint(16, 16, half(left, (x) => x <= 4), half(right, (x) => x >= 11), faces, link, gleam);
  })(),
  grape: paint(16, 16, ...[[5, 4.5], [11, 4.5], [3.5, 9], [12.5, 9], [8, 8], [5.5, 12.5], [10.5, 12.5]].map(([x, y]) => ball(x, y, 3.1))),
};
