// A ship's boat pulling across between ships, in pixel art: a clinker-built
// hull seen from above, pointed at the bow and square at the transom, her
// thwarts across her, a coxswain at the tiller facing forward and the hands
// at the oars facing aft, every man drawn upright on the screen as he is on a
// deck, in his own ship's colours. The oars swing through their stroke as the
// boat goes, and her side's pennant streams from a staff at her transom.
//
// Only draws: where she's bound and who is in her are boarding.js's business.

import { RAMPS, word } from './palette.js';
import { artLevel, snapper, canvasOf, drawPicture } from './pixels.js';
import { FIG_K, lookOf, figureSprite, castawaySprite, viewFor, ink } from './crewArt.js';
import { DETAIL, TEAMS, drawBoatPennant } from './shipArt.js';
import { TRANSFER } from './config.js';

const R = RAMPS;
const L = TRANSFER.boatLength;
const W = TRANSFER.boatBeam;
/** The thwarts the rowers sit on, from forward aft (units along her from her middle), and the coxswain's seat. */
const THWARTS = [2.1, 0.8, -0.5, -1.8];
const COX = -2.85;
const STAFF = -3.25; // the pennant's staff, at her transom
const OAR = { reach: 2.2, sweep: 0.55 }; // how far an oar reaches out from the gunwale, and its swing (radians either way)

const hulls = new Map(); // level of detail -> the boat painted from above

/** Half her breadth at `u` along her (from her middle, + toward the bow). */
function halfBeam(u) {
  const t = (u + L / 2) / L; // 0 at the transom, 1 at the stem
  if (t < 0 || t > 1) return -1;
  // Full from the transom to past her middle, then drawn in to the stem.
  const bow = t > 0.55 ? Math.cos(((t - 0.55) / 0.45) * (Math.PI / 2)) ** 0.9 : 1;
  return (W / 2) * (0.82 + 0.18 * Math.min(1, t / 0.2)) * bow;
}

/**
 * The boat from above at `art` pixels a unit: her planking (a strake a pixel
 * band, lit along the side toward the sun), the gunwale, the bottom boards and
 * the thwarts, each outlined in a darker colour of its own.
 */
function hullPicture(art) {
  let pic = hulls.get(art);
  if (pic) return pic;
  const gw = Math.ceil((L + 1) * art) + 2;
  const gh = Math.ceil((W + 1) * art) + 2;
  const ramp = new Array(gw * gh).fill(null);
  const tone = new Int8Array(gw * gh);
  const px = 1 / art;
  for (let j = 0; j < gh; j++) {
    const v = (j + 0.5 - gh / 2) / art;
    for (let i = 0; i < gw; i++) {
      const u = (i + 0.5 - gw / 2) / art;
      const hb = halfBeam(u);
      if (hb < 0 || Math.abs(v) > hb) continue;
      const k = j * gw + i;
      const rim = hb - Math.abs(v);
      let t;
      if (rim < Math.max(px, 0.22)) t = v < 0 ? 4 : 2; // the gunwale, lit on the side toward the sun
      else if (rim < Math.max(2 * px, 0.45)) t = 3;   // her side, inside
      else t = Math.floor((v + W) / 0.32) % 2 ? 5 : 4; // the bottom boards
      // The thwarts across her, and the stern sheets.
      for (const x of THWARTS) if (Math.abs(u - x) < Math.max(px * 0.6, 0.17)) t = 2;
      if (u < COX + 0.35 && rim >= Math.max(px, 0.22)) t = 3;
      ramp[k] = 'wood';
      tone[k] = t;
    }
  }
  const words = new Uint32Array(gw * gh);
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      const k = j * gw + i;
      if (!ramp[k]) continue;
      const open = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([di, dj]) => {
        const a = i + di;
        const b = j + dj;
        return a < 0 || b < 0 || a >= gw || b >= gh || !ramp[b * gw + a];
      });
      words[k] = word(R.wood[open ? 0 : tone[k]]);
    }
  }
  pic = { cv: canvasOf(words, gw, gh), w: gw, h: gh };
  hulls.set(art, pic);
  return pic;
}

/**
 * Where each man sits, in her frame (u along her, v across): the coxswain in
 * the stern, then the rowers two to a thwart, then any more crowded into her
 * bottom between them. `oar` for those who row, and on which side.
 */
function seats(n) {
  const out = [{ u: COX, v: 0, role: 'cox' }];
  for (const x of THWARTS) for (const side of [-1, 1]) out.push({ u: x - 0.25, v: side * 0.62, role: 'row', side });
  for (let k = 0; out.length < n; k++) out.push({ u: THWARTS[k % 4] - 0.75, v: ((k >> 2) % 3 - 1) * 0.45, role: 'sit' });
  return out.slice(0, n);
}

/**
 * How a man at an oar holds himself, in his own frame (forward, to his
 * right, up, in figure units), sitting facing aft: `phase` (0 to 1) is where
 * his stroke is, reaching forward for the catch, then lying back to pull.
 */
