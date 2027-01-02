// What's set to happen in a battle of the campaign (`play` in `PLACES`, campaign.js): sails that come up over the horizon, a prize crew
// thrown out by its prisoners, or only something the first mate has to say of what he sees. Each is a cue with the turn it's due, and it comes about as that turn's
// about to be planned, by the rules alone: the words that go with it are the story's (`story.js`, by its `key`), and showing it is the game's.

import { DEPLOY, edgeGap } from './config.js';
import { afloat, clearOf } from './fleet.js';
import { nameCrew } from './names.js';

/** How far apart ships come over the horizon side by side, and the furthest one's moved along it to find water, units. */
const ABREAST = 50;
const ALONG = 600;

/** Lay `ship` at `[x, y]` with her head to `heading`, or as near it as she'll float clear of all the `others`, looking `along` a line of that bearing first, then all about. */
export function berth(ship, [x, y], heading, others, land, along = heading + Math.PI / 2) {
  for (let r = 0; r <= ALONG; r += ABREAST / 2) for (const turn of r ? [0, Math.PI, Math.PI / 2, -Math.PI / 2] : [0]) {
    Object.assign(ship, { x: x + r * Math.cos(along + turn), y: y + r * Math.sin(along + turn), heading });
    if (edgeGap(ship.x, ship.y) > 1 && clearOf(ship, others) && afloat(ship, land)) return;
  }
}

/** Lay his ships where the battle finds them (`at`, a `[x, y, degrees]` for each, the last for all the rest) rather than where they'd be laid to be placed. */
export function layAt(ships, at, land) {
  const laid = [];
  ships.forEach((s, k) => {
    const [x, y, degrees] = at[Math.min(k, at.length - 1)];
    berth(s, [x, y], (degrees * Math.PI) / 180, laid, land);
    laid.push(s);
  });
}

/** The ships a goal's about, by what's to be done with them: `[what, ...names]`. */
const wanted = (goal) => { const what = ['beat', 'take', 'away', 'safe', 'through', 'fetch'].find((k) => goal[k]); return [what, ...[goal[what]].flat()]; };
/** Gone for good, by the sea or by fire. */
const down = (s) => s.sinking || s.exploded;

/**
 * How it stands with a battle's `goal` (`PLACES`, campaign.js), whatever else of the enemy's is still afloat: 'done', 'open' while it's still to do, or 'lost', if it can't be done any more. The goals are `beat`, a French ship, or all of several, his or sunk (one that's only struck, or
 * afire, isn't yet, unless a squadron's `struck` will do for them); `take`, one of them his and afloat; `away`, one of his own got out of it by the `way` (`WayOut`), and `safe`, his convoy, every one that isn't lost got out, and one at least; `through`, as many of his as can be got past them all;
 * and `fetch`, somebody to be fetched off the shore (`fetched`: they have been). A ship of the enemy's who gets away can't be had any more.
 */
export function goalState(goal, ships, way = null, fetched = false) {
  const [what, ...names] = wanted(goal), her = ships.filter((s) => names.includes(s.name) && !s.awaited), clear = (s) => s.escaped || !!way?.clear(s);
  if (what === 'through') return 'done';
  if (what === 'fetch') return fetched ? 'done' : 'open';
  if (!her.length) return 'open';
  if (what === 'beat') {
    if (her.every((s) => down(s) || (!s.escaped && (s.side === 'player' || (goal.struck && (s.struck || s.side !== s.origin)))))) return 'done';
    return goal.struck || !her.some((s) => s.escaped && s.team !== 'player') ? 'open' : 'lost';
  }
  if (what === 'take') return her.some((s) => down(s) || (s.escaped && s.team !== 'player')) ? 'lost' : her.every((s) => s.side === 'player' || s.escaped) ? 'done' : 'open';
  if (what === 'away') return her.some((s) => down(s)) ? 'lost' : her.every((s) => s.team === 'player' && clear(s)) ? 'done' : 'open';
  if (her.every((s) => down(s) || (!s.escaped && s.side !== 'player'))) return 'lost';
  return her.every((s) => down(s) || clear(s) || s.side !== 'player') ? 'done' : 'open';
}

/** His own ships still in the thick of it: any he has afloat this side of the way out (but not the batteries of a port, nor those who sail for themselves). */
export const inside = (ships, way) => ships.filter((s) => s.side === 'player' && !s.fort && !s.ally && !way.clear(s));
/** ...and those that are out of it, with what they've taken. */
export const outside = (ships, way) => ships.filter((s) => !s.fort && !s.ally && (s.escaped ? s.team === 'player' : s.side === 'player' && way.clear(s)));

/** Whether a battle's won by its `goal`: it's done, and, if there's a `way` out of it, he's got away with everything he has left by it, and that's one ship at least (and the one he came to take, if that was it). */
export function goalMet(goal, ships, way = null, fetched = false) {
  if (!goal || goalState(goal, ships, way, fetched) !== 'done') return false;
  return !way || (!inside(ships, way).length && outside(ships, way).length > 0);
}
/** ...and whether there's no more to be had by staying: what he came for can't be done, and all he has left is out of it. */
export const goalMissed = (goal, ships, way = null, fetched = false) => !!goal && !!way && goalState(goal, ships, way, fetched) === 'lost' && !inside(ships, way).length;

