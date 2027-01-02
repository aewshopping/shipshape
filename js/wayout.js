// The ways out of a battle of the campaign (`out` in `PLACES`, campaign.js): doing what he came for is only half of it, and then he has to get away with it, by a side of the map that leads where he's bound.
// His ships may leave the map there and nowhere else, and once the thing's done they needn't go so far: past a line this side of the edge, they're clear. Nearly every battle has only the one; where there
// are two, which of them he takes says where he may go next (`to`). Headless: no DOM, no canvas.

import { DEPLOY, MAP, WAY_OUT, edgeGap } from './config.js';

/** Which way each side of the map lies from the middle of it. */
const SIDES = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] };

/** One way out: by `side` of the map, past a line `at` units from its middle; and `to`, the one place it leads, if it isn't any he could sail to. */
class Gate {
  constructor(side, at, to = null) {
    [this.x, this.y] = SIDES[side];
    Object.assign(this, { side, at, to });
  }

  /** How far `s` is past the line: negative with that much still to go. */
  beyond(s) { return s.x * this.x + s.y * this.y - this.at; }

  /** Whether she's off the map by that side of it. */
  off(s) { return s.x * this.x + s.y * this.y > MAP.half; }

  /** Where one making for it from `s` leaves the map: straight out to it, or as near to that as there's water for her to sail over `land`. */
  mark(s, land, room) {
    const along = [this.y, this.x].map(Math.abs), at = (t) => ({ x: this.x * (MAP.half - 4) + along[0] * t, y: this.y * (MAP.half - 4) + along[1] * t });
    const from = Math.max(40 - MAP.half, Math.min(MAP.half - 40, s.x * along[0] + s.y * along[1]));
    for (let r = 0; r < 2 * MAP.half; r += 25) for (const t of r ? [from - r, from + r] : [from]) {
      const p = at(t);
      if (edgeGap(p.x, p.y) > 0 && (!land || land.clearance(p.x, p.y, s.draught) > room)) return p;
    }
    return at(from);
  }
}

export class WayOut {
  constructor(gates) {
    this.gates = gates;
  }

  /**
   * The ways out a battle has (`out`: `{ side, at, to }`, or a list of them): in open water the line lies `WAY_OUT.in` from the edge, unless it says where (`at`); off a port he comes in to by that same side (`enter`),
   * it's the front of his own water (`zone`), out of reach of every gun there.
   */
  static by(out, zone = null, enter = null) {
    return new WayOut([out].flat().map(({ side, at = null, to = null }) => {
      const gate = new Gate(side, at ?? MAP.half - WAY_OUT.in, to);
      if (at === null && zone && enter === side) gate.at = Math.max(0, zone.x * gate.x + zone.y * gate.y - zone.depth / 2 + DEPLOY.clear);
      return gate;
    }));
  }

  /** The sides of the map they lie by, in words. */
  static words(out) { return out ? [out].flat().map((o) => o.side).join(' or ') : null; }

  /** Whether there's a way out by that side of the map. */
  by(side) { return this.gates.some((g) => g.side === side); }

  /** Whether she's off the map by one of them. */
  off(s) { return this.gates.some((g) => g.off(s)); }

  /** Whether `s`, one of his, is out of it: past a line, or gone off the map. */
  clear(s) { return s.escaped || this.gates.some((g) => g.beyond(s) >= 0); }

  /** Where one making for the nearest of them from `s` leaves the map, over what `land` lets her. */
  mark(s, land = null, room = 20) {
    return [...this.gates].sort((a, b) => b.beyond(s) - a.beyond(s))[0].mark(s, land, room);
  }

  /** The one that most of `ships` have left by, or the first. */
  taken(ships) {
    const by = (g) => ships.filter((s) => g.beyond(s) >= 0).length;
    return this.gates.reduce((best, g) => (by(g) > by(best) ? g : best));
  }
}
