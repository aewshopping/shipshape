// Computer captain. It plays by exactly the same rules and stats as the
// player. At the start of each planning phase it:
//   1. decides which shot to load,
//   2. tries a fan of candidate manoeuvres against a few guesses of what the
//      player will do, scoring the best firing moments, raking angles and
//      ramming chances for both sides,
//   3. orders "fire as she bears" (one order for both batteries, as the
//      player has) only when the first moment a battery would bear promises
//      a worthwhile shot,
//   4. grapples and boards only with the stronger crew; otherwise stands to
//      repel boarders.

import { GUNS, SHIP, SIDES, TURN_TIME, HIT_FACE } from './config.js';
import { commandFromUV, holdSpeedU, poseAt } from './movement.js';
import { arcTarget } from './ship.js';
import { insideHull, entryFace } from './hitbox.js';
import { rangeMult, ammoRange, ramDamage } from './combat.js';
import { rand } from './util.js';

const SAMPLES = 12;

export function planEnemyMove(me, foe, { aggression = 1, caution = 1, noise = 2, fireThreshold = 0.75, threat = 5 } = {}) {
  chooseAmmo(me, foe);

  const predictions = predictFoe(foe);
  // Warier when taking on water or short of hands.
  const fear = caution * (me.floodFrac > 0.6 || me.crewFrac < 0.4 ? 1.4 : 1);
  // Impatient after hanging about at long range: close in and settle it.
  const apart = Math.hypot(foe.x - me.x, foe.y - me.y);
  me.aiPatience = apart > GUNS.range * 0.6 ? (me.aiPatience ?? 0) + 1 : 0;
  aggression *= 1 + Math.min(2, 0.25 * me.aiPatience);

  let best = null;
  let bestScore = -Infinity;
  for (const u of [0, 0.25, 0.5, 0.75, 1]) {
    for (const v of [-1, -0.7, -0.4, -0.15, 0, 0.15, 0.4, 0.7, 1]) {
      const cmd = commandFromUV(u, v, me);
      let score = 0;
      for (const p of predictions) {
        score += p.weight * evaluate(me, cmd, foe, p.cmd, aggression, fear, threat);
      }
      score += rand(-noise, noise);
      if (score > bestScore) {
        bestScore = score;
        best = cmd;
      }
    }
  }

  Object.assign(me.orders, planFire(me, best, foe, predictions, fireThreshold), planBoarding(me, foe));
  return best;
}

/**
 * Load round shot by default. To cripple a healthy, faster enemy, load chain
 * on one battery; to sweep the decks of a well-manned enemy at close range,
 * load grape on one battery. Keep round shot in the other, and prefer a
 * battery that is empty anyway, so nothing has to be drawn.
 */
