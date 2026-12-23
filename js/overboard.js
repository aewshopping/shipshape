// Men going over the side, as they're seen: from a ship going down (or left to
// the shoals, scuttled) each runs to the nearest rail, leaps for it, and
// strikes out for the raft, where he's drawn once he has climbed on
// (raftArt.js), or for a friend grappled with her, round any hull in the way; and a man driven over by a fire leaps the same way and is lost.
//
// Only for show. The rules have already put them on the raft, or signed them on with that friend, or counted them
// dead (boarding.js, shipboard.js).

import { RAMPS as R } from './palette.js';
import { MEN_AT } from './pixels.js';
import { drawMan, dotColour, viewFor } from './crewArt.js';
import { clamp, rand } from './util.js';
import { nearestOnHull } from './hitbox.js';
import { lies } from './tow.js';

const RUN = 7;            // units a second they run for the side
const LEAP = { time: 0.6, out: 2.6, high: 2.4 }; // seconds in the air; units out from her side, and up, they leap
const WAIT = 1.7;         // seconds over which they go, one after another
const SWIM = { least: 2.6, within: 3.6 }; // units a second they swim, or as fast as gets them there in so many seconds
const LOST = 5;           // seconds a man with no raft to make for stays afloat
const LIFT = 0.5;         // how far up the screen height is drawn, as in effects.js

export class Overboard {
  /** `fx`: the map's own particles (`Effects`), for the splashes. */
  constructor(fx) {
    this.fx = fx;
    this.men = new Map(); // man -> how far he's got
    this.ships = [];      // every ship in the battle: nobody leaps onto another's deck, nor swims through her
  }

  clear() {
    this.men.clear();
  }

  get busy() {
    return this.men.size > 0;
  }

  /** Whether a man on a raft has yet to climb onto it. */
  has(c) {
    return this.men.has(c);
  }

  /** Everyone going from `ship` to `raft` leaps for it; from a ship blown up (`adrift`) they're in the water already. */
  abandon(ship, raft, adrift = false) {
    const H = ship.plan.deck.hatch;
    for (const c of raft.men) {
      if (adrift) {
        const a = rand(0, Math.PI * 2);
        const far = rand(0.4, 0.8) * ship.plan.length;
        this.men.set(c, { c, ship, raft, t: -rand(1.5, 3), phase: 'swim', x: ship.x + Math.cos(a) * far, y: ship.y + Math.sin(a) * far });
        continue;
      }
      // One who was below comes up by her hatch.
      const p = Math.abs(c.y) <= ship.plan.halfWidth(c.x) + 0.1 ? ship.plan.spot(c.x, c.y, 0.4) : { x: H ? H.x : 0, y: 0 };
      this.#leap(c, ship, p, raft, rand(0, WAIT));
    }
  }

  /** Men going from `ship` to swim to `to`, a friend grappled with her: each `{ c, x, y }`, and where on her deck he was. */
  swim(ship, to, men) {
    for (const { c, x, y } of men) this.#leap(c, ship, ship.plan.spot(x, y, 0.4), null, rand(0, WAIT / 2), to);
  }

  /** A man driven over the side by the fire, at (x, y) of her deck: nobody picks him up. */
  lose(c, ship, x, y) {
    this.#leap(c, ship, { x, y }, null, 0);
  }

