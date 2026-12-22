# Fire aboard, and the magazine going up

Instructions for an agent putting the burning ship and the explosion of `lab/fire.html` into the game's drawing.

**Built.** The pictures are in `js/fireArt.js` and `js/overboard.js`, and the owner has since decided the rules, which
are in `js/fire.js` and `CLAUDE.md` (**Fire**). `lab/fire.html` now runs on the game's own code. What follows is kept as the
record of how the pictures work and why; where it says something isn't in the game, or that a rule is undecided, it's out
of date.

## Start here

1. Read `CLAUDE.md` (ground rules, *Pixel art, baked once*, *Canvases are recycled*, *One painter for every ship*).
2. Serve the folder (`python3 -m http.server 8123`) and open `http://localhost:8123/lab/fire.html`. Press **Run on**
   and watch a frigate burn and blow up; then **New ship**, **Slow**, **Blow her up**. Do it again by night, with a
   sloop and with a ship of the line. That is the look to match.
3. Read `lab/fire.html` from top to bottom. It is the working source: **move its code, don't write it afresh**. This
   plan says what each part is for, where it goes and what to change on the way. Where the two differ on a number,
   the lab page is right.

## The one idea underneath

Three rules make it look right and run fast. Keep to them in anything you add.

* **Paint once, then stamp.** Every picture is worked out from a formula, a pixel at a time, into a sheet of frames.
  A frame of the game only stamps cells of those sheets with `drawImage`.
* **Whole pixels, solid colours.** Everything is in pixels of art (`ART_UNIT`, 5.5 to a world unit) and in the ramps
  of `palette.js`. Things thin out by being eaten away in holes, never by fading.
* **More pieces for a bigger ship, never bigger pixels.** One set of pictures serves every hull. What changes is how
  many are stamped, where and for how long, all worked out from her `plan`.

Fire gives its own light, so flames, embers, fireballs and glows take their colours from `DAY`, by night too. Smoke,
soot, timber, canvas and charring are lit by the sky, so they take theirs from `RAMPS` and are painted again on
`onRelight`.

## The pictures

All are painted by `sheet(cols, rows, w, h, fn)`, where `fn(col, row, i, j)` gives a pixel's colour or null. Sizes are
in pixels of art. The noise is `vnoise` (smooth) and `fbm` (three layers of it), both made from `hash`, never
`Math.random`, so a picture is always the same.

| Picture | Painter | Sheet | How it's made |
| --- | --- | --- | --- |
| Tongue of flame | `paintFlames` | 4 sizes, 6×9 to 17×29; 12 frames; 3 kinds | A heat for each pixel: hottest at the middle of the foot, narrowing to the tip, swaying, with noise that climbs through it and wraps round (`wrap` 4) so the loop has no seam. Heat picks gold, then orange, then red, then nothing |
| Embers | `paintEmbers` | 6×6; 8 frames; 3 levels | A few scattered pixels of fire, more at a higher level |
| Fireball | `paintBall` | 5 radii, 12 to 62; 16 frames; 2 kinds | A lumpy disc that swells fast, then slowly. Heat falls from the middle outward and with time, so it cools from white through yellow, orange and red to soot, from the rim inward; in its second half it's eaten away in holes |
| Smoke | `paintSmoke` | 8 sizes, 7 to 43; 6 stages; 3 kinds | Seven overlapping billows, each lit from the sun's side in the `dusk` ramp, with more holes at each stage |
| Broken timber | `paintTimber` | 8 planks, 6 spars | A bar, light above and dark below, its ends splintered and black |
| Scrap of canvas | `paintRag` | 6 for each sail ramp | A torn disc of her own canvas with a charred, glowing edge |
| Glow | `paintGlow` | 128×128 | A soft round light, added to what's beneath (`'lighter'`). The only soft picture |

`wreckOf(ramp)` keeps the timbers, spars and rags as one set shared by every piece and every ship.

## The burning ship

Drawn from the bottom up, in this order:

1. **Charring** (`charOf`), laid over her deck picture. For each pixel of her: how charred it is there (blended
   between the squares of the fire, `charAt`), plus a little noise that never changes for that pixel. That picks bare
   planking, a dither of scorch, brown, then black and ash, with the seams of her planks (every third row) a shade
   darker. Only where her deck picture has a pixel (`solidOf`).
