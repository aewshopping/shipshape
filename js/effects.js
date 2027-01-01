// Turns combat events into smoke, flashes, splashes and flying splinters, and
// draws the balls in flight, all as little square pixels of the palette, the
// same size as the pixels of the ships: a gun's flash is a yellow-hot heart
// with tongues of orange and red flame and sparks, its smoke grey squares that
// swell and thin away, spray white squares thrown up and falling back.
//
// A particle lives in world units: x, y on the sea, z its height above it
// (drawn a little up the screen, so a splash leaps and falls back).

import { rand } from './util.js';
import { RAMPS, DAY, SHADE, onRelight } from './palette.js';
import { ART_UNIT, snapper, thinned, thickened } from './pixels.js';
import { ART, bake, PUFF_SIZES, PUFF_STAGES, PUFF_CELL } from './sprites.js';

const TAU = Math.PI * 2;
const R = RAMPS;
/** How far up the screen a particle is drawn for each unit of height (a gentle cheat on top-down). */
const LIFT = 0.5;
/**
 * How high a ball is drawn. Raised ground is drawn where it lies on the map, and not lifted up the picture, so a ball fired from it or at it is drawn as high as it is over the
 * straight line between the two of them, and leaves the gun's own muzzle.
 */
const heightOf = (b) => (b.mark ? Math.max(0, b.h - (b.from + (b.to - b.from) * Math.min(1, Math.hypot(b.x - b.x0, b.y - b.y0) / b.mark))) : b.h);
const CAPACITY = 1600; // particles in each layer, at most

/**
 * Pixels of art a unit, and CSS pixels a pixel of art, for the glass's scale
 * `s`: a pixel of art never drawn finer than one of the screen's own pixels,
 * so a speck of spray far out still shows. And the `share` of them that need be shown.
 */
function grain(ctx, s) {
  const pr = Math.abs(ctx.getTransform().a) || 1;
  const p = Math.max(s / ART_UNIT, 1 / pr);
  return { art: s / p, p, share: thinned((s * pr) / ART_UNIT) };
}

/**
 * Flame, spray, foam and splinters are drawn at this share of their size in
 * units: at the ships' own scale a unit is several pixels of art, and a speck
 * of foam as broad as a man looks like a brick.
 */
const SPECK = 0.4;

/**
 * A shell's column of water is great squares of white, right from far off but bricks close to: with the glass nearer
 * than `from` (CSS pixels a unit) its drops are drawn finer, by this power of how much nearer, down to the size of those a
 * gun or a body throws up going over the side (`splash`), and as many more of them (`near`), seen only then, fill it out.
 */
const FINE = { from: 1.6, power: 0.8 };
const fineness = (s) => Math.min(1, FINE.from / s) ** FINE.power;
/** The size (units) of a drop or fleck of foam a splash throws up, at first. */
const dropSize = () => rand(0.8, 1.5);
const FLECK = 1;
/** The size to draw a particle now `size` across, with the glass's `fineness`: a `fine` one no smaller than its `fine`, a splash's. */
const drawn = (q, size, fine) => (q.fine ? Math.min(size, Math.max(size * fine, q.fine)) : size);

/** Whether a particle at screen point `at`, reaching `reach` pixels from it, lies wholly off the screen. */
function offScreen(cam, at, reach) {
  return at.x < -reach || at.y < -reach || at.x > cam.w + reach || at.y > cam.h + reach;
}

