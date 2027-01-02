// Grappling and boarding: the irons thrown and the ships hauled together, the
// boarding party crossing where the ships are nearest, fights hand to hand,
// ships carried by boarders and boarders cut off and made prisoner, and the
// rafts that carry men off a ship going down. Pure logic, like combat.js: it
// reads the ships and their deck plans, moves the men, and pushes events.
//
// Where a man is: on his own deck (`aboard` null), on the enemy's (`aboard` is
// her deck plan, and his x, y are in her frame), a prisoner in the hold of the
// ship he's on, or on a raft.
//
// Hands are also sent between ships (`transferTerms`, `send`): to a consort,
// to take possession of a ship that has struck, or to board an enemy without
// the irons. Alongside, they leap across or go over by lines; otherwise they pull across in a
// boat (`boats`), which can be fired on or sunk, its survivors left on a raft,
// or sent on to another ship; an enemy that runs into her they board instead.
//
// Ships lashed close enough to cross between are one group (`ship.group`), directly or by way of any ship between them,
// and each side's ships in it stand or fall together (`muster`): their hands and their strike limits are added up, one
// captain's eye is on them all, and too few against the other side's hands, all her ships in the group strike. Parted,
// each is on her own again.
//
// In a fleet action any number of ships may be in it. Two ships are enemies by
// the side each fights for now (`ship.side`): a ship carried by the enemy is
// his, until her own side boards her and takes her back. A prize taken while
// the fight goes on lies hove to until her captor chooses (`prizeTerms`): sail
// her (`commission`: she hoists his colours and fights as one of his ships)
// or scuttle her (`scuttle`).
//
// A neutral fights nobody. The first man of either side to stand on her deck
// wins her over (`#winOver`): her crew stay on it as his side's, and she goes on
// passing for a neutral until she does something hostile (`unmask`).

import { ASHORE, BOATS, CREW, NAV, DUTIES, RAISED, GRAPPLE, MELEE, RAFT, RAM, TRANSFER, TURN_TIME, TERRAIN, MAP, BLAST, FORT, MUSKET, TOUCH, edgeGap } from './config.js';
import { Approach, besides, breach, footing, walk, walkTo } from './afoot.js';
import { BOAT_PLAN, BOWS_ON, Boat, giveWay, inCompany, keepApart, numbersBy, placeBy, placeFree } from './boats.js';
import { boatPilotOf } from './navigate.js';
import { hullGap, nearestOnHull, toLocal } from './hitbox.js';
import { fitness, TOW_HAND } from './shipboard.js';
import { lies } from './tow.js';
import { rand, lerp, clamp01, wrapAngle } from './util.js';

/** World position of a point in a ship's frame. */
function toWorld(ship, lx, ly) {
  const c = Math.cos(ship.heading);
  const s = Math.sin(ship.heading);
  return { x: ship.x + lx * c - ly * s, y: ship.y + lx * s + ly * c };
}

/** The same gap seen from the other ship. */
function flip(g) {
  return { dist: g.dist, pa: g.pb, pb: g.pa, la: g.lb, lb: g.la };
}

/** Whether one of them stands too far over the other (a battery on raised ground) for a line, or men, to go straight between them. */
export const steepTo = (a, b) => Math.abs(a.stand - b.stand) > RAISED.climb;

/** How far her hands can throw the irons, or a line: further, with a captain who's a hand at it (`SKILLS`). */
export const throwOf = (s) => GRAPPLE.reach * s.board.boon('irons');

/**
 * Sail both ships on as they're going, a quarter second at a time, and find
 * the first moment their hulls come within reach of the irons: the place on
 * each where they will, in her own frame (`la`, `lb`), and when (`t`).
 */
export function predictMeeting(a, b) {
  const step = 0.25;
  const reach = Math.max(throwOf(a), throwOf(b)), near = (a.plan.long + b.plan.long) / 2 + reach + 1; // centres further apart than this, the hulls can't be in reach
  const reachable = near + GRAPPLE.lookahead * (Math.abs(a.speed) + Math.abs(b.speed) + 2);
  if (Math.hypot(a.x - b.x, a.y - b.y) > reachable) return null;
  const pose = (s) => ({ x: s.x, y: s.y, heading: s.heading, v: s.speed, w: s.turnRate, px: s.push.x, py: s.push.y, plan: s.plan });
  const pa = pose(a);
  const pb = pose(b);
  const fade = Math.exp(-1.6 * step); // as a shove dies away (Ship.step)
  for (let t = step; t <= GRAPPLE.lookahead + 1e-6; t += step) {
    for (const p of [pa, pb]) {
      const mid = p.heading + p.w * step * 0.5;
      p.x += (Math.cos(mid) * p.v + p.px) * step;
      p.y += (Math.sin(mid) * p.v + p.py) * step;
      p.heading += p.w * step;
      p.px *= fade;
      p.py *= fade;
    }
    if (Math.hypot(pa.x - pb.x, pa.y - pb.y) > near) continue;
    const g = hullGap(pa, pb);
    if (g.dist <= reach) return { t, la: g.la, lb: g.lb };
  }
  return null;
}

/** The gap between ships too far apart to be worth measuring: no reach, no place on either hull. */
const FAR = Object.freeze({ dist: Infinity, pa: null, pb: null, la: Object.freeze({ x: 0, y: 0 }), lb: Object.freeze({ x: 0, y: 0 }) });

/** The middle of her hull, fore and aft, in her own frame: half way from her stern to her stem. */
const midOf = (s) => (s.plan.lines.stern + s.plan.lines.stem) / 2;

/** How hard a ship is to swing, for her mass: a plank of her length and beam turning about its middle. */
const swingOf = (s) => (s.plan.length ** 2 + s.plan.beam ** 2) / 12;

/**
 * How a ship gives to a pull along (nx, ny) at a point `t` round from her
 * middle (across the line): `move`, the way she's drawn, mostly along her keel
 * since the water holds her side; `turn`, how much she swings per unit of
 * pull; and `give`, how readily she yields to it at all.
 */
function yields(s, nx, ny, t) {
  const fx = Math.cos(s.heading);
  const fy = Math.sin(s.heading);
  const along = nx * fx + ny * fy;
  const across = -nx * fy + ny * fx;
  const side = GRAPPLE.sideGive;
  const turn = (GRAPPLE.swingGive * t) / swingOf(s);
  return {
    move: { x: fx * along - fy * across * side, y: fy * along + fx * across * side },
    turn,
    give: along * along + side * across * across + turn * t,
  };
}

/**
 * The pull of a line made fast at `pa` on ship a (in her frame) and `pb` on
 * ship b, taken in to `rope`. It pulls at the irons, not at the ships'
 * middles, so a ship held by her stern or bow swings about it as well as
 * being drawn along. Each gives way as a ship does in the water: freely along
 * her keel, hardly at all sideways, and slowly round, so two ships straining
 * against each other stand still rather than spin; and the lighter the more,
 * so a ship of the line draws a gunboat to her and hardly stirs herself.
 */
function haul(a, pa, b, pb, rope, dt) {
  const wa = toWorld(a, pa.x, pa.y);
  const wb = toWorld(b, pb.x, pb.y);
  const dx = wb.x - wa.x;
  const dy = wb.y - wa.y;
  const d = Math.hypot(dx, dy);
  if (d <= rope) return;
  const nx = dx / d;
  const ny = dy / d;
  // How far round each iron sits from its ship's middle, across the line: what turns her.
  const ya = yields(a, nx, ny, (wa.x - a.x) * ny - (wa.y - a.y) * nx);
  const yb = yields(b, nx, ny, (wb.x - b.x) * ny - (wb.y - b.y) * nx);
  const ga = a.yieldTo(b);
  const gb = b.yieldTo(a);
  const k = (d - rope) / (ga * ya.give + gb * yb.give);
  const most = GRAPPLE.maxSwing * dt;
  const clamp = (x) => Math.max(-most, Math.min(most, x));
  a.x += ya.move.x * ga * k;
  a.y += ya.move.y * ga * k;
  a.heading += clamp(ya.turn * ga * k);
  b.x -= yb.move.x * gb * k;
  b.y -= yb.move.y * gb * k;
  b.heading -= clamp(yb.turn * gb * k);
}

/** Is he still in the fight: alive, not taken, not adrift? */
const standing = (c) => c.alive && !c.prisoner && !c.raft;

/** The fewest hands a ship fights on with: one more than she'd strike at (none on a ship burning by her captain's order, meant to be left, nor in a battery, which may stand empty). */
const needOf = (s) => (s.board.condemned || s.fort ? 0 : s.board.strikeAt + 1);

/** Whether an enemy is standing inside battery `s`. */
export const entered = (s) => s.board.onDeck().some((c) => standing(c) && c.team !== s.team);

/** Whether an iron's line from `s` holds with nobody at it: a rowing boat makes hers fast to a thwart (not a ram's lock, till it's thrown). */
const madeFast = (s, link) => s.dogged && link.by === s && !link.ram;

/**
 * Is `o` a ship `s` may grapple and board: one fighting for the other side,
 * one of hers taken by the enemy (to win her back), or an enemy that has
 * struck to nobody yet (to take her)? Never a ship going down.
 */
function hostile(s, o) {
  if (o.sinking || s.sinking) return false;
  const theirs = o.side ?? o.team;
  const mine = s.side ?? s.team;
  return theirs !== mine;
}

/** The ships she's grappled among, herself included: every one men could cross to from her deck, straight over or by way of the others. */
export const groupOf = (s) => s.group ?? [s];

/** Of those, the ones fighting on her side: with her, they stand or fall together. */
export const matesOf = (s) => groupOf(s).filter((o) => o.alive && o.side === s.side);

/** Whether a captain is on his feet in her or any of her side's ships grappled with her: one man's eye is enough for them all. */
export const captained = (s) => matesOf(s).some((o) => led(o));

/**
 * How her side stands against the enemy, she and all those grappled with her taken together: the `hands` of her side on
 * all their decks, whichever ship each man is from, the enemy's on them (`foes`), those in boats come to board one of them too (`boarders`), the fewest hands her side can have and
 * not strike (`least`: one more would do for every ship to part from the rest and fight on, `#share`), and how many of the enemy to a hand of hers she'd yield to (`share`, less with a captain living).
 */
export function muster(s) {
  let hands = 0;
  let foes = 0;
  for (const o of groupOf(s)) {
    for (const c of o.board.onDeck()) {
      if (!standing(c)) continue;
      if (c.team === s.side) hands++;
      // (The people of a ship that has struck are out of it, and neutrals are in nobody's way.)
      else if (!(o.surrendered && c.team === o.team) && c.team !== 'neutral' && !s.neutral) foes++;
    }
    for (const [team, n] of o.boarders ?? []) {
      if (team === s.side) hands += n;
      else if (!s.neutral) foes += n;
    }
  }
  const mates = matesOf(s);
  const least = Math.max(0, mates.reduce((n, o) => n + needOf(o), 0) - 1);
  const share = captained(s) ? MELEE.surrenderCaptain : MELEE.surrender;
  return { mates, hands, foes, least, share: s.inspired ? Math.min(share, TOUCH.yields) : share };
}

/** Whether her side is so outnumbered in the group that she'll yield, if it goes on (`MELEE.waver`). */
export const outnumbered = (m) => m.foes > 0 && m.hands < m.share * m.foes;

/**
 * How hard a man fights hand to hand on `deck` (a ship, or null for none of
 * his own): the worse for each wound, twice as hard for a captain, the
 * better on a deck of his own side's while a captain of theirs lives, on her or a ship grappled with her, and (`busy`) half as hard
 * caught at another job than boarding or repelling.
 */
export function fightStrength(c, deck, busy = true) {
  let s = fitness(c); // a man on a wooden leg, or with an arm gone, fights the worse for it
  if (c.captain) s *= MELEE.captain;
  else if (busy && c.job !== 'board' && c.job !== 'repel') s *= MELEE.busy; // taken at his gun, his pump, his grapple...
  if (deck?.alive && deck.side === c.team && captained(deck)) s *= MELEE.home;
  if (c.home?.inspired && deck && deck.side !== c.team) s *= TOUCH.attack;
  s *= c.home?.board.boon('melee') ?? 1; // (his own captain's, wherever he is)
  return s;
}

/** How much his captain would miss a man from what he's at, by his `order` of duties: below nothing for an idler, most for the helm and the grapples. */
function dutyWorth(c, order) {
  const d = c.task?.duty ?? 'idlers';
  if (d === 'idlers') return -1;
  if (d === 'helm' || d === 'grapple') return 99;
  const i = order.indexOf(d);
  return i < 0 ? -1 : DUTIES.length - i;
}

/**
 * May he leave his ship, to board an enemy or join another? Any hand may but the captain in command of her: another captain aboard is a hand like the rest.
 * Once she has struck there's nothing left to command, and he may go too.
 */
const maySend = (c) => c !== c.home.board.captain || c.home.surrendered;

/** Has she a captain of her own on his feet? (A battery never has.) */
const led = (s) => !!s.board.captain && standing(s.board.captain) && s.board.captain.home === s;

/** The side of `ship` (1 starboard, -1 port) a man at `p` on her deck jumps from: the nearer, unless another of the `ships` lies close along it. */
export function leapSide(ship, p, ships, id) {
  const side = Math.sign(p.y) || (id % 2 ? 1 : -1);
  const clear = (k) => {
    const at = toWorld(ship, p.x, k * (ship.plan.halfWidth(p.x) + TRANSFER.leapOut));
    return !ships.some((o) => o !== ship && !o.sinking && !o.escaped && nearestOnHull(o, at.x, at.y).d < 0.5);
  };
  return !clear(side) && clear(-side) ? -side : side;
}

/** The turns on a swimmer's way from `p` to `q`, on his friend, that keep him clear of the hulls between: round the nearer end of each, and fixed to it, as she may be moving. */
function wayRound(p, q, ships, tries = 3) {
  const o = tries && ships.find((s) => lies(s, p, q));
  if (!o) return [];
  const side = Math.sign(toLocal(o, p.x, p.y).y) || 1;
  const { stem, stern } = o.plan.lines;
  const out = o.plan.beam / 2 + 2;
  let best = null;
  for (const lx of [stem + 2.5, stern - 2.5]) {
    const way = [side, -side].map((k) => ({ ...toWorld(o, lx, k * out), o, lx, ly: k * out }));
    const d = Math.hypot(way[0].x - p.x, way[0].y - p.y) + Math.hypot(way[1].x - q.x, way[1].y - q.y);
    if (!best || d < best.d) best = { way, d };
  }
  return [...best.way, ...wayRound(best.way[1], q, ships, tries - 1)];
}

/**
 * Whether her boarding party would go for `o`'s people: an enemy's always, but one who passes for a neutral only by her
 * captain's choice, his irons thrown at her by name or his ship locked in her with nobody else to board.
 */
function fairGame(s, o) {
  if (!o.seemsNeutral || s.activeOrders.grappleTo === o) return true;
  return !groupOf(s).some((x) => x !== s && x.alive && s.knowsFoe(x));
}

/** The ship whose men are most numerous among `men`. */
function mostOf(men) {
  const n = new Map();
  for (const c of men) n.set(c.home, (n.get(c.home) ?? 0) + 1);
  let best = null;
  for (const [ship, k] of n) if (!best || k > n.get(best)) best = ship;
  return best;
}

/**
 * The hands she has to fight her: her side's men standing on her own deck (her consorts' too) and, while she's grappled,
 * her own men on the decks of the ships grappled with her, who can come back. Never those away in a boat or on any other
 * deck. (Her striking point goes by `muster`, which counts all her side's in the group.)
 */
export function handsAtHome(s) {
  return homeHands(s).length;
}

/** The men `handsAtHome` counts. */
export function homeHands(s) {
  const men = [];
  for (const c of s.board.onDeck()) if (standing(c) && c.team === s.team) men.push(c);
  for (const o of groupOf(s)) if (o !== s) for (const c of o.board.onDeck()) if (standing(c) && c.home === s) men.push(c);
  return men;
}

/**
 * The hands she has, as `handsAtHome` counts them, by the duty each is at or on
 * his way to ({ duty: [men] }), so the crew orders add up to her hands: the
 * captain's duties, and the grapples and parties going across, which stand
 * outside his order. A man with no task yet counts as an idler.
 */
export function crewByDuty(s) {
  const by = { grapple: [], transfer: [] };
  for (const d of DUTIES) by[d] = [];
  for (const c of homeHands(s)) (by[c.task?.duty] ?? by.idlers).push(c);
  return by;
}

/**
 * The fewest hands a ship can be left with, or must have aboard to be taken
 * possession of: `TRANSFER.minCrew`, or one more than she'd strike at, if that's more; but one will do for a rowing boat, and
 * a battery needs nobody: left empty it's his side's still, and does nothing.
 */
export function minCrewOf(ship) {
  if (ship.fort) return 0;
  if (ship.dogged) return 1;
  return Math.max(TRANSFER.minCrew, ship.board.strikeAt + 1);
}

/**
 * Can hands of `team` be sent to her? Any ship afloat: one of their own side
 * to join her, an enemy's that has struck to take possession of her, one held
 * by the enemy to board her (or win her back). Never one going down, and never
 * one of their own side that has struck to nobody: a ship that has hauled down
 * her colours has given her word, and her friends may not man her again until
 * the enemy has taken possession of her (then they may try to retake her).
 */
export function canReceive(to, team) {
  return !!to && !to.sinking && !to.escaped && !(to.surrendered && to.team === team);
}

/** Are her people leaving her for good: she's to be burnt by her captain's order, or has struck? */
const leaving = (s) => s.board.condemned || s.surrendered;

/**
 * May hands leave `from` for `to`? A ship still fighting may send them to any that `canReceive` them; one that has struck
 * only to a friend still fighting: her people have given their word, and are out of it till they're off her. Those in a
 * battery may go to another they can walk to (`walk`, afoot.js), or to any friendly ship still fighting, whose boats come for them.
 */
export function maySendTo(from, to) {
  if (to === from || !canReceive(to, from.team)) return false;
  if (!from.alive && !(from.surrendered && to.alive && to.side === from.team)) return false;
  if (!from.fort) return true;
  return to.fort ? !!walk(from, to) : to.alive && to.side === from.team;
}

/** Has `boat` a party in her still to be landed, whose captain may yet change his mind? Not one with only her rowers in her, one sent for a battery's people, nor one whose people are going up a ship's side already. */
const laden = (boat) => !boat.op.fetch && (boat.state === 'load' || boat.state === 'row') && boat.party.length > (boat.op.stay ? 0 : BOATS.rowers);

/**
 * May `boat` be sent on to `to`, with the party in her? To any ship that `canReceive` her people, her own included; but those off a ship that has struck (`op.parole`)
 * only to a friend still fighting: they may board nobody till they've signed on with another ship. Only one still `laden`.
 */
export function mayPullTo(boat, to) {
  return laden(boat) && !(boat.returning && to === boat.mother) && canReceive(to, boat.team) && (!boat.op.parole || (to.alive && to.side === boat.team));
}

/** Is she held by the enemy of `team` (fighting, or a prize of theirs), so that hands sent to her must board her? */
export function heldAgainst(to, team) {
  return !!to.side && to.side !== team;
}

/** The ship afloat nearest to `s`, if there is one. */
function nearestTo(s, ships) {
  let o = null;
  for (const x of ships) {
    if (x === s || x.sinking) continue;
    if (!o || Math.hypot(x.x - s.x, x.y - s.y) < Math.hypot(o.x - s.x, o.y - s.y)) o = x;
  }
  return o;
}

let raftId = 1;
let opId = 1;

/** The point `back` units short of the end of a run of points `by`, and `off` to one side of it. */
function alongBack(by, back, off) {
  for (let k = by.length - 1; k > 0; k--) {
    const a = by[k - 1], b = by[k], l = Math.hypot(b.x - a.x, b.y - a.y), f = (l - back) / l;
    if (back <= l || k === 1) return { x: a.x + (b.x - a.x) * Math.max(0, f) - ((b.y - a.y) / l) * off, y: a.y + (b.y - a.y) * Math.max(0, f) + ((b.x - a.x) / l) * off };
    back -= l;
  }
  return by.at(-1);
}

/** The way by the points `by` to a place `back` units short of the end of it, and `off` to one side, for one of a file of men. */
function fileUp(by, back, off) {
  let k = by.length - 1, left = back;
  for (let l; k > 1 && left > (l = Math.hypot(by[k].x - by[k - 1].x, by[k].y - by[k - 1].y)); k--) left -= l;
  return [...by.slice(0, k), alongBack(by, back, off)];
}

export class Boarding {
  #ships = null;
  #told = []; // the ships whose decks know each other (`board.others`)
  #step = 0; // seconds this step takes
  constructor() {
    // Ships grappled together, or locked by a ram (`ram`, for `tangled` seconds more):
    // { a, b, la, lb, rope, speed, grip, crossable, joined, boarded, by, ram, tangled, gap (seen from a) }
    this.links = [];
    this.fights = [];     // men fighting hand to hand, one against one: { sides: [[a], [b]], deck, t }
    this.rafts = [];      // { id, x, y, vx, vy, men, age, from }
    this.land = null;     // the island lying off the battle (`Island`, chart.js), if any: boats pull round it, rafts fetch up on it
    this.throwing = new Map(); // ship and target -> seconds her grapplers have stood ready at the rail
    this.meets = new Map(); // each pair's meeting place, as last judged (#meeting)
    // Parties of hands crossing between ships: { id, team, from, to, men, mode ('over', leaping or by lines, or 'boat'),
    // t (seconds mustering), spot (where they gather, in her frame), boat, held (who held her when sent) }.
    this.ops = [];
    this.slain = []; // men shot down on foot ashore, `{ c, x, y }`: where they lie
    this.boats = [];      // the boats carrying them
  }

  reset() {
    this.links.length = 0;
    this.fights.length = 0;
    this.rafts.length = 0;
    this.ops.length = 0;
    this.slain.length = 0;
    this.boats.length = 0;
    this.throwing.clear();
    this.meets.clear();
  }

  /** The lashing between two ships, if they're grappled. */
  linkOf(a, b) {
    return this.links.find((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a)) ?? null;
  }

