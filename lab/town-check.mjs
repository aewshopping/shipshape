// Proves a port's town is sound (its style's file, as js/barbary.js, and js/townArt.js): that wherever something stands, something is painted, so no sea shows behind a wall; that its colours fit a byte a pixel; that nothing of it but a boulder's edge
// stands in the water (or the very edge of a quay that rises sheer from it); that its roads are on dry land from its gates; and that its people have somewhere to go (GUIDES/port-types.md). About ten seconds.
//
//   node lab/town-check.mjs [port]
import { byStairs } from '../js/town.js';
import { asMade } from '../js/atlas.js';
import { portLand } from '../js/chart.js';
import { TownPicture, paintTown } from '../js/townArt.js';
import { ART_UNIT as U } from '../js/pixels.js';

const name = process.argv[2] ?? 'tripoli', { survey } = portLand(name, 7, asMade(name)), { town: plan } = survey.recipe;
if (!plan) { console.log(`${name} has no town.`); process.exit(); }
const plinths = survey.works.filter((p) => p.high || p.recipe.sheer), town = new TownPicture(plan, plinths), { W, H, x: X, y: Y, cols } = town, ch = survey.chart;
const wrong = [], say = (ok, good, bad) => { console.log(`  ${ok ? good : `AMISS: ${bad}`}`); if (!ok) wrong.push(bad); };
const parts = [], start = Date.now();
for (const _ of paintTown(plan, plinths, (p) => parts.push(p)));
const took = (Date.now() - start) / 1000, colours = parts.at(-1).table.length, squares = parts.flatMap((p) => p.squares).filter(Boolean), side = Math.sqrt(squares[0].length);

let bare = 0, first = null, wet = 0, at = null;
for (const { from, squares: row } of parts) for (let j = from; j < Math.min(H, from + side); j++) for (let i = 0; i < W; i++) {
  const x = X + (i + 0.5) / U, y = Y + (j + 0.5) / U, stands = town.standing(x, y);
  if (!stands.m) continue;
  const n = row[Math.floor(i / side)]?.[(j - from) * side + (i % side)] ?? 0;
  if (n < 2) { bare++; first ??= [i, j]; }
  if (stands.m !== 'rock' && ch.at(x, y) < 0 && !(plan.sheer && survey.town.under(x, y) < 1.2) && !plan.stairs.some((s) => byStairs(s, x, y).out > 0 && Math.hypot(x - s.x, y - s.y) < 6)) { wet++; at ??= [x.toFixed(0), y.toFixed(0), stands.m]; }
}
console.log(`\n${name}'s town: ${colours} colours, ${squares.length} squares of ${Math.ceil(H / side) * cols}, ${((squares.length * side * side) / 1048576).toFixed(1)} MB; ${took.toFixed(1)} s to paint with one hand`);
say(!bare, 'nothing shows through it', `${bare} pixels show what's behind, the first at ${first}`);
say(colours < 254, 'its colours fit a byte', `${colours} colours, too many for a byte`);
say(!wet, 'all of it stands on dry land', `${wet} pixels of it stand in the sea, the first at ${at}`);
const sunk = plan.roads.flat().filter(([x, y]) => Math.abs(x) < 800 && Math.abs(y) < 800 && ch.at(x, y) < 0.012);
say(!sunk.length, 'its roads are on dry land', `its roads go through the sea at ${sunk.map((p) => p.map(Math.round)).join('; ')}`);
const far = plan.gates.filter((g) => !plan.roads.some(([[x, y]]) => Math.hypot(x - g.x, y - g.y) < 6) && town.standing(g.x + g.c * 6, g.y + g.s * 6).m !== 'quay');
say(!far.length, 'a road or a quay leads from every gate', `${far.length} of its gates lead nowhere`);
// Each battery's people have a way out on foot, over dry ground and through nobody's wall, to somewhere the blast won't reach as it's blown up.
const shut = survey.works.flatMap((w, n) => {
  const steps = w.out.flatMap(([x, y], k) => { if (!k) return []; const [a, b] = w.out[k - 1], l = Math.hypot(x - a, y - b); return Array.from({ length: Math.ceil(l) }, (_, i) => [a + ((x - a) * i) / l, b + ((y - b) * i) / l]); }), [ex, ey] = w.out.at(-1);
  const bad = steps.find(([x, y]) => ch.at(x, y) < 0.012 || (!w.rise(x, y) && ((town.standing(x, y).h > 3 && !plan.gates.some((g) => Math.hypot(x - g.x, y - g.y) < 4)) || survey.town.housed(x, y)))), away = Math.hypot(ex - w.x, ey - w.y);
  return bad ? [`${n + 1}: blocked at ${bad.map(Math.round)}`] : away < 48 ? [`${n + 1}: only ${away.toFixed(0)} units off`] : [];
});
say(!shut.length, 'every battery has a way out on foot', `the ways out of its batteries: ${shut.join('; ')}`);
// Any farms round it stand on dry ground well back from the water, off the bare rock, and clear of the roads and of the ways men take to and from the batteries.
if (survey.recipe.outworks?.farms) {
  const lines = [...plan.roads, ...survey.works.map((w) => w.out)], away = (x, y) => Math.min(...lines.flatMap((run) => run.slice(1).map(([bx, by], k) => { const [ax, ay] = run[k], ex = bx - ax, ey = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1))); return Math.hypot(x - ax - ex * t, y - ay - ey * t); })));
  const ring = (f, r) => Array.from({ length: 24 }, (_, k) => [f.x + r * Math.cos((k * Math.PI) / 12), f.y + r * Math.sin((k * Math.PI) / 12)]), ill = survey.recipe.outworks.farms.filter((f) => [18, 34, 48].some((r) => ring(f, r).some(([x, y]) => ch.at(x, y) < 0.012)) || [6, 12, 18].some((r) => ring(f, r).some(([x, y]) => survey.stony(x, y))) || away(f.x, f.y) < 24);
  say(!ill.length, `its ${survey.recipe.outworks.farms.length} farms stand well inland, clear of rock, roads and the ways to its batteries`, `farms ill placed: ${ill.map((f) => `${f.what} at ${Math.round(f.x)},${Math.round(f.y)}`).join('; ')}`);
}
const ways = [0, 0, 0, 0, 0];
for (const { walk } of parts) for (const w of walk) ways[w]++;
say(ways.slice(1).every((n, k) => n > 30 || (k === 3 && !plan.castle)), `its lanes, doors${plan.castle ? ', quay and yard' : ' and quays'} can all be walked`, `squares to walk, of lane, door, quay and yard: ${ways.slice(1)}`);
console.log(wrong.length ? '\nSomething is amiss.' : '\nAll sound.');
process.exit(wrong.length ? 1 : 0);
