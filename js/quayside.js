// Somebody waiting on a quay to be fetched, a soldier at either elbow, and, once one of his ships has them aboard, standing by her wheel (`play.fetch`, campaign.js); and the
// broken ships that lie in the shallows where there's been a battle already. All only for the look of it: who has been fetched, and by whom, is `staged.js`'s to say.

import { drawMan } from './crewArt.js';
import { DAY } from './palette.js';
import { ART_UNIT, MEN_AT } from './pixels.js';
import { Ship } from './ship.js';
import { ShipView } from './shipView.js';
import { designOf, fit, shipOptions } from './shipyard.js';

/** Who's waited for, as a man on the map: an admiral, and two Frenchmen who'd sooner he stayed. */
const GUEST = { team: 'player', id: 1, admiral: true, alive: true };
const GUARDS = [{ team: 'enemy', id: 4, alive: true }, { team: 'enemy', id: 9, alive: true }];
/** Units between one of them and the next; and the pixels of the screen over his head that his name's written at. */
const ELBOW = 1.5;
const OVER = 24;
const GOLD = '#ffcf5a';
const DARK = 'rgba(8, 24, 40, 0.85)';

/** Run `paint(x, y, d)` with the canvas in the screen's own pixels, a man's feet at (x, y) for a point of the world, and `d` of them to a pixel of art: never so few he couldn't be made out. */
function standing(ctx, cam, pr, [wx, wy], paint) {
  const p = cam.toScreen(wx, wy), d = Math.max(MEN_AT, Math.round((cam.scale * pr) / ART_UNIT));
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  paint(Math.round(p.x * pr), Math.round(p.y * pr), d);
  ctx.restore();
}

/** A word in gold over a point of the screen, edged dark so it reads over anything. */
function named(ctx, word, x, y) {
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = DARK;
  ctx.strokeText(word, x, y);
  ctx.fillStyle = GOLD;
  ctx.fillText(word, x, y);
}

/** Him on the quay at `fetch.at` between his guards, by name; and, while his rescuers plan (`marked`), how near one of them must come and stop, a dashed ring. */
export function drawWaiting(ctx, cam, pr, { at, within }, name, time, marked) {
  const [x, y] = at, p = cam.toScreen(x, y);
  if (!cam.inSight(x, y, within + 10, 40)) return;
  if (marked) {
    ctx.save();
    ctx.setLineDash([9, 7]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, within * cam.scale, 0, Math.PI * 2);
    for (const [width, stroke] of [[4, DARK], [2, GOLD]]) {
      ctx.lineWidth = width;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
    ctx.restore();
  }
  standing(ctx, cam, pr, at, (fx, fy, d) => {
    const apart = Math.round(Math.max(ELBOW * ART_UNIT, 7)) * d;
    for (const [man, k] of [[GUARDS[0], -1], [GUARDS[1], 1], [GUEST, 0]]) {
      const mx = fx + k * apart;
      if (k) { // (his musket, at the shoulder away from his prisoner)
        ctx.fillStyle = DAY.wood[1];
        ctx.fillRect(mx + k * 3 * d, fy - 7 * d, d, 6 * d);
        ctx.fillStyle = DAY.iron[3];
        ctx.fillRect(mx + k * 3 * d, fy - 10 * d, d, 3 * d);
      }
      drawMan(ctx, man, mx, fy, d, 'front', !k && Math.floor(time / 2.4) % 3 === 0 ? 'reach' : 'stand'); // (he's seen their topsails, and has an arm up)
    }
  });
  named(ctx, name, p.x, p.y - OVER - 8 * (cam.scale / ART_UNIT));
}

/** Where he stands aboard `ship`: a pace to the side of her wheel, clear of the sail. Something for the glass to be trained on, so it goes wherever she does. */
export const passengerOf = (ship) => {
  const x = (ship.plan.helm?.x ?? 0) - 0.5, y = -3.4, c = () => Math.cos(ship.heading), s = () => Math.sin(ship.heading);
  return { name: ship.name, get x() { return ship.x + x * c() - y * s(); }, get y() { return ship.y + x * s() + y * c(); } };
};

/** ...and him there: his name over him from far off, where he'd never be made out. */
export function drawPassenger(ctx, cam, pr, ship, name, time, { scene = false, cheering = false } = {}) {
  const spot = passengerOf(ship), at = [spot.x, spot.y];
  if (ship.sinking || ship.escaped || !cam.inSight(...at, 4, 40)) return;
  const close = (cam.scale * pr) / ART_UNIT >= MEN_AT - 0.01;
  if (close) standing(ctx, cam, pr, at, (fx, fy, d) => drawMan(ctx, GUEST, fx, fy, d, 'front', cheering && Math.floor(time * 2) % 3 ? 'reach' : 'stand'));
  const p = close ? cam.toScreen(...at) : cam.toScreen(ship.x, ship.y);
  if (scene) named(ctx, name, p.x, p.y - OVER - 8 * (cam.scale / ART_UNIT));
  else if (!close) named(ctx, name, p.x, p.y + ship.plan.length * 0.4 * cam.scale + 14);
}

/** The ships lost in the shallows there, each `[hull, x, y, degrees]`: full of water to the gunwales, their masts gone over the side, and nobody in them. No part of the battle, and no rule reads them. */
export function wrecksOf(wrecks) {
  return wrecks.map(([hull, x, y, degrees], k) => {
    const ship = new Ship({ name: 'wreck', team: k % 2 ? 'player' : 'enemy', x, y, heading: (degrees * Math.PI) / 180, idBase: 0, ...shipOptions(fit(designOf(hull))) }), { board } = ship;
    board.crew = [];
    board.captain = null;
    board.water = board.plan.hold;
    board.guns.forEach((g, i) => { g.working = false; if ((i + k) % 3) g.over = true; });
    board.masts.forEach((m, i) => Object.assign(m, { up: false, hp: 0, cloth: 0, bare: (i + k) % 2 === 0 }));
    ship.struck = true;
    ship.riding = true;
    return new ShipView(ship);
  });
}
