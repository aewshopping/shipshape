// The campaign's proof: its chart is whole, every way keeps to the sea, every voyage passes Malta and Gibraltar and ends at Toulon,
// his ships and sailors add up whatever becomes of them, and the battle's map at each place, read off the tiles about it, can be laid. Then
// what each place comes to, in a table: the fleet he'd bring is what he'd have if he took every ship on his way and lost a man in four.
//
//   node lab/campaign-check.mjs
//   node lab/campaign-check.mjs --fights=20     and the computer fights each battle for both sides, this many times
//   node lab/campaign-check.mjs --fights=20 --at=malta,toulon     or only at these (`sea`: the Armament, met off Malta)
//
// The computer's captain on both sides is no player, who does a good deal better: it's to weigh one place against another.
// Exits with 1 if anything's amiss.

import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { CLIMES, CORNERS_OF_MAP, SIDES_OF_MAP, spell, writeChart } from '../js/atlas.js';
import { planEnemyMove, planTransfers } from '../js/ai.js';
import { ACROSS, ARMAMENT, COMES, Campaign, DOWN, LAST, MARCHES, PLACES, ROCK, START, TILES, WAYS, battleAt, curveOf, isLand, leastHands, mostHands } from '../js/campaign.js';
import { layLand } from '../js/chart.js';
import { Combat } from '../js/combat.js';
import { DEPLOY, HULLS, SIDES, SIM_STEP, TURN_TIME } from '../js/config.js';
import { afloat, layField } from '../js/fleet.js';
import { Ship } from '../js/ship.js';
import { shipOptions } from '../js/shipyard.js';

const TURNS = 60;
/** Campaigns whose battles are laid, to see that all their ships begin afloat. */
const SEEDS = 4;

/** What ends the voyage out: the ways open before the Armament's beaten, and the last of all, from the Rock. */
const OUT = WAYS.filter((w) => !w.after || w.from === ROCK);
/** Where a battle is, by its name here: `sea` is the Armament, met off Malta. */
const whereIs = (key) => (key === 'sea' ? 'malta' : key);

/** The campaign numbered `seed` as it stands on the eve of the battle at `key`, by a way that goes there, every ship repaired. */
function eveOf(key, seed) {
  const place = whereIs(key), way = (to) => { const w = OUT.filter((v) => v.to === to); return w.length ? [...way(w[seed % w.length].from), to] : []; };
  const c = new Campaign({ seed });
  for (const k of way(place).slice(0, -1)) {
    if (k === ROCK) c.turn = COMES - 1;
    const { ships: { enemy, neutral }, men } = battleAt(k, c), sailed = men.flat();
    c.settle(k, { outcome: 'won', lost: [], men: Array.from({ length: Math.ceil((sailed.length + neutral.reduce((n, s) => n + s.crew, 0)) * 0.75) }, (_, i) => ({ captain: !i })),
      taken: [...neutral, ...enemy.map((s) => ({ ...s, french: true }))].filter((s) => s.hull !== 'rowboat') });
  }
  if (place === ROCK) c.turn = COMES - 1;
  if (key === 'sea') c.turn = 7;
  return c;
}

/** A battle as the game lays it: its ships in their zones, and the land. */
function lay(place, seed) {
  const { ships, terrain: map, maps, chart: { code } } = battleAt(whereIs(place), eveOf(place, seed));
  const chart = { map, make: maps[map], seed: code };
  let berth = 0;
  const sides = Object.fromEntries(['player', 'enemy', 'neutral'].map((team) => [team, ships[team].map((d, k) => new Ship({
    name: `${team} ${k}`, team, x: 0, y: 0, heading: 0, idBase: 200 * berth++, ...shipOptions(d),
  }))]));
  const { placing, zones } = layField(sides, chart);
  const all = [...sides.player, ...sides.enemy, ...sides.neutral];
  return { chart, all, land: layLand(writeChart(chart), map, Object.values(zones), placing, all) };
}

