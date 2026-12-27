# New maps, and the terrain on them: the chart-maker's guide

For an agent asked for a new map, or for a new type of terrain. **The end of the job is a map a player can choose and fight on**,
made of terrain we have, terrain you add, or both. Read `CLAUDE.md` first (the ground rules, and its **Terrain** note), then this.

1. How a map is made: the terrain and the maps we have, and which file decides what
2. What to settle with the owner first, and which kind of job yours is
3. Building it, step by step
4. Traps: what still assumes a tropic island
5. The trials: checks on the map, its looks and its behaviour, and the tools that run them
6. Why it is this way
7. Decisions taken and ideas dropped, so they aren't proposed again without new reason
8. Adding a kind of land (a biome): every place that must know of it
9. What building the first ones taught

Three words, kept apart all through:

* **A terrain type** is a kind of ground or thing in the sea, with a look and a behaviour: a sandbank, a reef, jungle.
* **A map** is a choice on the battle page: which terrain types, how much of each, and how they lie about the fleets.
* **A chart** is one roll of a map, from its code. No two codes are alike, but every one must be plainly that map.

Two files go with it. **`TERRAIN.md` says how land is drawn**: read it before you draw any. **`PLANS/terrain.md` is the plan and
the record**: what's built, what's next, and what each step taught. This one says what to ask, what to do and what to
check. Figures aren't copied here, as they go stale: they're in `js/config.js` and at the head of `js/chart.js`.

---

## 1. How a map is made

```
chart code + map  →  recipes (chart.js)  →  Surveys: heights, rocks, fields  →  layLand: Island, Archipelago     what it does
                                                           └──────────────→  buildMap, Land (land.js)            how it looks
```

* **A chart code is a number, and makes the same chart in every browser.** A player may type an old one to fight on it again.
* **A map is a set of choices** (`atlas.js`): `CHOICES` lists all that may be decided about one (which sides and corners have a mainland, how many shoals, rocks,
  trees, islands and so on, each in five steps), and `MAPS` where each map has them to begin with. The player may change any of them on the
  map page (`mapPage.js`). So the map itself, his changes and the seed are all in its number (`writeChart`, `readChart`), and `layLand` goes by the
  choices, never by the map's name. Five figures or fewer are a seed alone, for whichever map is chosen.
* **The number may be as long as it likes.** It's text, reckoned with BigInt, so there's always room for another choice: put it last in `CHOICES`, with the middle answer or
  `PLAIN` leaving every map as it was, and numbers written before still read the same. Each choice of five adds less than one figure to the longest (17 now), and the map page's field
  has room for 18 on a phone 360 px wide: past that, look at the field.
* **A recipe is one piece of land**, a short list of choices: swells of the ground, how ragged its coast is, how thick its rocks, the
  painter's seeds. A map is several of them, laid by `layLand`. `CLASSIC` in `chart.js` is one written out, and `lab/cay.js` another.
* **The rules and the painter read the same survey**, so what a captain sees is where his keel will touch. Never draw
  anything solid that isn't in the chart, and never put anything in the chart that isn't drawn.
* **The rules only ask the land questions** (height, depth, bottom, what stands there). Combat, boats, rafts, the plotted course,
  deployment and the computer's captains all ask the same ones. Answer them rightly and a new map works everywhere.
* **The fleets are laid first**: their two zones face each other across the middle, always as far apart, on a bearing from the code. Then the land
  is laid about them. So a map is designed round two fleets meeting in the middle.
* **Units:** a world unit is 5.5 pixels of art, a frigate is 34 long, a sailor about 1 by 1.5. Heights and depths are in the
  chart's own scale (0 at the waterline, the draughts in `DRAUGHT`), not in units. How high things stand, for shot, is in units.

**The terrain types we have**, to make a map from:

| Terrain | Looks | To a ship | To shot |
| --- | --- | --- | --- |
| Bank | Broad pale shallows, banded by depth | Holds those that draw more than its depth | Nothing |
| Bar | The same, long and narrow, in pieces with channels between | The same | Nothing |
| Reef | Dark coral under the shallows | Holds and holes her | Nothing |
| Rocks awash | Small grey rocks, ringed with foam | The same as the reef | Stops only the lowest balls |
| Skerry | A big rock standing off the reef | A wall that holes her; rock about its foot | Stops low balls, and the bigger ones block a gun captain's aim |
| Beach | Pale dry sand, palms along its top | Holds her, hurt only if she struck hard | Skimmed over |
| Jungle and grass | Trees of all sorts, bushes, turf; on a mainland streams and mangroves too, and inland, at its thickest, one roof of leaves | Solid: nothing gets past the beach | Stopped, to the trees' height |
| Granite heights | A flat patch of bare pink-grey rock, one an island | Never reached | The same as the jungle |
| Desert | Ochre sand in long ridges of dunes, behind a pale beach; dry gullies, date palms, scrub and an oasis, all only for show (an island's has no gullies nor oasis, and red heights if it's high) | As the jungle: nothing gets past the beach | Skimmed over, however far inland |
| Limestone and olives | Thin stony ground with umbrella pines and evergreen scrub; or red and gold fields, vines and groves on a mainland, wild olives on an island | As the jungle | As the jungle: stopped, to the trees' height |
| Aegean and marsh | Straw-coloured hills with thorn and dry-stone walls; or reeds, creeks and pools, behind a grey beach | As the jungle | Skimmed over, however far inland; their rock stops it |
| Sandstone outcrop (and limestone, schist, tufa: each land has its own) | A patch of red-brown rubble with broken blocks standing on it, on the shore or inland | A wall that holes her; rock about its foot | Stopped, to 9 units |
| Sandstone stack | A block of it standing in the sea, with smaller ones awash | As a skerry, and as rocks awash | As they do |
| Spit and lagoon | A long bar of dry sand off a point, with pale shallows behind it | The spit as a beach; the lagoon holds all but the shallowest ships | Skimmed over |

**The maps we have:**

| Map | Kind | Made of |
| --- | --- | --- |
| Shoals | `shoals` | Banks and bars all over, with their reefs and rocks; nearly always one between the fleets |
| Islands, their slider at one | `island` | One large island beside the fleets, with cays; half the shoals. Once a map to itself; still a kind for the tools |
| Islands | `islands` | Several small islands and islets all about; half the shoals |
| Barbary Coast | `desert` | A desert mainland all along the south, about a fifth of the map: bays, points of sandstone or sand, spits; half the shoals |
| Deep sea | `deep` | Nothing, and no chart |
| Tripoli | `tripoli` | A port: the real harbour, traced from a plate of 1764 (*Ports*, below) |

### Ports

A **port** (`ports.js`, a map with a `port` in `MAPS`) is a real harbour, the same whatever the chart's number, which only strews its scrub. To make another:

1. **Find a plan of it.** Joseph Roux's *Recueil des principaux plans des ports et des rades de la Mer Méditerranée* (1764, and enlarged after) has most of the campaign's, in
   the David Rumsey collection: Gibraltar is plate 2, Mahon 10, Barcelona 12, Toulon 23, Genoa 28, Naples 34, Tripoli 55, Malta 56, Venice 64, the Dardanelles 98. They give soundings, shoals (dotted), rocks,
   forts and batteries. Many have north down or to one side: turn it up first. Trace the geography; never put the picture in the game or the repository.
