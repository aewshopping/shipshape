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
const wanted = (goal) => { const what = ['beat', 'take', 'away', 'safe'].find((k) => goal[k]); return [what, ...[goal[what]].flat()]; };

/**
 * Whether a battle's won by its `goal` (`PLACES`, campaign.js), whatever else of the enemy's is still afloat: `beat`, a French ship, or all of several, taken, struck or sunk; `take`, one his, or struck and there for the
 * taking; `away`, one of his own got clear off the map; `safe`, his convoy, every one that isn't lost got clear, and one at least. A ship of the enemy's who gets away can't be had any more, and then only beating the rest will do.
 */
export function goalMet(goal, ships) {
  if (!goal) return false;
  const [what, ...names] = wanted(goal), her = ships.filter((s) => names.includes(s.name) && !s.awaited), down = (s) => s.sinking || s.exploded;
  if (!her.length) return false;
  if (what === 'beat') return her.every((s) => !s.escaped && (down(s) || s.struck || s.side !== s.origin));
  if (what === 'take') return her.every((s) => !s.escaped && !down(s) && (s.struck || s.side === 'player'));
  const clear = (s) => s.escaped && s.team === 'player';
  return what === 'away' ? her.every(clear) : her.some(clear) && her.every((s) => clear(s) || down(s) || s.side !== 'player');
}

/** ...and what it is in words, for the page and the battle. */
export function goalWords(goal) {
  if (!goal) return '';
  if (goal.say) return goal.say;
  const [what, ...names] = wanted(goal), all = names.map((n) => `the ${n}`).join(' and ');
  return { beat: `Take or sink ${all}`, take: `Take ${all}`, away: `Get ${all} clear off the map`, safe: 'See the convoy clear off the map' }[what];
}

/** What's still to happen in a battle, and what brings it about. */
export class Staged {
  /**
   * `cues`, each `{ key, turn }` and at most one of: `come` (ships that come over the horizon, designs; `ships` are given in the same order, all of them `awaited`), with where, `from`, `[x, y]`; and `rise`, the
   * name of a French ship whose prisoners take her that turn. With `of`, the name of a French ship, it's only while she fights on.
   */
  constructor(cues, ships, land = null) {
    this.ships = ships;
    this.land = land;
    const awaited = ships.filter((s) => s.awaited);
    this.left = cues.map((c) => ({ ...c, ships: (c.come ?? []).map(() => awaited.shift()) }));
  }

  /** Whether there are French still to come: the battle isn't decided till they have. */
  get awaited() { return this.left.some((c) => c.ships.length); }

  /** The captains are about to plan `turn`: whatever's due comes about, and is given, in order. The next to come over the horizon don't wait for their turn if there's nobody left to fight. */
  next(turn) {
    const french = this.ships.filter((s) => s.origin === 'enemy' && !s.awaited), beaten = french.length > 0 && !french.some((s) => s.side === 'enemy');
    const early = beaten && this.left.find((c) => c.ships.length), due = this.left.filter((c) => turn >= c.turn || c === early);
    this.left = this.left.filter((c) => !due.includes(c));
    return due.filter((c) => this.#happen(c));
  }

  /** Bring a cue about: false if there's no longer any sense in it. */
  #happen({ ships, from, rise, of = rise }) {
    const her = of && this.ships.find((s) => s.name === of);
    if (of && !(her?.alive && her.side === 'enemy')) return false;
    if (rise) {
      her.goOver('player');
      nameCrew(her.board.crew, 'player');
    }
    const heading = from && Math.atan2(-from[1], -from[0]), across = from && (Math.abs(from[0]) > Math.abs(from[1]) ? Math.PI / 2 : 0); // (in toward the middle, side by side along the edge)
    ships.forEach((s, k) => {
      const off = (k - (ships.length - 1) / 2) * ABREAST;
      berth(s, [from[0] + off * Math.cos(across), from[1] + off * Math.sin(across)], heading, this.ships.filter((o) => o !== s && !o.awaited && !o.escaped), this.land, across);
      s.comeUp(DEPLOY.way[1]);
    });
    return true;
  }
}
