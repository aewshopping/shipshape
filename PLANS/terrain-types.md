# New terrain: the chart-maker's guide

For an agent adding a new type of terrain, or changing one: another look for the land (a temperate or an Arctic coast,
mud flats), another shape of it (an atoll, a strait), another thing to run into (a wreck, a kelp bed). Read `CLAUDE.md`
first (the ground rules, and its **Terrain** note), then this.

1. How terrain is made, and which file decides what
2. What to settle with the owner first, and which kind of job yours is
3. Building it, step by step
4. Traps: what still assumes a tropic island
5. The trials: visual and behavioural checks, and how to run them
6. Why it is this way
7. Decisions taken and ideas dropped, so they aren't proposed again without new reason

Two files go with it. **`TERRAIN.md` says how land is drawn**: read it before you draw any. **`PLANS/terrain.md` is the plan and
the record**: what's built, what's next, and what each step taught. This one says what to ask, what to do and what to
check. Figures aren't copied here, as they go stale: they're in `js/config.js` and at the head of `js/chart.js`.

---

## 1. How terrain is made

```
chart code + kind  →  recipe (chart.js)  →  Survey: heights, rocks, fields  →  Island, Archipelago     what it does
                                                       └──────────────────→  buildMap, Land (land.js)    how it looks
```

* **A chart code is a number, and makes the same land in every browser.** A player may type an old one to fight on it again.
* **A recipe is a short list of choices**: swells of the ground, how ragged the coast is, how thick the rocks, the painter's seeds.
  `CLASSIC` in `chart.js` is one written out, and `lab/cay.js` another.
* **The rules and the painter read the same survey**, so what a captain sees is where his keel will touch. Never draw
  anything solid that isn't in the chart, and never put anything in the chart that isn't drawn.
* **The rules only ask the land questions** (height, depth, bottom, what stands there). Combat, boats, rafts, the plotted course,
  deployment and the computer's captains all ask the same ones. Answer them rightly and new terrain works everywhere.
* **Units:** a world unit is 5.5 pixels of art, a frigate is 34 long, a sailor about 1 by 1.5. Heights and depths are in the
  chart's own scale (0 at the waterline, the draughts in `DRAUGHT`), not in units. How high things stand, for shot, is in units.

What each part of it drives:

| What | Decided by | Drives |
| --- | --- | --- |
| Height above the water | the recipe's swells (`heightOf`) | The coast; the beach, and the solid ground behind it (`TERRAIN.grassFrom`) that no hull enters |
| Depth below it | the same | Which ships ground, by class (`DRAUGHT`); the painted bands and the gold line; the computer's sea room and way round |
| The bottom, `bottom()` | coral, and a skerry's foot | `sand` holds a ship, `rock` holds and holes her (`GROUND`). There are only these two |
| Rocks | `rocks`, by `kind` | `awash` lies under a keel; any other is a wall to a hull. Its `hgt` stops shot |
| How high it stands, `top()` | the height there (`TERRAIN.beach`, `wood`) | What shot clears; whether gun captains can see past it (`screened`) |
| What's struck, `ground()` | the same | Only what flies up (`CLODS`, `DUST` in `effects.js`) |
| Where it lies | the kind (`KINDS`) and `layLand` | What's between the fleets, and whether there's a way through |
| `paint` seeds, ramps, sprites | the recipe and `land.js` | Looks only |

---

## 2. Before you start

### Ask the owner for what's missing

Both **how it looks** and **how it behaves** must be settled with the owner before you write any code. Go through this list. Take
what you can from the request, from the game and from what such places are really like, propose the rest, and send it all in one
go, as the brief below.

| | What you need to know |
| --- | --- |
| **Looks** | What place it is, with a real one or a picture to go by if there is one |
| | Its colours, and what it must not be mistaken for (another ground, or open water) |
| | Its shape and size, set against a frigate or the island we have |
| | How it meets the sea: a beach, a cliff, a marsh, ice, nothing above water at all |
| | What stands on it, if anything: trees, buildings, a wreck |
| | The water round it: clear or murky, surf or still, weed |
| | What marks it out at a glance: one thing no other terrain has |
| **Behaviour** | What it's for: the choice it gives a captain that he hasn't got now |
| | **Whether it behaves just like something we have** (sand, rock, the beach, the jungle), and is only a new look for it |
| | Which ships it stops: every one, only the deeper ones, or none |
| | What it does to a ship that touches it: holds her, holes her, stops her like a wall, or only slows her |
| | How she gets off, and whether another ship can help |
| | Whether it stops shot, and how high: over a boat, over a gun, over a ship's side |
| | Anything it does that no terrain does now: moves, burns, hides, shelters from the wind |
| | How the computer's captains should treat it: keep off, or make use of it |
| **Where** | Whether it's a new choice on the battle page, a look for the maps there are, or mixed in among them |
| | How much of it there is, and whether it may lie between the fleets or in their zones |
| | Whether maps already drawn from old chart codes may change |

