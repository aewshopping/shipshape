// The builder's sea trials: the computer sails a hull against the others, and what comes of it is set out in a table
// (B19 in GUIDES/ship-types.md). For weighing a new ship: her place among the rest, and whether anything's amiss.
//
//   node lab/ship-duels.mjs xebec                    her against every armed hull and herself, 20 duels each
//   node lab/ship-duels.mjs xebec --against=brig,sloop --duels=60
//   node lab/ship-duels.mjs xebec --wind             with a wind, from a fresh quarter each duel
//
// The ships begin as the game first lays them, on open sea, each side in turn having the first place, and fight for up
// to 60 turns. Every run rolls the same dice, so two runs differ only by what was changed between them. It doesn't
// pass or fail: what's worth a look is marked. Twenty duels tell a rout from a fair fight, no more: 11 to 9 is even.

import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { HULLS, SIM_STEP, TURN_TIME, SIDES, DEPLOY } from '../js/config.js';
import { designOf, fit, deriveStats, shipOptions } from '../js/shipyard.js';
import { Ship } from '../js/ship.js';
import { Combat } from '../js/combat.js';
import { planEnemyMove, planTransfers } from '../js/ai.js';
import { deployZones, layDefault } from '../js/fleet.js';

const TURNS = 60;
/** Two hulls whose masses are within this many times each other are near enough that neither should always win. */
const NEAR = 1.6;
/** One side winning more than this share of the duels that were decided is a rout; more than this share undecided is too many. */
const ROUT = 0.85;
const IDLE = 0.25;

