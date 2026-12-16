// The rafts that carry men off a ship going down, in pixel art: a crude
// platform of spars and planks lashed together, its ends ragged, with a jury
// mast and a scrap of sail, the sea washing at its edges, and every man aboard
// drawn as he is on a deck: upright on the screen, in his own ship's colours.
// They are castaways, not a crew at work, so they sit, kneel, slump with a head
// in one hand, lie spent, reach out, and one stands on a cask waving a rag at
// the nearest ship.
//
// Only draws: who is on the raft and where it drifts are boarding.js's business.

import { RAMPS, word } from './palette.js';
import { artLevel, snapper, canvasOf, hash } from './pixels.js';
import { FIG_K, lookOf, figureSprite, smallSprite, lyingSprite, viewFor, ink } from './crewArt.js';
import { DETAIL, TEAMS } from './shipArt.js';

const R = RAMPS;
const VIEWS = ['front', 'right', 'left', 'back', 'front', 'right', 'left'];
const BARREL = 0.38; // the height of the cask he stands on, in figure units
const SWAY = 0.06;   // how far the raft rocks on the swell, in radians

const plans = new Map();    // raft id -> where everything is, for the men aboard
const pictures = new Map(); // raft id -> the platform painted at a level of detail

/**
 * Where everything is on a raft of `n` men, in its own frame (u along it, v
 * across, in world units): its size, its timbers, its mast and cask, and a
 * place and an attitude for each man. The first man stands on the cask and
 * hails; the second kneels beside him reaching out; the rest sit, slump, lie
 * or reach as chance has it. Kept steady for a raft, so no one shifts about.
 */
function planOf(raft) {
  const n = raft.men.length;
  let plan = plans.get(raft.id);
  if (plan?.n === n) return plan;
  const id = raft.id;
  const area = Math.max(8, n * 3 + 5);
  const L = Math.sqrt(area * 1.6);
  const W = area / L;
  // The timbers: lengths along her, some longer, some cut short, so her ends are ragged.
  const nb = Math.max(4, Math.round(W / 0.55));
  const beams = [];
  for (let b = 0; b < nb; b++) {
    const short = hash(id, b, 3) < 0.25 ? 0.9 : 0;
    beams.push({ u0: -L / 2 - 0.7 * hash(id, b, 1) + (b % 3 === 0 ? short : 0), u1: L / 2 + 0.7 * hash(id, b, 2) - (b % 3 === 1 ? short : 0) });
  }
  const mast = { u: 0.05 * L, v: -0.12 * W };
  const cask = { u: 0.34 * L, v: 0.16 * W };
  // Places for the men: a loose grid over the platform, jittered, clear of the mast and the cask.
  const cols = Math.max(1, Math.round(Math.sqrt((n + 2) * (L / W))));
  const rows = Math.max(1, Math.ceil((n + 2) / cols));
  let spots = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const u = -L / 2 + 0.6 + ((c + 0.5) / cols) * (L - 1.2) + (hash(id, r * 31 + c, 4) - 0.5) * 0.45;
      const v = -W / 2 + 0.5 + ((r + 0.5) / rows) * (W - 1) + (hash(id, r * 31 + c, 5) - 0.5) * 0.35;
      if (Math.hypot(u - mast.u, v - mast.v) < 0.55 || Math.hypot(u - cask.u, v - cask.v) < 0.7) continue;
      spots.push({ u, v, k: hash(id, r * 31 + c, 6) });
    }
  }
  spots.sort((a, b) => a.k - b.k);
  const men = [];
  for (let i = 0; i < n; i++) {
    if (i === 0) {
      men.push({ u: cask.u, v: cask.v, role: 'hail', view: null });
      continue;
    }
    const at = spots[(i - 1) % Math.max(1, spots.length)] ?? { u: 0, v: 0 };
    const r = hash(id, i, 7);
    const role = i === 1 ? 'reach' : r < 0.28 ? 'lie' : r < 0.48 ? 'despair' : r < 0.78 ? 'sit' : 'reach';
    men.push({ u: at.u, v: at.v, role, view: VIEWS[Math.floor(hash(id, i, 8) * VIEWS.length)] });
  }
  plan = { n, L, W, beams, mast, cask, men };
  plans.set(raft.id, plan);
  if (plans.size > 40) plans.delete(plans.keys().next().value);
  return plan;
}

/**
 * The raft itself, seen from above at `art` pixels a unit: its timbers, the
 * planks lashed across them, the jury mast and its patched sail bellying, and
 * the cask, each outlined in a darker colour of its own.
 */
