// A ship's form and the plan of her deck: her length and beam, her lines and hull outline, where her guns, masts,
// pumps and wheel stand, her raised decks and their ladders, the volume her rigging fills and how much water her
// hold takes. Every ship carries her own (`ship.plan`, her board's), built in the shipyard (`planOf` in
// shipyard.js); the frigate's is made straight from the constants in config.js. Headless: no DOM, no canvas.
//
// Coordinates are the ship's own frame: x forward, y to starboard.

import { SHIP, GUNS, HELM, HOLD, MASTS, HULL, DECK, RIGGING, OARS, GUN_WEIGHTS, IDLERS } from './config.js';

/** The frigate's lines, which every other form's fittings are laid out after. */
const FRIGATE_LINES = HULL.lines;
/** Corner of the outline forward of which a struck edge counts as her bow, on the frigate. */
const BOW_EDGE = 6;
/** How far the pit a mortar stands in reaches from its middle, to the outside of its coaming. */
export const PIT = 1.9;

export class DeckPlan {
  /**
   * `form`: `key` (one per distinct form, for the painters), `length`, `beam`, `lines` (as `HULL.lines`),
   * `outline` (convex corners, for the hull tests), `top` and `bowStart` (as `HULL`), `guns` (x of each pair),
   * `bowGuns` (her bow guns, each `{ x, y, weight }`, firing ahead; none on the frigate), `benches` (where her
   * rowers sit, each `{ id, x, y }`, the middle ones first; none on a sailing ship), `scull` (the thwart amidships of
   * a boat steered by her oars, where a man alone in her sits to pull a pair of them; null on any other ship),
   * `masts` (as `MASTS`, `area` and `steer` shares of her own), `pumps` (as `HOLD.pumps`), `helm` (as `HELM`),
   * `rig` (a key of `RIGS`: how her masts are rigged, for the painters), `open` (an open boat: no deck, bowsprit
   * or figurehead, thwarts at her benches), `wheel` (false for a boat steered by her oars, with no helm to man),
   * `gear` (the furniture about her deck, for the painters: `deckGear.js`), `canvas` (her sails' ramp, if not her side's),
   * `deck` (as `DECK`; a hull may have no
   * `hatch` or `grating`), `rigging` (as `RIGGING`), `hold` (her capacity), `bowEdge`, and where marksmen line the
   * rail (`railFrom`, `railTo`).
   */
  constructor(form) {
    Object.assign(this, form);
    this.bowGuns ??= [];
    this.faceGuns ??= []; // the guns along the two walls of a bastion (fortPlan.js), each { side, x, y, a }, `a` the way it faces
    this.splay ??= null;  // ...and how far off her bow her port and starboard batteries face, if not square out of her sides
    /** Her mortar, if she's built round one: the `bowGuns` entry, on her centreline in the pit made for it. */
    this.mortar = this.bowGuns.find((g) => GUN_WEIGHTS[g.weight].blast) ?? null;
    this.benches ??= [];
    this.scull ??= null;
    this.open ??= false;
    this.wheel ??= true;
    this.gear ??= [];
    this.canvas ??= null;
    /** How long she is from end to end: a battery is longer across its face than from front to back. */
    this.long = Math.max(this.length, this.beam);
    this.fort ??= false; // a gun battery, not a ship (fortPlan.js)
    this.furnaces ??= []; // a battery's shot furnaces, if it has any
    /**
     * How high her side stands out of the water against a frigate's (`top` over `HULL.top`): the gun captains lay
     * their shot at her and her waterline lies in proportion to it, so a low gunboat is struck and holed as a
     * frigate is, only a smaller mark.
     */
    this.freeboard = this.top / HULL.top;
    /** How far her furthest corner lies from her middle: hulls whose middles are further apart than the two of theirs can't touch. */
    this.radius = Math.max(...this.outline.map(([lx, ly]) => Math.hypot(lx, ly)));
    /** How far from her middle any part of her that shot can strike reaches: her hull or her rigging. */
    this.shotReach = Math.max(
      Math.hypot(this.length / 2, this.beam / 2 + 0.5),
      Math.hypot(Math.max(-this.rigging.xMin, this.rigging.xMax), this.rigging.halfWidth),
    ) + 0.5;
    /** Her ladders, each with where a man stands to go down it (`top`) and where he steps off it into the waist (`foot`). */
    this.ladders = this.deck.ladders.map((at) => this.ladderOf(at));
    this.rail = { port: this.railSpots(-1), starboard: this.railSpots(1) };
    this.grid = this.deckGrid();
    this.idlers = this.#idleSpots();
  }