2. **Embers** (`drawEmbers`), one stamp in each burning square that lies wholly inside her rail, each square
   flickering to its own time.
3. **Tongues of flame**, one from about two in three burning squares, upright on the screen whichever way she heads,
   its foot shifted a little from the middle of its square. Size goes by how fiercely the square burns and by the
   square's own number. **They are sorted with her people by how far down the screen their feet are**, so a man can
   stand before one flame and behind another. This is what makes the fire sit on her deck and not on top of the picture.
4. **Her rig**, its canvas cut down as it burns, by `mast.cloth` as for shot damage.
5. **Flames along the yards** of a mast alight, always at the two burning ends, others between, catching one after another.
6. **Smoke and sparks** (`stepSmoke`), in the air over every ship: up to 16 puffs a second for a big fire, each
   climbing, leaning down the wind and growing as it's eaten away.
7. **By night, light on the sea and her deck** (`drawLights`): the burning squares gathered into a few lamps along her
   length, each a flickering glow.

A square, a flame and a man must each keep to their own flicker, place and size, or the fire will boil. Take all such
choices from `hash(id, …)`, with the square's number for `id`, never from `Math.random` in a draw.

## The explosion

`class Blast`. Two numbers fit it to any ship: `long` (`√(length / 34)`, 1 for a frigate) stretches its times and
distances, and `power` (0.6 to 1.1, by her guns for her length) its size. Times below are for a frigate.

| When (seconds) | What | Where in the lab |
| --- | --- | --- |
| −0.9 to 0 | Small fireballs spout from her hatch and gun smoke from her ports; the view begins to shake. Meanwhile the wreck is got ready, a piece a frame | `#jets`, `todo` |
| 0, held for 0.1 | Everything stops. Her hull goes solid yellow and her sails solid white | `drawFlash`, `flash` |
| 0 to about 1.2 | Fireballs burst along her keel, rippling outward from the magazine, with smaller ones thrown to each side; the view shakes hard | `#blow` |
| 0 to 1.8 | Two rings of foam driven outward from the shape of her hull | `#foam` |
| 0 to about 4 | Planks, spars, rags and every gun she still had are thrown up, turning, some alight and trailing smoke, their shadows on the sea beneath. Guns sink where they fall; wood floats | `#wreckage`, `#stepBits` |
| 0.3 to about 9 | A column of smoke climbs from over the magazine | `#smokeUp` |
| 0.8 to 6.8 | Her hull lies broken in two at the magazine. The halves drift apart, turning a little, and go down from the break outward, the sea foaming along the edge | `#part`, `#half`, `#stepHalves` |
| to about 25 | Floating timbers rock and drift, then go | `#stepBits` |

Details that matter:

* **Never flash the whole screen.** The white instant is only the shape of the ship: a full-screen flash can harm
  people with photosensitive epilepsy.
* Draw the fireballs **oldest first**, so fresh ones show through the soot of the spent.
* The wreckage is thrown over the fireballs, not under them.
* Clear the gun smoke hanging about **her** as she blows. The lab clears all of it, which in a battle would wipe out
  every other ship's.
* Her halves are her own deck picture, charring and all, cut along a splintered line, and lit for the heading she
  had as she blew (`bin`).

## Where it goes in the game

### New file: `js/fireArt.js`

