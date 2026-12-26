// The plan of a gun battery (`FORT` in config.js): a straight parapet with its guns in a row on a raised platform
// behind it, walls across the platform that part them into bays, a stair down from each bay to the yard, and the
// steps from there to the magazine below ground. The yard is open at the back. To the rest of the rules it's a deck
// plan like any ship's, its bow the way the guns face. Headless: no DOM, no canvas.
//
// Coordinates are the battery's own frame: x toward the enemy, y along its guns to the right.

import { FORT, FURNACE, HULL, DECK } from './config.js';
import { DeckPlan } from './deckPlan.js';

/** How the guns are shared among the bays of the platform, by how many there are. */
const BAYS = { 2: [2], 3: [3], 4: [2, 2], 5: [3, 2], 6: [3, 3], 7: [2, 3, 2], 8: [3, 2, 3], 9: [3, 3, 3], 10: [3, 2, 2, 3] };

/** Half its breadth across the face, with `n` guns. */
const halfFace = (n) => (n * FORT.pitch) / 2 + FORT.end;

/** How broad a battery of `n` guns is, across its face. */
export const breadthOf = (n) => 2 * halfFace(n);

export class FortPlan extends DeckPlan {
  /** A battery of `n` guns of `weight`, its walls of `wall` ('stone' or 'wood'), with a shot `furnace` or none. */
  constructor({ key, n, weight, wall, furnace, top }) {
    const W = halfFace(n);
    const { front } = FORT;
    const ys = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * FORT.pitch);
    const bays = [];
    let first = 0;
    for (const size of BAYS[n]) {
      bays.push(ys.slice(first, first + size));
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
    const long = Math.ceil(holds / FURNACE.channels) * FURNACE.lies + 1.1;
    const near = 2.35; // from the middle of the steps to a pile right by them
    const reach = 2.3 + long + 0.8; // from the pile to where the hot ones are drawn
    const off = two ? Math.max(near, W / 2 - reach) : near;
    const heap = (dir) => ({ x: -4.9, y: steps.y + dir * off, l: 1.7, w: 1.7, stand: { x: -3.4, y: steps.y + dir * off } });
    const hearth = (dir) => {
      const y = steps.y + dir * (off + 2.3 + long / 2);
      return { x: -4.9, y, l: 3.6, w: long, dir, holds, pile: heap(dir), load: { x: -3.2, y: y - dir * (long / 2 + 0.8) }, draw: { x: -3.2, y: y + dir * (long / 2 + 0.8) } };
    };
    const sides = two ? [-1, 1] : [1];
    super({
      key,
      fort: true,
      wall,
      length: 2 * front,
      beam: 2 * W,
      lines: { stern: -front, transom: W, run: 1, beam: W, shoulder: front, stem: front, fine: 1 },
      outline: [[-front, -W], [front, -W], [front, W], [-front, W]],
      top,
      bowStart: HULL.bowStart,
      guns: [],
      bowGuns: ys.map((y) => ({ x: FORT.gunAt, y, weight })),
      masts: [],
      rig: 'none',
      pumps: [],
      // Nobody steers it: this is only where its captain makes for, by the steps up to the guns.
      helm: { x: FORT.platform - 2, stand: FORT.platform - 2 },
      wheel: false,
      deck: {
        quarterdeck: -Infinity,
        forecastle: FORT.platform,
        ladders: bays.map((b) => [FORT.platform, (b[0] + b[b.length - 1]) / 2, -1]),
        ladderRun: DECK.ladderRun,
        hatch: null,
        grating: null,
      },
      rigging: { xMin: 0, xMax: 0, halfWidth: 0, hMin: Infinity, hMax: -Infinity },
      hold: 100,
      bowEdge: front - 0.5,
      railFrom: 0,
      railTo: 0,
      /** The sections of its walls, each the box it stands in: the front's, one before each gun, left to right (`face` 'bow'), then each side's from the front back ('side'). */
      sections: [
        ...ys.map((y, i) => ({ face: 'bow', x0: FORT.parapet, x1: front, y0: i ? y - FORT.pitch / 2 : -W, y1: i < n - 1 ? y + FORT.pitch / 2 : W })),
        ...[-1, 1].flatMap((s) => Array.from({ length: FORT.sides }, (_, k) => {
          const l = (FORT.parapet - FORT.wallTo) / FORT.sides;
          return { face: 'side', x0: FORT.parapet - (k + 1) * l, x1: FORT.parapet - k * l, y0: s < 0 ? -W : W - FORT.wall, y1: s < 0 ? FORT.wall - W : W };
        })),
      ],
      /** The walls across the platform, by their y. */
      traverses: bays.slice(1).map((b) => b[0] - FORT.pitch / 2),
      steps,
      /** The heaps of round shot, one to each furnace: where the carriers take cold balls from, and where they stand to it. */
      piles: sides.map(heap),
      /** The shot furnaces, if it's built with any: the middle of each, which way the balls roll through it (`dir`), how many it `holds`, its pile, and where a man stands to put a cold ball in at one end, and to draw a hot one out at the other (by its front, so his way to the guns is clear of it). */
      furnaces: furnace ? sides.map(hearth) : [],
    });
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

  /** Which part of it a point is on: the yard (0), or one of the bays of the platform (1, 2...). */
  bayOf(x, y) {
    return x <= FORT.platform ? 0 : 1 + this.traverses.filter((t) => y > t).length;
  }

  /** Whether a wall stands between two points: from bay to bay men go down into the yard and up again. */
  walled(x0, y0, x1, y1) {
    return this.bayOf(x0, y0) !== this.bayOf(x1, y1) && this.levelOf(x0) === this.levelOf(x1);
  }

  /** The sea is reached from the open back of the yard, not over the walls. */
  dips(x) {
    return x < FORT.wallTo;
  }

  viaLadder(x, y, tx, ty) {
    const from = this.bayOf(x, y);
    const to = this.bayOf(tx, ty);
    if (from === to) return null;
    const L = this.ladders[(from || to) - 1];
    const along = (x - L.x) * L.dir;
    const onIt = Math.abs(y - L.y) < 0.3 && along > -0.5 && along < this.deck.ladderRun + 0.3;
    if (from) return onIt ? L.foot : L.top; // going down
    return onIt ? L.top : L.foot; // going up
  }

  overOpening(x, y) {
    for (const o of [this.steps, ...this.piles, ...this.furnaces]) {
      if (Math.abs(x - o.x) < o.l / 2 + 0.4 && Math.abs(y - o.y) < o.w / 2 + 0.4) return true;
    }
    if (x > FORT.platform - 0.5 && this.traverses.some((t) => Math.abs(y - t) < FORT.traverse + 0.4)) return true;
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
    for (const y of ys) for (const d of [1.6, -1.6, 2.3, -2.3]) if (Math.abs(y + d) <= edge && !this.overOpening(x, y + d)) out.push({ x, y: y + d });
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
    const { inner, outer } = FORT.embrasure;
    const half = inner + ((outer - inner) * (x - FORT.parapet)) / (FORT.front - FORT.parapet);
    return this.bowGuns.some((g) => Math.abs(y - g.y) < half);
  }

  /**
   * The wall a shot along (dx, dy) runs into as it comes over the edge of it at (x, y), if any: { k, x, y }, the number
   * of the section and where it strikes. `down(k)` tells which are down. Null if its way in is clear: through an
   * embrasure, over a section that's down, or by the open back.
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
