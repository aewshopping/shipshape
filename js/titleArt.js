// The picture on the start screen: the Kestrel and the Black Gannet yardarm
// to yardarm, broadsides thundering, shot in the air and splashes all about,
// painted once by the same hands that draw the battle map (the sea, the ships
// and their crews at the guns, the smoke). It draws only while the start
// screen is shown, and only when asked, so it costs the battery nothing.

import { Ship } from './ship.js';
import { ShipArt, layShadows } from './shipArt.js';
import { Sea } from './sea.js';
import { Effects } from './effects.js';
import { SIDES } from './config.js';
import { settleScale } from './pixels.js';

/** The picture's width over its height, and how many world units fit across it. */
const ASPECT = 1.7;
const SPAN = 76;

/**
 * A ship for the picture, her crew at quarters: the guns on `facing` manned,
 * the other hands at the rail with their muskets.
 */
function ship(name, team, x, y, heading, facing) {
  const s = new Ship({ name, team, x, y, heading });
  s.speed = 8;
  const active = Object.fromEntries(SIDES.map((side) => [side, side === facing]));
  s.board.update(0, { facing, active });
  for (const c of s.board.crew) {
    c.x = c.task.x;
    c.y = c.task.y;
    c.atPost = true;
  }
  return s;
}

/** Paint the start screen's picture into `canvas`, sized to the box it's laid out in. */
export function paintTitle(canvas) {
  if (!canvas) return;
  const w = canvas.clientWidth || 320;
  const h = Math.round(w / ASPECT);
  canvas.style.height = `${h}px`;
  const pr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * pr);
  canvas.height = Math.round(h * pr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(pr, 0, 0, pr, 0, 0);

  // A view the painters understand: world units to the picture's pixels.
  const scale = settleScale(w / SPAN, pr); // a pixel of art a whole number of screen pixels, so the art is crisp
  const cam = {
    scale,
    toScreen: (x, y) => ({ x: w / 2 + x * scale, y: h / 2 + y * scale }),
    toWorld: (px, py) => ({ x: (px - w / 2) / scale, y: (py - h / 2) / scale }),
  };

  // Close-hauled on the same tack, a little apart, the Kestrel a length ahead.
  const head = -0.22;
  const ux = Math.cos(head);
  const uy = Math.sin(head);
  const at = (along, across) => ({ x: ux * along - uy * across, y: uy * along + ux * across });
  const k = at(8, -12.5);
  const g = at(-8, 12.5);
  const kestrel = ship('Kestrel', 'player', k.x, k.y, head, 'starboard');
  const gannet = ship('Black Gannet', 'enemy', g.x, g.y, head, 'port');
  kestrel.foe = gannet;
  gannet.foe = kestrel;

  // The Kestrel's broadside going off down her side (each gun's flash and
  // smoke drawn at its muzzle), the Gannet's guns still smoking from hers.
  const fire = (s, side, ages) => {
    s.board.guns.filter((gun) => gun.side === side).forEach((gun, i) => {
      gun.firedAge = ages[i];
      gun.loaded = null;
    });
  };
  fire(kestrel, 'starboard', [0.03, 0.08, 0.13, 0.35, 0.5]);
  fire(gannet, 'port', [0.5, 0.6, 0.7, 0.8, 0.9]);
  // Shot in the air between them, and the sea thrown up where it fell short.
  const fx = new Effects();
  fx.syncBalls([
    { x: 4, y: -3.5, h: 3.4, ammo: 'round', t: 0, spin: 0 },
    { x: -2, y: 1, h: 3, ammo: 'round', t: 0, spin: 0 },
    { x: 10, y: 3.5, h: 2.6, ammo: 'round', t: 0, spin: 0 },
  ]);
  for (const [x, y] of [[19, 7], [-17, -5], [29, -11], [-28, 10]]) fx.splash(x, y);
  // Each gun that has just gone off: its flash and smoke at the muzzle.
  for (const s of [kestrel, gannet]) {
    const c = Math.cos(s.heading);
    const sn = Math.sin(s.heading);
    for (const gun of s.board.guns) {
      if (!(gun.firedAge < 0.6)) continue;
      const out = Math.sign(gun.y);
      const ly = gun.y + out * 2.9;
      fx.muzzle({ x: s.x + gun.x * c - ly * sn, y: s.y + gun.x * sn + ly * c, dirX: -sn * out, dirY: c * out, h: 1 });
    }
  }
  fx.update(0.12);

  new Sea().draw(ctx, cam, w, h, 1.3, 0);
  fx.drawSurface(ctx, cam);
  const arts = new Map([gannet, kestrel].map((s) => [s, new ShipArt()]));
  layShadows(ctx, (g) => {
    for (const [s, art] of arts) {
      const p = cam.toScreen(s.x, s.y);
      art.drawShadow(g, s, { x: p.x, y: p.y, rot: s.heading, s: scale });
    }
  });
  for (const [s, art] of arts) {
    const p = cam.toScreen(s.x, s.y);
    art.draw(ctx, s, { x: p.x, y: p.y, rot: s.heading, s: scale, time: 0.4, dt: 0 });
  }
  fx.drawAir(ctx, cam);
}
