# Building batteries: the fort builder's guide

For an agent adding a new type of gun battery, or changing one. The two we have, the straight **Gun battery** and the
three-cornered **Bastion battery**, are built and in the game. Read `CLAUDE.md` first, then this. A battery is coded as
a ship that never moves, so it shares the shipyard, the fingerprints and the tools with the ships: where this says so, go
to `GUIDES/ship-types.md`, and only to the part named. Most of that guide (lines, masts, rig, speed, turning, hold, draught) has nothing
to do with a battery.

1. How a battery is made, and which file decides what
2. What to settle with the owner first, and which kind of job yours is
3. Building it, step by step
4. What a plan must provide
5. How it behaves: the rules every battery shares
6. Traps
7. The trials
8. Decisions taken and ideas dropped, so they aren't proposed again without new reason

The numbers live in `FORT`, `BASTION` and `FURNACE` (`js/config.js`), each with its meaning; they're given here only where the
reasoning needs them.

---

## 1. How a battery is made

```
HULLS (config.js)  →  design  →  fortStats (shipyard.js)  →  Ship, Shipboard        what it does
  fort: true         designOf, fit     fortPlan → FortPlan (fortPlan.js)  →  fortArt.js, ShipArt     how it looks
```

* **It's a hull marked `fort`.** Everything that takes a ship takes one: crew, guns, boarding, fire, the cards, the shipyard, the
  computer. Ask `ship.fort` or `plan.fort` for what differs. It has no masts, hold, holes below water, helm, tow, fleet, draught or course.
* **Its shape comes from its plan, and from nowhere else.** The plan (`fortPlan.js`) says where the walls, guns, gaps, platform,
  stairs, yard and open side are. Shot, walking, drawing, the explosion and the ruin all ask it. So a new shape is a new plan, and
  most of the game follows.
* **Its own frame** is a ship's: +x toward the enemy, +y to its right. So the straight one is *broad in the beam* and shallow: a gun
  more makes it broader, not longer. A gun is about 5 units from the next, a man about 1 by 1.5, a frigate 34 long.

| File | Its part |
| --- | --- |
| `config.js` | `HULLS` entry; `FORT` (what all batteries share), a block of its own for a new shape (as `BASTION`), `FURNACE` |
| `fortPlan.js` | The layout (`straight`, `bastion`: data) and the plan's class (`FortPlan`, `BastionPlan`: the answers) |
| `shipyard.js` | How many guns it may have, its size and berths, its stats (`fortStats`), the call to `fortPlan` |
| `shipboard.js` | The walls and their wear (`wallMet`, `#wear`), the carriers, the people running clear |
| `fortArt.js` | Paints it from a map of heights (`partAt`), its worn walls (`paintWorn`) and its ruin (`ruinOf`) |
| `shipArt.js`, `fireArt.js` | Lays its long shadow (`#fortShadow`) and its furnace (`#furnace`); its explosion (`FortBlast`, `Ruin`) |
| `deckView.js`, `picker.js` | Its condition panel (guns in a row, walls as bars); its choices in the shipyard |
| `ai.js` | How it's fought (`manBattery`), and how ships deal with one (`STORM`, `FORT_LAST`, `dread`, `pastWalls`) |

---

## 2. Before you start

Fill in the brief yourself and let the owner correct it, as in section 2 of `GUIDES/ship-types.md`. These are the things to settle:

| | What you need to know |
| --- | --- |
| **Looks** | Its shape from above, with a real one to go by if there is one |
| | Which sides have walls, and which are open: the way in and out |
| | Its corners: sharp, or rounded a bit |
| | Stone, timber, or either as the player chooses |
| **Its part** | How many guns, fewest and most, and whether the fewest is for each side or for the whole of it |
| | Which ways the guns face. **More than two ways is a decision for the owner** (section 6) |
| | Its weak side: where it can be stormed, and where its guns can't reach |
| | Whether it may have a furnace, and how many guns make it need two |
| | What the player may change about it (today: its guns, its crew, stone or timber, a furnace or none) |

* **Look for its blind ground before you build**, and tell the owner where it lies. It's part of what they're choosing.
* **It needs a weakness.** The straight one is helpless from behind, the bastion from behind and close under its point.