// The colours a particle passes through as it ages, first to last, in the light of the moment. Flame and
// sparks give their own light, so they burn in the day's colours by night too.
let SMOKE, SOOT, FOAM, SPRAY, CHIPS, CLOTH, CLODS, DUST;
const FIRE = [DAY.gold[3], DAY.gold[2], DAY.fire[2], DAY.fire[1], DAY.red[2], DAY.red[1]];
const EMBER = [DAY.fire[2], DAY.fire[1], DAY.red[2], DAY.red[1]];
/** Chips and dust of the ground wholly of one ramp's colours, for each kind of ground by the name of its ramp. */
const each = (kinds, of) => Object.fromEntries(Object.entries(kinds).map(([k, ramp]) => [k, of(R[ramp])]));
const clods = (kinds) => each(kinds, (r) => [[r[4], r[3]], [r[3], r[2]], [r[2], r[1]]]);
const dusts = (kinds) => each(kinds, (r) => [r[4], r[4], r[3], r[3], r[2]]);
/** Take the particles' colours from the palette now in use. */
function tint() {
  SMOKE = [R.white[5], R.white[4], R.white[4], R.white[3], R.white[2]];
  SOOT = [R.white[2], R.white[1], R.white[1], R.white[0], R.dusk[2]];
  FOAM = [R.white[5], R.white[5], R.sea[5], R.sea[4]];
  SPRAY = [R.white[5], R.white[5], R.sea[5]];
  CHIPS = [[R.wood[6], R.wood[4]], [R.wood[4], R.wood[2]], [R.wood[2], R.wood[1]]];
  CLOTH = { player: [R.canvas[3], R.canvas[2], R.canvas[1]], enemy: [R.dusk[3], R.dusk[2], R.dusk[1]] };
  // What a ball throws up from the island: sand off the beach, earth and leaves from the jungle, chips of rock.
  CLODS = {
    sand: [[R.beach[2], R.beach[1]], [R.beach[1], R.beach[0]], [R.beach[4], R.beach[3]]],
    wood: [[R.jungle[4], R.jungle[3]], [R.beach[1], R.beach[0]], [R.turf[3], R.turf[2]]],
    rock: [[R.reef[4], R.reef[3]], [R.reef[3], R.reef[2]], [R.reef[2], R.reef[1]]],
    desert: [[R.desert[3], R.desert[2]], [R.desert[2], R.desert[1]], [R.desert[5], R.desert[4]]],
    sandstone: [[R.stone[4], R.stone[3]], [R.stone[3], R.stone[2]], [R.stone[2], R.stone[1]]],
    ...clods({ limestone: 'lime', schist: 'schist', tufa: 'tufa', oldrock: 'oldrock', straw: 'straw' }),
    wall: [[R.earth[4], R.earth[3]], [R.wood[4], R.wood[3]], [R.earth[2], R.earth[1]]], // a battery's of timber and earth
    reeds: [[R.reed[4], R.reed[3]], [R.silt[2], R.silt[1]], [R.silt[1], R.silt[0]]],
  };
  DUST = {
    sand: [R.beach[4], R.beach[3], R.beach[2], R.beach[2], R.beach[1]],
    wood: [R.beach[2], R.beach[1], R.beach[1], R.beach[0], R.jungle[1]],
    rock: [R.reef[5], R.reef[4], R.reef[4], R.reef[3], R.reef[2]],
    desert: [R.desert[5], R.desert[4], R.desert[4], R.desert[3], R.desert[2]],
    sandstone: [R.stone[4], R.stone[4], R.stone[3], R.stone[3], R.stone[2]],
    ...dusts({ limestone: 'lime', schist: 'schist', tufa: 'tufa', oldrock: 'oldrock', straw: 'straw', reeds: 'silt', wall: 'earth' }),
  };
}
tint();
onRelight(tint);
// The light of a great flash by night: from each flash particle `from` or more across, reaching `reach`
// times its size in world units, at first `strength` strong.
const GLOW = { from: 1.8, reach: 2.8, strength: 0.32 };
const GLOW_RGB = [1, 3, 5].map((i) => parseInt(DAY.gold[2].slice(i, i + 2), 16)).join(', ');

/** What a battery's wall is made of, among `CLODS`: its timber and earth, the stone of the fort it's part of, or its own. */
const wallOf = (ship) => (ship.plan.wall === 'wood' ? 'wall' : { stone: 'sandstone', tufa: 'tufa' }[ship.stone] ?? 'schist');

/** A red-hot ball's colours, its own light by day or night: itself, then its trail, and how many seconds behind it each part of that lies. */
const FIRE_HOT = [DAY.fire[1], DAY.fire[2], DAY.fire[1], DAY.fire[0]];
const HOT_TRAIL = 0.014;

/** Seconds between a mortar shell going into the sea and the water it throws up. */
export const PLUME_WAIT = 0.4;

export class Effects {
  constructor() {
    // Layers, drawn at different depths: on the water (under the ships), and
    // in the air (over them).
    this.surface = [];
    this.air = [];
    this.balls = [];
    this.blow(0);
  }

  /** Smoke drifts toward `angle` (radians, on the sea plane): the battle's wind, or toward +x in a calm. */
  blow(angle) {
    this.bx = Math.cos(angle);
    this.by = Math.sin(angle);
  }

  /**
   * Add a particle. `kind`: 'foam' and 'ring' (a ripple) lie on the water,
   * anything else is in the air. `cols` are the colours it passes through as
   * it ages; sizes are world units across, from `size` to `endSize`. A
   * `smoke` puff swells, then thins away, and drifts on the `wind`. A negative
   * `age` holds it back, unseen, for that many seconds. One that's `fine` is drawn smaller close to (`FINE`), down to that size, and one
   * that's `near` is only seen there.
   */
  emit(p) {
    const q = {
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, age: 0, size: 1, endSize: p.size ?? 1,
      cols: SMOKE, drag: 0, gravity: 0, wind: 0, ...p,
    };
    q.lot = q.kind === 'flash' && q.size > 1.5 ? 0 : Math.random(); // which of them show from far off (`thinned`): the heart of a flash always
    if (q.smoke) q.v ??= Math.random() < 0.5 ? 0 : 1; // which of the two shapes of puff
    const layer = q.kind === 'foam' || q.kind === 'ring' ? this.surface : this.air;
    if (layer.length >= CAPACITY) layer.shift();
    layer.push(q);
  }

