# Shadows that suit what they fall on

A plan for the ships' shadows, so that one falling on a beach is a darker beach, not a patch of blue. **Built** (`layShadows` in `shadows.js`, `SHADE` in `palette.js`), the clouds' shadows with it. Since then:

* **Cost.** Only the boxes about the shadows are cleared and laid, one for each ship or group of ships touching, not one
  about them all. Without a graphics chip, at 390×664 and 3 screen pixels to one of CSS: two frigates at opposite ends of
  the screen 2.7 ms before, 1.1 after; twelve 3.0 before, 2.0 after; two filling the screen 2.9 before, 2.4 after. A
  frigate's shadow is pixel for pixel as it was. Still not timed on a real phone.
* **Boats and rafts** have shadows, close under them, and a low hull's falls closer to her than a frigate's.
* **A sinking ship's** draws in to her and pales in one piece, with no joins.

What follows is the plan as it was first written.

Steps 1 to 3 were followed to the letter in a scratch copy of the game, and looked right on the title card, in the
shipyard and in a battle beside the island by night; the same method was tried there by day. There were no page errors.
Nothing of the trial is in the repository. Step 5 hasn't been tried, nor a sinking ship, a prize or a real phone.

The method the owner chose: **one block of shadow, laid see-through** over the sea or land, and the see-through pixels
accepted. The shape stays pixel art with hard edges; only its colour lets what's beneath show.

This is for the look of it only. No rule reads a shadow.

## What's there now

Two different things run round a ship's edge, and only one is a shadow.

| What you see | What it is | Where it's painted |
| --- | --- | --- |
| The **thin blue line** along her upper edge | **Not a shadow: her painted side.** A strake one pixel of art wide goes right round her hull, in her side's colour: light toward the sun, dark away from it. On an enemy it's **red** | `deckAt` in `sprites.js`: `if (d < 0.2) return [rail, …]` |
| The **blue block** along her lower edge, with the shapes of her sails | **Her shadow**, in flat `sea[2]`, thrown down and to the right, away from the sun | `ShipArt.drawShadow` in `shipArt.js` |

Because the Kestrel's strake is blue and lies against blue shadow, the two read as one blue border. Two checks show
they're separate: with `drawShadow` left out, the line is still there; and on an enemy ship it's red.

So **the line needs no change to get shadows right**, and this plan leaves it alone. It tells the two sides apart, and
a prize's changes to her captor's colours. If the owner would rather not have it, that is a separate choice (see the end).

`drawShadow` stamps three flat silhouettes, for every ship before any ship is drawn:

| Silhouette | Shifted from her by | Baked at |
| --- | --- | --- |
| Her rig, a mast at a time | `RIG_SHADOW`, 2.6 units | `rigShadow` in `K.extras` |
| Her ensign | `FLAG_SHADOW`, 1.6 | `shadowY` in the colours' sheet |
| Her hull | `HULL_SHADOW`, 0.9 | `hullShadow` in `K.extras` |

All three are painted `['sea', 2]`, one opaque blue. That is the fault: it's right only over open sea. Over turquoise
shallows it's too dark a blue, over sand it's a blue stain, and over jungle it's lighter than the ground.

The silhouettes themselves are good. **Keep the shapes, the shifts and the order. Change only the colour, and how it's
laid.**

## The method

1. Clear a spare canvas, the **shadow layer**.
2. Stamp every ship's silhouettes on it in one opaque colour, the **tint**.
3. Lay the whole layer over the sea and land once, with `globalCompositeOperation = 'multiply'`.

`multiply` takes each colour beneath and darkens it by the tint. Sea becomes darker sea, sand darker sand, and leaves
darker leaves, with no need to know what lies there. The game's island already shades its trees this way (`land.js`).

**Why the layer, and not each piece multiplied straight on to the map?** Because the pieces overlap: rig on hull, flag
on hull, one ship on another alongside. Each would darken the last, and the shadow would show its joins. On the layer
they're all one opaque colour, so they merge into one block, and the darkening happens once.

### The colour

**Use `#a9b0d2`**, the tint `land.js` gives its trees' shadows, so a ship's shadow matches a palm's beside it. It
takes a little more from red and green than from blue, so shadows lean cool.

| Beneath | Now | With the tint |
| --- | --- | --- |
| Open sea, `#2ba9ec` | `#1d84d6` | `#1c75c2`, a little darker than today |
| Sand, `#ebca8c` | `#1d84d6`, a blue stain | `#9c8b73`, sand in shade |

`#acc7e7` was tried too. It matches today's shadow on open sea exactly, but it's faint on sand and doesn't match the
trees. Use it only if the owner misses the present look at sea.

**Use the same tint by night.** It darkens the moonlit colours beneath in the same proportion, and looked right. So the
tint must *not* go through `moonlit`, which would darken it twice.

## Where it goes in the game

### Step 1. One tint, in `palette.js`

```js
/** What a shadow does to the colour it falls on: multiplied over it (`layShadows`), by day and by night alike. */
export const SHADE = '#a9b0d2';
```

The silhouettes are painted by `[ramp, tone]`, so give them a ramp too: `shade: [SHADE]` in `DAY`. Then see that
`NIGHT` keeps it as it is, by skipping `moonlit` for that one name where `NIGHT` is made
(`ramp.map((hex) => (name === 'shade' ? hex : moonlit(…)))`). `SHADE` must stand above `DAY` in the file. Point the two
`word('#a9b0d2')` in `land.js` at `SHADE`, so that there's one number to change.

### Step 2. Paint the silhouettes in it, in `sprites.js`