function platform(raft, plan, art) {
  const key = `${plan.n}|${art}`;
  let pic = pictures.get(raft.id);
  if (pic?.key === key) return pic;
  const { L, W, beams, mast, cask } = plan;
  const gw = Math.ceil((L + 3) * art) + 2;
  const gh = Math.ceil((W + 2) * art) + 2;
  const ramp = new Array(gw * gh).fill(null);
  const tone = new Int8Array(gw * gh);
  const px = 1 / art;
  const nb = beams.length;
  const bw = W / nb;
  const yard = W * 0.44;
  const crosses = [-0.36 * L, 0.02 * L, 0.4 * L];
  for (let j = 0; j < gh; j++) {
    const v = (j + 0.5 - gh / 2) / art;
    for (let i = 0; i < gw; i++) {
      const u = (i + 0.5 - gw / 2) / art;
      const k = j * gw + i;
      let r = null;
      let t = 0;
      // The timbers, a dark seam between each, the sawn ends darker.
      const b = Math.floor((v + W / 2) / bw);
      if (b >= 0 && b < nb && u >= beams[b].u0 && u <= beams[b].u1) {
        const across = (v + W / 2) / bw - b;
        r = 'wood';
        t = across * bw < Math.max(px, 0.1) ? 1 : (b % 2 ? 4 : 3) - (hash(Math.floor(u * 1.5), b, raft.id) < 0.2 ? 1 : 0);
        if (u - beams[b].u0 < Math.max(px, 0.12) || beams[b].u1 - u < Math.max(px, 0.12)) t = 2;
      }
      // Planks lashed across the timbers, with rope where they cross.
      for (const cu of crosses) {
        if (Math.abs(u - cu) < 0.26 && Math.abs(v) < W / 2 + 0.2) {
          r = 'wood';
          t = 5;
          const mid = ((v + W / 2) / bw) % 1;
          if (Math.abs(u - cu) < Math.max(px * 0.6, 0.08) && Math.abs(mid - 0.5) < 0.25 && Math.floor((v + W / 2) / bw) % 2 === 0) { r = 'canvas'; t = 1; }
        }
      }
      // The cask he stands on, its hoops.
      const dc = Math.hypot(u - cask.u, v - cask.v);
      if (dc < 0.42) { r = dc > 0.3 ? 'iron' : 'wood'; t = dc > 0.3 ? 2 : 4; }
      // The jury mast, a spar for a yard, and a ragged sail bellying from it.
      const du = u - mast.u;
      const dv = (v - mast.v) / yard;
      if (Math.abs(dv) < 1) {
        const belly = 0.85 * (1 - dv * dv);
        if (du >= 0 && du < belly && hash(Math.floor(u * 2.2), Math.floor(v * 2.2), raft.id + 9) > 0.12) {
          r = 'canvas';
          t = du > belly * 0.55 ? 3 : 2;
          if (Math.abs(dv) > 0.55 && Math.abs(dv) < 0.75 && du < belly * 0.5) { r = 'canvas'; t = 1; } // a patch
        }
        if (Math.abs(du) < Math.max(px * 0.6, 0.08)) { r = 'wood'; t = 1; }
      }
      if (Math.hypot(du, v - mast.v) < 0.18) { r = 'wood'; t = 0; }
      if (r) { ramp[k] = r; tone[k] = t; }
    }
  }
  // Each shape outlined in a darker colour of its own, where it meets the sea or another shape.
  const words = new Uint32Array(gw * gh);
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      const k = j * gw + i;
      const r = ramp[k];
      if (!r) continue;
      const at = (di, dj) => (i + di < 0 || j + dj < 0 || i + di >= gw || j + dj >= gh ? null : ramp[k + dj * gw + di]);
      const near = [at(-1, 0), at(1, 0), at(0, -1), at(0, 1)];
      const open = near.some((q) => !q);
      const other = near.some((q) => q && q !== r);
      const t = open ? (r === 'wood' ? 1 : Math.max(0, tone[k] - 2)) : other && r !== 'wood' ? Math.max(0, tone[k] - 1) : tone[k];
      words[k] = word(R[r][Math.min(R[r].length - 1, t)]);
    }
  }
  pic = { key, cv: canvasOf(words, gw, gh), w: gw, h: gh };
  pictures.set(raft.id, pic);
  if (pictures.size > 40) pictures.delete(pictures.keys().next().value);
  return pic;
}

