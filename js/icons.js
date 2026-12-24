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

/** The wind: three streaks of air, the outer two curling away at their ends. */
export const WIND = paint(16, 12, rows([
  '.........ccc....',
  '........c...c...',
  '............c...',
  'cccccccccccc....',
  '................',
  '..dddddddddddddd',
  '................',
  'ccccccccc.......',
  '.........c......',
  '.....c...c......',
  '......ccc.......',
  '................',
], { c: CANVAS.lit, d: CANVAS.shade }));

/** An island: a palm on a low cay of sand, the sea round it. */
export const ISLAND = paint(16, 12, rows([
  '........gg......',
  '.....ggGGGGgg...',
  '....g...t...gg..',
  '........t.......',
  '.......t........',
  '.......t........',
  '...sssssssss....',
  '.sSSSSSSSSSSSs..',
  'wwwwwwwwwwwwwwww',
  '..WWWW....WWWW..',
  '................',
  '................',
], { g: '#9be07a', G: '#4ea648', t: WOOD.body, s: '#ffe6a3', S: '#e6a553', w: WATER.body, W: WATER.lit }));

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
 * The hands' duties in the crew orders, a picture each: a thing or two of their trade, painted bold on a square of a
 * colour no other duty has, so a captain running his eye down the list knows each by its colour before he makes out
 * the picture. The colours they're painted in: `o` a dark line; iron `d` `b` `s` (bright); canvas `c` `C` and white `x`;
 * brass `y` `Y`; timber `w` `W`; the sea `a` `A`; red `r`; a face `f`, a blue jersey `u`; and flame `F` `G`.
 */
const DUTY_KEY = {
  o: '#14181c', d: IRON.body, b: '#8b97a1', s: '#e6edf2', c: CANVAS.body, C: '#c9b994', x: '#ffffff', y: BRASS.body, Y: BRASS.lit,
  w: WOOD.body, W: WOOD.deep, a: WATER.body, A: WATER.lit, r: '#d5281f', f: '#e8b088', u: '#3f7fd6', F: '#ff8a1c', G: '#ffe25a',
};
/** The squares they're painted on: each its own colour, with the light along its top and the shade along its foot. */
const FIELDS = {
  helm: ['#2f4fb5', '#5f80e0', '#1d3380'],
  firefighters: ['#c43a12', '#f0683a', '#862308'],
  pumps: ['#1496c4', '#4cc4ec', '#0a6488'],
  marines: ['#a3122f', '#d63e5a', '#6c0a1e'],
  activeGuns: ['#f2b51c', '#ffdc6a', '#b57c08'],
  idleGuns: ['#7c8891', '#a9b5bd', '#525c64'],
  carpenters: ['#a86a30', '#d49658', '#70421a'],
  surgeon: ['#f0ece2', '#ffffff', '#b9b2a2'],
  oars: ['#96b82c', '#c2e058', '#637d14'],
  muskets: ['#1f6b3a', '#419c5e', '#114424'],
  swabbers: ['#17a08c', '#4cd0bc', '#0b6a5c'],
  bailers: ['#a4dcf5', '#d8f2ff', '#6aa6c4'],
  idlers: ['#7a4bb0', '#a87ddc', '#512c7c'],
  grapple: ['#3b434b', '#626d77', '#22282d'],
  transfer: ['#d2609a', '#f094c0', '#963a68'],
};
const duty = (field, lines) => {
  const [body, lit, deep] = FIELDS[field];
  // The square, its corners cut off.
  const ground = (x, y) => ((x === 0 || x === 15) && (y === 0 || y === 15) ? null : y === 0 ? lit : y === 15 ? deep : body);
  return paint(16, 16, ground, rows(lines, DUTY_KEY));
};

