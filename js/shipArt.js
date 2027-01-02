// How the ships are drawn on the battle map: stamped from the pictures baked
// when the game loads (sprites.js, crewArt.js), turned and placed at the
// screen's own resolution, a pixel of art a whole number of screen pixels
// across, so she swings smoothly while her pixels stay crisp squares. The sun
// stands high in the upper left of the screen wherever she heads, so her deck,
// rig and guns are stamped lit for one of sixteen headings to it, and her
// shadows fall down and to the right on the water.
//
// Bottom to top: her deck, the water rising over it, her stumps and wrecks,
// her bloodstains and shot holes (her own picture, painted only when a man
// falls or a ball strikes), the streaks of shot across her, her guns, her
// people upright on the screen with the wheel and the shot piled by her guns,
// her rig over them, solid canvas, her colours. Further out the men are dots,
// and a little flag marks her.
//
// Everything here only draws the rules' state; where her guns, pumps, masts
// and wheel stand follows the deck plan in shipboard.js.

import { CREW, FORT, FURNACE, GRAPPLE, BOW, OARS, JURY, arcOf } from './config.js';
import { reachOf } from './bluffs.js';
import { RAMPS, DAY, word, onRelight } from './palette.js';
import { ART_UNIT as U, MEN_AT, sunBin, snapper, canvasOf, hash, retire } from './pixels.js';
import {
  ART, bake, lookOf, sunFor, sailSpan, floodsAt, floodStage, floodLimit, GUN_CELL, MORTAR_CELL, DAMAGE, SCARS, damageSize,
  ENSIGN, PENNANT, BROAD_PENNANT, BOAT_PENNANT, MARK, AUTO, TEAM_RAMP, SAIL_RAMP,
} from './sprites.js';
import { drawMan, drawHanging, drawFallen, dotColour, viewFor } from './crewArt.js';
import { fallOf, shaded } from './shadows.js';
import { FORT_HIGH, hearthOf, paintWorn, wearOf } from './fortArt.js';
import { Scorch } from './fireArt.js';
import { behind, RUN_OUT } from './fortPlan.js';

const TAU = Math.PI * 2;
const R = RAMPS;

const EARS_TIME = 0.7;     // seconds a gun crew hold their ears after their gun goes off
const SWORD_TIME = 1.6;    // seconds the captain waves his sword after one of her guns fires
const LAP = 3;             // pixels of art above his seat a rower's hands are, where a man alone in a boat holds his oars
const TRACE = { thin: 2, gone: 3 }; // seconds of real time a shot's streak on her deck stands whole, and in all
const FOUNT = { rise: 1, perLeak: 0.375, drops: 40, dropsPerLeak: 16, spread: 3.2, life: 1.2, beam: 9.6, least: 0.35 }; // a leak's fountain: units high (and more a unit of leak), drops, units it throws them aside, seconds a drop flies; all of it for a hull of `beam`, smaller in proportion on a narrower one, but never under `least` of it
const PUMP_BEAT = 7;       // the pump brake's beat, against the crew's own pace
const STEP_RATE = 5;       // steps a second of the men's jerky gait
const JIG = { share: 0.12, lasts: 7, rate: 5, turn: 8 }; // the share of her idlers dancing at any time, seconds a man keeps it up, steps a second, and steps before he turns about
const GLANCE = 9;          // seconds an idler looks one way before he looks another
const RECOIL = 1.1;        // units the gun leaps back inboard when she fires
const WRECK_INBOARD = 1.2; // units a dismounted gun lies inboard of her port, at least
const TRAIN_RATE = 1.5;    // how briskly the gun crews train round toward the enemy (fraction a second, eased)
const TRAIN_REACH = 1.3;   // they start training on an enemy this many times the guns' longest range off
const FLAG_BEAT = 0.16;    // seconds a frame of her colours' flutter
const HULL_SHADOW = 0.9;   // units her hull's shadow falls from her, and her rig's
const RIG_SHADOW = 2.6;
const REACH = { px: 12, art: 16 }; // how far past her rig and hull her shadow, and flames and men standing at her rail, may show: pixels of the screen, and of art
const LEAP = 1;            // units a man rises leaping between ships
const STRETCH = 0.55;      // units a man on a rope gains each time he shifts his hold
const FLAG_SHADOW = 1.6;   // and her ensign's, from the head of its staff
const SHELLS_AT = { x: 1.1, y: -2.35 }; // where a mortar's shells are piled: units forward of it, and to starboard of her keel
const PILE_AT = { fwd: 1.55, inboard: 1.1 }; // units forward of each gun and in from her rail the shot is piled
const POOL = { grow: 0.6, steps: 5 }; // seconds a pool of blood takes to spread a step, and its steps

/**
 * A round shot four pixels across, its corner at (x, y), pixels `n` across: of black iron, or heated (`hot`, 0 cold to 1
 * ready for the guns) through dull red to bright orange, which gives its own light by night.
 */
function drawShot(ctx, x, y, n, hot = 0) {
  const t = hot < HOT.low ? 0 : hot >= 1 ? 4 : 1 + Math.min(2, Math.floor(((hot - HOT.low) / (1 - HOT.low)) * 3));
  const [dark, body, shine] = [
    [R.iron[0], R.iron[1], R.iron[3]], [DAY.red[0], DAY.red[0], R.iron[2]], [DAY.red[0], DAY.red[1], DAY.red[2]],
    [DAY.red[1], DAY.fire[0], DAY.fire[1]], [DAY.fire[0], DAY.fire[1], DAY.gold[3]],
  ][t];
  const put = (col, i, j, w, h) => {
    ctx.fillStyle = col;
    ctx.fillRect(x + i * n, y + j * n, w * n, h * n);
  };
  put(body, 1, 0, 2, 4);
  put(body, 0, 1, 4, 2);
  put(dark, 1, 3, 2, 1);
  put(dark, 3, 2, 1, 1);
  put(shine, 1, 1, 1, 1);
}

