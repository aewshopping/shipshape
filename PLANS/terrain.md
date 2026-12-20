# Terrain: islands, coasts and shoals

A plan, not yet built. The pictures come from `lab/terrain.html` (serve the folder and open it): the game's own sea,
palette and frigates, with land painted the way this plan proposes.

## The one idea underneath: a chart

Everything rests on one headless object, a **chart** (`chart.js`, in the rules layer): a grid of **depth** (height
above the water, negative below it) at a cell every half to one world unit, read anywhere by blending the four
nearest cells. Beside it is a coarser grid of **what the bottom is**: sand, mud, rock or coral. It's made from a
seed (`settings.terrain` plus a seed, so both captains, a replay and a Node simulation all get the same sea), by the
same kind of layered noise `sea.js` already uses for the lie of the sea.

The rules ask the chart only a few questions: how deep is it here, what's the bottom, is there land between these
two points, and which way is deeper water (its gradient). The painter reads the same grid to draw. So what a captain
sees is what his keel will find.

---

## 1. How it looks

### The options (pictures A, B, C)

* **A. A tropic cay.** Broad turquoise shallows, a line of breakers over the outer bank, coral heads, white surf on a
  pale beach, palms, grass, jungle, a rocky hilltop.
* **B. A cliffed Channel coast.** Steep-to: deep water right up to the cliffs, and only a narrow shoal off the coves.
  The cliffs show their face below their top, the one thing drawn from the side, as the men are. Inland there are
  hedged fields of pasture, corn and ploughland, woods, moor, a village and a battery on the headland.
* **C. Shoals and rocks in open water.** Hazards rather than land: a sandbank awash with a wreck on it, skerries, a
  reef.
* **A by night.** The same chart and painters in the moonlit palette, with no new art (`relight` and an `onRelight`
  hook, as every other sheet does).

They aren't exclusive. My recommendation is **one painter with two climates**: *tropic* (A) and *temperate* (B).
Each battle picks one, and C's sandbanks, reefs and skerries can turn up in either. A and B share the whole shore
treatment (below); only the colours and the props inland differ.

### The shoreline

* **The shallows are sounding bands.** The open sea already shows its deeps as flat bands of colour, "like the
  soundings on a chart". The shallows carry that on: each band brighter and greener as the water shoals. The outer
  two bands are **dithered** (a quarter, then half, of their pixels set), so the game's live sea, with its drifting
  patches and crests, shows through between them and the edge never looks pasted on. No half-transparent pixels.
* **Each band means a depth.** If the bands are, say, 5, 4, 3, 2 and 1 fathoms, a player can read where his ship
  will ground: a frigate touches in the third band and a gunboat only in the surf. The condition panel could tell her
  draught by band ("draws 3"). This is the main reason I prefer banded shallows to a smooth gradient.
* **What the bottom is shows on the surface.** Over sand the water is a sandy green and the bank is pale. Over rock
  the bottom shows dark, and the sea breaks white wherever a head comes near the top. A captain can tell at a glance
  which bottom will hold her softly and which will hole her (picture C).
* **Breakers and surf move.** These should be the only animated parts of the land. Rather than baking several
  frames, they'd be drawn the way `sea.js` draws its crests: short white dashes at shoreline points worked out once
  per chunk (each with its normal), coming and going on the clock. They cost a few `fillRect`s each, and only near
  the coast on the screen. Everything else is still, so land adds nothing to `#busy`.
* **Cliffs.** These are a choice to make. B draws a cliff's face hanging below its top (Zelda-style), which reads
  well and matches the upright men. The pure top-down alternative is a dark lip and the land's shadow on the water.
  The face only works on coasts facing down the screen, which is fine since the glass never turns.

### Keeping the land interesting

A solid block of green is what you get from one noise field and one colour. The pictures use five tricks, all cheap
because they're baked once:

1. **Two fields, not one.** Height decides beach, lowland, hill or crag. A separate *wetness* field decides grass,
   scrub or forest, so forest comes in patches with clearings between, never as a slab.
2. **Hillshade.** The slope toward the sun (upper left, as for the ships) is a tone lighter and the far side a tone
   darker, with ordered dither between the tones. The land shows its shape even where it's all grass.
