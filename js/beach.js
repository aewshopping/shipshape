// How the campaign begins: an island in the sun, always the same one, the player lying on a towel at the top of its beach, and the first
// mate pulling in from the sea in a small boat with something to say. It's the battle's own map and pictures with no battle on it, drawn on the same
// canvas. A tap hurries him in. What he says is `story.js`'s, and what comes after it game.js's business.

import { asMade, writeChart } from './atlas.js';
import { Ashore } from './ashore.js';
import { drawBoat, shadeBoat } from './boatArt.js';
import { CameraRig } from './camera.js';
import { Island, surveysOf } from './chart.js';
import { drawFallen, drawMan, viewFor } from './crewArt.js';
import { Land } from './land.js';
import { DAY } from './palette.js';
import { ART_UNIT, settleScale } from './pixels.js';
import { layShadows } from './shadows.js';

/** The island: tropical, on its own, no shoals about it, and always this one. */
const ISLAND = { map: 'islands', make: { ...asMade('islands'), isles: 1, clime: 0, size: 1, shoals: 0, coast: 0, fauna: 3 }, seed: 1 };
/** Where on it the towel is laid, where his boat comes from, the bend in her way, where her stem takes the sand, and where he stands to speak: units, in the island's own frame. */
const TOWEL = [-13, 27.5];
const FROM = [16, 61];
const BEND = [2, 47];
const LANDS = [-5.5, 38];
const STANDS = [-9.6, 28.6];
/** Seconds he's rowing in, the last of it easing off, then a moment to ship his oars; and how fast he walks, units a second. */
const ROWS_IN = 8;
const SHIPS_OARS = 0.7;
const WALKS = 4.5;
/** Strokes a second, and the seconds to a step. */
const STROKE = 0.55;
const STEP = 0.16;
/** CSS pixels to a pixel of art, about: close in. */
const NEAR = 3;

export class BeachScene {
  /** `onLanded()` once he's standing by the towel. */
  constructor(onLanded) {
    this.onLanded = onLanded;
    this.island = new Island({ dx: 0, dy: 0, survey: surveysOf(writeChart(ISLAND))[0] });
    this.land = new Land(this.island);
    this.ashore = new Ashore(this.land, ISLAND.make.fauna, ISLAND.seed);
    this.rig = new CameraRig();
    this.t = 0;
    this.landed = false;
    this.player = { team: 'player', id: 1, admiral: true, alive: true };
    this.mate = { team: 'player', id: 2, mate: true, alive: true };
    this.boat = { id: 0, team: 'player', heading: 0, stroke: 0, men: [this.mate] };
  }

  /** He's hurried ashore. */
  hurry() { this.t = Math.max(this.t, ROWS_IN + SHIPS_OARS + 99); }

  /** Let `dt` seconds go by: where the boat's got to, and he. */
  step(dt) {
    this.t += dt;
    const f = Math.min(1, this.t / ROWS_IN), u = f < 0.8 ? f * 1.125 : 0.9 + 0.1 * (1 - (1 - (f - 0.8) / 0.2) ** 2); // (she keeps her way, then runs up on the sand)
    const on = (k) => FROM[k] * (1 - u) ** 2 + 2 * BEND[k] * u * (1 - u) + LANDS[k] * u * u, way = (k) => 2 * (1 - u) * (BEND[k] - FROM[k]) + 2 * u * (LANDS[k] - BEND[k]);
    Object.assign(this.boat, { x: on(0), y: on(1), heading: Math.atan2(way(1), way(0)) });
    if (f < 0.95) this.boat.stroke += STROKE * dt;
    const c = Math.cos(this.boat.heading), s = Math.sin(this.boat.heading), out = [this.boat.x + c * 2.6, this.boat.y + s * 2.6];
    const far = Math.hypot(STANDS[0] - out[0], STANDS[1] - out[1]), gone = Math.max(0, this.t - ROWS_IN - SHIPS_OARS) * WALKS, w = Math.min(1, gone / far);
    this.walk = this.t > ROWS_IN + SHIPS_OARS ? { x: out[0] + (STANDS[0] - out[0]) * w, y: out[1] + (STANDS[1] - out[1]) * w, going: w < 1, by: Math.atan2(STANDS[1] - out[1], STANDS[0] - out[0]) } : null;
    this.boat.men = this.walk ? [] : [this.mate];
    if (w === 1 && !this.landed) {
      this.landed = true;
      this.onLanded();
    }
  }

