// The little boat on the beach where a campaign begins (`beach.js`; the boats ships carry are rowing boats like any, drawn by `ShipArt`), in pixel art: a clinker-built
// hull seen from above, pointed at the bow and square at the transom, her
// thwarts across her, a coxswain in the stern sheets facing forward and the
// hands at the oars facing aft, every man drawn upright on the screen as he
// is on a deck, in his own ship's colours. The oars swing through their
// stroke as the boat goes, and her side's pennant streams from her transom.
//
// Only draws: where she's bound and who is in her are beach.js's business.

import { RAMPS, SHADE, word, onRelight } from './palette.js';
import { ART_UNIT as U, MEN_AT, canvasOf } from './pixels.js';
import { ART, bake, BOAT_PENNANT, TEAM_RAMP } from './sprites.js';
import { drawMan, dotColour, viewFor } from './crewArt.js';
import { fallOf, shaded } from './shadows.js';

const R = RAMPS;
const L = 7;   // her length...
const W = 2.6; // ...and beam, in units
/** The thwarts the rowers sit on, from forward aft (units along her from her middle), and the coxswain's seat. */
const THWARTS = [2.1, 0.8, -0.5, -1.8];
const COX = -2.85;
const STAFF = -3.4; // the pennant's staff, at her transom
const OAR = { reach: 2.2, sweep: 0.55 }; // how far an oar reaches out from the gunwale, and its swing (radians either way)
const SHADOW = 0.45; // units her shadow falls from her: she's low in the water
const FLAG_BEAT = 0.12; // seconds a frame of her pennant's flutter

let hull = null; // the boat painted from above, once in each light
onRelight(() => {
  if (hull) hull.cv.width = hull.cv.height = 0;
  hull = null;
});

/** Half her breadth at `u` along her (from her middle, + toward the bow), or -1 off her ends. */
function halfBeam(u) {
  const t = (u + L / 2) / L; // 0 at the transom, 1 at the stem
  if (t < 0 || t > 1) return -1;
  const bow = t > 0.55 ? Math.cos(((t - 0.55) / 0.45) * (Math.PI / 2)) ** 0.9 : 1;
  return (W / 2) * (0.82 + 0.18 * Math.min(1, t / 0.2)) * bow;
}

/** The boat from above: her gunwale lit along the side toward the sun, her side inside it, the bottom boards and the thwarts; and below that, her shadow. */
function hullPicture() {
  if (hull) return hull;
  const w = Math.ceil((L + 1) * U) + 2;
  const h = Math.ceil((W + 1) * U) + 2;
  const words = new Uint32Array(w * h * 2);
  for (let j = 0; j < h; j++) {
    const v = (j + 0.5 - h / 2) / U;
    for (let i = 0; i < w; i++) {
      const u = (i + 0.5 - w / 2) / U;
      const hb = halfBeam(u);
      if (hb < 0 || Math.abs(v) > hb) continue;
      const rim = hb - Math.abs(v);
      let t;
      if (rim < 0.2) t = v < 0 ? 4 : 1;   // the gunwale, lit on the side toward the sun
      else if (rim < 0.4) t = 3;          // her side, inside
      else t = j % 2 ? 5 : 4;             // the bottom boards
      for (const x of THWARTS) if (Math.abs(u - x) < 0.12) t = 2;
      if (u < COX + 0.35 && rim >= 0.2) t = 3;
      words[j * w + i] = word(R.wood[t]);
      words[(j + h) * w + i] = word(SHADE);
    }
  }
  hull = { cv: canvasOf(words, w, h * 2), w, h };
  return hull;
}

/**
 * Where each man sits, in her frame (u along her, v across): the coxswain in
 * the stern, then the rowers two to a thwart, then any more crowded into her
 * bottom between them. `oars`: on which sides each rows. Two men alone both
 * row, side by side amidships, and one pulls a pair of oars.
 */
function seats(n) {
  if (n === 1) return [{ u: -0.75, v: 0, role: 'row', oars: [-1, 1] }];
  if (n === 2) return [-1, 1].map((side) => ({ u: -0.75, v: side * 0.62, role: 'row', oars: [side] }));
  const out = [{ u: COX, v: 0, role: 'cox' }];
  for (const x of THWARTS) for (const side of [-1, 1]) out.push({ u: x - 0.25, v: side * 0.62, role: 'row', oars: [side] });
  for (let k = 0; out.length < n; k++) out.push({ u: THWARTS[k % 4] - 0.75, v: ((k >> 2) % 3 - 1) * 0.45, role: 'sit' });
  return out.slice(0, n);
}

