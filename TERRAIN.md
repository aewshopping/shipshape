# Terrain: how land is drawn

The principles for drawing land in Shipshape: islands, coasts, shoals and whatever kinds come later (a temperate
coast, an Arctic one, a volcanic island). They were learned building the tropic island in `lab/live/` with the
owner, picture by picture. The plan for how land *sails* (grounding, line of fire, the AI's way round a coast) is in
`PLANS/terrain.md`. This file is about how it looks and how it's made, so that a new kind of terrain fits the game
without starting again. **Making a new map, or a new kind of terrain for one? Begin with `GUIDES/map-types.md`**: what to ask the owner,
the steps, the traps and the checks. This file is only its drawing.

Read `CLAUDE.md`'s **Pixel art, baked once** first: the land follows the same rules as the ships.

In the game the land is painted by `js/land.js` (the tropic islands and the shoals, on every map but **Deep sea**)
from the chart and rocks in `js/chart.js`, which the rules sail and shoot by; its colours are ramps in `palette.js`, so
night is moonlit for free. `lab/live/` is the playground it was made in: a
copy of the painter with the rock styles that were tried, dummy ships and a HUD of timings.

---

## 1. The one idea: a chart underneath

Everything comes from one headless grid of **height** (above the water, negative below it), a cell a world unit,
read anywhere by blending the four nearest cells (`Chart.at`). It's made from noise and a few swells of the bank,
warped so the coast isn't round, as a recipe from the island's chart code says (`islandRecipe`): every island is a code, so
the painter reads the recipe's seeds (`recipe.paint`), never a fixed one, for anything that differs island to island.
It lives in the rules (`chart.js`, a `Survey`'s `chart`), with the rocks standing in the sea (`rocks`: where they
stand, how big and how high); the painter draws from the same chart and the same rocks, and the rules sail and shoot
by them. **What a captain sees is where his keel will touch.** Never draw a coast, a shoal or
a rock that the chart doesn't have: anything solid goes in `chart.js` first, and the painter only gives it a
picture. What stands up from the land (the beach, the trees, a rock) has a height for shot there too (`top`).

Other fields beside it are coarser and only for the look: how wet the ground is (where the jungle grows), where the
coral lies. Everything is placed by `hash` on a world grid, so the same map comes out the same every time, with
nothing stored but the chart.

## 2. Three layers, as the sea is drawn

The game's sea works because it is **calm in the large and crisp only in the small**: soft bands of colour blended at
their edges, like the soundings on a chart, with a few pixel crests over them. Land is drawn the same way.

1. **The ground: soft.** One picture of the whole map, a texel a world unit, laid smooth under everything. Colours
   are flat bands of a ramp, blended only at their edges (`band`, `EDGE` 0.3), then blurred a texel (`soften`) so it
   shows no steps when stretched. No speckle, no dither, no noise in it: per-pixel noise in a stretched picture
   reads as dirt.
2. **Accents: crisp.** A few pixels each, on the art grid, snapped to the screen's pixels (`pen`): the surf, the
   breakers, ripples, tufts of grass, shells, white water round rocks. Each is placed by hash on a world grid, as
   the sea's crests are, and drawn one path a colour, filled once.
3. **Things with height: a little from the south.** Trees, palms, bushes, rocks. Each is a sprite standing on its
   foot, its top raised `ISO` (0.35) of its height up the screen, its south face showing, drawn nearest last (by
   foot). **Only things that stand up are tilted.** The ground (sand, grass, rock, the sea bed) is strictly top-down.

**Areas of a material** that need detail of their own (bare rock) are painted once into one picture at the art's own
pixels (5.5 a world unit), crisp, and stamped over the ground. They aren't stretched up from a texel picture.

## 3. Colour

* Every material has **its own ramp** (in `palette.js`, read through `LAND` in `land.js`), dark to light, 3 to 6
  steps, in the bright, slightly warm style of the game's palette. No half-transparent pixels and no outlines.
* **Don't blend one material into another.** Rock is rock and grass is grass: where they meet, the picture changes
  from one to the other cleanly, a pixel at a time along a ragged edge. Rock faded into grass, or grass growing in
  the rock's joints, looked muddy. The one blend that works is water over the bottom (below).
* **Grey isn't neutral.** Flat cold grey looked stark and lifeless against the tropic greens; a warm grey looked
  dull. What worked was a rock with colour of its own (the granite's pink-grey) and the colours of what it's made of
  in its accents.
* Tones come in **whole steps of a ramp**. Dither (a checkerboard of two tones) only along the narrow edge where
  two bands meet, as the sea's patches blend. A tone that falls halfway everywhere turns a whole area into a
  checkerboard and looks grey and noisy.
* **No blotches.** A patch of another colour must have standing on it what makes it that colour: trees all over the dark green of a wood, stones on
  a white patch, reeds on a reed bed, both cut from the same noise at the same place, so neither runs on without the other. Ground with nothing on it is one
  quiet colour, and near the water that's sand: spits, bars, islets and the back of any beach. The owner turned down patches of green and brown blending
  over bare ground, which look like camouflage. The country's variety begins where its plants do (`behindBeach`, `variety` in `mediterranean.js`), its
  patches drawing in to nothing there rather than fading out.
* Night is the same art under the moonlit palette: anything baked from `LAND`/`RAMPS` is rebaked on `relight`.

## 4. Water over the land

* **Shallow water is the bottom seen through the sea** (`water`): the shoal water's colour mixed with the bottom's
  (sand, weed, coral), banded by depth like the soundings, more opaque the shallower. Even the shallowest shows no
  more than `SEEN` (0.3) of the bottom's own colour, so it reads as pale sea-green water, never as beach: a shoal
  with no land must not look like a sandbank above water. Deep water is left clear, so
  the game's own sea, with its patches and swell, shows through. Each band still means a depth: the steps fall at
  the three draughts (`DRAUGHT`), so each line on the bank is where a class of ship takes the ground. Soft ground may look as
  different as you like (mud, wet sand, dry sand), but it all behaves the same (the owner's choice): a ship on it is stuck fast. While a
  captain plots, the line for the ship in hand is also drawn over it, a faint dashed gold (`drawSoundings`), a chart's
  pencilled sounding rather than pixel art.
* **The surf** is a thin broken line of white dashes running up the beach and drawing back, with a paler line
  lagging it. A thick band of surf looked heavy: keep it thin.
* **Breakers** come and go in broken lengths along the outer bank; **ripples** grow, glint and fade in the shallows,
  only close in, where a pixel of art is at least a screen pixel.
* **White water rings** each rock in the sea.
* **Water passes behind whatever stands, and stays off the land.** Surf, breakers, ripples and rings all stop a pixel short of
  the picture of any rock, tree or block: a tall thing stands up the screen over the water behind it. And a ring round a rock
  close inshore is drawn only where there's water under it. The marks move, and lie a little off the point each is
  kept at, so each is tested at **the very pixel it's drawn on, at every step of its swing** (`wetAt`, `SURF`), not at
  its point. `node lab/surf-check.cjs` looks at every one of them.

## 5. Things with height

* **Sizes go by the men**: a sailor is 1.5 units, 5 × 8 pixels of art. A jungle crown is 6–10 units across, a palm
  crown 6–7, a bush 2–2.5; a frigate is 34 units long. The table is in `PLANS/terrain.md`.
* **The sun stands to the north-west** (`SX`, `SY` = −0.6, −0.8, as the game's `SUN`). Things are lit on that side,
  dark on the far side.
* **A shadow is the shape of what throws it**, laid flat on the ground away from the sun, `CAST` (0.45) of the
  thing's height long, multiplied over whatever it falls on (`#a9b0d2`), only where there's ground. A round tree
  throws a round shadow; a palm throws its fronds, narrow, tapering and jagged with the ground between them, on the
  thin line of its trunk. A blob under a palm reads as the wrong tree.
* **Less is more.** Every first density was too thick: the jungle was halved so its floor shows between the crowns;
  tufts of grass are sparse; only a few rocks. Cracks in the grass read as scratches: there are none.

## 6. Rock, and what didn't work

**Don't raise mountains.** A heightfield seen from above, however it was shaded, read wrongly: contour rings,
terraces like wedding cakes, faceted stars radiating from a summit, cliffs as picket fences, a crag field of
blocks. The owner turned all of them down. High ground is drawn flat, as a stretch of rock, and only small things
(boulders, skerries) stand up. (One kind of high ground is passed: a long **bluff**, only its face steep, the land behind it sloping gently back, and the ground on top never lifted up the picture. `bluffArt.js` paints it, `lab/heights.html`
shows it, and `PLANS/heights.md` says why it's so. Flat round tops with a face all about them were turned down.
A second kind, a **mountain** (`Mountain` in `bluffs.js`, painted by `mountainArt.js`), is Gibraltar's Rock: one mass, from a ring round its `foot` and a `crest` line across it, with the ground stretched between them as a sheet would hang.
That smooth shape is only for the rules and to start from: drawn as it is, however it's shaded, it's a dollop of ice cream (the owner's words), so rain is run down it first (`worn`: streams that gather and cut, loose earth that creeps), which gives it real ridges, gullies and spurs.
That ground is then seen as the houses are, from the south and high up, so what's steep shows its face (`LIFT`), lit from the left in a few flat tones. It's the one thing drawn lifted up the picture, as there's only land to the north of it to hide.
**It grows out of the land**: its foot is as ragged as the weather made it, the green of the low ground runs up the gullies between its ridges, and right at the foot it's the land's own ground that's seen. There's never a line round it, nor a fringe of bushes to hide one.
Its rock is left whole, in a few plain tones, warm in the sun with slate in the shade (the `slab` ramp): slabs and crags cut into it were drawn too, and grey, and the owner chose this. **Its sunny side is one broad face** (`FACE`), running straight down from the crest the rain left it, with only streaks of a
second tone where its gullies were: the first time they were real gullies, each with a dark flank, all the way up, and the owner said the real mountain has none. They're left only at its foot, for the green to climb. Its dark side needs none of this, as in the shade its gullies are only streaks already. Its trees (`woodsOf`, `WOODS`) stand loosely on the lower part of that sunny slope, thickest in what's left of its gullies and fewer the higher up; the crest and the dark side are bare (the owner's). The low ground before it, out to the town, the road and the beach, has as many as its foot has: left nearly bare, it looked denuded beside it. Each is planted where its ground is seen, up the picture by its height, and the map's foliage thins or thickens them.
Before it the owner turned down: one with no sharp crest; one all spurs and ribs, with a tail at the north; and four of a smooth shape, with the bluffs' beds and lips run round it, with green on it, or in great planes. What they taught: lips and beds that run along a slope are contour lines, however they're broken; ribs all of a size are a fish's bones, so some of it
rises faster than the rest; lime in its palest tones is snow; and tones that hang on small differences come out as blotches and rings, so the shaded side goes by the broad lie of it.)

**Draw the rock by its nature**, with the sea's principles:

* **Granite** (the chosen look): pale pink-grey, worn into low whalebacks, each swell lit on its sunward side as the
  sea's swell is (the slope of a slow noise toward the sun, in whole tones); soft bands of tone over it; speckled
  with its crystals, a pixel each (dark mica, pink feldspar, white quartz); split by two sets of long straight joints
  at right angles, a dark pixel with a lit one on the far wall; a little dull lichen. A clean edge to the grass, no
  rim light and no shadow.
* Also made, and liked less: **lava** (black basalt, ropes across smooth flows lit on their crests, rough clinker
  between, rust where weathered); **strata** (beds of sandstone in ochre, cream and red, stepped and jointed).

* **Granite at the shore** (`granite.js`): the same granite in low steps, wet and dark at the rim, blocks in heaps toward the water, low wet rocks and stacks off it. Each step is a shape filled from one patch, never a picture of its own.
* **Red sandstone** (the Barbary Coast's, `desert.js`): bare red rubble, flat, with broken blocks standing on it in heaps, each a leaning
  prism with a cracked, sunlit top and two darker sides. A few big ones in the thick of a heap and small ones lying about: evenly strewn
  they looked like huts, and coursed beds like brickwork.

**Shapes that read as man-made, not as rock**, and must be avoided: regular cells (Voronoi plates read as crazy
paving, a grid of joints as bathroom tiles), zigzags, concentric rings, contour lines, a round blob of a region. Use
**straight runs that kink** (`coarse`: noise blended straight across squares) for an edge that breaks as rock breaks,
and noise warped by noise for anything that flows.

**Blur reads as fog.** A soft grey disc on the ground picture under a rock area made it look misty. Paint the area
crisp, at the art's pixels, or not at all.

**Dunes** are soft ground, never raised: a slow sawtooth across the wind, up in light and down in shade, bent by noise so the
ridges wind and fork, in patches with flat sand between (`dunes`). Wind ripples, a few pixels each, are left for close in.

## 7. Less detail further out

Drawn back, the land must lose its detail as the ships do, or it turns to mush (a pixel of crystal smaller than a
screen pixel), shimmers as the glass moves, and costs time for nothing. The zoom settles on whole steps
(`settleScale`): a pixel of art one, two or three screen pixels close in, a half, a third and so on further out, the
same steps the ships are drawn at. Each kind of detail has a step below which it gives way to a plainer form, and
**every part of the land gives way at the same steps, in the same order**, so no part is crisp while its
neighbour is soft:

| Screen pixels to a pixel of art | What's drawn |
| --- | --- |
| 2 and more | everything: tufts and flowers in the grass, shells on the sand, the surf, breakers and ripples live, the granite crisp with its crystals, lichen and joints, the trees and rocks |
| 1 to 2 | the same without the tufts, flowers and shells |
| a quarter to 1 | the ripples left off; the surf and breakers painted still into the tiles (and below about a third, none); the granite as a plainer picture at half the art's pixels (its whalebacks and bands only), smoothed as the trees are |
| below about a seventh (`FAR_SPRITES`) | the trees, rocks and granite left off. The glass doesn't go so far: they used to go at a quarter, which a desktop's reaches, and the ground without its trees was all blotches |

So **every crisp thing needs a plain form for further out**, and the soft ground must carry each material's own
colour, so that what's seen between the trees, or before a tile is painted, still reads as the same island: a forest dark green, the heights
pink-grey, the reef pale. Don't fall back from a crisp picture straight to a blur while the things around it are
still crisp: blur beside crisp reads as fog.

## 8. Performance

* **Made once, when the battle is set up**: the chart, the ground picture, the sprite sheets, the list of every tree
  and rock (bucketed by where it stands, nearest last in each bucket), the points along the coast. Nothing is made
  in response to scrolling. The tropic island takes about 1.5 s on a desktop.
* **Tiles a zoom.** What doesn't move (ground, rock, shadows, trees, tufts) is painted into 256-pixel tiles of the
  screen at the scale the glass settles on: the same whole steps the ships are drawn at, so each step has one set,
  crisp at whole steps and smoothed below one (`TileCache`). A frame stamps a few dozen tiles however much land is
  in sight: the whole island costs about 1 ms a frame, against 5.5 ms drawn live. Paint at most a few ms of tiles a
  frame; a tile still missing has its ground drawn live in its place, so nothing is ever blank. Open sea gets no
  tile. Canvases are recycled, never cast off.
* **A mainland is painted a square at a time**, those nearest the glass first, between frames, and only as far as the map's edge and a
  little beyond (`groundSquares`, `BEYOND`): about 1.5 s in all on a desktop, but what's in sight first. A tile waits till its squares are done.
  A square with no beach nor shallows in it is painted at half the fineness: it's soft ground, so it can't be told from the other, and takes a quarter of the work and the memory. Not a marsh, though: its creeks went woolly.
* **What's never seen isn't painted.** Under a town that covers it there's one colour to a lot, and no field, hedge nor tree.
* **Keep what's painted packed** (`packed.js`). A picture of few colours holds in a sixth of its canvas or less, and unpacks into a tile in a millisecond or two.
* **What repeats is nearly free; what's worked out point by point is dear.** The open sea is one tile laid over and over. So is a mainland's ground behind the strip near the
  shore (`back` in its look), and its rock is one patch of rubble cut to each outcrop's shape (`path`). Work out afresh only what must follow the shore: the shallows, the beach
  and a strip behind it. A patch must meet at its edges (`ring`), be soft where the ground is soft, and be too big to be seen twice. The pattern is in `GUIDES/map-types.md`, section 1.
* **Far out, less** (section 7): plainer forms are also cheaper, and below a quarter the tiles hold only the soft
  ground.
* **The moving water** (surf, breakers, ripples, rings) is drawn afresh each frame, and costs most where the most shore is in sight and it's still live: one screen
  pixel to a pixel of art (about 1 ms on a desktop). Marks side by side go down as one bar (`pen`'s `n`), and below two screen pixels only one in `THIN` is drawn.
  Its points are kept packed (`pointGrid`), 12 to 28 bytes each: a heavy map has 200,000 of them, and as an object apiece they came to 30 MB.

## 9. How to make a new kind of terrain

(The drawing alone. All the steps, from the owner's brief to the checks, are in `GUIDES/map-types.md`.)

1. **In the lab first.** Copy `lab/live/` (an older copy of the painter, with one fixed island, on the real game sea, camera, palette and pixels, a dozen dummy ships firing
   with 46 men each, and a HUD of the time each layer takes). Build there; check the frame time with the whole map in
   sight and close in, on a desktop and a phone-sized window.
2. **Show pictures, three at a time.** When the look isn't settled, make three different approaches and show them
   side by side at the usual framing and close in, so the owner can choose. Expect to throw most of them away.
3. **Start from the chart** (in `chart.js`, with whatever is solid), then the soft ground, then the water's marks, then the things with height, then any
   areas of material, checking each against sections 2 to 7, at every zoom step.
4. **Give it its own ramps** in `palette.js` (`DAY`, named in `land.js`'s `NAMES`), and keep its materials apart.
5. **Write down what was learned** here, in the right section, and what the owner turned down, so the next agent
   doesn't try it again.
