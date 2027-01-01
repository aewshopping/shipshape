// The little picture of a whole map for the map page (mapPage.js): made from the very land the battle would be fought by
// (`layLand`), laid about the zones of the very squadrons mustered, so it never promises what the sea doesn't keep. It's
// worked out in a worker (sketchWorker.js) where the browser has them, so the page's sliders never stick, in stages, the
// quickest first: a mainland as its recipe has it, then all the land, then the shoals, whatever hasn't changed shown
// where it lay last meanwhile. No DOM: it only makes pixels.

import { readChart, writeChart } from './atlas.js';
import { groundSquares, layLand, surveysOf } from './chart.js';
import { MAPS } from './atlas.js';
import { Shores, shoresRecipe } from './coast.js';
import { DRAUGHT, MAP, TERRAIN } from './config.js';
import { garrisoned, layField } from './fleet.js';
import { DAY, word } from './palette.js';
import { Ship } from './ship.js';
import { shipOptions } from './shipyard.js';
import { hash } from './util.js';
import { wave } from './bluffs.js';
import { townOf as farmsOf } from './farms.js';
import { townOf as worksOf } from './outworks.js';
import { townOf as countryOf } from './ottoman.js';

/** Pixels a side of the picture. */
export const ACROSS = 184;
const PX = (2 * MAP.half) / ACROSS; // world units to a pixel of it
/** Points looked at a side of each pixel, so a shoal thinner than one still shows. */
const FINE = 2;

const ink = (ramp, tone) => word(DAY[ramp][tone]);
const SEA = ink('sea', 2);
/** The water over a bank, by the draughts that ground there: from the deepest that's marked to the shallowest. */
const SHALLOWS = [[DRAUGHT.shallow, ink('shoal', 4)], [DRAUGHT.middling, ink('shoal', 3)], [DRAUGHT.deep, ink('shoal', 2)]];
const COLOURS = { pond: ink('pond', 2), palms: ink('date', 1), rock: ink('reef', 1), awash: ink('shoal', 0), roofs: [ink('white', 5), ink('white', 4), ink('beach', 4), ink('white', 5), ink('tufa', 3)], tiled: [ink('tile', 2), ink('tile', 3), ink('ochre', 4), ink('tile', 2), ink('beach', 4)], domed: [ink('tile', 2), ink('tile', 3), ink('tile', 2), ink('tile', 1), ink('lead', 4)], gardens: ink('meadow', 3), sandstone: ink('stone', 3), tufa: ink('tufa', 4), stone: ink('stone', 3), lime: ink('lime', 5), crest: ink('slab', 4), cliff: ink('slab', 2) };
/** Each kind of land by its look: its beach, the open ground behind, what grows on it (nothing, in a desert) and its rock. */
const LANDS = {
  jungle: [ink('beach', 4), ink('turf', 3), ink('jungle', 2), ink('granite', 2)],
  desert: [ink('beach', 4), ink('beach', 3), null, ink('stone', 2)],
  limestone: [ink('beach', 4), ink('garrigue', 2), ink('pine', 2), ink('lime', 4)],
  aegean: [ink('beach', 4), ink('straw', 3), ink('thorn', 1), ink('schist', 3)],
  olives: [ink('beach', 4), ink('meadow', 2), ink('olive', 1), ink('tufa', 2)],
  marsh: [ink('silt', 4), ink('reed', 3), ink('reed', 1), ink('oldrock', 2)],
};
LANDS.sands = LANDS.desert;

/** The ships of a battle's squadrons, by their designs, as the game builds them but with nobody named: kept while they stay the same. */
let fleet = { key: '', squadrons: null };
function squadronsOf(designs) {
  const key = JSON.stringify(designs);
  if (key !== fleet.key) {
    let n = 0;
    const of = (team) => (designs[team] ?? []).map((d) => new Ship({ name: team, team, x: 0, y: 0, heading: 0, idBase: 200 * n++, ...shipOptions(d) }));
    fleet = { key, squadrons: { player: of('player'), enemy: of('enemy'), neutral: of('neutral') } };
  }
  return fleet.squadrons;
}