  /** Half-width of the deck at local x (0 beyond the ends), along her lines. */
  halfWidth(x) {
    const L = this.lines;
    if (x < L.stern || x > L.stem) return 0;
    let h = L.beam;
    if (x < L.stern + L.run) {
      const t = (x - L.stern) / L.run;
      h = L.transom + (L.beam - L.transom) * (1 - (1 - t) ** 2);
    }
    if (x > L.shoulder) {
      const t = (x - L.shoulder) / (L.stem - L.shoulder);
      h = L.beam * Math.max(0, 1 - t ** L.fine) ** 0.6;
    }
    return h;
  }

  /** A ladder at [x, y, dir] of her `deck.ladders`. */
  ladderOf([x, y, dir]) {
    return { x, y, dir, level: this.levelOf(x - dir), top: { x: x - dir * 0.3, y }, foot: { x: x + dir * (this.deck.ladderRun + 0.2), y } };
  }

  /** Whether (x, y) lies in line with ladder `L`, near enough for a man there to step onto it. */
  byLadder(L, x, y) {
    return Math.abs(L.y - y) < 1;
  }

  /** Whether the straight way between two points of one level of her deck leaves it on the way: never on a ship (a bastion's platform bends, fortPlan.js). */
  dipsBetween() {
    return false;
  }

  /** How far to either side men can stand at `x`: all across her deck (a battery's walls take some of its breadth, fortPlan.js). */
  floor(x) {
    return this.halfWidth(x);
  }

  /** Whether a man at the edge of her deck can reach the sea from there: over any rail of hers. */
  dips() {
    return true;
  }

  /** A spot on her deck near local (x, y), at least `inset` in from her rail: a point on her side is brought in over the deck. */
  spot(x, y, inset = 0.7) {
    const L = this.lines;
    const cx = Math.max(L.stern + inset, Math.min(L.stem - inset - 1, x));
    const hw = Math.max(0, this.halfWidth(cx) - inset);
    return { x: cx, y: Math.max(-hw, Math.min(hw, y)) };
  }

  /** Which of her decks a point is on: the quarterdeck (-1), the waist (0) or the forecastle (1). */
  levelOf(x) {
    return x < this.deck.quarterdeck ? -1 : x > this.deck.forecastle ? 1 : 0;
  }

  /**
   * Where a man at (x, y) making for (tx, ty) must go first: a hand can't step
   * down off the quarterdeck or the forecastle, nor up onto them, but by one of
   * the ladders at its break. Null if he can go straight there. Off a raised
   * deck he goes to the head of its ladder, then down it; up to one, to the
   * ladder's foot, then up. Of the pair, the one that's less out of his way.
   */
  viaLadder(x, y, tx, ty) {
    const from = this.levelOf(x);
    const to = this.levelOf(tx);
    if (from === to) return null;
    const deck = from !== 0 ? from : to;
    let best = null;
    let bd = Infinity;
    for (const L of this.ladders) {
      if (L.level !== deck) continue;
      const d = Math.abs(y - L.y) + Math.abs(ty - L.y);
      if (d < bd) {
        bd = d;
        best = L;
      }
    }
    if (!best) return null;
    const along = (x - best.x) * best.dir;
    const onIt = Math.abs(y - best.y) < 0.3 && along > -0.5 && along < this.deck.ladderRun + 0.3;
    if (from === deck) return onIt ? best.foot : best.top; // going down
    return onIt ? best.top : best.foot; // going up
  }

  /** Whether a point lies over one of her deck's openings or ladders, where nobody stands to fight. */
  overOpening(x, y) {
    for (const o of [this.deck.hatch, this.deck.grating]) {
      if (o && Math.abs(x - o.x) < o.l / 2 + 0.3 && Math.abs(y) < o.w / 2 + 0.3) return true;
    }
    for (const L of this.ladders) {
      const along = (x - L.x) * L.dir;
      if (along > -0.3 && along < this.deck.ladderRun + 0.3 && Math.abs(y - L.y) < 0.9) return true;
    }
    return false;
  }

