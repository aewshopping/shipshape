# Building ships: the shipyard's guide

For an agent adding a new class of ship, or changing one. Everything here is built and in the game. Read `CLAUDE.md`
first (the ground rules, and its notes on the shipyard, the painter and batteries), then this.

1. How a ship is made, and which file decides what
2. What to settle with the owner first, and which kind of job yours is
3. Building her, step by step
4. Traps: what still assumes an ordinary ship
5. The trials: 20 visual and 20 behavioural checks, and the two tools that run many of them
6. The model that turns a design into stats, and why
7. Decisions taken and ideas dropped, so they aren't proposed again without new reason

Figures aren't copied here, as they go stale: the numbers live in `js/config.js`, and `node lab/ship-check.mjs` prints
every hull's stats. `docs/ship-types.html` is the first sketch of all this; it isn't kept up, so don't work from it.

---

## 1. How a ship is made

```
HULLS (config.js)  →  design  →  deriveStats (shipyard.js)  →  Ship, Shipboard     what she does
  a hull's data       designOf, fit        planOf → DeckPlan (deckPlan.js)  →  lookOf (sprites.js), ShipArt     how she looks
```

* **A hull is data**: one entry in `HULLS`. The comment above it explains every field; keep it true if you add one.
* **A design** is a hull and the player's choices: `extra` (gun ports or benches longer), `guns`, `gunWeight`, `crew`.
  `fit` keeps it within her bounds. A player may build her at any length from a quarter shorter to 30% longer (or
  her own `longest`), with any even number of guns, so **every rule here must hold at every length, not only as built**.
* **Her stats are worked out, never set by hand.** To make a hull faster, change her form (canvas, beam, ballast),
  not her speed. The frigate as built is the yardstick and must keep exactly `SHIP`'s figures.
* **Her deck plan** (`ship.plan`) says where everything stands. The rules and the painters both read it, so a thing
  is hit where it's drawn. Never place anything in a painter alone if men use it or shot can strike it.
* **Units:** +x toward the bow, +y to starboard, a frigate 34 long. A unit is 5.5 pixels of art and a man about 1 by 1.5.

What each `HULLS` field drives:

| Field | Drives |
| --- | --- |
| `length`, `beam` | Deck area, so her mass, hold and berths; speed, turning; how large a mark she is |
| `lines` | Her deck's shape, drawn and walked on. Without them she's the frigate's, stretched |
| `masts` (`x`, `area`, `steer`, `yard`), `rig` | Speed, sail hands, what's lost with each mast; the wind; how her sails are drawn |
| `ports`, or `oars` with `slide` and `flank`; `chasers`; `mortar` (the share of her length it stands forward of her middle; its weight is the design's) | Her guns and where they stand |
| `pumps`, `pumpsAt`, `helm`, `helmAt` | Whether she has them, and where |
| `flush`, `open`, `decks` | Raised decks and ladders or none; no deck at all; where the raised decks end |
| `top` | How high her side stands: what shot strikes, and her waterline with it |
| `hold`, `ballast`, `berths` | How long she takes to fill; weight carried low; room for men |
| `draught` | Which painted line she grounds at: `shallow`, `middling` or `deep` |
| `role` | How the computer sails her if she's no man-of-war (`boat`, `fishing`, `merchant`); a fighting ship has none |
| `gear`, `canvas` | Looks only: the furniture on her deck (from the kit, `SHIP-ART.md`), the ramp of her sails |
| `start` | The design she's offered as |

---

## 2. Before you start

### Ask the owner for what's missing

Both **how she looks** and **the part she plays** must be settled with the owner before you write any code. Go through
this list. Take what you can from the request, from the game and from what such ships were really like, propose the rest,
and send it all in one go, as the brief below.

| | What you need to know |
| --- | --- |
| **Looks** | What ship she is, with a real one or a picture to go by if there is one |
| | Her size beside a hull we have ("longer than the brig, narrower than the frigate") |
| | Her shape: bluff or fine, high or low in the water, raised decks, flush, or an open boat |
| | Her masts and rig, the colour of her sails if not the usual, and any oars |
| | What marks her out at a glance: one thing no other ship has |
| **Her part** | What she's for: a fighting ship, or one that runs, trades, fishes or carries |
| | What she does better than the ship nearest her, and what she pays for it |
| | Her guns: how many, about how heavy, and where they point; or none |
| | Her crew: many or few, and whether she's one to board or to be boarded |
| | How she sails: fast or slow, handy or not, how she takes the wind, how shoal a water she can cross |
| | How the computer should sail her |
| | Anything she can do that no ship does now |
| | What a player may change about her in the shipyard (settled in section 3, step 8) |

* **Fill in the brief yourself, and let the owner correct it.** One line from the owner ("add a xebec") is enough to begin. Look
  up what such ships were, fill in the whole brief below as you'd build her, and mark the few points you're least sure of.
* **Don't ask what you can settle yourself**: field values, where a pump goes, exact numbers. Choose, and say so at the end.
* **Get a yes to her looks and her part before you build.** Those are the owner's to decide, not yours.
* If two things asked for can't both be had (see **What the model can't do**, in section 4), say so now.