  /** Can men cross between these two ships now: lashed, with the gap narrow enough to jump? */
  crossable(a, b) {
    return !!this.linkOf(a, b)?.crossable;
  }

  /** Every lashing that holds `ship`. */
  linksOf(ship) {
    return this.links.filter((l) => l.a === ship || l.b === ship);
  }

  /** The ship whose deck plan this is. */
  shipOf(board) {
    return this.#ships?.find((s) => s.board === board) ?? null;
  }

  /** Men of her side from other ships standing on her deck (a consort's boarders): they help hold her. */
  friendsAboard(s) {
    let n = 0;
    for (const c of s.board.onDeck()) if (standing(c) && c.home !== s && c.team === s.team) n++;
    return n;
  }

  /**
   * The ropes between two lashed ships, one for each hand holding an iron's
   * line: from where he stands (`x`, `y`, on `ship`) to where the irons bit
   * on the `other` (`ox`, `oy`), each in its own ship's frame. `key` tells
   * one from another. Locked by a ram with nobody at the lines, there's the
   * tangle of her head gear to climb by, where the hulls are fouled; the lines
   * to a ship burning by order (`link.fast`), or made fast to a consort, are there with nobody at them,
   * as is a rowing boat's one.
   */
  ropes(link) {
    const list = [];
    const consorts = !hostile(link.a, link.b);
    if (!consorts) for (const [ship, other, bit] of [[link.a, link.b, link.lb], [link.b, link.a, link.la]]) {
      if (link.by !== ship && this.links.some((l) => l !== link && l.by === ship)) continue; // her irons are in another ship
      let i = 0;
      for (const c of ship.board.crew) {
        if (!c.alive || c.aboard || c.prisoner || c.raft || c.job !== 'grapple' || c.task?.key === TOW_HAND) continue;
        list.push({ key: `${ship.id}:${c.id}`, ship, other, x: c.x, y: c.y, ox: bit.x + (i - 1.5) * 0.9, oy: bit.y });
        i++;
      }
    }
    if (!list.length && link.by && madeFast(link.by, link)) {
      const own = link.by === link.a;
      const [here, there] = own ? [link.la, link.lb] : [link.lb, link.la];
      list.push({ key: 'thwart', ship: link.by, other: own ? link.b : link.a, x: here.x, y: here.y, ox: there.x, oy: there.y });
    }
    if (!list.length && (link.fast || (consorts && !link.ram))) {
      for (let i = -1; i <= 1; i++) list.push({ key: `fast${i}`, ship: link.a, other: link.b, x: link.la.x + i * 1.6, y: link.la.y, ox: link.lb.x + i * 0.9, oy: link.lb.y });
    }
    if (!list.length) list.push({ key: 'foul', ship: link.a, other: link.b, x: link.la.x, y: link.la.y, ox: link.lb.x, oy: link.lb.y, foul: true });
    return list;
  }

  update(dt, ships, events) {
    // Each deck plan knows the others, so boarders show on, and can be hit on, the deck they stand on.
    // (Told them afresh only as a ship joins or leaves the fight.)
    const same = this.#told.length === ships.length && this.#told.every((s, i) => s === ships[i]);
    this.#ships = ships;
    this.#step = dt;
    if (!same) {
      this.#told = [...ships];
      for (const s of ships) s.board.others = ships.filter((o) => o !== s).map((o) => o.board);
    }
    for (const s of ships) s.melee = {};
    this.#abandonShips(ships, events);
    this.#crossings(dt, events);
    for (const s of ships) {
      for (const t of s.activeOrders.transfers ?? []) this.send(s, t.to, t.n, events);
      if (s.activeOrders.transfers?.length) s.activeOrders.transfers = [];
    }
    this.#transfers(dt, ships, events);
    this.#winOver(ships, events);
    for (let i = 0; i < ships.length; i++) {
      for (let j = i + 1; j < ships.length; j++) {
        const a = ships[i];
        const b = ships[j];
        // Consorts grapple each other only by order; but hulls fouled in a collision are worked free all the same.
        if (!this.linkOf(a, b) && !a.sinking && !b.sinking && !hostile(a, b) && !this.#wants(a, b) && !this.#wants(b, a)) continue;
        this.#pair(dt, a, b, events);
      }
    }
    this.#gather(ships, events);
    this.#countBoats(ships);
    this.#standTo();
    this.#boarders(ships);
    this.#fight(dt, events);
    for (const s of ships) if (s.shown) this.unmask(s, events);
    this.#surrender(ships, events);
    this.#runClear(dt, ships);
    this.#drift(dt, ships, events);
  }

  // ------------------------------------------------------------- neutrals

  /**
   * The first man to stand on a neutral's deck has her: her crew, however many, don't lift a hand, but throw in their
   * lot with his side and stay at their work, her own captain at the wheel. His ship's boarders then go home, or, if
   * there's no way back, sign on with her (`#boarders`).
   */
  #winOver(ships, events) {
    for (const s of ships) {
      if (!s.neutral || !s.alive || s.sinking) continue;
      const first = s.board.onDeck().find((c) => standing(c) && !c.crossing && c.team !== s.team);
      if (!first) continue;
      const count = s.board.crewAlive;
      s.comeOver(first.team);
      const at = toWorld(s, first.x, first.y);
      events.push({ type: 'wonOver', ship: s, by: first.home, count, x: at.x, y: at.y });
    }
  }

  /** She has shown whose side she's on (`ship.guise`): from now on the enemy knows her for what she is. */
  unmask(ship, events) {
    if (this.watch?.heard(ship)) events.push({ type: 'sighted', by: null, x: ship.x, y: ship.y });
    if (!ship.guise) return;
    ship.guise = false;
    events.push({ type: 'unmasked', ship, x: ship.x, y: ship.y });
  }

  // ----------------------------------------------------------- grappling

