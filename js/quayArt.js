// What stands about a harbour's quays, drawn by hand to the sailor's scale: casks, crates, bales and sacks, anchors, spare guns and shot, timber, a boat hauled out, bollards, cranes and the lights on the moles' ends. Like
// him each stands upright on the screen whichever way its quay runs, so it's known at a glance. (Worked out point by point from its height, as the buildings are, a thing so small came out as a brown square.) `townArt.js` puts them
// into the picture of the town, where a port's plan says (`goods`, `bollards` and the cranes and lights of its `dockside`, ports.js). No DOM.

/** What the letters of the drawings stand for: a ramp and a tone of it (palette.js). */
const INKS = {
  a: ['wood', 0], b: ['wood', 1], c: ['wood', 2], d: ['wood', 3], e: ['wood', 4], f: ['wood', 5],
  k: ['iron', 0], l: ['iron', 1], m: ['iron', 2], n: ['iron', 3], o: ['iron', 4],
  R: ['ochre', 0], p: ['ochre', 1], q: ['ochre', 3],
  s: ['canvas', 0], t: ['canvas', 1], u: ['canvas', 2], v: ['canvas', 3],
  y: ['white', 1], z: ['white', 2], w: ['white', 3], W: ['white', 4], x: ['white', 5],
};
/** A drawing in rows of letters, as pixels `[x, y, ramp, tone]` from the middle of its foot. */
const drawn = (rows) => rows.flatMap((row, j) => [...row].flatMap((c, i) => (INKS[c] ? [[i - (row.length >> 1), j - rows.length + 1, ...INKS[c]]] : [])));
/** Several of them set down together, each `[drawing, x, y]`, the furthest first. */
const group = (...of) => of.flatMap(([px, dx, dy]) => px.map(([x, y, r, k]) => [x + dx, y + dy, r, k]));

const CASK = drawn(['..cccc..', '.ceefec.', '.cddddc.', 'bcddedcb', 'lmmnnmlk', 'bcdeedcb', 'bcdeedcb', 'lmmnnmlk', '.bcddcb.', '..bbbb..']);
/** ...and one on its side, its head toward us. */
const HEAD = drawn(['..mmml..', '.mceecl.', 'mcedddcl', 'mdeccdbl', 'mddccdbl', 'lcdddcbk', '.lcdcbk.', '..kkkk..']);
const CRATE = drawn(['.eeeeeeeeee.', '.effffffffe.', '.eeeeeeeeee.', 'cccccccccccc', 'cdbddddddbdc', 'cddbddddbddc', 'cdddbddbdddc', 'cddddbbddddc', 'cdddbddbdddc', 'cddbddddbddc', 'cbbbbbbbbbbc']);
const SACK = drawn(['...tst....', '..suuts...', '.suvvuts..', '.uvvvvuts.', 'suvvvuuuts', 'suuvuuutts', '.stuuttts.', '..ssssss..']);
const BALE = drawn(['.uuuuuuuuuuu.', 'uvvpvvvvvpvvu', 'uvvpvvvvvpvvu', 'tttRtttttRttt', 'tuupuuuuupuus', 'tuupuuuuupuus', 'tuupuuuuupuus', 'sttRtttttRtts', '.sssssssssss.']);
const COIL = drawn(['...qqqqqq...', '.qqppppppqq.', 'qppRRRRRRppq', 'qpRkkkkkkRpq', 'qqppRRRRppqq', 'pqqqppppqqqp', 'pppqqqqqqppp', '.RRppppppRR.', '...RRRRRR...']);
const ANCHOR = drawn([
  '........nn.........', '.......n..m........', '.......m..l........', '........ml.........', '.deeeeeeommeeeeeed.', '.bccccccmllcccccca.', '........nml........', '........nml........', '........nml........',
  '........nml........', '.n......nml......m.', 'nno.....nml.....mml', '.nmm....nml....mml.', '..nmmm..nml..mmml..', '...kmmmmmmlmmmml...', '.....kklllllkk.....', '........kk.........']);
