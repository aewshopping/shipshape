// The campaign's proof: its chart is whole, every way keeps to the sea, every voyage passes Malta and ends at Gibraltar, and
// the battle's map at each place, read off the tiles about it, can be laid. Then what each place comes to, in a table.
//
//   node lab/campaign-check.mjs
//   node lab/campaign-check.mjs --fights=20     and the computer fights each battle for both sides, this many times
//   node lab/campaign-check.mjs --fights=20 --at=malta,toulon     or only at these
//
// The computer's captain on both sides is no player, who does a good deal better: it's to weigh one place against another.
// Exits with 1 if anything's amiss.

import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { CLIMES, CORNERS_OF_MAP, SIDES_OF_MAP, spell, writeChart } from '../js/atlas.js';
import { planEnemyMove, planTransfers } from '../js/ai.js';
import { ACROSS, DOWN, FLEET, LAST, PLACES, START, TILES, WAYS, battleAt, curveOf, isLand, waysFrom } from '../js/campaign.js';
import { layLand } from '../js/chart.js';
import { Combat } from '../js/combat.js';
import { DEPLOY, SIDES, SIM_STEP, TURN_TIME } from '../js/config.js';
import { afloat, layField } from '../js/fleet.js';
import { Ship } from '../js/ship.js';
import { shipOptions } from '../js/shipyard.js';

const TURNS = 60;
/** Campaigns whose battles are laid, to see that all their ships begin afloat. */
const SEEDS = 4;

/** A battle as the game lays it: its ships in their zones, and the land. */
function lay(place, seed) {
  const { ships, terrain: map, maps, chart: { code } } = battleAt(place, seed);
  const chart = { map, make: maps[map], seed: code };
  const sides = Object.fromEntries(['player', 'enemy'].map((team, i) => [team, ships[team].map((d, k) => new Ship({
    name: `${team} ${k}`, team, x: 0, y: 0, heading: 0, idBase: 200 * k, ...shipOptions(d), i,
  }))]));
  const { placing, zones } = layField({ ...sides, neutral: [] }, chart);
  const all = [...sides.player, ...sides.enemy];
  return { chart, all, land: layLand(writeChart(chart), map, Object.values(zones), placing, all) };
}

/** The battle at `place` fought by the computer on both sides: who won, and in how many turns. */
function fight(place, seed) {
  const { all: ships, land } = lay(place, seed);
  const combat = new Combat();
  combat.land = land;
  const fighting = (s) => s.alive && !s.sinking && !s.escaped && s.side === s.team;
  const left = (team) => ships.some((s) => s.team === team && fighting(s));
  for (const s of ships) {
    s.speed = s.stats.maxSpeed * DEPLOY.way[0];
    s.foe = ships.find((o) => o.team !== s.team);
  }
  let turn = 0;
  for (; turn < TURNS && left('player') && left('enemy'); turn++) {
    for (const s of ships.filter(fighting)) {
      s.command = planEnemyMove(s, null, { ships, boats: combat.boarding.boats, island: land }) ?? s.command;
      planTransfers(s, ships, combat.boarding);
      if (!turn) for (const side of SIDES) s.board.rearm(side);
    }
    for (const s of ships) s.beginTurn();
    for (let t = 0; t < Math.round(TURN_TIME / SIM_STEP); t++) {
      for (const s of ships) s.step(SIM_STEP);
      combat.update(SIM_STEP, ships);
      combat.takeEvents();
    }
  }
  return { turn, won: left('player') === left('enemy') ? null : left('player') ? 'player' : 'enemy' };
}

const flag = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
if (flag('only')) {
  const [place, seed] = flag('only').split(':');
  console.log(JSON.stringify(fight(place, +seed)));
} else {
  const amiss = [];
  TILES.forEach((row, y) => { if (row.length !== ACROSS) amiss.push(`row ${y} of the chart is ${row.length} tiles, not ${ACROSS}`); });
  for (const [k, p] of Object.entries(PLACES)) if (isLand(...p.at)) amiss.push(`${p.name} lies ashore (${k})`);
  for (const w of WAYS) {
    if (PLACES[w.to].leg !== PLACES[w.from].leg + 1) amiss.push(`${w.from} to ${w.to} isn't one leg`);
    const dry = curveOf(w, 40).filter(([x, y]) => isLand(Math.floor(x), Math.floor(y)));
    if (dry.length) amiss.push(`${w.from} to ${w.to} runs ashore at ${[...new Set(dry.map((p) => p.map(Math.floor).join(',')))].join(' and ')}`);
  }
  const voyages = [];
  const sail = (log) => { const on = waysFrom(log.at(-1)); if (on.length) for (const w of on) sail([...log, w.to]); else voyages.push(log); };
  sail([START]);
  for (const v of voyages) if (!v.includes('malta') || v.at(-1) !== LAST) amiss.push(`a voyage goes ${v.join(', ')}`);
  for (const k of Object.keys(PLACES)) if (!voyages.some((v) => v.includes(k))) amiss.push(`no way to ${k}`);
  console.log(`${ACROSS} by ${DOWN} tiles, ${Object.keys(PLACES).length} places, ${voyages.length} voyages of ${voyages[0].length - 1} battles; the player brings ${FLEET.map((d) => d.hull).join(', ')}\n`);

  const fights = Math.round(+(flag('fights') ?? 0)), lots = [], came = {};
  const chosen = flag('at')?.split(',');
  for (const k of Object.keys(PLACES)) for (let n = 1; n <= fights && k !== START && (chosen?.includes(k) ?? true); n++) lots.push([k, n]);
  await Promise.all(Array.from({ length: availableParallelism() }, async () => {
    for (let lot = lots.shift(); lot; lot = lots.shift()) {
      const [k, n] = lot;
      const said = await new Promise((done, fail) => {
        execFile(process.execPath, [fileURLToPath(import.meta.url), `--only=${k}:${n}`], (err, out, bad) => (err ? fail(new Error(bad || err.message)) : done(out)));
      });
      (came[k] ??= []).push(JSON.parse(said));
    }
  }));
  const sides = Object.entries({ ...SIDES_OF_MAP, ...CORNERS_OF_MAP });
  for (const [k, p] of Object.entries(PLACES)) {
    if (k === START) continue;
    const { chart, land, all } = lay(k, 1);
    const { coast, isles, clime } = chart.make;
    if (!land) amiss.push(`${p.name} has no land`);
    for (let seed = 1; seed <= SEEDS; seed++) {
      const b = seed > 1 ? lay(k, seed) : { all, land };
      const aground = b.all.filter((s) => !afloat(s, b.land)).length;
      if (aground) amiss.push(`${p.name}: ${aground} ships begin aground in campaign ${seed}`);
    }
    const got = came[k];
    console.log([p.name.padEnd(19), CLIMES[clime].word.padEnd(10), (sides.filter(([, bit]) => coast & bit).map(([s]) => s).join(' ') || 'open sea').padEnd(22), `isles ${isles}`,
      p.enemy.map((d) => d.hull).join(', ').padEnd(26), spell(writeChart(chart)),
      ...(got ? [`won ${got.filter((g) => g.won === 'player').length}, lost ${got.filter((g) => g.won === 'enemy').length} of ${got.length}, ${Math.round(got.reduce((s, g) => s + g.turn, 0) / got.length)} turns`] : [])].join('  '));
  }
  console.log(amiss.length ? `\nAmiss:\n  ${amiss.join('\n  ')}` : '\nNothing amiss.');
  process.exitCode = amiss.length ? 1 : 0;
}
