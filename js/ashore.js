// Who's ashore in a battle: the beasts, birds and people (fauna.js, folk.js) of every coast and island in it, as many as the map's
// Fauna has (`fauna`, atlas.js), put where they may stand once all the land's there, moved on and drawn. Only for
// the look of it: no rule knows of them, no shot touches them, and a headless battle has none. They go by the real clock, as the
// sea does, so they're about their business while the captains plan.

import { ART_UNIT as U } from './pixels.js';
import { DRAUGHT, MAP } from './config.js';
import { Herd, KINDS, drawBeast, poseOf, seenOn, shadeBeast, thingsOf } from './fauna.js';
import { BUCKET, TALL, onRock } from './land.js';
import { Crowd } from './townsfolk.js';
import { streamOf } from './util.js';

const REACH = 70;                 // units inland: as far as a captain would make one out
const SAND = 9;                   // units of a mainland's shore that are the beach...
const DRY = 0.11;                 // ...and on an island, all that stands no higher than this
const CELL = 8;                   // units a side of the squares the land's sorted into, to look for a place in
const ISLET = 0.12, SMALL = 0.5;  // stretches 100 units square: nobody on an island smaller than the one, and on one smaller than the other only birds and bathers
const STOCK_MS = 2;               // milliseconds a frame may spend putting them ashore
const LEAST = 0.45;               // screen pixels a pixel of art below which they're too small to draw
/** Units off that a noise puts them to flight: a great gun, a ball or a shell coming down on the land, a musket, and a ship blown up. */
const FRIGHT = { shot: 130, landHit: 60, burst: 170, musket: 45, exploded: 380 };

const HEARD = 1.7;                // ...and how much further off in a town, where the noise runs along the lanes
const TOWN = [0, 14, 36, 60, 100], GUARD = 8; // people about a port's town, by how many there are ashore, and sentries in its castle and on its mole

/** The battle's events that make them take fright. */
export const NOISES = new Set(Object.keys(FRIGHT));

const [NONE, LAND, SHORE, WATER, WADE, SWIM, EDGE, WET] = [1, 2, 3, 4, 5, 6, 7, 8];
const NAMES = [null, null, 'land', 'shore', 'water', 'wade', 'swim', 'edge', 'wet'];

/**
 * What lies at each unit of the land painted as `map` from `survey`, for `Herd`'s `ground`, within `box` (both of the land's own frame): worked out
 * where it's asked for and kept. Nothing stands where a tree's picture does, on rock, in a stream or among a farmer's crops.
 */
export function footing(survey, map, box) {
  const ch = survey.chart, { look, buckets, bx, by, bounds: B } = map;
  const W = Math.ceil(box.maxX - box.minX), H = Math.ceil(box.maxY - box.minY), seen = new Uint8Array(W * H);
  const hidden = (x, y) => {
    const i0 = Math.max(0, Math.floor((x - TALL - B.minX) / BUCKET)), i1 = Math.min(bx - 1, Math.floor((x + TALL - B.minX) / BUCKET)), j0 = Math.max(0, Math.floor((y - 2 - B.minY) / BUCKET)), j1 = Math.min(by - 1, Math.floor((y + TALL - B.minY) / BUCKET));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const { x: tx, y: ty, sp } of buckets[j * bx + i]) {
      if (x > tx - sp.ox / U - 1.5 && x < tx + (sp.w - sp.ox) / U + 1.5 && y > ty - sp.oy / U - 0.5 && y < ty + 1.1) return true;
    }
    return false;
  };
  const what = (x, y) => {
    if (map.built(x, y, 1) || map.town?.hides(x, y) || map.outworks?.hides(x, y)) return NONE;
    const h = ch.at(x, y);
    if (h < -DRAUGHT.shallow * 0.9) return NONE;
    if (h < -0.008) return hidden(x, y) || onRock(map.areas, x, y, 1.5, 4) ? NONE : h < -DRAUGHT.shallow * 0.45 ? SWIM : WADE;
    if (h < 0.02) return hidden(x, y) || onRock(map.areas, x, y, 1.5, 4) ? NONE : h < 0 ? EDGE : WET;
    const off = survey.lie ? survey.lie.far.at(x, y) : 0;
    if (off > REACH) return NONE;
    if (h > 0.1 && look.pool?.(x, y, survey, h)) return WATER;
    if ((survey.lie && survey.lie.gully(x, y) > -0.6) || look.thick?.(survey, ch, x, y) || onRock(map.areas, x, y, 1.5, 4) || hidden(x, y)) return NONE;
    return (survey.lie ? off < SAND : h < DRY) ? SHORE : LAND;
  };
  return (x, y) => {
    const i = Math.floor(x - box.minX), j = Math.floor(y - box.minY);
    if (!(i >= 0 && j >= 0 && i < W && j < H)) return null;
    return NAMES[(seen[j * W + i] ||= what(box.minX + i + 0.5, box.minY + j + 0.5))];
  };
}

