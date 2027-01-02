// The buttons' pictures, in pixels like the map: brass lit from the upper
// left for the ship's gear (the speaking trumpet, the telescope, the settings,
// sound, full screen and restart), dark iron for the shot, and for the repairs on the
// condition panel the sea coming in, a pump and a sail. Each is painted once
// into an SVG of square cells, drawn crisp at a whole number of screen pixels a cell.

/** Brass, dark to light, and the dark line round it, as on the speaking trumpet. */
const BRASS = { out: '#3a2300', deep: '#7a4a00', shade: '#c27a0e', body: '#f0a21c', lit: '#fff0a8' };
/** Iron shot, its dark line, its shaded side and the gleam on it. */
const IRON = { out: '#0c0f12', dark: '#262b30', body: '#3a4148', lit: '#5a636b', shine: '#c9d3db' };
/** Sea water, timber and canvas, in the same five tones. */
const WATER = { out: '#0b3a66', deep: '#1f6fc0', shade: '#2f86e0', body: '#5ab4ff', lit: '#cdeeff' };
const WOOD = { out: '#2a1608', deep: '#5a3414', shade: '#8a5426', body: '#b0743a', lit: '#e0a868' };
const CANVAS = { out: '#5a4a32', deep: '#b8a888', shade: '#d8ccae', body: '#f2ead4', lit: '#ffffff' };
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
 * A solid shape in brass (or the tones of `pal`): `inside(x, y)` says which
 * cells it covers. Its rim is drawn dark; within, the cells along its top
 * catch the light, those below `mid` (or `shade(x, y)`) lie in shade, and
 * `deep(x, y)` marks any darker band or mouth.
 */
function brass(inside, { mid = Infinity, deep = () => false, shade = (x, y) => y > mid } = {}, pal = BRASS) {
  return (x, y) => {
    if (!inside(x, y)) return null;
    if (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)) return pal.out;
    if (deep(x, y)) return pal.deep;
    if (!inside(x, y - 2)) return pal.lit;
    return shade(x, y) ? pal.shade : pal.body;
  };
}

/** Shot from the furnace: red at the rim, yellow hot within. */
const RED_HOT = { out: '#8c1a0c', dark: '#d8380f', body: '#f7701c', lit: '#ffae34', shine: '#fff3a8' };

