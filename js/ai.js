// Computer captain. At the start of each planning phase it tries a fan of
// candidate manoeuvres against a few guesses of what the player will do, and
// picks the one that gives the best mix of guns-on-target, raking angles,
// ramming chances and safety.

import { GUNS, SIDES, TURN_TIME, RAM, HIT_FACE } from './config.js';
import { commandFromUV, holdSpeedU, poseAt } from './movement.js';
import { arcTarget } from './ship.js';
import { insideHull } from './hitbox.js';
import { rand } from './util.js';

const SAMPLES = 12;

export function planEnemyMove(me, foe, { aggression = 1, caution = 1, noise = 2.5 } = {}) {
  const predictions = predictFoe(foe);
  const healthFrac = me.health / me.maxHealth;
  const fear = caution * (healthFrac < 0.35 ? 1.4 : 1);

  let best = null;
  let bestScore = -Infinity;
  for (const u of [0, 0.25, 0.5, 0.75, 1]) {
    for (const v of [-1, -0.7, -0.4, -0.15, 0, 0.15, 0.4, 0.7, 1]) {
      const cmd = commandFromUV(u, v, me);
      let score = 0;
      for (const p of predictions) {
        score += p.weight * evaluate(me, cmd, foe, p.cmd, aggression, fear);
      }
      score += rand(-noise, noise);
      if (score > bestScore) {
        bestScore = score;
        best = cmd;
      }
    }
  }
  return best;
}

function predictFoe(foe) {
  const last = foe.command;
  const hold = holdSpeedU(foe);
  return [
    { weight: 0.4, cmd: commandFromUV(last.u ?? hold, last.v ?? 0, foe) },
    { weight: 0.2, cmd: commandFromUV(hold, 0, foe) },
    { weight: 0.2, cmd: commandFromUV(0.3, 1, foe) },
    { weight: 0.2, cmd: commandFromUV(0.3, -1, foe) },
  ];
}

/** Damage multiplier for shots from `from` striking a ship at pose `to`. */
function faceMult(to, from) {
  const dx = from.x - to.x;
  const dy = from.y - to.y;
  const d = Math.hypot(dx, dy) || 1;
  const along = (dx * Math.cos(to.heading) + dy * Math.sin(to.heading)) / d;
  if (along < -0.8) return HIT_FACE.stern;
  if (along > 0.8) return HIT_FACE.bow;
  return 1;
}

/** Estimated ram damage if `a`'s prow is inside `b` at these poses. */
function ramValue(a, b) {
  const tip = {
    x: a.x + Math.cos(a.heading) * RAM.prow,
    y: a.y + Math.sin(a.heading) * RAM.prow,
  };
  if (!insideHull(b, tip.x, tip.y, 2)) return 0;
  const fx = Math.cos(a.heading);
  const fy = Math.sin(a.heading);
  const closing = a.speed - b.speed * (Math.cos(b.heading) * fx + Math.sin(b.heading) * fy);
  if (closing < RAM.minClosing) return 0;
  const head = Math.cos(a.heading - b.heading);
  const face = head > 0.7 ? RAM.face.stern : head < -0.7 ? RAM.face.bow : RAM.face.side;
  return closing * RAM.damagePerSpeed * face;
}

function evaluate(me, cmd, foe, foeCmd, aggression, fear) {
  const dt = TURN_TIME / SAMPLES;
  const myReload = { ...me.reload };
  const foeReload = { ...foe.reload };
  let score = 0;
  let pm = me.pose;
  let pf = foe.pose;
  let rammed = false;
  let gotRammed = false;
  for (let i = 1; i <= SAMPLES; i++) {
    const t = i * dt;
    pm = poseAt(me.pose, cmd, t);
    pf = poseAt(foe.pose, foeCmd, t);
    for (const side of SIDES) {
      myReload[side] -= dt;
      foeReload[side] -= dt;
      if (myReload[side] <= 0) {
        const a = arcTarget(pm, side, pf);
        if (a) {
          score += 10 * aggression * (1 - 0.5 * a.dist / GUNS.range) * faceMult(pf, pm);
          myReload[side] = GUNS.reload;
        }
      }
      if (foeReload[side] <= 0) {
        const a = arcTarget(pf, side, pm);
        if (a) {
          score -= 9 * fear * (1 - 0.5 * a.dist / GUNS.range) * faceMult(pm, pf);
          foeReload[side] = GUNS.reload;
        }
      }
    }
    if (!rammed) {
      const r = ramValue(pm, pf);
      if (r > 0) { score += r * 0.8 * aggression; rammed = true; }
    }
    if (!gotRammed) {
      const r = ramValue(pf, pm);
      if (r > 0) { score -= r * fear; gotRammed = true; }
    }
    const d = Math.hypot(pm.x - pf.x, pm.y - pf.y);
    if (d < 30 && !rammed) score -= 2; // pointless scraping
  }

  // Set up the next turn: good range, enemy roughly abeam, not in their arcs,
  // and ideally sitting off their stern.
  const dx = pf.x - pm.x;
  const dy = pf.y - pm.y;
  const d = Math.hypot(dx, dy) || 1;
  const ideal = GUNS.range * 0.6;
  score -= Math.abs(d - ideal) * 0.05;
  if (d > GUNS.range * 1.4) score -= (d - GUNS.range * 1.4) * 0.1;
  const rel = Math.atan2(dy, dx) - pm.heading;
  const abeam = Math.abs(Math.sin(rel));
  score += 4 * aggression * abeam * abeam;
  const relFoe = Math.atan2(-dy, -dx) - pf.heading;
  const exposed = Math.abs(Math.sin(relFoe));
  score -= 3 * fear * exposed * exposed;
  if (Math.cos(relFoe) < -0.8) score += 3 * aggression; // astern of them
  return score;
}
