// The campaign's proof: its chart is whole, every way keeps to the sea, the Rock is seven turns off by the shortest road and always by Malta, every other place is a detour he can be back from in time,
// each place has French there and something to be had from them (and a patrol that suits him, once he's been), his ships and sailors add up whatever becomes of them, and the battle's map at each place, read off the tiles about it, can be laid with him coming in by the way he sailed. Then
// what each place comes to, in a table: the fleet he'd bring is what he'd have if he took every ship on his way and lost a man in four.
//
//   node lab/campaign-check.mjs
//   node lab/campaign-check.mjs --fights=20     and the computer fights each battle for both sides, this many times
//   node lab/campaign-check.mjs --errand=ionian     the French left to their own business there, for six campaigns: whether it goes as it should
//   node lab/campaign-check.mjs --fights=20 --at=malta,toulon     or only at these (`sea`: the Armament, met off Malta)
//
// The computer's captain on both sides is no player, who does a good deal better: it's to weigh one place against another.
// Exits with 1 if anything's amiss.

import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { asMade, CLIMES, CORNERS_OF_MAP, SIDES_OF_MAP, spell, writeChart } from '../js/atlas.js';
import { ADVICE_MOST, ADVISED, adviceOn, picksFor } from '../js/advice.js';
import { planEnemyMove, planTransfers } from '../js/ai.js';
import { ACROSS, ARMAMENT, COMES, Campaign, DOWN, LAST, PLACES, RELIEF, ROCK, START, STRAIT, TILES, WAYS, allSail, battleAt, floatsAt, beyond, curveOf, fullHands, isLand, leastHands, mostAt, mostHands, roadOf, turnsTo } from '../js/campaign.js';
import { CAPTAINS, LEVEL_MOST, SKILLS_EACH, YOU, joining, raisable } from '../js/captains.js';
import { AT_SEA, CHALLENGES, LATE, TRIAL_SHIPS, challengeName, trialOf } from '../js/challenge.js';
import { layLand, portLand } from '../js/chart.js';
import { PORTS, placed } from '../js/ports.js';
import { Combat } from '../js/combat.js';
import { DEPLOY, DRAUGHT, HULLS, SIDES, SIM_STEP, SKILLS, TURN_TIME, skillBrief } from '../js/config.js';
import { afloat, layField, watersOf } from '../js/fleet.js';
import { printable } from '../js/pixelFont.js';
import { Ship } from '../js/ship.js';
import { boatsFor, shipOptions } from '../js/shipyard.js';
import { lullAll, sendOut } from '../js/errand.js';
import { Staged, goalMet, goalState, layAt } from '../js/staged.js';
import { WayOut } from '../js/wayout.js';
import { ALL_HINTS, ALL_TOLD, HINT_MOST, addressed, briefing, cueTold, hintOf } from '../js/story.js';

const TURNS = 60;
/** Letters in the longest name the player may take (`ADMIRAL_MAX`, game.js). */
const LONGEST = 16;
/** What's wrong with the ships the first mate would take to a place, if anything: more than there's room for or hands for, one the player hasn't got, his name left out, or too much to say for the room there is. */
function illAdvised(c, place) {
  const { name } = c, picks = picksFor(c, place).map((p) => p.ship);
  c.name = 'W'.repeat(LONGEST);
  const says = adviceOn(c, place);
  c.name = name;
  const wrong = says.length > ADVICE_MOST ? `${says.length} letters` : !says.includes('WWW') ? 'no name' : /undefined|null|#|\bNaN/.test(says) ? 'a hole in it' : picks.length > mostAt(place, c) || picks.some((s) => !c.fleet.includes(s)) ? 'the wrong ships'
    : !allSail(place, c) && picks.some((s) => !says.includes(s.name)) ? 'a ship not named' : picks.reduce((n, s) => n + leastHands(s), 0) > c.hands ? 'too many ships to man' : null;
  return wrong && `${wrong}: ${says}`;
}
/** Campaigns whose battles are laid, to see that all their ships begin afloat. */
const SEEDS = 4;

/** The turns the shortest road to the Rock takes. */
const ROAD = 7;
/** The shortest road from Cyprus to a place, the places on it in order; `n` chooses between roads of a length. (To Toulon, by the Rock.) */
function roadTo(place, n) {
  if (place === LAST) return [...roadTo(ROCK, n), STRAIT, LAST];
  if (place === START) return [START];
  const from = WAYS.map((w) => beyond(w, place)).filter((k) => k && turnsTo(START, k) === turnsTo(START, place) - 1);
  return [...roadTo(from[n % from.length], n), place];
}
/** Where a battle is, by its name here: `sea` is the Armament, met off Malta. */
const whereIs = (key) => (key === 'sea' ? 'malta' : key);