/** A round shot of radius `r` at (cx, cy): dark rim, shaded to the lower right, a gleam at the upper left; of cold iron, or the tones of `pal`. */
function ball(cx, cy, r, pal = IRON) {
  const inside = (x, y) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r;
  return (x, y) => {
    if (!inside(x, y)) return null;
    if (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)) return pal.out;
    const dx = x + 0.5 - cx;
    const dy = y + 0.5 - cy;
    if (Math.hypot(dx + r * 0.38, dy + r * 0.38) < Math.max(0.75, r * 0.26)) return pal.shine;
    if (Math.hypot(dx + r * 0.3, dy + r * 0.3) < r * 0.5) return pal.lit;
    return dx + dy > r * 0.55 ? pal.dark : pal.body;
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

/** The speaker of the sound setting: a brass horn facing right, with (`on`) sound coming off it, or a red cross. */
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

/** The firing arcs setting: a brass gun pointing up, and the sweep of her fire above it, dotted and then plain at the edge of her reach. */
export const ARCS = (() => {
  const sweep = (x, y) => {
    const dx = x + 0.5 - 8;
    const dy = 15 - y - 0.5;
    const d = Math.hypot(dx, dy);
    if (Math.abs(Math.atan2(dx, dy)) > 0.72) return null;
    if (d > 12.2 && d < 14) return CREAM;
    return d > 9 && d < 10 && x % 2 ? CREAM : null; // (dotted, as an arc is while her guns load)
  };
  const gun = (x, y) => y >= 7 && Math.abs(x + 0.5 - 8) < (y < 9 || y > 12 ? 3 : 2);
  return paint(16, 16, sweep, brass(gun, { shade: (x) => x > 8 }));
})();

/** The water bars setting: the bar that floats over a ship, better than half full, and the ship under it in brass. */
export const WATER_BAR = (() => {
  const bar = (x, y) => {
    if (y < 1 || y > 6 || ((x === 0 || x === 15) && (y === 1 || y === 6))) return null;
    if (x === 0 || x === 15 || y === 1 || y === 6) return CREAM;
    return x > 9 ? WATER.out : y === 2 ? WATER.lit : WATER.body;
  };
  const hull = (x, y) => y >= 9 && y <= 14 && x >= 1 + (y - 9) * 0.5 && x <= 14 - (y - 9) * 0.7;
  return paint(16, 16, bar, brass(hull, { mid: 11 }));
})();

/** The settings: a brass cogwheel, drawn by hand so that each of its eight teeth stands clear at this size. */
export const COG = (() => {
  // A quarter of it, from the top left corner to its middle; the rest is the same turned over.
  const rows = [
    '......##',
    '......##',
    '..##..##',
    '..######',
    '...#####',
    '...#####',
    '########',
    '########',
  ];
  const fold = (n) => (n < 8 ? n : 15 - n);
  const inside = (x, y) => rows[fold(y)]?.[fold(x)] === '#';
  const hub = (x, y) => {
    const d = Math.hypot(x + 0.5 - 8, y + 0.5 - 8);
    return d < 2.3 ? BRASS.out : null;
  };
  return paint(16, 16, (x, y) => {
    if (!inside(x, y)) return null;
    // Lit along its upper left edges, in shade along its lower right ones.
    if (!inside(x, y - 1) || !inside(x - 1, y)) return BRASS.lit;
    if (!inside(x, y + 1) || !inside(x + 1, y)) return BRASS.deep;
    return x + y > 17 ? BRASS.shade : BRASS.body;
  }, hub);
})();

/** Full screen: the four brass corners of a frame, drawn out to the edges. */
export const FULL_SCREEN = (() => {
  const inside = (x, y) => {
    const dx = Math.abs(x + 0.5 - 8);
    const dy = Math.abs(y + 0.5 - 8);
    return dx < 7.5 && dy < 7.5 && dx > 2 && dy > 2 && (dx > 4 || dy > 4);
  };
  return paint(16, 16, brass(inside, { mid: 8 }));
})();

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

/** Each kind of shot, for the shot buttons: a round ball; two half-balls joined by a chain (for the rigging); a cluster of small balls (grape); a mortar's shell with its fuse alight. */
export const SHOT_ICONS = {
  round: paint(16, 16, ball(8, 8, 6.6)),
  hot: paint(16, 16, ball(8, 8, 6.6, RED_HOT)),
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
  shell: paint(16, 16, ball(7, 9.5, 6), cells([[10, 4], [11, 3]], WOOD.lit), cells([[12, 2], [13, 1], [13, 3]], '#ffb43c'), cells([[12, 1], [14, 2]], '#fff38a')),
  grape: paint(16, 16, ...[[5, 4.5], [11, 4.5], [3.5, 9], [12.5, 9], [8, 8], [5.5, 12.5], [10.5, 12.5]].map(([x, y]) => ball(x, y, 3.1))),
};

/** A leak: a drop of the sea coming in, lit at its shoulder. */
export const LEAK = (() => {
  const inside = (x, y) => {
    const px = x + 0.5;
    const py = y + 0.5;
    if (Math.hypot(px - 8, py - 10) <= 4.9) return true;
    // The drop narrows to a point above its round belly.
    return py >= 1.5 && py < 10 && Math.abs(px - 8) <= (py - 1.5) * 0.52;
  };
  const gleam = cells([[6, 9], [6, 10], [7, 8]], WATER.lit);
  return paint(16, 16, brass(inside, { shade: (x, y) => x + y > 18 }, WATER), gleam);
})();

/**
 * A leak being plugged, by how much water it lets in: a sprung plank in her side with the sea dribbling, spouting or
 * bursting in through it, and lying the deeper beneath. Least first.
 */
export const LEAKS = [[1, 4, 1], [2.6, 7, 2], [5.4, 11, 4]].map(([wide, reach, pool]) => {
  const y0 = 5.5; // the middle of the hole
  const planks = (x, y) => (x > 3 ? null : x === 3 ? WOOD.out : y % 5 === 0 ? WOOD.deep : x === 0 ? WOOD.shade : WOOD.body);
  // The jet: out through the hole and over, falling as far off as it's thrown.
  const across = (x, y) => {
    const px = x + 0.5 - 3;
    if (px < -1.6 || px > reach + wide / 2) return null;
    let near = Infinity;
    for (let t = -1.6; t <= reach; t += 0.2) {
      const fall = t > 0 ? (t / reach) ** 2 * (16 - y0) : 0;
      near = Math.min(near, Math.hypot(px - t, y + 0.5 - y0 - fall));
    }
    return near <= wide / 2 ? near / (wide / 2) : null;
  };
  const jet = (x, y) => {
    const a = across(x, y);
    if (a === null) return null;
    // Lit along its upper side, where the sun catches it.
    if (wide < 2) return WATER.body;
    return across(x, y - 1) === null ? WATER.lit : a > 0.55 ? WATER.shade : WATER.body;
  };
  const water = (x, y) => (x < 4 || y < 16 - pool ? null : y === 16 - pool ? WATER.lit : WATER.shade);
  // Drops flung up where a big one lands.
  const spray = wide > 5 ? cells([[8, 9], [6, 10], [5, 8], [15, 3], [14, 1]], WATER.lit) : () => null;
  return paint(16, 16, water, planks, jet, spray);
});

/** A wall: dressed stone with an embrasure in its head, for a battery's. */
export const WALL = paint(16, 16, rows([
  'LLLLLL....LLLLLL',
  'LbbbbS....LbbbbS',
  'LbbbbS....LbbbbS',
  'LbbbbS....LbbbbS',
  'LbbbbS....LbbbbS',
  'SSSSSSLLLLSSSSSS',
  'LbSLbbbbbbbSLbbb',
  'bbSLbbbbbbbSLbbb',
  'bbSLbbbbbbbSLbbb',
  'SSSSSSSSSSSSSSSS',
  'LbbbbSLbbbbbSLbb',
  'LbbbbSLbbbbbSLbb',
  'LbbbbSLbbbbbSLbb',
  'SSSSSSSSSSSSSSSS',
], { L: '#e4ded0', b: '#ada597', S: '#6b635b' }));

/** A pump: the timber case, its brake (the handle the hands heave on) across the top, and water running from the spout. */
export const PUMP = (() => {
  const body = (x, y) => x >= 5 && x <= 10 && y >= 5 && y <= 14;
  const cap = (x, y) => x >= 4 && x <= 11 && y >= 4 && y <= 5;
  const spout = (x, y) => x >= 11 && x <= 13 && y >= 7 && y <= 8;
  const wood = brass((x, y) => body(x, y) || cap(x, y) || spout(x, y), { shade: (x) => x >= 9 }, WOOD);
  // The brake, a bar across the head of the pump, pivoting on a pin.
  const brake = cells([[1, 1], [2, 1], [3, 2], [4, 2], [5, 2], [6, 3], [7, 3], [8, 3], [9, 3], [10, 3], [11, 3], [12, 3], [13, 3], [14, 3]], IRON.out);
  const pin = cells([[8, 2]], BRASS.body);
  const hoops = (x, y) => (body(x, y) && (y === 8 || y === 12) && x > 5 && x < 10 ? BRASS.shade : null);
  const water = cells([[13, 9], [13, 10], [14, 11], [13, 12], [14, 13], [13, 14]], WATER.body);
  return paint(16, 16, wood, hoops, brake, pin, water);
})();

/** A sail: square canvas bellying from its yard, the mast behind it. */
export const SAIL = (() => {
  const mast = (x, y) => ((x === 7 || x === 8) && y >= 0 && y <= 15 ? WOOD.shade : null);
  const yard = (x, y) => (y === 2 && x >= 1 && x <= 14 ? WOOD.deep : null);
  // The canvas, its foot curving down in the middle where the wind fills it.
  const inside = (x, y) => x >= 2 && x <= 13 && y >= 3 && y <= 11 + Math.round(1.6 * Math.sin(((x - 1.5) / 13) * Math.PI));
  const cloth = brass(inside, { shade: (x) => x >= 10 }, CANVAS);
  return paint(16, 16, mast, cloth, yard);
})();

/** A gun dismounted: a red cross, its bars two cells thick, shaded on their lower side, with a dark line round it. */
export const DISMOUNTED = (() => {
  const c = 7.5;
  // Each bar: cells within a cell of one of the diagonals, short of the corners.
  const bar = (x, y, s) => Math.abs((x - c) - s * (y - c)) <= 1.1 && Math.abs(x - c) <= 5.6 && Math.abs(y - c) <= 5.6;
  const inside = (x, y) => bar(x, y, 1) || bar(x, y, -1);
  return paint(16, 16, brass(inside, { shade: (x, y) => y > c + 0.5 }, { out: '#3a0e0e', deep: RED.dark, shade: '#b02e26', body: RED.body, lit: '#ff8a7a' }));
})();

/** The rolling sea a gun goes into: two crests across the foot of a picture, lit on top. */
function seaBand(top) {
  return (x, y) => {
    const crest = top + ((x + 1) % 6 < 3 ? 0 : 1);
    if (y < crest || y > 15) return null;
    if (y === crest) return WATER.lit;
    return y === crest + 1 ? WATER.body : y < 14 ? WATER.shade : WATER.deep;
  };
}

/** A gun ordered over the side: a brass arrow plunging into the sea. */
export const HEAVE = (() => {
  const inside = (x, y) => {
    const dx = Math.abs(x - 7.5);
    if (y >= 1 && y <= 6) return dx <= 1.5;
    return y >= 6 && y <= 11 && dx <= 11.5 - y - 0.5;
  };
  return paint(16, 16, brass(inside, { shade: (x) => x > 8 }), seaBand(12));
})();

/** A gun gone over the side: only the sea where she went in, and the bubbles rising. */
export const OVERBOARD = (() => {
  const bubbles = new Set(['7,4', '9,7', '6,9', '8,10']);
  return paint(16, 16, (x, y) => (bubbles.has(`${x},${y}`) ? WATER.lit : null), seaBand(11));
})();

/** A fallen mast being cut away: a felling axe, its iron head bright on the edge, its handle timber. */
export const AXE = paint(16, 16, rows([
  '................',
  '.......oo.......',
  '......oddoo.....',
  '.....oddbbbo....',
  '.....odbbbbso...',
  '......odbbbso...',
  '.......owwbo....',
  '......owwoo.....',
  '.....owwo.......',
  '....owwo........',
  '...owwo.........',
  '..owwo..........',
  '.owwo...........',
  '.owo............',
  '..o.............',
  '................',
], { o: IRON.out, d: IRON.dark, b: IRON.body, s: IRON.shine, w: WOOD.body }));

/** A gravestone, a stone cross on its mound: a man who didn't live to see the end of the battle. */
export const GRAVE = paint(11, 13, rows([
  '....ooo....',
  '....osb....',
  '....osb....',
  '.ooosbbooo.',
  '.osssbbbbd.',
  '.odddbbddd.',
  '....sbd....',
  '....sbd....',
  '....sbd....',
  '....sbd....',
  '..ggsbdgg..',
  '.gGgGgGgGg.',
  'GGGGGGGGGGG',
], { o: '#dfe7ea', s: '#f6fafb', b: '#b9c5cb', d: '#7d8c95', g: '#6fae4a', G: '#3f7a35' }));

/** A jury mast being stepped: a short spar fished to the splintered stump with lashings, a small sail on its yard. */
export const JURY_MAST = paint(16, 16, rows([
  '................',
  '.......oo.......',
  '...owwwwwwwwo...',
  '...occcccccCo...',
  '...occcccccCo...',
  '...occcccccCo...',
  '....occcccCo....',
  '.....oowwoo.....',
  '.......ww.......',
  '......rwwr......',
  '.......ww.......',
  '......rwwr......',
  '.....oddddo.....',
  '....odddddo.....',
  '....oooooooo....',
  '................',
], { o: WOOD.out, w: WOOD.body, d: WOOD.deep, c: CANVAS.body, C: CANVAS.shade, r: CANVAS.deep }));

/** A gun loading with a shot her captain keeps to himself (an enemy's): a pale question mark, lit along its top. */
export const UNKNOWN = (() => {
  const rows = {
    2: [6, 9], 3: [5, 10], 4: [[4, 6], [9, 11]], 5: [[4, 5], [10, 11]], 6: [10, 11], 7: [9, 11],
    8: [8, 10], 9: [7, 9], 10: [7, 8], 11: [7, 8], 13: [7, 8], 14: [7, 8],
  };
  const set = new Set();
  for (const [y, spans] of Object.entries(rows)) {
    for (const [a, b] of Array.isArray(spans[0]) ? spans : [spans]) for (let x = a; x <= b; x++) set.add(`${x},${y}`);
  }
  const has = (x, y) => set.has(`${x},${y}`);
  return paint(16, 16, (x, y) => {
    if (!has(x, y)) return null;
    if (!has(x, y - 1)) return CANVAS.lit;
    return !has(x + 1, y) || !has(x, y + 1) ? CANVAS.shade : CANVAS.body;
  });
})();

/** A picture from rows of letters, each letter a colour of `key` ('.' clear). */
function rows(lines, key) {
  return (x, y) => key[lines[y]?.[x]] ?? null;
}

/** A ship under sail, seen from abeam, heading right; `flag` flies a gold pennant from her masthead. */
const SHIP_ROWS = (flag) => [
  flag ? '..mg.' : '..m..',
  '.cc..',
  '.ccC.',
  'cccC.',
  '..m..',
  'hhhhh',
  '.HHH.',
];
const SHIP_KEY = { c: CANVAS.body, C: CANVAS.shade, m: WOOD.deep, g: BRASS.body, h: WOOD.body, H: WOOD.deep };

/** One ship, for the fleet card's chips. */
export const SHIP_ICON = paint(5, 7, rows(SHIP_ROWS(false), SHIP_KEY));

/** A fleet: three ships in line ahead, the flagship leading with her pennant flying. */
export const FLEET_ICON = (() => {
  const ships = [0, 6, 12].map((ox, k) => {
    const at = rows(SHIP_ROWS(k === 2), SHIP_KEY);
    return (x, y) => (x >= ox && x < ox + 5 ? at(x - ox, y) : null);
  });
  return paint(17, 7, ...ships);
})();

/**
 * Left to her captain's discretion: a ship's wheel, its rim and spokes of
 * timber, the handles standing out beyond the rim, a brass boss in the middle.
 */
export const WHEEL = paint(16, 16, rows([
  '.......hh.......',
  '.......hh.......',
  '..h...wwww...h..',
  '...hwwwsswwwh...',
  '...ww..ss..WW...',
  '...w.s.ss.s.W...',
  '..ww..ssss..WW..',
  'hhwssssgGssssWhh',
  'hhwssssGGssssWhh',
  '..ww..ssss..WW..',
  '...w.s.ss.s.W...',
  '...wW..ss..WW...',
  '...hWWWssWWWh...',
  '..h...WWWW...h..',
  '.......hh.......',
  '.......hh.......',
], { w: WOOD.lit, W: WOOD.body, s: WOOD.shade, h: WOOD.lit, g: BRASS.lit, G: BRASS.body }));

/** A die, five pips up: roll a new chart, another island. */
export const DIE = paint(13, 13, rows([
  '.FFFFFFFFFF..',
  'FLLLLLLLLLLF.',
  'FLppLLLLppFFs',
  'FLppFFFFppFFs',
  'FLFFFFFFFFFFs',
  'FLFFFppFFFFFs',
  'FLFFFppFFFFFs',
  'FLFFFFFFFFFFs',
  'FLppFFFFppFFs',
  'FLppFFFFppFFs',
  'FFFFFFFFFFFFs',
  '.FFFFFFFFFFss',
  '..ssssssssss.',
], { F: '#efe4c8', L: '#fffaf0', p: '#2b2b33', s: '#a8946a' }));

/**
 * The wind's arrow, flying the way the wind blows, a feathered tail upwind: drawn by hand flying east, east by
 * south and south-east, and turned or flipped about the diagonal for the other thirteen of sixteen points, so every
 * one stays crisp. It's canvas pale with a dark rim round it, to read over the day's sea and the night's alike.
 */
const ARROWS = (() => {
  const east = [
    '.........#.....',
    '.#.......##....',
    '..#......###...',
    '..###########..',
    '..#......###...',
    '.#.......##....',
    '.........#.....',
  ];
  const eastBySouth = [
    '..#............',
    '...#...........',
    '...##......#...',
    '.##..###...##..',
    '........######.',
    '..........#####',
    '.........####..',
    '.........#.....',
  ];
  const southEast = [
    '....#..........',
    '....#..........',
    '..###..........',
    '.....#.........',
    '......#........',
    '.......#.......',
    '........#...#..',
    '.........#.##..',
    '..........###..',
    '.........####..',
    '........#####..',
  ];
  // Each on a square of 15, its middle at the middle.
  const N = 15;
  const square = (g) => {
    const top = Math.floor((N - g.length) / 2);
    return Array.from({ length: N }, (_, y) => g[y - top] ?? '.'.repeat(N));
  };
  const flip = (g) => g.map((_, y) => g.map((r) => r[y]).join(''));                // across the diagonal: a to 90° - a
  const turn = (g) => g.map((_, y) => g.map((r) => r[y]).reverse().join(''));      // a quarter clockwise
  const quarter = [east, eastBySouth, southEast].map(square);
  quarter.push(flip(quarter[1]));
  const all = [];
  for (let k = 0; k < 4; k++) {
    for (let g of quarter) {
      for (let i = 0; i < k; i++) g = turn(g);
      all.push(g);
    }
  }
  return all.map((g) => {
    const at = (x, y) => g[y - 1]?.[x - 1] === '#';
    const near = (x, y) => [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => at(x + a, y + b)));
    return paint(N + 2, N + 2, (x, y) => {
      if (at(x, y)) return at(x, y - 1) ? CANVAS.body : CANVAS.lit;
      return near(x, y) ? '#04243a' : null;
    });
  });
})();

