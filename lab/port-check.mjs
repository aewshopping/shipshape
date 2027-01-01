// The engineer's proof of a port's defences: whether a ship can come in from sea without passing under its guns, headless, in a few seconds
// (GUIDES/port-types.md). Every way in must lie under them, and either lie under them for about `LEAST` turns or end under the guns of `ROAD` batteries, so that she's never out of their fire, until one is silenced. And whether each battery is well
// placed: none with its back to the open sea, whoever's guns are there to help it (`ASTERN`), nor much of the water to either side of its back under no guns (`BACK`), and each with another to help it if it's attacked (`HELP`).
//
//   node lab/port-check.mjs                          every port, with the batteries its place in the campaign has (or, with none, a battery at each post)
//   node lab/port-check.mjs tripoli --map            one, with a plan of what's under fire and the way in she'd take
//   node lab/port-check.mjs tripoli --page           one, with a line of what the owner's page of the port draws: the water under fire, and the way in
//   node lab/port-check.mjs tripoli --reach=200      as if its guns reached further than the game's do
//   node lab/port-check.mjs tripoli --forts="bastion:322,407,-40 battery:800,554,-135"
//                                                    with these batteries in place of its own: each its hull, its place in the plate's pixels, and the way it faces, and how high a platform it's raised on, if any
//
// It goes by the game's own rules: the port's chart, the arcs and reach of the batteries as they're built, land that stands in the way of
// shot, and the draught of each class of ship. It says nothing of how hard the guns hit, nor of ships in the port, nor of how men landed from boats would fare: for those,
// fight it. Exits with 1 if anything's amiss.

import { MAPS, asMade } from '../js/atlas.js';
import { portLand } from '../js/chart.js';
import { carryOf, tooSteep } from '../js/bluffs.js';
import { Approach, walk } from '../js/afoot.js';
import { Combat } from '../js/combat.js';
import { commandFromUV } from '../js/movement.js';
import { DRAUGHT, GUNS, HULLS, MAP, RAISED, SIM_STEP, TURN_TIME, arcOf } from '../js/config.js';
import { layField } from '../js/fleet.js';
import { PORTS, garrisonOf, onPlate, placed } from '../js/ports.js';
import { Ship, inArc } from '../js/ship.js';
import { designOf, fit, shipOptions } from '../js/shipyard.js';

const LEAST = 3;       // turns under fire the cheapest way in should cost
const ROAD = 2;        // ...unless the anchorage itself lies under the guns of as many batteries as this
const PACE = 20;       // units a second she comes in at: a little under a frigate's best
const ASTERN = 45 * (Math.PI / 180); // how far either side of straight behind a battery there may be no water at all within gunshot that a ship can lie in and fire on it from, but what's inside the port
const BACK = 0.1;      // the most of the water behind a battery, from which it could be fired on, that may lie under no guns
const HELP = 0.5;      // the least of the water close about it that another battery's guns should bear on...
const CLOSE = 80;      // ...as far as this from it, units: where a ship lies to batter it, or to land her men
const CELL = 10;       // units a square of the plan
const BEAM = 8;        // units of water she wants either side of her
const FREE = 0.001;    // what a unit out of their reach costs against one under fire, so that of two ways alike she takes the shorter
const SHELLS = 16;     // shells thrown dead at the steps to each battery's magazine, one from each of as many bearings
const N = Math.round((2 * MAP.half) / CELL), mid = (i) => (i + 0.5) * CELL - MAP.half;
const cellOf = (x, y) => Math.floor((y + MAP.half) / CELL) * N + Math.floor((x + MAP.half) / CELL);
const CLASSES = { shallow: 'a gunboat', middling: 'a brig', deep: 'a frigate' };

const args = process.argv.slice(2), flag = (name) => args.find((a) => a.startsWith(`--${name}`))?.split('=').slice(1).join('=');
const reach = +(flag('reach') ?? GUNS.range), names = args.filter((a) => !a.startsWith('--'));
const ports = names.length ? names : Object.keys(PORTS);
for (const name of ports) if (!PORTS[name]) { console.error(`No port called ${name}: there's ${Object.keys(PORTS).join(', ')}.`); process.exit(2); }
if (!(reach > 0)) { console.error('--reach wants a number of units.'); process.exit(2); }

