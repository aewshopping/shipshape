// Computer captain. It plays by exactly the same rules and stats as the
// player. At the start of each planning phase it:
//   1. decides which shot to load (never chain with an enemy's boat near:
//      round shot stoves her in, grape cuts down the men at her oars),
//   2. tries a fan of candidate manoeuvres against a few guesses of what the
//      player will do (each ship sailing by her own stats), scoring the best
//      firing moments, raking angles and ramming chances for both sides; she
//      lies at a range suited to her guns' weight (`AI_RANGE`), brings guns in
//      her bow to bear by pointing at the enemy, and under oars lies still and
//      pivots as readily as she sails,
//   3. orders "fire as she bears" (one order for both batteries, as the
//      player has) only when the first moment a battery would bear promises
//      a worthwhile shot, or while an enemy's boat pulls within reach of her guns,
//   4. grapples and boards only with the stronger crew (with her guns all
//      dismounted, runs the enemy aboard if she has a few more hands than he
//      has, else runs for the edge of the map and away); otherwise stands to repel boarders,
//      and strikes when boarders have her hopelessly beaten,
//   5. sets her crew's order of duties: holed, the leaks before the surgeons;
//      sinking, before the guns too,
//   6. sends hands across (`planTransfers`) to take possession of an enemy that
//      has struck, or to help a consort short of hands, when she can spare them and no enemy lies in the way;
//      and boards a near enemy with only a handful of hands left from a boat,
//      with numbers enough to carry her even with her captain standing,
//   7. keeps well clear of a ship with powder aboard and a fire taking hold of her, casting off from her if she must,
//      and with no gun left, too few hands to board and the enemy close, may set her own ship alight and run her at him.
//
// In a fleet action it fights the nearest enemy, keeps an eye on the others'
// broadsides, keeps clear of its consorts, casts off from a prize it has
// taken while there's still fighting to do, and goes to win back a consort the
// enemy has carried, if her prize crew are few enough. A ship it takes while
// the fight goes on it sails as one of its own if she can fight (`planPrize`),
// otherwise it scuttles her.
//
// A ship that is no man-of-war (her hull's `role`) goes about her own business instead (`SHY`): a boat lies quiet,
// barely making way, and pulls away from any enemy ship or boat that comes near; a trawler or whaler works her fishing ground
// at a trawler's crawl, and runs when an enemy comes near (`FISH`); a merchantman holds her
// course on passage until an enemy comes within gunshot. Running, each keeps out of the enemy's arcs and leans
// toward the nearest edge of the map. None of
// them seeks a fight: no grappling, no boarding, no parties sent to board; she fires as she bears if she has guns,
// stands to repel, and strikes like any other.
//
// Before the battle it deploys its squadron in line ahead in its zone
// (`planDeployment`). It also captains any of the player's ships he hands
// over to it (her own captain), with the same knowledge and once he has
// given his own orders; in one of his fleets it keeps her to the fleet's
// course and only fights her guns and crew.

import { pilotOf, sailingDistance, sailToEdge } from './navigate.js';
import { GUNS, MORTAR, SHIP, SIDES, BOW, BATTERIES, TURN_TIME, HIT_FACE, DEPLOY, DUTIES, AI_DUTIES, AI_RANGE, GUN_WEIGHTS, TRANSFER, FISH, SHY, TERRAIN, MUSKET, RAM, FIRE, isRound, edgeGap } from './config.js';
import { minCrewOf, maySendTo, groupOf, muster } from './boarding.js';
import { commandFromUV, holdSpeedU, poseAt, pivots, maxTurnFor, steerFactor } from './movement.js';
import { arcTarget } from './ship.js';
import { carryOf, reachOf } from './bluffs.js';
import { insideHull, entryFace, hullGap, hullsApart } from './hitbox.js';
import { rangeMult, ammoRange, ramDamage } from './combat.js';
import { debrisReach } from './fire.js';
import { rand, wrapAngle } from './util.js';
import { inZone, clearOf, afloat, layAstern, layDefault } from './fleet.js';
import { boundFor, overEdge } from './errand.js';

const SAMPLES = 12;
/** Ships closer than this (centre to centre) are in danger of running aboard each other. */
const KEEP_CLEAR = 46;
/** How much the other enemies' guns and positions count, beside the one she's fighting. */
const OTHERS = 0.4;
// With every gun gone, she runs the enemy aboard if she has this many hands to each of his (as many, if he has no
// guns either); else she keeps clear.
const UNARMED_BOARD = 1.1;
// How hard she presses after an enemy with no guns left: score lost a unit she'd end the turn beyond her range.
const HUNT = 0.3;
// How hard she runs for the edge of the map when she can neither fight nor board: score lost a unit she'd end short of it.
const RUN = 0.3;
// A bomb ship (`bombard`): the range she likes best is between `near` and `far` units; an enemy with guns within `close`
// has her running, for `run` of score a unit she puts between them. Score lost a radian her bow is off him (`aim`), a unit
// too far (`reach`) or too near (`room`), and a unit a second of way still on her when the mortar bears (`still`).
const BOMB = { near: 130, far: 238, close: 62, run: 0.3, aim: 30, reach: 0.4, room: 0.15, still: 1 };
const BOMB_ROOM = 25; // units of the range she likes left to her, however far a battery's guns reach
// What her enemy makes of a shell thrown at him, against a gun's shot well placed; and how near he reckons her, against
// any other ship as far off, in choosing whom to fight.
const SHELL_WORTH = 6;
const BOMB_FIRST = 0.85;
// How a captain deals with an enemy battery (`Ship.fort`): she reckons it this much further off than any ship, as it can't
// come after her; ends a turn before its guns the worse by up to `front` of score, however far off its loading is; is
// content with a shot at its walls this much poorer than any other; and with this many hands to each of the garrison's
// (and enough of them) lands her people to storm it, keeping out of its arc as she comes.
const FORT_LAST = 1.25;
const STORM = { front: 9, shot: 0.12, odds: 1.6, hands: 12 };
// Making her way to the enemy, out of range or round the land (`apartAsSailed`): a radian off the way to him costs
// as much as this many units further to sail, and each unit of speed short of steerage way as much as this many.
const WAY_AIM = 25;
const WAY_STEERAGE = 4;
// Lying stopped with no gun of hers bearing for this many turns, she gets under way, and holds to it for so many: with no way
// on she can't turn, and gathering it first carries her further off, so left to weigh each turn alone she'd lie there
// for ever. Each unit of speed short of steerage way then costs her this much of score.
const STIR_AFTER = 2;
const STIR_FOR = 3;
const STIR = 6;
// Aground: radians off the way to deeper water she turns hard over before working off ahead (`workOff`).
const WORK_OFF = 0.5;
// On open water these count from this share of her range, in full this share further out.
const WAY_FROM = 0.9;
const WAY_FULL = 0.3;
// A ship still fighting keeps this many units clear of the edge of the map, losing up to `STAY` of score as she nears
// it, and `ENTER` if she'd sail off it and so leave the battle.
const KEEP_OUT = 100;
const STAY = 1000;
const ENTER = 100000;

// A ship afire, with powder aboard, is a danger once this share of her deck is alight or burnt; ending a turn beside her
// with her about to blow up costs this much of score, falling to nothing at the edge of where her wreckage would come down.
const AFIRE = 0.2;
const DREAD = 45;
// ...and ending it so near any ship afire that the flames may leap to her, this much, falling to nothing at this many units between their sides.
const CATCH = 25;
const CATCH_NEAR = 8;

/** What she is, if no man-of-war: `boat`, `fishing` or `merchant` (her hull's `role`), else null. */
const roleOf = (ship) => ship.stats.hull?.role ?? null;

/** Her mortar, if she has one and it's still fit to throw a shell (and not going over the side). */
const mortarOf = (ship) => (ship.plan.mortar ? ship.board.guns.find((g) => g.w.blast && g.working) ?? null : null);

/** The order to lie at anchor, for a ship with no business to go anywhere. */
const lieTo = (me) => {
  me.orders.anchor = true;
  return commandFromUV(0, 0, me);
};

/** Men standing (alive, not taken, not adrift). */
const up = (c) => c.alive && !c.prisoner && !c.raft;

/**
 * Plan `me`'s move. `foe` is the enemy in a duel; in a fleet action pass
 * `ships` (every ship in the fight) and `planned` (consorts whose moves are
 * already plotted this turn), and she picks her own. `boats` are the boats
 * pulling between ships, which she fires on if the enemy's come near.
 * She runs for the edge of the map (`MAP`) if she can neither fight nor board. `island` is the
 * land lying off the battle (`Island` or `Archipelago`, chart.js), if any: she keeps off it, knows it stops shot,
 * and reckons how far a ship lies beyond it as she'd have to sail round it (`navigate.js`). `leave`, a point on the edge of the map, is where she's
 * to get out of the battle by, seeking no more fighting: she makes for it, firing on whoever comes near.
 */