3. **Trees are separate crowns, each with its own shadow** falling down to the right, like the ships' shadows. Jungle
   is a heap of overlapping crowns, each lit as a few clumps of leaves. It reads as jungle with texture, not as a
   green block.
4. **Ragged edges between zones.** Grass gives way to sand in tufts (a fine noise threshold), not along a line or a
   regular dither.
5. **Props.** Palms along the top of the beach, boulders on hills, huts and a village, a battery, a wreck. They're
   stamped where the fields allow (jittered grid, `hash`), so no two islands are alike. People notice these first.

The temperate climate adds a patchwork of hedged fields (corn, pasture, ploughland in furrows). These are what make
B instantly read as *England* or *Brittany* from the air.

### Performance

Painting a pixel of art at a time, as the lab does, cost about a microsecond a pixel in headless Chromium. That's
fine for chunks but far too slow and too big for a whole map up front (a 1,400 × 1,000-unit map is 7,700 × 5,500 art
pixels: 170 MB as one canvas). So:

* **Chunks, painted at first need.** The land is cut into squares (say 64 units, 352 art pixels, half a MB each),
  each painted when it first comes near the screen and kept in a least-recently-used cache, recycled through
  `canvasOf`/`retire` as the canvas rules require. **A chunk that is all open sea is never painted.** The chart knows
  its deepest and shallowest point, and on most maps most chunks are open sea.
* **Coarser levels for the far view.** When the glass draws back past one screen pixel per art pixel (the `FAR`
  fractions, where ships are already drawn smoothed), it draws a coarser level of the same chunks, 2, 4 or 8 art
  pixels to one. The far view of a whole map is then one small picture (the overview pictures are that level). A
  coarse chunk stands in, stretched, until its sharp one is painted.
* **Painted ahead, off the main thread if needed.** Chunks are queued nearest-first and painted a few milliseconds a
  frame, and mostly while the captains plan and the game draws at `IDLE_FPS`. If that janks a phone, the painter is a
  pure function of the chart, so it moves to a module Worker with an `OffscreenCanvas`. That's still no build step.
* **A frame stamps chunks.** It's a handful of `drawImage`s between the sea and the ships' shadows, plus the surf
  dashes. Night is a repaint through the existing `onRelight` hook.

A budget to hold to: about 16–24 MB of land canvases on a phone, and no frame painting more than ~4 ms of chunks.

### How far the glass may look (the overview pictures)

* The map is the **sea the ships can reach**, plus a margin of land. Today the glass may look 150 units past the
  action (`camera.#hold`). With terrain it would also be held to the chart's bounds: the navigable water and about a
  third of a screen of land beyond it. You can always see a coast you might be driven onto, but you can never scroll
  into a screen of solid jungle.
* A big island in mid-sea can be panned over freely, since there's water beyond it.
* The deployment and escape zones must lie in open water. The generator places the zones first and keeps land out of
  them, or picks a fresh seed. It also checks by flood fill that there's a passage from each zone to the other and to
  its escape zone, for every hull's draught.
* The three map kinds in the overview: **a lee shore** (a mainland down one side), **an archipelago** (islands
  between the fleets) and **a strait** (land on both hands). Add **open sea with shoals** (picture C) and you have
  the Terrain tile's four choices on the Muster screen, plus *none*.

---

## 2. How it sails

### What a collision looks like