/** The colour of a point of dry land: `h` its height there on `piece`, `lie` a mainland's. */
function dry(h, x, y, { recipe, lie, stony, town, works, mountains, outworks }) {
  // What's built there: a platform for a battery, a castle, a mole, or a town's roofs.
  const on = works?.find((p) => p.rise(x, y)), of = on ? on.of : town?.of(x, y);
  const sultans = town?.plan.style === 'ottoman', roofs = sultans ? COLOURS.domed : town?.plan.style === 'garrison' ? COLOURS.tiled : COLOURS.roofs;
  if (sultans && of === 'sandstone' && !on) return COLOURS.gardens; // (the Seraglio's nearly all garden)
  if (of) return !on && of !== 'lime' && town.tall(x, y) === TERRAIN.house ? roofs[Math.floor(hash(Math.floor(x / 5), Math.floor(y / 5), 8) * roofs.length)] : COLOURS[of];
  // The walls and the water before it on its landward side.
  const before = outworks?.standing(x, y);
  if (sultans && before?.h > 2) return COLOURS.domed[Math.floor(hash(Math.floor(x / 5), Math.floor(y / 5), 8) * COLOURS.domed.length)];
  if (before?.m === 'roof') return COLOURS.roofs[0];
  if (before && (before.m === 'water' || before.h > 2)) return before.m === 'water' ? COLOURS.pond : COLOURS.tufa;
  // A mountain, its long slope and its sheer side.
  for (const b of mountains ?? []) { const g = b.at(x, y); if (g.d > 0) return g.o < 0 ? COLOURS.cliff : COLOURS.crest; }
  const [sand, open, grown, rock] = LANDS[recipe.look ?? 'jungle'];
  if (lie ? lie.rocky(x, y) > 0 : stony?.(x, y)) return rock;
  if (!grown && lie) return lie.far.at(x, y) > 40 ? open : sand;
  if (h < TERRAIN.grassFrom) return sand;
  if (h > 0.62 && !lie) return rock;
  // The thicker it grows, the darker the land.
  return grown && h >= TERRAIN.woodFrom && hash(Math.floor(x / 9), Math.floor(y / 9), 3) < 0.55 * (recipe.wood ?? (recipe.grown ?? 2) / 2) ? grown : open;
}

/**
 * Make a picture of the whole map, `ACROSS` pixels a side, a row at a time (a generator, giving its pixels at the last), of `pieces` of land
 * (`{ dx, dy, bounds, height(x, y), recipe, lie, rocks }`, heights and all in a piece's own frame). For the map page, and the battle's own chart (chartView.js).
 */
export function* surveyed(pieces, ACROSS) {
  const PX = (2 * MAP.half) / ACROSS, n = ACROSS * FINE, step = PX / FINE, high = new Float32Array(n * n).fill(-1), what = new Uint32Array(n * n).fill(SEA);
  for (const p of pieces) {
    const at = (v) => Math.ceil((v + MAP.half) / step - 0.5), B = p.bounds;
    const i0 = Math.max(0, at(B.minX + p.dx)), i1 = Math.min(n, at(B.maxX + p.dx)), j0 = Math.max(0, at(B.minY + p.dy)), j1 = Math.min(n, at(B.maxY + p.dy));
    for (let j = j0; j < j1; j++, yield) for (let i = i0; i < i1; i++) {
      const x = (i + 0.5) * step - MAP.half - p.dx, y = (j + 0.5) * step - MAP.half - p.dy, h = p.height(x, y), k = j * n + i;
      if (h <= high[k] || h < -DRAUGHT.deep) continue;
      high[k] = h;
      what[k] = h > 0 ? dry(h, x, y, p) : SHALLOWS.find(([d]) => -h <= d)[1];
    }
  }
  // Each pixel the mean of the points in it.
  const out = new Uint32Array(ACROSS * ACROSS);
  for (let j = 0; j < ACROSS; j++, yield) for (let i = 0; i < ACROSS; i++) {
    let r = 0, g = 0, b = 0;
    for (let v = 0; v < FINE; v++) for (let u = 0; u < FINE; u++) {
      const c = what[(j * FINE + v) * n + i * FINE + u];
      r += c & 255; g += (c >> 8) & 255; b += (c >> 16) & 255;
    }
    const m = FINE * FINE;
    out[j * ACROSS + i] = (255 << 24) | (Math.round(b / m) << 16) | (Math.round(g / m) << 8) | Math.round(r / m);
  }
  // What's too small to be seen at that size but matters: the rocks in the sea, and the desert's palms, a pixel each or a few.
  const dot = (x, y, c, wide = 1) => {
    const i = Math.floor((x + MAP.half) / PX), j = Math.floor((y + MAP.half) / PX);
    for (let v = 0; v < wide; v++) for (let u = 0; u < wide; u++) if (i + u >= 0 && j + v >= 0 && i + u < ACROSS && j + v < ACROSS) out[(j + v) * ACROSS + i + u] = c;
  };
  for (const p of pieces) {
    for (const k of p.rocks ?? []) dot(k.x + p.dx, k.y + p.dy, k.kind === 'awash' ? COLOURS.awash : COLOURS.rock);
    for (const c of p.recipe.clumps ?? []) dot(c.x + p.dx, c.y + p.dy, COLOURS.palms, c.palms > 3 ? 2 : 1);
    if (p.recipe.oasis) dot(p.recipe.oasis.x + p.dx - PX, p.recipe.oasis.y + p.dy - PX, COLOURS.palms, 4);
  }
  return out;
}

