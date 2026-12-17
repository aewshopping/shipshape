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
// In a fleet action any number of ships may be in it. Two ships are enemies by
// the side each fights for now (`ship.side`): a ship carried by the enemy is
// his, until her own side boards her and takes her back. A prize taken while
// the fight goes on lies hove to until her captor chooses (`prizeTerms`): sail
// her (`commission`: she hoists his colours and fights as one of his ships)
// or scuttle her (`scuttle`).

import { CREW, DUTIES, GRAPPLE, MELEE, RAFT, RAM, SHIP, TURN_TIME } from './config.js';
import { hullGap, hullsApart, toLocal } from './hitbox.js';
import { deckSpot, fitness } from './shipboard.js';
import { rand } from './util.js';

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

/**
 * Sail both ships on as they're going, a quarter second at a time, and find
 * the first moment their hulls come within reach of the irons: the place on
 * each where they will, in her own frame (`la`, `lb`), and when (`t`).
 */
function predictMeeting(a, b) {
  const step = 0.25;
  const near = SHIP.length + GRAPPLE.reach + 1; // centres further apart than this, the hulls can't be in reach
  const reachable = near + GRAPPLE.lookahead * (Math.abs(a.speed) + Math.abs(b.speed) + 2);
  if (Math.hypot(a.x - b.x, a.y - b.y) > reachable) return null;
  const pose = (s) => ({ x: s.x, y: s.y, heading: s.heading, v: s.speed, w: s.turnRate, px: s.push.x, py: s.push.y });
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
    if (g.dist <= GRAPPLE.reach) return { t, la: g.la, lb: g.lb };
  }
  return null;
}

/** The gap between ships too far apart to be worth measuring: no reach, no place on either hull. */
const FAR = Object.freeze({ dist: Infinity, pa: null, pb: null, la: Object.freeze({ x: 0, y: 0 }), lb: Object.freeze({ x: 0, y: 0 }) });

/** How hard a ship is to swing, for her mass: a plank of her length and beam turning about its middle. */
const SWING = (SHIP.length ** 2 + SHIP.beam ** 2) / 12;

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
  const turn = (GRAPPLE.swingGive * t) / SWING;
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
 * against each other stand still rather than spin.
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
  const k = (d - rope) / (ya.give + yb.give);
  const most = GRAPPLE.maxSwing * dt;
  const clamp = (x) => Math.max(-most, Math.min(most, x));
  a.x += ya.move.x * k;
  a.y += ya.move.y * k;
  a.heading += clamp(ya.turn * k);
  b.x -= yb.move.x * k;
  b.y -= yb.move.y * k;
  b.heading -= clamp(yb.turn * k);
}

/** Is he still in the fight: alive, not taken, not adrift? */
const standing = (c) => c.alive && !c.prisoner && !c.raft;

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

/** The ship whose men are most numerous among `men`. */
function mostOf(men) {
  const n = new Map();
  for (const c of men) n.set(c.home, (n.get(c.home) ?? 0) + 1);
  let best = null;
  for (const [ship, k] of n) if (!best || k > n.get(best)) best = ship;
  return best;
}

let raftId = 1;

export class Boarding {
  #ships = null;
  constructor() {
    // Ships grappled together, or locked by a ram (`ram`, for `tangled` seconds more):
    // { a, b, la, lb, rope, speed, grip, crossable, boarded, by, ram, tangled, gap (seen from a) }
    this.links = [];
    this.fights = [];     // men fighting hand to hand, one against one: { sides: [[a], [b]], deck, t }
    this.rafts = [];      // { id, x, y, vx, vy, men, age }
    this.throwing = new Map(); // ship and target -> seconds her grapplers have stood ready at the rail
    this.meets = new Map(); // each pair's meeting place, as last judged (#meeting)
  }

