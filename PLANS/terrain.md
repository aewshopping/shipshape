# Terrain: islands, coasts and shoals

A plan, partly built: the tropic island is in the game (`land.js` paints it, `chart.js` is the rules' chart), with a
hard shore and solid rocks, striking it like a ram, shot stopped by what stands higher than the ball, line of fire,
the AI's step 1 (sea room and the second look), boats pulling round it and the plotted course turning gold where
she'd touch, and every island made from a chart code (its shape, cays and rocks random, the same code the same
island and field). A chart may be read as one island or as a sea of three to five smaller ones (**A sea of
islands**), every map has the same edge, off which a ship escapes (**Where the map ends**), and the computer's
captains find their way round the land (the navigation field, **Step 2** below). The shallows are built too: three
draught classes, grounding on sand and rock, settling on the bottom, the computer's fields by draught, shoals in open
water (banks and broken bars lying one way), and the planner's sounding line. (To make a new map, or a new type of terrain for one, follow `GUIDES/map-types.md`.) Not yet: the bottom as a layer
of its own, the computer using shoals against a deeper enemy, kedging and towing, the wind in the way round, coasts
and the other map kinds (see **What's next**, at the end of the order of work).

**Settled by the owner:** land never hides a ship (everything afloat stays in sight; land stops only shot and hulls),
and grounding should be recoverable in principle, how readily depending on the way she's got off and the kind of
ship she is.

The pictures come from `lab/terrain.html` (serve the folder and open it): the game's own sea,
palette, frigates and men, with land drawn the way this plan proposes.

## The one idea underneath: a chart

Everything rests on one headless object, a **chart** (`chart.js`, in the rules layer): a grid of **depth** (height
above the water, negative below it) at a cell every half to one world unit, read anywhere by blending the four
nearest cells. Beside it is a coarser grid of **what the bottom is**: sand, rock or coral. It's made from the
battle's **chart code** (built: see *Charts from a seed* below), so both captains, a battle fought again and a Node
simulation all get the same sea: the code becomes a recipe, and the recipe is drawn with the same kind of layered
noise `sea.js` already uses for the lie of the sea. Every new grid or feature in this plan is another part of the
recipe, drawn from a stream of its own, never from `Math.random`.

The rules ask the chart only a few questions: how deep is it here, what's the bottom, is there land between these
two points, and which way is deeper water (its gradient). The painter reads the same grid to draw. So what a captain
sees is what his keel will find.

---

## 1. How it looks

### Three layers, as the sea is drawn

The sea works because it's calm in the large, with soft bands of colour blended at their edges ("like the soundings
on a chart"), and crisp only in the small, with a few pixel crests. The land is drawn the same way:

1. **The ground.** A soft picture, a texel a world unit, laid smooth under everything like the sea's lie: sand, grass,
   fields, rock, and the sea bottom seen through shallow water. Its colours are flat bands of a ramp, blended only at
   their edges (`band`, `EDGE`), then blurred a texel or so (`soften`) so it shows no steps when stretched. There's
   no per-pixel speckle or dither in it, which is what made the first try's sand look wrong.
2. **Crisp accents on it.** A few pixels each, on the art grid: the surf and breakers, ripples in the shallows, tufts
   and flowers in the grass, shells on the sand, furrows in the ploughland, the white water round rocks, and the
   cliffs' faces. They're placed by hash on a world grid, as the crests are, so they need no storage.
3. **Things with height, seen a little from the south** (`ISO` 0.35: a unit of height is drawn a third of a unit up
   the screen). Trees, palms, firs, bushes and hedges, boulders and skerries, houses, the church, the jetty and the
   wreck. (A battery ashore would be drawn the same way, but it isn't terrain: see *Batteries are forces, not
   terrain* below.) Each is a sprite standing on its foot, its top raised by its height, its south faces showing, its
   shadow cast short, down and to the right, multiplied over whatever it falls on. They're drawn nearest-last (by
   foot), with the men, before the ships.

Ground substrate (sand, grass, fields, the sea bed) stays strictly top-down. Only what stands up is tilted.

**Shallow water is the bottom seen through the sea.** Where it's deep the ground is clear and the game's own sea
shows, patches, swell and all. As it shoals, the bottom comes up through it: pale sand, dark weed and coral heads,
dark rock. It's mixed into the shoal water's colour, banded by depth like the soundings and more opaque the shallower,
until at the beach it's sand under a skin of water. Clear tropic water shows the bottom from deeper (`clear` 0.36)
than the murky Channel (0.22). Each band still means a depth, so a captain can read where he'll ground.

**Cliffs** are faces of banded stone standing up from the water, drawn on the land's side of the coast. The water
then ends exactly where the chart says it does, so what you see is where you hit. The turf at the lip is lit and the
toe is in white water.

**Sizes** go by the men: a sailor is 8 pixels of art, about 1.5 world units, so a unit is about 1.2 m.

| Thing | World units | Pixels of art | Against a sailor |
| --- | --- | --- | --- |
| Sailor | 1.5 tall | 5 × 8 | 1 |
| Jungle tree or oak crown | 6–10 across, 8–11 high | 33–55 across | 4–7 sailors across |
| Palm | crown 6–7 across, 9–12 high | 33–40 | |
| Fir | 4–5 across | 22–28 | |
| Hedge bush | 2–2.5 | 11–14 | |
| Cottage | 7–8 × 5 | 40 × 28 | |
| Church | 15 × 7, tower 10 high | 80 × 40 | |
| Battery (a force, not terrain) | 24 square | 130 | about two-thirds of a frigate's length |
| Jetty | 14 × 2.4 | 77 × 13 | |
| Frigate | 34 × 9.6 | 187 × 53 | |

**Far out**, below `MEN_AT`, where the men become dots, only the ground is drawn. Its forests are painted the
canopy's colour and its rocks grey, so a whole island still reads, and the trees, surf and tufts are dropped.