/** The battle at `place` fought by the computer on both sides: who won, and in how many turns. */
function fight(place, seed) {
  const { all, land } = lay(place, seed), ships = all.filter((s) => !s.neutral); // (the computer's captains leave neutrals alone)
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

/** A squadron in a few words: "2 brig, sloop". */
const count = (list) => Object.entries(Object.groupBy(list, (d) => d.hull)).map(([hull, all]) => (all.length > 1 ? `${all.length} ${hull}` : hull)).join(', ');

const flag = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
if (flag('only')) {
  const [place, seed] = flag('only').split(':');
  console.log(JSON.stringify(fight(place, +seed)));
} else {
  const amiss = [];
  TILES.forEach((row, y) => { if (row.length !== ACROSS) amiss.push(`row ${y} of the chart is ${row.length} tiles, not ${ACROSS}`); });
  for (const [k, p] of Object.entries(PLACES)) if (isLand(...p.at)) amiss.push(`${p.name} lies ashore (${k})`);
  for (const w of [...WAYS, MARCHES[0]]) {
    if (!w.after && w !== MARCHES[0] && PLACES[w.to].leg !== PLACES[w.from].leg + 1) amiss.push(`${w.from} to ${w.to} isn't one leg`);
    const dry = curveOf(w, 40).filter(([x, y]) => isLand(Math.floor(x), Math.floor(y)));
    if (dry.length) amiss.push(`${w.from} to ${w.to} runs ashore at ${[...new Set(dry.map((p) => p.map(Math.floor).join(',')))].join(' and ')}`);
  }
  const voyages = [];
  const sail = (log) => { const on = OUT.filter((w) => w.from === log.at(-1)); if (on.length) for (const w of on) sail([...log, w.to]); else voyages.push(log); };
  sail([START]);
  for (const v of voyages) if (!v.includes('malta') || v.at(-2) !== ROCK || v.at(-1) !== LAST) amiss.push(`a voyage goes ${v.join(', ')}`);
  for (const k of Object.keys(PLACES)) if (k !== 'nile' && !voyages.some((v) => v.includes(k))) amiss.push(`no way to ${k}`);
  console.log(`${ACROSS} by ${DOWN} tiles, ${Object.keys(PLACES).length} places, ${voyages.length} voyages of ${voyages[0].length - 1} battles\n`);

  // Campaigns won, lost, fled, broken off and stopped for repairs at hazard, met by the Armament and not, kept and taken up again: his men and ships must always add up.
  const names = [...ARMAMENT, ...Object.values(PLACES).flatMap(({ enemy = [], neutral = [] }) => [...enemy, ...neutral])].map((s) => s.name);
  if (new Set(names).size !== names.length) amiss.push('two ships have one name');
  const ends = { won: 0, lost: 0, met: 0 };
  for (let seed = 1; seed <= 400; seed++) {
    let c = new Campaign({ seed });
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    const hurt = (d) => ({ guns: Array.from({ length: d.guns ?? 0 }, (_, i) => i).filter(() => Math.random() < 0.2), masts: HULLS[d.hull].masts?.length && Math.random() < 0.3 ? [0] : [] });
    for (let n = 0; n < 200 && !c.over && !c.lost; n++) {
      let did = 'waiting';
      if (c.waiting) c.wait();
      else if (c.mendable && Math.random() < 0.25) {
        did = 'repairs';
        c.repair();
        if (c.hurt.guns + c.hurt.masts) amiss.push(`campaign ${seed}: a ship isn't repaired`);
      } else {
        const place = c.facing ? c.at : pick(c.next);
        did = place;
        if (!place) { amiss.push(`campaign ${seed}: nowhere to go from ${c.at}`); break; }
        for (const s of c.fleet) if (Math.random() < 0.3) c.turnOut(s); else c.crew(s, Math.round(Math.random() * 12 - 6));
        const { ships, men } = battleAt(place, c), { enemy, neutral } = ships, outcome = pick(['won', 'won', 'won', 'away', 'lost']), turn = c.turn, met = c.meets(place), here = place === c.at;
        ends.met += met;
        if (ships.player.some((d, k) => men[k] && (men[k].length !== d.crew || men[k].some((m) => !m)))) amiss.push(`campaign ${seed}: a ship's company at ${place} isn't her crew`);
        if (!enemy.length) {
          if (place !== ROCK) amiss.push(`campaign ${seed}: nobody to fight at ${place}`);
          c.arrive(place);
        } else if (outcome === 'lost' && Math.random() < 0.3) c.breakOff(place);
        else {
          c.settle(place, { outcome, men: outcome === 'lost' ? [] : men.flat().filter(() => Math.random() < 0.7),
            lost: outcome === 'lost' ? c.sailing.map((s) => s.name) : c.sailing.filter(() => Math.random() < 0.25).map((s) => s.name),
            hurts: Object.fromEntries(c.sailing.map((s) => [s.name, hurt(s)])), beat: enemy.filter(() => outcome === 'won' || Math.random() < 0.2).map((s) => s.name),
            taken: outcome === 'won' ? [...neutral, ...enemy.filter((d) => !HULLS[d.hull].fort).map((s) => ({ ...s, french: true }))].filter(() => Math.random() < 0.6).map((s) => ({ ...s, hurt: hurt(s) })) : [] });
        }
        if (c.news.outcome !== 'again' && c.turn !== turn + (here ? 0 : 1)) amiss.push(`campaign ${seed}: ${c.turn - turn} turns gone at ${place}`);
      }
      if (!c.sailing.length || c.ashore < 0 || c.sailing.some((s) => s.hands < leastHands(s) || s.hands > mostHands(s))) amiss.push(`campaign ${seed}: hands don't add up after ${did}: ${c.men.length} men, ${c.fleet.map((s) => `${s.hull} ${s.hands}`).join(', ')}`);
      const again = Campaign.from(JSON.parse(JSON.stringify(c)));
      if (!isDeepStrictEqual(JSON.parse(JSON.stringify(again)), JSON.parse(JSON.stringify(c)))) amiss.push(`campaign ${seed}: it isn't the same taken up again after ${did}`);
      c = again ?? c;
    }
    if (c.over) ends.won++; else if (c.lost) ends.lost++; else amiss.push(`campaign ${seed} never ends`);
    if (c.over && !c.beaten) amiss.push(`campaign ${seed}: at Toulon with the Armament still at sea`);
  }

  console.log(`400 campaigns at hazard: ${ends.won} won, ${ends.lost} lost with the Armament first at the Rock; it was met ${ends.met} times\n`);

  const fights = Math.round(+(flag('fights') ?? 0)), lots = [], came = {};
  const chosen = flag('at')?.split(',');
  const battles = [...Object.keys(PLACES).filter((k) => PLACES[k].leg), 'sea'];
  for (const k of battles) for (let n = 1; n <= fights && (chosen?.includes(k) ?? true); n++) lots.push([k, n]);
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
  for (const k of battles) {
    const p = k === 'sea' ? { name: 'Armament off Malta' } : PLACES[k];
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
      Object.values(battleAt(whereIs(k), eveOf(k, 1)).ships).slice(0, 2).map(count).join(' against '), spell(writeChart(chart)),
      ...(got ? [`won ${got.filter((g) => g.won === 'player').length}, lost ${got.filter((g) => g.won === 'enemy').length} of ${got.length}, ${Math.round(got.reduce((s, g) => s + g.turn, 0) / got.length)} turns`] : [])].join('  '));
  }
  console.log(amiss.length ? `\nAmiss:\n  ${amiss.join('\n  ')}` : '\nNothing amiss.');
  process.exitCode = amiss.length ? 1 : 0;
}