/** The arrow for a wind blowing toward `angle` (radians on the screen, 0 to the right, a quarter turn down). */
export function windArrow(angle) {
  const point = Math.round(angle / (Math.PI / 8));
  return ARROWS[((point % 16) + 16) % 16];
}

/** A flame: her deck afire. */
export const FLAME = paint(16, 16, rows([
  '.......F........',
  '.......FF.......',
  '......FFF.......',
  '......FFFF......',
  '...F..FFGF..F...',
  '...FFFFGGF.FF...',
  '..FFFGGGGFFFF...',
  '..FFGGGGGGGFFF..',
  '.FFGGGxGGGGGFF..',
  '.FFGGxxxGGGGFFF.',
  '.FFGGxxxxxGGGFF.',
  '.FFGGxxxxxxGGFF.',
  '..FGGxxxxxxGGF..',
  '..FFGGxxxxGGFF..',
  '...FFFGGGGFFF...',
  '.....FFFFFF.....',
], { F: '#ff7a1c', G: '#ffd24a', x: '#fff6d8' }));

/** Colours of the hand and the plank below: a dark line, timber, iron, canvas, blue jerseys and a face. */
const GEAR_KEY = {
  o: IRON.out, w: WOOD.body, W: WOOD.shade, L: WOOD.lit, d: IRON.dark, s: IRON.shine, c: CANVAS.body, u: '#3f7fd6', U: '#2a549a', f: '#e8b088',
};

