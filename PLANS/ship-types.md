# Ship types and the shipyard

Status: **design agreed in outline, nothing built into the game yet.** The working model lives in
`docs/ship-types.html`, a standalone sketch page (open it over HTTP like the game). It draws each hull to scale and
works out her stats live as you change her. Every number below comes from that page at today's pace. If this file
and the page disagree, the page's code is the reference model, and this file explains why it is the way it is.

This file records:

1. the principles the design follows, and why;
2. the six hulls and the model that turns a design into stats;
3. what a player may change, what is fixed, and what was tried and dropped;
4. how wind will work;
5. what an agent must do to build it into the game;
6. the decisions made, parked and still open.

---

## 1. Principles

**Stats come from form, not from a table.** A ship is a design: a hull, its length, its guns and their weight, and
its crew. One function turns that design into every number the rules read. There is no hand-set speed or turning
figure for any class. *Why:* the player can then build ships of their own and the stats stay honest. Balance becomes
a matter of tuning a few constants, checked by simulation, rather than of hand-tuning dozens of figures.

**The frigate is the yardstick.** Every quantity is a ratio to today's frigate (length 34, beam 9.6, 10 medium guns,
40 hands). With today's pace constants she reproduces today's `SHIP` values exactly: top speed 25, acceleration 6 a
turn, turning 55° slow and 28° at full speed, hold 100. *Why:* the game as it plays now carries over unchanged, and
the move to per-ship stats can be proved by a seeded run that matches today's to the last event.

**Prefab hulls, then a constrained builder.** The player picks one of a handful of hulls, then changes length, guns,
gun weight and crew within limits. The presets are just designs made in the same builder. *Why:* this is the Mario
Kart approach with more say. Fully free placement, as in Bad Piggies, fights how a sailing warship works: guns fire
on both broadsides, masts stand on the centreline, and the crew simulation needs a wheel, hatch, ladders and pumps in
sensible places. It is also fiddly on an upright phone. The user wanted a builder within constraints plus
ready-made models, and this gives both.

**Every gain has a cost in another currency.** Guns cost weight (speed, acceleration, turning) and hands. Length
gives ports, hold and berths but costs weight. Men give hands and boarders but weigh, with their water and
provisions. Heavy guns hit harder but weigh more, need more hands and need a broad hull. *Why:* without a cost, every
player would max every choice, and the builder would have no decisions in it.

**Only choices a player can understand.** Rig and canvas are fixed per hull. *Why:* the user judged sail and rig
options too obscure for most players. Without wind there was also no situation in which less canvas won.

**No threshold jumps.** Length moves a whole gun port at a time, and masts never appear or vanish with length.
*Why:* stats that jump at thresholds reward odd lengths (a frigate shortened 5% once kept all her ports and turned
better for free) and make the bars feel random.

**Three pace constants drive everything.** SPEED, ACCEL and TURN set the frigate's figures, and every hull scales
from her. Deceleration follows ACCEL, and the slowest steering speed follows SPEED. *Why:* if the ships come to feel
ponderous, the whole fleet can be livened up at once without changing who is faster than whom.

**Each class gets a role, and a weakness.** The sloop is quick, handy and roomy for boarders, but light-gunned and
quick to sink. The ship of the line is overwhelming abeam and forward, but slow, clumsy and blind astern. The oared
ships are slow but ignore the wind and pivot on the spot.

---

## 2. The six hulls

Dimensions in world units. "Ports" is gun ports a side as built; oared hulls have oars instead.