/** All of the map page's little picture of `pieces`, at once. */
function draw(pieces) {
  const work = surveyed(pieces, ACROSS);
  for (;;) { const { done, value } = work.next(); if (done) return value; }
}

/** What `surveyed` needs of a piece of land laid on a map (an `Island`). */
const outworksOf = (plan) => ({ farms: farmsOf, bosphorus: countryOf }[plan.style] ?? worksOf)(plan);
const pieceOf = ({ dx, dy, survey }) => ({ dx, dy, bounds: survey.bounds, height: (x, y) => survey.chart.at(x, y), recipe: survey.recipe, lie: survey.lie, stony: (x, y) => survey.stony(x, y), rocks: survey.rocks, town: survey.town, outworks: survey.recipe.outworks && outworksOf(survey.recipe.outworks), works: survey.bluffs.filter((b) => b.made), mountains: survey.bluffs.filter((b) => b.mountain), get shoal() { return !!survey.recipe.shoal; } });
/** ...and of all the land of a battle. */
export const piecesOf = (land) => (land ? land.isles ?? [land] : []).map(pieceOf);

// The finished squares at most, each look's trees and patches, the granite's, and an island's hilltop (MB); a port's town, the works before it, and each fort of its; a rock's shapes, a unit of its length (bytes).
const HELD = { tiles: 28, tropic: 1.2, desert: 4, jungle: 4, limestone: 5, aegean: 1, olives: 3.4, marsh: 1, granite: 2, hilltop: 0.7, ledge: 500, outcrop: 120, surf: 1.5, town: 0.7, outworks: 0.2, ottoman: 4.9, bosphorus: 1.9, fort: 0.1, mountain: 1 };
/**
 * About how many megabytes a battle on this `land` holds once every bit of it has been looked at close to, as the settings menu reckons it
 * (`Land.cost`), from what's laid of it and nothing painted: its heights, its ground at four bytes a square unit (or one, inland) and a little more, the shapes of its rock,
 * and what's the same however large it is (`HELD`). Put it right by these figures if what land is painted with changes: `lab/map-weight.cjs` sets the two side by side.
 * Told by what it goes on: what `every` map holds, its `mainland`, islands (`isles`), the `rock` of their shores, and its `shoals`.
 */
