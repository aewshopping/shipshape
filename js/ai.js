// Computer captain. At the start of each planning phase it tries a fan of
// candidate manoeuvres against a few guesses of what the player will do, and
// picks the one that gives the best mix of guns-on-target and safety.

import { GUNS, SIDES, TURN_TIME } from './config.js';
import { commandFromUV, poseAt } from './movement.js';
import { arcTarget } from './ship.js';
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
      const cmd = commandFromUV(u, v, me.stats);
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
  return [
    { weight: 0.4, cmd: last },
    { weight: 0.2, cmd: commandFromUV(0.5, 0, foe.stats) },
    { weight: 0.2, cmd: commandFromUV(0.35, 1, foe.stats) },
    { weight: 0.2, cmd: commandFromUV(0.35, -1, foe.stats) },
  ];
}

function evaluate(me, cmd, foe, foeCmd, aggression, fear) {
  const dt = TURN_TIME / SAMPLES;
  const myReload = { ...me.reload };
  const foeReload = { ...foe.reload };
  let score = 0;
  let pm = me.pose;
  let pf = foe.pose;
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
          score += 10 * aggression * (1 - 0.5 * a.dist / GUNS.range);
          myReload[side] = GUNS.reload;
        }
      }
      if (foeReload[side] <= 0) {
        const a = arcTarget(pf, side, pm);
        if (a) {
          score -= 9 * fear * (1 - 0.5 * a.dist / GUNS.range);
          foeReload[side] = GUNS.reload;
        }
      }
    }
    const d = Math.hypot(pm.x - pf.x, pm.y - pf.y);
    if (d < 32) score -= 6; // avoid ramming
  }

  // Set up the next turn: good range, enemy roughly abeam, not in their arcs.
  const dx = pf.x - pm.x;
  const dy = pf.y - pm.y;
  const d = Math.hypot(dx, dy) || 1;
  const ideal = GUNS.range * 0.6;
  score -= Math.abs(d - ideal) * 0.05;
  if (d > GUNS.range * 1.4) score -= (d - GUNS.range * 1.4) * 0.1;
  const rel = Math.atan2(dy, dx) - pm.heading;
  const abeam = Math.abs(Math.sin(rel)); // 1 when foe is directly to a side
  score += 4 * aggression * abeam * abeam;
  const relFoe = Math.atan2(-dy, -dx) - pf.heading;
  const exposed = Math.abs(Math.sin(relFoe));
  score -= 3 * fear * exposed * exposed;
  return score;
}
