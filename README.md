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
* **Speed vs. turning.** A short move is slow and lets you turn sharply. A long move is fast but can only turn gently.
  The pale fan shows everywhere you can reach this turn.
* **Set Sail.** Press the button (or Enter/Space). Both ships play out their moves at the same time over 3 seconds.
  The computer chose its move before seeing yours.
* **Broadsides.** Each ship has a firing arc on both sides. When the enemy is inside a loaded arc, that side fires
  automatically. After firing, a side takes 4 seconds to reload. The bright outer edge of the arc fills back up as it reloads.
  Shots lose accuracy at long range.
* A ship sinks when its health bar runs out. Ramming damages both ships.

Controls work with touch, mouse or pen. 🔭 changes the camera angle (top-down, angled, low side-on). You can still plot
your course in any view. **V** also changes the camera, and 🔊 turns the sound on or off.

## Code layout

All code is plain ES modules in `js/`:

| File | Purpose |
| --- | --- |
| `main.js` | Entry point and animation loop |
| `game.js` | Renderer, scene, turn phases (planning → executing → ending) |
| `config.js` | Tunable constants (speeds, turn limits, gun range, reload, damage) |
| `movement.js` | Constant-curvature arc movement and the drag-to-command search |
| `ship.js` | Ship state, firing-arc checks |
| `combat.js` | Broadside firing, cannonball flight, hits, collisions |
| `ai.js` | Enemy captain: scores a fan of candidate moves against predicted player moves |
| `ocean.js` | Wave shader (Gerstner-style swell, foam, glints, cloud shadows) and matching JS wave height |
| `shipModel.js` | Procedural low-poly ship model |
| `shipView.js` | Ship bobbing, heel, recoil, wake, damage smoke, sinking |
| `overlay.js` | Planning visuals: reachable fan, course ribbon, ghost ship, firing arcs |
| `effects.js` / `particles.js` | Muzzle flashes, smoke, splashes, splinters, cannonballs |
| `camera.js` | Camera rig with auto-framing and switchable pitch |
| `input.js` | Pointer-event drag handling |
| `ui.js` | DOM HUD, floating health bars, damage pop-ups, result screens |
| `audio.js` | Synthesised sound effects (Web Audio, no files) |

Game logic (`movement`, `ship`, `combat`, `ai`) has no rendering dependencies, so it can run headless in Node.

## Version 1 scope

One player ship against one computer ship on open sea. Wind has no effect, and there are no islands or rocks.