const GUN = drawn(['...mm...............mm.', 'mlmnnnnnnnnnnnnnnnnnnnm', 'nmmmmmmmmmmmmmmmmmmmmmk', 'mlllllllllllllllllllllk', '..lkklllllllllllllllkk.']);
/** Spare guns, landed from the ships and laid in a row on two baulks. */
const GUNS = group([drawn(['cd...............cd', 'cd...............cd', 'cd...............cd', 'cd...............cd', 'cd...............cd', 'cd...............cd', 'cd...............cd', 'cd...............cd', 'cd...............cd', 'bb...............bb', 'bb...............bb', 'bb...............bb', 'bb...............bb', 'bb...............bb', 'bb...............bb', 'bb...............bb', 'aa...............aa']), 0, 0], [GUN, 0, -11], [GUN, 0, -6], [GUN, 0, -1]);
/** Round shot in a pyramid, on a frame of timber. */
const BALL = drawn(['.nm.', 'nomm', 'mmml', '.lk.']);
const SHOT = group([drawn(['cddddddddddddddddc', 'baaaaaaaaaaaaaaaab']), 0, 0], ...[4, 3, 2, 1].flatMap((n, row) => Array.from({ length: n }, (_, k) => [BALL, (k - (n - 1) / 2) * 4 | 0, -1 - row * 3])));
/** Logs in the rough, stacked to season, their sawn ends toward us and the length of them running away: `rows` of so many. */
function logs(rows) {
  const END = ['.dcdb.', 'dfefeb', 'cefcfb', 'dfefeb', '.bbba.'], long = 17, out = [];
  rows.forEach((n, row) => {
    for (let k = 0; k < n; k++) {
      const x = Math.round((k - (n - 1) / 2) * 6), y = -row * 4;
      for (let t = 0; t < long; t++) 'cdedcb'.split('').forEach((c, i) => out.push([x + i - 3, y - 4 - t, ...INKS[(t * 7 + i * 3 + k) % 23 === 0 ? 'b' : c]]));
      out.push(...drawn(END).map(([i, j, r, c]) => [x + i, y + j, r, c]));
    }
  });
  return out;
}
/** Sawn planks, piled square with laths between to let the air through. */
const PLANKS = drawn([
  '.effffffffffffffffffffffffffe.', '.eeeeeeeeeeeeeeeeeeeeeeeeeeee.', '.effffffffeffffffffffffffffee.', '.eeeeeeeeeeeeeeeeeeeeeeeeeeee.', '.efffffffffffffffffeffffffffe.', 'deeeeeeeeeeeeeeeeeeeeeeeeeeeed', 'dddddddddddddddddddddddddddddc',
  'aaccaaaaaaaaaccaaaaaaaaaaccaaa', 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeec', 'dddddddddddddddddddddddddddddc', 'aaccaaaaaaaaaccaaaaaaaaaaccaaa', 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeec', 'cddddddddddddddddddddddddddddb', '..bb.........bb..........bb...']);
/** A ship's boat, hauled out on chocks to be painted. */
const BOAT = drawn([
  '......eeeeeeeeeeeeeeeeeeeee.......', '...eeebbbbbcbbbbbbcbbbbbbeeeee....', '.eeaabbbbbbdbbbbbbdbbbbbbdbbbeeee.', 'eecabbbbbbbdbbbbbbdbbbbbbdbbbbbbee', 'xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeex', 'WxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxW', '.WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWw.', '.dddddddddddddddddddddddddddddddc.', '..zwwwwwwwwwwwwwwwwwwwwwwwwwwwwz..', '....zzwwwwwwwwwwwwwwwwwwwwwwzz....', '.......yyzzzzzzzzzzzzzzzzyy.......', '........aca............aca........', '.......baaab..........baaab.......']);
/** An iron bollard, for a ship's warps. */
const BOLLARD = drawn(['.nnm.', 'nonml', 'kmmlk', '.nml.', '.nml.', '.mll.', 'mllkk']);