2. **Trace it** into `PORTS` in the plate's own pixels: `land`, `rock` (cliffs, islets), `banks` with a depth each (by whose keel should float there, not by the plate's feet), `skerries`, `awash`, `palms`, and `bluffs` for ground a battery should stand high on (the points of its edge, each with its height, 9 units a level, 0 at both ends, the low ground on its left hand; its face must lie on dry land, 12 units or more from the water a hull can float in). `plan`
   sets its scale: choose it so the whole of the fighting ground lies on the map with sea room for a fleet to come in by, and no way in is narrower than a ship of the line is long.
3. **Set its forces' places**: `posts` for batteries, each `[x, y, heading, fort]` on the plate (on the beach, about 15 to 20 units in from the water, so boats can land men to storm them). The `fort` is what it's the front of (*Its forts*, below): `high`, how far it's built up (9, elevated; left out, it stands on the ground as it lies), in which case it may stand in shoal water too; `shape`, `'point'` for a bastion; `of`, the ramp of its stone (`'stone'` for a red castle's own; the default is pale); `gate: 'right'` for a way out at its side; and `way`, the path from there. Then `moorings`, `traders`, `road` (the middle of the anchorage), and `enter`, the side the attacker comes in by and how far in from the edge he begins (`off`).
   How much of it is land costs nothing, but how much is charted does: a port's chart stops a little to seaward of its outermost bank (`seaward`), so lay the harbour well down the map, away from the side he comes in by (Tripoli: 25.5 MB, against 30.4 charted whole).
4. **Plan it as its defender would** (below): more than one way in, so the attacker has a choice of dangers, and never one that's free.
5. **Prove it**: lay the chart over the plate and compare; `chart-check`, `surf-check`, `map-weight` and `map-snap` all take it by its name; `port-check` for its defences; and see that every post can be stormed by boat.
6. **Dress it**: its town, quays and people (*How a port looks*, below).

Still to come: the player defending a port.

#### Its defences

**The rule: every way in lies under the guns, and the cheapest of them costs about three turns under fire, until the attacker silences a battery.** (The owner's: a port is planned to keep ships out. The three turns are a first
guess, to be tuned in play.) So taking a port is a choice of which battery to deal with first, and how: with guns, by a landing behind it, or by running past. It must never be past winning.

`node lab/port-check.mjs <port> --map` proves it, by the game's own arcs, reach (each battery's by the height of its ground) and depths: how long each class of ship is under fire by her cheapest way in, what silencing each battery opens, and a plan of it all. Try other
batteries with `--forts=` and another reach with `--reach=` before you change anything.

* **Reach and place count for more than guns.** A gun reaches 125 units and a harbour mouth may be five times that, so two batteries cover next to nothing. Look for where the deep water narrows, and put them there: on the
  reef's ends and the shoals as well as the shore.
* **Every class of ship has her own ways in.** A gunboat crosses flats no frigate can, so guard those too, or let them be long and leave her little to do once she's in.
* **Never set a battery on a rock, or behind one.** The rock stands higher than its muzzles, so its captain sees no mark and it never fires. It looks perfect on a plan; the check says so ("the land hides...").
* **A bastion bears nearly all round its front, but not close under its point** (`GUIDES/battery-types.md`), so a way in that hugs one is half free: have another battery look at that water.
* **Batteries should cover each other's backs**, as boats land where a battery's own guns don't bear.
* **Give it hands enough to hold.** Landings by boat on the English Fort, 20 tries each and no bombardment first: 20 men took a battery of 4 guns and 16 hands 13 times, and 28 men 18 times; with 8 guns and 32 hands, never
  and 8 times; with 10 guns and 44 hands, 28 men took it twice. All six of Tripoli's (4 guns, 16 hands) fall to 28 men from a frigate close by, 5 or 6 times in 6, in 8 to 10 turns.
* **The check knows only where the guns bear**, not how hard they hit, nor ships in the port or men in boats. Fight the port before you call it done.

**Tripoli has six** (mole, English Fort, castle, both ends of the reef, the great shoal), all but the English Fort built up and that on its bluff: eight guns in each straight one and six in each bastion, three to a side, with 24 hands (the owner's). A frigate's cheapest way in costs her 2.3 turns and a brig 2.1, so the check still calls it
amiss: its narrowest deep water is too wide for more, and a seventh battery in the middle of the reef changed nothing. A gunboat can slip in over the reef untouched, and that's left so on purpose (the owner's choice; `left` in its `PORTS` entry, which the check lets pass): one clever way in, for the smallest, is worth having.

#### Its forts

A battery set down by itself on a platform looked like a toy left on the shore, and the owner turned it down. **Each is the front of a fort** (`Plinth`, `bluffs.js`; its measures `RAISED.fort`; painted by `masonry.js`): the battery's own wall, carried on round a yard in the same courses, stone and height, with a low kerb across the back. It's only for the look of it, but
for the ground raised under it. The battery works, fights and falls as it does anywhere.