  /** Her hands on the grapple job (holding on even while fighting for their lives). */
  #grapplers(ship) {
    return ship.board.crew.filter((c) => standing(c) && !c.aboard && c.job === 'grapple' && c.task?.key !== TOW_HAND);
  }

  /**
   * Are `s`'s irons ordered thrown at `o`, and held on her: the ship her captain has picked for them, friend or enemy
   * (`orders.grappleTo`), or, none picked, any who comes in reach and isn't of her side, enemy or neutral (a computer's
   * captain is `sparing`: never one who passes for a neutral)?
   */
  #wants(s, o) {
    if (steepTo(s, o)) return false; // nobody throws irons up a cliff, or down one
    const { grapple, grappleTo, sparing } = s.activeOrders;
    if (!grapple || !s.alive || s.sinking || o.sinking) return false;
    return grappleTo ? o === grappleTo && (hostile(s, o) || o.side === s.side) : hostile(s, o) && !(sparing && o.seemsNeutral);
  }

  /**
   * Which ships are grappled together now, near enough for men to cross, straight over or by way of the others
   * (`ship.group`, null for one alone). Once joined they're one group till the line between them is gone, however the
   * hulls swing; and friends who part share out their hands as they do (`#share`).
   */
  #gather(ships, events) {
    const before = new Set(ships.filter((s) => s.group && s.alive).map(matesOf).filter((m) => m.length > 1 && m[0]));
    for (const s of ships) s.group = null;
    for (const l of this.links) {
      if (!l.joined) continue;
      const g = l.a.group ?? [l.a];
      const h = l.b.group ?? [l.b];
      if (g === h) continue;
      const all = [...g, ...h];
      for (const s of all) s.group = all;
    }
    const done = new Set();
    for (const mates of before) {
      if (done.has(mates[0])) continue;
      for (const s of mates) done.add(s);
      this.#share(mates.filter((s) => s.alive && !s.sinking), events);
    }
  }

  /**
   * Friends grappled together (`mates`) have parted. Any left with too few hands to fight on is sent some, there and then,
   * by the ones with most to spare: enough to keep her colours flying and up to `TRANSFER.spare` more, but never so
   * many that the ship they leave is worse off than the one they join. All of them had hands enough together
   * (`muster`), so each has enough apart. If there truly aren't enough for her, nobody goes: they'd only be lost with her.
   */
  #share(mates, events) {
    const parts = [];
    for (const s of mates) if (!parts.some((p) => p.mates.includes(s))) {
      const m = muster(s);
      parts.push({ mates: m.mates, over: m.hands - m.least - 1 });
    }
    if (parts.length < 2) return;
    for (const to of parts.filter((p) => p.over < 0)) {
      const givers = parts.filter((p) => p.over > 0).sort((a, b) => b.over - a.over);
      if (givers.reduce((n, p) => n + p.over, 0) < -to.over) continue;
      for (const from of givers) {
        if (to.over >= 0) break;
        const spare = Math.min(TRANSFER.spare, Math.floor((from.over + to.over) / 2));
        const n = this.#handOver(from.mates, to.mates, Math.min(from.over, Math.max(0, spare) - to.over), events);
        from.over -= n;
        to.over += n;
      }
    }
  }

  /** Send `n` hands at once from ships of one group to the nearest of another, whatever they're about; returns how many went. */
  #handOver(givers, takers, n, events) {
    let best = null;
    for (const from of givers) for (const to of takers) {
      const gap = hullGap(from, to);
      if (!best || gap.dist < best.gap.dist) best = { from, to, gap };
    }
    const { from, to, gap } = best;
    const rail = from.plan.spot(gap.la.x, gap.la.y, 0.6);
    // Her own people first, then the idle; of those, the nearest to the rail. Men fighting for their lives last, and never the captain in command of another ship; but a captain to spare first, if she has none living.
    const off = (c) => (c.home === to ? -1e6 : 0) + (c.captain && !to.fort && !led(to) ? -1e5 : 0) + (c.fight ? 1e6 : 0) + (dutyWorth(c, from.board.duties) < 0 ? 0 : 100) + Math.hypot(c.x - rail.x, c.y - rail.y);
    const men = from.board.onDeck()
      .filter((c) => standing(c) && c.team === from.side && !c.crossing && (maySend(c) || c.home === to))
      .sort((a, b) => off(a) - off(b))
      .slice(0, n);
    for (const c of men) {
      c.transfer = null; // whatever party he was told off for goes without him
      c.fight = null;
      this.#goOver(c, to, { run: true, t: 0, from, to, x0: c.x, y0: c.y, x1: rail.x, y1: rail.y, joins: true });
    }
    for (const s of [from, to]) s.board.assignTimer = 0;
    if (men.length) events.push({ type: 'shared', ship: to, from, count: men.length, x: to.x, y: to.y });
    return men.length;
  }

  /**
   * A ram that bites deep locks the hulls together: her bow fast in the
   * other's side, timbers and rigging fouled. They drift as one, and men can
   * cross, for the rest of this turn and the whole of the next; then they
   * work free, unless one of them has made fast with the irons meanwhile.
   */
  tangle(striker, struck, point, events) {
    if (striker.sinking || struck.sinking) return;
    const time = Math.max(0, TURN_TIME - striker.turnTime) + TURN_TIME * RAM.tangleTurns;
    let link = this.linkOf(striker, struck);
    if (link) {
      // Grappled already, and now rammed hard: the hulls are locked as well as lashed.
      link.tangled = Math.max(link.tangled ?? 0, time);
      link.ram = true;
      link.alongside = true;
    } else {
      link = {
        a: striker, b: struck,
        la: { x: point.lx, y: point.ly },
        lb: toLocal(struck, point.x, point.y),
        rope: GRAPPLE.rest,
        vel: { x: 0, y: 0 },
        grip: 0,
        crossable: false,
        joined: false,
        boarded: false,
        last: new Map(),
        by: striker,
        ram: true,
        alongside: true,
        tangled: time,
      };
      this.links.push(link);
      for (const o of [striker, struck]) this.throwing.delete(o);
    }
    events.push({ type: 'tangle', ship: struck, by: striker, x: point.x, y: point.y });
  }

  /**
   * Where, if anywhere, the ships will first come within reach of the irons in
   * the next few seconds, each holding her present speed and rate of turn: the
   * place on each hull (in her own frame) where they'll meet. Judged afresh
   * every tenth of a second.
   */
  #meeting(dt, a, b) {
    const key = `${a.id}|${b.id}`;
    const m = this.meets.get(key);
    if (m && (m.age += dt) < 0.1) return m.at;
    const at = predictMeeting(a, b);
    this.meets.set(key, { age: 0, at });
    return at;
  }

  /** Throwing, holding and casting off the irons; the pull of the lines; who goes where. */
  #pair(dt, a, b, events) {
    let link = this.linkOf(a, b);
    if (a.sinking || b.sinking) {
      // Cut away from a ship going down; her boarders left aboard the other fight on, and are repelled.
      if (link) this.#castOff(link, events);
      for (const [s, o] of [[a, b], [b, a]]) {
        if (!s.alive) continue;
        const invaders = invadersFrom(o, s);
        if (invaders.length) s.melee.repel ??= centroid(invaders);
      }
      return;
    }
    // A ship throws her irons at one enemy at a time; another may still grapple her.
    const free = (s) => !this.links.some((l) => l !== link && l.by === s);
    // Ships neither lashed nor ordered to grapple each other need no measuring, near or far:
    // nothing below asks how far apart they are but the grapplers.
    const [wa, wb] = [this.#wants(a, b), this.#wants(b, a)];
    const wants = (s) => (s === a ? wa : wb);
    const consorts = a.alive && b.alive && a.side === b.side;
    const gap = !link && !wa && !wb ? FAR : hullGap(a, b);
    const va = a.velocity;
    const vb = b.velocity;
    const rel = Math.hypot(va.x - vb.x, va.y - vb.y);

    // The lines hold while one grappler of either ship, still ordered to, holds on.
    // Hulls locked by a ram hold whatever anyone does until they work free; then
    // they part, unless someone has made fast with the irons meanwhile.
    if (link) {
      // A captain holds on to an enemy, or to his own prize, while he keeps the order to grapple. Between
      // consorts the lines are made fast at both ends, and want nobody at them.
      const holding = [a, b].filter((s) => {
        const o = s === a ? b : a;
        const his = !s.activeOrders.grappleTo && s.activeOrders.grapple && o.capturedBy?.side === s.side;
        return s.alive && (wants(s) || his) && (consorts || madeFast(s, link) || this.#grapplers(s).length);
      });
      if (consorts && holding.length && !holding.includes(link.by)) link.by = holding[0]; // the other may throw hers at someone else
      // Grappled to a ship her own captain is burning, there's no casting off: his irons are chained, and hold with
      // nobody at them, whoever threw them and whoever leaves her.
      const burning = !(link.tangled > 0) && a.team !== b.team && (a.board.condemned || b.board.condemned);
      link.fast = burning ? GRAPPLE.fast : Math.max(0, (link.fast ?? 0) - dt);
      if (link.tangled > 0) {
        link.tangled -= dt;
        if (link.tangled <= 0) {
          link.tangled = 0;
          if (holding.length) {
            link.ram = false;
            link.by = holding[0];
            const at = toWorld(link.a, link.la.x, link.la.y);
            events.push({ type: 'grapple', ship: link.by, foe: link.by === a ? b : a, x: at.x, y: at.y, fast: true });
          } else {
            this.#castOff(link, events, true);
            link = null;
          }
        }
      } else if (!holding.length && !link.fast) {
        this.#castOff(link, events);
        link = null;
      }
    }

    // Throwing: a grappler who has stood ready at the rail a moment, near where
    // the ships are closest, with them within reach and not passing too fast.
    if (!link) {
      const slow = rel <= GRAPPLE.maxRelSpeed;
      for (const s of [a, b]) {
        const o = s === a ? b : a;
        const key = `${s.id}>${o.id}`;
        if (!wants(s) || !free(s)) {
          this.throwing.delete(key);
          continue;
        }
        const here = s === a ? gap.la : gap.lb;
        const men = this.#grapplers(s).filter((c) => !c.fight);
        const near = men.some((c) => Math.hypot(c.x - here.x, c.y - here.y) <= GRAPPLE.toss);
        const t = near || men.some((c) => c.atPost) ? (this.throwing.get(key) ?? 0) + dt : 0;
        this.throwing.set(key, t);
        if (!slow || gap.dist > throwOf(s) || !near || t < GRAPPLE.throwTime) continue;
        link = {
          a, b, la: gap.la, lb: gap.lb,
          rope: Math.max(gap.dist, GRAPPLE.rest),
          vel: { x: 0, y: 0 },
          grip: 0,
          crossable: false,
          joined: false, // near enough to cross since they were made fast: one group from then on, till the line's gone
          boarded: false,
          last: new Map(), // the last man to take to each rope (`ropes`), by its key: the next leaves him room
          by: s,
          ram: false,
          alongside: false, // the hulls have yet to meet: until they do, the line only pulls when taut
          tangled: 0,
        };
        this.links.push(link);
        this.throwing.delete(key);
        const at = toWorld(s, here.x, here.y);
        events.push({ type: 'grapple', ship: s, foe: s === a ? b : a, x: at.x, y: at.y });
        o.alarm(s);
        if (hostile(s, o) && !o.seemsNeutral) this.unmask(s, events);
        break;
      }
    }

    if (link) {
      // The lines are hauled in, drawing the ships together where the irons bit.
      // A line holds only in tension: as the ships close it goes slack, and the
      // slack is taken in at once, so the line never pushes and her way is her
      // own until the hulls meet (a ram as hard as she was sailing). Once they
      // have met, the ships come to sail at one speed, between the two they would;
      // locked by a ram, they simply drag each other along by the hulls.
      const { a: la, b: lb } = link;
      // Hulls alongside each other but the line far longer than it's hauled to: it has come round
      // one of them as the ships swung, and the irons shift to where the hulls now meet.
      const seen = la === a ? gap : flip(gap);
      const pa = toWorld(la, link.la.x, link.la.y);
      const pb = toWorld(lb, link.lb.x, link.lb.y);
      const span = Math.hypot(pa.x - pb.x, pa.y - pb.y);
      if (gap.dist <= GRAPPLE.reach && span > link.rope + GRAPPLE.reseat) {
        link.la = seen.la;
        link.lb = seen.lb;
      }
      link.rope = Math.max(GRAPPLE.rest, Math.min(link.rope, span) - GRAPPLE.haul * dt);
      haul(la, link.la, lb, link.lb, link.rope, dt);
      // Hauled gently together, too slowly for a blow: alongside, as if they'd touched.
      if (!link.alongside && gap.dist <= GRAPPLE.rest + 0.5 && rel < RAM.minClosing) link.alongside = true;
      // The way the two ships make together, as one: each one's own way weighed by her mass
      // (half each between equals; a ship of the line carries a gunboat along at nearly her own; one
      // aground all but stops them both).
      const total = la.footing + lb.footing;
      const ka = la.footing / total;
      const kb = lb.footing / total;
      link.vel = {
        x: la.ownSpeed * Math.cos(la.heading) * ka + lb.ownSpeed * Math.cos(lb.heading) * kb,
        y: la.ownSpeed * Math.sin(la.heading) * ka + lb.ownSpeed * Math.sin(lb.heading) * kb,
      };
      // How fast that way carries each hull sideways through the water, weighed by her mass: what
      // drags locked ships to a stop (`RAM.sideDrag`). A gunboat on a ship of the line's bows,
      // shoved broadside, drags at her only a little; an equal hull hanging across her, hard.
      const across = (s) => Math.abs(-link.vel.x * Math.sin(s.heading) + link.vel.y * Math.cos(s.heading));
      link.across = across(la) * ka + across(lb) * kb;
      // Locked by a ram they're one at once; grappled, from when the hulls meet.
      link.grip = link.ram ? 1 : link.alongside ? Math.min(1, link.grip + GRAPPLE.match * dt) : 0;
      link.crossable = gap.dist <= GRAPPLE.cross;
      link.joined ||= link.crossable;
      link.gap = la === a ? gap : flip(gap);
      a.lash = link;
      b.lash = link;
    } else {
      // Not lashed to each other: forget any lashing between these two (each may still be lashed to another).
      for (const s of [a, b]) if (s.lash && (s.lash.a === a || s.lash.b === a) && (s.lash.a === b || s.lash.b === b)) s.lash = this.linksOf(s)[0] ?? null;
    }

    // Where the grapplers wait: where the irons bit; else where the ships are
    // nearest, if in reach now; else where they'll meet, if they will soon;
    // else at the nearest rail, if she's close; else, with her in sight,
    // standing by at the waist on the side toward her.
    const grappling = [a, b].some((s) => wants(s) && free(s));
    const meet = !grappling || link || gap.dist <= Math.max(throwOf(a), throwOf(b)) ? null : this.#meeting(dt, a, b);

    // What each ship's officers see: where to throw the irons, where the
    // boarding party musters, or where to stand to repel boarders.
    for (const [s, o, mine, ahead] of [[a, b, gap.la, meet?.la], [b, a, gap.lb, meet?.lb]]) {
      if (!s.alive || s.neutral) continue; // (neutrals neither throw irons nor stand to repel)
      const m = s.melee;
      const enemy = hostile(s, o);
      // Her grapplers go to the lashing she holds, else to meet the nearest enemy she may grapple.
      const held = link && link.by === s;
      // (One hand is enough to throw a consort a line: her own people catch it and make it fast.)
      if (s.activeOrders.grapple && !(link?.fast >= GRAPPLE.fast) && !(link && (consorts || madeFast(s, link)) && !link.ram)
        && (held || (wants(s) && free(s) && !(m.grappleGap < gap.dist)))) {
        let spot = null;
        if (link) spot = s === link.a ? link.la : link.lb;
        else if (gap.dist <= throwOf(s)) spot = mine;
        // (In a rowing boat he pulls his oar till she's near enough for the throw: with one man in her, there's nobody else to.)
        else if (s.dogged) spot = null;
        else if (ahead) spot = ahead;
        else if (gap.dist <= GRAPPLE.ready) spot = mine;
        else if (gap.dist <= GRAPPLE.standBy) spot = { x: 0, y: (toLocal(s, o.x, o.y).y >= 0 ? 1 : -1) * s.plan.beam / 2 };
        if (spot) {
          m.grapple = consorts ? { ...spot, crew: GRAPPLE.consort } : s.dogged ? { ...spot, crew: GRAPPLE.dogged } : spot;
          m.grappleGap = held ? -1 : gap.dist;
        }
      }
      const invaders = invadersFrom(o, s);
      // Anyone of the other side still standing on her deck to fight.
      // Or, lashed to a consort, on a deck beyond her that they can reach by way of hers.
      const fighting = (x) => x.board.onDeck().some((c) => standing(c) && c.team !== s.team);
      // (Asked only of a ship ordered to board: it's a look round every man on his deck, for each pair of ships, every step.)
      const theirs = () => (enemy ? fighting(o) && fairGame(s, o) : !!link && consorts && this.#next(s, (x) => (hostile(s, x) || x.alive) && fighting(x) && fairGame(s, x)) === o);
      // Where boarders come over the side: where the irons bit, while she's lashed (it
      // shifts only if the irons do, so her repellers keep their places as the hulls
      // grind and swing); else where the ships are nearest, or (if they're no longer
      // lashed) where the boarders already aboard her stand.
      const bit = link && (s === link.a ? link.la : link.lb);
      const spot = bit ? s.plan.spot(bit.x, bit.y, 0.6)
        : link?.crossable || !invaders.length ? s.plan.spot(mine.x, mine.y, 0.6) : centroid(invaders);
      if (s.activeOrders.board) {
        if ((link || invaders.length) && (invaders.length || theirs())) m.muster ??= spot;
      } else if ((link && hostile(o, s) && !o.seemsNeutral) || invaders.length) {
        m.repel ??= spot;
      }
    }
  }

  #castOff(link, events, untangled = false) {
    this.links.splice(this.links.indexOf(link), 1);
    for (const s of [link.a, link.b]) if (s.lash === link) s.lash = this.linksOf(s)[0] ?? null;
    const p = link.gap ? link.gap.pa : link.a;
    events.push({ type: 'castOff', ship: link.a, foe: link.b, x: p.x, y: p.y, untangled });
  }

  // ------------------------------------------------------------ boarding

  /**
   * The boarding party at work, and boarders on the enemy's deck: each makes
   * for the nearest enemy on the deck he's on who isn't already fighting (the
   * captain as much as any man, and no more), and takes him on when he reaches
   * him. Fights are man to man: if every enemy there is already engaged, he
   * stands by where he is until one is free. With none left there, he crosses to
   * the nearest deck in the group with enemies on it, by way of any ship lying between (`#next`), and so on till none
   * are left: leaping where the ships are nearest, if that's near enough, else along the grappling ropes. Boarders
   * recalled (their captain has turned Board off) make for their own ship the same way, cross
   * back and are given places repelling boarders; cut off from her, with the
   * ships apart, they have no choice but to fight on (or, on a consort's deck, to join her crew). One who has come to
   * command his ship while he was over there, her captain fallen, is wanted home whatever the orders.
   */
  #boarders(ships) {
    // The men still fighting on each deck.
    // (Not men leaping across or on the ropes: nobody can reach them till they're over.)
    // (Nor the people of a ship that has struck: they have given up the fight, and are only taken.)
    const decks = new Map(ships.map((s) => [s, s.board.onDeck().filter((c) => standing(c) && !c.crossing && !(s.surrendered && c.team === s.team))]));
    for (const home of ships) {
      for (const c of home.board.crew) {
        if (!standing(c) || c.fight || c.crossing) continue;
        if (c.job === 'repel' && !c.aboard) {
          this.#repel(c, home, decks.get(home));
          continue;
        }
        const master = c === home.board.captain && !home.board.captainGoes; // in command of her: he never goes, but he may have come to it over there
        if (c.job !== 'board' || (master && !c.aboard)) {
          if (!c.aboard) c.goal = null;
          continue;
        }
        const deck = c.aboard ? ships.find((s) => s.board === c.aboard) : home;
        if (!deck) continue;
        const back = c.aboard ? this.#next(deck, (o) => o === home) : null;
        // (One whose own ship went down while he was over there fights on, whatever the orders of the ship he's signed on
        // with, till there's nobody left to fight or her captain has ordered her own boarders over.)
        if (home.activeOrders.board) c.pressOn = false;
        const recalled = back && ((master && home.alive) || (!c.pressOn && (!home.alive || !home.activeOrders.board)));
        const foes = recalled ? [] : decks.get(deck).filter((e) => e.team !== c.team);
        if (!foes.length) c.pressOn = false;
        if (foes.length) {
          // Make for the nearest enemy not already locked in a fight. If they all are,
          // stand by: no man joins another's fight, so he waits for one to come free.
          let target = null;
          let best = Infinity;
          for (const e of foes) {
            if (e.fight) continue;
            const d = (e.x - c.x) ** 2 + (e.y - c.y) ** 2;
            if (d < best) { best = d; target = e; }
          }
          if (target) {
            c.goal = { x: target.x, y: target.y };
            if (Math.sqrt(best) <= MELEE.reach) this.#engage(c, target, deck);
          } else {
            this.#standBy(c);
          }
          continue;
        }
        // Home, if recalled; else on toward the nearest deck with men to fight.
        let across = recalled ? back : this.#next(deck, (o) => fairGame(home, o) && decks.get(o)?.some((e) => e.team !== c.team));
        // Nobody left to fight, on a consort's deck: home again, or if he can't get there, he's one of her hands from now on.
        if (!across && c.aboard && deck.alive && deck.side === c.team) {
          across = back;
          if (!across) {
            this.#enlist(c, deck);
            c.task = null;
            c.job = 'idle';
            continue;
          }
        }
        const link = across && this.linkOf(deck, across);
        if (link?.crossable) {
          const gap = link.gap;
          if (gap.dist <= GRAPPLE.jump) {
            // To the rail where the ships are nearest, and over it at a leap.
            const here = deck.plan.spot(...(deck === link.a ? [gap.la.x, gap.la.y] : [gap.lb.x, gap.lb.y]), 0.6);
            c.goal = here;
            if (Math.hypot(here.x - c.x, here.y - c.y) > GRAPPLE.rail) continue;
            this.#goOver(c, across, this.#leap(c, deck, across, across === link.a ? gap.la : gap.lb));
            continue;
          }
          // Too far to leap: to the end of one of the grappling ropes, and along it, once the man ahead is well out on it.
          const ropes = this.ropes(link);
          const r = ropes[c.id % ropes.length];
          const [near, far] = this.#endsOf(r, deck);
          const here = deck.plan.spot(near.x, near.y, 0.6);
          c.goal = here;
          if (Math.hypot(here.x - c.x, here.y - c.y) > GRAPPLE.rail) continue;
          const ahead = link.last.get(r.key)?.crossing;
          if (ahead?.rope && ahead.gone < GRAPPLE.space) continue;
          link.last.set(r.key, c);
          this.#goOver(c, across, Object.assign(this.#climb(deck, across, near, far), { link, key: r.key }));
          continue;
        }
        // Nobody to fight and nowhere to go: stand fast where he is.
        this.#standBy(c);
      }
    }
  }

  /** The ship to cross to first from `deck` on the shortest way, ship to ship, to one that `fits`, or null if there's none to be reached. */
  #next(deck, fits) {
    if (!deck.group) return null;
    const first = new Map([[deck, null]]);
    for (const s of first.keys()) {
      if (s !== deck && fits(s)) return first.get(s);
      for (const l of this.linksOf(s)) {
        const o = l.a === s ? l.b : l.a;
        if (l.crossable && !first.has(o)) first.set(o, first.get(s) ?? o);
      }
    }
    return null;
  }

  /** A boarder with nobody free to fight stands fast where he is. */
  #standBy(c) {
    c.goal = null;
    c.nudge = null; // where he stands now is his place: stepping aside from his mates has done its work
    if (c.aboard && c.task) {
      c.task.x = c.x;
      c.task.y = c.y;
    }
  }

  /** Where a man crossing to `to` makes for once he's over her rail at `at` (in her frame): inboard, toward her middle, and spread a little so they don't stand in a heap. */
  #inboard(to, at) {
    const len = Math.hypot(at.x, at.y) || 1;
    return to.plan.spot(at.x - (at.x / len) * GRAPPLE.landing + rand(-1, 1), at.y - (at.y / len) * GRAPPLE.landing + rand(-0.6, 0.6));
  }

  /** A leap from where he stands (`p0`, in `from`'s frame) to `to`'s deck, inboard of her rail at `at`: his start and landing both in her frame. */
  #leap(p0, from, to, at) {
    const w = toWorld(from, p0.x, p0.y);
    const p = toLocal(to, w.x, w.y);
    const land = this.#inboard(to, at);
    return { rope: false, t: 0, from, to, x0: p.x, y0: p.y, x1: land.x, y1: land.y, land };
  }

  /**
   * A crossing by a rope, hanging beneath it by hands and heels: from its end
   * `near` on `from` to `far` on `to`, each in its own ship's frame, so he's
   * carried along with it as the ships close or draw apart. `own`: a line
   * thrown over for him alone, not one of the grapplers'.
   */
  #climb(from, to, near, far, own = false) {
    return { rope: true, own, f: 0, gone: 0, from, to, x0: near.x, y0: near.y, x1: far.x, y1: far.y, length: 0, land: this.#inboard(to, far) };
  }

  /** The ends of a rope (`ropes`), the one on `deck` first, each in its own ship's frame. */
  #endsOf(r, deck) {
    const held = { x: r.x, y: r.y };
    const bit = { x: r.ox, y: r.oy };
    return r.ship === deck ? [held, bit] : [bit, held];
  }

  /**
   * Keep a man's rope where it is now: its holder shifts along the rail, and
   * the irons with the hulls. Let go or cast off, it stays fast where it was
   * (`own`) till he's over: his shipmates have a turn round a cleat.
   */
  #tend(w) {
    if (w.own) return;
    const r = this.links.includes(w.link) && this.ropes(w.link).find((q) => q.key === w.key);
    if (!r) {
      w.own = true;
      return;
    }
    const [near, far] = this.#endsOf(r, w.from);
    Object.assign(w, { x0: near.x, y0: near.y, x1: far.x, y1: far.y });
  }

  /** Where a man on a rope hangs, in the frame of the ship he's bound for, and how long the rope is. */
  #onRope(w) {
    const a = toWorld(w.from, w.x0, w.y0);
    const b = toWorld(w.to, w.x1, w.y1);
    const p = toLocal(w.to, lerp(a.x, b.x, w.f), lerp(a.y, b.y, w.f));
    return { x: p.x, y: p.y, length: Math.hypot(b.x - a.x, b.y - a.y) };
  }

  /**
   * Over he goes, by `crossing` (`#leap`, `#climb`, `run`: a dash to the rail first, as friends part, or `swim`). From the moment he lets
   * go of his own ship he's reckoned aboard the other, his place in her frame,
   * though nobody can reach him till he's over her rail.
   */
  #goOver(c, across, crossing) {
    if ((across.side ?? across.team) !== c.team && !across.neutral) c.home.shown = true; // boarding an enemy
    c.crossing = Object.assign(crossing, { home: across === c.home });
    const p = crossing.rope ? this.#onRope(crossing) : crossing.run ? this.#running(crossing) : { x: crossing.x0, y: crossing.y0 };
    c.x = p.x;
    c.y = p.y;
    if (crossing.rope) crossing.length = p.length;
    c.goal = null;
    c.nudge = null;
    c.aboard = across === c.home ? null : across.board;
    const land = crossing.land ?? p;
    c.task = c.aboard ? { key: 'aboard', job: 'board', x: land.x, y: land.y, target: null, duty: 'marines' } : null;
    if (!c.aboard) c.job = 'idle';
  }

  /** Where a man running for the rail has got to, in the frame of the ship he's bound for. */
  #running(w) {
    const u = clamp01((w.t * TRANSFER.dash) / Math.max(0.1, Math.hypot(w.x1 - w.x0, w.y1 - w.y0)));
    const p = toWorld(w.from, lerp(w.x0, w.x1, u), lerp(w.y0, w.y1, u));
    return { ...toLocal(w.to, p.x, p.y), there: u >= 1 };
  }

  /** Men crossing leap on, or work along their ropes, and land; the first of a boarding party to land is the news. */
  #crossings(dt, events) {
    for (const s of this.#ships ?? []) {
      for (const c of s.board.crew) {
        let w = c.crossing;
        if (!w) continue;
        if (w.embark) {
          // Into a boat, where he's one of her people already.
          w.t += dt;
          const u = clamp01(w.t / GRAPPLE.jumpTime);
          if (!c.alive || u >= 1) c.crossing = null;
          c.x = lerp(w.x0, w.x1, u);
          c.y = lerp(w.y0, w.y1, u);
          continue;
        }
        if (!standing(c)) {
          c.crossing = null;
          continue;
        }
        let over;
        if (w.beach) {
          w.t += dt;
          const u = clamp01((w.t * TRANSFER.dash) / Math.max(0.1, Math.hypot(w.x1 - w.x0, w.y1 - w.y0)));
          c.x = lerp(w.x0, w.x1, u);
          c.y = lerp(w.y0, w.y1, u);
          if (u >= 1) c.crossing = null;
          continue;
        }
        if (w.run) {
          w.t += dt;
          const p = this.#running(w);
          const ahead = toWorld(w.from, w.x1, w.y1);
          w.look = toLocal(w.to, ahead.x, ahead.y); // where he's running to, for the drawing
          c.x = p.x;
          c.y = p.y;
          if (!p.there) continue;
          // At the rail: over at a leap, or if she's drawn too far off, hauled across on a line.
          const { from, to } = w;
          const near = nearestOnHull(to, ahead.x, ahead.y);
          const lb = toLocal(to, near.x, near.y);
          const rail = { x: w.x1, y: w.y1 };
          c.crossing = Object.assign(near.d <= GRAPPLE.jump ? this.#leap(rail, from, to, lb) : this.#climb(from, to, rail, to.plan.spot(lb.x, lb.y, 0.1), true), { home: w.home, joins: true });
          continue;
        }
        if (w.swim) {
          over = this.#swim(c, w, dt, true);
        } else if (w.rope) {
          this.#tend(w);
          // (Hauled in by his friends as their ships draw apart, he's soon over, however long the line.)
          const step = Math.max(GRAPPLE.climb * fitness(c), w.joins ? this.#onRope(w).length / TRANSFER.hauled : 0) * dt;
          w.gone += step;
          w.f = Math.min(1, w.f + step / Math.max(0.5, this.#onRope(w).length));
          const p = this.#onRope(w);
          w.length = p.length;
          over = w.f >= 1;
          const at = over ? w.to.plan.spot(p.x, p.y, 0.6) : p; // hauled in over her rail
          c.x = at.x;
          c.y = at.y;
        } else {
          w.t += dt;
          const u = clamp01(w.t / GRAPPLE.jumpTime); // (out of a boat they wait their turn)
          c.x = lerp(w.x0, w.x1, u);
          c.y = lerp(w.y0, w.y1, u);
          over = u >= 1;
        }
        if (!over) continue;
        c.crossing = null;
        if (w.joins && w.to.alive && w.to.side === c.team) {
          this.#enlist(c, w.to);
          this.#standDown(c);
          continue;
        }
        if (w.transfer) {
          this.#landed(w.transfer, [c], events);
          continue;
        }
        if (w.home || !c.aboard) continue;
        const deck = this.#ships.find((o) => o.board === c.aboard);
        const link = deck && this.linkOf(deck, w.from);
        if (link && !link.boarded && hostile(deck, s)) {
          link.boarded = true;
          const p = toWorld(deck, c.x, c.y);
          events.push({ type: 'boarded', ship: deck, by: s, x: p.x, y: p.y });
        }
      }
    }
  }

  /**
   * A man making for a friend by water (overboard.js shows him), where nobody can reach him: off the deck of the ship going down, round
   * the hulls in his way, and up her side, however far off she is. If she's `sailing` away from him he goes so much the faster, and faster the further she's left him behind.
   * Returns whether he's aboard.
   */
  #swim(c, w, dt, sailing) {
    w.t += dt;
    if (w.t < 0) return false; // still on deck, or in the air
    const { to } = w;
    w.at ??= toWorld(w.from, w.lx, w.side * (w.from.plan.halfWidth(w.lx) + TRANSFER.leapOut));
    const goal = nearestOnHull(to, w.at.x, w.at.y);
    if (!w.hold && goal.d < 0.2) Object.assign(w, { hold: toLocal(to, goal.x, goal.y), up: 0 });
    if (w.hold) {
      // Hanging on to her side, to be hauled in over the rail there.
      w.at = toWorld(to, w.hold.x, w.hold.y);
      w.up += dt;
      const land = to.plan.spot(w.hold.x, w.hold.y, 0.6);
      c.x = land.x;
      c.y = land.y;
      return w.up >= TRANSFER.swimUp;
    }
    // (A way once chosen is swum to its end, or he'd dither between two.)
    const inWay = w.t > TRANSFER.swimSkirt ? [] : this.#ships.filter((s) => s !== to && !s.escaped && !s.exploded && s.sinkTime < TRANSFER.swimOver && lies(s, w.at, goal));
    if (!inWay.length) w.way = [];
    else if (!w.way?.length) w.way = wayRound(w.at, goal, inWay);
    const turn = w.way[0];
    const on = turn ? toWorld(turn.o, turn.lx, turn.ly) : goal;
    if (turn && Math.hypot(on.x - w.at.x, on.y - w.at.y) < 1) w.way.shift();
    const d = Math.hypot(on.x - w.at.x, on.y - w.at.y) || 1;
    const v = to.velocity;
    const away = sailing ? Math.max(0, (v.x * (on.x - w.at.x) + v.y * (on.y - w.at.y)) / d) : 0;
    const go = Math.min(1, ((Math.max(TRANSFER.swimSpeed, goal.d / TRANSFER.swimWithin) + away) * dt) / d);
    w.at = { x: lerp(w.at.x, on.x, go), y: lerp(w.at.y, on.y, go) };
    return false;
  }

  /** Between turns, while the ships lie still and the captains plan, the men in the water swim on, and get aboard. */
  swimOn(dt) {
    for (const s of this.#ships ?? []) {
      for (const c of [...s.board.crew]) {
        if (!c.crossing?.swim || !standing(c) || !this.#swim(c, c.crossing, dt, false)) continue;
        c.crossing = null;
        this.#standDown(c);
      }
    }
  }

  /**
   * A man standing to repel boarders holds his ground and plies his musket:
   * he never leaves his place to go at a boarder. Only one who comes right up
   * to him, and isn't already fighting one of his shipmates, does he meet
   * hand to hand: man to man, never two on one.
   */
  #repel(c, home, onDeck) {
    c.goal = null;
    let target = null;
    let best = MELEE.reach ** 2;
    for (const e of onDeck) {
      if (e.team === c.team || e.crossing || e.fight) continue;
      const d = (e.x - c.x) ** 2 + (e.y - c.y) ** 2;
      if (d <= best) { best = d; target = e; }
    }
    if (target) this.#engage(c, target, home);
  }

  /** How hard a man fights, on the deck of `deck`. */
  #strength(c, deck) {
    return fightStrength(c, deck);
  }

  /**
   * Man against man. A man already fighting is left to it: nobody joins a
   * fight, so numbers tell only in how many fights there are at once.
   * Fights last a turn or so, long enough to watch them and answer.
   */
  #engage(c, e, deck) {
    c.goal = null;
    if (e.fight) return;
    // Hand to hand with her people, there's no taking them for neutrals any longer.
    for (const m of [c, e]) if (m.home.guise) m.home.shown = true;
    const f = { sides: [[c], [e]], deck, t: MELEE.time * rand(0.8, 1.2) };
    c.fight = f;
    e.fight = f;
    this.fights.push(f);
  }

  /**
   * Fights hand to hand run their course: one man falls, the one who loses.
   * Each man's chance is his strength against the other's.
   */
  #fight(dt, events) {
    for (let i = this.fights.length - 1; i >= 0; i--) {
      const f = this.fights[i];
      // Men shot down, taken or swept away meanwhile drop out of it.
      for (const side of f.sides) {
        for (let k = side.length - 1; k >= 0; k--) {
          const c = side[k];
          if (standing(c) && c.fight === f) continue;
          if (c.fight === f) c.fight = null;
          side.splice(k, 1);
        }
      }
      const over = !f.sides[0].length || !f.sides[1].length || f.deck.sinking;
      if (!over) {
        f.t -= dt;
        if (f.t > 0) continue;
        const sum = (side) => side.reduce((n, c) => n + this.#strength(c, f.deck), 0);
        const s0 = sum(f.sides[0]);
        const s1 = sum(f.sides[1]);
        const won = Math.random() < s0 / (s0 + s1) ? 0 : 1;
        const losers = f.sides[1 - won];
        const loser = losers[Math.floor(Math.random() * losers.length)];
        const winner = f.sides[won][0];
        f.deck.board.kill(loser, [winner]);
        const w = toWorld(f.deck, loser.x, loser.y);
        events.push({ type: 'melee', ship: f.deck, winner, loser, lost: loser.home, x: w.x, y: w.y, captain: !!loser.captain });
      }
      for (const side of f.sides) for (const c of side) if (c.fight === f) c.fight = null;
      this.fights.splice(i, 1);
    }
  }

  // ----------------------------------------------------------- surrender

  /**
   * Ships grappled together yield, all of one side's at once, when that side's hands on all their decks are too few
   * against the enemy's (`outnumbered`) for `MELEE.waver` seconds together: long enough for both captains to see it
   * coming, and for hers to find more hands or get her clear. Nobody need have set foot on her deck. A ship alone with
   * boarders on her from a boat is judged the same way, by the men on her own deck. A captain may also strike to the
   * enemy alongside (the order to surrender). A prize whose prize crew are too few
   * against her own side's boarders is taken back; one struck to nobody is
   * carried by the first enemy to board her. Boarders cut off on an enemy's
   * deck (no ship of their side grappled with her) yield when they're
   * too few against her side's men in her and the ships grappled with her; but a rowing boat's people never yield, on her or on any other deck.
   */
  #surrender(ships, events) {
    for (const s of ships) {
      if (s.sinking) continue;
      if (s.alive && (s.activeOrders.burn || s.activeOrders.scuttle)) this.#destroy(s, events);
      if (s.alive) {
        // Ordered to strike: to the enemy whose men are on her deck, or who is lashed to her.
        if (s.activeOrders.surrender && !s.dogged) {
          const by = this.captorOf(s) ?? this.linksOf(s).map((l) => (l.a === s ? l.b : l.a)).find((o) => hostile(s, o) && !o.neutral && (o.alive || o.sinking));
          if (by) {
            this.#capture(s, by, events);
            continue;
          }
          // Nobody alongside or aboard: she hauls down her flag, and waits to be taken.
          s.strike();
          events.push({ type: 'struck', ship: s, ordered: true });
        }
        continue;
      }
      const deck = s.board.onDeck().filter(standing);
      if (s.captured) {
        // A prize: her prize crew against her own side come to win her back.
        const holders = deck.filter((c) => c.team === s.side);
        const invaders = deck.filter((c) => c.team !== s.side);
        // (Judged as any ship is, by all the men on the ships grappled with her, not the few on her own deck; but left with nobody aboard, she's theirs who come.)
        if (invaders.length && (!holders.length || outnumbered(muster(s)))) this.#retake(s, mostOf(invaders), events);
      } else {
        // Struck to nobody: the first enemy to set foot on her deck takes her. Her people,
        // having struck, don't lift a hand: they're made prisoner however many they are.
        const invaders = deck.filter((c) => c.team !== s.team && !c.crossing);
        if (invaders.length) this.#capture(s, mostOf(invaders), events);
      }
    }
    // Outnumbered: every ship of the side in the group yields together. One lately come to help buys the others time.
    for (const s of ships) {
      if (!s.alive || s.sinking) continue;
      const m = muster(s);
      s.pressed = outnumbered(m) && (m.hands || !s.fort || entered(s)) ? s.pressed + this.#step : 0; // (an empty battery is nobody's prize till somebody's in it)
    }
    for (const s of ships) {
      if (!s.alive || s.pressed < MELEE.waver) continue;
      const mates = matesOf(s);
      if (mates.some((o) => o.pressed < MELEE.waver)) continue;
      const taken = mates.filter((o) => !o.unyielding).map((o) => [o, this.captorOf(o)]);
      for (const [o, by] of taken) if (by) this.#capture(o, by, events);
    }
    // Boarders cut off: on an enemy's deck with no ship of their side to go back to.
    for (const o of ships) {
      if (!o.alive || o.neutral) continue; // (nobody has to fight for his life on a neutral's)
      const facing = muster(o).hands; // (her friends grappled with her count, as they would for her)
      const away = new Map();
      const coming = (team) => this.ops.some((op) => op.to === o && op.team === team && op.march?.march === 'storm');
      for (const c of o.board.onDeck()) {
        if (!standing(c) || c.team === o.team || c.home.dogged) continue;
        if (groupOf(o).some((x) => x.alive && x.side === c.team)) continue;
        if (coming(c.team)) continue; // (the rest of his party are at his heels)
        if (!away.has(c.home)) away.set(c.home, []);
        away.get(c.home).push(c);
      }
      const beaten = [];
      for (const [home, men] of away) {
        // (All her side's boarders together, and those waiting in their boats to follow them.)
        const all = [...away.values()].reduce((n, m) => n + (m[0].team === men[0].team ? m.length : 0), o.boarders?.get(men[0].team) ?? 0);
        if (all >= (home.inspired ? TOUCH.yields : MELEE.isolated) * facing) continue;
        beaten.push([home, men]);
      }
      for (const [home, men] of beaten) {
        for (const c of men) this.#takePrisoner(c);
        const w = centroid(men);
        const p = toWorld(o, w.x, w.y);
        events.push({ type: 'yield', ship: o, by: home, count: men.length, x: p.x, y: p.y });
      }
    }
  }

  /**
   * The enemy she'd be taken by if she struck now: the ship with most men on her deck, else one lashed close
   * alongside her, else the nearest grappled with her; null if there's none.
   */
  captorOf(s) {
    const invaders = s.board.onDeck().filter((c) => standing(c) && c.team !== s.team);
    if (invaders.length) return mostOf(invaders);
    const foes = groupOf(s).filter((o) => o !== s && hostile(s, o) && o.alive && !o.neutral);
    const off = (o) => (this.crossable(s, o) ? 0 : 1e6) + Math.hypot(o.x - s.x, o.y - s.y);
    return foes.sort((p, q) => off(p) - off(q))[0] ?? null;
  }

  /** She strikes with the enemy alongside or aboard: she is carried, as if by boarding. */
  carry(s, by, events) {
    this.#capture(s, by, events);
  }

  #takePrisoner(c) {
    c.prisoner = true;
    c.transfer = null;
    c.crossing = null;
    c.fight = null;
    c.goal = null;
    c.task = null;
    c.job = 'idle';
  }

  /**
   * Men of the side that has just won a ship, held in her hold, are let out:
   * they join the prize crew, or (if she's their own ship) go back to work.
   * Returns how many.
   */
  #free(s, team) {
    let n = 0;
    for (const c of s.board.prisoners) {
      if (c.team !== team) continue;
      c.prisoner = false;
      c.fight = null;
      c.goal = null;
      c.nudge = null;
      if (c.home === s) {
        c.task = null;
        c.job = 'idle';
      } else {
        c.job = 'prize';
        c.task = { key: 'aboard', job: 'prize', x: c.x, y: c.y, target: null, duty: 'marines' };
      }
      n++;
    }
    return n;
  }

  /**
   * Carried by boarders (or struck to the enemy alongside): she strikes, and
   * everyone of her side is made prisoner where he stands; her captor's men
   * held in her hold are let out.
   */
  #capture(s, by, events) {
    const side = s.side ?? s.team;
    const possession = s.surrendered; // she had struck already: simply taken possession of
    s.capture(by);
    let n = 0;
    for (const c of s.board.crew) {
      if (!standing(c)) continue;
      this.#takePrisoner(c);
      n++;
    }
    // Consorts' men of her side on her deck yield with her.
    for (const c of s.board.onDeck()) {
      if (!standing(c) || c.team !== side) continue;
      this.#takePrisoner(c);
      n++;
    }
    // The boarders aboard her are her prize crew now.
    for (const c of s.board.onDeck()) {
      if (standing(c) && c.team === by.team) {
        c.job = 'prize';
        c.goal = null;
        c.nudge = null;
        if (c.task) c.task = { ...c.task, job: 'prize', x: c.x, y: c.y };
      }
    }
    const freed = this.#free(s, by.team);
    events.push({ type: 'captured', ship: s, by, prisoners: n, freed, possession });
  }

  /**
   * A prize won back by her own side: her prize crew yield, her people are let
   * out of the hold, and she hoists her colours and fights on, if she has the
   * hands left to (otherwise she lies struck, nobody's prize).
   */
  #retake(s, by, events) {
    const holder = s.side;
    for (const c of s.board.onDeck()) if (standing(c) && c.team === holder) this.#takePrisoner(c);
    const freed = this.#free(s, by.team);
    let fights = false;
    if (by.team === s.team) {
      s.retake();
      fights = handsAtHome(s) > s.board.strikeAt;
      if (!fights) {
        s.strike();
        s.release();
      }
    } else {
      s.capture(by);
    }
    const w = toWorld(s, 0, 0);
    events.push({ type: 'retaken', ship: s, by, freed, fights, x: w.x, y: w.y });
  }

  // --------------------------------------------------------------- prizes

  /** How many of `captor`'s men are aboard her prize. */
  prizeCrew(prize, captor) {
    return captor.board.crew.filter((c) => standing(c) && c.aboard === prize.board).length;
  }

  /**
   * Put `n` of the captor's men aboard her prize, sending the rest back
   * across (only while the ships are lashed together, or lie close enough
   * alongside to cross by lines; otherwise the men aboard her stay).
   */
  setPrizeCrew(prize, captor, n) {
    prize.prize = 'sail';
    const link = this.linkOf(prize, captor);
    let near;
    if (link?.crossable) {
      near = (ship) => (ship === link.a ? link.gap.la : link.gap.lb);
    } else {
      // Not lashed, but lying close enough alongside for men to cross by lines.
      const g = hullGap(prize, captor);
      if (!captor.alive || g.dist > TRANSFER.lineGap) return;
      near = (ship) => (ship === prize ? g.la : g.lb);
    }
    const spot = (ship) => ship.plan.spot(near(ship).x, near(ship).y, 0.6);
    const aboard = captor.board.crew.filter((c) => standing(c) && c.aboard === prize.board);
    const home = captor.board.crew.filter((c) => standing(c) && !c.aboard && maySend(c));
    const move = (c, ship, i) => {
      const p = spot(ship);
      const a = i * 2.4;
      const r = 0.9 * Math.sqrt(i + 1);
      const q = ship.plan.spot(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
      c.x = q.x;
      c.y = q.y;
      c.fight = null;
      c.crossing = null;
      c.goal = null;
      c.nudge = null;
      if (ship === captor) {
        c.aboard = null;
        c.task = null;
        c.job = 'idle';
      } else {
        c.aboard = prize.board;
        c.job = 'prize';
        c.task = { key: 'aboard', job: 'prize', x: q.x, y: q.y, target: null, duty: 'marines' };
      }
    };
    aboard.slice(Math.max(0, n)).forEach((c, i) => move(c, captor, i));
    home.slice(0, Math.max(0, n - aboard.length)).forEach((c, i) => move(c, prize, i));
  }

  /**
   * What her captor may do with a prize taken while the fight goes on. Sail
   * her only if she'd fight: hands enough not to strike again at once, and
   * more than one gun working. Lashed or lying close alongside, he chooses how many of his
   * own hands go aboard her (`min` to `max`), keeping enough to fight his own
   * ship; otherwise whoever is aboard her stays. `others` are his consorts'
   * men aboard her, who join her crew too. `why` says what stops her sailing:
   * 'hands' (a prize with no guns left can still sail), or 'guns' (but a battery with none is no use to anyone).
   */
  prizeTerms(prize, captor) {
    const team = captor.team;
    const aboard = prize.board.onDeck().filter((c) => standing(c) && c.team === team).length;
    const mine = this.prizeCrew(prize, captor);
    const others = aboard - mine;
    const need = minCrewOf(prize);
    const canSplit = captor.alive && (this.crossable(prize, captor) || hullGap(prize, captor).dist <= TRANSFER.lineGap);
    let min = mine;
    let max = mine;
    if (canSplit) {
      const hands = captor.board.crew.filter((c) => standing(c) && maySend(c) && (!c.aboard || c.aboard === prize.board)).length;
      max = Math.max(0, Math.min(hands, captor.board.crewAlive - minCrewOf(captor)));
      min = Math.min(max, Math.max(1, need - others));
    }
    const hands = max + others >= need;
    // The hands on each, as the captor would leave them sending all but `mine` of his own across:
    // `home` on his ship, besides the prize crew he chooses.
    const home = captor.board.crewAlive - mine;
    const silent = prize.fort && !prize.board.workingGuns;
    return { canSplit, aboard: mine, others, home, min, max, need, sail: hands && !silent, why: silent ? 'guns' : !hands ? 'hands' : null };
  }

  /**
   * Sail a prize as one of her captor's ships: `n` of his hands aboard her
   * (lashed alongside; otherwise whoever is there), who sign on as her crew
   * with every other man of his side on her deck, any captain among them, else the one nearest her wheel,
   * her prize master and captain. Her own people stay in her hold.
   */
  commission(prize, captor, n, events) {
    if (n != null) this.setPrizeCrew(prize, captor, n);
    const team = captor.team;
    const crew = prize.board.onDeck().filter((c) => standing(c) && c.team === team);
    for (const c of crew) {
      if (c.home !== prize) this.#enlist(c, prize);
      if (c.fight) continue;
      c.job = 'idle';
      c.task = null;
      c.goal = null;
      c.nudge = null;
    }
    // Her old captain, if he lives, is a prisoner below: the prize master takes the wheel.
    const b = prize.board;
    const wheel = (c) => (c.captain ? 0 : 1e3) + Math.hypot(c.x - b.helm.x, c.y - b.helm.y);
    const master = crew.filter((c) => !c.fight).sort((p, q) => wheel(p) - wheel(q))[0] ?? crew[0];
    if (master && !prize.fort) {
      master.captain = true;
      b.captain = master;
    }
    b.captainMourned = false;
    b.duties = [...DUTIES];
    prize.commission(team);
    const w = toWorld(prize, 0, 0);
    events.push({ type: 'commissioned', ship: prize, by: captor, crew: crew.length, x: w.x, y: w.y });
  }

  /**
   * Scuttle a prize: her captor's men (and any of their side aboard her) go
   * home to their own ships, across the rail if lashed alongside, else in her
   * boats; everyone else aboard her, her prisoners too, takes to a raft.
   * Then she goes down. (A battery can't: it's spiked, `spike`.)
   */
  scuttle(prize, captor, events) {
    prize.prize = 'scuttle';
    const men = [];
    for (const c of prize.board.onDeck()) if (standing(c)) men.push(c);
    for (const c of prize.board.prisoners) men.push(c);
    const off = [];
    for (const c of men) {
      c.crossing = null;
      c.fight = null;
      const home = c.home;
      if (!c.prisoner && c.team === captor.team && home !== prize && home.alive && home.side === c.team) {
        c.aboard = null;
        c.task = null;
        c.job = 'idle';
        c.goal = null;
        c.nudge = null;
        const p = home.plan.spot(home.board.helm.x + rand(2, 10), rand(-3, 3));
        c.x = p.x;
        c.y = p.y;
      } else {
        off.push(c);
      }
    }
    // Nobody fights on aboard a ship going down.
    this.fights = this.fights.filter((f) => f.deck !== prize);
    prize.rafted = true;
    this.#launch(prize, off, captor, events);
    prize.sink();
    events.push({ type: 'sunk', ship: prize, scuttled: true });
  }

  /**
   * Spike the guns of a battery taken, so they're no use to anyone again. The party that took it (or `n` of the captor's hands, lashed alongside) stays there, and its people stay prisoners in it, till
   * they're sent on: to another battery, or back to their ship. The computer's go at once.
   */
  spike(prize, captor, n, events, leave = false) {
    this.commission(prize, captor, n, events);
    prize.spike();
    events.push({ type: 'spiked', ship: prize, by: captor, x: prize.x, y: prize.y });
    if (leave) this.evacuate(prize, events);
  }

  // ------------------------------------------------------------- transfers

  /** Men of `team` aboard her: standing on her deck, or held in her hold. */
  handsOf(ship, team) {
    let n = 0;
    for (const c of ship.board.onDeck()) if (standing(c) && c.team === team && !c.transfer) n++;
    for (const c of ship.board.prisoners) if (c.team === team) n++;
    return n;
  }

  /**
   * Berths she has free: hers (`stats.berths`; a ship built without one has room for all), less every man alive
   * who has one aboard her: her own people wherever they are, unless held in a hold, and anyone else standing on her
   * deck. Prisoners are packed into her hold, and need none.
   */
  berthsFree(ship) {
    let n = 0;
    for (const c of ship.board.crew) if (c.alive && !c.prisoner) n++;
    for (const c of ship.board.onDeck()) if (c.alive && c.home !== ship) n++;
    return Math.max(0, (ship.stats.berths ?? Infinity) - n);
  }

  /** All the boats going along with `boat`, she among them: sent off together (`op.company`), for the same ship, with their people still in them. They're sent on, or called back, as one. */
  companyOf(boat) {
    const { company, to } = boat.op;
    const near = (b) => b === boat || (!b.sunk && company && b.op.company === company && b.op.to === to && b.returning === boat.returning && laden(b));
    return this.boats.filter(near);
  }

  /** How many boats friend `ship` has room to hoist in and keep, besides her own (those aboard, and those away that will be back): as many as she has lost, less any coming to her already but `those`. */
  roomForBoats(ship, those = []) {
    const coming = this.boats.filter((b) => !b.sunk && !those.includes(b) && (b.stowing === ship || (b.op.stow && b.op.to === ship && !b.returning && b.state !== 'up') || (b.orders.to === ship && b.mother !== ship)));
    return Math.max(0, ship.boatsLost - coming.length);
  }

  /**
   * What comes of sending `boats` on to `to`: how many `hands` go aboard her, or up to it; how many come `back` for want of a berth; how many boats she has room for, `kept` by her with their rowers;
   * and whether the rest have a ship to row home to (`rows`).
   */
  redirectTerms(boats, to) {
    const friend = to.alive && !heldAgainst(to, boats[0].team), keeps = friend && !to.fort;
    let berths = friend ? this.berthsFree(to) : Infinity, room = keeps ? this.roomForBoats(to, boats) : 0, rows = true;
    const sum = { hands: 0, back: 0, kept: 0 };
    if (to === boats[0].mother) return { ...sum, hands: boats.reduce((n, b) => n + b.party.length, 0), kept: boats.length, rows };
    for (const b of boats) {
      const all = b.party.length, stay = b.op.stay || this.#haven(b.op) !== b.mother;
      if (stay) rows = false;
      const keep = room > 0 && all <= berths, going = keep || stay ? all : Math.max(0, all - BOATS.rowers), up = Math.min(going, berths);
      if (keep) { room--; sum.kept++; }
      berths -= up;
      sum.hands += up;
      sum.back += going - up;
    }
    return { ...sum, rows };
  }

  /**
   * Her captain's word to her to go somewhere else (`retarget`), if he's sent any and she still may: to another ship or battery, along with those of her company sent there too, or home.
   * A party of theirs with no boat in the water yet goes with them.
   */
  #turnTo(op, events) {
    const { boat } = op, sent = boat.retarget;
    boat.retarget = null;
    if (!sent || sent.sinking || !mayPullTo(boat, sent)) return;
    const { company: old, to: was } = op, home = sent === boat.mother;
    let company = null;
    if (old) {
      old.sent ??= new Map();
      if (!old.sent.has(sent)) old.sent.set(sent, {});
      company = old.sent.get(sent);
    }
    const turn = (o) => Object.assign(o, { company, to: sent, held: sent.side, stow: !home && !sent.fort, recalled: home });
    for (const o of this.ops) if (old && o !== op && o.company === old && o.to === was && o.mode === 'boat' && !o.boat) home ? this.#callOff(o) : turn(o);
    turn(op);
    if (boat.state !== 'load') Object.assign(boat, { place: null, landing: null, iron: null, returning: home });
    events.push({ type: home ? 'boatBack' : 'boatTurned', boat, ship: sent, x: boat.x, y: boat.y });
  }

  /** Her hands who might be told off for anything now, less `planned` already. */
  #toSpare(ship, planned = 0) {
    const standingBy = ship.board.crew.filter((c) => standing(c) && !c.transfer).length + this.friendsAboard(ship) - planned;
    const keep = leaving(ship) || (ship.silent ?? null) !== null ? 0 : minCrewOf(ship);
    return Math.max(0, Math.min(ship.board.crew.filter((c) => this.#spared(c)).length - planned, standingBy - keep));
  }

  /**
   * What `from`'s captain may send to `to`, and how. `mode`: 'foot', by the path from one battery to another; 'over', straight across
   * from a ship lying alongside; 'boat', in her own boats (`BOATS`), each with `BOATS.rowers` more hands in her to bring her back; or
   * 'fetch', off a battery, in the boats of the ship they're going to, which come for them as many times as it takes.
   * Her hands as they'd stand (`fromCount`, with `planned` already told off this turn, rowers and all) and `to`'s (`toCount`, every man of her
   * side aboard, prisoners in her hold included); the fewest and most he can send (`min`, `max`); how many boats so many need (`need(n)`), and
   * how many hands besides to row them (`rowers(n)`); and what stops him, if anything (`why`: 'target', 'boats', 'rowers', 'berths' or 'hands').
   * `taken` of the boats there are have been told off this turn for others. A friend still fighting takes no more than she has
   * berths free (`room`). The people of a ship burning by her captain's order, or that has struck, don't come back to her, rowers or not.
   */
  transferTerms(from, to, planned = 0, taken = 0) {
    const team = from.team;
    const hostile = heldAgainst(to, team);
    const toCount = canReceive(to, team) ? this.handsOf(to, team) : 0;
    const fromCount = from.board.crew.filter((c) => standing(c) && !c.transfer).length + this.friendsAboard(from) - planned;
    const near = hullGap(from, to).dist <= TRANSFER.lineGap && !steepTo(from, to);
    const mode = from.fort && to.fort ? 'foot' : near ? 'over' : from.fort ? 'fetch' : 'boat';
    const spare = this.#toSpare(from, planned);
    const room = to.alive && !hostile ? Math.max(0, this.berthsFree(to) - this.#expected(to)) : Infinity;
    // A ship of her own still fighting takes any help, and a boarding party is what her
    // captain makes it; an enemy's that has struck needs hands enough to work her.
    const min = to.alive || hostile ? 1 : Math.max(1, minCrewOf(to) - toCount);
    const crew = leaving(from) ? 0 : BOATS.rowers, holds = BOATS.crew - crew;
    const fetched = BOATS.crew - BOATS.rowers;
    const boats = Math.max(0, (mode === 'fetch' ? to : from).boats - taken);
    const manned = mode === 'fetch' ? Math.min(boats, Math.floor(this.#toSpare(to) / BOATS.rowers)) : boats;
    let max = spare;
    if (mode === 'boat') {
      max = 0;
      for (let b = 1; b <= boats; b++) max = Math.max(max, Math.min(b * holds, spare - b * crew));
    } else if (mode === 'fetch' && !manned) max = 0;
    max = Math.max(0, Math.min(max, room));
    const need = (n) => (mode === 'boat' ? Math.ceil(n / holds) : mode === 'fetch' ? Math.min(manned, Math.ceil(n / fetched)) : 0);
    let why = null;
    if (!maySendTo(from, to)) why = 'target';
    else if ((mode === 'boat' || mode === 'fetch') && !boats) why = 'boats';
    else if (mode === 'fetch' && !manned) why = 'rowers';
    else if (room < min) why = 'berths';
    else if (max < min) why = 'hands';
    return { team, mode, fromCount, toCount, min, max, hostile, room, boats, why, need, rowers: (n) => (mode === 'boat' ? need(n) * crew : 0), trips: (n) => (mode === 'fetch' ? Math.ceil(Math.ceil(n / fetched) / Math.max(1, need(n))) : 1) };
  }

  /** Men on their way to join friend `to` already, who'll each want a berth in her. */
  #expected(to) {
    let n = 0;
    for (const op of this.ops) {
      if (op.to !== to || op.boat?.returning || op.fetch) continue;
      n += Math.max(0, this.#party(op).filter((c) => c.home !== to && !c.aboard).length - (op.mode === 'boat' && !op.stay ? BOATS.rowers : 0));
    }
    return n;
  }

  /** Whether a man can be told off for a party now: on his feet aboard his own ship, not fighting, and not off somewhere already. */
  #spared(c) {
    return standing(c) && !c.aboard && maySend(c) && !c.fight && !c.crossing && !c.transfer;
  }

  /** `men` of `from`'s are told off for a party, `op`: off their work, and on their way to wherever they're to leave her. */
  #tellOff(op, men) {
    Object.assign(op, { id: opId++, men, t: 0, spot: null, boat: null, landed: 0 });
    for (const c of men) {
      c.transfer = op;
      c.job = 'transfer';
      c.goal = null;
      c.nudge = null;
      c.task = { key: `tr${op.id}`, job: 'transfer', x: c.x, y: c.y, target: null, duty: 'transfer' };
      c.home.board.assignTimer = 0; // their posts are filled by others at once
    }
    this.ops.push(op);
    return op;
  }

  /**
   * Send `n` of `from`'s hands to `to`: those whose work matters least go
   * (idle hands first, then from the bottom of the captain's order of duties),
   * never her captain, unless she has struck; but if the friend they're for has no captain living, a captain to spare goes first. They gather at the rail nearest her, and leap or climb across if
   * she's close enough; else her boats are put in the water, and they go down into them, with the hands who'll bring the boats back.
   */
  send(from, to, n, events) {
    const terms = this.transferTerms(from, to);
    if (terms.why) return null;
    n = Math.max(terms.min, Math.min(terms.max, Math.round(n)));
    const { mode } = terms;
    const wants = to.alive && !terms.hostile && !to.fort && !led(to);
    const worth = (c) => (c.captain && wants ? -99 : dutyWorth(c, from.board.duties));
    const men = from.board.crew
      .filter((c) => this.#spared(c))
      .sort((a, b) => worth(a) - worth(b))
      .slice(0, n + terms.rowers(n));
    if (!men.length) return null;
    const party = () => ({ team: from.team, from, to, mode, held: to.side, parole: from.surrendered, shore: !!from.fort, stay: leaving(from) });
    let op;
    if (mode === 'boat') {
      // Shared out evenly among the boats, the last told off to row them back.
      const company = {}; // (they wait for each other, and go in together)
      const k = terms.need(n), rowers = men.splice(n).sort((a, b) => a.x - b.x);
      men.sort((a, b) => a.x - b.x); // (each boat's from the same part of her, so they've no further to go than they need)
      for (let b = 0; b < k; b++) {
        const pair = rowers.splice(0, BOATS.rowers), share = men.splice(0, Math.ceil(men.length / (k - b)));
        const one = this.#tellOff(Object.assign(party(), { rowers: new Set(pair), berthed: true, company }), [...share, ...pair]);
        from.boats--; // hoisted out, as soon as there's a place for her alongside
        op ??= one;
      }
    } else {
      op = this.#tellOff(party(), men);
      if (mode === 'fetch') {
        op.shoreAt = this.#wayIn(from, to);
        this.#sendFor(op, terms.need(n));
      } else this.#muster(op);
    }
    events.push({ type: 'transfer', ship: from, to, count: n, mode, boats: terms.need(n) });
    return op;
  }

  /** The ship a battery's people are going to (`party`, a 'fetch') sends `k` of her boats for them, with two hands in each. */
  #sendFor(party, k) {
    const ship = party.to;
    const men = ship.board.crew.filter((c) => this.#spared(c)).sort((a, b) => dutyWorth(a, ship.board.duties) - dutyWorth(b, ship.board.duties));
    const company = {};
    for (let b = 0; b < k && ship.boats > 0 && men.length >= BOATS.rowers; b++) {
      const pair = men.splice(0, BOATS.rowers);
      this.#tellOff({ team: party.team, from: ship, to: party.from, mode: 'boat', held: party.from.side, parole: false, shore: false, stay: false, rowers: new Set(pair), fetch: party, company }, pair);
      ship.boats--;
    }
  }

  /**
   * A battery's guns are all gone, and its people with nothing left to do there: as many as may go are sent to the
   * nearest other battery of its side they can walk to with a berth for any of them, or, with none, to the nearest ship that has boats to fetch them and berths for them.
   */
  evacuate(s, events) {
    const near = (o) => Math.hypot(o.x - s.x, o.y - s.y);
    const friends = (this.#ships ?? []).filter((o) => o.alive && o.side === s.side && maySendTo(s, o) && this.berthsFree(o) > 0).sort((a, b) => b.fort - a.fort || near(a) - near(b));
    for (const o of friends) {
      const { why, max } = this.transferTerms(s, o);
      if (!why && this.send(s, o, max, events)) return;
    }
  }

  /** Whether a party of hers is still aboard her, on its way to the rail or over it, or waiting there for a boat. */
  mustering(s) {
    return this.ops.some((o) => o.from === s && o.men.some((c) => c.alive && c.transfer === o && !c.raft && (!c.aboard || c.crossing)));
  }

  /** Whether any of a battery's people are waiting inside it for boats on their way to take them off. */
  awaitingBoats(s) {
    return this.ops.some((o) => o.from === s && o.mode === 'fetch' && this.#party(o).some((c) => !c.raft));
  }

  /** Where the party gathers: the rail where the ships are nearest, to cross by lines; or the open back of a battery, to go off on foot or wait for their boats. */
  #muster(op) {
    const { from, to } = op;
    let spot;
    if (op.mode === 'over') {
      const g = hullGap(from, to);
      spot = from.plan.spot(g.la.x, g.la.y, 0.6);
      op.across = g.lb;
    } else {
      op.side = toLocal(from, to.x, to.y).y >= 0 ? 1 : -1;
      const at = op.mode === 'fetch' && !op.shoreAt?.path ? toLocal(from, op.shoreAt.x, op.shoreAt.y) : { x: from.plan.lines.stern, y: op.side * from.plan.beam * 0.3 };
      spot = from.plan.spot(at.x, at.y, 0.8);
    }
    op.spot = spot;
    op.men.forEach((c, i) => {
      if (c.raft || !c.task || c.crossing || c.transfer !== op) return;
      const along = (i - (op.men.length - 1) / 2) * 0.9;
      const p = op.mode === 'fetch' ? from.plan.spot(spot.x + Math.floor(i / 6) * 0.9, spot.y + ((i % 6) - 2.5) * 0.9, 0.6) : from.plan.spot(spot.x + along, spot.y - Math.sign(spot.y || 1) * (i % 2) * 0.9, 0.6);
      c.task.x = p.x;
      c.task.y = p.y;
    });
  }

  /**
   * Is she still the ship they were sent to: afloat, and held by the side
   * that held her when they set out, or by their own, or an enemy's struck to
   * nobody? Taken by anyone else meanwhile, she's not what their captain sent
   * them to; and one of their own that has struck meanwhile they may not man. (A boat sent for a battery's people goes on while there are any to take off.)
   */
  #bound(op) {
    const to = op.to;
    if (op.fetch) return this.#party(op.fetch).length > 0;
    if (to.sinking || !canReceive(to, op.team)) return false;
    return to.side === null || to.side === op.team || to.side === op.held || !!op.own; // (their own ship they'll have back, whoever's got her)
  }

  /** A party's men still with it (alive, and not taken or adrift meanwhile). */
  #party(op) {
    return op.men.filter((c) => c.alive && c.transfer === op);
  }

  /** Parties gathering at the rail, crossing, and boats at their work. */
  #transfers(dt, ships, events) {
    for (const boat of this.boats) {
      if (boat.state === 'ashore') continue;
      boat.work(dt);
      this.#boatNews(boat, events);
    }
    for (const op of [...this.ops]) {
      if (!this.ops.includes(op)) continue;
      const men = this.#party(op);
      if (op.boat) {
        // Full to the thwarts, or with nobody living in her, there's an end of her.
        if (op.boat.floodFrac >= 1 || (!men.length && !op.boat.alive && op.boat.state !== 'up' && !op.boat.fast)) this.#lose(op.boat, events);
        else if (op.boat.state === 'load') this.#load(dt, op, ships, events);
        else if (op.boat.state === 'ashore') this.#callIn(dt, op);
        else this.#ply(dt, op, ships, events);
        continue;
      }
      if (!men.length) {
        if (op.mode === 'boat') op.from.boats++; // (nobody left to go in her)
        this.#drop(op);
        continue;
      }
      if (op.march) {
        // (One who fell before they set out, and has been brought round since, isn't of the party any more.)
        for (const c of men) if (c.raft !== op.march) this.#standDown(c);
        const up = this.#party(op);
        if (up.length) this.#marching(op, up, events);
        else this.#drop(op);
        continue;
      }
      // Still aboard her: the order stands while her goal is still worth going to, and hers to send them to.
      const { from, to } = op;
      if (op.fetch ? !this.#bound(op) || !from.alive : !maySendTo(from, to) || !this.#bound(op)) {
        this.#callOff(op);
        continue;
      }
      op.t += dt;
      if (op.mode === 'boat') {
        this.#putOver(op, ships, events);
        continue;
      }
      const posted = (c) => c.task && Math.hypot(c.task.x - c.x, c.task.y - c.y) <= GRAPPLE.rail;
      if (op.mode === 'fetch') {
        if (!op.spot) this.#muster(op);
        if (!this.#served(op, events)) continue;
        // Out at the back, and down to the water, to wait for the boats there; or if it stands in the sea, they wait inside.
        if (op.shoreAt.path && (men.every((c) => c.crossing || posted(c)) || op.t >= TRANSFER.muster)) this.#march(op, men.filter((c) => !c.crossing), { x: from.x, y: from.y }, [...op.shoreAt.path].reverse(), 'embark');
        else op.ready = !op.shoreAt.path;
        continue;
      }
      if (op.mode === 'foot') {
        // Out at the back of it as soon as they've gathered there, and off by the path.
        if (!men.every(posted) && op.t < TRANSFER.muster) continue;
        this.#march(op, men.filter((c) => !c.crossing), { x: from.x, y: from.y }, walk(from, to).path, 'storm', true);
        continue;
      }
      const gap = hullGap(from, to);
      if (gap.dist > TRANSFER.lineGap || steepTo(from, to)) {
        // The ships have drawn apart: those who haven't gone yet take to the boats instead, if there are any for them (else they go back to work).
        const left = men.filter((c) => !c.crossing);
        for (const c of left) this.#standDown(c);
        if (!this.#party(op).length) this.#drop(op);
        if (left.length && !this.send(from, to, left.length, events)) events.push({ type: 'noBoat', ship: from, x: from.x, y: from.y });
        continue;
      }
      if ((op.t % 0.5) < dt) this.#muster(op); // she moves: keep to the nearest rail
      const ready = men.filter((c) => !c.crossing && posted(c));
      // Into an enemy's deck they go over together (or as many as are at the rail in time), not one by one to be taken.
      if (heldAgainst(to, op.team) && ready.length < men.length && op.t < TRANSFER.muster) continue;
      for (const c of ready) this.#sendOver(c, op, gap);
    }
    keepApart(this.boats);
  }

  /** What the surgeons in a boat have done: a man brought round, or a body put over the side. */
  #boatNews(boat, events) {
    for (const n of boat.board.notices.splice(0)) {
      if (n.type === 'revived' && !this.#party(boat.op).includes(n.man)) {
        n.man.transfer = boat.op;
        if (!boat.op.men.includes(n.man)) boat.op.men.push(n.man);
      }
      if (n.type === 'overboard') boat.leave(n.man);
      const w = toWorld(boat, n.x, n.y);
      events.push({ ...n, ship: n.man?.home ?? boat.mother, x: w.x, y: w.y });
    }
  }

  /** A party that hasn't left its ship goes back to its work, and any boat got ready for it is hoisted in again. */
  #callOff(op) {
    for (const c of this.#party(op)) if (!c.crossing) this.#standDown(c);
    if (this.#party(op).length) return; // (those already crossing get over)
    if (op.mode === 'boat') op.from.boats++;
    this.#drop(op);
  }

  /** One of a party goes over to her (as a boarder does), there to land and join her: at a leap if she's near enough, else along a line of his own. */
  #sendOver(c, op, gap) {
    const { from, to } = op;
    const far = { x: gap.lb.x + (c.x - gap.la.x) * Math.sign(Math.cos(to.heading - from.heading) || 1), y: gap.lb.y };
    const crossing = gap.dist <= GRAPPLE.jump ? this.#leap(c, from, to, gap.lb) : this.#climb(from, to, { x: c.x, y: c.y }, to.plan.spot(far.x, far.y, 0.1), true);
    this.#goOver(c, to, Object.assign(crossing, { transfer: op }));
    c.aboard = to.board;
    c.crossing.home = false;
    c.task = { key: `tr${op.id}`, job: 'transfer', x: crossing.land.x, y: crossing.land.y, target: null, duty: 'transfer' };
    c.job = 'transfer';
  }

  // --------------------------------------------------------------- boats

  /** The nearest free place alongside `ship` for a boat coming from `at`, or -1 with every one taken: on her side toward it, before the other. `bows` on to her, or lying along her side. */
  #placeFor(ship, at, by, ships, bows = false) {
    let best = -1, least = Infinity;
    for (const k of numbersBy(ship, bows)) {
      if (!placeFree(ship, k, { boats: this.boats, ships, land: this.land, by })) continue;
      const p = placeBy(ship, k);
      const d = Math.hypot(p.x - at.x, p.y - at.y) + (lies(ship, at, p) ? ship.plan.length : 0) + (by?.place?.ship === ship && by.place.k === k ? -4 : 0);
      if (d < least) { least = d; best = k; }
    }
    return best;
  }

  /** Two boats of one company whose ways in to their places by `ship` would cross change places with each other, if it's less far to row for the pair of them. */
  #uncross(boat, ship) {
    if (!boat.place || !boat.op.company) return;
    const far = (b, k) => { const p = placeBy(ship, k); return Math.hypot(p.x - b.x, p.y - b.y) + (lies(ship, b, p) ? ship.plan.length : 0); };
    for (const o of this.boats) {
      if (o === boat || o.sunk || o.fast || o.returning !== boat.returning || !o.place || o.op.company !== boat.op.company || o.place.ship !== ship) continue;
      const [k, l] = [boat.place.k, o.place.k];
      if (far(boat, l) + far(o, k) < far(boat, k) + far(o, l) - 0.5) Object.assign(boat.place, { k: l }), Object.assign(o.place, { k });
    }
  }

  /**
   * `n` of `ship`'s people are ashore as the battle begins, with one of her boats drawn up on the beach nearest (x, y): filling her casks, and playing about. They know nothing of what's afoot till the alarm's given (`watch`);
   * then they run for the boat and pull back to their ship, or, if somebody else has her by then, to take her back (`op.own`). Her captain never goes.
   */
  putAshore(ship, n, [x, y]) {
    const men = ship.board.crew.filter((c) => standing(c) && !c.captain).slice(0, Math.min(n, BOATS.crew));
    if (!men.length || ship.boats < 1 || !this.land) return null;
    const beach = this.#beachBy(x, y, ship);
    if (!beach) return null;
    const op = this.#tellOff({ team: ship.team, from: ship, to: ship, mode: 'boat', held: ship.side, parole: false, shore: false, stay: true, own: true, rowers: new Set(men.slice(0, BOATS.rowers)), berthed: true }, men);
    const boat = op.boat = new Boat(op, ship, 0);
    Object.assign(boat, { state: 'ashore', fast: false, place: null, told: true, ...beach });
    men.forEach((m, i) => {
      const a = (i / men.length - 0.5) * 2.2, r = ASHORE.off + rand(0, ASHORE.strays);
      boat.take(m, r * Math.cos(a) + 2, r * Math.sin(a));
      m.playing = { x: m.x, y: m.y, t: rand(0, 3), wakes: ASHORE.wakes * rand(0.3, 1.6) };
    });
    ship.boats--;
    this.boats.push(boat);
    return boat;
  }

  /**
   * Where a boat of `ship`'s would be drawn up on the beach nearest (x, y): her middle and heading, her bows on the sand with dry ground all about them for her people, and water under her stern to get her off by; or null if
   * there's no such beach within `ASHORE.seek`. Of those as near, the one that faces the ship.
   */
  #beachBy(x, y, ship) {
    const wide = ASHORE.off + ASHORE.strays, dry = (px, py) => { const h = this.land.height(px, py); return h > ASHORE.dry && h < ASHORE.beach; };
    for (let out = 0; out <= ASHORE.seek; out += 4) {
      let best = null;
      for (let k = 0, n = Math.max(1, Math.round(out * 1.5)); k < n; k++) {
        const a = (k / n) * 2 * Math.PI, bx = x + out * Math.cos(a), by = y + out * Math.sin(a);
        for (let j = 0; j < 16; j++) {
          const heading = (j / 16) * 2 * Math.PI, at = (r, off) => [bx + r * Math.cos(heading + off), by + r * Math.sin(heading + off)];
          if (!(this.land.height(...at(-6, 0)) < 0 && this.land.height(...at(-16, 0)) < -ASHORE.dry)) continue;
          if (![-1.1, -0.55, 0, 0.55, 1.1].every((off) => [ASHORE.off, (ASHORE.off + wide) / 2, wide].every((r) => dry(...at(r, off))))) continue;
          const turned = Math.abs(wrapAngle(heading + Math.PI - Math.atan2(ship.y - by, ship.x - bx)));
          if (!best || turned < best.turned) best = { turned, x: bx, y: by, heading };
        }
      }
      if (best) return { x: best.x, y: best.y, heading: best.heading };
    }
    return null;
  }

  /** A party ashore: at play about their boat, here and there, till the alarm's given; then down to her and in, and off. */
  #callIn(dt, op) {
    const { boat } = op, men = this.#party(op).filter((c) => c.raft === boat), awake = !this.watch || this.watch.warned || !op.from.unaware;
    for (const c of men) {
      const p = c.playing;
      if (!p) continue;
      let to = p;
      if (awake && (p.wakes -= dt) <= 0) to = p.seat ??= BOAT_PLAN.spot(rand(-4.5, 4), rand(-0.8, 0.8), 0.4);
      else if ((p.t -= dt) <= 0) {
        const a = rand(-1.1, 1.1), r = ASHORE.off + rand(0, ASHORE.strays);
        Object.assign(p, { t: rand(1.5, 5), x: r * Math.cos(a) + 2, y: r * Math.sin(a) });
      }
      const dx = to.x - c.x, dy = to.y - c.y, d = Math.hypot(dx, dy), step = CREW.runSpeed * dt;
      c.task = { key: 'ashore', job: 'idle', x: to.x, y: to.y, target: null, duty: 'idlers' };
      if (d > step) { c.x += (dx / d) * step; c.y += (dy / d) * step; }
      else if (to === p.seat) { Object.assign(c, { playing: null, task: null }); }
    }
    if (!awake || men.some((c) => c.playing)) return;
    Object.assign(boat, { state: 'row', backing: BOATS.backs * 2, speed: 0 });
    boat.board.assignTimer = 0;
  }

  /** A boat for party `op` is hoisted out on the side toward where she's bound, and by where they are, as soon as there's a place clear for her alongside. */
  #putOver(op, ships, events) {
    const { from, to } = op;
    const men = this.#party(op), mid = men.reduce((n, c) => n + c.x, 0) / (men.length || 1);
    const k = this.#placeFor(from, toWorld(from, mid, (Math.sign(toLocal(from, to.x, to.y).y) || 1) * from.plan.beam), null, ships);
    if (k < 0) {
      if (op.t < BOATS.load) return;
      this.#callOff(op);
      events.push({ type: 'noBoat', ship: from, x: from.x, y: from.y });
      return;
    }
    const boat = op.boat = new Boat(op, from, k);
    op.t = 0;
    if (op.fetch?.shoreAt) boat.landing = { ...op.fetch.shoreAt, course: [...op.fetch.shoreAt.course] };
    this.boats.push(boat);
    events.push({ type: 'boatLowered', ship: from, boat, x: boat.x, y: boat.y });
  }

  /** She lies alongside while her people come to the rail and leap down into her, one after another; then she shoves off. */
  #load(dt, op, ships, events) {
    const { boat } = op, ship = boat.mother;
    boat.age += dt;
    boat.clock -= dt;
    op.t += dt;
    Object.assign(boat, placeBy(ship, boat.place.k), { speed: 0, turnRate: 0 });
    this.#turnTo(op, events);
    const ours = ship.alive && ship.side === op.team, struck = ship.surrendered && ship.team === op.team;
    const men = this.#party(op);
    let waiting = men.filter((c) => c.raft !== boat);
    const inHer = boat.hands;
    if (!ours && !struck) {
      // She's gone down, or been taken, while they were getting away: those in the boat pull clear; with nobody in her, she's lost with the ship.
      for (const c of waiting) if (!c.crossing) c.transfer = null;
      if (inHer.length) this.#shoveOff(op, events);
      else if (ship.sinking || boat.men.length) this.#lose(boat, events);
      else {
        ship.boats++;
        this.#drop(op);
      }
      return;
    }
    const off = op.recalled || (op.fetch ? !this.#bound(op) : !maySendTo(ship, op.to) || !this.#bound(op));
    const late = op.t > BOATS.load && inHer.length > (op.fetch || op.stay ? 0 : BOATS.rowers);
    if (off || late) {
      for (const c of waiting) if (!c.crossing) this.#standDown(c);
      waiting = [];
    }
    if (inHer.some((c) => c.crossing)) return this.#callDown(op, waiting);
    const passengers = op.fetch || op.stay || men.length > BOATS.rowers;
    if (off || (!waiting.length && !passengers)) {
      // Not wanted after all, or with nobody left to take: they come up again, and she's hoisted in.
      this.#goUp(op, ship, inHer, { joins: true });
      return;
    }
    if (waiting.length) return this.#callDown(op, waiting);
    this.#shoveOff(op, events);
  }

  /** Those of a boat's party still aboard go to the rail over her, and as each comes there he leaps down into her, a moment after the last. */
  #callDown(op, waiting) {
    const { boat } = op, ship = boat.mother;
    const by = toLocal(ship, boat.x, boat.y), side = Math.sign(by.y) || 1;
    waiting.forEach((c, i) => {
      if (c.crossing || !c.task) return;
      const x = by.x + ((i % 7) - 3) * 1.2;
      const p = ship.plan.spot(x, side * ship.plan.beam, 0.6);
      Object.assign(c.task, { x: p.x, y: p.y - side * (Math.floor(i / 7) % 3) * 0.8 });
      if (boat.clock > 0 || Math.abs(c.y - p.y) > 2.2 || Math.abs(c.x - by.x) > 5.5) return;
      this.#leapIn(c, boat, toWorld(ship, c.x, c.y));
      boat.clock = BOATS.after;
    });
  }

  /** A man leaps into a boat from `at`, a point of the map: he's one of her people from then on. */
  #leapIn(c, boat, at) {
    const p = toLocal(boat, at.x, at.y), side = Math.sign(p.y) || 1;
    const land = BOAT_PLAN.spot(Math.max(-4.5, Math.min(4, p.x)), side * 0.5, 0.4);
    boat.take(c, p.x, p.y);
    c.crossing = { embark: true, rope: false, t: 0, from: boat, to: boat, x0: p.x, y0: p.y, x1: land.x, y1: land.y, land };
  }

  /** Away from the ship's side she goes, and her people to their oars. */
  #shoveOff(op, events) {
    const { boat } = op, { ship, k } = boat.place;
    const { out } = placeBy(ship, k);
    Object.assign(boat, { state: 'row', fast: false, place: null, iron: null, shove: out, fending: 0.5, speed: Math.max(0, ship.speed * 0.8) });
    if (k >= BOWS_ON) {
      Object.assign(boat, { fending: 0, backing: BOATS.backs, speed: 0 }); // she backs straight off
      return;
    }
    const goal = boat.returning ? null : op.to;
    // Her stem is at whichever end lies toward where she's bound.
    if (goal && Math.cos(Math.atan2(goal.y - boat.y, goal.x - boat.x) - boat.heading) < 0) Object.assign(boat, { heading: boat.heading + Math.PI, speed: 0 });
    if (boat.returning || boat.told) return;
    boat.told = true;
    events.push({ type: 'boatAway', ship: boat.mother, to: op.to, boat, count: boat.hands.length, x: boat.x, y: boat.y });
  }

  /** Who stays in her to row her back: those told off for it, or, with any of them fallen, others in their place. */
  #rowersOf(boat) {
    const { rowers } = boat.op, here = boat.hands;
    const keep = here.filter((c) => rowers?.has(c));
    for (const c of here) if (keep.length < BOATS.rowers && !keep.includes(c)) keep.push(c);
    return keep;
  }

  /**
   * A boat away from her ship. Under oars she pulls for the ship or battery her party's bound to, leading it by its way, or for another her captain sends her to instead,
   * or back to her own ship, with her party if the one they were bound to is lost or taken by others meanwhile. Alongside, her people go up (`#arrive`); two stay
   * in her and pull back, and with them up again too she's hoisted in. An enemy that runs into a boat with a party in her has reached her people as surely as they
   * her: they go up her side and board her (unless they're off a ship that has struck, and out of the fight). A friend's passes by.
   */
  #ply(dt, op, ships, events) {
    const { boat } = op;
    boat.age += dt;
    boat.clock -= dt;
    boat.turnRate = 0;
    if (boat.fast) {
      // Made fast alongside, she goes as the ship goes, until the last of those going up has gone.
      const { ship, k } = boat.place;
      if (ship.sinking || ship.escaped) Object.assign(boat, { fast: false, place: null, iron: null, state: 'row' });
      else {
        Object.assign(boat, placeBy(ship, k), boat.about ? { heading: ship.heading + Math.PI } : {}, { speed: 0 });
        if (boat.clock <= 0) this.#leftAt(op, ship, events);
        return;
      }
    }
    if (boat.state === 'up') {
      if (boat.clock <= 0) this.#leftAt(op, op.to, events); // (off a battery in the sea, or an enemy who ran into her)
      return;
    }
    this.#turnTo(op, events);
    if (boat.state === 'take') {
      this.#takeIn(op);
      if (!boat.returning) return;
    }
    if (!boat.returning && !this.#bound(op)) {
      boat.returning = true;
      boat.landing = boat.iron = null;
      events.push({ type: 'boatBack', boat, x: boat.x, y: boat.y });
    }
    const dest = boat.returning ? this.#haven(op) : op.to;
    if (!dest) {
      // Nowhere left to pull for: they wait on the sea, on what is now a raft.
      this.#lose(boat, events, true);
      return;
    }
    const near = this.#pull(dt, boat, dest, ships);
    if (!near || boat.fast) this.#hook(dt, op, dest, ships, events);
    // An enemy that has run into her: they board her instead.
    const party = boat.hands.length > BOATS.rowers && !boat.returning && !op.fetch;
    const foul = party && !op.parole && !boat.guise
      && ships.find((s) => s !== dest && !s.fort && !s.sinking && s.alive && !s.seemsNeutral && heldAgainst(s, op.team) && this.#touching(s, boat, 0.5));
    if (foul) {
      op.to = foul;
      op.held = foul.side;
      boat.place = null;
      events.push({ type: 'boatFouled', ship: foul, boat, x: boat.x, y: boat.y });
      this.#arrive(op, foul, events);
    } else if (near) this.#arrive(op, dest, events);
  }

  /** `dt` seconds under oars, for `dest`: whether she's there, made fast alongside, or off the place where a battery's to be got at. */
  #pull(dt, boat, dest, ships) {
    if (boat.backing > 0) {
      boat.backing -= dt;
      boat.x -= Math.cos(boat.heading) * BOATS.backing * dt;
      boat.y -= Math.sin(boat.heading) * BOATS.backing * dt;
      this.#shoulder(boat, null, ships);
      return false;
    }
    boat.stroke = ((boat.stroke ?? 0) + dt * TRANSFER.strokes) % 1;
    const v = dest.velocity;
    const beach = this.#wayIn(dest, boat); // (a battery she can't simply lie alongside: she lands her people where there's a way in)
    let goal = beach, hold = false;
    const open = !boat.returning && nearestOnHull(dest, boat.x, boat.y).d > BOATS.breakOff; // still in open water, in company with the rest of them
    if (beach) {
      const { course } = beach, past = (p, q) => Math.hypot(p.x - boat.x, p.y - boat.y) < TRANSFER.turnAt || Math.hypot(q.x - boat.x, q.y - boat.y) < Math.hypot(q.x - p.x, q.y - p.y);
      while (course.length > 1 && past(course[0], course[1])) course.shift();
      if (course.length > 1) goal = course[0];
      // One boat at a time at the landing: the next waits a little way off.
      const off = Math.hypot(beach.x - boat.x, beach.y - boat.y);
      hold = off < BOATS.ground + 4 && this.boats.some((b) => b !== boat && !b.sunk && b.landing && Math.hypot(b.landing.x - beach.x, b.landing.y - beach.y) < 6 && Math.hypot(b.x - beach.x, b.y - beach.y) < Math.min(off, BOATS.ground));
    } else if (open && boat.op.company) {
      goal = dest;
      boat.place = null;
    } else {
      // For a place by her, the nearest that's free: looked for again now and then, as ships and boats shift.
      if (!boat.place || boat.place.ship !== dest || (boat.looked = (boat.looked ?? 0) + dt) > 1) {
        boat.looked = 0;
        const held = boat.place?.ship === dest ? boat.place.k : -1, by = held >= 0 && placeBy(dest, held);
        // (Close in she keeps to the one she's making for, while it's clear.)
        const keep = by && Math.hypot(by.x - boat.x, by.y - boat.y) < BOATS.settled && placeFree(dest, held, { boats: this.boats, ships, land: this.land, by: boat });
        const k = keep ? held : this.#placeFor(dest, boat, boat, ships, !boat.returning);
        boat.place = k < 0 ? null : { ship: dest, k };
        this.#uncross(boat, dest);
      }
      if (boat.place) {
        const at = placeBy(dest, boat.place.k), d = Math.hypot(at.x - boat.x, at.y - boat.y);
        if (d < BOATS.near) return this.#haulIn(dt, boat, dest, at, d);
        // (Bows on, she keeps out past the sterns of those already there till she's abreast of it.)
        const wide = boat.place.k >= BOWS_ON ? Math.abs((boat.x - at.x) * at.out.y - (boat.y - at.y) * at.out.x) : 0;
        goal = placeBy(dest, boat.place.k, 4 + Math.min(BOATS.sterns, wide));
      } else {
        goal = dest;
        hold = nearestOnHull(dest, boat.x, boat.y).d < BOATS.ground;
      }
    }
    const d = Math.hypot(goal.x - boat.x, goal.y - boat.y);
    const lead = Math.min(2, d / TRANSFER.boatSpeed);
    const to = { x: goal.x + v.x * lead, y: goal.y + v.y * lead };
    const round = !beach && boat.place && lies(dest, boat, placeBy(dest, boat.place.k, 4)); // her own goal's hull is in the way, with the place on the far side of it
    const hulls = ships.filter((s) => (s !== dest || s.fort || round) && !s.escaped && !s.under && !s.rafted);
    const way = this.#bearing(boat, to, dt), mates = open ? inCompany(boat, this.boats, way) : null;
    const shy = giveWay(boat, this.boats, !!mates);
    const keeping = mates ? Math.max(-0.7, Math.min(0.7, Math.atan(mates.aside / 12))) : 0; // (edging over into her place among them)
    let want = this.#skirt(boat, way + keeping, beach ? d : Infinity, hulls, d);
    if (shy.turn) want = this.#skirt(boat, want + shy.turn, beach ? d : Infinity, hulls, d);
    const off = Math.atan2(Math.sin(want - boat.heading), Math.cos(want - boat.heading));
    const most = TRANSFER.boatTurn * dt;
    const turn = Math.max(-most, Math.min(most, off));
    boat.heading += turn;
    boat.turnRate = turn / dt;
    // In company she goes easy if she's before her place, and lies on her oars, once clear of the ship, while any are still taking their people in.
    const easy = !mates ? 1 : mates.waited && nearestOnHull(boat.mother, boat.x, boat.y).d > BOATS.ground ? 0 : Math.max(BOATS.idling, Math.min(1, 0.85 + mates.ahead * BOATS.closing));
    const pace = hold ? 0 : boat.pace * shy.slow * easy * Math.max(0.3, Math.cos(off));
    boat.speed += Math.max(-TRANSFER.boatAccel * dt, Math.min(TRANSFER.boatAccel * dt, pace - boat.speed));
    boat.x += Math.cos(boat.heading) * boat.speed * dt;
    boat.y += Math.sin(boat.heading) * boat.speed * dt;
    if (boat.fending > 0) {
      boat.fending -= dt;
      boat.x += boat.shove.x * 5 * dt;
      boat.y += boat.shove.y * 5 * dt;
    }
    this.#shoulder(boat, round ? null : dest, ships);
    // She pulls between ships still in the battle: the map's edge holds her as it does them.
    boat.x = Math.max(-MAP.half, Math.min(MAP.half, boat.x));
    boat.y = Math.max(-MAP.half, Math.min(MAP.half, boat.y));
    return !!beach && Math.hypot(beach.x - boat.x, beach.y - boat.y) < TRANSFER.arrive;
  }

  /** The way her cox steers for `to`: straight at it, or with land across that, round by the water (`boatPilotOf`). */
  #bearing(boat, to, dt) {
    const pilot = boatPilotOf(this.land);
    boat.look = (boat.look ?? 0) - dt;
    if (boat.look <= 0) {
      boat.look = NAV.cox;
      boat.round = !pilot || pilot.clear(boat.x, boat.y, to.x, to.y) ? null : pilot.steer(to, boat.x, boat.y);
    }
    return boat.round ?? Math.atan2(to.y - boat.y, to.x - boat.x);
  }

  /**
   * Her irons, as any ship's (`GRAPPLE`): with hands in her to board `dest`, a hand throws as soon as she's in reach and not being passed too fast, and the line's hauled in, bringing her up to the ship's side however
   * the ship sails on. She's so light beside a ship that it's always she who comes. The line holds till her party's gone up and she backs off.
   */
  #hook(dt, op, dest, ships, events) {
    const { boat } = op;
    if (boat.returning || op.fetch || op.parole || dest.fort || (!heldAgainst(dest, op.team) && dest.team === op.team) || dest.side === op.team) return;
    const bow = { x: BOAT_PLAN.lines.stem, y: 0 }, at = toWorld(boat, bow.x, bow.y);
    if (!boat.iron) {
      const near = nearestOnHull(dest, at.x, at.y), v = dest.velocity, w = boat.velocity;
      const ux = (near.x - at.x) / (near.d || 1), uy = (near.y - at.y) / (near.d || 1), rx = v.x - w.x, ry = v.y - w.y;
      const passing = Math.hypot(rx * uy - ry * ux, Math.max(0, rx * ux + ry * uy)); // across her bows, or away from her: that she's closing is no matter
      boat.throwing = near.d <= GRAPPLE.reach && passing <= GRAPPLE.maxRelSpeed ? (boat.throwing ?? 0) + dt : 0;
      if (boat.throwing < GRAPPLE.throwTime) return;
      boat.iron = { a: boat, b: dest, la: bow, lb: toLocal(dest, near.x, near.y), k: null, rope: near.d };
      events.push({ type: 'grapple', ship: boat, foe: dest, x: at.x, y: at.y });
      dest.alarm(boat.mother);
      if (!dest.seemsNeutral) this.unmask(boat.mother, events);
      return;
    }
    // It's shifted along her rail to where the boat's going to lie, and she's hauled toward that place; but with the ship's own hull in the way of it, the line's only paid out, and they row round.
    const { iron } = boat, by = boat.place && placeBy(dest, boat.place.k), round = by && lies(dest, boat, by);
    const bit = by && !round ? nearestOnHull(dest, by.x, by.y) : nearestOnHull(dest, at.x, at.y);
    iron.lb = toLocal(dest, bit.x, bit.y);
    if (boat.fast) return;
    const to = by ?? bit, [p, q] = by ? [boat.x, boat.y] : [at.x, at.y], span = Math.hypot(to.x - p, to.y - q), k = by ? boat.place.k : -1;
    if (round || iron.k !== k) Object.assign(iron, { k, rope: span });
    const v = dest.velocity, most = (Math.hypot(v.x, v.y) + GRAPPLE.haul) * dt;
    iron.rope = Math.max(by ? 0 : BOATS.ground, Math.min(iron.rope, span) - (round ? 0 : GRAPPLE.haul * dt)); // (with no place free by her yet, she hangs on the end of it)
    const pull = Math.min(most, span - iron.rope);
    if (round || pull <= 0) return;
    boat.x += ((to.x - p) / span) * pull;
    boat.y += ((to.y - q) / span) * pull;
    this.#shoulder(boat, dest, ships);
  }

  /**
   * All a side's boats sent to board a ship count as one vessel grappled with her, from the first iron that holds: there may be no room at her side for them all at once, so those still in them, waiting to go up,
   * are reckoned in with the boarders already on her deck (`ship.boarders`, hands by side; not those who'll only row the boats back), when it's asked who outnumbers whom (`muster`, and the boarders cut off in `#surrender`).
   */
  #countBoats(ships) {
    for (const s of ships) s.boarders = null;
    const bound = this.ops.filter((op) => op.boat && !op.fetch && !op.parole && !op.boat.returning && !op.boat.sunk && op.boat.state !== 'load' && heldAgainst(op.to, op.team));
    for (const op of bound) {
      if (!op.boat.iron && !op.company?.fast) continue;
      if (op.company) op.company.fast = true;
      const { to, team, boat } = op, n = boat.hands.length - (op.stay ? 0 : this.#rowersOf(boat).length);
      to.boarders ??= new Map();
      to.boarders.set(team, (to.boarders.get(team) ?? 0) + Math.max(0, n));
    }
  }

  /** Close by her place at `ship`'s side (`at`, `d` off), she's hauled in to it, and round to lie as she should there, along the side or bows on: whether she's made fast. */
  #haulIn(dt, boat, ship, at, d) {
    const v = ship.velocity, step = Math.min(d, BOATS.hauled * dt);
    boat.x += v.x * dt + ((at.x - boat.x) / (d || 1)) * step;
    boat.y += v.y * dt + ((at.y - boat.y) / (d || 1)) * step;
    // Her head the way the ship's lies, or right about, whichever is nearer.
    const bows = boat.place.k >= BOWS_ON, lie = at.heading - boat.heading;
    const off = bows ? Math.atan2(Math.sin(lie), Math.cos(lie)) : Math.atan(Math.tan(lie)), most = TRANSFER.boatTurn * dt;
    boat.heading += Math.max(-most, Math.min(most, off));
    boat.speed = Math.max(0, boat.speed - TRANSFER.boatAccel * dt);
    if (d - step > BOATS.handy || Math.abs(off) > most + 0.05) return false;
    boat.about = !bows && Math.cos(lie) < 0;
    boat.fast = true;
    return true;
  }

  /**
   * A boat under oars never goes through a ship: any hull but her goal's, `dest` (unless that's a battery), that she has run against, or that has come over her, puts her
   * aside to where its side ends, and no harm done to either.
   */
  #shoulder(boat, dest, ships) {
    const half = BOAT_PLAN.beam / 2;
    for (const s of ships) {
      if ((s === dest && !s.fort) || s.escaped || s.exploded || s.rafted) continue;
      const l = toLocal(s, boat.x, boat.y);
      const { stern, stem } = s.plan.lines;
      const [fore, aft] = [stem + half - l.x, l.x - stern + half];
      if (fore <= 0 || aft <= 0) continue;
      const wide = s.plan.halfWidth(Math.max(stern, Math.min(stem, l.x))) + half;
      const abeam = wide - Math.abs(l.y);
      if (abeam <= 0) continue;
      const out = Math.min(abeam, fore, aft);
      const at = out === abeam ? toWorld(s, l.x, (Math.sign(l.y) || 1) * wide) : toWorld(s, out === fore ? stem + half : stern - half, l.y);
      boat.x = at.x;
      boat.y = at.y;
    }
  }

  /**
   * The heading her cox steers for `want`, the way to her goal, with the island or the hulls of other ships (`hulls`) in the way: the nearest to it that
   * keeps open water ahead (`TERRAIN.boatLook`, `TRANSFER.boatAhead`), turning the same way round them as she began (`boat.skirt`)
   * until the way to her goal is open again. He looks no further ahead than her goal, if it's a beach she's to land on, `far` off (or for ships, than the middle of the one she's bound for, `d` off).
   */
  #skirt(boat, want, far = Infinity, hulls = [], d = Infinity) {
    let land = this.land;
    if (land?.far(boat.x, boat.y, TERRAIN.boatLook + TERRAIN.boatRoom)) land = null;
    const ahead = Math.min(TRANSFER.boatAhead, d);
    const room = BOAT_PLAN.beam / 2 + TRANSFER.boatClear;
    const near = hulls.filter((s) => Math.hypot(s.x - boat.x, s.y - boat.y) < s.plan.radius + room + ahead * 2);
    if (!land && !near.length) {
      boat.skirt = 0;
      return want;
    }
    const look = Math.min(TERRAIN.boatLook, far);
    // Beside a hull already (the ship she's put off from, say), it's enough that she comes no nearer to it.
    const gaps = near.map((s) => Math.min(room, nearestOnHull(s, boat.x, boat.y).d) * 0.95);
    const clear = (a) => near.every((s, k) => [0.2, 0.4, 0.6, 0.8, 1].every((f) => {
      const t = (ahead * f) / TRANSFER.boatSpeed, v = s.velocity; // (where she'll have got to by then)
      return nearestOnHull(s, boat.x + Math.cos(a) * ahead * f - v.x * t, boat.y + Math.sin(a) * ahead * f - v.y * t).d >= gaps[k];
    }));
    const wet = (a) => !land || [0.5, 1].every((f) => land.clearance(boat.x + Math.cos(a) * look * f, boat.y + Math.sin(a) * look * f) > (look < TERRAIN.boatLook ? 0 : TERRAIN.boatRoom));
    const open = (a) => wet(a) && clear(a);
    if (open(want)) {
      boat.skirt = 0;
      return want;
    }
    // The side she turns to: the one she's already rounding the shore by, else the nearer to her heading.
    const side = boat.skirt || (Math.sin(want - boat.heading) < 0 ? -1 : 1);
    const turns = [];
    for (let k = 1; k <= 11; k++) turns.push([side, k], [-side, k]);
    // Working along a ship's side to the end of it, she holds on the way she began, or she'd go to and fro there for ever.
    if (boat.skirt && near.length) turns.sort((p, q) => (q[0] === side) - (p[0] === side));
    for (const [sign, k] of turns) {
      const a = want + sign * k * (Math.PI / 12);
      if (open(a)) {
        boat.skirt = sign;
        return a;
      }
    }
    return want;
  }

  /**
   * The way in to a battery for a boat (or a ship, or wherever else `by` is): `x`, `y`, where she lands her people for it, or takes them off, and `course`, the points she pulls by to come there. One standing ashore she can't lie
   * alongside, so they go on from there on foot, by the `path` there is up to it (`Approach`, afoot.js); at one in the sea they step out onto it by its open back, or by a gap in its walls (`breach`). A boat keeps to the way she first took. Null for any ship.
   */
  #wayIn(fort, by) {
    if (!fort.fort) return null;
    if (by.landing?.fort === fort) return by.landing;
    const land = this.land;
    let way = null;
    if (land && land.height(fort.x, fort.y) > 0) {
      if (fort.approach?.land !== land) fort.approach = { land, to: new Approach(land.isles?.find((i) => i.height(fort.x, fort.y) > 0) ?? land, fort) };
      way = fort.approach.to.by(by);
    }
    way = { fort, course: [], path: null, ...(way ?? breach(fort, by)) };
    if (by instanceof Boat) by.landing = way;
    return way;
  }

  /**
   * The way a boat put over at `at` would take to battery `fort`, for showing her captain as he plans (as `#wayIn`): the `course` she pulls, where she lands her men, and their `path` on foot, if it stands ashore;
   * and the `others`, the same from wherever else a boat might land for it. Nothing's settled by asking.
   */
  wayTo(fort, { x, y }) {
    const way = this.#wayIn(fort, { x, y });
    return { ...way, others: way.path ? fort.approach.to.landings.filter((w) => Math.hypot(w.x - way.x, w.y - way.y) > 1) : [] };
  }

  /** At the shore (or the open back of a battery in the sea), for its people: as many as she'll hold get in, one after another, and she's away back with them. */
  #takeIn(op) {
    const { boat, fetch } = op;
    boat.speed = 0;
    const full = boat.hands.length >= BOATS.crew;
    const waiting = full ? [] : this.#party(fetch).filter((c) => !c.crossing);
    if (!waiting.length) {
      if (boat.hands.some((c) => c.crossing)) return;
      boat.returning = true;
      boat.landing = null;
      boat.state = 'row';
      return;
    }
    if (!fetch.ready || boat.clock > 0) return;
    const where = (c) => (c.afoot ? { x: c.afoot.x, y: c.afoot.y } : toWorld(fetch.from, c.x, c.y));
    const off = (c) => { const w = where(c); return Math.hypot(w.x - boat.x, w.y - boat.y); };
    const c = waiting.reduce((a, b) => (off(b) < off(a) ? b : a));
    const at = where(c);
    fetch.men = fetch.men.filter((o) => o !== c);
    if (fetch.march) fetch.march.men = fetch.march.men.filter((o) => o !== c);
    c.transfer = op;
    op.men.push(c);
    this.#leapIn(c, boat, at);
    boat.clock = BOATS.after;
  }

  /** Whether there are boats on the way for a battery's people (`op`, a 'fetch'), or more can be sent from the ship they're for; if not they go back into the battery. */
  #served(op, events) {
    if (this.ops.some((o) => o.fetch === op)) return true;
    const { from, to } = op, left = this.#party(op);
    if (to.alive && to.side === op.team && to.boats > 0) {
      this.#sendFor(op, Math.min(to.boats, Math.ceil(left.length / (BOATS.crew - BOATS.rowers))));
      if (this.ops.some((o) => o.fetch === op)) return true;
    }
    events.push({ type: 'noBoat', ship: from, x: from.x, y: from.y });
    op.ready = false;
    if (op.march) {
      op.mode = 'foot';
      this.#turnBack(op, left);
    } else this.#callOff(op);
    return false;
  }

  /** The boat is at `dest`: her party go up it, to join her or to fight for her, or land to go up to a battery; or, back with her own ship (or another friend, if she's lost), all in her. */
  #arrive(op, dest, events) {
    const { boat } = op;
    if (op.fetch && !boat.returning) {
      boat.state = 'take';
      return;
    }
    const rowers = this.#rowersOf(boat);
    if (boat.returning) {
      // (Going back again for the rest of a battery's people, she keeps her rowers.)
      const again = op.fetch && dest === boat.mother && this.#moreThan(op) && boat.floodFrac < BOATS.bailAt;
      const up = again ? boat.hands.filter((c) => !rowers.includes(c)) : boat.hands;
      const fetched = op.fetch && !dest.fort ? up.filter((c) => !rowers.includes(c)).length : 0;
      if (fetched) events.push({ type: 'transferred', ship: dest, from: op.fetch.from, count: fetched, taken: false, boarding: false, x: boat.x, y: boat.y });
      if (dest.fort) this.#land(op, dest, up, events);
      else this.#goUp(op, dest, up, { joins: true });
      return;
    }
    // With no ship of theirs to go back to, or one they're leaving for good, the rowers go too.
    // Sent on to a friend who has room for the boat herself, and berths for everyone in her, they all stay with her.
    const keeps = op.stow && dest.alive && !dest.fort && dest.side === op.team && this.roomForBoats(dest, [boat]) > 0
      && boat.hands.filter((c) => c.home !== dest).length <= this.berthsFree(dest);
    if (keeps) boat.stowing = dest;
    const all = keeps || op.stay || this.#haven(op) !== boat.mother;
    let going = all ? boat.hands : boat.hands.filter((c) => !rowers.includes(c));
    // A consort with too few berths free takes those she has room for (her own people have theirs); the rest go back.
    if (dest.alive && !heldAgainst(dest, op.team)) {
      const stay = going.filter((c) => c.home !== dest).slice(this.berthsFree(dest));
      if (stay.length) {
        going = going.filter((c) => !stay.includes(c));
        events.push({ type: 'noBerths', ship: dest, boat, count: stay.length, x: boat.x, y: boat.y });
      }
    }
    if (dest.fort) this.#land(op, dest, going, events);
    else this.#goUp(op, dest, going, { transfer: op });
  }

  /** Whether a battery's people are still waiting for more boats than are on their way to them, without this one (`op`'s). */
  #moreThan(op) {
    let left = this.#party(op.fetch).length;
    for (const o of this.ops) if (o !== op && o.fetch === op.fetch && !o.boat?.returning) left -= BOATS.crew - (o.boat?.hands.length ?? BOATS.rowers);
    return left > 0;
  }

  /** `men` of a boat's go up the side of `ship`, one after another, each from where he is in her: to land as `then` has it (a `transfer`'s, or one who `joins`). */
  #goUp(op, ship, men, then) {
    const { boat } = op;
    const from = new Map(men.map((c) => [c, { x: c.x, y: c.y }]));
    men.forEach((c, i) => {
      const w = toWorld(boat, from.get(c).x, from.get(c).y), near = nearestOnHull(ship, w.x, w.y), at = toLocal(ship, near.x, near.y);
      // He leaps from her side, where it's nearest the ship's.
      const p0 = toLocal(boat, near.x, near.y), rail = { x: Math.max(-5, Math.min(5.8, p0.x)), y: Math.max(-1, Math.min(1, p0.y)) };
      boat.leave(c);
      this.#goOver(c, ship, Object.assign(this.#leap(rail, boat, ship, at), then, { t: -i * BOATS.after }));
      c.crossing.home = false;
      if (then.transfer) {
        c.aboard = ship.board;
        c.task = { key: `tr${op.id}`, job: 'transfer', x: c.crossing.land.x, y: c.crossing.land.y, target: null, duty: 'transfer' };
        c.job = 'transfer';
      } else {
        c.transfer = null;
      }
    });
    boat.state = 'up';
    boat.clock = men.length ? (men.length - 1) * BOATS.after + GRAPPLE.jumpTime + 0.1 : 0;
  }

  /** `men` of a boat's get out of her where there's a way in to battery `fort`: up the shore on foot, or straight onto it, if it stands in the sea. */
  #land(op, fort, men, events) {
    const { boat } = op, way = this.#wayIn(fort, boat);
    if (!men.length) {
      this.#leftAt(op, fort, events);
      return;
    }
    if (!way?.path) {
      this.#goUp(op, fort, men, { transfer: op });
      boat.speed = 0;
      return;
    }
    const at = toWorld(boat, BOAT_PLAN.lines.stem * 0.6, 0);
    for (const c of men) boat.leave(c);
    op.men = op.men.filter((c) => !men.includes(c));
    const party = { id: opId++, team: op.team, from: op.from, to: fort, men, mode: 'foot', t: 0, spot: null, boat: null, landed: 0, held: fort.side, parole: op.parole, shore: true };
    for (const c of men) c.transfer = party;
    this.ops.push(party);
    this.#march(party, men, at, way.path, 'storm');
    this.#leftAt(op, fort, events);
  }

  /** Those going up from her at `ship` have gone: home again, she's hoisted in; or with her rowers left in her she's away back, or off for another load. */
  #leftAt(op, ship, events) {
    const { boat } = op;
    const here = boat.place ? toLocal(ship, boat.x, boat.y) : null;
    if (!boat.hands.length) {
      const left = [...boat.men];
      for (const d of left) this.#layOut(d, boat, ship, here);
      boat.sunk = true; // (out of the water, or cast adrift: nobody's any more)
      const ours = !ship.fort && ship.alive && ship.side === op.team;
      const home = ours && (ship === boat.mother || ship.boatsLost > 0); // (another's, in place of one she has lost)
      if (home) ship.boats++;
      if (ship !== boat.mother || !home) boat.mother.boatsLost++;
      if (home && ship !== boat.mother) ship.boatsLost--;
      if (boat.returning || op.calledOff) events.push({ type: 'boatHome', ship, boat, hoisted: home, x: boat.x, y: boat.y });
      this.#drop(op);
      return;
    }
    const again = boat.returning && op.fetch;
    if (boat.fast) this.#shoveOff(op, events);
    Object.assign(boat, { state: 'row', place: null, landing: null, returning: !again });
    if (again) {
      // For the same place they're waiting at, by the way there is to it from here, if that comes out there.
      const way = op.fetch.shoreAt, fresh = this.#wayIn(op.fetch.from, { x: boat.x, y: boat.y });
      boat.landing = { ...way, course: Math.hypot(fresh.x - way.x, fresh.y - way.y) < 12 ? fresh.course : [] };
    }
  }

  /** One fallen in a boat is lifted onto the deck of the friend she's come to, for her surgeons to see to; anywhere else he goes with the boat. */
  #layOut(d, boat, ship, at) {
    boat.leave(d);
    d.transfer = null;
    if (ship.fort || ship.side !== d.team || !at) {
      d.gone = true;
      return;
    }
    const p = ship.plan.spot(at.x + rand(-3, 3), at.y, 1.2);
    Object.assign(d, { aboard: d.home === ship ? null : ship.board, x: p.x, y: p.y });
  }

  /** She's gone: stove in and filled, or with nobody left alive in her. Any who are take to a raft (`adrift`: she's only given up, with nowhere to go, and is the raft herself). Her ship is a boat the fewer. */
  #lose(boat, events, adrift = false) {
    const left = boat.hands;
    boat.sunk = true;
    boat.mother.boatsLost++;
    for (const c of [...boat.men]) {
      boat.leave(c);
      c.crossing = null;
      if (!c.alive) Object.assign(c, { gone: true, transfer: null }); // lost with her, not lying on any deck
    }
    if (!adrift) events.push({ type: 'boatSunk', boat, count: left.length, x: boat.x, y: boat.y });
    if (left.length) this.#raftAt(boat.x, boat.y, boat.velocity.x * 0.2, boat.velocity.y * 0.2, left, events);
    // (Any of her party who hadn't got down to her yet go back to their work.)
    for (const c of this.#party(boat.op)) if (!c.crossing) this.#standDown(c);
    this.#drop(boat.op);
  }

  /**
   * Men of `op`'s party set out on foot from about `at`, in a huddle, `TRANSFER.abreast` of them in a rank, by the points of `path`: `then` says what for, `storm` (into the battery they've come for, friend or foe, each as he comes up to it) or
   * `embark` (into a boat, from a battery of their own, once they've all gathered along the end of it). `out`: they set out from inside the battery they're leaving. Where each has got to is his `c.afoot`, as with the people of one that's to be blown up (`#runClear`), and they're a raft in all but name, too.
   */
  #march(op, men, at, path, then, out = then === 'embark') {
    const r = { id: raftId++, ...at, vx: 0, vy: 0, men, age: 0, from: op.from, ashore: true, march: then };
    men.forEach((c, k) => {
      const by = this.#fileOn(path, k, then);
      const start = out ? toWorld(op.from, c.x, c.y) : { x: at.x + rand(-1.2, 1.2), y: at.y + rand(-1.2, 1.2) };
      c.afoot = { ...start, by, to: by.shift(), wait: Math.floor(k / TRANSFER.abreast) * TRANSFER.ashore };
      Object.assign(c, { raft: r, aboard: null, goal: null, nudge: null, task: null, crossing: null, job: 'transfer' });
    });
    op.march = r;
    this.rafts.push(r);
  }

  /** The way by the points of `path` for the `k`th man of a party on foot, in his own place in the rank: to the end of it, or, to gather there (`embark`), his place along it. */
  #fileOn(path, k, then) {
    const off = ((k % TRANSFER.abreast) - (TRANSFER.abreast - 1) / 2) * TRANSFER.elbow;
    const by = besides(this.land, path, off * rand(0.8, 1.2));
    return then === 'embark' ? [...by.slice(0, -1), ...fileUp(path, 0.4 + Math.floor(k / TRANSFER.abreast) * 1.2, off * 0.7).slice(-1)] : by;
  }

  /** A party on foot with nothing left to go to turns back for the battery it left, or the nearest of its side it can walk to; with none, it stops where it is. */
  #turnBack(op, men) {
    const r = op.march;
    const off = (o) => (o === op.from ? 0 : Math.hypot(o.x - r.x, o.y - r.y));
    const back = (this.#ships ?? []).filter((o) => o.fort && o.alive && o.side === op.team && o !== op.to).sort((p, q) => off(p) - off(q)).map((o) => [o, walkTo(o, r)]).find(([, w]) => w);
    if (!back) {
      for (const c of men) Object.assign(c, { transfer: null, afoot: { ...c.afoot, to: null } });
      r.march = null;
      this.#drop(op);
      return;
    }
    r.march = 'storm';
    [op.to] = back;
    op.held = op.to.side;
    men.forEach((c, k) => {
      const by = this.#fileOn(back[1].path, k, 'storm');
      Object.assign(c.afoot, { by, to: by.shift(), wait: 0 });
    });
  }

  /**
   * A party on the march: each man goes in at the battery as he comes up to it, waiting for nobody; or, on their way off in boats, they gather down by the water.
   */
  #marching(op, men, events) {
    const r = op.march;
    r.x = men.reduce((s, c) => s + c.afoot.x, 0) / men.length;
    r.y = men.reduce((s, c) => s + c.afoot.y, 0) / men.length;
    if (r.march === 'embark') {
      // Down by the water, they wait for the boats to come in for them.
      if (!this.#served(op, events)) return;
      op.ready = !men.some((c) => c.afoot.to);
      return;
    }
    if (!this.#bound(op)) {
      this.#turnBack(op, men);
      return;
    }
    const { to } = op;
    const there = men.filter((c) => !c.afoot.to);
    if (!there.length) return;
    r.men = r.men.filter((c) => !there.includes(c));
    if (there.length === men.length) {
      op.march = null;
      this.rafts.splice(this.rafts.indexOf(r), 1);
    }
    const { stern } = to.plan.lines;
    const from = there.map((c) => toLocal(to, c.afoot.x, c.afoot.y));
    there.forEach((c, k) => {
      const i = op.landed + k;
      const p = to.plan.spot(stern + 1 + (Math.floor(i / 6) % 4) * 0.9, ((i % 6) - 2.5) * 1.1, 0.6);
      Object.assign(c, { raft: null, afoot: null, x: p.x, y: p.y, aboard: c.home === to ? null : to.board });
    });
    this.#landed(op, there, events);
    // The last few paces, over the back of it.
    there.forEach((c, i) => {
      if (!c.alive || c.prisoner || c.raft) return;
      const { x: x0, y: y0 } = from[i];
      c.crossing = { rope: false, run: true, beach: true, t: 0, from: to, to, x0, y0, x1: c.x, y1: c.y, look: { x: c.x, y: c.y } };
      c.x = x0;
      c.y = y0;
    });
  }

  /**
   * The people of a battery with enemies coming up to it on foot all turn to the back of it, as to repel boarders, and ply their muskets at them (`Combat.#muskets`).
   */
  #standTo() {
    for (const op of this.ops) {
      const s = op.to;
      if (op.march?.march !== 'storm' || !s.alive || !heldAgainst(s, op.team) || s.melee.repel || s.board.fleeing) continue;
      if (Math.hypot(op.march.x - s.x, op.march.y - s.y) > MUSKET.range) continue;
      s.melee.repel = s.plan.spot(s.plan.lines.stern, 0, 0.6);
    }
    // ...and a ship's, to boats with their irons in her, as to a ship grappled with her.
    for (const { iron } of this.boats) {
      const s = iron?.b;
      if (s?.alive && !s.neutral && !s.activeOrders.board) s.melee.repel ??= s.plan.spot(iron.lb.x, iron.lb.y, 0.6);
    }
  }

  /** A musket ball fired from a point of the map along (`dx`, `dy`) by `m`, at a man on foot `dist` off: whom it strikes, the first of them it comes near, and what comes of it. */
  musketAfoot({ x, y, dx, dy, dist, level, by }) {
    let hit = null, near = dist + 4;
    for (const r of this.rafts) {
      if (!level || !r.march) continue;
      for (const c of r.men) {
        if (!c.alive || !c.afoot) continue;
        const t = (c.afoot.x - x) * dx + (c.afoot.y - y) * dy;
        if (t > 0 && t < near && Math.abs((c.afoot.x - x) * dy - (c.afoot.y - y) * dx) < MUSKET.hitRadius) { hit = c; near = t; }
      }
    }
    const killed = hit && Math.random() < MUSKET.killChance ? 1 : 0;
    if (killed) {
      if (by.team !== hit.team) by.kills++;
      Object.assign(hit, { alive: false, gone: true, deadFor: 0 });
      this.slain.push({ c: hit, x: hit.afoot.x, y: hit.afoot.y });
    }
    return { killed, hit: !!hit, of: hit?.home ?? null };
  }

  /** Is the boat at her side: within `margin` of her hull (as a raft is picked up)? */
  #touching(s, boat, margin) {
    const l = toLocal(s, boat.x, boat.y);
    return Math.abs(l.x - midOf(s)) <= s.plan.length / 2 + margin && Math.abs(l.y) <= s.plan.beam / 2 + margin;
  }

  /**
   * Where a boat pulls back to: the
   * ship she belongs to, if she's still her side's and fighting, else the
   * nearest of her side afloat and fighting (never one that has struck), or with no ship left, its nearest battery.
   */
  #haven(op) {
    const { boat } = op, own = boat.mother;
    if (!own.sinking && own.alive && own.side === op.team) return own;
    let best = null;
    for (const s of this.#ships ?? []) {
      if (!s.alive || s.side !== op.team || s.board.condemned) continue;
      const off = Math.hypot(s.x - boat.x, s.y - boat.y) + (s.fort ? 1e4 : 0);
      if (!best || off < best.off) best = { s, off };
    }
    return best?.s ?? null;
  }

  /**
   * Men of a party set foot on the deck they were sent to (their x, y already
   * in her frame). On a ship of their own side they join her crew (one of
   * theirs that struck while they swung across stays struck: her colours,
   * once down, stay down). On an enemy that has struck they take possession
   * of her, and her people, however many, go below as prisoners. On an enemy
   * still fighting, or a ship the enemy holds, they board her and fight for her
   * as any boarders do (and, cut off from their own ship, yield if they're too
   * few against her people).
   */
  #landed(op, men, events) {
    const to = op.to;
    const team = op.team;
    for (const c of men) {
      c.transfer = null;
      c.crossing = null;
      c.goal = null;
      c.nudge = null;
    }
    op.landed += men.length;
    let taken = false;
    const boarding = heldAgainst(to, team);
    if (op.parole && boarding) {
      // Off a ship that has struck, and the friend they were crossing to carried under their feet: they can't fight for her.
      for (const c of men) this.#takePrisoner(Object.assign(c, { aboard: to.board }));
    } else if ((to.alive && !boarding) || (to.surrendered && to.team === team)) {
      for (const c of men) {
        this.#enlist(c, to);
        this.#standDown(c);
      }
    } else if (boarding) {
      // Held by the enemy (her own people, or a prize crew): they board her and fight for her, as boarders do.
      if (!to.neutral && op.from) op.from.shown = true;
      for (const c of men) {
        c.aboard = c.home === to ? null : to.board;
        c.job = 'board';
        c.task = { key: 'aboard', job: 'board', x: c.x, y: c.y, target: null, duty: 'marines' };
        c.pressOn = !!op.boat; // (sent to board her: that's their order, whatever those of his ship are)
      }
    } else {
      // Struck to nobody (or a prize of their own side): theirs.
      for (const c of men) {
        c.aboard = c.home === to ? null : to.board;
        c.job = 'prize';
        c.task = { key: 'aboard', job: 'prize', x: c.x, y: c.y, target: null, duty: 'marines' };
      }
      if (to.surrendered) {
        taken = true;
        const by = op.from.side === team ? op.from : (this.#ships ?? []).find((s) => s.alive && s.side === team) ?? op.from;
        this.#capture(to, by, events);
      }
    }
    if (!this.#party(op).some((c) => !op.boat || c.crossing?.transfer === op)) {
      const w = toWorld(to, 0, 0);
      events.push({ type: 'transferred', ship: to, from: op.from, count: op.landed, taken, boarding, x: w.x, y: w.y });
      if (!op.boat) this.#drop(op);
    }
  }

  /** Is there ground a man could be laid on at a point ashore? */
  ashoreAt(x, y) {
    const { land } = this;
    return !!land && (land.isles ?? [land]).some((i) => i.survey && footing(i.survey, x - i.dx, y - i.dy) !== null);
  }

  /** A man's been brought round on the deck of `s`: if she's been taken from his side meanwhile he's a prisoner; if she's only a friend's he goes home, if there's a way, and if there isn't he's one of her hands, whether she has a berth for him or not. */
  wake(c, s) {
    if (s.side && s.side !== c.team) this.#takePrisoner(c);
    if (!c.aboard || c.team !== s.team || !s.alive) return;
    if (c.home.alive && c.home.side === c.team && this.#next(s, (o) => o === c.home)) {
      c.job = 'board';
      c.task = { key: 'aboard', job: 'board', x: c.x, y: c.y, target: null, duty: 'marines' };
    } else {
      this.#enlist(c, s);
      this.#standDown(c);
    }
  }

  /** A man told off to cross goes back to work aboard the ship he's on. */
  #standDown(c) {
    c.transfer = null;
    c.task = null;
    c.goal = null;
    c.nudge = null;
    c.job = 'idle';
  }

  /** A party's work is done (or come to nothing): forget it, and its boat. */
  #drop(op) {
    const i = this.ops.indexOf(op);
    if (i >= 0) this.ops.splice(i, 1);
    for (const c of op.men) if (c.transfer === op && !(c.alive && c.crossing)) c.transfer = null; // (one killed and brought round is nobody's party any more; one on his way up her side goes on)
    if (op.boat) {
      const k = this.boats.indexOf(op.boat);
      if (k >= 0) this.boats.splice(k, 1);
    }
  }

  /**
   * A ball strikes a boat, by the rules of any ship's hull (`shot`, as `Shipboard.shotHit` has it): it may hole her, or
   * kill men in her. A shell coming down in her (`shell`) leaves nothing of her to save. Returns what it did, and whether she's `sunk` by it there and then.
   */
  boatHit(boat, shot, events, shell = false) {
    const res = shell ? boat.board.shellHit(shot) : boat.board.shotHit(shot);
    if (shell || !boat.alive) this.#lose(boat, events);
    return { ...res, sunk: boat.sunk };
  }

  // ---------------------------------------------------------------- rafts

  /**
   * A ship going down: her people, and any boarders on her deck, make for the ships of their own side grappled with her
   * (`#shelter`); all the rest standing on her deck get away on a raft. Prisoners in her hold go down with her.
   */
  #abandonShips(ships, events) {
    for (const s of ships) {
      if (!s.sinking || s.rafted) continue;
      s.rafted = true;
      this.abandon(s, ships, events, s.scuttled);
    }
  }

  /**
   * Everyone standing on her deck leaves her: for a friend grappled with her, as far as there are berths, and the rest
   * on a raft. The prisoners in her hold go down with her, unless they're `freed`: scuttling her, her captain sees to it.
   */
  abandon(s, ships, events, freed = false) {
    const o = nearestTo(s, ships); // the raft is put over on the side away from the nearest ship afloat
    const swimmers = this.#shelter(s, events);
    for (const c of s.board.prisoners) {
      if (freed) {
        swimmers.push(c);
        continue;
      }
      c.alive = false;
      c.deadFor = 0;
    }
    if (freed) this.fights = this.fights.filter((f) => f.deck !== s); // nobody fights on over a wreck
    this.#launch(s, swimmers, o, events);
  }

  /**
   * `s` is going down among ships grappled with her, and her people look to their friends there (either side's do). Boarders
   * from one of them go home. The rest sign on with the nearest fighting on their side, as many as she has berths for, then the
   * next nearest, and so on. Those of hers on a friend's deck already join her where they stand; those on an enemy's
   * fight on there, and are the nearest friend's men from now on, if she has berths left when the others are in. Returns the men left
   * on her deck with nowhere to go but a raft.
   */
  #shelter(s, events) {
    const group = groupOf(s).filter((o) => o !== s && !o.sinking && !o.escaped);
    const friends = (team, from) => group.filter((o) => o.alive && o.side === team && !o.board.condemned)
      .map((to) => ({ to, gap: hullGap(from, to) })).sort((a, b) => a.gap.dist - b.gap.dist);
    const swam = new Map(); // each ship made for -> who swims to her, and from where on the deck he goes
    const gone = new Map(); // ...and how many go to her in all
    const ways = new Map(); // ...and how she lies from here
    const go = (c, to) => {
      const way = ways.get(to) ?? { gap: hullGap(s, to) };
      way.open ??= way.gap.dist <= GRAPPLE.cross && !group.some((o) => o !== to && lies(o, way.gap.pa, way.gap.pb));
      ways.set(to, way);
      const from = { c, x: c.x, y: c.y };
      if (this.#quit(c, s, to, way)) swam.set(to, [...(swam.get(to) ?? []), from]);
      gone.set(to, (gone.get(to) ?? 0) + 1);
    };
    let left = [];
    for (const c of s.board.onDeck().filter(standing)) {
      if (c.home !== s && group.includes(c.home) && (this.crossable(s, c.home) || c.home.side === c.team)) go(c, c.home);
      else left.push(c);
    }
    // Hers on a friend's deck already are at home there, and have a berth.
    const away = s.board.crew.filter((c) => standing(c) && c.aboard && c.aboard !== s.board && !c.transfer && c.job !== 'prize');
    const abroad = [];
    for (const c of away) {
      const deck = this.shipOf(c.aboard);
      if (!deck || deck.sinking) continue;
      if (deck.side !== c.team) {
        abroad.push({ c, deck });
      } else if (deck.alive) {
        this.#enlist(c, deck);
        c.task = null;
        c.goal = null;
        c.job = 'idle';
        if (c.crossing) Object.assign(c.crossing, { home: true, joins: true });
      }
    }
    for (const team of new Set(left.map((c) => c.team))) {
      for (const { to, gap } of friends(team, s)) {
        const off = (c) => (c.captain ? -1e3 : 0) + Math.hypot(c.x - gap.la.x, c.y - gap.la.y); // (her captain sure of a berth)
        const men = left.filter((c) => c.team === team).sort((a, b) => off(a) - off(b)).slice(0, this.berthsFree(to));
        for (const c of men) {
          this.#signOn(c, to);
          go(c, to);
        }
        left = left.filter((c) => !men.includes(c));
      }
    }
    for (const { c, deck } of abroad) {
      const to = friends(c.team, deck).find((f) => this.berthsFree(f.to) > 0)?.to;
      if (!to) continue;
      this.#signOn(c, to);
      c.pressOn = true;
    }
    for (const [to, count] of gone) {
      to.board.assignTimer = 0;
      events.push({ type: 'sheltered', ship: s, to, count, swam: swam.get(to) ?? [], x: s.x, y: s.y });
    }
    return left;
  }

  /**
   * A man leaves `s`, going down, for `to`, whose crew he's one of: by the rail where she lies nearest and over at a leap, or
   * hauled on a line, if the way's `open` and he can get there before the sea does; else over the side, and he swims. Returns whether he swims.
   */
  #quit(c, s, to, { gap, open }) {
    c.transfer = null;
    c.fight = null;
    if (c.crossing?.swim) {
      // In the water already, making for `s`: he turns for the other.
      Object.assign(c.crossing, { to, way: null, hold: null });
      return true;
    }
    const along = rand(-4, 4); // spread along the rail, not all at one spot
    const rail = s.plan.spot(gap.la.x + along, gap.la.y, 0.6);
    if (open && Math.hypot(rail.x - c.x, rail.y - c.y) <= TRANSFER.dash * TRANSFER.leaveBy) {
      this.#goOver(c, to, { run: true, t: -rand(0, 0.8), from: s, to, x0: c.x, y0: c.y, x1: rail.x, y1: rail.y, joins: true });
      return false;
    }
    const land = to.plan.spot(gap.lb.x + along, gap.lb.y, 0.6); // where he'll be got aboard
    const p = s.plan.spot(c.x, c.y, 0.4);
    const side = leapSide(s, p, this.#ships, c.id);
    const wait = rand(0, TRANSFER.overWithin);
    const ready = wait + Math.abs(side * s.plan.halfWidth(p.x) - p.y) / TRANSFER.toRail + TRANSFER.air;
    this.#goOver(c, to, { swim: true, t: -ready, wait, side, lx: p.x, from: s, to, x0: land.x, y0: land.y, joins: true });
    return true;
  }

  /** Her captain's order to scuttle her (her sea cocks opened: she fills in moments) or to burn her. */
  #destroy(s, events) {
    const how = s.activeOrders.burn || s.fort ? 'burn' : 'scuttle'; // there's no sinking a battery
    s.activeOrders.burn = s.activeOrders.scuttle = false;
    if (how === 'burn' && s.settled) return; // she lies awash: there's no burning her
    if (how === 'burn') s.board.setAlight();
    else {
      s.scuttled = true;
      s.board.opened = true;
    }
    events.push({ type: how === 'burn' ? 'setAlight' : 'scuttling', ship: s, x: s.x, y: s.y });
  }

  /**
   * She blows up: every line on her parts, everyone in her hold is lost, and of the people on her deck (whoever they
   * are) only `BLAST.survivors` of them live, on a raft, and nobody still inside a battery. Returns how many were killed and how many saved.
   */
  blowUp(s, ships, events) {
    for (const link of this.linksOf(s)) this.#castOff(link, events);
    const aboard = [...s.board.onDeck().filter(standing), ...s.board.prisoners];
    const deck = aboard.filter((c) => !c.prisoner);
    for (const f of this.fights) if (f.deck === s) for (const c of f.sides.flat()) c.fight = null;
    this.fights = this.fights.filter((f) => f.deck !== s);
    const n = s.fort ? 0 : Math.floor(deck.length * BLAST.survivors + Math.random()); // nobody lives through it inside a battery's walls
    const saved = new Set([...deck].sort(() => Math.random() - 0.5).slice(0, n));
    for (const c of aboard) {
      if (saved.has(c)) continue;
      Object.assign(c, { alive: false, gone: true, deadFor: 0, task: null, goal: null, crossing: null, fight: null, transfer: null, job: 'dead' });
    }
    for (const c of s.board.onDeck()) if (!saved.has(c)) c.gone = true;
    this.#launch(s, [...saved], nearestTo(s, ships), events);
    for (const op of [...this.ops]) if (op.mode !== 'boat' && !this.#party(op).length) this.#drop(op);
    return { killed: aboard.length - saved.size, saved: saved.size };
  }

  /** Men in the boats near a ship blown up: each takes his chance, `chance(x, y)` for the place he's at. A boat left with nobody is lost. */
  blastBoats(chance, events) {
    for (const boat of [...this.boats]) {
      if (boat.sunk) continue;
      const p = chance(boat.x, boat.y);
      if (!p) continue;
      let killed = 0;
      for (const c of boat.hands) {
        if (Math.random() >= p) continue;
        boat.leave(c);
        Object.assign(c, { alive: false, gone: true, deadFor: 0, crossing: null }); // lost in the sea, not lying on any deck
        killed++;
      }
      if (killed) events.push({ type: 'felled', ship: null, boat, killed, x: boat.x, y: boat.y });
      if (!boat.alive && boat.state !== 'load') this.#lose(boat, events);
    }
  }

  /**
   * The people of a battery about to be blown up run for it (`Shipboard.fleeing`): each man, once he's out by its open
   * back, makes over the ground behind for his own place in the crowd that gathers a safe way off (a raft in all but
   * name, `ashore`). Where he's got to is `c.afoot`: `x`, `y` in the world, and `to`, his place.
   */
  #runClear(dt, ships) {
    for (const s of ships) {
      if (!s.fort || !s.alive || !s.board.fleeing) continue;
      for (const c of s.board.crew) {
        if (!standing(c) || c.aboard || c.crossing || c.fight || c.job !== 'flee' || !c.atPost) continue;
        let r = this.rafts.find((o) => o.ashore && o.from === s);
        if (!r) {
          r = { id: raftId++, ...(this.#wayOut(s, ships) ?? this.#safeGround(s, ships)), vx: 0, vy: 0, men: [], age: 0, from: s, ashore: true };
          this.rafts.push(r);
          if (r.by) s.board.train = FORT.train; // (some have the length of the yard to run, so it's laid the longer)
        }
        // They stand in loose rows, across the way they came, the first out in the middle.
        const k = r.men.length;
        const file = Math.ceil((k % 8) / 2) * (k % 2 ? 1 : -1) * 2 + rand(-0.5, 0.5);
        const row = Math.floor(k / 8) * 2.1 + rand(-0.6, 0.6);
        const [cs, sn] = [Math.cos(r.way), Math.sin(r.way)];
        if (r.by) {
          // Out by the gate and down the way from it, to stand along the end of that two abreast, the first out furthest on.
          c.afoot = { ...toWorld(s, c.x, c.y), by: [...r.by.slice(0, -1), alongBack(r.by, Math.floor(k / 2) * 1.8, (k % 2 ? 1 : -1) * 0.8)] };
          c.afoot.to = c.afoot.by.shift();
        } else c.afoot = { ...toWorld(s, c.x, c.y), to: { x: r.x + cs * row - sn * file, y: r.y + sn * row + cs * file } };
        Object.assign(c, { raft: r, transfer: null, goal: null, task: null });
        r.men.push(c);
      }
    }
    for (const r of this.rafts) {
      if (!r.ashore) continue;
      for (const c of r.men) {
        const a = c.afoot;
        if (!a?.to) continue;
        if (a.wait > 0) {
          a.wait -= dt;
          continue;
        }
        const dx = a.to.x - a.x;
        const dy = a.to.y - a.y;
        const d = Math.hypot(dx, dy);
        const step = FORT.run * fitness(c) * dt;
        a.way = Math.atan2(dy, dx);
        if (d > step) Object.assign(a, { x: a.x + (dx / d) * step, y: a.y + (dy / d) * step });
        else Object.assign(a, { x: a.to.x, y: a.to.y, to: a.by?.shift() ?? null });
      }
    }
  }

  /** The way out of the fort that battery `s` is the front of (`Plinth`), as the points `by` which its people run, with where that brings them (`x`, `y`) and which `way`; or null, with none, or a ship lying in the way. */
  #wayOut(s, ships) {
    const fort = this.land?.fortAt?.(s.x, s.y);
    if (!fort || !fort.out.length) return null;
    const by = fort.out.map(([x, y]) => ({ x: x + this.land.dx, y: y + this.land.dy })), end = by.at(-1), from = by.at(-2);
    if (ships.some((o) => o !== s && !o.sinking && !o.escaped && Math.hypot(o.x - end.x, o.y - end.y) < o.plan.radius + RAFT.pickup + 8)) return null;
    return { ...end, way: Math.atan2(end.y - from.y, end.x - from.x), by };
  }

  /** Where the people of battery `s` run to (`x`, `y`), and which `way`: straight out behind it, or as near that as keeps them clear of every ship. */
  #safeGround(s, ships) {
    const back = toWorld(s, s.plan.lines.stern, 0);
    const at = (off) => {
      const way = s.heading + Math.PI + off;
      return { x: back.x + Math.cos(way) * FORT.safe, y: back.y + Math.sin(way) * FORT.safe, way };
    };
    const clear = (p) => edgeGap(p.x, p.y) > 6
      && !ships.some((o) => o !== s && !o.sinking && !o.escaped && Math.hypot(o.x - p.x, o.y - p.y) < o.plan.radius + RAFT.pickup + 8);
    return [0, 0.5, -0.5, 1, -1].map(at).find(clear) ?? at(0);
  }

  /** Men on foot near battery `s` as it blows up, not yet far enough off: each takes his chance, as in `blastBoats`; and how many got clear is told. */
  blastAfoot(s, chance, events) {
    for (const r of this.rafts) {
      if (!r.ashore) continue;
      let killed = 0;
      for (const c of r.men) {
        const p = c.alive && c.afoot ? chance(c.afoot.x, c.afoot.y) : 0;
        if (!p || Math.random() >= p) continue;
        Object.assign(c, { alive: false, gone: true, deadFor: 0 });
        killed++;
      }
      if (killed) events.push({ type: 'felled', ship: r.from, by: s, killed, x: r.x, y: r.y });
      r.men = r.men.filter((c) => c.alive);
      if (r.from === s && r.men.length) events.push({ type: 'raft', ship: s, raft: r, count: r.men.length, x: r.x, y: r.y });
    }
  }

  /** Put men on a raft off the quarter of `ship`, on the side away from `away`. */
  #launch(ship, men, away, events) {
    if (!men.length) return;
    if (ship.fort) {
      // Off a battery there's no going to sea: they stand about behind it.
      const at = toWorld(ship, -ship.plan.length * 0.3, 0);
      this.#raftAt(at.x, at.y, 0, 0, men, events, ship);
      return;
    }
    const side = away ? (toLocal(ship, away.x, away.y).y >= 0 ? -1 : 1) : 1;
    const at = toWorld(ship, -ship.plan.length * 0.35, side * (ship.plan.beam / 2 + 4));
    const v = ship.velocity;
    this.#raftAt(at.x, at.y, v.x * 0.3, v.y * 0.3, men, events, ship);
  }

  /** Men in the water at (x, y), drifting at (vx, vy), clamber onto a raft. */
  #raftAt(x, y, vx, vy, men, events, ship = null) {
    const raft = { id: raftId++, x, y, vx, vy, men, age: 0, from: ship ?? men[0]?.home, ashore: !!ship?.fort }; // `ashore`: on their feet by a battery, no raft under them; `from`: the ship they came off (a boat lost: the ship they sailed in)
    for (const c of men) {
      c.raft = raft;
      c.aboard = null;
      c.prisoner = false;
      c.transfer = null;
      c.fight = null;
      c.crossing = null;
      c.goal = null;
      c.task = null;
    }
    this.rafts.push(raft);
    events.push({ type: 'raft', ship, raft, count: men.length, x, y });
  }

  /**
   * Rafts drift to a stop, and are picked up by the first ship to come
   * alongside: her own men go back to work, men of her side from a ship lost
   * join her crew as long as she has berths free for them (the rest
   * stay on the raft, till there's room in her or another comes for them), and the
   * enemy go into her hold as prisoners.
   */
  #drift(dt, ships, events) {
    for (let i = this.rafts.length - 1; i >= 0; i--) {
      const r = this.rafts[i];
      r.age += dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      // Fetched up on the shore or a rock, or come to the map's edge, she lies there.
      if (edgeGap(r.x, r.y) < 0 || (this.land && !this.land.far(r.x, r.y) && this.land.clearance(r.x, r.y) < 1)) {
        r.x -= r.vx * dt;
        r.y -= r.vy * dt;
        r.vx = r.vy = 0;
      }
      const k = Math.exp(-RAFT.drift * dt);
      r.vx *= k;
      r.vy *= k;
      r.men = r.men.filter((c) => c.alive);
      if (!r.men.length) {
        this.rafts.splice(i, 1);
        continue;
      }
      for (const s of ships) {
        if (s.sinking || (!s.alive && s.prize !== 'sail')) continue;
        if (s.neutral && r.men.some((c) => c.team !== s.team)) continue; // no neutral meddles with the men of either side
        const l = toLocal(s, r.x, r.y);
        if (Math.abs(l.x - midOf(s)) > s.plan.length / 2 + RAFT.pickup || Math.abs(l.y) > s.plan.beam / 2 + RAFT.pickup) continue;
        if (r.age < 1 || r.march || r.men.some((c) => r.ashore && c.afoot?.to)) continue; // not the ship she was launched from, in the same breath; nor men still running
        const entry = s.plan.spot(l.x, l.y);
        // (She has seen to them already, and has still no room for any more.)
        if (r.full === s && s.side === r.men[0].team && this.berthsFree(s) < 1) continue;
        let prisoners = 0;
        let own = 0;
        let joined = 0;
        // Her side's men from other ships take a berth each, while she has them; the rest she puts in a boat.
        let room = this.berthsFree(s);
        const over = [];
        for (const c of r.men) {
          if (c.team === 'neutral' && s.side) c.team = s.side; // saved by a ship of either side, a neutral signs on with her
          c.raft = null;
          c.afoot = null;
          c.goal = null;
          c.task = null;
          c.nudge = null;
          c.job = 'idle';
          c.x = entry.x;
          c.y = entry.y;
          if (c.home === s && c.team === s.side) {
            c.aboard = null;
            c.prisoner = false;
            own++;
          } else if (c.team === s.side && room < 1) {
            over.push(c);
          } else if (c.team === s.team && s.alive) {
            this.#enlist(c, s);
            room--;
            joined++;
          } else if (c.team === s.side) {
            // Picked up by a prize of their own side: they join her prize crew.
            c.aboard = s.board;
            c.prisoner = false;
            c.job = 'prize';
            c.task = { key: 'aboard', job: 'prize', x: c.x, y: c.y, target: null, duty: 'marines' };
            room--;
            joined++;
          } else {
            // The enemy, even her own people picked up by her once she sails for her captor.
            c.aboard = c.home === s ? null : s.board;
            c.prisoner = true;
            prisoners++;
          }
        }
        this.rafts.splice(i, 1);
        if (over.length) {
          // Those she has no berths for stay on the raft, off her side.
          const out = Math.sign(l.y) || 1;
          const at = toWorld(s, Math.max(s.plan.lines.stern, Math.min(s.plan.lines.stem, l.x)), out * (s.plan.beam / 2 + RAFT.pickup + 2));
          for (const c of over) c.raft = r;
          Object.assign(r, { men: over, x: at.x, y: at.y, vx: 0, vy: 0, full: s });
          this.rafts.push(r);
        }
        events.push({ type: 'rescued', ship: s, own, joined, left: over.length, prisoners, x: r.x, y: r.y });
        break;
      }
    }
  }

  /**
   * A man of a consort lost, picked up from a raft, signs on with the ship
   * that saved him: he's one of her crew from now on, a hand like any other
   * (or, if he was his own ship's captain, her second: `succeed` in shipboard.js).
   */
  #enlist(c, s) {
    c.transfer = null;
    c.aboard = null;
    c.prisoner = false;
    this.#signOn(c, s);
  }

  /** He's one of `s`'s crew from now on, wherever he is; but in a battery he remembers the ship he came from (`c.ship`), for the campaign to know him by. A captain is still a captain, and commands her if she has none living. */
  #signOn(c, s) {
    if (c.home === s) return;
    const old = c.home.board.crew;
    const k = old.indexOf(c);
    if (k >= 0) old.splice(k, 1);
    c.ship = !s.fort ? null : c.home.fort ? c.ship : c.home;
    c.home = s;
    s.board.crew.push(c);
    if (c.captain) s.board.succeed();
  }
}

/** `from`'s men standing on `s`'s deck to fight her. */
function invadersFrom(from, s) {
  return s.board.guests.size ? from.board.crew.filter((c) => standing(c) && c.aboard === s.board && c.team !== s.team) : [];
}

/** The middle of a group of men. */
function centroid(men) {
  let x = 0;
  let y = 0;
  for (const c of men) {
    x += c.x;
    y += c.y;
  }
  return { x: x / men.length, y: y / men.length };
}