The brief to send, short enough to read on a phone:

> **Xebec.** A fast, low corsair with three slanting lateen sails.
> **Looks:** 24 long, between sloop and brig. Narrow, with a sharp overhanging bow. Bold feature: the three tall lateens.
> **Part:** catches anything smaller, and boards. **Better than the brig** at speed and close to the wind; **worse** in a gun duel.
> **Guns and crew:** 8 light guns, 45 hands. **Sailed by the computer** as a man-of-war.
> **Not sure:** should she have oars as well? I'd leave them off, to keep her unlike the galley.
> Shall I go ahead, or what would you change?

### Which kind of job is it?

Take the lowest row that will do, and if it's one of the last two, tell the owner before you start.

| Job | Examples | What it takes |
| --- | --- | --- |
| **Data only** | A schooner, a corvette, a bigger merchantman | A `HULLS` entry, perhaps with her own `lines`, `helmAt`, `pumpsAt`, `decks` |
| **New gear, for looks** | Casks, hen coops, a trawl | The above, and `gear` from the kit; a new piece is drawn in the kit (`js/deckGear.js`, `SHIP-ART.md`) |
| **A new rig** | A junk's battens, square and lateen together | A `RIGS` entry and its shape in `rigAt`, `spreadOf`, `sailSpan`, `bracesOf`, `rigParts` and `cellsOf` (`sprites.js`), and her burning sails (`fireArt.js`) |
| **A new mechanic** | Stern guns, a mortar, paddles | Rules for both sides, the AI, crew orders, README. Follow `CLAUDE.md`'s checklists; the shipyard comes last |
| **A new form of hull** | Two hulls side by side, a round raft | Changes to what a hull is: see **What the model can't do**, in section 4 |

She needs **a part to play and a weakness**. If you can't say in a sentence what she does better than the hull nearest
her, and what she pays for it, she's that hull at another length: tell the owner so.

---

## 3. Building her, step by step

Start once the owner has answered what you had to ask (section 2).

1. **Take the fingerprints.** `node lab/ship-check.mjs --seeded > before.txt` (somewhere outside the repository).
2. **Write her entry in `HULLS`**, starting from the hull nearest her. Set mast `area` against a frigate's whole
   canvas (hers add up to 1); their `steer` shares should add up to 1. Give `x` for masts and `helmAt` as shares of
   her length, so they move with it.
3. **Give her `lines`** if she isn't frigate-shaped: `stern` and `stem` (which should span her `length`), `transom`,
   `run`, `beam` (half her breadth), `shoulder` and `fine` (higher is fuller in the bow). Keep her convex.
4. **Show the owner two or three rough versions**, before any fine work. Enter each as a hull of its own for now (`xebecA`,
   `xebecB`), really different in shape, sails or bold feature, and with no furniture unless it's the bold feature. Go once round section 4
   of `SHIP-ART.md` with them, then send `node lab/snap.cjs "beside.html?hulls=xebecA,xebecB,<nearest hull>" pick.png` and ask which, and
   what to change. Then take the others out of `HULLS`. Skip this only if the owner has said just how she's to look.
5. **Run `node lab/ship-check.mjs <hull>`** and put right what fails. Look at her printed stats beside the others'.
6. **Look at her**: `node lab/snap.cjs "ships.html?hull=<hull>" her.png` takes the whole page's picture. Then again with `&night=1` and at her
   shortest and longest (`&extra=-2`, `&extra=2`). Go down the visual checks. Fix the plan before the painter: most
   things that look wrong are in the wrong place.
