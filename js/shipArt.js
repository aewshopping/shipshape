// How the ships are drawn, the same on the battle map and in the deck plan:
// a bright cut-out cartoon of each ship seen from above (honey-coloured
// planking, bold ink outlines, jolly tars in striped jerseys), with her guns,
// pumps, masts, sails, holes and the water in her hold, and her crew at work.
// The less room a ship has on screen, the less of this is drawn.
//
// A sailor dresses the same whatever his job: his hat, nose and the pattern of
// his jersey are his own, chosen by his number, and its stripes are his ship's
// colour (blue for the Kestrel's men, red for the Gannet's), so the two crews
// can be told apart when they're mixed up together. Only what he's doing
// changes. The captain wears a coat in his ship's colour with gold epaulettes
// and a cocked hat.
//
// Everything here only draws the rules' state; the sizes of guns, pumps and
// masts follow the deck plan in shipboard.js.

import { deckHalfWidth } from './shipboard.js';
import { CREW, GRAPPLE, HELM } from './config.js';

const TAU = Math.PI * 2;
const INK = '#1e140d';

/** Each man's looks, by his number: skin and nose, jersey (ground and stripe) and hat. */
const SKIN = ['#f7cfa6', '#e8b088', '#c98d5e', '#8d5a36', '#f2bf98'];
const NOSE = ['#f3a487', '#e39170', '#bf7448', '#7a4a2c', '#ee9c80'];
/** Jerseys (ground and stripe) and bandanas for each ship's men, and her captain's coat. */
const LOOKS = {
  player: {
    jersey: [['#ffffff', '#2b63d9'], ['#fff4d2', '#2b63d9'], ['#ffffff', '#1f2d6b'], ['#fff4d2', '#3d8ff0'], ['#ffffff', '#3d8ff0']],
    bandana: ['#2b63d9', '#1f2d6b', '#3d8ff0'],
    coat: '#23409a',
  },
  enemy: {
    jersey: [['#ffffff', '#e03b2f'], ['#fff4d2', '#e03b2f'], ['#ffffff', '#8f1d1d'], ['#fff4d2', '#c22a20'], ['#ffffff', '#8f1d1d']],
    bandana: ['#e03b2f', '#8f1d1d', '#c22a20'],
    coat: '#9a2323',
  },
};
const looks = (c) => LOOKS[c.team] ?? LOOKS.player;
const jersey = (c) => (c.captain ? [looks(c).coat, looks(c).coat] : looks(c).jersey[(c.id * 3) % looks(c).jersey.length]);
const HATS = ['cap', 'bobble', 'bandana', 'straw', 'hair', 'tar', 'bobble', 'hair', 'cap'];
const HAIR = ['#2b1a10', '#c2561f', '#6b4423', '#e8c26a'];
/** What a man waiting in the waist gets up to, by his number. */
const IDLE = ['look', 'jig', 'hips', 'stretch', 'look', 'hips', 'jig'];
const GOLD = '#f6c445';
/** Her pennant, in her side's colours. */
const PENNANT = { player: '#3fb6ff', enemy: '#ff5a4e' };
/**
 * Each ship's paint: the Kestrel's blue-striped hull and white canvas, the
 * Black Gannet's red-striped black hull and dark sails.
 */
const PALETTE = {
  player: { stripe: '#2c8fe0', deck: '#eab86e', sail: '#fff8e6', seam: 'rgba(175, 140, 90, 0.6)', trim: '#2c8fe0' },
  enemy: { stripe: '#d8352b', deck: '#d6a462', sail: '#4a4852', seam: 'rgba(20, 18, 24, 0.6)', trim: '#d8352b' },
};

const FLASH_TIME = 0.25;   // seconds a muzzle flash lasts
const SMOKE_TIME = 1.6;    // seconds a gun's smoke hangs about after she fires
const EARS_TIME = 0.7;     // seconds a gun crew hold their ears after their gun goes off
const SWORD_TIME = 1.6;    // seconds the captain waves his sword after one of her guns fires
/** The ship's wheel as it stands on deck, in figure units: its radius and the height of its hub. */
const WHEEL = { r: 0.42, h: 0.64 };
/** How far the wheel is put over for each radian a second she's turning. */
const WHEEL_TURNS = 6;

/** A smooth 0-1-0 pulse with a period of 1. */
const pulse = (t) => 0.5 - 0.5 * Math.cos(t * TAU);

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.5, r), 0, TAU);
}

function ellipse(ctx, x, y, rx, ry, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), rot, 0, TAU);
}

/** Fill the current path and give it the bold ink edge of a cut-out. */
function inked(ctx, fill, lw) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.stroke();
}

/** A stroke with an ink edge (a spar, a rope, an arm): the ink drawn first and wider. */
function inkLine(ctx, pts, color, width, lw) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = width + lw * 2;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** A cartoon burst: a spiky star of `n` points between radii r0 and r1. */
/** The nearest of some men to him. */
function nearest(c, men) {
  let best = null;
  let d = Infinity;
  for (const m of men) {
    const e = (m.x - c.x) ** 2 + (m.y - c.y) ** 2;
    if (e < d) { d = e; best = m; }
  }
  return best;
}

