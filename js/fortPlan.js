// The plans of the gun batteries. The straight one (`FORT` in config.js, `FortPlan`): a parapet with its guns in a row on a raised platform
// behind it, a stair down to the yard from behind every two or three of them, and the steps from there to the magazine
// below ground. The walls go only a little further back than the platform, and the yard behind is open. To the rest of the rules it's a deck
// plan like any ship's, its bow the way the guns face. And the bastion (`BASTION`, `BastionPlan`): a triangle with guns along two
// sides of it, open at the third. Headless: no DOM, no canvas.
//
// Coordinates are the battery's own frame: x toward the enemy, y along its guns to the right.

import { FORT, BASTION, FURNACE, HULL, DECK } from './config.js';
import { DeckPlan } from './deckPlan.js';

/** How the guns are shared among the stairs down from the platform, by how many there are: one behind the middle of each lot. */
const STAIRS = { 2: [2], 3: [3], 4: [2, 2], 5: [3, 2], 6: [3, 3], 7: [2, 3, 2], 8: [3, 2, 3], 9: [3, 3, 3], 10: [3, 2, 2, 3] };

/** Half its breadth across the face, with `n` guns. */
const halfFace = (n) => (n * FORT.pitch) / 2 + FORT.end;

/** How broad a battery of `n` guns is, across its face. */
export const breadthOf = (n) => 2 * halfFace(n);

// Which way the right-hand wall of a bastion faces (its left-hand one is the same, looking-glass fashion).
const COS = Math.cos(BASTION.face);
const SIN = Math.sin(BASTION.face);
/** How far round the point it is from its very tip to where the wall runs straight. */
const BEND = BASTION.round * BASTION.face;

/** How deep and how broad a bastion of `n` guns is: { length, beam }. */
export function bastionSize(n) {
  const wall = BASTION.long[n / 2] - BEND;
  return { length: BASTION.round * (1 - COS) + wall * SIN, beam: 2 * (BASTION.round * SIN + wall * COS) };
}

/** The place `back` behind gun `g` of a battery and `across` to its right, as it faces. */
export function behind(g, back, across) {
  const c = Math.cos(g.a ?? 0);
  const s = Math.sin(g.a ?? 0);
  return { x: g.x - back * c - across * s, y: g.y - back * s + across * c };
}

/** How thick the walls with guns in them are. */
const THICK = FORT.front - FORT.parapet;

/** How far a gun's muzzle lies ahead of where it stands: in the neck of its embrasure, about which it's trained, and where its shot sets out from. */
export const RUN_OUT = FORT.embrasure.at - FORT.gunAt;

/** Half the width of an embrasure `depth` in from the wall's outer face: its neck, and wider either way from there by as much as the gun trains. */
export const openAt = (depth) => FORT.embrasure.neck + Math.abs(FORT.front - FORT.embrasure.at - depth) * Math.tan(FORT.arcHalf);

/** What every battery's plan has alike: no masts, sails, pumps nor wheel, and nothing under it to fill. */
const ASHORE = {
  fort: true, guns: [], masts: [], rig: 'none', pumps: [], wheel: false, hold: 100, bowStart: HULL.bowStart, railFrom: 0, railTo: 0,
  rigging: { xMin: 0, xMax: 0, halfWidth: 0, hMin: Infinity, hMax: -Infinity },
};

/** How long a furnace is that heats `holds` balls, from the end they're put in to the end they're drawn from. */
const bedOf = (holds) => Math.ceil(holds / FURNACE.channels) * FURNACE.lies + 1.1;