/** What a goal is in words, for the page and the battle, with the `side` of the map that's the way out after it; and, as the battle goes on, what's left of it to do (`state`). */
export function goalWords(goal, side = null, state = 'open') {
  if (!goal) return '';
  const [what, ...names] = wanted(goal), all = names.map((n) => `the ${n}`).join(' and ');
  if (what === 'through') return `Get all you can through to the ${side}`;
  if (side && state !== 'open') return state === 'lost' ? `Too late. Get away ${side}` : `Done! Now get away ${side}`;
  if (side && what === 'away') return `Get ${all} away ${side}`;
  if (side && what === 'safe') return `See the convoy away ${side}`;
  return `${goal.say ?? { beat: `Take or sink ${all}`, take: `Take ${all}`, away: `Get ${all} clear off the map`, safe: 'See the convoy clear off the map' }[what]}${side ? `, then get away ${side}` : ''}`;
}

/** What's still to happen in a battle, and what brings it about. */
export class Staged {
  /**
   * `cues`, each `{ key }` with when it's due: `turn`; `after`, the turn after the ship of that name is taken, struck or gone; or `fetched`, once whoever was to be fetched has been. And at most one of: `come` (ships that come over the horizon, designs; `ships` are given in the same order, all of them `awaited`), with where, `from`, `[x, y]`; `rise`, the
   * name of a French ship whose prisoners take her that turn; and `revolt`, the name of a battery that the people of the place turn on its own side, `people` naming them and `hands` how many come in to help with its guns. With `of`, the name of a French ship, it's only while she fights on.
   * `fetch`, `{ at, within, slow }`, is where somebody's waiting on the shore, and how near a ship of his must be, and how slowly going by, at the end of a turn to have them aboard.
   */
  constructor(cues, ships, land = null, fetch = null) {
    this.ships = ships;
    this.land = land;
    this.fetch = fetch;
    this.fetched = null; // the ship that has them, once one does
    const awaited = ships.filter((s) => s.awaited);
    this.left = cues.map((c) => ({ ...c, ships: (c.come ?? []).map(() => awaited.shift()) }));
  }

  /** Whether there are French still to come: the battle isn't decided till they have. */
  get awaited() { return this.left.some((c) => c.ships.length); }

  /**
   * A turn's over: whoever's waiting to be fetched goes aboard the nearest ship of his close enough to send for them, and slow enough; and if the ship that has them is lost, they're over the side and away to the nearest of the rest ('passed').
   */
  sent() {
    if (!this.fetch) return null;
    if (this.fetched) {
      const her = this.fetched;
      if (her.escaped || (her.alive && her.side === 'player')) return null;
      const on = this.ships.filter((s) => s.alive && s.side === 'player' && !s.fort && !s.ally).sort((p, q) => Math.hypot(p.x - her.x, p.y - her.y) - Math.hypot(q.x - her.x, q.y - her.y))[0];
      if (!on) return null;
      this.fetched = on;
      return 'passed';
    }
    const { at: [x, y], within, slow } = this.fetch, off = (s) => Math.hypot(s.x - x, s.y - y) - s.plan.length / 2;
    this.fetched = this.ships.filter((s) => s.alive && s.side === 'player' && !s.fort && !s.ally && s.speed <= slow && off(s) <= within).sort((p, q) => off(p) - off(q))[0] ?? null;
    return this.fetched && 'fetched';
  }

  /** The captains are about to plan `turn`: whatever's due comes about, and is given, in order. The next to come over the horizon don't wait for their turn if there's nobody left to fight. */
  next(turn) {
    const french = this.ships.filter((s) => s.origin === 'enemy' && !s.awaited), beaten = french.length > 0 && !french.some((s) => s.side === 'enemy');
    const early = beaten && this.left.find((c) => c.ships.length && c.turn), due = this.left.filter((c) => c === early || (c.fetched ? !!this.fetched : c.after ? this.#beaten(c.after) : turn >= c.turn));
    this.left = this.left.filter((c) => !due.includes(c));
    return due.filter((c) => this.#happen(c));
  }

  /** Whether the ship of that name is his, or gone. */
  #beaten(name) {
    const s = this.ships.find((o) => o.name === name);
    return !!s && (down(s) || s.struck || s.side === 'player');
  }

  /** Bring a cue about: false if there's no longer any sense in it. */
  #happen({ ships, from, rise, revolt, hands = 0, people, of = rise ?? revolt }) {
    const her = of && this.ships.find((s) => s.name === of);
    if (of && !(her?.alive && her.side === 'enemy')) return false;
    if (rise || revolt) {
      if (revolt) her.board.reinforce(hands);
      her.goOver('player');
      nameCrew(her.board.crew, people ?? 'player');
      if (people) { her.livery = people; for (const c of her.board.crew) c.livery = people; }
    }
    if (revolt) for (const s of this.ships) if (s.side === 'enemy' && !s.fort) s.chasing = true; // (it's whoever started all this they want, not a lot of fishermen with a few guns)
    if (revolt) Object.assign(her, { ally: true, robot: true, rebel: true, riding: false }); // (on his side, and nobody's to order about)
    const heading = from && Math.atan2(-from[1], -from[0]), across = from && (Math.abs(from[0]) > Math.abs(from[1]) ? Math.PI / 2 : 0); // (in toward the middle, side by side along the edge)
    ships.forEach((s, k) => {
      const off = (k - (ships.length - 1) / 2) * ABREAST;
      berth(s, [from[0] + off * Math.cos(across), from[1] + off * Math.sin(across)], heading, this.ships.filter((o) => o !== s && !o.awaited && !o.escaped), this.land, across);
      s.comeUp(DEPLOY.way[1]);
    });
    return true;
  }
}
