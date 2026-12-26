// What a crowded battle costs to draw, in the game itself: sixteen ships of the line a side at close quarters, guns
// firing, some of them burning and some blown up. The battle is fought from a fixed seed, stopped at a few moments, and
// each is drawn over and over with the glass at each step from close in to far out. Serves the game's folder itself. Needs
// Playwright and its Chromium, which the game doesn't; it's only for whoever is building.
//
//   node lab/crowd-bench.cjs                     a table: milliseconds to draw, and how many stamps and squares
//   node lab/crowd-bench.cjs --parts             and what each part of the picture takes of them
//   node lab/crowd-bench.cjs --shots=<folder>    and save a picture of each, to lay beside another version's
//   node lab/crowd-bench.cjs --night             by night
//   node lab/crowd-bench.cjs --root=<folder>     another copy of the game (a git worktree of the version before)
//   node lab/crowd-bench.cjs --slow=4            the processor slowed so many times, nearer a phone's
//
// `ask` is the script's work and `paint` what the browser then does with it, here on the processor (a phone has its own
// chip for that, so go by how it changes, not by the figure). `stamps` are pictures drawn, `squares` flat rectangles,
// `cover` how many times over they'd paint the whole screen between them.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const opt = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const root = path.resolve(opt('root') ?? path.join(__dirname, '..'));
const shots = opt('shots');
const slow = +(opt('slow') ?? 1);
const parts = args.includes('--parts');
const night = args.includes('--night');
/** The moments drawn, in seconds of the ships' sailing from the start. */
const MOMENTS = [[2, 'first broadsides'], [8.5, 'ships burning and blown up']];
/** Screen pixels to a pixel of art. */
const STEPS = [4, 2, 1, 1 / 2, 1 / 4];
const DRAWS = 16;
/** What is drawn while the battle is timed at sea, and for how many frames. */
const WATCHED = [2, 1 / 2, 1 / 4], FRAMES = 20;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const at = new URL(req.url, 'http://x').pathname;
  const name = path.join(root, decodeURIComponent(at === '/' ? '/index.html' : at));
  fs.readFile(name, (err, data) => {
    res.writeHead(err ? 404 : 200, { 'content-type': TYPES[path.extname(name)] ?? 'application/octet-stream' });
    res.end(data);
  });
});

/** In the page: every roll of the dice from one seed, and the game's loop stopped, so a battle is always the same. */
function still() {
  let a = 12345;
  Math.random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (fn) => (window.halted ? 0 : raf(fn));
}

/** In the page: the two squadrons laid in four lines, one between another, and set going, their captains the computer. */
function muster(night) {
  window.halted = true;
  const g = window.shipshape;
  const ships = () => Array.from({ length: 16 }, () => structuredClone(window.lineShip));
  Object.assign(g.settings, { terrain: 'shoals', maps: {}, chart: { code: 4321, kept: true }, weather: night ? 'night' : 'day', ships: { player: ships(), enemy: ships(), neutral: [] } });
  g.start('one');
  document.querySelector('#btn-go').click(); // Ready
  const row = { player: 0, enemy: 0 };
  for (const s of g.ships) {
    const n = row[s.team]++;
    const line = (n < 8 ? 0 : 2) + (s.team === 'enemy' ? 1 : 0);
    s.x = (n % 8 - 3.5) * 52 + (line % 2) * 20;
    s.y = (line - 1.5) * 48;
    s.heading = s.team === 'enemy' ? 0.1 : -0.1;
    s.speed = 8;
    s.robot = true;
  }
  g.beginPlanning();
  g.runOn = g.running = true;
  g.sailed = 0;
  Object.assign(g.rig, { follow: null, manual: true, x: 0, y: 0, scale: 4, goal: { x: 0, y: 0, scale: 4 } });
  document.querySelector('#btn-go').click();
}

/** In the page: sail on to `until` seconds, drawing nothing; at 4 seconds some of her consorts and enemies catch fire. */
function sail(until) {
  const g = window.shipshape;
  const C = CanvasRenderingContext2D.prototype, was = {};
  for (const k of ['drawImage', 'fillRect', 'fill', 'stroke']) {
    const own = was[k] = C[k];
    C[k] = function (...a) { if (this.canvas !== g.canvas) own.apply(this, a); };
  }
  for (let k = 0; g.sailed < until && k < 5000; k++) {
    g.running = true;
    if (g.phase === 'planning') g.endPlanning();
    if (g.phase === 'executing') g.sailed += 1 / 60;
    if (!g.lit && g.sailed > 4) {
      g.lit = true;
      const near = [...g.ships].filter((s) => s.alive).sort((p, q) => Math.hypot(p.x, p.y) - Math.hypot(q.x, q.y));
      for (const [i, s] of near.slice(0, 6).entries()) {
        for (let x = -12; x <= 12; x += i < 3 ? 1.5 : 4) for (const y of [-2, 0, 2]) s.board.ignite(x, y);
      }
    }
    Object.assign(g.rig, { manual: true, x: 0, y: 0, scale: 4, goal: { x: 0, y: 0, scale: 4 } });
    g.frame(1 / 60);
  }
  Object.assign(C, was);
  return { phase: g.phase, afloat: g.ships.filter((s) => s.alive).length, blown: g.ships.filter((s) => s.exploded).length, burning: g.ships.filter((s) => s.board.blaze?.alight && !s.exploded).length,
    air: g.effects.air.length, smoke: g.effects.air.filter((q) => q.smoke).length, foam: g.effects.surface.length, fire: g.fireworks.smoke.length };
}

