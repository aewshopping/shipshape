# Ground at three heights

A plan, and a sample picture (`lab/heights.html`, `lab/heights.js`). **None of it is in the game.** The owner asked for three levels: the ground as it is, *elevated* (a fort, a shelf of rock) and *high*
(a cliff), that can be seen, that let guns fire over low things such as rocks and be hit in return, and that carry shot further.

## The rule, as a player would read it

> Guns on **elevated** ground fire over rocks and trees, and reach further. Guns on a **cliff** fire over everything, and reach further still. Whatever can hit you, you can hit back, once you're near enough.

| | Stands | Its guns' muzzles | Reach (tried) | Fires over |
| --- | --- | --- | --- | --- |
| **Low** | 0 | 3 | 125, as now | Beaches and sand, as now |
| **Elevated** | 9 | 12 | 160 | Rocks, trees, low land, houses |
| **High** | 18 | 21 | 200 | Those, and elevated ground |

* **A level is 9 units**, because rocks and trees already stand 9 (`TERRAIN.crag`, `wood`). One step up looks just over them.
* **The ball's own flight decides**, not the level: `screened` would follow the path the ball will take, from the gun's height to the target's. The path is the same run backward, so being hit in return needs no rule. Between two low guns
  `screened` stays as it is, so no battle there is now changes.
* **A rock still shelters a ship lying close behind it**: within about 20 units of a rock 9 high (28 at 100 units from a shelf, 17 at 160 from a cliff).
* **Ships reach 125 whatever they fire at**, so a cliff has a ship under fire for 75 units before she can answer: 1.3 turns at 20 a second. A bomb ship's mortar (250) outreaches it, which gives her work only she can do.
* **Close under a cliff its guns can't be pointed down far enough**: a suggestion, nothing within 40 units. It gives a captain a reason to run in, and boats somewhere to land. Not for elevated ground.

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

The owner turned down raised mountains, terraces and cliffs before (`TERRAIN.md`, section 6). Those shaded a slope all over. This is flat ground with an edge:

* **The top lies where it lies on the map**, never moved up the picture as a tree's is. So it hides no ship behind it, and a battery, a man or a palm on it is drawn just as it is now.
* **Only the face is added, outside the rim, on every side**: bright and narrow toward the sun, dark and two to four times as tall on the south, where the glass sees it. An upright cliff over a sea to the north would show a captain nothing, and Tripoli's shore looks north.
* **A ledge to each level**, so the tiers can be counted: one, elevated; two, high.
* **The top is a shade paler for each level**, with a rim of bare rock, and its shadow is as long as it is high.
* **A stair** cut in the face, where people go up.
* Masonry instead of rock for a built one: a castle's wall is already such a face.

## What it touches, if it's passed

| | |
| --- | --- |
| Chart | `raised` pieces for a port (a ring and a level), `level(x, y)` on `Survey`, `Island` and `Archipelago`, and `top` that much higher. The face must lie on land, never over water a hull can float in |
| Guns | A battery's level is the ground's under it: the ball's `h0`, its aim, `ammoRange` by gun, `inArc`, `arcTarget`, `#chooseAim`, `#screened` |
| Being shot at | `aimHeight` and the walls' `top` are measured from the ground it stands on (`letsIn`, `entry`) |
| Marksmen, boarders | The same sight. Anyone landing takes the stair: no new rule |
| The computer | Its reckoning of a battery's reach (`dread`, `exposure`, `shotValue`), and the shelter behind a rock and under a cliff |
| Shown to a player | The arcs, drawn to each battery's own reach and cut away where a rock shelters; "Elevated" or "High" on its card |
| Generated maps | Later: a shelf or a cliffed headland on a mainland, as a recipe's piece |

## For the owner

1. Does the picture pass?
2. The reaches, 160 and 200.
3. Whether a cliff's guns are blind within 40 units.
