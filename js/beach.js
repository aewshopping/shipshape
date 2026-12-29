// How the campaign begins: an island in the sun, always the same one, the player lying on a towel at the top of its beach, and the first
// mate pulling in from the sea in a small boat with something to say. It's the battle's own map and pictures with no battle on it, drawn on the same
// canvas. Once he's said it, the two of them walk down to the boat and row away (`leave`). A tap hurries either along. What he says is `story.js`'s, and what comes after it game.js's business.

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
/** Going: how long after he's done the player is up off the towel, how long till they've their oars out, how long and how far they back her off the sand, how long bringing her head round, and how long pulling out past the bottom of the screen: seconds and units. */
const GETS_UP = 0.7;
const SETTLES = 0.9;
const BACKS = { t: 1.8, by: 5 };
const TURNS = 2.4;
const PULLS = 2.5;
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
    this.leaving = null; // once they're going: how long since, and what's to come after
    this.player = { team: 'player', id: 1, admiral: true, alive: true };
    this.mate = { team: 'player', id: 2, mate: true, alive: true };
    this.boat = { id: 0, team: 'player', heading: 0, stroke: 0, men: [this.mate] };
  }

  /** He's hurried ashore; or, once they're going, they're gone. */
  hurry() {
    if (this.leaving) this.leaving.t = Infinity;
    else this.t = Math.max(this.t, ROWS_IN + SHIPS_OARS + 99);
  }

  /** The player gets up off the towel, and the two of them walk down to the boat, climb in and row off out of sight: then `onGone()`. */
  leave(onGone) { this.leaving = { t: 0, onGone, at: { ...this.boat }, walks: [{ man: this.mate, from: STANDS, after: 0.3 }, { man: this.player, from: [TOWEL[0], TOWEL[1] + 1.2], after: GETS_UP }] }; }

  /** ...and `dt` seconds of that. */
  #go(dt) {
    const go = this.leaving, { at } = go;
    go.t += dt;
    const c = Math.cos(at.heading), s = Math.sin(at.heading), stem = [at.x + c * 2.6, at.y + s * 2.6];
    // Down the beach, he first and the player after him, and over her bow.
    let aboard = 0;
    for (const w of go.walks) {
      const far = Math.hypot(stem[0] - w.from[0], stem[1] - w.from[1]), gone = Math.max(0, go.t - w.after) * WALKS, f = Math.min(1, gone / far);
      Object.assign(w, { x: w.from[0] + (stem[0] - w.from[0]) * f, y: w.from[1] + (stem[1] - w.from[1]) * f, going: gone > 0, up: go.t >= w.after * 0.6, by: Math.atan2(stem[1] - w.from[1], stem[0] - w.from[0]), in: f === 1 });
      aboard = Math.max(aboard, w.after + far / WALKS);
    }
    this.boat.men = go.walks.filter((w) => w.in).map((w) => w.man);
    // Backed off the sand, her head brought round to seaward, and away.
    const t = go.t - aboard - SETTLES, back = Math.max(0, Math.min(1, t / BACKS.t)), round = Math.max(0, Math.min(1, (t - BACKS.t * 0.8) / TURNS)), out = Math.max(0, t - BACKS.t - TURNS * 0.6);
    const ease = (x) => x * x * (3 - 2 * x), off = [at.x - c * BACKS.by * ease(back), at.y - s * BACKS.by * ease(back)];
    const sea = Math.atan2(FROM[1] - off[1], FROM[0] - off[0]), turn = Math.atan2(Math.sin(sea - at.heading), Math.cos(sea - at.heading)), way = at.heading + turn * ease(round), run = (6 * out * out) / (out + 1);
    Object.assign(this.boat, { heading: way, x: off[0] + Math.cos(way) * run, y: off[1] + Math.sin(way) * run });
    if (t > 0) this.boat.stroke += STROKE * dt * (back < 1 ? -1 : 1);
    if (t > BACKS.t + TURNS * 0.6 + PULLS || go.t === Infinity) go.onGone();
  }

  /** Let `dt` seconds go by: where the boat's got to, and he. */
  step(dt) {
    this.t += dt;
    if (this.leaving) { this.#go(dt); return; }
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
    const afoot = this.leaving ? this.leaving.walks.filter((w) => w.up && !w.in) : this.walk ? [{ ...this.walk, man: this.mate }] : [];
    for (const { man, x: wx, y: wy, going, by } of afoot.sort((p, q) => p.y - q.y)) {
      const [x, y] = px([wx, wy]);
      ctx.fillStyle = DAY.beach[1]; // (his shadow on the sand)
      ctx.fillRect(x - d, y - d, 5 * d, d);
      if (going) drawMan(ctx, man, x, y, d, viewFor(by), Math.floor(this.t / STEP) % 2 ? 'walk1' : 'walk2');
      else drawMan(ctx, man, x, y, d, 'left', 'stand');
    }
    ctx.setTransform(pr, 0, 0, pr, 0, 0);
    this.ashore.drawHigh(ctx, cam, pr);
  }

  /** The towel and who's on it, if they've not got up, a coconut with a straw in it by his hand, his middle at (x, y) and `d` of the screen's pixels to a pixel of art. */
  #towel(ctx, [x, y], d) {
    const block = (i, j, w, h, colour) => { ctx.fillStyle = colour; ctx.fillRect(x + i * d, y + j * d, w * d, h * d); };
    block(-7, -4, 14, 8, DAY.red[2]);
    block(-7, -4, 14, 1, DAY.red[3]);
    for (const i of [-6, 5]) block(i, -4, 1, 8, DAY.white[5]);
    block(-7, 4, 14, 1, DAY.beach[1]); // (its edge, in shadow)
    for (let j = -4; j < 4; j += 2) { block(-8, j, 1, 1, DAY.white[4]); block(7, j, 1, 1, DAY.white[4]); }
    if (!this.leaving?.walks?.[1].up) drawFallen(ctx, this.player, x, y, d, false);
    block(4, 7, 3, 3, DAY.wood[1]);
    block(4, 7, 2, 1, DAY.wood[3]);
    block(5, 7, 1, 1, DAY.white[5]);
    block(6, 5, 1, 2, DAY.pink[0]);
    block(7, 10, 1, 1, DAY.beach[1]);
  }
}