/** The campaign numbered `seed` as it stands on the eve of the battle at `key`, by the shortest road there, every ship repaired (`early`: before the Rock's been held). */
function eveOf(key, seed, early = false) {
  const place = whereIs(key), c = new Campaign({ seed, won: place === START ? [] : [START] });
  for (const k of roadTo(place, seed).slice(1, -1)) {
    if (early && k === ROCK) break;
    if (k === ROCK && place === LAST) c.met = c.turn = COMES - 1; // (and clear of the Armament, if it's by the same road)
    const { ships: { player, enemy, neutral }, men, play } = battleAt(k, c), sailed = [...men, ...player.filter((s) => s.gift).map((s) => Array(s.crew).fill({}))].flat();
    if (!enemy.length && !play) { c.arrive(k); continue; }
    c.settle(k, { outcome: 'won', lost: [], men: Array.from({ length: Math.ceil((sailed.length + neutral.reduce((n, s) => n + s.crew, 0)) * 0.75) }, (_, i) => ({ captain: !i, admiral: !i, ...(i ? {} : { key: YOU, skills: { wind: 1, guns: 1 } }) })),
      reward: play?.reward, taken: [...player.filter((s) => s.gift), ...neutral, ...enemy.map((s) => ({ ...s, french: true }))].filter((s) => s.hull !== 'rowboat' && !HULLS[s.hull].fort) }); // (a battery taken stays where it is)
  }
  if (place === ROCK) c.met = c.turn = COMES - 1;
  if (key === 'sea') c.turn = 7; // (it's off Malta a turn later)
  return c;
}

/** A battle as the game lays it: its ships in their zones, and the land. */
function lay(place, seed) {
  const eve = eveOf(place, seed), most = mostAt(whereIs(place), eve);
  eve.muster(most, [], whereIs(place));
  const { ships, terrain: map, maps, holds, hands, comes, berths, traders, sally, play, errand, asleep, goal, weather, chart: { code } } = battleAt(whereIs(place), eve);
  const chart = { map, make: maps[map], seed: code, holds, hands, comes, berths, traders, sally };
  let berth = 0;
  const sides = Object.fromEntries(['player', 'enemy', 'neutral'].map((team) => [team, ships[team].map((d, k) => new Ship({
    name: `${team} ${k}`, team, x: 0, y: 0, heading: 0, idBase: 200 * berth++, ...shipOptions(d),
  }))]));
  const { placing, zones } = layField(sides, chart), awaited = (play?.cues ?? []).flatMap((c) => c.come ?? []).map((d) => new Ship({ name: d.name, team: 'enemy', x: 0, y: 0, heading: 0, idBase: 200 * berth++, ...shipOptions(d) }));
  const all = [...sides.player, ...sides.enemy, ...sides.neutral], land = layLand(writeChart(chart), map, watersOf(zones), placing, all);
  if (play?.at) layAt(sides.player.filter((s) => !s.fort), play.at, land);
  for (const s of awaited) s.await();
  for (const s of all) {
    const design = ships[s.team][sides[s.team].indexOf(s)];
    if (design?.hurt || design?.bare) s.comeHurt(design.hurt ?? { guns: [], masts: [] }, design.bare);
    s.moored = !!design?.moored;
    s.ally = !!design?.ally;
    s.packed = design?.packed ?? 1;
    if (s.team === 'player') s.riding = false; // (he doesn't wait for them to come to him)
    s.name = design?.name ?? s.name;
  }
  // (Placed as the game places them, if they're about business of their own.)
  const french = sides.enemy.filter((s) => !s.fort), watch = errand && french.length ? sendOut(french, errand, zones.enemy, sides.neutral, land, weather === 'night') : asleep ? lullAll(sides.enemy, asleep) : null;
  return { chart, all, zones, land, watch, errand, goal, staged: new Staged(play?.cues ?? [], [...all, ...awaited], land), awaited };
}