  /**
   * Places where marksmen stand to fire over her rail on side `s`: between the guns, waist first, then rank after
   * rank further inboard, on across her deck to the far rail, so there's a place for every hand she could put to it,
   * on an open boat as on a frigate.
   */
  railSpots(s) {
    const xs = [];
    for (let x = this.railFrom; x <= this.railTo; x += 1.1) {
      if (this.halfWidth(x) < 1 || this.guns.some((gx) => Math.abs(gx - x) < 1.3) || this.bowGuns.some((g) => (g === this.mortar ? Math.abs(x - g.x) < PIT + 0.6 : x > g.x - 2.4))) continue;
      xs.push(x);
    }
    xs.sort((a, b) => Math.abs(a) - Math.abs(b));
    const spots = [];
    for (let inset = 0.6; xs.some((x) => inset <= 2 * this.halfWidth(x) - 0.4); inset += 1) {
      for (const x of xs) if (inset <= 2 * this.halfWidth(x) - 0.4) spots.push({ x, y: s * (this.halfWidth(x) - inset) });
    }
    return spots;
  }

  /**
   * Places across her deck, a man's width apart, where hands can form up to
   * repel boarders: clear of the guns, the pumps, the wheel, the masts, the
   * hatches and the ladders.
   */
  deckGrid() {
    const spots = [];
    const busy = [
      ...this.guns.map((x) => [x, null]), ...this.pumps, [this.helm.stand, 0], ...this.masts.map((m) => [m.x, 0]),
      ...this.bowGuns.flatMap((g) => [[g.x, g.y], [g.x - 1.7, g.y]]),
      ...this.benches.map((b) => [b.x, b.y]),
    ];
    const L = this.lines;
    for (let x = L.stern + 1.5; x <= L.stem - 1.5; x += 1.1) {
      const hw = this.halfWidth(x) - 0.9;
      for (let y = -hw; y <= hw + 1e-6; y += 1.1) {
        if (busy.some(([bx, by]) => Math.abs(bx - x) < 1 && (by === null ? Math.abs(y) > hw - 1.8 : Math.abs(by - y) < 1.4))) continue;
        if (this.overOpening(x, y) || (this.mortar && Math.hypot(x - this.mortar.x, y) < PIT + 0.4)) continue;
        spots.push({ id: spots.length, x, y });
      }
    }
    return spots;
  }

  /**
   * Where idle hands hang about, all over her deck from stern to stem, on the places men can stand (`grid`), each a
   * little off the lines of it: the first amidships, then each as far as may be from all before it, but one in every
   * few beside one of them who has nobody to talk to. However many she has idle, the first so many of these are spread
   * about the whole ship. In a boat too small for that, along her middle.
   */
  #idleSpots() {
    const L = this.lines;
    const mid = (L.stern + L.stem) / 2;
    const left = [];
    this.grid.forEach(({ x, y }, k) => {
      const p = this.spot(x + IDLERS.stray * Math.sin(k * 12.9), y + IDLERS.stray * Math.sin(k * 78.2), 0.8);
      left.push(this.overOpening(p.x, p.y) ? { x, y } : p);
    });
    if (left.length < IDLERS.fewest) return Array.from({ length: IDLERS.fewest }, (_, k) => this.spot(mid + (k - (IDLERS.fewest - 1) / 2) * 0.9, 0));
    // How far each place still left lies from the nearest taken, and which that is.
    for (const p of left) Object.assign(p, { d: Infinity, by: null });
    const out = [];
    while (left.length) {
      const pairing = out.length % IDLERS.pairEvery === IDLERS.pairEvery - 1;
      const worth = (p) => (!out.length ? -Math.hypot(p.x - mid, p.y) : pairing && !p.by.mate ? 100 - Math.abs(p.d - IDLERS.apart) : p.d);
      let best = 0;
      for (let k = 1; k < left.length; k++) if (worth(left[k]) > worth(left[best])) best = k;
      const [at] = left.splice(best, 1);
      if (pairing && at.by && !at.by.mate) at.mate = at.by.mate = true;
      out.push(at);
      for (const p of left) {
        const d = Math.hypot(p.x - at.x, p.y - at.y);
        if (d < p.d) Object.assign(p, { d, by: at });
      }
    }
    return out.map(({ x, y }) => ({ x, y }));
  }

  /** Where idle hand `n` hangs about (`#idleSpots`); more hands than she has places double up, and shift for themselves. */
  idleSpot(n) {
    return this.idlers[n % this.idlers.length];
  }

  /** How far from her side a mast gone by the board reaches, in units: further from a broader ship, whose masts stand taller. */
  get fallReach() {
    return 14 * this.lines.beam / FRIGATE_LINES.beam;
  }

  /** Which face of her hull an edge of her outline is: stern, side or bow. */
  edgeFace(edgeIndex) {
    const o = this.outline;
    const a = o[edgeIndex];
    const b = o[(edgeIndex + 1) % o.length];
    const mx = (a[0] + b[0]) / 2;
    if (mx < this.lines.stern + 0.5) return 'stern';
    if (mx > this.bowEdge) return 'bow';
    return 'side';
  }
}