  /** A mortar going off: a gout of flame straight up out of its mouth, and a great bank of white smoke round it. */
  #mortarSmoke(e) {
    for (let i = 0; i < 5; i++) this.emit({ kind: 'flash', x: e.x + e.dirX * i * 0.5, y: e.y + e.dirY * i * 0.5, z: e.h + i * 2, life: 0.4 - i * 0.04, size: 4.6 - i * 0.6, endSize: 1.2, cols: FIRE });
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * TAU;
      const sp = rand(3, 9);
      this.emit({
        kind: 'puff', x: e.x, y: e.y, z: e.h, vx: Math.cos(a) * sp + e.dirX * 3, vy: Math.sin(a) * sp + e.dirY * 3, vz: rand(1, 6),
        life: rand(2, 3.4), size: rand(1.4, 2.2), endSize: rand(4.5, 6.5), cols: SMOKE, drag: 1.5, wind: 1.2, smoke: true,
      });
    }
  }

  /** A gun going off: a yellow-hot heart, tongues of yellow, orange and red flame, sparks, then the smoke. */
  muzzle(e) {
    if (e.ammo === 'shell') this.#mortarSmoke(e);
    const x = e.x + e.dirX * 0.5;
    const y = e.y + e.dirY * 0.5;
    const z = e.h;
    for (let i = 0; i < 4; i++) {
      this.emit({ kind: 'flash', x: x + e.dirX * i * 0.8, y: y + e.dirY * i * 0.8, z, life: 0.3 - i * 0.03, size: 2.8 - i * 0.5, endSize: 1, cols: FIRE });
    }
    const ang = Math.atan2(e.dirY, e.dirX);
    for (let i = 0; i < 12; i++) {
      const a = ang + rand(-0.55, 0.55);
      const sp = rand(6, 20);
      this.emit({ kind: 'flash', x, y, z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.2, 0.4), size: rand(0.8, 1.4), endSize: 0.4, cols: FIRE, drag: 5 });
    }
    for (let i = 0; i < 10; i++) {
      const a = ang + rand(-0.9, 0.9);
      const sp = rand(14, 30);
      this.emit({ kind: 'spark', x, y, z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.2, 0.45), size: 0.45, cols: EMBER, drag: 3.5 });
    }
    for (let i = 0; i < 10; i++) {
      const sp = rand(3, 13);
      this.emit({
        kind: 'puff', x: x + rand(-0.5, 0.5), y: y + rand(-0.5, 0.5), z: z + 0.2,
        vx: e.dirX * sp + rand(-1.5, 1.5), vy: e.dirY * sp + rand(-1.5, 1.5), vz: rand(0.5, 2),
        life: rand(1.8, 3), size: rand(1, 1.8), endSize: rand(3.5, 5.5), cols: SMOKE, drag: 1.6, wind: 1.2, smoke: true,
      });
    }
  }

  /**
   * A mortar shell bursting `e.h` up, on a ship's deck or ashore (`e.ground`): a white-hot heart, a ring of flame thrown
   * out, burning scraps and splinters raining down, and a great ball of black smoke that hangs over the place.
   */
  shellBurst(e) {
    const { x, y } = e;
    const k = 0.35 + 0.65 * (e.blast ?? 1); // a medium mortar's is the smaller
    const z = Math.max(1, e.h);
    // (Only the heart of it is a `flash`, which throws a light by night: one great glow, not forty.)
    for (let i = 0; i < 7; i++) {
      const a = (i / 6) * TAU;
      const r = i === 6 ? 0 : 2.4 * k;
      this.emit({ kind: i === 6 ? 'flash' : 'spark', x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z, life: rand(0.3, 0.45), size: (i === 6 ? 15 : 9) * k, endSize: 3, cols: FIRE });
    }
    for (let i = 0; i < 34 * k; i++) {
      const a = Math.random() * TAU;
      const sp = rand(10, 34) * k;
      this.emit({ kind: 'spark', x, y, z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0, 12), life: rand(0.35, 0.8), size: rand(2, 4.5) * k, endSize: 0.8, cols: FIRE, drag: 4 });
    }
    for (let i = 0; i < 22 * k; i++) {
      const a = Math.random() * TAU;
      const sp = rand(4, 16);
      this.emit({ kind: 'spark', x, y, z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(14, 34), life: rand(0.7, 1.4), size: rand(1, 2), cols: EMBER, gravity: 38 });
    }
    const bits = e.ground ? CLODS[e.ground] ?? CLODS.sand : CHIPS;
    for (let i = 0; i < 26 * k; i++) {
      const a = Math.random() * TAU;
      const sp = rand(3, 17);
      this.emit({ kind: 'chip', x, y, z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(12, 32), life: rand(0.8, 1.6), size: rand(1.4, 3), cols: bits[i % bits.length], gravity: 45 });
    }
    for (let i = 0; i < 16 * k; i++) {
      const a = Math.random() * TAU;
      const r = rand(0, 3) * k;
      this.emit({
        kind: 'puff', x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z, vx: Math.cos(a) * r * 1.6, vy: Math.sin(a) * r * 1.6, vz: rand(2, 6), age: -rand(0.05, 0.35),
        life: rand(1.8, 3.2), size: rand(2, 3) * k, endSize: rand(6, 9) * k, cols: SOOT, drag: 0.9, wind: 1, smoke: true,
      });
    }
  }

  /**
   * A mortar shell falling in the sea: a splash as it goes in; then, a moment later (`PLUME_WAIT`), it goes off down
   * below, the water heaves up white, and a tall column stands over the place and falls back in rain.
   */
  plume(x, y) {
    this.splash(x, y);
    const w = -PLUME_WAIT;
    // The dome of white water shouldering up, and the rings running out from it.
    for (let i = 0; i < 44; i++) {
      const a = (i / 22) * TAU;
      const sp = i < 22 ? rand(7, 11) : rand(3, 11);
      this.emit({ kind: 'foam', fine: FLECK, near: i >= 22, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 1.8, age: w, life: rand(1.3, 2.4), size: rand(3, 5), endSize: 1.6, cols: FOAM });
    }
    for (const [late, end] of [[0, 18], [0.2, 26]]) this.emit({ kind: 'ring', x, y, age: w - late, life: 1.7, size: 4, endSize: end, cols: FOAM });
    // The column: the higher water leaves first and fastest up the middle, the skirts of it flung wide.
    for (let i = 0; i < 210; i++) {
      const a = Math.random() * TAU;
      const core = i % 70 < 46;
      const r = core ? rand(0, 2) : rand(4, 10);
      this.emit({
        kind: 'drop', fine: dropSize(), near: i >= 70, x: x + Math.cos(a) * 0.6, y: y + Math.sin(a) * 0.6, z: 0.3, vx: Math.cos(a) * r, vy: Math.sin(a) * r, vz: core ? rand(20, 58) : rand(14, 28),
        age: w - (core ? rand(0, 0.25) : 0), life: rand(1.8, 2.8), size: core ? rand(3.5, 6.5) : rand(2, 3.4), endSize: 1.6, cols: SPRAY, gravity: 40,
      });
    }
    // Mist hanging where it stood.
    for (let i = 0; i < 7; i++) {
      this.emit({
        kind: 'puff', x: x + rand(-1.5, 1.5), y: y + rand(-1.5, 1.5), z: rand(3, 14), vx: rand(-1, 1), vy: rand(-1, 1), vz: rand(-1, 1), age: w - rand(0.4, 0.9),
        life: rand(1, 1.7), size: 1.5, endSize: rand(3.5, 5), cols: SMOKE, drag: 1, wind: 1, smoke: true,
      });
    }
  }

  /** A musket going off at the rail: a little flash and a puff of smoke. */
  musket(e) {
    const x = e.x + e.dirX * 0.8;
    const y = e.y + e.dirY * 0.8;
    this.emit({ kind: 'flash', x, y, z: 4, life: 0.12, size: 0.9, endSize: 0.5, cols: FIRE });
    this.emit({
      kind: 'puff', x, y, z: 4, vx: e.dirX * 6 + rand(-1, 1), vy: e.dirY * 6 + rand(-1, 1), vz: rand(0.3, 1),
      life: rand(1, 1.6), size: 0.6, endSize: rand(1.8, 2.4), cols: SMOKE, drag: 1.8, wind: 1, smoke: true,
    });
  }

  /** A ball falling into the sea (`small` for a grape-shot ball): white squares thrown up, a ring of foam. */
  splash(x, y, small = false) {
    if (small) {
      for (let i = 0; i < 3; i++) {
        this.emit({ kind: 'drop', x, y, z: 0.4, vx: rand(-2, 2), vy: rand(-2, 2), vz: rand(8, 14), life: rand(0.45, 0.7), size: 0.6, cols: SPRAY, gravity: 50 });
      }
      this.emit({ kind: 'ring', x, y, life: 0.6, size: 1.5, endSize: 4, cols: FOAM });
      return;
    }
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * TAU;
      const r = rand(1, 6);
      this.emit({
        kind: 'drop', x, y, z: 0.5, vx: Math.cos(a) * r, vy: Math.sin(a) * r, vz: rand(12, 26),
        life: rand(0.7, 1.1), size: dropSize(), endSize: 0.6, cols: SPRAY, gravity: 50,
      });
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      this.emit({ kind: 'foam', x: x + Math.cos(a) * 0.8, y: y + Math.sin(a) * 0.8, vx: Math.cos(a) * 5, vy: Math.sin(a) * 5, drag: 2.5, life: rand(1, 1.5), size: FLECK, endSize: 0.7, cols: FOAM });
    }
    this.emit({ kind: 'ring', x, y, life: 1.3, size: 3, endSize: 12, cols: FOAM });
  }

  /** A ball striking a hull (`light` for a grape-shot ball: a spatter of splinters). */
  hit(e, light = false) {
    const x = e.x;
    const y = e.y;
    const z = Math.max(2.5, e.h);
    const sp = Math.hypot(e.vx, e.vy) || 1;
    const dx = e.vx / sp;
    const dy = e.vy / sp;
    const chip = (n, lo, hi, spread, size) => {
      for (let i = 0; i < n; i++) {
        this.emit({
          kind: 'chip', x, y, z, vx: dx * rand(lo, hi) + rand(-spread, spread), vy: dy * rand(lo, hi) + rand(-spread, spread), vz: rand(6, 20),
          life: rand(0.6, 1.2), size: rand(size * 0.6, size), cols: CHIPS[i % CHIPS.length], gravity: 45,
        });
      }
    };
    if (light) {
      this.emit({ kind: 'flash', x, y, z, life: 0.12, size: 1, endSize: 0.5, cols: FIRE });
      chip(2, 4, 14, 6, 0.6);
      return;
    }
    for (let i = 0; i < 3; i++) this.emit({ kind: 'flash', x: x + rand(-0.6, 0.6), y: y + rand(-0.6, 0.6), z, life: 0.22, size: 2.4 - i * 0.5, endSize: 0.8, cols: FIRE });
    chip(14, 5, 25, 12, 1.1);
    for (let i = 0; i < 4; i++) {
      this.emit({
        kind: 'puff', x, y, z, vx: rand(-4, 4), vy: rand(-4, 4), vz: rand(1, 3),
        life: rand(1.2, 2), size: rand(1, 1.6), endSize: rand(3, 4.5), cols: SOOT, drag: 0.8, wind: 0.8, smoke: true,
      });
    }
  }

  /** Canvas and splinters of the yards fluttering down from a hit in the rigging. */
  sailHit(e) {
    const sp = Math.hypot(e.vx, e.vy) || 1;
    const cloth = CLOTH[e.ship.team] ?? CLOTH.player;
    for (let i = 0; i < 10; i++) {
      this.emit({
        kind: 'rag', x: e.x, y: e.y, z: e.h,
        vx: (e.vx / sp) * rand(4, 14) + rand(-6, 6), vy: (e.vy / sp) * rand(4, 14) + rand(-6, 6), vz: rand(0, 6),
        life: rand(1.4, 2.4), size: rand(0.7, 1.2), cols: cloth, gravity: 9, drag: 1.4, flutter: rand(0, TAU),
      });
    }
    for (let i = 0; i < 4; i++) {
      this.emit({
        kind: 'chip', x: e.x, y: e.y, z: e.h, vx: rand(-8, 8), vy: rand(-8, 8), vz: rand(2, 10),
        life: rand(0.9, 1.3), size: rand(0.5, 0.8), cols: CHIPS[2], gravity: 40,
      });
    }
  }

  /** A prow driving into a hull: a big burst of timber and spray. */
  ram(e) {
    const hitLike = { x: e.x, y: e.y, h: 3, vx: 0, vy: 0 };
    this.hit(hitLike);
    this.hit(hitLike);
    this.splash(e.x, e.y);
  }

  /** A ball stopped by a battery's wall: chips of its stone and dust, or splinters and earth from a timber one. */
  wallHit(e) {
    const stone = e.ship.plan.wall !== 'wood';
    this.landHit({ ...e, vx: -e.vx, vy: -e.vy, ground: wallOf(e.ship) });
    if (!stone && e.ammo !== 'grape') this.hit({ ...e, vx: -e.vx * 0.5, vy: -e.vy * 0.5 }, true);
  }

  /** A section of a battery's front wall coming down (`e.wall`): clods and dust all along it, thrown out and in. */
  wallFall(e) {
    const { ship, wall } = e;
    const c = Math.cos(ship.heading);
    const s = Math.sin(ship.heading);
    const ground = wallOf(ship);
    const front = wall.face === 'bow';
    for (const [out, share] of [[1, -0.35], [-1, 0], [1, 0.35]]) {
      // Along the wall, and to either side of it.
      const [x, y] = front ? [0, (wall.y1 - wall.y0) * share] : [(wall.x1 - wall.x0) * share, 0];
      const [vx, vy] = front ? [out, 0] : [0, out];
      this.landHit({ x: e.x + x * c - y * s, y: e.y + x * s + y * c, h: 1.2, vx: vx * c - vy * s, vy: vx * s + vy * c, ground });
    }
  }

  /** A ball striking the island (`e.ground`: 'sand', 'wood' or 'rock'): clods and a cloud of dust, less for grape. */
  landHit(e) {
    const clods = CLODS[e.ground] ?? CLODS.sand;
    const dust = DUST[e.ground] ?? DUST.sand;
    const small = e.ammo === 'grape';
    const sp = Math.hypot(e.vx, e.vy) || 1;
    const dx = e.vx / sp;
    const dy = e.vy / sp;
    const z = Math.max(0.3, e.h);
    for (let i = 0, n = small ? 3 : 14; i < n; i++) {
      this.emit({
        kind: 'chip', x: e.x, y: e.y, z, vx: dx * rand(0, 8) + rand(-8, 8), vy: dy * rand(0, 8) + rand(-8, 8), vz: rand(10, 24),
        life: rand(0.7, 1.2), size: rand(0.6, small ? 0.7 : 1.2), cols: clods[i % clods.length], gravity: 45,
      });
    }
    // The dust hangs a moment in a little cloud of motes and drifts off down the wind.
    for (let i = 0, n = small ? 3 : 12; i < n; i++) {
      const a = Math.random() * TAU;
      const r = rand(0.5, 3);
      this.emit({
        kind: 'dust', x: e.x + Math.cos(a) * r * 0.5, y: e.y + Math.sin(a) * r * 0.5, z: z + rand(0, 1.5), vx: Math.cos(a) * r + dx * 2, vy: Math.sin(a) * r + dy * 2, vz: rand(2, 6),
        life: rand(0.9, 1.6), size: rand(2, 3.2), endSize: rand(1, 1.6), cols: dust, drag: 1.6, wind: 0.5, gravity: 3,
      });
    }
  }

  /** A hull driven onto the shore (`e.ground`): spray and splinters off a rock, sand flung up off the beach. */
  ashore(e) {
    const hitLike = { x: e.x, y: e.y, h: 2, vx: 0, vy: 0 };
    if (e.ground === 'rock') {
      this.hit(hitLike);
      this.landHit({ ...hitLike, ground: e.stone ?? 'rock', h: 1 });
    } else {
      this.landHit({ ...hitLike, ground: e.ground, h: 0.5 });
    }
    this.splash(e.x, e.y);
  }

  sunk(x, y) {
    for (let i = 0; i < 3; i++) this.splash(x + rand(-10, 10), y + rand(-10, 10));
  }

  /** Keep the balls in flight to draw them ({x, y, h, ammo, spin, t} from combat). */
  syncBalls(balls) {
    this.balls = balls;
  }

  update(dt) {
    for (const layer of [this.surface, this.air]) {
      let n = 0;
      for (const p of layer) {
        p.age += dt;
        if (p.age < 0) { // not yet: it's waiting its moment
          layer[n++] = p;
          continue;
        }
        if (p.age >= p.life) continue;
        const k = Math.exp(-p.drag * dt);
        p.vx = p.vx * k + p.wind * this.bx * dt;
        p.vy = p.vy * k + p.wind * this.by * dt;
        p.vz = p.vz * k - p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.z < 0 && p.gravity > 0) continue; // back into the sea (or onto the deck): gone
        layer[n++] = p;
      }
      layer.length = n;
    }
  }

  /** Foam and ripples, under the ships. */
  drawSurface(ctx, cam) {
    const { art, p, share } = grain(ctx, cam.scale);
    const dev = snapper(ctx);
    const fine = fineness(cam.scale);
    for (const q of this.surface) {
      if (q.age < 0 || (q.near && fine === 1) || (q.lot >= share && q.kind !== 'ring')) continue;
      const t = q.age / q.life;
      const at = cam.toScreen(q.x, q.y);
      const size = q.size + (q.endSize - q.size) * t;
      if (offScreen(cam, at, (Math.max(1, Math.round(size * art)) + 2) * p)) continue;
      ctx.fillStyle = q.cols[Math.min(q.cols.length - 1, Math.floor(t * q.cols.length))];
      if (q.kind === 'ring') {
        // A ring of foam squares spreading out, broken up as it fades.
        const r = Math.max(1, Math.round((size / 2) * art));
        const n = Math.max(8, Math.round(r * 5));
        for (let i = 0; i < n; i++) {
          if ((t > 0.5 || share < 1) && i % 2) continue;
          const a = (i / n) * TAU;
          ctx.fillRect(dev(at.x + Math.round(Math.cos(a) * r) * p), dev(at.y + Math.round(Math.sin(a) * r * 0.8) * p), dev(p), dev(p));
        }
        continue;
      }
      const n = Math.max(1, Math.round(drawn(q, size, fine) * art * SPECK));
      ctx.fillRect(dev(at.x - (n * p) / 2), dev(at.y - (n * p) / 2), dev(n * p), dev(n * p));
    }
  }

  /**
   * By night, the light each great flash throws for a moment on the water
   * and the ships about it (a gun going off, a ball striking home): added to
   * what's beneath, under the smoke and flame themselves.
   */
  drawGlow(ctx, cam) {
    let lit = false;
    for (const q of this.air) {
      if (q.kind !== 'flash' || q.age < 0 || q.size < GLOW.from) continue;
      const t = q.age / q.life;
      const r = GLOW.reach * q.size * (1 - t * 0.5) * cam.scale;
      const at = cam.toScreen(q.x, q.y - q.z * LIFT);
      if (offScreen(cam, at, r)) continue;
      if (!lit) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        lit = true;
      }
      const g = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, r);
      g.addColorStop(0, `rgba(${GLOW_RGB}, ${GLOW.strength * (1 - t)})`);
      g.addColorStop(1, `rgba(${GLOW_RGB}, 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(at.x - r, at.y - r, r * 2, r * 2);
    }
    if (lit) ctx.restore();
  }

  /** Balls, smoke, flame, spray and splinters, over the ships. */
  drawAir(ctx, cam) {
    const { art, p, share } = grain(ctx, cam.scale);
    const thick = thickened(share);
    bake();
    const dev = snapper(ctx);
    const fine = fineness(cam.scale);
    this.#drawBalls(ctx, cam, art, p, dev);
    // Smoke under the flame and spray, so a fresh flash shows through its own smoke.
    for (const pass of [true, false]) {
      for (const q of this.air) {
        if (!!q.smoke !== pass || q.age < 0 || q.lot >= share || (q.near && fine === 1)) continue;
        const t = q.age / q.life;
        let size;
        if (q.smoke) {
          // Swells, then thins away to a quarter of its size.
          size = t < 0.55 ? q.size + (q.endSize - q.size) * (t / 0.55) : q.endSize * (1 - ((t - 0.55) / 0.45) * 0.75);
        } else {
          size = q.size + (q.endSize - q.size) * t;
        }
        const ci = Math.min(q.cols.length - 1, Math.floor(t * q.cols.length));
        const at = cam.toScreen(q.x, q.y - q.z * LIFT);
        const n = Math.max(1, Math.round(drawn(q, size, fine) * art * (q.smoke ? thick : SPECK)));
        if (offScreen(cam, at, (n + 2) * p)) continue;
        if (q.kind === 'chip' || q.kind === 'rag') {
          // A splinter (a short stick) or a scrap of canvas, tumbling end over end.
          const turn = Math.floor((q.age * 12 + (q.flutter ?? q.vz)) % 4);
          const long = Math.max(1, n);
          const thin = q.kind === 'rag' ? Math.max(1, Math.round(n * 0.6)) : 1;
          const [w, h] = turn % 2 ? [thin, long] : [long, thin];
          ctx.fillStyle = q.cols[turn % 2 ? 1 : 0];
          ctx.fillRect(dev(at.x - (w * p) / 2), dev(at.y - (h * p) / 2), dev(w * p), dev(h * p));
          continue;
        }
        if (q.smoke) {
          // A baked puff, the nearest size, thinning in stages as it ages.
          let si = 0;
          while (si < PUFF_SIZES.length - 1 && PUFF_SIZES[si + 1] <= n) si++;
          const sz = PUFF_SIZES[si];
          const k = Math.max(1, Math.round(n / sz));
          const st = Math.min(PUFF_STAGES - 1, Math.floor(t * PUFF_STAGES));
          const soot = q.cols === SOOT ? PUFF_STAGES : 0; // the black smoke of a ship afire
          ctx.drawImage(ART.puffs, (si * 2 + q.v) * PUFF_CELL, (soot + st) * PUFF_CELL, sz, sz, dev(at.x - (sz * k * p) / 2), dev(at.y - (sz * k * p) / 2), dev(sz * k * p), dev(sz * k * p));
          continue;
        }
        ctx.fillStyle = q.cols[ci];
        ctx.fillRect(dev(at.x - (n * p) / 2), dev(at.y - (n * p) / 2), dev(n * p), dev(n * p));
      }
    }
  }

  /** Each ball in flight: its shadow on the water, and the ball itself lifted by its height. */
  #drawBalls(ctx, cam, art, p, dev) {
    for (const b of this.balls) {
      const g = cam.toScreen(b.x, b.y);
      const up = heightOf(b) * LIFT;
      const q = cam.toScreen(b.x, b.y - up);
      const grape = b.ammo === 'grape';
      const shell = b.ammo === 'shell';
      const n = grape ? Math.max(1, Math.round(0.35 * art)) : Math.max(2, Math.round((shell ? 1.3 : 0.8) * art));
      const sq = (x, y, col) => {
        ctx.fillStyle = col;
        ctx.fillRect(dev(x - (n * p) / 2), dev(y - (n * p) / 2), dev(n * p), dev(n * p));
      };
      ctx.globalCompositeOperation = 'multiply'; // whatever it flies over, darker
      sq(g.x, g.y, SHADE);
      ctx.globalCompositeOperation = 'source-over';
      if (b.ammo === 'chain') {
        // Two balls and a length of chain, tumbling end over end.
        const a = Math.round(((b.spin + b.t * 18) / TAU) * 8) * (TAU / 8);
        const l = Math.max(2, Math.round(1.6 * art));
        const dx = Math.round(Math.cos(a) * l);
        const dy = Math.round(Math.sin(a) * l);
        ctx.fillStyle = R.iron[2];
        const steps = Math.max(Math.abs(dx), Math.abs(dy)) * 2;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps - 0.5;
          ctx.fillRect(dev(q.x + Math.round(dx * 2 * u) * p), dev(q.y + Math.round(dy * 2 * u) * p), dev(p), dev(p));
        }
        sq(q.x - dx * p, q.y - dy * p, R.iron[0]);
        sq(q.x + dx * p, q.y + dy * p, R.iron[0]);
        continue;
      }
      const hot = b.ammo === 'hot';
      if (hot) {
        // Red hot, with a trail of sparks cooling behind it.
        for (let k = 3; k > 0; k--) {
          const w = Math.max(1, Math.round(n * (0.75 - k * 0.15)));
          const e = cam.toScreen(b.x - b.vx * k * HOT_TRAIL, b.y - b.vy * k * HOT_TRAIL - up);
          ctx.fillStyle = FIRE_HOT[k];
          ctx.fillRect(dev(e.x - (w * p) / 2), dev(e.y - (w * p) / 2), dev(w * p), dev(w * p));
        }
      }
      if (shell && n >= 5) {
        // Close to, it's seen to be round.
        ctx.fillStyle = R.iron[0];
        for (const [w, h] of [[n, n - 2], [n - 2, n]]) ctx.fillRect(dev(q.x - (n * p) / 2 + ((n - w) / 2) * p), dev(q.y - (n * p) / 2 + ((n - h) / 2) * p), dev(w * p), dev(h * p));
      } else sq(q.x, q.y, hot ? FIRE_HOT[0] : R.iron[0]);
      if (shell) {
        // Its fuse burning, spitting a spark or two behind it.
        const f = Math.floor(b.t * 24);
        const w = Math.max(1, Math.round(n * 0.4)) * p;
        ctx.fillStyle = FIRE[f % 3];
        ctx.fillRect(dev(q.x + (n * p) / 2 - p), dev(q.y - (n * p) / 2 - w), dev(w), dev(w));
        ctx.fillStyle = EMBER[f % 2];
        ctx.fillRect(dev(q.x + (n * p) / 2 + ((f * 7) % 3) * p), dev(q.y - (n * p) / 2 - w - ((f * 5) % 3) * p), dev(p), dev(p));
      }
      if (!grape && n >= 3) {
        ctx.fillStyle = hot ? DAY.gold[3] : R.iron[3];
        ctx.fillRect(dev(q.x - (n * p) / 2 + p), dev(q.y - (n * p) / 2 + p), dev(p), dev(p));
      }
    }
  }

  clear() {
    this.surface.length = 0;
    this.air.length = 0;
    this.balls = [];
  }
}
