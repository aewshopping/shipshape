// A port's town as the rules know it (`town` in ports.js): where its walls, its castle and its mole stand, and how high, so that shot from low guns stops against them and a gun raised on a platform fires
// over the roofs. Every house is alike to them. What stands at each point as it's drawn is for its style to say (`barbary.js`, `knights.js`, `garrison.js`, `provence.js`, `ottoman.js`), and `townArt.js` paints it. Nobody holds a town, fights in it, or does it any harm. No DOM here.

import { TERRAIN } from './config.js';
import { boxOf, inBox, inRing } from './util.js';

const SEAWALL = 2; // half the breadth of the wall along the seaward side of the outer quay, units
/** The ring round that wall, from the line it runs along (`pts`): out along its seaward face first and back along the other. */
export function wallRing(pts) {
  const side = (k) => pts.map(([x, y], n) => { const a = pts[Math.max(0, n - 1)], b = pts[Math.min(pts.length - 1, n + 1)], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.sqrt(ex * ex + ey * ey); return [x + (k * SEAWALL * ey) / l, y - (k * SEAWALL * ex) / l]; });
  return [...side(1), ...side(-1).reverse()];
}

/** The storehouses in a row along its mole, their back to the seaward side, and the harbour light by the first of them: how far along the mole (`a`) and toward the port (`b`), units. */
export const SHEDS = { from: 11.5, every: 19, long: 15.5, rows: [1, 2], b0: 4, b1: 11.4 }, LIGHT = { a: 22, b: 7, r: 3.4 };

/** The steps up a quay's or a mole's side from a boat (`stairs` of a town's plan): half their breadth, how far in they're cut and how far out they come down, and how many. */
export const STAIRS = { half: 2.6, deep: 4.6, out: 3.6, steps: 9 };

/** Where a point lies by a flight of steps: `out` from the quay's edge, and `along` it from the middle of them. */
export const byStairs = (s, x, y) => ({ out: (x - s.x) * s.c + (y - s.y) * s.s, along: (y - s.y) * s.c - (x - s.x) * s.s });

const ROUND = 16; // sides to a round tower, to the rules
const FEET = { tower: 2.4, mole: 3, quay: 2.4, seawall: 1.5, castle: 6, walls: 3.5 }; // units about its walls that belong to them: their foot leans out so far, and boulders are tipped along the castle's

const TOWER = { castle: 10.5, walls: 7 }; // ...and about each corner of the castle and the town, where a bastion or a tower stands out

/** Half the room a heap of goods on a quay takes up, across the screen and down it, units: a man goes round it. */
const GOODS_ROOM = [2.2, 1.1];
/** Half the length and breadth of what stands along a harbour's quays (`dockside` of a town's plan), units; the length of a shed, a ropewalk, a storehouse (`hall`) or a ship on the stocks (`ship`, or a `liner`) is its own. */
export const DOCKSIDE = { shed: [0, 3.2], crane: [1.7, 1.7], light: [1.9, 1.9], ship: [0, 5.2], rope: [0, 3.4], hall: [0, 4.6], liner: [0, 6.5] };
/** Where a point lies in the frame of one of them: along it and across, and how far within its edge. */
export const byDockside = (d, x, y) => { const [hu, hv] = DOCKSIDE[d.what], u = (x - d.x) * d.c + (y - d.y) * d.s, v = (y - d.y) * d.c - (x - d.x) * d.s; return { u, v, in: Math.min((hu || d.long / 2) - Math.abs(u), hv - Math.abs(v)) }; };

export class Town {
  /** `plan` is the town of a port's recipe, in the frame of the land: `walls` (or those of each of its `wards`), `castle`, a round `tower`, `mole` and each of its `quays` a ring of points, and `seawall` a line of them (or `seawalls`, a line for each of several moles). Any but its walls it may be without. */
  constructor(plan) {
    this.plan = plan;
    const part = (k, high, of, ring = plan[k]) => ({ name: k, ring, high, of, feet: (k === 'quay' && plan.sheer) || FEET[k], box: boxOf(ring), near: boxOf(ring, FEET[k] + 8), towers: TOWER[k] });
    this.parts = [...(plan.castle ? [part('castle', TERRAIN.keep, 'sandstone')] : []), ...(plan.tower ? [part('tower', TERRAIN.keep, 'lime', Array.from({ length: ROUND }, (_, k) => [plan.tower.x + plan.tower.r * Math.cos((k * 2 * Math.PI) / ROUND), plan.tower.y + plan.tower.r * Math.sin((k * 2 * Math.PI) / ROUND)]))] : []), ...(plan.wards ?? [plan]).map((w) => part('walls', TERRAIN.house, 'tufa', w.walls)), ...(plan.seawall ? [part('seawall', TERRAIN.house, 'tufa', wallRing(plan.seawall))] : []), ...(plan.seawalls ?? []).map((line) => part('seawall', TERRAIN.house, 'lime', wallRing(line))), ...(plan.mole ? [part('mole', TERRAIN.mole, 'tufa')] : []), ...plan.quays.map((ring) => part('quay', TERRAIN.mole, 'tufa', ring))];
    this.box = boxOf(this.parts.flatMap((p) => p.ring), 10);
  }

  /** Whether a point is in one of the mole's storehouses, or the harbour light, or anything else that stands along the quays. */
  housed(x, y) {
    if (this.plan.dockside?.some((d) => byDockside(d, x, y).in > 0) || this.plan.goods?.some((g) => Math.abs(g.x - x) < GOODS_ROOM[0] && Math.abs(g.y - y) < GOODS_ROOM[1])) return true;
    if (!this.plan.mole) return false;
    const { mole: [[mx, my]], quay: [qx, qy] } = this.plan, l = Math.sqrt(qx * qx + qy * qy);
    const a = ((x - mx) * qx + (y - my) * qy) / l, b = ((y - my) * qx - (x - mx) * qy) / l, n = Math.floor((a - SHEDS.from) / SHEDS.every);
    return (SHEDS.rows.includes(n) && a - SHEDS.from - n * SHEDS.every < SHEDS.long && b > SHEDS.b0 && b < SHEDS.b1) || (a - LIGHT.a) ** 2 + (b - LIGHT.b) ** 2 < LIGHT.r ** 2;
  }

  #at(x, y) {
    return inBox(this.box, x, y) ? this.parts.find((p) => inBox(p.box, x, y) && inRing(p.ring, x, y).d > 0) : null;
  }

  /** How high it stands at a point, to a ball; 0 off it. */
  tall(x, y) { return this.#at(x, y)?.high ?? 0; }

  /** What a ball strikes there (`CLODS`, effects.js), or null. */
  of(x, y) { return this.#at(x, y)?.of ?? null; }

  /** How far within the foot of its walls a point lies; -Infinity well off it. */
  under(x, y) {
    let d = -Infinity;
    if (inBox(this.box, x, y)) for (const p of this.parts) if (inBox(p.near, x, y)) d = Math.max(d, inRing(p.ring, x, y).d + p.feet, ...(p.towers ? p.ring.map(([a, b]) => p.towers - Math.sqrt((x - a) ** 2 + (y - b) ** 2)) : []));
    return d;
  }
}