  reset() {
    this.links.length = 0;
    this.fights.length = 0;
    this.rafts.length = 0;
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

  /**
   * The hands holding her for her side: everyone of that side standing on her
   * deck (her own and any consort's), and her own men away on a ship lashed
   * close enough to come back. Fewer than her strike limit and she strikes.
   */
  holdingHands(s) {
    let n = 0;
    for (const c of s.board.crew) {
      if (!standing(c)) continue;
      if (!c.aboard || this.crossable(s, this.shipOf(c.aboard))) n++;
    }
    return n + this.friendsAboard(s);
  }

  /** Men of her side from other ships standing on her deck (a consort's boarders who won her back): they help hold her. */
  friendsAboard(s) {
    let n = 0;
    for (const c of s.board.onDeck()) if (standing(c) && c.home !== s && c.team === s.team) n++;
    return n;
  }

  update(dt, ships, events) {
    // Each deck plan knows the others, so boarders show on, and can be hit on, the deck they stand on.
    this.#ships = ships;
    for (const s of ships) {
      s.board.others = ships.filter((o) => o !== s).map((o) => o.board);
      s.melee = {};
    }
    this.#abandonShips(ships, events);
    this.#swings(dt, events);
    for (let i = 0; i < ships.length; i++) {
      for (let j = i + 1; j < ships.length; j++) {
        const a = ships[i];
        const b = ships[j];
        // Consorts don't grapple or board each other; but hulls fouled in a collision are worked free all the same.
        if (!this.linkOf(a, b) && !a.sinking && !b.sinking && !hostile(a, b)) continue;
        this.#pair(dt, a, b, events);
      }
    }
    this.#boarders(ships, events);
    this.#fight(dt, events);
    this.#surrender(ships, events);
    this.#drift(dt, ships, events);
  }

  // ----------------------------------------------------------- grappling

  /** Her hands on the grapple job (holding on even while fighting for their lives). */
  #grapplers(ship) {
    return ship.board.crew.filter((c) => standing(c) && !c.aboard && c.job === 'grapple');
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
        boarded: false,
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
        const invaders = o.board.crew.filter((c) => standing(c) && c.aboard === s.board && c.team !== s.team);
        if (invaders.length) s.melee.repel ??= centroid(invaders);
      }
      return;
    }
    // A ship throws her irons at one enemy at a time; another may still grapple her.
    const free = (s) => !this.links.some((l) => l !== link && l.by === s);
    // Ships far apart, neither lashed nor ordered to grapple, need no measuring:
    // nothing below asks how far apart they are but the grapplers.
    const gap = !link && !a.activeOrders.grapple && !b.activeOrders.grapple && hullsApart(a, b, GRAPPLE.standBy + 1)
      ? FAR : hullGap(a, b);
    const va = a.velocity;
    const vb = b.velocity;
    const rel = Math.hypot(va.x - vb.x, va.y - vb.y);

    // The lines hold while one grappler of either ship, still ordered to, holds on.
    // Hulls locked by a ram hold whatever anyone does until they work free; then
    // they part, unless someone has made fast with the irons meanwhile.
    if (link) {
      // A captain holds on to an enemy, or to his own prize, while he keeps the order to grapple.
      const holding = [a, b].filter((s) => {
        const o = s === a ? b : a;
        return s.alive && s.activeOrders.grapple && this.#grapplers(s).length && (hostile(s, o) || o.capturedBy?.side === s.side);
      });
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
      } else if (!holding.length) {
        this.#castOff(link, events);
        link = null;
      }
    }

    // Throwing: a grappler who has stood ready at the rail a moment, near where
    // the ships are closest, with them within reach and not passing too fast.
    if (!link) {
      const inReach = gap.dist <= GRAPPLE.reach && rel <= GRAPPLE.maxRelSpeed;
      for (const s of [a, b]) {
        const o = s === a ? b : a;
        const key = `${s.id}>${o.id}`;
        if (!s.alive || !s.activeOrders.grapple || !hostile(s, o) || !free(s)) {
          this.throwing.delete(key);
          continue;
        }
        const here = s === a ? gap.la : gap.lb;
        const men = this.#grapplers(s).filter((c) => !c.fight);
        const near = men.some((c) => Math.hypot(c.x - here.x, c.y - here.y) <= GRAPPLE.toss);
        const t = near || men.some((c) => c.atPost) ? (this.throwing.get(key) ?? 0) + dt : 0;
        this.throwing.set(key, t);
        if (!inReach || !near || t < GRAPPLE.throwTime) continue;
        link = {
          a, b, la: gap.la, lb: gap.lb,
          rope: Math.max(gap.dist, GRAPPLE.rest),
          vel: { x: 0, y: 0 },
          grip: 0,
          crossable: false,
          boarded: false,
          by: s,
          ram: false,
          alongside: false, // the hulls have yet to meet: until they do, the line only pulls when taut
          tangled: 0,
        };
        this.links.push(link);
        this.throwing.delete(key);
        const at = toWorld(s, here.x, here.y);
        events.push({ type: 'grapple', ship: s, foe: s === a ? b : a, x: at.x, y: at.y });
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
      // The way the two ships make together, as one: half the sum of each one's own way.
      link.vel = {
        x: (la.ownSpeed * Math.cos(la.heading) + lb.ownSpeed * Math.cos(lb.heading)) / 2,
        y: (la.ownSpeed * Math.sin(la.heading) + lb.ownSpeed * Math.sin(lb.heading)) / 2,
      };
      // Locked by a ram they're one at once; grappled, from when the hulls meet.
      link.grip = link.ram ? 1 : link.alongside ? Math.min(1, link.grip + GRAPPLE.match * dt) : 0;
      link.crossable = gap.dist <= GRAPPLE.cross;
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
    const grappling = [a, b].some((s) => s.alive && s.activeOrders.grapple && hostile(s, s === a ? b : a) && free(s));
    const meet = !grappling || link || gap.dist <= GRAPPLE.reach ? null : this.#meeting(dt, a, b);

    // What each ship's officers see: where to throw the irons, where the
    // boarding party musters, or where to stand to repel boarders.
    for (const [s, o, mine, ahead] of [[a, b, gap.la, meet?.la], [b, a, gap.lb, meet?.lb]]) {
      if (!s.alive) continue;
      const m = s.melee;
      const enemy = hostile(s, o);
      // Her grapplers go to the lashing she holds, else to meet the nearest enemy she may grapple.
      const held = link && link.by === s;
      if (s.activeOrders.grapple && (held || (enemy && free(s) && !(m.grappleGap < gap.dist)))) {
        let spot = null;
        if (link) spot = s === link.a ? link.la : link.lb;
        else if (gap.dist <= GRAPPLE.reach) spot = mine;
        else if (ahead) spot = ahead;
        else if (gap.dist <= GRAPPLE.ready) spot = mine;
        else if (gap.dist <= GRAPPLE.standBy) spot = { x: 0, y: (toLocal(s, o.x, o.y).y >= 0 ? 1 : -1) * SHIP.beam / 2 };
        if (spot) {
          m.grapple = spot;
          m.grappleGap = held ? -1 : gap.dist;
        }
      }
      const invaders = o.board.crew.filter((c) => standing(c) && c.aboard === s.board && c.team !== s.team);
      // Anyone of the other side still standing on her deck to fight.
      const theirs = enemy && o.board.onDeck().some((c) => standing(c) && c.team !== s.team);
      // Where boarders come over the side: where the irons bit, while she's lashed (it
      // shifts only if the irons do, so her repellers keep their places as the hulls
      // grind and swing); else where the ships are nearest, or (if they're no longer
      // lashed) where the boarders already aboard her stand.
      const bit = link && (s === link.a ? link.la : link.lb);
      const spot = bit ? deckSpot(bit.x, bit.y, 0.6)
        : link?.crossable || !invaders.length ? deckSpot(mine.x, mine.y, 0.6) : centroid(invaders);
      if (s.activeOrders.board) {
        if ((link || invaders.length) && (theirs || invaders.length)) m.muster ??= spot;
      } else if ((link && hostile(o, s)) || invaders.length) {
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
   * an enemy's deck where the ships are lashed and near enough to jump. Boarders
   * recalled (their captain has ordered Defend) make for their own ship, cross
   * back and are given places repelling boarders; cut off from her, with the
   * ships apart, they have no choice but to fight on.
   */
  #boarders(ships, events) {
    // The men still fighting on each deck.
    // (Not men in mid-air, swinging across: nobody can reach them till they land.)
    const decks = new Map(ships.map((s) => [s, s.board.onDeck().filter((c) => standing(c) && !c.swing)]));
    for (const home of ships) {
      for (const c of home.board.crew) {
        if (!standing(c) || c.fight || c.swing) continue;
        if (c.job === 'repel' && !c.aboard) {
          this.#repel(c, home, decks.get(home));
          continue;
        }
        if (c.job !== 'board' || c.captain) {
          if (!c.aboard) c.goal = null;
          continue;
        }
        const deck = c.aboard ? ships.find((s) => s.board === c.aboard) : home;
        if (!deck) continue;
        const recalled = c.aboard && (!home.alive || !home.activeOrders.board) && this.crossable(deck, home);
        const foes = recalled ? [] : decks.get(deck).filter((e) => e.team !== c.team);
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
        // Home, if recalled; from his own deck, over to an enemy lashed alongside with men to fight.
        let across = recalled ? home : null;
        if (!across && !c.aboard) {
          for (const l of this.linksOf(deck)) {
            const o = l.a === deck ? l.b : l.a;
            if (l.crossable && hostile(deck, o) && decks.get(o).some((e) => e.team !== c.team)) { across = o; break; }
          }
        }
        const link = across && this.linkOf(deck, across);
        if (link?.crossable) {
          // To the rail where the ships are nearest, and over on a line from the rigging.
          const gap = link.gap;
          const here = deckSpot(...(deck === link.a ? [gap.la.x, gap.la.y] : [gap.lb.x, gap.lb.y]), 0.6);
          c.goal = here;
          if (Math.hypot(here.x - c.x, here.y - c.y) > GRAPPLE.rail) continue;
          this.#swingOver(c, deck, across, across === link.a ? gap.la : gap.lb);
          continue;
        }
        // Nobody to fight and nowhere to go: stand fast where he is.
        this.#standBy(c);
      }
    }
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

  /**
   * He takes a line and swings across: from where he stands to a spot a
   * little inboard of the other ship's rail (`at`, where she's nearest, in
   * her frame). From the moment he lets go of his own ship he's reckoned
   * aboard the other, his place in her frame, flying until he lands.
   */
  #swingOver(c, deck, across, at) {
    const from = toWorld(deck, c.x, c.y);
    const start = toLocal(across, from.x, from.y);
    // Inboard of her rail, toward her middle, and spread a little so they don't land in a heap.
    const len = Math.hypot(at.x, at.y) || 1;
    const land = deckSpot(at.x - (at.x / len) * GRAPPLE.landing + rand(-1, 1), at.y - (at.y / len) * GRAPPLE.landing + rand(-0.6, 0.6));
    c.swing = { t: 0, x0: start.x, y0: start.y, x1: land.x, y1: land.y, home: across === c.home };
    c.x = start.x;
    c.y = start.y;
    c.goal = null;
    c.nudge = null;
    c.aboard = across === c.home ? null : across.board;
    c.task = c.aboard ? { key: 'aboard', job: 'board', x: land.x, y: land.y, target: null, duty: 'boarding' } : null;
    if (!c.aboard) c.job = 'idle';
  }

  /** Men swinging across fly on, and land; the first of a boarding party to land is the news. */
  #swings(dt, events) {
    for (const s of this.#ships ?? []) {
      for (const c of s.board.crew) {
        const w = c.swing;
        if (!w) continue;
        if (!standing(c)) {
          c.swing = null;
          continue;
        }
        w.t += dt;
        const u = Math.min(1, w.t / GRAPPLE.swingTime);
        c.x = w.x0 + (w.x1 - w.x0) * u;
        c.y = w.y0 + (w.y1 - w.y0) * u;
        if (u < 1) continue;
        c.swing = null;
        if (w.home || !c.aboard) continue;
        const deck = this.#ships.find((o) => o.board === c.aboard);
        const link = deck && this.linkOf(deck, s);
        if (link && !link.boarded) {
          link.boarded = true;
          const p = toWorld(deck, c.x, c.y);
          events.push({ type: 'boarded', ship: deck, by: s, x: p.x, y: p.y });
        }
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
      if (e.team === c.team || e.swing || e.fight) continue;
      const d = (e.x - c.x) ** 2 + (e.y - c.y) ** 2;
      if (d <= best) { best = d; target = e; }
    }
    if (target) this.#engage(c, target, home);
  }

  /** How hard a man fights, on the deck of `deck`. */
  #strength(c, deck) {
    let s = fitness(c); // a man on a wooden leg, or with an arm gone, fights the worse for it
    if (c.captain) s *= MELEE.captain;
    else if (c.job !== 'board' && c.job !== 'repel') s *= MELEE.busy; // taken at his gun, his pump, his grapple...
    if (c.home === deck && deck.board.captain.alive) s *= MELEE.home;
    return s;
  }

  /**
   * Man against man. A man already fighting is left to it: nobody joins a
   * fight, so numbers tell only in how many fights there are at once.
   * Fights last a turn or so, long enough to watch them and answer.
   */
  #engage(c, e, deck) {
    c.goal = null;
    if (e.fight) return;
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
        f.deck.board.kill(loser);
        const w = toWorld(f.deck, loser.x, loser.y);
        events.push({ type: 'melee', ship: f.deck, winner, loser, lost: loser.home, x: w.x, y: w.y, captain: !!loser.captain });
      }
      for (const side of f.sides) for (const c of side) if (c.fight === f) c.fight = null;
      this.fights.splice(i, 1);
    }
  }

  // ----------------------------------------------------------- surrender

  /**
   * A boarded ship yields when her men are too few against the enemy on her
   * deck: all her men count while she's lashed to where they are, only those
   * on her own deck otherwise. A captain may also strike to the enemy
   * alongside (the order to surrender). A prize whose prize crew are too few
   * against her own side's boarders is taken back; one struck to nobody is
   * carried by the first enemy to board her. Boarders cut off on an enemy's
   * deck (the ships apart, or their own ship gone down) yield when they're
   * too few against her men there.
   */
  #surrender(ships, events) {
    for (const s of ships) {
      if (s.sinking) continue;
      const deck = s.board.onDeck().filter(standing);
      if (s.alive) {
        const invaders = deck.filter((c) => c.team !== s.team);
        // Ordered to strike: to the enemy whose men are on her deck, or who is lashed to her.
        if (s.activeOrders.surrender) {
          const by = mostOf(invaders) ?? this.linksOf(s).map((l) => (l.a === s ? l.b : l.a)).find((o) => hostile(s, o) && (o.alive || o.sinking));
          if (by) {
            this.#capture(s, by, events);
            continue;
          }
        }
        if (!invaders.length) continue;
        const limit = s.board.captain.alive ? MELEE.surrenderCaptain : MELEE.surrender;
        if (this.holdingHands(s) < limit * invaders.length) this.#capture(s, mostOf(invaders), events);
      } else if (s.captured) {
        // A prize: her prize crew against her own side come to win her back.
        const holders = deck.filter((c) => c.team === s.side);
        const invaders = deck.filter((c) => c.team !== s.side);
        if (invaders.length && holders.length < MELEE.surrender * invaders.length) this.#retake(s, mostOf(invaders), events);
      } else {
        // Struck to nobody: the first enemy to set foot on her deck takes her, if her people are too few to stop him.
        const invaders = deck.filter((c) => c.team !== s.team);
        const hers = deck.length - invaders.length;
        if (invaders.length && hers < MELEE.surrender * invaders.length) this.#capture(s, mostOf(invaders), events);
      }
    }
    // Boarders cut off: on an enemy's deck with no line back to their own ship.
    for (const o of ships) {
      if (!o.alive) continue;
      const facing = o.board.crew.filter((c) => standing(c) && !c.aboard).length;
      const away = new Map();
      for (const c of o.board.onDeck()) {
        if (!standing(c) || c.team === o.team) continue;
        if (c.home.alive && this.crossable(o, c.home)) continue;
        if (!away.has(c.home)) away.set(c.home, []);
        away.get(c.home).push(c);
      }
      for (const [home, men] of away) {
        if (men.length >= MELEE.isolated * facing) continue;
        for (const c of men) this.#takePrisoner(c);
        const w = centroid(men);
        const p = toWorld(o, w.x, w.y);
        events.push({ type: 'yield', ship: o, by: home, count: men.length, x: p.x, y: p.y });
      }
    }
  }

  /** Is she being boarded by `by`: his men on her deck, or the ships lashed close enough to cross? */
  boardedBy(s, by) {
    return this.crossable(s, by) || by.board.crew.some((c) => standing(c) && c.aboard === s.board);
  }

  /** She strikes with the enemy alongside or aboard: she is carried, as if by boarding. */
  carry(s, by, events) {
    this.#capture(s, by, events);
  }

  #takePrisoner(c) {
    c.prisoner = true;
    c.swing = null;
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
        c.task = { key: 'aboard', job: 'prize', x: c.x, y: c.y, target: null, duty: 'boarding' };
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
    events.push({ type: 'captured', ship: s, by, prisoners: n, freed });
  }

  /**
   * A prize won back by her own side: her prize crew yield, her people are let
   * out of the hold, and she hoists her colours and fights on, if she has the
   * hands and guns left to (otherwise she lies struck, nobody's prize).
   */
  #retake(s, by, events) {
    const holder = s.side;
    for (const c of s.board.onDeck()) if (standing(c) && c.team === holder) this.#takePrisoner(c);
    const freed = this.#free(s, by.team);
    let fights = false;
    if (by.team === s.team) {
      s.retake();
      fights = s.board.crewAlive + this.friendsAboard(s) > s.board.strikeAt && s.board.workingGuns > CREW.strikeGuns;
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
   * across (only while the ships are lashed together; otherwise the men
   * aboard her stay).
   */
  setPrizeCrew(prize, captor, n) {
    prize.prize = 'sail';
    const link = this.linkOf(prize, captor);
    if (!link?.crossable) return;
    const gap = link.gap;
    const spot = (ship) => deckSpot(...(ship === link.a ? [gap.la.x, gap.la.y] : [gap.lb.x, gap.lb.y]), 0.6);
    const aboard = captor.board.crew.filter((c) => standing(c) && c.aboard === prize.board);
    const home = captor.board.crew.filter((c) => standing(c) && !c.aboard && !c.captain);
    const move = (c, ship, i) => {
      const p = spot(ship);
      const a = i * 2.4;
      const r = 0.9 * Math.sqrt(i + 1);
      const q = deckSpot(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
      c.x = q.x;
      c.y = q.y;
      c.fight = null;
      c.swing = null;
      c.goal = null;
      c.nudge = null;
      if (ship === captor) {
        c.aboard = null;
        c.task = null;
        c.job = 'idle';
      } else {
        c.aboard = prize.board;
        c.job = 'prize';
        c.task = { key: 'aboard', job: 'prize', x: q.x, y: q.y, target: null, duty: 'boarding' };
      }
    };
    aboard.slice(Math.max(0, n)).forEach((c, i) => move(c, captor, i));
    home.slice(0, Math.max(0, n - aboard.length)).forEach((c, i) => move(c, prize, i));
  }

  /**
   * What her captor may do with a prize taken while the fight goes on. Sail
   * her only if she'd fight: hands enough not to strike again at once, and
   * more than one gun working. Lashed alongside, he chooses how many of his
   * own hands go aboard her (`min` to `max`), keeping enough to fight his own
   * ship; otherwise whoever is aboard her stays. `others` are his consorts'
   * men aboard her, who join her crew too. `why` says what stops her sailing:
   * 'hands' or 'guns'.
   */
  prizeTerms(prize, captor) {
    const team = captor.team;
    const aboard = prize.board.onDeck().filter((c) => standing(c) && c.team === team).length;
    const mine = this.prizeCrew(prize, captor);
    const others = aboard - mine;
    const need = prize.board.strikeAt + 1;
    const canSplit = captor.alive && this.crossable(prize, captor);
    let min = mine;
    let max = mine;
    if (canSplit) {
      const hands = captor.board.crew.filter((c) => standing(c) && !c.captain && (!c.aboard || c.aboard === prize.board)).length;
      max = Math.max(0, Math.min(hands, captor.board.crewAlive - captor.board.strikeAt - 1));
      min = Math.min(max, Math.max(1, need - others));
    }
    const guns = prize.board.workingGuns > CREW.strikeGuns;
    const hands = max + others >= need;
    return { canSplit, aboard: mine, others, min, max, sail: guns && hands, why: !guns ? 'guns' : !hands ? 'hands' : null };
  }

  /**
   * Sail a prize as one of her captor's ships: `n` of his hands aboard her
   * (lashed alongside; otherwise whoever is there), who sign on as her crew
   * with every other man of his side on her deck, the one nearest her wheel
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
    b.captain.captain = false;
    const wheel = (c) => Math.hypot(c.x - b.helm.x, c.y - b.helm.y);
    const master = crew.filter((c) => !c.fight).sort((p, q) => wheel(p) - wheel(q))[0] ?? crew[0];
    if (master) {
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
   * Then she goes down.
   */
  scuttle(prize, captor, events) {
    prize.prize = 'scuttle';
    const men = [];
    for (const c of prize.board.onDeck()) if (standing(c)) men.push(c);
    for (const c of prize.board.prisoners) men.push(c);
    const off = [];
    for (const c of men) {
      c.swing = null;
      c.fight = null;
      const home = c.home;
      if (!c.prisoner && c.team === captor.team && home !== prize && home.alive && home.side === c.team) {
        c.aboard = null;
        c.task = null;
        c.job = 'idle';
        c.goal = null;
        c.nudge = null;
        const p = deckSpot(home.board.helm.x + rand(2, 10), rand(-3, 3));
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

  // ---------------------------------------------------------------- rafts

  /**
   * A ship going down: boarders aboard her jump back to their own ship if
   * it's lashed alongside; of the rest on her deck, half reach a raft and
   * the others drown. Prisoners in her hold go down with her.
   */
  #abandonShips(ships, events) {
    for (const s of ships) {
      if (!s.sinking || s.rafted) continue;
      s.rafted = true;
      // The raft is put over on the side away from the nearest ship afloat.
      let o = null;
      for (const x of ships) {
        if (x === s || x.sinking) continue;
        if (!o || Math.hypot(x.x - s.x, x.y - s.y) < Math.hypot(o.x - s.x, o.y - s.y)) o = x;
      }
      const swimmers = [];
      for (const c of s.board.onDeck()) {
        if (!standing(c)) continue;
        if (c.home !== s && this.crossable(s, c.home)) {
          c.aboard = null;
          c.task = null;
          c.job = 'idle';
          c.goal = null;
          c.fight = null;
          c.swing = null;
          const p = deckSpot(rand(-8, 8), rand(-3, 3));
          c.x = p.x;
          c.y = p.y;
        } else if (Math.random() < RAFT.survive) {
          swimmers.push(c);
        } else {
          c.alive = false;
          c.deadFor = 0;
        }
      }
      for (const c of s.board.prisoners) {
        c.alive = false;
        c.deadFor = 0;
      }
      this.#launch(s, swimmers, o, events);
    }
  }

  /** Put men on a raft off the quarter of `ship`, on the side away from `away`. */
  #launch(ship, men, away, events) {
    if (!men.length) return;
    const side = away ? (toLocal(ship, away.x, away.y).y >= 0 ? -1 : 1) : 1;
    const at = toWorld(ship, -SHIP.length * 0.35, side * (SHIP.beam / 2 + 4));
    const v = ship.velocity;
    const raft = { id: raftId++, x: at.x, y: at.y, vx: v.x * 0.3, vy: v.y * 0.3, men, age: 0 };
    for (const c of men) {
      c.raft = raft;
      c.aboard = null;
      c.prisoner = false;
      c.fight = null;
      c.swing = null;
      c.goal = null;
      c.task = null;
    }
    this.rafts.push(raft);
    events.push({ type: 'raft', ship, raft, count: men.length, x: at.x, y: at.y });
  }

  /**
   * Rafts drift to a stop, and are picked up by the first ship to come
   * alongside: her own men go back to work, men of her side from a ship lost
   * join her crew, and the enemy go into her hold as prisoners.
   */
  #drift(dt, ships, events) {
    for (let i = this.rafts.length - 1; i >= 0; i--) {
      const r = this.rafts[i];
      r.age += dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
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
        const l = toLocal(s, r.x, r.y);
        if (Math.abs(l.x - 0.5) > SHIP.length / 2 + RAFT.pickup || Math.abs(l.y) > SHIP.beam / 2 + RAFT.pickup) continue;
        if (r.age < 1) continue; // not the ship she was launched from, in the same breath
        const entry = deckSpot(l.x, l.y);
        let own = 0;
        let joined = 0;
        for (const c of r.men) {
          c.raft = null;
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
          } else if (c.team === s.team && s.alive) {
            this.#enlist(c, s);
            joined++;
          } else if (c.team === s.side) {
            // Picked up by a prize of their own side: they join her prize crew.
            c.aboard = s.board;
            c.prisoner = false;
            c.job = 'prize';
            c.task = { key: 'aboard', job: 'prize', x: c.x, y: c.y, target: null, duty: 'boarding' };
            joined++;
          } else {
            // The enemy, even her own people picked up by her once she sails for her captor.
            c.aboard = c.home === s ? null : s.board;
            c.prisoner = true;
          }
        }
        this.rafts.splice(i, 1);
        events.push({ type: 'rescued', ship: s, own, joined, prisoners: r.men.length - own - joined, x: r.x, y: r.y });
        break;
      }
    }
  }

  /**
   * A man of a consort lost, picked up from a raft, signs on with the ship
   * that saved him: he's one of her crew from now on, a hand like any other
   * (even if he was his own ship's captain).
   */
  #enlist(c, s) {
    const old = c.home.board.crew;
    const k = old.indexOf(c);
    if (k >= 0) old.splice(k, 1);
    c.home = s;
    c.captain = false;
    c.aboard = null;
    c.prisoner = false;
    s.board.crew.push(c);
  }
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