7. **Furnish her, sparingly, and show the owner.** Once the owner has approved her hull, settle what stands on her deck.
   **One or two things that belong to this ship alone are enough**, and none will do if her hull and sails already mark her
   out. Everything drawn must have a purpose: it does something in the game (the bomb ship's shells show what she
   fires), or it helps tell her from other ships at a glance. Never add a thing to fill the deck, or because the kit has it.
   * Suggest the one or two, with the purpose of each. Draw them by `SHIP-ART.md`, at least twice round its looking and improving
     (section 4 there).
   * Send pictures of both: aboard her, empty and with her people at their posts (`ships.html`, its first two pictures),
     and each piece by itself (`gear.html?only=<piece>`).
   * Ask for a yes or no to each, and wait for it: this is a matter of the owner's taste. Then let each in or delete it
     (section 5 there).
8. **Settle what the player may change in the shipyard**, and agree it with the owner. Go through every choice the
   shipyard has (length, guns, gun weight, crew) and anything special to her, and for each ask:
   * **Is it a real choice?** It should give something and cost something, so that two players might choose differently.
     Look at her figures at both ends of it (`deriveStats`). If one end is always better, fix it.
   * **Will a player understand it?** Plain things only: longer, heavier, more men. Never rig or canvas.
   * **Is she still herself at both ends**: her part, her weakness, and her size beside the other hulls? If not, narrow it or fix it.

   Two or three choices are plenty. Send the owner a short table: each choice, its range, what it gives and costs, and
   what you'd fix and why. Then build it: the bounds in her `HULLS` entry (`shortest` and `longest`, both 1 for a ship of one length) and `fit` (`shipyard.js`), the controls and
   words in `picker.js`, and `savedDesign` (`game.js`) for anything new to be kept. Every check must pass at every setting.
9. **Teach the rest of the game about her**, where it needs telling:
   * `picker.js` lists her by itself, in `HULLS`' order; add a line to its `notes` if she breaks a usual rule.
   * `ui.js` makes her plural by adding an s, unless you give it another.
   * `ai.js`: a `role` if she shouldn't seek a fight, and any new gear.
   * `README.md`: her row in **Ships**, and the classes named by draught in **The island**.
   * `CLAUDE.md`: only new fields or behaviour, and her place in the rough balance.
10. **Sail her in the real game**, for the checks marked *game*, on a phone's screen (390×664 and 360×640) too.
11. **Weigh her**: `node lab/ship-duels.mjs <hull>` has the computer fight her against every armed hull and her own kind, 20
   duels each, and marks what's worth a look (a rout by a ship of her own size, too many undecided). Run it again with `--wind`. Set
   her right by her form and her guns, not the rules. A bigger ship nearly always wins, and may. Record what you find with the rest in `CLAUDE.md`.
12. **Compare the fingerprints.** Every hull you didn't mean to change must be the same as before.
13. **Put right whatever fails**, then run the checks again: a fix often upsets another check. Mend the ship, not the
    check; change a check only if it's wrong, and say that you did.
14. **Tell the owner she's ready**: one picture of her beside her nearest rivals (`beside.html`), a line on how she fights and
    whom she beats, any piece of furniture changed since the owner passed it (step 7), what you chose for yourself, and *only* the checks you
    couldn't put right or couldn't make: what's wrong, what you tried, and what you'd suggest. Don't go through the ones
    that passed.

---

## 4. Traps

**Things that go wrong without an error**

* **Pumps:** only 1, 2 and 4 have places laid down. Any other number needs `pumpsAt`, or she gets the frigate's two.
* **The hatch and grating shift, or vanish,** if a mast, pump or wheel is in their way (`clearOf`). Nothing says so:
  look. It doesn't mind ladders or guns.
* **Guns are placed from her middle outward**, 3.6 apart, and don't look for ladders, pumps or masts. If one lands on a
  ladder at some length, move the break of that deck (`decks`), and look that no pump now stands on the break.
* **Two hulls share a picture if their `plan.key` is the same.** Anything new that changes her look but isn't fixed by
  her hull must go in `formKey` (`shipyard.js`).
* **A field on the hull doesn't reach the plan by itself**: pass it through `planOf`, `shapedPlan` and `DeckPlan`.
* **`top` sets her waterline too** (`plan.freeboard`), so a low hull is holed as readily as she's hit.
* **A small hold fills fast.** One medium ball's hole can sink a gunboat. Judge a small hull against light guns.
* **Hands to work her** count guns, pumps, sails, helm and every oar. Offer her with at least that many.