const built = (hull, changes) => fit(designOf(hull, changes));
/** A battery told on the command line, "hull:x,y,degrees". */
const told = (text) => {
  const [hull, at = ''] = text.split(':'), post = at.split(',').map(Number);
  if (!HULLS[hull]?.fort || post.length < 3 || post.length > 4 || !post.every(Number.isFinite)) { console.error(`"${text}" isn't a battery: say, "bastion:322,407,-40", or "bastion:322,407,-40,9" for one on a platform 9 units high.`); process.exit(2); }
  // (Its guns as many as the campaign gives a port's batteries, and its fort of its own shape, or it wouldn't be what stands there in the game.)
  const { line, point } = RAISED.fort, guns = HULLS[hull].bastion ? point : line, design = fit(designOf(hull, { extra: HULLS[hull].bastion ? guns / 2 - 2 : guns - 4 }));
  return { design: { ...design, name: `${hull} at ${post[0]},${post[1]}` }, post: [...post.slice(0, 3), { high: post[3] ?? 0, shape: HULLS[hull].bastion ? 'point' : 'line', way: [] }] };
};

/** The batteries a port is proved with, each its design and its post. */
function fortsOf(name) {
  if (flag('forts')) return flag('forts').trim().split(/\s+/).map(told);
  const { posts } = PORTS[name], own = garrisonOf(Object.keys(MAPS).find((m) => MAPS[m].port === name));
  return own.length ? own.map((design, k) => ({ design, post: posts[k] })) : posts.map((post, k) => ({ design: { ...built('battery'), name: `battery ${k + 1}` }, post }));
}

/** The port's land, its batteries where the game lays them, and where the ships attacking it begin. */
function lay(name) {
  const map = Object.keys(MAPS).find((m) => MAPS[m].port === name), make = asMade(map), chart = { map, make, seed: 7 }, forts = fortsOf(name), port = PORTS[name];
  const ship = (team, design, k) => new Ship({ name: design.name ?? team, team, x: 0, y: 0, heading: 0, idBase: 200 * k, ...shipOptions(design) });
  const enemy = forts.map(({ design }, k) => ship('enemy', design, k + 1)), posts = port.posts;
  if (flag('forts')) port.posts = forts.map(({ post }) => post);
  const { zones } = layField({ player: [ship('player', built('frigate'), 0)], enemy, neutral: [] }, chart);
  port.posts = posts;
  const land = portLand(name, chart.seed, make);
  for (const f of enemy) f.grounds = land; // (so each stands as high as its ground, `RAISED`)
  return { land, forts: enemy, zone: zones.player.usual };
}

/**
 * Whether a battery would fire on a ship whose middle lies at a point: a gun of it bears on her there, from its own muzzle, and its captain can see so from the
 * middle of it, or he'd never give the order (`arcTarget`). With `land` null, whether it would if nothing stood in the way. (Set beside real battles, three turns
 * at each of 358 anchorages about five forts: it fired at every one this names, and at 5 more, where only her stem or stern came in reach.)
 */
function bears(fort, x, y, land) {
  const sides = fort.board.batteries.filter((side) => fort.board.guns.some((g) => g.side === side));
  if (!sides.some((side) => inArc(fort, side, x, y, reach * carryOf(fort.stand)) >= 0) || land?.screened(fort.x, fort.y, x, y, fort.stand)) return false;
  const c = Math.cos(fort.heading), s = Math.sin(fort.heading), far = reach * carryOf(fort.stand);
  return fort.board.guns.some((g) => {
    const ox = fort.x + g.x * c - g.y * s, oy = fort.y + g.x * s + g.y * c, n = fort.sideNormal(g.side), d = Math.hypot(x - ox, y - oy);
    return d <= far && !tooSteep(fort.stand, 0, d) && (x - ox) * n.x + (y - oy) * n.y >= d * Math.cos(arcOf(g.side, fort.plan)) && !land?.screened(ox, oy, x, y, fort.stand);
  });
}