  /** Draw it all on `ctx`, a canvas `w` by `h` CSS pixels at `pr` of the screen's own to each, over the game's own `sea`. */
  draw(ctx, sea, w, h, pr, time, dt) {
    const cam = this.rig, scale = settleScale(NEAR * ART_UNIT, pr);
    cam.setViewport(w, h);
    // (The towel a little below the middle, clear of the box he speaks in, and left of it, with the way the boat comes in sight.)
    Object.assign(cam, { dpr: pr, scale, x: TOWEL[0] + 3.5, y: TOWEL[1] - (h * 0.06) / scale, manual: true });
    cam.goal = { x: cam.x, y: cam.y, scale };
    ctx.setTransform(pr, 0, 0, pr, 0, 0);
    sea.draw(ctx, cam, w, h, time, dt);
    this.land.draw(ctx, cam, pr, time);
    this.ashore.step(dt, cam);
    this.ashore.drawLow(ctx, cam, pr);
    const at = ({ x, y }) => ({ ...cam.toScreen(x, y), s: scale, time });
    ctx.imageSmoothingEnabled = false;
    layShadows(ctx, (g) => shadeBoat(g, this.boat, at(this.boat)));
    const d = Math.max(1, Math.round((scale * pr) / ART_UNIT)), px = ([x, y]) => { const p = cam.toScreen(x, y); return [Math.round(p.x * pr), Math.round(p.y * pr)]; };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.#towel(ctx, px(TOWEL), d);
    ctx.setTransform(pr, 0, 0, pr, 0, 0);
    drawBoat(ctx, this.boat, at(this.boat));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.walk) {
      const [x, y] = px([this.walk.x, this.walk.y]);
      ctx.fillStyle = DAY.beach[1]; // (his shadow on the sand)
      ctx.fillRect(x - d, y - d, 5 * d, d);
      if (this.walk.going) drawMan(ctx, this.mate, x, y, d, viewFor(this.walk.by), Math.floor(this.t / STEP) % 2 ? 'walk1' : 'walk2');
      else drawMan(ctx, this.mate, x, y, d, 'left', 'stand');
    }
    ctx.setTransform(pr, 0, 0, pr, 0, 0);
    this.ashore.drawHigh(ctx, cam, pr);
  }

  /** The towel and who's on it, a coconut with a straw in it by his hand, his middle at (x, y) and `d` of the screen's pixels to a pixel of art. */
  #towel(ctx, [x, y], d) {
    const block = (i, j, w, h, colour) => { ctx.fillStyle = colour; ctx.fillRect(x + i * d, y + j * d, w * d, h * d); };
    block(-7, -4, 14, 8, DAY.red[2]);
    block(-7, -4, 14, 1, DAY.red[3]);
    for (const i of [-6, 5]) block(i, -4, 1, 8, DAY.white[5]);
    block(-7, 4, 14, 1, DAY.beach[1]); // (its edge, in shadow)
    for (let j = -4; j < 4; j += 2) { block(-8, j, 1, 1, DAY.white[4]); block(7, j, 1, 1, DAY.white[4]); }
    drawFallen(ctx, this.player, x, y, d, false);
    block(4, 7, 3, 3, DAY.wood[1]);
    block(4, 7, 2, 1, DAY.wood[3]);
    block(5, 7, 1, 1, DAY.white[5]);
    block(6, 5, 1, 2, DAY.pink[0]);
    block(7, 10, 1, 1, DAY.beach[1]);
  }
}