| Hull | Length × beam | Rig | Masts | Pumps | Ports / oars | Starting fit |
| --- | --- | --- | --- | --- | --- | --- |
| Sloop | 17 × 6.2 | fore-and-aft | 1 (size 0.55) | 1 | 3 ports | 4 light guns, 20 men |
| Brig | 26 × 8.2 | square | 2 (0.36, 0.42) | 2 | 4 ports | 8 medium, 30 men |
| Frigate | 34 × 9.6 | square | 3 (0.36, 0.42, 0.22) | 2 | 5 ports | 10 medium, 40 men (today's ship) |
| Ship of the line | 44 × 12.4 | square | 3, as the frigate's | 4 | 7 ports | 14 heavy + 2 bow chasers, 70 men |
| Gunboat | 12 × 4 | none | 0 | 1 | 16 oars | 1 extra heavy slide gun, 22 men |
| Galley | 24 × 5.6 | lateen | 1 (0.15) | 1 | 32 oars | 1 extra heavy slide gun + 2 heavy, 48 men |

Mast size is a share of driving canvas; the frigate's three add up to 1. The gunboat and galley have their own
hull lines (`lines` in the page, in the same shape as `HULL.lines`). The four sailing hulls use the frigate's lines
scaled.

**Pumps (decided):** every hull has at least one, because pumping out a holed ship is one of the game's central
mechanics and no ship should be without it. The sloop, gunboat and galley have one; the brig and frigate two; the
ship of the line four. Her hold is two-thirds bigger than the frigate's, so the same hole fills her more slowly in
proportion, and with twice the frigate's pumps she also clears it faster: she is the hardest ship to sink, which suits
her. Each pump takes 2 hands, which on an oared hull come off the oars.

**Their stats as built, at today's pace:**

| | Top speed | Accel (a turn) | Turn slow / full | Hold | Berths | Hands to work her | Mass |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Sloop | 27.2 | 7.1 | 123° / 63° | 32 | 27 | 9 | 0.33 |
| Brig | 25.6 | 6.3 | 69° / 35° | 65 | 43 | 20 | 0.71 |
| Frigate | 25.0 | 6.0 | 55° / 28° | 100 | 60 | 25 | 1.00 |
| Ship of the line | 19.1 | 3.3 | 40° / 20° | 167 | 92 | 45 | 1.90 |
| Gunboat | 12.1 | 7.7 | 120° / 61°, pivots | 15 | 35 | 22 | 0.21 |
| Galley | 16.5 (sail 12.4, oars 13.7) | 7.1 | 76° / 39°, pivots | 41 | 63 | 43 | 0.48 |

---

## 3. The model

All of it in one place; the names are the page's. *a* is her deck area against the frigate's.

```
SPEED = 25   ACCEL = 6   TURN = 1        the game's pace
decel    = 7 × ACCEL / 6                 speed shed a turn
steerage = 8 × SPEED / 25                slowest speed with full steerage

area   = 279 × (L / 34) × (B / 9.6)      a = area / 279
cloth  = Σ mast sizes × (B / 9.6)
drive  = cloth × rig (square 1, fore-and-aft and lateen 0.85)
mass   = 0.48 a + 0.06 cloth + 0.004 a man + Σ gun weights
handy  = 3 / (2 + a)
pull   = 0.01 × men at the oars

sail speed = SPEED × drive^0.5 × (9.6 / B)^0.8 × mass^−0.3
oar speed  = 11 × SPEED/25 × (pull / mass)^⅓ × (L / 12)^0.25
top speed  = ∛(sail speed³ + oar speed³)
accel      = ACCEL × (drive + 1.2 pull) / mass × handy      (never more than top speed)

load    = mass, with each gun's weight × reach
reach   = 0.5 + 1.5 × (gun's distance from her middle ÷ half her length)²
turning = TURN × (55° slow, 28° full) × (34 / L) × √(a × frigate's load ÷ her load)
          × 1.15 for a fore-and-aft or lateen rig                (capped at 180°)

hold    = 100 a
berths  = 12 + 48 a + a man per oar
to work her = gun crews (one broadside) + 2 a pump + sail hands
              (square 10, fore-and-aft and lateen 5 a unit of cloth) + rowers + 1 at the helm
rowers  = the men left after the guns, pumps, sails and helm, up to her oars
```

**Why each term:**

- **Deck area is displacement.** It is easy to measure from her lines (`deckHalfWidth` integrated gives the
  frigate 279), and it drives the hold (how long she takes to sink) and the berths. A small hull fills faster from
  the same hole, which is right, and she is a smaller target to make up for it.
- **Berths have a fixed part plus an area part,** so a sloop can carry a boarding party or prize crew (27 berths,
  9 hands needed) and is not limited in proportion to her size. Oared hulls get a man per oar on top, because open
  boats pack men on the thwarts.
- **Top speed goes with drive against beam and mass.** A thinner hull is faster under the same canvas, and a heavier
  one slower. Beam also sets how much canvas a mast can carry (`cloth` × B), since a narrow hull can't stand a tall
  rig. Length is deliberately *not* in the speed formula: a length bonus was tried and dropped as a "random speed
  adder" (see section 5).
- **Acceleration is drive against mass, with a small-ship boost** (`handy`). The user wanted small ships quick off
  the mark. The boost is on acceleration only: on top speed too, it pushed the sloop past 30.
- **Turning goes with 1/length,** so a little one-masted boat turns tight, **and with load,** so guns cost turning.
  Each gun counts by its `reach`: half its weight amidships, twice at her very ends. This is why guns fill ports
  from the middle outward, and why chasers cost more turning than their weight suggests. A fore-and-aft or lateen
  rig is handier (×1.15). The existing mast `steer` weights (`MASTS[].steer`) are **not** used to judge handiness:
  they would make a single central mast steer badly, the opposite of what's wanted. They stay only to share out the
  steering lost when a mast is shot away.
- **Men weigh** (0.004 each, so the frigate's 40 are about a sixth of her mass). Without this there was no reason
  not to fill every berth. A sloop with 12 men makes 28.1 and gathers way at 7.9; packed with 27, 26.6 and 6.6. The
  frigate with 60 men: 24.4 and 5.6.
- **Oars are a second engine,** mixed with sail as the cube root of the sum of cubes (power adds; drag goes with
  speed cubed). Oar speed rises with the men actually rowing, so casualties slow her as shot-away canvas slows a
  sailing ship: the gunboat with 12 men has only 6 at the oars (after her gun, pump and helm) and makes 7.8. The sail formula's beam term was
  fitted for beams of 6 to 12 and would double a 4-wide gunboat's speed, so rowing has its own rule. About 10 a
  second (5 knots) is historically right for gunboats under oars.
- **Hands to work her is a constraint, not a stat.** Below it, the page warns that she is short-handed (and an oared
  ship rows with fewer). The game already punishes a ship short of hands: slow loading, and no full sail below half
  her complement.
- **Steadiness is not a stat.** The existing spread for turning (`GUNS.spreadPerTurnRate`, `MUSKET.turnSpread`)
  already makes a nimble boat turning hard shoot worse, with nothing to add.

**Tunable constants** (to go in `config.js`, each with its unit and meaning):

| Name in the page | Value | Meaning |
| --- | --- | --- |
| `K.hull` | 0.48 | hull mass a unit of *a* |
| `K.spar` | 0.06 | mass of masts and spars a unit of cloth |
| `K.man` | 0.004 | mass of a man, with his water and provisions |
| `K.vS`, `K.vB`, `K.vM` | 0.5, 0.8, 0.3 | sail-speed exponents on drive, beam, mass |
| `K.small` | 2 | the small-ship boost: `handy = (1 + small) / (a + small)` |
| `K.berth0`, `K.berthArea` | 12, 48 | berths: fixed, and per unit of *a* |
| `K.row`, `K.vOar`, `K.rowDrive` | 0.01, 11, 1.2 | oar pull a man; oar speed scale; oars' weight in acceleration |
| `K.turnCap` | 180° | most a ship may turn in a turn |
| `K.range` | 0.75–1.3 | shortest and longest a hull may be built, against her own length |
| `PORT` | 3.6 | length of hull a gun port takes |
| `RIGS` | see section 4 | drive, sail hands a unit of cloth, turning, wind angle and penalty |

**Every exponent is a first guess.** The headless sim should settle them (see section 6, step 13).

---

## 4. What the player may change

| Choice | Range | Gains | Costs |
| --- | --- | --- | --- |
| Hull | the six prefab hulls | sets beam, masts and rig, pumps, ports or oars, and which guns she may carry | chosen once |
| Length | a gun port a side at a time (an oar bench for oared hulls), from a quarter shorter to 30% longer | a pair of ports a step (2 oars, oared), more hold and berths | mass: speed, acceleration, a wider turn |
| Guns | pairs, up to her ports, filled from her middle | firepower | mass, hands; guns far from the middle cost more turning |
| Gun weight | light, medium, heavy, one weight for the whole broadside, limited by beam | a bigger hole each hit | mass, hands |
| Crew | up to her berths | hands for guns, sails, pumps, oars; boarders and prize crews | each man weighs; wages later |
| Bow chasers | ship of the line only, on or off | a pair of light guns firing ahead | weight at her bow (costs turning), 2 hands |

**Fixed by the hull:** beam, masts and their sizes, rig, pumps (at least one on every hull; two on the brig and frigate, four on the ship of the line), and the slide
gun and flanking guns of the oared hulls.

**Length.** Sailing hulls change by `PORT` (3.6) a step, which adds or removes a pair of broadside ports. Lengthening
arms the new pair automatically if every port was already full. Masts move with her length but keep their size, so
length never changes her canvas. Oared hulls change by a rowing bench (2 oars). Length is now a straight trade of
firepower against nimbleness:

| Frigate | Length | Guns | Top speed | Accel | Turn at full speed |
| --- | --- | --- | --- | --- | --- |
| 2 ports shorter | 26.8 | 6 | 27.0 | 8.3 | 36° |
| 1 port shorter | 30.4 | 8 | 25.9 | 7.0 | 31° |
| As built | 34.0 | 10 | 25.0 | 6.0 | 28° |
| 1 port longer | 37.6 | 12 | 24.2 | 5.2 | 25° |
| 2 ports longer | 41.2 | 14 | 23.5 | 4.6 | 23° |

An empty port is dead weight: one port longer but still with 10 guns, she makes 24.6 and turns 26°, worse than as
built, for only more hold (111) and berths (65).

**Guns and mounts.** Every gun takes the same port, so any weight fits any port; heavier guns are limited only by
beam, which takes their recoil.

| Gun | Weighs (mass a gun) | Hands | Leak a hole | Needs | Fires |
| --- | --- | --- | --- | --- | --- |
| Light (6-pdr) | 0.018 | 2 | ×0.5 | any hull | broadside, ±30° off the beam; any shot |
| Medium (12-pdr) | 0.03 | 2 | ×1 | beam 7.5 | broadside; any shot |
| Heavy (24-pdr) | 0.05 | 3 | ×1.5 | beam 9.5 | broadside; any shot |
| Chaser (light long gun) | 0.02 | 2 | ×0.5 | ship of the line, at her bow | ±20° ahead; round shot only |
| Slide gun (extra heavy, 36 lb) | 0.075 | 4 | ×2.2 | an oared hull, on her centreline | ±20° ahead; any shot (later change: was heavy, round only) |

- **Why gun weights:** a hole lets in the same water whatever the ship, but a small hull's hold is small. In a rough
  model of one leak, a single hole from today's gun put the sloop's hold at about 88% at worst against the
  frigate's 11%. Light guns, leaking half as much, let sloops fight sloops, while a frigate's medium broadside still
  finishes a sloop. This was historical too: cutters carried 4- and 6-pounders, frigates 12s and 18s.
- **Heavy guns on the frigate (beam 9.5 needed, she has 9.6):** otherwise nothing could touch the ship of the line.
  Ten heavy guns make her 23.7, 5.0 a turn and 26°; six heavy guns weigh the same as ten medium, so she can
  trade numbers for weight and keep today's speed and turning.
- **Chasers and slide guns obey the same "fire as she bears" order** as her broadsides (one button for the whole
  ship), and since they take only round shot they need no shot button.
- **Chasers on the ship of the line only, at the bow only.** She has no stern chasers, so her stern is her one weak
  point. Raking fire through the stern already does ×1.75 (`HIT_FACE.stern`).
- The guns' turning cost is real but small on a heavy ship: the bow chasers cost the ship of the line about 1° a turn.
  The same weight at the ends of a small hull would cost far more.

---

## 5. Decisions taken, and ideas dropped

Kept as a record, so they aren't proposed again without new reason.

| Idea | Outcome | Why |
| --- | --- | --- |
| Curated classes (Total War) vs. emergent builder (Bad Piggies) | Both: presets made in a constrained builder | The presets are the curated ships |
| A load-driven waterline | Dropped | `HOLD.waterline` is a fixed 2.2 for every ship; a moving one would be a new mechanic, and there are no stores |
| Steadiness as a gun platform | Dropped | Not in the game; turning spread already covers it |
| Guns cost only acceleration | Changed: they cost top speed and turning too | The user wanted "more guns = slower" as a core dynamic |
| Crew without weight | Changed: men weigh | Otherwise every player fills every berth |
| Chasers at bow and stern on any big hull | Ship of the line only, then bow only | Gives her a weak point; keeps chasers special |
| A second, hidden gun deck for the ship of the line | Dropped for now | Too complicated for the game feel. The maths worked (hull ×1.35, lower battery as ballast allowing 30% more canvas, taller hull for shot bands) and is in the conversation history if wanted later |
| Canvas choice (plain, full, lofty) and rig choice | Dropped | Too obscure for players; with no wind, less canvas never won |
| A speed bonus for length | Dropped | A "random speed adder"; length should pay in ports |
| An extra mast for extra length | Dropped | Speed would jump at thresholds; a shortened frigate would lose her mizzen and a lengthened ship of the line gain a fourth mast |
| "Heavier guns need wider ports" | Dropped | Every length step must be exactly one port |
| Length in 5% steps | Changed to one port a step | A frigate shortened 5–10% kept all her ports: shorter was always better |
| Leeway in the wind model | Left out | Kept simple: the rig alone sets the angle |
| The cutter | Renamed the sloop | |
| Pumps by hull | At least one on every hull; two on the brig and frigate, four on the ship of the line | Pumping is central to the game; the gunboat gained one |
| The Muster screen's crew slider | Removed: crew is set per ship on a new ship picker screen | Crew is part of each design, capped by her berths |
| Cost and battle budgets | Parked | Not needed while the player picks both sides |
| How the computer chooses its ships | Parked: the player picks them for now | |

---

## 6. Wind

The user will model wind simply: a percentage cut in speed when sailing into the wind, never more than 70%, and
always a toggle on the battle settings.

**Per ship, from her rig alone:**

| Rig | Lies within (no loss outside this angle off the wind) | Share of the 70% cap, dead into the wind |
| --- | --- | --- |
| Square | 67° (six points) | 1.0, so 70% |
| Lateen | 55° | 0.85, so 60% |
| Fore-and-aft | 45° | 0.75, so 53% |
| None (oars only) | no penalty | 0 |

*Why:* square yards fetch up against the shrouds, so a square-rigger can't point as high, and dead into the wind her
backed sails drive her astern. A fore-and-aft sail is sheeted close and draws like a wing. These angles are close to
the real ones. Windage (more masts, more rigging, higher sides) is another real effect; it was left out because rig
already sorts the ships about right.

```
penalty = 70% × rig share × (close − angle off the wind) / close      when nearer the wind than close, else 0
speed   = ∛((sail speed × (1 − penalty))³ + oar speed³)                the oars never feel the wind
```

| Speed at this angle off the wind | 0° | 30° | 45° | 60° | 90° |
| --- | --- | --- | --- | --- | --- |
| Sloop | 12.9 | 22.5 | 27.2 | 27.2 | 27.2 |
| Brig | 7.7 | 15.7 | 19.7 | 23.7 | 25.6 |
| Frigate | 7.5 | 15.3 | 19.3 | 23.2 | 25.0 |
| Ship of the line | 5.7 | 11.7 | 14.7 | 17.7 | 19.1 |
| Gunboat | 10.1 | 10.1 | 10.1 | 10.1 | 10.1 |
| Galley | 11.8 | 13.3 | 14.5 | 15.5 | 15.5 |

(Since quickened: `SHIPYARD.oarSpeed` 0.56 for 0.44, once the slide gun's weight had slowed them, so the galley
makes 16.5 and the gunboat 12.1 in a calm, each a little more into the wind than above.)

*Outcome:* upwind, the sloop and the oared ships can catch a ship of the line or run from her, which gives the small
craft a role. A galley that loses her rowers feels the wind badly. The fore-and-aft rig's edge is counted
twice, a narrower angle *and* a smaller penalty. **Decided:** keep it, unless the balance simulation shows it is too
strong; then keep the angles and give every rig the full 70%.

**Decided: the wind blows from a random direction each battle and holds there all battle.** No wind strength for
now. The scenery already has a wind: the swell, the smoke and the clouds all blow toward +x (`sea.js`, `effects.js`,
`clouds.js`). Turn them all to the battle's wind, so what the player sees is the wind that slows them.

---

## 7. Building it into the game: a plan for an agent

Read `CLAUDE.md` and `README.md` first. Work in small commits, each leaving the game playable. Steps 1–3 must change
nothing a player can see: prove it with the seeded fingerprint check `CLAUDE.md` describes (replace `Math.random`
with a seeded generator, run a few AI battles, and compare every event and the ships' final state before and after).

### Step 1. A design record and `deriveStats`, in the rules layer

- Add a headless module (for example `js/shipyard.js`) holding the hulls (`HULLS`: the six of section 2, each with
  lines, masts, rig, pumps, ports or oars, and flags such as `chasers` and `slide`) and `deriveStats(design)`, ported
  from `derive()` in `docs/ship-types.html`. A design is `{ hull, extra, cal, guns, crew, bow }`.
- Every constant goes in `config.js` (a `SHIPYARD` block, plus `RIGS`, the gun weights `CAL`, `CHASER`, `SLIDE`,
  `PORT`), each with a comment giving its unit and meaning.
- `deriveStats` returns what `Ship` reads today: `maxSpeed`, `accel`, `decel`, `minSpeed`, `turnAtMinSpeed`,
  `turnAtMaxSpeed`, `startSpeed`, `size`, plus `hold`, `berths`, `length`, `beam`, the gun stations, `vSail`/`vOar`.
  Keep the existing `sailSpeedExponent`, `floodSpeedLoss`, `steerMin` and `steerExponent` as they are.
- The frigate must derive *exactly* today's `SHIP` values. Write it as a Node check.

### Step 2. The pace constants

- `PACE = { speed: 25, accel: 6, turn: 1 }` in `config.js`. `SHIP.maxSpeed`, `accel`, `turnAt*` become the
  frigate's derived values; `decel = 7 × accel / 6` and `minSpeed = 8 × speed / 25`. `TURN_TIME` stays 3 s: it is
  the pace of planning, not of sailing.
- Also scale things that are pace in disguise: ram damage is measured against `SHIP.maxSpeed`
  (`combat.js`, `closing / SHIP.maxSpeed`); `RAM.minClosing`, `GRAPPLE.maxRelSpeed` and the transfer boats'
  speeds may want to follow SPEED. Decide case by case and say so in the comments.
- **Decided:** a developer's tuning knob only, not a player setting, for now.

### Step 3. Make every ship carry her own geometry

This is the biggest and dullest step, and every later one needs it. Today much of the frigate is global; it must
come from `ship.design` (or `ship.stats`) instead. `Ship` already takes `stats` and `movement.js`, `fleet.js` and
`ship.js` mostly read `ship.stats ?? SHIP`; the rest do not:

- **Length and beam:** `SHIP.length` / `SHIP.beam` in `boarding.js` (reach, swing inertia `SWING`, repel spot, boat
  launch, raft pickup, "near" test), `combat.js` (muzzle offset, range pre-checks, fouled line of fire, muskets),
  `hitbox.js`, `ai.js`, `ship.js` (`hullPoints`, active-battery reach).
- **Hull lines and outline:** `HULL.lines` (`deckHalfWidth` in `shipboard.js`, `sprites.js`, `fleet.js`) and
  `HULL.outline` (`hitbox.js` hull tests, `fleet.js` `inZone`). `HULL_RADIUS` in `hitbox.js` is one shared radius:
  `hullsApart` must use each pair's own radii. `hullShape`'s cache stays per ship.
- **Deck plan:** `GUNS.xs` and `GUNS.perSide` (`shipboard.js`, `sprites.js`), `MASTS` (`shipboard.js`, `sprites.js`
  rig parts and fallen masts, `deckView.js` mast gauges), `HOLD.pumps` (one to four a hull, placed on her plan),
  `HOLD.capacity` (`combat.js` foundering, `ai.js`, `deckView.js` tank), `HELM`, `DECK` (quarterdeck and forecastle breaks, ladders, `DECK_GRID`),
  `RIGGING`, the hatch and grating. Scale the frigate's plan by her length and beam for the sailing hulls; the
  oared hulls need plans of their own (thwarts, bow platform, the galley's poop).
- **Gun stations:** from `stations()` in the page: `PORT` apart, centred, filled from the middle outward.
- **Score:** `SCORE` already reckons a ship by `size`; set it from her deck area *a* (her men and guns count
  themselves).
- **Crew:** never `CREW.count`; `ship.complement`, `board.strikeAt` and `board.sailHands` already scale.
  `board.sailHands` should come from the rig's sail hands.

### Step 4. Art for each hull

- `sprites.js` bakes one frigate for 16 sun bins. Bake each distinct design present in the battle (key the sheets by
  hull and length; gun weight changes only the gun sprites). Phones have little canvas memory: cap the distinct
  designs a battle (about 4–6) and use `retire`/`canvasOf` as `CLAUDE.md` describes.
- New art: the sloop's single fore-and-aft mast with gaff and boom; the brig's two masts; the ship of the line's
  bigger hull and bow chasers; the gunboat (open boat, rowers two to a bench, slide gun in the bow) and the galley
  (lateen yard, bow platform with slide and two light guns, raised poop). The page's `paint()` is a rough reference
  for each; the game's painters (`deckAt`, `rigAt`, `RIG_PARTS`) must draw them in `palette.js` colours. Oars: a man
  lost brings his oar in and leaves his seat empty. Gun sprites by weight (the page's `len`, `wide`).
- Night comes for free if every new bake reads `RAMPS` and registers `onRelight`.

### Step 5. Gun weights

- Per gun: weight (mass), hands (`crew`), leak a hole (×0.5, ×1, ×1.5 of today's round-shot leak), and their effect
  in `shipboard.js` `shotHit`. **Decided:** heavier guns load more slowly (light quicker than
  today's `GUNS.reload`, medium as today, heavy slower; the amounts set by the simulation). Their damage to men and
  guns stays as today's for every weight; only the leak differs.
- The condition panel's gun tiles (`deckView.js` `#guns`) and the HUD should show the weight; the AI's `shotValue`
  should know it.
- *Built:* `GUN_WEIGHTS` carries `reload` (light 0.85, medium 1, heavy 1.2 of `GUNS.reload`) and `crew`; each board
  has her `gunWeight` and `weight`, a ball its `bore` (the weight's `leak`). First runs, 60 AI duels of frigates
  against a medium-gunned frigate: light guns win 13 and lose 42, medium 30–27, heavy 31–25. A light gun's reload
  at 0.7 or 0.6 moves that by a battle or two: the hole decides it. Left for step 12.

### Step 6. Chasers and slide guns: guns with their own facing

- Every gun today belongs to a side (`SIDES`), which carries her fire order, shot (`ship.ammo`) and bearing test
  (`bears` in `combat.js`). Add a gun's own facing and arc: ±20° from dead ahead for bow chasers and slide guns.
  The simplest route is a `bow` side with its own arc and its shot fixed to round.
- The single "fire as she bears" order covers them; the shot button skips them.
- Gun crews already go to guns about to bear (`GUNS.activeHorizon`): include the bow guns. Crews for chasers climb
  the forecastle ladder.
- Draw small arcs ahead (`ArcDisplay` in `overlay.js`), point the gun sprites along the keel, show them as tiles in
  the condition panel.
- The AI scores only broadside chances today: teach it bow fire (pursuit, and for oared ships, lying off a big
  ship's bow or stern where no broadside bears).

- *Built:* a `bow` battery (`BOW`, `BATTERIES`, `facingOf`, `arcOf` in `config.js`; `plan.bowGuns`, each run out
  over her bow by `runOut` in `deckPlan.js`); a gun's own weight `g.w`; `ship.ordered`; the arcs, panel tiles and
  pictures; the AI scores and orders bow fire with her broadsides. `firepower` is now reckoned against a frigate's
  broadside (`GUNS.perSide`), and (since) a ship no longer strikes for want of guns. Not yet taught: pursuit, or lying off a big ship's bow or stern (step 10).

### Step 7. Oars

- A new crew job, **rowing**, under a duty (follow `CLAUDE.md`'s "new crew job" checklist: `#assign`, `DUTIES`,
  `dutyOf`, `DUTY_INFO`, `#work`, a `row` pose already exists in `crewArt.js`). Rowers are whoever is left after the
  guns, pumps, sails and helm, up to her oars; men's `fitness` scales their pull.
- Speed each step from the men at the oars, mixed with sail as in section 3. Shot-away canvas cuts only the sail
  part.
- **Steering under oars:** an oared ship pivots on the spot. `maxTurnFor` in `movement.js` loses steerage below
  `minSpeed`; under oars it must keep full turning down to a standstill (`minSpeed` 0 while rowers pull).
- Chain shot finds nothing aloft on a gunboat. Her low hull: shot aimed at a ship's hull height passes over her
  (the game already does this for boats: shot higher than 1.4 misses them); give each hull her own `HULL.top`.
- `boatArt.js` already seats a cox and rowers and is a good starting point for the gunboat.

- *Built:* the `oars` duty and `rower` job (`OARS` in `config.js`, `plan.benches`, `board.rowing`,
  `ship.rowFrac`); speed from sail and oars together (`speedCap`); pivoting (`pivots`, `maxTurnFor`'s `pivot`,
  `cmd.pivot`, and `commandToward` facing her toward the drag so a ship lying still can be plotted round); oars
  drawn from manned benches; the duty shown only on oared ships. The README gains the oars with the ship picker
  (step 9), when players can first choose an oared ship. Not yet tuned: the gunboat pivots 120° a turn at rest
  (`SHIPYARD.turnCap`), and in a quick trial a full galley (48) carried a frigate (40) by boarding (step 12).

### Step 8. Wind (behind a toggle)

- A setting on the Muster screen (`game.settings.wind`, on or off; follow the "new battle setting" checklist).
- A wind direction for the battle: random, fixed for the whole battle, with the swell, smoke and clouds turned to
  match. No wind strength.
- `speedWindow` / `Ship.step` cap her speed by her heading against the wind as in section 6, sail part only.
- Show it while planning: shade the arc of the course ring that would slow her, and a wind mark on the map.
- The AI's course scoring (`planEnemyMove`) and fleet pacing (`Line.plan`, `pace()`) must use the speed she can
  make on each heading. `fleet.js` lining-up scripts too.

- *Built:* `settings.wind` (a Wind button in the Weather row), `game.wind` and `ship.wind`; `windKept`,
  `ship.topSpeedAt`; `commandFromUV` caps her end speed by the heading she ends on (so the AI and the ghost know it);
  fleets pace and follow by it; the swell, crests, smoke and clouds turned to it; the band and vane on the ring.
  The speeds at each angle match the table above exactly. Not yet: a wind mark while deploying, and teaching the
  AI to seek the weather gauge (it already scores each move by the speed the wind allows).

### Step 9. Choosing and changing ships (decided)

- **Remove the crew slider from Muster for Battle** (`ui.showSettings`; `settings.crew`, its default and its check
  in `loadSettings`, and its use in `game.js` `#setupBattle`). Crew becomes part of each ship's design.
- **Add a ship picker screen, opened from Muster for Battle** (a button there, for example "Ships…"; Muster keeps
  the names, weather and number of ships a side). It lists every ship of both squadrons (`settings.fleet`, 1–3 a
  side, `SHIP_NAMES`). For each, the player picks a hull (one of the six, as built) and may change her length,
  guns, gun weight, chasers and crew: the sketch page's card made into the game's UI, with the hull picture redrawn
  as it changes, the five stat bars against the frigate's mark, the short-handed warning and the wind line.
  Finger-sized controls (44 px), text 15 px or more, checked at 390×664 and 360×640; it may scroll, but each ship's
  card must fit the screen. **Back** returns to Muster.
- **The player picks the enemy's ships too, for now** (one player and two). The computer's own choice is parked.
  In a two-player game whoever sets up the battle picks both sides; neither captain picks behind the handover.
- **Designs are chosen per battle, not saved by name.** The picker remembers the last battle's ships (they are
  settings), but there is no library of named designs yet.
- **Store the designs in `game.settings`** (for example `settings.ships = { player: [design, …], enemy: […] }`,
  kept in localStorage with the rest, each checked in `loadSettings` against the hulls and limits, falling back to
  the frigate as built). Changing the number of ships a side keeps the designs already chosen and fills new places
  with frigates. `#setupBattle` builds each `Ship` from her design (`stats` from `deriveStats`, `crew` from the
  design).
- The default for every place is today's frigate with 40 men, so a player who never opens the picker plays
  today's game.
- **Two players:** both sides come from the same picker. A design is seen from her hull and ports, so each captain
  sees the other's hulls and gun counts once the ships are deployed. **Decided:** nothing about an enemy's design is
  hidden: her gun weight shows too (on her card and condition panel). Nothing about a design is a secret order, so the handover stash needs no change for it.
- **The weather gauge and report** use `size` and the derived stats; the report names each ship's class.

- *Built:* the crew slider is gone (`CREW.countMin`/`countMax`/`countStep` too); `settings.ships` holds three
  places a side, checked by `savedDesign` in `loadSettings` (an old saved `crew` carries over to the frigates);
  Muster's **Choose** button (with what each side brings) opens the shipyard (`picker.js`, `ui.showShips`,
  `game.#pickShips`): a place per ship, a card per ship with her hull stepped through by ‹ ›, her picture painted by
  `ShipArt` at a whole number of pixels, five bars against a frigate's mark, steppers for ports or oars, guns and
  crew, the gun weight, the chasers, and notes (turning, sail and oars, the wind when it's on, short-handed). The
  tallest card is 561 px at 360×640. The report names each ship's class. The README has a **Ships** section.

### Step 10. The AI

- Predict a foe from her own stats, never its own (`ai.js` assumes the foe handles like itself in places: check
  `maxTurnFor`/`speedWindow` calls on the foe).
- Know a preferred range from its guns (light guns want to close, heavy guns can stand off), its chasers and its
  weak stern, and use oared ships' pivoting.
- Value grape and boarding with a roomy sloop.

- *Built:* foes were already predicted by their own stats (`commandFromUV` on the foe); the ram's reach is her own
  length's. A preferred range by gun weight (`AI_RANGE`, medium unchanged); a ship with bow guns scores the enemy
  ahead as well as abeam, by the share of her firepower in her bow; a ship that pivots isn't afraid to lie still;
  no chain shot at a mastless ship. Gunboat against sloop went from 10 wins in 30 to 17. Found and fixed: a man
  fighting with no post (the gunboat's deck has no room to repel on) crashed `#stepAside`. Left for step 12: the
  mismatches are lopsided (a frigate beats a gunboat or sloop nearly every time), and no AI seeks the weather gauge.

### Step 11. Rules text

- `CLAUDE.md`'s ground rule "Both sides play by the same rules. Equal speed, turning, guns, crew and range" becomes
  "same rules, same shipyard". Update the architecture notes for every global that became per ship.
- `README.md`: the classes, the builder's controls, gun weights, chasers, oars and wind, in a player's terms only.

- *Built:* `CLAUDE.md`'s ground rule now reads "the same rules, from the same shipyard", and its notes cover the
  shipyard, deck plans, batteries, oars, wind and the picker (added step by step). The README gained the **Ships**
  section (step 9), the wind by rig, gun weights in **Gunnery**, the oars duty, bow guns on the condition panel, and
  lost the frigate-only figures it stated as everyone's; its code layout lists the new modules.

### Step 12. Balance by simulation

- A headless harness that plays designs against each other round robin with `planEnemyMove` steering both, as
  `CLAUDE.md`'s testing section describes. Look for: a design that dominates its equals; the sloop against the
  sloop surviving a few broadsides; the frigate able to beat or escape the ship of the line; oared ships having a
  job (more so with wind on). Tune the `K` exponents and gun weights, then record the new rough balance in
  `CLAUDE.md`.
- Step-time cost: a ship of the line has 70 men, each simulated. Check per-step times on a phone with two of them.

- *Done:* a round robin of the six hulls as built (20 AI duels a pair, calm and with a wind; `CLAUDE.md` has the
  figures). No design dominates its equals (mirror duels come out even), sloops survive each other for about 24
  turns, the frigate can't beat a ship of the line but outruns her, and the oared hulls beat the smaller sailing
  ships (the galley the sloop, often by boarding). The bigger ship wins nearly every mismatch: that waits on cost
  and budgets (parked). A ship of the line's 70 men cost no more a step than a frigate's 40.
- *Open, for the user:* light guns on a frigate lose to medium about 3 in 4, because their holes are half as big.
  Raising `GUN_WEIGHTS.light.leak` to 0.8 (and its reload to 0.8) makes it 15 to 22, but sloop duels drop from 27 to
  21 turns, against this plan's reason for light guns. Left at 0.5 until decided. Also open: an AI that seeks the
  weather gauge, and a wind mark while deploying.

### Suggested order

Steps 1–3 (no visible change, proved by the seeded check), then one second hull end to end (the brig: same layout,
smaller, simplest), then the ship of the line (chasers), then the sloop (new rig), then the ship picker, then
the oared hulls (the biggest new mechanics), then wind.

---

## 8. Decisions

**Decided:**

- **Pumps:** at least one on every hull; two on the brig and frigate, four on the ship of the line (section 2).
- **Crew:** the Muster screen's crew slider goes; crew is set per ship on a new ship picker screen (step 9).
- **Two players and the picker:** whoever sets up the battle picks both sides. Neither captain picks behind the
  handover for now (step 9).
- **Saved designs:** none for now. Ships are chosen and changed for each battle; the picker remembers the last
  battle's (step 9).
- **Fog over designs:** none. Each captain may see everything about the enemy's ships, gun weight included, once
  they are deployed (step 9).
- **Gun weight:** heavier guns load more slowly; damage to men and guns is the same for every weight, and only the
  leak a hole differs (step 5).
- **Small hulls afloat:** light guns alone for now. A shallower hole leaking less (leak × √(her beam ÷ 9.6)) and
  breaching by ball weight against planking (`AMMO.round.breach`) are adopted only if the balance simulation shows
  small hulls still sink too easily.
- **Oared ships:** their edge is the wind, which they ignore, and turning on the spot. No calm weather setting.
- **Wind:** a random direction each battle, fixed all battle, the scenery turned to match; no wind strength
  (section 6).
- **The fore-and-aft rig's double edge upwind** stays unless the simulation shows it is too strong (section 6).
- **Pace:** the three pace constants are a developer's tuning knob, not a player setting (step 2).

**Parked, to come back to later:**

- **Cost and battle budgets.** Ships should one day cost something so a big one is a commitment: an itemised price
  (timber by area, guns by weight, wages by crew) that doubles as a battle's points budget. Roughly, a ship of the
  line should cost about two frigates; the sim should say.
- **How the computer chooses its ships.** For now the player picks both sides. Later: the same hulls as the
  player's, the same total cost, or the same score.
- **Each captain picking their own ships** behind the handover in a two-player game, and **a library of saved
  designs**.
- **Other ground for oared ships:** shallows once terrain comes in, a sprint order ("give way together"), and
  cheapness once ships have a cost.
- **Wind strength**, which would make a canvas choice meaningful again.
- **More hulls:** a schooner (the brig's hull, fore-and-aft), a bomb ketch, a two-decker. The model takes a new
  hull as data; each needs only its lines, masts, rig, pumps and ports, and its art.
  - *Built (less martial, for later missions as much as for battle):* a **rowing boat** (an open boat of 4 oars,
    a bench a step, 6 to 16 berths: an open boat has 2 fixed berths, not 12; no pump, so the rule "at least one pump
    on every hull" no longer holds for her, and no helm), a **trawler** (a bluff, beamy ketch rigged fore and aft with
    tanned sails, no guns, her nets about her deck for the look of her) and a **fluyt** (a merchantman: pear-shaped, a hold 1.7 times her deck's, cargo
    weighing her down, a short square rig and 16 hands). The computer gives each its own business (`role`, `SHY`)
    rather than a fight.

**Still to settle, by simulation rather than by choice:**

- **The exponents and weights.** All of `K`, the gun weights and the reload times by gun weight are first guesses
  until the balance simulation has run (step 12).
