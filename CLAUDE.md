# Shipshape: notes for agents

An age-of-sail naval duel for the browser, in the style of *Steambirds*: simultaneous (WEGO) turns, drag to plot
your course, then both ships play out 3 seconds at once. It's drawn flat and top-down on a 2D canvas, in bright pixel art. Read
`README.md` first: it is the player-facing rulebook (the mechanics a player needs, not every detail), and the
code is expected to match it.

## Ground rules

* **No build step.** Plain HTML, CSS and ES modules, with no dependencies at all. Don't add bundlers, npm
  dependencies, frameworks or WebGL: the map is a 2D canvas so it's kind to a phone's battery. Serve the folder over HTTP
  (`python3 -m http.server 8123`); `file://` won't load modules.
* **Mobile first.** It must play on a phone held upright (check 390×664 and 360×640) as well as on a desktop.
  * No tiny text: 15–16 px is the floor for anything a player reads, and buttons are finger-sized (about 44 px or more).
  * Screen space is precious. Prefer reusing an existing panel or button over adding chrome, and check that new
    UI doesn't cover the ships, the course ring or other controls at both sizes. The start screen (its picture
    and **Start**: no instructions) must still fit a 360×640 screen; the muster page may scroll.
  * **`GUIDES/interface-design.md` says how the pages look and behave** (nothing moves as a choice is made, every answer on
    show, rows on the page and never cards, no wood or other fancy dress). Read it before making or changing a screen.
* **Both sides play by the same rules, from the same shipyard.** Any ship either side brings is built by the same
  `shipyard.js` from the same hulls and choices, and every rule reads her stats and deck plan, never a frigate's
  constants. Any new mechanic applies to both, and the enemy AI (`ai.js`) should know how to use it (or at least
  not be blind to it), for every kind of ship.
