// A port's town as the rules know it (`town` in ports.js): where its walls, its castle and its mole stand, and how high, so that shot from low guns stops against them and a gun raised on a platform fires
// over the roofs. Every house is alike to them. What stands at each point as it's drawn is `barbary.js`, and `townArt.js` paints it. Nobody holds a town, fights in it, or does it any harm. No DOM here.

import { TERRAIN } from './config.js';
import { boxOf, inBox, inRing } from './util.js';

const FEET = { mole: 3, castle: 6, walls: 3.5 }; // units about its walls that belong to them: their foot leans out so far, and boulders are tipped along the castle's

const TOWER = { castle: 10.5, walls: 7 }; // ...and about each corner of the castle and the town, where a bastion or a tower stands out

export class Town {
  /** `plan` is the town of a port's recipe, in the frame of the land: `walls`, `castle` and `mole`, each a ring of points. */
  constructor(plan) {
    this.plan = plan;
    this.parts = [['mole', TERRAIN.mole, 'tufa'], ['castle', TERRAIN.keep, 'sandstone'], ['walls', TERRAIN.house, 'tufa']].map(([k, high, of]) => ({ ring: plan[k], high, of, feet: FEET[k], box: boxOf(plan[k]), near: boxOf(plan[k], FEET[k] + 8), towers: TOWER[k] }));
    this.box = boxOf(this.parts.flatMap((p) => p.ring), 10);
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