**By night** it's the same art in the moonlit palette: the ground is repainted and the sheets rebaked through
`onRelight`.

### The pictures

* **A. A tropic cay**: coral and weed under clear water, surf and breakers, palms, jungle, a crag.
* **B. A cliffed Channel coast**: stone cliffs, a sandy cove with shingle, fields in hedges, woods, and fixed
  structures (a village with its church, a jetty, a battery on the headland).
* **C. Shoals in open water**: a sandbank awash with a wreck on it, and skerries with white water round them.
* **Far out**, and **A by night**.

These could be two climates of one painter, tropic and temperate, chosen per battle, with C's hazards in either.
The climate would be a field of the recipe (drawn from the code, or chosen on the Muster screen and joining it), read
by the painter and by the bottom layer (coral only in the tropics).

### When each part is made

A map is **a chart code** (since then with the player's own changes to the map in it, `atlas.js`), which makes a recipe (`islandRecipe`): a list of features, among them a few fixed structures
(say a village, a church and a jetty, each a kind, position and heading). The structures are features like any
other: placed by a stream of their own (`streamOf(code, 'works')`) where the recipe's land suits them (a church on
rising ground, a jetty in a bay), and checked with the rest of the recipe, so a poor place redraws from the
same stream. A hand-made map is simply a recipe written out, as `CLASSIC` is. Everything else is generated from the
recipe when the battle is set up. Nothing is generated in response to scrolling.

**When the battle is set up** (the island's chart takes 20 to 90 ms today; since the Muster screen already shows the
next battle's code, the chart could be made there, or in a Worker if a phone needs it):

1. **The chart.** Heights and the bottom for the whole map, from the recipe. The fixed structures are stamped into it:
   a church is land, a jetty is a thin hard obstacle, a harbour can be dredged. The rules need all of it at once:
   grounding, line of fire, the AI's navigation fields and the deployment zones' checks can't wait for the player
   to scroll somewhere. The map's square (1,600 units a side, **Where the map ends**) at a cell every half unit is
   10.2 million numbers, about 41 MB as floats, or 20 MB as 16-bit (`Int16Array`, a tenth of a fathom a step); a
   sea with land only in parts could keep it in tiles, as today's survey keeps only the island's own box.
2. **The ground.** One soft picture of the whole map, a texel a world unit: 2.6 million texels, about 10 MB, painted
   once. It's what makes the "soft like the sea" approach cheap. A picture this coarse covers a whole map, which the
   first try's crisp chunks could never do.
3. **The scatter.** A list of every tree, bush, rock and building: where it stands and which sprite it uses. They're
   placed by hash from the recipe's painting seeds (`recipe.paint`), or, for anything solid, by the rules' own
   stream, and kept clear of the fixed structures and of each other. Tens of thousands of small
   records, a few MB at most, bucketed into a coarse grid so a frame finds those on the screen quickly.
4. **The shoreline points** for the surf, each with its normal, worked out once along the coast.

**Painted once, for every map:** the sprite sheets. There are a few variants each of tree, palm, fir, bush, rock and
building, painted at first need like the ships' looks, each in one light, since the land never turns to the sun.
That's a fraction of a second and a few MB, like the crew sheet. (Built for the island's: `spritesOf` in `land.js`
keeps them from one island to the next; only the ground, scatter and tiles are made again for a new code.)

**Each frame** draws:

* the ground picture, with one or two stretched `drawImage`s, like the sea's patterns;
* the surf and the accents on the screen, as the crests are: a few hundred small `fillRect`s;
* the sprites on the screen: shadows first (multiplied), then the sprites by foot. A wooded coast at the usual
  framing is a few hundred to a thousand stamps.

While the captains plan, the game draws at `IDLE_FPS`, so this costs little. If stamping a dense forest proves too
slow on a phone while the ships sail, the frame can composite the sprites under each screen-sized patch of land into
a cached canvas (kept in a small least-recently-used cache through `canvasOf`/`retire`) and stamp that. That cache
would be built as the view needs it, but it's an optimisation, not where the land comes from.

So: **the coastline, shallows, ground and scatter are made in full at the start of a battle; the crisp detail isn't
a stored picture at all, but positions stamped from shared sheets as they come into view.** Budget: about 35–45 MB
for a map covered edge to edge (chart, ground, scatter, sheets), well under what the first plan needed. Nothing is
painted while the battle runs except by choice (the forest cache), and nothing waits on scrolling.

### How far the glass may look

* The map is the **sea the ships can reach**, inside the map's edge, plus a margin of land. Today the glass may look
  150 units past the action (`camera.#hold`); it would also be held to the chart's bounds: the navigable water and
  about a third of a screen of land beyond it, and never far past the edge. You can always see a shore you might be
  driven onto, never a screen of solid jungle.
* The deployment zones lie in open water, with a passage between them, and from each to the map's edge, for every
  hull's draught, checked by flood fill when the map is made. The code lays out the zones too (`game.placing`), so
  this check belongs to the code: a layout that fails tries the next draw of the placing stream, never `Math.random`,
  and the same code still always ends at the same field. As the squadrons set the zones' size, the check runs with
  them, after the recipe.
* Map kinds on the Muster screen: **none**, **an island** and **islands** (built: the Island button turns through
  them, **A sea of islands**), then **shoals** (C), **a lee shore**, **a strait**. Each kind is a recipe-maker (its
  own list of features), and the kind goes with the code, as any player choice does: the same number is a different
  map as each kind, and the report names both (it could be written `S-48213`, a strait, should the code need to say
  so).

### Where the map ends

**Built**, as below: `MAP` and `edgeGap` in `config.js`, `Combat.#clearAway` and `#atEdge`, `game.#drawEdge`, the AI's
`keepOff` and its run for the edge, `placeIsland` inside it. The escape zones behind each deployment zone are gone:
the edge is the only way out.

