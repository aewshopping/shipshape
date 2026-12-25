// Prove that every mark of moving water on a map lies on water: no line of surf, breaker, ripple or white water round a
// rock drawn over a rock, a tree or anything else that stands, nor up on dry land. They're drawn live over the painted
// ground, a little way off the point each is kept at, so they're looked for where they're really drawn, all through their
// swing. Serves the game's folder itself. Needs Playwright and its Chromium, which the game doesn't.
//
//   node lab/surf-check.cjs                    codes 1 to 3 of every kind of map
//   node lab/surf-check.cjs desert --codes=8
//   node lab/surf-check.cjs "2 445 257"        one map, by the number it goes by
//
// Says how many marks it looked at on each kind of map, and how many lay amiss and where. It must be none.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const asked = args.filter((a) => !a.startsWith('--'));
const codes = +(args.find((a) => a.startsWith('--codes='))?.split('=')[1] ?? 3);
const root = path.join(__dirname, '..');
const TYPES = { '.js': 'text/javascript' };
const server = http.createServer((req, res) => {
  const at = new URL(req.url, 'http://x').pathname;
  if (at === '/') { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!DOCTYPE html><body>'); return; }
  const name = path.join(root, decodeURIComponent(at));
  fs.readFile(name, (err, data) => { res.writeHead(err ? 404 : 200, { 'content-type': TYPES[path.extname(name)] ?? 'application/octet-stream' }); res.end(data); });
});

/** In the page: make every piece of land of one chart, and look at each mark `drawWater` makes on it through `SECONDS`. */
async function look([kind, code]) {
  const { KINDS, layLand, surveysOf } = await import('/js/chart.js');
  const { readChart, unspell } = await import('/js/atlas.js');
  const { deployZones } = await import('/js/fleet.js');
  const { streamOf } = await import('/js/util.js');
  const { buildMap, drawWater } = await import('/js/land.js');
  const { ART_UNIT: U } = await import('/js/pixels.js');
  const number = KINDS.includes(kind) ? null : unspell(kind), chart = readChart(number ?? code, kind);
  if (!KINDS.includes(kind) && !(number && chart)) throw new Error(`No such kind of map: ${kind}. There are ${KINDS.join(', ')} (KINDS in js/chart.js), or a chart's number.`);
  const Real = window.Path2D, SECONDS = 12, MID = 20000;
  const got = { marks: 0, dry: 0, standing: 0, spots: [] };
  const laid = () => { const land = layLand(number, null, Object.values(deployZones(streamOf(chart.seed, 'place')() * Math.PI * 2, [[], []]))); return (land?.isles ?? [land]).filter(Boolean).map((i) => i.survey); };
  for (const survey of number ? laid() : surveysOf(code, kind)) {
    const map = await buildMap(survey), B = map.bounds, ch = map.chart;
    // Every pixel of art on this land that something stands on: the rocks, trees and bushes, and the bare rock underfoot.
    const x0 = Math.floor(B.minX * U), y0 = Math.floor(B.minY * U), w = Math.ceil(B.maxX * U) - x0, h = Math.ceil(B.maxY * U) - y0;
    const stands = new Uint8Array(w * h);
    for (const { x, y, sp } of map.items) {
      const i0 = Math.round(x * U) - sp.ox - x0, j0 = Math.round(y * U) - sp.oy - y0;
      for (let j = Math.max(0, -j0); j < sp.h && j0 + j < h; j++) for (let i = Math.max(0, -i0); i < sp.w && i0 + i < w; i++) if (sp.has(i, j)) stands[(j0 + j) * w + i0 + i] = 1;
    }
    const seen = new Set();
    window.Path2D = class {
      rect(px, py) {
        const i = px - MID, j = py - MID, k = (j - y0) * w + i - x0;
        got.marks++;
        const dry = ch.at((i + 0.5) / U, (j + 0.5) / U) > 0.003; // (half a pixel of art up the beach is the waterline's own)
        if (!dry && !stands[k]) return;
        got[dry ? 'dry' : 'standing']++;
        if (!seen.has(k)) { seen.add(k); if (got.spots.length < 3) got.spots.push(`${Math.round(i / U)}, ${Math.round(j / U)} ${dry ? 'on dry land' : 'over something standing'}`); }
      }
    };
    // (At three screen pixels to a pixel of art, so close in that every mark there is is drawn.)
    const cam = { x: 0, y: 0, scale: U, goal: { scale: U }, zoomHeld: 0, w: 2 * MID, h: 2 * MID, shakeX: 0, shakeY: 0, toScreen: (x, y) => ({ x: x * U + MID, y: y * U + MID }), toWorld: (x, y) => ({ x: (x - MID) / U, y: (y - MID) / U }) };
    for (let t = 0; t < SECONDS; t += 0.4) drawWater({ fill() {} }, cam, map, t, 3);
    window.Path2D = Real;
  }
  return got;
}

server.listen(0, '127.0.0.1', async () => {
  let failed = false;
  const browser = await chromium.launch();
  try {
    const tab = await browser.newPage();
    const url = `http://127.0.0.1:${server.address().port}/`;
    await tab.goto(url);
    const kinds = asked.length ? asked : await tab.evaluate(async () => (await import('/js/chart.js')).KINDS);
    for (const kind of kinds) for (let code = 1; code <= (/^[\d ]+$/.test(kind) ? 1 : codes); code++) { // (a number is one map)
      const r = await tab.evaluate(look, [kind, code]);
      const bad = r.dry + r.standing;
      if (bad || !r.marks) failed = true;
      console.log(`${kind} ${code}: ${r.marks} marks, ${bad ? `AMISS: ${r.dry} on dry land, ${r.standing} over something standing, first at ${r.spots.join('; ')}` : r.marks ? 'all on water' : 'AMISS: none drawn'}`);
    }
  } catch (e) {
    failed = true;
    console.error(e.message);
  }
  await browser.close();
  server.close();
  process.exitCode = failed ? 1 : 0;
});
