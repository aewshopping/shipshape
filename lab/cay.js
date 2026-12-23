// The test island: a small cay with a beach all round it, shelving sand to the east with a long drowned bar running
// off it, and a reef with rocks awash to the west. It's a recipe of the game's own kind (js/chart.js), so the rules
// and the painter take it like any other island.
import { Survey, Island } from '../js/chart.js';

const RECIPE = {
  version: 1, falloff: 'poly', sea: 0.6,
  lobes: [
    { x: 0, y: 0, rx: 62, ry: 50, h: 0.86, c: 1, s: 0 },
    { x: 92, y: 26, rx: 52, ry: 22, h: 0.46, c: 0.96, s: 0.28 },  // the bar: under water all along
    { x: -52, y: -6, rx: 34, ry: 40, h: 0.3, c: 1, s: 0 },        // the reef
  ],
  warp: { amp: 16, scale: 45, seeds: [21, 22] },
  rough: { amp: 0.05, scale: 30, seed: 23 },
  fine: { amp: 0.02, scale: 12, seed: 24 },
  coral: 51,
  awash: { seed: 131, coral: 0.55 },
  skerries: { seed: 141, coral: 2, count: 0 },
  paint: { wet: 5, jungle: 101, palms: 111, ripples: 31 },
  bounds: { minX: -170, minY: -140, maxX: 230, maxY: 150 },
};

/** Coral, and so rock, only on the western side. */
class Cay extends Survey {
  coral(x, y) { return x < -30 ? super.coral(x, y) : Math.min(0.3, super.coral(x, y)); }
}

export const makeCay = () => new Island({ dx: 0, dy: 0, survey: new Cay(RECIPE, 'test-cay') });