**Limits to look at for a very big or very small ship**

| Limit | Where | Matters when |
| --- | --- | --- |
| She's only drawn if her middle is within 30 units of the screen | `SIGHT`, `shipView.js` | Any part of her reaches further than about 23 |
| 200 crew numbers a ship | `idBase`, `game.js` | Her berths come near 200 |
| Idlers have as many places as her deck holds, then they share | `plan.idlers`, `deckPlan.js` | Her crew is large for her deck |
| Steerage way is the same speed for every hull | `SHIP.minSpeed` | Her top speed is under about 12 and she has no oars |
| 8 forms' pictures kept; each is made when first seen | `LOOKS_KEPT`, `sprites.js` | She's large: her sheets cost a phone memory |
| Damage comes in three sizes, by beam | `DAMAGE`, `sprites.js` | She's under about 2.5 in the beam |

**What the model can't do**

* **One hull, the same on both sides, without hollows.** `halfWidth(x)` gives one breadth at each point, and the hull
  tests need a convex outline. A catamaran, an outrigger or a lopsided hull breaks both.
* **Shot sees a plainer shape than her lines**: a box of her length and beam, tapering at the bow
  (`insideFootprint`, `hitbox.js`). A hull very unlike that is struck where nothing is drawn, though the hole is
  brought in to her side.
* **One rig for all her masts** (`plan.rig`), one sail a mast, and the jib only on `fore`.
* **Guns fire abeam or ahead.** There's no battery astern, no gun that turns about, and one weight for a whole broadside.
* **Three levels at most**: quarterdeck, waist, forecastle. One gun deck.
* **She's driven by sail or oars.** Anything else needs its own term beside them in `measure` and `speedCap`.

---

## 5. The trials

Every new hull, or change to one, goes through all of these. Put right what fails, and tell the owner only of what you
can't (steps 12 and 13). They're written to be judged by a person or an agent looking at
her; the mark says where to look.

* ***script***: `node lab/ship-check.mjs <hull>` decides it, at every length and number of guns where that matters
  (about 5 seconds a hull, 20 for all). It uses the game's rules with no browser.
* ***sheet***: judge it by eye on `lab/ships.html?hull=<hull>`: every look of her on one page, from the game's own
  painters. Each row names its checks.
* ***game***: only the game itself shows it.

The script can say a pump stands on the wheel; it can't say she looks like a trawler. A pass there isn't a pass for
the checks it doesn't make. If a new hull has a feature nothing here tests, add it to an existing check.

### Visual

| | Check | Where |
| --- | --- | --- |
| V1 | She's known for her class at a glance beside every other hull, and to scale with them | sheet |
| V2 | The outline the rules use lies on the hull that's drawn | script |
| V3 | On every heading she's lit from the upper left of the screen, and shaded on the other side | sheet |
| V4 | Her shadow falls down and to the right, and is a darker shade of whatever is under it: sea, shoal, sand or jungle | sheet |
| V5 | Her shadow has the shape of her hull, sails and flags as they are now, is no darker where two overlap, and never falls on a deck | sheet |
| V6 | No fitting lies on another: masts, wheel, binnacle, pumps, hatch, grating, ladders, guns, the breaks of her decks; and no gear for show covers one | script, sheet |
| V7 | With all sail set, the wheel, the helmsman and the pumps can still be made out | sheet |
| V8 | Nothing is cut off by the edge of her picture: bowsprit, yards, boom, jib, fallen masts | sheet, which measures it |
| V9 | Every man stands on her boards, at rest and at every post | script, sheet |
| V10 | Each gun stands at a port, its muzzle over the side, its shot beside it, and no gun lies on a ladder | sheet |
| V11 | Shot holes, leaks and patches lie wholly on her boards, at a size to suit her | script, sheet |
| V12 | Gaps smashed in her rail lie along her rail; blood lies on bare planking only | sheet |
| V13 | Dismounted guns and smashed pumps and wheel lie where they stood, the pumps with their red cross | sheet |
| V14 | Water spreads from the middle of her waist in four steps, reaching the raised decks last | sheet |
| V15 | Her canvas shrinks as it's shot away; a fallen mast hangs over the right side from its stump; a jury mast is shorter | sheet |
| V16 | Ensign, pennant and an admiral's flags clear the lantern and the wheel; a prize wears her captor's; struck, none | sheet |
| V17 | Flames and charring keep to her deck and burning canvas to her sails; blown up, she breaks in two (`lab/fire.html`) | sheet |
| V18 | By night everything is moonlit but her lantern, which hangs at her stern and lights the water there | sheet |
| V19 | Her wake starts at her own stern and her bow wave at her own bow; an oar is drawn for each man at one and none for an empty bench, and they reach the water and pull together | game; sheet counts the oars |
| V20 | Far off she's still a ship, with her flag over her; the ghost of her next move has her shape and sails | sheet |

