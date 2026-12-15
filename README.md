# Shipshape

A turn-based age-of-sail duel for the browser. It uses simultaneous (WEGO) turns and
drag-to-plot movement, in the style of *Steambirds* by Andy Moore, Daniel Cook and Spry Fox.

## Play

There is no build step. Serve the folder with any static file server and open `index.html`:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000
```

(It has to be served over HTTP, not opened as a `file://` URL, because browsers block ES modules from local files.)

The only dependency is [three.js](https://threejs.org/). It loads from the jsDelivr CDN through the import map in `index.html`.

## How it plays

* **Plan.** Drag the glowing ring (the ghost ship) to choose where your ship will be at the end of the turn.
  You can also tap anywhere on the sea to send the ghost toward that point. The ghost snaps to the nearest
  position your ship can reach.
* **Speed vs. turning.** A short move is slow and lets you turn more sharply. A long move is fast but can only
  turn gently. Even at the slowest speed a ship turns at most 55° per turn (28° at full speed), so you can't spin
  away from an enemy who has worked round to your stern. The pale fan shows everywhere you can reach this turn.
  The faint amber fan shows everywhere the **enemy** can reach.
* **Momentum.** Each turn your speed can rise by at most 6 or fall by at most 7 (on a scale of 8–25). The change is
  spread smoothly over the turn, so building up or shedding speed takes a few turns. A tag under the ghost shows your
  planned speed in knots, with ▲ or ▼ when you're speeding up or slowing down.
* **Set Sail.** Press the button (or Enter/Space). Both ships play out their moves at the same time over 3 seconds.
  The computer chose its move (and its shots) before seeing yours.

### Gunnery

* **Guns fire only when you order it.** Tap **Fire port** (red, **Q**) or **Fire starboard** (green, **E**) to
  order that side to **fire as she bears**. For the coming turn, each loaded gun on that side fires as soon as any
  part of the enemy's hull is inside the arc and within range of its shot. Guns that finish reloading during the turn
  join in. Tap the button again to cancel. The order lasts one turn. If the enemy never comes into the arc, the guns
  stay loaded.
* **Choose your moment.** The gun crews fire at the first chance they get, even if it is a long-range shot at the
  edge of the arc. Order a broadside on the turn you expect a close, square shot, and hold fire when you don't. A
  marker in the side's colour shows where on your course the guns would bear if the enemy held its course, with the
  arc drawn there. It's only a guess: the enemy moves at the same time as you.
* **Each gun is loaded by its crew.** A gun reloads in 7 seconds, a little over two turns, but only while hands are
  working it. Each side loads separately. After a broadside the crew run across the deck to load whichever side
  needs them. With a full crew both sides load at once. With a thin crew the guns load one at a time, or not at
  all. The fire button shows how many guns are loaded ("3 of 5 loaded"). The strip along its bottom fills as the
  next gun loads. The enemy's loaded state is shown by its amber arcs.
* **Aim.** If the enemy is inside the arc when you fire, the guns train on it, leading a moving target. If not, the
  broadside goes off straight abeam and probably misses ("Out of arc!").
* **Hold steady.** Firing in the middle of a hard turn scatters the shot. Shots also spread more at long range.
* **Range matters.** Close shot hits lower, smashes further across the deck and kills more men. Balls fall into the
  sea just past maximum range.
* **Ammunition.** Each side has its own shot button above its fire button (**A** for port, **D** for starboard).
  You can carry chain shot on one side and round shot on the other. Each button swaps between:
  * **Round shot:** aimed at the hull, often between wind and water. Low hits hole the ship below the waterline.
    Higher hits smash across the deck, killing crew and dismounting guns.
  * **Chain shot:** spinning pairs of balls fired high into the rigging. They tear sails and can bring down masts,
    but barely touch the hull. Shorter range and wider spread.

  If a side's guns already hold the other type, they must be drawn and reloaded (4.5 seconds) before they can fire
  the new shot, and that side's shot button gets a gold border. The other side is not affected. The computer
  chooses its own shot for each side, and a pop-up tells you when it switches.

### Damage: water, crew, guns and masts

There are no hit points. Every ball is traced across a top-down plan of the ship from the direction it came from,
and what it hits is what gets damaged.

* **Holes and water.** A ball that strikes below the waterline makes a hole, and water pours into the hold. Two
  pumps amidships, two hands each, can clear about 1.4 units a second between them. While the leaks are less than
  the pumps can manage, the ship stays afloat. When they are more, the water rises. **At 100% water she sinks.**
  A flooding ship also sits lower and loses up to 35% of her speed.
* **Carpenters.** Spare hands plug holes, a slow job. A plugged hole still seeps a little, so a well-holed ship
  needs her pumps manned for the rest of the fight.
* **Crew.** Each ship has 30 men. A ball crossing the deck kills the men in its path, and splinters can kill those
  beside it. A shot through the **stern** travels the whole length of the deck, so raking is deadly. Jobs are
  assigned automatically. Pumps come first when the water is rising, then the worst leaks, then the guns on the
  side facing the enemy, then the other guns, then the rigging. Fewer men means fewer guns loaded, slower repairs
  and weaker pumping. Below 15 hands there aren't enough to work the sails, and the ship slows.
* **Guns.** A ball that strikes a gun can dismount it. It stays out of action for the rest of the battle, so the
  broadside is weaker.
* **Sails and masts.** There are three masts (fore, main and mizzen), each with its own canvas. A ball through
  the rigging tears the sails of every mast it crosses, so a shot along the ship's length (from ahead or astern)
  does the most harm. A ball that strikes a mast damages it, and enough damage brings it down. It falls over the
  side, crushing anyone underneath and taking its sails with it. Riggers slowly mend torn canvas but can't raise a
  fallen mast. Less canvas means a lower top speed and slower acceleration. With no masts left a ship drifts to a stop.
* **Striking her colours.** A ship surrenders if she is down to 5 men or 1 working gun. That counts as a win.

### The ship's condition panel

The **Water** and **Sails** bars on each ship's card at the top show how she is faring. A pulsing water bar means
the water is rising. Tap either card (or press **S**) to open the condition panel. It shows a top-down plan of that
ship with the following:

* the water in the hold
* each hole, leaking or plugged
* the guns, with how loaded each one is
* the masts and how much canvas each has left
* every crew member, coloured by job
* the paths of recent shots

Below the plan it shows the water, crew, guns and sails, the leak and pump rates, and how many hands are on each
job. Tabs switch between your ship and the enemy's. It stays open while the turn plays out, and the camera keeps
both ships in view beside it. Tap ✕ or press **Escape** to close it.

### Ramming

* Collisions use the true hull outline. What counts is the **closing speed**, meaning how fast the two hulls are
  moving into each other along the line of impact, not just how fast you're going.
* Driving your bow square into the enemy's side at full speed stoves in her planking below the waterline. The leak
  is far more than her pumps can manage, and she sinks within a few turns. At half speed she can usually save
  herself if her pumps and carpenters are manned. The impact also kills men and can dismount guns near the point
  of impact.
* Stern rams do a little more, and bow-to-bow far less. Glancing blows, brushing bows and side-by-side scrapes open
  only small leaks.
* The rammer's bow is damaged too, and the impact kills most of its way. The victim is shoved aside.

Both ships have exactly the same speed, turning, guns, crew and range.

Controls work with touch, mouse or pen. 🔭 changes the camera angle (top-down, angled, low side-on). You can still plot
your course in any view. **V** also changes the camera, **Q**/**E** order port/starboard broadsides, **A**/**D** swap port/starboard shot, **S** opens the condition panel, and 🔊 turns the sound on or off.

## Code layout

All code is plain ES modules in `js/`:

| File | Purpose |
| --- | --- |
| `main.js` | Entry point and animation loop |
| `game.js` | Renderer, scene, turn phases (planning → executing → ending) |
| `config.js` | Tunable constants shared by both ships (speeds, turn limits, guns, ammo, ram damage) |
| `movement.js` | Turning movement with momentum (speed window per turn), sail speed cap, drag-to-command search |
| `ship.js` | Ship state (momentum-driven speed, top speed from canvas, flooding and crew), firing-arc checks |
| `shipboard.js` | The deck-plan simulation: guns, crew and their jobs, holes, pumps, water, masts; tracing shot across the deck |
| `hitbox.js` | Hull outline and rigging volumes; which face was struck; hull-to-hull contact |
| `combat.js` | "Fire as she bears" orders, cannonball flight, hull and rigging hits, ramming, collisions, sinking and striking |
| `ai.js` | Enemy captain: scores moves for broadsides, raking, ramming and safety; decides when to order fire; picks ammo |
| `ocean.js` | Wave shader (Gerstner-style swell, foam, glints, cloud shadows) and matching JS wave height |
| `shipModel.js` | Procedural low-poly ship model |
| `shipView.js` | Ship bobbing, heel, recoil, wake, damage smoke, falling masts, dismounted guns, settling and sinking |
| `overlay.js` | Planning visuals: both reach fans, course ribbon, ghost ship, predicted bearing markers, firing arcs |
| `effects.js` / `particles.js` | Muzzle flashes, smoke, splashes, splinters, cannonballs |
| `camera.js` | Camera rig with auto-framing and switchable pitch |
| `input.js` | Pointer-event drag handling |
| `ui.js` | DOM HUD, floating water and sail bars, damage pop-ups, result screens |
| `deckView.js` | The ship's condition panel: a canvas deck plan and stats |
| `audio.js` | Synthesised sound effects (Web Audio, no files) |

Game logic (`movement`, `ship`, `shipboard`, `combat`, `ai`) has no rendering dependencies, so it can run headless in Node.

## Version 1 scope

One player ship against one computer ship on open sea. Wind has no effect, and there are no islands or rocks.