Each ship gets a **draught** (`draught` on the hull in `HULLS`, in the chart's depth units). A ship of the line draws
the most, then the frigate and fluyt, the brig and sloop, the galley and gunboat, and least of all the rowing boat. It
**grows as she floods** (the hold's water already lowers her) and **shrinks as guns and spars go over the side**
(`lightened` already gives her mass). That gives an old trick of the age of sail for free: heave the guns over to get
her off.

Every sim step, the chart is sampled under a few points of her keel and outline: stem, forefoot, middle, quarters and
stern. That's a few grid lookups a ship. In open water one lookup of a coarse "nothing shallower than X here" cell
rejects her at once, like `hullsApart` does for pairs, so a fleet in open water costs nothing.

* **Touching bottom** (depth under a point < her draught) is grounding.
* **Land** (height above the water) is a hull she can never enter. `#keepApart` pushes her out along the chart's
  gradient, the same shortest push `parted` uses between hulls, before the ships are drawn.

### Consequences: sand, mud, rock

| Bottom | What happens | Damage | Getting off |
| --- | --- | --- | --- |
| **Mud** | She slides in and sticks: her way dies fast. | None. | Easy: back off, or lighten. |
| **Sand** | Her way dies over a length or so, by how hard she struck. Once stopped she's **aground**: no way, no turning, but a steady gun platform. | A little, and only if she struck hard (a strained seam: a small leak). | Lighten her (guns, pumping), kedge her off, or tow her with a boat. |
| **Rock / coral** | A ram from the land: `ramDamage` at her closing speed against the rock's face. The rock never gives (its `giveTo` is 2, as if infinitely massive), so she takes the whole blow and stops along its normal. She may **hang on it**: aground and holed at once. | Holes below the waterline at the struck point (`HOLD.ramLeak`-style), maybe a gun dismounted. | As sand, but she's sinking while she does it. |
| **Land / cliff** | As rock, square on. A glancing touch only scrapes (`RAM.scrapeMult`). | As rock. | Nothing to get off: the push puts her back in the water. |

Aground is a state (`ship.aground = { depth, bottom }`: how far her draught exceeds the water there). She gets off
when the water under her keel is deeper than her draught again. That can happen in three ways:

* **She lightens** (guns over the side, the hold pumped out).
* **She's kedged off.** This would be a new crew duty, `kedge`, near the swabbers'. Hands carry an anchor out in a
  boat and heave her off on the capstan, a unit at a time. It reuses `#assign`, `Boat` and the pose sheet.
* **She's towed** by one of her own side's boats (transfers already launch them).

Without tides, that's enough to make running aground a real and recoverable disaster.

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
done for her escape zone (`ENTER`/`STAY`):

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
* running for her escape zone (`haven`), a trawler's fishing ground and a boat's `#row` each read a field computed
  once per battle;
* fields are cached per **draught class** (three or four) and per target per turn, so a 16-ship battle computes a
  handful, not dozens.

Later the cost of a cell can include the **wind**: beating to windward takes longer, so the cost is 1 / `windKept`
on that heading. That makes the AI seek sea room and fear a lee shore, which is the age of sail in one rule.

Two more things the AI must learn:

* **Cover:** `shotValue` already takes the target; adding the line-of-sight check means she'll prefer a spot where
  her broadside sees him and his doesn't see her.
* **Shallow draught as a weapon:** a gunboat or galley can lie in water a frigate can't enter. The field per draught
  makes this fall out naturally. Score "he can't reach me here" and the small ships will use the shoals the way they
  did in history.

---

## 3. Suggested order of work

1. **The chart and the look.** `chart.js` (generation, sampling, bottom), the chunk painter with its levels, surf
   dashes, the camera's new bounds, the Terrain tile live on the Muster screen. Land is a hard edge only (the push
   out), and the AI does step 1. A playable "islands" battle.
2. **Shoals and grounding.** Draught per hull, grounding by bottom, aground, getting off (lightening first, then
   kedging), the lead-line warning on the plotted course.
3. **Land blocks shot.** Ball against land, `bears` and the AI's `shotValue` with line of sight.
4. **The navigation field.** Fields per draught class; wind-aware cost.
5. **Extras, as wanted.** Batteries ashore that fire (they're ships that don't move, with the same rules), the wind
   shadow under high land, castaways washing ashore, tides.

## Questions for you

* Which look: tropic, temperate, or both as climates?
* Cliff faces drawn from the side (B), or strictly top-down?
* Should islands hide ships behind them (a high island hides hulls, but masts show over a low cay)? That touches
  *fair information*. My suggestion is no, not at first: everything stays visible and land only blocks shot.
* Is grounding recoverable within the battle (kedging, lightening), or near enough fatal? I'd make it recoverable:
  it's more interesting and it suits the period.
