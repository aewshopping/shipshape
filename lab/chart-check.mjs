// The chart-maker's proof: draws the land of many chart codes as the game does, headless, and says what's amiss (the
// checks marked "chart" in GUIDES/map-types.md). A few seconds a kind of map.
//
//   node lab/chart-check.mjs                         every kind of map, a dozen codes each
//   node lab/chart-check.mjs islands --codes=60      one kind (or several), more codes
//   node lab/chart-check.mjs shoals --ships=16       with the biggest squadrons, which have bigger zones to lay it about
//   node lab/chart-check.mjs mixed --codes=60        maps the player might make: every choice (`CHOICES`, atlas.js) at random
//   node lab/chart-check.mjs "2 445 257"             one map, by the number it goes by
//
// Each kind has a fingerprint of its charts and of where everything lies: the same before and after a change means that
// kind of map is untouched (with the same codes and ships). Exits with 1 if anything's amiss.

import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { CHOICES, MAPS, asMade, readChart, spell, unspell, writeChart } from '../js/atlas.js';
import { DRAUGHT, HULLS } from '../js/config.js';
import { KINDS, layLand, surveysOf } from '../js/chart.js';
import { afloat, deployZones, garrisoned, layDefault, layField } from '../js/fleet.js';
import { pilotOf } from '../js/navigate.js';
import { Ship } from '../js/ship.js';
import { designOf, fit, shipOptions } from '../js/shipyard.js';
import { streamOf } from '../js/util.js';

/** A number to know a list of numbers by, each to a millionth, or whole numbers as they are. */
function fingerprint(numbers) {
  let h = 0;
  for (const v of numbers) h = (Math.imul(h, 31) + (Number.isInteger(v) ? v : Math.round(v * 1e6))) | 0;
  return h >>> 0;
}

/** Two squadrons of the deepest ships there are, laid in their zones as a battle on this code begins. */
function muster({ map, make, seed: code }, ships) {
  // The longest of them, built as long as she may be, as sixteen of those want a bigger zone than any others.
  const deepest = Object.keys(HULLS).filter((h) => HULLS[h].draught === 'deep').sort((a, b) => HULLS[b].length - HULLS[a].length)[0];
  const design = fit(designOf(deepest, { extra: 99 }));
  const run = streamOf(code, 'place');
  const sides = ['player', 'enemy'].map((team, i) => Array.from({ length: ships }, (_, n) => new Ship({
    name: team, team, x: 0, y: 0, heading: 0, idBase: 200 * (i * ships + n), ...shipOptions(design),
  })));
  if (MAPS[map].port) {
    // (With its batteries, as it always has: they settle how far in the attacker's zone comes.)
    const chart = { map, seed: code, make };
    sides[1].push(...garrisoned([], chart, 'enemy').map((d, n) => new Ship({ name: d.name, team: 'enemy', x: 0, y: 0, heading: 0, idBase: 200 * (2 * ships + n), ...shipOptions(d) })));
    return { run, zones: layField({ player: sides[0], enemy: sides[1] }, chart).zones, ships: sides.flat() };
  }
  const zones = deployZones(run() * Math.PI * 2, sides);
  for (const side of sides) layDefault(side, zones[side[0].team]);
  return { run, zones, ships: sides.flat() };
}

/** The number of a map with some of its choices, or all, changed at random (by its code, so it's the same map again). */
function mixed(code) {
  const roll = streamOf(code, 'mixed'), one = (n) => Math.floor(roll() * n);
  const map = Object.keys(MAPS)[one(5)], make = asMade(map), most = roll();
  for (const [k, c] of Object.entries(CHOICES)) if (roll() < most) make[k] = one(c.words?.length ?? c.of);
  return writeChart({ map, make, seed: code });
}