| Job | Examples | What it takes |
| --- | --- | --- |
| **Numbers only** | Thicker walls, a slower furnace, more guns | `config.js`, then the trials |
| **A new layout of a shape we have** | A straight battery with a longer yard | Its layout function; perhaps its size in `shipyard.js` |
| **A new shape, guns facing one or two ways, no inward corners** | A half-moon, a square redoubt with one or two gun walls | All of section 3 |
| **A new shape with inward corners, or guns facing three ways or more** | A star fort | The above, and the work in section 6. Tell the owner first |
| **A new kind of part** | A tower, a gate, a mortar bed | Rules for both sides, the computer, the panel, README; follow `CLAUDE.md`'s checklists |
| **A battery ashore** | On a headland | Built, in a port (`posts` in `ports.js`): it may stand on the beach, `DEPLOY.shore` off the waterline or twice that inland (`afloat`). Men get to it on foot, from the water or from another battery (section 5). It's drawn as the front of a fort, in that fort's stone (`ship.stone`; section 5 of `GUIDES/port-types.md`). Elsewhere it still stands in the sea |

---

## 3. Building it, step by step

1. **Take the fingerprints** (somewhere outside the repository): `node lab/ship-check.mjs --seeded > before.txt` and
   `node lab/same-battle.mjs`. They prove the ships unchanged, but nothing about batteries (`--seeded` gives every battery the same
   line, as one never moves, and `same-battle` has none in it). So if you touch `FortPlan` or anything both types use, also write a short seeded battle with
   the types you aren't changing, and compare its events before and after.
2. **Enter it in `HULLS`**: `fort: true`, a mark of its own (as `bastion: true`), no masts, pumps, ports or helm, and `start`. Put its shape's numbers in a
   frozen block beside `BASTION`.
3. **Teach the shipyard its size**, wherever `h.bastion` or `h.fort` is asked in `shipyard.js`: the bounds of `extra`, its length and beam, its
   number of guns (`fortGuns`), and the call to `fortPlan`. The player's choice of guns is `extra`, never `guns`.
4. **Write its layout and its plan's class** (section 4), and choose it in `fortPlan`. Extend the nearest class and override only what
   differs. Lay out every number of guns it allows, with and without a furnace.
5. **Look at it**: let `lab/battery.html` know the hull (`HULL`, `more`, `wide`), then
   `node lab/snap.cjs "battery.html?hull=<hull>&only=close" fort.png`. Show the owner this early, before the fine work.
6. **Shoot at it, march its people about, burn it, blow it up**, with the trials in section 7. The painter and the explosion should need nothing new. If they do, ask
   whether the plan could answer instead.
7. **The panel, the shipyard page and the arcs**: its guns laid out left to right with a bar over each for its wall (`deckView.js`), a line of
   what it is (`notes` in `picker.js`), its firing arcs, and any blind ground marked with them (`plan.blind`, `#blind` in `overlay.js`). By `GUIDES/interface-design.md`, at 390×664 and 360×640.
8. **The computer**: check it fights from it, on every side of it that has guns, and that ships come at its weak side.
9. **README** (its row in **Ships**, and **Batteries** if a player needs to know something new), this guide (section 8), and `CLAUDE.md` only if a rule outside
    batteries must now know of it.
10. **Compare the fingerprints**, run the trials again after every fix, and report to the owner as in step 14 of `GUIDES/ship-types.md`: pictures,
    how it fights, what you chose yourself, and only the checks that failed.

---

## 4. What a plan must provide

**The layout** (data, from a function of the number of guns, the wall and the furnace). Begin with `ASHORE`, and give:

* `length`, `beam`, `lines`, `top`, and `outline`: the corners the hull tests use, which must be **convex**.
* The guns. All facing one way, `bowGuns`, along +x: then its one battery is `BOW` and the ship is `bowOnly`. Facing two ways, `faceGuns` (each with its `side` and the way it
  faces, `a`) and `splay`, how far off the bow each wall faces: then its batteries are the ordinary `port` and `starboard`. Place anything about a gun by `behind(g, back, across)`.
  A gun stands `FORT.gunAt` forward, 3 units in from the outer face, so that its muzzle (`RUN_OUT` ahead of it) lies in the neck of its embrasure: its shot sets out from there, and it's trained about it. Keep guns at least 5 units apart, or their embrasures run into one another.
* `sections`: the lengths of wall that wear down and fall, one before each gun, and any others, each with its `face` (`'bow'` for a full wall, `'side'` for a thinner one)
  and the box round it. `stout` makes a longer one stand more.