/** The squares of the map one battery's guns bear on. */
function under(fort, land) {
  const hot = new Uint8Array(N * N), far = reach * carryOf(fort.stand), near = (v) => Math.max(0, Math.min(N - 1, Math.floor((v + MAP.half) / CELL)));
  for (let j = near(fort.y - far); j <= near(fort.y + far); j++) for (let i = near(fort.x - far); i <= near(fort.x + far); i++) {
    const x = mid(i), y = mid(j);
    if (bears(fort, x, y, land)) hot[j * N + i] = 1;
  }
  return hot;
}

/** Where a ship of this draught can sail. */
function afloat(land, draught) {
  const wet = new Uint8Array(N * N);
  for (let k = 0; k < N * N; k++) { const x = mid(k % N), y = mid(Math.floor(k / N)); wet[k] = land.clearance(x, y, draught) > BEAM && land.height(x, y) < -draught ? 1 : 0; }
  return wet;
}

const STEPS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
/** The way from one square to another with the least of it under fire: its squares, and the units of it that are. Null if there's none. */
function wayIn(wet, hot, from, to) {
  const cost = new Float64Array(N * N).fill(Infinity), back = new Int32Array(N * N).fill(-1), done = new Uint8Array(N * N), heap = [];
  const push = (c, k) => { let i = heap.push([c, k]) - 1; for (let p; i && heap[(p = (i - 1) >> 1)][0] > heap[i][0]; i = p) [heap[p], heap[i]] = [heap[i], heap[p]]; };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) { heap[0] = last; for (let i = 0, c; (c = 2 * i + 1) < heap.length; i = c) { if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[i][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; } }
    return top;
  };
  cost[from] = 0;
  push(0, from);
  while (heap.length) {
    const [c, k] = pop();
    if (done[k]) continue;
    done[k] = 1;
    if (k === to) break;
    for (const [dx, dy, l] of STEPS) {
      const i = (k % N) + dx, j = Math.floor(k / N) + dy, m = j * N + i;
      if (i < 0 || j < 0 || i >= N || j >= N || !wet[m]) continue;
      const n = c + l * CELL * ((hot[k] ? 0.5 : 0.5 * FREE) + (hot[m] ? 0.5 : 0.5 * FREE));
      if (n < cost[m]) { cost[m] = n; back[m] = k; push(n, m); }
    }
  }
  if (!done[to]) return null;
  const way = [to];
  while (way[0] !== from) way.unshift(back[way[0]]);
  let units = 0;
  for (let k = 1; k < way.length; k++) {
    const a = way[k - 1], b = way[k], l = a % N !== b % N && Math.floor(a / N) !== Math.floor(b / N) ? Math.SQRT2 : 1;
    units += (l * CELL * (hot[a] + hot[b])) / 2;
  }
  return { way, units, turns: units / PACE / TURN_TIME };
}

/** Whether a point lies in the water inside the port (`inner`). */
function inside(port, wx, wy) {
  const [x, y] = onPlate(port, wx, wy), { inner = [] } = port;
  return inner.reduce((yes, [ax, ay], k) => { const [bx, by] = inner.at(k - 1); return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !yes : yes; }, false);
}

/**
 * How well a battery is placed: of the water within gunshot behind it (more than a right angle off the way it faces) that a gunboat can lie in and fire on it from, how many squares there are, how much is straight behind it (`sea`) and how much lies under
 * no guns (`bare`), leaving out what's inside the port; and of all such water close about it, how much another battery's guns bear on (`helped`).
 */