function chooseAmmo(me, foe) {
  const has = (kind) => SIDES.some((s) => me.ammo[s] === kind);
  const d = Math.hypot(foe.x - me.x, foe.y - me.y);
  let want = null;
  if (has('chain')
    ? !(foe.sailFrac < 0.6 || foe.floodFrac > 0.6 || foe.speed < me.speed - 1) // one good chain broadside, then back to round
    : foe.sailFrac > 0.75 && foe.speed > me.speed + 2 && me.floodFrac <= foe.floodFrac) {
    want = 'chain';
  } else if (foe.crewFrac > 0.3 && d < ammoRange('grape') * (has('grape') ? 1.4 : 0.9)) {
    want = 'grape';
  }
  for (const s of SIDES) if (me.ammo[s] !== want) me.ammo[s] = 'round';
  if (!want || has(want)) return;
  const side = SIDES.reduce((a, b) => (me.readyIn(b) > me.readyIn(a) ? b : a));
  me.ammo[side] = want;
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

/** How worthwhile a broadside of `ammo` from `side` would be right now (0 = no shot). */
function shotValue(shooter, side, target, ammo, targetShip) {
  const a = arcTarget(shooter, side, target, ammoRange(ammo));
  if (!a) return 0;
  const useful = ammo === 'round' ? 1
    : ammo === 'grape' ? (targetShip.crewFrac > 0.3 ? 0.9 : 0.4)
    : targetShip.sailFrac > 0.6 ? 0.6 : 0.2;
  return rangeMult(a.dist) * faceMult(target, shooter) * useful;
}

/** Estimated ram damage if `a`'s prow is inside `b` at these poses. */
function ramValue(a, b) {
  const fx = Math.cos(a.heading);
  const fy = Math.sin(a.heading);
  const tip = { x: a.x + fx * 17, y: a.y + fy * 17, h: 2 };
  if (!insideHull(b, tip.x, tip.y, 2)) return 0;
  const back = { x: tip.x - fx * 6, y: tip.y - fy * 6, h: 2 };
  const face = entryFace(b, back, tip);
  const bf = { x: Math.cos(b.heading), y: Math.sin(b.heading) };
  // Inward normal of the struck face.
  let n;
  if (face === 'stern') n = bf;
  else if (face === 'bow') n = { x: -bf.x, y: -bf.y };
  else {
    const side = -(tip.x - b.x) * bf.y + (tip.y - b.y) * bf.x; // + = starboard
    n = side > 0 ? { x: bf.y, y: -bf.x } : { x: -bf.y, y: bf.x };
  }
  const closing = (a.speed * fx - b.speed * bf.x) * n.x + (a.speed * fy - b.speed * bf.y) * n.y;
  return ramDamage(closing, face === 'deck' ? 'side' : face, true);
}

function evaluate(me, cmd, foe, foeCmd, aggression, fear, threat) {
  const dt = TURN_TIME / SAMPLES;
  let score = 0;
  let pm = me.pose;
  let pf = foe.pose;
  const myBest = { port: 0, starboard: 0 };
  const foeBest = { port: 0, starboard: 0 };
  const myReady = { port: me.readyAt('port'), starboard: me.readyAt('starboard') };
  const foeReady = { port: foe.readyAt('port'), starboard: foe.readyAt('starboard') };
  // A broadside is only as heavy as the guns that will be loaded for it.
  const myPower = { port: me.board.firepower('port'), starboard: me.board.firepower('starboard') };
  const foePower = { port: foe.board.firepower('port'), starboard: foe.board.firepower('starboard') };
  let rammed = false;
  let gotRammed = false;
  for (let i = 1; i <= SAMPLES; i++) {
    const t = i * dt;
    pm = poseAt(me.pose, cmd, t);
    pf = poseAt(foe.pose, foeCmd, t);
    // Guns fire as they bear, so a side's shot is the first one it gets.
    for (const side of SIDES) {
      if (t >= myReady[side] && myBest[side] === 0) myBest[side] = shotValue(pm, side, pf, me.ammo[side], foe);
      if (t >= foeReady[side] && foeBest[side] === 0) foeBest[side] = shotValue(pf, side, pm, foe.ammo[side], me);
    }
    if (!rammed) {
      const r = ramValue(pm, pf);
      if (r > 0) { score += r * 0.6 * aggression; rammed = true; }
    }
    if (!gotRammed) {
      const r = ramValue(pf, pm);
      if (r > 0) { score -= r * 0.8 * fear; gotRammed = true; }
    }
  }
  // Assume both captains order every loaded broadside to fire as she bears.
  for (const side of SIDES) {
    score += 12 * aggression * myBest[side] * myPower[side];
    score -= threat * fear * foeBest[side] * foePower[side];
  }

  // Set up the next turn: good range, enemy roughly abeam, not in their arcs,
  // and ideally sitting off their stern.
  const dx = pf.x - pm.x;
  const dy = pf.y - pm.y;
  const d = Math.hypot(dx, dy) || 1;
  const ideal = GUNS.range * 0.45;
  score -= Math.abs(d - ideal) * 0.05;
  // Hanging about out of range wins nothing: close the distance.
  if (d > GUNS.range * 0.9) score -= (d - GUNS.range * 0.9) * 0.2 * aggression;
  const rel = Math.atan2(dy, dx) - pm.heading;
  const abeam = Math.abs(Math.sin(rel));
  if (d < GUNS.range) score += 3 * aggression * abeam * abeam;
  const relFoe = Math.atan2(-dy, -dx) - pf.heading;
  const exposed = Math.abs(Math.sin(relFoe));
  score -= 3 * fear * exposed * exposed;
  if (Math.cos(relFoe) < -0.8) score += 4 * aggression; // astern of them
  if (Math.cos(relFoe) > 0.85 && d < 60) score -= 3 * fear; // across their bows: ram danger
  // Lying stopped makes a steady gun platform, but she can't turn to answer a threat.
  score -= Math.max(0, SHIP.minSpeed - cmd.v1) * 0.4 * fear;
  return score;
}

/**
 * Decide whether to order her to fire as she bears. The guns will go off at
 * the first moment the enemy comes into an arc, so only give the order when
 * that first shot, from either battery, is on average worth taking. It's one
 * order for both batteries, as the player has.
 */
/**
 * Boarding orders, from the hands each side has left (as plain to the other
 * captain as the guns): with clearly more, grapple her when alongside; with
 * more, board; otherwise stand to repel boarders, where her men fight on
 * their own deck with their captain's eye on them. Once boarders are
 * fighting, she answers what she sees: boarded herself, she calls her men
 * home to repel; her own boarding party losing, she recalls it.
 */
function planBoarding(me, foe) {
  const mine = me.board.crewAlive;
  const theirs = Math.max(1, foe.board.crewAlive);
  const up = (c) => c.alive && !c.prisoner && !c.raft;
  const invaders = foe.board.crew.filter((c) => up(c) && c.aboard === me.board).length;
  const away = me.board.crew.filter((c) => up(c) && c.aboard === foe.board).length;
  const defenders = foe.board.crew.filter((c) => up(c) && !c.aboard).length;
  // Locked together by a ram with the hands to win: make fast before she works free.
  const grapple = (mine >= theirs * 1.5 && mine >= 10) || (!!me.lash?.ram && mine >= theirs * 1.2);
  let board = mine >= theirs * 1.2;
  // Boarders on her own deck: unless she has them well beaten, keep her people home to
  // repel them, where they fight hardest. A boarding party losing on the enemy's deck comes home.
  if (invaders && mine < theirs * 2) board = false;
  if (away && away < defenders * 0.7 && mine < theirs * 2) board = false;
  return { grapple, board };
}

function planFire(me, cmd, foe, predictions, threshold) {
  const orders = { port: false, starboard: false };
  const steps = 30;
  for (const side of SIDES) {
    const ready = me.readyAt(side);
    if (!Number.isFinite(ready)) continue;
    let gain = 0;
    let chance = 0;
    for (const p of predictions) {
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * TURN_TIME;
        if (t < ready) continue;
        const v = shotValue(poseAt(me.pose, cmd, t), side, poseAt(foe.pose, p.cmd, t), me.ammo[side], foe);
        if (v > 0) {
          // Chain shot is judged by what it does to the rigging, not the hull.
          gain += p.weight * (v - threshold * (me.ammo[side] === 'chain' ? 0.5 : 1));
          chance += p.weight;
          break;
        }
      }
    }
    orders[side] = chance > 0 && gain > 0;
  }
  const fire = orders.port || orders.starboard;
  return { port: fire, starboard: fire };
}