* `deck`: the platform, with a stair (`ladders`) behind every two or three guns.
* `steps` to the magazine, a `pile` of shot, and with a furnace `furnaces`, each with its own `pile`, where a man stands to `load` it and to `draw` from it, and which way the balls roll (`dir`).
* `helm` (only the middle of its platform: nobody steers it, and it has no captain), `staff` (its colours), `bowEdge`, `mark` (how broad a target it makes, if it isn't a box), and `blind` if it has blind ground off the bow.

**The answers** (the class). These are what the rest of the game asks:

| Asked by | Method | What it says |
| --- | --- | --- |
| Shot | `entry` | Where a ball from outside comes in over its edge, or that it passes by |
| | `wallAt`, `embrasureAt` | Whether wall stands at a point, and whether a gap is cut in it there |
| | `sectionBy`, `bySection` | Which section that is, and how far into it |
| | `wallMet` | Which wall stops it, coming in or going out. Shared: it marches along the shot's path, asking the above |
| | `letsIn` | The share of a volley from a bearing that would get in. For the computer |
| Men | `levelOf`, `floor`, `spot` | Platform or yard; how far to either side they may stand; the nearest place they can |
| | `ladderOf`, `onStair`, `byLadder` | Where the stairs are |
| | `viaLadder`, `dipsBetween` | Where a man must go first to get from here to there: by a stair, round a corner, round a furnace |
| | `deckGrid`, `railSpots`, `outward` | Where they stand to repel and to fire, and which way they look |
| | `dips`, `overOpening` | Where water can be reached for a fire; what's an opening and not floor |
| Pictures | `covers` | Whether any of it stands here. The explosion and ruin go by this |
| | `markAt`, `cornersOf` | Where a ball's mark is drawn; a section's corners, to cut a fallen one out of the shadow |

A shape whose walls all run round from one point is easiest reckoned as the bastion's is: `by(x, y)` gives how far in from the walls' outer face a point lies (`depth`)
and how far along them (`along`), and `pointOf` goes the other way. Nearly every answer is then a line. **Nothing outside `fortPlan.js` should
use `FORT`'s x and y figures for where a thing lies.**

---

## 5. How it behaves

True of every battery. A new type should need no change to these.

**Fixed.** `Ship.step` runs `#stand`, which holds it to its `moor`. Its mass is past giving, so a ship that runs into it comes off the worse.

**Walls.** No dice decide whether a wall is in the way: the shot's own path does, through the gaps as they're painted (`openAt`, from `FORT.embrasure`, is read by the rules and the painter
alike, so *what looks open is open*), and that goes for the battery's own shot as for the enemy's.

* **An embrasure is cut to its gun's arc.** It's narrowest at its neck (`neck`, `at`), within the wall, and opens from there both outward and inward as fast as the gun trains (`FORT.arcHalf`). So a gun fires clear of its wall right across its arc, and
  *any line it can fire out along can be fired in along*. About as much gets in from 45° off the front as from straight ahead. A wider arc opens the walls wider by itself, but at 5 units from gun to gun there's no room for much more than 45°.
* **Its own shot is stopped by its own wall** (`Combat.#intoOwnWall`, `Shipboard.ownWall`): the same `hit` event as any ball a wall stops, with `by` the battery itself. It leaves its mark and hurts nobody, and by our choice doesn't wear the wall. Round shot
  laid within the arc hardly ever does it. A fan of grape is as wide as the arc, so with the gun trained right round about half of it is lost; straight ahead, none. Musket balls aren't stopped going out: the men fire over the parapet.

**Ships aim at its guns** (`#chooseGun`, `markOn` in `combat.js`; the owner's). Each gun firing on it, a ship's or another battery's, is laid on one gun of its still on its carriage: one whose embrasure (or fallen section) lets that line in before one the wall hides, and of
those the one least fired at just now. With none left they fire at it at large, as at a ship. A new type needs only its guns' `x`, `y` and `side`. Six guns of stone, lying abeam and still (`FORT.laid`; a frigate, 8 turns, its guns silent): half its guns gone in about 2 turns at 20 units, 4 or 5 at 40 (a bastion, off one face, 3 and 5) and
8 at 70 or more, where the scatter is wider than any embrasure and aiming makes little difference. Fired on at large, it seldom lost half in the 8 turns at any range.

Stone stops every ball that meets it; a ball may smash through timber (`FORT.through`). Each ball stopped wears its section (`#wear`; `FORT.strength`,
`sideStrength`, `wears`) until it comes down and stops nothing. Events: `walled`, `breached`. `board.walls` holds what's `left` of each and which are `down`. `paintWorn` paints them on its damage
layer, never in the shared look. Its card, tab and panel show the walls in place of the water (`wallFrac`, `#walls`).

**Guns.** Heavy, `FORT.gunCrew` hands each whatever their weight, training `FORT.arcHalf` either way, which the embrasures are cut to. In the picture each is slewed about its muzzle (`#gun` in `shipArt.js`), so its barrel stays in its gap. `arcOf`, `facingOf` and `nearestOf` take
the plan: always pass it. For the way a side faces use `sideNormal`, never ±90°.

**Heated shot** (`AMMO.hot`, with `fire` its chance to set alight). Carriers (`stokers`, a duty only with a furnace) each belong to a furnace (their task's `target`, one of `board.furnaces`, whose `at` is its place in the plan). They take
`cold` balls from its pile and `hot` ones to the guns it serves (`#servedBy`: those nearest it of any furnace still working), and stand by with the next till the gun has fired (`#carry`; `c.shot`, `c.gun`, `c.bound`). Keeping the fire full comes
before standing by. A gun with nothing brought waits `FURNACE.patience` if one's on its way, then loads cold; with no carriers it always fires cold. Each ball in the fire is drawn in one of its rows, coloured by its heat (`hearthOf`).

**High ground** (`RAISED`, `bluffs.js`). A battery has the height of the ground under it (`ship.stand`): from 4.5 units up it's elevated and from 13.5 high, and with round shot, hot or cold, reaches 160 or 200 units to a low one's 125 (`reachOf`; the owner's: grape and chain gain nothing). It fires over whatever its ball
flies over, and can be hit back along the same flight. High and low can't hit each other within 30 units. Nothing about a new type needs to know of it, so long as its guns are laid and its walls struck by the code all batteries share.

**Its people.** A ship may send hands to it freely. Out of it (`maySendTo`; all the owner's rules):

* **To another battery, if there's a way to it by land** (`walk`, `afoot.js`), and they go by that way, on foot (an op whose `mode` is `foot`). One in the sea, as every battery is for now off a port, has none, and its people stay.
* **To the ship a man came from, always**, and to no other. He signs on with the battery as with any ship, but it's kept in `c.ship` what ship he was off (`#signOn`), however many batteries he goes through, till he's aboard her again. Each such ship still fighting is a target, and
  `transferTerms` and `send` count and send only her own men. They've berths in her, whoever else has come aboard. They go down to the water by the way the battery is stormed by (`Approach`), and by boat from there (`op.shore`; `mayPullTo` lets that boat be sent on to a battery or to that ship, `#haven` brings it back to a battery).
* **The battery's own people never go to a ship.**
* A party on foot whose goal is lost on the way turns back for the battery it left, or the nearest of its side it can walk to (`#marching`).

**Nobody need be in it.** `minCrewOf` is 0 and `needOf` too: it never strikes for want of hands, whether they were sent away or killed. Left empty it's still its side's, fires nothing, and may be manned again. The first enemy inside has it (`entered`; irons alone don't take it). It doesn't keep its side in the battle (`#inTheFight`), and its panel says it's empty.

With its last gun gone (`silent`) it holds on up to `FORT.leaveBy` for a party still mustering (`boarding.mustering`), may send every man, and then strikes (`evacuate` sends the computer's, and yours if you've sent none: to a battery, or home to their ship if there's none to walk to). It has no captain (`board.captain` null, by the owner's choice). One taken is held or spiked (`prizeTerms`, `ENDINGS`), never sailed.

**Boarded.** On low ground by the sea it's grappled, boarded and carried from a ship alongside as a ship is; raised, irons don't reach it (`steepTo`), and it's stormed from the land. Those who go over fight man to man as anywhere, with no captain on its side to put heart in it. When it yields, or there's nobody left in it to fight, it's theirs, and they sign on with it when it's held.

**Stormed on foot** (`afoot.js`). `boarding.#wayIn` says where a boat lands men for it. In the sea, that's off its open back or a section that's down (`breach`). Ashore, `Approach` works out once, from what men can stand on (`footing`: never a cliff's face, a wall, a house or
bare rock) and how steeply they can go, every way to its back and which water leads soonest to one; the party goes on foot (`#march`, a raft in all but name with its `march` set, each man at `c.afoot`), three abreast (`TRANSFER.abreast`, `besides`), and each man goes in as he comes up, waiting for nobody (the owner's). Its people stand to at the back meanwhile (`#standTo`), and
their muskets play on them (`musketAfoot`). A party going back to its ship goes down the same way to the boat. Anything new that's built has to be known to `footing`, and a wall must be a wall: nobody goes through one that's drawn.

**Fire and the magazine.** Stone never burns, and its floor is stone. A timber one's yard is `earth`, and shares of its deck are of `blaze.timber`. Ordered blown up (`burn`; `board.condemned`, for good) only the train to the magazine is
lit, and its people run (`board.fleeing`, job `flee`, unless the enemy's inside) out by the open side to `FORT.safe` off (`boarding.#runClear`, each at `c.afoot`), or down the way made for them where it's part of a port's fort (`#wayOut`), where they stand in the open: a raft in all but name (`ashore`, `drawStanders`). `blastAfoot` takes any not far
enough, and nobody inside lives.

**A shell on the steps.** Every battery's weakness (the owner's): a mortar's shell any part of which lands on its `plan.steps` goes bounding down them and blows it up, stone or wood. So every plan must have `steps`: their box is what the rules go by, their head
at −x and their foot, under the wall, at +x, as `Tumble` (`fireArt.js`) has the shell go down them. Their size and how far they lie from the walls say how likely a hit is: about 1 shell in 20 from a bomb ship lying still at 200 units with the range found, which
makes a stone battery last her about 27 turns (80 or more without it), and a wooden one about 10, as it did before, as it burns.

**Explosion and ruin.** `FortBlast` runs bursts out from the magazine over whatever ground the plan covers, and `Ruin` stands there for the rest of the battle, painted from the same map of heights broken down. Both ask only `partAt` and `fortCovers` for
the shape: **keep it so**. `ship.ruin` still parts hulls, with no blow to it (`ship.under` is what no longer does), and the computer steers round it (`inWay`).

**The computer.** It plans no course for one. `manBattery` lays each side on an enemy it bears on, with a shot of its own. Ships reckon a battery further off than a ship (`FORT_LAST`), stand off from its arc and walls (`dread`, `pastWalls`), storm it when they've the hands
(`STORM`, `storms`), and keep off one about to blow (`peril`).

---

## 6. Traps

**Things that go wrong without an error**

* **The arcs hide blind ground.** They're struck from the middle of the battery, but the guns stand off to the side. The bastion's seem to overlap from the point outward, yet each gun trains only 5° past dead ahead and
  their fire doesn't meet for some 60 units. So don't argue from the arcs: put a still ship at 25, 40, 60 and 90 units on every bearing, end on and side on, and count the shots fired. More guns don't cure it. Tell the owner, and mark it with the arcs.
* **Where shot sets out from matters.** It once set out from just outside the wall, so guns fired at 45° through solid stone, along lines nothing could come back by. Start it at the gun's muzzle, inside, and let the wall stop what it stops.
* **Men walk in straight lines.** They go through a furnace, or across the yard from platform to platform, unless `viaLadder` gives them a corner to go by. Watch the carriers at every number of guns: nobody may stand
  in a wall or a furnace, and one about to step round a corner mustn't dither there.
* **The ground a battery stands on may still have its rocks and trees.** To shot, land stands as high as what's on it (`Island.top`), and Fort Lamalgue, on a bluff of bare rock but not built up, had 9 units of boulders reckoned over more than half its floor: every shell burst
  on them in the air, and none ever hurt it. The yard of a fort (`survey.works`) is now bare ground, and a shell once over a battery falls till it strikes the battery (`#shellDown`). Try a shell dead on the steps of each battery of a new port, from all round, and see `downSteps`, never `burst` with no `ship`.
* **The far guns starve.** Enough heat isn't enough: a ball must be carried there in time. Two carriers a gun, one waiting, and a second furnace for a long battery are what keep the end guns hot. Count the shots fired hot and cold for each gun.
* **A burn order isn't a fire.** On a battery `setAlight` only lights the train. To see one burn, in a test or a picture, use `board.ignite`.
* **A base class calls your methods before you exist.** `DeckPlan`'s constructor asks for the grid and the rail's posts, so a method they use can't be private (`#`) to your class, nor lean on a field set after `super`.
* **Shadows of fallen walls leave specks** along the cut: cut a little wide of the section (`cornersOf`).
* **`splay` stands for *bastion* in a few places** (`hitbox.js`, `shipArt.js`, `fortArt.js`, `ship.js`, `combat.js`, `deckView.js`). Look at each with your shape in mind: some mean "guns face two ways", others "it isn't a box".
* **Hot and cold are both round shot.** Use `isRound` and `servesFor`, never `ammo === 'round'`.
* **It's "it", not "she".** Any words that name a ship on the screen need the other for a battery.
* **At most 10 guns** have been tried, and the condition panel is full at that on a 360 px screen.

**What it can't do yet**

* **Guns facing more than two ways.** Everything the player presses is one of two sides: a shot button each, a battery each, a half of the panel each. A star needs the owner to say how its guns are loaded and fired
  (perhaps all alike, by one button), then batteries of its own in `batteries`, `facingOf` and `arcOf`, and in the arcs and the panel.
* **Inward corners.** `outline` must be convex, as the hull tests are (`hullOverlap`). A star would be struck, rammed and grappled at the line between its points, where nothing's drawn. It needs a test of several
  convex pieces, and that runs for every pair of ships every step, so keep the cheap rejects before it.
* **More than one level of guns** in one battery.

---

## 7. The trials

Put right what fails, and tell the owner only of what you can't. Commands are run from the repository, and most take under half a minute.

**By script.** `node lab/ship-check.mjs <hull>`, at every number of guns where it matters. Of the ships' checks (`GUIDES/ship-types.md`, section 5) it makes those that mean anything here: V2, V6, V9, B2, B8, B14 (no hull inside another), B15 and B17. In place of those about a ship's
way, helm, hold, masts and bottom it makes these:

| | Check |
| --- | --- |
| F1 | It never stirs, whatever runs into it, and takes in no water |
| F2 | Its walls stop shot: through every embrasure as drawn, on any slant, and nowhere else in stone; nearly all by the open side; a section hammered long enough comes down, timber far sooner than stone, and then stops nothing |
| F3 | It fires hot shot with a furnace, and cold when the furnace is down |
| F4 | Its last gun gone, its people walk to another battery on the same shore, never to one across water nor to a ship, and it strikes; emptied to the last man, it doesn't strike, and fires nothing |
| F5 | Ordered blown up, it goes in the third turn, with nine in ten of its people clear |
| F6 | Its own shot: at every number of guns, each gun fires clear of its walls right across its arc, and can be fired on along the same lines; further round the wall stops it, unless it's down. In a battle, laid as far round as it goes, hardly any round shot hits its own wall, and some of its grape does |

F2 aims by the shape, so a new shape needs its own version, as `bastionWalls` is the bastion's, and so may V6's and B8's boxes. Teach a check the shape; never loosen it to pass.

**By eye.** `node lab/snap.cjs "battery.html?hull=<hull>&only=<part>" <file.png>`, where the part is `close`, `trained`, `heat`, `sizes`, `round`, `walls`, `hurt` or `blast`, and `&guns=2,10`, `&wall=stone,wood`, `&at=0.6,60` and `&night=1` narrow it. Look for:

| | Check | Part |
| --- | --- | --- |
| E1 | Its shape is plain at a glance, stone and timber tell apart, and gun, gap and wall line up | `close`, `sizes` |
| E2 | Lit from the upper left on every heading, with a strong shadow down and to the right | `round` |
| E3 | Nothing lies on anything else, at every number of guns, with one furnace, two and none | `sizes` |
| E4 | Carriers walk by the stairs and round the furnace, one waits by each gun, and the balls in the fire redden along their rows | `heat` |
| E5 | Walls wear by steps, a fallen section lies in rubble, and its shadow goes with it | `walls` |
| E6 | Flames keep to timber; blood and marks lie on its floor and walls | `hurt` |
| E7 | The explosion covers its shape and no more, at its shortest and longest, and leaves a ruin of the same shape | `blast` |
| E8 | All of it by night | `&night=1` |
| E9 | Its guns trained as far round as they go: every barrel lies in its embrasure, and no carriage in a wall | `trained` |

**In the game**, at 390×664 and 360×640, watching for page errors:

| | Check |
| --- | --- |
| G1 | It can be chosen in the shipyard with every number of guns, and is still there after a reload |
| G2 | It's placed and turned in the zone, with no speed knob |
| G3 | Its arcs, and any blind ground, are where its guns truly reach |
| G4 | Each shot button loads its own side, and its fire order fires it |
| G5 | Its panel fits: guns in order, wall bars falling as walls wear, empty with no cross once down |
| G6 | It can be stormed from its open side, held, spiked and blown up |
| G7 | A few turns with both types, ships, a bomb ship and an oared hull together run without error |

---

## 8. Decisions

**Standing**

*Every battery*

* Coded as a ship that never moves, chosen in the shipyard like one. For now it's placed anywhere in the zone, in the sea, for testing.
* Heavy guns, bearing 45° either way, two hands each.
* Stone or timber, as the player chooses. A stone one's floor is stone too, and nothing on it burns.
* No foundations round it, but a strong shadow.
* A solid wall stops everything (a ball may smash through timber), the battery's own shot too; a shot gets in or out only by the gaps as drawn, and they're as wide as the guns' arc needs, so whatever a gun can fire on can fire back in at it. **That they're easier to hit for it is meant**: don't make it up to them elsewhere. Walls wear down in sections, timber soon and stone hardly ever.
* A ship's guns aim at its guns, one each, never at the wall at large, whoever commands her. Ships fire on ships as they always did.
* No walls inside it. Several stairs up to its platform.
* The magazine is underground: steps down, stone or wooden as it is.
* The furnace shows each ball heating as it rolls through. The shot is a pyramid, a layer higher than a gun's pile. Up to two carriers a gun, and one stands by it with the next red-hot ball, never waiting for it to fire before he sets off.
* Its people may be sent only to another battery, and only if they can walk to it. Those who came from a ship may always go back to her, by the shore and a boat, but to no other. A ship may send hands to it.
* No least number of hands: it may be emptied, and is still its side's, but does nothing.
* On high ground it fires over rocks and further (125, 160 and 200 units, round shot alone), can be hit in return, and is blind close under a cliff, in a small patch only.
* Silenced, it's beaten, but its spare people may get away before it strikes.
* Ordered blown up, its people must run to a safe distance; nobody left inside lives. It leaves a ruin in its own shape, whatever that is.
* Its panel shows its walls as upright bars that fall as they wear, as the sails' do, and low ones, so they take little room. One that's down is an empty bar, with no cross.

*The straight one*

* 2 to 10 guns in one line. The side walls end just behind the platform and wear down before the front. Two furnaces from 6 guns, one to each half.

*The bastion*

* A triangle: two sides hold the guns, at least two each and as many on one as the other (4 to 10 in all); the third is the open way in and out. The corner between the gun sides is a little rounded. No side walls. Two furnaces from 8 guns.
* **The blind ground close under its point is kept as a weakness.** It's marked with its arcs for the player, but **the computer isn't to be taught to use it**, so `arcTarget`, which judges from its middle, still says a ship there is under its guns.

**Dropped**

| Idea | Why |
| --- | --- |
| Foundations of rubble about it | Not wanted; a stronger shadow does the work |
| A magazine hut in the yard | It looked like a box, and a magazine would be underground |
| A chance for a wall to stop a shot | A solid wall stops everything; what gets in comes by the real gaps |
| Breaking in two as it blows up, like a ship | The halves drifted off like rafts, and it wouldn't suit a long one or a star; it leaves a ruin where it stood |
| Walls across the platform between the guns, and long side walls | Built, and the owner had them taken out |
| Narrow embrasures that the guns fired out of at any angle | The owner found it made batteries too strong: at many angles they could shoot out and nothing could shoot in |
| Carriers fetching a ball only when a gun wants one | The owner's wish: a man waits by each gun with the next, so it never waits for him |
| Turning the bastion's walls more to the front, or letting its guns swing further | Offered as cures for its blind ground; the owner chose to keep it |

**Parked**

* **A star fort.** Wants the two pieces of work in section 6, and the owner's word on how its guns are fired. The explosion and ruin are ready for it.
* **Batteries ashore on ordinary maps**, on a headland or a coast. In a port they're built (section 2; `GUIDES/port-types.md`), with a fort behind and a path for their people; elsewhere one still stands alone in the sea.