/**
 * How a castaway holds himself, in his own frame (forward, to his right, up,
 * in figure units), as ShipArt#pose gives a man at his work. `t` is the time,
 * for the hailing arm and the reaching ones.
 */
function castawayPose(role, t, seed) {
  const p = { hands: [], feet: [], hop: 0, lean: 0, crouch: 0, look: 0, props: [] };
  if (role === 'hail') {
    // On the cask, one arm high waving a rag, the other half raised.
    const wave = Math.round(Math.sin(t * 5 + seed) * 3) / 3;
    const hf = 0.08 + 0.12 * wave;
    const hu = 1.28;
    p.hop = BARREL;
    p.feet = [[0, -0.1], [0, 0.1]];
    p.hands = [[0.12, -0.32, 0.82], [hf, 0.3, hu]];
    p.props.push({ at: [-0.4, 0], prims: [
      { box: [0, 0, BARREL / 2 - p.hop], w: 9, h: 7, col: ink('wood', 3) },
      { line: [[-0.3, 0, BARREL * 0.7 - p.hop], [0.3, 0, BARREL * 0.7 - p.hop]], col: ink('iron', 1) },
      { line: [[-0.3, 0, BARREL * 0.25 - p.hop], [0.3, 0, BARREL * 0.25 - p.hop]], col: ink('iron', 1) },
    ] });
    const fly = -0.1 * wave;
    p.props.push({ at: [hf, 0.3], prims: [
      { line: [[hf, 0.3, hu], [hf + 0.25 + fly, 0.5, hu - 0.05], [hf + 0.2 + fly, 0.62, hu - 0.22]], col: ink('white', 4), w: 2 },
      { line: [[hf, 0.32, hu - 0.12], [hf + 0.16 + fly, 0.48, hu - 0.24]], col: ink('red', 3), w: 2 },
    ] });
    return p;
  }
  if (role === 'reach') {
    // Kneeling, an arm out and up toward a sail, the other hand on his knee.
    const lift = 0.05 * Math.sin(t * 1.3 + seed);
    p.crouch = 1;
    p.feet = [[-0.18, -0.1], [-0.18, 0.1]];
    p.hands = [[0.14, -0.22, 0.3], [0.3, 0.24, 1.1 + lift]];
    p.lean = 0.08;
    return p;
  }
  // Sitting on the timbers, legs out before him.
  p.crouch = 1;
  p.hop = -0.12;
  p.feet = [[0.3, -0.12, 0.12], [0.3, 0.12, 0.12]];
  if (role === 'despair') {
    // Slumped forward, head in one hand.
    p.lean = 0.16;
    p.hands = [[0.14, 0.04, 0.74], [0.22, -0.14, 0.3]];
  } else {
    p.hands = [[0.22, -0.14, 0.3], [0.22, 0.14, 0.3]];
  }
  return p;
}

/**
 * A raft of men off a ship that went down, at (x, y) on the canvas, `s` CSS
 * pixels to a unit, rocking on the swell. `toward` is the angle on the map to
 * the nearest ship, which the man on the cask hails and the kneeling men
 * reach for (null if there is none).
 */