/** A hand, hat and jersey: her crew. */
export const HAND = paint(16, 16, rows([
  '................',
  '.....oooooo.....',
  '....ouuuuuuo....',
  '....ouUUUUUo....',
  '..oooooooooooo..',
  '....offffffo....',
  '....ofoffofo....',
  '....offffffo....',
  '.....offffo.....',
  '...ooocffcooo...',
  '..occcccccccco..',
  '..oUUUUUUUUUUo..',
  '.occcccccccccco.',
  '.oUUoUUUUUUoUUo.',
  '.occocccccccocco',
  '.ooooooooooooooo',
], GEAR_KEY));

/** One of the boats a ship carries, seen from her side, with an oar out. */
export const BOAT = paint(16, 16, rows([
  '................',
  '................',
  '.............oo.',
  '............oLo.',
  '...........oLo..',
  '..........oLo...',
  'oo.......oLo..oo',
  'oWooooooooooooWo',
  'oLWWWWWLWWWWWWLo',
  '.owwwwLowwwwwwo.',
  '.oLLLLoLLLLLLLo.',
  '..oowLowwwwwoo..',
  '....oLooooooo...',
  '...oLo..........',
  '..oLLo..........',
  '..ooo...........',
], GEAR_KEY));

/** A plank laid over a charred gap: her carpenters relaying the deck. */
export const PLANK = paint(16, 16, rows([
  '................',
  'dddddddddddddddd',
  'LLLLLLdddLLLLLLL',
  'wwwwwd..ddwwwwww',
  'oooood...dooooo.',
  'LLLLd.....dLLLLL',
  'wwwd.....ddwwwww',
  'oood....dooooooo',
  '..LLLLLLLLLLLL..',
  '..wswwwwwwwwsw..',
  '..WWWWWWWWWWWW..',
  'ooooooooooooooo.',
  'LLLLLddddLLLLLLL',
  'wwwwwwwwwwwwwwww',
  'dddddddddddddddd',
  '................',
], GEAR_KEY));