### Behavioural

| | Check | Where |
| --- | --- | --- |
| B1 | Every hull that wasn't meant to change behaves exactly as before | script, `--seeded` before and after |
| B2 | Her stats are sound at every build, she's offered with hands enough, and the frigate is still the yardstick | script |
| B3 | She can be chosen in the shipyard at every length, and is still there after the page is reloaded | game |
| B4 | From a standstill she works up to her top speed and holds it | script |
| B5 | She turns alike to port and starboard, ends where her ghost says, and can't steer with her wheel smashed | script |
| B6 | With only the hands to work her, helm, pumps, guns and oars are all manned; with a quarter of them she still sails and steers. A man to each oar, as many a side, and the fewer at them the slower she goes | script |
| B7 | The wind slows her most dead into it, alike on either tack, and not at all beyond her rig's angle; it never slows oars; into it she still has a choice of distances | script |
| B8 | Every gun fires at a ship full on its battery, and none outside its arc | script |
| B9 | The gun tapped on her card is the gun that goes over the side; its tile says so, and she's lighter and handier | script; game for the card |
| B10 | Enemy gunners hit her in fair proportion to her size: not flying over a low hull, nor striking empty sea beside her | game |
| B11 | Her people stop one light ball's leak before she fills (a boat with no pump excepted) | script |
| B12 | Each mast can be shot away and slows her; a jury mast gives some of it back | script |
| B13 | Her crew orders list only the duties she has the gear for, and each listed duty gets men when it's wanted | game |
| B14 | Ramming or rammed, by the largest hull and the smallest, no hull lies inside another; two side by side only grind, and hole nobody | script |
| B15 | She can be grappled, boarded and carried | script |
| B16 | She sends hands across and takes them in up to her berths, and sails as a prize for the other side | game |
| B17 | Ordered burnt, she's always lost; a small fire is put out | script |
| B18 | Terrain stops her. She floats over water deeper than she draws and takes the ground at her own line; barely touching, at half her draught or nearly dry, on sand or on rock, she's stopped within a turn at any speed; rock holes her, sand taken gently doesn't; within half her length, however shoal it is; a beach holds her the same, never throwing her back, and she never climbs past it. Aground, she lies exactly where she is: no ship ramming her, lashed to her or towing her stirs her, and she can work off again | script; game for the painted line |
| B19 | The computer handles her: she gets under way, plays her part, and a duel with her own kind is even | script for the first; `lab/ship-duels.mjs` |
| B20 | Her card in the shipyard and her condition panel fit a 360×640 screen, her guns inside the outline | game |

### Known faults

None that these checks have found in the hulls we have. If you must leave one in a new ship, because you can't put it
right, list it here and tell the owner.

---

## 6. The model

`measure` and `deriveStats` in `shipyard.js`, with the constants in `SHIPYARD`, `RIGS` and `GUN_WEIGHTS`. Everything
is a ratio to the frigate's. *a* is her deck area against the frigate's.

```
mass     = hull (by a) + spars (by canvas) + men + guns + ballast
load     = the same, each gun counting for more the further from her middle
drive    = canvas × her beam × the rig's drive

sail     goes up with drive, down with beam and mass
oars     go up with the pull for her mass, and a little with length
top      = ∛(sail³ + oars³)
gathers  = (drive + oars' pull) ÷ mass, with a boost for small ships
turns    = 1 ÷ length, and with √(a ÷ load) and the rig
hold     = a × her `hold`          berths = a fixed number + a, and a man an oar
```

Why it is this way:

* **Stats come from form**, so the ships players build stay honest and balance is a few constants, not dozens.
* **Every gain costs something.** Guns weigh and need hands; length gives ports, hold and berths but adds mass; men
  weigh too, or everyone would fill every berth.