/** A straight battery laid out, for `FortPlan`: `n` guns of `weight`, its walls of `wall` ('stone' or 'wood'), with a shot `furnace` or none. */
function straight({ key, n, weight, wall, furnace, top }) {
  const W = halfFace(n);
  const { front } = FORT;
  const ys = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * FORT.pitch);
  const lots = [];
  let first = 0;
  for (const size of STAIRS[n]) {
    lots.push(ys.slice(first, first + size));
    first += size;
  }
  // The steps to the magazine in the middle of the yard, or to one side on a face too narrow for that and a furnace.
  const wide = n >= 4;
  const steps = { x: -4.7, y: wide ? 0 : -W * 0.4, l: 3.4, w: 2.4 };
  // Then, in a line along the yard, the pile of shot, and the furnace, cold balls in at the near end and hot ones out at
  // the far. A long battery has another to the left of the steps, looking-glass fashion, each with a pile of its own and
  // its hot end as near as may be to the middle of the half it serves.
  const two = furnace && n >= FURNACE.second;
  const holds = FURNACE.holds * (two ? Math.ceil(n / 2) : n);
  const long = bedOf(holds);
  const near = 2.35; // from the middle of the steps to a pile right by them
  const reach = 2.3 + long + 0.8; // from the pile to where the hot ones are drawn
  const off = two ? Math.max(near, W / 2 - reach) : near;
  const heap = (dir) => ({ x: -4.9, y: steps.y + dir * off, l: 1.7, w: 1.7, stand: { x: -3.4, y: steps.y + dir * off } });
  const hearth = (dir) => {
    const y = steps.y + dir * (off + 2.3 + long / 2);
    return { x: -4.9, y, l: 3.6, w: long, dir, holds, pile: heap(dir), load: { x: -3.2, y: y - dir * (long / 2 + 0.8) }, draw: { x: -3.2, y: y + dir * (long / 2 + 0.8) } };
  };
  const sides = two ? [-1, 1] : [1];
  return {
    ...ASHORE,
    key,
    wall,
    length: 2 * front,
    beam: 2 * W,
    lines: { stern: -front, transom: W, run: 1, beam: W, shoulder: front, stem: front, fine: 1 },
    outline: [[-front, -W], [front, -W], [front, W], [-front, W]],
    top,
    bowGuns: ys.map((y) => ({ x: FORT.gunAt, y, weight })),
    // Nobody steers it, and it has no captain: this is only the middle of its platform, by the steps up to the guns.
    helm: { x: FORT.platform - 2, stand: FORT.platform - 2 },
    deck: {
      quarterdeck: -Infinity,
      forecastle: FORT.platform,
      ladders: lots.map((b) => [FORT.platform, (b[0] + b[b.length - 1]) / 2, -1]),
      ladderRun: DECK.ladderRun,
      hatch: null,
      grating: null,
    },
    bowEdge: front - 0.5,
    /** Where the staff of its colours stands: at the back of its left-hand wall. */
    staff: [FORT.wallTo + 0.4, 0.6 - W],
    /** The sections of its walls, each the box it stands in: the front's, one before each gun, left to right (`face` 'bow'), then each side's from the front back ('side'). */
    sections: [
      ...ys.map((y, i) => ({ face: 'bow', x0: FORT.parapet, x1: front, y0: i ? y - FORT.pitch / 2 : -W, y1: i < n - 1 ? y + FORT.pitch / 2 : W })),
      ...[-1, 1].flatMap((s) => Array.from({ length: FORT.sides }, (_, k) => {
        const l = (FORT.parapet - FORT.wallTo) / FORT.sides;
        return { face: 'side', x0: FORT.parapet - (k + 1) * l, x1: FORT.parapet - k * l, y0: s < 0 ? -W : W - FORT.wall, y1: s < 0 ? FORT.wall - W : W };
      })),
    ],
    steps,
    /** The heaps of round shot, one to each furnace: where the carriers take cold balls from, and where they stand to it. */
    piles: sides.map(heap),
    /** The shot furnaces, if it's built with any: the middle of each, which way the balls roll through it (`dir`), how many it `holds`, its pile, and where a man stands to put a cold ball in at one end, and to draw a hot one out at the other (by its front, so his way to the guns is clear of it). */
    furnaces: furnace ? sides.map(hearth) : [],
  };
}

/** A straight battery's plan. */
export class FortPlan extends DeckPlan {
  /** Whether any part of it stands at (x, y). */
  covers(x, y) {
    return Math.abs(y) <= this.lines.beam && Math.abs(x) <= this.lines.stem;
  }

  /** The wall that stands at (x, y), whole, if any: how far across it from its inner face (`across`) and along it (`along`), how thick it is (`deep`), and whether it's one of the lower side walls (`low`). */
  wallAt(x, y) {
    const W = this.lines.beam;
    if (x > FORT.parapet) return { across: x - FORT.parapet, deep: THICK, along: y, low: false };
    if (Math.abs(y) > W - FORT.wall && x > FORT.wallTo) return { across: Math.abs(y) - W + FORT.wall, deep: FORT.wall, along: x, low: true };
    return null;
  }

