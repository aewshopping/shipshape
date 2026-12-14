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
  order that side to **fire as she bears**. During the coming turn, the broadside goes off the moment any part of
  the enemy's hull comes inside that arc and within range of the loaded shot. Tap the button again to cancel.
  The order lasts one turn. If the enemy never comes into the arc, the guns stay loaded.
* **Choose your moment.** The gun crews fire at the first chance they get, even if it is a long-range shot at the
  edge of the arc. Order a broadside on the turn you expect a close, square shot, and hold fire when you don't. A
  marker in the side's colour shows where on your course the guns would bear if the enemy held its course, with the
  arc drawn there. It's only a guess: the enemy moves at the same time as you.
* **Each side loads separately.** Firing one broadside doesn't affect the other battery: you can fire your
  starboard guns, wheel round and fire your port guns while starboard reloads. Reloading takes 7 seconds, a little
  over two turns, so each broadside matters. The strip along the bottom of each fire button fills as that side reloads. The enemy's loaded state is shown by its amber arcs.
* **Aim.** If the enemy is inside the arc when you fire, the guns train on it, leading a moving target. If not, the
  broadside goes off straight abeam and probably misses ("Out of arc!").
* **Hold steady.** Firing in the middle of a hard turn scatters the shot. Shots also spread more at long range.
* **Range matters.** Damage falls off from ×1.6 point-blank to ×0.6 at the edge of the arc. Balls fall into the sea
  just past maximum range.
* **Ammunition.** Each side has its own shot button above its fire button (**A** for port, **D** for starboard).
  You can carry chain shot on one side and round shot on the other. Each button swaps between:
  * **Round shot:** smashes hulls. About 7 hull damage per ball, five balls per broadside.
  * **Chain shot:** spinning pairs of balls that shred rigging (about 13 sail damage each) but barely scratch the hull.
    Shorter range and wider spread.

  If that side is already loaded with the other type, its guns must be drawn and reloaded (4.5 seconds) before they
  can fire the new shot, and its shot button gets a gold border. The other side is not affected. Swapping while a
  side is reloading anyway costs nothing extra. The computer chooses its own shot for each side, and a pop-up tells
  you when it switches.
* **Where the ball hits matters.**
  * **Stern:** a raking shot through the stern does ×1.75 damage.
  * **Bow:** ×1.25 damage.
  * **Sides and deck:** normal damage.
  * **Sails:** a round shot through the rigging damages the sails lightly and carries on. Sails disappear from the
    model as they're shot away. Damaged sails lower top speed and acceleration. With no sails left, a ship drifts
    to a stop and can't move or turn.

### Ramming

* Collisions use the true hull outline. What counts is the **closing speed**, meaning how fast the two hulls are
  moving into each other along the line of impact, not just how fast you're going.
* Driving your bow square into the enemy's side at full speed does about 90 damage, which nearly sinks it. Half speed
  does about 30. Stern rams do ×1.1 damage, and bow-to-bow only ×0.35.
* Glancing blows, brushing bows and side-by-side scrapes do only a few points.
* The rammer's bow takes 12% of the damage and the impact kills most of its way. The victim is shoved aside.

* A ship sinks when its hull bar runs out. Both ships have exactly the same speed, turning, guns, range and armour.

Controls work with touch, mouse or pen. 🔭 changes the camera angle (top-down, angled, low side-on). You can still plot
your course in any view. **V** also changes the camera, **Q**/**E** order port/starboard broadsides, **A**/**D** swap port/starboard shot, and 🔊 turns the sound on or off.

## Code layout

All code is plain ES modules in `js/`:

| File | Purpose |
| --- | --- |
| `main.js` | Entry point and animation loop |
| `game.js` | Renderer, scene, turn phases (planning → executing → ending) |
| `config.js` | Tunable constants shared by both ships (speeds, turn limits, guns, ammo, ram damage) |
| `movement.js` | Turning movement with momentum (speed window per turn), sail speed cap, drag-to-command search |
| `ship.js` | Ship state (hull, sails, momentum-driven speed), firing-arc checks |
| `hitbox.js` | Hull outline and rigging volumes; which face was struck; hull-to-hull contact |
| `combat.js` | "Fire as she bears" orders, cannonball flight, range and face damage, ramming, collisions |
| `ai.js` | Enemy captain: scores moves for broadsides, raking, ramming and safety; decides when to order fire; picks ammo |
| `ocean.js` | Wave shader (Gerstner-style swell, foam, glints, cloud shadows) and matching JS wave height |
| `shipModel.js` | Procedural low-poly ship model |
| `shipView.js` | Ship bobbing, heel, recoil, wake, damage smoke, sinking |
| `overlay.js` | Planning visuals: both reach fans, course ribbon, ghost ship, predicted bearing markers, firing arcs |
| `effects.js` / `particles.js` | Muzzle flashes, smoke, splashes, splinters, cannonballs |
| `camera.js` | Camera rig with auto-framing and switchable pitch |
| `input.js` | Pointer-event drag handling |
| `ui.js` | DOM HUD, floating health bars, damage pop-ups, result screens |
| `audio.js` | Synthesised sound effects (Web Audio, no files) |

Game logic (`movement`, `ship`, `combat`, `ai`) has no rendering dependencies, so it can run headless in Node.

## Version 1 scope

One player ship against one computer ship on open sea. Wind has no effect, and there are no islands or rocks.