export function planEnemyMove(me, foe, { aggression = 1, caution = 1, noise = 2, fireThreshold = 0.75, threat = 5, ships = null, planned = new Set(), boats = [], course = null, island = null, leave = null } = {}) {
  const fleet = ships ?? [me, foe];
  me.orders.anchor = false; // (let go again below by a ship with reason to lie there)
  // Neutrals, and any ship that passes for one, are no enemies of hers; a neutral shuns a side that has harmed her.
  const enemies = fleet.filter((s) => s.alive && (me.neutral ? me.wary.has(s.side) : me.knowsFoe(s)));
  // The nearest first, a bomb ship reckoned nearer than she is: she's best dealt with soon, and close aboard.
  const reckon = (s) => Math.hypot(s.x - me.x, s.y - me.y) * (mortarOf(s) ? BOMB_FIRST : s.fort && !me.fort ? FORT_LAST * (s.spiked ? 3 : 1) * (me.chasing ? 20 : 1) : 1); // (out after a ship that's getting away, she only fires on a battery as she goes by)
  enemies.sort((p, q) => reckon(p) - reckon(q));
  const main = foe && enemies.includes(foe) ? foe : enemies[0] ?? (foe && !me.neutral && !foe.seemsNeutral ? foe : null);
  if (me.fort) return manBattery(me, enemies, boats, fleet, fireThreshold, island);
  // At anchor in a port she lies there, under its batteries, till an enemy comes in or she's hurt.
  if (me.riding) {
    // (One with another's people to send home, or nobody left there to lie by, doesn't wait to be come at.)
    if (!(me.hostess && !me.unaware && !me.owes && me.hostess.side !== me.side) && me.crewFrac === 1 && !me.floodFrac && !boatInReach(me, boats) && !enemies.some((s) => Math.hypot(s.x - me.x, s.y - me.y) < DEPLOY.slip)) return lieTo(me);
    me.riding = false;
  }
  // Moored under repair, or with half her people ashore, she lies there whatever comes, and only fights her guns.
  if (me.moored && me.team === me.origin) course ??= lieTo(me);
  const others = enemies.filter((s) => s !== main && Math.hypot(s.x - me.x, s.y - me.y) < GUNS.range * 1.6);
  const consorts = fleet.filter((s) => s !== me && !s.sinking && !s.escaped && !enemies.includes(s));
  const inWay = [...consorts, ...fleet.filter((s) => s.ruin)]; // hulls to keep clear of, and the ruins of batteries
  // No man-of-war: she seeks no fight, only her own business, and keeps clear of trouble.
  const role = roleOf(me);
  // A consort carried by the enemy, near and lightly held: go and take her back.
  const prize = role ? null : rescueTarget(me, fleet, main);
  // Her guns all dismounted: she can't fight him with them. With the hands she runs him aboard, else she
  // keeps out of his arcs (the guns she weighs are none, so the moves are scored only by his).
  // (Never with her own deck alight: a burning ship laid aboard an enemy is a trick these captains don't know.)
  // A battery she has the hands to storm she runs aboard likewise, from its flank or its open back.
  const storm = !role && !prize && !!main?.fort && main.board.workingGuns > 0 && storms(me, main);
  const boardIt = !role && !prize && main && (storm || unarmed(me, main)) && !me.board.blaze?.alight;
  // His guns all dismounted and hers not: he can only run or try to board her, so she hunts him down to her range.
  const hunt = !role && !prize && !boardIt && main && me.board.workingGuns && !main.board.workingGuns ? {
    range: GUNS.range * standOff(me),
    dist: (cmd, foeCmd) => {
      return sailingDistance(memo.pilot, poseAt(me.pose, cmd), poseAt(main.pose, foeCmd));
    },
  } : null;
  // What every move she weighs would work out alike, and her chart of the way round the land.
  const memo = { tracks: new Map(), consorts: new Map(), guns: new Map(), island, pilot: pilotOf(island, me.stats.draught), draught: me.draught };
  // No guns, and too few hands to board: she runs for the edge of the map, keeping out of his arcs as she goes.
  const haven = !role && !prize && !boardIt && main && !me.board.workingGuns;
  const target = prize ?? main;
  planDuties(me);
  // With no enemy that she knows of left in sight, a man-of-war stands on as a merchantman on passage does.
  // (Nor does one who doesn't know there's an enemy near leave off what she's about.)
  if ((role || !target || leave) && !course) return goAbout(me, role ?? 'merchant', { enemies, main, boats, consorts, inWay, planned, noise, fireThreshold, island, leave });
  // With no gun left to fight, she's better without their weight: running or closing to board, she heaves them over.
  me.orders.heave = (haven || boardIt) && !me.lash ? me.board.guns.filter((g) => !g.working && !g.over && !g.heave).map((g) => g.id) : [];
  if (!target) return course;

  // An enemy boat pulling across within reach of her guns this turn.
  const boatNear = boatInReach(me, boats);
  chooseAmmo(me, main ?? target, boatNear);
  const predictions = predictFoe(target);
  const guesses = new Map(others.map((o) => [o, predictFoe(o)[0].cmd]));
  // Warier when taking on water or short of hands.
  const fear = caution * (me.floodFrac > 0.6 || me.crewFrac < 0.4 ? 1.4 : 1);
  // Impatient after hanging about at long range: close in and settle it.
  const apart = Math.hypot(target.x - me.x, target.y - me.y);
  me.aiPatience = apart > GUNS.range * 0.6 ? (me.aiPatience ?? 0) + 1 : 0;
  aggression *= 1 + Math.min(2, 0.25 * me.aiPatience);
  // A bomb ship has a way of fighting of her own: she lies off, bow on and still, and throws her shells.
  const bomber = !prize && !!mortarOf(me);
  const stir = !bomber && getUnderWay(me, target, island);

  // Her course already set (keeping station in a fleet's line): she only chooses when to fire.
  let best = course;
  let bestScore = -Infinity;
  if (!course) for (const u of [0, 0.25, 0.5, 0.75, 1]) {
    for (const v of [-1, -0.7, -0.4, -0.15, 0, 0.15, 0.4, 0.7, 1]) {
      const cmd = commandFromUV(u, v, me);
      let score = 0;
      for (const p of predictions) {
        if (hunt) score -= p.weight * HUNT * Math.max(0, hunt.dist(cmd, p.cmd) - hunt.range);
        if (bomber) {
          score += p.weight * bombard(me, cmd, target, p.cmd, memo);
          continue;
        }
        score += p.weight * (prize ? alongside(me, cmd, prize, memo) : boardIt ? closeWith(me, cmd, main, p.cmd, memo) - (storm ? exposure(me, cmd, main, p.cmd, memo) + dread(poseAt(me.pose, cmd), main) : 0) : evaluate(me, cmd, target, p.cmd, aggression, fear, threat, memo));
      }
      if (haven) {
        // As far as she'd still have to sail to it: round the land, if it lies between.
        const end = poseAt(me.pose, cmd);
        score -= RUN * Math.max(0, sailToEdge(memo.pilot, end.x, end.y, edgeGap(end.x, end.y)));
      } else score -= keepOff(me, cmd, memo); // still fighting: she keeps well clear of the edge, or she'd leave by mistake
      for (const [o, guess] of guesses) score += OTHERS * (bomber ? -exposure(me, cmd, o, guess, memo) : evaluate(me, cmd, o, guess, aggression, fear, threat, memo));
      score -= crowding(me, cmd, inWay, planned, memo);
      score -= seaRoom(me, cmd, memo);
      if (stir) score -= STIR * Math.max(0, me.stats.minSpeed - cmd.v1);
      if (!me.board.fired) score -= heat(me, cmd, fleet);
      score += rand(-noise, noise);
      if (score > bestScore) {
        bestScore = score;
        best = cmd;
      }
    }
  }

  // On the bottom her moves don't go as plotted: she swings her head toward deeper water and works off.
  if (!course && me.ground && !me.settled && island) best = workOff(me, island);
  const fire = main ? planFire(me, best, main, predictFoe(main), fireThreshold, island) : { port: false, starboard: false };
  // An enemy boat pulling across: let the guns fire as she bears, or she'll come alongside unhurt.
  if (boatNear) fire.port = fire.starboard = true;
  Object.assign(me.orders, fire, planBoarding(me, main, fleet, prize), { sparing: true }); // (his irons are never for a neutral)
  if (role) Object.assign(me.orders, peaceable(me));
  // Her own deck alight, or the enemy's, she throws no irons (but may hold on to a ship she has already).
  if ((me.board.blaze?.alight || main?.board.blaze?.alight) && !me.lash) me.orders.grapple = false;
  return best;
}

/**
 * A battery's orders for the turn: it stays where it is, its guns on the nearest enemy they bear on (else on the
 * nearest of all), its furnace kept going, and its people ready to repel.
 */
function manBattery(me, enemies, boats, fleet, fireThreshold, island) {
  const still = commandFromUV(0, 0, me);
  planDuties(me);
  me.orders.heave = [];
  const boatNear = boatInReach(me, boats);
  const bearing = (side) => enemies.find((e) => arcTarget(me, side, e, reachOf('round', me.stand), island));
  const main = me.board.batteries.map(bearing).find(Boolean) ?? enemies[0] ?? null;
  if (main && !me.bowOnly) {
    // A bastion's two sides may each have an enemy of its own: each loads for his, and fires on him.
    for (const side of me.board.batteries) {
      const foe = bearing(side) ?? main;
      me.ammo[side] = grapeAt(me, foe, me.ammo[side] === 'grape') ? 'grape' : me.plan.furnaces.length ? 'hot' : 'round';
      const fire = planFire(me, still, foe, predictFoe(foe), fireThreshold, island, [side]);
      me.orders[side] = boatNear || fire.port;
    }
  } else if (main) {
    chooseAmmo(me, main, boatNear);
    const fire = planFire(me, still, main, predictFoe(main), fireThreshold, island);
    if (boatNear) fire.port = fire.starboard = true;
    Object.assign(me.orders, fire);
  }
  Object.assign(me.orders, planBoarding(me, main, fleet), { sparing: true });
  return still;
}