  /** Where (x, y) lies to section `s` of its walls: how far outside it (`off`, 0 within), along it, in from its outer face (`depth`), and how thick it is. */
  bySection(s, x, y) {
    const front = s.face === 'bow';
    return {
      off: Math.hypot(Math.max(s.x0 - x, 0, x - s.x1), Math.max(s.y0 - y, 0, y - s.y1)),
      along: front ? y : x, depth: front ? s.x1 - x : this.lines.beam - Math.abs(y), thick: front ? s.x1 - s.x0 : s.y1 - s.y0,
    };
  }

  /** Where in the top of section `s` the mark of a ball that struck it at (x, y) is drawn, `r` (0 to 1) of the way through it. */
  markAt(s, x, y, r) {
    return s.face === 'bow' ? [FORT.parapet + 0.6 + r * (THICK - 1), y] : [x, Math.sign(y) * (this.lines.beam - 0.55)];
  }

  /** Where (x, y) lies on the stair `L`: how far down it from the platform's edge, and to the side of its middle. */
  onStair(L, x, y) {
    return [L.x - x, Math.abs(y - L.y)];
  }

  /** The way a man at (x, y) looks out over the nearest wall. */
  outward(x, y) {
    return x > 1 ? 0 : (Math.sign(y) || 1) * (Math.PI / 2);
  }

  /** Half its breadth anywhere from front to back: its corners are square. */
  halfWidth(x) {
    return Math.abs(x) > this.lines.stem ? 0 : this.lines.beam;
  }

  /** How far to either side men can stand at `x`: within its walls. */
  floor(x) {
    if (x < this.lines.stern || x > FORT.parapet) return 0;
    return this.lines.beam - (x > FORT.wallTo ? FORT.wall : 0);
  }

  spot(x, y, inset = 0.7) {
    const cx = Math.max(this.lines.stern + inset, Math.min(FORT.parapet - Math.min(0.6, inset), x));
    const hw = this.floor(cx) - inset;
    return { x: cx, y: Math.max(-hw, Math.min(hw, y)) };
  }

  /** The sea is reached from the open back of the yard, not over the walls. */
  dips(x) {
    return x < FORT.wallTo;
  }

  overOpening(x, y) {
    for (const o of [this.steps, ...this.piles, ...this.furnaces]) {
      if (Math.abs(x - o.x) < o.l / 2 + 0.4 && Math.abs(y - o.y) < o.w / 2 + 0.4) return true;
    }
    return super.overOpening(x, y);
  }

  /**
   * Where marksmen stand to fire over the walls: at the parapet between the guns, then along the side wall on side
   * `s`, then anywhere else there's room, the nearest the front first.
   */
  railSpots(s) {
    const out = [];
    const ys = this.bowGuns.map((g) => g.y);
    const x = FORT.parapet - 0.5;
    const edge = this.lines.beam - FORT.wall - 0.5;
    for (const y of ys) for (const d of [1.8, -1.8, 2.5]) if (Math.abs(y + d) <= edge && !this.overOpening(x, y + d)) out.push({ x, y: y + d });
    out.sort((p, q) => s * (q.y - p.y));
    for (let ax = 2.6; ax >= FORT.wallTo; ax -= 1.1) if (!this.overOpening(ax, s * edge)) out.push({ x: ax, y: s * edge });
    const rest = this.deckGrid().filter((p) => p.x < 2.4 && Math.abs(p.y) < edge - 0.8).sort((p, q) => q.x - p.x || s * (q.y - p.y));
    return [...out, ...rest.map((p) => ({ x: p.x, y: p.y }))];
  }

  deckGrid() {
    const spots = [];
    const busy = this.bowGuns.flatMap((g) => [[g.x, g.y], [g.x - 1.7, g.y]]);
    for (let x = this.lines.stern + 0.9; x <= FORT.parapet - 0.5; x += 1.1) {
      const hw = this.floor(x) - 0.7;
      const across = Math.floor((2 * hw) / 1.1);
      for (let k = 0; k <= across; k++) {
        const y = (k - across / 2) * 1.1;
        if (busy.some(([bx, by]) => Math.abs(bx - x) < 1 && Math.abs(by - y) < 1.4) || this.overOpening(x, y)) continue;
        spots.push({ id: spots.length, x, y });
      }
    }
    return spots;
  }

  edgeFace(edgeIndex) {
    const o = this.outline;
    const mx = (o[edgeIndex][0] + o[(edgeIndex + 1) % o.length][0]) / 2;
    return mx > this.bowEdge ? 'bow' : mx < -this.bowEdge ? 'stern' : 'side';
  }