/**
 * The hands' duties in the crew orders, a picture each: a thing of their trade, painted bold and nearly all of it in a
 * colour no other duty has (`DUTY_RAMPS`), so a captain running his eye down the list knows each by its colour before he
 * makes out what it is. They lie on the bare panel, with nothing behind them. In the rows a figure is a tone of the
 * duty's own colour, `0` dark to `4` light; a letter is one of a few colours they share: white `x`, iron `k` `d` `b`
 * `s` (bright), brass `y` `Y`, a face `f` and the furnace's glow `h` `H` `W`.
 */
const DUTY_KEY = {
  x: '#ffffff', k: '#2b323a', d: '#4a545e', b: '#76828d', s: '#c9d5de', y: BRASS.body, Y: BRASS.lit, f: '#e8b088', h: '#e8480f', H: '#ff9a24', W: '#fff0a0',
};
/** Each duty's own colour, in five tones, dark to light. */
const DUTY_RAMPS = {
  helm: ['#6e4300', '#a86a00', '#dc9a0c', '#f7bf2c', '#ffe88c'], // gold
  firefighters: ['#8c2500', '#d64a04', '#ff7a14', '#ffae34', '#ffe682'], // orange
  pumps: ['#12307e', '#1d4fc4', '#3478f6', '#6ba4ff', '#bcd8ff'], // blue
  marines: ['#6c0a16', '#a51422', '#d92432', '#f4504e', '#ff9288'], // scarlet
  activeGuns: ['#b08a00', '#e6c400', '#fff02a', '#fff887', '#ffffe0'], // the yellow of the flash
  stokers: ['#4a1a16', '#74302a', '#9c4a3e', '#c06a58', '#e39a84'], // furnace brick
  idleGuns: ['#38424c', '#56636f', '#7b8996', '#a3b1bd', '#d6e0e8'], // iron grey
  carpenters: ['#4a260e', '#7a4319', '#a8642c', '#c98a4c', '#ecbd84'], // timber
  surgeon: ['#8a1c5c', '#c93488', '#f25cae', '#ff8ecb', '#ffc8e6'], // pink
  oars: ['#40600a', '#6a9410', '#96c81e', '#bdea48', '#e4ff9c'], // lime
  muskets: ['#063f22', '#0a6636', '#109050', '#2cb870', '#86e8b2'], // a rifleman's green
  swabbers: ['#7d7464', '#b3a992', '#ddd4be', '#f5efdf', '#ffffff'], // white yarn
  bailers: ['#0a5f70', '#0f93a8', '#1fc8dc', '#6ce8f4', '#ccfbff'], // turquoise
  idlers: ['#3e1c80', '#6433bc', '#8c58e6', '#b088fa', '#dcc8ff'], // violet
  grapple: ['#38424c', '#56636f', '#8b99a6', '#c0ccd6', '#f2f7fa'], // bright steel
  transfer: ['#0a4a3e', '#107562', '#1aa088', '#48ccb2', '#a8f2e2'], // sea green
};
const duty = (name, lines) => paint(16, 16, rows(lines, { ...DUTY_KEY, ...DUTY_RAMPS[name] }));

