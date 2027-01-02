// Men on foot ashore: which ground they can cross, the way up to a battery from the water (`Approach`), for hands landed from a boat to storm it or join it, and for a ship's going back to her in one, and the way by land from one battery to another (`walk`).
// They go by the ways there are, and no other: never up a cliff, over a wall that's standing, through a house or by water over their heads. Rules only, no DOM.

import { FORT, RAISED, TERRAIN, TRANSFER } from './config.js';
import { inBox, inRing } from './util.js';
import { STAIRS, byStairs } from './town.js';
import { BOAT_PLAN } from './boats.js';
import { nearestOnHull } from './hitbox.js';

const CELL = 1.5;      // units between the points the ground is looked at
const REACH = 170;     // units each way from a battery that the way to it is looked for: a landing further off than that is no use to anyone
const CLIMB = 1.15;    // the steepest a man goes up or down, a unit up for each along: a fort's ramp, and a hill behind a bluff, but not the bluff's face
const HOP = 9;         // units at most between a boat lying at a quay and the top of the steps up it
const STREET = 2.4;    // half the breadth of a town's streets
const STEP = 1.6;      // ...and the most he'll step up or down at once: not on or off the side of a ramp or a causeway
const FOOT = 3.5;      // units from the end of one over which it comes down to the ground
const GATE = 6;        // units about the middle of a gate that are open: through it, and the trodden ground before it and behind
const KERB = 1.2;      // how far in from the back edge of a fort that's built up its kerb is
const SHEER = 3.6;     // units from a wall that rises sheer from the water, with no foot to it, that are up against it all the same: enough that no square slips between
const LANDING = 3;     // seconds it's worth to a boat not to have to land her men and begin over again: it's why she looks no further than she must
const APART = 22;      // units between two landings for a battery that are told apart (`landings`)
const ROUND = 240;     // units of ground beyond the outermost of a land's batteries that a way between two of them may take
const NONE = 0, WET = 1, LAND = 2, EDGE = 3, UNSEEN = 4; // where nobody and nothing goes; water for a boat; ground; and the water's edge, waded from a boat to the ground, or a flight of steps; and ground nobody's looked at yet