export function drawRaft(ctx, raft, { x, y, s, time, toward = null }) {
  const art = artLevel(s);
  if (art < DETAIL.marker) return;
  const p = s / art;
  const dev = snapper(ctx);
  const plan = planOf(raft);
  const pic = platform(raft, plan, art);
  const rot = raft.id * 1.3 + Math.sin(time * 0.7 + raft.id) * SWAY;
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(p, p);
  ctx.drawImage(pic.cv, -pic.w / 2, -pic.h / 2);
  ctx.restore();
  const cs = Math.cos(rot);
  const sn = Math.sin(rot);
  const at = (u, v) => [x + (u * cs - v * sn) * s, y + (u * sn + v * cs) * s];
  // The sea washing over her edges, a fleck of foam here and there coming and going.
  const edge = 2 * (plan.L + plan.W);
  const flecks = Math.round(edge * 1.5);
  ctx.fillStyle = R.white[5];
  for (let i = 0; i < flecks; i++) {
    if (Math.sin(time * 2.1 + i * 2.3 + raft.id) < 0.45) continue;
    let d = (i / flecks) * edge;
    let u;
    let v;
    if (d < plan.L) { u = -plan.L / 2 + d; v = -plan.W / 2 - 0.15; } else if ((d -= plan.L) < plan.W) { u = plan.L / 2 + 0.3; v = -plan.W / 2 + d; } else if ((d -= plan.W) < plan.L) { u = plan.L / 2 - d; v = plan.W / 2 + 0.15; } else { d -= plan.L; u = -plan.L / 2 - 0.3; v = plan.W / 2 - d; }
    const [fx, fy] = at(u, v);
    const n = art >= 3 ? 2 : 1;
    ctx.fillRect(dev(fx - (n * p) / 2), dev(fy - (n * p) / 2), dev(n * p), dev(n * p));
  }
  // The men, nearer the bottom of the screen in front, and the man on his cask over all.
  const set = art >= DETAIL.xl ? 'xl' : art >= DETAIL.mid ? 'mid' : art >= DETAIL.small ? 'small' : art >= DETAIL.tiny ? 'tiny' : 'dot';
  const hopeful = toward == null ? null : viewFor(toward);
  const men = raft.men.map((c, i) => {
    const m = plan.men[i];
    const [mx, my] = at(m.u, m.v);
    return { c, m, mx, my };
  }).sort((a, b) => (a.m.role === 'hail') - (b.m.role === 'hail') || a.my - b.my); // the man on the cask stands above them all
  for (const { c, m, mx, my } of men) {
    const look = lookOf(c);
    const view = (m.role === 'hail' || m.role === 'reach') && hopeful ? hopeful : m.view ?? 'front';
    if (set === 'dot') {
      ctx.fillStyle = (TEAMS[c.team] ?? TEAMS.player).dot;
      const lift = m.role === 'hail' ? p : 0;
      ctx.fillRect(dev(mx - p / 2), dev(my - p / 2 - lift), dev(p), dev(p));
      continue;
    }
    if (set === 'xl') {
      const sp = m.role === 'lie' ? lyingSprite(look) : figureSprite(look, castawayPose(m.role, time, c.id), view, { K: FIG_K, blink: m.role === 'despair' });
      ctx.drawImage(sp.cv, dev(mx - sp.ax * p), dev(my - sp.ay * p), dev(sp.w * p), dev(sp.h * p));
      continue;
    }
    // Further off, the smaller pictures: sitting and kneeling men show only above the waist.
    if (m.role === 'lie') {
      const sp = smallSprite(look, set, 'front', false, true);
      ctx.drawImage(sp.cv, dev(mx - sp.ax * p), dev(my - sp.ay * p), dev(sp.w * p), dev(sp.h * p));
      continue;
    }
    const sp = smallSprite(look, set, view);
    if (m.role === 'hail') {
      // On his cask, a rag waving over his head.
      const bw = Math.max(2, Math.round(art * 0.55));
      const bh = Math.max(2, Math.round(art * 0.4));
      ctx.fillStyle = R.wood[0];
      ctx.fillRect(dev(mx - (bw * p) / 2 - p), dev(my - bh * p - p), dev((bw + 2) * p), dev((bh + 1) * p));
      ctx.fillStyle = R.wood[4];
      ctx.fillRect(dev(mx - (bw * p) / 2), dev(my - bh * p), dev(bw * p), dev(bh * p));
      ctx.fillStyle = R.iron[1];
      ctx.fillRect(dev(mx - (bw * p) / 2), dev(my - Math.ceil(bh / 2) * p), dev(bw * p), dev(p));
      const top = my - bh * p;
      ctx.drawImage(sp.cv, dev(mx - sp.ax * p), dev(top - sp.ay * p), dev(sp.w * p), dev(sp.h * p));
      const side = Math.sin(time * 5 + c.id) > 0 ? 1 : -1;
      const rx = side > 0 ? mx + (sp.w / 2 - 2) * p : mx - (sp.w / 2 + 1) * p;
      const ry = top - (sp.ay + 1) * p;
      ctx.fillStyle = R.ink[0];
      ctx.fillRect(dev(rx - p), dev(ry - p), dev(5 * p), dev(4 * p));
      ctx.fillStyle = R.white[5];
      ctx.fillRect(dev(rx), dev(ry), dev(3 * p), dev(2 * p));
      ctx.fillStyle = R.red[3];
      ctx.fillRect(dev(rx), dev(ry + p), dev(3 * p), dev(p));
      continue;
    }
    const keep = m.role === 'reach' ? 0.72 : 0.6;
    const hh = Math.max(1, Math.round(sp.h * keep));
    ctx.drawImage(sp.cv, 0, 0, sp.w, hh, dev(mx - sp.ax * p), dev(my - hh * p), dev(sp.w * p), dev(hh * p));
  }
}