* **Beam slows her but carries her canvas**, since a narrow hull can't stand a tall rig. Length alone gives no speed.
* **The small ship's boost is on gathering way only.** On top speed it made the sloop far too fast.
* **Guns at her ends cost most turning**, which is why ports fill from the middle.
* **A mast's `steer` only shares out what's lost when it falls.** It doesn't make her handier.
* **Oars are a second engine** beside the sails, with a rule of their own: the beam term would double a gunboat's speed.
* **Into the wind** the rig alone decides: how close she lies (`close`) and how much she loses (`foul`).
* **No jumps.** Length moves a whole port or bench at a time, and never adds or removes a mast.

---

## 7. Decisions

**Standing**

* Prefab hulls in a constrained builder: the player changes length, guns, gun weight and crew, where each is a real choice on that hull; the hull fixes the rest.
* Only choices a player can understand: rig and canvas are never offered.
* Every hull with a deck has a pump; only an open boat has none.
* Bow chasers for the ship of the line only, always fitted. Nothing fires astern, so her stern is her weak point.
* A slide gun is extra heavy, for oared hulls only, and takes any shot. Chasers take round shot only.
* What the player may change about the bomb ship: her mortar, medium (a shell a turn, half the blast) or heavy (as first built), and
  her crew. Her length is fixed, as it made no real choice.
* A mortar for the bomb ship only, her only gun: no swivel or other gun to defend her, as being helpless close to is her
  weakness. It bears on all ahead of her beam, and shoots better the longer she lies still.
* A heavier gun loads more slowly, opens a bigger hole, and holes and dismounts a little more often; it kills men alike.
* Nothing about a design is hidden from the enemy. Whoever sets up a battle picks both sides.
* The wind holds one direction and strength all battle.
* A gun battery is coded as a ship that never moves (`fort` on the hull), a straight line of heavy guns, stone or wood, with no foundations about
  it but a strong shadow, steps down to a basement magazine (stone or wooden, as it is), and a furnace and pile of shot for heated
  shot if it's built with one (two of each from 6 guns up, one to each half). Up to two carriers a gun, and one stands by each gun with the next red-hot ball, never waiting for it to fire before he sets off. Its length is its number of guns, 2 to 10, and they bear 45° either way. A stone one's floor is stone too, and nothing on it burns. No walls stand across its platform, and the side walls end just behind it. Its people may be sent only to another battery, though a ship may send hands to it. Its walls are in sections
  that wear down and fall, timber soon and stone hardly ever, the sides before the front; a shot gets in only by the gaps as drawn. Blown up, it leaves a ruin in its own shape, whatever that is. For now it's placed anywhere in the zone, in the sea, for testing.
* A bastion battery is the same in a triangle: two sides hold the guns, at least two each and as many on one as the other, the third is the open way in and
  out, the corner between the gun sides is a little rounded, and it has no side walls.

**Dropped**

| Idea | Why |
| --- | --- |
| A bonus in speed for length | Felt random; length should pay in ports |
| Masts gained or lost with length | Her speed jumped at each |
| Length in steps of 5% | A frigate a little shorter kept all her ports, so shorter was always better |
| Heavier guns needing wider ports | Every step of length must be exactly one port |
| Choosing the rig or the canvas | Too obscure, and less canvas never won |
| Steadiness as a stat | The spread for turning already covers it |
| A waterline that moves with load | A new mechanic, with no stores to load |
| A hidden second gun deck | Too complicated for the feel of the game |
| Leeway | The rig alone is enough |
| A battery breaking in two as it blows up | The halves drifted off like rafts; it leaves a ruin where it stood |
| A chance for a battery's wall to stop a shot | A solid wall stops everything; what gets in comes by the real gaps |
| A battery's foundations, and a magazine hut in its yard | The rubble wasn't wanted; the hut looked like a box, and a magazine would be underground |

**Parked**

* **What ships cost.** With no cost to size the bigger ship nearly always wins; an itemised price would double as a
  battle's budget. Until then, don't try to make a small hull beat a big one by tuning her.
* How the computer chooses its ships, each captain picking his own in secret, and saved designs.
* Wind strength; a sprint order for oared ships.
* An AI that seeks the weather gauge.
* **More hulls:** a schooner (the brig's hull rigged fore and aft), a two-decker.
* **Light guns on a frigate** lose to medium about 3 times in 4. A bigger hole (`GUN_WEIGHTS.light.leak` 0.8) evens
  it but shortens sloop duels, so it's left until the owner decides.