/** Each duty's picture, by its name in the captain's order (and the two that stand outside it). */
export const DUTY_ICONS = {
  /** Her wheel. */
  helm: duty('helm', [
    '.......43.......',
    '..4....43....3..',
    '...4.444443.3...',
    '....44333333....',
    '...443.32.332...',
    '..443..32..332..',
    '..43.3.32.2.32..',
    '4444433443333333',
    '3333322112222221',
    '..43.3.32.2.32..',
    '..333..32..221..',
    '...333.32.221...',
    '....33222221....',
    '...3.222211.2...',
    '..3....32....2..',
    '.......21.......',
  ]),
  /** A flame. */
  firefighters: duty('firefighters', [
    '.......1........',
    '.......21.......',
    '......222.......',
    '......2322..1...',
    '..1..22332.12...',
    '..21.233322221..',
    '..2222333323221.',
    '.1223233433322..',
    '.12333344333221.',
    '1223334443333221',
    '1223344444333221',
    '1223344444433221',
    '.12334444443321.',
    '.11233444433211.',
    '..112233332211..',
    '....11222211....',
  ]),
  /** A pump, its brake raised, and the water it throws out. */
  pumps: duty('pumps', [
    '.............43.',
    '..........44332.',
    '.......443322...',
    '....443322......',
    '.443322.........',
    '433232222.......',
    '.32.333221......',
    '....433221......',
    '....43322132....',
    '....43322133321.',
    '....43322122321.',
    '....433221..xx..',
    '....433221.x44x.',
    '....433221.x44x.',
    '...44332211x44x.',
    '...33322211.xx..',
  ]),
  /** A marine's coat, his belts crossed on it. */
  marines: duty('marines', [
    '......3xx2......',
    '..YYy33xx22Yyy..',
    '.YYy33333322yyy.',
    '.y33xx3333xx22y.',
    '.4333xx33xx2221.',
    '.43333xxxx22221.',
    '.43323xYYx22221.',
    '.4332xxxxxx2221.',
    '.433xx3333xx221.',
    '.433.333322.221.',
    '.433.333322.221.',
    '.xxx.433221.xxx.',
    '.ff..433221..ff.',
    '....4332.221....',
    '....433...21....',
    '....33....21....',
  ]),
  /** A gun going off. */
  activeGuns: duty('activeGuns', [
    '..........2.....',
    '......1..22...2.',
    '.......2.232.2..',
    '..sss...23332...',
    '..bbbsss2344322.',
    'sbbbbbbb34xx432.',
    'bddddddd4xxxx432',
    '..dddddd4xxxx432',
    '..kkkkkk34xx432.',
    '........2344322.',
    '.sssssss23332...',
    '.bbbbbbb.232.2..',
    '.ddddddd.22...2.',
    '..ssb.1...2.....',
    '.sbddk..........',
    '..dkk...........',
  ]),
  /** The shot furnace, its mouth aglow, and a red-hot ball before it. */
  stokers: duty('stokers', [
    '....333322......',
    '....322221......',
    '....322221......',
    '...33333222.....',
    '..4443444332....',
    '.433343332221...',
    '.111111111111...',
    '.433hhhh3221....',
    '.43hHHHHh221....',
    '.11hHWWHh111....',
    '.33hHWWHh221....',
    '.43hHHHHh22hhh..',
    '.11hhhhhh1hHHHh.',
    '.333343321hHWHh.',
    '444333333hhHHHh.',
    '..........hhhh..',
  ]),
  /** The same gun, quiet. */
  idleGuns: duty('idleGuns', [
    '................',
    '................',
    '................',
    '..4444..........',
    '..33344444...44.',
    '4333333333444433',
    '3222222222333322',
    '..22222222222.22',
    '..1111111111..1.',
    '................',
    '.4444444444.....',
    '.3333333333333..',
    '.2222222222222..',
    '..443....443....',
    '.43221..43221...',
    '..211....211....',
  ]),
  /** A carpenter's mallet. */
  carpenters: duty('carpenters', [
    '.......4444.....',
    '......443244....',
    '.....44323344...',
    '.....132333333..',
    '......133233333.',
    '.......122233333',
    '.......412223313',
    '......4430222131',
    '.....44311021211',
    '....44311..0211.',
    '...44311....01..',
    '..44311.........',
    '.44311..........',
    '44311...........',
    '4311............',
    '.11.............',
  ]),
  /** A heart, and the surgeon's cross on it. */
  surgeon: duty('surgeon', [
    '................',
    '..3333....3332..',
    '.344333..333322.',
    '3443333333333322',
    '3433333xx3333222',
    '3333333xx3332221',
    '33333xxxxxx22221',
    '.3333xxxxxx2221.',
    '.233333xx322221.',
    '..23333xx22221..',
    '...2333322221...',
    '....23322221....',
    '.....222221.....',
    '......2221......',
    '.......21.......',
    '................',
  ]),
  /** Two oars, crossed. */
  oars: duty('oars', [
    '...2........4...',
    '.3322......4433.',
    '.33322....44333.',
    '4433322..4433322',
    '.443332..433322.',
    '..44333..33322..',
    '...4433123322...',
    '......2211......',
    '......2111......',
    '.....211221.....',
    '....211..221....',
    '...211....221...',
    '..211......221..',
    '.211........221.',
    '.11..........22.',
    '................',
  ]),
  /** The mark, and the sights laid on it. */
  muskets: duty('muskets', [
    '.......43.......',
    '.......43.......',
    '....44444433....',
    '...4433333332...',
    '..443..32..332..',
    '..43........32..',
    '..43...44...32..',
    '4444..4xx4..3333',
    '3333..4xx3..2222',
    '..43...43...32..',
    '..33........22..',
    '..333..32..221..',
    '...3332222221...',
    '....33222222....',
    '.......32.......',
    '.......32.......',
  ]),
  /** A swab, its head of rope yarn. */
  swabbers: duty('swabbers', [
    '.............32.',
    '............321.',
    '...........321..',
    '..........321...',
    '.........321....',
    '........321.....',
    '....4..321......',
    '...4433210......',
    '..443300........',
    '.44343330.......',
    '4434343433......',
    '43434343433.....',
    '43243243243..3..',
    '43.43.43.43.....',
    '.3.43.42.32..3..',
    '....2..2........',
  ]),
  /** A bucket. */
  bailers: duty('bailers', [
    '.....333333.....',
    '...33......32...',
    '..3..........2..',
    '.3............2.',
    '4444444444444433',
    '4xxxxxxxxxxxxx43',
    '.43333333333221.',
    '.43333333333221.',
    '.11111111111110.',
    '..433333333221..',
    '..433333333221..',
    '..433333333221..',
    '..111111111110..',
    '...4333333221...',
    '...4333333221...',
    '....22222211....',
  ]),
  /** A hammock, slung for a sleeper. */
  idlers: duty('idlers', [
    '.........44444..',
    '............4...',
    '...........4....',
    '.444......4.....',
    '...4.....44444..',
    '..4.............',
    '.444............',
    '3..............3',
    '43............32',
    '.443........332.',
    '.34443333333322.',
    '..344333333221..',
    '...3333332221...',
    '....22222211....',
    '................',
    '................',
  ]),
  /** A grappling iron on its line. */
  grapple: duty('grapple', [
    '.......yY.......',
    '.......Yy.......',
    '......4433......',
    '......4..3......',
    '......4433......',
    '.......43.......',
    '.4.....43.....3.',
    '444....43....333',
    '.4.....43.....3.',
    '.44....43....32.',
    '..4....43....2..',
    '..444..43..322..',
    '....44433222....',
    '......3322......',
    '................',
    '................',
  ]),
  /** A boat pulling across, hands in her. */
  transfer: duty('transfer', [
    '................',
    '................',
    '....kk..kk..kk..',
    '....ff..ff..ff..',
    '...xxx.xxx.xxx..',
    '...xxx.xxx.xxx..',
    '4444444444444443',
    '.43333333333332.',
    '.33222222222221.',
    '..333333333321..',
    '...2222222211...',
    '................',
    '.44.444.444.444.',
    '................',
    '................',
    '................',
  ]),
};

