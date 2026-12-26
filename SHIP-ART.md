# Drawing a ship

How to draw a new ship and the furniture on her deck so she looks as if she always belonged in Shipshape. How she's
built is in `GUIDES/ship-types.md`; how land is drawn is in `TERRAIN.md`. Read `CLAUDE.md`'s **Pixel art, baked once** first.

1. What makes a ship look right
2. The kit: furniture ready to use
3. Drawing a new piece
4. Looking and improving
5. Letting a piece into the kit, for good
6. What's been tried and changed

---

## 1. What makes a ship look right

**Get her shape right before her details.** From the glass's usual distance a player sees, in this order: her outline,
her sails, one or two spots of colour, and only then what's on her deck. So work in that order:

1. **Her outline** (`lines`). Look up what real ships of her kind were like: where they were broadest, how blunt the bow,
   how narrow the stern. Then push it a little further than life. The trawler is blunter and the fluyt's stern narrower
   than a careful drawing would have them, and that's why they're known at a glance.
2. **Her sails**: how many masts, how far apart, how wide each yard is against her beam, and the colour of the canvas.
   Two hulls with the same rig in the same places will be taken for each other.
3. **One bold feature** no other hull has, big enough to show at two screen pixels to one of art: the trawler's net
   hung over her side. If you need three, none of them is bold enough.
4. **Small things**: only what has a purpose. One or two pieces of furniture that belong to her alone are enough
   (`GUIDES/ship-types.md`, section 3, step 7).

**Laying out a deck**

* Say what each part of the deck is *for*, and put things where her people would: rope by the mast it serves, cargo on
  the clear deck amidships, hens and stores out of the way aft.
* **Group things, unevenly.** Three casks close together and one coil by itself look like a working ship. Things spaced
  out evenly look like a pattern.
* **Leave most of the deck bare.** Her people, blood, water and shot holes all need to show on it. A clear way fore and
  aft on at least one side, and about 3 units inboard of each gun for its crew.
* **Don't mirror her sides.** Different gear to port and starboard also helps tell her bow from her stern.
* **Mind what the sails hide.** Under full sail each sail covers a wide band just forward of its mast. Put anything that
  matters clear of them.
* Gear is only for show: her people walk through it. Keep it off the posts where they stand.

---

## 2. The kit

`js/deckGear.js` holds every piece of furniture, for any ship to use. **See them all, with a sailor for size:**
`node lab/snap.cjs gear.html gear.png`. Look here before drawing anything, but a piece being in the kit is no reason to put it aboard.

A hull lists what she carries, in `HULLS`:

```js
gear: [['tarpaulin', 0.02, 0.5], ['cask', 0.26, -0.4], ['cask', 0.23, -0.55], ['coop', -0.24, 0.5, { turn: 1 }]],
```

That's the piece, how far forward of her middle (a share of her length), how far to starboard (a share of her
half-beam), and options. `turn` is in quarter turns. The first in the list lies on top. Places move as she's built longer
or shorter but pieces keep their size, so **run the check at every length** (`node lab/ship-check.mjs <hull>`, V6): it says if
a piece is over her rail or on her masts, pumps, wheel, guns, hatch or ladders.

Pieces marked `trial` haven't been passed by the owner yet. You may use one on a new ship, but show it and ask (section 5).

---

## 3. Drawing a new piece

**Scale.** A unit is 5.5 pixels. A sailor is 5 pixels wide and 8 high.
Small things must be drawn bigger than life to be made out: under 5 pixels across, nothing can be told from anything else.

| Thing | Pixels |
| --- | --- |
| Buoy, bucket | 5 |
| Cask, coil, capstan | 7 or 8 |
| Hen coop | 13 × 7 |
| Covered cargo | 17 × 11 |
| Spare spars | 35 × 8 |

**Method**

1. **Straight down.** Only men, the wheel and flags stand upright. Ask what the thing looks like from above: a cask is a
   circle with a rim, not a barrel shape.
2. **Set it apart from the deck.** The deck is `wood` 4, with seams of `wood` 2, and paler still on a raised deck. A wooden thing in the
   same tones disappears. Make its inside darker (`wood` 1 or 2) with a bright edge (`wood` 5 or 6), or use another ramp
   (`canvas`, `iron`, `white`, `tan`). This is the commonest fault in a first try.
3. **Light its edges, not its middle.** One pixel of a bright tone on the edges toward the sun, one of a dark tone on those
   away (`edge`). That alone makes it stand up. The shadow beside it on the deck is laid for you.
4. **One telling detail**: the hoop on a cask, the lashings on a cover, the red comb on a hen. Not three.
5. **Three or four tones** of one ramp for the body, and at most one accent of another.

**By the kind of thing**