/** Whether grape will serve against `foe`: men enough on his deck and near enough, or a little further if it's `loaded` already. */
const grapeAt = (me, foe, loaded) => foe.crewFrac > 0.3 && Math.hypot(foe.x - me.x, foe.y - me.y) < ammoRange('grape') * (loaded ? 1.4 : 0.9);

/** Whether she has the hands to storm the battery `foe`, and it isn't about to go up. */
function storms(me, foe) {
  if (peril(foe)) return false;
  const mine = me.board.crewAlive;
  return mine >= STORM.hands && mine >= STORM.odds * Math.max(1, muster(foe).hands);
}

/** What it's worth not to end a move (at pose `at`) in front of the battery `foe`, whose guns bear only ahead: the more nearly before them, the worse. */
function dread(at, foe) {
  const off = Math.atan2(at.y - foe.y, at.x - foe.x) - foe.heading;
  return foe.board.workingGuns ? STORM.front * Math.max(0, Math.cos(off)) : 0;
}

/** The share of a shot from `from` that gets past the walls of a battery `ship`, lying as she does; all of it into any other ship. */
function pastWalls(ship, to, from) {
  if (!ship.fort) return 1;
  const c = Math.cos(to.heading), s = Math.sin(to.heading), dx = from.x - to.x, dy = from.y - to.y;
  const x = dx * c + dy * s, y = dy * c - dx * s;
  const d = Math.hypot(x, y) || 1;
  return ship.board.letsIn(-x / d, -y / d);
}

/**
 * How well a move suits a bomb ship: to end it at the long range where her enemy's guns can't reach her, her bow toward
 * him so the mortar bears, and lying as still as may be, for she shoots the better; but if he's come close, to be off,
 * out of his arcs, as fast as she'll go.
 */
function bombard(me, cmd, foe, foeCmd, memo) {
  const mine = track(me, cmd, memo);
  const his = track(foe, foeCmd, memo);
  const a = mine[SAMPLES - 1];
  const b = his[SAMPLES - 1];
  const d = sailingDistance(null, a, b);
  const hurt = exposure(me, cmd, foe, foeCmd, memo);
  const armed = foe.board.workingGuns > 0;
  if (Math.hypot(foe.x - me.x, foe.y - me.y) < (armed ? BOMB.close : MORTAR.minRange)) return BOMB.run * d - hurt;
  const off = Math.abs(wrapAngle(Math.atan2(b.y - a.y, b.x - a.x) - a.heading));
  const wide = Math.max(0, off - MORTAR.arcHalf * 0.7);
  const far = Math.max(0, d - BOMB.far);
  // (A battery on raised ground reaches further, and her mortar further still: she keeps out of it.)
  const near = foe.stand ? Math.max(BOMB.near, Math.min(BOMB.far - BOMB_ROOM, reachOf('round', foe.stand))) : BOMB.near;
  let score = -hurt - BOMB.aim * wide - BOMB.reach * far - BOMB.room * Math.max(0, near - d);
  // With the mark in her arc and in range she takes her way off; otherwise she keeps enough on her to steer by.
  if (!wide && !far) score -= BOMB.still * cmd.v1;
  else score -= WAY_STEERAGE * 0.5 * Math.max(0, me.stats.minSpeed - cmd.v1);
  return score;
}

/** Whether she has lain idle too long (`STIR_AFTER`), stopped where no gun of hers bears on `foe`, and must get under way. */
function getUnderWay(me, foe, island) {
  const idle = me.speed < me.stats.minSpeed / 2 && !me.lash && !me.ground && !pivots(me)
    && !me.board.batteries.some((side) => arcTarget(me, side, foe, GUNS.range, island));
  me.aiIdle = idle ? (me.aiIdle ?? 0) + 1 : 0;
  if (me.aiIdle >= STIR_AFTER) me.aiStir = STIR_FOR;
  else if (me.aiStir > 0) me.aiStir--;
  return me.aiStir > 0;
}

/** Whether she's burning so that her magazine may go up: how near it is to it (0-1), 0 while it's no danger yet. A battery its people have run from is as near as can be. */
function peril(s) {
  if (s.fort && s.alive && s.board.condemned) return 1;
  const F = s.board.blaze;
  if (!F?.alight || !s.board.powder || s.sinking || F.share < AFIRE) return 0;
  return Math.min(1, F.share / FIRE.magazine);
}

/** What a move costs her for ending near ships about to blow up, or close enough to one afire to catch it from her. */
function heat(me, cmd, ships) {
  let cost = 0;
  for (const s of ships) {
    const p = peril(s);
    if (s === me || (!p && !s.board.blaze?.alight) || s.sinking || s.escaped) continue;
    const end = poseAt(me.pose, cmd);
    if (s.board.blaze?.alight && !hullsApart(end, s, CATCH_NEAR)) cost += CATCH * Math.max(0, 1 - hullGap(end, s).dist / CATCH_NEAR);
    cost += DREAD * p * Math.max(0, 1 - Math.hypot(end.x - s.x, end.y - s.y) / debrisReach(s));
  }
  return cost;
}

/**
 * A ship that is no man-of-war goes about her business (`role`): a boat lies quiet, a trawler works her ground at a
 * crawl, a merchantman holds her course on passage; any of them, with an enemy ship or boat near, runs, out
 * of his arcs and toward the nearest edge of the map. She fires as she bears if she has guns, stands to repel,
 * and strikes like any other. A neutral does the same, but has no enemies until a side harms her, and only ever runs. One bound off the map at
 * some place on it (`leave`, or on passage) makes for that whoever's near, and for no other edge.
 */
function goAbout(me, role, { enemies, main, boats, consorts, inWay, planned, noise, fireThreshold, island, leave = null }) {
  const near = role === 'fishing' ? FISH.near : role === 'merchant' ? GUNS.range : SHY.near;
  const within = (o) => Math.hypot(o.x - me.x, o.y - me.y) < near;
  const ships = enemies.filter((e) => !e.struck && within(e));
  const foeBoats = boats.filter((b) => b.alive && (me.neutral ? me.wary.has(b.side) : b.side !== me.side && !b.guise) && within(b));
  const running = ships.length > 0 || foeBoats.length > 0;
  const memo = { tracks: new Map(), consorts: new Map(), guns: new Map(), island, pilot: pilotOf(island, me.stats.draught), draught: me.draught };
  const guesses = ships.map((e) => ({ e, cmd: predictFoe(e)[0].cmd }));
  const top = me.topSpeedAt(me.heading);
  const spot = role === 'fishing' && !running ? fishingSpot(me, enemies) : null;
  // On an errand of her own (a man-of-war, only till she knows there's an enemy about), she's bound for somewhere, or lies where she is.
  const errand = !running && !leave && me.errand && me.side === me.origin && (roleOf(me) || me.unaware) ? me.errand : null, bound = leave ? { ...overEdge(me, leave), v: null, out: true } : errand && boundFor(me, planned);
  const mark = leave ?? (me.side === me.origin ? me.errand?.mark : null), out = mark ? overEdge(me, mark) : null; // where she's bound off the map, whatever comes
  if (errand && !bound) return errand.kind === 'anchor' ? lieTo(me) : commandFromUV(0, 0, me);
  let best = null;
  let bestScore = -Infinity;
  for (const u of [0, 0.25, 0.5, 0.75, 1]) {
    for (const v of [-1, -0.7, -0.4, -0.15, 0, 0.15, 0.4, 0.7, 1]) {
      const cmd = commandFromUV(u, v, me);
      const end = poseAt(me.pose, cmd);
      let score = 0;
      if (running) {
        // More sea between her and every enemy near, out of the arc of his guns and clear of his stem.
        for (const { e, cmd: ec } of guesses) {
          const at = poseAt(e.pose, ec);
          score += 0.1 * Math.min(Math.hypot(at.x - end.x, at.y - end.y), 2 * GUNS.range);
          score -= exposure(me, cmd, e, ec, memo);
        }
        for (const b of foeBoats) score += 0.2 * Math.min(Math.hypot(b.x - end.x, b.y - end.y), near * 1.5);
        score -= out ? SHY.bound * sailingDistance(memo.pilot, end, out) : SHY.home * Math.max(0, sailToEdge(memo.pilot, end.x, end.y, edgeGap(end.x, end.y)));
      } else {
        if (bound) {
          // About her errand: toward where she's bound, round any land in the way, at her pace.
          score -= 0.3 * sailingDistance(memo.pilot, end, bound) + (bound.v === null ? 0 : 0.5 * Math.abs(cmd.v1 - bound.v));
        } else if (role === 'boat') {
          // Lying quiet: barely making way, and holding her heading.
          score -= Math.abs(cmd.v1 - SHY.idle * top) + 2 * Math.abs(cmd.turn);
        } else if (role === 'merchant') {
          // On passage: holding her course under easy sail.
          score -= 0.5 * Math.abs(cmd.v1 - SHY.passage * top) + 2 * Math.abs(cmd.turn);
        } else if (spot) {
          // Working her ground: toward its next spot, at a trawler's crawl.
          score -= 0.3 * Math.hypot(spot.x - end.x, spot.y - end.y) + 0.5 * Math.abs(cmd.v1 - Math.min(top, FISH.pace));
        }
        // Not running, she stays well clear of the edge of the map: she'd leave the battle by mistake. (Unless she means to.)
        if (!bound?.out) score -= keepOff(me, cmd, memo);
      }
      score -= crowding(me, cmd, inWay, planned, memo);
      score -= seaRoom(me, cmd, memo) + heat(me, cmd, [...enemies, ...consorts]);
      score += rand(-noise, noise) * 0.25;
      if (score > bestScore) {
        bestScore = score;
        best = cmd;
      }
    }
  }
  if (me.ground && !me.settled && island) best = workOff(me, island);
  if (me.neutral) return best ?? commandFromUV(holdSpeedU(me), 0, me); // she runs, and that's all
  // Guns, if she has any, answer an enemy who comes within reach; her people stand to repel.
  if (main) {
    chooseAmmo(me, main, boatInReach(me, boats));
    Object.assign(me.orders, planFire(me, best, main, predictFoe(main), fireThreshold, island));
  }
  Object.assign(me.orders, planBoarding(me, main, [me, ...enemies, ...consorts]), peaceable(me));
  return best ?? commandFromUV(holdSpeedU(me), 0, me);
}