/**
 * What the campaign's captains are good at (`SKILLS`, config.js), a picture each, by its key: the duty it helps with where there is one, so what's
 * known from the crew orders is known here, and for the rest a thing drawn in the same way.
 */
export const SKILL_ICONS = {
  /** The wind, three curls of it. */
  wind: paint(16, 16, rows([
    '................',
    '........wwww....',
    '.......wb..bw...',
    '...........bw...',
    '.wwwwwwwwwwwb...',
    '.bbbbbbbbbbb....',
    '................',
    'wwwwwwwwwwwwww..',
    'bbbbbbbbbbbbbbw.',
    '.............bw.',
    '..wwwwwww.bwwwb.',
    '..bbbbbbbw.bbb..',
    '........bw......',
    '.....w..bw......',
    '.....bwwwb......',
    '......bbb.......',
  ], { w: '#ffffff', b: '#8fd0ff' })),
  irons: DUTY_ICONS.grapple,
  guns: DUTY_ICONS.activeGuns,
  /** A cutlass, and the brass of its guard. */
  cutlass: paint(16, 16, rows([
    '.............ss.',
    '............sSb.',
    '...........sSSb.',
    '..........sSSb..',
    '.........sSSb...',
    '........sSSb....',
    '.......sSSb.....',
    '......sSSb......',
    '..y..sSSb.......',
    '..yysSSb........',
    '...yySb.........',
    '...oyyy.........',
    '..oro.yyy.......',
    '.oro............',
    'oro.............',
    '.o..............',
  ], { s: '#ffffff', S: '#c9d5de', b: '#76828d', y: BRASS.body, o: '#3a1208', r: '#d92432' })),
  muskets: DUTY_ICONS.muskets,
  /** The eight points of a Knight of Malta's cross. */
  holy: paint(16, 16, rows([
    '...rrrrrrrrrr...',
    '..rrwwrrrrwwrr..',
    '.rrrwwwrrwwwrrr.',
    'rrrrrwwwwwwrrrrr',
    'rwwrrrwwwwrrrwwr',
    'rwwwrrwwwwrrwwwr',
    'rrwwwwrwwrwwwwrr',
    'rrwwwwwwwwwwwwrr',
    'rrwwwwwwwwwwwwrr',
    'rrwwwwrwwrwwwwrr',
    'rwwwrrwwwwrrwwwr',
    'rwwrrrwwwwrrrwwr',
    'rrrrrwwwwwwrrrrr',
    '.rrrwwwrrwwwrrr.',
    '..rrwwrrrrwwrr..',
    '...rrrrrrrrrr...',
  ], { r: '#c8202c', w: '#ffffff' })),
  helm: DUTY_ICONS.helm,
  /** A mark, and a ball gone clean through the middle of it. */
  aim: paint(16, 16, rows([
    '....rrrrrrrr....',
    '..rrrrrrrrrrrr..',
    '.rrrwwwwwwwwrrr.',
    '.rrwwwwwwwwwwrr.',
    'rrwwwrrrrrrwwwrr',
    'rrwwrrrrrrrrwwrr',
    'rrwwrrkkkkrrwwrr',
    'rrwwrrksdkrrwwrr',
    'rrwwrrkddkrrwwrr',
    'rrwwrrkkkkrrwwrr',
    'rrwwrrrrrrrrwwrr',
    'rrwwwrrrrrrwwwrr',
    '.rrwwwwwwwwwwrr.',
    '.rrrwwwwwwwwrrr.',
    '..rrrrrrrrrrrr..',
    '....rrrrrrrr....',
  ], { r: '#f0502e', w: '#fff6e0', k: '#14181d', d: '#3a4148', s: '#c9d3db' })),
  bones: DUTY_ICONS.surgeon,
  pumps: DUTY_ICONS.pumps,
  oars: DUTY_ICONS.oars,
  /** A ship's stem, and the splinters flying from it. */
  ram: paint(16, 16, rows([
    '..........y...y.',
    '............y...',
    '...oooo....y..y.',
    '..obbbboo.......',
    '..olbbbbbo..y.y.',
    'oobbbbbbbbo.....',
    'bbllllbbbbboo..y',
    'bbbbbbllbbbbbo..',
    'bbbbbbbbllbbbbo.',
    'bbddbbbbbbbboo..',
    'dbbbbddbbbboo..y',
    'ooddbbbbbbo.....',
    '..obbbbbbo..y.y.',
    '...oddddo.......',
    '....oooo...y..y.',
    '..........y.y...',
  ], { o: WOOD.out, b: WOOD.shade, l: WOOD.lit, d: WOOD.deep, y: '#ffd23a' })),
  canvas: SAIL,
};