/** The land within `box` sorted into squares: `area` of it, in stretches 100 units square, and `anywhere(likes, rand)` a likely point of it for one who likes that. */
export function sorted(survey, box) {
  const ch = survey.chart, land = [], sand = [], sea = [];
  for (let y = box.minY + CELL / 2; y < box.maxY; y += CELL) for (let x = box.minX + CELL / 2; x < box.maxX; x += CELL) {
    const h = ch.at(x, y);
    if (h < -DRAUGHT.middling) continue;
    if (h < 0.02) { sea.push(x, y); continue; }
    const off = survey.lie ? survey.lie.far.at(x, y) : 0;
    if (off > REACH) continue;
    land.push(x, y);
    if (survey.lie ? off < SAND + CELL / 2 : h < DRY + 0.03) sand.push(x, y);
  }
  const from = { shore: sand, sand, swim: sea };
  const anywhere = (likes, rand) => {
    const list = likes === 'water' && rand() < 0.4 ? sea : from[likes] ?? land, k = 2 * Math.floor((rand() * list.length) / 2);
    return list.length ? { x: list[k] + (rand() - 0.5) * CELL, y: list[k + 1] + (rand() - 0.5) * CELL } : null;
  };
  return { area: (land.length / 2) * (CELL * CELL) / 1e4, anywhere };
}

/** The land a look's painted as, as the beasts have it. */
const homeOf = (look) => ({ tropic: 'jungle', sands: 'desert' })[look ?? 'tropic'] ?? look ?? 'jungle';

/** All those ashore in one battle: on `land` (`Land`), as many as `much` (0 none to 4 lots), the same for the same `seed`; `least` flocks of each kind at the fewest (the bench's, lab/fauna.html). */
export class Ashore {
  constructor(land, much, seed, least = 0) {
    Object.assign(this, { land, much, seed, least, herds: [], crowds: [], done: new Set() });
  }

  /** Whether they may be about: nobody comes ashore till all the land's there, to the last of the surf (the owner's). */
  get #may() { return this.land.made === 1; }

  /** How many there are, so far. */
  get count() { return this.herds.reduce((n, { herd }) => n + herd.all.length, 0); }

  /** On by `dt` seconds: those in sight of `cam` every time, the rest now and then. */
  step(dt, cam) {
    if (!this.much || !this.#may) return;
    if (this.done.size < this.land.isles.length) this.#settle();
    this.#people();
    let left = STOCK_MS;
    const tl = cam.toWorld(0, 0), br = cam.toWorld(cam.w, cam.h);
    for (const { herd, dx, dy } of this.herds) {
      if (left > 0) { const t0 = performance.now(); herd.stock(left); left -= performance.now() - t0; }
      herd.step(dt, (a) => a.x + dx > tl.x - 6 && a.x + dx < br.x + 6 && a.y + dy > tl.y - 6 && a.y + dy < br.y + 6);
    }
    for (const { crowd } of this.crowds) { if (left > 0) { const t0 = performance.now(); crowd.stock(left); left -= performance.now() - t0; } crowd.step(dt); }
  }

  /** Put a town's people about it, once it's painted. */
  #people() {
    for (const { dx, dy, map: { town } } of this.land.maps) if (town?.done && !this.crowds.some((c) => c.crowd.town === town)) this.crowds.push({ dx, dy, crowd: new Crowd(town, TOWN[this.much], GUARD) });
  }