* **Fill in the brief yourself, and let the owner correct it.** One line from the owner ("add mud flats") is enough to
  begin. Look up what such places are like, fill in the whole brief as you'd build it, and mark the few points you're least sure of.
* **Always put these four to the owner**, even if the request seems to answer them, because a wrong guess wastes the most work:
  does it behave like something we have; can a ship cross it; does it stop shot; where does the player choose it.
* **Take nothing as new behaviour unless the owner says so.** A new name is usually a new look: mud and sand look different and behave
  the same. If you think a difference would make a better game, offer it as a question, not in the build.
* **Don't ask what you can settle yourself**: noise scales, seeds, ramps' exact colours, how it looks at night or far out. Choose, and say so at the end.
* **Get a yes to its looks and its behaviour before you build.** Those are the owner's to decide, not yours.
* If two things asked for can't both be had (see **What the model can't do**, in section 4), say so now.

The brief to send, short enough to read on a phone:

> **Mud flats.** Wide, low banks at a river's mouth, grey-brown, bare of trees.
> **Looks:** as long as the island, but barely above the water. Murky, still water round them, no surf. Bold feature: winding creeks
> shining across the mud.
> **Behaviour:** just as sand. A ship that touches is held, not holed, and works herself off. Lies too low to stop shot.
> **For the captain:** a big thing to go round, with no cover behind it.
> **Where:** a fifth map on the battle page, **Mud flats**. Old charts stay as they are.
> **Not sure:** may a gunboat cross the edges at any point? I'd let her, as over any bank.
> Shall I go ahead, or what would you change?

### Which kind of job is it?

Take the lowest row that will do, and if it's one of the last three, tell the owner before you start.

| Job | Examples | What it takes |
| --- | --- | --- |
| **A new look** | Mud for sand, a temperate or Arctic coast, another rock | Ramps, ground, sprites and accents in `land.js`. No rule changes. The first one must also teach the painter that there's more than one look (section 3, step 6) |
| **A new shape of what we have** | An atoll, a long spit, a cluster of cays | A recipe-maker of its own in `chart.js`: swells, and a run of numbers of its own |
| **A new map** | Shoals and one big reef; a strait | The above, a new kind in `KINDS`, how it's laid (`layLand`), its place on the battle page |
| **A new thing to strike** | A wreck, a beacon, an ice floe at anchor | A new `kind` of rock: where it stands, how high, wall or under the keel; its picture; its checks |
| **A new behaviour** | Kelp that slows a ship, a bank that shifts, a wind shadow | Rules for both sides, the computer, the planner's warning, `README.md`. Follow `CLAUDE.md`'s ground rules; the picture comes last |
| **A coast** | Land along a whole side of the map | The biggest: longer than any chart today. `PLANS/terrain.md` says how it was meant to be charted |

A battery ashore is none of these. It has a side and a crew, so it's a force, like a ship (`PLANS/terrain.md`).

Terrain that behaves in a new way needs **a reason to sail near it as well as a reason to keep off**. If you can't say in a sentence
what a captain would do differently because it's there, it's a new look for something we have: tell the owner so.

---

## 3. Building it, step by step

Start once the owner has answered what you had to ask (section 2).

1. **Take the fingerprints.** Run the chart check (section 5) for each kind, and keep what it prints. If you'll touch any rule, take
   `node lab/ship-check.mjs --seeded > before.txt` too (both outside the repository).
2. **Show the owner two or three pictures, before any fine work**, unless the owner has said just how it's to look. Work in a copy of
   `lab/live/` (serve the folder and open `lab/live/index.html`), which has the game's sea, dummy ships and a readout of the time taken.
   It draws one fixed island from its own older copy of the painter, so it's for trying looks: what's chosen is written into `js/land.js`.
   Make them really different, and show each at the usual framing and close in, with a ship beside it. Expect most to be thrown away.