* **Every map has the same edge: a square of open water and land, the same size whatever the map** (`MAP` in
  `config.js`, 1600 units a side), centred on the battle and big enough for the largest squadrons' deployment zones
  with sea room behind them. An open sea, a sea dotted with islands and a coast all get the same one, so there's one
  rule to play, draw and teach the AI. The chart never runs past it: an island is laid inside it, and a coast runs off
  it at both ends, so the land never has to stop in mid-coast. (A coast made as the ships sail along it, a stretch at
  a time, was turned down: making land mid-battle stutters a phone and eats its canvas memory.)
* **Sailing off it is escape, whichever edge, and the only escape.** A ship whose middle crosses the edge at sea gets
  clear away and leaves the battle, on the terms the escape zones had: no line holding her, no enemy on her deck,
  none of her people crossing between ships or on another deck (a boat of hers already away pulls on where it was sent, and
  a boat making for her turns back). Until she may go, she's held at the edge. Either side may go off any edge, the
  enemy's end of the map too. Boats and rafts stop at it. Shot that flies past it is simply lost.
* **It's drawn, on sea and land alike.** Nothing that decides a battle may be invisible: the edge is a clear line
  (dark beneath, pale over it, dashed), named **Escape** just inside each edge in sight, and everything beyond it lies
  faded away into the dark, so it can't be mistaken for sea to fight in.
* **The AI knows it.** A computer ship still fighting keeps well off it; one that can neither fight nor board, or a
  peaceable ship fleeing, makes for the nearest edge. Who gets away is then mostly a matter of who is faster, so the
  chases aren't tuned.
* **Distance costs nothing.** Within the edge, as on the open sea before it, the rules answer "deep water" anywhere
  off the chart without looking anything up, and whatever's off the screen isn't drawn. A map with many islands costs
  what lies inside it (the land's pictures, within the budget above, handed back as islands go out of sight; the
  time to make the chart; a coarse index of which island is near a point), never how far a ship sails.

### A sea of islands

**Built.** The first map kind besides one island: the Muster screen's Island button turns from open sea to
**Island** to **Islands** (`settings.terrain`: false, `island`, `islands`; `KINDS` in `chart.js`), and the chart
code is read as that kind (`recipesOf(code, kind)`). The same number is a different map as each kind, and the report
names both.