/** Her shadow, on the shadows' layer (`layShadows`), for a boat at (x, y) at `s` pixels a unit. */
export function shadeBoat(ctx, boat, { x, y, s }) {
  const m = ctx.getTransform();
  const pr = Math.abs(m.a) || 1;
  const d = (s * pr) / U;
  const off = fallOf(SHADOW, s * pr);
  const X = m.a * x + m.e + off.x;
  const Y = m.d * y + m.f + off.y;
  const pic = hullPicture();
  shaded(X, Y, (Math.hypot(pic.w, pic.h) / 2) * d + 1);
  const c = Math.cos(boat.heading) * d;
  const n = Math.sin(boat.heading) * d;
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(c, n, -n, c, X, Y);
  ctx.drawImage(pic.cv, 0, pic.h, pic.w, pic.h, -pic.w / 2, -pic.h / 2, pic.w, pic.h);
  ctx.setTransform(m);
}

/**
 * A boat at (x, y) on the canvas, `s` CSS pixels to a unit, `boat` her state
 * (heading, the men in her, where the oars are in their stroke); `time`
 * (seconds) for the flutter of her pennant. Her wake is the effects'
 * business; this is the boat, her oars, her pennant and her people.
 */
export function drawBoat(ctx, boat, { x, y, s, time = 0 }) {
  bake();
  const m0 = ctx.getTransform();
  const pr = Math.abs(m0.a) || 1;
  const X = m0.a * x + m0.e;
  const Y = m0.d * y + m0.f;
  const d = (s * pr) / U;
  const k = s * pr;
  const men = boat.men.filter((c) => c.alive);
  const rot = boat.heading;
  const cs = Math.cos(rot);
  const sn = Math.sin(rot);
  const at = (u, v) => [X + (u * cs - v * sn) * k, Y + (u * sn + v * cs) * k];
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(cs * d, sn * d, -sn * d, cs * d, X, Y);
  const pic = hullPicture();
  ctx.drawImage(pic.cv, 0, 0, pic.w, pic.h, -pic.w / 2, -pic.h / 2, pic.w, pic.h);
  // Her pennant at the transom, streaming aft.
  const F = ART.colours;
  const team = boat.guise ? 'neutral' : TEAM_RAMP[boat.team] ? boat.team : 'player';
  const f = Math.floor(time / FLAG_BEAT + boat.id) % BOAT_PENNANT.frames;
  ctx.drawImage(F.atlas, F.boatX + f * BOAT_PENNANT.w, F.row[team], BOAT_PENNANT.w, BOAT_PENNANT.h, Math.round(STAFF * U) - BOAT_PENNANT.w + 1, -1, BOAT_PENNANT.w, BOAT_PENNANT.h);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const place = seats(men.length);
  // The oars: from the thole pins out over the water, swinging fore and aft through the stroke.
  const phase = boat.stroke;
  const n = Math.max(1, Math.round(d));
  if (d >= 1) {
    for (const m of place) for (const side of m.oars ?? []) {
      const a = OAR.sweep * Math.cos(phase * Math.PI * 2);
      const [x0, y0] = at(m.u, side * (W / 2));
      const [x1, y1] = at(m.u - Math.sin(a) * OAR.reach, side * (W / 2 + Math.cos(a) * OAR.reach));
      const q = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / n));
      ctx.fillStyle = R.wood[2];
      for (let i = 0; i <= q; i++) ctx.fillRect(Math.round(x0 + ((x1 - x0) * i) / q - n / 2), Math.round(y0 + ((y1 - y0) * i) / q - n / 2), n, n);
      ctx.fillStyle = R.wood[4];
      ctx.fillRect(Math.round(x1 - n), Math.round(y1 - n), 2 * n, 2 * n);
    }
  }
  // Her people, nearer the bottom of the screen in front. The rowers face aft; the coxswain forward.
  const items = men.map((c, i) => {
    const m = place[i];
    const [mx, my] = at(m.u, m.v);
    return { c, m, mx, my };
  });
  items.sort((a, b) => a.my - b.my);
  if (d < MEN_AT) {
    const dot = Math.max(1, Math.round(d * 2));
    for (const { c, mx, my } of items) {
      ctx.fillStyle = dotColour(c);
      ctx.fillRect(Math.round(mx - dot / 2), Math.round(my - dot), dot, dot);
    }
  } else {
    const aft = viewFor(rot + Math.PI);
    const ahead = viewFor(rot);
    const pull = Math.sin(phase * Math.PI * 2) > 0;
    for (const { c, m, mx, my } of items) {
      if (m.role === 'cox') drawMan(ctx, c, mx, my, n, ahead, 'sit');
      else drawMan(ctx, c, mx, my, n, aft, m.role === 'row' && pull ? 'row' : 'sit');
    }
  }
  ctx.setTransform(m0);
}
