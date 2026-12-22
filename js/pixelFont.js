// The start screen's lettering: a plain capital alphabet, seven pixels high,
// for its buttons and motto, and the six big letters that spell SHIPSHAPE,
// drawn small and smoothed up to twice the size.

/** The small capitals, five pixels wide (I three), a row a string. */
const SMALL = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '##..#', '#.#.#', '#..##', '#..##', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '.#.#.', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '"': ['#.#', '#.#', '#.#', '...', '...', '...', '...'],
  ' ': ['...', '...', '...', '...', '...', '...', '...'],
};

/** The title's letters, at half their size: heavy stems, cut serifs. */
const BIG = {
  S: ['..####.#.', '.##...##.', '###....#.', '###......', '#####....', '.######..', '..######.', '....#####', '......###', '.#....###', '.##...##.', '.#.####..'],
  H: ['####..####', '.###..###.', '.###..###.', '.###..###.', '.###..###.', '.########.', '.########.', '.###..###.', '.###..###.', '.###..###.', '.###..###.', '####..####'],
  I: ['#####', '.###.', '.###.', '.###.', '.###.', '.###.', '.###.', '.###.', '.###.', '.###.', '.###.', '#####'],
  P: ['#######..', '.###..##.', '.###..###', '.###..###', '.###..###', '.###..##.', '.######..', '.###.....', '.###.....', '.###.....', '.###.....', '#####....'],
  A: ['....##....', '....###...', '...####...', '...#.##...', '..##.###..', '..#..###..', '..#...##..', '.########.', '.#....###.', '.#....###.', '##.....###', '###...####'],
  E: ['########.', '.###...#.', '.###.....', '.###..#..', '.###.##..', '.######..', '.###.##..', '.###..#..', '.###.....', '.###....#', '.###...##', '########.'],
};

/** Rows of letters as a grid of true and false. */
const gridOf = (rows) => rows.map((r) => [...r].map((c) => c === '#'));

/** A grid twice the size, its corners cut so slopes run smooth (the old Scale2x rule). */
function doubled(g) {
  const at = (x, y) => Boolean(g[y]?.[x]);
  const out = [];
  g.forEach((row, y) => {
    const top = [];
    const foot = [];
    row.forEach((e, x) => {
      const [b, d, f, h] = [at(x, y - 1), at(x - 1, y), at(x + 1, y), at(x, y + 1)];
      const cut = b !== h && d !== f;
      top.push(cut && d === b ? d : e, cut && b === f ? f : e);
      foot.push(cut && d === h ? d : e, cut && h === f ? f : e);
    });
    out.push(top, foot);
  });
  return out;
}

/** Set `text` in one line: `{ w, h, dots }`, each dot an x, a y and the number of its letter. */
function set(text, letters, gap) {
  const dots = [];
  let x = 0;
  let h = 0;
  [...text].forEach((ch, n) => {
    const g = letters[ch];
    g.forEach((row, y) => row.forEach((on, i) => { if (on) dots.push([x + i, y, n]); }));
    x += g[0].length + gap;
    h = g.length;
  });
  return { w: x - gap, h, dots };
}

const SMALL_GRIDS = Object.fromEntries(Object.entries(SMALL).map(([k, v]) => [k, gridOf(v)]));
const BIG_GRIDS = Object.fromEntries(Object.entries(BIG).map(([k, v]) => [k, doubled(gridOf(v))]));

/** `text` in the small capitals. */
export const smallText = (text) => set(text, SMALL_GRIDS, 1);

/** `text` in the small capitals, leaning as a quotation does: a dot to the right for every three rows up, and spaced wider to stay clear. */
export function leaningText(text) {
  const t = set(text, SMALL_GRIDS, 2);
  const lean = (y) => Math.floor((t.h - 1 - y) / 3);
  return { ...t, w: t.w + lean(0), dots: t.dots.map(([x, y, n]) => [x + lean(y), y, n]) };
}

/** `text` in the title's big letters (only those that spell SHIPSHAPE). */
export const bigText = (text) => set(text, BIG_GRIDS, 0);