/**
 * How much an enemy may hurt her on a move (`cmd`) while he sails as guessed (`foeCmd`): the first shot each of his
 * batteries gets as she passes, and his stem if it finds her side.
 */
function exposure(me, cmd, foe, foeCmd, memo) {
  const dt = TURN_TIME / SAMPLES;
  const { ready, power } = gunsOf(foe, memo);
  const mine = track(me, cmd, memo);
  const his = track(foe, foeCmd, memo);
  const shot = { port: 0, starboard: 0, bow: 0 };
  let rammed = 0;
  for (let i = 1; i <= SAMPLES; i++) {
    for (const side of BATTERIES) {
      if (i * dt >= ready[side] && !shot[side]) shot[side] = shotValue(his[i - 1], side, mine[i - 1], foe.ammo[side], me, foe.board.bore(side));
    }
    if (!rammed) rammed = ramValue(his[i - 1], mine[i - 1]) * me.giveTo(foe) * foe.board.boon('ram');
  }
  let hurt = 0.8 * rammed;
  for (const side of BATTERIES) hurt += 7 * shot[side] * power[side];
  return hurt;
}

/**
 * The spot of her fishing ground a trawler makes for next: about where she started, a new one once
 * she's near it or has been trying long enough, the furthest from the enemy of a few, never near the edge of the map.
 */
function fishingSpot(me, enemies) {
  const g = (me.aiGround ??= { x: me.x, y: me.y, spot: null, turns: 0 });
  g.turns++;
  if (g.spot && Math.hypot(g.spot.x - me.x, g.spot.y - me.y) > FISH.reach && g.turns <= FISH.turns) return g.spot;
  let best = null;
  let far = -Infinity;
  for (let k = 0; k < 6; k++) {
    const a = rand(0, Math.PI * 2);
    const r = FISH.ground * Math.sqrt(Math.random());
    const p = { x: g.x + Math.cos(a) * r, y: g.y + Math.sin(a) * r };
    if (edgeGap(p.x, p.y) < KEEP_OUT * 1.3) continue;
    const d = Math.min(Infinity, ...enemies.map((e) => Math.hypot(e.x - p.x, e.y - p.y)));
    if (d > far) { far = d; best = p; }
  }
  g.spot = best ?? { x: g.x, y: g.y };
  g.turns = 0;
  return g.spot;
}

/** No man-of-war seeks a fight: she never throws the irons or sends her people over unless she's lashed already. */
function peaceable(me) {
  return me.lash ? {} : { grapple: false, board: false };
}

/**
 * Her crew's order of duties for the coming turn: the usual order, but with
 * the sea coming in the carpenters (who see to wrecked pumps and leaks first) go to work
 * before the surgeons and the idle guns, and once she's sinking before the
 * guns as well, straight after the pumps (and the boarding or repelling, which
 * only call for hands while she's grappled); and with too little canvas left to
 * make way, they go to it, to step a jury mast, before the idle guns are seen to. Her own state only: the player's
 * captain sees as much of his own ship.
 */
export function planDuties(me) {
  const b = me.board;
  const order = [...DUTIES];
  if (me.fort) { // no sea to come in, and no masts to step
    b.duties = b.fired ? [...order.filter((d) => d !== 'firefighters'), 'firefighters'] : order;
    return;
  }
  const gain = b.inflow - b.pumpCapacity;
  const turnsLeft = gain > 0 ? (b.plan.hold - b.water) / gain / TURN_TIME : Infinity;
  const sinking = b.inflow > 0 && (b.floodFrac >= AI_DUTIES.sinkWater || turnsLeft < AI_DUTIES.sinkTurns || !b.workingPumps);
  const holed = b.inflow > 0 && (b.floodFrac >= AI_DUTIES.leakWater || b.inflow >= AI_DUTIES.leakInflow * b.pumpCapacity);
  if (sinking || holed || !b.workingPumps) {
    // Sinking, the swabbers cut away wreckage before the guns as well, and once she's nearly full every hand bails.
    const bail = b.floodFrac >= AI_DUTIES.bailWater || !b.pumps.length;
    const saving = !sinking ? ['carpenters'] : ['carpenters', 'swabbers', ...(bail ? ['bailers'] : [])];
    const rest = order.filter((d) => !saving.includes(d));
    const at = rest.indexOf(sinking ? 'activeGuns' : 'surgeon');
    rest.splice(at, 0, ...saving);
    b.duties = rest;
  } else {
    b.duties = order;
  }
  // Lying crippled with a mast down that could be jury rigged, her carpenters go to it before the idle guns.
  const jury = b.masts.some((m) => !m.up && !m.jury) && b.sailFrac < AI_DUTIES.juryBelow;
  const rig = b.duties.indexOf('carpenters');
  const idle = b.duties.indexOf('idleGuns');
  if (jury && rig > idle) {
    b.duties.splice(rig, 1);
    b.duties.splice(idle, 0, 'carpenters');
  }
  if (b.fired) b.duties = [...b.duties.filter((d) => d !== 'firefighters'), 'firefighters']; // she's meant to burn
}

/**
 * A consort of hers the enemy has carried, within easy reach, whose prize
 * crew she has the hands to overpower, and no enemy ship nearer to stop her.
 */
function rescueTarget(me, fleet, main) {
  const mine = me.board.crewAlive;
  let best = null;
  for (const s of fleet) {
    if (s === me || s.team !== me.team || !s.captured || s.sinking || s.side === me.side || peril(s)) continue;
    const d = Math.hypot(s.x - me.x, s.y - me.y);
    if (d > GUNS.range * 1.2) continue;
    if (main && Math.hypot(main.x - me.x, main.y - me.y) < d * 0.8) continue;
    const held = s.board.onDeck().filter((c) => up(c) && c.team === s.side).length;
    if (mine < Math.max(8, held * 1.5)) continue;
    if (!best || d < Math.hypot(best.x - me.x, best.y - me.y)) best = s;
  }
  return best;
}

/** Whether `me` has no gun left to fight `foe` with, but the hands to carry him by boarding. */
function unarmed(me, foe) {
  const odds = foe.board.workingGuns ? UNARMED_BOARD : 1;
  return !me.board.workingGuns && me.board.crewAlive >= odds * Math.max(1, foe.board.crewAlive);
}

/**
 * How well a move lays her aboard an enemy under way, to throw the irons: how near she comes to him as he's
 * guessed to sail (`foeCmd`) and how near she ends, within the grapnels' reach counting as near enough. A ram
 * is no harm: it locks them together.
 */
function closeWith(me, cmd, foe, foeCmd, memo) {
  const mine = track(me, cmd, memo);
  const his = track(foe, foeCmd, memo);
  let near = Infinity;
  for (let i = 0; i < SAMPLES; i++) near = Math.min(near, Math.hypot(his[i].x - mine[i].x, his[i].y - mine[i].y));
  // Where she ends, as far from him as she'd have to sail: round the land, if it lies between.
  const end = sailingDistance(memo.pilot, mine[SAMPLES - 1], his[SAMPLES - 1]);
  const reach = ((me.plan?.beam ?? 9.6) + (foe.plan?.beam ?? 9.6)) / 2 + 10;
  return -0.4 * Math.max(0, near - reach) - 0.3 * Math.max(0, end - reach);
}