* **It must fill its front.** Four guns in a front 44 units long looked lost; there's room for eight in a row, or six about a point (`line`, `point`). A battery bigger than that, brought to a port in a custom battle, leaves the rest behind (`garrisoned`, `fleet.js`).
* **It joins what's beside it**: the castle's battery is built against the castle in its red stone, the mole's stands at the head of the quay. Out on a reef it has boulders about its foot and a landing.
* **It has a way out on foot** (the owner's): a gate, a ramp down if it's built up, and a path (`way`), clear of the blast (48 units), over dry ground and through nobody's wall. Its people run down it when it's ordered blown up. `town-check` proves each one. Their train burns longer than any other battery's (`FORT.train`), as they've further to run; those of the castle's have the whole yard to cross, and one in five is still caught.
* See them with `node lab/snap.cjs "town.html?at=322,407,2;334,562,2" <file.png> 1980` (points of the plate, and how many pixels of the screen to one of art; `&guns=4` for another number of guns).

#### How a port looks

**The owner has passed the look of it: a white town under a red castle.** Look at Tripoli's before you draw anything (`node lab/snap.cjs town.html <file.png> 1320`, or `"town.html?night=1"`): a new port should look as if the same hand drew it. The first
drawing was liked but thought plain; this is the second. Its colours are a style (`STYLES`), so another port may have its own; the owner turned down bare honey stone for Tripoli.

**What it's made of.** No picture is stored. One function, `standing(x, y)`, says what stands at a point of the world: how high (`h`), of what (`m`), how pale (`tone`). One painter turns that into pixels, faces, shadows and where people may walk. So:

| Layer | Whose | Where |
| --- | --- | --- |
| **The plan** | Each port's own, traced off its plate | `town` in `ports.js`: `walls`, `castle`, `mole`, `mosques`, `yard`, `quay`, `quays`, `seawall`, `streets`, `market`, `gates`, `roads`, and `lanes`, the way they lie |
| **What the rules know of it** | Shared by every port | `town.js` (`Town`): how high it stands, for shot and hulls, and the ground raised under it |
| **The style** | Shared by all the ports of a country | `barbary.js` (`townOf(plan)`): its houses, great buildings, roofs, colours and cloths; `townsfolk.js`, its people |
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

* **Blocks of houses shoulder to shoulder, with crooked lanes between.** Bend the grid with a slow wave each way and shift each block by its own `hash`, or it reads as graph paper (V7). Vary each house's height, roof, court and stair.
* **A few great things to know it by**: the castle, the mosques, the wall with its towers, the mole. Place them where the plate does. They're what a captain steers by, and all he can make out far off.
* **Leave ground open**: along the inside of the wall, the castle's yard, the beach before the town where boats land, and a clear field round every battery.
* **Trace a quay or mole twice**: as `land` in `ports.js`, so hulls meet it, and as a ring in the town's plan, so it's painted. The two must agree, or ships touch what isn't there (V3).
* **Give it gates, and a road away from each** (the owner's): `gates` in the town's plan, `[x, y]` on the wall's line, each with its two towers and arch, and `roads` that run off into the country, to the batteries or off the map's edge (`roads.js`, a paler tread worn in the ground). Bend them round rock and keep them dry.
* **The harbour and the town are one** (the owner's): no beach between them. Tripoli's quay is paved from the castle round to the mole's end (`quays`), a kerb and mooring posts along the water, goods on it, the town's wall behind and a `seawall` on the side of the sea, and a gate opens on to it.
* **A few main streets, from gate to gate by way of a market** (`streets`, `market`): broader than the lanes, for the people to gather in and the eye to follow.
* **Lamps by night** (the owner's): two at each gate, some on the castle's bastions and two at the way out of each fort (`lamps`, `lanterns`; drawn by `drawLamp` as a ship's is). A few: they show a captain where the danger is.
* **A garden, a market, a storehouse, goods on the quay**: a bare space the size of a ship looks unfinished. But no guns on walls that never fire: a captain would steer clear of them.

**Its people** (`PLANS/fauna.md`): six or seven kinds for a country, known by their dress and what they carry, each drawn beside a sailor first. About 36 for a town of Tripoli's size, and 8 sentries (the owner found 90 too many, strewn all over). They gather at the gates, the market and along the main streets (`haunts`), go in and out at
doors, run indoors from a gun, and are never drawn where a roof would hide them (`walk`).

**Order of drawing:** the land, the beasts on it, the town's shadow, the town, its people, then ships' shadows and ships. Nothing in a town may hide a ship afloat, and none of it may stand in the sea.

**Another country's style** is a new sheet to show the owner, close up, before it's built (step 4). Starting points, none of them drawn or agreed:

| Style | Ports | Known by |
| --- | --- | --- |
| Barbary (the sample) | Tripoli | White and sand flat roofs, courts, domes, thin round minarets, striped awnings |
| Ottoman | The Sublime Porte | Low red-tiled roofs and timber houses, great grey domes, pencil minarets, plane trees |
| Italian and French | Naples, Genoa, Toulon | Tall narrow houses in ochre and rose, red tiles, a square bell tower, an arcaded quay |
| Spanish | Barcelona, and Gibraltar, partly | Whitewash and red tiles, walled gardens, a broad low fort, a windmill |
| Maltese | Malta | Honey stone throughout, flat roofs, star forts, a church with two towers and a dome |
| Venetian | Venice | Brick and rose, canals for lanes, a tall campanile, domes in a cluster, gondola posts |

**Before it goes in the game**

* **Its memory**: the number of each pixel's colour is kept, a byte apiece (Tripoli's has 178; a town may have 253), in squares of 128 pixels with the empty ones left out: 2.2 MB, where the picture whole would be 32. They're read out into the land's own
  tiles as those are painted, after the ground and before the trees. The whole map comes to about 32 MB besides its finished squares. `HELD.town` in `sketch.js` is what the map page reckons for it.
* **Its time**: about 7 to 14 s of work, shared among up to four workers (`townWorker.js`), or done on the page a strip at a time if there are none; the ground and the ships are there meanwhile. Ask what stands at each point once, and only of things whose box it's in.
* **Its shore**: `Town.under` raises the land beneath all that's built, a few units beyond each wall and round each tower (`FEET`, `TOWER`), and its foot is rock to a hull.
* **Prove it**: `node lab/town-check.mjs` (nothing shows through it, its colours fit a byte, none of it or its roads stands in the sea, a road leads from every gate, all its lanes can be walked).

--- | --- |
| P1 | Someone who knows the place could name it from the whole-map picture, by its shape and its great buildings |
| P2 | Seen from as far out as the glass goes it's a town, not a grid or a rash of spots |
| P3 | A sailor, a townsman, a door and a frigate look right side by side |
| P4 | Batteries stand out from the houses at every step of the glass, and no roof hides one |
| P5 | Ships at the quay, their colours and their shadows show clearly against it, by day and by night |
| P6 | People keep to the lanes, none on a roof, in a wall or in the sea, and the streets look neither empty nor crowded |

**As made, only the Barbary Coast has a mainland shore**, though the player may lay one along any sides and in any corners of any map. A shore is made in `coast.js`: a coast is a
`Survey` like an island, whose heights come from its own `Lie`, and it's laid clear of the fleets, wherever they lie. Along the south alone it's charted in its own frame
(`placeCoast`); along any other sides, all of it is charted together in the world's (`Shores`), each side's coast the south's turned about, so the corners join and the light still falls from the upper left.
**A corner piece** is a shoulder of land in a corner of the map with sea along the rest of both its edges, as the heel of Italy might be shown (`CORNERS_OF_MAP`, up to four, along with any sides). It's the same coast again, bent round the map's
corner (`bentRound`), so every feature, look and choice of a coast goes for it with nothing more to do, 430 to 640 units in by the chart (`PIECE`), more or less by the sea room, further beside a side that's land, where the shore is eased round between them
(`joinsOf`). `layPiece` draws it in till it's clear of the zones and there's a way out along both edges. Between two sides that are land it means nothing (`meetsIn`).

**The pattern for any shore: paint little land.** No ship ever goes inland, so a shore map needs far less land than it seems to, and every new one follows the Barbary Coast's:

* **Keep the land to about a fifth of the map** (18 to 26% there, on any chart), laid well back from the fleets (`ROOM`, `LEAST` in `coast.js`). The room is worth more as sea.
* **Work out only a strip behind the beach**, about 150 units (`STRIP`): the beach, whatever comes down to it, and the ground a captain sees as he fights.
* **Behind that, lay one patch of ground over and over**, as the open sea is laid (`back` in the look, `backCountry` in `desert.js`): painted once, its edges meeting, at half detail if it's
  soft, and big enough that nobody sees it twice (768 units). Let the strip fade into it along a winding line, and let anything long, such as a gully, end before it.
* **Fill all rock of one kind from one patch** (`rubblePatch`), cut to each outcrop's shape. No outcrop gets a picture of its own.
* **Stand a few things on top**: palms, scrub, blocks. They cost next to nothing, and keep the back country from looking empty.

What costs is one-off detail over a wide area, not the size of a thing. Built this way the Barbary Coast takes about 1.5 s and 10 MB of pictures on a desktop; with all its land worked out point by
point and a picture to each outcrop, it took 3 to 3.5 s and up to 21 MB, and looked much the same. Paint more only if the owner asks for a map whose land matters.

What each part of a piece of land drives:

| What | Decided by | Drives |
| --- | --- | --- |
| Height above the water | the recipe's swells (`heightOf`) | The coast; the beach, and the solid ground behind it (`TERRAIN.grassFrom`) that no hull enters |
| Depth below it | the same | Which ships ground, by class (`DRAUGHT`); the painted bands and the gold line; the computer's sea room and way round |
| The bottom, `bottom()` | coral, and a skerry's foot | `sand` holds a ship, `rock` holds and holes her (`GROUND`). There are only these two |
| Rocks | `rocks`, by `kind` | `awash` lies under a keel; any other is a wall to a hull. Its `hgt` stops shot |
| How high it stands, `top()` | the height there (`TERRAIN.beach`, `wood`) | What shot clears; whether gun captains can see past it (`screened`) |
| What's struck, `ground()` | the same | Only what flies up (`CLODS`, `DUST` in `effects.js`) |
| Where it lies | `layLand`, by the map's kind | What's between the fleets, and whether there's a way through |
| `paint` seeds, ramps, sprites | the recipe and `land.js` | Looks only |

---

## 2. Before you start

### Ask the owner for what's missing

**What the map is for**, and **how anything new on it looks and behaves**, must be settled with the owner before you write any code. Go through
these lists. Take what you can from the request, from the game and from what such places are really like, propose the rest, and send
it all in one go, as the brief below.

**The map**, always:

| | What you need to know |
| --- | --- |
| **Idea** | What place it is, with a real one, a picture or a sketch to go by if there is one |
| | What a battle there is like, and how it differs from one on the maps we have |
| | Its name on the battle page, and one line to go under it |
| **Terrain** | Which of the terrain types we have are on it, and which new ones. Whether it has the usual shoals as well |
| | How much of it is land and shallows, and how much open sea. For a shore, about a fifth is land unless the owner says otherwise (section 1) |
| **Layout** | What lies between the fleets, beside them and behind them |
| | What stays the same on every chart, and what the code may change |
| | Whether it's as fair to one side as to the other (it should be, unless the owner says so) |
| **Shore** | Whether it has a mainland shore, or only open sea and islands. The Barbary Coast is the one map that has |
| | Which sides of the map it covers (one, two facing each other, two that meet, three as a bay), whether it fills only a corner or some of them, and how far in it comes |
| | Whether it lies on a set side of the map, or a set way to the fleets (behind one, beside both), which turn with the code |
| | Which sides are left open: a ship escapes only off an edge with sea at it, so each fleet needs a way to one |

**Each new terrain type on it**, if there are any:

| | What you need to know |
| --- | --- |
| **Looks** | Its colours, and what it must not be mistaken for (another ground, or open water) |
| | Its shape and size, set against a frigate or the island we have |
| | How it meets the sea: a beach, a cliff, a marsh, ice, nothing above water at all |
| | What stands on it, if anything: trees, buildings, a wreck |
| | The water round it: clear or murky, surf or still, weed |
| | What marks it out at a glance: one thing no other terrain has |
| **Behaviour** | **Whether it behaves just like something we have** (the table in section 1), and is only a new look for it |
| | Which ships it stops: every one, only the deeper ones, or none |
| | What it does to a ship that touches it: holds her, holes her, stops her like a wall, or only slows her |
| | How she gets off, and whether another ship can help |
| | Whether it stops shot, and how high: over a boat, over a gun, over a ship's side |
| | Anything it does that no terrain does now: moves, burns, hides, shelters from the wind |
| | How the computer's captains should treat it: keep off, or make use of it |

* **Fill in the brief yourself, and let the owner correct it.** One line from the owner ("a river mouth with mud flats") is enough to
  begin. Look up what such places are like, fill in the whole brief as you'd build it, and mark the few points you're least sure of.
* **Always put these to the owner**, even if the request seems to answer them, because a wrong guess wastes the most work. Of the map: what lies
  between the fleets, and what makes a battle there different. Of each new terrain type: whether it behaves like something we have, whether a ship can cross it, and
  whether it stops shot.
* **Asked only for a new terrain type, ask which map it's for.** Propose a new one, unless it plainly belongs on those we have. If it does go on those, ask
  whether charts players know may change.
* **Use the terrain we have wherever it will do.** A new map needs no new terrain to be worth having; a different layout is often enough.
* **Take nothing as new behaviour unless the owner says so.** A new name is usually a new look: mud and sand look different and behave
  the same. If you think a difference would make a better game, offer it as a question, not in the build.
* **Don't ask what you can settle yourself**: noise scales, seeds, ramps' exact colours, how it looks at night or far out. Choose, and say so at the end.
* **Get a yes to all of it before you build.** These are the owner's to decide, not yours.
* If two things asked for can't both be had (see **What the model can't do**, in section 4), say so now.

The brief to send, short enough to read on a phone:

> **Estuary.** A river's mouth: wide mud flats with channels between.
> **A battle there:** little room to turn. Deep ships keep to the channels, and small ones cut across the edges.
> **Layout:** a flat on either hand of the fleets, and a deep channel between them. A few islets further out. No shoals besides.
> **From what we have:** islets, bars.
> **New: mud flats.** Grey-brown, barely above still, murky water. Bold feature: creeks shining across the mud. **They behave just as sand**: a ship
> is held, not holed, and works herself off. Too low to stop shot.
> **Not sure:** should both sides start in the channel, or each at an end of it? I'd have the ends, so they meet in the narrows.
> Shall I go ahead, or what would you change?

### Which kind of job is it?

Find the rows that your map needs, and take the lowest that will do for each part of it. If it needs any of the last three, tell the owner before you start.

| Job | Examples | What it takes |
| --- | --- | --- |
| **A new layout** of terrain we have | One big reef with a gap in it; two islands with a strait between | An entry in `MAPS` (`atlas.js`), any new choice it needs, how it's laid (`layLand`), its place on the battle page. **Every new map takes this much** |
| **A new shape** of terrain we have | An atoll, a long spit, a cluster of cays | And a recipe-maker of its own in `chart.js`: swells, and a run of numbers of its own |
| **A new look** for terrain we have | Mud for sand, a temperate or Arctic coast, another rock | And ramps, ground, sprites and accents in `land.js`. No rule changes. The first one must also teach the painter that there's more than one look (section 3, step 7) |
| **A new thing to strike** | A wreck, a beacon, an ice floe at anchor | And a new `kind` of rock: where it stands, how high, wall or under the keel; its picture; its checks |
| **A new behaviour** | Kelp that slows a ship, a bank that shifts, a wind shadow | And rules for both sides, the computer, the planner's warning, `README.md`. Follow `CLAUDE.md`'s ground rules |
| **A coast** | Land along a whole side of the map | The biggest: longer than any chart today. `PLANS/terrain.md` says how it was meant to be charted |

A battery ashore is none of these. It has a side and a crew, so it's a force, like a ship (`PLANS/terrain.md`).

A map needs **a reason to choose it**. If you can't say in a sentence what a captain would do there that he wouldn't on the maps we have, it's
one of those with other scenery: tell the owner so. Likewise terrain that behaves in a new way needs a reason to sail near it as well as a reason to keep off.

---

## 3. Building it, step by step

Start once the owner has answered what you had to ask (section 2).

1. **Take the fingerprints.** `node lab/chart-check.mjs --codes=30 > before.txt`, and if you'll touch any rule,
   `node lab/ship-check.mjs --seeded` as well (both kept outside the repository).
2. **Give the map its entry**: its name, a `figure` of its own and its choices in `MAPS` (`atlas.js`), and its name in `KINDS` for the tools. If the choices we have can't say it, add one to `CHOICES` (see the traps) and make `layLand` mind it.
   A choice's middle answer, or whatever `PLAIN` has, must leave every map there is bit for bit as it was.
   For now build it from terrain we have, whatever it will be in the end.
3. **Lay it, and show the owner two or three layouts, before any fine work.** Make them really different, on the same few codes, and send
   the whole-map picture of each (`node lab/map-snap.cjs <kind> <code> <file.png>`). Ask which, and what to change.
   A page in `lab/` did this for the Barbary Coast, taken down once it was built (another later turned between two ways of painting it, in place, and timed each on the phone in hand): three recipes on one code, with a button to roll another. Then:
   * lay everything from the zones, which way they face included, so the fleets lie where the brief says on every chart (`placeIsland` does);
   * every ship must have a way through but round a piece on the map's edge. Keep land clear of the zones, or of the ships in them, as `placeIsles` and `placeShoals` do;
   * a piece that finds no room is left out, never forced in. If the map is nothing without it, lay it first.
4. **Show the owner every new piece of terrain close up, and get a yes to each, before you build the map.** This is a step of its own, and
   the build waits for it: a yes to the layout isn't a yes to how anything on it looks.
   * **What counts as new:** anything the owner hasn't already passed in a picture. That's not only new terrain types, but every feature of them (a dune, a dry
     river bed, an oasis), every new thing that stands on them, and an old type in new colours. Whatever is in the table in section 1 has been passed.
     List them first, so none is slipped in unseen.
   * **Zoomed in, a picture to a piece**: at the usual framing and closer, with a ship beside it wherever one could lie. Not only as specks on a map of the whole.
   * **Two or three really different ways** for the piece that matters most or that you're least sure of; one good one will do for the rest. Say which you'd choose, and why.
   * **Drawn by the game's own painter**, so what's passed is what's built. Write it as a look of its own (step 7) in a file in `lab/`, from a recipe in `lab/`, and
     leave the game's maps as they are. `lab/desert.html` does this for the Barbary Coast (`node lab/snap.cjs "desert.html?set=rock" rock.png 1950`).
   * Look at every picture yourself first, against `TERRAIN.md` and the visual checks in section 5, and put right what's wrong. Look at it by night too.
   * **Ask about each piece by name**, and build only with those that are passed. Change what's turned down and show it again, or leave it out, and note why in section 7.
5. **Write any new recipes in `chart.js`.** Start from the maker nearest it: `islandRecipe` for land, `shoalRecipe` for what lies under water.
   * Draw every choice from **a run of its own**, `streamOf(code, 'mud:shape')`, never from a run that's already used, nor `Math.random`.
   * Use only sums, products, `Math.sqrt` and `hash` to decide a shape. `Math.exp`, `Math.sin` and `Math.hypot` may differ between browsers in the last digit.
   * Check what comes out (its land, its span, any gap a ship must pass) and draw again if it won't do, with a limit to the tries.

With no new terrain types on it, go on from here to step 8.

6. **Say what each new type does**, by answering the land's questions in `Island` (section 1). If it behaves as sand, leave the
   rules alone. If it's truly new, its numbers go in `config.js`, `Archipelago` must answer any new question too, and the computer must know of it.
7. **Paint it in `js/land.js`**, by `TERRAIN.md`: the soft ground (`groundAt`), then the water over it (`water`), the crisp accents (`drawWater`,
   `drawTufts`), the things with height, then any area of rock.
   * **No patch of colour without what makes it that colour** (the owner's rule, V19). A dark green patch is a wood, so trees stand all over it and stop where it stops; a white one is
     stony, so stones lie on it. Take the colour and the planting from the same noise at the same threshold. Where nothing grows, the ground is one plain colour that hardly changes:
     sand on a spit, a low bar and the back of a beach.
   * Its colours are ramps of its own in `DAY` (`palette.js`), named in `land.js`'s `NAMES`. Night then comes free.
   * **A look is an entry in `LOOKS`**, by the name the recipe gives (`look: 'desert'`; none means the tropics). It answers only for what differs from one coast to another:
     its sprites, its areas of bare rock, what stands where, the colour of its dry ground, and the small things on it. The water, the surf and the tiles are
     shared by all. Don't write a second painter beside the first. One that was on trial in `lab/` moves to `js/` once it's passed.
   * What a ball throws up is in `effects.js` (`CLODS`, `DUST`), by the name `ground()` gives.
8. **Put the map where the player chooses it**: a line in `LANDS` (`muster.js`), its name and what it means. The battle page's list and the battle
   report both take it from there. The name must fit the list, and the line one line, on a 360 px screen.
9. **Teach the rest of the game about it**, where it needs telling:
   * `ai.js` and `navigate.js` keep every ship off whatever is in the chart by itself. They need work only for a new behaviour. How *well* the computer fights is not part of making a map (section 7);
   * the planner's warning (`setPlan` in `overlay.js`) turns gold wherever she'd touch or ground. A new way to come to harm must show there too;
   * the condition panel's words (`deckView.js`) and the turn's tally (`game.js`), if a ship can now be in a state she couldn't before;
   * `README.md`: the map in the battle settings, and any new terrain in **The island**, only what a player needs. `CLAUDE.md`: its **Terrain** note;
   * this guide: the map and any new terrain type in the tables of section 1.
10. **Sail onto each new type of terrain**, on `lab/grounding.html`: put a small piece of it in `lab/cay.js` for the purpose, and try a deep, a middling and a shallow ship at it, fast and gently.
11. **Go down the checks** in section 5, and fight a battle or two on it in the real game, on a phone's screen (390×664 and 360×640) too.
12. **Compare the fingerprints.** Every map you didn't mean to change must be the same as before, and so must every hull.
13. **Put right whatever fails**, then run the checks again: a fix often upsets another check. Change a check only if it's
    wrong, and say that you did.
14. **Write down what you learned**: how to draw new terrain in `TERRAIN.md`, what it taught and what's left in `PLANS/terrain.md`, and what the owner decided or turned
    down in section 7 here.
15. **Tell the owner it's ready**: pictures of two or three charts whole and one close in, a line on what a battle there is like, how any new
    terrain behaves, a chart code to try it on, what you chose for yourself, and *only* the checks you couldn't put right or
    couldn't make: what's wrong, what you tried, and what you'd suggest. Don't go through the ones that passed.

---

## 4. Traps

**Things that go wrong without an error**

* **Every number a player has kept hangs on `CHOICES` and `MAPS`.** The order of the choices, how many answers each has, a map's `figure` and where its choices stand
  to begin with are all in the number. So a new choice goes last in `CHOICES`, and none of the rest may change without `CHART_VERSION` and a word to the owner.
* **A new choice must be in the keys** the surveys are kept by (`piece`, `southSurvey`, `mainland` in `chart.js`, and `sketch.js`'s), or changing it shows the old land.
* **A player will try every mixture.** Prove a new choice with `chart-check.mjs mixed`, not only on the map you had in mind.
* **Every map gets shoals unless it says otherwise** (`PLAIN` in `atlas.js`).
* **Blotches of colour with nothing standing on them.** The owner turned these down. They come of the country's colours fading in at one height and its plants beginning at another, so a
  low spit or neck of land gets the first and none of the second. Have one line for the back of the beach (`behindBeach` in `mediterranean.js`): only sand to seaward of it, with a few low plants on a spit's crest, and
  the colours and the plants both beginning there. Let patches draw in as they near it (`variety`), not fade; and keep the ground quiet wherever it's open.
* **What suits one chart may not suit the next.** A layout that looks right on the code you've been using may leave a side walled in on another. Look at a dozen.
* **A third name from `bottom()` loses the ship.** `GROUND.brake` and `GROUND.least` know only `sand` and `rock`; with `'mud'` her speed and
  place come out as `NaN` and she vanishes. For a new look, let `bottom()` go on saying `sand`, and tell the looks apart by the recipe. `ground()` is safe
  to add to: only the effects read it, and they fall back to sand.
* **Two maps share a picture if their survey's `key` is the same.** The key is the version, code, kind and tag (`surveysOf`). If the look
  can change without any of those, it must join the key, or the last battle's land is drawn.
* **The trees and rocks are painted once for all land of one look** (`sprites` in `LOOKS`). Each look keeps a set of its own, dropped by `onRelight`.
* **`mostAt` must never be less than `heightOf`.** It's the quick test that skips open sea. Add a term to one and you must add it to the other,
  or pieces of the land go missing, or the check of a channel passes when it's blocked.
* **A recipe must have every field**, used or not: a missing `paint` seed or `awash` gives a map of nonsense. No rocks is `count: 0` for the
  skerries and a `coral` of 2 for both.
* **Everything high is jungle, but on a coast.** `top()` and `ground()` go by height alone for an island: any land above `TERRAIN.woodFrom` stops shot at the trees'
  height and throws up leaves. A coast stops it only where its `Lie` says it's `rocky`. A marsh or a village needs an answer of its own.
* **The water's marks aren't drawn where they're kept.** The surf runs in and out up to two units from its point, and a ripple is seven pixels long, so a
  point that's clear of a rock says nothing of the mark. Ask the very pixel it's drawn on, all through its swing (`wetAt` and `SURF` in `buildMap`). A ring round a
  rock must be asked too: half of it may lie on a beach. Anything new drawn live over the tiles is the same, and only `surf-check` sees it: a picture shows one moment.
* **Land past the map's edge is seen**, under the wash. An island may just stop. A shore can't, so its ground runs on past the end of what's painted (`runOn`): to the south
  the repeated patch simply goes on; east and west it's mirrored, the one way a waterline is sure to meet itself. Ridges meeting their own reflection make arrowheads, so mirror only where nothing else will join.
* **Any rock that isn't `awash` is drawn as a skerry**, and is a wall. A new `kind` needs its sprite in `buildMap` and its place in `bottom()`.
* **The chart's highest ground becomes granite** if it's high enough (`mountainSite`, `cragAt`) in the tropics: one patch an island. Another look has its own `areas`.
* **Water ramps are darkened for night by name** (`DIM` in `palette.js`). A new one that isn't listed there glows.
* **One number drawn from an old run moves everything after it**, on every old chart. Hence a run of its own for each feature.
* **The biggest squadrons have bigger zones**, so a piece that finds room in a duel may find none with sixteen long ships a side. Check both (`--ships=16`).

**Limits**

| Limit | Where | Matters when |
| --- | --- | --- |
| How far one chart may span | `SPAN_MAX`, `chart.js` | The land is longer than the largest island: charting costs time by its area |
| The land an island may have | `LAND`, `FORMS`, `chart.js` | It's a different size: give it a form of its own |
| The open sea begins at one depth | `OPEN`, `chart.js` | Something must be seen or felt deeper than the deepest ship draws |
| A mainland is far bigger than an island | `SQUARE`, `BEYOND`, `land.js` | Its ground and its rocks are painted a square at a time, nearest the glass first, and only as far as the map's edge. Anything slow to paint must go in one of those jobs, or the phone stalls |
| The painted tiles, shared by all the land in sight | `TILES_KEPT`, `land.js` | There's much more land than now: a phone allows little canvas |
| Milliseconds a frame for painting tiles | `PAINT_MS`, `land.js` | Its picture is slow to stamp: it fills in late as the glass moves |

**What the model can't do**

* **A map doesn't choose the battle.** The ships, the light and whether there's a wind are the player's, and the wind's quarter comes from the code without a thought for the land. A
  map that needs one (a lee shore) needs a new rule for it.
* **Every map is the same square of sea** (`MAP`), with the fleets the same distance apart (`DEPLOY`).
* **The land stands still.** The charts, the fields and the painted tiles are made once. Tides, drifting ice or a shifting bank
  would have to be ships' business (like a raft), or a line that moves over a bank that doesn't.
* **One height at each point.** No arches, no overhanging cliffs, nothing to sail under.
* **Rocks are ellipses**, all lying the same way. A long wreck or a jetty is a row of them, or a new shape to test hulls against.
* **It has no side, crew or guns.** Whatever fights is a force.
* **It never hides a ship.** Anything that would (fog, tall cliffs in front of a ship) goes against a standing decision (section 7), so ask first.

---

## 5. The trials

Every new map, or change to one, goes through all of these; one with no new terrain may skip those marked †. Put right what fails, and tell the owner only of what you
can't (steps 13 and 15). The mark says where to look.

* ***chart***: `node lab/chart-check.mjs <kind>` decides it, over a dozen codes in a few seconds. Then once with `--codes=60`, and once with `--ships=16`. Then `mixed --codes=60`: maps with every choice at random. All three tools take a map's number in place of its name.
* ***port***: `node lab/port-check.mjs <port>`, for a port only: that no ship can come in without passing under its guns (section 1, *Its defences*).
* ***surf***: `node lab/surf-check.cjs <kind>` decides it: it looks for every mark of moving water where it's really drawn, all through its swing. Once with `--codes=6`.
* ***picture***: judge it by eye on `node lab/map-snap.cjs <kind> <code> <file.png>`: the whole map, and one piece of its land (`--piece=<n>`) at each step of the glass, from
  the game itself. Again with `--night`, and with `--page` as a player sees it on a phone. Never judge by one code.
* ***script***: `node lab/ship-check.mjs`, whose B18 checks every hull against banks of its own and the first island (`surveyOf()`). To
  try your terrain, change that for a chart of yours while you run it.
* ***bench***: `lab/grounding.html`, by hand.
* ***game***: only the game itself shows it.

A pass from the tools isn't a pass for what they don't check. They can say nobody is walled in; they can't say it looks like an estuary.

### The map

| | Check | Where |
| --- | --- | --- |
| M1 | It's known for that map, and no other, from its whole-map picture, on every one of a dozen codes | picture |
| M2 | What the brief puts between, beside and behind the fleets is there on every chart | picture |
| M3 | A dozen codes are a dozen different charts, none of them broken, bare or cut off | picture |
| M4 | Every battle begins with every ship afloat, for one ship a side and for sixteen | chart |
| M5 | A ship of the line can reach the enemy and the map's edge, from either side | chart |
| M6 | It favours neither side: over many duels of like ships each wins about as often | duels, below |
| M7 | Duels there end about as often as on open sea. If the computer's ships dither or lie idle now and then, note it and go on: it's another job (section 7) | duels, below |
| M8 | A battle there is what the brief said it would be, for the smallest ships and the largest | game |
| M9 | The same code gives the same chart, twice running and in another browser | chart; step 5's rule for the rest |
| M10 | Charting and painting take no longer than the maps we have (about 1.5 s for a shore, on a desktop), nor a frame with the most land in sight; the game never stalls as it begins | chart; game |
| M11 | It can be chosen, is still chosen after the page is reloaded, its code can be typed again, and the report names it | game |
| M12 | Nothing on the battle page moves as it's chosen, and it fits at 360×640 | game |
| M13 | Every map and hull that wasn't meant to change is exactly as before | chart, and script with `--seeded` |

**Duels.** `lab/ship-duels.mjs` fights on open sea. For M6 and M7, take a copy of it (in `lab/`, not to be kept): give each duel a code and the map's kind, lay the land with `layLand` as `chart-check.mjs`
does, set `combat.land`, and pass it to `planEnemyMove` as `island`. Set the length of battles and the share undecided beside the figures in
`CLAUDE.md` (**Testing**), which were taken in the same way.

### Visual

| | Check | Where |
| --- | --- | --- |
| V1 | † Each new type is known for what it is at a glance, and can't be mistaken for any other terrain | picture |
| V2 | Shoal water still reads as water, and dry land as dry, wherever they meet | picture |
| V3 | What's drawn is what's struck: a ship touches just where the shore, the rock or her own gold line is painted | bench |
| V4 | † The water's bands step at the three draughts, and can be told apart over this bottom | picture |
| V5 | † It holds together at every step of the glass, giving up its detail in the order `TERRAIN.md` sets, with no part crisp beside a blurred one | picture |
| V6 | † As far out as the glass goes, on a desktop and on a phone, its trees and rocks are still drawn, and it's still known for what it is | picture |
| V7 | Nothing in it reads as man-made that isn't: no grids, rings, zigzags, contour lines or round blobs, in its shapes or in how they lie | picture |
| V8 | † Its materials keep to their own ramps and meet cleanly, with no muddy mixing, half-transparent pixels or outlines | picture |
| V9 | † It's lit from the upper left; shadows fall down and to the right, in the shape of what throws them | picture |
| V10 | † Things stand to scale by a sailor and a frigate, and only things that stand up are tilted | picture, game |
| V11 | The water's marks (surf, breakers, ripples, the foam round a rock) pass behind every rock, tree and block, and never over one | surf, then picture close in |
| V12 | † By night it's moonlit with the rest, the water dark enough for ships to stand out | picture |
| V13 | Ships, their shadows, the course ring, the arcs and the gold line all show clearly over it | game |
| V14 | † A ball or a hull striking it throws up its own stuff, not another's | bench, game |
| V15 | No mark of the water lies on dry land: the foam round a rock stops where the beach begins | surf, then picture close in |
| V16 | What stands in front hides what's behind it: look where a rock meets the shore, where two rocks touch, where a tree leans over water, and where a shadow falls across both | picture close in |
| V17 | Whatever is drawn round a thing suits where it stands: no foam, wet edge or ripple about a rock ashore, no dust or dry stones about one in the sea | picture close in |
| V18 | Nothing is cut off or smeared at the edge of a painted square, of the chart, or beyond the map's edge | picture, with the edge in sight |
| V19 | † No blotches: every patch of colour has standing on it what makes it that colour, and low or empty ground (a spit, a bar, the back of a beach, an islet) is plain sand. Look at Foliage bare, sparse and thick, close in and as far out as the glass goes | picture |

### Behavioural

| | Check | Where |
| --- | --- | --- |
| B1 | † Each class of ship is stopped at its own line and no other, at any speed, and never climbs past the shore | bench, script |
| B2 | † She's held, holed or stopped as the owner said, and no differently from anything it's meant to behave like | bench |
| B3 | † Aground she lies exactly where she is, whoever shoves or tows her, and can always work off | bench, script |
| B4 | No ship is left wedged, or shaking, between two pieces of it | bench, game |
| B5 | † Shot stops on it or flies over as its height says, and gun captains hold their fire when it's in the way | game |
| B6 | The plotted course turns gold wherever it would harm her: nobody comes to grief on it unwarned | bench |
| B7 | The computer's ships keep off it, find their way round it and work off it. (Only that: not whether they fight cleverly there) | game |
| B8 | Boats pull round it, rafts fetch up on it, and fleets in line follow their flagship past it | game |

---

## 6. Why it is this way

* **One chart for rules and picture**, because a captain who strikes something he couldn't see feels cheated, and no second
  copy can drift out of true.
* **A smooth depth, but three draughts**, so that each painted line means one thing: a ship of this class grounds here.
* **Two bottoms, held or holed**, because that's the only difference a player acts on. He keeps off both, and off rock by more.
* **A code, not a saved map**, so a battle can be fought again or passed to a friend with five figures.
* **A run of numbers for each feature**, so the next thing added never spoils the maps people know.
* **Made once at the start, never as the ships sail**, because making land in mid-battle stutters a phone and eats its memory.
* **The rules know nothing of maps, nor of how many islands there are**, so a new map changes no rule.
* **Maps are made of terrain types, not drawn whole**, so whatever is made for one map is there for the next.

---

## 7. Decisions

**Standing**

* **A map is the end of the job.** Terrain types are what it's made of.
* **Nothing new goes on a map until the owner has passed a close-up picture of it** (step 4).
* **A shore map has little land, and most of that is repeated** (section 1, the pattern for any shore).
* **The computer's cleverness in battle is a separate job.** A map must be one its ships can sail: not walled in, driven ashore or left aground for good. Beyond that, stand-offs, idle ships and poor
  tactics are not the map's to mend, nor a reason to hold it back. Don't tune `ai.js` for a map; write down what you saw in `PLANS/terrain.md` for whoever takes that job on.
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
* Batteries ashore, forts and a port's other defences are forces, not terrain, and never part of a map or its chart. The present thinking is to
  treat each as a ship that doesn't move (`PLANS/terrain.md`).
* **The Barbary Coast** (the owner's brief): its shore unbroken along the south, with bays, headlands and some spits; the fleets on any bearing; no buildings.
  Shot carries over all its sand, and only bare rock stops it. Passed close up: broken blocks, long ridges of dunes, date palms and scrub, the oasis, the dry gully, the spit and
  lagoon, the stacks and low rocks.
* **Every map may be changed by the player**, on a page of its own, and his changes go into its number. The balance of beach and rock is every shore's, islands' too.
* **One biome for a whole map**, one of `CLIMES` (`atlas.js`), its mainland and islands always alike (`clime`). It never moves anything: the same number but for that is the same land in other colours.
  The rocky tropic shore is passed (ledges, blocks, low rocks, stacks, and how jungle and beach meet it). So is
  the jungle mainland (`jungle.js`, `lab/jungle.html`): the beach and the jungle's edge, a canopy of all sorts, closed into a roof or sparse (`GROVES`), the stream
  and its mouth, the mangroves, the granite point and the dome. The tropic islands have the same trees. So are desert islands
  (`sands` in `desert.js`, `lab/sands.html`).
* **Four more kinds of land for the Mediterranean**, chosen by the owner: white limestone and pines, the dry Aegean, olives and vines, marsh and lagoon. All four are passed, and on the map page (`mediterranean.js`;
  `lab/biomes.html` shows any kind of land at the same nine places, `?look=`). Nothing
  behaves in a new way: the limestone and olive country stop shot at the height of their trees, as a jungle does, and the Aegean and the marsh are as low as a desert's sand, where only bare rock does. The owner turned down blotches of colour on ground where nothing stands (V19), salt pans in the marsh and olives in rows on an island: planted ground is for a mainland, and an island's trees grow wild.
* **Animals and people ashore** are in the game, by the Fauna slider. How they work, and how to add one, is in `PLANS/fauna.md`.
* **Foliage runs evenly from sparse to thick** on every kind of land: on a jungle mainland, lone trees and small groves, bigger groves, woods with glades in them, then the closed roof.
* **One Islands map**, with a slider from none to many, not one map for an island and another for several.
* **Where two coasts meet**, one runs round into the other in a long sweeping curve, not a right angle nor a straight slant.
* **A map asks 100 MB of a phone at most** (`MB_MOST`, shown on the map page). New land must keep the heaviest map under it: run `node lab/map-weight.cjs`, and put
  `weighs` (`sketch.js`) right for anything new. Foliage costs next to nothing, however thick, as every tree is stamped from the same few pictures.
* **A stream runs out into the sea**: no surf breaks across its mouth and no edge of colour marks where the sea begins, but its water goes on out in a widening tongue and is
  lost in the shallows (`outflow` in `coast.js`; a look's `sea` and `calm`).
* **Nothing about land is worked out at first sight of it** in a battle: a new area's shapes and patches are made in `paintGround`, a step at a time.
* **Islands begin all beach**; the player's Shore slider puts the rock on them. A slider for what's ashore never moves an island.
* The map runs on past its east and west edges as if in a looking-glass: it saves time and memory over making more coast.
* Water's marks go behind whatever stands, and never on land.
* A town is scenery: no side holds it, nobody fights in it, and nothing in it is damaged. But its houses and walls stop shot from low guns, and not from guns on raised ground.

**Dropped**

| Idea | Why |
| --- | --- |
| Mud that holds a ship harder than sand | The owner's call: if a ship is stuck, she's stuck |
| Raised mountains, terraces and cliffs seen from above | Never read rightly, however they were shaded (`TERRAIN.md`, section 6) |
| Heaped crowns for a jungle's roof, and crowns all of big leaves or all broad ones | The heaped ones looked like broccoli; of three others shown the owner chose all sorts mixed |
| Mangroves on long pale roots | They looked like spiders; the owner went back to the first, their roots hardly showing |
| Lava and beds of sandstone for the island's rock | Made, and liked less than granite. They may suit another place |
| Smooth slickrock and tilted beds for the desert's rock, and crescent dunes | Shown beside the broken blocks and long ridges, which the owner chose |
| Fewer, bigger outcrops inland | Tried with the shore moved south; the owner kept them as they were, and it saved no time |
| A coast that's all bays, all spits, or one great cape | Shown as three recipes; the owner chose bays and headlands with some spits |
| Heaving guns over to float off | No player could tell how many it would take, and it moved her painted line |
| Ships stuck for good | Being aground should be a trouble, not the end of the battle |
| A coast made as the ships sail along it | Stutters a phone |
| The crisp picture blending into a blur | Reads as fog |

**Parked** (more in `PLANS/terrain.md`, **What's next**)

* **More maps:** a strait, a coast in another climate, and maps in other climates, temperate or Arctic. A climate would be a map's own, unless
  the owner wants it as a choice beside the map: ask.
* Fixed things such as a wreck or a beacon.
* **Towns in other styles** (Ottoman, Italian, Spanish...), which the owner wants later. How one is made is in section 1, *Ports*; Tripoli's is built. Towns are
  scenery and their defences are forces (above), so a style is a new look and no rule changes for it. Only the quays and moles are new to a hull: a
  straight wall with deep water beside it. The map should leave low, open ground where a fort could stand.
* The computer using shoals against a deeper enemy.
* Kedging, tides, a wind shadow under high land.

---

## 8. Adding a kind of land

A biome is one more answer to `clime`. The coastline, the depths, the shoals and where everything lies are shared by all of them, so it's a look (and what stops shot), not new
charts. The number has room for sixteen. Once its pieces are passed (step 4), these must all know of it:

| Where | What |
| --- | --- |
| `CLIMES` in `atlas.js` | Its line, last in the list: its name on the page (one word fits best), its `look`, its islands' if that's another (`isle`), what its rock is (`stone`), and its `soil` if what grows there is low. The coast, the islands, the page's list and the height it stands for shot (`top()`: with a `soil`, only rock stops a ball) all go by it |
| `effects.js` | What flies up from its `stone` and its `soil` (`CLODS`, `DUST`), by the names `ground()` gives |
| Its foliage | The five steps of Foliage come as `recipe.grown`, 0 to 4. Colour and planting go by the same noise (step 7, V19) |
| `LOOKS` in `land.js` | Two looks, a mainland's and an island's. An island has no `lie`: no streams, no back country, no distance from the shore |
| Its ramps | `DAY` in `palette.js`, and `NAMES` in `land.js`; `DIM` if any is water |
| `LANDS` and `HELD` in `sketch.js` | Its colours in the little picture, and what it weighs (check with `map-weight.cjs`) |
| `FAUNA` in `fauna.js`, `PEOPLE` in `folk.js` | Four animals or so of all sizes, one at least a bird that flies, and one or two people at their work (`PLANS/fauna.md`); its look's name in `homeOf` (`ashore.js`), and its `pool` or `thick` if there's water or a crop to keep off |
| `lab/` | A page of close-ups by the game's own painter, kept for the next change: `sands.html` is the shortest to copy |
| The tools | `chart-check.mjs mixed`, `surf-check.cjs` on a mainland and on rocky islands, by number, and `map-snap.cjs` by night |

---

## 9. What building the first ones taught

**Showing things to the owner**

* **Show choices side by side**: the same spot, the same light, the same size, two or three ways, on one sheet with a name over each. A yes or no comes back in a word. Pictures of different spots get judged as spots.
* **Commit each version shown** before changing it. The mangroves went from the first try to bolder roots and back to the first, which was still there to go back to.
* **Asked for more of something, change that one thing, and by less than you think.** "More prominent roots" was answered with spiders.
* **A picture to a question.** Show the piece at the usual framing first, as that's how it's seen, and closer second.
* **Say what will change on maps he already has**, before he finds it.

**Drawing**

* **Paint leaves, not balls.** Crowns shaded as lumps read as broccoli. A crown is dabs of light over dabs of dark, the far side first, with a ragged edge.
* **Mix kinds, not colours.** Trees of several shapes in greens close to each other look like a wood; one shape in several greens looks like spots.
* **Shadows want more body than what throws them.** Thin fronds cast a shadow of spokes until it was widened.
* **Bare rock needs something standing on it.** A patch of rubble alone looks like a stain; heap blocks toward its middle and it's a hill.
* **Look at a repeated patch from as far out as the glass goes.** What's right close to may lie in rows from there. The bigger the blobs in it, the bigger the patch: at least 768 units if it has groves or dunes in it.
* **Keep roughness meant for the coast at the coast.** Noise added to a shore's height without fading it inland dug pools in the land and made it slow and heavy as well.
* **Two kinds of ground meet by one sharing its edge with the other**: a stream's colour goes on into the sea, and no surf breaks across it.

**Sliders**

* **Put all five steps side by side, at the shore and inland.** Two that look alike in either place are one step wasted; a leap between two is a step missing.
* **A slider for what's on the land must not move the land.** Lay it bare first, then dress it (`layLand`). A run of numbers of its own isn't enough, if a changed shape can fail to fit.
* **Leave room in the number** when an answer may get more kinds (`of` in `CHOICES`). Adding it later would change every number kept.

**Measuring**

* **Doubt a figure that's too tidy.** Two maps once gave the very same duels to the last digit: the script never gave the ships the orders `planEnemyMove` handed back, and they only drifted. Count
  broadsides and hits as well as turns, so it's plain that a battle was fought.
* **When a check fails, find out which is wrong, the map or the check.** `chart-check mixed` once asked for a kind of land that didn't exist yet, and the game was right to refuse it.

**Speed and memory**

* **Test the heaviest mixture, not the map you're making**: mainland on all four sides, everything at its most, over many seeds. Several slow things have shown only there.
* **The usual fault is asking about everything at every point.** Painting one rock asked after every rock on the map; asking only of those near it (`rockNear`) halved the time and changed nothing.
* **Prove a shortcut changes nothing**: compare its answers with the slow way's at thousands of points, or two pictures pixel by pixel.
* **What costs memory is pictures of single things, not how much is drawn.** Trees are nearly free, since a few are stamped over and over. A shape costs by the length of its edge.
* **Look for stutter with the processor slowed four times** and the glass carried along the shore. A desktop hides it.
* **Three hands at once is as much as the machine will bear** for the lab's tools, and times taken with others running are no use.