let dice = 1;
Math.random = () => {
  dice = (dice + 0x6d2b79f5) | 0;
  let t = Math.imul(dice ^ (dice >>> 15), 1 | dice);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** One duel between hulls `a` and `b`, `a` the player's side if `first`: who won ('a', 'b' or null), how, and in how many turns. */
function duel(a, b, first, windy) {
  const ships = [first ? a : b, first ? b : a].map((hull, i) => new Ship({
    name: hull, team: i ? 'enemy' : 'player', x: 0, y: 0, heading: 0, idBase: 200 * i, ...shipOptions(fit(designOf(hull))),
  }));
  const zones = deployZones(Math.random() * Math.PI * 2, ships.map((s) => [s]));
  const wind = windy ? Math.random() * Math.PI * 2 : null;
  for (const s of ships) {
    layDefault([s], zones[s.team]);
    s.speed = s.stats.maxSpeed * (DEPLOY.way[0] + Math.random() * (DEPLOY.way[1] - DEPLOY.way[0]));
    s.wind = wind;
  }
  const [p, q] = ships;
  p.foe = q;
  q.foe = p;
  const combat = new Combat();
  const fighting = (s) => s.alive && !s.sinking && !s.escaped && s.side === s.team;
  let turn = 0;
  while (turn < TURNS && fighting(p) && fighting(q)) {
    for (const s of ships) {
      s.command = planEnemyMove(s, null, { ships, boats: combat.boarding.boats }) ?? s.command;
      planTransfers(s, ships, combat.boarding);
      if (!turn) for (const side of SIDES) s.board.rearm(side); // before the first move either shot is loaded at no cost
    }
    for (const s of ships) s.beginTurn();
    for (let t = 0; t < Math.round(TURN_TIME / SIM_STEP); t++) {
      for (const s of ships) s.step(SIM_STEP);
      combat.update(SIM_STEP, ships);
      combat.takeEvents();
    }
    turn++;
  }
  const lost = ships.filter((s) => !fighting(s));
  if (lost.length !== 1) return { won: null, how: lost.length ? 'both lost' : 'undecided', turn };
  const [s] = lost;
  const how = s.escaped ? 'got away' : s.exploded ? 'blew up' : s.captured ? 'was taken' : s.sinking || !s.alive ? 'sank' : 'struck';
  return { won: (s === p) === first ? 'b' : 'a', how, turn };
}

const args = process.argv.slice(2);
const flag = (name) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const [hull] = args.filter((a) => !a.startsWith('--'));
const against = flag('against')?.split(',') ?? [...new Set([hull, ...Object.keys(HULLS).filter((h) => !HULLS[h].role)])];
const wrong = [hull, ...against].filter((h) => !HULLS[h]);
if (wrong.length) {
  console.error(`No such hull: ${wrong.join(', ') || '(none given)'}. There are ${Object.keys(HULLS).join(', ')}.`);
  process.exit(2);
}
const duels = Math.max(1, Math.round(+(flag('duels') ?? 20)));
const windy = args.includes('--wind');

if (flag('only')) {
  // A hand of the crew: the duels numbered in `only`, against one hull, for the ship below to add up.
  const out = flag('only').split('.').map((n) => {
    dice = 1000 + 7919 * +n;
    return duel(hull, against[0], +n % 2 === 0, windy);
  });
  console.log(JSON.stringify(out));
} else {
  // The duels shared out in small lots, as many at once as there are cores.
  const lots = [];
  for (const foe of against) for (let n = 0; n < duels; n += 5) {
    lots.push({ foe, only: Array.from({ length: Math.min(5, duels - n) }, (_, i) => n + i).join('.') });
  }
  const got = new Map(against.map((foe) => [foe, []]));
  const hand = async () => {
    for (let lot = lots.shift(); lot; lot = lots.shift()) {
      const { foe, only } = lot;
      const said = await new Promise((done, fail) => {
        execFile(process.execPath, [fileURLToPath(import.meta.url), hull, `--against=${foe}`, `--only=${only}`, ...(windy ? ['--wind'] : [])],
          (err, out, bad) => (err ? fail(new Error(bad || err.message)) : done(out)));
      });
      got.get(foe).push(...JSON.parse(said));
    }
  };
  await Promise.all(Array.from({ length: availableParallelism() }, hand));

  const mass = (h) => deriveStats(fit(designOf(h))).mass;
  console.log(`${HULLS[hull].name}, ${duels} duels against each${windy ? ', with a wind' : ''}\n`);
  console.log(`${'against'.padEnd(18)}${'won'.padStart(5)}${'lost'.padStart(6)}${'neither'.padStart(9)}${'turns'.padStart(7)}  how they ended`);
  const look = [];
  for (const [foe, all] of got) {
    const won = all.filter((r) => r.won === 'a').length;
    const lost = all.filter((r) => r.won === 'b').length;
    const none = all.length - won - lost;
    const ways = {};
    for (const r of all) {
      const who = r.won === 'a' ? 'foe ' : r.won === 'b' ? 'she ' : '';
      ways[who + r.how] = (ways[who + r.how] ?? 0) + 1;
    }
    const how = Object.entries(ways).sort((x, y) => y[1] - x[1]).map(([w, n]) => `${w} ${n}`).join(', ');
    const turns = all.reduce((sum, r) => sum + r.turn, 0) / all.length;
    console.log(`${HULLS[foe].name.padEnd(18)}${String(won).padStart(5)}${String(lost).padStart(6)}${String(none).padStart(9)}${turns.toFixed(0).padStart(7)}  ${how}`);
    const ratio = mass(hull) / mass(foe);
    const top = Math.max(won, lost) / (won + lost || 1);
    // A mirror duel should be even: marked when it's further off than the dice would often throw it.
    if (foe === hull) {
      if (Math.abs(won - lost) > 2.2 * Math.sqrt(won + lost)) look.push(`her own kind: ${won} to ${lost}, when it should be even`);
    } else if (top > ROUT && ratio < NEAR && ratio > 1 / NEAR && won + lost >= 8) {
      look.push(`${HULLS[foe].name}: ${won} to ${lost}, though she's of a size with her`);
    } else if (ratio < 1 / NEAR && won > lost) look.push(`${HULLS[foe].name}: she beats a much bigger ship, ${won} to ${lost}`);
    else if (ratio > NEAR && lost > won) look.push(`${HULLS[foe].name}: she loses to a much smaller ship, ${won} to ${lost}`);
    if (none / all.length > IDLE) look.push(`${HULLS[foe].name}: ${none} of ${all.length} undecided`);
  }
  console.log(look.length ? `\nWorth a look:\n${look.map((l) => `  ${l}`).join('\n')}` : '\nNothing out of the way.');
}