function rowerPose(phase) {
  const s = Math.sin(phase * Math.PI * 2);
  const reach = 0.3 + 0.16 * s;
  return {
    crouch: 1,
    hop: -0.12,
    lean: 0.12 * s,
    look: 0,
    feet: [[0.32, -0.12, 0.12], [0.32, 0.12, 0.12]],
    hands: [[reach, -0.12, 0.36], [reach, 0.12, 0.36]],
    props: [],
  };
}

/** The coxswain, a hand on the tiller, looking ahead past the rowers. */
function coxPose() {
  return {
    crouch: 1,
    hop: -0.12,
    lean: -0.04,
    look: 0,
    feet: [[0.3, -0.12, 0.12], [0.3, 0.12, 0.12]],
    hands: [[-0.1, 0.22, 0.3], [0.18, -0.16, 0.3]],
    props: [{ at: [-0.2, 0.2], prims: [{ line: [[-0.1, 0.22, 0.3], [-0.45, 0.22, 0.26]], col: ink('wood', 2) }] }],
  };
}

/**
 * A boat at (x, y) on the canvas, `s` CSS pixels to a unit, `boat` her state
 * (heading, the men in her, where the oars are in their stroke); `time`
 * (seconds) for the flutter of her pennant. Her wake is the effects'
 * business; this is the boat, her oars, her pennant and her people.
 */
export function drawBoat(ctx, boat, { x, y, s, time = 0 }) {
  const art = artLevel(s);
  if (art < DETAIL.marker) return;
  const p = s / art;
  const dev = snapper(ctx);
  const men = boat.men.filter((c) => c.alive);
  const rot = boat.heading;
  const cs = Math.cos(rot);
  const sn = Math.sin(rot);
  const at = (u, v) => [x + (u * cs - v * sn) * s, y + (u * sn + v * cs) * s];
  ctx.imageSmoothingEnabled = false;
  if (art < DETAIL.tiny) {
    // Far off: a dot of her timber and one of her people's colour.
    ctx.fillStyle = R.wood[1];
    ctx.fillRect(dev(x - p * 1.5), dev(y - p), dev(3 * p), dev(2 * p));
    ctx.fillStyle = (TEAMS[boat.team] ?? TEAMS.player).dot;
    ctx.fillRect(dev(x - p / 2), dev(y - p / 2), dev(p), dev(p));
    return;
  }
  const pic = hullPicture(art);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(p, p);
  ctx.drawImage(pic.cv, -pic.w / 2, -pic.h / 2);
  ctx.restore();

  const place = seats(men.length);
  // The oars: from the thole pins out over the water, swinging fore and aft through the stroke.
  const phase = boat.stroke;
  ctx.fillStyle = R.wood[2];
  for (const m of place) {
    if (m.role !== 'row') continue;
    const a = OAR.sweep * Math.cos(phase * Math.PI * 2);
    const [x0, y0] = at(m.u, m.side * (W / 2));
    const [x1, y1] = at(m.u - Math.sin(a) * OAR.reach, m.side * (W / 2 + Math.cos(a) * OAR.reach));
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / p));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      ctx.fillRect(dev(x0 + (x1 - x0) * t - p / 2), dev(y0 + (y1 - y0) * t - p / 2), dev(p), dev(p));
    }
    // The blade, a pixel wider, light where it's out of the water.
    ctx.fillStyle = R.wood[4];
    ctx.fillRect(dev(x1 - p), dev(y1 - p), dev(2 * p), dev(2 * p));
    ctx.fillStyle = R.wood[2];
  }

  // Her people, nearer the bottom of the screen in front. The rowers face aft; the coxswain forward.
  const set = art >= DETAIL.xl ? 'xl' : art >= DETAIL.mid ? 'mid' : art >= DETAIL.small ? 'small' : 'tiny';
  const aft = viewFor(rot + Math.PI);
  const ahead = viewFor(rot);
  const items = men.map((c, i) => {
    const m = place[i];
    const [mx, my] = at(m.u, m.v);
    return { c, m, mx, my };
  });
  items.sort((a, b) => a.my - b.my);
  const put = (sp, mx, my) => drawPicture(ctx, sp, dev(mx - sp.ax * p), dev(my - sp.ay * p), dev(sp.w * p), dev(sp.h * p));
  for (const { c, m, mx, my } of items) {
    const look = lookOf(c);
    const view = m.role === 'cox' ? ahead : aft;
    if (set === 'xl') {
      const pose = m.role === 'row' ? rowerPose(phase) : m.role === 'cox' ? coxPose() : rowerPose(0.75);
      put(figureSprite(look, pose, view, { K: FIG_K }), mx, my);
    } else {
      put(castawaySprite(look, set, 'sit', view), mx, my);
    }
  }
  // Her pennant flies above their heads.
  drawBoatPennant(ctx, boat.team, STAFF, { x, y, rot, p, art, time });
}