/** How far a point is from a run of points. */
function offRun(pts, x, y) {
  let d = Infinity;
  for (let k = 0; k < pts.length - 1; k++) {
    const [ax, ay] = pts[k], ex = pts[k + 1][0] - ax, ey = pts[k + 1][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    d = Math.min(d, Math.hypot(x - ax - ex * t, y - ay - ey * t));
  }
  return d;
}

/**
 * How high the ground a man could stand on is at a point of the frame of `survey`'s land (`Survey`, chart.js), or null where he can't: in the sea, on a wall or against the face of one, in a house, on bare rock.
 * (Whether he can get from one place to the next is another matter: `CLIMB`.) A step into the water at its edge he can take (0).
 */
export function footing(survey, x, y) {
  let made = null; // ground that's been built, whatever lies under it
  for (const w of survey.works) {
    const way = w.onWay(x, y);
    // (It comes down to the ground at the end of it: a ramp that leads on to no causeway, evenly all the way, or its last few units would be too steep for a man.)
    if (way?.d > 0) made = way.ramp && !w.causeway ? w.high * (1 - way.along / w.ramp) : way.h * Math.min(1, Math.hypot(x - w.ends[0], y - w.ends[1]) / FOOT);
    if (!inBox(w.near, x, y)) continue;
    const { d, wide } = w.face(x, y);
    if (w.wings.length && w.walled(x, y)) return null;
    if (d > 0) {
      const at = w.within(x, y);
      if (w.walled(x, y) || (w.high && at.behind < KERB && !at.open)) return null;
      return w.high || survey.bluffs.reduce((h, b) => Math.max(h, b.made ? 0 : b.rise(x, y)), 0);
    }
    if (made == null && w.high && d > -wide) return null; // against the foot of its walls
  }
  if (made != null) return made;
  const { town } = survey;
  if (town && inBox(town.box, x, y)) {
    const { streets, market, gates } = town.plan;
    if (gates.some((g) => Math.hypot(x - g.x, y - g.y) < GATE)) return 0;
    for (const p of town.parts) {
      if (!inBox(p.near, x, y)) continue;
      const { d } = inRing(p.ring, x, y);
      if (p.name === 'walls' ? d > -1 : d > 0) {
        // In the town he keeps to its streets and its market, and goes in and out by the gates.
        if (p.name === 'walls' && (streets.some((s) => offRun(s, x, y) < STREET) || Math.hypot(x - market[0], y - market[1]) < market[2])) return 0;
        if (p.name === 'castle' || p.name === 'tower' || p.name === 'seawall' || p.name === 'walls') return null;
        return town.housed(x, y) ? null : 0; // along a quay, or the mole
      }
    }
  }
  // (The way out of a fort is made clear of rocks as far as it goes.)
  if (survey.stony(x, y) && !survey.works.some((w) => inBox(w.clear, x, y) && offRun(w.out, x, y) < RAISED.fort.path)) return null;
  const h = survey.chart.at(x, y);
  return h > 0 ? survey.bluffs.reduce((r, b) => Math.max(r, b.made ? 0 : b.rise(x, y)), 0) : null;
}

/**
 * The way by the points `path` for a man who goes `off` units to one side of the middle of it, so that a party goes in a huddle and not one behind another: as far to that side as there's ground for him at each turn of it, and no
 * further. `land` is what it lies on (`Island`, or a sea of them).
 */
export function besides(land, path, off) {
  if (!off) return path.map(({ x, y }) => ({ x, y }));
  const isle = (p) => land?.isles?.find((i) => i.height(p.x, p.y) > 0) ?? land;
  return path.map((p, k) => {
    const a = path[Math.max(0, k - 1)], b = path[Math.min(path.length - 1, k + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const on = isle(p);
    const at = (d) => ({ x: p.x - ((b.y - a.y) / l) * d, y: p.y + ((b.x - a.x) / l) * d });
    const good = [off, off / 2].map(at).find((q) => !on?.survey || footing(on.survey, q.x - on.dx, q.y - on.dy) != null);
    return good ?? { x: p.x, y: p.y };
  });
}

/** Whether a point is on something built, or up against it: a wall's foot in the sea is no place to wade. */
const built = (survey, x, y) => survey.works.some((w) => w.under(x, y) > (w.recipe.sheer ? -SHEER : 0)) || (survey.town?.under(x, y) ?? -99) > (survey.town?.plan.sheer ? -SHEER : 0);

/** Whether a point is by the foot of a flight of steps up a quay or a mole: the only way up one from a boat. */
const stairs = (survey, x, y) => !!survey.town?.plan.stairs.some((s) => { const { out, along } = byStairs(s, x, y); return Math.abs(along) < STAIRS.half && out > -STAIRS.deep && out < HOP; });

/** A heap of numbers in order of `cost`, least first. */
class Heap {
  #at = [];

  constructor(cost) { this.cost = cost; }

  get size() { return this.#at.length; }

  push(n, v) {
    const a = this.#at;
    let k = a.length;
    a.push([v, n]);
    while (k) { const p = (k - 1) >> 1; if (a[p][0] <= v) break; a[k] = a[p]; k = p; a[k] = [v, n]; }
  }

  pop() {
    const a = this.#at, top = a[0], last = a.pop();
    if (a.length) {
      let k = 0;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= a.length) break;
        if (c + 1 < a.length && a[c + 1][0] < a[c][0]) c++;
        if (a[c][0] >= last[0]) break;
        a[k] = a[c]; k = c;
      }
      a[k] = last;
    }
    return top;
  }
}

/** The ground (and the water) about one or more batteries, in squares, with how long it takes from everywhere to the back of one of them (`cost`, seconds) and which square is next on the way there (`next`). */
class Ground {
  /** The box from (`x0`, `y0`), `n` squares by `m`, of `land` (`Island`). */
  constructor(land, x0, y0, n, m) {
    Object.assign(this, { land, x0, y0, n, m, kind: new Uint8Array(n * m), high: new Float32Array(n * m) });
  }

  /** Begin a reckoning: nowhere's been reached. */
  clear() {
    this.cost = new Float64Array(this.n * this.m).fill(Infinity);
    this.next = new Int32Array(this.n * this.m).fill(-1);
  }

  /** What there is in a square. */
  kindOf(k) { return this.kind[k]; }

  /** The square a point is in, or -1 off the edge. */
  cell(x, y) {
    const i = Math.round((x - this.x0) / CELL), j = Math.round((y - this.y0) / CELL);
    return i < 1 || j < 1 || i > this.n - 2 || j > this.m - 2 ? -1 : j * this.n + i;
  }

  /** The middle of a square. */
  point(k) { return { x: this.x0 + (k % this.n) * CELL, y: this.y0 + Math.floor(k / this.n) * CELL }; }

  /** The square of ground nearest a point, that a man can stand on. */
  near(p) {
    const at = this.cell(p.x, p.y);
    for (let r = 0; r < 8; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (this.kindOf(at + j * this.n + i) === LAND) return at + j * this.n + i;
    return at;
  }

  /** Nobody walks through battery `fort`: its own guns and walls are in the way, all but the back of it, that they make for. Returns where that is. */
  shut(fort) {
    const { stern, stem } = fort.plan.lines, door = stern - 0.8, c = Math.cos(fort.heading), s = Math.sin(fort.heading);
    for (let u = stern; u <= stem; u += CELL * 0.6) for (let v = -fort.plan.halfWidth(u); v <= fort.plan.halfWidth(u); v += CELL * 0.6) { const k = this.cell(fort.x + u * c - v * s, fort.y + u * s + v * c); if (k >= 0) this.kind[k] = NONE; }
    return { x: fort.x + door * c, y: fort.y + door * s };
  }

  /** How long the way takes from every square of one `kind`, from the `starts` ([square, seconds, the one it's come to from]). */
  spread(kind, starts, slow) {
    const { n, m, cost, next } = this, heap = new Heap();
    for (const [k, v, to = -1] of starts) if (v < cost[k]) { cost[k] = v; next[k] = to; heap.push(k, v); }
    const steps = [[1, 1], [-1, 1], [n, 1], [-n, 1], [n + 1, 1.4142], [n - 1, 1.4142], [1 - n, 1.4142], [-1 - n, 1.4142]];
    while (heap.size) {
      const [v, k] = heap.pop();
      if (v > cost[k] + 1e-6) continue;
      const i = k % n;
      if (i < 1 || i > n - 2 || k < n || k >= n * (m - 1)) continue;
      for (const [o, l] of steps) {
        const q = k + o;
        if (this.kindOf(q) !== kind || (l > 1 && (this.kindOf(k + (o > 0 ? (o > n ? 1 : -1) : (o < -n ? -1 : 1))) !== kind || this.kindOf(k + (o > 0 ? n : -n)) !== kind))) continue;
        if (kind === LAND && Math.abs(this.high[q] - this.high[k]) > Math.min(STEP, CLIMB * CELL * l)) continue;
        const w = v + l * CELL * slow;
        if (w < cost[q] - 1e-6) { cost[q] = w; next[q] = k; heap.push(q, w); }
      }
    }
  }

  /** Whether the ground between two squares can be crossed straight. */
  straight(a, b, kind) {
    const p = this.point(a), q = this.point(b), m = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / (CELL * 0.5));
    let last = a;
    for (let t = 1; t <= m; t++) {
      const k = this.cell(p.x + ((q.x - p.x) * t) / m, p.y + ((q.y - p.y) * t) / m);
      if (this.kindOf(k) !== kind || Math.abs(this.high[k] - this.high[last]) > STEP) return false;
      last = k;
    }
    return true;
  }

  /** From square `k` on, by squares of its own kind, the points of the way, cut straight where it can be. */
  run(k) {
    const kind = this.kind[k], all = [k];
    while (this.next[all.at(-1)] >= 0 && this.kind[this.next[all.at(-1)]] === kind) all.push(this.next[all.at(-1)]);
    const out = [all[0]];
    for (let i = 0; i < all.length - 1;) {
      let j = Math.min(all.length - 1, i + 40);
      while (j > i + 1 && !this.straight(all[i], all[j], kind)) j--;
      out.push(all[j]);
      i = j;
    }
    return { cells: out, last: all.at(-1) };
  }
}

/**
 * The ways to a battery ashore, from everywhere about it: by land from its open back, out by the gate of the fort it's the front of (`Plinth`), and on from every shore they lead to by water, for a boat. Worked out once, at first need
 * (about a tenth of a second), as neither moves.
 */
export class Approach extends Ground {
  /** `land` is the battle's (`Island`), `fort` the battery. */
  constructor(land, fort) {
    const n = Math.ceil((2 * REACH) / CELL), survey = land.survey;
    super(land, fort.x - REACH, fort.y - REACH, n, n);
    this.fort = fort;
    const { kind, high } = this;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = this.x0 + i * CELL, y = this.y0 + j * CELL, k = j * n + i, h = footing(survey, x - land.dx, y - land.dy);
      if (h != null) { kind[k] = LAND; high[k] = h; }
      else if (land.clearance(x, y) > TERRAIN.boatRoom && (!built(survey, x - land.dx, y - land.dy) || stairs(survey, x - land.dx, y - land.dy))) kind[k] = WET;
      else if ((land.height(x, y) <= 0 && !built(survey, x - land.dx, y - land.dy)) || stairs(survey, x - land.dx, y - land.dy)) kind[k] = EDGE;
    }
    this.door = this.shut(fort);
    this.clear();
    this.spread(LAND, [[this.near(this.door), 0]], 1 / FORT.run);
    // Then the water, from every shore they can reach.
    const shores = [], ways = Array.from({ length: 16 }, (_, k) => [Math.cos((k * Math.PI) / 8), Math.sin((k * Math.PI) / 8)]);
    for (let k = n; k < n * (n - 1); k++) {
      if (kind[k] !== WET || [k + 1, k - 1, k + n, k - n].every((q) => kind[q] === WET)) continue;
      // Water by the shore, or by a quay: the ground men get to from it soonest, wading or up the steps, with no wall between.
      const p = this.point(k);
      let best = -1, least = Infinity;
      for (const [cx, cy] of ways) for (let r = CELL; r <= HOP; r += CELL) {
        const q = this.cell(p.x + cx * r, p.y + cy * r);
        if (q < 0 || kind[q] === NONE) break;
        if (kind[q] !== LAND) continue;
        if (this.high[q] > STEP / 2) break; // (not up the side of a causeway)
        const v = this.cost[q] + r / FORT.run;
        if (v < least) { least = v; best = q; }
        break;
      }
      if (best >= 0) shores.push([k, least + LANDING, best]);
    }
    this.spread(WET, shores, 1 / TRANSFER.boatSpeed);
  }

  /**
   * The way in for a boat at `at`: the `course` she pulls (points), where she lies to land her men (`x`, `y`), and the `path` they take from there on foot, to the back of the battery. Null if there's none. From further off than has been
   * looked into, she's first to come where it has.
   */
  by(at) {
    const edge = REACH - 3 * CELL, x = Math.max(-edge, Math.min(edge, at.x - this.fort.x)) + this.fort.x, y = Math.max(-edge, Math.min(edge, at.y - this.fort.y)) + this.fort.y;
    let k = this.cell(x, y);
    if (this.kind[k] !== WET || !(this.cost[k] < Infinity)) {
      // Some way inside the shallows, or against a hull: the nearest open water from there.
      let best = -1, least = Infinity;
      for (let j = -12; j <= 12; j++) for (let i = -12; i <= 12; i++) { const q = k + j * this.n + i, d = i * i + j * j; if (q >= 0 && q < this.kind.length && this.kind[q] === WET && this.cost[q] < Infinity && d < least) { least = d; best = q; } }
      // (Or, with a whole neck of land between, the nearest there is on any side of it: she has that to pull round first.)
      if (best < 0) for (let q = 0; q < this.kind.length; q++) if (this.kind[q] === WET && this.cost[q] < Infinity) { const i = (q % this.n) - (k % this.n), j = Math.floor(q / this.n) - Math.floor(k / this.n), d = i * i + j * j; if (d < least) { least = d; best = q; } }
      if (best < 0) return null;
      k = best;
    }
    const sea = this.run(k), shore = this.next[sea.last];
    if (shore < 0) return null;
    const course = sea.cells.map((q) => this.point(q)), path = [...this.run(shore).cells.map((q) => this.point(q)), this.door];
    return { ...this.point(sea.last), course, path, seconds: this.cost[k] };
  }

  /** Every place a boat may land men for it, whichever way she comes, as `by` has each: for showing a captain the ways there are. */
  get landings() {
    if (this.found) return this.found;
    this.found = [];
    for (const r of [50, 95, 140]) for (let a = 0; a < 16; a++) {
      const at = { x: this.fort.x + r * Math.cos((a * Math.PI) / 8), y: this.fort.y + r * Math.sin((a * Math.PI) / 8) };
      if (this.kind[this.cell(at.x, at.y)] !== WET) continue;
      const way = this.by(at);
      if (way && !this.found.some((w) => Math.hypot(w.x - way.x, w.y - way.y) < APART)) this.found.push(way);
    }
    return this.found;
  }
}

/** The ground the batteries of one land stand on, looked at a square at a time, as somebody comes to it, and kept for them all. */
class Field extends Ground {
  constructor(land, forts) {
    const xs = forts.map((f) => f.x), ys = forts.map((f) => f.y), x0 = Math.min(...xs) - ROUND, y0 = Math.min(...ys) - ROUND;
    super(land, x0, y0, Math.ceil((Math.max(...xs) + ROUND - x0) / CELL), Math.ceil((Math.max(...ys) + ROUND - y0) / CELL));
    this.kind.fill(UNSEEN);
    this.doors = new Map(forts.map((f) => [f, this.shut(f)]));
    this.root = null;       // the battery the ways were last reckoned to
    this.walks = new Map(); // from each of them, the way to each of the rest (`walk`), once somebody's asked
  }

  kindOf(k) {
    if (this.kind[k] === UNSEEN) {
      const p = this.point(k), h = footing(this.land.survey, p.x - this.land.dx, p.y - this.land.dy);
      this.kind[k] = h == null ? NONE : LAND;
      this.high[k] = h ?? 0;
    }
    return this.kind[k];
  }

  /** Reckon the ways to battery `fort` from everywhere, if they weren't the last reckoned. */
  about(fort) {
    if (this.root === fort) return;
    this.root = fort;
    this.clear();
    this.spread(LAND, [[this.near(this.doors.get(fort)), 0]], 1 / FORT.run);
  }

  /** The way from battery `fort` to each of the others (null for one there's none to). */
  from(fort) {
    if (this.walks.has(fort)) return this.walks.get(fort);
    this.about(fort);
    const ways = new Map();
    for (const [to, door] of this.doors) {
      const k = this.near(door), seconds = this.cost[k];
      ways.set(to, to !== fort && seconds < Infinity ? { path: [this.doors.get(fort), ...this.run(k).cells.reverse().map((q) => this.point(q)), door], seconds } : null);
    }
    this.walks.set(fort, ways);
    return ways;
  }
}

/** The batteries of a battle (the one list its `Combat` keeps) → the ground each stands on, and what's known of it. */
const fields = new WeakMap();

/** The ground battery `fort` stands on, with every other on the same; null for one in the sea, or with no other to walk to. */
function fieldOf(fort) {
  const { grounds, posts } = fort;
  if (!grounds || !posts) return null;
  if (!fields.has(posts)) fields.set(posts, new Map());
  const known = fields.get(posts);
  if (!known.has(fort)) {
    const land = grounds.height(fort.x, fort.y) > 0 && (grounds.isles ? grounds.isles.find((i) => i.height(fort.x, fort.y) > 0) : grounds);
    const all = land?.survey ? posts.filter((o) => land.height(o.x, o.y) > 0) : [], field = all.length > 1 ? new Field(land, all) : null;
    for (const o of field ? all : [fort]) known.set(o, field);
  }
  return known.get(fort);
}

/**
 * The way on foot from one battery to another: the points of the `path`, from the open back of the one to the open back of the other, and the `seconds` it takes; or null if there's none, by land alone (one stands in the sea, or is cut off by water, a
 * cliff or a wall). The first asked for from each battery takes about a tenth of a second to find.
 */
export function walk(from, to) {
  return fieldOf(from)?.from(from).get(to) ?? null;
}

/** ...and from wherever a man is ashore, `at`, to a battery. */
export function walkTo(fort, at) {
  const field = fieldOf(fort), c = field ? field.cell(at.x, at.y) : -1;
  if (c < 0) return null;
  field.about(fort);
  const k = field.near(at);
  return field.cost[k] < Infinity ? { path: [...field.run(k).cells.map((q) => field.point(q)), field.doors.get(fort)], seconds: field.cost[k] } : null;
}

/**
 * Where a boat at `at` can land men on a battery in the sea, with no shore to it: off its open back, or off a section of its walls that's down, whichever is nearest her. Nowhere else: they don't climb a wall that's standing.
 */
export function breach(fort, at) {
  const out = BOAT_PLAN.long / 2 + TRANSFER.boatClear + 0.6, { stern } = fort.plan.lines, c = Math.cos(fort.heading), s = Math.sin(fort.heading);
  const world = (x, y) => ({ x: fort.x + x * c - y * s, y: fort.y + x * s + y * c });
  const ways = [world(stern - out, 0)];
  for (const w of fort.board.walls) {
    if (!w.down) continue;
    // Straight out from the middle of the gap till she lies clear of the walls beside it.
    const x = (w.x0 + w.x1) / 2, y = (w.y0 + w.y1) / 2, dx = w.face === 'side' ? 0 : x - stern * 0.4, dy = w.face === 'side' ? y : w.s === undefined ? 0 : y, l = Math.hypot(dx, dy) || 1;
    for (let k = 0; k < 24; k += 0.5) { const p = world(x + (dx / l) * k, y + (dy / l) * k); if (nearestOnHull(fort, p.x, p.y).d >= out) { ways.push(p); break; } }
  }
  return ways.sort((p, q) => Math.hypot(p.x - at.x, p.y - at.y) - Math.hypot(q.x - at.x, q.y - at.y))[0];
}
