// The game's pixel lettering. For the start screen, a plain capital alphabet, seven pixels high,
// for its motto, and the six big letters that spell SHIPSHAPE,
// drawn small and smoothed up to twice the size. For those who speak in the campaign (`speaker.js`), the same
// capitals with small letters, figures, stops and accents to go with them, set in lines.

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

/** `text` in the small capitals, leaning as a quotation does: a dot to the right for every three rows up, and spaced wider to stay clear. */
export function leaningText(text) {
  const t = set(text, SMALL_GRIDS, 2);
  const lean = (y) => Math.floor((t.h - 1 - y) / 3);
  return { ...t, w: t.w + lean(0), dots: t.dots.map(([x, y, n]) => [x + lean(y), y, n]) };
}

/** `text` in the title's big letters (only those that spell SHIPSHAPE). */
export const bigText = (text) => set(text, BIG_GRIDS, 0);

/** What goes with the capitals in print: each letter's rows from the top of a capital down, two more below the line for those with tails. */
const PRINT = {
  a: ['', '', '.###.', '....#', '.####', '#...#', '.####'],
  b: ['#....', '#....', '####.', '#...#', '#...#', '#...#', '####.'],
  c: ['', '', '.###', '#...', '#...', '#...', '.###'],
  d: ['....#', '....#', '.####', '#...#', '#...#', '#...#', '.####'],
  e: ['', '', '.###.', '#...#', '#####', '#....', '.###.'],
  f: ['.##', '#..', '###', '#..', '#..', '#..', '#..'],
  g: ['', '', '.####', '#...#', '#...#', '#...#', '.####', '....#', '.###.'],
  h: ['#...', '#...', '###.', '#..#', '#..#', '#..#', '#..#'],
  i: ['#', '.', '#', '#', '#', '#', '#'],
  j: ['..#', '...', '..#', '..#', '..#', '..#', '..#', '#.#', '.#.'],
  k: ['#...', '#...', '#..#', '#.#.', '##..', '#.#.', '#..#'],
  l: ['#.', '#.', '#.', '#.', '#.', '#.', '.#'],
  m: ['', '', '##.#.', '#.#.#', '#.#.#', '#.#.#', '#.#.#'],
  n: ['', '', '###.', '#..#', '#..#', '#..#', '#..#'],
  o: ['', '', '.###.', '#...#', '#...#', '#...#', '.###.'],
  p: ['', '', '####.', '#...#', '#...#', '#...#', '####.', '#....', '#....'],
  q: ['', '', '.####', '#...#', '#...#', '#...#', '.####', '....#', '....#'],
  r: ['', '', '#.##', '##..', '#...', '#...', '#...'],
  s: ['', '', '.###', '#...', '.##.', '...#', '###.'],
  t: ['.#.', '.#.', '###', '.#.', '.#.', '.#.', '..#'],
  u: ['', '', '#..#', '#..#', '#..#', '#..#', '.###'],
  v: ['', '', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  w: ['', '', '#...#', '#...#', '#.#.#', '#.#.#', '.#.#.'],
  x: ['', '', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  y: ['', '', '#..#', '#..#', '#..#', '#..#', '.###', '...#', '.##.'],
  z: ['', '', '####', '...#', '.##.', '#...', '####'],
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  1: ['.#.', '##.', '.#.', '.#.', '.#.', '.#.', '###'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  3: ['.###.', '#...#', '....#', '..##.', '....#', '#...#', '.###.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  7: ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  '.': ['', '', '', '', '', '', '#'],
  ',': ['', '', '', '', '', '.#', '.#', '#.'],
  ':': ['', '', '#', '', '', '', '#'],
  ';': ['', '', '.#', '', '', '.#', '.#', '#.'],
  '!': ['#', '#', '#', '#', '#', '', '#'],
  '?': ['.###.', '#...#', '....#', '..##.', '..#..', '', '..#..'],
  '‘': ['.#', '#.', '#.'],
  '’': ['.#', '.#', '#.'],
  '“': ['.#..#', '#..#.', '#..#.'],
  '”': ['.#..#', '.#..#', '#..#.'],
  '-': ['', '', '', '', '###'],
  '–': ['', '', '', '', '#####'],
  '(': ['.#', '#.', '#.', '#.', '#.', '#.', '.#'],
  ')': ['#.', '.#', '.#', '.#', '.#', '.#', '#.'],
  '&': ['.##..', '#..#.', '#..#.', '.##..', '#.#.#', '#..#.', '.##.#'],
  '/': ['....#', '...#.', '...#.', '..#..', '.#...', '.#...', '#....'],
  ' ': ['..'],
};
/** The marks set over a letter: how each is drawn, two pixels high. */
const MARKS = {
  '\u0300': ['#.', '.#'], '\u0301': ['.#', '#.'], '\u0302': ['.#.', '#.#'], '\u0303': ['.#.#', '#.#.'], '\u0308': ['#.#'], '\u030a': ['.#.', '#.#'], '\u0327': ['.#', '#.'],
};
/** Pixels from the top of a line of print to the top of its capitals (for the accents over them), from one line to the next, and between letters. */
const HEADROOM = 2;
export const LINE = 13;
const APART = 1;

/** One letter of print, with its accents: its width and its dots. Null if there's no such letter, for the page's own print to be used instead. */
const cut = new Map();
function letter(ch) {
  if (!cut.has(ch)) {
    const [base, ...marks] = ch.normalize('NFD'), plain = base === "'" ? '’' : base === '—' ? '–' : base, rows = PRINT[plain] ?? SMALL[plain];
    if (!rows || marks.some((m) => !MARKS[m])) cut.set(ch, null);
    else {
      const w = Math.max(...rows.map((r) => r.length)), dots = [];
      const under = marks.length && 'ij'.includes(base) ? 2 : 0; // (an accent takes the place of the dot)
      rows.forEach((r, y) => { if (y >= under) [...r].forEach((c, x) => { if (c === '#') dots.push([x, y + HEADROOM]); }); });
      for (const m of marks) {
        const rows = MARKS[m], top = m === '\u0327' ? HEADROOM + 7 : base >= 'a' ? HEADROOM + (rows.length > 1 ? -1 : 0) : 0, x0 = Math.floor((w - rows[0].length) / 2);
        rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') dots.push([x + x0, y + top]); }));
      }
      cut.set(ch, { w, dots });
    }
  }
  return cut.get(ch);
}

/** Whether every letter of `text` can be printed. */
export const printable = (text) => [...text.normalize('NFC')].every(letter);

/** `text` in print, in lines no longer than `width` pixels, broken between words: `{ lines, dots }`, how many lines there are, and for each letter, in order, its own dots. */
export function printed(text, width) {
  const dots = [];
  let x = 0, line = 0;
  const wide = (word) => [...word].reduce((n, ch) => n + letter(ch).w + APART, 0);
  text.normalize('NFC').split(' ').forEach((word, k) => {
    const space = k ? letter(' ').w + 2 * APART : 0;
    if (k && x + space + wide(word) - APART > width) { x = 0; line++; dots.push([]); } else if (k) { x += space; dots.push([]); }
    for (const ch of word) {
      const { w, dots: at } = letter(ch);
      dots.push(at.map(([i, j]) => [x + i, line * LINE + j]));
      x += w + APART;
    }
  });
  return { lines: line + 1, dots };
}