export function weighs(land) {
  const MB = 1048576, parts = { every: HELD.tiles + HELD.tropic + TERRAIN.sundries, mainland: 0, isles: 0, rock: 0, shoals: 0 };
  const known = new Set();
  let granite = false;
  for (const { dx, dy, survey } of land?.isles ?? (land ? [land] : [])) {
    if (known.has(survey.key)) continue;
    known.add(survey.key);
    const B = survey.bounds, { coast, look, stone, outcrops, shoal } = survey.recipe, R = MAP.half + MAP.fade + 6, mine = coast ? 'mainland' : shoal ? 'shoals' : 'isles';
    // (A coast is only painted a little past the map's edge, in squares; an island all of a piece.)
    const area = (B.maxX - B.minX) * (B.maxY - B.minY), shown = coast && groundSquares(survey, { minX: Math.max(B.minX, -R - dx), maxX: Math.min(B.maxX, R - dx), minY: Math.max(B.minY, -R - dy), maxY: Math.min(B.maxY, R - dy) });
    const ground = coast ? shown.reduce((s, q) => s + (4 * (q.i1 - q.i0 + 2 * q.rim) * (q.j1 - q.j0 + 2 * q.rim)) / q.coarse ** 2, 0) + HELD.surf * MB : area * (look ? 5 : 6);
    parts[mine] += (survey.chart.v.length * 4 + ground) / MB; // (one of an island's bytes for the points its surf runs along)
    if (survey.town) parts.mainland += HELD[survey.recipe.town.style] ?? HELD.town; // (Constantinople's is far the greatest)
    if (survey.recipe.outworks) parts.mainland += HELD[survey.recipe.outworks.style] ?? HELD.outworks;
    if (survey.recipe.bluffs?.some((b) => b.crest)) parts.mainland += HELD.mountain;
    parts[mine] += (survey.works?.length ?? 0) * HELD.fort;
    if (coast) parts.mainland += HELD[look] ?? 0; // (there's only ever one)
    else if (survey.chart.v.some((h) => h > 0.57)) parts[mine] += HELD.hilltop;
    for (const o of outcrops ?? []) parts.rock += (o.rx * (stone && stone !== 'limestone' ? HELD.outcrop : HELD.ledge)) / MB; // (limestone's in layers, as granite is)
    granite ||= !coast && !stone && !!outcrops?.length;
  }
  if (granite) parts.rock += HELD.granite;
  return parts;
}

/** What was last laid, to show meanwhile whatever of it a change leaves as it was. */
let last = { isles: '', shoals: '', pieces: [] };

/**
 * The picture of the map a `number` stands for, about the squadrons of `ships` (their designs, and who `holds` it if it's a port), stage by stage: each
 * `{ pixels, zones }`, the zones' corners in shares of the picture, the last with `took`, the milliseconds it took to work out, and `mb`, what it'll weigh, part by part (`weighs`). The caller may leave off between stages (and does, once the player's
 * changed something more).
 */
export function* sketch(number, ships) {
  const began = performance.now(), chart = { ...readChart(number), holds: ships.holds }, { make, seed } = chart, squadrons = squadronsOf({ ...ships, ...Object.fromEntries(['player', 'enemy'].map((team) => [team, garrisoned(ships[team] ?? [], chart, team)])) });
  const { zones } = layField(squadrons, chart);
  const corners = Object.entries(zones).filter(([, z]) => !z.open).map(([team, z]) => {
    const c = Math.cos(z.facing), s = Math.sin(z.facing), d = z.depth / 2, w = z.width / 2;
    return { team, at: [[d, w], [d, -w], [-d, -w], [-d, w]].map(([a, b]) => [0.5 + (z.x + c * a - s * b) / (2 * MAP.half), 0.5 + (z.y + s * a + c * b) / (2 * MAP.half)]) };
  });
  const picture = (pieces, more) => ({ pixels: draw(pieces), zones: corners, ...more });
  const all = Object.values(zones), fleetKey = fleet.key;
  const isles = [seed, make.isles, make.size, make.bays, make.shore, make.clime, fleetKey].join(), shoals = [seed, make.shoals, make.bars, make.depth, fleetKey].join();
  const kept = (shoal) => ((shoal ? last.shoals === shoals : last.isles === isles) ? last.pieces.filter((p) => !p.recipe.coast && p.shoal === shoal) : []);
  const port = MAPS[chart.map].port; // (a port's all of a piece)
  if (make.coast && !port) {
    const recipe = shoresRecipe(seed, make, all), lie = new Shores(recipe);
    yield picture([...kept(true), ...kept(false), { dx: 0, dy: 0, bounds: recipe.bounds, height: (x, y) => lie.height(x, y), recipe, lie }]);
  }
  const lay = (chosen) => {
    const run = layField(squadrons, chart).placing;
    return layLand(writeChart({ ...chart, make: chosen }), null, all, run, [...squadrons.player, ...squadrons.enemy, ...squadrons.neutral]);
  };
  if (!port && make.shoals && (make.coast || make.isles)) yield picture([...piecesOf(lay({ ...make, shoals: 0 })), ...kept(true)]);
  // The shoals are many: charted a few at a time, so the player may change his mind.
  if (make.shoals && !port) { let k = 0; for (const s of surveysOf(number, 'shoals')) { if (s.shore && ++k % 6 === 0) yield null; } }
  const land = lay(make), pieces = piecesOf(land);
  last = { isles, shoals, pieces };
  yield picture(pieces, { took: performance.now() - began, mb: weighs(land) });
}