/** The frigate's plan, from the constants in config.js. */
export const FRIGATE_PLAN = new DeckPlan({
  key: 'frigate',
  length: SHIP.length,
  beam: SHIP.beam,
  lines: HULL.lines,
  outline: HULL.outline,
  top: HULL.top,
  bowStart: HULL.bowStart,
  guns: GUNS.xs,
  masts: MASTS,
  rig: 'square',
  pumps: HOLD.pumps,
  helm: HELM,
  deck: DECK,
  rigging: RIGGING,
  hold: HOLD.capacity,
  bowEdge: BOW_EDGE,
  railFrom: -14.5,
  railTo: 14.6,
});

/**
 * The plan of another form, laid out after the frigate's: her lines (her own, or the frigate's stretched to her
 * length and beam), her deck's fittings moved with them, and her guns, masts and pumps where her design puts them.
 * `flush` for a hull with no raised quarterdeck or forecastle.
 */
export function shapedPlan({ key, length, beam, lines, top = HULL.top, guns, bow = [], oars = 0, masts, rig, pumps, hold, flush, open = false, wheel = true, helmAt = null, decksAt = null, gear = [], canvas = null }) {
  const sx = length / SHIP.length;
  const sy = beam / SHIP.beam;
  const F = HULL.lines;
  const own = lines ?? {
    stern: F.stern * sx, transom: F.transom * sy, run: F.run * sx, beam: F.beam * sy,
    shoulder: F.shoulder * sx, stem: F.stem * sx, fine: F.fine,
  };
  const ox = own.stern / F.stern; // how her lines stretch fore and aft against the frigate's
  const oy = own.beam / F.beam;
  const outline = lines ? outlineOf(own) : HULL.outline.map(([x, y]) => [x * sx, y * sy]);
  // Her wheel where the frigate's would be, stretched to her, unless her hull sets it elsewhere (`helmAt`).
  const helm = helmAt == null ? { x: HELM.x * ox, stand: HELM.stand * ox } : { x: helmAt, stand: helmAt + (HELM.stand - HELM.x) * ox };
  // An open boat has no deck over her: no hatch, no grating, only her bottom boards and thwarts.
  // A mortar's pit is as much in their way as a mast.
  const pit = bow.find((g) => GUN_WEIGHTS[g.weight].blast);
  // Nor, where there's a pit to crowd her waist, may they lie on the ladders at her breaks.
  const steps = !flush && decksAt ? [{ x: decksAt[0] + 0.65, r: 1.05 }, { x: decksAt[1] - 0.65, r: 1.05 }] : [];
  const stand = pit ? [...masts, { x: pit.x, r: PIT + 0.3 }, ...steps] : masts;
  const hatch = open ? null : clearOf({ x: DECK.hatch.x * ox, l: DECK.hatch.l * ox, w: DECK.hatch.w * oy }, stand, pumps, helm);
  const grating = open ? null : clearOf({ x: DECK.grating.x * ox, l: DECK.grating.l * ox, w: DECK.grating.w * oy }, stand, pumps, helm, hatch);
  // The breaks of her raised decks likewise (`decksAt`), each pair of ladders standing at its own break.
  const [quarterdeck, forecastle] = decksAt ?? [DECK.quarterdeck * ox, DECK.forecastle * ox];
  const xs = masts.map((m) => m.x);
  const yard = Math.max(0, ...masts.map((m) => m.yard));
  return new DeckPlan({
    key, length, beam,
    lines: own,
    outline,
    top,
    bowStart: HULL.bowStart,
    guns,
    benches: benchesOf(own, oars),
    scull: oars && !wheel ? { x: (own.stern + own.stem) / 2, y: 0, isScull: true } : null,
    bowGuns: bow.map(({ x, y, weight }) => ({ x: x ?? runOut(own, y), y, weight })),
    masts,
    rig,
    pumps,
    helm,
    open,
    wheel,
    gear,
    canvas,
    deck: flush
      ? { quarterdeck: -Infinity, forecastle: Infinity, ladders: [], ladderRun: DECK.ladderRun, hatch, grating }
      : {
        quarterdeck,
        forecastle,
        ladders: DECK.ladders.map(([, y, dir]) => [dir > 0 ? quarterdeck : forecastle, y * oy, dir]),
        ladderRun: DECK.ladderRun,
        hatch,
        grating,
      },
    rigging: masts.length
      ? {
        xMin: Math.min(...xs) - 4.5 * ox, xMax: Math.max(...xs) + 4.5 * ox,
        halfWidth: yard + 0.7, hMin: RIGGING.hMin, hMax: RIGGING.hMax,
      }
      : { xMin: 0, xMax: 0, halfWidth: 0, hMin: Infinity, hMax: -Infinity },
    hold,
    bowEdge: BOW_EDGE * ox,
    railFrom: own.stern + 2,
    railTo: own.stem - 2.9,
  });
}

