# Building ports: the harbour-master's guide

For an agent adding a real harbour to the game, or changing the one we have. **Tripoli was the first built**, so most of what's here is what it taught, much of it by going wrong first; **Malta is the second**, **Gibraltar the third**, the first the player holds in the campaign, **Toulon the fourth**, the last battle of it, and **the Sublime Porte the fifth**, a place to visit more than one to fight for. Read `CLAUDE.md`, then this. A port is a map, so
`GUIDES/map-types.md` holds for it too (its trials above all), and its guns are batteries, for which see `GUIDES/battery-types.md`. `PLANS/heights.md` says why raised ground is as it is, and `TERRAIN.md` how land is drawn.

1. How a port is made, and which file decides what
2. What to settle with the owner first
3. Building it, step by step
4. Its defences
5. Its forts, and the ways men go between them
6. How it looks
7. Traps: what went wrong at Tripoli, Malta, Gibraltar and Toulon
8. What Malta settled, and what the next port will still run into
9. The trials
10. Decisions taken and ideas dropped, so they aren't proposed again without new reason

**If you read nothing else:** get the guns right before you draw a house; prove every claim about them with `port-check`, never by eye; make each battery part of something, and its height plain to see; and show the owner a close picture of each new thing before you build it in.

---

## 1. How a port is made

A **port** (`ports.js`, a map with a `port` in `MAPS`) is a real harbour, the same whatever the chart's number, which only strews its scrub. **No picture of it is stored, old or new**: only a few hundred points, about 2 KB, from which the rules and the painter both work. What another port of the same country costs is its points.

| What | Where |
| --- | --- |
| The harbour itself: shore, banks, rocks, posts, moorings, town plan | its entry in `PORTS` (`ports.js`), in the pixels of the old plate |
| How high every point stands, for hulls and for paint | `PortLie` (`ports.js`), read by the ordinary `Survey` and `Island` (`chart.js`) |
| Raised ground: bluffs, and the forts built up | `bluffs.js` (`Bluff`, `Plinth`), numbers in `RAISED`; painted by `bluffArt.js` and `masonry.js` |
| Its batteries, and their guns and hands | `garrison` in its `PORTS` entry, one to each of its `posts` in the same order. Whoever holds it always has them: `garrisonOf` gives them to its place in `PLACES` (`campaign.js`), and `garrisoned` (`fleet.js`) to a custom battle |
| The town | `town.js` (the rules), `barbary.js` (the style), `townArt.js` (the painter), `townsfolk.js` (the people), `roads.js` |
| Its place in the lists | `MAPS` (`atlas.js`, with a new `figure`, added last), `LANDS` (`muster.js`), `KINDS` (`chart.js`), the place's `map` (`campaign.js`) |

---

## 2. Before you start

Ask the owner for whatever the request leaves out, with a suggestion for each, and few at a time:

* **Which plate**, and how much of the country round it is wanted. Show the trace laid over the plate.
* **Who holds it.** In a custom battle, either side, as the player chooses; in the campaign the French, but at Gibraltar (section 8).
* **How many batteries, where, and how strong.** Bring the figures from `port-check`, not a guess.
* **Whether any way in is to be left open.** The owner wants none by oversight; one may be `left` on purpose.
* **The town's style, and one great thing to know it by.** Two styles drawn close up, side by side, settled Tripoli's at once.
* **What stands high**, and how high: ground level, elevated or high.

**Don't ask these; take them as settled** unless the owner says otherwise:

* **Its batteries are stone.** (Malta's timber was asked for.)
* **They're a mix of pointed and straight** (section 4 says which goes where).
* **The campaign fights in it, if the place is on the campaign's map**: give its entry in `PLACES` its `map` and its `garrisonOf` (`campaign.js`), and run `campaign-check`. Only the Armament is still met at sea off it, but at a port he holds himself.

---

## 3. Building it, step by step

1. **Find a plan of it.** Joseph Roux's *Recueil des principaux plans des ports et des rades de la Mer Méditerranée* (1764, and enlarged after) has most of the campaign's, in
   the David Rumsey collection: Gibraltar is plate 2, Mahon 10, Barcelona 12, Toulon 23, Genoa 28, Naples 34, Tripoli 55, Malta 56, Venice 64, the Dardanelles 98. They give soundings, shoals (dotted), rocks,
   forts and batteries. Many have north down or to one side: turn it up first. Trace the geography; never put the picture in the game or the repository.
   The plate's year is the port's year: leave out every fort, spire and mole built since, whatever a modern map shows. (Unless it's no harbour without them: ask the owner. Gibraltar has its later moles.)
2. **Trace it** into `PORTS` in the plate's own pixels: `land`, `rock` (cliffs, islets), `banks` with a depth each (by whose keel should float there, not by the plate's feet), `skerries`, `awash`, `palms`, and `bluffs` for ground a battery should stand high on (the points of its edge, each with its height, 9 units a level, 0 at both ends, the low ground on its left hand; its face must lie on dry land, 12 units or more from the water a hull can float in). `plan`
   sets its scale: choose it so the whole of the fighting ground lies on the map with sea room for a fleet to come in by, and no way in is narrower than a ship of the line is long.
   **Turn it to true north, take out the small inlets and settle the scale now** (section 8), before anything's placed on it: the shore moves under whatever stands there. At Malta all three came after a first trace, and it was done again.
   **Its shoals and rocks matter as much as its shore: draw the key ones on every way in** (the owner's rule). They're what make a captain feel his way in, and they keep his ships where the guns can reach them; without them, a harbour is
   only open water between forts. A plate often leaves them out (Roux has nothing outside Malta's mouth, and Kauffer's Constantinople has no soundings at all), so look in the sailing directions and pilots' books too, most of them on archive.org: Purdy's *New Sailing Directions for the Mediterranean* (1826), the *Mediterranean Pilot*, the *Black Sea Pilot*. Then:
   * **Draw the ones that turn a ship aside**: a spit off a point, a reef that narrows the mouth, a bank across the straight way in, a flat along the shore. Leave out any that every ship floats over, and any off the map.
   * **Roughly will do.** Five to eight points for each, about the right size, shape and place, and one or two rocks (`awash`) to stand for many. That costs next to nothing: 3 to 5 shoals added to each of the four later ports came to between 0.1 and 0.8 MB a map.
   * **Leave a channel the computer's captains will use**: about 85 units of deep water between any two shoals, or a shoal and the shore, as they keep `NAV.room` (36) off both. Less looks passable, and a player can get through, but no frigate of theirs will ever come in; `chart-check` says so ("no way to the enemy for a deep ship"), and `port-check` doesn't. If the true places leave too little, shift or trim a shoal, or leave out the least of them.
   * **A famous one that lies off the map may be brought in nearer if the owner says so**, with a comment to say it's a liberty (Gibraltar's Pearl Rock, and the rocks off Isla Verde).
3. **Set its forces' places**: `posts` for batteries, each `[x, y, heading, fort]` on the plate (on the beach, about 15 to 20 units in from the water, so boats can land men to storm them). The `fort` is what it's the front of (section 5): `high`, how far it's built up (9, elevated; left out, it stands on the ground as it lies), in which case it may stand in shoal water too; `shape`, `'point'` for a bastion; `of`, the ramp of its stone (`'stone'` for a red castle's own; the default is pale); `gate: 'right'` or `'left'` for a way out at its side; `wings`, lines of parapet that carry a ground-level battery's walls on along the quay it's built into (section 5); and `way`, the path from there. Then `moorings`, `traders`, `road` (the middle of the anchorage), `inner` (the water inside the port), and `enter`, the side the attacker comes in by, and where along the front of his zone his ships are laid to begin with (`along`, the middle of them, and `width`).
   How much of it is land costs nothing, but how much is charted does: a port's chart stops a little to seaward of its outermost bank and of the last of its shore on the map (`seaward`), so lay the harbour well down the map, away from the side he comes in by (Tripoli, before it had a town: 25.5 MB, against 30.4 charted whole).