/** How well a move brings her alongside a prize lying hove to, to grapple and board her (never to ram her). */
function alongside(me, cmd, prize, memo) {
  const end = poseAt(me.pose, cmd);
  const d = sailingDistance(memo.pilot, end, prize);
  let score = -Math.abs(d - 14) * 0.4;
  // Slow enough to throw the irons as she comes up.
  if (d < 40) score -= Math.max(0, cmd.v1 - 8) * 0.5;
  for (let i = 1; i <= SAMPLES; i++) {
    if (ramValue(poseAt(me.pose, cmd, (i / SAMPLES) * TURN_TIME), prize.pose) > 0) return score - 30;
  }
  return score;
}

/**
 * The danger of a move running her aboard one of her consorts (or a prize
 * lying hove to): how close she comes to each, sailing as it's been ordered
 * (if its move is already plotted) or as it's going. Where each will be is
 * worked out once a plan (`memo`), not again for every move she weighs: in
 * a crowded battle that was most of what her captain had to think about.
 */
function crowding(me, cmd, consorts, planned, memo) {
  let cost = 0;
  const mine = track(me, cmd, memo);
  for (const o of consorts) {
    let his = memo.consorts.get(o);
    if (!his) {
      const oc = planned.has(o) ? o.command : commandFromUV(o.alive ? holdSpeedU(o) : 0, 0, o);
      memo.consorts.set(o, (his = o.alive ? track(o, oc, null) : mine.map(() => o.pose)));
    }
    let near = KEEP_CLEAR * KEEP_CLEAR;
    for (let i = 0; i < SAMPLES; i++) {
      const dx = mine[i].x - his[i].x;
      const dy = mine[i].y - his[i].y;
      near = Math.min(near, dx * dx + dy * dy);
    }
    cost += 40 * (1 - Math.sqrt(near) / KEEP_CLEAR);
  }
  return cost;
}

/**
 * Load round shot by default. To cripple a healthy, faster enemy, load chain
 * on one battery; to sweep the decks of a well-manned enemy at close range,
 * load grape on one battery. Keep round shot in the other, and prefer a
 * battery that is empty anyway, so nothing has to be drawn. With an enemy's
 * boat near, no chain: it's made for the rigging and seldom harms a boat.
 */
function chooseAmmo(me, foe, boatNear = false) {
  if (me.plan.mortar) return; // it throws nothing but shells
  // A galley or gunboat has one battery, her bow guns: what she'd want is what she loads.
  const batteries = me.bowOnly ? [BOW] : SIDES;
  const has = (kind) => batteries.some((s) => me.ammo[s] === kind);
  // A battery with a furnace fires its round shot red hot.
  const round = me.plan.furnaces.length ? 'hot' : 'round';
  let want = null;
  // Chain shot finds nothing aloft on a ship that never stepped a mast.
  let chain = !foe.board.masts.length ? false : has('chain')
    ? !(foe.sailFrac < 0.6 || foe.floodFrac > 0.6 || foe.speed < me.speed - 1) // one good chain broadside, then back to round
    : foe.sailFrac > 0.75 && foe.speed > me.speed + 2 && me.floodFrac <= foe.floodFrac;
  // With one battery, every chain ball is a round shot not fired into her hull, and a galley or gunboat
  // can't hope to catch a sailing ship by her rigging: she leaves chain to the ships with two.
  if (me.bowOnly) chain = false;
  if (chain && !boatNear) {
    want = 'chain';
  } else if (grapeAt(me, foe, has('grape'))) {
    want = 'grape';
  }
  for (const s of batteries) if (me.ammo[s] !== want) me.ammo[s] = round;
  if (!want || has(want)) return;
  const side = batteries.reduce((a, b) => (me.readyIn(b) > me.readyIn(a) ? b : a));
  me.ammo[side] = want;
}

function predictFoe(foe) {
  // What she did last turn, never what her captain has just plotted: he may plot before her, unseen.
  const last = foe.active ?? { u: holdSpeedU(foe), v: 0 };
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

/**
 * How worthwhile a broadside of `ammo` from `side` would be right now (0 = no
 * shot). `bore`: the hole her guns' balls open against a medium gun's, which
 * counts for half of what round shot is good for (the men it kills, the rest).
 */
function shotValue(shooter, side, target, ammo, targetShip, bore = 1, island = null) {
  const a = arcTarget(shooter, side, target, reachOf(ammo, shooter.stand), island);
  if (!a) return 0;
  if (ammo === 'shell') return SHELL_WORTH / (1 + (target.speed ?? 0) / MORTAR.brisk);
  const useful = isRound(ammo) ? (1 + bore) / 2
    : ammo === 'grape' ? (targetShip.crewFrac > 0.3 ? 0.9 : 0.4)
    : !targetShip.board.masts.length ? 0 : targetShip.sailFrac > 0.6 ? 0.6 : 0.2;
  return rangeMult(shooter.stand ? a.dist / carryOf(shooter.stand, ammo) : a.dist) * (targetShip.fort ? pastWalls(targetShip, target, shooter) : faceMult(target, shooter)) * useful;
}

/** Estimated ram damage if `a`'s prow is inside `b` at these poses, as between equal ships. */
function ramValue(a, b) {
  const fx = Math.cos(a.heading);
  const fy = Math.sin(a.heading);
  const reach = (17 * (a.plan?.length ?? 34)) / 34; // her stem, from her middle
  const tip = { x: a.x + fx * reach, y: a.y + fy * reach, h: 2 };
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
  if (fx * n.x + fy * n.y < Math.sin(RAM.bite)) return 0; // too fine an angle: she'd only grind along him
  const closing = (a.speed * fx - b.speed * bf.x) * n.x + (a.speed * fy - b.speed * bf.y) * n.y;
  return ramDamage(closing, face === 'deck' ? 'side' : face, true);
}

/** Units of open water about her hull at a pose: the least along her keel, stem to stern, less half her beam. */
function hullRoom(island, pose, plan, draught = 0) {
  const fx = Math.cos(pose.heading) * plan.length * 0.25;
  const fy = Math.sin(pose.heading) * plan.length * 0.25;
  let room = Infinity;
  for (let k = -2; k <= 2; k++) room = Math.min(room, island.clearance(pose.x + fx * k, pose.y + fy * k, draught));
  return room - plan.beam / 2;
}

/**
 * Her order to work off the bottom: her head swung toward the deepest water a length off her middle (of sixteen
 * bearings, the nearest her heading among the deepest), then on toward it under all the sail she has, as she warps
 * and creeps (`Ship.freedom`).
 */
function workOff(me, land) {
  const reach = me.plan.length;
  let best = null;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * 2 * Math.PI;
    const d = Math.min(land.depth(me.x + Math.cos(a) * reach, me.y + Math.sin(a) * reach), 1);
    const off = wrapAngle(a - me.heading);
    if (!best || d > best.d + 1e-3 || (d > best.d - 1e-3 && Math.abs(off) < Math.abs(best.off))) best = { d, off };
  }
  const v = Math.sign(best.off) * Math.min(1, Math.abs(best.off) / WORK_OFF);
  return commandFromUV(Math.abs(best.off) < WORK_OFF ? 1 : 0, v, me);
}

/**
 * Score lost for what a move does to her sea room by the island (`memo.island`; `TERRAIN`): a great deal if it runs
 * her ashore, a little for each unit she comes within `TERRAIN.near` of the shore, and, the second look, a good
 * deal if it leaves her where next turn's every course (hard over either way, or straight on, shortening sail as
 * she may) would run her ashore: embayed, with the land under her lee; and some if it leaves her without steerage
 * way and her head toward the land.
 */
function seaRoom(me, cmd, memo) {
  const island = memo.island;
  if (!island) return 0;
  const st = me.stats ?? SHIP;
  // Further off than two turns' sailing from anything solid: there's nothing to weigh.
  const draught = memo.draught ?? 0;
  if (island.far(me.x, me.y, me.plan.radius + TERRAIN.near + 2 * st.maxSpeed * TURN_TIME, draught)) return 0;
  const poses = track(me, cmd, memo);
  let least = Infinity;
  let aground = 0;
  for (const q of poses) {
    const room = hullRoom(island, q, me.plan, draught);
    least = Math.min(least, room);
    if (room <= 0) aground++;
  }
  // Ashore, the longer the worse: brought up against the land already, she takes the move that gets her off soonest.
  let lost = 0;
  if (aground) lost += TERRAIN.ashore * (0.5 + 0.5 * aground / poses.length);
  const endRoom = hullRoom(island, poses[poses.length - 1], me.plan, draught);
  if (least < TERRAIN.near) lost += TERRAIN.margin * (TERRAIN.near - Math.max(least, -TERRAIN.near)) * 0.5;
  if (endRoom < TERRAIN.near) lost += TERRAIN.margin * (TERRAIN.near - Math.max(endRoom, -TERRAIN.near)) * 0.5;
  const end = poses[poses.length - 1];
  const v1 = cmd.v1;
  const slow = Math.max(0, v1 - st.decel);
  const most = maxTurnFor((v1 + slow) / 2, st, pivots(me)) * steerFactor(me);
  const clear = (turn) => {
    const next = { v0: v1, v1: slow, turn };
    for (let i = 1; i <= 4; i++) if (hullRoom(island, poseAt(end, next, (i / 4) * TURN_TIME), me.plan, draught) <= 0) return false;
    return true;
  };
  if (least > 0 && !clear(-most) && !clear(0) && !clear(most)) lost += TERRAIN.trap;
  // Ending with less than steerage way and the land close ahead of her stem: to come round she must first gather
  // way toward it, so she'd lie there embayed. The more so the less way she has, and the nearer the land a turn's
  // sailing at steerage way ahead.
  if (v1 < st.minSpeed && !pivots(me)) {
    const reach = me.plan.length / 2 + st.minSpeed * TURN_TIME;
    const room = island.clearance(end.x + Math.cos(end.heading) * reach, end.y + Math.sin(end.heading) * reach, draught);
    if (room < TERRAIN.near) lost += TERRAIN.embay * (1 - v1 / st.minSpeed) * (1 - Math.max(0, room) / TERRAIN.near);
  }
  return lost;
}