  /**
   * Where a ball coming from (ox, oy) along (dx, dy) comes in over its edge, { x, y, face }: over the front ('bow'), a
   * side as far back as its wall goes, or else the open back ('stern'); 'deck' if it comes from inside.
   */
  entry(ox, oy, dx, dy) {
    const { stem, beam } = this.lines;
    let face = 'deck';
    let at = 0;
    const tx = dx ? (dx < 0 ? stem - ox : -stem - ox) / dx : -1;
    const ty = dy ? (dy < 0 ? beam - oy : -beam - oy) / dy : -1;
    if (tx > at) { at = tx; face = dx < 0 ? 'bow' : 'stern'; }
    if (ty > at) { at = ty; face = 'side'; }
    if (face === 'side' && ox + dx * at < FORT.wallTo) face = 'stern';
    return { x: ox + dx * at, y: oy + dy * at, face };
  }

  /** The number of the section of its walls within `near` of (x, y), or −1: the nearest. */
  sectionBy(x, y, near = 0) {
    let best = -1;
    let least = near + 1e-9;
    this.sections.forEach((s, k) => {
      const d = Math.hypot(Math.max(s.x0 - x, 0, x - s.x1), Math.max(s.y0 - y, 0, y - s.y1));
      if (d < least) { least = d; best = k; }
    });
    return best;
  }

  /** Whether (x, y), in its front wall, is in the open of an embrasure. */
  embrasureAt(x, y) {
    const half = openAt(FORT.front - x);
    return this.bowGuns.some((g) => Math.abs(y - g.y) < half);
  }

  /**
   * The wall a shot along (dx, dy) runs into as it comes over the edge of it at (x, y), if any: { k, x, y }, the number
   * of the section and where it strikes. `down(k)` tells which are down. Null if its way in is clear: through an
   * embrasure, over a section that's down, or by the open back. And likewise its way out, for one of its own fired from
   * the neck of an embrasure at (x, y).
   */
  wallMet(x, y, dx, dy, down = () => false) {
    for (let t = 0.02; ; t += 0.12) {
      const px = x + dx * t, py = y + dy * t;
      const k = this.sectionBy(px, py);
      if (k < 0) return null;
      if (!down(k) && !this.embrasureAt(px, py)) return { k, x: px, y: py };
    }
  }

  /**
   * How much of a volley from far off along (dx, dy), spread evenly over all of it that can be seen from there, gets in
   * past its walls, 0 to 1: reckoned with the sections that are `down(k)`, and `through` the share of the balls that
   * smash through a wall.
   */
  letsIn(dx, dy, down = () => false, through = 0) {
    const { stem, beam } = this.lines;
    const wide = Math.abs(dy) * stem + Math.abs(dx) * beam;
    const n = Math.ceil(wide * 2.7);
    let got = 0;
    for (let i = 0; i < n; i++) {
      const off = ((2 * i + 1) / n - 1) * wide;
      const at = this.entry(-dy * off - dx * 60, dx * off - dy * 60, dx, dy);
      got += this.wallMet(at.x, at.y, dx, dy, down) ? through : 1;
    }
    return got / n;
  }
}

/** How a bastion's guns are shared among the stairs along each side, from the point: one behind the middle of each lot. */
const BASTION_STAIRS = { 2: [2], 3: [3], 4: [2, 2], 5: [3, 2] };