  #leap(c, ship, p, raft, wait, to = null) {
    let side = Math.sign(p.y) || (c.id % 2 ? 1 : -1);
    // Another ship lying close along that side, he goes over the other.
    const clear = (k) => {
      const at = this.#world({ ship }, p.x, k * (ship.plan.halfWidth(p.x) + LEAP.out));
      return !this.ships.some((o) => o !== ship && !o.sinking && !o.escaped && nearestOnHull(o, at.x, at.y).d < 0.5);
    };
    if (!clear(side) && clear(-side)) side = -side;
    this.men.set(c, { c, ship, raft, to, t: -wait, phase: 'deck', lx: p.x, ly: p.y, side, x: 0, y: 0, ang: 0 });
  }

  /** `dt` seconds on; `rafts`: those still adrift (a man whose raft has been picked up is aboard already). */
  step(dt, rafts) {
    for (const [c, m] of this.men) {
      if (m.raft && !rafts.includes(m.raft)) {
        this.men.delete(c);
        continue;
      }
      if (m.to && !c.crossing?.swim) {
        this.men.delete(c); // got up her side, and on her deck now
        continue;
      }
      m.t += dt;
      if (m.t < 0) continue;
      if (m.phase === 'deck') {
        const edge = m.side * m.ship.plan.halfWidth(m.lx);
        const left = Math.abs(edge - m.ly);
        const go = RUN * dt;
        if (left > go) m.ly += Math.sign(edge - m.ly) * go;
        else Object.assign(m, { phase: 'leap', t: 0, ly: edge });
      } else if (m.phase === 'leap' && m.t >= LEAP.time) {
        const at = this.#world(m, m.lx, m.ly + m.side * LEAP.out);
        Object.assign(m, { phase: 'swim', t: 0, ...at, away: m.ship.heading + m.side * (Math.PI / 2) + rand(-0.7, 0.7) });
        this.fx.splash(at.x, at.y, true);
      } else if (m.phase === 'swim') {
        if (m.to) {
          this.#swimTo(m, dt);
          continue;
        }
        if (!m.raft) {
          const v = 2.2 * Math.exp(-m.t / 4) * dt;
          m.x += Math.cos(m.away) * v;
          m.y += Math.sin(m.away) * v;
          if (m.t > LOST) this.men.delete(c);
          continue;
        }
        const dx = m.raft.x - m.x, dy = m.raft.y - m.y;
        const d = Math.hypot(dx, dy);
        m.pace ??= Math.max(SWIM.least, d / SWIM.within);
        if (d < 1.8 || m.t > 8) {
          this.men.delete(c); // up onto the raft
          continue;
        }
        m.x += (dx / d) * m.pace * dt;
        m.y += (dy / d) * m.pace * dt;
      }
    }
  }

  /** A swimmer making for a ship: round the hulls in his way, then to her side, where he hangs on till he's hauled up. */
  #swimTo(m, dt) {
    const goal = nearestOnHull(m.to, m.x, m.y);
    m.way ??= this.#round(m, goal, m.to);
    const on = m.way[0] ?? goal;
    const legs = [...m.way, goal];
    const d = Math.hypot(on.x - m.x, on.y - m.y);
    if (!m.way.length && d < 1) return;
    let far = d;
    for (let i = 1; i < legs.length; i++) far += Math.hypot(legs[i].x - legs[i - 1].x, legs[i].y - legs[i - 1].y);
    const { t, time } = m.c.crossing;
    const go = Math.max(SWIM.least, far / Math.max(0.4, time - t - 0.6)) * dt;
    if (go >= d - 0.5 && m.way.length) m.way.shift();
    m.x += ((on.x - m.x) / (d || 1)) * Math.min(go, d);
    m.y += ((on.y - m.y) / (d || 1)) * Math.min(go, d);
  }

  /** The turns on the way from `p` to `q`, on ship `to`, that keep clear of the hulls between: round the nearer end of each. */
  #round(p, q, to, tries = 3) {
    const o = tries && this.ships.find((s) => s !== to && !s.escaped && !s.exploded && lies(s, p, q));
    if (!o) return [];
    const c = Math.cos(o.heading), n = Math.sin(o.heading);
    const side = Math.sign((p.y - o.y) * c - (p.x - o.x) * n) || 1;
    const { stem, stern } = o.plan.lines;
    const out = o.plan.beam / 2 + 2;
    let best = null;
    for (const lx of [stem + 2.5, stern - 2.5]) {
      const way = [this.#world({ ship: o }, lx, side * out), this.#world({ ship: o }, lx, -side * out)];
      const d = Math.hypot(way[0].x - p.x, way[0].y - p.y) + Math.hypot(way[1].x - q.x, way[1].y - q.y);
      if (!best || d < best.d) best = { way, d };
    }
    return [...best.way, ...this.#round(best.way[1], q, to, tries - 1)];
  }

  /** A point of her frame in the world, as she lies now. */
  #world(m, lx, ly) {
    const s = m.ship, c = Math.cos(s.heading), n = Math.sin(s.heading);
    return { x: s.x + lx * c - ly * n, y: s.y + lx * n + ly * c };
  }

  /** Those in the water, under the ships: a head, a ripple round it. `G`: the map as things are stamped on it (`glassOf`, fireArt.js). */
  drawLow(G) {
    this.#each(G, (m, d, ctx) => {
      if (m.phase !== 'swim') return;
      const p = G.cam.toScreen(m.x, m.y);
      const n = Math.max(1, Math.round(d));
      const X = Math.round(p.x * G.pr), Y = Math.round(p.y * G.pr) + (Math.floor(G.time * 2 + m.c.id) % 2 ? n : 0);
      ctx.fillStyle = R.sea[5];
      ctx.fillRect(X - 3 * n, Y + n, 6 * n, n);
      ctx.fillStyle = R.skin[(m.c.id % 4) + 1];
      ctx.fillRect(X - n, Y - n, 3 * n, 2 * n);
      ctx.fillStyle = R.hair[m.c.id % 2];
      ctx.fillRect(X - n, Y - 2 * n, 3 * n, n);
    });
  }

  /** Those still on her deck, or leaping, over the ships. */
  drawHigh(G) {
    this.#each(G, (m, d, ctx) => {
      if (m.phase === 'swim') return;
      const f = m.phase === 'leap' ? clamp(m.t / LEAP.time, 0, 1) : 0;
      const w = this.#world(m, m.lx, m.ly + m.side * LEAP.out * f);
      const p = G.cam.toScreen(w.x, w.y - LEAP.high * 4 * f * (1 - f) * LIFT);
      const X = p.x * G.pr, Y = p.y * G.pr;
      const n = Math.max(1, Math.round(d));
      if (d < MEN_AT) {
        ctx.fillStyle = dotColour(m.c);
        ctx.fillRect(Math.round(X - n), Math.round(Y - 2 * n), 2 * n, 2 * n);
        return;
      }
      const view = viewFor(m.ship.heading + (m.side * Math.PI) / 2);
      const frame = m.phase === 'leap' ? 'leap' : m.t < 0 ? 'stand' : Math.floor(G.time * 10 + m.c.id) % 2 ? 'walk1' : 'walk2';
      drawMan(ctx, m.c, X, Y, n, view, frame);
    });
  }

  #each(G, fn) {
    if (!this.men.size) return;
    const { ctx, cam } = G;
    const m0 = ctx.getTransform();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    for (const m of this.men.values()) {
      const at = m.phase === 'swim' ? m : m.ship;
      if (cam.inSight(at.x, at.y, 30, 0)) fn(m, G.d, ctx);
    }
    ctx.setTransform(m0);
  }
}