Presentation only. It holds the painters and sheets, the drawing, and the moving parts that are only for show (smoke
timing, the blast's balls, pieces and halves). Nothing in the rules may import it.

**It is handed what to show and never works it out.** The rules, when there are some, will own this and nothing in
`fireArt.js` may change it:

```js
// What the picture of a fire is drawn from. Suggested only: whoever writes the rules may choose another shape.
{
  nx, ny, cell,     // the grid over her deck: squares along and across, and a square's side in units (1.1)
  v: [],            // for each square, how fiercely it burns, 0 to 1
  char: [],         // for each square, how charred it is, 0 to 1
  sails: [],        // for each mast, how much of its canvas is alight, 0 to 1
}
```

and, for the explosion, one event such as `{ type: 'magazine', ship, x }` (`x` along her keel), drained in
`game.js` with the others. That keeps to the rule that new consequences are events.

**Don't move these across.** In the lab they stand in for rules, and some change the ship: `Blaze.step`, `Blaze.light`,
`Blaze.#canvas` (sets `mast.cloth`), `Blaze.#people` (moves the crew and puts them overboard), `Blaze.magazine`, the
constants in `FIRE` other than `cell`, `drawSwimmers`, and the line in `#blow` that marks all her crew `gone`.

### Changes to files already there

| File | Change |
| --- | --- |
| `shipArt.js`, `draw` | Straight after the `K.decks` stamp: the charring, then the embers. Before the flood, so water lies over burnt planking |
| `shipArt.js`, `#crew` | Push each tongue of flame into `standing` with its `py`, so the sort already there puts it among the men. Draw it in the loop below as the `sp` fittings are |
| `shipArt.js`, `draw` | After `#rig`: the flames along her yards. They are upright, so set the transform back first |
| `shipArt.js`, `drawShadow` and `draw` | Once she has blown up, neither draws her: the blast draws her halves |
| `game.js`, `#draw` | Halves, floating wreckage and shadows of falling pieces: before the `v.draw` loop. Glows: after the ships, where the lanterns' are. The flash: after the glows. Smoke, fireballs and flying pieces: with `effects.drawAir` |
| `game.js`, `#busy` | True while a blast is running. A fire that only flickers while the captains plan can go at `IDLE_FPS`; check that it looks well enough, and ask the owner before spending battery on more |
| `game.js` `frame` and `effects.js` | Step the smoke and the blast beside `effects.update`, by the same `dt`, so watch speed and pauses hold for them too |

**Drop the lab's `drawAfire` trick.** It replaces `ctx.drawImage` for a moment to slip layers into `ShipArt.draw`
from outside. It was a way to leave the game's files alone. With the hooks above it isn't needed, and it must not go
into the game.

### From one ship to many

The lab has one ship, and keeps her in variables of the whole page. In the game:

* `scorch` (the charring: `cv`, `solid`, `words`, `grain`, `at`, and how far each square is `shown`) belongs to each
  ship's `ShipArt`. Make it only when she first burns, and `retire` its canvas when she's gone.
* `Blast` takes the ship, her fire and the effects in its constructor. Give each ship its own; two may go up together.
* `PIC` (the sheets) stays shared by all.
* `d` (screen pixels to a pixel of art) and the shake come from the camera; use `cam.toScreen` and the game's own
  shake (`shakeAmount` in `camera.js`).
* The wind is `game.wind`, which may be null. It is where the wind blows **from**; the lab's `state.wind` is where it
  blows **to**.
* The halves use her side's colours. For a prize use `colours(ship)`, as the rest of `shipArt.js` does.
* Leave out what's off the screen (`camera.inSight`, with a margin for the height of the smoke), but go on stepping
  it, so that she comes back into view as if she'd been drawn all along.

### Zoom

The lab always shows a whole number of screen pixels to a pixel of art, at least 1. The game goes further out, which
the lab has **not** tried. Suggested, to be judged by eye:

* `d` of 1 or more: everything, as in the lab.
* below 1: charring, no embers; every other flame; smoke stamped smoothed (`imageSmoothingEnabled = d < 1`).
* very far out, where each ship has a flag over her: a few flames and the smoke, so a burning ship can still be found.

## Keeping it fast

Measured on a ship of the line, on a desktop with the processor slowed four times to stand for a phone (a rough
stand-in; no real phone was measured):

| Job | As first written | Now in the lab |
| --- | --- | --- |
| A repaint of the charring | 4.2 ms | 0.9 ms |
| A repaint of the sinking halves | 10.4 ms | 2.2 ms |
| The frame she blows up in | 44.6 ms | 9.1 ms |

A frame has 16.7 ms for everything. These are what made the difference; **don't lose them in the move**:

* **Charring** is looked at 8 times a second, not every frame. It goes in 10 steps (`CHAR_STEPS`), and only squares
  that have gone a step further, and those next to them, are painted again, with `canvasOf`'s `dirty`.
* **Embers are stamps**, not part of the charring, so flickering costs no painting.
* **The wreckage shares one set of 20 pictures**, painted beforehand.
* **The halves**: her deck's pixels are read back from the canvas once (`#deck`), since `getImageData` is slow. Each
  half's pixels are sorted beforehand into bands by when the sea takes them, so a step touches only the water's edge.
* **The getting ready is spread over the jets**, one thing a frame (`todo`).

Still to do, and needed before several ships burn at once:

* **The fireballs** take about 0.3 s to paint on a desktop, about 1.1 s slowed four times, half of it the largest
  size. The lab paints a size at a time at start-up, and still hitches. Paint them only once some ship is on fire, and
  a few frames of a sheet at a time, as `land.js` builds its map a step at a time. All five sheets hold about 6.5 MB,
  so one set for all, never one a ship.
* **A cap on smoke for the whole battle**, not for each ship. The lab allows 240 puffs (`SMOKE_MAX`). Overlapping
  smoke is probably the heaviest load on a phone's graphics chip, but nobody has measured it.
* **Canvas memory.** Register every new cache with `onRelight` and `onShortage`. A phone out of canvas memory once
  froze this game.

## Order of work

Do them in order. Commit after each, and leave the game playing as before at every step.

1. **Move the painters** and `PIC` into `js/fireArt.js`, and have `lab/fire.html` import them from there.
   *Done when* the lab page looks and runs exactly as before, and the game doesn't load the new file yet.
2. **Charring and embers** in `ShipArt.draw`, from a fire handed to it (say `ship.fire`, null for every ship today).
   *Done when* a fire set by hand from the browser's console chars her deck, and with none the game looks the same.
3. **Flames among the crew**, and along her yards. *Done when* a man nearer than a flame is drawn over it, one beyond
   it is hidden by it, and this holds with her heading in all four quarters.
4. **Smoke, sparks and night light.** *Done when* two ships burning at once each have their own, and day and night
   are both right.
5. **The explosion**, set off by hand from the console. *Done when* every hull with guns goes up properly, two can go
   up together, and other ships' smoke is left alone.
6. **Zoom, off the screen, `#busy`, and memory**, as above.
7. **Move `lab/fire.html` over** to the game's own code for all of it, keeping its stand-in rules in the page, so
   there is one copy of everything.
8. **Add a note to `CLAUDE.md`** under Architecture. Leave `README.md` alone: until there are rules, nothing has
   changed for a player.

Then stop. Starting fires in a real battle waits for the owner's decision.

## Checking it

* `node --check` on each file changed. A syntax error otherwise shows only as a blank page.
* The rules must be untouched: a seeded headless battle gives the same events and the same final state as before.
* In a browser, with no `pageerror`: every hull in `HULLS`, by day and by night, and a change of light while one is
  blowing up. A rowing boat and a trawler carry no guns, so they burn out and never explode.
* At 390×664, 360×640 and a desktop size, at the closest zoom, the usual one and far out.
* Time it with the processor slowed four times (Playwright: `Emulation.setCPUThrottlingRate`), against the table
  above. Headless Chromium paints without a graphics chip, so trust its timings for the code, not for the drawing.
* On a real phone, a ship of the line burning when the smoke is thickest. Ask the owner to look.

## Known rough edges in the lab

* Her ensign, pennant and a sloop's jib don't burn.
* Guns stay standing on a deck that has burnt through.
* There is no sound: a crackle, and a deep report with a long rumble, would do most for it.
* The blast has never been drawn with another ship beside it.
* The speed of the fire and the size of the blast are guesses made for the look of it.
* Shadows of falling pieces are flat sea blue (`flat(…, R.sea[2])`), wrong over a beach. If `PLANS/shadows.md` has
  been built, draw them through its shadow layer.

## What the owner decided

* **What starts a fire:** a captain's order to burn his ship, and the debris of a ship blown up near by.
* **Who fights it:** firefighters, a duty of their own near the head of the list. Water in her hold slows it, alike all over the
  deck. They cross charred deck, slowly; they throw in no time and fill in very little, so they're nearly always running.
* **Mending:** charred deck is relaid quickly, and scorched deck after it, by carpenters with a duty of their own (Mend deck).
* **Settled,** a ship's deck fires go out at once and her masts stop burning; canvas alight burns on.
* **Spreading to a ship alongside:** only by an explosion.
* **The magazine:** goes up at 85% of the deck burning or burnt; close by it strikes as a ram from her would.
* **The wind** leans the spread a little. The fire holds its breath, like everything else, while the captains plan.