/**
 * How far apart she and `foe` end a move (at `pm` and `pf`) as she'd have to sail it: round the land where it lies
 * between (`navigate.js`). Where she has to make her way to him (out of range, or land between them now), she
 * counts it further, as a ship making for her station in a line does (`FLEET.aim`, `FLEET.steerage`), for each
 * radian she ends off the way to him (down the field, round the land) and each unit of speed short of steerage way:
 * lying stopped with the way to him astern, she'd never come round to it.
 */
function apartAsSailed(me, cmd, pm, foe, pf, memo) {
  const pilot = memo?.pilot ?? null;
  let round = memo?.round?.get(foe);
  if (round === undefined) {
    round = !!pilot && !pilot.clear(me.x, me.y, foe.x, foe.y);
    if (memo) (memo.round ??= new Map()).set(foe, round);
  }
  const d = sailingDistance(pilot, pm, pf);
  // In full beyond her range, and from nothing just inside it, so no move gains by ending at its edge.
  const f = round ? 1 : Math.min(1, Math.max(0, (d - WAY_FROM * GUNS.range) / (WAY_FULL * GUNS.range)));
  if (!f) return d;
  let way = Math.atan2(pf.y - pm.y, pf.x - pm.x);
  if (round) {
    // Down the field: the way round the land.
    const at = (x, y) => pilot.toward(pf, x, y);
    const e = 4;
    const gx0 = at(pm.x - e, pm.y), gx1 = at(pm.x + e, pm.y), gy0 = at(pm.x, pm.y - e), gy1 = at(pm.x, pm.y + e);
    if (gx0 !== null && gx1 !== null && gy0 !== null && gy1 !== null && (gx0 !== gx1 || gy0 !== gy1)) way = Math.atan2(gy0 - gy1, gx0 - gx1);
  }
  const off = way - pm.heading;
  const aim = WAY_AIM * Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
  return d + f * (aim + WAY_STEERAGE * Math.max(0, (me.stats ?? SHIP).minSpeed - cmd.v1));
}

/**
 * What it costs a ship still in the fight to sail a move near the edge of the map: up to `STAY` as she comes
 * within `KEEP_OUT` of it, and `ENTER` if she'd sail off it and so leave the battle by mistake.
 */
function keepOff(me, cmd, memo) {
  const near = Math.min(...track(me, cmd, memo).map((q) => edgeGap(q.x, q.y)));
  if (near <= 0) return ENTER;
  return near < KEEP_OUT ? STAY * (1 - near / KEEP_OUT) : 0;
}

/**
 * Where `ship` will be at each of the SAMPLES moments of the turn under
 * `cmd`, worked out once a plan (`memo`) for each move and each guess at
 * the enemy's: every move she weighs is set against the same guesses.
 */
function track(ship, cmd, memo) {
  const dt = TURN_TIME / SAMPLES;
  const make = () => {
    const out = [];
    for (let i = 1; i <= SAMPLES; i++) out.push(poseAt(ship.pose, cmd, i * dt));
    return out;
  };
  if (!memo) return make();
  let t = memo.tracks.get(cmd);
  if (!t || t.ship !== ship) memo.tracks.set(cmd, (t = { ship, poses: make() }));
  return t.poses;
}

/** When each battery of `ship` could fire this turn and how heavy a broadside, as plain to either captain; once a plan (`memo`). */
function gunsOf(ship, memo) {
  let g = memo?.guns.get(ship);
  if (!g) {
    g = {
      ready: { port: ship.readyAt('port'), starboard: ship.readyAt('starboard'), bow: ship.readyAt('bow') },
      // A broadside is only as heavy as the guns that will be loaded for it.
      power: { port: ship.board.firepower('port'), starboard: ship.board.firepower('starboard'), bow: ship.board.firepower('bow') },
    };
    memo?.guns.set(ship, g);
  }
  return g;
}

function evaluate(me, cmd, foe, foeCmd, aggression, fear, threat, memo = null) {
  const dt = TURN_TIME / SAMPLES;
  let score = 0;
  let pm = me.pose;
  let pf = foe.pose;
  const myBest = { port: 0, starboard: 0, bow: 0 };
  const foeBest = { port: 0, starboard: 0, bow: 0 };
  const { ready: myReady, power: myPower } = gunsOf(me, memo);
  const { ready: foeReady, power: foePower } = gunsOf(foe, memo);
  const mine = track(me, cmd, memo);
  const theirs = track(foe, foeCmd, memo);
  let rammed = false;
  let gotRammed = false;
  for (let i = 1; i <= SAMPLES; i++) {
    const t = i * dt;
    pm = mine[i - 1];
    pf = theirs[i - 1];
    // Guns fire as they bear, so a battery's shot is the first one it gets.
    for (const side of BATTERIES) {
      if (t >= myReady[side] && myBest[side] === 0) myBest[side] = shotValue(pm, side, pf, me.ammo[side], foe, me.board.bore(side), memo?.island);
      if (t >= foeReady[side] && foeBest[side] === 0) foeBest[side] = shotValue(pf, side, pm, foe.ammo[side], me, foe.board.bore(side), memo?.island);
    }
    // A ram tells as the hulls weigh against each other: a heavy bow does the more, a light the less.
    if (!rammed) {
      // (Running aboard a battery hurts nobody but herself.)
      const r = ramValue(pm, pf) * (foe.fort ? -me.giveTo(foe) : foe.giveTo(me) * me.board.boon('ram'));
      if (r !== 0) { score += r * 0.6 * aggression; rammed = true; }
    }
    if (!gotRammed && !foe.fort) {
      const r = ramValue(pf, pm) * me.giveTo(foe) * foe.board.boon('ram');
      if (r > 0) { score -= r * 0.8 * fear; gotRammed = true; }
    }
  }
  // Assume both captains order every loaded battery to fire as she bears.
  for (const side of BATTERIES) {
    score += 12 * aggression * myBest[side] * myPower[side];
    score -= threat * fear * foeBest[side] * foePower[side];
  }

  // Set up the next turn: good range, enemy roughly abeam, not in their arcs,
  // and ideally sitting off their stern.
  // How far apart, as she'd have to sail it: round the land when it lies between, so she makes for the way round.
  const dx = pf.x - pm.x;
  const dy = pf.y - pm.y;
  const d = apartAsSailed(me, cmd, pm, foe, pf, memo) || 1;
  // From a bomb ship the only safe places are out of her arc, or too close under her for the mortar: go in at once, and
  // never lie still for her gunners to find the range.
  const bombed = !!mortarOf(foe);
  const ideal = bombed ? Math.min(GUNS.range * standOff(me), MORTAR.minRange * 0.7) : GUNS.range * standOff(me);
  if (bombed) score -= 0.12 * Math.max(0, d - ideal) + (d > MORTAR.minRange ? 0.6 * Math.max(0, MORTAR.brisk - cmd.v1) : 0);
  score -= Math.abs(d - ideal) * 0.05;
  // Hanging about out of range wins nothing: close the distance.
  if (d > GUNS.range * 0.9) score -= (d - GUNS.range * 0.9) * 0.2 * aggression;
  const rel = Math.atan2(dy, dx) - pm.heading;
  const abeam = Math.abs(Math.sin(rel));
  // Her guns bear on the beam, or, the more of them are in her bow, dead ahead.
  const bow = myPower.bow;
  if (d < GUNS.range && !bow) score += 3 * aggression * abeam * abeam;
  else if (d < GUNS.range) {
    const broad = Math.max(myPower.port, myPower.starboard);
    const ahead = Math.max(0, Math.cos(rel));
    score += (3 * aggression * (abeam * abeam * broad + ahead * ahead * bow)) / (broad + bow);
  }
  const relFoe = Math.atan2(-dy, -dx) - pf.heading;
  const exposed = Math.abs(Math.sin(relFoe));
  if (foe.fort) score -= fear * dread(pm, foe); // its guns are all ahead of it
  else score -= 3 * fear * exposed * exposed;
  if (Math.cos(relFoe) < -0.8) score += 4 * aggression; // astern of them
  if (Math.cos(relFoe) > 0.85 && d < 60 && !foe.fort) score -= 3 * fear; // across their bows: ram danger
  // Lying stopped makes a steady gun platform, but she can't turn to answer a threat (unless she turns on her oars).
  if (!pivots(me)) score -= Math.max(0, (me.stats ?? SHIP).minSpeed - cmd.v1) * 0.4 * fear;
  return score;
}