/** A bastion laid out, for `BastionPlan`: `n` guns of `weight` in all, half along each wall, its walls of `wall`, with a shot `furnace` or none. */
function bastion({ key, n, weight, wall, furnace, top }) {
  const each = n / 2;
  const { length, beam } = bastionSize(n);
  const stem = length / 2;
  const back = -stem;
  const cx = stem - BASTION.round; // the middle of the round of its point
  const long = BASTION.long[each];
  const pitch = BASTION.pitch[each];
  const at = (s, depth, along) => pointOf(cx, s, depth, along);
  const guns = Array.from({ length: each }, (_, k) => BASTION.first + k * pitch);
  const reach = (out) => FORT.front - FORT.gunAt + out; // in from the outer face, `out` behind a gun
  // The corners of its outline, for the hull tests: its open side, and round the point.
  const round = [-1, -0.5, 0, 0.5, 1].map((k) => at(Math.sign(k) || 1, 0, Math.abs(k) * BEND));
  const outline = [[back, -beam / 2], ...round, [back, beam / 2]];
  // The sections of its walls, from the end of the left-hand one round to the end of the right: one before each gun, one
  // at the point between them and one from the last gun to the end of each. The longer a section, the more it stands.
  const half = pitch / 2;
  const last = guns[each - 1] + half;
  const section = (s, w0, w1, gun = null) => {
    const box = s ? [at(s, 0, w0), at(s, THICK, w0), at(s, 0, w1), at(s, THICK, w1)] : [...round, at(1, 0, w1), at(1, THICK, w1), at(-1, 0, w1), at(-1, THICK, w1), at(1, THICK, 0)];
    const xs = box.map((p) => p[0]);
    const ys = box.map((p) => p[1]);
    return { face: 'bow', s, w0, w1, gun, stout: ((s ? 1 : 2) * (w1 - w0)) / FORT.pitch, x0: Math.max(back, Math.min(...xs)), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  };
  const side = (s) => [...guns.map((w, k) => section(s, w - half, w + half, (s < 0 ? 0 : each) + k)), section(s, last, long + 3)];
  // The furnace stands in the middle of the yard, cold balls in at the left and hot ones out at the right, the pile
  // to the left of it. A long one has two, side by side, their cold ends together with the piles between them, and each
  // one's hot end toward the wall it serves.
  const two = furnace && n >= BASTION.second;
  const holds = FURNACE.holds * (two ? each : n);
  const bed = bedOf(holds);
  const heap = (x, y, stand) => ({ x: back + x, y, l: 1.7, w: 1.7, stand: { x: back + stand[0], y: stand[1] } });
  const hearth = (dir, mid, pile) => {
    const near = mid - dir * (bed / 2 + 0.8);
    const far = mid + dir * (bed / 2 + 0.8);
    // With nothing to do they wait in two rows along the open side, beyond the hot end.
    const waits = Array.from({ length: 10 }, (_, k) => ({ x: back + 0.8 + (k % 2) * 1.0, y: far + dir * (0.3 + Math.floor(k / 2) * 0.9) }));
    return { x: back + 2.9, y: mid, l: 3.6, w: bed, dir, holds, pile, load: { x: back + 2.6, y: near }, draw: { x: back + 2.6, y: far }, waits };
  };
  const piles = two ? [-1, 1].map((s) => heap(1.3, s, [2.7, s])) : [furnace ? heap(1.3, -bed / 2 - 2.5, [2.7, -bed / 2 - 2.3]) : heap(2.2, 0, [3.6, 0])];
  const furnaces = !furnace ? [] : two ? [-1, 1].map((s, k) => hearth(s, s * (2.9 + bed / 2), piles[k])) : [hearth(1, 0, piles[0])];
  const stairs = [];
  let first = 0;
  for (const size of BASTION_STAIRS[each]) {
    const w = (guns[first] + guns[first + size - 1]) / 2;
    stairs.push([-1, w], [1, w]);
    first += size;
  }
  const inner = cx + (BASTION.round - BASTION.platform) / COS; // the corner of the yard, under the point
  // Close under the point neither side's guns will bear: from the muzzles of the first of each to where, trained as far round as they go, their fire meets.
  const [mx, my] = at(1, FORT.front - FORT.embrasure.at, guns[0]);
  const blind = { x: mx, y: my, to: mx + my / Math.tan(FORT.arcHalf - BASTION.face) };
  return {
    ...ASHORE,
    key,
    wall,
    length,
    beam,
    lines: { stern: back, transom: beam / 2, run: 1, beam: beam / 2, shoulder: cx, stem, fine: 1 },
    outline,
    top,
    bowGuns: [],
    faceGuns: [-1, 1].flatMap((s) => guns.map((w) => {
      const [x, y] = at(s, reach(0), w);
      return { side: s < 0 ? 'port' : 'starboard', x, y, a: s * BASTION.face, weight };
    })),
    splay: BASTION.face,
    blind,
    mark: beam * 0.62, // how broad a mark it makes about its middle, for laying guns on it
    helm: { x: inner - 1, stand: inner - 1 },
    deck: { quarterdeck: -Infinity, forecastle: Infinity, ladders: stairs, ladderRun: DECK.ladderRun, hatch: null, grating: null },
    bowEdge: back + 0.5,
    staff: [back + 0.9, 2.6 - beam / 2],
    cx,
    inner,
    sections: [...side(-1).reverse(), section(0, 0, guns[0] - half), ...side(1)],
    // The steps to the magazine go down under the point, the thickest of it, from the platform between the first guns.
    steps: { x: inner + 2.75, y: 0, l: 3.1, w: 2.4 },
    piles,
    furnaces,
  };
}

/** The point `depth` in from the outer face of a bastion's wall on side `s` (-1 the left), `along` it from the tip, the middle of its round at `cx`. */
export function pointOf(cx, s, depth, along) {
  const r = BASTION.round - depth;
  if (along < BEND) return [cx + r * Math.cos(along / BASTION.round), s * r * Math.sin(along / BASTION.round)];
  return [cx + r * COS - (along - BEND) * SIN, s * (r * SIN + (along - BEND) * COS)];
}

/** A bastion's plan. Everything about it is reckoned by how far in from its walls a point lies, and how far along them (`by`). */
export class BastionPlan extends FortPlan {
  /** Where (x, y) lies to the wall on its side: `depth` in from the outer face (less than 0 outside it), and `along` from the tip. */
  by(x, y) {
    const qx = x - this.cx;
    const ay = Math.abs(y);
    const along = ay * COS - qx * SIN;
    if (along >= 0) return { depth: BASTION.round - qx * COS - ay * SIN, along: along + BEND };
    return { depth: BASTION.round - Math.hypot(qx, ay), along: BASTION.round * Math.atan2(ay, qx) };
  }

  covers(x, y) {
    return x >= this.lines.stern && this.by(x, y).depth >= 0;
  }

  /** How far to either side of its middle, at `x`, it's still `depth` in from the walls. */
  across(x, depth) {
    const qx = x - this.cx;
    const r = BASTION.round - depth;
    if (x < this.lines.stern) return 0;
    const y = (r - qx * COS) / SIN;
    if (y * COS - qx * SIN >= 0) return Math.max(0, y);
    return r > Math.abs(qx) ? Math.sqrt(r * r - qx * qx) : 0;
  }

  halfWidth(x) {
    return this.across(x, 0);
  }

  floor(x) {
    return this.across(x, THICK);
  }

  /** The platform along the walls (1), or the yard within it (0). */
  levelOf(x, y) {
    return this.by(x, y).depth < BASTION.platform ? 1 : 0;
  }

  spot(x, y, inset = 0.7) {
    const { stern } = this.lines;
    const tip = this.cx + BASTION.round - THICK - Math.min(0.6, inset);
    const cx = Math.max(stern + inset, Math.min(tip, x));
    const hw = this.across(cx, THICK + inset);
    return { x: cx, y: Math.max(-hw, Math.min(hw, y)) };
  }

  /** The sea is reached from its open side alone. */
  dips(x) {
    return x < this.lines.stern + 1.6;
  }

  wallAt(x, y) {
    const { depth, along } = this.by(x, y);
    return depth < THICK ? { across: THICK - depth, deep: THICK, along: Math.sign(y) * along, low: false } : null;
  }

  bySection(s, x, y) {
    const { depth, along } = this.by(x, y);
    const past = s.s && Math.sign(y) !== s.s ? along + s.w0 : Math.max(s.w0 - along, 0, along - s.w1);
    return { off: Math.hypot(Math.max(0, depth - THICK, -depth), past), along: Math.sign(y) * along, depth, thick: THICK };
  }

  /** The corners of section `s` as it lies on the ground, for cutting its shadow out of a picture. */
  cornersOf(s) {
    const { stern } = this.lines;
    const run = (side, depth, from, to) => Array.from({ length: 6 }, (_, k) => pointOf(this.cx, side, depth, from + ((to - from) * k) / 5));
    const walk = s.s ? [...run(s.s, -1, s.w0, s.w1), ...run(s.s, THICK, s.w1, s.w0)] : [...run(-1, -1, s.w1, 0), ...run(1, -1, 0, s.w1), ...run(1, THICK, s.w1, 0), ...run(-1, THICK, 0, s.w1)];
    return walk.map(([x, y]) => [Math.max(stern - 1, x), y]);
  }

  markAt(s, x, y, r) {
    return pointOf(this.cx, Math.sign(y) || 1, 0.4 + r * (THICK - 1), this.by(x, y).along);
  }

  sectionBy(x, y, near = 0) {
    let best = -1;
    let least = near + 1e-9;
    if (x < this.lines.stern - near) return best;
    this.sections.forEach((s, k) => {
      const { off } = this.bySection(s, x, y);
      if (off < least) { least = off; best = k; }
    });
    return best;
  }

  embrasureAt(x, y) {
    const { depth, along } = this.by(x, y);
    const half = openAt(depth);
    const first = (along - BASTION.first) / BASTION.pitch[this.faceGuns.length / 2];
    const k = Math.max(0, Math.min(this.faceGuns.length / 2 - 1, Math.round(first)));
    return Math.abs(along - BASTION.first - k * BASTION.pitch[this.faceGuns.length / 2]) < half;
  }

  outward(x, y) {
    return (Math.sign(y) || 1) * BASTION.face;
  }

  // ------------------------------------------------------------- its stairs

  /** A stair, given which side it's on and how far along the wall: `s`, its head at the edge of the platform (x, y), and the way down it square to the wall. */
  ladderOf([s, along]) {
    const on = (depth) => {
      const [x, y] = pointOf(this.cx, s, depth, along);
      return { x, y };
    };
    return { ...on(BASTION.platform), s, along, level: 1, top: on(BASTION.platform - 0.3), foot: on(BASTION.platform + this.deck.ladderRun + 0.2) };
  }

  onStair(L, x, y) {
    if ((Math.sign(y) || L.s) !== L.s) return [-1, Infinity];
    const { depth, along } = this.by(x, y);
    return [depth - BASTION.platform, Math.abs(along - L.along)];
  }

  byLadder(L, x, y) {
    return this.onStair(L, x, y)[1] < 1;
  }

  /** Whether a man walking straight from one point of the platform to another would go off it, across the yard. */
  dipsBetween(x0, y0, x1, y1) {
    if (this.levelOf(x0, y0) !== 1 || this.levelOf(x1, y1) !== 1 || y0 * y1 >= 0) return false;
    // It bends at the corner of the yard: he must pass before it.
    return x0 + ((x1 - x0) * y0) / (y0 - y1) < this.inner;
  }

  viaLadder(x, y, tx, ty) {
    const from = this.levelOf(x, y);
    const to = this.levelOf(tx, ty);
    if (from === to) return this.dipsBetween(x, y, tx, ty) ? { x: this.inner + 0.3, y: Math.sign(ty) * 0.01 } : from ? null : this.#roundFurnace(x, y, tx, ty);
    let best = null;
    let bd = Infinity;
    for (const L of this.ladders) {
      // To the other side of the platform he goes round by the corner of the yard, if he doesn't come up there.
      const d = Math.hypot(L.x - x, L.y - y) + Math.hypot(L.x - tx, L.y - ty) + (Math.sign(from ? y : ty) === L.s ? 0 : 6);
      if (d < bd) { bd = d; best = L; }
    }
    const [down, off] = this.onStair(best, x, y);
    const onIt = off < 0.3 && down > -0.5 && down < this.deck.ladderRun + 0.3;
    if (from) {
      if (onIt) return best.foot;
      return this.dipsBetween(x, y, best.top.x, best.top.y) ? { x: this.inner + 0.3, y: best.s * 0.01 } : best.top;
    }
    return onIt ? best.top : this.#roundFurnace(x, y, best.foot.x, best.foot.y) ?? best.foot;
  }

  /** Crossing the yard, where a man must go first if a furnace lies in his way: past its front, corner by corner. */
  #roundFurnace(x, y, tx, ty) {
    for (const f of this.furnaces) {
      const front = f.x + f.l / 2;
      // Where his way goes into and out of it, as shares of the way there.
      const cut = (p, d, mid, half) => (Math.abs(d) < 1e-6 ? (Math.abs(p - mid) < half ? [0, 1] : [1, 0]) : [(mid - half - p) / d, (mid + half - p) / d].sort((a, b) => a - b));
      const crosses = (gx, gy) => {
        const [a0, a1] = cut(x, gx - x, f.x, f.l / 2);
        const [b0, b1] = cut(y, gy - y, f.y, f.w / 2);
        return Math.max(a0, b0, 0) < Math.min(a1, b1, 1) - 0.02;
      };
      if (!crosses(tx, ty)) continue;
      const corner = (s) => ({ x: front + 0.35, y: f.y + s * (f.w / 2 + 0.15) });
      const there = corner(Math.sign(ty - f.y) || 1);
      if (!crosses(there.x, there.y)) return there;
      return corner(Math.sign(y - f.y) || 1);
    }
    return null;
  }

  overOpening(x, y) {
    for (const o of [this.steps, ...this.piles, ...this.furnaces]) {
      if (Math.abs(x - o.x) < o.l / 2 + 0.4 && Math.abs(y - o.y) < o.w / 2 + 0.4) return true;
    }
    return this.ladders.some((L) => {
      const [down, off] = this.onStair(L, x, y);
      return down > -0.3 && down < this.deck.ladderRun + 0.3 && off < 0.9;
    });
  }

  // ------------------------------------------------------ where men stand

  /** Marksmen at the parapet between the guns and on toward the end of the wall, on side `s` and then the other; then anywhere on the platform, and in the yard. */
  railSpots(s) {
    const n = this.faceGuns.length / 2;
    const pitch = BASTION.pitch[n];
    const last = BASTION.first + (n - 1) * pitch;
    const on = (side) => {
      const out = [];
      for (let w = 1; w < BASTION.long[n] - 6.5; w += 0.9) {
        const near = Math.min(...Array.from({ length: n }, (_, k) => Math.abs(w - BASTION.first - k * pitch)));
        const [x, y] = pointOf(this.cx, side, THICK + 0.5, w);
        if (near > 1.7 && !this.overOpening(x, y)) out.push({ x, y, w });
      }
      return out.sort((p, q) => Math.abs(p.w - last) - Math.abs(q.w - last)).map(({ x, y }) => ({ x, y }));
    };
    const rest = this.deckGrid().sort((p, q) => this.by(p.x, p.y).depth - this.by(q.x, q.y).depth).filter((p) => this.by(p.x, p.y).depth > THICK + 1.4);
    return [...on(s), ...on(-s), ...rest.map((p) => ({ x: p.x, y: p.y }))];
  }

  deckGrid() {
    const spots = [];
    const busy = this.faceGuns.flatMap((g) => [0, 1.7].map((k) => [g.x - Math.cos(g.a) * k, g.y - Math.sin(g.a) * k]));
    for (let x = this.lines.stern + 0.9; x <= this.lines.stem - THICK - 0.5; x += 1.1) {
      const hw = this.across(x, THICK + 0.7);
      const across = Math.floor((2 * hw) / 1.1);
      for (let k = 0; k <= across; k++) {
        const y = (k - across / 2) * 1.1;
        if (busy.some(([bx, by]) => Math.hypot(bx - x, by - y) < 1.3) || this.overOpening(x, y)) continue;
        spots.push({ id: spots.length, x, y });
      }
    }
    return spots;
  }

  edgeFace(edgeIndex) {
    const o = this.outline;
    return (o[edgeIndex][0] + o[(edgeIndex + 1) % o.length][0]) / 2 < this.bowEdge ? 'stern' : 'bow';
  }

  // -------------------------------------------------------- the way in for shot

  /** Over either wall, or by the open side; `clear` if it passes the whole of it by. */
  entry(ox, oy, dx, dy) {
    let face = 'deck';
    let at = 0;
    let out = Infinity;
    const cut = (nx, ny, c, name) => {
      const v = nx * dx + ny * dy;
      const t = (c - nx * ox - ny * oy) / v;
      if (v < 0 && t > at) { at = t; face = name; } else if (v > 0 && t < out) out = t;
      else if (!v && nx * ox + ny * oy > c) out = -1;
    };
    const c = BASTION.round + this.cx * COS;
    cut(COS, SIN, c, 'bow');
    cut(COS, -SIN, c, 'bow');
    cut(-1, 0, -this.lines.stern, 'stern');
    // The sides would meet in a sharp corner: on, to where it's rounded.
    while (at < out && this.by(ox + dx * at, oy + dy * at).depth < -1e-6) at += 0.04;
    return { x: ox + dx * at, y: oy + dy * at, face, clear: at >= out };
  }

  letsIn(dx, dy, down = () => false, through = 0) {
    const off = this.outline.map(([x, y]) => y * dx - x * dy);
    const [lo, hi] = [Math.min(...off), Math.max(...off)];
    const n = Math.ceil((hi - lo) * 1.35);
    let got = 0;
    let all = 0;
    for (let i = 0; i < n; i++) {
      const o = lo + ((i + 0.5) / n) * (hi - lo);
      const at = this.entry(-dy * o - dx * 60, dx * o - dy * 60, dx, dy);
      if (at.clear) continue;
      all++;
      got += this.wallMet(at.x, at.y, dx, dy, down) ? through : 1;
    }
    return got / Math.max(1, all);
  }
}

/** The plan of a battery: a bastion, or a straight one. */
export const fortPlan = (spec) => (spec.bastion ? new BastionPlan(bastion(spec)) : new FortPlan(straight(spec)));
