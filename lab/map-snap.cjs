// Take a picture of one of the game's maps, in the game itself, on one chart code: the whole map, then its land at each step
// the glass settles on, from far out to close in, all on one sheet. Serves the game's folder itself. Needs Playwright and
// its Chromium, which the game doesn't; it's only for whoever is building.
//
//   node lab/map-snap.cjs island 48213 island.png
//   node lab/map-snap.cjs islands 7 isles.png --night
//   node lab/map-snap.cjs shoals 7 phone.png --page          the page's own buttons left on, at a phone's size
//   node lab/map-snap.cjs islands 7 third.png --piece=3      close in on the third piece of land laid (the first, unless said)
//
// The whole map is drawn further out than a player can draw his glass, and the clouds are left out, as they'd hide it (but
// for --page, which shows just what a player sees). Says what went wrong on the page.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const [kind, code, file] = args.filter((a) => !a.startsWith('--'));
if (!file || !(+code >= 1)) {
  console.error('node lab/map-snap.cjs <kind of map> <chart code> <file.png> [--night] [--page] [--piece=<n>]');
  process.exit(2);
}
const night = args.includes('--night'), page = args.includes('--page');
const piece = Math.max(1, +(args.find((a) => a.startsWith('--piece='))?.split('=')[1] ?? 1));
const size = page ? { width: 390, height: 664 } : { width: 700, height: 700 };
/** Screen pixels to a pixel of art, a step of each kind of detail (TERRAIN.md, section 7), and what to call it. */
const STEPS = [[0.2, 'Far out'], [0.5, 'Half'], [1, 'The usual, close'], [2, 'Close in']];

const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const at = new URL(req.url, 'http://x').pathname;
  const name = path.join(root, decodeURIComponent(at === '/' ? '/index.html' : at));
  fs.readFile(name, (err, data) => {
    res.writeHead(err ? 404 : 200, { 'content-type': TYPES[path.extname(name)] ?? 'application/octet-stream' });
    // No clouds: they're seen from a height nobody reaches.
    const clear = !err && !page && path.basename(name) === 'clouds.js';
    res.end(clear ? data.toString().replace(/const SHOW_(FROM|FULL) = \d+/g, (_, end) => `const SHOW_${end} = ${end === 'FROM' ? 1e8 : 1e9}`) : data);
  });
});

/** Lay the glass at a place and wait till all the land in sight is painted. */
async function look(tab, at) {
  await tab.evaluate((at) => {
    const { rig, island } = window.shipshape;
    const isle = (island.isles ?? [island])[at.piece - 1];
    const B = isle.bounds;
    const to = at.whole ? { x: 0, y: 0, scale: at.whole } : { x: isle.dx + (B.minX + B.maxX) / 2, y: isle.dy + (B.minY + B.maxY) / 2, scale: at.scale };
    Object.defineProperty(rig, 'charting', { configurable: true, get: () => false }); // (the land as it's painted, however far out, never the chart of it)
    Object.assign(rig, to, { follow: null, manual: true, goal: { ...to } });
  }, at);
  await tab.waitForTimeout(600); // (a frame or two, for the land to know what's in sight)
  await tab.waitForFunction(() => !window.shipshape.land.busy && window.shipshape.land.cost.done, null, { timeout: 60000 });
  await tab.waitForTimeout(400);
  return `data:image/png;base64,${(await tab.screenshot()).toString('base64')}`;
}

server.listen(0, '127.0.0.1', async () => {
  let failed = false;
  const browser = await chromium.launch();
  try {
    const tab = await browser.newPage({ viewport: size });
    tab.on('pageerror', (e) => { failed = true; console.error(`The page failed: ${e.message}`); });
    await tab.goto(`http://127.0.0.1:${server.address().port}/`);
    await tab.waitForFunction(() => window.shipshape);
    const { got, pieces } = await tab.evaluate(async ([kind, code, night]) => {
      const g = window.shipshape, { readChart, unspell } = await import('/js/atlas.js');
      const read = readChart(code.length > 5 ? code : unspell(kind) || code, kind);
      Object.assign(g.settings, { terrain: read.map, maps: { [read.map]: read.make }, chart: { code: read.seed, kept: true }, weather: night ? 'night' : 'day' });
      g.start('one');
      return { got: g.land ? kind : null, pieces: g.island ? (g.island.isles ?? [g.island]).length : 0 };
    }, [kind, String(code), night]);
    if (got !== kind) throw new Error(`The game has no land on a map called ${kind} (KINDS in js/chart.js).`);
    if (piece > pieces) throw new Error(`There are only ${pieces} pieces of land on it.`);
    if (!page) await tab.addStyleTag({ content: 'body * { visibility: hidden !important; } #scene { visibility: visible !important; }' });
    const shots = [['The whole map', await look(tab, { piece, whole: Math.min(size.width, size.height) / 1700 })]];
    for (const [px, name] of STEPS) shots.push([`${name}: ${px}`, await look(tab, { piece, scale: px * 5.5 })]);
    const sheet = await browser.newPage({ viewport: { width: (size.width + 12) * 3 + 12, height: 800 } });
    await sheet.setContent(`<style>body { margin: 12px; background: #10283a; color: #fff; font: 600 20px sans-serif; display: grid; grid-template-columns: repeat(3, ${size.width}px); gap: 12px; }
      figure { margin: 0; } img { display: block; width: 100%; } figcaption { padding: 4px 0 8px; }</style>`
      + shots.map(([name, src]) => `<figure><figcaption>${name}</figcaption><img src="${src}"></figure>`).join(''));
    await sheet.screenshot({ path: file, fullPage: true });
    console.log(`${kind} ${code}, ${pieces} piece${pieces > 1 ? 's' : ''} of land. Saved ${file}`);
  } catch (e) {
    failed = true;
    console.error(e.message);
  }
  await browser.close();
  server.close();
  process.exitCode = failed ? 1 : 0;
});