/** How far back inboard a gun stands, 0 to 1: she leaps back as she fires, and her crew run her out once she's loaded. */
function recoil(g) {
  const age = g.firedAge;
  if (!g.working || !(age < 2.2)) return 0;
  if (age < 0.06) return age / 0.06;
  if (age < 0.9) return 1;
  const t = (age - 0.9) / 1.3;
  return 1 - t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------- little pictures drawn upright

/** A small picture from rows of letters, each letter a colour from `cols` ('.' for nothing). */
function gridSprite(rows, cols) {
  const w = rows[0].length;
  const h = rows.length;
  const pix = new Uint32Array(w * h);
  rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') pix[j * w + i] = word(cols[ch]); }));
  return { cv: canvasOf(pix, w, h), w, h };
}

let marks = null;
let fittings = null;
// A change of light: the little pictures are painted afresh at their next use.
onRelight(() => {
  marks = null;
  fittings = null;
});

/** The marks over her (made at first need): a red cross, sparks where blades meet, the burst where a man falls. */
function marksOf() {
  if (marks) return marks;
  const STAR = { o: DAY.fire[1], Y: DAY.gold[2], W: DAY.gold[3] }; // sparks give their own light, by night too
  marks = {
    cross: gridSprite(['oo...oo', 'oRo.oRo', '.oRoRo.', '..oRo..', '.oRoRo.', 'oRo.oRo', 'oo...oo'], { o: R.ink[0], R: R.red[2] }),
    sparks: [
      gridSprite(['..o..', '.oYo.', 'oYWYo', '.oYo.', '..o..'], STAR),
      gridSprite(['...o...', '...Y...', '..oWo..', 'oYWWWYo', '..oWo..', '...Y...', '...o...'], STAR),
      gridSprite(['o.....o', '.Y...Y.', '..oWo..', '...W...', '..oWo..', '.Y...Y.', 'o.....o'], STAR),
    ],
    burst: gridSprite(['....o....', '...oYo...', 'o..oWo..o', '.ooYWYoo.', 'oYWWWWWYo', '.ooYWYoo.', 'o..oWo..o', '...oYo...', '....o....'], STAR),
  };
  return marks;
}

/** A mortar's shells, each far bigger than a ball: three, two and one, on a stout timber tray. */
const SHELLS = [
  '......bb......',
  '.....bWhb.....',
  '.....bhbd.....',
  '....bbddbb....',
  '...bWhbbWhb...',
  '...bhbdbhbd...',
  '..bbddbbddbb..',
  '.bWhbbWhbbWhb.',
  '.bhbdbhbdbhbd.',
  'l.ddooddoodd.l',
  'llllllllllllll',
  'mmmmmmmmmmmmmm',
];

const PILE = ['...h...', '..hdh..', '.hdhdh.', 'hdhdhdh', '.ssssss'];

/** The pile of round shot in the yard of a battery, which the carriers draw on: as those by the guns, a course higher. */
const HEAP = ['....h....', '...hdh...', '..hdhdh..', '.hdhdhdh.', 'hdhdhdhdh', '.ssssssss'];

const HOT = { low: 0.2, roll: 5 }; // how far heated a ball in the furnace is when it first glows, and how fast they roll down its bed, in balls a second
const HEARTH = { puffs: 6, rises: 2.6, up: 3.4, drift: 1.6 }; // the furnace's smoke: puffs in the air at once, seconds each lasts, how far up the screen it goes and how far down the wind, in units
const SCAR = 2; // pixels from the middle of the mark a ball leaves on a battery's wall to its edge

/**
 * The things on her deck drawn upright like the men (made at first need): a
 * pile of shot, side on, four balls, three on them, then two and one, its
 * shadow at its foot; a mortar's shells; and her wheel, its foot on the deck and its hub at a
 * man's waist, seen edge on, half turned and face on, with its stand.
 */
function fittingsOf() {
  if (fittings) return fittings;
  const wheel = (squash) => {
    const rows = [];
    for (let j = -9; j <= -1; j++) {
      let row = '';
      for (let i = -4; i <= 4; i++) {
        const cj = j + 5; // from the hub
        const fi = squash ? i / squash : null;
        let ch = '.';
        if (squash === 0) {
          // Edge on: the rim a thin upright bar, a handle above and below, the hub's end showing.
          if (i === 0 && Math.abs(cj) <= 3) ch = cj < 0 ? 'l' : 'm';
          else if (i === 0 && Math.abs(cj) === 4) ch = 'd';
          else if (i === -1 && cj === 0) ch = 'G';
          else if (i === 0 && j >= -4) ch = 'd';
        } else {
          const dd = Math.hypot(fi, cj);
          const spoke = fi === 0 || cj === 0 || Math.abs(Math.abs(fi) - Math.abs(cj)) < 0.5 / squash;
          if (dd < 1) ch = 'G';
          else if (dd > 2.4 && dd < 3.4) ch = fi + cj < 0 ? 'l' : 'm';
          else if (spoke && dd <= 2.4) ch = 'l';
          else if (spoke && dd >= 3.4 && dd < 4.6) ch = 'd';
          else if (j >= -4 && Math.abs(i) <= (squash > 0.75 ? 1 : 0)) ch = i === 0 ? 'd' : 'm';
        }
        row += ch;
      }
      rows.push(row);
    }
    return gridSprite(rows, { l: R.wood[2], m: R.wood[1], d: R.wood[0], G: R.gold[3] });
  };
  fittings = {
    pile: gridSprite(PILE, { h: R.iron[3], d: R.iron[1], s: R.wood[2] }),
    heap: gridSprite(HEAP, { h: R.iron[3], d: R.iron[1], s: R.wood[2] }),
    shells: gridSprite(SHELLS, { o: R.ink[0], d: R.iron[0], b: R.iron[1], h: R.iron[2], W: R.iron[4], l: R.wood[5], m: R.wood[1] }),
    // The wheel smashed: half its rim fallen against the splintered stand, spokes and splinters about it.
    wheelWreck: gridSprite([
      '..........',
      '...d......',
      '..ld..l...',
      '..lm.lm...',
      'd.lGld..d.',
      '.lmdm.ll..',
      '.mldmlm.d.',
      'dd.ddd.dml',
    ], { l: R.wood[3], m: R.wood[1], d: R.wood[0], G: R.gold[2] }),
    wheel: [wheel(0), wheel(0.5), wheel(1)], // edge on, half turned, face on
    truce: truceOf(),
  };
  return fittings;
}

// The white flags prisoners wave from her hold: `rate` swings a second, the stick `tall` pixels, leaning up to `lean` either way.
const TRUCE = { rate: 1.1, tall: 8, lean: 3, steps: [-1, -0.6, 0, 0.6, 1, 0.6, 0, -0.6], many: 5 };

/**
 * A white flag on a stick, one picture for each step of its swing: the stick's foot always in the same pixel (`fx`,
 * `fy`), its head going from side to side, the rag trailing behind it.
 */
function truceOf() {
  const T = TRUCE;
  const cols = { s: R.wood[6], w: R.white[5], g: R.white[3] };
  return T.steps.map((a, k) => {
    const w = T.lean * 2 + 11;
    const mid = (w - 1) / 2;
    const g = Array.from({ length: T.tall + 3 }, () => Array(w).fill('.'));
    const foot = T.tall + 2;
    const next = T.steps[(k + 1) % T.steps.length];
    const trail = next > a ? -1 : 1; // the rag streams out behind the way she's swung
    for (let h = 0; h <= T.tall; h++) g[foot - h][mid + Math.round((a * T.lean * h) / T.tall)] = 's';
    for (let u = 1; u <= 5; u++) {
      const sag = Math.round((u / 5) * (k % 2 ? 1.6 : 0.6));
      for (let v = 0; v < 4; v++) {
        const x = mid + Math.round(a * T.lean) + trail * u;
        g[foot - T.tall + v + sag][x] = v === 3 || (u === 3 && v > 0) ? 'g' : 'w';
      }
    }
    return { ...gridSprite(g.map((row) => row.join('')), cols), fx: mid, fy: foot };
  });
}

const rings = new Map();
/** The pixels of a ring `r` pixels round, from the top, clockwise. */
function ringPixels(r) {
  r = Math.max(1, Math.round(r));
  let list = rings.get(r);
  if (list) return list;
  list = [];
  for (let j = -r - 1; j <= r + 1; j++) {
    for (let i = -r - 1; i <= r + 1; i++) {
      if (Math.abs(Math.hypot(i, j) - r) <= 0.5) list.push([i, j, (Math.atan2(i, -j) + TAU) % TAU]);
    }
  }
  list.sort((a, b) => a[2] - b[2]);
  rings.set(r, list);
  return list;
}

/** Her side's colours on her flags (`flag`: her captor's, for a prize; a neutral's still, on one passing for it; an ally's own), and her own canvas. */
function colours(ship) {
  return { flag: ship.guise ? 'neutral' : ship.ally && ship.fort ? ship.livery ?? 'sultan' : ship.ally && ship.team === ship.origin ? 'neutral' : TEAM_RAMP[ship.team] ? ship.team : 'player', sail: SAIL_RAMP[ship.origin ?? ship.team] ? ship.origin ?? ship.team : 'player' };
}

/** Whether she flies an admiral's colours: his own ship, still his side's (hauled down when she's struck or taken). */
function admiralIn(ship) {
  return !!ship.admiral && !ship.struck && !!ship.side && ship.team === (ship.origin ?? ship.team);
}

/** How far a rope `length` units long between two ships hangs below the straight at `f` (0 to 1) of the way along it, in units down the screen: slack until it's hauled in. */
export const ropeSag = (length, f) => Math.max(0, length - GRAPPLE.rest) * 0.3 * 4 * f * (1 - f);

/** How big what bursts through a hole in her looks beside a frigate's (1): a boat's small, so it doesn't hide her. */
const holeScale = (P) => Math.max(FOUNT.least, Math.min(1, P.beam / FOUNT.beam));

/** Where a hole below her waterline is drawn, in her own frame: where the ball struck, or just far enough inboard for the whole of it to lie on her boards. */
function holeSpot(P, h) {
  const r = DAMAGE[damageSize(P)].hole / 2 / U;
  const x = Math.max(P.lines.stern + r, Math.min(P.lines.stem - r * 2, h.x));
  const most = Math.max(0, P.halfWidth(x) - r);
  return [x, Math.max(-most, Math.min(most, h.y))];
}

// ---------------------------------------------------------------- the painter

export class ShipArt {
  constructor() {
    this.over = null;       // who's crossing to her this frame, and where she was drawn (`drawCrossing`)
    this.poses = new Map(); // which way each man is facing and how he's seen, eased from frame to frame
    this.pools = new Map(); // each fallen man's pool of blood: where he fell and how far it has spread
    this.poolsChanged = false;
    this.damage = null;     // her bloodstains and shot holes: { cv, key }
    this.train = new Map(); // each gun's training, radians aft (−) or forward (+) of square to her side
    this.traces = null;     // the shot streaks across her, as last painted
    this.paths = new WeakMap(); // each streak's pixels on her picture
    this.seen = new WeakMap(); // when each shot streak was first drawn, in seconds of real time
    this.time = 0;
    this.dt = 0;
    this.oarClock = 0;      // the oars' clock: it runs only while she's under way on the map, not while her captain plans
    this.was = null;        // where she lay last frame, to tell whether she's moving
    this.rot = 0;
    this.foeAng = null;
  }

  /** What every frame brings, drawn or not: the clock, her heading on the screen, and where the enemy lies for her captain's eye. */
  #begin(ship, rot, time, dt) {
    this.time = time;
    this.dt = dt;
    if (ship.board.blaze) (this.scorch ??= new Scorch()).mind(ship, time);
    const w = this.was;
    if (w && (w.x !== ship.x || w.y !== ship.y || w.h !== ship.heading)) this.oarClock += dt;
    if (w) Object.assign(w, { x: ship.x, y: ship.y, h: ship.heading });
    else this.was = { x: ship.x, y: ship.y, h: ship.heading };
    this.rot = rot;
    const foe = ship.foe;
    this.foeAng = foe && foe.alive ? Math.atan2(foe.y - ship.y, foe.x - ship.x) - ship.heading : null;
  }

  /**
   * She's out of sight this frame (`draw` isn't called): keep up what her
   * picture remembers from frame to frame, as `draw` would, without drawing
   * anything. Each man still turns toward his work, her guns still train, a
   * man who falls still marks where he fell and the shot streaks still age,
   * so she comes back into view just as she'd look had she been watched all along.
   */
  keep(ship, { rot = 0, time, dt = 0, sink = 0 }) {
    this.over = null;
    this.#begin(ship, rot, time, dt);
    if (sink > 0 && 1 - Math.ceil(sink * 4) / 4 <= 0) return;
    this.#bleed(ship.board);
    const now = performance.now() / 1000;
    for (const t of ship.board.traces) if (!this.seen.has(t)) this.seen.set(t, now);
    this.#trainGuns(ship);
    if (sink >= 0.5) return;
    for (const c of ship.board.onDeck()) {
      if (!c.alive || c.gone) continue;
      this.#view(c, ship);
    }
  }

  /** The canvas's own pixels for a point (x, y) given in its CSS pixels, and how many of them a CSS pixel is. */
  static #device(ctx, x, y) {
    const m = ctx.getTransform();
    return { m, X: m.a * x + m.e, Y: m.d * y + m.f, pr: Math.abs(m.a) || 1 };
  }

  /** Set `ctx` to draw in pixels of art of her own frame, her middle at (X, Y) of the canvas's own pixels, turned `rot`, `d` of its pixels to a pixel of art. */
  static #frame(ctx, X, Y, rot, d) {
    const c = Math.cos(rot) * d;
    const s = Math.sin(rot) * d;
    ctx.setTransform(c, s, -s, c, X, Y);
  }

  /**
   * Her shadows, at (x, y) on the shadows' layer (`layShadows`) turned
   * `rot`, at `s` pixels a unit: laid for every ship before any ship, so no
   * ship's shadow falls across another's deck. Returns how far about her
   * they reach, in the layer's pixels (`rx`, `ry`), or null if there are
   * none; `told`, that much of the layer is noted as stamped (`shaded`).
   */
  drawShadow(ctx, ship, { x, y, rot = 0, s, sink = 0, told = true }) {
    const fade = sink > 0 ? Math.max(0, 1 - Math.ceil(sink * 4) / 4) : 1;
    if (fade <= 0) return null;
    bake();
    const K = lookOf(ship.plan, ship.stone);
    const S = K.cell;
    const { m, X, Y, pr } = ShipArt.#device(ctx, x, y);
    const d = (s * pr) / U;
    // The lower she lies as she goes down, the closer her shadow draws in to her.
    const { x: ux, y: uy } = fallOf(1 - sink, s * pr);
    // The box about them all, as she's turned: her picture's, and room at her stern for her flags.
    const long = (Math.max(S.ox, S.w - S.ox) + ENSIGN.w) * d;
    const broad = (Math.max(S.oy, S.h - S.oy) + ENSIGN.h) * d;
    const c = Math.abs(Math.cos(rot));
    const n = Math.abs(Math.sin(rot));
    const high = ship.fort ? FORT_HIGH.wall : RIG_SHADOW;
    const rx = c * long + n * broad + high * Math.abs(ux) + 2;
    const ry = n * long + c * broad + high * Math.abs(uy) + 2;
    if (told) shaded(X, Y, rx, ry);
    ctx.imageSmoothingEnabled = d < 1; // finer than the screen's pixels, her pixels are blended rather than dropped
    if (ship.fort) {
      this.#fortShadow(ctx, K, X, Y, ux, uy, rot, d, ship);
      ctx.imageSmoothingEnabled = false;
      ctx.setTransform(m);
      return { rx, ry };
    }
    ShipArt.#frame(ctx, X + ux * RIG_SHADOW, Y + uy * RIG_SHADOW, rot, d);
    this.#rig(ctx, ship, K, K.extras, K.rigShadow[0], K.rigShadow[1]);
    if (!ship.struck && ship.side) {
      ShipArt.#frame(ctx, X + ux * FLAG_SHADOW, Y + uy * FLAG_SHADOW, rot, d);
      const F = ART.colours;
      const [ex, ey] = this.#ensignAt(K);
      if (!ship.plan.open) ctx.drawImage(F.atlas, this.#flagFrame(ship) * ENSIGN.w, F.shadowY, ENSIGN.w, ENSIGN.h, ex, ey, ENSIGN.w, ENSIGN.h);
      if (admiralIn(ship)) this.#admiralsFlag(ctx, ship, K, F.shadowY);
    }
    const side = HULL_SHADOW * Math.min(1, ship.plan.freeboard); // a low hull's falls closer to her
    ShipArt.#frame(ctx, X + ux * side, Y + uy * side, rot, d);
    ctx.drawImage(K.extras, K.hullShadow[0], K.hullShadow[1], S.w, S.h, -S.ox, -S.oy, S.w, S.h);
    ctx.imageSmoothingEnabled = false;
    if (fade < 1) {
      // Going down, her whole shadow pales together (each piece thinned by itself would show the others through it).
      // White on the layer is no shadow at all. It would pale a neighbour's too, so she must be stamped before them.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-atop';
      ctx.globalAlpha = 1 - fade;
      ctx.fillStyle = '#fff';
      ctx.fillRect(X - rx, Y - ry, 2 * rx, 2 * ry);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    ctx.setTransform(m);
    return { rx, ry };
  }

  /**
   * A battery's shadow: a solid block's, from the foot of its walls to as far as their tops throw it, so its picture is
   * stamped again and again along the way, close enough together to leave no gaps; its floor's no further than that
   * stands up. The walls are where a ship's rig is in her look `K`; a section of them that's down throws none.
   */
  #fortShadow(ctx, K, X, Y, ux, uy, rot, d, ship) {
    const S = K.cell;
    const { walls } = ship.board;
    const most = FORT.wall / 3;
    // The pieces of a picture stamped, each [x, y, w, h]: all of it, or, breached, what's within the walls and each section still up.
    const all = [[0, 0, S.w, S.h]];
    const piece = (x0, y0, x1, y1) => {
      const i = S.ox + Math.round(x0 * U);
      const j = S.oy + Math.round(y0 * U);
      return [i, j, S.ox + Math.round(x1 * U) - i, S.oy + Math.round(y1 * U) - j];
    };
    const inner = ship.plan.lines.beam - FORT.wall;
    // (A bastion's walls lie aslant in the picture: those that are down are cut out of it.)
    const gone = ship.plan.splay ? walls.filter((w) => w.down) : [];
    const up = gone.length || !walls.some((w) => w.down) ? all : [piece(-FORT.front, -inner, FORT.parapet, inner), ...walls.filter((w) => !w.down).map((w) => piece(w.x0, w.y0, w.x1, w.y1))];
    // (Part of a fort, its walls throw their shadow on the fort's yard and no further down.)
    const tall = ship.stone ? FORT_HIGH.inFort : FORT_HIGH;
    if (ship.stone) {
      ctx.save();
      ShipArt.#frame(ctx, X, Y, rot, d);
      ctx.beginPath();
      const { outline, splay } = ship.plan, ends = [outline.at(-1), outline[0]].map(([x, y]) => [x - 3.4, y + Math.sign(y) * 3]);
      for (const [x, y] of splay ? [...outline, ends[0], [-FORT.front * 3, ends[0][1]], [-FORT.front * 3, ends[1][1]], ends[1]] : [[FORT.front, -99], [FORT.front, 99], [-99, 99], [-99, -99]]) ctx.lineTo(x * U, y * U);
      ctx.clip();
    }
    for (const [[sx, sy], high, pieces] of [[K.hullShadow, tall.floor, all], [K.rigShadow, tall.wall, up]]) {
      const n = Math.ceil(high / most);
      for (let k = 1; k <= n; k++) {
        ShipArt.#frame(ctx, X + (ux * high * k) / n, Y + (uy * high * k) / n, rot, d);
        const cut = gone.length && pieces === up && high === tall.wall;
        if (cut) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(-S.ox, -S.oy, S.w, S.h);
          for (const w of gone) {
            ship.plan.cornersOf(w).forEach(([x, y], i) => { if (i) ctx.lineTo(x * U, y * U); else ctx.moveTo(x * U, y * U); });
            ctx.closePath();
          }
          ctx.clip('evenodd');
        }
        for (const [x, y, w, h] of pieces) ctx.drawImage(K.extras, sx + x, sy + y, w, h, x - S.ox, y - S.oy, w, h);
        if (cut) ctx.restore();
      }
    }
    if (ship.stone) ctx.restore();
  }

  /**
   * A battery's shot furnace `f`: every ball in it, lying in rows on its bed from where they're put in to where they're
   * drawn, each going from black iron through dull red to bright orange as it heats, and rolling down as those before it
   * are taken out, over embers that glow the hotter toward that end; or, wrecked, a heap of bricks.
   */
  #furnace(ctx, f, K) {
    const B = hearthOf(f.at);
    if (!f.working) {
      // Only its own part of the picture of them all knocked down.
      const S = K.cell;
      const y = Math.max(0, S.oy + B.y0 - 6);
      const h = Math.min(S.h, S.oy + B.y0 + B.w + 6) - y;
      ctx.drawImage(K.extras, K.wreck[0], K.wreck[1] + y, S.w, h, -S.ox, y - S.oy, S.w, h);
      return;
    }
    const from = (j, h) => B.y0 + (B.back ? B.w - j - h : j); // `j` pixels in from the end they're put in, for something `h` long
    const end = B.w - 3; // the last pixel of the bed, by the end they're drawn from
    // The bed: a dark grate, the coals under it glowing up between the rows toward the hot end.
    for (let j = 2; j <= end; j++) {
      const near = (j - 2) / (end - 2);
      for (let k = 0; k <= FURNACE.channels; k++) {
        const glow = near + 0.25 * (hash(k, j * 5 + Math.floor(this.time * 2 + hash(k, j, 40) * 5), 41) - 0.5);
        if (glow < 0.35) continue;
        ctx.fillStyle = glow > 0.9 ? DAY.fire[0] : glow > 0.6 ? DAY.red[1] : DAY.red[0];
        ctx.fillRect(B.x0 + B.rim + k * 5, from(j, 1), 1, 1);
      }
    }
    // Each ball keeps the row it was put in, the one with fewest in it then, and lies behind any hotter there.
    this.beds ??= new WeakMap();
    let bed = this.beds.get(f);
    if (!bed) this.beds.set(f, (bed = { rows: new Map(), time: this.time }));
    const dt = Math.max(0, Math.min(0.1, this.time - bed.time));
    bed.time = this.time;
    for (const b of bed.rows.keys()) if (!f.balls.includes(b)) bed.rows.delete(b);
    const rows = Array.from({ length: FURNACE.channels }, () => []);
    for (const b of f.balls) if (bed.rows.has(b)) rows[bed.rows.get(b).row].push(b);
    const last = Math.floor((end - 1) / 5) - 1;
    for (const b of [...f.balls].sort((p, q) => q.t - p.t)) {
      if (bed.rows.has(b)) continue;
      const row = rows.reduce((k, r, i) => (r.length < rows[k].length ? i : k), 0);
      bed.rows.set(b, { row, at: b.t > 0.5 ? rows[row].length : last });
      rows[row].push(b);
    }
    rows.forEach((row, k) => row.sort((p, q) => q.t - p.t).forEach((b, i) => {
      const p = bed.rows.get(b);
      p.at = p.at > i ? Math.max(i, p.at - dt * HOT.roll) : i;
      const y = Math.max(2, end - 4 - Math.round(p.at * 5));
      drawShot(ctx, B.x0 + B.rim + 1 + k * 5, from(y, 4), 1, b.t / FURNACE.heat);
    }));
  }

  /** The smoke of its fire going up from the chimney, each puff its own way on a cycle of its own. */
  #hearthSmoke(ctx, ship, f, at, d) {
    if (!f.working || !f.balls.length) return;
    const F = f.at;
    const [x, y] = at(F.x - F.l / 2 - 0.4, F.y - F.dir * (F.w / 2 - 0.8));
    const n = Math.max(1, Math.round(d));
    const u = d * U;
    const from = ship.wind ?? Math.PI;
    for (let k = 0; k < HEARTH.puffs; k++) {
      const turn = this.time / HEARTH.rises + k / HEARTH.puffs + f.id * 0.37;
      const q = turn % 1;
      if (q < 0.08) continue;
      const r = hash(k, Math.floor(turn), 43) - 0.5;
      const w = (q < 0.3 ? 1 : 2) * n;
      const px = Math.round(x + (r * 0.8 - Math.cos(from) * HEARTH.drift * q) * q * u);
      const py = Math.round(y - (HEARTH.up * q + Math.sin(from) * HEARTH.drift * q * q) * u);
      ctx.fillStyle = q < 0.35 ? R.dusk[2] : q < 0.7 ? R.white[1] : R.white[2];
      ctx.fillRect(px - (w >> 1), py - (w >> 1), w, w);
    }
  }

  /**
   * Draw `ship` with her middle at (x, y) on the canvas, turned `rot` radians
   * (0: bow to the right, port at the top), at `s` CSS pixels to a world unit.
   * `ghost` draws only her outline and sails, pale (the planned end of a
   * move). `sink` (0 to 1) shows her going down. `auto`: her own captain
   * has her, marked beside her far-off flag. `mark` false leaves off that flag.
   */
  draw(ctx, ship, { x, y, rot = 0, s, time, dt = 0, ghost = false, sink = 0, auto = false, mark = true }) {
    if (ghost) {
      this.#ghost(ctx, ship, x, y, rot, s);
      return;
    }
    bake();
    const K = lookOf(ship.plan, ship.stone);
    const S = K.cell;
    const b = ship.board;
    this.over = null;
    this.#begin(ship, rot, time, dt);
    const fade = sink > 0 ? Math.max(0, 1 - Math.ceil(sink * 4) / 4) : 1;
    if (fade <= 0) return;
    const { m, X, Y, pr } = ShipArt.#device(ctx, x, y);
    const d = (s * pr) / U;
    const men = d >= MEN_AT;
    const { flag, sail } = colours(ship);
    const bin = sunBin(rot);
    ctx.imageSmoothingEnabled = d < 1; // finer than the screen's pixels, her pixels are blended rather than dropped
    ctx.globalAlpha = fade;
    ShipArt.#frame(ctx, X, Y, rot, d);
    ctx.drawImage(K.decks, bin * S.w, 0, S.w, S.h, -S.ox, -S.oy, S.w, S.h);
    if (b.blaze) (this.scorch ??= new Scorch()).drawDeck(ctx, b.blaze, K, sink ? 0 : d, time);
    const flood = floodStage(b.floodFrac);
    if (flood > 0) ctx.drawImage(K.extras, K.floodX(flood), 0, S.w, S.h, -S.ox, -S.oy, S.w, S.h);
    this.#wrecks(ctx, ship, sail, K);
    for (const f of b.furnaces) this.#furnace(ctx, f, K);
    if (sink < 0.5) {
      const dmg = this.#damage(ship, flood, K, bin);
      if (dmg) ctx.drawImage(dmg, -S.ox, -S.oy);
    }
    const tr = this.#traces(b, S);
    if (tr) ctx.drawImage(tr, -S.ox, -S.oy);
    if (d >= 1) this.#waterworks(ctx, b);
    this.#trainGuns(ship);
    if (d >= 0.5) for (const g of b.guns) if (!g.over) this.#gun(ctx, g, rot, X, Y, d, b);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const cs = Math.cos(rot);
    const sn = Math.sin(rot);
    const k = s * pr;
    const at = (lx, ly) => [X + (lx * cs - ly * sn) * k, Y + (lx * sn + ly * cs) * k];
    if (sink < 0.5 && d >= (ship.isBoat ? 0.5 : 1)) this.#oars(ctx, ship, at, d); // (a boat pulling between ships shows hers from further off: they tell what she is)
    if (sink < 0.5) this.#crew(ctx, ship, at, d, men, rot);
    if (d >= 1) for (const f of b.furnaces) this.#hearthSmoke(ctx, ship, f, at, d);
    ShipArt.#frame(ctx, X, Y, rot, d);
    ctx.imageSmoothingEnabled = d < 1;
    this.#rig(ctx, ship, K, K.rigs, bin * K.rigCell.w, K.rigRow[sail]);
    this.#colours(ctx, ship, flag, K);
    ctx.imageSmoothingEnabled = false;
    if (this.scorch && !sink) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.scorch.drawSails(ctx, ship, at, d, time);
      this.scorch.drawWater(ctx, b.blaze, at, d);
    }
    ctx.setTransform(m);
    const p = s / U; // CSS pixels a pixel of art
    const dev = snapper(ctx);
    const atCss = (lx, ly) => [x + (lx * cs - ly * sn) * s, y + (lx * sn + ly * cs) * s];
    // The marks are signals to the captain, not part of the picture: they stop growing past two pixels a pixel.
    this.#marks(ctx, b, atCss, d, Math.min(p, 2), dev);
    if (sink < 0.5) this.#bursts(ctx, ship, atCss, d, p, dev);
    if (d >= 1) this.#fountains(ctx, b, atCss, s, p, dev);
    if (mark) this.drawMark(ctx, ship, { x, y, s, auto });
    ctx.globalAlpha = 1;
  }

  /** Far out, a flag in her side's colours over her, the same size whatever the glass. */
  drawMark(ctx, ship, { x, y, s, auto = false }) {
    const { m, X, Y, pr } = ShipArt.#device(ctx, x, y);
    const k = s * pr;
    if (k / U >= 1 || ship.struck) return;
    bake(); // (the light may have changed since her far-off picture was painted)
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const n = Math.max(1, Math.round(pr * 1.5));
    const F = ART.colours;
    ctx.drawImage(F.atlas, F.markX + (admiralIn(ship) ? MARK.w : 0), F.row[colours(ship).flag], MARK.w, MARK.h, Math.round(X - n), Math.round(Y - 9 * k - 9 * n), MARK.w * n, MARK.h * n);
    // Left to her captain: a wheel beside her flag.
    if (auto) ctx.drawImage(F.atlas, F.autoX, 0, AUTO.w, AUTO.h, Math.round(X + (MARK.w + 1) * n), Math.round(Y - 9 * k - 9 * n), AUTO.w * n, AUTO.h * n);
    ctx.setTransform(m);
  }

  /** Her middle has moved to (x, y) since she was last drawn (she's stamped whole from a picture of her: `FarPicture`): the men crossing to her go with her. */
  moved(ctx, ship, { x, y, rot = 0, s }) {
    if (!this.over) return;
    const { X, Y, pr } = ShipArt.#device(ctx, x, y);
    const c = Math.cos(rot) * s * pr;
    const n = Math.sin(rot) * s * pr;
    this.over.at = (lx, ly) => [X + lx * c - ly * n, Y + lx * n + ly * c];
  }

  /**
   * How far from her middle anything of her is drawn, headed `rot` on the screen, in the canvas's pixels at `d` of them to a
   * pixel of art, across (`rx`) and up and down (`ry`): her rig, wreckage, colours and shadow, with her people and flames standing up.
   */
  static reach(ship, d, rot) {
    bake();
    const { cell: S, rigCell: C } = lookOf(ship.plan, ship.stone);
    const long = Math.max(S.ox, S.w - S.ox, C.ox, C.w - C.ox) + ENSIGN.w;
    const oars = ship.plan.benches.length ? Math.ceil((ship.plan.beam / 2 + OARS.reach) * U) : 0;
    const broad = Math.max(S.oy, S.h - S.oy, C.oy, C.h - C.oy, oars) + ENSIGN.h;
    const c = Math.abs(Math.cos(rot));
    const s = Math.abs(Math.sin(rot));
    const spare = REACH.px + REACH.art * d;
    return { rx: Math.ceil((long * c + broad * s) * d + spare), ry: Math.ceil((long * s + broad * c) * d + spare) };
  }

  /**
   * Her rig, mast by mast, from `atlas` with her rig's picture (her look
   * `K`'s) at (sx, sy): the yard and braces and the masthead of each mast
   * standing, and its canvas cut down from the ends of the yard as it's shot
   * away (a sloop's jib stands whole while her mast does). A jury mast stands
   * lower, so her yard is shorter, with the canvas on it, and she has no jib
   * or braces. A mast gone has none.
   */
  #rig(ctx, ship, K, atlas, sx, sy) {
    const C = K.rigCell;
    const cut = (x0, x1, y0, y1) => ctx.drawImage(atlas, sx + x0, sy + y0, x1 - x0, y1 - y0, x0 - C.ox, y0 - C.oy, x1 - x0, y1 - y0);
    for (const mast of ship.board.masts) {
      if (!mast.up) continue;
      const part = K.rigParts[mast.id];
      const h = mast.jury ? JURY.height : 1;
      const [r0, r1] = mast.jury ? part.short(h) : [0, C.h];
      cut(part.rope[0], part.rope[1], r0, r1);
      const rows = part.rows(Math.max(0, Math.min(1, mast.cloth)) * h);
      if (rows) cut(part.sail[0], part.sail[1], rows[0], rows[1]);
      const [t0, t1, t2, t3] = part.top;
      cut(t0, t1, t2, t3);
      if (part.jib && !mast.jury) cut(...part.jib);
    }
  }

  /**
   * The stumps of masts shot away (and the mast hanging over the side by its shrouds, until her riggers step a jury
   * mast from it or, a jury mast, her swabbers cut it away), and her smashed pumps. A jury mast, standing lower, lies
   * shorter: the outer part of a fallen mast's picture, its yard and canvas, drawn in toward her.
   */
  #wrecks(ctx, ship, sail, K) {
    const b = ship.board;
    const bits = ART.bits;
    const S = K.cell;
    for (const mast of b.masts) {
      if (mast.up) continue;
      if (!mast.cut && !mast.bare) {
        const side = mast.fallSide || 1;
        const [fx, fy] = K.fallen(mast.charred ? 'charred' : sail, mast.id, side);
        if (mast.jury) {
          // Drawn in by its shorter reach beyond her rail, so it still hangs over her side.
          const [ex, ey] = K.fallReach(side);
          const over = Math.max(0, Math.abs(ey) - ship.plan.halfWidth(mast.x)) * (1 - JURY.height);
          const dx = Math.round((ex * over / Math.abs(ey)) * U);
          const dy = Math.round(over * U);
          const [y0, h] = side > 0 ? [S.oy + dy, S.h - S.oy - dy] : [0, S.oy - dy];
          ctx.drawImage(K.extras, fx, fy + y0, S.w, h, -S.ox - dx, y0 - S.oy - side * dy, S.w, h);
        } else {
          ctx.drawImage(K.extras, fx, fy, S.w, S.h, -S.ox, -S.oy, S.w, S.h);
        }
      }
      const stump = mast.charred ? ART.charredStump : ART.stump;
      ctx.drawImage(bits, stump[0], stump[1], 9, 9, Math.round(mast.x * U) - 4, -4, 9, 9);
    }
    for (const pm of b.pumps) {
      if (pm.working) continue;
      ctx.drawImage(bits, ART.wreckedPump[0], ART.wreckedPump[1], 10, 10, Math.round(pm.x * U) - 5, Math.round(pm.y * U) - 5, 10, 10);
    }
  }

  /** Which frame of their flutter her colours are in. */
  #flagFrame(ship, k = 0) {
    const beat = Math.floor(this.time / FLAG_BEAT) + ship.id * 3 + k;
    return ((beat % ENSIGN.frames) + ENSIGN.frames) % ENSIGN.frames;
  }

  /** Where her ensign's picture goes, in pixels of her own frame: the foot of its staff on her port quarter (her look `K`'s). */
  #ensignAt(K) {
    return [Math.round(K.ensign[0] * U) - ENSIGN.w + 1, Math.round(K.ensign[1] * U) - ENSIGN.h + 1];
  }

  /**
   * An admiral's flag on its staff at her starboard quarter, its picture in row `row` of the colours' sheet (his side's,
   * or its shadow). A boat is too narrow aft for that: there it flies from the middle of her transom,
   * in place of her pennant.
   */
  #admiralsFlag(ctx, ship, K, row) {
    const F = ART.colours;
    const f = this.#flagFrame(ship, 2);
    const [x, y] = ship.plan.open ? [Math.round(ship.plan.lines.stern * U) + 2, -4] : [Math.round(K.ensign[0] * U), Math.round(-K.ensign[1] * U)];
    ctx.drawImage(F.atlas, F.flagX + f * ENSIGN.w, row, ENSIGN.w, ENSIGN.h, x - ENSIGN.w + 1, y, ENSIGN.w, ENSIGN.h);
  }

  /**
   * Her ensign at her port quarter and pennant at the mainmast head (or her only mast's), in her colours (her
   * captor's, for a prize), fluttering; hauled down when she strikes. An open boat flies only a boat's pennant from
   * her transom, as the boats that carry hands between ships do. A ship with her admiral aboard flies his flag at
   * her other quarter as well (an open boat too), and his broad pennant beside her own, down with the mast.
   */
  #colours(ctx, ship, flag, K) {
    if (ship.struck || !ship.side) return;
    const F = ART.colours;
    const row = F.row[flag];
    const admiral = admiralIn(ship);
    if (admiral) this.#admiralsFlag(ctx, ship, K, row);
    if (ship.plan.open) {
      if (admiral) return;
      const f = this.#flagFrame(ship) % BOAT_PENNANT.frames;
      ctx.drawImage(F.atlas, F.boatX + f * BOAT_PENNANT.w, row, BOAT_PENNANT.w, BOAT_PENNANT.h, Math.round(ship.plan.lines.stern * U) - BOAT_PENNANT.w + 1, -1, BOAT_PENNANT.w, BOAT_PENNANT.h);
      return;
    }
    const [ex, ey] = this.#ensignAt(K);
    ctx.drawImage(F.atlas, this.#flagFrame(ship) * ENSIGN.w, row, ENSIGN.w, ENSIGN.h, ex, ey, ENSIGN.w, ENSIGN.h);
    const main = ship.board.masts[K.pennant];
    if (!main?.up) return;
    const fp = this.#flagFrame(ship, 1) % PENNANT.frames;
    if (admiral) {
      const B = BROAD_PENNANT;
      ctx.drawImage(F.atlas, F.broadX + (this.#flagFrame(ship, 3) % B.frames) * B.w, row, B.w, B.h, Math.round(main.x * U) - 2 - B.w + 1, 7 - B.mid, B.w, B.h);
    }
    ctx.drawImage(F.atlas, F.pennantX + fp * PENNANT.w, row, PENNANT.w, PENNANT.h, Math.round(main.x * U) - 2 - PENNANT.w + 1, -PENNANT.mid, PENNANT.w, PENNANT.h);
  }

  /** She'll be drawn no more (a ship's boat, hoisted in or sunk): her canvases go to whoever wants them next. */
  furl() {
    retire(this.damage?.cv);
    retire(this.traces?.cv);
    this.damage = this.traces = null;
  }

  /**
   * Her bloodstains and shot holes, in a picture of her own: each fallen
   * man's pool laid on bare planking only, above the water in her waist (so
   * it runs under her guns and pumps, never over a hatch, her rail or the
   * water), then the holes: leaks, patches, balls lodged in her side and the
   * gaps smashed through her rail. Painted again only when a pool spreads, a
   * ball strikes, a leak is patched or the water rises a step.
   */
  #damage(ship, flood, K, bin = 0) {
    const b = ship.board;
    this.#bleed(b);
    let patched = 0;
    for (const h of b.holes) if (h.patched) patched++;
    // How the walls of a battery stand, and its sun, by which what's left of it is painted afresh.
    const worn = b.walls.map(wearOf);
    const breached = worn.some((w) => w > 0);
    if (!this.pools.size && !b.holes.length && !breached) return null;
    const key = `${flood}|${b.holes.length}|${patched}${breached ? `|${bin}:${worn}` : ''}`;
    let dm = this.damage;
    if (dm && dm.key === key && !this.poolsChanged) return dm.cv;
    this.poolsChanged = false;
    const { w, h, ox, oy } = K.cell;
    const words = new Uint32Array(w * h);
    const lim = floodLimit(flood);
    const mask = K.bare;
    if (breached) paintWorn(b.plan, b.walls, ...sunFor(bin), (i, j, ramp, tone) => { words[(j + oy) * w + i + ox] = word(R[ramp][Math.min(R[ramp].length - 1, tone)]); }, ship.stone);
    const cols = [word(R.blood[0]), word(R.red[0]), word(R.blood[1])];
    for (const pool of this.pools.values()) {
      const want = Math.min(pool.most, 1 + pool.step * 0.6);
      const cx = pool.x * U + ox + pool.dx;
      const cy = pool.y * U + oy + 1;
      for (let j = -Math.ceil(want) - 1; j <= Math.ceil(want) + 1; j++) {
        for (let i = -Math.ceil(want) - 2; i <= Math.ceil(want) + 2; i++) {
          const a = Math.atan2(j, i);
          const edge = want * (0.8 + 0.25 * Math.sin(a * 3 + pool.seed) + 0.12 * Math.sin(a * 5 + pool.seed * 2)) * (Math.abs(i) > Math.abs(j) ? 1.2 : 0.85);
          const dd = Math.hypot(i, j);
          if (dd >= edge) continue;
          const pi = Math.floor(cx + i);
          const pj = Math.floor(cy + j);
          if (pi < 0 || pj < 0 || pi >= w || pj >= h) continue;
          const k = pj * w + pi;
          if (!mask[k]) continue;
          if (flood && lim - floodsAt(b.plan, (pi + 0.5 - ox) / U, (pj + 0.5 - oy) / U) >= -0.06) {
            // Awash: the blood still stains the water over her boards, every other pixel.
            if ((pi + pj) % 2 === 0) words[k] = cols[2];
            continue;
          }
          words[k] = cols[dd > edge - 1 ? 2 : dd < edge * 0.45 ? 0 : 1];
        }
      }
    }
    dm = this.damage ??= { cv: null, key: '' };
    dm.cv = canvasOf(words, w, h, dm.cv);
    dm.key = key;
    const g = dm.cv.getContext('2d');
    if (g) {
      g.imageSmoothingEnabled = false;
      const size = damageSize(b.plan);
      const Z = DAMAGE[size].scar;
      const n = DAMAGE[size].hole;
      const art = ART.damage[size];
      for (const hole of b.holes) {
        if (b.plan.fort) {
          this.#scar(g, b.plan, hole, ox, oy, b.walls);
          continue;
        }
        if (!hole.below) {
          // A gap smashed through her rail, splinters strewn inboard.
          const side = Math.sign(hole.y) || 1;
          const hw = b.plan.halfWidth(hole.x);
          const kind = hole.id % SCARS;
          const i0 = Math.round(ox + hole.x * U) - Z.w / 2;
          const j0 = side > 0 ? Math.round(oy + hw * U) - Z.h : Math.round(oy - hw * U);
          g.drawImage(ART.bits, kind * Z.w, art.scarY + (side > 0 ? 0 : Z.h), Z.w, Z.h, i0, j0, Z.w, Z.h);
          continue;
        }
        const [hx, hy] = art.holes[hole.lodged ? 'lodged' : hole.patched ? 'patch' : 'leak'];
        const [lx, ly] = holeSpot(b.plan, hole);
        g.drawImage(ART.bits, hx, hy, n, n, Math.round(ox + lx * U) - n / 2, Math.round(oy + ly * U) - n / 2, n, n);
      }
    }
    return dm.cv;
  }

  /**
   * The mark of a ball on a battery's wall, `g` her damage layer: a chip knocked out of its top, dark within and pale
   * where the stone (or timber) is fresh broken, with bits of it strewn about. None where a ball came in by the open back.
   */
  #scar(g, P, hole, ox, oy, walls) {
    const n = P.sectionBy(hole.x, hole.y, 0.5);
    if (n < 0 || walls[n].down) return;
    const r = (k) => hash(hole.id, k, 57);
    const [x, y] = P.markAt(walls[n], hole.x, hole.y, r(1));
    const i0 = Math.round(ox + x * U);
    const j0 = Math.round(oy + y * U);
    const wood = P.wall === 'wood';
    const dark = wood ? R.wood[0] : R.schist[0];
    const pale = wood ? R.wood[5] : R.schist[5];
    for (let j = -SCAR; j <= SCAR; j++) {
      for (let i = -SCAR; i <= SCAR; i++) {
        const far = Math.abs(i) + Math.abs(j) + r(20 + i * 5 + j) * 1.4;
        if (far > SCAR + 1.2) continue;
        g.fillStyle = far > SCAR ? pale : dark;
        g.fillRect(i0 + i, j0 + j, 1, 1);
      }
    }
    g.fillStyle = pale;
    for (let k = 0; k < 3; k++) g.fillRect(i0 + Math.round((r(40 + k) - 0.5) * 9), j0 + Math.round((r(50 + k) - 0.5) * 9), 1, 1);
  }

  /** Mark where each of her fallen lies and how far his pool has spread (painted by `#damage`). */
  #bleed(b) {
    for (const c of b.onDeck()) {
      if (c.alive || c.gone) continue;
      const id = `${c.team}${c.id}.${c.falls}`;
      const step = Math.min(POOL.steps, Math.floor(c.deadFor / POOL.grow));
      const was = this.pools.get(id);
      if (was && was.step === step) continue;
      const seed = c.id * 1.7 + (c.team === 'enemy' ? 0.9 : 0) + c.falls * 0.37;
      this.pools.set(id, {
        x: was?.x ?? c.x, y: was?.y ?? c.y, step, seed,
        most: 3 + Math.floor(hash(c.id, c.falls, 5) * 3), dx: was?.dx ?? (c.id % 2 ? -1 : 1),
      });
      this.poolsChanged = true;
    }
  }

  /**
   * Shot through her: a streak along each ball's path across her deck,
   * thinning out after a couple of seconds and gone after three, by the
   * clock on the wall, not the battle's: the battle's clock stops while the
   * captains plan, and the streaks would otherwise stand on her deck all the
   * while. Painted again only when a streak comes or goes, or thins.
   */
  #traces(b, S) {
    if (!b.traces.length) return null;
    const now = performance.now() / 1000;
    const age = (t) => {
      if (!this.seen.has(t)) this.seen.set(t, now);
      return now - this.seen.get(t);
    };
    let key = '';
    for (const t of b.traces) {
      const a = age(t);
      key += a < TRACE.thin ? '1' : a < TRACE.gone ? '2' : '0';
    }
    if (this.traces?.key !== key) {
      const { w, h, ox, oy } = S;
      const pix = new Uint32Array(w * h);
      const cols = { musket: word(R.white[5]), grape: word(R.fire[2]), below: word(R.sea[4]), above: word(R.fire[1]) };
      let any = false;
      for (const t of b.traces) {
        const a = age(t);
        if (a >= TRACE.gone) continue;
        const col = t.musket ? cols.musket : t.grape ? cols.grape : t.below ? cols.below : cols.above;
        // Where it lies on her picture, worked out the once: a ship under fire has dozens, and one or other changes nearly every frame.
        let path = this.paths.get(t);
        if (!path) {
          path = [];
          const len = Math.hypot(t.x1 - t.x0, t.y1 - t.y0);
          const n = Math.ceil(len * U * 1.5) + 1;
          for (let q = 0; q <= n; q++) {
            const lx = t.x0 + ((t.x1 - t.x0) * q) / n;
            const ly = t.y0 + ((t.y1 - t.y0) * q) / n;
            if (Math.abs(ly) > b.plan.halfWidth(lx)) continue;
            const i = Math.floor(lx * U + ox);
            const j = Math.floor(ly * U + oy);
            if (i < 0 || j < 0 || i >= w || j >= h) continue;
            const k = j * w + i;
            if (path[path.length - 1] !== k) path.push(k);
          }
          this.paths.set(t, path);
        }
        const thin = a >= TRACE.thin;
        for (const k of path) {
          if (thin && ((k % w) + Math.floor(k / w)) & 1) continue;
          pix[k] = col;
          any = true;
        }
      }
      this.traces = { key, cv: any ? canvasOf(pix, w, h, this.traces?.cv) : null };
    }
    return this.traces.cv;
  }

  /** Water at work about her deck, in her own frame: ripples welling up through each open leak, and drops flying from each manned pump. */
  #waterworks(ctx, b) {
    ctx.fillStyle = R.sea[5];
    const small = holeScale(b.plan);
    for (const h of b.holes) {
      if (!h.below || h.patched || h.leak <= 0) continue;
      const ph = (this.time * 1.4 + h.id * 0.37) % 1;
      if (ph > 0.75) continue;
      const r = (3 + ph * 1.6 * U) * small;
      const [lx, ly] = holeSpot(b.plan, h);
      const hx = Math.round(lx * U);
      const hy = Math.round(ly * U);
      for (const [i, j] of ringPixels(r)) if ((i + j) % 2 === 0) ctx.fillRect(hx + i, hy + j, 1, 1);
    }
    // A bucket of water flung over her rail by each man bailing.
    for (const c of b.crew) {
      if (!c.alive || c.job !== 'bailer' || !c.atPost || c.aboard || c.prisoner || b.adrift(c)) continue;
      const q = (this.#phase(c) * 0.8) % 1; // in time with his throw (`#frameOf`)
      if (q < 0.5) continue;
      const out = Math.sign(c.y) || 1;
      const reach = 0.4 + (q - 0.5) * 4.4;
      for (let j = 0; j < 3; j++) ctx.fillRect(Math.round((c.x + (j - 1) * 0.25) * U), Math.round((c.y + out * (reach - j * 0.2)) * U), 1, 1);
    }
    for (const pm of b.pumps) {
      if (!pm.crew || !pm.working) continue;
      for (let j = 0; j < 4; j++) {
        const q = (this.time * CREW.animRate * PUMP_BEAT / TAU + pm.id * 0.3 + j / 4) % 1;
        const a = j * (Math.PI / 2) + 0.6;
        const dd = 0.45 + q * 1.1;
        ctx.fillRect(Math.round((pm.x + Math.cos(a) * dd) * U), Math.round((pm.y + Math.sin(a) * dd) * U), 1, 1);
      }
    }
  }

  /**
   * Her gun crews train their guns round toward the nearest enemy, as far as
   * the ports allow (the guns' own arc either side of the beam, or of her keel
   * for her bow guns), and run them
   * back square when she's astern of them or out of reach. Only for the look
   * of it: the gun captains lay their guns in the rules as they fire, whatever
   * the picture shows. A gun leaping back from her shot holds where she was.
   */
  #trainGuns(ship) {
    const foe = (ship.foes ?? []).find((f) => f.alive && !f.sinking) ?? (ship.foe?.alive ? ship.foe : null);
    const c = Math.cos(ship.heading);
    const s = Math.sin(ship.heading);
    const ease = Math.min(1, (this.dt ?? 0) * TRAIN_RATE);
    // Guns with a crew told off to them (counted at their posts only once she's under way).
    const crewed = new Set();
    for (const m of ship.board.onDeck()) if (m.alive && !m.aboard && (m.job === 'gun' || m.job === 'standby') && m.task?.target) crewed.add(m.task.target);
    for (const g of ship.board.guns) {
      if (!g.working || !(g.crewHere >= 1 || crewed.has(g)) || recoil(g) > 0) continue;
      const face = g.a ?? (g.side === BOW ? 0 : (Math.sign(g.y) * Math.PI) / 2);
      const arc = arcOf(g.side, ship.plan);
      let want = 0;
      if (foe) {
        const wx = foe.x - ship.x;
        const wy = foe.y - ship.y;
        const from = ship.fort ? behind(g, -RUN_OUT, 0) : g; // (a battery's is trained about its muzzle)
        const tx = wx * c + wy * s - from.x;
        const ty = -wx * s + wy * c - from.y;
        if (Math.hypot(tx, ty) < reachOf(ship.ammo[g.side], ship.stand) * TRAIN_REACH) {
          let rel = Math.atan2(ty, tx) - face;
          rel = Math.atan2(Math.sin(rel), Math.cos(rel));
          if (Math.abs(rel) < Math.PI / 2) want = Math.max(-arc, Math.min(arc, rel));
        }
      }
      const now = this.train.get(g) ?? 0;
      this.train.set(g, now + (want - now) * ease);
    }
  }

  /**
   * One gun on her deck: turned outboard and trained, lit for where the sun
   * stands to it, leaping back along her barrel as she fires. Knocked off her
   * carriage, each gun lies her own way (steady for each gun, by its number),
   * slewed round along her deck and thrown back inside her rail. Cast loose
   * to go over the side, she's shoved out through her rail by her swabbers
   * (`heaveAt`), muzzle first if she was still on her carriage.
   */
  #gun(ctx, g, rot, X, Y, d, b) {
    const bow = g.side === BOW;
    const out = Math.sign(g.y) || 1;
    const r1 = hash(g.id, 3, 11);
    const r2 = hash(g.id, 5, 13);
    const whole = g.working || (g.heave && !g.heave.wreck);
    const askew = whole ? 0 : (r1 < 0.5 ? -1 : 1) * (0.95 + 1.3 * ((r1 * 2) % 1));
    // Knocked over, a broadside gun is thrown back inboard of her port, a bow gun aft along her deck.
    const thrown = whole || !!g.w.blast ? 0 : WRECK_INBOARD * (1 + 0.5 * r2) * (bow || g.a ? 1 : out);
    const face = g.a ? g.a : bow && !g.heave ? 0 : (out * Math.PI) / 2;
    const dir = face + askew + (g.working ? this.train.get(g) ?? 0 : 0);
    const back = RECOIL * recoil(g);
    // A battery's is slewed round about its muzzle, which stays in the neck of its embrasure (`RUN_OUT`).
    const neck = b.plan.fort && g.working ? behind(g, -RUN_OUT, 0) : null;
    const at = neck ? { x: neck.x - Math.cos(dir) * RUN_OUT, y: neck.y - Math.sin(dir) * RUN_OUT } : g.a ? { x: g.x - Math.cos(g.a) * thrown, y: g.y - Math.sin(g.a) * thrown } : g.heave ? b.heaveAt(g) : { x: g.x - (bow ? thrown : 0), y: g.y - (bow ? 0 : thrown) };
    const gx = (at.x - Math.cos(dir) * back) * U;
    const gy = (at.y - Math.sin(dir) * back) * U;
    const a = rot + dir;
    const c = Math.cos(rot) * d;
    const s = Math.sin(rot) * d;
    ctx.setTransform(Math.cos(a) * d, Math.sin(a) * d, -Math.sin(a) * d, Math.cos(a) * d, X + gx * c - gy * s, Y + gx * s + gy * c);
    const pot = !!g.w.blast;
    const G = pot ? MORTAR_CELL : GUN_CELL;
    if (whole) ctx.drawImage(ART.bits, sunBin(a) * G.w, pot ? ART.mortarY : ART.gunY, G.w, G.h, -G.ox, -G.oy, G.w, G.h);
    else ctx.drawImage(ART.bits, 0, pot ? ART.mortarWreckY : ART.wreckY, G.w, G.h, -G.ox, -G.oy, G.w, G.h);
    ShipArt.#frame(ctx, X, Y, rot, d);
  }

  /**
   * Her crew, upright on the screen whichever way she heads: the fallen lying
   * where they dropped, then the living, with her wheel and the shot piled by
   * her guns, drawn from the top of the screen down so nearer men stand in
   * front, each in the attitude of his work. Further off, a dot of each man's
   * jersey.
   */
  #crew(ctx, ship, at, d, men, rot) {
    const b = ship.board;
    // The dead put over the side are gone; those crossing to her are drawn over every ship (`drawCrossing`).
    const people = b.onDeck().filter((c) => !c.gone && !c.crossing);
    this.over = b.onDeck().some((c) => c.crossing) ? { ship, at, d, men } : null;
    // The flames on her deck, the nearer over the further, her people among them; none once she's going down.
    const tongues = b.blaze?.alight && !ship.sinking ? this.scorch.tongues(b.blaze, at, d) : [];
    if (!men) {
      const n = Math.max(1, Math.round(d * 2));
      for (const c of people) {
        const [px, py] = at(c.x, c.y);
        ctx.fillStyle = dotColour(c);
        ctx.fillRect(Math.round(px - n / 2), Math.round(py - n), n, n);
      }
      for (const t of tongues.sort((a, q) => a.py - q.py)) this.scorch.drawTongue(ctx, t, d, this.time);
      return;
    }
    const n = Math.round(d);
    for (const c of people) {
      if (c.alive) continue;
      const [px, py] = at(c.x, c.y);
      drawFallen(ctx, c, px, py, n, c.id % 2 === 1);
    }
    const standing = [...tongues];
    for (const c of people) {
      if (!c.alive) continue;
      const [px, py] = at(c.x, c.y);
      standing.push({ c, px, py });
    }
    const F = fittingsOf();
    for (const g of b.guns) {
      if (g.a) {
        // On a bastion, behind it, to the side away from the point.
        const p = behind(g, PILE_AT.inboard, Math.sign(g.a) * PILE_AT.inboard);
        const [px, py] = at(p.x, p.y);
        standing.push({ sp: F.pile, px, py });
        continue;
      }
      if (g.side === BOW) {
        // A bow gun's shot is piled beside her, on her inboard side (to starboard of one on her centreline).
        // A mortar's shells are to port of its pit.
        const pot = !!g.w.blast;
        const [px, py] = pot ? at(g.x + SHELLS_AT.x, SHELLS_AT.y) : at(g.x - PILE_AT.inboard, g.y - (Math.sign(g.y) || -1) * PILE_AT.inboard);
        standing.push({ sp: pot ? F.shells : F.pile, px, py });
        continue;
      }
      const out = Math.sign(g.y);
      const x = g.x + PILE_AT.fwd;
      const [px, py] = at(x, out * (ship.plan.halfWidth(x) - PILE_AT.inboard));
      standing.push({ sp: F.pile, px, py });
    }
    if (ship.fort) for (const heap of ship.plan.piles) {
      const [px, py] = at(heap.x, heap.y);
      standing.push({ sp: F.heap, px, py: py + 3 * d });
    }
    // The wheel turns its face to the screen as her heading comes round toward up or down it. A boat has none.
    if (ship.plan.wheel) {
      const across = Math.abs(Math.sin(rot));
      const [wx, wy] = at(ship.plan.helm.x, 0);
      standing.push({ sp: !b.helm.working ? F.wheelWreck : F.wheel[across < 0.38 ? 0 : across < 0.85 ? 1 : 2], px: wx, py: wy });
    }
    // Prisoners below wave white flags on sticks up through the gaps in her grating: two, or three if there are many.
    const held = b.prisoners.length;
    if (held) {
      lookOf(ship.plan, ship.stone).gaps.slice(0, held < TRUCE.many ? 2 : 3).forEach(([gx, gy], k) => {
        const [px, py] = at(gx, gy);
        const t = this.time * CREW.animRate * TRUCE.rate * TRUCE.steps.length * (1 + k * 0.13) + k * 3.4 + ship.id;
        standing.push({ sp: F.truce[Math.floor(t) % F.truce.length], px, py });
      });
    }
    standing.sort((a, q) => a.py - q.py);
    for (const item of standing) {
      const { c, sp, px, py } = item;
      if (item.flame) {
        this.scorch.drawTongue(ctx, item, d, this.time);
        continue;
      }
      if (sp) {
        // Upright, its foot on the deck at (px, py): the middle of its lowest row, or a pixel of its own (`fx`, `fy`).
        if (sp.fx != null) {
          ctx.drawImage(sp.cv, Math.round(px - (sp.fx + 0.5) * n), Math.round(py - (sp.fy + 0.5) * n), sp.w * n, sp.h * n);
          continue;
        }
        ctx.drawImage(sp.cv, Math.round(px - (sp.w / 2) * n), Math.round(py - (sp.h - 1) * n), sp.w * n, sp.h * n);
        continue;
      }
      const view = this.#view(c, ship);
      const frame = this.#frameOf(c, ship);
      if (frame === 'kneelBob') {
        drawMan(ctx, c, px, py + (Math.sin(this.#phase(c) * 20) > 0 ? n : 0), n, view, 'kneel1');
        continue;
      }
      if (frame === 'jig') {
        // Up on one foot and down on both, up on the other and down.
        const s = this.#jigStep(c) % 4;
        drawMan(ctx, c, px, py - (s % 2 ? 0 : n), n, view, s % 2 ? 'jig3' : s ? 'jig2' : 'jig1');
        continue;
      }
      drawMan(ctx, c, px, py, n, view, frame);
      if (c.job === 'firefighter' && c.pail) {
        // His bucket, in the hand nearer us, brimming or empty.
        const e = view === 'left' ? -4 : 2;
        ctx.fillStyle = RAMPS.wood[3];
        ctx.fillRect(Math.round(px + e * n), Math.round(py - 4 * n), 2 * n, 2 * n);
        ctx.fillStyle = c.pail.full ? RAMPS.sea[5] : RAMPS.wood[1];
        ctx.fillRect(Math.round(px + e * n), Math.round(py - 4 * n), 2 * n, n);
      }
      if (c.job === 'stoker' && c.shot) {
        // A ball in his tongs, black or red hot, held well out before him: the two arms of them from his hands, crossed at
        // the pin, and their jaws round it.
        const way = view === 'left' ? -1 : 1;
        const put = (i, j, w, h, col = R.iron[2]) => {
          ctx.fillStyle = col;
          ctx.fillRect(Math.round(px + (way > 0 ? i : -i - w) * n), Math.round(py + (j - 6) * n), w * n, h * n);
        };
        put(1, 1, 2, 1);
        put(1, 3, 2, 1);
        put(3, 2, 1, 1, R.iron[4]);
        put(4, 1, 1, 1);
        put(4, 3, 1, 1);
        put(5, 0, 2, 1);
        put(5, 5, 2, 1);
        put(4, 4, 1, 1);
        drawShot(ctx, Math.round(px + (way > 0 ? 5 : -9) * n), Math.round(py - 5 * n), n, c.shot === 'hot' ? 1 : 0);
      }
      if ((frame === 'aim') && c.firedAge < 0.12 && (view === 'right' || view === 'left')) {
        // The flash of his musket.
        const e = view === 'right' ? 1 : -1;
        ctx.fillStyle = DAY.fire[1];
        ctx.fillRect(Math.round(px + e * 5 * n - n), Math.round(py - 7 * n), 2 * n, 2 * n);
        ctx.fillStyle = DAY.gold[3];
        ctx.fillRect(Math.round(px + e * 5 * n - (e > 0 ? n : 0)), Math.round(py - 7 * n), n, n);
      }
    }
  }

  /**
   * The men crossing to her from another ship, drawn once every ship has been,
   * so no hull hides them: leaping the gap, or hanging beneath a rope and
   * working along it by hands and heels, where it sags on the screen
   * (`ropeSag`). The ropes themselves are drawn over them (`game.js`).
   */
  drawCrossing(ctx) {
    if (!this.over) return;
    const { ship, at, d, men } = this.over;
    const m = ctx.getTransform();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const n = Math.max(1, Math.round(men ? d : d * 2));
    for (const c of ship.board.onDeck()) {
      const w = c.crossing;
      if (!w || !c.alive || w.swim) continue; // (one swimming to her is shown in the water, overboard.js)
      const [x, y] = at(c.x, c.y);
      const lift = w.run ? 0 : w.rope ? -ropeSag(w.length, w.f) : LEAP * Math.sin(Math.PI * Math.max(0, Math.min(1, w.t / GRAPPLE.jumpTime)));
      const top = y - lift * U * d;
      if (!men) {
        ctx.fillStyle = dotColour(c);
        ctx.fillRect(Math.round(x - n / 2), Math.round(top - n / 2), n, n);
        continue;
      }
      const view = this.#view(c, ship);
      if (!w.rope) drawMan(ctx, c, x, top, n, view, w.t < 0 ? 'stand' : !w.run ? 'leap' : Math.floor(w.t * 6) % 2 ? 'walk1' : 'walk2');
      else drawHanging(ctx, c, x, top, n, view, Math.floor(w.gone / STRETCH) % 2 ? 'shimmy2' : 'shimmy1');
    }
    ctx.setTransform(m);
  }

  /** Each man keeps his own rhythm, at an easy pace to watch. */
  #phase(c) {
    return this.time * CREW.animRate + c.id * 0.73;
  }

  /** How a man is seen this frame, from where he faces on the screen. */
  #view(c, ship) {
    const ang = this.#facing(c, ship, this.dt);
    const pose = this.poses.get(`${c.team}:${c.id}`);
    pose.view = viewFor(ang + this.rot, pose.view);
    return pose.view;
  }

  /**
   * Where her oars are in their stroke (0-1 a stroke), or null while she lies still and they're held level.
   * Every oar pulls together, to the beat of the men's own pace.
   */
  #stroke(ship) {
    if (ship.speed < 0.5 && Math.abs(ship.turnRate) < 0.01) return null;
    return (this.oarClock * CREW.animRate * OARS.stroke) % 1;
  }

  /**
   * An oar from each bench with a man at it, from her rail out over the water (a pair from the hands of a man alone
   * amidships in a boat), swinging fore and aft through the stroke: pixel squares on the screen's grid, `at` her frame to device pixels, `d` device pixels to one of art.
   */
  #oars(ctx, ship, at, d) {
    const b = ship.board;
    if (!b.plan.benches.length || ship.fast) return; // (made fast alongside another, a boat ships her oars)
    const phase = this.#stroke(ship);
    const a = phase == null ? 0 : OARS.sweep * Math.cos(phase * Math.PI * 2);
    const n = Math.max(1, Math.round(d));
    for (const c of b.crew) {
      if (!c.alive || c.job !== 'rower' || !c.atPost || !c.task || c.aboard || b.adrift(c)) continue; // (a man on a raft has left his oar)
      const bench = c.task.target;
      const rail = b.plan.halfWidth(bench.x);
      for (const side of bench.isScull ? [-1, 1] : [Math.sign(bench.y)]) {
        const [x0, y0] = at(bench.x, side * rail);
        const [x1, y1] = at(bench.x - Math.sin(a) * OARS.reach, side * (rail + Math.cos(a) * OARS.reach));
        ctx.fillStyle = RAMPS.wood[2];
        const pole = (xa, ya, xb, yb) => {
          const q = Math.max(1, Math.ceil(Math.hypot(xb - xa, yb - ya) / n));
          for (let i = 0; i <= q; i++) ctx.fillRect(Math.round(xa + ((xb - xa) * i) / q - n / 2), Math.round(ya + ((yb - ya) * i) / q - n / 2), n, n);
        };
        pole(x0, y0, x1, y1);
        if (bench.isScull) { // and inboard from the thole pin, up to his hand
          const [hx, hy] = at(bench.x + Math.sin(a) * (rail - OARS.loom), side * OARS.loom);
          pole(x0, y0, hx, hy - LAP * n);
        }
        ctx.fillStyle = RAMPS.wood[4];
        ctx.fillRect(Math.round(x1 - n), Math.round(y1 - n), 2 * n, 2 * n);
      }
    }
  }

  /**
   * Whether an idler is dancing a jig: a few of them at any time, each for a spell, then others. Never a captain, nor
   * with her colours down, her deck alight or the sea coming over it. Only for show.
   */
  #jigging(c, ship) {
    if (c.job !== 'idle' || c.captain || !c.atPost || c.aboard || ship.surrendered || ship.sinking || ship.board.awash || ship.board.blaze?.alight) return false;
    return hash(c.id, Math.floor(this.time / JIG.lasts + hash(c.id, 3, 71)), 72) < JIG.share;
  }

  /** How many steps of his jig he has danced, each man in his own time. */
  #jigStep(c) {
    return Math.floor(this.time * JIG.rate + c.id * 1.7);
  }

  /** His attitude this frame, from what he's doing: one of the crew atlas's frames (or `kneelBob` or `jig`, made of several). */
  #frameOf(c, ship) {
    const ph = this.#phase(c);
    const step = Math.floor(this.time * STEP_RATE * (c.careful ? 1 : 2) * CREW.animRate + c.id * 0.37) % 2; // half the pace, picking his way over charred deck
    const beat = (k) => ((ph * k) % 1 < 0.5 ? 0 : 1);
    if (c.fight) return beat(1.6) ? 'fight2' : 'fight1';
    const moving = (c.goal || c.task) && !c.atPost;
    if (ship.cheering && c.captain) return Math.floor(this.time * 1.6) % 2 ? 'reach' : 'stand';
    if (c.captain && c === c.home.board.captain && c.job !== 'rower') { // (at an oar, or with another in command, a captain works like any hand)
      if (moving) return step ? 'walk2' : 'walk1';
      return ship.board.guns.some((g) => g.firedAge < SWORD_TIME) ? 'fight1' : 'stand';
    }
    if (moving) return step ? 'walk2' : 'walk1';
    if (ship.cheering && !c.prisoner && c.job !== 'helm') return ['jig', 'reach', 'stand'][Math.floor(this.time * 2.2 + hash(c.id, 5, 73) * 3) % 3]; // three cheers
    const t = c.task;
    const g = t?.target;
    const slot = +(t?.key?.split('.')[1] ?? 0); // which man of a gun's crew he is
    if ((c.job === 'gun' || c.job === 'standby') && g && g.firedAge < EARS_TIME) return 'work1'; // hands to his ears
    switch (c.job) {
      case 'grapple': return beat(0.7) ? 'work2' : 'work1';
      case 'board':
      case 'prize': return 'fight1';
      case 'helm': return 'stand';
      case 'gun': return slot % 2 === 0 ? (beat(0.9) ? 'ram' : 'work2') : (beat(0.55) ? 'work1' : 'work2');
      case 'standby': return slot % 2 === 0 ? 'stand' : 'kneel1';
      case 'pump': {
        const end = (c.x - g.x) * Math.cos(g.turn ?? 0) + (c.y - g.y) * Math.sin(g.turn ?? 0);
        const hv = Math.sin(this.time * CREW.animRate * PUMP_BEAT + g.id * 1.9) * (end < 0 ? -1 : 1);
        return hv > 0 ? 'work1' : 'work2';
      }
      case 'carpenter': return beat(1.6) ? 'kneel2' : 'kneel1';
      case 'swabber':
        if (g?.cutWork) return beat(1.4) ? 'ram' : 'work2'; // an axe at the shrouds
        return beat(1.2) ? 'work2' : 'work1'; // heaving at a gun
      case 'firefighter': // hauling a bucket up her side, flinging it, or, cut off from the water, beating at the flames
        return c.pail?.full ? 'reach' : c.pail?.well ? (beat(1.6) ? 'kneel2' : 'reach') : (beat(1.8) ? 'work2' : 'work1');
      case 'bailer': return beat(0.8) ? 'reach' : 'kneel1'; // scooping a bucket and flinging it over the side
      case 'rigger': return beat(0.55) ? 'work1' : 'work2';
      case 'stoker': return c.bound === 'pile' ? 'kneel1' : c.bound === 'wait' ? 'stand' : 'reach'; // at the pile, idle by the fire, or with his ladle in it
      case 'rower': {
        const st = this.#stroke(ship);
        return st != null && Math.sin(st * Math.PI * 2) > 0 ? 'row' : 'sit';
      }
      case 'surgeon': return g?.care?.drag ? (step ? 'walk2' : 'walk1') : 'kneelBob';
      case 'repel':
      case 'musket': return c.musket > 0 && c.firedAge > 0.45 ? 'load' : 'aim';
      default: return this.#jigging(c, ship) ? 'jig' : 'stand';
    }
  }

  /** Which way a man faces, in her frame: where he's running, toward his work, or (the captain) at the enemy. */
  #facing(c, ship, dt) {
    const key = `${c.team}:${c.id}`; // a boarder is drawn on the enemy's deck too
    let pose = this.poses.get(key);
    const t = c.task;
    const goal = c.goal ?? t;
    const foe = c.fight ? nearest(c, c.fight.sides[c.fight.sides[0].includes(c) ? 1 : 0]) : null;
    let tx = null;
    let ty = null;
    if (c.crossing) {
      tx = c.crossing.look?.x ?? c.crossing.x1;
      ty = c.crossing.look?.y ?? c.crossing.y1;
    } else if (foe) {
      tx = foe.x;
      ty = foe.y;
    } else if (goal && !c.atPost) {
      tx = goal.x;
      ty = goal.y;
    } else if (c.job === 'grapple' && t?.target) {
      tx = c.x;
      ty = c.y + (Math.sign(c.y) || 1) * 5;
      if (Math.abs(c.y) < 1.5) {
        tx = c.x + (Math.sign(c.x) || 1) * 5;
        ty = c.y;
      }
    } else if ((c.job === 'repel' || c.job === 'board') && t?.target) {
      tx = t.target.x;
      ty = t.target.y;
    } else if (c.job === 'helm') {
      tx = c.x + 1;
      ty = c.y;
    } else if (c.captain && c === c.home.board.captain && c.job !== 'rower') {
      if (this.foeAng != null) {
        tx = c.x + Math.cos(this.foeAng);
        ty = c.y + Math.sin(this.foeAng);
      }
    } else if (t?.target && (c.job === 'gun' || c.job === 'standby' || c.job === 'pump' || c.job === 'carpenter')) {
      tx = t.target.x;
      ty = t.target.y;
    } else if (c.job === 'rower') {
      tx = c.x - 1; // at his oar, facing aft
      ty = c.y;
    } else if (c.job === 'rigger' && t?.target) {
      tx = t.target.x;
      ty = 0;
    } else if (c.job === 'surgeon' && t?.target) {
      tx = t.target.x;
      ty = t.target.y;
    } else if ((c.job === 'swabber' || c.job === 'bailer') && t?.target) {
      tx = c.x; // facing outboard: shoulder to her gun, axe at the wreck, or bucket over the side
      ty = c.y + (t.target.cutWork ? t.target.fallSide || 1 : Math.sign(t.target.y) || 1) * 5;
    } else if (c.job === 'firefighter' && c.pail) {
      // Toward the fire with his bucket full, outboard filling it.
      tx = c.pail.full && c.pail.cell ? c.pail.cell.x : c.x;
      ty = c.pail.full && c.pail.cell ? c.pail.cell.y : c.y + (Math.sign(c.y) || 1) * 5;
    } else if (c.job === 'stoker') {
      // Toward the heap, the gun he's come to, or the fire.
      const { at } = t.target;
      const to = c.bound === 'pile' ? at.pile : c.shot === 'hot' && c.gun ? c.gun : at;
      tx = to.x;
      ty = to.y;
    } else if (ship.fort && c.job === 'musket') {
      // Out over the parapet, or a side wall.
      const a = ship.plan.outward(c.x, c.y);
      tx = c.x + Math.cos(a) * 5;
      ty = c.y + Math.sin(a) * 5;
    } else if (c.job === 'musket') {
      tx = c.x;
      ty = c.y + (Math.sign(c.y) || 1) * 5;
    } else if (c.job === 'idle') {
      // Dancing, to us, with a turn to either side now and then; else looking out over the rail, or about him.
      const spell = Math.floor(this.time / GLANCE + hash(c.id, 4, 73));
      const a = this.#jigging(c, ship)
        ? Math.PI / 2 - this.rot + [0, 0, 1, 0, 0, -1][Math.floor(this.#jigStep(c) / JIG.turn) % 6] * (Math.PI / 2)
        : hash(c.id, spell, 74) < 0.4 ? Math.sign(c.y || 1) * (Math.PI / 2) : hash(c.id, spell, 75) * TAU;
      tx = c.x + Math.cos(a);
      ty = c.y + Math.sin(a);
    }
    const want = tx == null || Math.hypot(tx - c.x, ty - c.y) < 0.05 ? (pose?.ang ?? -Math.PI / 2) : Math.atan2(ty - c.y, tx - c.x);
    if (!pose) {
      pose = { ang: want, view: null };
      this.poses.set(key, pose);
    }
    const diff = Math.atan2(Math.sin(want - pose.ang), Math.cos(want - pose.ang));
    pose.ang += diff * Math.min(1, dt * 10 * CREW.animRate);
    return pose.ang;
  }

  /** Marks over her fittings: red crosses over a wrecked pump or a smashed wheel (with a ring as it's rebuilt) or a mast shot away. */
  #marks(ctx, b, at, d, p, dev) {
    const M = marksOf();
    const put = (sp, x, y) => ctx.drawImage(sp.cv, dev(x - Math.floor(sp.w / 2) * p), dev(y - Math.floor(sp.h / 2) * p), dev(sp.w * p), dev(sp.h * p));
    const ring = (x, y, r, frac) => {
      const list = ringPixels(r);
      const n = Math.round(list.length * Math.min(1, frac));
      ctx.fillStyle = R.ink[0];
      for (let k = 0; k < n; k++) ctx.fillRect(dev(x + (list[k][0] - 1) * p), dev(y + (list[k][1] - 1) * p), dev(p * 3), dev(p * 3));
      ctx.fillStyle = R.gold[2];
      for (let k = 0; k < n; k++) ctx.fillRect(dev(x + list[k][0] * p), dev(y + list[k][1] * p), dev(p), dev(p));
    };
    if (d >= 1) {
      for (const pm of b.pumps) {
        if (pm.working) continue;
        const [x, y] = at(pm.x, pm.y);
        put(M.cross, x, y);
        if (pm.repair > 0) ring(x, y, 6, pm.repair);
      }
      if (b.plan.wheel && !b.helm.working) {
        const [x, y] = at(b.helm.x, 0);
        put(M.cross, x, y);
        if (b.helm.repair > 0) ring(x, y, 6, b.helm.repair);
      }
    }
    for (const m of b.masts) {
      if (m.up || (m.bare && b.laidUp)) continue;
      const [x, y] = at(m.x, 0);
      put(M.cross, x, y);
    }
  }

  /**
   * Fights hand to hand, so they catch the eye: sparks where the blades meet
   * above them, each time they clash; and a burst, then a red ring spreading,
   * where a man has just been struck down.
   */
  #bursts(ctx, ship, at, d, p, dev) {
    const M = marksOf();
    const b = ship.board;
    const men = d >= MEN_AT;
    const fights = new Set();
    for (const c of b.onDeck()) if (c.alive && c.fight && !c.gone) fights.add(c.fight);
    for (const f of fights) {
      const all = f.sides.flat();
      if (!all.length) continue;
      let mx = 0;
      let my = 0;
      for (const c of all) {
        mx += c.x;
        my += c.y;
      }
      const [cx, cy] = at(mx / all.length, my / all.length);
      const beat = (this.time * CREW.animRate * 1.6 + all[0].id * 0.37) % 1; // about one clash a second
      let sp;
      let lift = 0;
      if (!men) sp = beat < 0.5 ? M.sparks[1] : M.sparks[0];
      else {
        if (beat > 0.3) continue;
        sp = M.sparks[Math.min(2, Math.floor(beat / 0.1))];
        lift = 10;
      }
      ctx.drawImage(sp.cv, dev(cx - Math.floor(sp.w / 2) * p), dev(cy - Math.floor(sp.h / 2) * p - lift * p), dev(sp.w * p), dev(sp.h * p));
    }
    if (!men) return;
    for (const c of b.casualties) {
      if (c.age > 1.2) continue;
      const [cx, cy] = at(c.x, c.y);
      if (c.age < 0.4) {
        const sp = c.age < 0.15 ? M.sparks[1] : M.burst;
        ctx.drawImage(sp.cv, dev(cx - Math.floor(sp.w / 2) * p), dev(cy - Math.floor(sp.h / 2) * p - 4 * p), dev(sp.w * p), dev(sp.h * p));
      }
      ctx.fillStyle = c.age < 0.6 ? R.red[2] : R.red[1];
      for (const [i, j] of ringPixels(3 + c.age * 6)) if ((i + j) % 2 === 0) ctx.fillRect(dev(cx + i * p), dev(cy + Math.round(j * 0.7) * p), dev(p), dev(p));
    }
  }

  /**
   * Open leaks below the waterline: the sea bursts up through each small
   * round hole in a fountain of drops, white, pale and deep blue, flung up
   * and out and falling away to either side, more and higher the bigger the
   * hole, so a leak shows through any crowd on her deck. Each drop flies a
   * fixed arc on its own cycle, so nothing need be remembered between frames.
   * A smaller hull's is smaller, or it would hide a boat altogether.
   * Drawn upright on the screen, like the men, and over them.
   */
  #fountains(ctx, b, at, unit, p, dev) {
    const cols = [R.white[5], R.sea[5], R.sea[4], R.sea[3], R.white[4]];
    const small = holeScale(b.plan);
    const spread = FOUNT.spread * small;
    const size = 1;
    const step = p * size;
    const sq = (x, y, n, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(dev(x - (n * p) / 2), dev(y - (n * p) / 2), dev(n * p), dev(n * p));
    };
    for (const h of b.holes) {
      if (!h.below || h.patched || h.leak <= 0) continue;
      const [x, y] = at(...holeSpot(b.plan, h));
      const force = Math.min(3, h.leak);
      const high = (FOUNT.rise + FOUNT.perLeak * force) * small;
      const drops = Math.round((FOUNT.drops + FOUNT.dropsPerLeak * force) * small);
      const jet = high * 0.45 * (0.85 + 0.15 * Math.sin(this.time * 11 + h.id * 2.3)) * unit;
      for (let z = 0; z < jet; z += step) {
        const wob = Math.sin(this.time * 15 + h.id + z * 0.2) * step * 0.6;
        sq(x + wob - step / 2, y - z, size, R.sea[4]);
        sq(x + wob + step / 2, y - z, size, z > jet - step * 2 ? R.white[5] : R.sea[5]);
      }
      for (let k = 0; k < drops; k++) {
        const r1 = hash(h.id, k, 1);
        const r2 = hash(h.id, k, 2);
        const r3 = hash(h.id, k, 3);
        const dl = FOUNT.life * (0.75 + 0.5 * r1);
        const q = (this.time / dl + r2) % 1;
        const z = 4 * high * (0.55 + 0.45 * r3) * q * (1 - q);
        const out = (r2 - 0.5) * 2 * spread * q;
        const deep = (r1 - 0.5) * spread * 0.5 * q;
        const col = q > 0.88 ? R.white[5] : cols[(k + (q > 0.5 ? 2 : 0)) % cols.length];
        sq(x + out * unit, y + deep * unit - z * unit, k % 3 ? size : size + 1, col);
      }
    }
  }

  /** The planned end of a move: a faint dashed outline of her hull and her sails (smooth lines, like the rest of the plotting). */
  #ghost(ctx, ship, x, y, rot, s) {
    const T = (u, v) => [u * s, v * s];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    hullPath(ctx, T, ship.plan);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = Math.max(1.2, s * 0.12);
    ctx.setLineDash([Math.max(3, s * 0.5), Math.max(3, s * 0.4)]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    for (const m of ship.board.masts) {
      if (!m.up) continue;
      const { from, to, belly } = sailSpan(ship.plan, m);
      const k = Math.max(0.2, m.cloth) * (m.jury ? JURY.height : 1);
      ctx.beginPath();
      ctx.moveTo(...T(m.x - 0.1, from * k));
      ctx.quadraticCurveTo(...T(m.x - 0.1 + 2.5 * belly, ((from + to) / 2) * k), ...T(m.x - 0.1, to * k));
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** The nearest of `men` to `c`. */
function nearest(c, men) {
  let best = null;
  let bd = Infinity;
  for (const m of men) {
    const d = (m.x - c.x) ** 2 + (m.y - c.y) ** 2;
    if (d < bd) {
      bd = d;
      best = m;
    }
  }
  return best;
}

/** Each plan's lines as points round her, stern to stem along her port side and back along her starboard, in ship-local units. */
const LINE_POINTS = new WeakMap();
function linePoints(plan) {
  let pts = LINE_POINTS.get(plan);
  if (pts) return pts;
  const { stern, stem } = plan.lines;
  const xs = [];
  for (let x = stern; x < stem; x += 0.5) xs.push(x);
  xs.push(stem);
  pts = [...xs.map((x) => [x, -plan.halfWidth(x)]), ...xs.reverse().map((x) => [x, plan.halfWidth(x)])];
  LINE_POINTS.set(plan, pts);
  return pts;
}

/** The hull as drawn for the planned end of a move: her lines, which the outline hulls are tested by (hitbox.js) follows. */
function hullPath(ctx, T, plan) {
  ctx.beginPath();
  linePoints(plan).forEach(([x, y], k) => (k ? ctx.lineTo(...T(x, y)) : ctx.moveTo(...T(x, y))));
  ctx.closePath();
}

