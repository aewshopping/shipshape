// Fire aboard. A ship's deck is reckoned in squares: a square alight burns
// until its fuel is gone and it's charred through, and while it burns it may
// set light to any of the eight about it, the likelier down the wind, and
// hardly at all once she's low in the water. Water thrown on a burning square
// puts it out; a charred one is too weak to stand on until it's relayed, though men
// fighting the fire will pick their way across it with care.
//
// This is only the deck and the ways over it. What burns with it (her people,
// guns, pumps, wheel and masts) and who fights it is in shipboard.js, and what
// comes of it (her magazine, or burning to the waterline) in combat.js. A ship
// has no `Blaze` until something first sets her alight.
//
// Pure logic: no rendering. Everything is in the ship's own frame.

import { FIRE, BLAST } from './config.js';

/** Where a man can't get to from where he stands: no sound deck between. */
export const STUCK = Object.freeze({ stuck: true });

/** How hard a ship's magazine goes up, against a frigate's as built. */
export const burst = (ship) => Math.max(0.3, (ship.built?.mass ?? 1) ** BLAST.size);

/** How far from her middle her burning wreckage falls, in units. */
export const debrisReach = (ship) => {
  const size = burst(ship);
  return BLAST.debris * Math.max(size, size ** BLAST.wide);
};

/** What the water in her does to the spread of a fire, as a share of its rate, her hold `flood` full. */
export function damped(flood) {
  for (const [from, rate] of FIRE.flood) if (flood >= from) return rate;
  return 1;
}

/**
 * The share of her deck that should be burning or burnt `t` seconds after her captain ordered her set alight, her hold
 * `flood` full: what was lit at first, and with much water in her steadily more, for fire hardly spreads aboard her.
 */
export function kindled(t, flood) {
  for (const [from, share] of FIRE.soaked) if (flood >= from) return FIRE.set + ((share - FIRE.set) * t) / FIRE.train;
  return FIRE.set;
}

export class Blaze {
  /** The squares of a deck laid out to `plan` (deckPlan.js), none of them alight. */
  constructor(plan) {
    this.plan = plan;
    const L = plan.lines;
    this.nx = Math.ceil((L.stem - L.stern) / FIRE.cell);
    this.ny = Math.ceil((2 * L.beam) / FIRE.cell);
    this.cells = [];
    for (let j = 0; j < this.ny; j++) {
      for (let i = 0; i < this.nx; i++) {
        const x = L.stern + (i + 0.5) * FIRE.cell;
        const y = (j + 0.5 - this.ny / 2) * FIRE.cell;
        // `inner`: wholly inside her rail, so what's drawn on it lies on her deck.
        const inner = Math.abs(y) + FIRE.cell / 2 < Math.min(plan.halfWidth(x - FIRE.cell / 2), plan.halfWidth(x + FIRE.cell / 2));
        this.cells.push({
          id: this.cells.length, i, j, x, y, on: Math.abs(y) < plan.floor(x), inner, isDeck: true,
          earth: plan.fort && plan.levelOf(x, y) === 0, // the yard of a battery is beaten earth, and never burns
          lit: false, age: 0,     // alight, and for how many seconds
          fuel: 1,                // what's left of it to burn
          wet: 0, damp: 0,        // buckets thrown on it since it caught; seconds it's too wet to catch again
          burnt: false, mend: 0,  // charred through; and how much of it her carpenters have relaid so far (0-1)
          char: 0,                // how black it is (0-1): a square put out in time is only scorched
          v: 0,                   // how fiercely it burns (0-1)
          near: false, comp: -1,  // beside a burning square; and which patch of sound deck it belongs to
          run: -1,                // which stretch of deck not alight, charred squares and all, that a man fighting the fire can get about
          side: false, next: [],  // at her rail; and the squares a man can step to from it: how far each is, and the two a step to a corner passes between
        });
      }
    }
    this.deck = this.cells.filter((c) => c.on);
    this.timber = this.deck.filter((c) => !c.earth).length; // how many of them will burn
    for (const c of this.deck) {
      c.side = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !this.at(c.i + a, c.j + b)?.on);
      for (let b = -1; b <= 1; b++) {
        for (let a = -1; a <= 1; a++) {
          const n = (a || b) ? this.at(c.i + a, c.j + b) : null;
          if (n?.on && this.#joined(c, n)) c.next.push([n, a && b ? 3 : 2, a && b ? [this.at(c.i + a, c.j), this.at(c.i, c.j + b)].filter((q) => q.on) : null]);
        }
      }
    }
    // The square of her deck a man stands on, for each of the grid: itself, or off her side the nearest.
    this.under = this.cells.map((c) => (c.on ? c : this.deck.reduce((a, q) => ((q.x - c.x) ** 2 + (q.y - c.y) ** 2 < (a.x - c.x) ** 2 + (a.y - c.y) ** 2 ? q : a))));
    this.lit = [];         // the squares alight
    this.burnt = 0;        // how many are charred through
    this.turns = 0;        // goes up whenever a square catches, goes out, burns through or is relayed
    this.patches = [];     // the patches of sound deck: { cells, clear (those with no fire beside them) }
    this.stretches = [];   // the stretches of deck not alight, sound or charred, for the firefighters: { cells }
    this.due = 0;          // seconds until the next roll of the dice
    this.fuse = null;      // seconds until her magazine goes up, once the fire has reached it
    this.gutted = false;   // burnt to the waterline, and filling
    this.drowned = false;  // she's settled on the bottom, her deck awash: nothing on it will burn
    this.throws = [];      // water lately thrown, to be drawn: { x0, y0, x1, y1, age }
    this.#survey();
  }