/** In the page: draw this moment `draws` times over with a pixel of art `d` of the screen's, and say what it took. */
function draw([d, draws]) {
  const g = window.shipshape;
  const scale = (d * 5.5) / g.pixelRatio;
  const at = window.eye ?? { x: 0, y: 0 };
  Object.assign(g.rig, { manual: true, follow: null, zoomHeld: 0, ...at, scale, goal: { ...at, scale }, shakeAmount: 0 });
  g.perf.frames = g.perf.time = 0; // (never let it coarsen the picture under us)
  const { ctx } = g;
  const flush = () => ctx.getImageData(0, 0, 1, 1);
  const once = () => { g.idle = Infinity; g.perf.frames = 0; g.time += 1 / 60; g.frame(0); };
  // First what it's made of, by part, counting.
  const tally = {};
  let part = 'rest';
  const undo = [];
  const T = (of) => (tally[of] ??= { stamps: 0, squares: 0, area: 0, ms: 0 });
  const wrap = (o, name, as) => {
    if (!o) return;
    const was = o[name], own = Object.hasOwn(o, name);
    o[name] = function (...a) { const p = part; part = as; const r = was.apply(this, a); part = p; return r; };
    undo.push(() => { if (own) o[name] = was; else delete o[name]; });
  };
  const S = () => ctx.canvas.width * ctx.canvas.height;
  const seen = (m, x, y, w, h) => {
    const xs = [x, x + w].flatMap((X) => [y, y + h].map((Y) => m.a * X + m.c * Y + m.e)), ys = [x, x + w].flatMap((X) => [y, y + h].map((Y) => m.b * X + m.d * Y + m.f));
    const cut = (v, top) => Math.max(0, Math.min(top, v));
    const box = (cut(Math.max(...xs), ctx.canvas.width) - cut(Math.min(...xs), ctx.canvas.width)) * (cut(Math.max(...ys), ctx.canvas.height) - cut(Math.min(...ys), ctx.canvas.height));
    return Math.min(box, Math.abs(w * h * (m.a * m.d - m.b * m.c)));
  };
  const C = CanvasRenderingContext2D.prototype;
  const { drawImage, fillRect } = C;
  wrap(g.sea, 'draw', 'sea');
  wrap(g.land, 'draw', 'land');
  wrap(g.effects, 'drawSurface', 'foam');
  wrap(g.effects, 'drawAir', 'smoke and shot');
  wrap(g.effects, 'drawGlow', 'lights');
  wrap(g.fireworks, 'drawLow', 'wrecks');
  wrap(g.fireworks, 'drawLights', 'lights');
  wrap(g.fireworks, 'drawHigh', 'fire smoke');
  for (const v of g.views) { wrap(v, 'draw', 'ships'); wrap(v, 'drawShadow', 'shadows'); wrap(v, 'drawLight', 'lights'); }
  C.drawImage = function (...a) {
    const q = T(part), [x, y, w, h] = a.length > 5 ? a.slice(5) : [a[1], a[2], a[3] ?? a[0].width, a[4] ?? a[0].height];
    q.stamps++;
    q.area += seen(this.getTransform(), x, y, w, h) / S();
    return drawImage.apply(this, a);
  };
  C.fillRect = function (x, y, w, h) {
    const q = T(part);
    q.squares++;
    q.area += seen(this.getTransform(), x, y, w, h) / S();
    return fillRect.call(this, x, y, w, h);
  };
  once();
  C.drawImage = drawImage;
  C.fillRect = fillRect;
  while (undo.length) undo.pop()();
  // Then the time of each part, flushing the picture between them.
  const time = (o, name, as) => {
    if (!o) return;
    const was = o[name], own = Object.hasOwn(o, name);
    o[name] = function (...a) { flush(); const t = performance.now(); const r = was.apply(this, a); flush(); T(as).ms += performance.now() - t; return r; };
    undo.push(() => { if (own) o[name] = was; else delete o[name]; });
  };
  time(g.sea, 'draw', 'sea');
  time(g.land, 'draw', 'land');
  time(g.effects, 'drawSurface', 'foam');
  time(g.effects, 'drawAir', 'smoke and shot');
  time(g.fireworks, 'drawLow', 'wrecks');
  time(g.fireworks, 'drawLights', 'lights');
  time(g.fireworks, 'drawHigh', 'fire smoke');
  for (const v of g.views) time(v, 'draw', 'ships');
  for (let k = 0; k < 4; k++) once();
  for (const q of Object.values(tally)) q.ms /= 4;
  while (undo.length) undo.pop()();
  // And the whole of it, left alone.
  const ask = [], paint = [];
  for (let k = 0; k < draws; k++) {
    flush();
    const t0 = performance.now();
    once();
    const t1 = performance.now();
    flush();
    ask.push(t1 - t0);
    paint.push(performance.now() - t1);
  }
  const mid = (l) => l.sort((p, q) => p - q)[l.length >> 1];
  const m = 24 * scale;
  const inSight = g.ships.filter((s) => { const p = g.rig.toScreen(s.x, s.y); return s.alive && p.x > -m && p.y > -m && p.x < g.rig.w + m && p.y < g.rig.h + m; }).length;
  return { ask: mid(ask), paint: mid(paint), tally, inSight };
}

