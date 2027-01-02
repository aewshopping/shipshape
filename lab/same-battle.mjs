// Proof that a change meant only to make the rules faster changes nothing: big battles fought from fixed seeds, the
// computer sailing both sides, with irons, boarders, fires and boats in plenty, and everything that happens in them boiled
// down to a line of figures for each. Run it on the game before and after: every line must come out the same.
//
//   node lab/same-battle.mjs                      four battles, and what a step of the rules takes
//   node lab/same-battle.mjs --root=<folder>      another copy of the game (the version before)
//   node lab/same-battle.mjs --battle=2           only that one

import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const flag = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const root = path.resolve(flag('root') ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
/** Each battle: every side's hulls in turn, ships a side, and turns fought. */
const BATTLES = [
  { hulls: ['line'], many: 16, turns: 5 },
  { hulls: ['line', 'frigate'], many: 8, turns: 14 },
  { hulls: ['frigate', 'brig', 'galley', 'gunboat'], many: 8, turns: 16 },
  { hulls: ['sloop', 'rowboat', 'bomb', 'frigate'], many: 6, turns: 16, neutrals: 2 },
];

const one = flag('battle');
if (one === undefined) {
  const lines = await Promise.all(BATTLES.map((_, i) => new Promise((done, fail) => {
    execFile(process.execPath, [fileURLToPath(import.meta.url), `--battle=${i}`, `--root=${root}`], (err, out, bad) => (err ? fail(new Error(bad || err.message)) : done(out)));
  })));
  process.stdout.write(lines.join(''));
} else {
  const js = (name) => import(pathToFileURL(path.join(root, 'js', name)).href);
  const { SIM_STEP, TURN_TIME, SIDES, HULLS } = await js('config.js');
  const { designOf, fit, shipOptions } = await js('shipyard.js');
  const { Ship } = await js('ship.js');
  const { Combat } = await js('combat.js');
  const { planEnemyMove, planTransfers, planBoats } = await js('ai.js');
  let dice = 77 + 7919 * +one;
  Math.random = () => {
    dice = (dice + 0x6d2b79f5) | 0;
    let t = Math.imul(dice ^ (dice >>> 15), 1 | dice);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const B = BATTLES[+one];
  const hulls = B.hulls.filter((h) => HULLS[h]);
  const ships = [];
  const add = (hull, team, x, y) => ships.push(new Ship({ name: `${team} ${ships.length}`, team, x, y, heading: team === 'enemy' ? 0.15 : -0.15, idBase: 200 * ships.length, ...shipOptions(fit(designOf(hull))) }));
  for (let i = 0; i < B.many; i++) {
    add(hulls[i % hulls.length], 'player', (i % 8) * 50, Math.floor(i / 8) * 90);
    add(hulls[i % hulls.length], 'enemy', (i % 8) * 50 + 18, Math.floor(i / 8) * 90 + 42);
  }
  for (let i = 0; i < (B.neutrals ?? 0); i++) add('fluyt', 'neutral', i * 60 + 20, 110);
  for (const s of ships) s.speed = 10;
  const combat = new Combat();
  const tally = {};
  const hash = createHash('sha256');
  const say = (v) => hash.update(`${v};`);
  let spent = 0;
  let steps = 0;
  for (let turn = 0; turn < B.turns; turn++) {
    const planned = new Set();
    for (const [i, s] of ships.entries()) {
      if (s.alive) s.command = planEnemyMove(s, null, { ships, planned, boats: combat.boarding.boats }) ?? s.command;
      planTransfers(s, ships, combat.boarding);
      planned.add(s);
      if (!turn) for (const side of SIDES) s.board.rearm(side);
      if (s.neutral || !s.alive) continue;
      // More irons and boarders than the computer's captains would order, and a ship or two to burn.
      if (i % 3 === 0) s.orders.grapple = true;
      if (i % 6 === 0) s.orders.board = true;
      if (turn === 3 && i % 7 === 1) for (let x = -6; x <= 6; x += 2) s.board.ignite(x, 0);
      const friend = ships.find((o) => o !== s && o.alive && o.team === s.team);
      if (turn % 4 === 2 && i % 5 === 0 && friend) s.orders.transfers = [{ to: friend, n: 5 }];
    }
    for (const team of ['player', 'enemy']) planBoats?.(team, ships, combat.boarding); // (gone since ships have carried boats of their own)
    for (const s of ships) s.beginTurn();
    for (let k = 0; k < Math.round(TURN_TIME / SIM_STEP); k++) {
      const t = performance.now();
      for (const s of ships) s.step(SIM_STEP);
      combat.update(SIM_STEP, ships);
      spent += performance.now() - t;
      steps++;
      for (const e of combat.takeEvents()) {
        tally[e.type] = (tally[e.type] ?? 0) + 1;
        say(`${e.type} ${e.ship?.name} ${e.x} ${e.y} ${e.killed?.length ?? e.killed}`);
      }
    }
    for (const s of ships) {
      say(`${s.x} ${s.y} ${s.heading} ${s.speed} ${s.side} ${s.alive} ${s.board.water} ${s.board.holes.length}`);
      for (const c of s.board.crew) say(`${c.name} ${c.x} ${c.y} ${c.alive} ${c.job} ${c.aboard ? 1 : 0}${c.prisoner ? 1 : 0}${c.raft ? 1 : 0} ${c.kills} ${c.wounds}`);
      for (const c of s.board.onDeck()) say(c.id);
      for (const c of s.board.prisoners) say(c.id);
    }
  }
  const of = ['grapple', 'boarded', 'melee', 'captured', 'setAlight', 'exploded', 'transferred', 'raft'].map((k) => `${k} ${tally[k] ?? 0}`).join(', ');
  console.log(`battle ${one}: ${hash.digest('hex').slice(0, 16)}  ${(spent / steps).toFixed(2)} ms a step  (${of})`);
}
