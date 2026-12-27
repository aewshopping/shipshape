# Ground at three heights

A plan, and a sample picture (`lab/heights.html`, `lab/heights.js`). **None of it is in the game.** The owner asked for three levels: the ground as it is, *elevated* (a fort, a shelf of rock) and *high*
(a cliff), that can be seen, that let guns fire over low things such as rocks and be hit in return, and that carry shot further.

**Settled by the owner:** the reaches (125, 160, 200); that a cliff's guns are blind close underneath, in a small patch only; and high ground as **bluffs**, long and sloping away behind, never a flat round top, with no break in the line of
their foot. The bluffs as now drawn wait to be passed.

## The rule, as a player would read it

> Guns on **elevated** ground fire over rocks and trees, and reach further. Guns on a **cliff** fire over everything, and reach further still. Whatever can hit you, you can hit back, once you're near enough.

| | Stands | Its guns' muzzles | Reach | Fires over |
| --- | --- | --- | --- | --- |
| **Low** | 0 | 3 | 125, as now | Beaches and sand, as now |
| **Elevated** | 9 | 12 | 160 | Rocks, trees, low land, houses |
| **High** | 18 | 21 | 200 | Those, and elevated ground |

* **A level is 9 units**, because rocks and trees already stand 9 (`TERRAIN.crag`, `wood`). One step up looks just over them.
* **The ball's own flight decides**, not the level: `screened` would follow the path the ball will take, from the gun's height to the target's. The path is the same run backward, so being hit in return needs no rule. Between two low guns
  `screened` stays as it is, so no battle there is now changes.
* **A rock still shelters a ship lying close behind it**: within about 20 units of a rock 9 high (28 at 100 units from a shelf, 17 at 160 from a cliff).
* **Ships reach 125 whatever they fire at**, so a cliff has a ship under fire for 75 units before she can answer: 1.3 turns at 20 a second. A bomb ship's mortar (250) outreaches it, which gives her work only she can do.
* **Close under a cliff its guns can't be pointed down far enough**: nothing within 30 units of a gun, less than a frigate's length (the owner wants it small). Not for elevated ground. It makes no difference to the figures below, at 30 or at 40.
* **The ground under a battery gives its level**, a bluff's ground being of every height from its brow down to the land behind: from 4.5 units up it's elevated and from 13.5 high, so a battery well back on the slope is a lower one.

## What it does to Tripoli

`lab/port-check.mjs` with a level and a reach to each battery (a trial, not in the repo), six batteries, a frigate's cheapest way in:

| | Turns under fire |
| --- | --- |
| All on low ground, reach 125 | 0 |
| All low, reach 200 | 0 (the two on the reef see nothing over its rocks) |
| Shelves and a cliff, reach still 125 | 0 |
| Shelves and a cliff, 125 / 150 / 175 | 0 |
| Reef and castle elevated, 125 / 160 / 200 | 1.0 |
| The great shoal's battery elevated too, on a stone tower, and the English fort on a cliff | 1.7 |
| And the mole's elevated | 2.3 (a brig 2.1) |

So height without reach does nothing there, nor reach without height; together they nearly close it. The aim is 3. A gunboat still slips in over the reef untouched: that wants a battery of its own, or is left as the clever way in.

## How it's drawn

The owner turned down raised mountains, terraces and cliffs before (`TERRAIN.md`, section 6), and then flat round tops with a face all about them, as a first try at this. What's drawn now is a **bluff**:

* **A long scarp along the shore** that rises out of the low ground at one end and dies away at the other, elevated for some of its run and high for the rest. The land behind falls gently back over about 75 units, with no face there.
* **The ground on it lies where it lies on the map**, never moved up the picture as a tree's is. So it hides no ship behind it, and whatever stands on it is drawn just as it is now.
* **Only the face is added, below the brow**: narrow toward the sun, dark and nearly twice as tall on the south, where the glass sees it. An upright cliff over a sea to the north would show a captain nothing, and Tripoli's shore looks north.
* **The face is one sheet**, hung between the points of the brow and a foot below each, every piece sharing its sides with the next. The first try worked out how far the foot lay from the nearest straight piece of the rim, so it jumped wherever that changed.
* **A broken ledge about a level up**, so high ground shows two tiers and elevated one; and the ground a shade paler the higher it is.
* **It's an area of rock to the land's painter** (`drawArea` in `land.js`), as an outcrop is: laid on the ground and under the trees, which keep off its face and grow on the slope behind.
* A castle's or a tower's wall is already such a face, in masonry.

## What it touches, if it's passed

| | |
| --- | --- |
| Chart | bluffs for a port (a brow, with a height at each point of it), `level(x, y)` on `Survey`, `Island` and `Archipelago`, and `top` that much higher. The face must lie on land, never over water a hull can float in |
| Guns | A battery's level is the ground's under it: the ball's `h0`, its aim, `ammoRange` by gun, `inArc`, `arcTarget`, `#chooseAim`, `#screened` |
| Being shot at | `aimHeight` and the walls' `top` are measured from the ground it stands on (`letsIn`, `entry`) |
| Marksmen, boarders | The same sight. Anyone landing goes round by the low end: no new rule |
| The computer | Its reckoning of a battery's reach (`dread`, `exposure`, `shotValue`), and the shelter behind a rock and under a cliff |
| Shown to a player | The arcs, drawn to each battery's own reach and cut away where a rock shelters; "Elevated" or "High" on its card |
| Generated maps | Later: a bluff along a mainland's shore, as a recipe's piece |

## For the owner

Do the bluffs pass?