/**
 * The range she likes to lie at, as a share of `GUNS.range`, by her broadside guns' weight (`AI_RANGE`); a ship
 * whose guns are all in her bow, by the heaviest of those.
 */
function standOff(me) {
  const b = me.board;
  if (b.guns.some((g) => g.side !== BOW)) return AI_RANGE[b.gunWeight];
  const heaviest = Object.keys(GUN_WEIGHTS).filter((k) => b.guns.some((g) => g.w === GUN_WEIGHTS[k])).pop();
  return AI_RANGE[heaviest ?? b.gunWeight];
}

/**
 * Boarding orders, from the hands each side has left (as plain to the other
 * captain as the guns): with clearly more, grapple her when alongside; with
 * more, board; otherwise stand to repel boarders, where her men fight on
 * their own deck with their captain's eye on them. Once boarders are
 * fighting, she answers what she sees: boarded herself, she calls her men
 * home to repel; her own boarding party losing, she recalls it.
 */
function planBoarding(me, foe, fleet = [me, foe], prize = null) {
  // The hands of all her side's ships grappled together count as one crew, hers and the enemy's alike.
  const mine = muster(me).hands || me.board.crewAlive;
  const invaders = me.board.onDeck().filter((c) => up(c) && c.team !== me.team).length;
  // Struck alongside an enemy with his boarders beating her hands down: strike rather than see them all cut down.
  const surrender = !me.dogged && !!me.lash && invaders >= 4 && mine < invaders * 0.6;
  // Lashed to another ship: it's her the boarding is about, an enemy before a friend.
  const beside = groupOf(me).filter((o) => o !== me && o.alive && me.knowsFoe(o));
  const lash = me.lash ? (me.lash.a === me ? me.lash.b : me.lash.a) : null;
  const lashed = lash && (lash.side !== me.side || lash.captured) ? lash : beside[0] ?? lash;
  // Fouled with a neutral, and no enemy by: she wants nothing of her.
  if (lash?.seemsNeutral && lash.side !== me.side && !beside.length) return { grapple: false, board: false, surrender };
  // Lashed to a ship well alight, or thinking of it: cast off, whatever else, before she blows up or sets her afire too.
  const near = (lashed ?? foe ?? me).board.blaze;
  if (near?.alight && near.share >= AFIRE) return { grapple: false, board: false, surrender };
  if (lashed && lashed.side === me.side) {
    // Her own prize: cast off and fight on while there are enemies left, else keep her close.
    const fighting = fleet.some((s) => s.alive && me.knowsFoe(s));
    return { grapple: !fighting, board: false, surrender: false };
  }
  // Going to win back a consort: grapple her, and board while her prize crew are fewer.
  const rescue = prize ?? (lashed?.team === me.team && lashed.captured ? lashed : null);
  if (rescue) {
    const held = rescue.board.onDeck().filter((c) => up(c) && c.team === rescue.side).length;
    return { grapple: true, board: mine > held * 1.2 && !invaders, surrender };
  }
  foe = lashed ?? foe;
  if (!foe) return { grapple: false, board: false, surrender: false };
  const theirs = Math.max(1, foe.alive ? muster(foe).hands : foe.board.crewAlive);
  const away = me.board.crew.filter((c) => up(c) && c.aboard === foe.board).length;
  const defenders = foe.board.onDeck().filter((c) => up(c) && c.team === foe.side).length;
  // Locked together by a ram with the hands to win: make fast before she works free.
  // With no guns left and the hands for it, boarding is the only way to fight him.
  const bare = unarmed(me, foe);
  const grapple = (foe.fort && storms(me, foe)) || (mine >= theirs * 1.5 && mine >= 10) || (!!me.lash?.ram && mine >= theirs * 1.2) || bare;
  let board = mine >= theirs * 1.2 || bare;
  // Boarders on her own deck: unless she has them well beaten, keep her people home to
  // repel them, where they fight hardest. A boarding party losing on the enemy's deck comes home.
  if (invaders && mine < theirs * 2) board = false;
  if (away && away < defenders * 0.7 && mine < theirs * 2) board = false;
  return { grapple, board, surrender };
}

/**
 * Whether a boat of the enemy's is afloat and could come within reach of
 * either of her batteries this turn, pulling her hardest toward her. The
 * guns themselves pick their moment (`Combat.#atBoats`): a gun or two at a
 * time, and only when no ship bears.
 */
function boatInReach(me, boats) {
  const reach = GUNS.range + me.plan.long + TRANSFER.boatSpeed * TURN_TIME;
  return boats.some((b) => b.alive && b.side !== me.side && !b.guise && Math.hypot(b.x - me.x, b.y - me.y) <= reach);
}

/**
 * Decide whether to order her to fire as she bears: one order for every
 * battery and her marksmen, as the player has. The guns will go off at the
 * first moment the enemy comes into an arc, so only give the order when that
 * first shot, from any battery, is on average worth taking (`threshold`). With
 * no gun of hers loaded and none done loading this turn, she gives it anyway
 * if the foe is likely to come within musket shot: then it costs her no
 * broadside, and her marksmen keep up the fire. `batteries`: those it's asked about, all of hers unless told otherwise.
 */
function planFire(me, cmd, foe, predictions, threshold, island = null, batteries = me.board.batteries) {
  // A shell is always worth throwing: each one that misses teaches them the range.
  if (mortarOf(me)) return { port: true, starboard: true };
  const orders = { port: false, starboard: false, bow: false };
  const steps = 30;
  // Silent: no gun of hers loaded, nor any loading that will be done this turn.
  let silent = me.board.guns.every((g) => !g.working || !me.board.ready(g));
  for (const side of batteries) {
    const ready = me.readyAt(side);
    if (!Number.isFinite(ready)) continue;
    if (ready < TURN_TIME) silent = false;
    let gain = 0;
    let chance = 0;
    for (const p of predictions) {
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * TURN_TIME;
        if (t < ready) continue;
        const v = shotValue(poseAt(me.pose, cmd, t), side, poseAt(foe.pose, p.cmd, t), me.ammo[side], foe, me.board.bore(side), island);
        if (v > 0) {
          // Chain shot is judged by what it does to the rigging, not the hull.
          gain += p.weight * (v - threshold * (foe.fort ? STORM.shot : me.ammo[side] === 'chain' ? 0.5 : 1));
          chance += p.weight;
          break;
        }
      }
    }
    orders[side] = chance > 0 && gain > 0;
  }
  // One order fires every battery as she bears: her bow guns with her broadsides.
  const fire = orders.port || orders.starboard || orders.bow || (silent && musketsReach(me, cmd, foe, predictions));
  return { port: fire, starboard: fire };
}

/** Whether her foe is likely (half her guesses or more) to come within musket shot of her at some moment this turn. */
function musketsReach(me, cmd, foe, predictions) {
  const reach = MUSKET.range + (me.plan.long + foe.plan.long) / 2;
  let chance = 0;
  for (const p of predictions) {
    for (let i = 0; i <= 10; i++) {
      const t = (i / 10) * TURN_TIME;
      const a = poseAt(me.pose, cmd, t), b = poseAt(foe.pose, p.cmd, t);
      if (Math.hypot(a.x - b.x, a.y - b.y) <= reach) { chance += p.weight; break; }
    }
  }
  return chance >= 0.5;
}

/** Share of her complement she keeps aboard, whatever else she sends hands to do. */
const KEEP_HANDS = 0.4;
/** An enemy ship this near the ship she'd send to would take the boat, or the men once there. */
const BOAT_DANGER = 45;
/**
 * Boarding by boat an enemy still fighting: only one this near, with this few
 * hands or fewer on her own deck, and with `odds` men to each of hers (enough
 * to carry her about nine times in ten).
 */
const BOAT_BOARD = { hands: 12, near: 70, odds: 2.5 };

/**
 * Hands to send across this turn (`me.orders.transfers`): to take possession
 * of an enemy that has struck (the best prize), or to a consort short of
 * hands (never to one of her own that has struck: her colours stay down). Only
 * hands she can spare while keeping `KEEP_HANDS` of her complement, only
 * where no enemy ship lies close by her goal, and never a second party where
 * one of hers is already on its way. An enemy still fighting is boarded this
 * way only when she's close and so short of hands that the party would carry
 * her outright (`BOAT_BOARD`). A ship that has struck sends as many of her people as there are berths for to the
 * nearest consort close by.
 */