function standing(port, k, forts, each, land, wet) {
  const f = forts[k], others = either(each.filter((_, i) => i !== k)), c = Math.cos(f.heading), s = Math.sin(f.heading), R = GUNS.range;
  let behind = 0, sea = 0, bare = 0, close = 0, helped = 0;
  for (let n = 0; n < N * N; n++) {
    const x = mid(n % N), y = mid(Math.floor(n / N)), dx = x - f.x, dy = y - f.y, d = Math.hypot(dx, dy);
    if (!wet[n] || d > R || land.screened(x, y, f.x, f.y, 0, f.stand)) continue;
    if (dx * c + dy * s < 0 && !inside(port, x, y)) { behind++; if (-(dx * c + dy * s) > d * Math.cos(ASTERN)) sea++; if (!each.some((hot) => hot[n])) bare++; }
    if (d <= CLOSE) { close++; helped += others[n]; }
  }
  return { behind, sea, bare, helped: close ? helped / close : 1 };
}

/**
 * How many of `SHELLS` shells laid dead on the steps to the magazine of a battery, from all round it, near and far and from either mortar, never go down them. All should: one that doesn't has burst in the air on something the land is reckoned to
 * have standing there (rocks or trees under the battery's own floor, or a house too near it), and no bomb ship could ever hurt the battery, with nothing on the screen to say why.
 */
function wasted(fort, design, land) {
  let lost = 0;
  for (let k = 0; k < SHELLS; k++) {
    const mark = new Ship({ name: fort.name, team: 'enemy', x: fort.x, y: fort.y, heading: fort.heading, idBase: 200, ...shipOptions(design) });
    const c = Math.cos(fort.heading), s = Math.sin(fort.heading), at = mark.plan.steps, a = (k / SHELLS) * 2 * Math.PI, d = k % 4 < 2 ? 90 : 200;
    const spot = { x: fort.x + at.x * c - at.y * s + Math.cos(a) * d, y: fort.y + at.x * s + at.y * c + Math.sin(a) * d };
    const bomb = new Ship({ name: 'bomb', team: 'player', ...spot, heading: a + Math.PI, ...shipOptions(built('bomb', { mortar: k % 2 ? 'heavyMortar' : 'mediumMortar' })) });
    const combat = new Combat();
    Object.assign(combat, { land, shellSpread: () => 0 });
    combat.standOn([bomb, mark]);
    Object.assign(bomb.orders, { port: true, starboard: true });
    Object.assign(mark.orders, { port: false, starboard: false });
    bomb.command = commandFromUV(0, 0, bomb);
    bomb.beginTurn();
    mark.beginTurn();
    let down = null;
    for (let t = 0; t < 2 * TURN_TIME && down === null; t += SIM_STEP) {
      bomb.step(SIM_STEP);
      Object.assign(bomb, spot); // (wherever that is: on dry land as likely as not, as only the shell's fall matters)
      combat.update(SIM_STEP, [bomb, mark]);
      for (const e of combat.takeEvents()) if (e.type === 'downSteps') down = true; else if (e.type === 'burst' || e.type === 'plume') down = false;
    }
    if (!down) lost++;
  }
  return lost;
}

const either = (all) => { const hot = new Uint8Array(N * N); for (const one of all) for (let k = 0; k < hot.length; k++) hot[k] |= one[k]; return hot; };
const turns = (t) => `${t.toFixed(1)} turns`;

/** A plan of it in letters, a letter to each 20 units across and 40 down. */
function plan(land, hot, way, forts, road) {
  const on = new Set(way ?? []), rows = [];
  for (let j = 0; j < N; j += 4) {
    let row = '';
    for (let i = 0; i < N; i += 2) {
      const cells = [];
      for (let b = 0; b < 4; b++) for (let a = 0; a < 2; a++) cells.push((j + b) * N + i + a);
      const f = forts.findIndex((s) => cells.includes(cellOf(s.x, s.y))), sea = cells.filter((k) => land.height(mid(k % N), mid(Math.floor(k / N))) < 0), fire = cells.some((k) => hot[k] && sea.includes(k));
      row += f >= 0 ? String(f + 1) : cells.includes(road) ? 'X' : cells.some((k) => on.has(k)) ? (cells.some((k) => on.has(k) && hot[k]) ? '!' : 'o') : sea.length < 4 ? '#' : fire ? '+' : sea.some((k) => land.height(mid(k % N), mid(Math.floor(k / N))) > -DRAUGHT.deep) ? ':' : ' ';
    }
    rows.push(`  ${row}`);
  }
  return `${rows.join('\n')}\n  # land   : too shoal for a frigate   + under fire   o her way in   ! her way in, under fire   X the road   1, 2... the batteries`;
}

