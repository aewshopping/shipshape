# Animals and people ashore

The owner's brief: a **Fauna** slider on the map page, none to lots. Land animals only, three or four kinds to each kind of land, of
varied sizes, at least one of them a bird on the wing. One or two people to each kind of land at their work, and some bathers for a laugh, all rare
beside the animals. Even lots isn't many. Each goes its own way and takes no notice of the others, and all run from the sound of a gun.

## Where it stands

It's in the game: `fauna.js` (the animals, and how all of them go about), `folk.js` (the people), `ashore.js` (which puts them on a battle's land). The slider is `fauna` in
`CHOICES` (`atlas.js`), so it's in the map's number.

| Land | Animals | People |
| --- | --- | --- |
| Tropical | Crocodile, wild pig, giant tortoise, scarlet macaw | Fruit gatherer |
| Desert | Camel, ostrich, dama gazelle, golden jackal, lanner falcon | Camel herder, water carrier |
| Limestone | Red deer, griffon vulture, goat, hare | Goatherd |
| Aegean | Donkey, Cretan ibex, sheep, rock partridge | Shepherd, brushwood gatherer |
| Olives | White ox, white stork, black pig, goose | Farmer |
| Marsh | Water buffalo, marsh horse, flamingo, grey heron | Mounted herdsman, reed cutter |
| Any shore | | Sunbather, sandcastle builder, swimmer, paddle boarder |

All of them are passed by the owner.

`lab/fauna.html` shows them all about their business on their land, with a gun to fire, and each beside a sailor. `lab/fauna-sheet.html` shows every picture of every one (`?of=marsh` for one land).

## How it works

* **Only for show.** No rule reads them: they stop no shot, are never hit, and tell no captain anything. A headless battle has none.
* **Followed one by one** (`Herd`): where each is, which way it faces, what it's doing and for how much longer. It changes its mind every few seconds and stays near where its flock began.
* **Where they stand** (`footing`): within 70 units of the sea, never on rock, crops or a stream, nor behind a tree, so nothing need be sorted with the trees. Bathers and waders keep to water too thin for any ship.
* **How many** (`FLOCKS`): so many flocks to a stretch of land, whatever the kinds, which take turns. Each flock is put in the emptiest of a few places tried, so they lie all along the shore, and each draws its own numbers: turn the slider up and
  the same flocks are there with more besides. (Reckoned kind by kind, as it first was, "A few" and "Some" left long stretches with nobody on them.)
* **Which islands**: none on an islet, only birds and bathers on a small island, all on a big one.
* **Fright** (`startle`): all within the reach of a noise (`FRIGHT`) start up within a moment of each other and make off away from it. Birds take wing, a tortoise draws in its head, people throw up their arms and drop what they
  carry. They come back in half a minute or so, and pick up what they dropped.
* **Bathers in a fright** (`about`): they run up and down the sand, any way at all, for 6 to 10 seconds, then go back to their towel or castle: all are home in about 15 to 20 seconds. Those in the sea make for the nearest beach first (`#landfall`; they're only
  ever put off a beach they can reach), swimming or on their knees paddling, find their feet (`change`), wade in from the waist (`wade`) to the shins (`edge`), and run about (`ashore`), the paddle boarder with the board on
  their head; then in again the same way. Wading pictures are made from those on dry sand by cutting off the legs and putting foam round them (`waded`).
* **What it costs**: with Lots, 350 to 600 of them on a coast and its islands, under 0.1 ms a frame to move and about 0.3 ms to draw at most (a desktop).

## Townspeople

`townsfolk.js` (see them on `lab/town.html`): a merchant, a woman from market, a porter, a water seller, a child, a boy with a laden donkey, and sentries for the castle and the mole. They're drawn as all folk are, but don't
wander: each finds its way along the lanes (`Crowd`, over the `walk` the town's painter works out, which leaves out any ground a roof hides), goes in and out at doors, and runs indoors from a gun. `Ashore` makes a crowd once all the land is there, the surf and all:
none to 100 by the **Fauna** slider (36 as made), and 8 sentries whatever it says. All but a few keep to the gates, the market and the main streets (`haunts`), by the owner's wish. The beasts keep off all that's built.

## Adding or redrawing one

1. Draw it from the side, facing right, to the sailor's scale: about 4.7 pixels to a metre. Only what's bigger than a hare can be told apart.
2. Give it `up` and `legs` (standing and two steps), `act` (its own business), `rest`, and for a bird `fly` (from above, heading right). **Keep the body on the same columns in every picture**, or it will jump.
3. A person also has `mid` (the column they stand on, for the arms thrown up in fright), `sheds` (the letters of what they drop) and `drop` (how it lies).
4. `beat` its business at a speed the eye can follow: about 1 a second for grazing, 2 for wings. Its steps are held to 2 pairs a second, 3 running.
5. Look at the whole sheet by eye beside the sailor, then on its own land, moving, on the bench. Then show the owner.

What the owner has turned down: a fisherman casting his net, a woodcutter, an olive picker beating trees that weren't there (nobody should be busy with a thing that can't be seen), a parasol and sun bed, a paddle nobody holds, a hat the colour of the hair under it, a goat of any colour but brown, horns that curve down on a buffalo, a round body on a pig, and a head that can't be read at a glance.
