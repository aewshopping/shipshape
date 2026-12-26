// Take a picture of one of the lab's pages, serving the game's folder itself. Needs Playwright and its Chromium, which
// the game doesn't; it's only for whoever is building.
//
//   node lab/snap.cjs "ships.html?hull=fluyt" fluyt.png
//   node lab/snap.cjs "beside.html?hulls=fluyt,brig" beside.png 1200
//
// The number is the page's width. Says what went wrong on the page, and what it measured of itself.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const [page, file, width = 1400] = process.argv.slice(2);
if (!page || !file) {
  console.error('node lab/snap.cjs "<page in lab/>?<query>" <file.png> [width]');
  process.exit(2);
}
const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

const server = http.createServer((req, res) => {
  const at = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  fs.readFile(at, (err, data) => {
    res.writeHead(err ? 404 : 200, { 'content-type': TYPES[path.extname(at)] ?? 'application/octet-stream' });
    res.end(data);
  });
});
server.listen(0, '127.0.0.1', async () => {
  let failed = false;
  const browser = await chromium.launch();
  try {
    const tab = await browser.newPage({ viewport: { width: +width, height: 900 } });
    tab.on('pageerror', (e) => { failed = true; console.error(`The page failed: ${e.stack || e.message}`); tab.close().catch(() => {}); });
    await tab.goto(`http://127.0.0.1:${server.address().port}/lab/${page}`);
    await tab.waitForFunction(() => document.body.dataset.ready, null, { timeout: 90000 });
    for (const [k, v] of Object.entries(await tab.evaluate(() => ({ ...document.body.dataset })))) {
      if (k !== 'ready') console.log(`${k}: ${v || 'nothing amiss'}`);
    }
    await tab.screenshot({ path: file, fullPage: true });
    console.log(`Saved ${file}`);
  } catch (e) {
    failed = true;
    console.error(e.message);
  }
  await browser.close();
  server.close();
  process.exitCode = failed ? 1 : 0;
});