let amiss = 0;
/** What the owner's page of the port draws of all this: the squares of sea under fire, a row at a time from one to another, and a frigate's way in, with whether each point of it's under fire. */
function forPage(land, hot, way) {
  const rows = [];
  for (let j = 0; j < N; j++) for (let i = 0, from = -1; i <= N; i++) {
    const on = i < N && hot[j * N + i] && land.height(mid(i), mid(j)) < 0;
    if (on && from < 0) from = i;
    if (!on && from >= 0) { rows.push([j, from, i]); from = -1; }
  }
  return { cell: CELL, rows, way: way.map((k) => [mid(k % N), mid(Math.floor(k / N)), hot[k]]) };
}

for (const name of ports) {
  const port = PORTS[name], { land, forts, zone } = lay(name), each = forts.map((f) => under(f, land)), hot = either(each), road = placed(port, ...port.road);
  const from = cellOf(zone.x, zone.y), to = cellOf(...road);
  console.log(`\n${port.name}: ${forts.length} batteries, their guns reaching ${reach} units${reach === GUNS.range ? '' : ` (the game's reach ${GUNS.range})`}`);
  forts.forEach((f, k) => console.log(`  ${k + 1}. ${f.name}, ${f.board.guns.length} guns and ${f.complement} hands`));
  const wrong = [], ways = {};
  // (A battery put down on a rock higher than its own guns, or behind one, looks well on the plan and never fires a shot.)
  forts.forEach((f, k) => {
    let could = 0, does = 0;
    for (let c = 0; c < hot.length; c++) if (land.height(mid(c % N), mid(Math.floor(c / N))) < 0 && bears(f, mid(c % N), mid(Math.floor(c / N)), null)) { could++; does += each[k][c]; }
    if (does < could / 2) wrong.push(`the land hides ${Math.round((100 * (could - does)) / could)}% of the water before ${f.name}'s guns from them`);
  });
  const over = each.filter((h) => h[to]).length;
  console.log(`  The road lies under the guns of ${over} of them`);
  const shoal = afloat(land, DRAUGHT.shallow);
  console.log('  How each stands:');
  forts.forEach((f, k) => {
    const { behind, sea, bare, helped } = standing(port, k, forts, each, land, shoal), open = behind ? bare / behind : 0;
    console.log(`    ${k + 1}. ${f.name}: ${sea ? 'the open sea straight behind it' : 'no sea straight behind it'}${behind ? `, ${Math.round(100 * open)}% of the water to either side of its back under no guns` : ''}; another battery bears on ${Math.round(100 * helped)}% of the water close about it`);
    if (sea) wrong.push(`${f.name} has its back to the open sea`);
    if (behind > 3 && open > BACK) if (port.bare?.includes(f.name)) console.log('       (left so on purpose)'); else wrong.push(`${f.name} has its flanks open to water under no guns`);
    if (helped < HELP && !port.bare?.includes(f.name)) wrong.push(`${f.name} would have little help if it were attacked`);
  });
  // And each can be blown up by a bomb ship, as every battery can.
  const designs = fortsOf(name).map(({ design }) => design), spoilt = forts.map((f, k) => wasted(f, designs[k], land));
  console.log(`  Shells laid dead on the steps to each one's magazine, of ${SHELLS}, that go down them: ${spoilt.map((n, k) => `${k + 1}: ${SHELLS - n}`).join(', ')}`);
  spoilt.forEach((n, k) => { if (n) wrong.push(`${n} of ${SHELLS} shells laid dead on the steps to ${forts[k].name}'s magazine never reach them: something on the land is in their way`); });
  // Each must have a way up to it on foot, from water a boat can come to: that's how it's stormed, and how its people get away.
  console.log('  The way up to each, for men landed from boats lying in the road:');
  forts.forEach((f, k) => {
    const way = new Approach(land, f).by({ x: road[0], y: road[1] }), on = (p) => onPlate(port, p.x, p.y).map(Math.round).join(',');
    if (!way) { wrong.push(`${f.name} has no way up to it for men landed from boats`); return; }
    console.log(`    ${k + 1}. ${f.name}: ashore at ${on(way)}, and ${Math.round(way.path.reduce((d, p, i, all) => d + (i ? Math.hypot(p.x - all[i - 1].x, p.y - all[i - 1].y) : 0), 0))} units on foot by ${way.path.slice(1).map(on).join('  ')}`);
  });
  // And which of the others its people can walk to: the only ones they may be sent to.
  for (const f of forts) Object.assign(f, { grounds: land, posts: forts });
  console.log('  On foot between them (turns):');
  forts.forEach((f, k) => {
    const to = forts.map((o, j) => [j + 1, walk(f, o)]).filter(([, w]) => w);
    console.log(`    ${k + 1}. ${f.name}: ${to.map(([j, w]) => `${j} in ${Math.ceil(w.seconds / TURN_TIME)}`).join(', ') || 'none'}`);
    if (forts.length > 1 && !to.length && !port.apart?.includes(f.name)) wrong.push(`${f.name} has no way on foot to any other battery`);
  });
  for (const [kind, who] of Object.entries(CLASSES)) {
    const wet = afloat(land, DRAUGHT[kind]), found = (ways[kind] = wayIn(wet, hot, from, to));
    if (!found) { console.log(`  ${who}: no way in to the road`); if (kind === 'deep') wrong.push('a frigate has no way in at all: there must be one, however dear'); continue; }
    let sea = 0, covered = 0;
    for (let k = 0; k < hot.length; k++) if (wet[k]) { sea++; covered += hot[k]; }
    // What each battery is worth: how the cheapest way in falls once it's silenced.
    const without = forts.length > 1 ? forts.map((f, k) => `${k + 1}: ${wayIn(wet, either(each.filter((_, i) => i !== k)), from, to).turns.toFixed(1)}`).join(', ') : '';
    console.log(`  ${who}: at least ${turns(found.turns)} under fire (${Math.round(found.units)} units), ${Math.round((100 * covered) / sea)}% of her water covered${without ? `; with one battery silenced, ${without}` : ''}`);
    if (port.left?.includes(kind)) { if (found.units < CELL) console.log(`  ${who} can come in without passing under any guns: left so, by the owner's choice`); }
    else if (found.units < CELL) wrong.push(`${who} can come in without passing under any guns`);
    else if (found.turns < LEAST && over < ROAD) wrong.push(`${who} is under fire for only ${turns(found.turns)} on the cheapest way in, and then lies in the road with fewer than ${ROAD} batteries on her: it should be about ${LEAST}`);
  }
  const seen = ways.deep?.way.filter((_, k, all) => k % 8 === 0 || k === all.length - 1).map((k) => `${onPlate(port, mid(k % N), mid(Math.floor(k / N))).map(Math.round).join(',')}${hot[k] ? '!' : ''}`);
  if (seen) console.log(`  A frigate's cheapest way in, on the plate (! under fire): ${seen.join('  ')}`);
  if (args.includes('--page')) console.log(`PAGE ${JSON.stringify(forPage(land, hot, ways.deep?.way ?? []))}`);
  if (args.includes('--map')) console.log(plan(land, hot, ways.deep?.way, forts, to));
  for (const w of wrong) console.log(`  AMISS: ${w}`);
  if (!wrong.length) console.log('  Sound: every way in lies under the guns.');
  amiss += wrong.length;
}
process.exitCode = amiss ? 1 : 0;
