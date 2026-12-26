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
    // Then, in a line along the yard, the pile of shot, and the furnace, cold balls in at the near end and hot ones out at the far.
    const pile = { x: -4.9, y: steps.y + 2.35, l: 1.7, w: 1.7 };
    const long = Math.ceil((FURNACE.holds * n) / FURNACE.channels) * FURNACE.lies + 1.1;
    const hearth = pile.y + 2.3 + long / 2;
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
      /** The sections of its front wall, one before each gun: how far along it each runs. */
      sections: ys.map((y, i) => ({ y0: i ? y - FORT.pitch / 2 : -W, y1: i < n - 1 ? y + FORT.pitch / 2 : W })),
      /** The walls across the platform, by their y. */
      traverses: bays.slice(1).map((b) => b[0] - FORT.pitch / 2),
      steps,
      /** The heap of round shot the carriers take cold balls from, and where they stand to it. */
      pile: { ...pile, stand: { x: pile.x + 1.5, y: pile.y } },
      /** The shot furnace, if there is one: its middle, where a man stands to put a cold ball in at one end, and to draw a hot one out at the other (by its front, so his way to the guns is clear of it). */
      furnace: furnace ? { x: -4.9, y: hearth, l: 3.6, w: long, load: { x: -3.2, y: hearth - long / 2 - 0.8 }, draw: { x: -3.2, y: hearth + long / 2 + 0.8 } } : null,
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
    for (const o of [this.steps, this.pile, this.furnace]) {
      if (o && Math.abs(x - o.x) < o.l / 2 + 0.4 && Math.abs(y - o.y) < o.w / 2 + 0.4) return true;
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
   * Which face a ball coming from (ox, oy) along (dx, dy) comes in over: the front ('bow'), a side as far back as its
   * wall goes, or else the open back ('stern').
   */
  faceFrom(ox, oy, dx, dy) {
    const { stem, beam } = this.lines;
    let face = 'deck';
    let at = 0;
    const tx = dx ? (dx < 0 ? stem - ox : -stem - ox) / dx : -1;
    const ty = dy ? (dy < 0 ? beam - oy : -beam - oy) / dy : -1;
    if (tx > at) { at = tx; face = dx < 0 ? 'bow' : 'stern'; }
    if (ty > at) { at = ty; face = 'side'; }
    return face === 'side' && ox + dx * at < FORT.wallTo ? 'stern' : face;
  }

  /** Which section of its front wall a shot at (x, y) along (dx, dy) crosses, or meets. */
  sectionAt(x, y, dx = 0, dy = 0) {
    const mid = (FORT.parapet + FORT.front) / 2;
    const at = Math.abs(dx) > 0.2 ? y + (dy / dx) * (mid - x) : y;
    const k = this.sections.findIndex((s) => at < s.y1);
    return k < 0 ? this.sections.length - 1 : k;
  }

  /**
   * The chance that its walls, whole, stop a shot coming in over `face` along (dx, dy): over the front, the greater the
   * further from straight ahead it comes (`FORT.slant`).
   */
  stops(face, dx = -1, dy = 0) {
    const stop = FORT.stops[this.wall][face] ?? 0;
    if (face !== 'bow') return stop;
    const off = Math.atan2(Math.abs(dy), -dx);
    return 1 - (1 - stop) * Math.max(0, 1 - off / FORT.slant[this.wall]);
  }
}