function starPath(ctx, x, y, r0, r1, n, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r0 : r1;
    const a = rot + (i * Math.PI) / n;
    if (i) ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    else ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

/** Strokes of a pump's brake, in radians a second (a stroke a little under a second). */
const PUMP_BEAT = 7;
/** Blood: a dead man's pool, and the splashes round it. */
const BLOOD = '#c8101a';
const BLOOD_DARK = '#7a0610';

/** A red cross over something wrecked (a gun, a pump, a mast). */
function crossOut(ctx, x, y, r) {
  ctx.lineCap = 'round';
  const w = Math.min(2.8, Math.max(1, r * 0.6));
  for (const [col, wid] of [[INK, w * 1.8], ['#ff5a4e', w]]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = wid;
    ctx.beginPath();
    ctx.moveTo(x - r, y - r);
    ctx.lineTo(x + r, y + r);
    ctx.moveTo(x + r, y - r);
    ctx.lineTo(x - r, y + r);
    ctx.stroke();
  }
}

/**
 * A gun going off, drawn in a frame whose origin is the muzzle and whose +x
 * points out of it: a spiky flash that blooms and dies, then fat white puffs
 * of smoke rolling away.
 */
function gunFiring(ctx, size, age) {
  if (age > SMOKE_TIME) return;
  for (let k = 0; k < 3; k++) {
    const grow = Math.min(1, (age + k * 0.1) / SMOKE_TIME);
    const a = 0.85 * (1 - grow) * Math.min(1, age / 0.05 + 0.3);
    circle(ctx, size * (0.5 + grow * (k + 1) * 1.1), size * (k - 1) * grow * 0.7, size * (0.4 + grow * 0.8));
    ctx.fillStyle = `rgba(252, 250, 242, ${a})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(110, 115, 135, ${a})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  if (age < FLASH_TIME) {
    const t = age / FLASH_TIME;
    const r = size * (0.8 + t);
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha = alpha * (1 - t * t);
    starPath(ctx, r * 0.7, 0, r * 0.55, r * 1.25, 7, t * 2);
    ctx.fillStyle = '#ffd23a';
    ctx.fill();
    ctx.strokeStyle = '#ff6a00';
    ctx.lineWidth = 2;
    ctx.stroke();
    circle(ctx, r * 0.6, 0, r * 0.4);
    ctx.fillStyle = '#fffbe0';
    ctx.fill();
    ctx.globalAlpha = alpha;
  }
}

/** The hull as drawn, in ship-local units: near enough the outline hits are traced against (hitbox.js). */
function hullPath(ctx, T) {
  const p = (x, y) => T(x, y);
  ctx.beginPath();
  ctx.moveTo(...p(-16, -4.6));
  ctx.lineTo(...p(-14.5, -5.4));
  ctx.bezierCurveTo(...p(-6, -6), ...p(4, -6), ...p(9, -4.6));
  ctx.quadraticCurveTo(...p(14, -2.6), ...p(17.5, 0));
  ctx.quadraticCurveTo(...p(14, 2.6), ...p(9, 4.6));
  ctx.bezierCurveTo(...p(4, 6), ...p(-6, 6), ...p(-14.5, 5.4));
  ctx.lineTo(...p(-16, 4.6));
  ctx.closePath();
}

/**
 * A man's hat (or his hair), seen from the front and a little above, on a head
 * of radius `r` centred at (x, y). `fx`, `fy` is the way his face is turned on
 * screen. `part` is 'back' for whatever hangs behind his head (ribbons,
 * knots, a pigtail), drawn before the head when he faces us, or 'top' for the
 * hat itself. The captain's is a gold-laced cocked hat with a plume.
 */
function drawHat(ctx, c, x, y, r, fx, fy, lw, part) {
  const style = c.captain ? 'captain' : HATS[c.id % HATS.length];
  if (part === 'back') {
    // Whatever trails behind him hangs from the back of his head.
    const bx = x - fx * r * 0.75;
    const by = y - fy * r * 0.3;
    switch (style) {
      case 'cap':
        inkLine(ctx, [bx - r * 0.12, by - r * 0.45, bx - fx * r * 0.5 - r * 0.2, by + r * 0.35], '#1f2d6b', r * 0.16, lw * 0.5);
        inkLine(ctx, [bx + r * 0.12, by - r * 0.45, bx - fx * r * 0.5 + r * 0.15, by + r * 0.4], '#1f2d6b', r * 0.16, lw * 0.5);
        break;
      case 'tar':
        inkLine(ctx, [bx, by - r * 0.6, bx - fx * r * 0.7, by + r * 0.4], '#ffffff', r * 0.17, lw * 0.5);
        break;
      case 'bandana': {
        const col = looks(c).bandana[c.id % looks(c).bandana.length];
        for (const e of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(bx, by - r * 0.35);
          ctx.lineTo(bx - fx * r * 0.55 + e * r * 0.35, by + r * 0.25);
          ctx.lineTo(bx - fx * r * 0.3 + e * r * 0.1, by + r * 0.3);
          ctx.closePath();
          inked(ctx, col, lw * 0.7);
        }
        break;
      }
      case 'hair': {
        const hair = HAIR[c.id % HAIR.length];
        inkLine(ctx, [bx, by, bx - fx * r * 0.35, by + r * 0.9], hair, r * 0.3, lw * 0.5);
        circle(ctx, bx - fx * r * 0.3, by + r * 0.75, r * 0.16);
        inked(ctx, '#e03b2f', lw * 0.5);
        break;
      }
      default:
        break;
    }
    return;
  }
  switch (style) {
    case 'captain': {
      // A plume curling over the crown, then the cocked hat itself, gold-edged.
      inkLine(ctx, [x - r * 0.1, y - r * 1.3, x - r * 0.8, y - r * 1.75, x - r * 1.35, y - r * 1.2], '#ffffff', r * 0.3, lw * 0.6);
      ctx.beginPath();
      ctx.moveTo(x - r * 1.55, y - r * 1.0);
      ctx.quadraticCurveTo(x + fx * r * 0.3, y - r * 0.15, x + r * 1.55, y - r * 1.0);
      ctx.quadraticCurveTo(x + r * 0.9, y - r * 1.25, x + r * 0.55, y - r * 1.65);
      ctx.quadraticCurveTo(x, y - r * 1.95, x - r * 0.55, y - r * 1.65);
      ctx.quadraticCurveTo(x - r * 0.9, y - r * 1.25, x - r * 1.55, y - r * 1.0);
      ctx.closePath();
      inked(ctx, '#17161d', lw);
      ctx.beginPath();
      ctx.moveTo(x - r * 1.45, y - r * 1.0);
      ctx.quadraticCurveTo(x + fx * r * 0.3, y - r * 0.28, x + r * 1.45, y - r * 1.0);
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = Math.max(1.2, r * 0.14);
      ctx.stroke();
      if (fy > -0.3) {
        circle(ctx, x + fx * r * 0.55, y - r * 0.95, r * 0.24);
        inked(ctx, '#e03b2f', lw * 0.6);
        circle(ctx, x + fx * r * 0.55, y - r * 0.95, r * 0.1);
        ctx.fillStyle = GOLD;
        ctx.fill();
      }
      break;
    }
    case 'cap': // a white sailor's cap with a blue band
      ellipse(ctx, x, y - r * 0.85, r * 1.1, r * 0.45);
      inked(ctx, '#fbfbf6', lw);
      ctx.beginPath();
      ctx.rect(x - r * 0.95, y - r * 0.85, r * 1.9, r * 0.32);
      inked(ctx, '#1f2d6b', lw * 0.7);
      break;
    case 'bobble': { // a knitted cap with a bobble on top
      ctx.beginPath();
      ctx.arc(x, y - r * 0.1, r * 1.04, Math.PI * 1.02, Math.PI * 1.98);
      ctx.closePath();
      inked(ctx, '#e03b2f', lw);
      ctx.beginPath();
      ctx.rect(x - r * 1.04, y - r * 0.38, r * 2.08, r * 0.32);
      inked(ctx, '#ffffff', lw * 0.7);
      circle(ctx, x, y - r * 1.2, r * 0.3);
      inked(ctx, '#ffffff', lw * 0.7);
      break;
    }
    case 'bandana': { // a spotted kerchief
      ctx.beginPath();
      ctx.arc(x, y - r * 0.05, r * 1.05, Math.PI * 1.02, Math.PI * 1.98);
      ctx.closePath();
      inked(ctx, looks(c).bandana[c.id % looks(c).bandana.length], lw);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      for (const [dx, dy] of [[-0.5, -0.4], [0.05, -0.75], [0.55, -0.35]]) {
        circle(ctx, x + dx * r, y + dy * r, r * 0.13);
        ctx.fill();
      }
      break;
    }
    case 'straw': // a broad-brimmed straw hat
      ellipse(ctx, x, y - r * 0.75, r * 1.7, r * 0.45);
      inked(ctx, '#f4d06f', lw);
      ctx.beginPath();
      ctx.moveTo(x - r * 0.8, y - r * 0.8);
      ctx.lineTo(x - r * 0.7, y - r * 1.5);
      ctx.quadraticCurveTo(x, y - r * 1.75, x + r * 0.7, y - r * 1.5);
      ctx.lineTo(x + r * 0.8, y - r * 0.8);
      ctx.closePath();
      inked(ctx, '#e9bd4d', lw);
      ctx.beginPath();
      ctx.rect(x - r * 0.78, y - r * 1.05, r * 1.56, r * 0.25);
      inked(ctx, '#2b63d9', lw * 0.6);
      break;
    case 'tar': // a tarred, low-crowned round hat
      ellipse(ctx, x, y - r * 0.8, r * 1.35, r * 0.35);
      inked(ctx, '#2b2b33', lw);
      ctx.beginPath();
      ctx.moveTo(x - r * 0.8, y - r * 0.85);
      ctx.lineTo(x - r * 0.75, y - r * 1.45);
      ctx.lineTo(x + r * 0.75, y - r * 1.45);
      ctx.lineTo(x + r * 0.8, y - r * 0.85);
      ctx.closePath();
      inked(ctx, '#2b2b33', lw);
      ctx.beginPath();
      ctx.rect(x - r * 0.78, y - r * 1.05, r * 1.56, r * 0.2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      break;
    default: { // bare-headed: a fringe of hair, or the back of his head
      const hair = HAIR[c.id % HAIR.length];
      ctx.save();
      circle(ctx, x, y, r);
      ctx.clip();
      if (fy < -0.3) {
        circle(ctx, x, y, r);
      } else {
        ctx.beginPath();
        ctx.ellipse(x - fx * r * 0.35, y - r * 0.55, r * 1.05, r * 0.7, 0, 0, TAU);
      }
      ctx.fillStyle = hair;
      ctx.fill();
      ctx.restore();
      circle(ctx, x, y, r);
      ctx.strokeStyle = INK;
      ctx.lineWidth = lw;
      ctx.stroke();
      break;
    }
  }
}


/**
 * Draws one ship. Keep one per ship: it remembers which way each of her men
 * is facing, so they turn smoothly from frame to frame.
 */
export class ShipArt {
  constructor() {
    this.poses = new Map(); // which way each man is facing, eased from frame to frame
    this.ctx = null;        // the canvas being drawn on, this frame
    this.dt = 0;            // seconds since the last frame
    this.s = 10;            // pixels per deck unit, this frame
    this.lw = 1.5;          // ink outline width, this frame
    this.k = 12;            // pixels per figure unit (a deck unit, scaled up a little), this frame
    this.rot = 0;           // how far the ship is turned on screen
    this.foeAng = null;     // which way the enemy bears, in the ship's frame
    this.wheel = 0;         // how far her wheel is put over (radians)
  }

  /**
   * Draw `ship` with her middle at (x, y) on the canvas, turned `rot` radians
   * (0: bow to the right, port at the top), at `s` pixels to a deck unit.
   * `figureMin` keeps the crew at least that many pixels to a unit (the deck
   * plan); `wake` draws the wake as lines (the deck plan, where the sea
   * doesn't move); `ghost` draws only her outline and sails, pale (the
   * planned end of a move). `sink` (0 to 1) shows her going down.
   */
  draw(ctx, ship, { x, y, rot = 0, s, time, dt = 0, figureMin = 0, wake = false, ghost = false, sink = 0 }) {
    const b = ship.board;
    this.ctx = ctx;
    this.dt = dt;
    this.time = time;
    this.s = s;
    this.s = s;
    this.rot = rot;
    const lw = (this.lw = Math.max(1.2, s * 0.13)); // the ink outline
    const T = (u, v) => [u * s, v * s];
    const R = (u) => Math.max(1, u * s);
    const foe = ship.foe;
    this.foeAng = foe && foe.alive ? Math.atan2(foe.y - ship.y, foe.x - ship.x) - ship.heading : null;
    this.pal = PALETTE[ship.team] ?? PALETTE.player;
    // Figure scale: pixels per deck unit, a little larger than life so they read.
    this.k = Math.max(s * 1.45, figureMin);
    // The wheel follows her rudder; with no hand on it, it stays where it was left.
    if (b.helmed) {
      const want = Math.max(-2.5, Math.min(2.5, ship.turnRate * WHEEL_TURNS));
      this.wheel += (want - this.wheel) * Math.min(1, dt * 4);
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    if (ghost) {
      this.#ghost(ctx, ship, T, R, lw);
      ctx.restore();
      return;
    }
    if (sink > 0) ctx.globalAlpha = Math.max(0, 1 - sink);
    const fine = s >= 2; // enough room for the fittings: planks, pumps, the wheel
    this.#hull(ctx, ship, time, T, s, lw, { fine, wake });
    this.#holes(ctx, b, time, T, R, lw);
    if (fine) this.#pumps(ctx, b, T, R, lw);
    this.#masts(ctx, ship, time, T, R, lw);
    this.#guns(ctx, b, T, R, lw);

    // Shot through the ship: a fading streak along each ball's path
    // (a thin one for a musket ball).
    if (s >= 3) {
      ctx.save();
      // On the deck plan, across her and a little way over the side; on the map, her hull only.
      if (figureMin > 0) {
        ctx.beginPath();
        ctx.rect(...T(-19, -9), 38 * s, 18 * s);
      } else hullPath(ctx, T);
      ctx.clip();
      for (const t of b.traces) {
        const a = Math.max(0, 1 - t.age / 4);
        ctx.strokeStyle = t.musket ? `rgba(255, 240, 220, ${a * 0.8})`
          : t.grape ? `rgba(255, 150, 90, ${a * 0.75})`
          : t.below ? `rgba(120, 210, 255, ${a})` : `rgba(255, 120, 60, ${a})`;
        ctx.lineWidth = t.musket || t.grape ? 1.3 : Math.max(2, s * 0.22);
        ctx.beginPath();
        ctx.moveTo(...T(t.x0, t.y0));
        ctx.lineTo(...T(t.x1, t.y1));
        ctx.stroke();
      }
      ctx.restore();
    }

    // Her crew. With room enough, each man as a little figure at his work: the
    // fallen lying where they dropped, then the living, drawn from the top of
    // the screen down so nearer men stand in front. With less room, a dot each.
    // The wheel stands among them, so it's sorted in with the men.
    // Everyone on her deck: her own hands, and any enemy who has boarded her, in his own ship's colours.
    const people = b.onDeck();
    const k = this.k;
    if (k >= 6.5) {
      for (const c of people) if (!c.alive) this.#drawFallen(ctx, T(c.x, c.y), c, time);
      const sn = Math.sin(rot);
      const cs = Math.cos(rot);
      const wheel = { wheel: true, x: HELM.x, y: 0 };
      const standing = [...people.filter((c) => c.alive), wheel].sort((p, q) => (p.x * sn + p.y * cs) - (q.x * sn + q.y * cs));
      for (const c of standing) {
        if (c.wheel) this.#drawWheel(ctx, T(c.x, c.y));
        else this.#drawHand(ctx, T(c.x, c.y), c, ship, time);
      }
      this.#clashes(ctx, people, T, time, k, lw, s);
      // A cartoon burst, then a red ring, where a man has just been hit.
      for (const d of b.casualties) {
        if (d.age > 1.2) continue;
        const [cx, cy] = T(d.x, d.y);
        if (d.age < 0.4) {
          const t = d.age / 0.4;
          starPath(ctx, cx, cy, k * (0.25 + t * 0.3), k * (0.5 + t * 0.6), 8, t);
          ctx.globalAlpha = (1 - t) * (1 - sink);
          inked(ctx, '#ffe14d', lw);
          ctx.globalAlpha = 1 - sink;
        }
        ctx.strokeStyle = `rgba(255, 60, 50, ${1 - d.age / 1.2})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, k * (0.5 + d.age * 0.6), 0, TAU);
        ctx.stroke();
      }
    } else if (s >= 2.2) {
      for (const c of people) {
        if (c.alive) continue;
        // A splash of blood, not a dot, so he isn't taken for a man still standing.
        starPath(ctx, ...T(c.x, c.y), s * 0.3, s * 0.7, 7, c.id);
        ctx.fillStyle = BLOOD;
        ctx.fill();
      }
      for (const c of people) {
        if (!c.alive) continue;
        circle(ctx, ...T(c.x, c.y), s * 0.35);
        ctx.fillStyle = jersey(c)[1];
        ctx.fill();
      }
      this.#clashes(ctx, people, T, time, 0, lw, s);
    }
    this.#fountains(ctx, b, time, T, R, lw);
    // Going down: the sea closes over her.
    if (sink > 0) {
      ctx.globalAlpha = 1;
      hullPath(ctx, T);
      ctx.fillStyle = `rgba(31, 127, 191, ${Math.min(1, sink * 1.3)})`;
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Fights hand to hand, so they catch the eye: with the men drawn as figures,
   * sparks where the blades meet above them, each time they clash; with the
   * men as dots, a gold star over each fight, beating.
   */
  #clashes(ctx, people, T, time, k, lw, s) {
    const fights = new Set();
    for (const c of people) if (c.alive && c.fight) fights.add(c.fight);
    for (const f of fights) {
      const men = f.sides.flat();
      if (!men.length) continue;
      let x = 0;
      let y = 0;
      for (const c of men) {
        x += c.x;
        y += c.y;
      }
      const [cx, cy] = T(x / men.length, y / men.length);
      const beat = (time * CREW.animRate * 1.6 + men[0].id * 0.37) % 1; // about one clash a second
      if (k) {
        if (beat > 0.3) continue;
        const t = beat / 0.3;
        starPath(ctx, cx, cy - k * 1.1, k * (0.15 + t * 0.2), k * (0.45 + t * 0.55), 7, men[0].id + t);
        ctx.globalAlpha = 1 - t * t;
        inked(ctx, '#ffe14d', lw);
        starPath(ctx, cx, cy - k * 1.1, k * 0.06, k * (0.2 + t * 0.25), 7, men[0].id + t + 0.4);
        ctx.fillStyle = '#fffbe8';
        ctx.fill();
        ctx.globalAlpha = 1;
      } else {
        const r = Math.max(4, s * 1.5) * (0.9 + 0.25 * Math.sin(beat * TAU));
        starPath(ctx, cx, cy, r * 0.45, r, 5, -Math.PI / 2);
        inked(ctx, GOLD, Math.max(1, lw * 0.6));
      }
    }
  }

  /** The planned end of a move: a pale outline of her hull and sails. */
  #ghost(ctx, ship, T, R, lw) {
    hullPath(ctx, T);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = Math.max(1.5, lw * 1.2);
    ctx.stroke();
    for (const m of ship.board.masts) {
      if (!m.up) continue;
      const half = m.yard * Math.max(0.2, m.cloth) * 0.95;
      ctx.beginPath();
      ctx.moveTo(...T(m.x - 0.1, -half));
      ctx.quadraticCurveTo(...T(m.x - 0.1 + 2.5, 0), ...T(m.x - 0.1, half));
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fill();
      ctx.stroke();
    }
  }

  /** Her hull and deck: planking, raised quarterdeck and forecastle, bulwarks and painted rails. */
  #hull(ctx, ship, time, T, s, lw, { fine, wake }) {
    const b = ship.board;
    // Foam where she meets the sea, and her wake astern: more of both the faster she goes.
    const way = Math.min(1, Math.max(0, ship.speed) / 20);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    hullPath(ctx, T);
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.35 + 0.35 * way})`;
    ctx.lineWidth = s * (0.5 + 0.7 * way);
    ctx.stroke();
    if (wake) {
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.2 + 0.4 * way})`;
      ctx.lineWidth = s * 0.35;
      for (const e of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(...T(-15.8, e * 4.7));
        ctx.quadraticCurveTo(...T(-18.2, e * (5 + way)), ...T(-21, e * (5.4 + way * 2.4)));
        ctx.stroke();
      }
    }

    // Bowsprit and jib-boom out over the bow (their heels under the forecastle).
    inkLine(ctx, [...T(14, 0), ...T(18.6, 0)], '#a8692e', s * 0.55, lw * 0.7);
    inkLine(ctx, [...T(18, 0), ...T(19.6, 0)], '#a8692e', s * 0.3, lw * 0.6);

    // Her shadow on the water.
    ctx.save();
    ctx.rotate(-this.rot); // the sun is in the same place whichever way she heads
    ctx.translate(Math.max(2, s * 0.35), Math.max(2.5, s * 0.45));
    ctx.rotate(this.rot);
    hullPath(ctx, T);
    ctx.fillStyle = 'rgba(0, 30, 70, 0.35)';
    ctx.fill();
    ctx.restore();

    // Her painted side, just showing below the rail.
    hullPath(ctx, T);
    ctx.strokeStyle = this.pal.stripe;
    ctx.lineWidth = Math.max(2, s * 0.5);
    ctx.stroke();

    // The deck: honey-coloured planks with their butt ends staggered.
    hullPath(ctx, T);
    ctx.fillStyle = this.pal.deck;
    ctx.fill();
    ctx.save();
    hullPath(ctx, T);
    ctx.clip();
    if (fine) this.#fittings(ctx, T, s, lw);

    // Water in the hold shows through as the deck darkens and floods.
    const flood = b.floodFrac;
    if (flood > 0.005) {
      ctx.fillStyle = `rgba(30, 120, 220, ${0.12 + flood * 0.6})`;
      ctx.fillRect(...T(-18, -7), 37 * s, 14 * s);
      if (fine) {
        ctx.strokeStyle = `rgba(190, 235, 255, ${0.15 + flood * 0.35})`;
        ctx.lineWidth = 1.5;
        for (let k = 0; k < 4; k++) {
          const y = -4.5 + k * 3;
          ctx.beginPath();
          for (let x = -17; x <= 18; x += 1) {
            const yy = y + Math.sin(x * 0.7 + time * 2 + k) * 0.35;
            const [px, py] = T(x, yy);
            if (x === -17) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      }
    }
    // Bulwarks round her edge (only the inside half of each stroke shows).
    hullPath(ctx, T);
    ctx.strokeStyle = '#6e3c17';
    ctx.lineWidth = s * 1.05;
    ctx.stroke();
    ctx.strokeStyle = '#a2602b';
    ctx.lineWidth = s * 0.75;
    ctx.stroke();
    ctx.restore();
    this.#rails(ctx, time, T, s, lw, fine);
  }

  /** Planking, the raised quarterdeck and forecastle and the main hatch: drawn inside the hull. */
  #fittings(ctx, T, s, lw) {
    ctx.strokeStyle = 'rgba(125, 72, 25, 0.38)';
    ctx.lineWidth = Math.max(1, s * 0.07);
    ctx.beginPath();
    let row = 0;
    for (let y = -6.3; y <= 6.3; y += 0.9, row++) {
      ctx.moveTo(...T(-17, y));
      ctx.lineTo(...T(18, y));
      for (let x = -16 + ((row * 2.3) % 6); x < 18; x += 6) {
        ctx.moveTo(...T(x, y));
        ctx.lineTo(...T(x, y + 0.9));
      }
    }
    ctx.stroke();

    // The quarterdeck aft and the forecastle forward stand a step above the
    // waist: paler boards, a shadow at each break, a rail with a ladder down.
    ctx.fillStyle = 'rgba(255, 238, 195, 0.38)';
    ctx.fillRect(...T(-17, -7), 9 * s, 14 * s);
    ctx.fillRect(...T(9.5, -7), 9 * s, 14 * s);
    ctx.fillStyle = 'rgba(90, 45, 10, 0.28)';
    ctx.fillRect(...T(-8, -7), 0.4 * s, 14 * s);
    ctx.fillRect(...T(9.1, -7), 0.4 * s, 14 * s);
    for (const bx of [-8, 9.5]) {
      const hw = deckHalfWidth(bx) - 0.4;
      for (const e of [-1, 1]) inkLine(ctx, [...T(bx, e * 1.1), ...T(bx, e * hw)], '#c27d3c', s * 0.16, lw * 0.5);
      // The ladder between.
      ctx.strokeStyle = 'rgba(90, 45, 10, 0.7)';
      ctx.lineWidth = Math.max(1, s * 0.1);
      ctx.beginPath();
      for (let y = -0.8; y <= 0.81; y += 0.4) {
        ctx.moveTo(...T(bx - 0.45, y));
        ctx.lineTo(...T(bx + 0.45, y));
      }
      ctx.stroke();
    }

    // The main hatch, with its grating.
    const [gx, gy] = T(2.4, -1.2);
    ctx.beginPath();
    ctx.rect(gx, gy, 2.6 * s, 2.4 * s);
    inked(ctx, '#7a4a22', lw * 0.8);
    ctx.strokeStyle = '#c99058';
    ctx.lineWidth = Math.max(1, s * 0.1);
    ctx.beginPath();
    for (let u = 0.4; u < 2.6; u += 0.45) {
      ctx.moveTo(gx + u * s, gy + 0.15 * s);
      ctx.lineTo(gx + u * s, gy + 2.25 * s);
    }
    for (let u = 0.4; u < 2.4; u += 0.45) {
      ctx.moveTo(gx + 0.15 * s, gy + u * s);
      ctx.lineTo(gx + 2.45 * s, gy + u * s);
    }
    ctx.stroke();

  }

  /** Her painted rails, the ink of her outline, then the wheel and the stern lantern. */
  #rails(ctx, time, T, s, lw, fine) {

    // Rail caps: red to port, green to starboard, like the fire buttons.
    for (const [col, y0] of [['#ff5d55', -8], ['#35d982', 0]]) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(...T(-18, y0), 40 * s, 8 * s);
      ctx.clip();
      hullPath(ctx, T);
      ctx.clip();
      hullPath(ctx, T);
      ctx.strokeStyle = col;
      ctx.lineWidth = s * 0.45;
      ctx.stroke();
      ctx.restore();
    }
    hullPath(ctx, T);
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw * 1.4;
    ctx.stroke();
    if (!fine) return;

    // The wheel (seen from above when the men are too small to draw; close to,
    // it stands up among them), and the stern lantern glowing above her taffrail.
    const [wx, wy] = T(HELM.x, 0);
    if (this.k < 6.5) this.#wheelFromAbove(ctx, wx, wy, s, lw);
    const [lx, ly] = T(-16.75, 0);
    const flicker = 0.85 + 0.15 * Math.sin(time * 9) * Math.sin(time * 5.3);
    const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, 1.4 * s);
    glow.addColorStop(0, `rgba(255, 220, 120, ${0.55 * flicker})`);
    glow.addColorStop(1, 'rgba(255, 220, 120, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - 1.4 * s, ly - 1.4 * s, 2.8 * s, 2.8 * s);
    circle(ctx, lx, ly, 0.38 * s);
    inked(ctx, GOLD, lw * 0.8);
    circle(ctx, lx - 0.1 * s, ly - 0.1 * s, 0.12 * s);
    ctx.fillStyle = '#fffbe0';
    ctx.fill();
  }

  /** Holes: splintered shot holes above water; below it, open leaks spurt, patched ones are boarded over. */
  #holes(ctx, b, time, T, R, lw) {
    for (const hole of b.holes) {
      const [x, y] = T(hole.x, hole.y);
      const r = R(hole.size * 0.75);
      const rot = hole.id * 1.7;
      if (!hole.below) {
        starPath(ctx, x, y, Math.max(1.5, r * 0.35), Math.max(2.5, r * 0.7), 6, rot);
        inked(ctx, '#3a2414', lw * 0.6);
      } else if (hole.patched) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((hole.id % 5) * 0.15 - 0.3);
        ctx.beginPath();
        ctx.rect(-r, -r * 0.65, r * 2, r * 1.3);
        inked(ctx, '#d29554', lw * 0.8);
        ctx.fillStyle = INK;
        for (const [nx, ny] of [[-0.75, -0.4], [0.75, -0.4], [-0.75, 0.4], [0.75, 0.4]]) {
          circle(ctx, nx * r, ny * r, Math.max(0.8, r * 0.08));
          ctx.fill();
        }
        ctx.restore();
      } else {
        starPath(ctx, x, y, r * 0.75, r * 1.05, 7, rot);
        inked(ctx, '#06304a', lw * 0.8);
        const ph = (time * 1.4 + hole.id * 0.37) % 1;
        ctx.strokeStyle = `rgba(130, 225, 255, ${1 - ph})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, r + ph * R(1.6), 0, TAU);
        ctx.stroke();
        // Water spurting up through her.
        for (let j = 0; j < 3; j++) {
          const q = (time * 2.2 + j / 3 + hole.id * 0.21) % 1;
          const a = rot + j * 2.1;
          circle(ctx, x + Math.cos(a) * r * q * 1.4, y + Math.sin(a) * r * q * 1.4, Math.max(1, r * 0.28 * (1 - q)));
          ctx.fillStyle = `rgba(160, 230, 255, ${1 - q})`;
          ctx.fill();
        }
      }
    }
  }

  /**
   * Open leaks below the waterline: the sea fountains up through each, higher
   * for a bigger hole, rising and falling in gouts and throwing off drops.
   * Drawn upright on the screen, like the men, and over them.
   */
  #fountains(ctx, b, time, T, R, lw) {
    for (const hole of b.holes) {
      if (!hole.below || hole.patched || hole.leak <= 0) continue;
      const [x, y] = T(hole.x, hole.y);
      const r = R(hole.size * 0.75);
      const surge = 0.75 + 0.25 * Math.sin(time * 9 + hole.id * 2.3);
      const h = R(0.9 + Math.min(3, hole.leak) * 0.45) * surge;
      const w = Math.max(1.2, r * 0.32);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-this.rot);
      // The jet: a wobbling column, wider at the foot, with a frothy head.
      const wob = Math.sin(time * 13 + hole.id) * w * 0.35;
      ctx.beginPath();
      ctx.moveTo(-w, 0);
      ctx.quadraticCurveTo(-w * 0.5 + wob, -h * 0.5, -w * 0.45 + wob, -h);
      ctx.lineTo(w * 0.45 + wob, -h);
      ctx.quadraticCurveTo(w * 0.5 + wob, -h * 0.5, w, 0);
      ctx.closePath();
      inked(ctx, 'rgba(170, 232, 255, 0.92)', lw * 0.5);
      circle(ctx, wob, -h, w * 0.85);
      inked(ctx, '#f2fcff', lw * 0.5);
      // Drops thrown off the head, falling to either side.
      for (let j = 0; j < 6; j++) {
        const q = (time * 1.6 + j / 6 + hole.id * 0.17) % 1;
        const e = j % 2 ? 1 : -1;
        const dx = wob + e * (0.4 + (j % 3) * 0.35) * h * 0.55 * q;
        const dy = -h + h * 1.1 * q * q - h * 0.35 * q;
        circle(ctx, dx, dy, Math.max(0.9, w * 0.45 * (1 - q * 0.6)));
        ctx.fillStyle = `rgba(190, 240, 255, ${1 - q})`;
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /**
   * Where a manned pump's brake is in its stroke, -1 to 1. It keeps time with
   * the clock rather than the sim, so the men heave on while the captains plan.
   */
  #pumpBeat(pump) {
    return Math.sin(this.time * CREW.animRate * PUMP_BEAT + pump.id * 1.9);
  }

  /**
   * Pumps: a wooden barrel with a brass cap and a brake across it whose ends
   * rise and fall as the men heave, drops of water flying while it's worked.
   * A wrecked one is crossed out until the carpenters rebuild it.
   */
  #pumps(ctx, b, T, R, lw) {
    for (const p of b.pumps) {
      const [x, y] = T(p.x, p.y);
      const r = R(0.6);
      if (!p.working) {
        starPath(ctx, x, y, r * 0.6, r * 1.1, 6, p.id);
        inked(ctx, '#8d8070', lw);
        if (p.repair > 0) {
          // Carpenters at work: a ring fills as the pump is rebuilt.
          ctx.strokeStyle = '#ffe066';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(x, y, r * 1.7, -Math.PI / 2, -Math.PI / 2 + p.repair * TAU);
          ctx.stroke();
        }
        crossOut(ctx, x, y, r * 1.1);
        continue;
      }
      const rock = p.crew ? this.#pumpBeat(p) : 0;
      inkLine(ctx, [x - R(0.5), y, x + R(0.5), y], '#b5793a', R(0.2), lw * 0.6);
      for (const e of [-1, 1]) {
        circle(ctx, x + e * R(0.5), y, R(0.15) * (1 + 0.4 * e * rock));
        inked(ctx, '#b5793a', lw * 0.6);
      }
      circle(ctx, x, y, r);
      inked(ctx, '#8a5a2b', lw);
      circle(ctx, x, y, r * 0.5);
      inked(ctx, '#f0c24b', lw * 0.7);
      if (p.crew) {
        for (let j = 0; j < 4; j++) {
          const q = (this.time * CREW.animRate * PUMP_BEAT / TAU + p.id * 0.3 + j / 4) % 1;
          const a = j * (Math.PI / 2) + 0.6;
          circle(ctx, x + Math.cos(a) * r * (0.7 + q * 1.3), y + Math.sin(a) * r * (0.7 + q * 1.3), R(0.13) * (1 - q));
          ctx.fillStyle = `rgba(150, 225, 255, ${1 - q})`;
          ctx.fill();
        }
      }
    }
  }

  /**
   * Masts, yards and sails: each sail bellies out forward from its yard,
   * shorter as it's shot away. A fallen mast lies over the side until it's
   * cut away, then leaves a stump. Her pennant streams aft from the mainmast.
   */
  #masts(ctx, ship, time, T, R, lw) {
    const b = ship.board;
    for (const m of b.masts) {
      const [x, y] = T(m.x, 0);
      if (!m.up) {
        if (m.fallAge < 8) inkLine(ctx, [x, y, ...T(m.x + 2, m.fallSide * 7.2)], '#a8692e', R(0.55), lw * 0.7);
        const r = R(0.62);
        circle(ctx, x, y, r);
        inked(ctx, '#6e3c17', lw);
        crossOut(ctx, x, y, r);
        continue;
      }
      inkLine(ctx, [...T(m.x - 0.25, -m.yard), ...T(m.x - 0.25, m.yard)], '#9a5a27', R(0.3), lw * 0.7);
      const half = m.yard * m.cloth * 0.95;
      if (half > 0.2) {
        // Seen from far off, her canvas is most of what shows of her, so it
        // billows fuller there; close to, it's kept slim to show the deck.
        const full = this.s < 3 ? 3.2 : this.s < 8 ? 2.2 : 1;
        const belly = (1.25 + 0.08 * Math.sin(time * 3.1 + m.id * 1.7)) * full;
        const sail = (bulge) => {
          ctx.beginPath();
          ctx.moveTo(...T(m.x - 0.1, -half));
          ctx.quadraticCurveTo(...T(m.x - 0.1 + bulge * 2, 0), ...T(m.x - 0.1, half));
        };
        sail(belly);
        ctx.closePath();
        const alpha = ctx.globalAlpha;
        ctx.globalAlpha = alpha * (full > 1 ? 1 : 0.93);
        inked(ctx, this.pal.sail, lw);
        ctx.globalAlpha = alpha;
        // A band of her colour along the foot, and the seams between the cloths.
        sail(belly * 0.9);
        ctx.strokeStyle = this.pal.trim;
        ctx.lineWidth = Math.max(1, lw * 0.9);
        ctx.stroke();
        ctx.strokeStyle = this.pal.seam;
        ctx.lineWidth = Math.max(1, lw * 0.6);
        for (const f of [0.35, 0.7]) {
          sail(belly * f);
          ctx.stroke();
        }
        // Rags flapping where it's torn.
        if (m.cloth < 0.97) {
          ctx.strokeStyle = this.pal.sail;
          ctx.lineWidth = R(0.18);
          for (const e of [-1, 1]) {
            for (let j = 0; j < 2; j++) {
              const flap = Math.sin(time * 9 + j * 2 + e) * 0.25;
              ctx.beginPath();
              ctx.moveTo(...T(m.x + 0.1 + j * 0.35, e * (half - 0.1)));
              ctx.lineTo(...T(m.x + 0.3 + j * 0.35 + flap, e * (half + 0.55)));
              ctx.stroke();
            }
          }
        }
      }
      circle(ctx, x, y, R(0.62));
      inked(ctx, '#b06d2e', lw);
      circle(ctx, x, y, R(0.4));
      ctx.strokeStyle = 'rgba(30, 20, 13, 0.6)';
      ctx.lineWidth = Math.max(1, lw * 0.6);
      ctx.stroke();
      circle(ctx, x - R(0.15), y - R(0.15), R(0.14));
      ctx.fillStyle = 'rgba(255, 225, 170, 0.8)';
      ctx.fill();
    }
    // Her pennant, until she strikes her colours.
    const main = b.masts[1];
    if (main?.up && !ship.struck) {
      const len = 4.2;
      ctx.beginPath();
      ctx.moveTo(...T(main.x, -0.35));
      for (let u = 0; u <= 1.001; u += 0.125) {
        ctx.lineTo(...T(main.x - u * len, -0.35 * (1 - u) + Math.sin(time * 6 - u * 5) * 0.35 * u));
      }
      for (let u = 1; u >= -0.001; u -= 0.125) {
        ctx.lineTo(...T(main.x - u * len, 0.35 * (1 - u) + Math.sin(time * 6 - u * 5) * 0.35 * u));
      }
      ctx.closePath();
      inked(ctx, PENNANT[ship.team] ?? GOLD, lw * 0.8);
    }
  }

  /**
   * Guns on their red carriages, barrels pointing outboard. Loaded (with a dot
   * for the shot), loading (a ring filling up), or dismounted (askew, crossed
   * out). A gun that has just fired leaps back inboard, flash and smoke after.
   */
  #guns(ctx, b, T, R, lw) {
    const firing = []; // [x, y, out, age] of each gun's muzzle as she fires
    for (const g of b.guns) {
      const [x, y] = T(g.x, g.y);
      const out = Math.sign(g.y);
      const len = R(1.9);
      const wid = Math.max(this.s >= 6 ? 4 : 0, R(0.85));
      const kick = g.working ? Math.max(0, 1 - g.firedAge / 0.6) * R(0.7) : 0;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((Math.PI / 2) * out + (g.working ? 0 : 0.6 * out));
      // The carriage and its four trucks.
      for (const [ux, uy] of [[-0.5, -0.82], [0.5, -0.82], [-0.5, 0.82], [0.5, 0.82]]) {
        ellipse(ctx, ux * wid, uy * wid, wid * 0.24, wid * 0.13);
        inked(ctx, '#2a1a10', lw * 0.6);
      }
      ctx.beginPath();
      ctx.rect(-wid * 0.75, -wid * 0.75, wid * 1.5, wid * 1.5);
      inked(ctx, g.working ? '#d0402f' : '#8a8580', lw * 0.8);
      // The barrel: a little narrower at the muzzle, with a swell there and a knob at the breech.
      const x0 = -wid * 0.55 - kick;
      const x1 = len - kick;
      const metal = g.working ? '#2a2d36' : '#9a9a9a';
      circle(ctx, x0, 0, wid * 0.24);
      inked(ctx, metal, lw * 0.6);
      ctx.beginPath();
      ctx.moveTo(x0, -wid * 0.5);
      ctx.lineTo(x1 - wid * 0.3, -wid * 0.38);
      ctx.lineTo(x1 - wid * 0.3, wid * 0.38);
      ctx.lineTo(x0, wid * 0.5);
      ctx.closePath();
      inked(ctx, metal, lw * 0.8);
      ctx.beginPath();
      ctx.rect(x1 - wid * 0.32, -wid * 0.47, wid * 0.32, wid * 0.94);
      inked(ctx, metal, lw * 0.8);
      ctx.strokeStyle = 'rgba(200, 210, 230, 0.55)';
      ctx.lineWidth = Math.max(1, wid * 0.12);
      ctx.beginPath();
      ctx.moveTo(x0 + wid * 0.2, -wid * 0.24);
      ctx.lineTo(x1 - wid * 0.5, -wid * 0.18);
      ctx.stroke();
      ctx.restore();
      if (g.working && g.firedAge < SMOKE_TIME) firing.push([x, y + out * (len - kick), out, g.firedAge]);
      const loaded = g.working && g.loaded === b.ammo[g.side];
      if (this.s < 3) {
        // Too small to show how she's loaded; only a gun that's lost.
        if (!g.working) crossOut(ctx, x, y, wid);
      } else if (!g.working) {
        crossOut(ctx, x, y, wid);
      } else if (loaded && g.loaded === 'grape') {
        // Grape: a little cluster of balls.
        const r = Math.max(1.8, wid * 0.2);
        for (const [ox, oy] of [[-1, -0.6], [1, -0.6], [0, 0.9]]) {
          circle(ctx, x + ox * r * 1.2, y + oy * r * 1.2, r);
          inked(ctx, '#9fe08a', 1);
        }
      } else if (loaded) {
        circle(ctx, x, y, Math.max(2.8, wid * 0.36));
        inked(ctx, g.loaded === 'chain' ? '#c49cff' : '#f2f2f2', 1.2);
      } else if (g.progress > 0) {
        ctx.lineCap = 'round';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(x, y, wid * 0.9, -Math.PI / 2, -Math.PI / 2 + g.progress * TAU);
        ctx.stroke();
        ctx.strokeStyle = '#ffcf5a';
        ctx.lineWidth = 2.8;
        ctx.stroke();
      }
    }
    for (const [x, y, out, age] of firing) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((Math.PI / 2) * out);
      gunFiring(ctx, R(1.2), age);
      ctx.restore();
    }
  }

  /** Which way a man faces: where he's running, toward his work, or (the captain) at the enemy. */
  #facing(c, ship, dt) {
    const key = `${c.team}:${c.id}`; // a boarder is drawn on the enemy's deck too
    let pose = this.poses.get(key);
    const t = c.task;
    const goal = c.goal ?? t;
    const foe = c.fight ? nearest(c, c.fight.sides[c.fight.sides[0].includes(c) ? 1 : 0]) : null;
    let tx = null;
    let ty = null;
    if (c.swing) {
      tx = c.swing.x1; // toward where he'll land
      ty = c.swing.y1;
    } else if (foe) {
      tx = foe.x; // squared up to the man he's fighting
      ty = foe.y;
    } else if (goal && !c.atPost) {
      tx = goal.x;
      ty = goal.y;
    } else if (c.job === 'grapple' && t?.target) {
      tx = c.x; // out over the rail, toward the enemy
      ty = c.y + (Math.sign(c.y) || 1) * 5;
      if (Math.abs(c.y) < 1.5) {
        tx = c.x + (Math.sign(c.x) || 1) * 5; // over her stern or bow
        ty = c.y;
      }
    } else if ((c.job === 'repel' || c.job === 'board') && t?.target) {
      tx = t.target.x; // toward where the boarders come over
      ty = t.target.y;
    } else if (c.job === 'helm') {
      tx = c.x + 1; // at the wheel, looking forward over it
      ty = c.y;
    } else if (c.captain) {
      if (this.foeAng != null) {
        tx = c.x + Math.cos(this.foeAng);
        ty = c.y + Math.sin(this.foeAng);
      }
    } else if (t?.target && (c.job === 'gun' || c.job === 'standby' || c.job === 'pump' || c.job === 'carpenter')) {
      tx = t.target.x;
      ty = t.target.y;
    } else if (c.job === 'rigger' && t?.target) {
      tx = t.target.x;
      ty = 0;
    } else if (c.job === 'musket') {
      tx = c.x;
      ty = c.y + (Math.sign(c.y) || 1) * 5; // out over the rail
    }
    const want = tx == null || Math.hypot(tx - c.x, ty - c.y) < 0.05 ? (pose?.ang ?? -Math.PI / 2) : Math.atan2(ty - c.y, tx - c.x);
    if (!pose) {
      pose = { ang: want };
      this.poses.set(key, pose);
    }
    const diff = Math.atan2(Math.sin(want - pose.ang), Math.cos(want - pose.ang));
    pose.ang += diff * Math.min(1, dt * 10 * CREW.animRate);
    return pose.ang;
  }

  /**
   * How a man stands this frame. Points are in his own frame, in figure units
   * (k pixels): forward, to his right, and up from the deck. `hands` and `feet`
   * (a hand may name the shoulder it hangs from, for folded arms), `hop` lifts
   * him off the deck, `lean` tips him forward, `crouch` bends his knees (1 is
   * kneeling), `sway` turns him a little and `look` turns his head. `props`
   * are things he holds or works on, each with the point that sets whether it
   * is in front of him or behind.
   */
  #pose(c, ship, ph, ang) {
    const p = {
      hands: [[0.04, -0.29, 0.42], [0.04, 0.29, 0.42]],
      feet: [[0.03, -0.11], [0.03, 0.11]],
      hop: 0, lean: 0, crouch: 0, sway: 0, look: 0, props: [],
    };
    const lw = this.lw * 0.7;
    if (c.swing) return this.#swingPose(c, p, lw);
    if (c.fight) {
      // Hand to hand: cutlass (or the captain's sword) slashing, the other fist up, feet planted wide.
      const cut = Math.sin(ph * 9);
      p.hands = [[0.22, -0.18, 0.72 + 0.1 * Math.cos(ph * 9)], [0.3 + 0.2 * cut, 0.22, 0.95 + 0.35 * cut]];
      p.feet = [[0.2, -0.14], [-0.16, 0.14]];
      p.lean = 0.1 + 0.08 * cut;
      p.hop = 0.04 * Math.abs(cut);
      p.sway = cut * 0.15;
      p.props.push({ at: [0.8, 0.3], draw: (P) => this.#cutlass(P, 0.3 + 0.2 * cut, 0.22, 0.95 + 0.35 * cut, cut, lw) });
      return p;
    }
    if (c.captain) return this.#captainPose(c, ship, ph, ang, p);
    if ((c.goal || c.task) && !c.atPost) {
      // Running: arms pumping, legs striding, a spring in every step.
      const st = Math.sin(ph * 11);
      p.feet = [[0.26 * st, -0.11, 0.08 * Math.max(0, st)], [-0.26 * st, 0.11, 0.08 * Math.max(0, -st)]];
      p.hands = [[-0.24 * st, -0.3, 0.52], [0.24 * st, 0.3, 0.52]];
      p.hop = 0.07 * Math.abs(Math.cos(ph * 11));
      p.lean = 0.08;
      // A boarder runs at them with his cutlass up.
      if (c.job === 'board' || c.aboard) {
        p.hands[1] = [0.2, 0.28, 1.05];
        p.props.push({ at: [0.5, 0.3], draw: (P) => this.#cutlass(P, 0.2, 0.28, 1.05, 0.6, lw) });
      }
      return p;
    }
    const t = c.task;
    const g = t?.target;
    const slot = +(t?.key?.split('.')[1] ?? 0); // which man of a gun's crew he is
    if ((c.job === 'gun' || c.job === 'standby') && g && g.firedAge < EARS_TIME) {
      // His gun has just gone off: hands clapped to his ears, rocked back on his heels.
      const jolt = 1 - g.firedAge / EARS_TIME;
      p.hands = [[0.02, -0.25, 1.02], [0.02, 0.25, 1.02]];
      p.lean = -0.14 * jolt;
      p.hop = 0.08 * jolt * Math.abs(Math.sin(ph * 30));
      p.sway = Math.sin(ph * 40) * 0.12 * jolt;
      return p;
    }
    switch (c.job) {
      case 'grapple': {
        // Hauling on a grapple's line, leaning back with his weight on it, hand over hand.
        const pull = pulse((ph * 0.7) % 1);
        p.hands = [[0.42 - 0.12 * pull, -0.06, 0.62], [0.2 - 0.12 * pull, 0.06, 0.58]];
        p.feet = [[0.12, -0.13], [-0.2, 0.13]];
        p.lean = -0.16 - 0.06 * pull;
        p.props.push({ at: [1, 0], draw: (P) => {
          inkLine(this.ctx, [...P(-0.1, 0, 0.55), ...P(0.42 - 0.12 * pull, -0.03, 0.6), ...P(1.6, 0, 0.5)], '#c9a46a', 0.05 * this.k, lw * 0.6);
        } });
        break;
      }
      case 'board':
      case 'prize': {
        // Waiting to go over (or holding the prize): cutlass ready, up on his toes.
        const bob = Math.abs(Math.sin(ph * 4));
        p.hands = [[0.16, -0.2, 0.6], [0.28, 0.26, 0.85 + 0.05 * bob]];
        p.feet = [[0.14, -0.13], [-0.1, 0.13]];
        p.hop = c.job === 'board' ? 0.03 * bob : 0;
        p.lean = 0.06;
        p.props.push({ at: [0.6, 0.3], draw: (P) => this.#cutlass(P, 0.28, 0.26, 0.85 + 0.05 * bob, 0.3, lw) });
        break;
      }
      case 'helm': {
        // At the wheel, putting it over as she turns.
        p.hands = this.#wheelHands(1);
        p.feet = [[0.02, -0.14], [-0.04, 0.14]];
        p.lean = 0.04;
        p.sway = Math.sin(ph * 0.8) * 0.05;
        break;
      }
      case 'gun':
        if (slot % 2 === 0) {
          // Sponging out and ramming home: in, out, in again.
          const reach = 0.28 * pulse(ph * 0.9);
          p.hands = [[0.25 + reach, -0.1, 0.62], [0.5 + reach, 0.06, 0.64]];
          p.feet = [[0.16, -0.12], [-0.12, 0.12]];
          p.lean = 0.05 + 0.3 * reach;
          p.props.push({ at: [0.8, 0], draw: (P) => {
            inkLine(this.ctx, [...P(0.05 + reach, 0, 0.6), ...P(1.35 + reach, 0, 0.56)], '#c58a4a', 0.08 * this.k, lw);
            circle(this.ctx, ...P(1.4 + reach, 0, 0.56), 0.13 * this.k);
            inked(this.ctx, '#f3ead8', lw);
          } });
        } else {
          // Fetching the next shot and heaving it up to the muzzle.
          const lift = pulse((ph * 0.55) % 1);
          const ammo = ship.board.ammo[g.side];
          const bx = 0.3 + 0.25 * lift;
          const bu = 0.3 + 0.45 * lift;
          p.hands = [[bx, -0.13, bu], [bx, 0.13, bu]];
          p.crouch = 0.6 * (1 - lift);
          p.lean = 0.1;
          p.props.push({ at: [bx, 0], draw: (P) => this.#shot(P, ammo, bx, bu, lw) });
        }
        break;
      case 'standby':
        if (slot % 2 === 0) {
          // The gun captain: linstock at the ready, its match glowing and spitting sparks.
          const glow = 0.75 + 0.25 * Math.sin(ph * 13);
          p.hands = [[0.3, 0.22, 0.68], [-0.02, -0.34, 0.5]];
          p.feet = [[0.14, -0.12], [-0.1, 0.12]];
          p.props.push({ at: [0.4, 0.2], draw: (P) => {
            const ctx = this.ctx;
            const k = this.k;
            inkLine(ctx, [...P(0.25, 0.22, 0.55), ...P(0.62, 0.16, 1.2)], '#8a5a2b', 0.06 * k, lw);
            const [sx, sy] = P(0.64, 0.16, 1.24);
            circle(ctx, sx, sy, 0.12 * k * glow);
            ctx.fillStyle = '#ff7a1a';
            ctx.fill();
            circle(ctx, sx, sy, 0.055 * k);
            ctx.fillStyle = '#fff2a0';
            ctx.fill();
            ctx.fillStyle = '#ffd84a';
            for (let j = 0; j < 3; j++) {
              const q = (ph * 2.5 + j / 3) % 1;
              const a = ph * 7 + j * 2.1;
              circle(ctx, sx + Math.cos(a) * q * 0.4 * k, sy + Math.sin(a) * q * 0.3 * k - q * 0.2 * k, 0.035 * k * (1 - q) + 0.5);
              ctx.fill();
            }
          } });
        } else {
          // Crouched on the tackle, bouncing on his toes, ready to run her out.
          p.hands = [[0.38, -0.15, 0.4], [0.38, 0.15, 0.4]];
          p.feet = [[0.05, -0.14], [0.05, 0.14]];
          p.crouch = 0.45;
          p.lean = 0.12;
          p.hop = 0.03 * Math.abs(Math.sin(ph * 5));
        }
        break;
      case 'pump': {
        // Heaving on the brake: hauled up high as his end rises, then thrown
        // down with his whole weight, knees bent, as it falls; the men at the
        // two ends work against each other.
        const hv = this.#pumpBeat(g) * (c.x < g.x ? -1 : 1);
        const up = 0.62 + 0.3 * hv;
        p.hands = [[0.4, -0.16, up], [0.4, 0.16, up]];
        p.feet = [[0.14, -0.14], [-0.1, 0.14]];
        p.crouch = 0.3 - 0.3 * hv;
        p.lean = 0.2 - 0.12 * hv;
        p.hop = 0.03 * Math.max(0, hv);
        p.look = -0.15 * hv;
        break;
      }
      case 'carpenter': {
        // On his knees: a slow lift of the maul, a quick blow, and a bonk.
        const beat = (ph * 1.6) % 1;
        const raise = beat < 0.7 ? beat / 0.7 : 1 - (beat - 0.7) / 0.3;
        const plank = g && !g.isPump;
        const hu = 0.25 + 0.6 * raise;
        p.hands = [[0.42, -0.15, 0.2], [0.36, 0.16, hu]];
        p.feet = [[-0.25, -0.12], [-0.25, 0.12]];
        p.crouch = 1;
        p.lean = 0.12;
        if (plank) {
          p.props.push({ at: [0.55, -0.05], draw: (P) => {
            const ctx = this.ctx;
            const [px, py] = P(0.55, -0.05, 0);
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(c.id * 0.4);
            ctx.beginPath();
            ctx.rect(-0.25 * this.k, -0.12 * this.k, 0.5 * this.k, 0.24 * this.k);
            inked(ctx, '#d29554', lw);
            ctx.restore();
          } });
        }
        p.props.push({ at: [0.4, 0.18], draw: (P) => {
          const ctx = this.ctx;
          const k = this.k;
          inkLine(ctx, [...P(0.36, 0.16, hu), ...P(0.5, 0.16, hu + 0.2)], '#8a5a2b', 0.06 * k, lw);
          const [mx, my] = P(0.52, 0.16, hu + 0.22);
          ctx.beginPath();
          ctx.rect(mx - 0.13 * k, my - 0.07 * k, 0.26 * k, 0.14 * k);
          inked(ctx, '#7d7d86', lw);
          if (beat > 0.68 && beat < 0.88) {
            const q = (beat - 0.68) / 0.2;
            const [bx, by] = P(0.6, 0.1, 0.05);
            starPath(ctx, bx, by, 0.08 * k * (1 + q), 0.22 * k * (1 + q), 5, q);
            ctx.globalAlpha = 1 - q;
            inked(ctx, '#ffe14d', lw * 0.8);
            ctx.globalAlpha = 1;
          }
        } });
        break;
      }
      case 'rigger': {
        // Hauling hand over hand on a line up to the masthead, leaning back on it.
        const a = ph * 3.4;
        const sw = Math.sin(a);
        p.hands = [[0.3 + 0.14 * sw, -0.05, 0.85 + 0.22 * sw], [0.3 - 0.14 * sw, 0.05, 0.85 - 0.22 * sw]];
        p.feet = [[0.2, -0.12], [-0.16, 0.12]];
        p.lean = -0.1 - 0.06 * Math.abs(sw);
        p.crouch = 0.2 + 0.15 * Math.abs(sw);
        const reach = g ? Math.max(0.6, Math.hypot(g.x - c.x, c.y) * this.s / this.k) : 1;
        p.props.push({ at: [-1, 0], draw: (P) => {
          const ctx = this.ctx;
          const k = this.k;
          for (const r of [0.2, 0.12]) {
            ellipse(ctx, ...P(-0.38, 0.22, 0), r * k, r * 0.5 * k);
            ctx.strokeStyle = INK;
            ctx.lineWidth = 0.06 * k + lw * 1.2;
            ctx.stroke();
            ctx.strokeStyle = '#e2bb72';
            ctx.lineWidth = 0.06 * k;
            ctx.stroke();
          }
          const top = Math.max(p.hands[0][0], p.hands[1][0]);
          inkLine(ctx, [...P(-0.3, 0.2, 0), ...P(0.05, 0.05, 0.5), ...P(top, 0, 0.88), ...P(reach, 0, 1.9)], '#e2bb72', 0.06 * k, lw * 0.6);
        } });
        break;
      }
      case 'repel':
      case 'musket': {
        if (c.musket > 0 && c.firedAge > 0.45) {
          // Reloading: musket upright, the ramrod flying up and down.
          const ram = Math.abs(Math.sin(ph * 5)) * 0.25;
          p.hands = [[0.22, 0.12, 0.6], [0.26, 0.1, 1.05 + ram]];
          p.props.push({ at: [0.3, 0.12], draw: (P) => {
            inkLine(this.ctx, [...P(0.22, 0.14, 0.1), ...P(0.22, 0.14, 1.25)], '#7a4a22', 0.08 * this.k, lw);
            inkLine(this.ctx, [...P(0.26, 0.1, 0.9 + ram), ...P(0.26, 0.1, 1.45 + ram)], '#d8d8e0', 0.03 * this.k, lw * 0.5);
          } });
        } else {
          // Taking aim over the rail; a kick and a flash as he fires.
          const kick = Math.max(0, 1 - c.firedAge / 0.25);
          p.hands = [[0.18, 0.1, 0.84], [0.55, 0.03, 0.88]];
          p.feet = [[0.18, -0.12], [-0.12, 0.12]];
          p.lean = 0.06 - 0.16 * kick;
          p.props.push({ at: [0.6, 0.05], draw: (P) => {
            inkLine(this.ctx, [...P(-0.12, 0.14, 0.82), ...P(0.4, 0.07, 0.88)], '#7a4a22', 0.1 * this.k, lw);
            inkLine(this.ctx, [...P(0.38, 0.07, 0.88), ...P(1.1, 0.02, 0.94)], '#4a4c55', 0.055 * this.k, lw);
            if (c.firedAge < 0.12) {
              starPath(this.ctx, ...P(1.2, 0.02, 0.95), 0.1 * this.k, 0.26 * this.k, 6, ph);
              inked(this.ctx, '#ffd23a', lw * 0.7);
            }
          } });
        }
        if (c.firedAge < 1.3) {
          // The smoke of his last shot, drifting off over the side.
          const q = c.firedAge / 1.3;
          p.props.push({ at: [2, 0], draw: (P) => {
            circle(this.ctx, ...P(1.25 + q * 0.7, 0, 0.95 + q * 0.6), (0.14 + q * 0.3) * this.k);
            this.ctx.fillStyle = `rgba(250, 248, 240, ${0.85 * (1 - q)})`;
            this.ctx.fill();
          } });
        }
        break;
      }
      default: // waiting in the waist, each in his own way
        switch (IDLE[c.id % IDLE.length]) {
          case 'jig': {
            // Dancing a hornpipe: arms folded, kicking up his heels.
            const hop = Math.sin(ph * 7);
            p.hands = [[0.16, 0.1, 0.66, -1], [0.17, -0.1, 0.6, 1]];
            p.feet = [[0.05 + 0.2 * Math.max(0, hop), -0.12, 0.2 * Math.max(0, hop)], [0.05 + 0.2 * Math.max(0, -hop), 0.12, 0.2 * Math.max(0, -hop)]];
            p.hop = 0.1 * Math.abs(hop);
            p.sway = hop * 0.12;
            break;
          }
          case 'hips':
            // Hands on hips, tapping a foot.
            p.hands = [[0.02, -0.33, 0.52], [0.02, 0.33, 0.52]];
            p.feet = [[0.08, -0.12, 0.07 * Math.max(0, Math.sin(ph * 6))], [0.02, 0.12]];
            p.sway = Math.sin(ph * 1.3) * 0.1;
            break;
          case 'stretch': {
            // A great stretch and a yawn now and then, otherwise a lazy sway.
            const q = (ph * 0.2) % 1;
            if (q < 0.22) {
              const u = pulse(q / 0.22);
              p.hands = [[0.04, -0.29 - 0.08 * u, 0.42 + 0.95 * u], [0.04, 0.29 + 0.08 * u, 0.42 + 0.95 * u]];
              p.hop = 0.04 * u;
            } else {
              p.sway = Math.sin(ph * 1.1) * 0.08;
            }
            break;
          }
          default:
            // Hands behind his back, looking about him.
            p.hands = [[-0.12, -0.15, 0.48], [-0.12, 0.15, 0.48]];
            p.look = Math.sin(ph * 0.8) * 1.1;
            break;
        }
        break;
    }
    return p;
  }

  /**
   * The captain: pacing with his hands clasped behind him; at the end of his
   * walk he levels his telescope at the enemy, and when her guns fire he's
   * out with his sword, pointing it at her.
   */
  #captainPose(c, ship, ph, ang, p) {
    const lw = this.lw * 0.7;
    if (!c.atPost) {
      const st = Math.sin(ph * 6);
      p.feet = [[0.2 * st, -0.11, 0.05 * Math.max(0, st)], [-0.2 * st, 0.11, 0.05 * Math.max(0, -st)]];
      p.hands = [[-0.14, -0.13, 0.5], [-0.14, 0.13, 0.5]];
      p.hop = 0.02 * Math.abs(Math.cos(ph * 6));
      return p;
    }
    // At the wheel, conning her himself.
    p.hands = this.#wheelHands(1.12);
    p.feet = [[0.02, -0.15], [-0.04, 0.15]];
    p.lean = 0.04;
    p.sway = Math.sin(ph * 0.6) * 0.05;
    if (ship.board.guns.some((g) => g.firedAge < SWORD_TIME)) {
      // Her guns are speaking: one hand keeps the wheel, the other waves his sword over his head.
      const fl = Math.sin(ph * 9) * 0.08;
      p.hands[1] = [0.3, 0.3, 1.0 + fl];
      p.props.push({ at: [0.6, 0.3], draw: (P) => {
        inkLine(this.ctx, [...P(0.3, 0.3, 1.0 + fl), ...P(0.75, 0.32, 1.85 + fl * 2)], '#eef2f8', 0.06 * this.k, lw);
        ellipse(this.ctx, ...P(0.32, 0.3, 1.03 + fl), 0.1 * this.k, 0.05 * this.k, 0.4);
        inked(this.ctx, GOLD, lw * 0.8);
      } });
    }
    return p;
  }

  /**
   * A cutlass in his hand at (f, s, u): the blade raised from the hilt and
   * swung forward by `swing` (-1 back over his shoulder, 1 cutting down).
   */
  #cutlass(P, f, s, u, swing, lw) {
    const a = 1.1 - swing * 0.9; // the blade's angle up from forward
    const tip = [f + Math.cos(a) * 0.5, s + 0.02, u + Math.sin(a) * 0.5];
    inkLine(this.ctx, [...P(f, s, u), ...P(...tip)], '#e8edf4', 0.07 * this.k, lw);
    inkLine(this.ctx, [...P(f, s - 0.08, u), ...P(f, s + 0.08, u)], GOLD, 0.05 * this.k, lw * 0.6);
  }

  /**
   * Swinging across to the enemy on a line from the rigging: hanging by one
   * hand with his feet tucked, cutlass out in the other, up off the deck in
   * the middle of the swing. The line runs up out of sight to the yard he
   * swung from, leaning back toward it as he goes.
   */
  #swingPose(c, p, lw) {
    const w = c.swing;
    const u = Math.min(1, w.t / GRAPPLE.swingTime);
    const lift = Math.sin(Math.PI * u) * 1.3;
    const grip = [0.05, -0.12, 1.85];
    p.hands = [grip, [0.32, 0.26, 1.15]];
    p.feet = [[0.2, -0.08, 0.18], [0.28, 0.1, 0.12]];
    p.hop = lift;
    p.lean = 0.05;
    p.crouch = 0.5;
    // Where the line is made fast above, in figure units: back the way he came at the start,
    // over his head halfway, ahead of him at the end (the swing's span, scaled from the deck to his size).
    const span = (Math.hypot(w.x1 - w.x0, w.y1 - w.y0) * (this.s || 1)) / this.k;
    const top = [grip[0] + (0.5 - u) * -span * 0.6, grip[1], 7];
    p.props.push({ at: [0, -0.12], draw: (P) => inkLine(this.ctx, [...P(...grip), ...P(top[0], top[1], top[2] - p.hop)], '#d9b779', 0.06 * this.k, lw) });
    p.props.push({ at: [0.6, 0.3], draw: (P) => this.#cutlass(P, 0.32, 0.26, 1.15, 0.5, lw) });
    return p;
  }

  /** A round shot, a chain shot or a canvas bag of grape, carried in both hands. */
  #shot(P, ammo, f, u, lw) {
    const ctx = this.ctx;
    const k = this.k;
    const [x, y] = P(f, 0, u);
    if (ammo === 'grape') {
      circle(ctx, x, y, 0.17 * k);
      inked(ctx, '#e3d3a4', lw);
      ctx.fillStyle = 'rgba(90, 70, 40, 0.5)';
      for (const [dx, dy] of [[-0.06, -0.05], [0.06, -0.03], [0, 0.07]]) {
        circle(ctx, x + dx * k, y + dy * k, 0.035 * k);
        ctx.fill();
      }
    } else if (ammo === 'chain') {
      inkLine(ctx, [x - 0.13 * k, y, x + 0.13 * k, y], '#6a6a72', 0.03 * k, lw * 0.5);
      for (const e of [-1, 1]) {
        circle(ctx, x + e * 0.14 * k, y, 0.1 * k);
        inked(ctx, '#2a2d36', lw);
      }
    } else {
      circle(ctx, x, y, 0.15 * k);
      inked(ctx, '#2a2d36', lw);
      circle(ctx, x - 0.05 * k, y - 0.05 * k, 0.04 * k);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.fill();
    }
  }

  /** One of the crew at his work (or the captain on his quarterdeck), standing on the deck at his place. */
  /** The wheel and its pedestal seen from above: a bar of spokes athwartships. */
  #wheelFromAbove(ctx, wx, wy, s, lw) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.5, s * 0.14);
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const y = wy + (i - 1.5) * 0.45 * s;
      ctx.moveTo(wx - 0.5 * s, y);
      ctx.lineTo(wx + 0.5 * s, y);
    }
    ctx.stroke();
    ellipse(ctx, wx, wy, 0.2 * s, 0.85 * s);
    inked(ctx, '#b06d2e', lw * 0.8);
  }

  /**
   * The ship's wheel standing on its pedestal, drawn upright like the men: a
   * spoked rim facing fore and aft, so it's seen face on when she heads up or
   * down the screen and edge on when she heads across it. It turns as she does.
   */
  #drawWheel(ctx, [x, y]) {
    const k = this.k;
    const lw = Math.max(1, this.lw * 0.7);
    // Her fore and aft line as it lies on the screen, and the figure projection
    // for something standing on her centreline (f forward, s to starboard, u up).
    const fx = Math.cos(this.rot);
    const fy = Math.sin(this.rot);
    const P = (f, s, u) => [(f * fx - s * fy) * k, (f * fy + s * fx - u) * k];
    const { r, h } = WHEEL;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-this.rot); // upright on the screen, like the men
    // The pedestal: two stout posts and a crosspiece.
    for (const e of [-1, 1]) inkLine(ctx, [...P(-0.05, e * 0.1, 0), ...P(-0.05, e * 0.1, h)], '#8a5226', 0.09 * k, lw);
    inkLine(ctx, [...P(-0.05, -0.16, 0.06), ...P(-0.05, 0.16, 0.06)], '#8a5226', 0.1 * k, lw);
    // Spokes, running out past the rim into handles.
    for (let i = 0; i < 8; i++) {
      const a = this.wheel + (i * Math.PI) / 4;
      const end = P(0, 1.35 * r * Math.cos(a), h + 1.35 * r * Math.sin(a));
      inkLine(ctx, [...P(0, 0, h), ...end], '#c98a4b', 0.06 * k, lw * 0.8);
      circle(ctx, ...end, 0.045 * k);
      inked(ctx, '#c98a4b', lw * 0.7);
    }
    // The rim.
    ctx.beginPath();
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * TAU;
      const [px, py] = P(0, r * Math.cos(a), h + r * Math.sin(a));
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.09 * k + lw * 2;
    ctx.stroke();
    ctx.strokeStyle = '#a8632c';
    ctx.lineWidth = 0.09 * k;
    ctx.stroke();
    // The brass hub.
    circle(ctx, ...P(0, 0, h), 0.07 * k);
    inked(ctx, GOLD, lw * 0.8);
    ctx.restore();
  }

  /**
   * Hands on the wheel's spokes for the man at the helm (standing just abaft
   * it, facing forward), in his own frame. `scale` is his size (the captain's
   * a little larger). He shifts his grip as he puts the wheel over.
   */
  #wheelHands(scale) {
    const f = (HELM.x - HELM.stand) / 1.45 / scale - 0.04;
    const { r, h } = WHEEL;
    const turn = Math.max(-0.6, Math.min(0.6, this.wheel * 0.3));
    return [-1, 1].map((e) => {
      const a = Math.PI / 2 - e * 1.1 - turn; // ten to two: left hand to port, right to starboard
      return [f, (r * Math.cos(a)) / scale, (h + r * Math.sin(a)) / scale];
    });
  }

  #drawHand(ctx, [x, y], c, ship, time) {
    const ang = this.#facing(c, ship, this.dt);
    const ph = time * CREW.animRate + c.id * 0.73; // each man keeps his own rhythm, at an easy pace to watch
    const p = this.#pose(c, ship, ph, ang);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-this.rot); // he stands upright on the screen, whichever way the ship heads
    if (c.captain) ctx.scale(1.12, 1.12); // he stands a head above the hands
    this.#figure(ctx, c, p, ang + this.rot + p.sway, false);
    ctx.restore();
  }

  /**
   * A man drawn from his pose as a little cut-out figure stood upright on the
   * deck, his feet at the origin and `ang` the way he faces across the deck.
   * Each part is placed by its point in his own frame: across the deck as on
   * the plan, and straight up the screen for its height. Parts nearer to us
   * than his body are drawn over it, the rest behind. A dead man (`dead`) has
   * crossed-out eyes and no hat.
   */
  #figure(ctx, c, p, ang, dead) {
    const k = this.k;
    const lw = Math.max(1, this.lw * 0.7);
    const cap = !!c.captain;
    const skin = SKIN[c.id % SKIN.length];
    const [ground, stripe] = jersey(c);
    const fx = Math.cos(ang);
    const fy = Math.sin(ang);
    const P = (f, s, u) => [(f * fx - s * fy) * k, (f * fy + s * fx - u) * k];
    const depth = (f, s) => f * fy + s * fx; // how much nearer to us than his middle
    const leg = 0.36 * (1 - 0.5 * p.crouch);
    const hip = leg + p.hop;
    const sh = hip + (cap ? 0.42 : 0.4);
    const head = sh + 0.21;
    const lean = p.lean;
    const sw = (cap ? 0.27 : 0.24) * (0.7 + 0.3 * Math.abs(fy)); // half his width across the shoulders, as we see him
    const parts = [];
    // Legs, in white duck trousers (the captain's in breeches and boots), behind his body.
    for (const [i, e] of [[0, -1], [1, 1]]) {
      const [ff, fs, fu = 0] = p.feet[i];
      parts.push({ d: -10 + depth(ff, fs), draw: () => {
        const [hx, hy] = P(lean * 0.3, e * 0.1, hip);
        const [ax, ay] = P(ff, fs, fu + p.hop);
        inkLine(ctx, [hx, hy, ax, ay - 0.06 * k], cap ? '#f2efe6' : '#fbfbf4', 0.17 * k, lw);
        if (cap) inkLine(ctx, [hx + (ax - hx) * 0.5, hy + (ay - hy) * 0.5, ax, ay - 0.05 * k], '#17161d', 0.17 * k, lw);
        ellipse(ctx, ax + fx * 0.05 * k, ay - 0.02 * k, 0.11 * k, 0.065 * k);
        inked(ctx, cap ? '#17161d' : '#3b2a20', lw);
      } });
    }
    // Arms and hands.
    p.hands.forEach(([hf, hs, hu, from], i) => {
      const e = from ?? (i ? 1 : -1);
      parts.push({ d: depth(hf, hs) + 0.001 * i, draw: () => {
        const [ax, ay] = P(lean, e * (sw - 0.05), sh - 0.06);
        const [bx, by] = P(hf + lean * 0.5, hs, hu + p.hop);
        inkLine(ctx, [ax, ay, bx, by], ground, 0.14 * k, lw);
        if (!cap) {
          // A stripe round each cuff.
          ctx.strokeStyle = stripe;
          ctx.lineWidth = 0.14 * k;
          ctx.lineCap = 'butt';
          ctx.beginPath();
          ctx.moveTo(ax + (bx - ax) * 0.55, ay + (by - ay) * 0.55);
          ctx.lineTo(ax + (bx - ax) * 0.7, ay + (by - ay) * 0.7);
          ctx.stroke();
        }
        circle(ctx, bx, by, 0.08 * k);
        inked(ctx, cap ? '#ffffff' : skin, lw * 0.8);
      } });
    });
    const held = (f, s, u) => P(f + lean * 0.5, s, u + p.hop); // things in his hands move with him
    for (const prop of p.props) parts.push({ d: depth(...prop.at) + 0.0005, draw: () => prop.draw(held) });
    // His body and head.
    parts.push({ d: 0, draw: () => {
      const [cx, top] = P(lean, 0, sh + 0.03);
      const [, bot] = P(lean * 0.3, 0, cap ? hip - 0.16 : hip - 0.02);
      const r = 0.13 * k;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(cx - sw * k, top, sw * 2 * k, bot - top, [r, r, r * 0.6, r * 0.6]);
      else ctx.rect(cx - sw * k, top, sw * 2 * k, bot - top);
      ctx.fillStyle = ground;
      ctx.fill();
      if (!cap) {
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = stripe;
        ctx.lineWidth = 0.065 * k;
        ctx.beginPath();
        for (let yy = top + 0.1 * k; yy < bot; yy += 0.13 * k) {
          ctx.moveTo(cx - sw * k, yy);
          ctx.lineTo(cx + sw * k, yy);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = lw;
      ctx.stroke();
      if (cap) {
        // White waistcoat and gold buttons down his front, gold epaulettes on his shoulders.
        if (fy > -0.4) {
          const ox = fx * sw * 0.45 * k;
          ctx.beginPath();
          ctx.rect(cx + ox - 0.08 * k, top + 0.05 * k, 0.16 * k, (bot - top) * 0.62);
          inked(ctx, '#ffffff', lw * 0.6);
          ctx.fillStyle = GOLD;
          for (let j = 0; j < 3; j++) {
            circle(ctx, cx + ox, top + (0.13 + j * 0.1) * k, 0.03 * k);
            ctx.fill();
          }
        }
        for (const e of [-1, 1]) {
          ellipse(ctx, cx + e * sw * 0.85 * k, top + 0.03 * k, 0.12 * k, 0.07 * k);
          inked(ctx, GOLD, lw * 0.8);
        }
      } else {
        // A black neckerchief, and a belt.
        if (fy > -0.4) {
          const ox = fx * sw * 0.4 * k;
          ctx.beginPath();
          ctx.moveTo(cx + ox - 0.1 * k, top + 0.02 * k);
          ctx.lineTo(cx + ox + 0.1 * k, top + 0.02 * k);
          ctx.lineTo(cx + ox, top + 0.17 * k);
          ctx.closePath();
          ctx.fillStyle = INK;
          ctx.fill();
        }
        ctx.fillStyle = '#4a2c16';
        ctx.fillRect(cx - sw * k, bot - 0.07 * k, sw * 2 * k, 0.06 * k);
      }
      this.#head(ctx, c, ...P(lean, 0, head), ang + p.look, dead, lw);
    } });
    if (!dead) {
      ellipse(ctx, 0, 0, 0.3 * k, 0.11 * k);
      ctx.fillStyle = 'rgba(60, 30, 5, 0.28)';
      ctx.fill();
    }
    parts.sort((a, b) => a.d - b.d);
    for (const part of parts) part.draw();
  }

  /** His head, turned to `ang`: hair or hat, eyes (crossed out if he's dead) and a big round nose. */
  #head(ctx, c, x, y, ang, dead, lw) {
    const k = this.k;
    const r = (c.captain ? 0.23 : 0.21) * k;
    const fx = Math.cos(ang);
    const fy = Math.sin(ang);
    const skin = SKIN[c.id % SKIN.length];
    const facing = fy > -0.25; // can we see his face?
    if (!dead && facing) drawHat(ctx, c, x, y, r, fx, fy, lw, 'back');
    // His nose, when he's turned away from us, peeks out from behind his head.
    const nx = x + fx * r * 0.85;
    const ny = y + fy * r * 0.25 + r * 0.15;
    const nose = () => {
      circle(ctx, nx, ny, r * 0.4);
      inked(ctx, NOSE[c.id % NOSE.length], lw * 0.8);
    };
    if (!facing) nose();
    circle(ctx, x, y, r);
    inked(ctx, skin, lw);
    if (facing) {
      // Whiskers for some (the captain's are magnificent).
      const beard = c.captain || c.id % 5 === 2;
      if (beard && !dead) {
        ctx.save();
        circle(ctx, x, y, r);
        ctx.clip();
        ellipse(ctx, x + fx * r * 0.3, y + r * 0.75, r * 0.95, r * 0.55);
        ctx.fillStyle = c.captain ? '#2b1a10' : HAIR[c.id % HAIR.length];
        ctx.fill();
        ctx.restore();
        circle(ctx, x, y, r);
        ctx.strokeStyle = INK;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
      for (const e of [-1, 1]) {
        const ex = fx * 0.5 - fy * e * 0.42;
        const ez = fy * 0.5 + fx * e * 0.42; // how far round toward us the eye is
        if (ez < -0.12) continue;
        const px = x + ex * r;
        const py = y - r * 0.2 + ez * r * 0.1;
        if (dead) {
          const d = r * 0.16;
          ctx.strokeStyle = INK;
          ctx.lineWidth = Math.max(1, r * 0.12);
          ctx.beginPath();
          ctx.moveTo(px - d, py - d);
          ctx.lineTo(px + d, py + d);
          ctx.moveTo(px + d, py - d);
          ctx.lineTo(px - d, py + d);
          ctx.stroke();
        } else {
          ellipse(ctx, px, py, r * 0.11, r * 0.16);
          ctx.fillStyle = INK;
          ctx.fill();
        }
      }
      nose();
    }
    if (!dead) {
      drawHat(ctx, c, x, y, r, fx, fy, lw, 'top');
      if (!facing) drawHat(ctx, c, x, y, r, fx, fy, lw, 'back');
    }
  }

  /**
   * A man who has fallen: flat on his back and quite still, eyes crossed out,
   * his hat knocked off beside him, a wound on his chest and a pool of blood
   * spreading round him, with splashes where it flew.
   */
  #drawFallen(ctx, [x, y], c, time) {
    const k = this.k;
    const lw = Math.max(1, this.lw * 0.7);
    ctx.save();
    ctx.translate(x, y);
    const pool = Math.min(1, 0.45 + c.deadFor / 1.5);
    // A lumpy pool: a few overlapping blots, the same shape each time for the same man.
    ctx.fillStyle = BLOOD;
    for (let j = 0; j < 5; j++) {
      const a = c.id * 2.4 + j * 1.3;
      const d = j ? 0.32 + 0.12 * Math.sin(c.id * 1.7 + j * 3) : 0;
      ellipse(ctx, Math.cos(a) * d * k * pool, Math.sin(a) * d * 0.7 * k * pool, k * 0.42 * pool, k * 0.3 * pool, a);
      ctx.fill();
    }
    ctx.fillStyle = BLOOD_DARK;
    ellipse(ctx, 0, 0.05 * k, k * 0.3 * pool, k * 0.18 * pool, c.id);
    ctx.fill();
    // Splashes.
    ctx.fillStyle = BLOOD;
    for (let j = 0; j < 4; j++) {
      const a = c.fallAng + j * 1.7 + c.id;
      const d = (0.75 + 0.2 * Math.sin(c.id + j * 5)) * k;
      circle(ctx, Math.cos(a) * d, Math.sin(a) * d * 0.7, k * (0.05 + 0.03 * (j % 2)));
      ctx.fill();
    }
    // His hat, where it rolled.
    if (c.captain || HATS[c.id % HATS.length] !== 'hair') {
      ctx.save();
      ctx.translate(0.5 * k * Math.cos(c.fallAng + 2), 0.3 * k * Math.sin(c.fallAng + 2) + 0.15 * k);
      ctx.rotate(Math.sin(c.id) * 0.6);
      drawHat(ctx, c, 0, 0.9 * 0.19 * k, 0.19 * k, 0, 1, lw, 'top');
      ctx.restore();
    }
    // Laid out along the deck, head to one side, arms flung out.
    const side = Math.cos(c.fallAng) >= 0 ? 1 : -1;
    ctx.rotate(side * (Math.PI / 2) + Math.sin(c.fallAng * 3) * 0.3);
    ctx.translate(0, 0.62 * k);
    const p = {
      hands: [[0, -0.5, 0.72], [0, 0.48, 0.82]],
      feet: [[0, -0.22], [0, 0.17]],
      hop: 0, lean: 0, crouch: 0, sway: 0, look: 0, props: [],
    };
    this.#figure(ctx, c, p, Math.PI / 2, true);
    // The wound, over his chest.
    ellipse(ctx, 0.04 * k, -0.6 * k, 0.13 * k, 0.1 * k, 0.4);
    inked(ctx, BLOOD, lw * 0.6);
    ctx.restore();
  }
}


/**
 * A raft of men off a ship that went down, at (x, y) on the canvas, `s`
 * pixels to a unit: lashed planks, a stump of spar with a rag on it, and the
 * men huddled aboard in their ships' colours, bobbing on the swell.
 */
export function drawRaft(ctx, raft, { x, y, s, time }) {
  const n = raft.men.length;
  const cols = Math.max(2, Math.ceil(Math.sqrt(n * 1.5)));
  const rows = Math.max(2, Math.ceil(n / cols));
  const w = cols * 1.05 + 0.9;
  const h = rows * 1.05 + 0.9;
  const lw = Math.max(1, s * 0.12);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(raft.id * 1.3 + Math.sin(time * 0.7 + raft.id) * 0.06);
  // Planks, lashed side by side.
  const planks = Math.max(3, Math.round(h / 0.8));
  for (let i = 0; i < planks; i++) {
    const py = (-h / 2 + (i + 0.5) * (h / planks)) * s;
    ctx.beginPath();
    ctx.rect((-w / 2 + ((i * 0.37) % 0.4)) * s, py - (h / planks / 2) * s, (w - 0.2) * s, (h / planks) * s * 0.92);
    inked(ctx, i % 2 ? '#b07a42' : '#c48c50', lw * 0.8);
  }
  inkLine(ctx, [-w * 0.3 * s, -h / 2 * s, -w * 0.3 * s, h / 2 * s], '#7a4a22', 0.18 * s, lw * 0.6);
  inkLine(ctx, [w * 0.3 * s, -h / 2 * s, w * 0.3 * s, h / 2 * s], '#7a4a22', 0.18 * s, lw * 0.6);
  // The men.
  raft.men.forEach((c, i) => {
    const cx = (-w / 2 + 0.95 + (i % cols) * 1.05) * s;
    const cy = (-h / 2 + 0.95 + Math.floor(i / cols) * 1.05) * s - Math.abs(Math.sin(time * 2 + i)) * s * 0.08;
    circle(ctx, cx, cy, s * 0.42);
    inked(ctx, jersey(c)[1], lw * 0.7);
    circle(ctx, cx, cy - s * 0.1, s * 0.2);
    inked(ctx, SKIN[c.id % SKIN.length], lw * 0.5);
  });
  ctx.restore();
}