export function planTransfers(me, ships, boarding) {
  me.orders.transfers = [];
  if (me.surrendered) {
    const near = (s) => Math.hypot(s.x - me.x, s.y - me.y);
    const friend = ships.filter((s) => s.alive && maySendTo(me, s) && s.side === me.team && !peril(s) && near(s) < GUNS.range && boarding.berthsFree(s) > 0).sort((a, b) => near(a) - near(b))[0];
    const terms = friend && boarding.transferTerms(me, friend);
    if (terms && !terms.why) me.orders.transfers = [{ to: friend, n: Math.min(terms.max, terms.room) }];
    return;
  }
  if (!me.alive) return;
  const role = roleOf(me);
  if (me.neutral) return;
  // With another ship's people aboard as her guests, she sends them back to her at the alarm, whoever's in her by then, all at once if she's the boats for it.
  if (me.owes) {
    const { to, n } = me.owes;
    if (me.unaware) return;
    const terms = to.sinking || to.exploded || to.escaped ? null : boarding.transferTerms(me, to);
    if (!terms) me.owes = null;
    else if (!terms.why) {
      me.orders.transfers = [{ to, n: Math.min(n, terms.max) }];
      me.owes = n > terms.max ? { to, n: n - terms.max } : null;
    }
    if (me.orders.transfers.length || me.owes) return;
  }
  const enemies = ships.filter((s) => s.alive && me.knowsFoe(s));
  const spare = me.board.crewAlive - Math.max(minCrewOf(me), Math.round(me.complement * KEEP_HANDS));
  let best = null;
  // Burning by her own captain's order, or made fast to an enemy who is: every hand that can be spared is got away to
  // the nearest consort, berths or no berths.
  if (me.board.powder && me.board.condemned || boarding.linksOf(me).some((l) => l.fast)) {
    for (const s of ships) {
      if (s === me || !s.alive || s.side !== me.side || peril(s) || s.board.condemned) continue;
      const terms = boarding.transferTerms(me, s);
      const score = -Math.hypot(s.x - me.x, s.y - me.y);
      if (!terms.why && (!best || score > best.score)) best = { to: s, n: terms.max, score };
    }
    if (best) me.orders.transfers = [{ to: best.to, n: best.n }];
    return;
  }
  for (const s of ships) {
    if (s === me || s.sinking || peril(s)) continue;
    const d = Math.hypot(s.x - me.x, s.y - me.y);
    if (d > GUNS.range * 1.3) continue;
    if (boarding.ops.some((o) => o.to === s && o.team === me.team)) continue;
    if (enemies.some((e) => e !== s && Math.hypot(e.x - s.x, e.y - s.y) < BOAT_DANGER)) continue;
    const terms = boarding.transferTerms(me, s);
    if (terms.why) continue;
    let n;
    let value;
    if (role && s.team !== me.team) continue; // no man-of-war sends hands to board or take a prize
    if (s.alive && s.side !== me.side) {
      if (!me.knowsFoe(s)) continue; // a neutral, for all she can tell
      // Her people left on her own deck: a party this many times theirs carries her.
      const hands = s.board.crew.filter((c) => up(c) && !c.aboard).length;
      if (hands > BOAT_BOARD.hands || d > BOAT_BOARD.near) continue;
      n = Math.max(terms.min, Math.ceil(BOAT_BOARD.odds * hands) + 1);
      if (n > Math.min(terms.max, spare)) continue; // too few to spare: they'd only be taken
      value = 2.5;
    } else if (s.surrendered && s.team !== me.team) {
      n = terms.min + 2;
      value = 3;
    } else if (s.alive && s.team === me.team && s.board.crewAlive < minCrewOf(s) + (roleOf(s) ? 0 : 6) && me.board.crewAlive > s.board.crewAlive + 12) {
      // A consort short of hands to fight her gets some; one that's no man-of-war only if she's too few to work her.
      n = Math.floor((me.board.crewAlive - s.board.crewAlive) / 3);
      value = 1;
    } else {
      continue;
    }
    n = Math.min(n, terms.max, terms.room, spare); // no more than she has berths for
    if (n < terms.min) continue;
    const score = value - d / 200;
    if (!best || score > best.score) best = { to: s, n, score };
  }
  if (best) me.orders.transfers = [{ to: best.to, n: best.n }];
}

/**
 * What to do with a prize taken while the fight goes on, given her terms
 * (`Boarding.prizeTerms`): sail her, with a prize crew halfway between what
 * she needs and what her captor can spare, if she'd fight; else scuttle her,
 * so the enemy can't win her back.
 */
export function planPrize(terms) {
  if (!terms.sail) return { sail: false };
  return { sail: true, n: terms.canSplit ? Math.round((terms.min + terms.max) / 2) : null };
}

/**
 * Where her squadron deploys, before the battle, unseen by the enemy: in line
 * ahead somewhere in its `zone`, most often along it and turned in toward the
 * enemy to bring her broadsides to bear, now and then standing straight for him;
 * under way at a speed of her own choosing, off any shoal of the `land` and with water to sail in ahead of her.
 * Its batteries go first, in the front of the zone with their guns toward the enemy, and the ships find room about them.
 */
export function planDeployment(all, zone, land = null) {
  if (zone.open) return lieAtAnchor(all); // (holding a port, each lies where the port has her)
  zone = zone.usual ?? zone; // (and coming at one, its captains keep together where ships come in from)
  const forts = all.filter((s) => s.fort);
  const ships = all.filter((s) => !s.fort);
  if (forts.length) layDefault(all, zone);
  for (const s of forts) {
    const was = { x: s.x, y: s.y, heading: s.heading };
    for (let tries = 0; tries < 60; tries++) {
      s.heading = zone.facing + rand(-0.3, 0.3);
      Object.assign(s, zone.world(zone.depth * rand(0.15, 0.5), rand(-0.4, 0.4) * zone.width));
      if (inZone(s, zone) && clearOf(s, forts) && afloat(s, land)) break;
      if (tries === 59) Object.assign(s, was);
    }
    s.command = commandFromUV(0, 0, s);
  }
  if (!ships.length) return;
  const [flag, ...rest] = ships;
  const ahead = (s) => ({ x: s.x + Math.cos(s.heading) * DEPLOY.ahead, y: s.y + Math.sin(s.heading) * DEPLOY.ahead });
  const fair = (s) => afloat(s, land) && (!land || land.clearance(ahead(s).x, ahead(s).y, s.draught) > DEPLOY.offing);
  for (let tries = 0; tries < 80; tries++) {
    const side = Math.random() < 0.5 ? 1 : -1;
    flag.heading = Math.random() < 0.25 ? zone.facing + rand(-0.4, 0.4) : zone.facing + side * (Math.PI / 2 - rand(0.15, 0.8));
    const p = zone.world(rand(-zone.depth / 2, zone.depth / 2), rand(-zone.width / 2, zone.width / 2));
    flag.x = p.x;
    flag.y = p.y;
    layAstern(flag, rest);
    if (ships.every((s) => inZone(s, zone) && clearOf(s, all) && fair(s))) break;
    if (tries === 79) layDefault(all, zone);
  }
  // A bomb ship lies at the back of the zone, bow on to the enemy, where her mortar bears and it's a long way to come at her.
  for (const s of ships) {
    if (!s.plan.mortar) continue;
    const was = { x: s.x, y: s.y, heading: s.heading };
    s.heading = zone.facing;
    for (let tries = 0; tries < 40; tries++) {
      Object.assign(s, zone.world(-zone.depth / 2 + s.plan.length / 2 + 2 + tries, rand(-0.35, 0.35) * zone.width));
      if (inZone(s, zone) && clearOf(s, all) && fair(s)) break;
      if (tries === 39) Object.assign(s, was);
    }
  }
  for (const s of ships) s.inLine = false;
  // Under way at a speed of her captain's choosing, as a player sets it with the knob.
  for (const s of ships) {
    s.speed = s.ownSpeed = s.moored ? 0 : (s.plan.mortar ? DEPLOY.way[0] / 2 : rand(DEPLOY.way[0], DEPLOY.way[1])) * s.topSpeedAt(s.heading);
    if (s.moored) s.lieAtAnchor();
    s.command = commandFromUV(holdSpeedU(s), 0, s);
  }
}

/** Ships at anchor in a port, or its batteries, as the port has them (`layHarbour`): no way on them, and no orders but to lie there. */
function lieAtAnchor(ships) {
  for (const s of ships) {
    s.speed = s.ownSpeed = 0;
    if (!s.fort) s.lieAtAnchor();
    s.command = commandFromUV(0, 0, s);
  }
}

/**
 * Lay the neutrals in their `zone`, each on her own business: a merchantman with her head toward the water the two
 * sides will fight over, on passage across it; a fisherman any way at all, barely moving. Each lies afloat and clear of
 * the others, or, where there's no room for her, as they were first laid.
 */
export function placeNeutrals(ships, zone, land = null) {
  if (zone.open) return lieAtAnchor(ships);
  layDefault(ships, zone);
  for (const s of ships) {
    const was = { x: s.x, y: s.y, heading: s.heading };
    const trading = roleOf(s) === 'merchant';
    for (let tries = 0; tries < 80; tries++) {
      s.heading = trading ? zone.facing + rand(-0.6, 0.6) : rand(-Math.PI, Math.PI);
      Object.assign(s, zone.world(rand(-zone.depth / 2, zone.depth / 2), rand(-zone.width / 2, zone.width / 2)));
      const ahead = { x: s.x + Math.cos(s.heading) * DEPLOY.ahead, y: s.y + Math.sin(s.heading) * DEPLOY.ahead };
      if (inZone(s, zone) && clearOf(s, ships) && afloat(s, land) && (!land || land.clearance(ahead.x, ahead.y, s.draught) > DEPLOY.offing)) break;
      if (tries === 79) Object.assign(s, was);
    }
    s.speed = s.ownSpeed = (trading ? DEPLOY.way[1] : DEPLOY.way[0]) * s.topSpeedAt(s.heading);
    s.command = commandFromUV(holdSpeedU(s), 0, s);
  }
}