  /** Can a man step straight between two neighbouring squares? Not up or down the break of a raised deck but by a ladder. */
  #joined(a, b) {
    const P = this.plan;
    const la = P.levelOf(a.x, a.y);
    const lb = P.levelOf(b.x, b.y);
    if (la === lb) return true;
    return P.ladders.some((L) => (L.level === la || L.level === lb) && P.byLadder(L, (a.x + b.x) / 2, (a.y + b.y) / 2));
  }

  at(i, j) {
    return i < 0 || j < 0 || i >= this.nx || j >= this.ny ? null : this.cells[j * this.nx + i];
  }

  /** The square of her deck under a point of it (or nearest to one off her side). */
  cellAt(x, y) {
    const i = Math.max(0, Math.min(this.nx - 1, Math.floor((x - this.plan.lines.stern) / FIRE.cell)));
    const j = Math.max(0, Math.min(this.ny - 1, Math.floor(y / FIRE.cell + this.ny / 2)));
    return this.under[j * this.nx + i];
  }

  /** Whether a square will bear a man: neither alight nor charred through. */
  sound(c) {
    return !c.lit && !c.burnt;
  }

  /**
   * Whether a man can step to square `n`: it's sound, and so are those he'd pass between on his way to a corner (`past`);
   * or, if he's `brave` (fighting the fire), only not alight.
   */
  #sure(n, past, brave = false) {
    const bears = (q) => !q.lit && (brave || !q.burnt);
    return bears(n) && (!past || past.every(bears));
  }

  /** Whether a man may stand at a point of her deck: on a sound square, and (unless he's `brave`, fighting it) not beside a burning one. */
  open(x, y, brave = false) {
    const c = this.cellAt(x, y);
    return this.sound(c) && (brave || !c.near);
  }

  /** The patch of sound deck a point is on, or -1 for none. A man on a burning square belongs to one he can step off onto. */
  patchAt(x, y) {
    const c = this.cellAt(x, y);
    return this.sound(c) ? c.comp : this.wayOff(c)?.comp ?? -1;
  }

  /** Whether anything is burning. */
  get alight() {
    return this.lit.length > 0;
  }

  /** Shares of her deck: alight, charred through, and lost to squares only part burnt, put out in time or not yet wholly relaid, each for as much of it as is black. */
  get shares() {
    let part = 0;
    for (const c of this.deck) if (!c.lit && !c.burnt) part += c.char;
    return { lit: this.lit.length / this.timber, burnt: this.burnt / this.timber, scorched: part / this.timber };
  }

  /** How much of her deck the fire has, added up square by square: all of one alight or charred through, and of one part burnt as much as is. */
  get share() {
    const { lit, burnt, scorched } = this.shares;
    return lit + burnt + scorched;
  }

  /** Set light to a square, if it will take. Returns whether it did. */
  light(c) {
    if (!c.on || c.earth || c.lit || c.burnt || c.damp > 0 || this.drowned) return false;
    c.lit = true;
    c.age = 0;
    c.wet = 0;
    c.mend = 0;
    c.fuel = Math.max(c.fuel, 0.3);
    this.#survey();
    return true;
  }

  /** A bucket of water (or a beating as good as one) on a burning square: whether it's out. */
  douse(c) {
    if (!c.lit) return false;
    c.wet++;
    if (c.wet < FIRE.throws) return false;
    c.lit = false;
    c.v = 0;
    c.damp = FIRE.damp;
    this.#survey();
    return true;
  }

  /** She has settled, or floated off again (`drowned`): the sea over her deck puts out every fire on it at once, and wets her magazine. */
  drown(drowned) {
    this.drowned = drowned;
    if (!drowned) return;
    this.fuse = null;
    if (!this.lit.length) return;
    for (const c of this.lit) Object.assign(c, { lit: false, v: 0, damp: FIRE.damp });
    this.#survey();
  }

  /** The stretch of deck not alight that a point is on, or for a man on a burning square, the one he can step off onto; -1 for none. */
  stretchAt(x, y) {
    const c = this.cellAt(x, y);
    return c.lit ? this.wayOff(c)?.run ?? -1 : c.run;
  }

  /** The burning squares that men on stretch `k` of her deck can throw water on. */
  inThrow(k) {
    if (this.facing?.turns !== this.turns) {
      const by = this.stretches.map(() => new Set());
      const r = Math.ceil(FIRE.reach / FIRE.cell);
      for (const q of this.lit) {
        for (let b = -r; b <= r; b++) {
          for (let a = -r; a <= r; a++) {
            const n = this.at(q.i + a, q.j + b);
            if (n?.on && n.run >= 0 && Math.hypot(a, b) * FIRE.cell <= FIRE.reach) by[n.run].add(q);
          }
        }
      }
      this.facing = { turns: this.turns, by: by.map((s) => [...s]) };
    }
    return this.facing.by[k] ?? [];
  }

  /** The squares for her carpenters to relay: charred through, or only scorched, and not alight. */
  get worn() {
    return this.deck.filter((c) => !c.lit && c.char > 0);
  }

  /** `work` man-seconds at relaying a charred or scorched square: whether it's done, and sound new wood again. */
  relay(c, work) {
    if (c.lit || c.char <= 0) return true;
    c.mend += work / FIRE.mend;
    c.char -= work / FIRE.mend;
    if (c.char > 1e-9) return false;
    const { burnt } = c;
    Object.assign(c, { burnt: false, mend: 0, char: 0, fuel: 1, damp: 0 });
    if (burnt) this.#survey();
    return true;
  }

  /**
   * Burn on for `dt` seconds: `wind`, which way it blows in her own frame (a unit vector, null in a calm), `flood`,
   * how full her hold is.
   */
  step(dt, wind = null, flood = 0) {
    for (let i = this.throws.length - 1; i >= 0; i--) if ((this.throws[i].age += dt) > 1) this.throws.splice(i, 1);
    let changed = false;
    for (const c of this.deck) {
      if (c.damp > 0) c.damp -= dt;
      if (!c.lit) continue;
      c.age += dt;
      c.fuel -= dt / FIRE.burn;
      c.char = Math.max(c.char, Math.min(1, (1 - c.fuel) * 1.6));
      c.v = Math.min(1, 0.15 + c.age / FIRE.grow) * Math.min(1, c.fuel / 0.2 + 0.1) * (1 - 0.6 * (c.wet / FIRE.throws));
      if (c.fuel > 0) continue;
      Object.assign(c, { lit: false, burnt: true, fuel: 0, char: 1, v: 0, mend: 0 });
      changed = true;
    }
    if (changed) this.#survey();
    this.due -= dt;
    if (this.due > 0 || !this.lit.length) return;
    this.due += FIRE.beat;
    const rate = FIRE.spread * FIRE.beat * damped(flood);
    const caught = [];
    for (const c of this.lit) {
      for (let b = -1; b <= 1; b++) {
        for (let a = -1; a <= 1; a++) {
          const n = (a || b) ? this.at(c.i + a, c.j + b) : null;
          if (!n?.on || n.lit || n.burnt || n.damp > 0) continue;
          const lean = wind ? 1 + (FIRE.wind * (a * wind.x + b * wind.y)) / Math.hypot(a, b) : 1;
          if (Math.random() < rate * c.v * lean * (a && b ? FIRE.corner : 1)) caught.push(n);
        }
      }
    }
    for (const n of caught) this.light(n);
  }

  /** Look her deck over afresh: what's alight, what lies beside it, and the patches of sound deck men can walk about on, and the stretches the firefighters can. */
  #survey() {
    this.turns++;
    this.lit = this.deck.filter((c) => c.lit);
    this.burnt = 0;
    for (const c of this.deck) {
      c.near = false;
      c.comp = c.run = -1;
      if (c.burnt) this.burnt++;
    }
    for (const c of this.lit) {
      for (let b = -1; b <= 1; b++) {
        for (let a = -1; a <= 1; a++) {
          const n = this.at(c.i + a, c.j + b);
          if (n) n.near = true;
        }
      }
    }
    this.patches = this.#parts('comp', false).map((cells) => ({ cells, clear: cells.filter((c) => !c.near) }));
    this.stretches = this.#parts('run', true).map((cells) => ({ cells }));
  }

  /** The parts her deck is cut into for men walking about it, `brave` or not: the squares of each, numbered in their `key`. */
  #parts(key, brave) {
    const parts = [];
    for (const from of this.deck) {
      if (from[key] >= 0 || !this.#sure(from, null, brave)) continue;
      const cells = [from];
      from[key] = parts.length;
      for (let k = 0; k < cells.length; k++) {
        for (const [n, , past] of cells[k].next) {
          if (n[key] >= 0 || !this.#sure(n, past, brave)) continue;
          n[key] = parts.length;
          cells.push(n);
        }
      }
      parts.push(cells);
    }
    return parts;
  }

  // ----------------------------------------------------------- getting about

  /**
   * The square a man on burning or broken deck steps off onto: a sound one if he can, clear of the fire if there is one;
   * or off a burning one, a charred one; null if he's hemmed in by the flames.
   */
  wayOff(c) {
    let best = null;
    let bd = Infinity;
    for (const [n, far] of c.next) {
      if (n.lit || (n.burnt && !c.lit)) continue;
      const d = far + (n.near ? 10 : 0) + (n.burnt ? 40 : 0) - (this.patches[n.comp]?.clear.length ?? 0) * 1e-3;
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  /** Whether a man can walk straight from one point to another over sound deck, keeping (unless `brave`) a square clear of the fire. */
  #straight(x0, y0, x1, y1, brave) {
    if (this.plan.levelOf(x0, y0) !== this.plan.levelOf(x1, y1) || this.plan.dipsBetween(x0, y0, x1, y1)) return false;
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.4);
    const from = this.cellAt(x0, y0);
    for (let k = 1; k <= n; k++) {
      const c = this.cellAt(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n);
      if (c !== from && (!this.sound(c) || (c.near && !brave && !from.near))) return false;
    }
    return true;
  }

  /**
   * Where man `c` making for (tx, ty) goes first: null to go straight there, a point on the way round the fire and
   * the holes in her deck, or `STUCK` if there's no way. A man on a square that's burning gets off it before anything; one left on charred deck picks his way
   * to the nearest sound square. A `brave` one, fighting the fire, crosses charred deck if there's no quicker way round.
   */
  via(c, tx, ty, brave = false) {
    const from = this.cellAt(c.x, c.y);
    if (from.lit) return this.wayOff(from) ?? STUCK;
    let to = this.cellAt(tx, ty);
    if (from.burnt && !brave) {
      to = this.#ashore(from);
      if (!to) return STUCK;
      ({ x: tx, y: ty } = to);
      brave = true;
    }
    if (from === to || this.#straight(c.x, c.y, tx, ty, brave)) return null;
    if (brave ? to.lit || to.run !== from.run : !this.sound(to) || to.comp !== from.comp) return STUCK;
    if (!c.way || c.way.fire !== this || c.way.turns !== this.turns || c.way.to !== to || c.way.brave !== brave) {
      c.way = { fire: this, turns: this.turns, to, brave, path: this.#path(from, to, brave) };
    }
    // The furthest square along it he can walk straight to.
    const path = c.way.path;
    while (path.length > 1 && this.#straight(c.x, c.y, path[1].x, path[1].y, brave)) path.shift();
    if (path.length > 1 && path[0] === from) path.shift();
    const p = path[0] ?? to;
    return this.plan.viaLadder(c.x, c.y, p.x, p.y) ?? p;
  }

  /** The nearest sound square to a charred one, over charred deck; null if the flames lie between. */
  #ashore(from) {
    let best = null;
    let bd = Infinity;
    for (const c of this.stretches[from.run].cells) {
      const d = (c.x - from.x) ** 2 + (c.y - from.y) ** 2 + (c.near ? 4 : 0);
      if (!c.burnt && d < bd) { bd = d; best = c; }
    }
    return best;
  }

  /**
   * The quickest way from one square to another, the squares after the first: over sound deck and shy of the squares
   * beside the fire, or for a `brave` man anywhere not alight, charred deck being the slower going.
   */
  #path(from, to, brave) {
    const cost = new Map([[from, 0]]);
    const back = new Map();
    const shelves = [[from]]; // squares by what it costs to reach them, a whole number
    for (let d = 0; d < shelves.length; d++) {
      for (const c of shelves[d] ?? []) {
        if (cost.get(c) !== d) continue;
        if (c === to) {
          const path = [];
          for (let q = to; q !== from; q = back.get(q)) path.unshift(q);
          return path;
        }
        for (const [n, far, past] of c.next) {
          if (!this.#sure(n, past, brave)) continue;
          const e = d + (n.burnt ? Math.round(far / FIRE.careful) : far) + (n.near && !brave ? 14 : 0);
          if (e >= (cost.get(n) ?? Infinity)) continue;
          cost.set(n, e);
          back.set(n, c);
          (shelves[e] ??= []).push(n);
        }
      }
    }
    return [];
  }
}