/** Each duty's picture, by its name in the captain's order (and the two that stand outside it). */
export const DUTY_ICONS = {
  /** Her wheel, in brass. */
  helm: duty('helm', [
    '................',
    '.......yy.......',
    '..y...YYYY...y..',
    '...yYYyyyyYYy...',
    '...Yy..YY..yY...',
    '...Y.y.YY.y.Y...',
    '..Yy..yYYy..yY..',
    '.yYyYYYooYYYyYy.',
    '.yYyyyyooyyyyYy.',
    '..Yy..yYYy..yY..',
    '...Y.y.YY.y.Y...',
    '...Yy..YY..yY...',
    '...yyyyYYyyyy...',
    '..y...yyyy...y..',
    '.......yy.......',
    '................',
  ]),
  /** A flame. */
  firefighters: duty('firefighters', [
    '................',
    '.......F........',
    '.......FF.......',
    '......FFF.......',
    '......FGFF..F...',
    '..F..FFGGF.FF...',
    '..FF.FGGGFFFF...',
    '..FFFFGGGGFGFF..',
    '..FGFGGxGGGGFF..',
    '.FFGGGxxxGGGGFF.',
    '.FFGGxxxxxGGGFF.',
    '.FFGGxxxxxxGGFF.',
    '..FGGxxxxxxGGF..',
    '..FFGGxxxxGGFF..',
    '....FFGGGGFF....',
    '................',
  ]),
  /** A pump, its brake raised, and the water it throws out. */
  pumps: duty('pumps', [
    '................',
    '............oo..',
    '.........ooosso.',
    '......ooosssoo..',
    '..oooosssooo....',
    '.osssoooo.......',
    '..oooosso.......',
    '....osssso......',
    '....ossssoooo...',
    '....osssssssso..',
    '....osssooooxx..',
    '....ossso..xAx..',
    '....osbbo..xAx..',
    '....osbbo.xAAAx.',
    '...oobbboo.xxx..',
    '................',
  ]),
  /** Crossed cutlasses, brass at the hilt. */
  marines: duty('marines', [
    '................',
    '.xx..........xx.',
    '.xsx........xsx.',
    '..xsx......xsx..',
    '...xsx....xsx...',
    '....xsx..xsx....',
    '.....xsxxsx.....',
    '......xssx......',
    '......xssx......',
    '.....xsxxsx.....',
    '..Y.xsx..xsx.Y..',
    '..YYsx....xsYY..',
    '...Yy......yY...',
    '..oyYY....YYyo..',
    '.oo..Y....Y..oo.',
    '................',
  ]),
  /** A gun going off. */
  activeGuns: duty('activeGuns', [
    '................',
    '...........r....',
    '.........r..r.r.',
    '..........rFr...',
    '..oooooooorFFrr.',
    '.oobbbbbbdrFxxF.',
    '.odddddddorFxxF.',
    '..oooooooorFFrr.',
    '...ooooo..rFr...',
    '..WWWWWWWr..r.r.',
    '..WWWWWWWW.r....',
    '..ooo..ooo......',
    '.ooooo.oooo.....',
    '.oobo..oboo.....',
    '..ooo..ooo......',
    '................',
  ]),
  /** The same gun, quiet. */
  idleGuns: duty('idleGuns', [
    '................',
    '................',
    '................',
    '................',
    '..oooooooooooo..',
    '.oobbbbbbbbbbdo.',
    '.oddddddddddddo.',
    '..oooooooooooo..',
    '...ooooo........',
    '..ddddddddd.....',
    '..ddddddddddd...',
    '..ooo...ooo.....',
    '.oobo...oboo....',
    '.oooo...oooo....',
    '..oo.....oo.....',
    '................',
  ]),
  /** A carpenter's hammer and a nail half home. */
  carpenters: duty('carpenters', [
    '................',
    '....oooooo......',
    '..oosssssso.....',
    '.osssssssssoo...',
    '.osbbbbbbbbsso..',
    '.obbooccobbbbo..',
    '..oo.occo.oooo..',
    '.....occo.......',
    '.....occo..ssss.',
    '.....occo...sb..',
    '.....occo...sb..',
    '.....occo...sb..',
    '.....occo...sb..',
    '.....oCCo...sb..',
    '......oo....b...',
    '................',
  ]),
  /** The red cross. */
  surgeon: duty('surgeon', [
    '................',
    '................',
    '......rrrr......',
    '......rrrr......',
    '......rrrr......',
    '......rrrr......',
    '..rrrrrrrrrrrr..',
    '..rrrrrrrrrrrr..',
    '..rrrrrrrrrrrr..',
    '..rrrrrrrrrrrr..',
    '......rrrr......',
    '......rrrr......',
    '......rrrr......',
    '......rrrr......',
    '................',
    '................',
  ]),
  /** Two oars, crossed. */
  oars: duty('oars', [
    '................',
    '.xx..........xx.',
    '.xxx........xxx.',
    '.xxxx......xxxx.',
    '..xxxx....xxxx..',
    '...xxx....xxx...',
    '....xxo..oxx....',
    '......oooo......',
    '.......oo.......',
    '......oooo......',
    '.....oo..oo.....',
    '....oo....oo....',
    '...oo......oo...',
    '..oo........oo..',
    '.oo..........oo.',
    '................',
  ]),
  /** A mark, and the sights laid on it. */
  muskets: duty('muskets', [
    '................',
    '.......xx.......',
    '.......xx.......',
    '....xxxxxxxx....',
    '...xx..xx..xx...',
    '..xx........xx..',
    '..x...rrrr...x..',
    '.xxx..rrrr..xxx.',
    '.xxx..rrrr..xxx.',
    '..x...rrrr...x..',
    '..xx........xx..',
    '...xx..xx..xx...',
    '....xxxxxxxx....',
    '.......xx.......',
    '.......xx.......',
    '................',
  ]),
  /** A swab, its head of rope yarn. */
  swabbers: duty('swabbers', [
    '................',
    '............oo..',
    '...........ooo..',
    '..........ooo...',
    '.........ooo....',
    '........ooo.....',
    '.......ooo......',
    '.....yyoo.......',
    '...xxyyy........',
    '..xcxxyy........',
    '..xcxcxxx.......',
    '.xcxcxcxx.......',
    '.xcxcxcxx.......',
    '.xcxcxcx.A.A.A..',
    '..x.x.xAAAAAAAA.',
    '................',
  ]),
  /** A bucket, brim full. */
  bailers: duty('bailers', [
    '................',
    '.....oooooo.....',
    '....o......o....',
    '...o........o...',
    '..o..........o..',
    '.oooooooooooooo.',
    '.ouuuuuuuuuuuuo.',
    '..oWWWWWWWWWWo..',
    '..obbbbbbbbbbo..',
    '..oWWWWWWWWWWo..',
    '...oWWWWWWWWo...',
    '...obbbbbbbbo...',
    '...oWWWWWWWWo...',
    '....oWWWWWWo....',
    '....oooooooo....',
    '................',
  ]),
  /** A tankard with a head on it. */
  idlers: duty('idlers', [
    '................',
    '...xxx.xxx......',
    '..xxxxxxxxx.....',
    '.xxxxxxxxxxx....',
    '..YxxYYxYYYoo...',
    '..YYyxyyyyy.oo..',
    '..YYyyyyyyy..o..',
    '..YYyyyyyyy..o..',
    '..YYyyyyyyy..o..',
    '..YYyyyyyyy..o..',
    '..YYyyyyyyy.oo..',
    '..YYyyyyyyyoo...',
    '..YYyyyyyyy.....',
    '..ooooooooo.....',
    '................',
    '................',
  ]),
  /** A grappling iron on its line. */
  grapple: duty('grapple', [
    '.......yY.......',
    '.......Yy.......',
    '......ssss......',
    '......s..s......',
    '......ssss......',
    '.......ss.......',
    '.s.....ss.....s.',
    'sss....ss....sss',
    '.s.....ss.....s.',
    '.ss....ss....ss.',
    '..s....ss....s..',
    '..sss..ss..sss..',
    '....ssssssss....',
    '......ssss......',
    '................',
    '................',
  ]),
  /** A boat pulling across, hands in her. */
  transfer: duty('transfer', [
    '................',
    '................',
    '....oo..oo..oo..',
    '....ff..ff..ff..',
    '...uuu.uuu.uuu..',
    '...uuu.uuu.uuu..',
    '.xxxxxxxxxxxxxx.',
    '..xooooooooooxx.',
    '..xxxxxxxxxxxx..',
    '...xxxxxxxxxx...',
    '....xxxxxxxx....',
    '................',
    '.AA.AAA.AAA.AAA.',
    '.AAAAAAAAAAAAAA.',
    '................',
    '................',
  ]),
};