  /** Make a herd for the next land that's planted, one at a time. */
  #settle() {
    for (const { dx, dy, map } of this.land.maps) {
      const isle = this.land.isles.find((i) => i.dx === dx && i.dy === dy);
      if (this.done.has(isle)) continue;
      this.done.add(isle);
      const { survey } = isle, B = map.bounds, R = MAP.half - 3;
      if (/^shoal/.test(survey.recipe.tag ?? '')) continue; // (no land to it)
      const box = { minX: Math.max(B.minX, -R - dx), minY: Math.max(B.minY, -R - dy), maxX: Math.min(B.maxX, R - dx), maxY: Math.min(B.maxY, R - dy) };
      if (box.maxX <= box.minX || box.maxY <= box.minY) continue;
      const streams = (name) => streamOf(this.seed, `fauna:${survey.recipe.tag ?? 'main'}:${name}`), { area, anywhere } = sorted(survey, box);
      if (area < ISLET) continue;
      const kinds = seenOn(homeOf(survey.recipe.look)).filter((k) => area > SMALL || KINDS[k].flies || !KINDS[k].land);
      this.herds.push({ dx, dy, box, herd: new Herd(kinds, box, footing(survey, map, box), this.much, { rand: streams('about'), streams, area, anywhere, least: this.least }) });
      return;
    }
  }

  /** Something goes off at a world point: what the battle's `event` is called. */
  startle(event, x, y) {
    const reach = FRIGHT[event];
    for (const { crowd, dx, dy } of this.crowds) crowd.startle(x - dx, y - dy, reach * HEARD);
    for (const { herd, dx, dy, box } of this.herds) {
      if (x - dx > box.minX - reach && x - dx < box.maxX + reach && y - dy > box.minY - reach && y - dy < box.maxY + reach) herd.startle(x - dx, y - dy, reach);
    }
  }

  /** Draw those on the ground, and the shadows of all, over the land. */
  drawLow(ctx, cam, dpr) {
    if (!this.#may) return;
    this.#draw(ctx, cam, dpr, false);
    for (const { crowd, dx, dy } of this.crowds) crowd.draw(ctx, cam, dpr, dx, dy);
  }

  /** Draw the birds on the wing, over the ships. */
  drawHigh(ctx, cam, dpr) { if (this.#may) this.#draw(ctx, cam, dpr, true); }

  #draw(ctx, cam, dpr, aloft) {
    const d = (cam.scale / U) * dpr;
    if (d < LEAST || !this.herds.length) return;
    const out = [], sun = [];
    for (const { herd, dx, dy } of this.herds) for (const a of herd.all) {
      const on = (x, y) => cam.inSight(x + dx, y + dy, 5), up = a.high > 0 || a.what === 'fly';
      const add = (list, pose, x, y, high = 0, z = y) => { const s = cam.toScreen(x + dx, y + dy); list.push({ pose, x: s.x * dpr, y: s.y * dpr, high, z: z + dy }); };
      if (!aloft && (a.left || KINDS[a.kind].prop)) for (const t of thingsOf(a)) if (on(t.x, t.y)) { add(out, t.pose, t.x, t.y, 0, t.under ? t.y - 1 : t.y); add(sun, t.pose, t.x, t.y); }
      if (!on(a.x, a.y)) continue;
      const pose = poseOf(a);
      if (!aloft) add(sun, pose, a.x, a.y, a.high * 2);
      if (up === aloft) add(out, pose, a.x, a.y, a.high * 2);
    }
    if (!out.length && !sun.length) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = d < 1;
    ctx.globalCompositeOperation = 'multiply';
    for (const { pose, x, y, high } of sun) shadeBeast(ctx, pose, x, y, d, high);
    ctx.globalCompositeOperation = 'source-over';
    out.sort((a, b) => a.z - b.z);
    for (const { pose, x, y, high } of out) drawBeast(ctx, pose, x, y - high * d, d);
    ctx.restore();
  }
}