* **Fair information.** The enemy plans its move before seeing yours. The player sees what the enemy's captain
  could see, nothing more, except that for now (the owner's choice) the condition panel opens every ship's company
  to both sides: her crew, their names, her guns' shot and her crew orders. In two-player games neither captain may
  see the other's orders before the ships sail: anything a captain changes while planning must be hidden from the
  other (see below), so he sees them as they stood at turn start.
* **Keep the README true, and short.** `README.md` explains only the game mechanics that matter to someone playing:
  the rules, controls and panels a player needs to know. The default is *not* to add a change to it: add or reword
  something only when players would care (a new rule, control or panel feature, or a change to how one works), and
  leave out fixes, tuning and the inner workings (how the crew pick their posts, tie-breaks, edge cases). What it
  does say must stay true, so change it when a change makes it wrong. Player-facing wording in `index.html` (labels
  and button titles) must stay true too.
* **Plain, nautical comments.** Comments say *why* and read like the rest of the code, in period terms where they
  help (gun captain, heave to, strike her colours). Use the house style of a doc comment above each function or method.

## Architecture

| Layer | Files | Notes |
| --- | --- | --- |
| Rules (headless) | `config.js`, `shipyard.js`, `deckPlan.js`, `fortPlan.js`, `bluffs.js`, `movement.js`, `ship.js`, `shipboard.js`, `fire.js`, `combat.js`, `boarding.js`, `boats.js`, `tow.js`, `hitbox.js`, `atlas.js`, `chart.js`, `coast.js`, `navigate.js`, `afoot.js`, `ports.js`, `town.js`, `fleet.js`, `ai.js`, `names.js`, `captains.js`, `campaign.js`, `advice.js`, `challenge.js`, `errand.js`, `staged.js`, `wayout.js`, `story.js`, `util.js` | No DOM, no canvas. Must keep running in Node so balance can be tested by simulation. |
| Presentation | `game.js`, `palette.js`, `pixels.js`, `packed.js`, `sprites.js`, `deckGear.js`, `fortArt.js`, `bluffArt.js`, `mountainArt.js`, `shipArt.js`, `crewArt.js`, `raftArt.js`, `boatArt.js`, `shadows.js`, `fireArt.js`, `overboard.js`, `shipView.js`, `towArt.js`, `anchorArt.js`, `effects.js`, `overlay.js`, `sea.js`, `land.js`, `desert.js`, `granite.js`, `jungle.js`, `mediterranean.js`, `barbary.js`, `knights.js`, `garrison.js`, `provence.js`, `ottoman.js`, `farms.js`, `outworks.js`, `quayArt.js`, `quayside.js`, `townArt.js`, `townWorker.js`, `masonry.js`, `roads.js`, `ashore.js`, `fauna.js`, `folk.js`, `townsfolk.js`, `clouds.js`, `camera.js`, `chartView.js`, `deckView.js`, `picker.js`, `report.js`, `titleArt.js`, `pixelFont.js`, `icons.js`, `ui.js`, `muster.js`, `mapPage.js`, `sketch.js`, `sketchWorker.js`, `modes.js`, `challengePage.js`, `campaignPage.js`, `campaignArt.js`, `deckPage.js`, `crowd.js`, `detailsPage.js`, `raisePage.js`, `cardArt.js`, `namePage.js`, `beach.js`, `speaker.js`, `portraits.js`, `audio.js`, `awake.js`, `input.js` | Reads the rules' state and the events they emit. Never decides an outcome. |

* **Ships are built in the shipyard** (`shipyard.js`; read `GUIDES/ship-types.md`, the guide to building them, before adding a hull or
  changing one). A
  design (`designOf(hull, changes)`: `hull`, one of `HULLS`; `extra` gun ports or rowing benches longer; `gunWeight`;
  `guns`; `crew`; `bow` chasers, always fitted where her hull takes them, by `fit`) gives her stats (`deriveStats`, `shipOptions` for `new Ship`): `SHIP`'s, with her
  speed, acceleration and turning worked out from her form against the frigate's (`SHIPYARD`, `RIGS`,
  `GUN_WEIGHTS`), so the frigate as built gets exactly `SHIP`'s figures. `PACE` (the frigate's top speed, her
  acceleration and a turning multiplier) sets the pace of every ship; `atPace` scales the other speeds set against a
  ship's. Each ship carries her own form and deck plan (`ship.plan`, her board's: a `DeckPlan`, `deckPlan.js`): her
  `length`, `beam`, `lines` (`halfWidth`, `spot`), hull `outline` and `radius`, `guns`, `masts`, `pumps`, `helm`,
  raised decks and ladders (`viaLadder`), `rigging`, `hold`, the repel `grid` and the marksmen's `rail`. The
  frigate's (`FRIGATE_PLAN`) is made from the old frigate constants (`HULL`, `GUNS.xs`, `MASTS`, `HOLD.pumps`, `HELM`,
  `DECK`, `RIGGING`), which nothing else should read for a ship's shape: go through her plan. A man's x, y are in the
  frame of the deck he stands on, so use that deck's plan (`(c.aboard ?? home).plan`). A pose carries her `plan`
  (`ship.pose`, `poseAt`), so a guess at where she'll be knows her length. Her guns' weight (`board.gunWeight`, its
  `GUN_WEIGHTS` entry `board.weight`) sets the hands at each gun, how long they take to load (`board.reloadTime`;
  use it, never `GUNS.reload`, for a ship's reload) and the hole her ball opens below the waterline (`ball.bore`);
  a ball of any weight kills men alike, but a heavier one holes her and dismounts guns a little more often (`hit`).
* **All tunable numbers live in `config.js`**, with a comment giving the unit and meaning. Don't scatter magic numbers
  through the rules.
* **The styles are one file a part.** `style.css` is only the list: an `@import` for each file in `css/`, which holds one part of
  the page (`card.css`, `button-go.css`, `deck-guns.css`...) with its states and its media queries. A new part gets a file of its
  own and a line in `style.css` (a file not listed is never loaded, and nothing says so); don't add rules to a file
  they don't belong to. Colours and measures are in `variables.css`. Between rules equally particular the later file wins, so keep what's shared (`button-base.css`,
  `bar.css`, `deck-gauges.css`, `panel.css`) before what builds on it. When a part of the page goes, its file and line go too.
* **Events.** `Combat.update()` pushes events (`broadside`, `hit`, `musket`, `sunk`, `struck`, …), and `game.js`
  drains them with `takeEvents()` and turns them into effects, sounds and pop-ups (the pop-ups' chatter is
  worked out but not shown for now: `ui.chatter` is off; `ui.notice` still shows a word answering a tap). Instead
  `game.tallies` counts each ship's men killed, guns dismounted and holes (`#note`, muskets, melee) and her sails at
  the start of the turn, and `#tellTurn` (at `#endTurn`) shows them over her in one `ui.tally`, carried along with
  her and kept clear of the others (`placeTally`, `layoutTallies`). New consequences should be events,
  not direct calls from the rules into the view.
* **Fixed time step.** The sim steps at `SIM_STEP` (1/60 s); a turn is `TURN_TIME` (3 s). Randomness uses `Math.random`
  through `util.js` helpers (`gauss`, `rand`).
* **The deck plan is the damage model.** `shipboard.js` holds each ship's guns, crew (her complement, each with a job), pumps, holes,
  masts and water. A ball that hits is traced across the plan in the ship's own frame: who it kills, which gun it
  dismounts, which hole it opens. `shipArt.js` only draws that state. A ball strikes her hull only below her
  `plan.top` (6 for the masted hulls, 3.5 a galley, 2.5 a gunboat), so anything measured in height against a hull
  goes by her `plan.freeboard` (`top` over a frigate's): the gun captains' `aimHeight` (`#spawnBall`) and her
  `HOLD.waterline` (`#shot`). Laid for a frigate's side, grape flew clean over a gunboat and half the round shot did.
* **The helm is a duty.** A ship turns only while `board.helmed` (someone is at the wheel, `board.helm.hand`, or
  she has none, `plan.wheel` false: an open boat steered by her oars has no helm slot, and her captain starts idle):
  `Ship.step` zeroes her turn rate otherwise, so she runs straight on. `helm` heads `DUTIES` and the captain may move
  it like any duty; with her wheel smashed as a turn is planned (`ship.steers` false) `commandFromUV` gives only
  courses straight ahead, so the fan, ghost, fleet and AI all show and sail that; `#assign` ranks its slot by its place. If it's wanted, the captain (`board.captain`, the first of
  her crew, `c.captain`) takes it whenever he's free; else whoever had it keeps it, else the nearest hand is pulled
  off whatever he was doing. The captain is one of the hands `#assign` shares out (in `crewByDuty` at
  whatever he's doing), but in command he never takes a boarding party's slot, nor goes in a transfer.
  **More than one captain.** `c.captain` is a man's rank, kept for good, whatever ship he signs on with; `board.captain` is the one in command. `board.succeed()` (each step, and as a captain signs on)
  gives a ship whose captain is dead to another of her side aboard, who keeps it even if the first is brought round. Until then the second works as a hand at any job, boarding too (so test `c === board.captain` for the man in command,
  `c.captain` for any), and may be sent anywhere (`maySend`; first of all to a friend with no captain living) or go in a prize crew, whose master he then is. If he comes to the command while he's on an enemy's deck, `#boarders` recalls him. A captain further than `HELM.relief` from
  the wheel leaves whoever's at it, or nearer, to steer till he's there (task `relief`), so she's never left unsteered by a change of captains. Kept above the pumps
  by the captain, the helm stays there when she founders (`#foundering`). `HELM` in `config.js` places the wheel.
  `Combat` emits `captain` when he falls and `helm` whenever the wheel is left unmanned (`wrecked` when it's shot away).
  A ball or ram that goes by the wheel may smash it, as it does a pump (`#wreckHelmAlong`; `helm.working` false, so
  `hand` stays null and she can't steer): the nearest hand but the captain drops what he's at and mends it as a
  carpenter (slot `hr`, duty `helm`, `HELM.repair`), while whoever had it waits by it.
* **Nothing goes on with nobody there** (`awake.js`; the owner's: his phone ran hot after he'd left the game). Frames stop of themselves when the page is hidden, but sound, work between frames and workers don't, and a page that's sounding
  is never put to sleep. So `audio.js` suspends its context while the page is hidden or the sound's off, and `land.js`'s `tick` and `townWorker.js` wait till it's back. Anything new that goes on without a frame (a timer, a worker,
  a looping sound) must ask `asleep`/`woken`/`onSleep` too.
* **Pixel art, baked once.** Everything on the map is pixel art in the colours of `palette.js` (ramps, dark to
  light, added to freely; no half-transparent pixels, but for shadows, clouds and lights, and no outlines). Every picture is painted once, at start-up, into a few sheets
  (`bake` in `sprites.js`, `bakeCrew` in `crewArt.js`, about a third of a second on a desktop; each other form of ship's
  own sheets, `lookOf`, when she's first drawn), and a frame only stamps pieces of
  them with `drawImage`: nothing is painted while the battle runs except each ship's damage layer (below) and her
  shot streaks, and only when they change. Painters return a `[ramp, tone]`, looked up in the ramps `bake` is given,
  so a different palette (night, say) is a second bake, not new art. `pixels.js` holds the scale: a world unit is
  `ART_UNIT` (5.5) pixels of art, so a ship is about 190 pixels long and a sailor 5 by 8. The zoom settles (`#settled`
  in `camera.js`, a moment after the player stops pinching, `zoomHeld`) on a whole number of screen pixels to a pixel
  of art (`settleScale`; up to `ART_MAX` CSS pixels), or, far out, on a simple fraction (`FAR`), where ship stamps
  are drawn smoothed so her planking doesn't shimmer. Below `MEN_AT` (2 screen pixels a pixel of art) each man is a
  dot of his colours, and below one each ship has a flag over her (`MARK`). The sun (`SUN`) stands in the upper left
  of the screen: a ship or gun is baked lit for each of `BINS` (16) headings to it (`sunBin`), and shadows fall away
  from it on the water. Things drawn upright on the screen (men, marks, particles) snap to device pixels with
  `snapper`. The UI, the course, ghost and firing arcs stay smooth vector lines.
* **Canvases are recycled, never cast off.** A phone frees a canvas's memory only at garbage collection and allows
  little of it, so painting pictures as they were needed once ran it out and froze the game. The sheets are made once;
  the few canvases still painted (a ship's damage layer and streaks, `into`; a raft's sail, kept in a small
  least-recently-used cache) are repainted in place or handed to `retire` (`pixels.js`), and `canvasOf` paints into a
  spare before making a canvas. **A new canvas comes only from `pixels.js`** (never `document.createElement`): out of canvas memory, a bare `getContext` gives null, and the
  frame that throws on it leaves the map black. `canvasOf`, `paperOf` (a picture painted stroke by stroke) and `freshContext` (null if there's none to be had, for a painter with another
  way to draw) first give up what can be spared (`onShortage`: the land's tiles out of sight) and try again. At the worst a picture is blank, and one that's kept is painted afresh when `wanting` says
  there's room; a land tile's ground is drawn live, and a far-off ship too. `main.js` keeps the loop running if a frame does throw.
* **One painter for every ship.** `ShipArt` (`shipArt.js`) draws a ship from above at the map's scale
  (`shipView.js`) from the sheets in `ART` (what every ship shares: guns, holes, colours, smoke) and her form's own,
  `lookOf(ship.plan)` (a look: her deck, rig, shadows, floods and fallen masts, painted to her plan at first need,
  kept by `plan.key`, past `LOOKS_KEPT` only while they're still being drawn, the frigate's with the rest at start-up). Each is drawn to her plan's
  lines (`plan.halfWidth`), and the painters take the plan (`P`): her deck (`deckAt` in `sprites.js`: planking, the quarterdeck and forecastle paler, a step up, with ladders at each
  break, bare wooden rail, gunports, the open hatch with its stair and the grating, pumps, the foot of the
  wheel and the binnacle, figurehead, lantern) for her sun bin, then the water over her deck as her hold fills (four
  looks, `FLOODS`, each shown from a share of her hold, `floodStage`; it pools in her waist first, `floodsAt`, and at
  the last stands in her hatch and grating too), wreckage (a fallen mast, `fallenAt`, a jury mast's drawn in shorter, stumps,
  smashed pumps), her damage layer, shot streaks (`#traces`, fading by real time, `TRACE`, not the battle's clock,
  which stops while the captains plan), water welling through her leaks and flying from her pumps (`#waterworks`), her guns, her men with the
  shot piled by each gun, the wheel and the prisoners' white flags (upright sprites, `fittingsOf`; a flag's stick swings from a pixel between the bars of her grating, `look.gaps`; the wheel edge on, half turned or face on by her
  heading on the screen), then her rig a mast at a time (`look.rigParts`, `rigAt`: solid canvas, yard, braces and top,
  the canvas cut down as it's shot away; a ship rigged fore and aft, `plan.rig`, carries her boom swung out to port
  and a sloop a jib), her colours (the ensign on her port quarter, its shadow drawn with hers, and
  the pennant from her main masthead), and the red crosses over a wrecked pump or a mast shot away (`#marks`; her guns carry no marks). Her pennant and ensign come from `colours(ship)` (a prize wears her captor's; her sails stay her
  own). The damage layer (`#damage`) is one canvas on her pixels' grid: the blood pools (`#bleed`, spreading in steps,
  only on bare boards of her plan, `ART.bare`; kept for the whole battle, and a dithered stain where water covers them) and each hole in `board.holes` stamped from
  `ART.bits` (a leak, a patch, a buried ball, or above water a `scar`: a gap smashed through her rail and pieces of
  plank strewn inboard by the ball's way, `dx`/`dy`, varied by its number), painted in three sizes to suit her beam (`DAMAGE`, `damageSize`; the fountain and
  ripples of a leak shrink with her too, `holeScale`), and always wholly on her boards (`holeSpot`); it's repainted only when its key changes.
  Guns are stamped on their own (`#gun`) for their own sun bin, trained toward the nearest enemy within
  `GUNS.arcHalf` (`#trainGuns`, for show only: the rules lay each gun as it fires) and leaping back as they fire
  (`recoil`); a dismounted gun lies on its back at an angle of its own (by its `id`). Open leaks throw up a fountain
  of drops (`#fountains`, `FOUNT`), each on a fixed arc of its own, so it needs no state. The ensign and pennant
  flutter through a few baked frames, hidden when she's struck; a boat's shorter pennant too. Shadows are
  laid by `layShadows` (`shadows.js`), one call for all the ships, boats and rafts before any is drawn (`game.js` `#draw`;
  the shipyard's pictures too): each ship's `drawShadow` (and `shadeBoat`, `shadeRaft`) stamps flat silhouettes on a layer
  of their own, saying where with `shaded`, and the boxes stamped (joined where they touch, so nothing is laid twice) are
  multiplied over the sea and land once by `SHADE` (`palette.js`; the trees', the clouds' and a ball's shadow too), so a shadow is
  darker sand on sand and darker sea at sea, by night as by day, and no darker where two overlap. A hull's falls as far as she stands out of
  the water; a sinking ship's draws in and is paled whole on the layer, so she must be stamped before the rest. Never draw a
  silhouette straight on the map: it's lilac. Keep one `ShipArt` per ship (it
  remembers which way each man faces, her guns' training, and her blood pools and shot streaks).
* **Far out, less is drawn**, and it must look the same. While her men are dots (`d`, screen pixels to a pixel of art, under `MEN_AT`), each ship
  is painted on a canvas of her own (`FarPicture` in `shipView.js`, `FAR`; under one, her shadow too) only as often as a man takes to walk about a pixel of the screen
  (11 times a second at 1, 4 far out; sooner with a fire aboard) and stamped whole in between, turned with her as she swings, so anything new `ShipArt.draw` shows is up to a quarter of a
  second late there, and must lie within `ShipArt.reach`. Each ship has a moment of her own to be painted: many in one frame hold it up. Her far-off flag and wheel (`drawMark`, under one) are drawn live over it, and a sinking ship is always drawn
  afresh. Under one, smoke, spray and foam are thinned (`thinned` in `pixels.js`; each particle's `lot` says whether it's one of those
  shown) and the puffs left drawn bigger (`thickened`), in `effects.js` and `fireArt.js` alike. Ropes are plain strokes.
* **Surgeons** (`SURGEON` in `config.js`). The `surgeon` duty gives one slot to each body on her deck
  (`#assign`; key `sg<team><id>`, kneeling inboard of him, `#surgeonSpot`). `#tend` works on one of her own
  (`!d.aboard`, fewer than `maxWounds`) for `reviveTime` seconds of work (`d.care.t`), then `#revive` (half the
  time; the surgeon's own `revived`++, listed with his kills) or sets `care.drag` and shoves him to the rail; anyone
  else is shoved over at once. In a battery he's dragged instead to where the way in is and down it, and laid out there on the ground (`#wayLaid`, `boarding.slain`; the sea may be nowhere near), all the way at one pace. In a prize or a battery taken, whose crew the men are goes by `board.team` (`mannedBy`), and nobody
  is ever left dead for want of a berth. Over the side he's
  `c.gone` (dead and no longer on deck): anything that draws or counts the dead must skip `gone` men. A man's
  `wounds` (0, 1 a wooden leg, 2 two wooden legs) and `fitness(c)` (`shipboard.js`, 1 less `woundPenalty` a wound)
  scale everything he does: `#walk`, gun loading (`g.hands`, the crew's summed fitness: they work at their mean
  pace), `#gunTimes`, pumps (`p.crew` sums fitness), carpenters, riggers, musket reloads, CPR and
  `boarding.#strength`. `c.falls` counts his deaths (blood pools are keyed by it). The board queues `notices`, which
  `Combat.#fate` turns into `revived` (with `wounds`) and `overboard` events (a splash, in `game.js`). The crew
  sheet has a row for each look and number of wounds: one wooden leg, then two (`pegRows`).
* **Crew orders.** `board.duties` is the captain's order of duties (`DUTIES` in `config.js` is the default; the
  AI re-orders it each turn in `planDuties`, carpenters up when holed and above the guns when sinking, `AI_DUTIES`).
  **Carpenters** (`carpenters`) are one duty for all that's to be mended, done in the order of `CARPENTRY` (the wheel, pumps, leaks,
  masts and sails, deck; `carpentry(work)` in `#assign` gives the rank), each work with its own number of men still. **Marines**
  (`marines`) are both the `board` and the `repel` slots, as her orders have it; `muskets` are called Sharpshooters on the screen.
  `#assign` ranks each job by its duty's place in that list plus a fraction within the duty; once she's
  about to founder, the pumps and the carpenters jump to the head, keeping their order (but only for the wheel, pumps and
  leaks: sails and deck stay where the duty was, `later`), except that the helm and marines stay above them if the captain put them there (`#foundering`; the firefighters never do: full of water, she burns slowly). Posts held by men fighting (`held`) count
  as filled, so the hands left over go to the next job, not idle. A leak takes
  `HOLD.leakCrew` carpenters, the second only after every leak has one. The last duty, `idlers`, offers a place
  somewhere about her deck (`idleSpot`, job `idle`; `plan.idlers`, scattered from stern to stem with a pair here and there, `IDLERS`) to every hand, so it soaks up all that are left when its turn comes: moved up,
  it starves every duty below it (above the muskets, nobody fires one). Idlers are dealt out last and stay where they are, while the nearest of them takes any real job that comes up. A man with no task counts as an idler
  (`crewByDuty`), and a transfer takes idlers first. `muskets` likewise has a post for every hand (`plan.rail`, rank
  behind rank from the rail facing the enemy across her deck, `#railSpots`; packed closer on a deck too small), so
  moved up it starves the duties below it too. Hands are dealt out once, from the head of the list down, and never
  go back up it: whichever of these two stands higher takes everyone left there, and a duty below both gets nobody
  (with no enemy within `MUSKET.standTo` of musket shot, `Ship#musketRail`, the muskets offer no posts and the hands
  pass on down: to the swabbers and the bailers).
* **The condition panel** (`deckView.js`) shows the ship on show on one side's card (`deck.team`; no tabs: another
  card turns it), headed by her name, her kind (`classOf`, `setNames`), her speed in knots (`knotsOf`, `KNOT`), between two
  arrows that step through the ships of the side on show (`onStep`, `game.#stepShip`; it
  takes yours in hand, and never moves the camera), and is kept simple: gauges drawn in the page, not on a canvas (the hold's tank with the level at
  her last sailing, `game.waterMarks`, and a single bar of leaks against pumps, a block for each open leak from the
  left and each manned pump from the right, `#flow`, and under them her deck, `#fire`: charred, part burnt, alight and sound, with a mark at the
  share that blows her up, `FIRE.magazine`, which stands still while the fire comes to it, the three bars all of a length; hands with her striking mark; a bar a mast, `#masts`, its outline her share of the sail as rigged
  (`area`) and its fill what draws, bow to the right as the guns are, and a figure for the whole; across the panel above them a tile a gun, all one size, `#guns`, laid out on
  the outline of a ship (`HULL_OUTLINE`: any ship, not her own plan). Sister ships share a cached plan, so a tile finds
  its gun by its `id` on the ship now shown, never by the gun it was made with. Each shows its shot from
  `SHOT_ICONS`, a reload ring and the seconds from `board.loadLeft`, a red cross, `DISMOUNTED`, once dismounted, and
  on a ship whose orders the viewer can't see, `can` null, only what's in it, never her chosen shot: `UNKNOWN`, a question mark, while it loads), at
  most one warning, the button to the crew orders (▲/▼ per duty and a grip to drag it by, `#liftDuty`, `#carryDuty`, the list scrolling while it's held near either end, `#scrollCarrying`; Reset), and the repairs under way (`#repairs`: a
  tile each, a leak's picture, `LEAKS`, by the share of her hold it fills a turn, `LEAK_STEPS`, an `icons.js` picture or, for a fallen man the surgeons may still save, his standing `portrait` from
  `crewArt.js`, in a ring filled by `--f` like a gun's reload, its badge the seconds of work left, `workLeft` in `shipboard.js`
  at the summed fitness of the men at it; the panel scrolls). Tapping a duty's name unfolds the
  men at it (`#unfold`, `#men`, from `crewByDuty(ship)` in `boarding.js`: the very men the hands gauge counts,
  `homeHands`, each under the duty of his task, whether or not he has reached it, so the rows always add up to it;
  the grapples and a party going across, `EXTRA`, get unnumbered rows above the order while anyone is at them): his `portrait`, `c.name`, legs, `fitness`, `fightStrength`
  (`boarding.js`, as if repelling at home), `c.kills` and `c.battles` (1 but in a campaign, which adds to it). A ship
  that's sunk shows her people on a raft in red (`adrift`, `raft.from`), and a tap on the raft opens her panel (`game.#raftOf`). On a wide screen it floats in the middle of the sea between
  the cards and the buttons, and the camera doesn't pad for it. `deck.orders.can(ship)` in `game.js` says who may see
  or change them (`'edit'` only for the planner, `'view'` for any other ship afloat, the enemy's too) and
  `deck.orders.own(ship)` whether they're the viewer's own side's, for the note under them. Turning to another ship or
  leaving the crew orders folds the lists of men (`#foldAll`), and `game.js` closes the panel as the ships sail and
  again as a turn's planning begins, so no turn starts with it open. Keep it up to date by changing only what changed in the page. `game.#drawRings` rings the ship it
  shows on the map (and in a fleet action each card's ship), with `drawShownRing` from `overlay.js`.
* **Names and kills.** `names.js` (`nameCrew`, called by `Ship`) gives every man a name for the voyage, of the
  age of sail and of any length (a good many of them jokes, the owner's wish), British for the player's side and French for the enemy's,
  from shuffled pools so few repeat; `sailorName(team, taken)` is one more for a campaign's sailor. Ships are named by `nameFor(team, k, hull)` from `SHIP_NAMES`, real English and French ships of the time, by the kind they were (the owner's). `#setupBattle` names the captain of each side's first ship for its admiral
  (`admiralOf`) and marks them both `admiral`: he has a look of his own (`ADMIRAL` in `crewArt.js`), and she flies his
  broad pennant beside her own (`BROAD_PENNANT`, down with the mast) and his flag at her starboard quarter (an open boat's
  from the middle of her transom, in place of her pennant), `admiralIn` in `shipArt.js`, until she's struck or taken. A kill is credited in
  `Shipboard.#kill` to the men in `board.blame`, set around a hit (`#blamed`) from the shot's `by`: a ball carries
  its gun's crew (`gunCrew`, queued with the broadside in `combat.js`), a musket ball its marksman, a melee its winner.
  Each enemy among them gets `kills++`, whether or not the fallen man is later brought round.
* **The crew figures** (`crewArt.js`) are upright pixel sprites standing on the top-down deck, always upright on the
  screen whichever way she heads, drawn whole screen pixels to a pixel of art, the nearer (lower on the screen) over the further.
  Each is a cell of the crew sheet: his side, his look (`lookOf`, from his number, never his job; the captain has
  his own, hat, coat and white breeches), his wounds, one of four views (`viewFor`, with some hysteresis; the left
  is the right mirrored) and one of the `FRAMES` (stand, walk, work, ram, kneel, reach, fight, aim, load, sit,
  row, jig), drawn by hand as rows of letters in `FRONT` and `SIDE`. `ShipArt#frameOf` picks the frame from his job and
  the clock (a few of her idlers at a time dance a jig, `JIG`, `#jigging`, only for show; `CREW.animRate`; the walk is two frames at `STEP_RATE`, jerky on purpose); only the frame depends on
  the job. The fallen are `DEAD`, lying across the deck in their pool. `raftArt.js` draws the rafts the same way:
  every man aboard (`raft.men`), each given a place and an attitude for that raft (`planOf`: one hails from a cask,
  drawn over the rest; others sit, slump, lie or reach toward the nearest ship, `toward`); the jury mast and its
  tattered sail stand upright over them, drawn last (`sailSprite`). A ship's boat is painted by a `ShipView` of her own, as a rowing boat is (`game.boatViews`); `boatArt.js` is only the beach's.
* **The map** (`game.js` `#draw`) is a 2D canvas, drawn sea, land (`game.land`, `land.js`), ships' shadows, fans, arcs, course and ghost, foam,
  ships, grapple lines, smoke and shot, clouds. Particles (`effects.js`) are squares of the palette; give one
  `cols`, the colours it passes through as it ages (`fine`, drawn smaller close to, and `near`, seen only there: a shell's column of water). It is drawn every frame only while something moves (`#busy`), otherwise at `IDLE_FPS`, to spare
  the battery: if you add something that animates while planning, add it to `#busy` or accept it at that rate.
  `main.js` runs a frame at every beat of the screen, however fast it beats (the owner's choice: caps at 30 and at 60 were tried and taken out);
  if drawing takes too long for that (`DRAW_MOST`), the map is drawn coarser (`#adaptResolution`). A frame may be any length: anything that moves must go by `dt`, never by a frame.
  The view (`camera.js`) frames the action unless the player has pinched or panned (`rig.manual`) or the telescope
  follows a ship (`rig.follow`: `watch`/`unwatch`, `track` from `#frameCamera`; `update` carries the view along with
  her and eases her to the middle of the clear sea, `pad`). It trains on `game.#lookout()` (the ship last chosen,
  `game.picked`, set by `#choose` from a tap, a tab, a card or **N**, which also swings a following glass to her);
  first at a close `DETAIL_SPAN`, then at whatever the player pinches (`followScale`). A pinch's drift (`panBy` with
  `pinch`) keeps it on her; a drag or a second tap on the telescope lets her go, leaving the view manual where it is.
  Of two captains, each begins his turn with his first ship in hand and the glass laid on her (`#layGlass`, `rig.layOn`,
  `rig.laid`) at the `zoom` he ended his last with, or following her if it followed one (`game.looks`); `release` as he ends it.
  **The chart** (`chartView.js`): drawn back till nearly the whole map is in sight (`rig.charting`, `NEARLY_ALL` in `camera.js`; the owner's: no sooner), out to all of it, `#draw` hands over to `#drawChart`: the land as the map page's picture has it (`surveyed` in `sketch.js`, 400 pixels a side, made a little at a time
  once the battle's map is painted, or as it's wanted), the zones, the arcs and the rings, and a small mark for each ship and boat; no shot, smoke, men or water bars. While planning, the course of the ship in hand (`#helmFor`) alone is shown and plotted there, her ghost a pale mark (`drawGhostMark`),
  her ring small (`ringOn`), and a press on it that never moves a tap, to choose a ship whose mark lies within it (`#chartGrab`, `taps`). `ShipView.keep` keeps each ship's picture up meanwhile. By the owner's choice it's otherwise as simple as that.
  He may look anywhere on the map at any time (`#hold`).
  What lies off the screen isn't drawn (`camera.inSight`, with a margin): ships, their shadows, rafts, boats and
  particles. A ship out of sight still calls `ShipArt.keep`, which keeps up what her picture remembers from frame to
  frame (each man's facing, her guns' training, her bloodstains, the shot streaks' age), so she comes back into view
  just as if she'd been drawn all along: anything new that `draw` remembers must be kept there too. Her cached
  pictures must depend only on their keys, never on when they were painted.
* **Orders persist.** "Fire as she bears" is a standing order per side (both start on); `#orders` in `combat.js`
  fires each manned, loaded gun the moment it bears. It's her marksmen's order too: holding fire, `#muskets` shoots
  only at boarders on her own deck (and no marksman anywhere fires with one of his own side in the way, `clearShot`: he picks another man, or looks again in `MUSKET.look`; before that a crew shot down about nine of its own in repelling a boarding), so the Fire button works on a ship with no guns, and the AI's `planFire` gives
  the order for the muskets alone when no gun of hers is loaded or will be this turn (so it costs her no broadside). Gun captains pick where to aim in `#chooseAim`. `grapple`
  (starts off) and `board` (starts off, which is "defend": grappled, her hands stay home and repel) stand the
  same way in `ship.orders`, copied to `activeOrders` when she sails. `surrender` (strike her colours, at any time)
  `scuttle` and `burn` (`ENDINGS` in `game.js`: one of the three at most, chosen in the strike button's sheet, `askEnding`),
  and `transfers` (parties of hands to send, `{to, n}`, by **Launch boats**) last one turn: `beginTurn` clears them once copied, and
  `beginPlanning` clears them too; `board` is cleared there unless she's in a grapple (`game.#grappled`), which is
  also when the UI lights its button; the same goes for the AI. A boat is sent to another ship by `boat.orders.to`,
  copied to `boat.retarget` when the ships sail. `anchor` stands. All of these sit behind the crew-orders trumpet (`#btn-orders`,
  `ui.toggleOrderSet`; put away as each captain ends his orders and as the turn ends, the owner's), in two rows by their kind, `.order-group`: for the fight, and for the ship and her people. Each keeps its place, dimmed when it's no use.
  `ship.orders.target` (an enemy, or null) stands too: `#firstOf` puts her at the head of the ships her guns try, and
  `mortarMark` lays on her if it can. The player gives it by the Target button (`toggleTarget`, `picking.mark`, the map cleared
  as for a tow, `#choosing`, then `#mark`), for the ship in hand alone, never her fleet (the owner's choice), to be had only with two or more enemies or a neutral about (`#mayMark`); a plain
  tap on an enemy only ever puts her on her card, by the owner's choice. The AI marks nobody.
  In a fleet, `Combat.#sightFoes` sets `ship.foes` (enemies in the fight, nearest first; `ship.foe` the first),
  `#orders` fires at the first that a gun bears on, and `#fouled` holds fire while a ship that isn't an enemy in
  the fight lies near the line of fire (or just beyond the target). Aim memory is keyed per target only when
  needed, so a duel runs as before.
* **Batteries.** A ship's `board.batteries` are her broadsides (`SIDES`) and, if her plan has bow guns
  (`plan.bowGuns`: a ship of the line's pair of chasers, an oared hull's slide gun and the guns beside it, `SLIDE`),
  `BOW`. Anything that fires, bears, trains or mans guns loops over her batteries, not `SIDES`, and goes by
  `facingOf(side)` and `arcOf(side)` (`config.js`; the bow guns ±`CHASER.arcHalf` about the keel), `sideNormal`
  and `inArc` (`ship.js`). Her bow guns fire whenever either broadside is ordered to fire (`ship.ordered`), have an
  arc of their own ahead and a column of tiles at the right of the condition panel. A ship of the line's chasers fire
  round shot only (`ship.ammo.bow`) and have no shot button; a ship whose guns are all in her bow (`ship.bowOnly`, a
  galley or gunboat) loads them with any shot, chosen by either shot button (`shotBattery(side)`, both showing them
  in `--bow` white; `board.reloadOf(side)` for their ring), and the AI never gives her chain. Each gun has its own
  weight (`g.w`): the chasers are light whatever her broadsides are; the slide gun is `extraHeavy` (`slideOnly`,
  never offered for a broadside), the galley's guns beside it heavy. Her weight's `hit` scales
  the chance its ball holes her below the waterline (`breach`) and dismounts a gun it strikes. Losing every gun
  never makes a ship strike: only her hands (`strikeAt`) or her captain's order do; the AI then runs, rams or boards.
* **The mortar** (`MORTAR` in `config.js`; a hull's `mortar`, `plan.mortar`, her one `bowGuns` entry; its weight, the design's
  `mortar`, is `mediumMortar` or `heavyMortar`, `MORTARS`, known by having a `blast`, the share of `MORTAR`'s burst distances
  its shell reaches, which the shell carries, `ball.blast`). It throws only `AMMO.shell` (`mortar: true`), which any code that turns through kinds of shot must leave
  alone. `arcOf(side, plan)` and `nearestOf(side, plan)` take her plan: it bears 90° either side of her bow, from
  `minRange` out. `Combat.#layMortar` lays it on the best of `mortarMark` (never near a friend or a ship out of the
  fight), leading his course by the shell's time of flight, over land and hulls alike; `#lob` throws it, and
  `#shellDown` bursts it as it comes down (`shellHit` in `shipboard.js`: men, a gun, pump or wheel, a mast, then fires by
  `ignite`, no hole): events `burst` (`ship`, or null and `ground`) and `plume` (in the sea, no harm). One that touches the steps to a battery's magazine (`onSteps`, `plan.steps`, `MORTAR.girth`) doesn't burst (the owner's): event `downSteps`, it bounds down them (`Combat.tumbling`, `Tumble` in `fireArt.js`), and the battery goes up (`magazine` with `shelled`, then `exploded`); begun at a turn's end, the turn waits for it (`tumbleOn`). So the mortar is laid on those steps (`markOf`, `mark.at`). How far astray it falls
  is `shellSpread`: from `first` to `best` by what her gunners have learnt, which is his range (`ranged`, `#fixOn`, shell by
  shell at a slow mark, lost as he alters his way or she shifts, and wholly once she throws one at another: one mark at a time) and their own ship's motion (`ship.steady`, `#settle` in
  `ship.js`, gathered over `settle` turns lying stopped, whatever he does), plus her own way and turning. The planner
  sees it as a ring round the mark (`game.#drawFall`, `HALF_FALL`). The AI sails her by `bombard` (`BOMB` in `ai.js`: lies off and still,
  runs once an enemy is inside her least range), places her at the back of the zone, and closes with an enemy's quickly
  (`mortarOf` in `evaluate`). A particle with a negative `age` waits (`effects.js`), as the plume does.
* **Guns over the side** (`HEAVE` in `config.js`). `ship.orders.heave` (gun ids, for one turn, stashed with the
  two-player orders) is applied in `beginTurn` by `board.heaveOver`: each gun is cast loose (`g.heave = { f, wreck }`,
  `working` false, so nothing fires, loads or mans it) and `#assign` gives it `HEAVE.crew` `swabber`s (duty `swabbers`)
  just after the helm, standing inboard of it (`#swabberSpot`), who shove it out (`#shove`, `heaveAt`: from her port,
  or where a dismounted one lies, halfway to her rail over the first `HEAVE.knee` of the work, then beyond it) in `HEAVE.time` by its mass. Then `g.over`, `board.overboard`++
  and a `heaved` notice (a splash). `Ship.step` then sets `ship.stats` to `lightened(ship.built, gone)`
  (`shipyard.js`): her acceleration by mass, her turning by load, her top speed unchanged. The condition panel's gun
  tiles are buttons (`#tapGun`, `#asking`: the `.heave-ask` row, Yes or No; `deck.orders.heave`); `belayHeave` drops
  the order when she's commissioned as a prize. The AI heaves dismounted guns when it runs or closes to board unarmed.
* **Jury masts** (`JURY` in `config.js`). A mast down for the first time (`!m.up && !m.jury`) hangs over her side
  (`#wrecks`) until up to `JURY.crew` riggers (carpenters' work, `sails`, a partial group about her stump, `#juryRiggerSpot`,
  ranked before mending canvas) give it `m.raiseWork` man-seconds (`#raise`, `m.raising`); then she's `up` again with
  `m.jury` set and fresh canvas, and a `jury` notice. A jury mast drives and steers her by `driveOf(m)`
  (`JURY.height` × `spread`, in `sailFrac` and `steerFrac`), so a one-masted hull makes about half her speed and
  turns about half as far in a turn at it (slower, she turns sharper, which offsets the worse steering); her yards spread `yardOf(m)`, for shot through the rigging, and `shipArt` draws
  her yard and canvas that much shorter, without braces or jib (`part.short`), and her wreck shorter if she falls.
  The AI moves `carpenters` above the idle guns while one waits and she has under `AI_DUTIES.juryBelow` of her canvas.
* **Swabbers' other work** (duty `swabbers`; the gun heavers above are swabbers too, but rank just
  after the helm wherever the duty stands). A fallen jury mast hangs over her side (drawn by `#wrecks` until `m.cut`)
  until up to `CUT_AWAY.crew` swabbers (a partial group, `addSome`, at `#cutterSpot` along the rail it fell to) give
  it `m.cutWork` man-seconds (`#cutAway`, `m.cutting`); then `m.cut`, `board.overboard`++ (so `lightened` takes its
  spars' weight, `stats.spars` by its `area`) and a `cutAway` notice (splashes).
* **Fire** (`fire.js`, `FIRE`, `BLAST` and `SCUTTLE` in `config.js`; the pictures in `fireArt.js`). `board.blaze` is a
  `Blaze` (null until she's first alight, so a battle with no fire runs exactly as it did; `board.fire` is the guns'):
  a grid of squares (`FIRE.cell`) laid on her plan, each `lit`, `burnt` (charred), with `fuel`, `wet` (throws taken) and
  `mend`. It starts only from `burn` orders, blast debris and a burning ship within
  `FIRE.leap` (`Combat.#firesLeap`: a lit square at her rail lights the squares across from it as `Blaze.step` does those beside it, the readier the longer the two have lain together, `FIRE.beside`, and never while one passes the other faster than `FIRE.passing`; event `caught`) (`ignite`, `setAlight`). `Ship.step` runs `board.burn` each
  step: `Blaze.step` spreads it (`spread` a second a neighbour, `corner` for a diagonal one, leaned by `wind`, cut by `damped`, the
  water in her hold), then a pump or wheel on a burning square goes (`gear`; never her guns, the owner's choice, though nobody mans one on charred deck, and her deck furniture is painted in her planking, so it chars and comes back with it), canvas and masts catch from the deck at their foot
  (`#burnMast`, never set alight directly; a mast that falls by it, or alight, is `charred`: drawn black, with no canvas), and `#burnMen` deals with a man whose square is burning. `#fireSlots` makes
  the jobs: `firefighter`s (`#bucket`: to the rail nearest the fire they can reach, `fill`, back, and the water thrown the
  moment they're within `reach`, so nearly all their time goes in running), each slot made for a man already told off
  (`from`, the part of the deck he's on, `#whereabouts`), with no cap (the owner's choice): every hand the duties above can
  spare, however small the fire, told off the moment she catches; carpenters for charred squares and then scorched ones
  (`blaze.worn`, work by how black each is, `char`; carpenters' work, `deck`, target `isDeck`, `menders` at once, each man going on to the
  nearest; `wrights` of them ranked with the mending of the wheel while her burnt wheel stands on charred deck) and waiting places clear of it. Only firefighters
  (`brave`) cross charred deck, at `careful` of a man's pace: her deck is cut into `patches` (sound) for everyone else and `stretches` (not
  alight, charred or not) for them, and one left out on charred deck comes back to the nearest sound square. Nobody
  crosses a burning one. Everyone walks by `blaze.via` (null, a
  waypoint, or `STUCK`), and a slot he can't get to is never his; anything new that moves a man on a deck afire must use it.
  The water in her hold damps the spread alike all over her deck, wherever it's drawn. A ship `settled` has `board.awash`
  set: `Blaze.drown` puts out every square at once and nothing on her deck will light, her magazine is wet and her masts
  stop burning, but canvas already alight burns on. `blaze.fuse`
  runs once `share` (each square alight or charred in full, and one part burnt by its `char`; the owner's) reaches `FIRE.magazine` and she has `board.powder` (any gun), and always runs out in the turn it
  began (`Combat.update`); the turn then waits for her to go down (`fireworks.blowing`, in `game.frame`; the rules stand still); then `Combat.explode`:
  `boarding.blowUp` picks the survivors, `ship.explode()` (`exploded`, counted long sunk: no wreck), `#blasted` treats ships
  close by as rammed by her, `BLAST.kill` (rings from her side × `burst`, her size) kills men on any deck (`blastMen`, event `felled`) or in a boat (`blastBoats`), and a dice roll a square starts fires within `debrisReach` (nearly as far for a small ship). The falling
  wreckage is only for show and decides nothing. Without powder she's `gutted` at 90% and fills. `board.condemned` (burnt by
  order, `firefighters` still last) has no firefighters nor deck menders, and `#feed` lights her again if it dies down, so a burn order always ends her;
  it lights `FIRE.set` of her deck, then `#feed` steadily more while the water in her hold damps the spread (`kindled`, `FIRE.soaked`), and the
  fire can't reach her powder until the third turn (`FIRE.train`). She doesn't strike for want of hands, may send off all but her captain, and any line between her and the other
  side holds by itself (`link.fast`, refreshed to `GRAPPLE.fast`; nobody is told off to it, and `ropes` draws it with nobody there); moving the duty up, or a new captor, calls it off. The AI (`ai.js`) keeps clear of a ship afire
  (`peril`, `heat`) and out of reach of its flames, casts off from one well alight and throws no irons at one. By the owner's choice it knows nothing of fireships: it never burns a ship, and with
  her deck alight neither runs an enemy aboard nor throws her irons.
  Events: `setAlight`, `caught`, `scuttling`, `burnt`, `leapt`, `burned`, `magazine`, `exploded`, `debris`, `blasted`.
  A ship's `Scorch` (in her `ShipArt`; `mind` keeps it up out of sight too) stamps the charring, flames (among her men,
  nearer over further) and burning canvas; the battle's `Fireworks` holds the smoke (`SMOKE_MAX` for all of them) and each
  `Blast`, whose pieces are the ship's own picture broken in two. `lab/fire.html` is a bench on the same rules and
  pictures: use it to tune them.
* **Going over the side** (`overboard.js`): on a `raft` event her people (already on the raft by the rules) are drawn
  running to the rail, leaping and swimming to it; `drawRaft` leaves out those still `coming`. Only for show (but men swimming to a friend are where the rules have them).
* **Bailers** (`BAIL`, duty `bailers`, below the muskets and the swabbers): a duty like any other, with no rule that
  calls all hands to it. `board.bailOn` from over `BAIL.from` full (a trace) until below `BAIL.until`; `#assign` then offers a place for every man (`#bailSpots`, along
  both rails from her middle, then rows further in, each its own target); each man there adds his fitness to `board.bailers`
  (reset every step), and `board.pumping` includes `bailing` (`bailers × BAIL.rate`), so the water, the panel's flow
  bar (one `bail` block) and the AI all count it. The AI puts the bailers among its saving duties once she's
  `AI_DUTIES.bailWater` full, or has no pump.
* **Oars** (`OARS` in `config.js`). A galley or gunboat has `plan.benches` (an oar each, the middle pair first) and
  `stats.rowers`, the men she was built to row with. The `oars` duty puts a `rower` at each bench a pair at a time;
  `board.rowing` sums the fitness of those at them, and `ship.rowFrac` is that against her rowers. Her speed is
  `speedCap(sailFrac, stats, rowFrac, hands)`: the cube root of her sail's and oars' speeds cubed (`stats.sailSpeed`,
  `stats.oarSpeed`; shot-away canvas and short hands cut only the sail). With `OARS.pivot` of her pull at the oars
  she `pivots` (`movement.js`): full turning down to a standstill (`maxTurnFor`'s `pivot`), her command marked
  `pivot` so `Ship.step` turns her whatever her way, and `commandToward` also faces her toward the point dragged
  to. Oars steer her as canvas does (`steerFactor`). A hull with no masts counts her `sailFrac` and `steerFrac` as
  whole. In a boat with no helm a man alone (`#assign`) sits amidships instead (`plan.scull`, slot `scull`) and is drawn
  with a pair of oars; he pulls no harder for it. `shipArt` draws an oar from each manned bench (`#oars`), all pulling to one stroke while she moves, and the
  condition panel lists the duty only on a ship with oars, and mending sails only on one with masts (`shownDuties`).
* **Boarding** (`boarding.js`, run by `Combat.update` after collisions; `combat.boarding`). Each step it works out
  `ship.melee` (where to throw the irons, muster the boarding party or stand to repel), which `Ship.step` passes into
  `board.update`, so `#assign` adds grapple (straight after the helm), `board` and `repel` slots. It throws and
  holds the lines (`links`: anchors `la`/`lb` in the frames of `link.a`/`link.b`, which needn't be the order the
  ships are paired in, so always go by `link.a`; `link.gap` is seen from `link.a`; hauled in to `GRAPPLE.rest`
  by `haul`, which corrects positions after both ships move, pulling at the irons so a ship held off her middle
  swings as well as moves), sets `ship.lash` so lashed ships share one speed, moves boarders
  (`c.goal`), runs the fights (`fights`: `sides`, one man each, never joined; strengths from `MELEE`),
  surrenders (`#capture`, `ship.capture(by)`) and rafts. Where a man is:
  `c.home` (his ship), `c.aboard` (the enemy's deck plan when he's on her deck, and then his x, y are in **her**
  frame), `c.prisoner` (in the hold of the ship he's on), `c.raft`; `c.fight` while he fights. Anything that
  looks at the men on a deck (shot, grape, muskets, ramming, the drawing) must use `board.onDeck()`, never
  `board.crew`, and counts of hands in the fight skip prisoners and rafts (`crewAlive` does). New events:
  `grapple`, `castOff`, `boarded`, `melee`, `captured` (with `freed`, and `possession` when she'd already struck),
  `yield`, `retaken`, `raft`, `rescued` (with `joined`), `tangle`, `struck` (`ordered`, struck to nobody).
  **Rowing boats** (`dogged` on the hull, `ship.dogged`): her people never strike or yield while one of them lives (`ship.unyielding`,
  `strikeAt` 0, her boarders never cut off), so anything new that makes ships strike must skip her. One hand (`GRAPPLE.dogged`) leaves his oar only once she's in
  reach, and her irons hold with nobody at them (`madeFast`; one rope, `thwart`). The last man in her may board though he's her captain (`board.captainGoes`), and
  with no room on her deck to stand back, each repels where he is.
  **Struck ships.** `ship.surrendered` (struck, not yet taken, not sinking): `Ship.step` still runs her
  `board.update` with `struck`, so her people pump, plug, mend and tend the wounded but man no guns or muskets;
  `Combat` never fires on her (`#orders` aims only at ships in the fight) and `#fate` still sinks her when her hold
  fills. The first enemy who stands on her deck takes her without a fight (`#surrender`). Until then she may send all her people, captain and all, to a
  friend still fighting (`maySendTo`, `game.#commands`, her only order: `beginTurn` copies nothing else).
  **Boats** (the owner's; `BOATS` and `TRANSFER` in `config.js`, `boats.js`). Each ship carries `stats.boats` rowing boats (`boatsFor` in `shipyard.js`: a straight line on length by beam from the shortest sloop's 1 to the longest ship of the line's 5; a hull with `boats: false`, or a fort, none),
  less `ship.boatsLost`; `ship.boats` is how many are aboard now. `boarding.transferTerms(from, to, planned, taken)` says how many may go (each ship keeps `minCrewOf`, counting her side's men in the
  other's hold or idle on a struck deck, `handsOf`), what stops it (`why`) and how, `mode`: `over` within `TRANSFER.lineGap`, `boat`, `foot` (battery to battery) or `fetch` (a battery's people, in the boats of the ship they're going to). To a ship the enemy holds (`heldAgainst`) they board, and the sheet
  warns and asks twice, a button's `confirm`. A boat holds `BOATS.crew`, and `BOATS.rowers` of them stay in her, told off over and above those asked for, so 14 go across; a friend takes no more than her `berthsFree`. `send` tells off the men (`c.transfer = op`, job `transfer`), an op in `boarding.ops` for each boat.
  A `Boat` (`boarding.boats`, never in the fleet's card) is a rowing boat in full: her own `Shipboard` (`board.boat`), with her plan, oars, holes and water, so her people plug, bail and row by the same rules and a ball strikes her by the same code. Men in her keep `c.home`, and have `c.raft = boat`, so everything that skips
  rafts skips them (`Shipboard.adrift` tells her own board from the rest). Her `state` goes `load` (made fast alongside, `fast`, at a place of her own, `placesBy`, while they leap in, `#load`), `row` (`#ply`, `#pull`), `up` (they go up the other's side, `#goUp`, or ashore, `#land`) or `take` (lying off a battery for its people, `#takeIn`), then `row` again `returning`, and `up` at home, where she's hoisted in. Boats keep clear of each other by `giveWay`
  and `keepApart`, of hulls by `#skirt` and `#shoulder`, and wait their turn off a landing. `mayPullTo` says where one still `laden` may be sent instead (`retarget`, taken up by `#turnTo`, loading or under way); one fetching, or with only her rowers in her, goes nowhere else.
  **All of a company is sent on, or recalled, as one** (`companyOf`; the owner's), and keeps together, with a company of its own from then on. Sent on to a friend, a boat stays with her for good only in place of one she has lost (`roomForBoats`, `boat.stowing`, her rowers signing on too), if there are berths for all in her; the rest land their people and row home. `redirectTerms` reckons all that up for the sheet, which warns and asks twice.
  **Boats sent off together** share `op.company` and row in a bunch (`inCompany`: two ranks about the middle of them all, those ahead easing and those astern pulling up, two who'd have to cross changing places), lying on their oars near the ship till the last is filled, as far as `BOATS.breakOff` from her goal;
  then each makes for a place of her own, bows on (`BOWS_ON`, `numbersBy`, `placeBy`; alongside only at home), `#uncross` having any two whose ways would cross change places. At one the enemy holds, each throws her iron (`#hook`, `boat.iron`: `GRAPPLE`'s reach and times, event `grapple`, but kept out of `links`, as only the boat ever gives to it) and her men go up at once, boarding whatever
  the orders of their ship (`c.pressOn`). **All a side's boats at a ship count as one grappled with her** (the owner's: a small ship hasn't room for them all at once): `#countBoats` sets `ship.boarders`, the men still in them waiting to go up, which `muster` adds in and so does the test for boarders cut off.
  If her goal is lost (`#bound`) she turns back, to her mother or, if she's lost, the nearest friend (`#haven`), for good. An enemy ship that touches her is her goal (`boatFouled`): her men board.
  `#landed` enlists them in a friend (never one of their own side struck to nobody: `canReceive` refuses her), sends them in as boarders on a ship the enemy holds (cut off, so once all are up `#surrender` makes them yield if too few), or takes
  possession of a struck ship (`#capture`) whatever her numbers. Guns fire at a boat only when no ship bears (`Combat.#atBoats`, at most `gunsAt` guns a boat; `boatHit`). One sunk or given up (`#lose`) puts her people on a raft and her mother is a boat the fewer, `hurt.boats` in the campaign till he repairs. **Berths** (`stats.berths` less her own people alive and
  not held, and anyone else on her deck; none on a ship built without them, such as `SHIP`'s headless defaults) also cap a raft's castaways of her side (the rest stay on it). Events: `transfer`, `boatLowered`,
  `boatAway`, `boatHit`, `boatSunk`, `boatFouled`, `boatTurned`, `boatBack`, `boatHome`, `noBerths`, `noBoat`, `transferred`
  (`boarding` if they went in as boarders), `rescued` (`left`: how many there was no room for). The AI sends hands in `ai.planTransfers` (all it can to a consort from a ship ordered burnt or made fast to one; boarding by boat only a near enemy with few hands, `BOAT_BOARD`). In the UI, **Launch boats**
  (`game.startTransfer`; so named for a battery's people on foot too, the owner's) outlines the ships she may send to (`picking.send`, `#drawTransfers`); a tap opens the sheet
  (`ui.showSheet`: both ships' crews side by side, chips that open each one's condition panel, `#zoom`; `#terms` reckons in the other orders given this turn); a tap on her
  boat while planning (`#boatAt`; within a course ring too, where a press that never moves `taps`) offers Recall and New target for all her company (`#openBoat`, `#pickFor`, then `#openRedirect`).
    **Fleets.** `board.others` holds every other ship's board. Each man is a `Hand`, whose `aboard` keeps the `guests` of the deck he's on, so
  `onDeck` and `prisoners` look only through the crews of ships that have somebody aboard (`#strangers`): always set `c.aboard`, never go round it. Who
  holds a ship is `ship.side` (her team, her captor's once taken, null if sinking or struck to nobody); `hostile`
  in `boarding.js` compares sides, so a captured consort can be boarded and retaken. A ship may be in several
  links but throws irons only once (`free`). `#surrender` handles an ordered strike (to the enemy with most men
  aboard, or lashed to her), a prize crew outnumbered by her own side's boarders (`#retake`: they yield, her people
  are freed, `#free`, and she fights again with `ship.retake()` if she has hands and guns enough, else lies struck,
  `release()`), a ship struck to nobody being taken, and cut-off boarders, grouped by home ship. `#capture` also
  frees the captor's men held in her hold. Consort men on her deck count with her (`friendsAboard`, in `#fate`
  too). A raft picked up by a ship of the castaways' side is enlisted (`#enlist`: moved into her crew, or her prize
  crew); anyone else becomes a prisoner. Crew ids run from each ship's `idBase` (200 a ship, more than any
  ship's berths), so they're unique on a side.
  **Prizes mid-battle.** A ship captured while the fight goes on heaves to with `prize` null until
  `game.#decidePrizes` (start of `beginPlanning`, before `#planTurn`; phase `'prizes'` while its sheet is up, `#askPrize` with `ui.showSheet`;
  the computer uses `ai.planPrize`). `boarding.prizeTerms` says whether she can sail (hands above `strikeAt`; she
  may sail with no guns) and the prize crew's bounds; `commission` enlists every standing man of the captor's
  side on her deck, makes a captain among them, else the one nearest the wheel, `board.captain`, and calls `ship.commission(team)`, which sets
  `ship.team` to the captor's: she is then simply one of his ships (`fleetOf`). `ship.origin` keeps the squadron
  she sailed with: use `squadron(team)` and `origin` for the report, `team`/`side` for everything else, and
  `admiralOf(team)` rather than `admiral(this.enemy)`. `shipArt` paints her pennant and ensign in her captor's
  colours over her own canvas (`colours(ship)`). Event: `commissioned`.
  Grapplers stand where `predictMeeting` says the hulls will first come within reach (each ship holding her speed
  and turn rate for `GRAPPLE.lookahead` seconds, judged every 0.1 s for each pair, `meets`). Consorts (ships of
  one team) skip `#pair` unless a link already holds them (a collision can foul them together). A pair
  unlinked and with neither ordered to grapple, however near, gets the `FAR` gap instead of `hullGap`: nothing then reads it but
  the repellers' spot, which needs no measuring. A hard ram calls `boarding.tangle`: a link
  with `ram` set and `tangled` seconds left (the rest of the turn and `RAM.tangleTurns` more), which holds whatever
  the grapplers do, shares their way at once (`grip` 1, the helm at ×`GRAPPLE.helm`) and on expiry becomes a grapple if
  either side is holding, else casts off (`castOff` with `untangled`).
* **Only a blow at an angle holes a hull.** In `#collisions` a hull driven at less than `RAM.bite` to the side it meets (ships
  side by side) neither rams nor locks nor leaks, however it was shoved; the AI's `ramValue` knows it too.
* **Hulls never pass through.** `hullOverlap` (`hitbox.js`) is an exact separating-axes test on the convex hull
  outlines; `#collisions` parts overlapping ships by its shortest push (`parted`), and `#keepApart` does it again
  after `boarding.update`, so the lines can't leave one hull inside another. `hullContact` (a corner of one hull
  inside the other) now only decides whether contact is a ram, and where. Anything else that moves a ship by hand
  must run before `#keepApart`.
* **Every pair, every step, so keep it cheap.** Hull tests run for each pair of ships 60 times a second, which is
  what grows fastest with a fleet. `hullsApart` (two middles further apart than twice `HULL_RADIUS`) rejects a
  pair before any exact test, `hullShape` keeps each ship's outline and edge normals until she moves or turns
  (`ship.hullCache`; never change what `hullPolygon` returns), and `beyondShot` lets a ball skip a ship it can't
  reach before `insideHull`/`insideRigging`. A shortcut like these must give exactly the same results: check with a
  seeded run (below).
* **Lashed ships move as one, once alongside.** A line holds in tension only: until the hulls first meet
  (`link.alongside`, set by `#collisions` on contact, by a ram lock, or in `#pair` when hauled together slower than
  `RAM.minClosing`) the rope shortens to the span at once and `haul` pulls only when taut, `grip` stays 0 and there's
  no brake, so a grappled ship keeps her way and can still ram. Then `link.vel` is the mean of both ships' own way (`ownSpeed` along each heading), weighed by mass;
  `Ship.velocity`/`#way` blend her own way toward it by `link.grip` (1 at once for a ram lock), so lashed ships make
  the same way whichever way each points. While `ship.lash` is alongside, `Ship.step` caps her speed with `lashWay`,
  which falls by `GRAPPLE.brake` a second to nothing (and, locked by a ram, by `RAM.sideDrag` × `link.across`), so lashed ships come steadily to a stop whatever their orders
  (the planned speed of the next turn starts from it too). `haul` gives a pull mostly fore and aft (`GRAPPLE.sideGive`,
  `swingGive`) and caps the swing (`maxSwing`); irons re-seat (`reseat`) when a line would run round a hull. Ships
  carry no turning momentum: heading changes only by the helm (×`GRAPPLE.helm` while lashed) and these pulls.
  `push` dies away by `SHIP.pushDrag` along the keel and `SHIP.sideDrag` across it. Ships lashed alongside count as
  touching (`contacts`), so parting isn't a fresh ram.
* **Crossing** (`c.crossing`, `#goOver`, `#crossings`): within `GRAPPLE.jump` a man leaps where the hulls are nearest
  (`#leap`: `t`, start and landing in the destination deck's frame); further, up to `cross`, he goes to the end of a
  grappling rope (`ropes(link)`: one a grappler, which `game.#drawLines` draws too), waits till the man ahead is `space`
  along it, and climbs across beneath it (`#climb`: `rope`, `f` of the way along, its ends each in its own ship's frame,
  kept to the live rope by `#tend`; `own` once it's a line of his own). He's reckoned aboard from the start, but
  anything that moves, targets or kills men on a deck skips `c.crossing`; `ShipArt.drawCrossing` draws him after every
  ship (`leap`, `shimmy1`, `shimmy2`, hung from the rope by `drawHanging`, sagging with it, `ropeSag`), the ropes over him.
* **Ram momentum** (`combat.js` `shareMomentum`): along the rammer's heading both ships come to their mean speed
  weighed by mass (`ship.mass`, `stats.mass`, a frigate as built 1, lighter as guns and spars go over the side), so
  momentum is kept (what changes along a ship's heading goes into `impact`, what changes across it into `push`);
  then the rammer's `impact` is cut by `RAM.crush` × the blow × `giveTo(struck)`. `ship.giveTo(other)` (twice
  the other's share of their mass, exactly 1 between equals) is how readily she gives to another hull: `ramDamage`
  is the blow between equals, and each hull takes it times her `giveTo` the other (the struck hull's `severity`, the
  rammer's `recoil` for her own bow's leak and a scrape's); the AI's `evaluate` weighs rams the same way.
  It also shares out `parted`'s push, `haul`'s pull and, in a ram lock, `GRAPPLE.brake`; `link.vel` is weighed by
  mass too. In a ram lock `link.across` (the shared way across each keel, weighed by mass) drags both ships by
  `RAM.sideDrag` on top of the brake. Between equal ships all but that drag is bit for bit the old even split.
* **Crew pace.** `CREW.runSpeed` is how fast men move on deck and `CREW.animRate` the pace of their drawn movements
  (gait, swings, heaves, pump beat); both are slowed so a boarding can be watched. The work itself (loading,
  pumping, plugging) has its own rates: don't tie those to either.
* **Room on deck.** Men walking pass through each other, but men standing (`atPost`, or fighting) keep `CREW.room`
  apart: `Shipboard.#makeRoom` runs over `onDeck()` after each step and steps the free man aside (at
  `CREW.shuffle`), never one at a fixed post (`FIXED` jobs, the captain) or fighting, except that two men in
  separate fights both give. The step is kept in `c.nudge` (keyed to his task, easing off over time) and added to
  where he walks; clear `c.nudge` wherever you set a man's task to where he stands (as `#standBy` does).
* **Tow lines** (`tow.js`, `TOW` in `config.js`; pictures in `towArt.js`) go between ships of one team, by the Tow button
  (`game.toggleTow`, shown only with a consort): it sets `picking.tow` (the courses cleared away, the sea darkened,
  each consort outlined, green if `#lineOutlook` says this turn's throw will reach), and a tap on one (`#orderTow`) gives
  `orders.tow` (the ship), which stands like `grapple`. A ship tows at most one and is towed by at most one (`#towerOf`, `#noTow`: a consort already in tow, or towing her, isn't offered), so chains, even a ring, are allowed. Only the ship whose order it is lets go: her button reads **Release** and opens `#askRelease` (`sheetOf.tow`, which clears the map as choosing does). A pair is never both
  towed and grappled (the later order drops the other, and `#tow` casts off a line between ships with a link). `Combat.#tow` runs it after
  `boarding.update`: `#heaveLine` posts one hand (`ship.melee.line`, slot `TOW_HAND`, besides any grapplers; the irons' job and `throwTime`) and throws
  (`hindrance`) where the hulls lie nearest, making a `Tow` in `combat.tows` (event `tow`); it holds, with nobody at it, while either ship's
  `activeOrders.tow` names the other and `holds`, else it's cast off (`castOff`). `ship.tied` says she's on one. It keeps its length
  (`want` veers it, only on the bench so far): slack it does nothing, taut it stops its ends parting (`#hold`), each ship giving by weight and by how she lies to
  it. Neither ship is the tower by any rule: no shared way, no brake, no `lash`. What it does to her is kept apart from her sails' work:
  `ship.drawn` (along her keel) and `ship.slew`, easing off by `easeTow` (much faster while she's really going astern, `TOW.astern`: a frigate is towed
  stern first at about a third of her pace ahead) and folded into her speed by `settleWay` in `beginPlanning`, so anything that wants her way through the water needs
  `speed + drawn`. Two ships on one never ram (`#collisions` skips them, `#fend` holds them off). `foresee(tows)` reckons
  where the lines will bring them by their plotted orders (`game.foreseen`, the white hulls). At the edge of the map a tied ship may stand on over it (`#atEdge`)
  and gets away only once her consort is over it too (`#clearAway`). A follower in tow doesn't hold her fleet's `pace` down and isn't `snap`ped. The AI never
  tows and gives a ship on a line no thought. **Fouled**: `Tow.fouled` looks for any other ship across a line (`lies`, a cheap reject by its distance first) and
  keeps her in `t.foul` with the side she came from; `#round` then bends it round the corners of her hull (`t.bent`, for `drawTow` too), and past its length it
  pulls all three (`tug`) like a stiff spring until it has stretched `TOW.parts`, under `TOW.load`: what it takes to part it is half the one times the other. A second ship
  in it (`foul.second`) parts it as soon as no slack is left. Below its length it pulls nobody: slack, it's only pushed along, which is the drawing's work (`layOf` in `towArt.js`: 36 pieces of rope as long in
  all as the line, sinking into a bight down the screen, kept off every hull on the side she came from, and drawn straight as the last slack goes; `drawTow` takes the ships and the clock). Boats (`boarding.boats`) are ignored. Events `fouled`, `parted`; the order stands, so another is thrown. `Parted` (`towArt.js`, `game.parted`) is its two ends flying back and hauled in, only for
  show. `lab/towing.html` is a bench on the same rules and pictures, with two friendly ships and, in two of its trials, an enemy to sail into the line: use it to tune `TOW`.
* **Anchors** (`ANCHOR` in `config.js`; pictures in `anchorArt.js`; the owner's, as an oared hull is hard to keep still). `orders.anchor` stands, for the ship in hand alone, whatever she is but a battery: `commandFromUV` then gives only a stop with no turn, so the ghost is true. Sailing under it she's `anchored`, and once below `ANCHOR.lets` `atAnchor`, with one down at bow
  and stern, till she sails without it (weighing takes no time; only the picture shows it). Ask `ship.held` (on the bottom or at anchor) for whether anything can shift her: no push, line, tow or blow does (`footing`). A ship in a fleet may lie at anchor: those astern hold back behind her and she's left out of its `pace`. The AI lies so only where it has no business to stir (`lieTo`:
  `riding`, `moored`, an errand `anchor`; `lieAtAnchor` puts them down from the start). Event `anchor` (`down`), for the sound.
* **Ships grappled together** (`boarding.js`). `#gather` sets `ship.group` each step (null for one alone): every ship joined to her by links near enough to cross
  (`crossable`), straight or through others, enemies too. `muster(s)` adds up her side's hands and the enemy's on all their decks, and `least`, one short of the sum of what each ship needs to fight on (`needOf`, `strikeAt` + 1), so a group that hasn't struck can always part with enough in each; `captained(s)` is
  true with any captain of hers there. With an enemy in the group (or boarders on her deck) only the two sides' whole numbers decide it (the owner's): `#surrender` makes all her `mates` yield once `outnumbered` has lasted `MELEE.waver` seconds
  (`ship.pressed`), with nobody needed aboard, a prize crew (`#retake`) and boarders cut off judged the same way; `Combat.#tooFew` strikes them all at `least` only when no enemy is. Judge a ship's hands against the enemy by `muster`, never by `handsAtHome` (her own men, which the crew orders add up to). Boarders go from deck to deck by
  way of the ships between (`#next`), and one left on a consort's deck signs on with her.
  `orders.grapple` alone is any enemy or neutral in reach (but `orders.sparing`, which the AI's captains always set, leaves out neutrals); `orders.grappleTo` names the one ship, friend or enemy, the irons are for (`#wants`), cleared in `beginPlanning` once she's lost. Between consorts (`GRAPPLE.consort`) one hand throws, nobody holds, hulls part with no blow, and
  either ship's button casts off (`game.#heldBy`). The AI counts by `muster` but never sets `grappleTo` or `tow` (the owner's choice: it shouldn't be too clever with them).
* **Friends who part** (`#share`, from `#gather`). A link once `crossable` is `joined` until it's gone, so a swinging hull never splits a group. When a side's mates of the step before
  fall into different groups, any part short of its need is sent men by those with most over (`#handOver`: `TRANSFER.spare` beyond the need if they can be spared; all hands but the captain in command, idlers and those nearest the
  rail first, berths or no), or none if there aren't enough for her. They're reckoned aboard her at once (`#goOver` with a crossing that `run`s for the rail, then leaps or is `hauled` over; `joins`), before
  `#tooFew` counts; event `shared`. So parting alone never makes a ship strike (but men left behind on an enemy's deck count for neither).
* **A ship lost among friends** (`#shelter` in `boarding.js`, called by `abandon`, for either side alike). Boarders on her deck go home; her own people sign on (`#signOn`, at once, so the berths they take are counted)
  with the nearest friend in her group, nearest the rail first, up to `berthsFree`, then the next; hers already on a friend's deck join her there; hers on an enemy's deck get what berths are left with the friend
  nearest that deck and fight on (`c.pressOn`: not recalled for want of an order to board till nobody's left to fight or she orders Board). The rest on deck go to the raft. `#quit` sends each by a `run` crossing if the way's open and the rail
  within `TRANSFER.leaveBy`, else a `swim` one: `#swim` carries him through the water (`at`, in the world), round the hulls in his way (`wayRound`), to her side wherever she's got to, however long it takes, and `overboard.js` only draws him there.
  He swims on between turns too: `game.frame` calls `boarding.swimOn` whenever the ships lie still (the one part of the rules that runs while the captains plan; a headless run needn't call it). If she goes down first, he turns for the next friend or the raft. Event `sheltered` (`to`, `swam`). `Combat.#tooFew` waits a step while a
  ship of the group has sunk and isn't yet left (`rafted`), so her friend is judged with her people in. A ship blown up has no group left: her survivors are all on the raft.
* **Choosing a ship from the map** (`game.picking`: `grapple`, `tow`, `mark`, `send` or `boat`; `#choosing`) works alike for every order: courses, ghosts, arcs and water bars cleared away, the sea darkened, each ship he may
  choose outlined close about her hull (`drawHullRing`, still, never pulsing; green if a line will reach her) and the one giving the order in gold. `#tapShip` goes by the nearest hull (`nearestOnHull`), not the
  nearest middle, and a tap on the deck of a ship who won't do is let pass. Orders waiting to be carried out are dashed lines from hull to hull (`hullGap`), ball to barb, shown all through planning, so one passing over a ship isn't
  taken for two that end at her. Irons ordered for any enemy have a line to `#likelyHook`, only if she'll come within `IRONS_NOTED` this turn. What will come of a throw is put in words only on the
  lines from the ship in hand, and never while choosing (the owner's choice: a fleet's words crowded the map).
* **Repelling boarders** hold their ground: `#assign` gives each hand the free place in `DECK_GRID` nearest where he
  stands, at least `MELEE.stand` from the `repel` spot (the irons' anchor while lashed, so it doesn't slide as the
  hulls grind), keyed by the place so a man keeps his while it's wanted; `boarding.#repel` never sets a goal: a
  repeller fights only a boarder who comes within `MELEE.reach` of him.
  A ship taken (carried, or struck) when the battle ends is simply kept by the winner (`#keepPrizes` in `game.js`,
  `setPrizeCrew` with half the captor's hands); the result screen asks nothing.
* **One player or two.** `game.mode` is `'one'` (the AI plans every enemy ship in `beginPlanning`, each knowing the
  plans of those before her, `planned`) or `'two'` (hot seat). Everything the planning UI touches goes through
  `game.planner`, the ship whose orders are being given, never `game.player` directly (that's the flagship; `fleetOf(team)` lists a side). Each ship has her own `PlanOverlay` (`game.overlays`, a Map); only the
  planner's is `primary` (fans, arcs, bearing arcs, gold ring), the rest of `planTeam` show course and ghost
  (`#plotFor`). `#take(ship)` puts a ship in hand (a tap on her, `#tapShip`, her card's tab, `#tabShip`, or **N**,
  `#nextShip`); `selected[team]` and `#featured(team)` say which ship each side's card and deck tab show. With
  more than one ship a side the cards are rows of tabs (`ui.setFleet`, `.card.fleet`); with more than `TABS_SHOWN`
  the card is `compact`: the ship on show and a button with their number that opens a list of them all
  (`.fleet-list`, `#openFleet`). A duel's card is a `div` with a `.card-head` button. `game.#duel` (one ship a side
  mustered, `#mustered`) picks the duel's titles and rings. In two-player games each captain plans
  behind a handover screen (`#startCaptain(team)`, `ui.showHandover`). When he hands over, the shot choice, crew orders and strike order of each of his ships are stashed and the
  ship restored to her turn-start snapshot (`#snapshot`/`#restore`), then everything is re-applied when she sails. If
  you add an order a captain can give, hide it the same way, and check nothing in the HUD, arcs, condition panel or crew on deck gives it away.
  The English always plan first. After each turn a two-player game sits in phase `'review'` (nothing moves) until
  **Next Turn**. The battle is decided only when fewer than two sides are still in the fight (`#inTheFight`: a side
  holds a ship afloat, `#holder`, her own or one its boarders carried, or has men fighting aboard one); the winner
  is the side left (`#victor`), even if its own ship went down. A captain whose ship is lost while his boarders fight
  on has no orders (`#startCaptain` shows **Fight On**; two-player games queue only captains with a ship), his
  ship's men aboard the enemy keep moving (`Shipboard.updateAway`), and her foe stands to repel them. Then either
  mode goes to phase `'ending'`: like `'review'`, nothing moves (the sim
  stops; only `combat` events, such as a prize scuttled, are still handled), so the captains can look over the carnage, and only **Results** (`#finish`, phase `'over'`) brings up the report. ↻ (`restart`)
  abandons the battle for the start screen, or the campaign's page (`#menu`). `ui.setStage` puts the stage on `body[data-stage]` (`player`, `enemy`, `watch`, `review`), and the CSS
  colours the screen border and big button from it, so the players can always tell whose turn it is.
* **Deployment** (`DEPLOY` in `config.js`, `fleet.js`). `#setupBattle` makes each side's `Zone` (`deployZones`, a
  random bearing, `DEPLOY.gap` of open water between, deeper or wider to hold the bigger squadron in rows, `rowsOf`)
  and lays its squadron in line ahead in it (`layDefault`, not a fleet; rows in line ahead across the zone when one
  line won't fit). `start` goes to phase `'deploy'` (`#beginDeploy`): the computer places its ships at once
  (`ai.planDeployment`); each captain playing places his (`#deployCaptain`, behind a handover in a two-player game,
  `deployQueue`), the other side's ships hidden from him (`ShipView.hidden`: not drawn, nor their shadows, bars,
  arcs or rings, not tappable, not framed). `#grab` routes to `#deployGrabAt` (the knob turns her, and its distance
  ahead of her stem on the screen, `#knobReach`: `KNOB_IN` stopped to `KNOB_RUN` more at full, sets her starting
  speed, `#startWay`, a fleet all at its slowest's share; her hull moves her, `#deployDrag`, her formed fleet with
  her), and a ship may lie only wholly in her zone (`inZone`), `DEPLOY.clear` off her consorts (`clearOf`) and
  `afloat`, off any shoal there (her sounding line shows while she's placed). A
  fleet formed (`#formLine`) is laid astern of her flagship by `fitLine`, moved the least it must (in `fitStep`
  steps, on her heading, else along the zone or across its corners) to lie in the zone clear of the rest, or left as
  it was with a notice. The computer starts its ships at `DEPLOY.way` of their best. **Ready** (`#endDeploy`) shows
  every ship, resets each fleet's wake and begins turn 1.
* **Escape** (`MAP` in `config.js`). Every battle is fought inside the same square, `MAP.half` each way from the
  middle of the field (the zones are laid about it), big enough for the largest squadrons' zones with sea room behind;
  `edgeGap(x, y)` is how far a point lies inside its edge (negative off it). `Combat.#fate` lets a ship fighting for
  her own team go (`#clearAway`: her middle off any edge, no line on her, no enemy standing on her deck, none of her
  people crossing between ships or on another deck; a boat of hers away doesn't hold her, and a boat making for her
  turns back, `#bound`/`#haven`) by `ship.escape()`: `escaped`, `alive` false, `side` null. `Combat.update` drops her
  from every ship it works on, she no longer steps, her men count for nothing (`strength`) but those still in a boat
  or on a raft, her view is `gone` and she's out of `#inTheFight`, so a side with nothing else left has lost. Event
  `escaped`; the report's fate `escaped`. A ship off the edge that may not go yet is held on it, her way off it taken
  away (`#atEdge`); boats and rafts stop at it too, and `placeIsland` keeps a lone island inside it (the islands of a
  sea of them, and the shoals, may lie across it, with no way round that side). The AI runs for the edge only when it
  has no guns and too few hands to board (`RUN`), and otherwise keeps well clear of it (`keepOff`: `KEEP_OUT`, `STAY`,
  and `ENTER` for a move that would carry her off). `#drawEdge` draws it the whole battle, over sea and land: past it all
  fades into the dark within `MAP.fade` units (the clouds too; on the chart, at once), a dashed line, and **Escape** just inside each edge in sight.
* **Fleets** (`fleet.js`, `FLEET` in `config.js`). `game.lines[team]` holds a side's `Line`s: one to begin with,
  more by the card's **+ Add a fleet** (`#addFleet`), at most one for each two ships afloat (`#mostFleets`,
  `#buckets`): a `flag` and the `ships` astern in order. Formed (`formed`: a flag and one more), the
  captain plots only the flagship (`#helmFor(ship)` is the ship whose course is plotted when `ship` is in hand: her
  flagship, herself, or none for one left to her captain and alone; `#steerable` says who has a ring of her own; `get overlay` is the
  helm's). `Line.plan` (`#planLines`, on every `#refreshPlan` and at Set Sail) gives each follower a command from the
  flagship's: in her station (`inLine`, with hysteresis) she follows the flagship's wake (`trail`, recorded each sim
  step, `record`, with her plotted course on its end) by a pure-pursuit helm (`cmd.track`, read by `Ship.step` through
  `followTurn`), a `stationGap` (`FLEET.gap`, a quarter of her own length of water; never a rope between them: the captains keep station by sailing) astern of the ship ahead; out of it she `lineUp`s:
  if a course passes within `joinReach` of where her station will be she sails it, brakes and pivots onto the line
  (`cmd.script`: a `path` worked out beforehand, which `poseAt` replays); else she `approach`es it, keeping clear of
  consorts. Three aids keep a fleet together, as in Total War: Empire: `Line.plan` first holds the flagship's
  command to the fleet's `pace()` (the slowest member's top speed; `FLEET.formPace` while any ship is
  `forming`); a ship lining up is `pressing` (crowding on sail: `speedWindow` and `Ship.step` give her
  `FLEET.press` times the top speed and gain, cleared at `beginPlanning` and before each `#planLines`, stashed with
  the two-player orders); and `#endTurn` calls `Line.snap`, laying a ship within `FLEET.snap` of her station (and
  `snapHeading` of its heading, with `snapClear` water round her) in it at the flagship's speed. Such commands carry `path` and fill in `u`, `v` and `turn` (`likeAnOrder`) so they read as ordinary
  orders. `beginPlanning` `prune`s each line (a lost flagship's place goes to the first ship astern that isn't a
  ship left to her captain). The fleet card (`deck.command`, `#moveToFleet`, `#dissolve`) is the condition panel's sub-view; the
  cards' tabs order a fleet's ships together (`tabShips`, `group`).
* **Less martial ships** (the last four `HULLS`). A hull may be `open` (an open boat: `plan.open`, no hatch,
  grating, bowsprit, lantern or ensign, only a boat's pennant at her transom, thwarts drawn at her benches; `deckAt`,
  `#colours`, `drawLight`), `helm: false` (`plan.wheel` false), `pumps: 0`, `ports: 0` (no guns, however long she's
  built: `portsOf`), with her own `bench` length, `longest`, fixed `berths`, a deep `hold` (× her deck's area) and
  `ballast` (mass carried low amidships, cargo or fish). The condition panel lists only the duties she has the gear for
  (`shownDuties`). **Deck furniture** is a hull's
  `gear` (`plan.gear`, a list of `[piece, x, y, options]`), painted into her deck picture by `gearAt` from the kit in
  `deckGear.js` (`PIECES`), which every hull draws on; it's only for the look of her, and no rule reads it. The trawler
  (bluff lines of her own, broad for her length) carries a fisherman's; the whaler
  a dead whale (`over` her port rail, its body's place on deck in `lies`, so the check knows it), her try-works and casks of blubber,
  her masts set wide apart so her sails leave it to be seen. She plays the `fishing` role. Read `SHIP-ART.md` before drawing a ship or a
  piece: a new piece always goes in the kit, `trial` until the owner passes it. A hull's `helmAt` (a
  share of her length, as a mast's `x`) and `pumpsAt` set her wheel and pumps where her masts leave room for them (the
  trawler's mizzen stands just forward of her binnacle, her pump to starboard beside it): no mast may stand over a
  wheel, binnacle, helmsman or pump, nor the helmsman right at her taffrail, at any length she's built. Its `decks`
  (the fluyt's) sets where her quarterdeck and forecastle end, to keep their ladders clear of guns and grating. A hull's `canvas` (`plan.canvas`, the trawler's
  `tan`) is the ramp of her sails whoever sails her (`sailOf`), not her side's `SAIL_RAMP`. **Roles**
  (`role` on the hull, `roleOf` in `ai.js`): `planEnemyMove` hands a `boat`, `fishing` or `merchant` ship that isn't
  keeping station in a line to `goAbout` (`SHY`): a boat lies quiet (`SHY.idle`), a trawler works a ground about
  where she started at a crawl (`fishingSpot`, `FISH`), a merchantman holds her course on passage (`SHY.passage`); with an enemy
  ship or boat within her range (`SHY.near`, `FISH.near`, a merchant's `GUNS.range`) she runs, scoring
  sea room, her `exposure` to his guns and stem, and a lean toward the nearest edge of the map (`SHY.home`). She never grapples
  or boards unless lashed (`peaceable`), and `planTransfers` sends no parties to an enemy from her.
* **Gun batteries** (`HULLS.battery`, straight, and `HULLS.bastion`, a triangle; both marked `fort`; `FORT`, `BASTION` and `FURNACE` in `config.js`, `fortPlan.js`, `fortArt.js`) are ships that
  never move. **Read `GUIDES/battery-types.md` before adding or changing one**: how they're made, behave and are tested, and what the owner decided. What any other change must mind:
  * Everything that takes a ship takes one. Ask `ship.fort` or `plan.fort` for what differs: no hold, holes below water, helm, masts, tow, fleet, draught or course, and a mass past giving. Say "it", not "she".
  * Its shape is its plan's to tell (`covers`, `wallAt`, `embrasureAt`, `entry`, `levelOf`, `viaLadder`...), never `FORT`'s x and y.
  * A bastion's two walls are its `port` and `starboard` batteries, each `plan.splay` off its bow, not abeam: pass the plan to `facingOf`, `arcOf` and `nearestOf`, and use `sideNormal`, never ±90°. A straight one is `bowOnly`.
  * A shot its walls stop is `walled` and hurts nobody; `board.letsIn` is the share that would get in, for the AI. Its own shot sets out from within the wall and is stopped by it likewise (`#intoOwnWall`: a `hit` with `by` the battery itself), and its embrasures are cut to `FORT.arcHalf`, so it can be fired on wherever it can fire.
  * Guns fired on one are each laid on a gun of its that still stands (`Combat.#chooseGun`, `mark`), never on the walls at large; `#chooseAim` is for ships, and for one with no guns left.
  * Heated shot (`AMMO.hot`) and cold are both round: use `isRound` and `servesFor`, never `ammo === 'round'`.
  * Its people may be sent to another battery they can walk to (`maySendTo`, `walk` in `afoot.js`; mode `foot`), or to any friendly ship with a boat aboard and two hands to row it (`fetch`; the owner's): her boats come for them, as many trips as it takes. Silenced, it holds out for them (`BOATS.recall`). `c.ship` (kept by `#signOn`) is what ship a man in one came off, only for the campaign to know him by. One taken is held or spiked, never sailed. Spiked (`boarding.spike`, `ship.spiked`), it's the captor's own with its guns dead: his party stays in it and its people its prisoners (the owner's), it isn't `#silenced`, and empty it's nobody's enemy (`knowsFoe`).
  * It needs nobody (the owner's): `minCrewOf` is 0, it never strikes for want of hands, and emptied it's its side's till an enemy is `entered`, but keeps nobody in the fight (`#inTheFight`).
  * Ordered burnt, it's blown up: its people run clear (`board.fleeing`, `c.afoot`) and it leaves a `ship.ruin`, which still parts hulls. In a test `setAlight` lights only its train; `ignite` sets it afire.
  * **Raised ground** (`RAISED`, `bluffs.js`; `lab/heights.html`; a port's `bluffs`). `ship.stand` is how high the ground under a battery is (0 for any ship; it wants `combat.standOn(ships)` once the land's laid), carried on its pose, and its level
    (`levelAt`) goes by that. `inArc`, `arcTarget` and `shotValue` go by the reach they're handed: always `reachOf(kind, stand)`, as only round shot, hot or cold, gains by height (`carryOf`; the owner's). Pass the stands of both ends to
    `land.screened`: with either raised it goes by the ball's flight (`flightPath`), not the flat rule, and leaves out the bluff each stands on (`top`'s `past`), as the ball itself does (`#overGround`, `#passing`). A height against its walls is
    less its `stand`; events' `h` is over the ground there. `tooSteep`: high and low can't hit each other within `blind`. Irons and leaps don't go up to one (`steepTo`), and nobody walks up a cliff or through a wall.
  * **Men on foot** (`afoot.js`). `footing` is where a man can stand ashore. `Approach` finds, once for each battery, every way over it to the open back, and where a boat should land for it; `breach`, where men get into one that stands in the sea (`boarding.#wayIn`). A
    party landed goes up that way (`#march`: a raft in all but name, each man at `c.afoot`, `TRANSFER.abreast` in a rank by `besides`, each going in as he comes up to it, waiting for nobody; the owner's), its people stand to (`#standTo`) and ply their muskets at it (`musketAfoot`; the fallen lie where they fell, `boarding.slain`), and men going back to their ship go down it to the boat. `walk` is the way by land from one battery to another (`trail` in `game.js` draws it; `boarding.wayTo`, `landing` and `drawWayAshore` a boat's way to the one battery he's chosen for **Launch boats**, with its sheet up, never to all he might choose, and to one ordered a party; and, faint, to the one chosen, the `others` a boat might land by, `Approach.landings`; the owner's), over ground kept for all of a battle's batteries (`Field`; `combat.standOn` gives each its `posts`). Every battery of a
    port must have such a way, however far round, and it must be plain to the eye (the owner's; `port-check` proves it): a quay or mole is got up only by its `stairs`.
  * It has no captain (`board.captain` is always null, whoever is in it; the owner's), so its people get nothing for one. It never rolls or shudders (`ShipView.recoil`, `hit`).
  * Close under a bastion's point no gun bears (`plan.blind`, drawn with its arcs). By the owner's choice it stays so, and the AI isn't to be taught to use it.
* **Neutrals** (`settings.ships.neutral`, 0 to `SQUADRON_MAX` designs, hulls marked `civilian` only; team `'neutral'`,
  colour `--neutral`, `TEAM_RAMP` `white`, the ensign's three stripes; `SAIL_RAMP` has none for them: the player's canvas). They're no side: `#inTheFight`, the
  gauge and the report leave them out, and they have no card (`selected.neutral` only feeds the condition panel; a tap says who she is, a second opens it, and `#drawRings` rings her). They
  lie in `zones.neutral` (`neutralZone`, to one side of the field by the code's `neutral` stream; `placeNeutrals`), are shown to a captain deploying, and
  `#planTurn` plans them first in either mode (`planEnemyMove`, which for one of them only runs from the sides in `ship.wary`, those that did her harm, `alarm`).
  `boarding.#winOver` gives her to the first man of a side on her deck: `ship.comeOver(team)` moves her whole crew to his team (event `wonOver`) and sets `ship.guise`. `seemsNeutral` is a
  neutral or one in guise; **anything that picks an enemy must ask `ship.knowsFoe(o)`** (or skip `seemsNeutral`), which lets one through only if she's the ship marked, `orders.target`
  (irons: `grappleTo`, or a player's standing order to grapple any ship). A hostile act ends the guise: `boarding.unmask` (event `unmasked`), called where guns and muskets fire, irons go over and a ram strikes, or `ship.shown` set where her
  men board or fight. A new way to do harm must do the same. `#foesOf(ship)` in `game.js` is her enemies as she sees them, `#marksFor` any ship she may be told to fire on.
  A warship with no enemy she knows of cruises on (`goAbout`). Neutral crews' ids come after both squadrons', as they may sign on with either.
* **Left to her captain** (`ship.robot`; once called the robot captain, still so in the code). The player may hand any of his ships to the computer (`deck.command.robot`, not one
  leading a fleet with a ship left to follow her, `#leads`; against the computer while the ships sail too, for the next turn). It plans her at Set Sail (`#robotOrders`, in `endPlanning` before the two-player stash) with
  `planEnemyMove` and `planTransfers`, knowing his other ships' courses (`planned`) and nothing of the enemy's; in a
  fleet with `course` set to the fleet's, so it only fights her. While planning she shows no course (unless in a
  fleet) and takes no orders (the toggles return; `setFire`/`setAmmo` with `robot`). `ShipView.auto` puts a
  ship's wheel (`AUTO` in `sprites.js`, `WHEEL` in `icons.js` for the page) by her far-off flag; tabs and a duel's card show it too. The AI predicts a
  foe from what she did last turn (`foe.active`), never her plotted `command`, so it can plan after a captain unseen.
  Two players: `robot` is in `#snapshot`, and each side's lines are stashed like the other orders (`linesAtStart`,
  `linePlans`).
* **Battle settings.** `game.settings` (`mode`, `'one'` or `'two'`, chosen at the head of the muster page; `names` of the admirals: `player`, `enemy` for a second player and
  `computer` for the French against the computer, by default Admiral Ashby, Amiral Duchesne and Amiral
  Bouillabaisse, `loadSettings` replacing the old defaults, `OLD_NAMES`; `ships`, each side's squadron, a design a ship, 1 to
  `SQUADRON_MAX` (16) a side and each side its own number, checked by `savedDesign`, named in `SHIP_NAMES` and chosen
  in the shipyard, `picker.js`, the page's Ships leaf: the squadron in a row that slides, + and − at its end, and the ship picked
  out below, every hull's choices in the same rows; `weather`, `'day'` or
  `'night'`; `wind`, on or off; `terrain`, what lies about the battle (`'shoals'`, the default, open sea with the
  chart's shoals alone, `'islands'`, one or many, `'desert'`, `CHARTED` in `atlas.js`, every one with the code's shoals, or
  `'deep'`, nothing at all and no chart, `TERRAINS` in `game.js`; the old `true` and `'island'` read as the Islands with their slider at one, and the old
  `false`, open sea from before there were shoals, as `'shoals'`; the page's words for them, and the report's, are `LANDS` in `muster.js`, offered in a drop-down list, `listing`, so there may be any number; `layLand` gives null where nothing found room);
  `maps`, what the player has made of any map he's changed, by its name; and `chart`, the next battle's seed, `{ code, kept }`, rolled afresh after each battle unless the player typed it) comes from the muster
  page (`muster.js`, `#muster`, `ui.showMuster`) and is kept in localStorage. Players are called by `game.admiral(ship)`, the
  ships by their names. The crew is per ship (her design's, `new Ship({ crew })`), so never use `CREW.count` for a ship: use
  `ship.complement`, and `board.sailHands`, which scales with it. `board.strikeAt` doesn't: it's `CREW.strikeFrac` of her
  type's crew as built (`stats.standardCrew`), and it's set against `muster(s).hands` (`boarding.js`, her side's in all the ships grappled with her; alone, `handsAtHome`: her side's men
  standing on her deck, and her own on a ship she's lashed to; never those in a boat or on another deck). Names are the players' own
  text: set them with `textContent`, never as markup. The battle report is `report.js` (`showReport`, a panel of
  pictures, not sentences: each ship painted by her own view's `ShipArt`, bars, the `HEROES` with the most kills and men revived together, equals by name, with their `battles`), shown what
  `game.#report` gathers (`#verdict`, `#fateOf`, `dismounted`, the guns `#tellTurn` counts over the battle). Before it's drawn up `#finish` has each deck's dead tended
  (`Shipboard.tendFallen`: those not `gone` over the side nor tried already, half brought round with a wound more, prisoners if the deck is the enemy's). New settings belong in
  `game.settings` and the muster page.
* **Night** (`settings.weather`). Night is the day's art under a moonlit palette, not new art: `NIGHT` in
  `palette.js` is every ramp of `DAY` put through `moonlit` (greyed toward its brightness, tinted by `MOON`, the sea
  ramps darker by `DIM`), and `RAMPS` is the live set that every painter reads. `game.#light` calls `relight` at the
  start of a battle (and day again at the title and menu, `body[data-light]` for the CSS); `relight` bumps
  `paletteEpoch()` and runs each module's `onRelight` hook, which drops its baked sheets and caches so they're
  painted again in the new light at first need. Anything new that bakes colours from `RAMPS` must register a hook (or
  check the epoch). Things that give light take their colours from `DAY` so they stay full bright at night: the
  muzzle flash and embers, sparks, the musket flash, the lantern. At night `#draw` adds the lights after the ships:
  each stern lantern's warm pool (`ShipView.drawLight`, `LAMP`, flickering, dying as she founders) and a glow round
  each big flash (`Effects.drawGlow`, `GLOW`), both additive (`'lighter'`). Clouds' shadows and the swell are fainter
  (`MOON_SHADE`, `SWELL_MOON`). The panels' crew portraits stay in daylight colours (`portrait` paints a day sheet
  once for them all).
* **Wind** (`settings.wind`, `WIND` in `config.js`). `#setupBattle` gives the battle a `game.wind` (where it
  blows from, radians; null when off; with an island, the chart code's, `windOf(code)`, else a roll) and every ship
  `ship.wind`. How hard it blows (`game.windSpeed`, `WIND.speed`) is always 1 for now and nothing reads it yet: the
  rigs' slowing is rated in that one wind. `windKept(stats, from, heading)` (`movement.js`)
  is the share of her sail speed she keeps, by her rig's `close` and `foul` (`RIGS`); `ship.topSpeedAt(heading)`
  applies it to the sail only, never her oars (`topSpeed` is `topSpeedAt(null)`, no wind). `commandFromUV` holds
  her end-of-turn speed to what she can make on the heading she ends on (`windowOn`, which lowers the least she may choose by as much,
  so she always has a choice), so the fan, the ghost, the AI and the fleet
  (`Line.pace(heading)`, `follow`, `snap`) all know it; `Ship.step` doesn't check the wind mid-turn, so she carries
  her way through the eye of the wind as she goes about. The swell, crests, smoke and clouds blow down it
  (`sea.blow`, `effects.blow`, `cloudsBlow`; toward +x when there's no wind). The planner's ring shows it
  (`PlanOverlay#wind`: a pale band over the slow headings and a vane), and so, all battle, does a pixel arrow under
  the enemy's card (`ui.setWind`, `.wind-mark`; `windArrow` in `icons.js`, drawn by hand for three of the sixteen
  points and turned or flipped for the rest).
* **The weather gauge** (`#turn-indicator`, the turn box: only the dial, with the turn's number alone over its pivot (`.meter-turn`, 12 px, the one exception to the text floor, on a faint unblurred panel of its own that the needle shows through,
  empty while the ships deploy), on a panel hanging
  from the top of the screen between the cards, flush with the top edge and rounded below; `ui.setMeter`, kept up each frame by `game.#gauge`) shows the
  player's side's share of the battle's strength, `balance` in `ship.js`: `strength(ships, team)` counts `SCORE.hand`
  for each of the side's men alive and free wherever he is (not a prisoner, nor idling on a ship struck to nobody),
  and each ship the side holds (`ship.side`) at her `worth` (`SCORE.gun` a gun mounted, and by her `size`, from
  `SHIP.size`, `SCORE.hull` as dry and `SCORE.sails` as whole as she is). Whatever a side holds counts in full,
  prizes too. A new kind of ship needs only her `size` (her men and guns count themselves). The balance in words is
  only its `aria-label` and title (with the turn, `setTurn`); a prompt for a tap (picking a ship) is a `ui.notice`.
  Once the battle is decided, `game.#sayVerdict` writes Victory!, Defeat or the winner's name under the row of cards
  (`ui.setVerdict`, `.meter-verdict`, no panel: outlined so it reads over the day's sea and the night's).
* **The start screen** (`titleArt.js`, `TitleScene`, `game.scene`, on its own canvas `#title-scene`) is a picture of
  its own, nothing to do with the map's art: close under the side of a ship of the line on a fine day, her guns run out,
  her side running away in perspective toward an island (the owner's choice: no sparkles on it, and always by day,
  whatever the battle's weather). It's painted a pixel of art to a pixel of canvas, about `ACROSS` over
  the screen's shorter side, and scaled up whole by the page. She's built in the round, in metres (`s` along her, `o` out
  from her side, `y` up), by `buildSide`, `buildGuns`, `buildMast`, `buildHead` and `buildHands`, which throw specks on a
  `Model` (a sheet with a depth for each pixel, seen from `LIE`), her paint worked out by `paintAt`. `#paint` does all
  that once a size (about 0.1 s), with sky, clouds and island, on `Sheet`s of palette numbers (`PAL`, from `COLOURS`);
  a frame (`FPS`, 8 a second, about 4 ms on a desktop) only shifts the clouds and works out the sea (`#drawSea`), with what `#layWater`
  found of her side reflected in each pixel. The name stands over her on a tall screen, to the right on a wide one
  (`middle`). The pages after it cover it, and then (`show(false)`) it isn't drawn; while the phase is `'title'` the
  map isn't either. With reduced motion asked for, it holds still. `pixelFont.js` has its letters. **Start** is a plain
  button of the page (`.title-start`): no wood.
* **The choice of game** (`modes.js`, `game.#modes`) comes between the start screen and all else, a plain button each (the owner turned down cards with pictures): the campaign, a custom battle (the muster page) and a challenge
  battle. Every page's Back goes to the one before.
* **Challenge battles** (`challenge.js`, `challengePage.js`; the owner's, to play test the campaign with, `PLANS/campaign-location-battles.md`). Each of `CHALLENGES` (every place, the Armament off Malta, `AT_SEA`, and the Nile once it's gone from there, `LATE`) is fought from a `Campaign` made up for it (`trialOf`: next door, as far on as he'd be; a ship of
  each kind, `NAMES`; every captain but whoever joins there; a `hand` laid), so its goal, story and French are the campaign's own and need nothing written twice. `game.trial` is the one he's at, kept for the visit in `game.trials`, and `game.#cause` the campaign being fought, that or his own: anything a battle reads of the campaign goes through it.
  It's never kept nor settled. A new place needs a line in `CHALLENGES` and one in the owner's list.
* **The campaign** (`campaign.js` the rules of it, `campaignArt.js` its map, `campaignPage.js` its page, `css/voyage.css`, and `deckPage.js` its cards, `css/deck-page.css`). The story is the owner's: the Armament has beaten Nelson at the Nile
  and makes for Gibraltar. It isn't chasing him, but there first, it has won. The player, retired to a beach in Cyprus, with Thomas Softy, first mate, and one good sloop (`FIRST`), gathers a fleet on the way, holds the Rock with it and the batteries there, then sails for Toulon to
  free Nelson. The map is a grid of letters (`TILES`), a tile a letter, painted at `TILE` (24) pixels of art a tile, on a Mercator chart from 12.3° W to 36.8° E and 46.2° N down (checked tile by tile against a real coastline). `PLACES` are where battles are
  fought (`at`, a tile of sea; `enemy` and `neutral`, its ships, each with a name of her own, no two alike) and `WAYS` the lines between them, sailed either way (`beyond(way, place)` is its other end), as straight as the land allows, at most a bend each (`by`), so it's plain what joins what (the owner's choice: move a place or an islet sooner than add a bend).
  The shortest road to the Rock is seven turns, always by Malta; everything off it (the Sublime Porte, the Black Sea, the Venice Lagoon, Tripoli, the Ligurian Sea, Toulon, the Atlantic; and the Nile, where the Armament lies to begin with; some keys in `PLACES` are of an older name, as `sevastopol`, `genoa`, `lisbon`, and stay so for the campaigns kept) is a detour, more ships and hands for the turns it costs (`turnsTo`), and new places should be more of those, never a longer road. **Ships come by more roads than capture** (the owner's: when taking them was the only way, he daren't fire on them, which was dull): given, owed for a service, or come over to him, as well as taken or won from the neutrals; and whoever wins has all the prisoners out of the ships he beat, sunk or taken (`settle`, `beat`). With no ship left the campaign is over (`lost`); while he has one there are always hands enough to sail her (`#volunteers`). **Nothing on the map is ever shut, and every way can be sailed back** (the owner's; `campaign-check` proves it). Come back to a place in the `log` (`quiet`) and there's **always a patrol** in it (the owner's; `patrolAt`, `PATROLS`), never nobody, so ships and sailors can be had anywhere for a turn: the stronger the further west and the more men he has (`FIT`). Only the Rock is left empty (the owner's), which is what he gets for being there first.
  **Every place has a French ship to fight and something to be won**, and a reason for both, told by `story.js`: a design in `PLACES` may say how many prisoners she has in her hold (`held`; else a share of her crew, `HELD`; a place's own `held` are ashore), what she's without (`hurt`: put a hurt ship's lost guns all on one side, so there's a side to come at her from) and that she's `moored`, and never stirs; a port may say how few `hands` are in each battery. **Sailors are scarce** there and everywhere (the owner's: he begins with the sloop's crew and not a man over). They start easy and get harder the nearer to Gibraltar (the owner's).
  **Each place is a mission, a story and a battle set up with care, with one or two ships of his own in it to begin with and up to four further on (`spaces`)** (the owner's; read `GUIDES/campaign-missions.md` before making or changing one). A place's `goal` is what wins it, seldom beating them all (`goalMet`, `goalWords`, `staged.js`, asked by `game.#decided` as a turn is planned; against the Armament, its ships of the line, of which there are seven to begin with); it's shown on the card table (`pageWords`) and where the verdict goes while he gives his orders (`#sayGoal`).
  A battle that hangs on where things lie has a `seed` and `comes`, so its land is always the same, and an `errand` of `stations`; a port may be `asleep` (`lullAll`); a ship `packed` with powder is a fireship. A place's `play` says what's staged there, only for the first time he comes (`playAt`; `battleAt` gives it in the terms, null for any other battle): `ready` (straight into it, with
  nothing to be placed; `at`, where his ships lie, `layAt`), `gift` (a ship his from the start, kept if she comes through), `escort` (friends who sail themselves, `ship.ally`, no strength of his), `reward` (ships and hands for winning, if any of an escort came through) and
  `cues`. A `Staged` (`staged.js`, `game.staged`) brings the cues about as a turn's about to be planned (`#cue`): ships that `come` over the horizon (made with the rest and `awaited` till then, which to all the rules is `escaped`; `fleetOf` and `squadron` leave them out, and the battle isn't decided while any are due), a ship whose people `rise` and take her (`Ship.goOver`), a battery whose townspeople do (`revolt`, `reinforce`, in shirts of their own, `livery`; it's then his `ally`, and the French ships are `chasing`), or only words, `cueTold(key)` in `story.js`. The
  page never gives away what's to come. **Cyprus is the first battle of all** (`opening`), fought straight from the beach: till it's won there's nowhere else to go, and lost it's as if it had never been.
  **There's always a wind in it** (the owner's). **Restart** is on its page and on the choice of game, always to be seen, and asks for a second tap.
  **A battle's map is read off the tiles about its place** (whose seed is the campaign's, the place's and the turn's, so it's never twice the same coast, but the sides, kind of land and all the sliders are set; unless the place has a `map` of its own, a real port, as Tripoli, Malta, Gibraltar, Toulon and the Sublime Porte have, and then only against whoever holds it: the Armament is met at sea off it, but at Gibraltar, which he `holds` himself, with all its batteries, it comes in against him, and the Porte is the Sultan's, his `ally`: its batteries (`ship.ally`, always `robot`, under the `sultan`'s flag) fight on his side at their own officers' orders, and are left out of the gauge and `#inTheFight`; `landAbout`, `battleAt`: its coasts, islands and `clime`), so change the tiles, never a battle's land by hand; a `make` on the place is only for what
  tiles can't say. A battle has one clime, so the two shores of a strait are alike. `game.bout` (`{ place, terms, before, ended }`) is the battle of it being fought, null in a custom one, and `game.terms` what any battle is fought with, shaped like `game.settings`:
  **setting up a battle reads `terms`, never `settings`**.
  **The sides of a battle are worked out as he sets sail for it**: `comes` (`sideFor`) is the side of the map he comes in by, from the last of the way he sailed there (or, met by the Armament, across from the way it comes), never one that's land; `layMeeting` (`fleet.js`) then gives each fleet nearly its whole half of the map to place itself in, with a narrow band between, and lays them to begin with in the `usual` front of it. The land keeps clear only of those fronts (`watersOf`). A real port goes by its own `enter`.
  `game.campaign` (`Campaign`, kept whole in localStorage, checked by `Campaign.from`) is the player's `name` (asked by `namePage.js` before anything else), a seed, the `log` of places come to, those he's `won`, what he's been `told`, the `turn`, the `fleet`
  (designs with a `name`, the `hands` to sail in her, none if she stays, and what's `hurt`), and the `men` (name, rank, battles, wounds; the hands ashore and aboard are only a count, dealt out by `companies`).
  **It goes by turns**: a leg sailed is one, `repair` another. The Armament (`ARMAMENT`, its ships; `sunk`, those gone from it) lies at the Nile for `PAUSE` turns, then goes a place every turn (`foeAt`, where it is) and is at the Rock at `COMES` (11), by one of the nine shortest roads, chosen by the campaign's seed (`roadOf`).
  **Nobody's told which** (the owner's): the map draws no line for it nor heads its ships that way, and the page says only what `forecast` does, that it's `sure` to be at a place next turn or `may` be; and once he's sailed he can't go back free of cost, having seen it move. So never show the player `meets`, nor a count of either's turns to the Rock (the owner had it taken off the page, and out of the README).
  He's `lost` if he isn't at the Rock when it comes, or if he's beaten there or breaks off (`fallen`). He may sail to where it lies, the Nile included, and run: clear of it by either way (`settle` 'away', `breakOff`) he lies at that place, free to sail next turn, and it's on him again only if they're together at the end of another. `meets(place)` says whether
  it will be there when he is, and then `battleAt` gives it for the enemy; `facing`, that it's upon him now and must be fought; `waiting`, that he holds the Rock before it's come (`arrive`: a place with nobody to fight). Nelson is at Toulon only once it's `beaten`, wherever that was: he may try the place sooner, as any other, but must take it again (`quiet`, `over`), less the ships he took there. Whether damage to a port's guns and ships lasts from one visit to the next is still to be settled with the owner.
  `hurt` is a ship's lost guns and masts by number (`Shipboard.hurts`), put into her as the next battle begins (`Ship.comeHurt`: those guns off her deck, jury rigs for those masts); holes, canvas and fire are always made good.
  `settle` reckons up a battle, from what `game.#reckonUp` finds, as it's decided and again
  once the wounded are tended, each time from the campaign as it stood `before`; `breakOff` is one abandoned after the ships have sailed. Toulon lost, once Nelson's there, costs what any battle does, and may be tried again. The admiral (`admiral` among the `men`) can't be lost: killed or taken, he's back for the next battle (the owner's choices); nor can Softy (`mate`, `withMate`), who has the story to tell and a look of his own (`MATE` in `crewArt.js`). How hard it is lies in `PLACES`, `ARMAMENT`, `PAUSE` and `HELD`.
  The map is slid and zoomed by the battle's own hand (`PlanInput`), and settles as its camera does (`campaignPage.js`, `view` and `goal`, laid out by the one CSS variable `--s`).
  The map is painted once (`paintSea`, about 0.5 s and 4.5 MB), kept by `seaChart` for both pages and given up by `furlSea` as a battle starts; what moves (`drawLive`) is on a clear canvas over it. The land loses its colour inland, nearly to bare paper (`fade`, `FADE`; the owner's choice of seven). Towns (`SEEN`, by `city`, in each country's `WALLS`) stand on tiles of land, Venice alone on the sea, and a port's harbour arms (`harbour`) run out on the side the sea is; towns that aren't places of the voyage are never named (the owner's choices). After
  any change to the tiles, places, ways or the reckoning run `node lab/campaign-check.mjs` (`--voyages=N` for fewer than its 400 campaigns; every way at sea, the Rock seven turns off, every detour one he can be back from in time, men and ships adding up through 400 campaigns at hazard, every battle's ships afloat; `--fights=N` has the computer fight them all, which is slow, or `--at=malta,toulon` only those; `sea` is the Armament met off Malta).
  The computer fights them all with `--fights`, only to see that nothing breaks: it isn't up to a fireship, a night raid or a port, so how it does says nothing of how hard one is (the owner's).
* **Ways out** (`wayout.js`; the owner's). Doing what he came for is half a battle: where a place has an `out`, he must then get every ship he has left past a line near that side of the map (`goalMet`, `inside`, `outside`), and may leave the map by no other (`Combat.#clearAway`). `#drawEdge` draws it. Each goes toward where he'd be bound; where there are two (the Porte's), the one most of his
  ships took may say where he must go next (`to`, kept as `campaign.bound`). Beating them all wins at once, way out or no. Battles that are only to beat them all have none.
  **The Nile** is the Armament's `lair` till it sails (`inLair`): moored at its repairs, with a frigate to cut out; what it loses there it has lost for good (`sunk`). `quayside.js` draws the `wrecks`, which no rule reads. **The narrows** (`alboran`, `STRAIT`) lie across every road to the Rock: all he can man may sail (`goal: { through: true }`), and what's left behind or doesn't get by is `forfeit`, and
  fought again at Toulon. **No ship of the line is ever there to be taken but the Armament's own** (the owner's; the others are big frigates, `BIG`), and any of those he takes he keeps. Beat the Armament, at the Rock or anywhere else, and one comes from England with a bomb ship (`RELIEF`), and hands enough for a full crew in every ship; nothing comes from there sooner. A place's `draught` keeps out what draws more (`floatsAt`).
  **Nelson** (`play.fetch`, the owner's: on dry land, on the quay in Toulon's harbour, a soldier either side) is fetched by a ship near enough and slow enough at a turn's end (`Staged.sent`); then every ship of his is `inspired` (`Ship.inspire`, `TOUCH`). `game.#scene` shuts out the HUD and closes in on a ship while something's said (`.cut-scene`, `css/cut-scene.css`): as he comes aboard, and, with all hands cheering, as they get away.
* **The campaign's cards** (the owner's: a table to lay a hand of ships and captains on, to be fun and lively; cards nowhere else, `GUIDES/interface-design.md`). `campaign.deck` is `SPACES` (4) spaces, or as many as he has ships where all may sail (`allSail`), each `{ ship, captain }`, a name and a key; `spaces` in `PLACES` is how many a battle has (`mostAt`;
  2 against a patrol, 4 against the Armament), and `campaign.sailing` the ships in them, in order. `lay`, `post`, `lift` and `crew` move them, by the rules (`leastHands`), `muster(most, first)` lays the best hand, the ships in `first` before any, and `fitTo(most)` clears the spaces there aren't. `deckPage.js` only shows it and drags: a card follows
  the finger, anywhere in a column will do for a drop, and a tap holds it up close with a button that does the same, so it can all be done without dragging. The first battle of all has no table: it's fought with what he has.
  A captain's card is only their picture and name (the owner's: no icons on it); under it on the table are the two things they're good at (`skillBrief`, in two lines at most at 360 px), and under a ship her crew (`Crowd` in `crowd.js`: each sailor's own figure from the map, filled from the top on plain dark, no planks, the owner's), with a − and + (`crew`, one at a time, or held down), and at the foot of it all the pool.
  **Sailors last**: each of the `men` keeps his `name`, `look`, tallies (`kills`, `revived`, `falls`) and the `ship` he's in from battle to battle (`#tellOff` sees that those add up to each ship's `hands`; `pool` is the rest), so what a battle does to one must come back through `#reckonUp`. `send(man)` moves that very one (`berthFor` says where to).
  **View details** on a ship's or a sailor's card opens a page of its own (`detailsPage.js`): hers is the shipyard's parts (`picker.js`) with nothing to change, and a row for each sort of gun she has, against a frigate's. A new kind of gun needs a line in `sortsOf`.
  **What to take** is Softy's to say, at the head of the table (`advice.js`): `WANTS` has what each place wants and the reason, `picksFor` finds the best he has for it that he can man, and **Best hand** follows it. He never says what couldn't be known beforehand.
  **Captains** (`captains.js`: `CAPTAINS`; the player is `YOU`, who chooses his two skills on `namePage.js`). They're among the `men`, with a `key` and `skills`, each skill's key with its level: always two, never more (`SKILLS_EACH`; the owner's), at 1 to 3 (`SKILL_LEVELS`). One joins only where a place's story has a reason (`joins` in `PLACES`), and five still wait for one.
  Everybody who led a ship in a battle won is `owed` a level in one of theirs, which the player picks (`raisePage.js`, `raise`, before the campaign's page). One who dies and isn't brought round, in the battle or by `tendFallen`, is lost for good. Each needs an introduction (`CAPTAINS_TOLD`, `story.js`). **Every captain wears a cocked hat and a long coat (the owner's)**, `COATS` in `crewArt.js`, told apart by its colours, the hat, the hair and the skin, on the card and on deck alike.
  **Skills** (`SKILLS` in `config.js`, each a name, what it `does` in words, `#` for its per cent, `skillDoes`, and its `boon`, each a function of that): `board.skills` are those of the captain in command of her while he lives (`succeed`), and `board.boon(what)` what they multiply something by, 1 for anybody else, so any rule asks `boon` and a battle without skills runs just as it did. What's in her stats (sail, oars, turning) is worked out
  afresh at the end of any step in which her captain has changed or fallen (`Ship.underCaptain`, `handled` in `shipyard.js`). Both sides' work alike: Bouillabaisse has `FOE_SKILLS`. A new skill needs its picture in `SKILL_ICONS`.
  The ships' pictures (`cardArt.js`, `lab/cards.html`) are hand-made in 24 by 25 big flat cells, as the captains are (the owner's: finely drawn ones were too realistic and too alike), each kind known at a glance by its shape and colours, with a clear cell all round her above the strip for her guns and hands (columns 1 to 22, rows 1 to `KEEL`), and seen against two flat colours of her own, parted by the diagonal (`BACKS`), with no sea, sky or outlines (all the owner's); a new hull needs one of each. What a ship has lost isn't drawn, only told: **Hurt** and the guns she has left (`faceOf`). A captain stands against two shades of one colour, parted by the other diagonal (`back` in `COATS`, `backdrop`; the owner's), from across the wheel from the coat and clear of skin, gold and breeches.
* **The French on their own business** (`errand.js`, `ERRAND` in `config.js`; the owner's). A place's `errand` in `PLACES` (`'cruise'`, `'anchor'`, `{ beside }` a neutral, `{ passage }` the one the others see across the map; a patrol always cruises; none against the Armament, at a port or in a battle that's `ready`) has `sendOut` place them, well back from him, instead of
  `planDeployment`, and gives them a `Watch` (`combat.boarding.watch`). Till it's `warned` they're `ship.unaware`, `knowsFoe` lets nobody through but his `ally`s, and `goAbout` sails them where `boundFor` says. They're warned the moment one has him within `sees` (`#sightFoes`, each step) or anything hostile is done by a ship of his (`unmask`), event `sighted`; then they fight as ever, but one on
  passage with a peaceable `role` holds on for her `mark` on the edge, and is gone if she makes it. `drawLookout` draws the line they can see to. In the campaign no zone but his own is ever shown as he deploys, but the French themselves are, with how far they can see (the owner's: he's the one sailing in), unless the battle's `hidden` (`battleAt`): at Gibraltar, which he holds, and where the Armament comes upon him. Ships still to come (`awaited`) never are. `node lab/campaign-check.mjs --errand=ionian` leaves them to it.
* **The story** (`story.js` its words, `speaker.js` the box they're told in, `portraits.js` the faces, `beach.js` how it begins). **The player only listens** (the owner's, so nobody need pretend to be somebody else): nobody ever answers for him, says what he
  feels or remembers, or calls him he or she. Softy tells nearly all of it; the others (`SPEAKERS`: Bouillabaisse, Nelson, the Governor of Gibraltar and the Sultan's officer) are heard once or twice each, and each has a portrait of his own (`faceOf`, 48 pixels a side). `Speaker.say(lines, then)`
  types it out letter by letter in pixel letters (`printed` in `pixelFont.js`) at the top of the screen, over whatever's there; a tap has it all at once, the next goes on, and after the last it's gone. It holds nothing up: the ships can be placed under it, and `hush` puts it away as the page changes or the captain is **Ready**.
  `briefing(campaign, place, terms)` is what's said as a battle's laid out, `newsTold(campaign)` over the campaign's map (what came of a place, `WON_TOLD`, and who's joined, first); each has a `key`, kept in `campaign.told`, so nothing's told twice, but for a staged battle's, told every time it's fought. **Everybody calls the player by the name given at the start** (the owner's; the Sultan's officer, the French admiral and the Governor too): write `{you}`, and `game.#say` puts it in (`addressed`). **The map never says what's at a place** (the owner's): tapped, it's Softy who gives a hint (`hintOf`), typed out in the panel by his portrait, and only the Armament is told of outright.
  A new place needs words of its own and a hint (`campaign-check` says so, and proves every letter can be printed and no line is too long for the box).
  A new campaign asks a name, then shows when and where it is (`BEACH_WHEN`, `css/beach.css`, gone as Softy begins) over `BeachScene`, drawn by the game's `frame` on the battle's own canvas while the phase is still `'title'` (`game.beach`): one fixed island, its own `Land` and `Ashore`, no `Combat`; `leave` has the two of them into the boat and away once it's told, and the first battle begins. A campaign with `'beach'` in `told` has seen it.
* **Settings menu** (`#settings-menu`, `ui.toggleSettings`; under its rows `ui.setMapCost`, what the battle's map has cost this device: to work out, `chart.took`, and to paint and hold, `Land.cost`): the cogwheel's, over its button, a `.set-row` each for the sound, the firing arcs (`game.showArcs`, kept in localStorage, one of `ARCS_SHOWN`, a tap going on to the next and the menu staying open for another: `chosen`; `all`, everybody's; or `none`, when `#layArcs` lays none and `PlanOverlay.draw` leaves out the ghost's and the bearings), the water bars over the ships (`game.showWater`, kept likewise) and full
  screen (hidden where there's no `document.fullscreenEnabled`), its state from `fullscreenchange`, as a gesture leaves it too. **To Battle** turns full screen on
  (`ui.setFullScreen`) where the main pointer is a finger (`pointer: coarse`), so a phone's back swipe doesn't leave the page. A new
  setting that can change in mid-battle goes here; one that shapes the battle, on the muster page.
* **Watch speed.** `game.speed` (½, 1 or 2) scales the time step only while ships are moving (executing, ending, over).
  Planning always runs in real time. Its own button (`#btn-speed`, `ui.setSpeed`) sits between the telescope and
  **Set Sail**, which only shows the turn's progress while the ships sail (`setGo` with `sailing`). Against the computer
  the button has a place past 2×, `>>` (`game.runOn`), which leaves `speed` as it was and turns the big button into
  **Continuous Sailing**: while `game.running`, `beginPlanning` goes straight on to `endPlanning`, so each ship keeps the
  default plan (`#startCaptain`) and her standing orders. It stops for a prize to be decided, and `#stopRunning` ends it.
* **The sea** (`sea.js`) is three layers under everything: the lie of the sea (faint patches of deeper blue and
  darker teal, `deep` and `teal` in `palette.js`, banded like soundings; two layers of the same tile, the second
  mirrored at half strength, drifting slowly across each other on the real clock, `LIE_DRIFT`, so the patches
  change shape yet a ship is still seen to make way over them), the swell (faint light bands across the wind, rolling down it at `SWELL_SPEED`) and the pixel crests.
  The first two are tiles painted once at first need (`paintLie`, `paintSwell`, about 0.1 s on a desktop) and laid
  over the screen as repeating patterns, stretched and blended (they are the one part of the map drawn smooth
  rather than as pixel art), so they cost three fills a frame.
* **Terrain.** To make a new map, or a new type of terrain for one, follow `GUIDES/map-types.md`; `node lab/chart-check.mjs` proves every map's charts `node lab/surf-check.cjs` proves no mark of its surf lies on land or over anything standing, and `node lab/map-snap.cjs <kind> <code> <file.png>` takes a map's picture. How land is drawn (the chart underneath, soft ground, crisp accents, things with height, colour,
  water over the land, rock, performance, and what the owner turned down) is in `TERRAIN.md`: read it before drawing
  any land or making a new kind of terrain. How land will sail is planned in `PLANS/terrain.md`. Land never hides a
  ship: every ship afloat is always seen, and land only stops shot and hulls. The land
  comes from its **chart** (`game.chart`, `{ map, make, seed }`; `chartNumber`, the one number it goes by). **What a map is made of** (`atlas.js`): `CHOICES` lists all that may be
  decided about one, each in five answers but `coast` (any of the four `SIDES_OF_MAP` and four `CORNERS_OF_MAP`) and `clime` (what kind of land the whole map has, mainland and islands alike, one of `CLIMES`: tropical, desert, limestone, Aegean, olives, marsh, each with its `look`, its rock, `stone`, and its `soil` if what's behind the beach is too low to stop shot; `of` keeps room for sixteen), and `MAPS` where each map (`settings.terrain`) has them to begin with (`asMade`). `writeChart` packs the map, the player's changes
  (as offsets from the map's own) and the five-figure seed into a number (text, by BigInt, never a plain number, as it may be any length: 18 figures at most now), `readChart` unpacks it (one of five figures or fewer is only a seed, for the map named), and `layLand` goes by the choices. Kept numbers hang on the order and
  size of every choice, each map's `figure` and its defaults: add a choice last, change nothing else. An entry `as` another (`island`, `mapOf`) is no map of its own any more, but its figure is still read, and `writeChart` uses whichever makes the shorter number. `shore` is the islands' as well as the mainland's. What an answer does is a table of five in `chart.js` or `coast.js`, whose middle leaves the maps bit for bit as they were.
  **The map page** (`mapPage.js`, over the muster page from its **Change the map** row; `chartField` is the number's row on both) shows a slider for each (`OFFERED`, dimmed where its `when` says it means nothing)
  and a picture of the whole map (`sketch.js`, 184 pixels a side, from the very `layLand` and squadrons of the battle, `layField`), made in a worker (`sketchWorker.js`; on the page itself without one) in stages, a mainland from its recipe alone first,
  what hasn't changed shown where it lay last; only the last map asked for is finished, and its last stage says how long it `took` and what the battle's map will hold once it's all been seen close to (`weighs`, in MB, checked against `Land.cost` by `lab/map-weight.cjs`), shown at the head of the page against the most a map should ask of a phone, `MB_MOST` (100; nearly every map is 50 to 68, and the heaviest about 80, but one chart alone proves nothing), and part by part in bars at its foot (`WEIGHTS`). Surveys are kept by keys that name the choices they hang on (`kept`, `piece`), so only what a change touches is charted again.
  One island's recipe is `islandRecipe` in its largest usual form (`FORMS.island`; the `size` choice picks from `SIZES`); a sea of them has three to five and three to five islets besides
  (`ISLES`, their numbers from the `isles` stream), each made by the same `islandRecipe` in a smaller form (`FORMS.isle`,
  `FORMS.islet`) from streams of its own (`isle1:shape`..., `islet1:shape`...),
  so every code made before keeps its one island bit for bit. `islandRecipe` turns the seed,
  through runs of numbers of its own (`seeded`, `streamOf(code, feature)` in `util.js`, never `Math.random`), into a
  recipe (the bank's `lobes`: a main swell, arms, bays and cays; how ragged the coast; how thick the rocks; the
  painter's seeds), checked and redrawn until it makes a fair island, so a code is the same island in any browser:
  keep it so (no `Math.exp`, trigonometry or `Math.hypot` deciding anything in a new recipe; a new feature draws from
  a stream of its own, and a change that alters old codes' islands bumps `CHART_VERSION`). The code also lays out the
  field (`game.placing`: the bearing the zones lie on, then `placeIsland`, or `placeIsles` for a sea of them: the
  first beside the battle as one island is, the rest scattered near the fighting, then anywhere on the map, even across its
  edge, the islets anywhere from the first, each clear of the zones and `PASSAGE` from the others, or left out with no room; then the shoals,
  `placeShoals`) and the wind (`windOf`, its own stream),
  so it's the same battle to fight again. Batteries ashore, when they come, are forces, not terrain: never part of the
  recipe or the code (`PLANS/terrain.md`).
  **An island's rocky shore** (`shore`, `STONY`; `granite.js` paints it, `lab/granite.html` shows it close up): `withStone` puts ledges (`outcrops`) along the
  waterline of the island all beach, from its own `stone` run, and `lowStone` raises the ground there, never past the island's own shallows nor as high as its heights. It's bare rock to
  the rules as a coast's is (`stony`: `TERRAIN.crag` to shot, holes a hull). `layLand` lays islands and shoals by the islands all beach with the usual rocks, then puts the player's in their
  places, so no slider for what's ashore moves them. Every ledge is a shape filled from shared patches: about 2 MB for the patches and blocks, and 1 to 5 MB of shapes (`held`), all worked out as the map's painted (`paintGround` in `buildMap`), never at first sight of them, which held up frames of a battle for a second at a time. `keepOnly` lets go of charts not in the battle.
  **A port** (`ports.js`, `PORTS`; a map with `port` in `MAPS`) is a real harbour traced from an old plate, in the plate's pixels, always the same whatever the seed (Tripoli, Malta, Toulon, the Sublime Porte and Gibraltar, whose three moles alone are of a later day, as the owner found it no harbour without them; `plan.turn` turns a plate so true north is up, and at least half the map is to be open sea: the owner's); `PortLie` is its `Lie`, `portLand` its one `Island`. Read
  `GUIDES/port-types.md` before adding or changing one (its trace, its defences, its town, what went wrong at Tripoli, and what Malta settled). The attacker's zone runs the whole length of the side he comes in by, and in to `DEPLOY.standOff` short of the furthest reach of any battery (the owner's, so he's soon in action; `coveredFrom` in `fleet.js` works it out; `zone.usual` is the front of it, where his ships are laid to begin with and the computer places its own). `node lab/port-check.mjs` proves its defences by the owner's rules: no battery with its back to the open sea, each covered by another's guns, no way in clear of them all, and the anchorage (`road`) under two of them or more. (All but the Sublime Porte's, which the owner wanted a place to visit, not a fighting map: `left`, `bare` and `apart` say so.) `layHarbour` (`fleet.js`) lays the battle: the attacker's zone along the side he comes in by (`enter`), the zone of the side that holds it (`chart.holds`, from `settings.holds`, the page's **Port held by**; in the campaign the French, but at Gibraltar and the Porte the player) `open`, all the rest of the map, its own batteries (`garrison`, a design to a post; `garrisonOf(map)`) at their `posts` ashore, `posted`, so their captain can't shift them, and its ships
  at `moorings`, `riding` till an enemy comes within `DEPLOY.slip` or harms them (`ai.js`). A player's deployment shows him a port's batteries, never its ships. No other choice of the map page's means anything of one but `OF_A_PORT`. Its `strip` (Malta's) is how far from the water its ground is worked out and planted: past it all's plain, as nobody looks there and it all takes time to paint. Tripoli's English fort stands on a bluff (`bluffs`: raised ground, under *Gun batteries*; one with a `foot` and a `crest` is a `Mountain`, Gibraltar's Rock, worn by rain and painted by `mountainArt.js`, one broad face to the sun and a dark one behind, the green climbing at its foot and trees on its lower western slope and the ground before that, `woodsOf`) and most of its other batteries are built up (`high`).
  **Each battery is the front of a fort** (`Plinth` in `bluffs.js`, `RAISED.fort`, from a post's fourth entry; `survey.works`, `land.fortAt`; painted by `masonry.js`), its walls carried on round a yard with the same courses, only for the look of it: no rule reads a fort's walls, and nothing of the battery's own changes but
  where it's `seat`ed and the stone it's drawn in (`ship.stone`). One at ground level that isn't part of a mole or quay has a short flight of steps down from its gate (`onSteps`, `RAISED.fort.steps`; the owner's: how its people get in and out must be plain to see). What the rules do take from it is the ground raised under it and its way `out`: a gate, a ramp and a path, down which its people run when it's blown up (`#wayOut`). Every post needs one. A fort set in a sea wall is `sheer` (no boulders at its foot, its yard paved as the quay is, and the `seawalls` run right into it); with no `high` it's at ground level, the end of its mole, its `wings` running on along the quay (Toulon's two at the basins). A built-up one's tall face (`RAISED.footing`) and long shadow (`RAISED.shade`; a low one's is short, `RAISED.low`) tell the player which can be grappled (the owner's). A fort has room for 8 guns in a row or 6 about a point, as all
  Tripoli's have. **Whoever holds a port always has its batteries** (the owner's), in the campaign and a custom battle alike: `garrisoned` puts them after the ships that side chose, over and above `SQUADRON_MAX`, and leaves out any battery it chose, so on the muster page both sides choose only ships there, and the holder may have none (`settle` in `muster.js`, `port` in `picker.js`). The computer attacks one with the captains it always had: they find their own way in and fight whatever is nearest. By the owner's choice they aren't to be made cleverer yet.
  **Its town** (`town` in its `PORTS` entry, or several, its `wards`): `Town` (`town.js`, `survey.town`) is what the rules know of it: `tall`, for shot (`TERRAIN.house`, `keep`, `mole`: it stops low guns' and not raised ones', the owner's choice), and the ground raised under it. `townOf` (`barbary.js`, or by its `style` `knights.js`, Malta's: a Christian baroque town, or `garrison.js`, Gibraltar's: a British garrison's, its cranes, lights, casks and all else on the quays drawn by hand in `quayArt.js`, `GOODS`; or `provence.js`, Toulon's: a Provençal port with Vauban's ramparts, ditch and arsenal, and the Grosse Tour, a round `tower` that stands high to the rules too; or `ottoman.js`, Constantinople's: its `sights` by name, `parks` and `groves`, with what's over the water, `country`, a second picture in the same style, `bosphorus`; by far the heaviest; and each town's buildings, shapes and colours are to be its own, never another's made over, the owner's) says what stands at each point, and `TownPicture` (`townArt.js`) keeps it as colour numbers (painted by one crew of workers, `paintPictures`, town and what lies about it together, in strips, those nearest the glass first; each style's `deep` answers save asking everything of the middle of a big thing)
  that the land's tiles are painted from (kept through a change of light, let go by `keepOnly`). The harbour and town are all of a piece (the owner's): `quays` paved from the castle round to the mole, shut in by a `seawall`. The people keep to the `streets`, the `market` and the gates (`Crowd`'s `haunts`). Gates, `roads` and the lamps at them, at the castle and on the platforms by night (`Land.lamps`, `drawLamp`) are the owner's. `Crowd` (`townsfolk.js`) is its people, kept by `Ashore`; frightened, they drop what they carry (`sheds`, `drop`, `a.left`) and come back for it. `node lab/town-check.mjs` proves it, and `lab/town.html` shows it close up.
  **What guards it from the land** (`outworks` in its `PORTS` entry; `outworks.js`, Gibraltar's, from Barbié du Bocage's plan of 1799): the Inundation, the ditch and Grand Battery at the Landport, the King's, Queen's and Prince's Lines, the Devil's Tower, the old trenches, and the Spanish Lines with their two forts along the top of the map. Only for show: no rule reads any of it. It's a second `TownPicture`, painted along with the town, its bare squares passed over, so it adds little to the paint time: keep it so. A port with `farms` instead (Toulon; `farms.js`, three kinds of building, no fields and no people, the owner's) has them painted the same way, and nothing reads them either. The neutral ground is otherwise left bare (the owner had the garrison's gardens taken out).
  **A mainland** (`coast.js`): `coastRecipe(code, make, side)` makes a shore from the map's west edge to its east (one along another side is the same, turned, `TURNS`, from runs of its own) (bays between points, `layBays`; `spits` with lagoons; `outcrops`, `stacks`,
  `gullies`, clumps and an oasis, each from a `desert:` stream), `Lie` gives its height at a point (by its distance from the waterline, `far`) and where it's bare rock (`rocky`), and the
  ordinary `Survey` reads it (`survey.lie`, null for an island; `stony`). `placeCoast` lays one along the south alone south of every zone, always to the map's south edge, so there's no escape that way; along any other sides `shoresRecipe` lays them all and `Shores` is their one lie, in the world's frame (`dx`, `dy` 0): the highest of them at each point, and where two meet a long curve joins them (`CORNER`, `cornersOf`, `across`).
  **A corner piece** (a bit of `coast` like a side) is a coast bent round a corner of the map instead of turned (`bentRound`, its `turn`; `reach` marks one among the `shores`): `layPiece` (`PIECE`) says how far in it comes, clear of the zones, and `passage` that every edge
  with no side of its own keeps a way out; `joinsOf`/`between` ease the shore from it into a side beside it. Where two sides meet, a corner's bit means nothing (`meetsIn`), and `sidesOf` leaves it out, though it's kept for when a side is taken away.
  Ask `sidesOf` which there are, never the bits. The map page's pad (`PAD`) lights such a corner and dims it.
  A desert's sand is all as low as a beach to shot, an island's too, and so is any land with a `soil` (Aegean, marsh); only `stony` ground (and an island's heights) stands up (`TERRAIN.crag`), where a jungle's trees stop it as an island's do; and rock at the water's edge holes a hull (`bottom`, `touches`). Neutrals lie to seaward (`neutralZone`'s `coast`).
  **Something's to be seen of any land at once, and its surf comes last of all** (the owner's). `buildMap` hands over its map (`started`) before there's anything on it, then goes through its `jobs` by their `turn`: a rough draft of the whole ground (`DRAFT`,
  0.1 s), the ground, what's planted, its bluffs and forts, each with the box of tiles that waits for it (`ready`; till then its soft ground is what's drawn). `map.lap()` lays the surf (`surfOf`) once every land in the battle is made and a port's town is painted, on the tiles already there too (`dry`, `#wet`), so
  each mark need only look at its own spot in the town's picture (`hides`): no building is asked. `Land.made` is how far it's all got, 0 to 1, shown by the bar along the foot of the screen (`#map-progress`, `ui.setMapProgress`; a part's share of it is in `WORK`), and beasts and people come ashore only when it's 1; `busy` says only whether what's in sight is there. Anything new that's slow to paint is a job, with a figure in `WORK`.
  A mainland's ground is painted a square at a time (`groundSquares` in `chart.js`, which the map page reckons by too), each on a canvas of its own: none for open sea, and one with no shore in it at half the fineness (but a marsh's, whose creeks are narrow, `FINE`); nearest the glass first, only to `BEYOND` past the map's edge, where all has faded away (`MAP.fade`; the owner's: it used to be mirrored there). `lab/desert.html` shows its pieces close up.
  What a town covers from end to end is never seen, so there's one colour to each `LOT` of it, and no field nor tree (`hidden`, `Town.covers`).
  **What's painted once and kept is kept packed** (`packed.js`): pictures of few colours (a town, a fort, a bluff, the Rock) as numbers with a small palette to each block (`Packed`, `Picture`), and outlines of rock and fields as runs of short numbers (`Shape`), unpacked into a tile as it's painted. A new picture of that kind goes through `pictured`, never on a canvas of its own.
  Only a strip behind the beach (`STRIP`) is worked out; past it one patch of dunes is laid over and over (`back`, `backCountry` in `desert.js`), and every outcrop is a shape (`path`) filled from one patch of
  rubble. Any new shore follows that pattern (`GUIDES/map-types.md`, section 1): little land, most of it repeated. The computer's tactics are a job of their own, never part of making a map.
  `CLASSIC` is the first island as a recipe (`surveyOf()` with no code), kept to prove changes leave it bit for bit
  the same. The island is two things. **The rules' island** (`chart.js`, `TERRAIN` in `config.js`): a `Survey`
  (`surveysOf(code, kind)`, a list, the last two charts kept; `surveyOf(code)` the one island's) holds its heights (`chart`, a grid every unit, 20 to 90 ms), its rocks
  (`rocks`: awash and skerries, each an ellipse with a height) and a coarse distance-to-land field (`field`), in its
  own frame (`bounds`, fitted to it); `placeIsland` lays it clear of every deployment zone and inside the map's edge, and an
  `Island` (`game.island`,
  `combat.land`, `boarding.land`; for a sea of them an `Archipelago` of `Island`s, `isles`, answering the same
  questions from those near, so nothing that asks the land knows how many there are) answers in world units: `height`, `top` (how high what stands there rises, for
  shot: the beach, the jungle from `woodFrom`, a rock), `ground`, `screened` (land higher than a muzzle between two
  points), `touches`/`touch` (where a hull lies on the solid land behind the beach, above `grassFrom`, or a rock, and the way off; the
  dry sand is only ground that holds her, below). `Combat.#ashore` (after
  `#collisions`, and again after `#keepApart` with no blows) puts a ship back off it, takes off her way into
  the land (`bringTo`, `shareMomentum`'s half for one ship) and, on a fresh blow (`contacts` key `'shore'`), stoves
  her in as a ram from a hull of endless weight (`TERRAIN.give`, by `rock` or `sand`): event `ashore`. While
  `contacts` has `'shore'` she can warp her head round at `turnAtMinSpeed` (`Ship.step`). **The shallows**
  (`DRAUGHT`, `GROUND`): below the waterline the chart's height is the depth (`depth`: Infinity off the chart;
  `bottom`, 'rock' where the coral grows thick or about a skerry's foot, `TERRAIN.skerryFoot`, else 'sand'). Every
  hull draws one of three classes (`draught` on the hull, `stats.draught`), always (`ship.draught`: nothing she
  carries, heaves over or ships in her hold changes it, so each painted line means one class, where she grounds and
  where she settles; `DRAUGHT.bank` is only for the painting). `Combat.#ground`
  (after the first `#ashore`; skipped where `far` for her draught) sets `ship.ground` from `sounding` (`chart.js`:
  the depth under five points of her keel and the rocks awash under her hull, `awashUnder`; rocks awash are under a
  keel, not walls, so `touches` skips them): the worst point, `share` (how far onto it along her keel, how slowly she works off) and `ahead` (deeper water ahead of her stem). Soft ground is one ground, wet or dry, sand or mud whatever it looks like (the owner's call: stuck is stuck), and `bottom` says 'sand' for all of it. A fresh touch is an
  `aground` event, holing her on rock as `#ashore` does and straining her seams on sand only above `GROUND.hurt`.
  `Ship.#onBottom` brings her up short (`groundWay`, falling by `GROUND.brake`; afloat again she gathers way afresh), and there she lies, exactly: no
  push, line, tow or blow stirs her. Only an order does: made to turn she warps round (`Ship.step`), made to sail with deeper water ahead she creeps off, both by her
  `freedom` (1 less `share`, never below `GROUND.least`, × `GROUND.oars` on oars; none `settled`), and with none she's planned to lie still (`#startCaptain`): she always gets off in the end, and heaving guns has nothing to
  do with it. A full hold with `ground` set is `settled` (scuttled there too, her people stay aboard) (`#founders` in `#fate`: no
  sinking, `ship.resting` and event `settled`; her `mass` is then past giving, `SETTLED_MASS`, so every ram and line
  moves only the other ship); pumped down to `GROUND.refloat`, she floats at her own draught. Whatever would shift her bodily (`parted`, `shareMomentum`, `haul`, `link.vel`) goes by `ship.footing`/`yieldTo`, her mass × `GROUND.hold` aground, and a tow by `weightOf` (`tow.js`), so nothing shoves or tows her along; the harm of a blow still goes by `mass`/`giveTo`. The AI keeps off water too shallow for her by fields of its own
  (`Survey.fieldFor(draught)`, `clearance(x, y, draught)`, `far`/`boxFor` by draught, rounded up to
  `TERRAIN.sounding`, `soundingOf`), each pilot too (`pilotOf(land, draught)`, by her class); aground, its plans
  don't go as plotted, so it orders her round toward the deepest water a length off and on (`workOff`). The plotted course turns gold where `sounding` finds bottom,
  and while planning `#draw` has `Land.drawSoundings` stroke the planner's class's line (`map.soundings`, traced
  once a class by `contours` in `buildMap`; `SOUNDING` in `land.js`: dashed gold over a dark hairline, as wide as an arc's edge at any zoom).
  `land.js` paints the bank's bands stepping at the three draughts (`water`). A ball lower than
  `top` strikes it (`landHit`, with `ground`); `#chooseAim` and `#atBoats` skip a line `screened`, and `arcTarget`/
  `bears` take the island too. The AI (`island` in `planEnemyMove`, `memo.island`) scores sea room (`seaRoom`:
  ashore, near, a second look for a move that leaves no way off, and `embay`, lying without steerage way with the
  land close ahead) and passes it to `shotValue`. **The way round** (`navigate.js`, `NAV`): `pilotOf(land)`, made
  at first need for each battle's land (`memo.pilot`), marks the map's squares within `NAV.room` of land foul (the
  sea room the captains keep, so the way round is one they'll sail; dearer within `berth` beyond, so it gives the
  land a wide berth) and spreads fields over the rest (`toward(place)`, the last `kept` by square; `toEdge`, once).
  `sailingDistance` is the straight line wherever `clear` (on open water always, so duels there reckon as before),
  else the field's. `evaluate` reads it through `apartAsSailed`, which, with land between them or out of range,
  adds `WAY_AIM` a radian off the way to him (down the field, or at him) and `WAY_STEERAGE` a unit short of
  steerage way, as a ship lining up does: lying stopped with the way astern, she'd never come round. (Weighing a turn at a time she may still judge every
  move worse than lying there, so `getUnderWay` makes a ship stopped with no gun bearing for `STIR_AFTER` turns gather way.) The hunt,
  `closeWith` and `alongside` read `sailingDistance` too, and the run for the edge (and a peaceable ship's lean)
  `sailToEdge`. Boats pull round
  it (and round every hull but the one they're bound for, `boatAhead`; one that touches a hull all the same is shouldered off it unharmed, `#shoulder`) (`#skirt`), rafts fetch up on it, and the plotted course turns gold where she'd touch or ground (`setPlan`'s `land`).
  **The painted island** is `land.js` (what differs from one kind of coast to another, its trees, bare rock, ground and small things, is a look in `LOOKS`,
  named by the recipe's `look`; none is the tropics; a new one is shown to the owner close up and passed before it's built, `GUIDES/map-types.md`, step 4; a mainland's are `desert` and `jungle`, a desert island's `sands`; four for the Mediterranean, mainland and island both, are in `mediterranean.js`; the animals and people on it are `ashore.js`'s, `PLANS/fauna.md`; **no blotches**: a patch of colour must have standing on it what makes it that colour, and empty ground is plain, `TERRAIN.md`, section 3; `GUIDES/map-types.md`, section 8, lists all a new kind of land needs): each island made from its survey at first need (`buildMap`, a step at a
  time between frames, one island at a time, the nearest to the view first, `makeNext`; kept by the survey's `key` while in play, `keepOnly`; `onRelight` drops them; a `Land` draws
  one island or a sea of them, its `isles`, and their tiles share one `pool`, `TILES_KEPT` for all of them together;
  the trees and rocks, `spritesOf`, are painted once a light for every island), and drawn over the sea through a camera shifted into its
  frame (`Shifted`): tiles, then the surf live. `lab/live/` is the playground it came from. **Shoals**
  (`CHART_VERSION` 5): every chart code also lays about forty shoals with no land, or the first of them only, by the `shoals` choice (`SHARES`: half as made
  where there's other land; `shoalSurveys`, `SHOALS`; each an
  island's recipe, a broad bank, `bankLobes`, or by its `form` stream a long bar, `barLobes`, a curved chain of narrow
  swells in pieces of a few with a gap between, each gap checked to leave a `channel` deeper than any draught by
  `clear`, `gapsClear`, else redrawn; all lying near the chart's `set`, from its `shoals:set` stream, `turned` off it
  by up to `veer`/`veerBar`; raised to stand from a sea floor `foot` deep, below `OPEN` so its bank ends, sunk so its crest lies `crest`
  deep, `under` capping it below the surface, from runs of their own, `shoal1:shape`...; `surveysOf(code, 'shoals')`, `'fewer shoals'`), placed by `placeShoals` (stream
  `shoals:place`, so they never move the islands), every other one near the middle and the rest all over the map and
  across its edge (`SHOAL_SCATTER`), `SHOAL_PASSAGE` of water deeper than any
  draught from every other bank and, among islands, clear of the zones; on the Shoals map (`ships` given) the first lies
  between the zones if it can (it nearly always can) and the rest may lie in them, but off every ship as `layDefault`
  laid her and the water ahead of her (`DEPLOY.offing`, `ahead`), so the default lay is always afloat. So every
  ship has a way through but round one on the edge. So many must be cheap: a shoal is charted every two
  units, `mostAt` (the highest a recipe could stand at a point) passes over the open sea about it without its noise, and
  `Archipelago.clearance` skips any whose box lies further off than the nearest found. `layLand` lays the land and shoals for `game.js`
  (an `Archipelago` whenever there's more than one); a shoal is simply an island with no land (no coast, trees or
  granite, its box for draught 0 empty), so everything else takes it as it is. Kedging (deferred) isn't
  built. `lab/grounding.html` is a bench on the same rules and pictures: two ships of any kind to sail onto a small island
  (`lab/cay.js`, a recipe of its own: beach, sand bar and reef). Use it to tune `GROUND` and to try a new kind of terrain.
* **Fauna** (the choice `fauna` in `atlas.js`, None to Lots; read `PLANS/fauna.md` before adding or redrawing one). Beasts and birds (`BEASTS`, `fauna.js`) and people
  (`FOLK`, `folk.js`; `PEOPLE` by the kind of land, `BATHERS` on any shore), drawn by hand to the sailor's scale, each kind of land its own (`seenOn`). Only for the look of it:
  no rule reads them, and the choice is no part of any survey's key. `game.ashore` (`Ashore`, `ashore.js`) makes a `Herd` for each island and coast once all the battle's land is there, the surf and all (the owner's: they come last), the same for the same
  chart, stocked a little a frame; `footing` says where they may stand (the beach, the land within `REACH` of the sea, pools, and shallows no ship can
  float in, so none is ever run over; never on rock, crops or under a tree). `step` runs in `#draw` on the real clock, those out of sight only now and then; `drawLow` puts them on the land under the ships, `drawHigh` the birds on the
  wing over them. `startle` (`NOISES`, the reach of each in `FRIGHT`) sends all in earshot running or flying from a gun, a burst or a ship blown up: a new loud event belongs there. Every picture of one lies on the same columns, so none jumps as it turns
  from one thing to the next.
* **Clouds** (`clouds.js`) are only for the look of it, seen only with the glass drawn far back (`cloudCover`: from
  `SHOW_FROM` to `SHOW_FULL` world units spanning the screen's height; at the usual framing there are none). A field
  of them (`FIELD`, repeated) drifts with the wind on the real clock; each is pixel art painted at first need at a
  coarse `GRAIN`, its edges dithered, stamped a whole number of device pixels a pixel of cloud (`stamp`) so the
  dither never shimmers, and drawn at most `THICKNESS` opaque, the one picture on the map drawn see-through, so the
  ships show beneath. Their dithered shadows lie on the sea under the ships (`drawCloudShadows`, after the sea), the
  clouds over everything (`drawClouds`). They slide by a little faster than the sea as the
  glass pans (`PARALLAX`).
* **Firing arcs** (`ArcDisplay` in `overlay.js`). Only a few are drawn unless the settings menu asks for all (`game.#layArcs`; the owner's choice, to keep the sea clear, and dozens cost as much as the ships): all those of the ships chosen (`#chosen`: the one in hand and
  `game.picked`, or each side's ship on show while two captains watch), and of their enemies' only the batteries with one of them under their guns (`arcTarget`), or, at `ARC_AHEAD` of the strength while planning, with the ship in hand under them at the end of her plotted course. A second tap on an enemy lets her go. They are drawn lightly, like bearings pencilled on a chart: a wash that
  gathers only toward the edge of her reach (painted once and stamped, `washOf`), a tick at each end, and the edge a fine line, solid as far as the battery
  is loaded (`setReload`) and dotted beyond, at full strength while planning and fading to `ARC_SAILING` while the
  ships sail (`game.arcFade`). The plotting is drawn the same quiet way: the ghost a dashed outline of her hull and
  sails (`ShipArt#ghost`), the ring you drag her by a fine gold line with four ticks off her bow, stern and beams,
  breathing in brightness, not size (its drawn size is its grip, `handleRadius`), and the sights round a ship on show
  (`drawShownRing`) fine lines of her side's colour, a shade lighter, over a dark hairline. Keep them quiet: they lie over the
  ships' sea.
* **Button pictures** (`icons.js`) are pixel art painted once into SVG cells (`paint`, `brass`, `ball`), brass lit
  from the upper left for the ship's gear and iron for the shot, drawn at a whole number of CSS pixels a cell (16
  cells in 32 px). The bottom row's buttons are squared off like the trumpet (`.icon-btn`).

### Coordinates (the usual source of bugs)

* World: x, y on the sea plane; on screen x runs right and y runs down (`camera.js` `toScreen`/`toWorld`). `heading` is in radians, and `ship.forward` is `(cos h, sin h)`.
* Ship-local frame: **+x toward the bow** (hull runs about −16.5 to +17.5) and **+y to starboard**; port is −y.
  A man's x, y are in the frame of the deck he stands on (`c.aboard`'s ship, or his own); `hullGap` (in
  `hitbox.js`) gives the narrowest gap between two hulls and the nearest point of each in both frames.
  `toLocal(ship, x, y)` (in `hitbox.js`) and `toWorld` (in `combat.js`) convert between frames. A direction
  converts by subtracting the heading from its angle.
* Her gun positions along the hull are `plan.guns`; masts are `plan.masts[].x`; pumps are `plan.pumps` (the
  frigate's: `GUNS.xs`, `MASTS`, `HOLD.pumps`). The quarterdeck runs aft of `plan.deck.quarterdeck` and the forecastle
  forward of `plan.deck.forecastle` (a flush-decked hull has neither); a man goes between them and the waist only by a
  ladder (`plan.ladders`, `viaLadder` in `#walk`). Her breadth is `plan.halfWidth`, along `plan.lines`;
  `plan.outline` is a few corners on those lines, for the hull tests only.

## Adding things: checklists

* **A new kind of ship, or a change to one:** follow `GUIDES/ship-types.md` (its steps, its traps, and its 20 visual and
  20 behavioural checks). Once her hull is approved, show the owner her deck furniture, one or two pieces with a purpose and no more (its step 7), and agree what the player may change about her in the shipyard (step 8). First ask the owner for anything missing about how she looks or the part she plays, with a
  suggestion for each. Run `node lab/ship-check.mjs <hull>`, go over `lab/ships.html?hull=<hull>` by eye, weigh her with
  `node lab/ship-duels.mjs <hull>`, put right what fails, and tell the owner only of the checks you couldn't put right or couldn't make. With `--seeded` before and after, the script shows the other hulls unchanged.
* **A new campaign mission, or a change to one:** follow `GUIDES/campaign-missions.md` (what to ask, how each answer is written down, its trials, and the missions there are). Never judge how hard one is by simulation.
* **A new gun battery, or a change to one:** follow `GUIDES/battery-types.md` (what to settle with the owner, its steps, what a plan must provide, its traps and its trials).
* **A new port, or a change to one:** follow `GUIDES/port-types.md` (what to settle with the owner, its steps, its traps and its trials). Settle and prove its defences before drawing its town.
* **A new map, or a new type of terrain:** follow `GUIDES/map-types.md` (its brief to the owner, its steps, its traps and its checks on the map, its looks and its behaviour).
  The end of the job is a map the player can choose, made of terrain we have, new terrain, or both. First ask the owner for anything missing about the map and how anything new on it
  looks and behaves, with a suggestion for each. Take new terrain to be only a new look for something we have unless the owner says it behaves differently.
* **New deck furniture, or any drawing on a ship:** follow `SHIP-ART.md`. Draw a piece in `PIECES` (`deckGear.js`), see it with
  `node lab/snap.cjs gear.html <file.png>`, and once the owner accepts it take off its `trial` so it's kept for every ship to come;
  if it's turned down, delete it and note why there.
* **A new kind of shot:** `AMMO` in `config.js`, how it hits in `shipboard.js` (`shotHit`, rigging), how it flies in
  `combat.js` (`#spawnBall`), the ammo cycle and its pop-ups in `game.js`, the button colour in `css/button-ammo.css`
  (`.ammo-btn.<kind>`), the shot the gun crew carry (`#shot`) in `shipArt.js`, effects
  and sound, the AI's `chooseAmmo` and `shotValue`, then the README.
* **A new crew job:** its slots in `shipboard.js` `#assign` under a duty (a new duty goes in `DUTIES`,
  `DUTY_NAMES` in `deckView.js` and `DUTY_ICONS` in `icons.js`, a picture you draw, nearly all of it in a colour no other duty has, `DUTY_RAMPS`, and nothing behind it: the owner turned down coloured backgrounds), the work in `#work`, its pose in `shipArt.js` `#pose`, then the README.
* **A new boarding rule:** numbers in `GRAPPLE`/`MELEE`/`RAFT` (`config.js`), the logic in `boarding.js`, any new
  slots in `#assign`, the pose in `shipArt.js`, the pop-up in `game.js` `#handleEvents`, the AI's `planBoarding`,
  then the README's **Boarding** section.
* **A new battle setting:** a field in `game.settings` (with its default and its check in `loadSettings`), a row
  on the muster page (`muster.js`, by `GUIDES/interface-design.md`: check at 360×640 that nothing shifts), then the README.
* **A new control:** keep it finger-sized, add a keyboard shortcut if it fits, check it at 360 px wide, and add it to
  the README's **Controls** section. Anything destructive (like restart) needs a second tap to confirm.

## Testing

There is no test suite for the game as a whole (ships have their trials: `lab/ship-check.mjs` and `lab/ships.html`, in
`GUIDES/ship-types.md`). Check changes in two ways.

1. **Headless simulation for rules and balance.** Import the rule modules straight into a Node `.mjs` script, set up
   two `Ship`s and a `Combat`, and step them:

   ```js
   import { Ship } from './js/ship.js';
   import { Combat } from './js/combat.js';
   import { commandFromUV } from './js/movement.js';
   import { SIM_STEP, TURN_TIME } from './js/config.js';
   const a = new Ship({ name: 'A', team: 'player', x: 0, y: 0, heading: 0 });
   const b = new Ship({ name: 'B', team: 'enemy', x: 0, y: 30, heading: 0 }); // 30 units off A's starboard beam
   a.foe = b; b.foe = a;
   a.orders = { port: false, starboard: true }; b.orders = { port: false, starboard: false };
   a.command = commandFromUV(0.5, 0, a); b.command = commandFromUV(0.5, 0, b);
   a.beginTurn(); b.beginTurn();
   const c = new Combat();
   for (let t = 0; t < TURN_TIME; t += SIM_STEP) { a.step(SIM_STEP); b.step(SIM_STEP); c.update(SIM_STEP, [a, b]); c.takeEvents(); }
   ```

   Average over many runs (it's random) and compare before and after a change. A change that should only make
   things faster should change nothing at all: replace `Math.random` with a seeded generator, run a few battles, and
   compare a fingerprint of every event and the ships' final state before and after (`node lab/same-battle.mjs`, and again
   with `--root=<the version before>`: its four lines must match; `node lab/crowd-bench.cjs` is what a crowded battle costs to draw) (2 ships: about 70 µs a sim
   step on a desktop; 16 ships, 8 a side: about 0.9 ms). For whole battles, have
   `planEnemyMove` from `ai.js` steer both ships. Rough balance, as of the last tuning:
   * (all between frigates as built) a battle lasts about 26 turns on average at 40 hands (median about 23), since about a third of the round shot
     striking below the waterline lodges without holing her (`AMMO.round.breach` 0.65). About 1 AI battle in 20 is
     still undecided after 60 turns: two battered computer captains drifting apart out of range; about 1 in 10 ends
     with a ship carried by boarders. Before that change and
     the smaller ram leak, battles averaged about 16 turns (median 12), and nearly all ended in a sinking;
   * a full-speed ram square into her side (`HOLD.ramLeak` 6) sinks her in about 10 turns; at 18 a second or less
     closing, her pumps and carpenters nearly always save her;
   * one round-shot broadside at 30 units abeam kills about 7–8 men; grape (half the range, 40 balls a gun, kill chance
     0.315, each going on through a man it hits half the time) about 28 there, about 33 at point blank abeam, about
     28 raking her stern from 10 units, about 26 passing head to head 20 units off, and about 13 at 50 units. In AI
     battles the best single turn of grape kills about 26. (Keep grape's range short: at double range, guns firing as
     she bears spent most of it 80–120 units out, where it killed under one man a gun.);
   * about 0.9 masts are lost per AI battle (about 0.65 before chain shot struck harder close aboard,
     `AMMO.chain.mastClose`). One chain broadside abeam (5 guns) fells a mast about 8 times in 10 at 20 units between
     their middles, about 1 in 3 at 44 (a ship's length of open water), 1 in 5 at 50 and almost never past 60. Grape
     never dismounts a gun;
   * surgeons (CPR 6 s, half revived): about 11 men a battle are brought round (1 of them twice) and 11 bodies go
     over the side, out of about 33 falls; about 22 bodies are still on the decks when it ends, and battles last
     about as long as before (26.5 turns against 28, within the noise; 4 s CPR was the same, 10 s a few fewer revived);
   * the AI heaves to on only about 2% of its turns;
   * between hulls as built (AI duels, 20 a pair, no wind): the bigger ship nearly always wins, as there is no cost
     yet to set against her size: the ship of the line beats the frigate 18 in 20 (though the frigate, at 25 to her
     19, can run), the frigate the brig about 2 in 3 and every smaller hull nearly always, the brig the galley 4 in 5
     and the gunboat nearly always, the galley the sloop about 17 in 20 (often by boarding; about 13 in 20 before
     her many hands could start across by the ropes from 10 units off, `GRAPPLE.cross`) and the gunboat 9 in 10, and
     the sloop the gunboat about 5 in 10 to the gunboat's 3.5 (since rams weigh the ships, the lighter gunboat's
     ram tells less; before, the gunboat had it about 5 to 3.5). Since a ship no longer strikes for want of
     guns, an unarmed gunboat runs from an armed one for the edge of the map: about 1 gunboat duel in 7 ends with one
     getting clear away. The AI never escapes by mistake (no man-of-war got away in 30 frigate and 40 gunboat
     duels with guns still mounted).
     Mirror duels come out even and last about 21 (galleys) or 24 (gunboats, 34 before their low sides
     could be hit) to 30 turns (ships of the line); sloops last about 24. A wind (from one quarter) changes little in AI duels, as neither captain seeks
     the weather gauge. A frigate with light guns loses to one with medium about 3 times in 4: the light ball's
     smaller hole decides it (`GUN_WEIGHTS.light.leak` 0.5); at 0.8, with a 0.8 reload, it's 15 to 22, but sloop
     duels shorten to 21 turns;
   * the bomb ship (AI against AI, a heavy mortar unless said): a medium one's shell kills and lights about a third as many
     as a heavy one's, but falls every turn; alone against a brig or frigate she wins about 1 in 10 with it (undecided 1 in 6) and 1 in 7 with a heavy (84 duels each). At 200 units about 19% of shells hit a frigate at once, 28% after she's lain still two
     turns and 42% after four, much the same whether he lies still or holds a course at 18; learning his range shell by
     shell brings a stopped one to about 55%. A shell on a frigate kills about 5 and lights about 15 squares; one is nearly
     always put out, two burn about a fifth of her deck and three a third. Alone she loses about 8 or 9 in 10 to a brig or
     frigate; with a frigate against a frigate and brig she wins about 1 decided battle in 4, throwing about 7 shells;
   * the AI grapples only with a big lead in hands (it doesn't steer for it), so few AI battles end in a boarding
     (about 40 grapples in 100 AI battles, with the longer battles and the irons reaching 20 units; about 5 before).
     A boarding of a full crew defending against an equal one fails: repellers stand where they are, on their own
     deck with their captain alive, fight at ×1.1 and shoot the boarders as they come (40 boarding 40: never carried
     in 40 tries, the boarders losing about 31 men to 12). Every fight is one on one, so numbers don't swamp the
     defender's edge. 40 against 25 carries her about half the time, in about 8 turns; 40 against 20 about 8 times
     in 10 (before repellers held their places, about 7 in 10 and nearly always); a fight lasts 3–4.5 s;
   * the less martial ships (AI against AI, running for the map's edge, about three times as far off as the old
     escape zones lay): a rowing boat, trawler or fluyt never wins against a man-of-war, but a rowing boat gets clear
     away from a gunboat 9 times in 10 (a sloop always catches her, in about 10 turns), a trawler from a gunboat about
     half the time, a sloop 1 in 3 and a frigate 1 in 4 (30 duels each), and a fluyt from a sloop always and from a
     frigate 9 times in 10 (with the old escape zones the frigate ran her down, in about 40 turns); a gunboat can't
     catch a fluyt. A whaler (20 duels each) gets clear away from
     a frigate 13 times, a brig 16, a sloop 19 and a gunboat 15, and hardly ever wins. A frigate laid alongside a neutral one, irons and boarders ordered,
     has her 28 hands in two turns. Two peaceable ships never fight, so such a battle is never decided;
   * among a sea of islands (frigates, AI against AI, a chart a battle): a duel lasts about 25 turns, against about 26
     on open sea (in that harness) and 26 by one island, and about 1 in 18 is still undecided after 60 turns, as on
     open sea (1 in 14 there: two battered ships out of range). Before the way round (`navigate.js`) it was 29 turns
     and 1 in 6, both ships whole with an island between them, or one lying stopped with her head to the land. Eight a
     side, about 40–50 turns (60, all undecided, before). Planning a turn for 16 ships among islands costs no more
     than before (a field is about 4 ms on a desktop). No ship stays wedged, a ship strikes the shore only now and
     then, and a sim step costs no more. With the shallows, which keep a deep ship further off (her own fields by
     draught), about the same (25–28 turns, 1 in 15 to 20 undecided); the AI takes the ground in about 1 duel in 30
     and never settles, and a sim step costs about 5% more among islands (nothing on open sea, where a seeded run is
     unchanged). With shoals all over every map and more islands, duels last about as long (17–25 turns between
     frigates, 25–30 between ships of the line) and are undecided about as often as in deep water (about 1 in 12); the
     AI grounds in about 1 duel in 60, and a plan costs it about twice what it does with fewer shoals (12 ms a ship at most on
     average). On the Shoals map, with a shoal between the zones, about 1 frigate duel in 6 is undecided after 60 turns
     (1 in 10 in deep water in the same harness), battered ships still at it, none lying idle;
   * off the Barbary Coast (frigates, AI against AI, a chart a battle): about 27 turns (20 to 36 in lots of 14), about 1 in 11 undecided after 60, neither
     side favoured, a ship aground in about 1 duel in 16 and none ashore on rock; planning and a sim step cost what they do among islands;
   * fire (frigate as built, no enemy): 40 hands put out one burning square in under a turn, three in about 2 and six in
     about 5 (losing 15% of the deck); 20 hands against three take 9 and lose about 30%; 12 against three lose about 70%, and
     8 blow up about 1 time in 3. Ten carpenters relay about 3 squares a second. Ordered burnt, every
     armed hull blows up, about 9 times in 10 in the third turn and nearly always by the fifth (waterlogged, always in the third), with about 96% of her people alive at the end of the first
     and 70% at the end of the second; a rowing boat or trawler sinks in 5 to 9. In 9 to 18 s the flames reach
     about half as far again down the wind as up it, and burn no more for it. A frigate blowing up 2 units off
     another starts about 18 fires (a sloop as many), kills about 23 (9 of them by the blast itself) and strikes as a ram of 0.6; at 15 units about 12 fires (a sloop 10)
     and 4 killed, at 35 about 4 (a sloop 2); past 60, none;
   * one ship ordered to grapple, the irons reaching 20 units (`GRAPPLE.reach`) at up to 20 a second
     (`maxRelSpeed`): on parallel courses they grapple every time across a gap of up to about 18 (thrown about a
     unit inside it); passing head to head at 8 each (16 a second), every time, at about 20; at 12 each (24 a
     second), never. Hauled in at 4 a second, a 20-unit grapple takes about two turns before men can cross.

   If a change moves these a lot, say so and retune deliberately.
2. **The real page in a browser.** Playwright and Chromium are available. Launch with
   the default `chromium.launch()`. The game object is
   `window.shipshape` (`player`, `enemy`, `phase`, `turn`, `beginPlanning()`, …), so a script can place the ships and
   set orders before pressing **Set Sail** (`#btn-go`). Start a battle with `#btn-start`, `[data-mode=custom]`, then on the battle settings
   screen `#btn-play1` or `#btn-play2` (the last chosen is kept) and `.btn.sail`; open a ship's plan with
   `.card.player` / `.card.enemy`, and screenshot `#deck-panel`. Watch for `pageerror`s. To test pinch and pan,
   dispatch `PointerEvent`s with `pointerType: 'touch'` and two `pointerId`s on `#scene`.
   * Headless rendering is slow: a screenshot can take over a second of game time, so short animations are gone
     by the time it's taken. To freeze the game, wrap `shipshape.frame` with a time scale
     (`const f = g.frame.bind(g); g.frame = (dt) => f(dt * window.__ts)`), set `__ts = 0`, and advance by hand.
   * Check both a desktop viewport and a phone (390×664, and 360×640 for the bottom row of buttons).

Run `node --input-type=module --check < js/<file>.js` after editing a module; a syntax error otherwise only shows up as a blank page. (Plain `node --check js/<file>.js` lets some through, such as a name both imported and declared.)

## Conventions

* Small, focused commits, with a message that says what changed for the player and why.
* Keep the UI's colour language: port red (`--port`), starboard green (`--starboard`), the player red
  (`--player`), the enemy blue (`--enemy`; their flags' colours, the owner's: a red ensign with St George's cross for the English, a blue one with the tricolour for the French) and gold (`--gold`) for warnings and highlights.
* Prefer extending what's there (an existing panel, event, helper or config block) over parallel new structures.