/** A line of pixels from one point to another. */
function line(x0, y0, x1, y1, ink, thick = 1) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), out = [];
  for (let k = 0; k <= n; k++) for (let t = 0; t < thick; t++) out.push([Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n) + t, ...INKS[ink[Math.min(t, ink.length - 1)]]]);
  return out;
}
/** A dock crane: a stout post on a stone foot, stayed behind, its long jib out over the water to one side (`way`, -1 the left) with a bale in the slings, and the winch with its great spoked wheel at the back. */
function crane(way) {
  const px = [];
  for (let y = 0; y < 5; y++) for (let x = -7 + (y > 3 ? 1 : 0); x <= 7 - (y > 3 ? 1 : 0); x++) px.push([x, -y, 'lime', y === 4 ? 5 : x === 7 || y === 0 ? 1 : (x + (y >> 1) * 3) % 5 === 0 ? 1 : 3]);
  px.push(...line(12, -1, 2, -37, 'cb', 2)); // the stay behind
  for (let y = 4; y < 40; y++) ['e', 'd', 'c', 'b'].forEach((c, i) => px.push([i - 2, -y, ...INKS[c]]));
  px.push(...line(-1, -14, -22, -40, 'edb', 3), ...line(-2, -25, -9, -25, 'dc', 2), ...line(0, -39, -22, -41, 'k')); // the jib, a brace to it, and the tie from the head of the post to its end
  px.push(...line(-23, -40, -23, -19, 'R'), ...line(-23, -20, -27, -16, 'R'), ...line(-23, -20, -19, -16, 'R'), ...BALE.map(([x, y, r, c]) => [x - 23, y - 8, r, c]));
  for (let a = 0; a < 40; a++) px.push([8 + Math.round(6 * Math.cos((a * Math.PI) / 20)), -11 + Math.round(6 * Math.sin((a * Math.PI) / 20)), ...INKS[a > 20 && a < 36 ? 'd' : 'b']]);
  px.push(...line(2, -11, 14, -11, 'c'), ...line(8, -17, 8, -5, 'c'), ...line(4, -15, 12, -7, 'b'), ...line(4, -7, 12, -15, 'b'), [8, -11, 'iron', 3], [8, -12, 'iron', 1]);
  for (let x = -3; x <= 2; x++) px.push([x, -40, 'iron', 1]);
  return way < 0 ? px : px.map(([x, y, r, c]) => [-x, y, r, c]);
}
/** The light at a mole's end: a white tower, tapering, with a red band about it, a door and two windows, a railed gallery, and the lantern above under a red cap. */
function lighthouse() {
  const px = [], shade = (x, half) => [5, 5, 4, 4, 3, 2][Math.min(5, Math.floor(((x + half) / (2 * half + 1)) * 6))];
  for (let y = 0; y < 3; y++) for (let x = -9 + y; x <= 9 - y; x++) px.push([x, -y, 'lime', y === 2 ? 5 : x > 5 ? 1 : 3]);
  for (let y = 3; y < 31; y++) {
    const half = Math.round(6.4 - (y - 3) * 0.085), band = y > 15 && y < 22;
    for (let x = -half; x <= half; x++) { const s = shade(x, half); px.push(band ? [x, -y, 'red', s > 3 ? 2 : 1] : [x, -y, 'white', s]); }
  }
  for (let y = 3; y < 10; y++) for (let x = -1; x <= 1; x++) if (!(y === 9 && x)) px.push([x, -y, 'wood', x < 0 ? 1 : 0]);
  for (const y of [13, 14, 25, 26]) px.push([-1, -y, 'ink', 1], [0, -y, 'ink', 0]);
  for (let x = -7; x <= 7; x++) px.push([x, -31, 'lime', x > 4 ? 2 : 5], [x, -32, 'lime', 1], [x, -35, 'iron', 1], ...(x % 2 ? [] : [[x, -33, 'iron', 1], [x, -34, 'iron', 1]]));
  for (let y = 33; y < 41; y++) for (let x = -3; x <= 3; x++) px.push(y < 34 ? [x, -y, 'white', 3] : Math.abs(x) === 3 || x === 0 ? [x, -y, 'iron', 1] : [x, -y, 'gold', y > 38 ? 2 : 3]);
  [4, 4, 3, 2, 0, 0].forEach((half, k) => { for (let x = -half; x <= half; x++) px.push([x, -41 - k, k > 3 ? 'iron' : 'red', k > 3 ? 1 : x < 0 ? 3 : 1]); });
  return px;
}

/** Each thing by its name: its pixels, half its breadth and its height in them (`wide`, `high`), how deep the foot of it is (`deep`), and how high it stands (`tall`) to throw a shadow, units, from pixel `from` to `to` of it: all its breadth, or `r` pixels either side. */
const thing = (px, tall, r = null, deep = 3) => { const xs = px.map(([x]) => x), a = Math.min(...xs), b = Math.max(...xs); return { px, wide: Math.max(-a, b), high: -Math.min(...px.map(([, y]) => y)), tall, from: r == null ? a + 2 : -r, to: r ?? b - 2, deep }; };
export const GOODS = {
  casks: thing(group([CASK, 17, -5], [HEAD, -8, 0], [HEAD, 0, 0], [HEAD, 8, 0], [HEAD, -4, -7], [HEAD, 4, -7], [HEAD, 0, -14], [CASK, 21, 2]), 1.8),
  barrels: thing(group([CASK, -5, -5], [CASK, 5, -5], [CASK, -10, 1], [CASK, 0, 1], [HEAD, 11, 2]), 1.5),
  cargo: thing(group([CRATE, -7, -3], [CRATE, -5, -11], [BALE, 9, -4], [CRATE, 6, 3], [SACK, 18, 3]), 2.2),
  bales: thing(group([BALE, -7, 0], [BALE, 7, 0], [BALE, 0, -6], [SACK, 20, 2]), 1.8),
  sacks: thing(group([SACK, -5, -4], [SACK, 5, -4], [SACK, 0, -9], [SACK, -10, 1], [SACK, 0, 1], [SACK, 10, 1]), 1.6),
  coils: thing(group([COIL, -7, -2], [COIL, 8, 1], [COIL, 8, -3]), 1),
  anchor: thing(group([ANCHOR, 0, 0], [COIL, 17, 0]), 0.6),
  anchors: thing(group([ANCHOR, -13, -4], [ANCHOR, 9, 1]), 0.6),
  guns: thing(GUNS, 1.2, 9, 8),
  shot: thing(SHOT, 1.7, 7),
  logs: thing(logs([5, 4, 3]), 2.4, 12, 9),
  planks: thing(PLANKS, 1.8, 14, 5),
  boat: thing(BOAT, 1.8, 15, 4),
  bollard: thing(BOLLARD, 0.8, 1, 1),
  crane: thing(crane(-1), 7, 2, 2),
  craneRight: thing(crane(1), 7, 2, 2),
  light: thing(lighthouse(), 8, 5, 4),
};