| Kind | How | See |
| --- | --- | --- |
| Boxes | A bright and a dark edge, boards in two near tones by row | `coop`, `fishbox` |
| Round, on end | Rings outward from the middle; only the rim changes with the sun | `cask`, `coil` |
| Long and round | Three bands along it: bright, middle, dark (`roll`); pale sawn ends | `spars` |
| Soft and full | Tone by how far a pixel lies toward the sun from the middle, darker where it's drawn in | `tarpaulin` |
| Heaped | A ragged outline, folds in dark lines, tone by the fold | `net` |
| Bent (a whale) | A shape worked out along a curved spine, once, with only its light changing (`whale`) | `whale` |
| Woven | Single pixels in a slanting mesh, the deck showing through | `trawl` |
| Full of small things | Two near tones chequered, with a bright pixel here and there by `hash` | `fishbox` |

**The rules of the paint**

* Colours only as `[ramp, tone]` from `palette.js`, so night comes free. Add a ramp if none will do; never a fixed colour.
* No half-transparent pixels, and no black outline.
* **Draw it to the pixel**: give `px: [width, height]` and `at(a, b, s, t, o)`, where `a` runs forward and `b` to starboard. It's then
  the same wherever it's put. The sun, (`s` forward, `t` to starboard), goes round as she turns, so never paint a
  highlight that stays put. The other form (`box` and `paint`) is only for something that must follow her rail.
* No `Math.random`: use `hash`, so she looks the same each time.

---

## 4. Looking and improving

A first drawing is never the one to show. Go round this **at least twice** before the owner sees anything:

1. Take her picture: `node lab/snap.cjs "ships.html?hull=<hull>" her.png`, and `beside.html?hulls=<hull>,<her nearest rival>`. For a
   piece, `gear.html?only=<piece>`. Then **open the picture and look at it**.
2. Say what each thing would be taken for by someone who hadn't been told. If you hesitate, it isn't clear yet.
3. Set her beside what you know of real ships of her kind, or the picture the owner gave you.
4. Write down **the three weakest things about her**. There are always three.
5. Mend those three, and only those. Look again.

Look at her large, *and* as the map shows her (`beside.html`'s last row), and by night (`&night=1`). A piece that's only good
large isn't good. Stop when the three weakest things are matters of taste.

---

## 5. Letting a piece into the kit, for good

**Every new piece is drawn in the kit from the start** (`PIECES` in `js/deckGear.js`), never inside one ship's painter, so it's
there for the next ship too. It begins `trial: true`, and the owner decides:

* **Accepted** (by name, or because the owner accepts the ship that carries it):
  1. Take off its `trial: true`.
  2. If the owner asked for changes on the way, add what you learned to section 3 or 6.
  3. Put any new helper others could use with the shared ones at the top of `deckGear.js`.
  4. Commit it with the ship, or by itself.
* **Turned down:** delete the piece, and put a line in section 6 saying what it was and why, so nobody offers it again.
* **Not answered:** leave it `trial`, and mention it when you next show the owner anything.

For a new ship the owner is asked about her furniture as a step of its own, after her hull and before she's finished, with
pictures of the one or two pieces both aboard her and by themselves (`GUIDES/ship-types.md`, section 3, step 7).

The same goes for anything else the owner accepts that another ship could use: a sail's shape goes with the rigs
(`RIGS` and `rigAt`), a colour in `palette.js`, a rule of taste here.

`lab/gear.html` reads the kit itself, so there's no list to keep up.

---

## 6. What's been tried and changed

| What | Why it was changed |
| --- | --- |
| A line of colour round each ship's rail, to tell her side | Taken off: her flags and her people's jerseys tell it |
| The helmsman right at the taffrail | He was lost against the lantern. The wheel stands further in |
| A mast over the wheel or a pump | They couldn't be seen. Masts are kept clear of both |
| A frigate's shot holes on a small boat | They covered her. Damage is drawn in three sizes |
| Blue shadows on sand | A shadow is a darker shade of whatever it falls on |
| A packing crate, and a ship's boat stowed on deck | The owner turned both down when the kit was first shown. Don't offer them again unless asked |
| A cask, and spars, in the deck's own tones | They vanished into it, so both are darker, with bright edges |
| Dressing the bomb ship: a wet cowhide, a powder tub, a big anchor cable, casks and a capstan | The owner kept only her shells: the rest had no purpose. Don't offer them again unless asked |
| A pyramid of shells seen from straight above | It read as a solar panel. A pile only reads side on, so it stands upright like the men (`SHELLS`, with the shot piles in `fittingsOf`, `shipArt.js`), not in the kit |
| A large thing in dark brown or red on deck | It reads as a pool of blood |
| Two round pots side by side, dark inside a bright rim (the whaler's try-works) | They read as a pair of eyes. One has its lid on |
| A row of casks evenly along the rail | It read as beads. They stand in threes |
| A whale's flukes just forward of a mast | The sail hid them. They hang out in the open between two masts, and well beyond the rail |
| A bright iron hoop as a cask's rim | It read as a broken ring. The rim is wood, with the hoop inside it |
