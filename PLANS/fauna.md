# Animals ashore: the plan

The owner's brief: a **Fauna** slider on the map page, none to lots. Land animals only, three or four kinds to each kind of land, of
varied sizes. Even lots isn't many. Each is followed over time, goes its own way, and takes no notice of the others.

## Where it stands

* **Drawn, waiting on the owner:** 24 animals, four to a land (`FAUNA` in `js/fauna.js`), each drawn to the sailor's own scale (he is
  8 pixels for 1.7 metres, so about 4.7 to a metre). `lab/fauna.html` shows them on their land and beside a sailor;
  `lab/fauna-sheet.html` shows every picture of every one.
* **Then, once a picture passes:** its movements, which are only drafts until then: standing, walking (two steps), resting, its own business, and flying.
* **Not begun:** putting them in the game. No map has them, and the map page has no slider.

| Land | Animals, biggest first |
| --- | --- |
| Tropical | Crocodile, wild pig, giant tortoise, scarlet macaw |
| Desert | Camel, ostrich, dama gazelle, golden jackal |
| Limestone | Red deer, griffon vulture, goat, hare |
| Aegean | Donkey, Cretan ibex, sheep, rock partridge |
| Olives | White ox, white stork, black pig, goose |
| Marsh | Water buffalo, marsh horse, flamingo, grey heron |

## How it would work in the game

* **Only for show.** No rule reads them: they stop no shot, are never hit, and no captain sees anything by them. So they are presentation, not rules, and a headless battle has none.
* **Followed one by one** (`Herd`): where each is, which way it faces, what it's doing and for how much longer. It changes its mind
  every few seconds, stays near where its flock began, and never steps on rock, crops, deep water or under a tree. Flamingos and herons keep to the shallows and pools.
* **On the real clock**, like the sea and clouds, so they go on while the captains plan. That puts them in `#busy` only while one is in sight, at `IDLE_FPS` as now.
* **Near the shore**, within about 70 units of the water, where a ship's captain would see them. Reckoned from the bench: 400 to 650 of them cost 0.03 to 0.11 ms a frame to move on a desktop. Only those in sight are drawn.
* **Drawn** after the land and its trees and before the ships. An animal never goes where a tree's picture stands, so nothing need be sorted with the trees. Shadows go through `layShadows`.
* **From the side only.** They walk across the screen or at a slant, never straight up or down, so each needs one view and its mirror. A bird on the wing is drawn from above and turned by quarters.

## To settle before it's built

* **The slider isn't in the map's number.** The number has no room: with one more choice of five it would pass the largest whole number a browser keeps exactly. As the animals change nothing in a battle, their number is
  best kept with the player's own settings for the map. The same map code would then show each player as many animals as that player likes.
* **Gunfire.** They could take fright at a broadside close by and run or fly inland. The brief doesn't ask for it; it's for the owner to say.
* **Which islands have them.** Suggested: none on an islet, birds only on a small island, all on a big one.