4. **Plan it as its defender would** (section 4): more than one way in, so the attacker has a choice of dangers, and never one that's free.
5. **Prove it**: lay the chart over the plate and compare; `chart-check`, `surf-check`, `map-weight` and `map-snap` all take it by its name; `port-check` for its defences; and see that a boat can land for every post, and that there's a way up to it on foot (`port-check` says where, and by what points; the owner's rule is that there's always one, however far round, and to be seen by eye). A quay or a mole is got up only by its `stairs`: give each stretch of them one, down to water a boat can lie in.
6. **Dress it**: its town, quays and people (section 6).

**Do it in that order, and have the guns settled before the town.** At Tripoli the town came first as a sample and the defences were then done three times over; each time a battery moved, the quay, the castle and the roads by it had to move too. Lay out each battery together with what it's joined to and its people's way out.

---

## 4. Its defences

**The rules** (the owner's, all of them; `port-check` holds a port to each):

1. **No battery has its back to the open sea**, whoever's guns are there to help it: not a drop of it within gunshot for 45° either side of straight behind, unless nothing can float there. Behind it should be the town, a quay, the desert, or the water inside the port (`inner`), that none comes to but past the guns.
2. **Each covers the next.** Of the water a ship would lie in to attack one, within 80 units of it, another battery's guns bear on at least half. So none can be dealt with alone.
3. **None stands by itself in the sea** with a path to nowhere. A battery's way out ends on dry land.
4. **Every way in comes under the guns**, and the anchorage lies under those of two batteries or more, or else the way to it costs about three turns under fire.

**How to place them so.** What went before was six batteries spread over the whole bay, two on the reef and one on the great shoal, to stretch the guns over every way in: all six had bare backs, and none could help another. What works is the other way about: **draw them in round what's worth guarding, and let the road be the water before it**, not the whole bay.

* **Make a chain along the shore**, each 100 to 150 units from the next (one built up a level reaches 160), all facing the anchorage, with land behind. Tripoli's runs down the mole, past the castle to the beach.
* **The ends of a chain are its weak places**, as nothing covers them from beyond. Shut each with something no ship can pass: Tripoli's south end is dry land, and its north end the broken reef its plate shows under the town wall, charted too shoal for a gunboat (`deep: 0.02`). Look for such a thing on the plate before adding a battery.
* **A pointed battery suits a chain**, as its two sides sweep 140° between them and so look along the shore to its neighbours. A straight one throws all its guns at one mark, but bears only 45° either side of straight before it, and so helps nobody but one it looks at.
* **Mix the two** (the owner's: it gives a captain something to choose between). A straight battery is best **across water from another**, each looking at the ground before the other; the owner wants a harbour's mouth held by pointed ones. In the middle of a chain it leaves the next one with no help: at Malta every post was tried straight, and `port-check` turned down the first three. His ships can lie off the flank of one and not be touched, and not off a pointed one.
* **Two alone should cross their fire**: the English fort's two, 74 units apart, each point across the other's front.
* **Search for the places, don't guess at them.** Six batteries, each with a few places and headings that would suit it, are too many to try by hand, and moving one spoils another. List those places and headings; work out once for each what water its guns bear on (`under` in `port-check`); then try every
  set of them against the rules above, which is only adding up, and keep the best. Malta's took three seconds. Ask also for clear ground between any two forts (about 40 pixels of its plate, 60 units): the best set by the guns alone had two standing in one another. Then prove the winner with `port-check` itself.
* **Turn them to the masonry last**: at Tripoli anything within 10° or so did as well, so each lies square to the mole, the castle wall or the shore.

So taking a port is a choice of which battery to deal with first, and how: with guns, by a landing behind it, or by running past. It must never be past winning.

`node lab/port-check.mjs <port> --map` proves it, by the game's own arcs, reach (each battery's by the height of its ground) and depths: how long each class of ship is under fire by her cheapest way in, what silencing each battery opens, and a plan of it all. Try other
batteries with `--forts=` and another reach with `--reach=` before you change anything.

* **Reach and place count for more than guns.** A gun reaches 125 units and a bay may be five times that across, so don't try to shut the bay.
* **Every class of ship has her own ways in.** A gunboat crosses flats no frigate can, so guard those too, or let them be long and leave her little to do once she's in.
* **Never set a battery on a rock, or behind one.** The rock stands higher than its muzzles, so its captain sees no mark and it never fires. It looks perfect on a plan; the check says so ("the land hides...").
* **A bastion bears nearly all round its front, but not close under its point** (`GUIDES/battery-types.md`), so a way in that hugs one is half free: have another battery look at that water.
* **Give it hands enough to hold** against a landing: Tripoli's six have 24 each, four a gun. Whether that's right is to be judged by playing it, not by trials.
* **The check knows only where the guns bear**, not how hard they hit, nor ships in the port or men in boats. Play in it before you call it done.

**Tripoli has six**, each a post in `ports.js` (`posts`, in the order of `garrison`). What each stands on and has at its back is what makes it one of a set:

| | Where, on the plate | Built on, facing | At its back, and its way out |
| --- | --- | --- | --- |
| 1 Mole Battery | the mole's head, 322,407 | a platform a level up (`high: 9`), north-east | the paved quay, to the town |
| 2 Lantern Battery | the mole's end, 354,468 | the same, north-east | back along the mole |
| 3 Castle Battery | under the castle, 337,562 | the same, in the castle's red, east | round the castle's foot to the road |
| 4 Beach Battery | the beach south of it, 334,626 | the same, in pale stone, a little north of east | a gate and a path inland |
| 5 English Fort | the point across the bay, 796,572 | a bluff two levels up, north, over the bay's mouth | down the slope behind |
| 6 English Redoubt | beside it, 842,576 | the same, turned west of north, across the first one's front | the same |

Each has six guns, three to a side, and 24 hands. No sea lies behind any of them, and a neighbour covers 72% or more of the water about each. A ship of any size is under fire for 1.1 turns by the quickest way to the
road, and then lies in it. A gunboat used to be able to reach it untouched over the reef, left so on purpose; now she gets into the bay that way, but not to the anchorage.

**Malta has six** too, four pointed and two straight, all built up a level, with the same guns and hands, but of **timber and earth** (`wall: 'wood'` in its `garrison`; the owner's choice, as every road to the Rock goes by Malta): round shot smashes through them and soon has them down, and they burn. Only the battery is wooden: the fort behind is stone, and the two go well together. True north is at the top of the map, so the harbour opens to the north-east:

| | Where, on the plate | Shape | Watches |
| --- | --- | --- | --- |
| 1 Fort St Elmo, 2 St Elmo Bastion | the point the city stands on, 804,350 and 844,353 | pointed | both harbours' mouths, and the sea before them |
| 3 Ricasoli Point, 4 Fort Ricasoli | the point across from it, 966,345 and 1022,357 | pointed | the mouth from the other side, and the coast beyond |
| 5 Fort St Angelo | the tip of Birgu, 968,566 | straight | the anchorage |
| 6 Barrakka Battery | under Valletta's wall, 866,575 | straight | the anchorage, across from it |

Another covers 58% or more of the water about each, and a frigate is under fire for 3.5 turns by the quickest way to the road, where two bear on her. Fort Tigné isn't there: it was built in 1793, and nobody could walk from it to any other. So Marsamxett, the western harbour, has only
St Elmo's guns at its mouth and none within.

**Gibraltar has six**, six guns and 24 hands each, in stone, every one with a **furnace** for hot shot (the owner's choice), about where the real ones stood in the siege (Faden's plan of 1783). They're one long chain facing west, on the moles and down the town's front:

| | Where, on the plate | Shape | Stands on |
| --- | --- | --- | --- |
| 1 Devil's Tongue | 1438,1449 | pointed | the head of the North Mole's elbow, beside the northern way in |
| 2 Orange Bastion | 1514,1464 | straight | the Line Wall |
| 3 King's Bastion, 4 South Bastion | 1514,1512 and 1514,1583 | pointed | the same |
| 5 Mole Head Battery | 1463,1665 | pointed | the South Mole near its head, beside the southern way in |
| 6 New Mole Fort | 1511,1727 | pointed | the dockyard's sea wall, where the New Mole had its fort |

All are built up a level. Another covers 78% or more of the water about each but the Devil's Tongue, furthest out, with 59%. A frigate is under fire for 2.3 turns by the quickest way to the road, and then lies in it under two of them. It had eight at first: the owner took out the two straight ones to the south
(Jumper's Bastion, Windmill Hill) as doing nothing for its defence, and the one at Rosia, left with no other to cover it, came into the dockyard's wall.

**They're part of the harbour's own walls** (the owner's; Tripoli's are the model). At first each stood on the quay as if set down there. Now the Line Wall runs from the back corner of one to the next, and a mole's parapet into its fort, in the same stone at the same height, with their fronts standing out into the water: `sheer` on the post, and
`seawalls` ended inside the fort, not short of it.

**Its three moles are of a later day**, the one thing in any port that is. The bay had only the stump of an Old Mole and a New in 1783, and drawn so the owner saw "just a coastline with batteries on it". The North Mole with its elbow, the Detached Mole and the South Mole, finished in the 1900s, are what anyone knows Gibraltar's harbour by, so they're there (traced from the air), with the two moles' forts moved out to their heads. The two ways in are about 80 units wide: any narrower, and the computer's captains (`NAV.room`) won't try them.

**Toulon has eight**, six guns and 24 hands each, in stone, where batteries stood in the siege of 1793, or near it. Three have a furnace, those at the narrows (the owner's choice):

| | Where, on the plate | Shape | Stands on |
| --- | --- | --- | --- |
| 1 Fort Saint-Louis | 1130,652 | pointed | a point of the outer road |
| 2 La Croupe Battery | 1004,672 | pointed | the south shore of the town's own headland |
| 3 Grosse Tour (furnace) | 907,735 | pointed | the end of that headland, before the old round tower: the north side of the narrows |
| 4 Fort l'Éguillette (furnace) | 775,869 | pointed | the south side of them |
| 5 New Basin Battery, 6 Old Basin Battery | 957,452 and 1049,447 | pointed | the head of the mole between the basins, and of the jetty: at ground level, and part of them |
| 7 Fort Lamalgue | 1270,560 | straight | a bluff over Saint-Louis (18 units) |
| 8 Fort Balaguier (furnace) | 814,962 | straight | the tip of the point south of l'Éguillette, looking just north of east |

Five are built up a level; Lamalgue is on its bluff, and the two at the basins are at ground level (the owner's), so a ship can lie alongside, grapple and board them. Another covers 54% or more of the water about each, and a frigate is under fire for 3.7 turns by the quickest way to the road, more than at any port before it, though only a tenth of her water lies under guns. The narrows are what hold it: silence the Grosse Tour or l'Éguillette and she's under fire for 2.7.
Balaguier looked south-east at first, and no ship coming in passed under its guns. Turning it wasn't enough, as the channel lay just past its reach, so it was moved to the tip of its point as well. Its one weakness is the little bay to the south, which no guns bear on (`bare`: `port-check` lets it pass). Two of them stand on the
south shore, which is a long way round by land from the other six: they can send men only to each other. Ordered blown up, all 24 get clear of seven of them, and about 22 of the Old Basin's (a dozen tries each).

**The Sublime Porte has five, and isn't a port to keep ships out** (the owner's: "not intended to be a proper fighting map, rather an interesting place to visit"). They stand where Kauffer's plan has guns, or the Turks had them, six guns and 24 hands each, in stone:

| | Where, on the plate | Shape | Stands on |
| --- | --- | --- | --- |
| 1 Seraglio Point (built up, a furnace) | 924,531 | pointed | the tip of the point, between the Horn and the Bosphorus |
| 2 Cannon Gate | 962,612 | straight | the beach under the palace wall, looking across to Scutari |
| 3 Tophana | 884,363 | straight | the quay of the cannon foundry |
| 4 Galata (built up) | 815,448 | straight | the corner of Galata's walls, at the mouth of the Horn |
| 5 Scutari | 1158,398 | pointed | the Asian cape, by the Maiden's Tower |

They cross their fire at the mouth of the Golden Horn and nowhere else, so all of the Marmara, and most of the Bosphorus, is clear of them. What `port-check` would call faults anywhere else are marked as meant: every draught `left` a way in, all five `bare`, and Scutari `apart`, as it's in Asia and can send men to nobody. Take none of this for a pattern: any port to be fought for goes by section 4.

* **Height and reach go together.** Raise any battery with rocks or houses about it a level (9), which gives it the longer reach (160) as well as the view.
* **More guns don't close a gap, they only punish.** `port-check` gives the same turns under fire for four guns as for eight. What they change is the harm done (section 8 of the battery guide).
* **After moving a post, or raising one, do all of it again**: `port-check` (its way up on foot, and to the others, too), a boat landed by it, `town-check` for its way out.

---

## 5. Its forts

A battery set down by itself on a platform looked like a toy left on the shore, and the owner turned it down. **Each is the front of a fort** (`Plinth`, `bluffs.js`; its measures `RAISED.fort`; painted by `masonry.js`): the battery's own wall, carried on round a yard in the same courses, stone and height, with a low kerb across the back. It's only for the look of it, but
for the ground raised under it. The battery works, fights and falls as it does anywhere.

* **It must fill its front.** Four guns in a front 44 units long looked lost; there's room for eight in a row, or six about a point (`line`, `point`), as all Tripoli's are. Nobody can bring any other battery to it: whoever holds the port has its `garrison`, no more and no less.
* **It's built into whatever it's part of** (the owner's): a mole, a town, its walls or another fort. It must look as if the same masons raised both, never like a battery set down on something that was there before. That holds for one at ground level and one that's built up alike:

  | Part of | How it's built in |
  | --- | --- |
  | A mole or quay | It *is* the end or the corner of it: shape the quay's own ring to the battery's front, in the same stone and paving, `sheer`, with no strip of quay left outside its walls (only the low kerb across its back marks it off from the rest). At ground level its `wings` carry its parapet on along the quay's edge |
  | Town walls | A bastion of them: the `seawalls` or town walls run right into its sides, in the same stone, with no gap or overlap where they meet |
  | A town | It closes the end of a street or a quay, its yard paved as they are and its gate opening on to them, not on to the back of a house |
  | A castle or older fort | An outwork of it: built against its walls and in its stone (`of`), as Tripoli's castle battery is in red |
  | Nothing: open shore | The front of a fort of its own, with boulders at its foot where the ground about it is low |

  Settle this as the battery is placed, for its post, the quay's ring and the walls have to be drawn together. Toulon's two at the basins were first set on top of moles already drawn, and the owner sent them back.
* **How high it stands must be plain at a glance** (the owner's), whether the height comes from the battery's own walls or it has none, as a ship can grapple and board one at ground level and never one that's built up. Where a bluff does the raising, the cliff shows it; where the battery is what's raised, the battery must:

  | | Built up (`high` in its post) | At ground level |
  | --- | --- | --- |
  | Its walls | A great face of wall below the parapet, with a pale moulding round it (`RAISED.footing`, `CORDON` in `masonry.js`) | Only its parapet, flush with the quay or ground |
  | Its shadow | Nearly twice as long as anything else's, over beach, quay and sea (`RAISED.shade`) | Short, but always there, just past the quay's edge (`RAISED.low`): with none it looked flat |
  | Its gate | A ramp down | A short flight of steps (`Plinth.onSteps`), or straight on along the paving where it's part of a mole or quay (`wings`) |
  | Irons and boarders | Can't reach it: men must land and storm it | Can, from a ship alongside |

  Both shadows are `Plinth.shades`. Never give a low one a face or a long shadow, nor a high one less, and look at the two in one picture, close to and from far out, to see they can't be taken for each other. The Grapple button leaves out those that stand too high (`steepTo`), and a tap on one says why.
* **The rules know one at ground level is part of its quay**: the quay it holds isn't in the way of its own guns (`Island.top`), and nobody walks through a wing (`footing`).
* **How its people get in and out is plain to see** (the owner's): look at every battery's gate close up, and see there's a ramp, steps or open paving at it, with nothing growing, standing or built across it. The Cannon Gate at the Porte had only a gap in its wall, and it looked shut in.
* **One by a town's or a castle's wall is part of that wall** (the owner's, at the Seraglio): the ring of wall runs right into the fort's sides, with a tower of the wall's own (`towers`) at each join, and the fort is in the wall's stone (`of`, `banded`; `floor` for its paving, if that's another).
* **It has a way out on foot** (the owner's): a gate, a ramp down if it's built up, and a path (`way`), clear of the blast (48 units), over dry ground and through nobody's wall. Its people run down it when it's ordered blown up. `town-check` proves each one. Their train burns longer than any other battery's (`FORT.train`), as they've further to run. At Tripoli all 24 get clear of four of the six, about 22 of the castle's and 20 of the Lantern Battery's, whose way doubles back along the mole.
* See them with `node lab/snap.cjs "town.html?at=354,468,2;334,562,2" <file.png> 1980` (points of the plate, and how many pixels of the screen to one of art; `&guns=4` for another number of guns).

* **`seat` sets the battery where its walls meet the fort's front**, so it stands a few units forward of its post. Anything that places one by hand (a bench, a test, a viewer) must do the same, and set `ship.grounds` to the land, or it's drawn in its own grey stone in the wrong place.

**The ways men go**, on foot, are part of placing a battery (the owner's rules):

* Every battery can be **reached on foot from the water**, however far round. That's how it's stormed, and how men who came off a ship go back to her.
* Its people may be sent **only to batteries they can walk to**. So the paths decide which can help which: two on one shore are a garrison between them, one cut off is alone.
* **The way must be plain to the eye.** Nobody goes through a wall that's drawn, up a cliff, through a house or over a rock, and what looks like a path is one.

*What the player sees, and so what to draw:*

* From the water: a **beach** to wade up, or a **flight of steps** down the side of a quay or mole (`stairs` in the town's plan). They're the only ways up, so give each stretch of masonry one, with water at its foot a boat can lie in.
* From there: open sand, a paved **quay**, a **street** or the market, in by a **gate**. The town's walls, its castle and its blocks of houses are shut. A town between two batteries needs a gate on the side of each, and a street between.
* To the battery: the **trodden path** and the **ramp** up through the gate of its fort (`way`), to the open back.
* Sent from one battery to another, they go in a file two abreast, and while the order waits a dashed line shows the very path. At Tripoli the mole's two are 10 turns apart, the castle's and the beach's 10, the English pair 7; from the mole to the castle, by the quay, the sea gate, the main street and out by the south gate, 38; and round the bay to the English fort about 100, which nobody
  will wait for. **Put batteries meant to help each other within ten turns' walk** (about 150 units).

*In the code* (`afoot.js`, rules only):

| | |
| --- | --- |
| `footing(survey, x, y)` | How high a man stands at a point, or null where he can't. It asks the works (yards and ramps, `Plinth`), the town (streets, market, gates and quays), the rock, the bluffs and the chart, in that order. **Anything new that's built must be known to it** |
| `Ground` | Squares 1.5 units across, spread over from one battery's back (`spread`, the quickest way to every square), and the way read off them and cut straight where it can be (`run`). No step up or down of more than 1.6 units, nor steeper than a ramp |
| `Approach` | One for each battery, 170 units about it: by land from its back, then by water from every shore that reaches. `by(at)` is the way for a boat at a point: her `course`, where she lands, and the `path` up |
| `walk(from, to)` | The `path` by land from one battery to another and the `seconds` it takes, or null. One `Field` serves all of a battle's batteries, looked at only as far as it's walked: 0.05 to 0.2 s for each battery first asked about, and kept |
| `walkTo(fort, at)` | The same from wherever a man is ashore: a party that's lost its goal turns back by it |
| `boarding.js` | `maySendTo` (who may go where), `#march` and `#marching` (the walk), `#wayIn` (the boat's end of it) |

It needs `combat.land` and `combat.standOn(ships)`, which give each battery the ground it stands on and the list of the others (`posts`).

`node lab/port-check.mjs` prints both, by points of the plate and in turns, and complains of a battery with no way up from the water or no other it can walk to. After moving a post, a gate, a wall or a street, run it again and follow each path on a picture of the place.

---

## 6. How it looks

**Every town is drawn as that town was** (the owner's). Its kinds of building, their shapes and their colours must be its own: its country's, its faith's and its century's. Nothing already in the game is a safe place to start from, and it may all want working out afresh.
Malta was first drawn by altering Tripoli's: round domes, low cubes about courts, battlements, striped awnings, men in turbans, all in honey stone. It was a Barbary town still, and wrong: Valletta was a Christian city of the baroque. Changing the colours doesn't change the country. So before drawing:

1. **Find out what it looked like from above** in the year of its plate: old views and plans of it, travellers' accounts, and the town today where it's little changed (Valletta's houses are; look out for what came later, as its great spire of 1844 and dome of 1958 did).
2. **Write down, for this town alone**: how its streets lie (straight, winding, stepped); how high its houses are, and how they meet the street; their roofs (flat slabs, tiles, lead, domes) and the colour of each; walls, washed or bare, and what of; windows, balconies and shutters; what its people pray in, and how that's shaped
   and topped; its palaces, inns, markets, fountains and squares; its walls and gates, whether medieval with battlements or bastions cut for guns; its windmills, arsenals and lighthouses; and what its people wear.
3. **List what in the game's towns would be wrong there**, and make new ones. Only sums and small things are to be shared (`box`, `ball`, `joint`, `foot`, a lantern).
4. **Mind what isn't in the town's own file**: the guardhouse in each fort (`lodge` of a post), the people (`townsfolk.js`), the fronts of houses (`look`, in `townArt.js`) and the colour of the paving.

**The owner has passed the look of Tripoli: a white town under a red castle.** Look at it before you draw anything (`node lab/snap.cjs town.html <file.png> 1320`, or `"town.html?night=1"`): a new port should look as if the same hand drew it, by its scale, its light and its neatness, not by its buildings. The first
drawing was liked but thought plain; this is the second. Its colours are a style (`STYLES`), so another port may have its own; the owner turned down bare honey stone for Tripoli.

**What it's made of.** No picture is stored. One function, `standing(x, y)`, says what stands at a point of the world: how high (`h`), of what (`m`), how pale (`tone`). One painter turns that into pixels, faces, shadows and where people may walk. So:

| Layer | Whose | Where |
| --- | --- | --- |
| **The plan** | Each port's own, traced off its plate | `town` in `ports.js`: `walls`, `castle`, `mole`, `mosques`, `yard`, `quay`, `quays`, `seawall`, `streets`, `market`, `gates`, `roads`, and `lanes`, the way they lie |
| **What the rules know of it** | Shared by every port | `town.js` (`Town`): how high it stands, for shot and hulls, and the ground raised under it |
| **The style** | A country's, or one town's alone | `barbary.js` (`townOf(plan)`): its houses, great buildings, roofs, colours and cloths; `townsfolk.js`, its people |
| **The painter** | Shared by every port | `townArt.js` (`paintTown`, `TownPicture`), `townWorker.js`, `masonry.js` (the forts), `roads.js`: the light, the tilt, shadows, brick courses, doors |

A second style is a file beside `barbary.js` that answers `townOf` alike; the painter must then be told which a port wants.

**How it's drawn**

* **Tilted as trees are, never in perspective**: a thing's top is moved up the picture by its height × `ISO` (0.35), its south face shows below, and its shadow falls down and to the right by `CAST`, both as `land.js` has them. No other face is ever seen.
* **To the scale of a sailor**, who is 8 pixels of art high, 1.5 units. Houses stand 2.8 to 9 units, the town wall 5.8, its towers 7.8, a castle 8.4 to 10.6, a minaret 16; a mole lies 1.7 above the sea. Lanes are about 2 units wide, a house 6 to 10 across. A frigate is 34 long:
  a house as big as one is wrong.
* **Three tones to a building**: a pale rim round the roof, the roof a tone darker, the south face darker again. That, and the shadow, are what make it stand up. No outlines.
* **A face is lit by the way it looks**: the west side of a house, a tower or a bastion paler, the east side darker (`looks`). With every face one tone, walls at a slant look like folded paper. What's round (a dome, a vault, a boulder) goes by how squarely it faces the sun, upper left (`sunOn`).
* **Heights must differ, and plainly**: a house of one storey beside one of two, an upper room, a vault, a dome. All of a height, a town reads as paving.
* **Paint a face to its very foot.** A row short, and whatever lies behind shows through all along it: the owner saw the sea behind the castle's walls. `node lab/town-check.mjs` proves there's none of it.
* **Colours from the ramps of the land it stands on**, so town and shore belong together, with lanes of the bare ground. One great thing may have a colour of its own (Tripoli's red castle). Other strong colour only in small things: an awning, a tiled dome, a rug on a roof, a garden.
* **Things upright are stamped**, not built up from the ground: palms, cypresses, a flag (`planted`), each over what's behind its foot.
* **Small things on a face, and few**: a window or a door here and there by `hash`, courses in the stone of walls and quays, merlons along a rampart.

**How it's laid out**

* **Blocks of houses shoulder to shoulder, with crooked lanes between.** Bend the grid with a slow wave each way and shift each block by its own `hash`, or it reads as graph paper (V7 of the map guide). Vary each house's height, roof, court and stair.
* **A few great things to know it by**: the castle, the mosques, the wall with its towers, the mole. Place them where the plate does. They're what a captain steers by, and all he can make out far off.
* **Leave ground open**: along the inside of the wall, the castle's yard, the beach before the town where boats land, and a clear field round every battery.
* **Trace a quay or mole twice**: as `land` in `ports.js`, so hulls meet it, and as a ring in the town's plan, so it's painted. The two must agree, or ships touch what isn't there (V3 of the map guide).
* **Give it gates, and a road away from each** (the owner's): `gates` in the town's plan, `[x, y]` on the wall's line, each with its two towers and arch, and `roads` that run off into the country, to the batteries or off the map's edge (`roads.js`, a paler tread worn in the ground). Bend them round rock and keep them dry.
* **The harbour and the town are one** (the owner's): no beach between them. Tripoli's quay is paved from the castle round to the mole's end (`quays`), a kerb and mooring posts along the water, goods on it, the town's wall behind and a `seawall` on the side of the sea, and a gate opens on to it.
* **A few main streets, from gate to gate by way of a market** (`streets`, `market`): broader than the lanes, for the people to gather in and the eye to follow.
* **Lamps by night** (the owner's): two at each gate, some on the castle's bastions and two at the way out of each fort (`lamps`, `lanterns`; drawn by `drawLamp` as a ship's is). A few: they show a captain where the danger is.
* **A garden, a market, a storehouse, goods on the quay**: a bare space the size of a ship looks unfinished. But no guns on walls that never fire: a captain would steer clear of them.

**Its people** (`PLANS/fauna.md`): six or seven kinds for a country, known by their dress and what they carry, each drawn beside a sailor first. About 36 for a town of Tripoli's size, and 8 sentries (the owner found 90 too many, strewn all over). They gather at the gates, the market and along the main streets (`haunts`), go in and out at
doors, run indoors from a gun, and are never drawn where a roof would hide them (`walk`).

**Order of drawing** (what lies over what; what's *made* first is another matter, section 7)**:** the land, the beasts on it, the town's shadow, the town, its people, then ships' shadows and ships. Nothing in a town may hide a ship afloat, and none of it may stand in the sea.

**Another country's style** is a new sheet to show the owner, close up, before it's built (step 4 of the map guide). Starting points, none drawn or agreed but the Barbary, the Maltese and the garrison's:

| Style | Ports | Known by |
| --- | --- | --- |
| Barbary (the sample) | Tripoli | White and sand flat roofs, courts, domes, thin round minarets, striped awnings |
| Ottoman (built, `ottoman.js`) | The Sublime Porte | Timber houses in ox-blood, ochre, blue and cream under low tiled roofs with deep eaves, each in its garden; great grey lead domes heaped up in half-domes, pencil minarets; the Seraglio's courts, cypresses and Judas trees; walls banded in brick and stone; burial grounds of white headstones under cypresses |
| Italian | Naples, Genoa | Tall narrow houses in ochre and rose, red tiles, a square bell tower, an arcaded quay |
| Provençal (built, `provence.js`; the owner's choice) | Toulon | Tall narrow houses in ochre, rose and cream with coloured shutters and low red-tiled roofs; a long Cours and a Champ de Bataille of plane trees, a square with a fountain; the cathedral's square bell tower with its iron cage; Vauban's star of white ramparts, with a ditch, a ravelin before each gate and a sloping bank beyond; the arsenal, with its ropewalk, storehouse and ships of the line on the slips; and the Grosse Tour, a great round tower at the narrows |
| British garrison (built, `garrison.js`; the owner's choice for Gibraltar) | Gibraltar | Plain rendered houses in ochre, cream and rose with rows of sash windows and green shutters, low red-tiled roofs and square chimneys; long barracks with galleries, storehouses with arches, parades; a church with a clock tower, the Convent about its garden; the old Moors' castle and its square keep above; a long pale sea wall with sentries and sally ports |
| Spanish | Barcelona | Whitewash and red tiles, walled gardens, a broad low fort, a windmill |
| Maltese (built, `knights.js`) | Malta | Straight streets of tall honey-stone houses, flat slab roofs, rows of windows and closed wooden balconies in green, red and blue; St John's with two spires and no dome, other churches with an eight-sided ribbed stone dome, a lantern and a cross; the Palace and the knights' inns washed red; paved squares with fountains; pointed bastions with no battlements (the owner had its windmills taken off) |
| Venetian | Venice | Brick and rose, canals for lanes, a tall campanile, domes in a cluster, gondola posts |

**Before it goes in the game**

* **Its memory**: the number of each pixel's colour is kept, a byte apiece (Tripoli's has 184; a town may have 253), in squares of 128 pixels with the empty ones left out: 2.5 MB, where the picture whole would be 32, and packed (`packed.js`) well under half that. They're read out into the land's own
  tiles as those are painted, after the ground and before the trees. The whole map comes to about 24 MB besides its finished squares. `HELD.town` and `HELD.fort` in `sketch.js` are what the map page reckons for them.
* **Its time**: about 4 to 5 s of work (the Sublime Porte, by far the heaviest, 15), what lies about the town included, shared among one crew of workers (`paintPictures`, `townWorker.js`; four on a phone), or done on the page a strip at a time if there are none; the ground and the ships are there meanwhile. Ask what stands at each point once, and only of things whose box it's in.
* **Its shore**: `Town.under` raises the land beneath all that's built, a few units beyond each wall and round each tower (`FEET`, `TOWER`), and its foot is rock to a hull.
* **Prove it**: `node lab/town-check.mjs` (nothing shows through it, its colours fit a byte, none of it or its roads stands in the sea, a road or a quay leads from every gate, every battery has a way out, all its lanes can be walked).

---

## 7. Traps

**In the defences**

* **A plan drawn by arcs and reach alone is wrong.** The first sum for six batteries at Tripoli gave a frigate three turns under fire; with the land in the way of the shot counted, it was little more than one at best, and two of the six could never have fired at all. Nothing on the map shows it.
* **A battery takes the first free post made for its shape**, in the order its `garrison` lists them. So the straight ones must be listed in the order of the straight posts, and the bastions in that of the pointed, or the Castle Battery turns up at the English Fort.
* **Test the ways in for each draught.** Closing the harbour to a frigate leaves it open to a gunboat.

**In the forts and raised ground**

* **A battery alone on a platform looks like a toy left on the shore**, however well it's drawn. The owner sent it back to be built into something.
* **Two drawings of one wall must agree in everything**: courses, colour, thickness, height and shadow. The battery's side walls are thinner (`FORT.wall`) than the fort's front (`RAISED.fort.wall`), and its shadow on a yard is shorter than on low ground (`FORT_HIGH.inFort`). Any one of them wrong, and it looks set down there again.
* **Try it with more and fewer guns than you made it for** (`&guns=4`, `&guns=10` on the bench). Ten guns stood through the castle's wall, which is why a port's batteries are now its own and nobody chooses them. Still try a gun or two either way, as the owner may change them.
* **What grows on a bluff grows through a fort** unless it's told of it (`works` in `paintBluff`). The same goes for anything newly strewn on the ground.
* **A cliff needs one unbroken foot**, and falls away behind. Flat round tops were turned down, and so was a face worked out piece by piece, which jumped along its foot.
* **A path can be cut by something small.** A gate a pace off the wall's line, a kerb with no way over it, a rock at the foot of a ramp, and two batteries side by side can't reach one another, with nothing on the screen to say so. `port-check` does.
* **A way out can be sound and still too long.** `town-check` proves the path, not that there's time to run it. When the castle's people had its whole yard to cross, 1 in 5 were caught; by its foot to the road, 1 in 12. Bring the way out down close by the battery, and blow each one up by order a dozen times to count who gets clear: that's the place's doing, not the battery's.

* **A steep ramp could be a wall.** Men can climb only so fast, and a fort's ramp with no causeway was reckoned to rise all in its first few paces, so some batteries couldn't be reached though the ramp was plain to see. It falls evenly now, from the gate to the foot (`footing` in `afoot.js`).
* **A way out that turns back runs its people past the blast.** Two of Gibraltar's did, and lost 5 or 6 of 24; straight away from it, none or two. `town-check` proves only the path, so blow each one up and count them.

**In the harbour**

* **A shore with batteries on it isn't a harbour.** Gibraltar's first drawing had quays and an open bay, and the owner could see no harbour in it. What makes one, seen from above, is water shut in: walls standing out in it with a way in between, a parapet to seaward, and along the inside what a harbour is for: jetties, sheds,
  cranes, lights, a ship on the stocks (`seawalls`, `dockside`). Settle that shape first, and hold it up beside the real one.
* **A mole drawn as land has a beach round it.** Leave it out of `land` altogether: its `quays` are ground enough, and the town's `sheer` makes them rise straight from deep water.
* **What stands on a quay can stop a way out**, or hang over the water: a crane did both. `town-check` finds either, the `goods` too.
* **Things as small as a cask can't be worked out point by point as a building is.** Gibraltar's were at first, and the owner saw barrels split in half, black rectangles, brown squares and planks laid out one by one. Draw them by hand, upright on the screen as a sailor is (`GOODS` in `quayArt.js`, kept for any port), and set
  each down on purpose where there's a use for it (`goods`, `bollards`): cargo on the jetties, guns, anchors, boats and timber in the dockyard, always in heaps of a kind and never scattered.
* **A quay with no foot to it can be stepped onto from a boat anywhere**, unless the rules are told otherwise (`SHEER` in `afoot.js`): there must be water a man would have to swim, or a wall, all along it but at its `stairs`.

**In the town**

* **A street drawn at a slant cuts the fronts off the houses along it.** The blocks go by the street's line, so a lane must be a little narrower than the gap left for it, and a bend one smooth curve with no jump. A great building's plot must be marked taken, or a house comes up through it.
* **A wall's face painted a row of pixels short shows the sea behind it.** Easy to miss, as it's mostly sand that shows; the owner found it.
* **A doorway has to end below the roof.** The gates of both ports were painted open right up to the parapet, higher than the wall they were in, and looked as if their tops had been sawn off (the owner found it). Leave a third of the wall over an arch: its ring of stones, a course, and whatever crowns it (`GATEWAYS` in `townArt.js`, a look to each town).
  A thing to be read, as the knights' arms are, hangs upright (`planted`), as a slanting wall shears it past knowing.
* **What's put at every corner by rule lands on something at one of them.** Each corner of Valletta's wall had a bastion, and one stood half in the gate beside it (the owner found it; a corner near a gate has none now, `BASTION.clear`). Whatever is strewn or repeated by rule, look at every one of it, not a sample. And what's taken away
  uncovers what it hid: there was a strip of grass under that bastion, between the quay and the wall.
* **Look at what stands in the ditch.** Toulon's ravelins came out as slivers of white wall at first: a ditch drawn a fixed width from the wall leaves no room for one. It fills the whole space between two bastions now, and runs round each ravelin (`curtains`, `before` in `provence.js`).
* **A heap set down by its place on the plate may be in the sea.** Three of Toulon's were, or hung over the edge, and `town-check` passed them. Look over every one, by day.
* **Prove the other ports haven't changed.** The painter, the masonry and the people are shared. Before touching them, take a fingerprint of every town there is (a hash of all that `paintTown` gives, a few lines of Node), and the lines of `chart-check` and `same-battle`; take them again after.
* **The painter is slow by default.** Measuring every pixel against a castle and mole nowhere near it took 16 to 18 s; asking only of what's near (`inBox`) took 4, to the same picture. The people and quays since have put some back. Time it whenever you add a kind of thing, and compare the pictures pixel for pixel when you speed it up.
* **Most of a town's picture has nothing in it**, and half its time used to go on that: looking for a shadow, over and over, where nothing stood near enough to throw one. It's asked in pieces 32 pixels a side now (`BIT`, `topAt` in `townArt.js`), and a style answers `open(x, y)`, whether a point is known to be bare: any new style must.
* **Answer early in the middle of a big thing.** The Porte took 23 s of work because every pixel of a ward, a lawn or a quay was measured against all there was; a piece that says `deep` (`ottoman.js`) answers for itself a couple of units in from its edge. And share the strips out as hands come free, not evenly: some take ten times as long as others.
* **Nobody looks at the back country, and it was a third of the work.** Malta was planted from shore to shore with 26,000 pines, bushes and stones, and its ground worked out a unit at a time. Give a port a `strip` (Malta's is 60): past that many units from the water its ground is one plain patch laid over and over, with hardly
  anything on it (`ashore`, `PLAIN`, in `mediterranean.js`). It has 4,400 things now, nearly all where ships pass by, and paints in half the time. Only the Mediterranean looks go by it; a desert has little on it to begin with.
* **Show the land first.** A port took 6 s on a desktop, and 20 at its worst, before *anything* of it was seen, and the owner took it for a map that wouldn't load. Now a rough draft of the whole land is up half a second after the page is ready, and the town, the forts and last the surf fill in on it (`jobs` in
  `buildMap`). So time from opening the page to seeing the ground, not only to the end, and make anything slow a job of its own, with its figure in `WORK` so the bar along the foot of the screen stays true. The people and beasts wait
  till all of it's there (`Land.made`), and look over a whole picture, not a half-built one.
* **It isn't only the painter that asks about the town.** Every point of surf along the coast, a third of a million of them, asks whether the town hides it; asked of the houses themselves, that was a quarter of all the work. It's read off the finished picture now (`hides`), which is why the surf waits for it. Anything else
  that asks about the town many times over should do the same, or ask first whether it's anywhere near (`skirts` in `bluffs.js`).
* **Whole pictures of a town don't fit in a phone.** It was 32 MB until each pixel's colour was kept as a number.
* **What a man carries has to be somewhere.** A porter who took fright threw up his arms and his bale was gone. One who `sheds` a thing needs a picture of it lying there (`drop`): he leaves it where he took fright and comes back for it. And nobody should have in his hand one moment what he hadn't the moment before: look over all of a kind's pictures side by side.
* **People need somewhere to be going.** Scattered evenly they look lost, and sent to a gate across the town they wander off down the lanes: `#haunt` offers only what's near enough to walk to.
* **A gap of beach between two built things reads as a mistake.** Look at the whole waterfront from far out as well as each part of it close up.

**In testing**

* **Lay squadrons of 1, 6 and 16 off it**, frigates and ships of the line (`layField`), and see that every ship is afloat with 100 units of clear water ahead of her. Nothing else looks at that, and it changes whenever a post, a bank or `enter` does: Tripoli's once began on the tip of the reef with their bows toward it.
* **A battle on the bench needs `combat.land`, and then `combat.standOn(ships)`**, or every battery stands on low ground and reaches 125.
* **After adding or moving a shoal**, run `chart-check` on the port (is there a way in for every class?), then `port-check`, `surf-check` and `map-weight`, and lay the squadrons again as above.
* **Orders are cleared as they're carried out**, so set `orders.burn` before `beginTurn`, once.
* **Give each ship an `idBase` of its own**, or men of two ships share a number.
* **Bigger pictures cost memory**, so when what's painted changes, run `map-weight` and put `HELD` (`sketch.js`) right. The forts added 4 MB that the map page knew nothing of.

---

## 8. What Malta, Gibraltar, Toulon and the Sublime Porte settled, and what the next port will still run into

What a port may now have, or do without:

* **A plate that lies askew**: `plan.turn`, how many degrees to turn the trace clockwise to bring true north to the top (the owner's rule: north is up). Find it from where three or four of its forts really stand, not from the plate's compass, which is magnetic and a century
  or two old. Fit all of them at once by least squares (a turn, a scale and a shift): it gives the metres to a pixel besides, and how far out each fort is, which shows up a point mistraced. Malta's came to 36°, its forts 100 to 180 metres out, as near as a plate of 1764 can be asked for. Everything stays in the plate's pixels, headings too; `placed` and `bearingOf` lay them in the world, and `onPlate` goes back.
* **At least half the map open sea** outside the harbour (the owner's): getting in is the battle, and a squadron needs room to do it. Malta's is 55%, with its mouth near the middle of the map.
* **A shore without its small inlets** (the owner's): whatever's too narrow to sail into only costs memory. Malta's was traced in 365 points and closed and smoothed to 158: grown by 11 pixels of the plate and shrunk again, which shuts the inlets, then shrunk by 10 and grown again, which takes off the spurs, and thinned to within 5.5. The channels ships use must come through it, so look at it over the plate again.
* **Islands** in it (`isles`), and a bottom that falls away steeper than a beach's (`shelf`).
* **Several walled towns** (`wards`), and a town with no castle, mole or seawall. It must still have `quays`, `streets`, a `market`, `gates`, `roads` and `stairs`.
* **A style of its own**: `style` in its `town`, a file beside `barbary.js` that answers `townOf` alike (`knights.js`), chosen in `townArt.js`, which the workers go by too; and its people's dress in `townsfolk.js` (`MALTESE`).

* **A great city** (Constantinople's, `ottoman.js`): `sights`, each a building known by name with a drawing of its own, set where the plate has it, in among `wards` whose houses fit themselves round it; `parks`, walled gardens; `groves`, burial grounds; `rampart`, on a ward, which stretches of its edge are wall. What lies over the water is `country`, a second picture with nobody in it,
  as Gibraltar's outworks are. It's the heaviest port by some way: 7 MB of town and country where Toulon's is under 1, and 38 MB in all against 20 to 27 for the rest (`lab/map-weight.cjs`; the map page adds the most tiles there may be, so says about 64). It takes 14 s with one hand to paint, 5 to 10 in a browser. Any greater should be drawn smaller.
* **A map's `figure` of two digits**: ports run to 10 and on. `readChart` tells one by the nought before its seed, so old numbers read as they did (`atlas.js`).

* **A mountain** (Gibraltar's Rock): an entry in `bluffs` with a `foot` and a `crest` in place of a `rim` (`Mountain`), painted by `mountainArt.js`, and shown on the small charts too (`mountains` in `sketch.js`, `HELD.mountain` for what it holds). It takes about a second of the painting, and nothing but the squares it lies in waits for it. Trace its outline whole from the air first, as one shape. It shelters what's behind it from the sea, so `port-check` must be run after moving it: ended where the real one ends, it left open the back of a battery there was then at Windmill Hill, so it runs on further south.
* **Moles, jetties and a dockyard** (`quays`, `seawalls`, `sheer`, `dockside`, `goods`, `bollards`: `js/ports.js` says what each is). Only for the look of it but where they stop shot and hulls, as any quay does. Its cliffs are to face away from the sun, so what's on the other side of it is its slope.
* **A town within a star of ramparts** (`moat`, `curtains`, `ravelins`, and a ward's `rampart`, `houses`, `champ`), and a great round **`tower`**, which stops shot as a keep does. The wall is traced by its foot, corner by corner; only the walls are the plate's, and the houses are worked out within `houses`.
* **A plate that's wrong where it matters.** Faden's survey draws the narrows about half as wide as they are, and the southern peninsula too far east. It was kept as it is: 1794 is the harbour the game is set in, and a narrow way in makes the better battle. Say so to the owner, and don't mend one part from a modern map: nothing would fit beside it.
* **The player holding it in the campaign**: `holds: 'player'` on its place, and no batteries in its `enemy`; `battleAt` gives him its `garrisonOf` when the Armament comes, and it's fought there, not at sea off it. Sailors he's put into a battery are counted his again afterwards (`#reckonUp`, by `c.ship`).

And what's still to run into. Nothing here is hard, but none of it will tell you it's missing:

* **Every post needs a fort with a `way`**, or `portRecipe` fails, even one that stands on the ground.
* **`port-check` lays the French in it**, which proves it for either side.
* **The computer's captains attack simply.** They find the way in by `navigate.js`, keep off the shoals and fight whatever's nearest, ships before batteries, and few get out again. They don't pick a weak battery, keep together or make for the anchorage: the owner wants them no cleverer for now.
* **Only a port open to the north has its empty sea left uncharted** (`seaward`). `enter` may be any side (the attacker's zone is the whole length of it, and comes in to `DEPLOY.standOff`, 100 units, short of the furthest any battery's round shot reaches out toward him, so moving a post moves it by itself; `along` and `width` say where along the front of it his ships are laid to begin with), but the others cost the full 5 MB more until that's done for them.
* **Bluffs have colours for desert and limestone only** (`MADE` in `bluffArt.js`); on any other land they come out in the desert's till the owner has passed others.
* **A battery out of a port still stands alone in the sea**, with no fort and no path. Whether those should have a landing of their own is with the owner.

---

## 9. The trials

**By the tools.** None takes two minutes, and several can run at once, but give the two that take pictures, `map-snap` and `snap`, a turn without the heavy ones: a port paints slowly beside them, and they give up waiting after a minute or so.

| | Proves |
| --- | --- |
| `node lab/port-check.mjs <port> --map` | No way in is free, but any `left` so; no battery has its back to the open sea, and each has another's help; the anchorage lies under two or more; what each is worth; that the land hides no battery's mark |
| `node lab/town-check.mjs <port>` | The town has no holes, stands on dry land, and its lanes, gates and batteries' ways out can be walked |
| `node lab/chart-check.mjs`, `node lab/surf-check.cjs <port>` | As for any map |
| `node lab/map-weight.cjs <its number>` | What the map page says it holds is what it holds |
| `node lab/campaign-check.mjs` | The campaign still adds up, with every ship of its battle afloat |
| `node lab/same-battle.mjs` | Battles elsewhere are bit for bit what they were: the same four lines before and after |
| `node lab/snap.cjs "town.html?port=<port>&at=x,y,2;..." <file.png> 1980` | Close pictures of any places on the plate, to look at and to show the owner (a port's usual ones are in `SHOWN`) |

**No trial battles against each battery.** How hard one hits, how many men it takes to storm it, and who lives when it's blown up are much the same wherever it stands: the battery guide has the figures (its section 8), and fighting them over again for each port
says nothing of the port (the owner's point). What the *place* decides is all in the checks above, but for two things none of them looks at: **that a boat can land by every battery** (send one from a ship close by to each, once, and see her men get ashore), and **that its people have time to get away** (section 7).

**By eye**, with V1 to V13 of the map guide:

| | Check |
| --- | --- |
| P1 | Someone who knows the place could name it from the whole-map picture, by its shape and its great buildings |
| P2 | Seen from as far out as the glass goes it's a town, not a grid or a rash of spots |
| P3 | A sailor, a townsman, a door and a frigate look right side by side |
| P4 | Batteries stand out from the houses at every step of the glass, and no roof hides one |
| P5 | Ships at the quay, their colours and their shadows show clearly against it, by day and by night |
| P6 | People keep to the lanes, none on a roof, in a wall or in the sea, and the streets look neither empty nor crowded |
| P7 | Every battery looks built into the mole, wall, town or fort it's part of, with one stone and no seam, at any number of guns it may have there |
| P7a | Which batteries are built up and which are at ground level can be told at a glance, by their walls and shadows, close to and from far out, by day and by night |
| P8 | The waterfront is all of a piece, from one end of the harbour to the other |
| P9 | Every gate, every corner of the walls, every flight of steps and every fort has been looked at close up, one by one, on a sheet of them all: both of the faults the owner found in Malta's walls were at gates |

**Give the owner a map to walk about in**, not only pictures: the faults at Malta's gates were found by zooming in on one. The owner has such a page for each port ("Tripoli harbour map", "Malta harbour map", "Gibraltar harbour map", "Toulon harbour map" and "Sublime Porte harbour map", artifacts), which runs the game's own modules, so it shows the very port. Make the next from the last, as a page of its own, and leave
the others be. It needs the port's name, its list of places to go to and the `js` modules as they stand; its layer of the guns' reach is worked out beforehand (`node lab/port-check.mjs <port> --page` gives the line for it), so do that again whenever a post, a shape or a height changes.

**And then play it**, from the campaign and from a custom battle, on a phone's screen: a few turns, looking for errors and for anything hidden or out of place. Don't have the computer fight it to find its odds (the owner's): its captains aren't up to taking a port yet, so the figures mean nothing.

---

## 10. Decisions

The owner's, and not to be reopened without a reason:

* **A port is planned to keep ships out.** No way in is safe by oversight.
* **No battery has its back to the open sea, each covers the next, and none stands alone in the sea with a path to nowhere** (section 4). The three out on Tripoli's reef and shoal were turned down for it.
* **Little is drawn far from the town.** The rocks in the bay to the east were mostly taken out. (It's only for the look of it: they took no time to speak of.)
* **Levels and reaches**: low 125 units, elevated 160, high 200. A cliff's guns are blind within 30 units of it; an elevated battery's aren't. High ground is a bluff that slopes away behind.
* **Houses and walls stop shot from low guns only**, and nobody fights in a town.
* **A battery that's part of a mole, a town, its walls or a fort is built into it**, not set down on it; and **one raised by its own walls looks it, as one at ground level looks low** (section 5).
* **Batteries are fronts of forts, and the fort is only for the look of it.** All six of Tripoli's are pointed, with six guns, three to a side. Each has a path its people can flee by.
* **Whoever holds a port always has its batteries, as planned**, in a custom battle too, and chooses only ships besides, or none.
* **The campaign's battles at Tripoli, Malta and Toulon are fought in their harbours** (`map` on the place, and its `garrisonOf` among its `enemy`), but the Armament is met at sea off a port (`battleAt`), except at Gibraltar, where the player holds the harbour and all its batteries and it comes in against him.
* **A port's batteries are stone, and a mix of pointed and straight**, unless the owner says otherwise. Malta's are wooden, wherever it's fought for, because it was asked for; Tripoli's six, built before this was settled, are all pointed.
* **A port on the campaign's map is always fought for in its own harbour** there.
* **Harbour and town are one**, joined by wall, quay or path.
* **The key shoals and rocks on the approaches are drawn**, in rough shapes and with a few rocks to stand for many (section 3). Gibraltar's Pearl Rock and Isla Verde's rocks are brought in from off the map.
* **Tripoli is a white town under a red castle.** Honey stone throughout was turned down there.
* **Each town's buildings, shapes and colours are its own**, worked out afresh where the game has nothing like them (section 6). Malta was a Christian town, and its first drawing, made over from Tripoli's, was turned down for its Islamic look.
* **Gates with paths leading off from them, and a few lamps by night**, at the gates and on the forts.
* **Few townspeople, about the gates and the main ways.** 90 all over was too many.
* **As much as can be is worked out, not stored**, and no scan of a plate goes in the repository.

* **Gibraltar is a British garrison town**, not a Spanish one, with its batteries where history had them, under the Rock, one single mountain that grows out of the land, with natural rock faces. Its first drawing, a quay on an open bay, was turned down: it's to look and feel like a port, with harbour walls, and be known for Gibraltar at sight. The Rock is drawn from how it looks from the air.
* **A port takes no longer to paint than the ones before it**, unless there's more to see for it. Gibraltar's first took a third longer than Tripoli's, most of it on the Rock; now they're about even (`Land.cost`).

Ideas that came to nothing: batteries out on the reef and the shoals; a longer reach alone; a town kept as one picture.

* **What guarded Gibraltar from the land is drawn, simply, and only for show** (`outworks.js`): the Inundation, the ditch and guns at the Landport, the walled ledges on the Rock, the Devil's Tower, the old trenches and the Spanish Lines. There are no gardens on the neutral ground: they were tried, and the owner saw an odd blob of little fields.
* **Toulon has eight batteries**, two of them at ground level, with furnaces at the narrows alone; its town is Provençal; and both the arsenal and the Grosse Tour are there to know it by. It's as it was about 1794 (Faden's survey), near enough the game's 1798.
* **The country about Toulon isn't bare**: fifteen farms stand far apart on it, of three kinds that repeat (`farms` in its `PORTS` entry; `farms.js`): a mas, a sheepfold with its pen, and a dovecote with a cottage. Buildings alone, with no fields and nobody about (the owner's), and only for show, so keep them 50 units or more from the water, clear of the roads and of the ways up to the batteries (`town-check` proves it). They're a second picture, as Gibraltar's outworks are, painted once the town's done: about a second's work and 1 MB.
* **The Sublime Porte is a place to visit**, not a proper fighting map, and needn't be defensible: ships may come in under no guns at all. Its map is the point and both shores: Stamboul with the Seraglio and the great mosques, Galata over the Golden Horn, and Scutari with the Maiden's Tower.
* **In the campaign it's the Sultan's, and he's the player's ally** (`ally` on the place): its batteries are there on his side while there's a Frenchman to fire at, but he can't command them, and they're nothing of his: they don't count in the gauge nor keep him in a battle his own ships are out of, and none is his after it.
* **Gibraltar keeps its later moles**, and has six batteries, not eight, all with furnaces and all built into its walls.

* **The Rock is plain warm stone**: a broad even slope toward the town, a dark sheer side to the east, a sharp crest, and green coming up at its foot. The real one has no gullies down its western side. Pines, oaks and bushes stand loosely on the ground to the west of it and as thickly on the lower part of that side, thinning as it climbs, with none on the crest or the dark side.
