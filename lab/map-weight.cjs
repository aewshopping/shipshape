// What a map weighs: what the map page says it will (`weighs`, sketch.js) beside what it comes to once it's all painted
// (`Land.cost`), its finished squares left out of both. Run it when what land is painted with changes. Needs Playwright.
//
//   node lab/map-weight.cjs                          a few maps, from light to the heaviest there is
//   node lab/map-weight.cjs 4000200007 8000300003    maps by their numbers
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const most = { shoals: 4, rocks: 4, green: 4, shore: 4, bays: 4, isles: 4, size: 4 };
const asked = process.argv.slice(2).map((n) => [`number ${n}`, null, n]);
const LIST = asked.length ? asked : [['Shoals', 'shoals', {}], ['Tripoli', 'tripoli', {}], ['Malta', 'malta', {}], ['Gibraltar', 'gibraltar', {}], ['Toulon', 'toulon', {}], ['Sublime Porte', 'porte', {}], ['Islands', 'islands', {}], ['Islands, mixed shore', 'islands', { shore: 2 }], ['Islands, all rock', 'islands', { shore: 4 }],
  ['Barbary Coast', 'desert', {}], ...['limestone', 'aegean', 'olives', 'marsh'].map((name, k) => [`The same, ${name}`, 'desert', { clime: 2 + k, isles: 3 }]), ['Barbary Coast, islands', 'desert', { isles: 3 }], ['All at its most', 'islands', most], ...['tropical', 'desert', 'limestone', 'aegean', 'olives', 'marsh'].map((name, clime) => [`Four coasts, ${name}`, 'islands', { ...most, coast: 15, clime }])];

const server = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  if (p === '/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<body>'); }
  fs.readFile(path.join(root, p), (err, data) => { res.writeHead(err ? 404 : 200, { 'content-type': 'text/javascript' }); res.end(data); });
});
server.listen(0, '127.0.0.1', async () => {
  const browser = await chromium.launch(), waiting = [...LIST];
  const hand = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const tab = await browser.newPage();
      tab.on('pageerror', (e) => console.error(`${next[0]} failed: ${e.message}`));
      await tab.goto(`http://127.0.0.1:${server.address().port}/`);
      const { said, came, painted } = await tab.evaluate(async ([, map, make]) => {
        const [{ asMade, readChart, writeChart }, { layField }, { Ship }, { designOf, shipOptions }, { layLand }, { Land }, { weighs }] =
          await Promise.all(['atlas', 'fleet', 'ship', 'shipyard', 'chart', 'land', 'sketch'].map((f) => import(`/js/${f}.js`)));
        const number = !map ? make : writeChart({ map, make: { ...asMade(map), ...make }, seed: 7 }), chart = readChart(number);
        const fleet = (team) => [new Ship({ name: team, team, ...shipOptions(designOf('frigate')), x: 0, y: 0, heading: 0 })];
        const sides = { player: fleet('player'), enemy: fleet('enemy'), neutral: [] }, { zones, placing } = layField(sides, chart);
        const island = layLand(number, null, Object.values(zones), placing, [...sides.player, ...sides.enemy]), land = new Land(island);
        while (!land.cost.done) await new Promise((r) => setTimeout(r, 50));
        return { said: Object.values(weighs(island)).reduce((s, v) => s + v) - 28, came: land.cost.mb, painted: land.cost.painted };
      }, next);
      console.log(`${next[0].padEnd(24)} said ${said.toFixed(1).padStart(5)} MB, came to ${came.toFixed(1).padStart(5)} MB; painted in ${(painted / 1000).toFixed(1)} s`);
      await tab.close();
    }
  };
  await Promise.all([hand(), hand(), hand()]);
  await browser.close();
  server.close();
});