/** In the page: sail on `frames` frames with a pixel of art `d` of the screen's, everything a frame does; the rules' share of it, the page's and the picture's. */
function watch([d, frames]) {
  const g = window.shipshape;
  const scale = (d * 5.5) / g.pixelRatio;
  const out = { frame: [], rules: 0 };
  const { combat } = g;
  const update = combat.update.bind(combat);
  combat.update = (...a) => { const t = performance.now(); update(...a); out.rules += performance.now() - t; };
  for (let k = 0; k < frames; k++) {
    g.running = true;
    if (g.phase === 'planning') g.endPlanning();
    Object.assign(g.rig, { manual: true, follow: null, zoomHeld: 0, x: 0, y: 0, scale, goal: { x: 0, y: 0, scale } });
    g.perf.frames = 0;
    if (g.phase === 'executing') g.sailed += 1 / 60;
    const t = performance.now();
    g.frame(1 / 60);
    const asked = performance.now();
    g.ctx.getImageData(0, 0, 1, 1);
    out.frame.push([asked - t, performance.now() - asked]);
  }
  delete combat.update;
  const mean = (k) => out.frame.reduce((n, q) => n + q[k], 0) / frames;
  return { ask: mean(0), paint: mean(1), rules: out.rules / frames };
}

server.listen(0, '127.0.0.1', async () => {
  let failed = false;
  const browser = await chromium.launch();
  try {
    const page = await browser.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }).then((c) => c.newPage());
    page.on('pageerror', (e) => { failed = true; console.error(`The page failed: ${e.message}`); });
    await page.addInitScript(still);
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.shipshape);
    await page.evaluate(async () => {
      const { designOf, fit } = await import('/js/shipyard.js');
      window.lineShip = fit(designOf('line'));
    });
    await page.evaluate(muster, night);
    for (const [until, name] of MOMENTS) {
      console.log(`\n${name}, ${until} s: ${JSON.stringify(await page.evaluate(sail, until))}`);
      if (slow > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slow });
      console.log('  pixel  ships    ask  paint  stamps squares  cover');
      for (const d of STEPS) {
        const r = await page.evaluate(draw, [d, DRAWS]);
        const sum = (k) => Object.values(r.tally).reduce((n, q) => n + q[k], 0);
        const row = (of, a, b, q) => `  ${of} ${a.padStart(6)} ${b.padStart(6)} ${String(q.stamps).padStart(7)} ${String(q.squares).padStart(7)} ${q.area.toFixed(1).padStart(6)}`;
        console.log(row(`${d.toFixed(2).padStart(5)} ${String(r.inSight).padStart(6)}`, r.ask.toFixed(1), r.paint.toFixed(1), { stamps: sum('stamps'), squares: sum('squares'), area: sum('area') }));
        if (parts) for (const [k, q] of Object.entries(r.tally).sort((a, b) => b[1].ms - a[1].ms)) console.log(row(`${k.padStart(12)}`, q.ms.toFixed(1), '', q));
        if (shots) {
          fs.mkdirSync(shots, { recursive: true });
          const url = await page.evaluate(() => window.shipshape.canvas.toDataURL());
          fs.writeFileSync(path.join(shots, `${until}s-${d.toFixed(2)}.png`), Buffer.from(url.split(',')[1], 'base64'));
        }
      }
      console.log('  sailing, a frame   ask  rules  paint');
      for (const d of WATCHED) {
        const r = await page.evaluate(watch, [d, FRAMES]);
        console.log(`  ${d.toFixed(2).padStart(14)} ${r.ask.toFixed(1).padStart(8)} ${r.rules.toFixed(1).padStart(6)} ${r.paint.toFixed(1).padStart(6)}`);
      }
      if (slow > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 1 });
    }
  } catch (e) {
    failed = true;
    console.error(e.message);
  }
  await browser.close();
  server.close();
  process.exitCode = failed ? 1 : 0;
});