Exactly three places end `? ['sea', 2] : null`: the ensign's shadow, the hull's and the rig's. Make each
`['shade', 0]`.

**Leave the other uses of `['sea', 2]` alone.** They are real water: in her hold, over her hatch, and in her leaks.

### Step 3. A helper that lays them, in `shipArt.js`

`drawShadow` is called from five places, and the picture is wrong if any is missed, since the silhouettes are now a pale
lilac. So write one helper for all of them:

```js
let shadeLayer = null; // one canvas, kept, for every caller

/**
 * Lay shadows on `ctx` as one block: `stamp(g)` draws them all, opaque, on a layer of their own, and that is
 * multiplied over what's beneath once, so where they overlap they're no darker.
 */
export function layShadows(ctx, stamp) {
  const { width: w, height: h } = ctx.canvas;
  const cv = shadeLayer ??= document.createElement('canvas');
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const g = cv.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  g.setTransform(ctx.getTransform()); // the same frame as the map's, so callers place things as before
  stamp(g);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(cv, 0, 0);
  ctx.restore();
}
```

The callers:

| Where | Now | Then |
| --- | --- | --- |
| `game.js`, `#draw` | `for (const v of this.views) v.drawShadow(ctx, cam);` | `layShadows(ctx, (g) => { for (const v of this.views) v.drawShadow(g, cam); });` |
| `titleArt.js` | the loop calling `art.drawShadow(ctx, s, …)` | the whole loop inside one `layShadows` |
| `picker.js` | `art.drawShadow(ctx, ship, at)` | `layShadows(ctx, (g) => art.drawShadow(g, ship, at))` |
| `lab/fire.html`, `drawAfire` | `art.drawShadow(ctx, ship, place)` | as in `picker.js` |
| `lab/terrain.html` | `for (const v of views) v.drawShadow(ctx, cam);` | as in `game.js` |

**Always one `layShadows` for all the ships, never one a ship**, or two lying alongside darken the sea twice between them.

`ShipView.drawShadow` must go on being called for every view, since it also works out `this.place`, which `draw` uses.

### Step 4. The order they're laid in

As now: after the sea, the land and the clouds' shadows, before the fans, arcs, course and ships. So a shadow falls on
beach and water but never on another ship's deck, nor on the plotting. A ship's shadow does lie flat over a tree at the
water's edge; at 2.6 units long it hardly shows.

### Step 5. The small ones

* **Shot in flight** (`#drawBalls` in `effects.js`) has a square of `sea[2]` beneath it, wrong over a beach in the same
  way. It's drawn in the air, after the ships. The simplest cure is to fill that square with `SHADE` under `multiply`.
  It then falls properly on decks too.
* **Wreckage thrown up by an explosion** (`PLANS/fire.md`), once it's in the game: paint its silhouettes in the tint
  and stamp them on the same layer.
* **Boats and rafts** have no shadow now. Leave them so unless asked.

## What to watch for

* **A sinking ship's shadow fades** by `globalAlpha`, in quarters. On the layer this still works, but where her rig's
  shadow lies on her hull's it's a little darker, as it is today. It's hard to see on a ship going down.
* **Far out** the stamps are drawn smoothed, so a shadow's edge is soft, as now. Nothing to change.
* **Cost: one more canvas the size of the screen.** On a phone of 390×664 at 3 screen pixels to one of CSS that is about
  9 MB, and each frame clears it and lays it once. A desktop without a graphics chip showed little clear change, within
  the noise. **It hasn't been timed on a real phone.** If it tells there:
  1. Clear and lay only the box about the shadows in sight, not the whole screen (cheap to do: grow a box as each is
     stamped, and pass it to `clearRect` and `drawImage`).
  2. If memory is the trouble, make the layer half the size. The edges will then be coarser, so look before keeping it.
* **Canvas memory.** Keep the one layer; never make one a frame. The title picture and the shipyard's little pictures
  are other sizes, and resizing throws the pixels away and takes new memory each time. If that shows, only ever grow the
  layer, and clear and draw just the part in use.
* **The house rule.** `CLAUDE.md` says of the palette, "no half-transparent pixels". This is a chosen exception, like the
  clouds and the lights. Say so there, or the next agent will take it out.

## Order of work

1. Steps 1 to 3 together, in one commit: apart, they leave lilac shadows. Look at the title card and the shipyard too.
2. Shot in flight (step 5).
3. The box about the shadows, only if a phone needs it.
4. `CLAUDE.md`: the shadow layer under *One painter for every ship*, and the exception to the palette rule. Leave
   `README.md` alone: no rule has changed.

## Checking it

* `node --check` on each file changed.
* In a browser, with no `pageerror`: a ship over deep water, shallows, sand and jungle, by day and by night. To get
  there, turn the island on in Muster for Battle, then move `shipshape.player` to its shore from the console.
* **Overlap:** two ships alongside, and her sails' shadows over her hull's: one even tone, no joins.
* **No lilac anywhere:** the title card, the shipyard's pictures, a ship sinking, a prize, every hull.
* The thin line round each hull is just as it was: blue for one side, red for the other.
* Sizes: 390×664, 360×640 and a desktop.

## For the owner: the line round the hull

It isn't needed for shadows, so nothing here touches it. If it bothers you once the shadows are right, the choices are:

1. **Leave it** (recommended): it's how you tell whose ship she is close to.
2. **Darken it on the sunny side**, so it reads as paint and not as an edge of light: use tone 2 where it now uses 3.
3. **Take it off**, painting that pixel as wood. Her flags and her men would then be all that shows her side.
