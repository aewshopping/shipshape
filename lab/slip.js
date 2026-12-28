// What the shipbuilder's pages share: ships built by the game's own rules and drawn by its own painters, in pictures a
// row at a time. The page has a `#out` to put the rows in.
import { SIM_STEP } from '../js/config.js';
import { RAMPS } from '../js/palette.js';
import { ART_UNIT } from '../js/pixels.js';
import { shipOptions } from '../js/shipyard.js';
import { commandFromUV } from '../js/movement.js';
import { Ship } from '../js/ship.js';
import { ShipArt } from '../js/shipArt.js';
import { layShadows } from '../js/shadows.js';

export const pr = Math.max(1, Math.round(devicePixelRatio || 1));

let ids = 0;
/** A ship at (x, y), her people at their posts after a second or so. */
export function build(d, { team = 'player', x = 0, y = 0, heading = 0, foe = null, crew = true, hands = d.crew } = {}) {
  const s = new Ship({ name: 'Trial', team, x, y, heading, idBase: 200 * ids++, ...shipOptions(d), crew: hands });
  s.orders.port = s.orders.starboard = false;
  s.foe = foe;
  s.speed = 0;
  s.command = commandFromUV(0, 0, s);
  s.beginTurn();
  for (let t = 0; t < 1.5; t += SIM_STEP) s.step(SIM_STEP);
  Object.assign(s, { x, y, heading });
  if (!crew) for (const c of s.board.crew) c.gone = !(c.alive = false);
  return s;
}

/** The sea and what else is under her: a list of [ramp, tone, share of the height], top to bottom. */
export const SEA = [['sea', 3, 1]];
export const GROUNDS = [['sea', 3, 1], ['shoal', 2, 1], ['beach', 3, 1], ['jungle', 3, 1]];

export let row = null;
/** A new row of pictures. */
export function head(title) {
  const el = document.createElement('section');
  el.innerHTML = '<h2></h2><div class="pics"></div>';
  el.style.marginBottom = '22px';
  el.firstChild.textContent = title;
  document.getElementById('out').append(el);
  row = el.lastChild;
}

/**
 * A picture of `ships` in a box `w` by `h` units, `d` device pixels to a pixel of art, over `ground`. Each ship is
 * drawn as the map draws her, shadows first. `with` is given the canvas and the camera last.
 */
export function picture(caption, ships, { w, h, d = 2, ground = SEA, sink = 0, auto = false, ghost = false, dt = 0.1, after = null } = {}) {
  const P = ships[0]?.plan;
  const reach = w ?? Math.max(...ships.map((s) => Math.max(s.plan.length, ...s.plan.masts.map((m) => 2 * m.yard)))) + 13;
  w ??= reach;
  h ??= Math.max(P.beam + 9, ...P.masts.map((m) => 3.4 * m.yard + 5));
  const s = (d * ART_UNIT) / pr;
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * s * pr);
  cv.height = Math.round(h * s * pr);
  cv.style.width = `${cv.width / pr}px`;
  cv.style.height = `${cv.height / pr}px`;
  const ctx = cv.getContext('2d');
  let y = 0;
  const all = ground.reduce((sum, g) => sum + g[2], 0);
  for (const [ramp, tone, share] of ground) {
    ctx.fillStyle = RAMPS[ramp][tone];
    ctx.fillRect(0, y, cv.width, cv.height);
    y += (cv.height * share) / all;
  }
  ctx.setTransform(pr, 0, 0, pr, 0, 0);
  const cam = {
    scale: s, dpr: pr, w: w * s, h: h * s,
    toScreen: (x, yy) => ({ x: Math.round((w / 2 + x) * s * pr) / pr, y: Math.round((h / 2 + yy) * s * pr) / pr }), inSight: () => true,
  };
  const set = ships.map((ship) => ({ ship, art: new ShipArt(), at: { ...cam.toScreen(ship.x, ship.y), rot: ship.heading, s, sink } }));
  if (!ghost) layShadows(ctx, (g) => { for (const v of set) v.art.drawShadow(g, v.ship, { ...v.at, sink }); });
  for (const v of set) v.art.draw(ctx, v.ship, { ...v.at, time: 1, dt, auto, ghost });
  after?.(ctx, cam, ships);
  const fig = document.createElement('figure');
  const cap = document.createElement('figcaption');
  cap.textContent = caption;
  fig.append(cv, cap);
  row.append(fig);
}

/** Every mast gone, stump and all cleared from the picture, so her deck can be seen. */
export const bare = (s) => { for (const m of s.board.masts) Object.assign(m, { up: false, cut: true }); return s; };