/** One battle's land: its fingerprint, how long it took to chart, how much of it found room, and what's amiss. */
function prove(seed, kind, count) {
  const code = kind === 'mixed' ? mixed(seed) : KINDS.includes(kind) ? seed : unspell(kind);
  const chart = readChart(code, kind), { make } = chart;
  const t = performance.now();
  const surveys = surveysOf(code, kind);
  const numbers = [];
  const amiss = [];
  for (const s of surveys) {
    if (!s.chart.v.every(Number.isFinite)) amiss.push('a height that isn’t a number');
    numbers.push(fingerprint(s.chart.v), ...s.rocks.flatMap((r) => [r.x, r.y, r.n]));
  }
  const ms = performance.now() - t;
  const lay = () => {
    const { run, zones, ships } = muster(chart, count);
    return { ships, land: layLand(code, kind, Object.values(zones), run, ships) };
  };
  const { ships, land } = lay();
  const pieces = (l) => (!l ? [] : l.isles ?? [l]);
  const places = (l) => pieces(l).flatMap((i) => [i.dx, i.dy]);
  numbers.push(...places(land));
  if (String(places(land)) !== String(places(lay().land))) amiss.push('laid differently the second time');
  if (!land) { if (make.coast || make.isles || make.shoals) amiss.push('no land found room'); }
  else {
    for (const i of pieces(land)) if (!i.chart.v.every(Number.isFinite)) amiss.push('a height that isn’t a number');
    const aground = ships.filter((s) => !afloat(s, land)).length;
    if (aground) amiss.push(`${aground} of ${ships.length} ships begin aground`);
    const pilot = pilotOf(land, DRAUGHT.deep);
    const [a, b] = [ships[0], ships[count]];
    if (pilot.toward(b, a.x, a.y) === null) amiss.push('no way to the enemy for a deep ship');
    if ((make.coast & 15) !== 15) for (const s of [a, b]) if (pilot.toEdge(s.x, s.y) === null) amiss.push(`no way to the map’s edge for a deep ship of the ${s.team}’s`);
  }
  return { code: seed, name: spell(code), print: fingerprint(numbers), ms, laid: pieces(land).length, amiss };
}

const args = process.argv.slice(2);
const flag = (name, otherwise) => Math.max(1, Math.round(+(args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? otherwise)));
const kinds = args.filter((a) => !a.startsWith('--'));
// The rules take a kind they don't know for the one island, without a word: say so here.
const unknown = kinds.filter((k) => !KINDS.includes(k) && k !== 'mixed' && !readChart(unspell(k)));
if (unknown.length) {
  console.error(`No such kind of map: ${unknown.join(', ')}. There are ${KINDS.join(', ')} (KINDS in js/chart.js), mixed, or a chart's number.`);
  process.exit(2);
}
if (!kinds.length) kinds.push(...KINDS);
const codes = flag('codes', kinds.every((k) => readChart(unspell(k))) ? 1 : 12);
const ships = Math.min(16, flag('ships', 1));
const LOT = 3;

if (args.some((a) => a.startsWith('--from='))) {
  // A hand of the crew: a few codes of one kind, for the run below to add up.
  const from = flag('from', 1);
  console.log(JSON.stringify(Array.from({ length: Math.min(LOT, codes - from + 1) }, (_, i) => prove(from + i, kinds[0], ships))));
} else {
  const lots = kinds.flatMap((kind) => Array.from({ length: Math.ceil(codes / LOT) }, (_, i) => ({ kind, from: 1 + i * LOT })));
  const got = new Map(kinds.map((kind) => [kind, []]));
  const hand = async () => {
    for (let lot = lots.shift(); lot; lot = lots.shift()) {
      const said = await new Promise((done, fail) => {
        execFile(process.execPath, [fileURLToPath(import.meta.url), lot.kind, `--from=${lot.from}`, `--codes=${codes}`, `--ships=${ships}`],
          (err, out, bad) => (err ? fail(new Error(bad || err.message)) : done(out)));
      });
      got.get(lot.kind).push(...JSON.parse(said));
    }
  };
  await Promise.all(Array.from({ length: availableParallelism() }, hand));

  console.log(`Chart codes 1 to ${codes}, ${ships} ship${ships > 1 ? 's' : ''} a side\n`);
  console.log(`${'map'.padEnd(12)}${'fingerprint'.padEnd(13)}${'pieces of land'.padEnd(16)}slowest to chart`);
  const amiss = [];
  for (const [kind, all] of got) {
    all.sort((p, q) => p.code - q.code);
    const laid = all.map((r) => r.laid);
    const span = Math.min(...laid) === Math.max(...laid) ? `${laid[0]}` : `${Math.min(...laid)} to ${Math.max(...laid)}`;
    console.log(`${kind.padEnd(12)}${fingerprint(all.map((r) => r.print)).toString(16).padStart(8, '0').padEnd(13)}${span.padEnd(16)}${Math.round(Math.max(...all.map((r) => r.ms)))} ms`);
    for (const r of all) for (const a of r.amiss) amiss.push(`${kind} ${r.code} (${r.name}): ${a}`);
  }
  console.log(amiss.length ? `\nAmiss:\n${amiss.map((a) => `  ${a}`).join('\n')}` : '\nAll sound.');
  process.exitCode = amiss.length ? 1 : 0;
}