3. **Write its recipe in `chart.js`** (nothing to do for a new look alone). Start from the maker nearest it: `islandRecipe` for land,
   `shoalRecipe` for what lies under water. Then:
   * draw every choice from **a run of its own**, `streamOf(code, 'mud:shape')`, never from a run that's already used, nor `Math.random`;
   * use only sums, products, `Math.sqrt` and `hash` to decide a shape. `Math.exp`, `Math.sin` and `Math.hypot` may differ between browsers in the last digit;
   * check what comes out (its land, its span, any gap a ship must pass) and draw again if it won't do, with a limit to the tries.
4. **Lay it.** Every ship must have a way through but round a piece on the map's edge. Keep it clear of the zones, or of the ships
   in them, as `placeIsles` and `placeShoals` do, and lay it by a run of its own so nothing already laid moves.
5. **Say what it does**, by answering the land's questions in `Island` (section 1). If it behaves as sand, leave the
   rules alone. If it's truly new, its numbers go in `config.js`, `Archipelago` must answer any new question too, and the computer must know of it.
6. **Paint it in `js/land.js`**, by `TERRAIN.md`: the soft ground (`groundAt`), then the water over it (`water`), the crisp accents (`drawWater`,
   `drawTufts`), the things with height (`spritesOf`, and where they stand in `buildMap`), then any area of rock.
   * Its colours are ramps of its own in `DAY` (`palette.js`), named in `land.js`'s `NAMES`. Night then comes free.
   * **There's only one look so far, written straight into those functions.** For a second, give the recipe a field that names its look
     (`look: 'mud'`; none means the tropics, so old recipes needn't change), and have each of those functions take its ramps, sprites and accents from a table
     by that name. Don't write a second painter beside the first.
   * What a ball throws up is in `effects.js` (`CLODS`, `DUST`), by the name `ground()` gives.
7. **Put it where the player chooses it**: `KINDS` and `recipesOf` (`chart.js`), `MAP_NAMES` (`game.js`), `LANDS` (`muster.js`). Read
   `GUIDES/interface-design.md`: the strip of maps already holds the four answers it may have, so a fifth means another control, which is the owner's
   to approve.
8. **Teach the rest of the game about it**, where it needs telling:
   * `ai.js` and `navigate.js` keep every ship off whatever is in the chart by itself. They need work only for a new behaviour;
   * the planner's warning (`setPlan` in `overlay.js`) turns gold wherever she'd touch or ground. A new way to come to harm must show there too;
   * the condition panel's words (`deckView.js`) and the turn's tally (`game.js`), if a ship can now be in a state she couldn't before;
   * `README.md`: the battle settings and **The island**, only what a player needs. `CLAUDE.md`: its **Terrain** note.
9. **Sail onto it**, on `lab/grounding.html`: put a small piece of it in `lab/cay.js` for the purpose, and try a deep, a middling and a shallow ship at it, fast and gently.
10. **Go down the checks** in section 5, looking at it in the real game, on a phone's screen (390×664 and 360×640) too.
11. **Compare the fingerprints.** Every kind of map you didn't mean to change must be the same as before, and so must every hull.
12. **Put right whatever fails**, then run the checks again: a fix often upsets another check. Change a check only if it's
    wrong, and say that you did.
13. **Write down what you learned**: how to draw it in `TERRAIN.md`, what it taught and what's left in `PLANS/terrain.md`, and what the owner decided or turned
    down in section 7 here.
14. **Tell the owner it's ready**: a picture at the usual framing and one far out, a line on how it behaves and what a captain should
    do about it, a chart code to try it on, what you chose for yourself, and *only* the checks you couldn't put right or
    couldn't make: what's wrong, what you tried, and what you'd suggest. Don't go through the ones that passed.

---

## 4. Traps

**Things that go wrong without an error**

* **A third name from `bottom()` loses the ship.** `GROUND.brake` and `GROUND.least` know only `sand` and `rock`; with `'mud'` her speed and
  place come out as `NaN` and she vanishes. For a new look, let `bottom()` go on saying `sand`, and tell the looks apart by the recipe. `ground()` is safe
  to add to: only the effects read it, and they fall back to sand.
* **Two maps share a picture if their survey's `key` is the same.** The key is the version, code, kind and tag (`surveysOf`). If the look
  can change without any of those, it must join the key, or the last battle's land is drawn.
* **The trees and rocks are painted once for all islands** (`spritesOf`). A second look needs a set of its own, dropped by `onRelight` like the first.
* **`mostAt` must never be less than `heightOf`.** It's the quick test that skips open sea. Add a term to one and you must add it to the other,
  or pieces of the land go missing, or the check of a channel passes when it's blocked.
* **A recipe must have every field**, used or not: a missing `paint` seed or `awash` gives a map of nonsense. No rocks is `count: 0` for the
  skerries and a `coral` of 2 for both.
* **Everything high is jungle.** `top()` and `ground()` go by height alone: any land above `TERRAIN.woodFrom` stops shot at the trees'
  height and throws up leaves. Bare land, a marsh or a village needs an answer of its own.
* **Any rock that isn't `awash` is drawn as a skerry**, and is a wall. A new `kind` needs its sprite in `buildMap` and its place in `bottom()`.
* **The chart's highest ground becomes granite** if it's high enough (`mountainSite`, `cragAt`): one patch an island, whatever it's meant to be.
* **Water ramps are darkened for night by name** (`DIM` in `palette.js`). A new one that isn't listed there glows.
* **One number drawn from an old run moves everything after it**, on every old chart. Hence a run of its own for each feature.
* **Chart from the code, not from what's on the page.** The size of the squadrons changes the zones, so a piece laid clear of one battle's
  may find no room in another's. It must then be left out, not forced in.

**Limits**

| Limit | Where | Matters when |
| --- | --- | --- |
| How far one chart may span | `SPAN_MAX`, `chart.js` | The land is longer than the largest island: charting costs time by its area |
| The land an island may have | `LAND`, `FORMS`, `chart.js` | It's a different size: give it a form of its own |
| The open sea begins at one depth | `OPEN`, `chart.js` | Something must be seen or felt deeper than the deepest ship draws |
| The painted tiles, shared by all the land in sight | `TILES_KEPT`, `land.js` | There's much more land than now: a phone allows little canvas |
| Milliseconds a frame for painting tiles | `PAINT_MS`, `land.js` | Its picture is slow to stamp: it fills in late as the glass moves |
| Four answers to a strip of buttons | `GUIDES/interface-design.md` | Another map is offered |

**What the model can't do**

* **The land stands still.** The charts, the fields and the painted tiles are made once. Tides, drifting ice or a shifting bank
  would have to be ships' business (like a raft), or a line that moves over a bank that doesn't.
* **One height at each point.** No arches, no overhanging cliffs, nothing to sail under.
* **Rocks are ellipses**, all lying the same way. A long wreck or a jetty is a row of them, or a new shape to test hulls against.
* **It has no side, crew or guns.** Whatever fights is a force.
* **It never hides a ship.** Anything that would (fog, tall cliffs in front of a ship) goes against a standing decision (section 7), so ask first.

---

## 5. The trials

Every new terrain, or change to one, goes through all of these. Put right what fails, and tell the owner only of what you
can't (steps 12 and 14). The mark says where to look.

* ***chart***: the chart check below decides it, over many codes. Never judge by one code: try at least a dozen by eye and more by the check.
* ***script***: `node lab/ship-check.mjs`, whose B18 checks every hull against banks of its own and the first island (`surveyOf()`). To
  try your terrain, change that for a chart of yours while you run it.
* ***bench***: `lab/grounding.html`, by hand.
* ***game***: the game itself, on a chart code you've set. The second script below takes its picture at each step of the glass.

**The chart check.** Save it outside the repository and run it from the repository's folder, once for each kind, all at once: `node charts.mjs shoals 12`. It
prints a fingerprint of the charts, the time the slowest took, and any battle that begins aground or where a ship of the line can't
reach the enemy or the edge. (Add your own kind's name to try it.)

```js
const js = (f) => import(`${process.cwd()}/js/${f}.js`);
const [{ surveysOf, layLand }, { streamOf }, { DRAUGHT }, { deployZones, layDefault, afloat }, { designOf, shipOptions }, { Ship }, { pilotOf }] =
  await Promise.all(['chart', 'util', 'config', 'fleet', 'shipyard', 'ship', 'navigate'].map(js));
const [kind = 'island', codes = 12] = process.argv.slice(2);
let print = 0, slowest = 0;
const amiss = [];
const add = (v) => { print = (Math.imul(print, 31) + Math.round(v * 1e6)) | 0; };
for (let code = 1; code <= codes; code++) {
  const t = performance.now(), surveys = surveysOf(code, kind);
  for (const s of surveys) { s.chart.v.forEach(add); for (const r of s.rocks) { add(r.x); add(r.y); add(r.n); } }
  slowest = Math.max(slowest, performance.now() - t);
  if (surveys.some((s) => !s.chart.v.every(Number.isFinite))) amiss.push(`${code}: a height that isn't a number`);
  const run = streamOf(code, 'place');
  const ships = ['player', 'enemy'].map((team, i) => new Ship({ name: team, team, x: 0, y: 0, heading: 0, idBase: 200 * i, ...shipOptions(designOf('line')) }));
  const zones = deployZones(run() * Math.PI * 2, ships.map((s) => [s]));
  for (const s of ships) layDefault([s], zones[s.team]);
  const land = layLand(code, kind, Object.values(zones), run, ships);
  if (!land) { amiss.push(`${code}: no land found room`); continue; }
  const pilot = pilotOf(land, DRAUGHT.deep), [a, b] = ships;
  if (!ships.every((s) => afloat(s, land))) amiss.push(`${code}: a ship begins aground`);
  if (pilot.toward(b, a.x, a.y) === null) amiss.push(`${code}: no way to the enemy`);
  if (pilot.toEdge(a.x, a.y) === null) amiss.push(`${code}: no way to the edge`);
}
console.log(kind, (print >>> 0).toString(16), `slowest ${Math.round(slowest)} ms`, amiss.join('; ') || 'all sound');
```

**Its picture in the game**, at each step of the glass (`TERRAIN.md`, section 7). Serve the folder (`python3 -m http.server 8123`), then run this with Node:

```js
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 900, height: 640 } });
  page.on('pageerror', (e) => console.log('The page failed:', e.message));
  await page.goto('http://localhost:8123/');
  await page.waitForFunction(() => window.shipshape);
  await page.evaluate(() => {
    Object.assign(shipshape.settings, { terrain: 'island', chart: { code: 48213, kept: true }, weather: 'day' }); // or 'night'
    shipshape.start('one');
  });
  for (const px of [2, 1, 0.5, 0.2]) { // screen pixels to a pixel of art
    await page.evaluate((px) => {
      const { rig, island } = shipshape, isle = island.isles?.[0] ?? island, B = isle.bounds;
      const at = { x: isle.dx + (B.minX + B.maxX) / 2, y: isle.dy + (B.minY + B.maxY) / 2, scale: px * 5.5 };
      Object.assign(rig, at, { follow: null, manual: true, goal: { ...at } });
    }, px);
    await page.waitForTimeout(1500);
    await page.waitForFunction(() => !shipshape.land.busy);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `land-${px}.png` });
  }
  await browser.close();
})();
```

### Visual

| | Check | Where |
| --- | --- | --- |
| V1 | It's known for what it is at a glance, and can't be mistaken for any other terrain | game |
| V2 | Shoal water still reads as water, and dry land as dry, wherever they meet | game |
| V3 | What's drawn is what's struck: a ship touches just where the shore, the rock or her own gold line is painted | bench |
| V4 | The water's bands step at the three draughts, and can be told apart over this bottom | game |
| V5 | It holds together at every step of the glass, giving up its detail in the order `TERRAIN.md` sets, with no part crisp beside a blurred one | game |
| V6 | Far out, with every sprite gone, it's still known by the colours of its ground | game |
| V7 | Nothing in it reads as man-made that isn't: no grids, rings, zigzags, contour lines or round blobs | game |
| V8 | Its materials keep to their own ramps and meet cleanly, with no muddy mixing, half-transparent pixels or outlines | game |
| V9 | It's lit from the upper left; shadows fall down and to the right, in the shape of what throws them | game |
| V10 | Things stand to scale by a sailor and a frigate, and only things that stand up are tilted | game |
| V11 | No line of surf, ripple or foam runs over a rock or anything standing | game |
| V12 | By night it's moonlit with the rest, the water dark enough for ships to stand out | game |
| V13 | Ships, their shadows, the course ring, the arcs and the gold line all show clearly over it | game |
| V14 | A dozen codes look like a dozen different places, none of them broken or cut off at an edge | game |
| V15 | A ball or a hull striking it throws up its own stuff, not another's | bench, game |

### Behavioural

| | Check | Where |
| --- | --- | --- |
| B1 | Every map and hull that wasn't meant to change is exactly as before | chart, and script with `--seeded` |
| B2 | The same code gives the same land, twice running and in another browser | chart; step 3's rule for the rest |
| B3 | Every battle begins with every ship afloat, for one ship a side and for sixteen | chart (change its squadrons); game |
| B4 | A ship of the line can reach the enemy and the map's edge | chart |
| B5 | Charting takes no longer than the maps we have, and a frame no longer with all of it in sight; the game never stalls as it begins | chart; game |
| B6 | Each class of ship is stopped at its own line and no other, at any speed, and never climbs past the shore | bench, script |
| B7 | She's held, holed or stopped as the owner said, and no differently from anything it's meant to behave like | bench |
| B8 | Aground she lies exactly where she is, whoever shoves or tows her, and can always work off | bench, script |
| B9 | No ship is left wedged, or shaking, between two pieces of it | bench |
| B10 | Shot stops on it or flies over as its height says, and gun captains hold their fire when it's in the way | game |
| B11 | The plotted course turns gold wherever it would harm her: nobody comes to grief on it unwarned | bench |
| B12 | The computer's ships keep off it, find their way round it and work off it, and duels there end as often as on open sea | game; duels, below |
| B13 | Boats pull round it, rafts fetch up on it, and fleets in line follow their flagship past it | game |
| B14 | It can be chosen, is still chosen after the page is reloaded, its code can be typed again, and the report names it | game |
| B15 | Nothing on the battle page moves as it's chosen, and it fits at 360×640 | game |

**Duels.** `lab/ship-duels.mjs` fights on open sea. For B12, take a copy of it: give each duel a code and a kind, lay the land with `layLand` as the chart
check does, set `combat.land`, and pass it to `planEnemyMove` as `island`. Set the length of battles and the share undecided beside the figures in
`CLAUDE.md` (**Testing**), which were taken in the same way.

---

## 6. Why it is this way

* **One chart for rules and picture**, because a captain who strikes something he couldn't see feels cheated, and no second
  copy can drift out of true.
* **A smooth depth, but three draughts**, so that each painted line means one thing: a ship of this class grounds here.
* **Two bottoms, held or holed**, because that's the only difference a player acts on. He keeps off both, and off rock by more.
* **A code, not a saved map**, so a battle can be fought again or passed to a friend with five figures.
* **A run of numbers for each feature**, so the next thing added never spoils the maps people know.
* **Made once at the start, never as the ships sail**, because making land in mid-battle stutters a phone and eats its memory.
* **The rules know nothing of how many islands there are**, so a map can grow without a rule changing.

---

## 7. Decisions

**Standing**

* **Mud and sand look different and behave the same.** All soft ground, wet or dry, holds a ship alike: stuck is stuck. A new soft ground is a new look.
* Land never hides a ship. It stops only shot and hulls.
* A ship aground stays exactly where she is until ordered to turn or make sail, and always gets off in the end by working round. Lightening
  her does nothing, and nobody can shove or tow her off.
* A ship's draught is her class's, always.
* A ship filled while aground settles on the bottom and fights on.
* Every map has shoals but **Deep sea**, and there's deep water between them for a ship of the line. Land may lie across the map's
  edge, with no way round that side.
* The gold line shows only the ship in hand's own depth, only while plotting.
* Bare rock is flat granite, with a clean edge to the grass.
* Batteries ashore are forces, not terrain.

**Dropped**

| Idea | Why |
| --- | --- |
| Mud that holds a ship harder than sand | The owner's call: if a ship is stuck, she's stuck |
| Raised mountains, terraces and cliffs seen from above | Never read rightly, however they were shaded (`TERRAIN.md`, section 6) |
| Lava and beds of sandstone for the island's rock | Made, and liked less than granite. They may suit another place |
| Heaving guns over to float off | No player could tell how many it would take, and it moved her painted line |
| Ships stuck for good | Being aground should be a trouble, not the end of the battle |
| A coast made as the ships sail along it | Stutters a phone |
| The crisp picture blending into a blur | Reads as fog |

**Parked** (more in `PLANS/terrain.md`, **What's next**)

* **More climates**, temperate or Arctic: whether the code picks one or the player does isn't settled. Ask.
* A lee shore and a strait; fixed things such as a wreck or a beacon.
* The computer using shoals against a deeper enemy.
* Kedging, tides, a wind shadow under high land.