/** The battle at `place` fought by the computer on both sides: who won, and in how many turns. */
function fight(place, seed) {
  const { all, land, staged, awaited, watch, goal } = lay(place, seed), ships = [...all, ...awaited].filter((s) => !s.neutral); // (the computer's captains leave neutrals alone)
  const combat = new Combat();
  combat.land = land;
  combat.boarding.watch = watch;
  const fighting = (s) => s.alive && !s.sinking && !s.escaped && s.side === s.team;
  const left = (team) => (team === 'enemy' && staged.awaited) || ships.some((s) => s.team === team && !s.ally && fighting(s));
  for (const s of ships) {
    if (!s.errand) s.speed = s.moored ? 0 : s.stats.maxSpeed * DEPLOY.way[0];
    s.foe = ships.find((o) => o.team !== s.team);
  }
  let turn = 0;
  const met = () => !!goal && goalState(goal, ships) === 'done' && !goal.through; // (getting away afterwards is more than the computer knows of)
  for (; turn < TURNS && !met() && left('player') && left('enemy'); turn++) {
    staged.next(turn + 1);
    const planned = { player: new Set(), enemy: new Set() };
    for (const s of ships.filter(fighting)) {
      s.command = planEnemyMove(s, null, { ships, planned: planned[s.team], boats: combat.boarding.boats, island: land }) ?? s.command;
      planned[s.team].add(s);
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
  return { turn, won: met() ? 'player' : left('player') === left('enemy') ? null : left('player') ? 'player' : 'enemy', convoy: ships.filter((s) => s.ally && !s.fort).every((s) => s.escaped || s.side === 'player') };
}

/** The sides of the map that are land at a place, by its battle. */
const landCoast = (k) => battleAt(k, Object.assign(new Campaign({ seed: 1, beaten: true, won: [START] }), { log: [beyond(WAYS.find((w) => beyond(w, k)), k)] }), false).maps.islands?.coast ?? 0;

/** A squadron in a few words: "2 brig, sloop". */
const count = (list) => Object.entries(Object.groupBy(list, (d) => d.hull)).map(([hull, all]) => (all.length > 1 ? `${all.length} ${hull}` : hull)).join(', ');

const flag = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
/** The French at `place` left to their errand with nobody to see, for 30 turns: whether they were found water for it at all, how near they began to him, and what became of them. */
function errands(place, seed) {
  const { all, land, watch, errand } = lay(place, seed);
  if (!errand) return null;
  if (!watch) return { lost: true };
  const french = all.filter((s) => s.team === 'enemy'), his = all.filter((s) => s.team === 'player'), combat = new Combat(), charge = french.find((s) => s.name === errand.passage);
  if (errand.stations) for (const s of french) if (errand.stations[s.name] && Math.hypot(errand.stations[s.name].at[0] - s.x, errand.stations[s.name].at[1] - s.y) > 40) return { astray: s.name };
  const near = Math.min(...french.flatMap((s) => his.map((o) => Math.hypot(o.x - s.x, o.y - s.y)))) - watch.sees, dry = french.filter((s) => !afloat(s, land)).length;
  let aground = 0, apart = 0, turn = 0, out = null;
  combat.land = land;
  for (; turn < 45 && out === null; turn++) {
    const planned = new Set();
    for (const s of french) if (s.alive) { s.command = planEnemyMove(s, null, { ships: french, planned, island: land }); planned.add(s); }
    for (const s of french) s.beginTurn();
    for (let t = 0; t < Math.round(TURN_TIME / SIM_STEP); t++) { for (const s of french) s.step(SIM_STEP); combat.update(SIM_STEP, french); combat.takeEvents(); }
    aground += french.filter((s) => s.ground).length;
    apart = Math.max(apart, ...french.filter((s) => s.alive).map((s) => Math.hypot(s.x - french[0].x, s.y - french[0].y)));
    if (charge?.escaped) out = turn + 1;
  }
  return { near: Math.round(near), dry, aground, apart: Math.round(apart), out, gone: french.filter((s) => s.escaped && s !== charge).length };
}

if (flag('errand')) {
  const place = flag('errand');
  for (let seed = 1; seed <= 6; seed++) console.log(place, seed, JSON.stringify(errands(place, seed)));
} else if (flag('only')) {
  const [place, seed] = flag('only').split(':');
  console.log(JSON.stringify(fight(place, +seed)));
} else if (flag('lay')) {
  const place = flag('lay'), aground = [], came = new Set();
  let row;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const { chart, all, land } = lay(place, seed);
    came.add(chart.comes ?? 'harbour');
    row ??= { ...chart.make, land: !!land, code: spell(writeChart(chart)) };
    aground.push(all.filter((s) => !afloat(s, land)).length);
  }
  console.log(JSON.stringify({ ...row, aground, came: [...came] }));
} else {
  const amiss = [];
  TILES.forEach((row, y) => { if (row.length !== ACROSS) amiss.push(`row ${y} of the chart is ${row.length} tiles, not ${ACROSS}`); });
  for (const [k, p] of Object.entries(PLACES)) if (isLand(...p.at)) amiss.push(`${p.name} lies ashore (${k})`);
  for (const w of WAYS) {
    const dry = curveOf(w, 40).filter(([x, y]) => isLand(Math.floor(x), Math.floor(y)));
    if (dry.length) amiss.push(`${w.from} to ${w.to} runs ashore at ${[...new Set(dry.map((p) => p.map(Math.floor).join(',')))].join(' and ')}`);
  }
  const places = Object.keys(PLACES), called = places.filter((k) => k !== START), comers = ({ play }) => (play?.cues ?? []).flatMap((c) => c.come ?? []);
  if (turnsTo(START, ROCK) !== ROAD) amiss.push(`the Rock is ${turnsTo(START, ROCK)} turns off, not ${ROAD}`);
  if (Number.isFinite(turnsTo(START, ROCK, (w) => w.from !== 'malta' && w.to !== 'malta'))) amiss.push('there is a road to the Rock that misses Malta');
  // The Armament's roads: always as long, always by Malta, and never the same few.
  const roads = new Map();
  for (let seed = 1; seed <= 2000; seed++) {
    const { places: road, ways } = roadOf(seed), said = road.slice(1, -1).join(' ');
    roads.set(said, (roads.get(said) ?? 0) + 1);
    if (road.length !== ROAD + 1 || road[4] !== 'malta' || ways.some((w) => !w)) amiss.push(`the Armament goes astray in campaign ${seed}: ${said}`);
  }
  if (roads.size < 6) amiss.push(`the Armament has only ${roads.size} roads`);
  const longer = (k) => turnsTo(START, k) + turnsTo(k, ROCK) - ROAD;
  for (const k of called) if (longer(k) > COMES - ROAD) amiss.push(`${k} can't be called at in time`);
  console.log(`${ACROSS} by ${DOWN} tiles, ${places.length} places. The Rock is ${ROAD} turns off, and the Armament there in ${COMES}. Off the road, with the turns each adds: ${
    called.filter(longer).map((k) => `${PLACES[k].name} ${longer(k)}`).join(', ')}`);
  console.log(`The Armament's roads, in how many campaigns of 2000: ${[...roads].map(([r, n]) => `${r} ${n}`).join('; ')}\n`);

  // Toulon tried before its time: lost, it costs him what any battle does, then or later; won, it's his till the Armament's beaten, and then it must be taken again, less the ships he had there.
  {
    const c = [1, 2, 3, 4, 5, 6].map((seed) => eveOf(LAST, seed, true)).find((e) => e.at === STRAIT), men = Array.from({ length: 60 }, (_, i) => ({ captain: !i, admiral: !i, ...(i ? {} : { key: YOU, skills: { wind: 1, guns: 1 } }) })), turn = c.turn, from = c.at;
    const say = (ok, what) => { if (!ok) amiss.push(`Toulon before its time: ${what}`); };
    say(c.next.includes(LAST) && !c.beaten, 'the way is shut');
    c.breakOff(LAST);
    say(c.turn === turn + 1 && c.at === from, 'broken off, it cost him no turn');
    const taken = battleAt(LAST, c).ships.enemy.filter((s) => !HULLS[s.hull].fort).map((s) => ({ ...s, french: true }));
    c.settle(LAST, { outcome: 'won', lost: [], men, taken });
    say(c.at === LAST && !c.over && c.next.length === 2, 'taken, it ended the campaign, or left him no way on');
    c.arrive(STRAIT);
    const { ships: back, holds } = battleAt(LAST, c);
    say(holds === 'player' && back.player.some((s) => HULLS[s.hull].fort) && back.enemy.length && !back.enemy.some((s) => HULLS[s.hull].fort || taken.some((t) => t.name === s.name)), 'gone back to, it isn\'t his, with only a patrol come against it');
    c.arrive(STRAIT);
    c.met = c.turn = COMES - 1; // (and clear of the Armament)
    const sent = () => RELIEF.filter((r) => c.fleet.some((s) => s.name === r.name)).length;
    say(!sent(), 'ships from England before the battle at the Rock');
    c.settle(ROCK, { outcome: 'won', lost: [], men, taken: [] });
    say(c.beaten && sent() === RELIEF.length && c.men.filter((m) => !m.key).length >= c.fleet.reduce((n, s) => n + fullHands(s), 0), 'the Rock won, and no ships from England, or not a full crew for every ship');
    c.arrive(STRAIT);
    const again = battleAt(LAST, c).ships.enemy;
    say(c.beaten && again.length && again.some((s) => HULLS[s.hull].fort) && !again.some((s) => taken.some((t) => t.name === s.name)), 'it needn\'t be taken again, or with his own ships against him');
    c.muster(1);
    const fleet = c.fleet.length;
    c.settle(LAST, { outcome: 'lost', lost: c.sailing.map((s) => s.name), men: [], taken: [] });
    say(!c.over && !c.lost && c.at === STRAIT && c.fleet.length === fleet - 1, 'lost with Nelson there, it didn\'t cost him the ship he sailed in, and that alone');
    c.settle(LAST, { outcome: 'won', lost: [], men, taken: [] });
    say(c.over, 'taken again, it didn\'t end the campaign');
  }

  // Every place but the first and the Rock has French there, a ship of them or a neutral to be had, and hands besides; and what's wrong with a ship is a thing she has.
  for (const k of called) {
    const { neutral = [], held = 0 } = PLACES[k], enemy = [...PLACES[k].enemy ?? [], ...comers(PLACES[k])], prizes = [...enemy, ...neutral].filter((s) => s.hull !== 'rowboat');
    if (k !== ROCK && (!enemy.length || !prizes.length)) amiss.push(`nothing to be won at ${k}`);
    if (k !== ROCK && !neutral.length && !held && !enemy.some((s) => s.held !== 0)) amiss.push(`no hands to be had at ${k}`);
    for (const s of enemy) {
      const { board, plan } = new Ship({ name: s.name, team: 'enemy', x: 0, y: 0, heading: 0, ...shipOptions(s) });
      if (s.hurt && (s.hurt.guns.some((g) => !board.guns.some((o) => o.id === g)) || s.hurt.masts.some((m) => !plan.masts[m]))) amiss.push(`${s.name} is hurt in what she hasn't got`);
    }
  }
  // Whoever's to be fetched stands on dry land, in the harbour (the owner's), with water enough for any ship of his to come and get him.
  for (const k of called) {
    const { fetch } = PLACES[k].play ?? {};
    if (!fetch) continue;
    const land = portLand(PLACES[k].map, 1, asMade(PLACES[k].map)), [x, y] = placed(PORTS[PLACES[k].map], ...fetch.on), at = (r, a) => [x + r * Math.cos(a), y + r * Math.sin(a)], round = Array.from({ length: 48 }, (_, n) => (n * Math.PI) / 24);
    if (![[0, 0], ...round.filter((_, n) => n % 6 === 0).map((a) => [2, a])].every(([r, a]) => land.height(...at(r, a)) > 0)) amiss.push(`whoever's to be fetched at ${k} isn't on dry land`);
    if (!round.some((a) => land.depth(...at(fetch.within, a)) > DRAUGHT.deep)) amiss.push(`nobody could get near enough to fetch anyone at ${k}`);
  }
  // A party ashore is on the beach, with sand under every one of them.
  for (const k of called) for (const { from, hands, at } of PLACES[k].ashore ?? []) {
    const { all, land } = lay(k, 1), combat = new Combat();
    combat.boarding.land = combat.land = land;
    const boat = combat.boarding.putAshore(all.find((s) => s.name === from), hands, at);
    const c = boat && Math.cos(boat.heading), s = boat && Math.sin(boat.heading), men = boat ? all.flatMap((o) => o.board.crew).filter((m) => m.raft === boat) : [];
    if (men.length !== hands || !men.every((m) => land.height(boat.x + m.x * c - m.y * s, boat.y + m.x * s + m.y * c) > 0)) amiss.push(`the party ashore at ${k} has wet feet`);
  }
  // The story: something to tell at every place, in letters there are, and none of it too long to be said in one go.
  for (const k of called.filter((p) => p !== ROCK)) {
    const c = Object.assign(new Campaign({ seed: 1, beaten: true, won: [START] }), { log: [beyond(WAYS.find((w) => beyond(w, k)), k)] });
    if (!briefing(c, k, battleAt(k, c, false))) amiss.push(`nothing's told of ${k}`);
  }
  for (const [key, lines] of Object.entries(ALL_TOLD)) for (const { says } of addressed(lines, 'Ashby')) if (!printable(says) || says.length > 135) amiss.push(`it can't be said (${key}, ${says.length}): ${says}`);
  // Everybody calls the player by his name, and Softy has it in whatever he's telling (the owner's).
  for (const [key, lines] of Object.entries(ALL_TOLD)) for (const who of new Set(lines.map((l) => l.who))) if (!lines.some((l) => l.who === who && l.says.includes('{you}'))) amiss.push(`${who} never says his name (${key})`);
  // Softy calls the player by his name, whatever he's telling, and has a hint to give of everywhere.
  for (const [key, lines] of Object.entries(ALL_TOLD)) if (lines.some((l) => l.who === 'softy') && !lines.some((l) => l.who === 'softy' && l.says.includes('{you}'))) amiss.push(`Softy never says his name (${key})`);
  for (const [key, says] of Object.entries(ALL_HINTS)) {
    const [said] = addressed([{ who: 'softy', says }], 'W'.repeat(LONGEST));
    if (!says?.includes('{you}') || said.says.length > HINT_MOST) amiss.push(`no hint, or too long a one, or one without his name (${key}, ${said.says.length})`);
  }
  for (const key of Object.keys(PLACES)) { const c = Object.assign(new Campaign({ seed: 5, won: key === START ? [] : [START] }), key === START ? {} : { log: [beyond(WAYS.find((w) => beyond(w, key)), key)] }); if (!hintOf(c, key, battleAt(key, c, false), false)) amiss.push(`Softy has no hint of ${key}`); }
  // And which ships he'd take there, and why; and a few words for what each skill does, for under a captain's card.
  for (const key of Object.keys(PLACES)) if (![ROCK, STRAIT].includes(key) && !ADVISED.includes(key)) amiss.push(`Softy doesn't know what to take to ${key}`);
  for (const k of Object.keys(SKILLS)) for (let n = 1; n <= LEVEL_MOST; n++) { const says = skillBrief(k, n); if (!says || says.length > 24 || /#|undefined/.test(says)) amiss.push(`nothing short to say of ${k}: ${says}`); }
  // Every battle there is can be fought by itself, as the campaign has it.
  for (const key of [...Object.keys(PLACES), AT_SEA, LATE]) if (CHALLENGES.filter((c) => c.key === key).length !== 1) amiss.push(`${key} isn't among the challenges`);
  const theirs = new Set([...ARMAMENT, ...Object.values(PLACES).flatMap(({ enemy = [], neutral = [], play }) => [...enemy, ...neutral, ...(play?.gift ?? []), ...(play?.escort ?? []), ...(play?.reward ?? []), ...(play?.cues ?? []).flatMap((c) => c.come ?? [])])].map((s) => s.name));
  for (const [hull, name] of Object.entries(TRIAL_SHIPS)) if (theirs.has(name)) amiss.push(`two ships are called ${name} (${hull})`);
  for (const hull of Object.keys(HULLS)) if (!HULLS[hull].fort && !TRIAL_SHIPS[hull]) amiss.push(`there's no ${hull} for a challenge`);
  for (const challenge of CHALLENGES) for (const seed of [3, 88, 5021]) {
    const c = trialOf(challenge, { name: 'Ashby', skills: ['ram', 'guns'] }, seed), t = battleAt(challenge.place, c), met = [AT_SEA, ROCK, 'nile'].includes(challenge.key), own = PLACES[challenge.place];
    if (!!t.lair !== (challenge.key === 'nile')) amiss.push('the Armament isn’t at the Nile for its challenge, or won’t leave');
    if (t.patrol || t.met !== met || c.lost || (!met && (!isDeepStrictEqual(t.goal, own.goal ?? null) || !isDeepStrictEqual(t.play, own.play ?? null) || t.ships.enemy.filter((s) => !HULLS[s.hull].fort).length !== own.enemy?.length && !own.ally))) amiss.push(`the challenge isn't the campaign's own battle: ${challengeName(challenge)}`);
    const ill = illAdvised(c, challenge.place);
    if (ill) amiss.push(`bad advice for ${challengeName(challenge)}, ${ill}`);
    if (c.sailing.length !== mostAt(challenge.place, c) || c.sailing.some((s) => !c.captainOf(s) || s.hands !== s.crew)) amiss.push(`the hand laid for a challenge won't do: ${challengeName(challenge)}`);
  }
  // Whatever's to happen in a battle has words to go with it, and is of a ship that's there.
  for (const { enemy = [], play } of Object.values(PLACES)) for (const { key, of, rise = of } of play?.cues ?? []) {
    if (!cueTold(key)) amiss.push(`nothing's said of the ${key}`);
    if (rise && !enemy.some((s) => s.name === rise)) amiss.push(`the ${key} is of a ship that isn't there`);
  }
  // What wins a battle is of ships that are there; so is where they lie; and so are the captains to be had there, each from one place only.
  for (const [k, { enemy = [], goal, errand, joins, play, seed, comes, map }] of Object.entries(PLACES)) {
    const there = [...enemy, ...play?.gift ?? [], ...play?.escort ?? []].map((s) => s.name), all = (g = []) => [g].flat();
    for (const n of [...all(goal?.beat), ...all(goal?.take), ...all(goal?.away), ...all(goal?.safe), ...all(joins?.from), ...Object.keys(errand?.stations ?? {})]) if (!there.includes(n)) amiss.push(`${n} isn't at ${k}`);
    if (errand?.stations && !(seed && comes) && !map) amiss.push(`the stations at ${k} want a map that's always the same`);
    if (PLACES[k].out && [PLACES[k].out].flat().some(({ to }) => to && !WAYS.some((w) => beyond(w, k) === to))) amiss.push(`a way out of ${k} leads nowhere`);
    if (PLACES[k].out && !map && ![PLACES[k].out].flat().every(({ side }) => !(landCoast(k) & SIDES_OF_MAP[side]))) amiss.push(`the way out of ${k} is over land`);
    if (joins && (!CAPTAINS[joins.who] || Object.values(PLACES).filter((p) => p.joins?.who === joins.who).length > 1)) amiss.push(`no such captain to be had at ${k}, or at two places`);
  }
  // The patrols: always there, always with something to be had, never too much for the few he has.
  const gangs = new Map();
  for (let seed = 1; seed <= 200; seed++) for (const [men, tiers] of [[2, 'first'], [40, 'middling'], [300, 'last']]) for (const k of called.filter((p) => p !== ROCK)) {
    const c = new Campaign({ seed, won: [START], log: [START, ...called, beyond(WAYS.find((w) => beyond(w, k)), k)], turn: seed % 9, beaten: true, men: Array.from({ length: men }, (_, i) => ({ captain: !i, admiral: !i })) });
    if (k === LAST) continue;
    const { ships, patrol } = battleAt(k, c), fr = ships.enemy.filter((s) => !HULLS[s.hull].fort), all = [...ships.enemy, ...ships.neutral].map((s) => s.name);
    if (!patrol || !fr.length || !(ships.neutral.length || fr.some((s) => s.hull !== 'rowboat')) || new Set(all).size !== all.length) amiss.push(`an ill patrol at ${k} in campaign ${seed}`);
    const crew = fr.reduce((n, s) => n + s.crew, 0);
    gangs.set(tiers, Math.max(gangs.get(tiers) ?? 0, crew));
    if (men === 2 && crew > 3) amiss.push(`a patrol of ${crew} at ${k} for a man alone`);
  }
  console.log(`The largest patrols, by hands: ${[...gangs].map(([t, n]) => `${t} ${n}`).join(', ')}`);
  // Which way he comes from is which way he sailed: the same place, by each of its ways.
  const doors = [];
  for (const k of called.filter((p) => !PLACES[p].map)) for (const w of WAYS.filter((v) => beyond(v, k))) {
    const from = beyond(w, k), { comes, maps } = battleAt(k, Object.assign(new Campaign({ seed: 1, beaten: true, won: [START] }), { log: [from] }));
    if (maps.islands.coast & SIDES_OF_MAP[comes]) amiss.push(`he comes to ${k} overland, from ${from}`);
    doors.push(`${k} from ${from}: ${comes}`);
  }
  console.log(`He comes in by: ${doors.join('; ')}\n`);

  // Campaigns won, lost, fled, broken off and stopped for repairs at hazard, met by the Armament and not, kept and taken up again: his men and ships must always add up.
  const names = [...ARMAMENT, ...Object.values(PLACES).flatMap((p) => [...p.enemy ?? [], ...p.neutral ?? [], ...comers(p), ...p.play?.gift ?? [], ...p.play?.escort ?? [], ...p.play?.reward ?? []])].map((s) => s.name);
  if (new Set(names).size !== names.length) amiss.push('two ships have one name');
  const ends = { won: 0, late: 0, fallen: 0, beggared: 0, met: 0, rock: 0, sea: 0 }, cards = new Set();
  const voyages = +(process.argv.find((a) => a.startsWith('--voyages='))?.split('=')[1] ?? 400);
  for (let seed = 1; seed <= voyages; seed++) {
    let c = new Campaign({ seed, skills: ['guns', 'ram'] }); let relieved = false;
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    const hurt = (d) => ({ guns: Array.from({ length: d.guns ?? 0 }, (_, i) => i).filter(() => Math.random() < 0.2), masts: HULLS[d.hull].masts?.length && Math.random() < 0.3 ? [0] : [], boats: Math.random() < 0.2 ? Math.min(1, boatsFor(d)) : 0 });
    for (let n = 0; n < 4000 && !c.over && !c.lost; n++) {
      let did = 'waiting';
      // Those who've earned it are brought on, one thing each.
      for (const key of [...c.owed]) {
        const m = c.captains.find((o) => o.key === key), skill = m && pick(raisable(m)), was = m?.skills[skill];
        if (!skill || !c.raise(key, skill) || m.skills[skill] !== was + 1) amiss.push(`campaign ${seed}: ${key} can't be brought on`);
      }
      if (c.owed.length) amiss.push(`campaign ${seed}: still owed: ${c.owed}`);
      if (c.waiting && Math.random() < 0.8) c.wait();
      else if (c.mendable && Math.random() < 0.25) {
        did = 'repairs';
        c.repair();
        if (c.hurt.guns + c.hurt.masts + c.hurt.boats) amiss.push(`campaign ${seed}: a ship isn't repaired`);
      } else {
        const place = c.facing ? c.at : pick(c.next);
        did = place;
        if (!place) { amiss.push(`campaign ${seed}: nowhere to go from ${c.at}`); break; }
        if (!c.fleet.some((s) => floatsAt(s, place, c))) continue; // (nothing he has could get in)
        const most = mostAt(place, c);
        c.fitTo(most, place);
        for (const s of c.fleet) if (Math.random() < 0.3) c.turnOut(s, most); else c.crew(s, Math.round(Math.random() * 12 - 6));
        for (const m of c.captains) if (Math.random() < 0.2) c.lift(m); else if (Math.random() < 0.5) c.post(m, Math.floor(Math.random() * most));
        const ill = !c.sailing.length || place === START ? null : illAdvised(c, place);
        if (ill) amiss.push(`campaign ${seed}: bad advice at ${place}, ${ill}`);
        if (!c.sailing.length) c.muster(most, picksFor(c, place).map((p) => p.ship), place);
        if (c.sailing.length > most) amiss.push(`campaign ${seed}: ${c.sailing.length} ships at ${place}, with room for ${most}`);
        const { ships, men, play, captain } = battleAt(place, c), { player, neutral } = ships, enemy = [...ships.enemy, ...comers({ play })], outcome = pick(['won', 'won', 'won', 'away', 'lost']), turn = c.turn, met = c.meets(place), tells = place === c.at ? 'sure' : c.forecast(place), here = place === c.at, been = c.quiet(place), crew = c.men.length;
        ends.met += met;
        if (met ? !tells : tells === 'sure' && place !== c.at) amiss.push(`campaign ${seed}: told ${tells} of the Armament at ${place}, and it was ${met ? '' : 'not '}there`);
        if (ships.player.some((d, k) => men[k] && (men[k].length !== d.crew || men[k].some((m) => !m)))) amiss.push(`campaign ${seed}: a ship's company at ${place} isn't her crew`);
        if (place === LAST && (c.beaten || !been) && !enemy.some((d) => HULLS[d.hull].fort)) amiss.push(`campaign ${seed}: nobody holds Toulon`);
        if (enemy.some((d) => c.fleet.some((s) => s.name === d.name))) amiss.push(`campaign ${seed}: a ship at ${place} on both sides`);
        if (!enemy.length) {
          if (place !== ROCK) amiss.push(`campaign ${seed}: nobody to fight at ${place}`);
          c.arrive(place);
          if (c.men.length !== crew) amiss.push(`campaign ${seed}: hands come from nowhere at ${place}`);
        } else if (outcome === 'lost' && Math.random() < 0.3) c.breakOff(place);
        else {
          const fled = outcome === 'away' || Math.random() < 0.5;
          c.settle(place, { outcome, fled, to: place === 'porte' && Math.random() < 0.3 ? 'sevastopol' : null, men: outcome === 'lost' ? [] : [...men.flat(), ...(captain ? [captain] : [])].filter(() => Math.random() < 0.7),
            lost: outcome === 'lost' ? c.sailing.map((s) => s.name) : c.sailing.filter(() => Math.random() < 0.25).map((s) => s.name),
            hurts: Object.fromEntries(c.sailing.map((s) => [s.name, hurt(s)])), beat: enemy.filter(() => outcome === 'won' || Math.random() < 0.2).map((s) => s.name),
            reward: outcome === 'won' ? play?.reward : undefined, taken: outcome === 'won' ? [...player.filter((d) => d.gift), ...neutral, ...enemy.filter((d) => !HULLS[d.hull].fort).map((s) => ({ ...s, french: true }))].filter(() => Math.random() < 0.6).map((s) => ({ ...s, hurt: hurt(s) })) : [] });
        }
        if (met && ['away', 'off'].includes(c.news.outcome) && (c.at !== place || c.facing || !(c.next.length || c.lost))) amiss.push(`campaign ${seed}: clear of the Armament at ${place}, but lying at ${c.at}, and not free to sail`);
        if (!['again', 'fallen'].includes(c.news.outcome) && c.turn !== turn + (here ? 0 : 1)) amiss.push(`campaign ${seed}: ${c.turn - turn} turns gone at ${place}`);
      }
      // Every way he's come by can be gone back by.
      if (c.log.length > 1 && !c.lost && !c.bound && c.ways.length && !c.next.includes(c.log.at(-2))) amiss.push(`campaign ${seed}: no way back from ${c.at} to ${c.log.at(-2)}`);
      if (new Set(c.captains.map((m) => m.key)).size !== c.captains.length || c.captains.some((m) => Object.keys(m.skills).length !== SKILLS_EACH || Object.entries(m.skills).some(([k, n]) => !SKILLS[k] || !(n >= 1 && n <= LEVEL_MOST)))) amiss.push(`campaign ${seed}: the captains are amiss after ${did}`);
      for (const { key } of c.captains) cards.add(key);
      // No ship of the line but the Armament's own; and, once it's beaten and never before, those from England, with a full crew for every ship.
      const ofLine = [...ARMAMENT, ...RELIEF].map((s) => s.name);
      for (const s of c.fleet) if (s.hull === 'line' && !ofLine.includes(s.name) && !(c.beaten && c.log.includes(LAST))) amiss.push(`campaign ${seed}: the ${s.name}, a ship of the line, taken after ${did}`);
      if (!c.beaten && c.fleet.some((s) => RELIEF.some((r) => r.name === s.name))) amiss.push(`campaign ${seed}: ships from England before the Armament's beaten, after ${did}`);
      if (c.beaten && !relieved) {
        relieved = true;
        ends[c.at === ROCK ? 'rock' : 'sea']++;
        if (!RELIEF.every((r) => c.fleet.some((s) => s.name === r.name)) || c.men.filter((m) => !m.key).length < c.fleet.reduce((n, s) => n + fullHands(s), 0)) amiss.push(`campaign ${seed}: the Armament beaten at ${c.at}, and no ships from England, or not a full crew for every ship`);
      }
      if (c.men.filter((m) => m.admiral).length !== 1) amiss.push(`campaign ${seed}: ${c.men.filter((m) => m.admiral).length} admirals after ${did}`);
      if (c.fallen && (c.at !== ROCK && c.news.place !== ROCK || !c.lost)) amiss.push(`campaign ${seed}: the Rock has fallen at ${c.at}`);
      if (c.fleet.length && !c.sailing.length || !c.fleet.length && !c.lost || c.ashore < 0 || c.sailing.some((s) => s.hands < leastHands(s) || s.hands > mostHands(s))) amiss.push(`campaign ${seed}: hands don't add up after ${did}: ${c.men.length} men, ${c.fleet.map((s) => `${s.hull} ${s.hands}`).join(', ')}`);
      const again = Campaign.from(JSON.parse(JSON.stringify(c)));
      if (!isDeepStrictEqual(JSON.parse(JSON.stringify(again)), JSON.parse(JSON.stringify(c)))) amiss.push(`campaign ${seed}: it isn't the same taken up again after ${did}`);
      c = again ?? c;
    }
    if (c.over) ends.won++; else if (c.lost) ends[c.fallen ? 'fallen' : c.fleet.length ? 'late' : 'beggared']++; else amiss.push(`campaign ${seed} never ends`);
    if (c.over && !c.beaten) amiss.push(`campaign ${seed}: at Toulon with the Armament still at sea`);
  }

  for (const { joins } of Object.values(PLACES)) if (joins && !cards.has(joins.who)) amiss.push(`${joins.who} never joins him`);
  for (const k of Object.keys(CAPTAINS)) if (Object.keys(joining(k).skills).length !== SKILLS_EACH) amiss.push(`${k} hasn't his ${SKILLS_EACH} skills`);
  console.log(`Captains no place has a story for yet: ${Object.keys(CAPTAINS).filter((k) => !Object.values(PLACES).some((p) => p.joins?.who === k)).join(', ') || 'none'}`);
  console.log(`${voyages} campaigns at hazard: ${ends.won} won, ${ends.late} lost with the Armament first at the Rock, ${ends.fallen} beaten there, ${ends.beggared} with no ship left; it was met ${ends.met} times, and beaten ${ends.rock} at the Rock and ${ends.sea} before it got there\n`);

  const fights = Math.round(+(flag('fights') ?? 0)), lots = [], came = {};
  const chosen = flag('at')?.split(',');
  const battles = [START, ...called, 'sea'];
  for (const k of battles) for (let n = 1; n <= fights && (chosen?.includes(k) ?? true); n++) lots.push([k, n]);
  /** Another of this script on each of a `list` of errands, as many at once as the machine has hands for: what each says. */
  const farmOut = async (list, errand) => {
    const said = [], left = [...list.entries()];
    await Promise.all(Array.from({ length: availableParallelism() }, async () => {
      for (let next = left.shift(); next; next = left.shift()) {
        said[next[0]] = await new Promise((done) => {
          execFile(process.execPath, [fileURLToPath(import.meta.url), errand(next[1])], (err, out, bad) => (err ? (amiss.push(`${errand(next[1])}: ${(bad || err.message).match(/^\w*Error.*/m)?.[0]}`), done(null)) : done(JSON.parse(out))));
        });
      }
    }));
    return said;
  };
  const laid = await farmOut(battles, (k) => `--lay=${k}`);
  for (const [n, said] of (await farmOut(lots, ([k, seed]) => `--only=${k}:${seed}`)).entries()) if (said) (came[lots[n][0]] ??= []).push(said);
  const edges = Object.entries({ ...SIDES_OF_MAP, ...CORNERS_OF_MAP });
  for (const [n, k] of battles.entries()) {
    const p = k === 'sea' ? { name: 'Armament off Malta' } : PLACES[k];
    const { coast, isles, clime, land, code, aground, came: sides } = laid[n];
    if (!land) amiss.push(`${p.name} has no land`);
    aground.forEach((many, i) => { if (many) amiss.push(`${p.name}: ${many} ships begin aground in campaign ${i + 1}`); });
    const got = came[k], mustered = eveOf(k, 1);
    mustered.muster(mostAt(whereIs(k), mustered), [], whereIs(k));
    console.log([p.name.padEnd(19), CLIMES[clime].word.padEnd(10), (edges.filter(([, bit]) => coast & bit).map(([s]) => s).join(' ') || 'open sea').padEnd(22), `isles ${isles}`, `from ${sides.join('/')}`,
      Object.values(battleAt(whereIs(k), mustered).ships).map(count).filter(Boolean).join(' against '), code,
      ...(got ? [`won ${got.filter((g) => g.won === 'player').length}, lost ${got.filter((g) => g.won === 'enemy').length} of ${got.length},${PLACES[k]?.play?.escort ? ` the convoy whole in ${got.filter((g) => g.convoy).length},` : ''} ${Math.round(got.reduce((s, g) => s + g.turn, 0) / got.length)} turns`] : [])].join('  '));
  }
  console.log(amiss.length ? `\nAmiss:\n  ${amiss.join('\n  ')}` : '\nNothing amiss.');
  process.exitCode = amiss.length ? 1 : 0;
}
