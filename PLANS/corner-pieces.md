# Corner pieces

**Not built. Waiting for the owner's word** on the pictures shown on 25 December 2026. The owner's brief: a kind of land that lies in one corner of
the map, all the rest sea, as the heel of Italy might be shown; in one to four corners, and along with land on the edges.

## Where the land lies

* A corner piece is a shoulder of land bent round a corner of the map, reaching 430 to 640 units in from it, by the chart (the map is 1,600 across), and further one way than the other by up to a quarter.
* **Sea room** makes it smaller or bigger, as it does a coast. All else about a coast (Land, Shore, Coastline, Sand spits, Foliage, Fauna) does for it what it does already.
* Beside an edge that's land already it reaches 190 further, or it would hardly show, and the shore is eased round between the two.
* Where two edges meet, their corner is land already, so a corner piece there means nothing.
* It keeps clear of the fleets' zones. The map's edge is open for escape wherever there's sea.

## How the player chooses

The map page's compass of four squares becomes a pad of eight, the corners filled in (NW, N, NE...). Lit is land, so the pad is itself a small map of where the land lies. Any may be lit together. A corner between two lit edges is lit
and dimmed. Nothing on the page moves, and it fits at 360 pixels. Little pictures in place of the letters were tried, and were harder to read.

## How to build it (tried out in a copy, and it worked)

* `SIDES_OF_MAP`: four more bits, `northeast` 16, `southeast` 32, `southwest` 64, `northwest` 128; `coast` then `of: 256`. The longest number is 18 figures, from 17, and still fits.
* `coast.js`: `TURNS` for a corner bends the south's coast about the map's corner rather than turning it: with `u`, `v` the distances from the corner along each edge (one times, one divided by, 0.8 to 1.25 for its squash), `into` gives
  `x = (atan2(v, u) - 45°) × 480` and `y = MAP.half - √(u² + v²)`, and `out` undoes it. Every feature of a coast then comes along by itself. (Before it ships: no trigonometry in a recipe, so the angle must be reckoned by sums and square roots.)
* `lay` for a corner sets `y` by its reach, then backs off till it's clear of the zones. `Shores` eases a corner into an edge beside it (a smooth maximum of their `far`, over 170 units).
* `neutralZone` needs the four diagonals.
* Then the checks of `map-types.md`: charts (other maps' fingerprints unchanged), surf, weight (about 67 to 71 MB in the trial), frame times, and battles between computer captains, which the trial didn't try.