* **Each island its own recipe.** A sea has three to five islands (`ISLES`, from the code's `isles` stream), each made
  by the one island-maker (`islandRecipe`) in a smaller form (`FORMS.isle`: about a third to half the reach of a lone
  island, fewer cays) from runs of its own (`isle1:shape`...). (Since `CHART_VERSION` 5, three to five islets as well,
  `FORMS.islet`, half that size again.) The lone island draws from the runs it always did, so
  every code made before keeps its island bit for bit (checked against 300 codes and `CLASSIC`), and no
  `CHART_VERSION` was needed.
* **Each charted on its own.** An island is charted in its own fitted frame (19 ms on median, 69 at most), so a sea
  costs what its land does, never the sea between: the map's square is never charted whole. `surveysOf(code, kind)`
  keeps the last two charts made.
* **Laid by the code.** `placeIsles` lays the first beside the battle as a lone island is, and scatters the rest
  from the code's `place` stream: near the fighting first, then further out, each clear of every deployment zone and
  with `PASSAGE` (70 units) of open water to the next. (At first inside the map's edge; since `CHART_VERSION` 5 one
  may lie across it, the owner's call: no way round that side makes it more interesting.) One with no room is left
  out, the same way every time. With hard shores only, open water round every island means there's always a way
  through; the flood-fill passage check is still wanted once shoals and draught come.
* **The rules see one land.** An `Archipelago` holds an `Island` for each and answers every question an `Island` does
  (`height`, `top`, `ground`, `screened`, `touches`, `clearance`, `far`), asking only those near, so combat, boarding,
  boats, rafts, the plotted course and the AI work unchanged. A sim step costs no more than on open sea.
* **Painted island by island.** `Land` draws each island in its own frame, made at first need and kept while in
  play; their tiles share one pool, so the canvas memory a phone allows (`TILES_KEPT`) holds for the whole sea.
* **What it showed.** Battles among islands run longer, and about 1 duel in 7 between computer captains is still
  undecided after 60 turns, both ships whole with an island between them: a captain that looks one turn ahead can't
  find its way round. That was the navigation field's work, now built (**Step 2**): about 1 duel in 18 now, as on
  open sea.

---

## 2. How it sails

### What a collision looks like

Each ship gets a **draught** (`draught` on the hull in `HULLS`, in the chart's depth units). A ship of the line draws
the most, then the frigate and fluyt, the brig and sloop, the galley and gunboat, and least of all the rowing boat. It
was to **grow as she floods** and **shrink as guns and spars go over the side**, so heaving the guns over got her off.
(Superseded: as built, her draught is her class's, always, and she gets off by working round; see below.)

Every sim step, the chart is sampled under a few points of her keel and outline: stem, forefoot, middle, quarters and
stern. That's a few grid lookups a ship. In open water one lookup of a coarse "nothing shallower than X here" cell
rejects her at once, like `hullsApart` does for pairs, so a fleet in open water costs nothing.

* **Touching bottom** (depth under a point < her draught) is grounding.
* **Land** (height above the water) is a hull she can never enter. `#keepApart` pushes her out along the chart's
  gradient, the same shortest push `parted` uses between hulls, before the ships are drawn.

### Consequences: soft ground, rock

| Bottom | What happens | Damage | Getting off |
| --- | --- | --- | --- |
| **Soft ground**: sand or mud, wet or dry. They look different and behave the same | She's brought up within half a length and is **aground**. She lies exactly there, and nobody can shove or tow her. | A little, and only if she struck hard (a strained seam: a small leak). | Order her round toward deeper water: she warps her head round and creeps off, the more slowly the further on she is. |
| **Rock under her keel**: coral, rocks awash, a skerry's foot | Stopped short, as if she had rammed a hull that never gives, and aground there. | Holed below the waterline where she struck, by how fast she was going. | As soft ground, but slower, and she's filling while she does it. |
| **A skerry's face, or the solid land behind the beach** | A wall: she loses her way into it and is put back off it. | A skerry holes her as rock does; the land only strains her seams. | Nothing to get off: she swings her head round and sails away. |

**Where the bottom comes from.** The bottom's kind is a layer of the recipe, drawn from a stream of its own
(`streamOf(code, 'bottom')`): coral and sand under a tropic island's shallows, rock round the
skerries. Shoals out in open water (a sandbank awash, a bar across a bay) are features drawn from their own stream
too, so they never move a code's coast. Both are a new version of the chart (the shoals came as `CHART_VERSION` 2 to
5): a code made before keeps its island, and a typed code with no version reads as the first. A code promises the
same chart, not the same rules: once ships draw water, an old island's shallows ground them too, as a frigate's new
rule would change any battle.

(The table is as built; what follows is the first design. To the rules the bottom is `sand` or `rock` and nothing else: mud is `sand`
with a look of its own, at the owner's call. She always gets off by working round, never by lightening: see **The shallows, as
settled with the owner**.)

Aground is a state (`ship.aground = { depth, bottom }`: how far her draught exceeds the water there). She gets off
when the water under her keel is deeper than her draught again. That can happen in three ways:

* **She lightens** (guns over the side, the hold pumped out). (Not built: see the draught classes below.)
* **She's kedged off.** This would be a new crew duty, `kedge`, near the swabbers'. Hands carry an anchor out in a
  boat and heave her off on the capstan, a unit at a time. It reuses `#assign`, `Boat` and the pose sheet.
* **She's towed** by one of her own side's boats (transfers already launch them).

Without tides, that's enough to make running aground a real and recoverable disaster.

### The shallows, as settled with the owner

* **Depth is smooth; draughts come in three classes.** The chart is already a smooth height, and below the waterline
  that height is the depth: every island has a sloping bank, 30 to 120 units from the beach to open water. Grounding
  compares the depth under a few points of her keel with her draught each step: the same lookup whether the depths
  are smooth or stepped, skipped in open water by the island's box. What a smooth gradient would cost is
  legibility, so the hulls draw water in three classes: **shallow** (rowing boat, gunboat, galley), **middling**
  (sloop, brig, trawler, fluyt: built flat for shoal waters) and **deep** (frigate, ship of the line), and the shallows are painted in bands at
  those depths, so a band means "a ship of this class grounds here". **Built:** her draught is her class's, always
  (the owner's call: a lightened or flooding ship that grounded between the lines broke what the bands promise), so
  heaving guns never floats her off; her hold full, she settles inside that same line instead of sinking.
* **You stick on what's under your keel, and strike what stands above the water.** Sand under her keel, wet or dry,
  grounds her: she's brought up within half a length and lies there, not to be shifted,
  aground, hurt only if she struck hard. So she slides up onto a beach rather than crashing into it; the hard push
  at the waterline stays only as a backstop. Rock and coral under her keel (a reef, rocks awash, the rock shelving
  round a skerry) stop her short and hole her, and she hangs there until she's got off: no bouncing between rocks.
  What stands above the water (the land's edge, a skerry's face, later a cliff) is a wall: struck as a hull of
  endless weight, as today, she's stove in and loses her way into it, but with no bottom to hold her she's left free.
* **Getting off.** She can always warp her head round and work off toward deeper water, the more slowly the
  further on she's driven (and on rock). Lightening has nothing to do with it: her draught is her class's whatever
  she carries (a player couldn't tell how many guns would do it, nor read the bands if it moved her line). Kedging
  and towing are deferred (the owner: optional).
* **Settling on the bottom.** A ship whose hold fills inside her own line (at first the next line out, which let a ship of
  the line settle in what looked like open sea) settles on the bottom instead of sinking, and the water stops at
  full (full, so the player sees plainly what has happened). She can't move or turn. She isn't sunk or struck: every
  gun still fires (her deck is taken as flat and dry), she still counts for her side and fights on, and she can be
  boarded, taken or strike like any ship. Her people plug and pump, and pumped down to nine tenths (`GROUND.refloat`)
  she floats again at her own draught. Lying there she is a hull that never gives, in the way of every other ship.
* **Reading it.** The bands of the bank step at the three draughts, and while a captain plots, a faint dashed gold
  line marks the ship in hand's own line round every bank in sight (`drawSoundings`); the course turns the same gold
  where she'd ground.

### A new movement system? No: an extension

The ship model doesn't change. A plotted course is still `poseAt` (a speed and a turn over three seconds). The chart
only adds:

* **In `Ship.step`:** a grounding brake on her speed, the way `lashWay` brakes lashed ships (by bottom and by how far
  she's run onto it), and the turn rate zeroed once aground. Rock goes through the existing ram code with the land
  as the other party.
* **In `#keepApart`:** a push out of land, as between hulls.
* **In the plotting overlay:** the course and ghost are checked against the chart (`poseAt` sampled along the turn,
  as the AI's `track` already does). The ghost turns gold where she'd touch, with a lead-line mark ("by the mark,
  three"). The player is warned, never stopped: running her aground is his right.
* **In gunnery:** land blocks shot. A ball whose height falls below the chart's height strikes the land (a puff of
  sand, earth or stone, a new event). `bears` and the gun captains check that the line to the target is clear: a
  march along the chart, cached per pair per turn. It doesn't touch the ship model, but it's the single biggest
  tactical change: islands become cover.

Fleets need little. A follower in the flagship's wake goes where she went. Only `lineUp`/`approach` and `Line.snap`
must check that their station isn't on a shoal.

### How a computer ship finds her way round a coast

Today `planEnemyMove` looks one turn ahead: it scores 45 candidate commands over 12 samples of where each takes her.
Terrain fits that in two steps.

**Step 1: don't hit anything (enough for shoals and small islands).** Add a hazard term to the score, as is already
done for the map's edge (`keepOff`: `ENTER`/`STAY`):

* a huge penalty if any sample of `track(me, cmd)` grounds or touches land, and a smaller one for coming within a
  margin of it, scaled by her draught and speed;
* a **second look**: from where the move ends, can she still turn away next turn? Try three next-turn commands (hard
  over each way, straight) and penalise an end pose from which all of them ground. A ship at 25 units a second covers
  75 units a turn and can't turn on a sixpence: the trap is the move that's safe *this* turn and leaves her
  embayed on a lee shore.

This is cheap (a few hundred chart lookups a ship a turn) and fixes most of it.

**Step 2: find the way round (needed for big islands, straits and coasts).** A one-turn planner that scores moves by
straight-line distance to the enemy will press into a coast when he's behind an island. That's a local minimum.

The fix is a **navigation field**: a "distance as the ship sails" map from the target over the water. Run Dijkstra
(or fast marching for smoother distances) on a coarse grid, cells of 4–8 units: about 20,000–90,000 cells on a
battle map, some tens of milliseconds in JS. Water shallower than her draught, plus half her beam, counts as land.
Then:

* `evaluate`'s range terms (`d - ideal`, the "close the distance" pull) use the field's distance when land lies
  between, and straight-line distance when the line is clear, which keeps duels in open water exactly as today;
* running for the map's edge (`haven`: one field, from every point of the edge at once), a trawler's fishing ground
  and a boat's `#row` each read a field computed once per battle;
* fields are cached on the island's survey (`Survey`, by its code, as the sea-room field already is) per **draught
  class** (three or four), and per target per turn, so a 16-ship battle computes a handful, not dozens. The
  land-only parts depend on the code alone and could be made with the chart; so, since the code now sets the wind
  too, could the wind's cost (below), whenever the battle has a wind.

**Built** (`navigate.js`, `NAV` in `config.js`), and how it differs from the sketch above:

* **One field over the map, by battle.** `pilotOf(land)` makes a `Pilot` for each battle's land at first need: the
  whole square of the map (`MAP`) in squares of 8 units (200 by 200). As the code places the islands too, its land
  in the world's frame is the code's alone, but it's kept with the battle's land rather than the survey, being cheap:
  marking the foul squares takes a few ms, and each field about 4 ms on a desktop (Dijkstra with whole-number costs
  in a bucket queue, sixteen ways out of a square, so straight runs are overstated by about 2%). Fields from the
  last 32 places asked about are kept (80 KB each); one from the map's edge is made once.
* **Foul ground is the captains' sea room.** A square is foul within 36 units of land or rock: the 30 her seamanship
  keeps (`TERRAIN.near`) and a half beam. At first the way round ran 14 off the land, and a ship following it
  would stop where her seamanship forbade going nearer. Within 24 units beyond, a square costs up to twice its
  length, so the way round gives the land a wide berth rather than hugging the foul ground's edge. One class for
  now; per draught once there are draughts.
* **Used only where land lies across the line.** `sailingDistance` is the straight line wherever it's clear of land
  by 24 units (so open-sea duels reckon exactly as before), else the field's, never less than the straight line.
  `evaluate`'s range terms, the hunt for an unarmed enemy, closing to board and coming alongside a prize read it;
  the run for the edge, and a peaceable ship's lean toward it, read the edge's field (`sailToEdge`).
* **Coming round to the way.** The distance alone left a ship stopped with the way round astern of her: any way she
  gathered took her further off this turn, so she never got under way. With land between them (or out of range,
  phased in from 0.9 of it), she now counts each radian she ends off the way (down the field) and each unit of speed
  short of steerage way, as a ship lining up in a fleet does (`apartAsSailed`). And her seamanship counts it a
  trap (`TERRAIN.embay`) to lie without steerage way with the land close ahead of her stem, where she could only
  gather way toward it.
* **What it showed.** Among a sea of islands, undecided duels fell from about 1 in 6 to 1 in 18 (open sea: about
  1 in 14 in the same harness, two battered ships drifting out of range), and duels from 29 turns to 25; eight a
  side, from 60 turns (all undecided) to 40–50. Open-sea duels are unchanged within the noise. Planning a turn for
  16 ships costs no more than before.
* **Not yet.** The wind's cost (below), draught classes, and the boats' `#row` and a trawler's ground, which still
  only skirt the shore close to.

Later the cost of a cell can include the **wind**: beating to windward takes longer, so the cost is 1 / `windKept`
on that heading. That makes the AI seek sea room and fear a lee shore, which is the age of sail in one rule.

Two more things the AI must learn:

* **Cover:** `shotValue` already takes the target; adding the line-of-sight check means she'll prefer a spot where
  her broadside sees him and his doesn't see her.
* **Shallow draught as a weapon:** a gunboat or galley can lie in water a frigate can't enter. The field per draught
  makes this fall out naturally. Score "he can't reach me here" and the small ships will use the shoals the way they
  did in history.

---

## Lessons from the live test (`lab/live/`)

* **Tiles a zoom.** What doesn't move (ground, shadows, trees, rocks, tufts, the rocky ground) is painted into tiles of
  screen pixels at the zoom the glass settles on: the same whole steps the ships are drawn at, so each step has one
  set of tiles, crisp at whole steps and smoothed below one. A frame then stamps a few dozen tiles however much land
  is in sight (the whole island: about 1 ms a frame, against 5.5 ms drawing it all live). Below one screen pixel a
  pixel of art the surf is painted into the tiles too, still.
* **The surf lines may go.** The live surf, breakers and ripples are now the dearest thing on the screen close in
  (about 1.5 to 2 ms with a long shore in sight). Kept for now; if a phone needs the time, thin them or drop them
  first, before anything else.
* **No mountains.** A raised mountain (heightfields, facets, terraces, crags, cliffs) never looked right from above
  and was dropped. The heights are flat: grass and trees, or a flat stretch of bare rock in its own colours, not
  blended with the grass, drawn by the sea's principles (broad bands of tone dithered where they meet, pixel accents
  over them) and the nature of the rock. Granite was chosen (`lab/live/granite.png`): pink-grey whalebacks speckled
  with crystals, jointed, with a little lichen, changing cleanly to grass at its edge. Also tried: black ropy lava
  with clinker and rust, and stepped beds of sandstone.
* **Wave lines stop at rocks.** The surf, breakers and ripples skip any point within a rock's reach.

## Lessons from the hard edge in the game (`chart.js`)

* **Rocks can wedge a ship.** Between two awash rocks each pushes her a different way; summing the pushes at half
  weight lets her hang there, held, rather than shake. The reef plays as a rock garden, not a shoal, until shoals and
  grounding give it a bottom she can ground on.
* **Warping off is a stand-in.** A ship touching the shore may turn her head round at her slowest turning
  (`Ship.step`), so one stopped bow-on isn't stuck for good. Kedging (with grounding) should replace it, slower and
  costing hands.
* **The AI needs a graded penalty.** A flat penalty for touching made every move near the shore equally bad, and the
  computer froze against it. It now scores by the share of her keel that would touch, plus the least and the final
  sea room, and a second look for a move that leaves no way off. The navigation field (step 4 of the order of work,
  built) gets her round the island rather than just away from it.
* **The beach gives little cover.** The sand is wide and lower than a muzzle, and the jungle stands far inland, so
  shot crosses most of the shore. For cover worth sailing for, the island wants high ground nearer the water (a
  wooded point, a rocky headland), or the wood's height reaching closer to the beach.
* **The chart took a quarter of a second.** The first island's frame was fixed and far bigger than it. Fitted to each
  island (*Charts from a seed*), a chart now takes 20 to 90 ms, made at the start of the battle; spread it over
  frames, or make it while the Muster screen shows the code, if the pause shows on a phone.
* **A code makes a trouble replayable.** Any battle that goes wrong on an island (a ship wedged, the AI pressed
  into a bay) can be fought again by its code in the game, and headless in Node (`surveyOf(code)`), and balance can be
  measured over many codes rather than the one island. Check each rule against a spread of codes, not one.

---

## Charts from a seed: random islands that can be refought

Every island is made from one number, its **chart code**, so the same code always gives the same island, and a
battle can be refought or a code passed to a friend.

* **One number, one recipe.** The code seeds a small generator of its own (`seeded` in `util.js`), never
  `Math.random`, so the gunnery's dice and the chart never disturb each other. The generator doesn't draw the map; it
  writes a **recipe** (`recipeOf(code)` in `chart.js`), a short list of plain choices: the island's lobes (where,
  how big, how high, at what angle), its cays, how ragged its coast, how thick the rocks over the coral and how many
  skerries, and the seeds of its noise. `heightOf`, the rocks and the painter read the recipe, not constants. A
  recipe is easy to print, check and tweak; the first island is one recipe (`CLASSIC`), kept to prove the rest
  unchanged. (Built: a main swell, one to three headlands, up to two bays and up to three cays.)
* **A stream for each feature.** The shape, the rocks, the placing and (later) the shoals each draw from their own
  stream, seeded from the code and the feature's name (`streamOf(code, 'rocks')`). Adding a feature, or a choice
  within one, never changes what the others drew: code 48213 keeps its coast when shoals arrive.
* **A version.** The recipe carries the generator's `version`. A change that would alter old charts bumps it; the
  old recipe-maker is kept (or an old code is turned away plainly), never silently drawn as a different island.
  Should the code ever need to say so, it's written `2-48213`.
* **Player choices are part of the chart.** Size and rocks may later be chosen on the Muster screen instead of left
  to the seed; then they join the code (`48213-LM`), and the seed fills in whatever they left to chance.
* **Check every chart.** Not every seed makes a good island: each is checked (land not too small or too large,
  fitting the chart's bounds), and a poor one tries the next draw of its own stream, so a code still always ends
  at the same island.
* **Bounds follow the recipe.** The chart's frame is fitted to the island by sampling it every 4 units, with a
  margin for the shallows, the surf and the trees, and capped, since charting costs time by its area (built: 20 to
  90 ms, against a quarter of a second for the first island's fixed frame).
* **Caches by chart.** The chart, the rocks, the sea-room field and the painted map are kept by code (`surveyOf`,
  a `Survey` each), not as "the" island; the painted one's canvases are handed on to the next island, not cast off.
  Every grid this plan adds (the bottom) is kept on the survey the same way; the navigation fields, over the whole
  map in the world's frame and cheap, are kept with each battle's land (`pilotOf`).
* **The code fixes the battlefield.** The island, where it lies off the battle, and the bearing the fleets meet on
  all come from the code, so the same code is the same battle to refight. The gunnery and the crews stay truly
  random.
* **The code fixes the weather.** With a wind blowing (the Wind button), where it blows from and how hard come from
  the code's own `wind` stream (`windOf(code)`, built): the same code meets the same wind. Its **speed** is always 1
  for now (`WIND.speed`; the rigs' slowing, `RIGS`, is rated in that one wind, and `game.windSpeed` holds it, read by
  nothing yet). In future it could vary: a strength drawn from the same stream after the quarter, so no code's quarter
  moves (a new chart version, since it changes how the code's battles sail), or a Muster choice joining the code
  (`48213-W2`). A stronger wind would scale how much a ship's sail speed falls off into it and, with a lee shore, how
  hard it drives her onto it; a light one would favour the oared hulls. Whether a wind blows at all stays a setting,
  not part of the code. On the open sea, with no island and no code, the wind is still a roll.
* **Exact everywhere.** The noise hashes whole numbers, so it's exact in any browser. The lobes' falloff should
  avoid `Math.exp` and the like (which may differ in the last digit between browsers, and so, very rarely, flip a
  cell of the shore on another device): a polynomial is exact.
* **On the Muster screen**, with Island on: a row with the chart's code and a die. A new code is rolled for each
  battle unless the player types one; the die rolls a new one. The result screen names the battle's chart, so it
  can be refought.

### Room for more terrain

The rules ask the island only a few questions (`height`, `top`, `ground`, `screened`, `touches`), so new kinds of
terrain are new **layers**, each made from the recipe and its own stream: the height (today), the bottom's kind
(sand, rock, coral: with shoals and grounding), the depth against each hull's draught, cover (wood, cliffs), and
later a wind shadow, a current or a climate (tropic or temperate, read by the painter). The recipe can then hold a
list of **features** instead of one island (`island`, `cay`, `shoal`, `coast` on one edge, a channel), the chart's
height the highest of them: several islands or a coastline are then a recipe, not new code. Several islands are
built that way (**A sea of islands**), each charted apart; a coast, running off the map at both ends, will want
charting in tiles.

### The charts' own steps

1. The seeded generator, the recipe, and the island and rocks read from it; `CLASSIC` checked unchanged. (Built.)
2. The code on the Muster screen and the result screen, checked at 360×640. (Built.)
3. A list of features: several islands, each from its own runs, as a map kind (**A sea of islands**). (Built.)
4. Size and rocks as Muster choices, joining the code.
5. Layers beside the height (the bottom's kinds) and more features (shoals, a coast), with shoals and grounding.
   (Shoals built, as features of their own runs; the bottom is still worked out from the coral and the skerries, not
   a layer; no coast.)

## 3. Order of work

1. **The chart and the look** (mostly built). `chart.js` (built: generation from a chart code, sampling; not yet:
   the bottom), the ground picture, the sprite sheets and scatter, the surf and accents, the Island button and the
   chart's code on the Muster screen, and the map's edge (**Where the map ends**) (built). Still to do: fixed
   structures as features of the recipe, the camera's bounds. Land is a hard edge only (the push out), and the AI
   does step 1 (built).
2. **Land blocks shot** (built). Ball against land, `bears` and the AI's `shotValue` with line of sight.
3. **A sea of islands** (built). The recipe's list of features, as the Islands map kind.
4. **The navigation field** (built). One field over the map a place, kept with the battle's land; `evaluate`'s
   range terms going round land, and the run for the map's edge. Undecided duels among islands fell from about
   1 in 6 to 1 in 18. Per draught class since the shallows (`pilotOf(land, draught)`). Still to do: the wind's cost.
5. **Shoals and grounding** (built). Draught classes, grounding on sand and rock, walls above water, settling on the
   bottom, the computer's fields by draught and `workOff`, the lead-line warning on the plotted course, the banks
   painted in bands at the draughts, shoals in open water and the planner's sounding line (`DRAUGHT`, `GROUND`,
   `sounding`, `Combat.#ground`, `Ship.#onBottom`, `freedom`, `settled`, `fieldFor`, `pilotOf(land, draught)`,
   `shoalsOf`, `placeShoals`, `layLand`, `drawSoundings`; `CHART_VERSION` 4; see `CLAUDE.md`). As built, by the
   owner's calls along the way:
   * the rocks awash are under a keel, not walls (only the land's edge and the skerries are);
   * what holds her is how far onto the bottom she's driven along her whole keel, so a ship touching at her forefoot
     lies lightly;
   * **no ship lies fast**: she always warps round and creeps off toward deeper water, the more slowly the further on
     (and on rock), quicker on oars (a first cut where one driven well on couldn't move until lightened was turned
     down: a player couldn't know how many guns to heave, and swinging round already gave a way off);
   * **her draught is her class's, always**: heaving guns never lifts her and flooding never sinks her deeper, so
     each painted line means one thing; her hold full, she settles inside it, and pumped down to
     `GROUND.refloat` she floats; the fluyt draws as a brig does (built flat for shoal waters);
   * every chart code lays shoals, banks or bars, all near one set (one to three among the fighting at first; now
     about forty all over the map, half as many among islands: see 7); a bar runs at most about 150 units unbroken,
     a longer one in pieces with a channel a ship of the line passes through, and every shoal has water deeper than
     any draught between it and the rest, so no ship is ever walled off;
   * the shallowest water shows only a little of the sand beneath (`SEEN`), so a shoal never looks like dry land.

   Measured (AI duels by an island and among islands, frigates, sloops, gunboats and ships of the line): battles last
   about as long as before (22–28 turns), the computer takes the ground in about 1 duel in 10 to 30 and settles
   rarely, and a sim step costs about 5% more among islands, nothing on open sea. Kedging and towing are deferred
   (the owner: optional).

### What's next

In the order I'd take them, the first two small and the rest larger:

6. **The shoals in the computer's tactics.** Today a computer captain knows only her own draught: she keeps off
   water too shallow for her, and reckons the distance to her enemy round the land by her own field. She never uses
   the shoals. With a field for each draught already kept (`pilotOf(land, draught)`), she could:
   * **run where he can't follow**: a sloop or fluyt chased by a frigate scores her escape by the frigate's sailing
     distance, not her own, so a bar between them counts for her (`apartAsSailed` with the foe's pilot; the run for
     the edge and a peaceable ship's flight, `goAbout`, the same way);
   * **chase round, not into**: a deep ship hunting a shallow one reckons her by her own field and stops pressing at
     a bank she'd ground on (most of this is there already; check it in duels across a bar);
   * **not be lured**: never plan a course that crosses her own line on the strength of a shallow ship's track.

   Measure: sloop against frigate and fluyt against frigate with a bar between them, against open sea (how often the
   small ship gets clear away, how often the frigate takes the ground).
7. **A busier sea of shoals.** Built (`CHART_VERSION` 5), not as a further kind but as the maps there were, at the
   owner's call: the Shoals map has about forty shoals over the whole field and across its edge, with the same rules of
   passage, nearly always one between the deployment zones and some in them, and the maps with
   islands the first half of the same ones.
8. **The bottom as a layer.** Today the bottom is sand, or rock where the coral grows thick or about a
   skerry. Make it a layer of the recipe (`bottom` stream): sand on the banks, rock and coral as
   now, painted as the bottom seen through the water. Mud may be painted too, as a look only: it must behave exactly as sand. It changes old codes' charts, so
   another `CHART_VERSION`.
9. **The wind in the way round.** With **Wind** on, the navigation field costs a square by the heading it's crossed
   on (`windKept`), so the way round an island goes the side a ship can sail, and a ship embayed to leeward sees it
   (the AI's `embay` reads the wind too). Measure among islands with the wind on: undecided duels, ships lying
   in irons.
10. **More map kinds** (each a recipe-maker of features, as the sea of islands and the shoals are): a **coast** along
    one edge of the map, running off it at both ends (charted in tiles, as the plan above says), which with the wind
    makes a **lee shore**; and a **strait**, two coasts with a channel between, deep in the middle and shelving
    either side. These are the biggest step: a coast is longer than any chart today.
11. **Muster choices for the chart**: the land's size and how rocky it is, joining the code (the charts' own step 4).
12. **Kedging and towing**, if a stranded ship ever needs more than working round (deferred by the owner).
13. **Extras, as wanted.** The wind shadow under high land (from the chart and the code's wind), a wind of more than
    one strength (above), castaways washing ashore, tides (the state of the tide drawn from the code's own stream,
    like the wind, moving every line on the bank by the same height, so the bands still read).
14. **Left over from the first step**: fixed structures (a wreck, a beacon) as features of the recipe, and the
    camera kept within the map's edge.

### Batteries are forces, not terrain

A battery ashore fires, is fired on, has a crew, belongs to a side and can be stormed: it's an active force, like a
ship that doesn't move, not a kind of terrain. So it isn't a terrain type, a feature of the recipe or part of the
chart code, and it's planned separately, with the ships and the sides: how it's mustered and placed (as a side's
force, chosen on the Muster screen or in the shipyard, not rolled with the island), how it's built, fought and taken
(the same rules as a ship wherever they fit: guns, crew, damage, striking, the AI). The terrain plan only gives it a
place to stand: the chart can say where ground suits one (a headland over the water, a flat point), and a battery
placed there is land to a hull and stops shot as the island does.

The owner's present thinking is that **every defence ashore is a stationary ship**, added by a mechanism of its own, and that a town behind it is only
scenery. That brings her guns, crew, fire and orders with it. What would need an answer, as the code stands:

* the land puts any hull off it (`Combat.#ashore`), and one lying in shoal water is aground: she must be let stand there;
* gun captains hold their fire when land near either end stands higher than a muzzle (`screened`), so she wants low ground (a beach will do, jungle
  won't), or a height of her own;
* a ship is beaten by sinking, striking or being carried. She can't sink or escape, so holes, pumps, the helm and the sails mean nothing to her;
* she must never give to a ram, a line or a tow (a ship settled on the bottom doesn't already, `SETTLED_MASS`);
* the computer's captains close with any enemy as with a ship: they must learn when to stand off, and when to go round her;
* whether a side with only a fort left is still in the fight.

## A mainland shore (built: the Barbary Coast)

The first map with a coast of its own (`coast.js`, `desert.js`; the owner's brief is in `GUIDES/map-types.md`, section 7). What it taught:

* **A shore is a line, not a swell.** Bays and points are drawn as how far south the shore lies at each place along the map, and heights
  follow from the distance to it, measured square to the shore by a sweep. Spits, outcrops and stacks are added to that.
* **It's laid last, south of the fleets**, whatever bearing they lie on, and nudged along by a bay if a point would come too close. Its land always
  runs off the south edge.
* **Ground that stops shot needn't be ground that's high.** A desert's height and its rock are two questions (`Survey.stony`).
* **It's three times the area of the largest island**, so painting it whole stalled the page for four seconds. It's painted in squares, and only what a player can see.
* **Most of that land needn't be worked out at all.** The owner chose to keep a strip of real desert behind the beach and repeat one patch of dunes past it, to fill every outcrop from one patch of
  rubble, and to lay the shore 170 units further south. It takes under half the time to build. What's left is mostly the shallows, the surf's marks and the shape of the coast.
* **For whoever takes on the computer's tactics** (a job of its own, by the owner's word): off this shore 5 frigate duels in 56 were undecided after 60 turns, against 4 with the shore nearer, and in
  5 of them both ships lay still for eight turns or more at some time, against none.
* A port can stand on it: quays and houses would be the next things its recipe lays (**Ports with towns**, in section 7 of the map guide).

## Questions for you

* Which look: tropic, temperate, or both as climates?
* Should a wind's strength (always 1 today) come from the code, or be chosen on the Muster screen?
* While plotting a fleet's flagship, should the sounding line be the deepest ship's in the fleet, rather than hers?

Answered: islands don't hide ships (land only stops shot and hulls), and grounding is recoverable in principle,
depending on the way she's got off and the kind of ship. No ship lies fast; a ship's draught is her class's, always;
the fluyt draws as a brig does; kedging and towing are deferred; the planner's sounding line shows only his ship's
line, only while plotting. Every map has shoals unless the player chooses **Deep sea** (built: `'shoals'`, open sea
with the chart's shoals, is the default map, and `'deep'` has no chart at all).