/**
 * An opening in her deck (a hatch or grating, `x` its middle, `l` long) where it falls clear of her masts, pumps,
 * wheel and any other opening: where it was laid out after the frigate's if that's clear, else moved just abaft or
 * just forward of the mast in its way. Null if there's no room for it.
 */
function clearOf(o, masts, pumps, helm, other = null) {
  const clash = (x) => masts.some((m) => Math.abs(m.x - x) < o.l / 2 + (m.r ?? 0.7))
    || pumps.some(([px, py]) => Math.abs(px - x) < o.l / 2 + 0.9 && Math.abs(py) < o.w / 2 + 0.9)
    || Math.abs(helm.x - x) < o.l / 2 + 1.2
    || (other && Math.abs(other.x - x) < (o.l + other.l) / 2 + 0.5);
  const tries = [o.x, ...masts.flatMap((m) => [m.x - (m.r ?? 0.7) - o.l / 2, m.x + (m.r ?? 0.7) + o.l / 2])];
  const x = tries.find((t) => !clash(t));
  return x === undefined ? null : { ...o, x };
}

/** Where her rowers sit, on her lines `L`: a bench to each pair of her `oars`, evenly along her waist, the middle ones first. */
function benchesOf(L, oars) {
  const n = Math.floor(oars / 2);
  if (!n) return [];
  const plan = { lines: L, halfWidth: DeckPlan.prototype.halfWidth };
  const mid = (L.stern + L.stem) / 2;
  const step = n > 1 ? (OARS.waist * (L.stem - L.stern)) / (n - 1) : 0;
  const xs = Array.from({ length: n }, (_, i) => mid + (i - (n - 1) / 2) * step).sort((p, q) => Math.abs(p - mid) - Math.abs(q - mid));
  return xs.flatMap((x) => [-1, 1].map((s) => ({ x, y: s * Math.max(0.5, plan.halfWidth(x) - OARS.inboard) }))).map((b, id) => ({ id, ...b }));
}

/**
 * Where a bow gun `y` off her centreline stands, on her lines `L`: as far
 * forward as her bow leaves room for it, its muzzle run out over her rail.
 */
function runOut(L, y) {
  const plan = { lines: L, halfWidth: DeckPlan.prototype.halfWidth };
  let x = L.stem;
  while (x > L.shoulder && plan.halfWidth(x) < Math.abs(y) + 0.6) x -= 0.05;
  return x - 1.1;
}

/** A convex outline round her lines, a few corners a side, for the hull tests. */
function outlineOf(L) {
  const plan = { lines: L, halfWidth: DeckPlan.prototype.halfWidth };
  const xs = [L.stern, L.stern + L.run * 0.6, L.shoulder, L.shoulder + (L.stem - L.shoulder) * 0.5, L.shoulder + (L.stem - L.shoulder) * 0.85];
  const side = xs.map((x) => [x, plan.halfWidth(x)]);
  return [...side.map(([x, y]) => [x, -y]), [L.stem, 0], ...side.reverse().map(([x, y]) => [x, y])];
}
