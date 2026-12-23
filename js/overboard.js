// Men going over the side, as they're seen: from a ship going down (or left to
// the shoals, scuttled) each runs to the nearest rail, leaps for it, and
// strikes out for the raft, where he's drawn once he has climbed on
// (raftArt.js), or for a friend grappled with her, round any hull in the way; and a man driven over by a fire leaps the same way and is lost.
//
// Only for show. The rules have already put them on the raft, or counted them dead; those swimming to a friend they
// carry all the way to her side (`#swim` in boarding.js), and here they're only drawn where they've got to.

import { RAMPS as R } from './palette.js';
import { MEN_AT } from './pixels.js';
import { drawMan, dotColour, viewFor } from './crewArt.js';
import { clamp, rand } from './util.js';
import { nearestOnHull } from './hitbox.js';
import { leapSide } from './boarding.js';
import { TRANSFER } from './config.js';

const RUN = TRANSFER.toRail; // units a second they run for the side
const LEAP = { time: TRANSFER.air, out: TRANSFER.leapOut, high: 2.4 }; // seconds in the air; units out from her side, and up, they leap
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
      const was = this.men.get(c);
      if (was) {
        // Over the side already, making for a ship that has now gone too: he turns for the raft.
        Object.assign(was, { raft, to: null, t: was.phase === 'swim' ? 0 : was.t });
        continue;
      }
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
    for (const { c, x, y } of men) {
      const was = this.men.get(c);
      if (was) was.to = to; // in the water already
      else if (c.crossing) this.#leap(c, ship, ship.plan.spot(x, y, 0.4), null, c.crossing.wait, to, c.crossing.side);
    }
  }

  /** A man driven over the side by the fire, at (x, y) of her deck: nobody picks him up. */
  lose(c, ship, x, y) {
    this.#leap(c, ship, { x, y }, null, 0);
  }

  #leap(c, ship, p, raft, wait, to = null, side = leapSide(ship, p, this.ships, c.id)) {
    this.men.set(c, { c, ship, raft, to, t: -wait, phase: 'deck', lx: p.x, ly: p.y, side, x: 0, y: 0, ang: 0 });
  }

  /** `dt` seconds on; `rafts`: those still adrift (a man whose raft has been picked up is aboard already). */
  step(dt, rafts) {
    for (const [c, m] of this.men) {
      if (m.raft && !rafts.includes(m.raft)) {
        this.men.delete(c);
        continue;
      }
      if (m.to && !c.crossing?.swim && !(c.prisoner && this.#haul(m, dt))) {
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
          if (c.crossing?.at) Object.assign(m, { x: c.crossing.at.x, y: c.crossing.at.y });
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

  /** His ship taken while he was making for her, he swims on to her, a prisoner. Returns whether he's still in the water. */
  #haul(m, dt) {
    if (m.phase !== 'swim' || m.to.sinking) return m.phase !== 'swim';
    const goal = nearestOnHull(m.to, m.x, m.y);
    if (goal.d < 1) return false;
    const go = Math.min(1, (TRANSFER.swimSpeed * 2 * dt) / goal.d);
    m.x += (goal.x - m.x) * go;
    m.y += (goal.y - m.y) * go;
    return true;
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
