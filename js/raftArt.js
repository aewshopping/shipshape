// The rafts that carry men off a ship going down, in pixel art: a crude
// platform of spars and planks lashed together, its ends ragged, with a jury
// mast standing up from it and a tattered sail, the sea washing at its edges, and every man aboard
// drawn as he is on a deck: upright on the screen, in his own ship's colours.
// They are castaways, not a crew at work, so they sit, kneel, slump with a head
// in one hand, lie spent, reach out, and one stands on a cask waving a rag at
// the nearest ship.
//
// Only draws: who is on the raft and where it drifts are boarding.js's business.

import { RAMPS, word } from './palette.js';
import { artLevel, snapper, canvasOf, drawPicture, hash } from './pixels.js';
import { FIG_K, lookOf, figureSprite, smallSprite, lyingSprite, castawaySprite, viewFor, ink } from './crewArt.js';
import { DETAIL, TEAMS } from './shipArt.js';

const R = RAMPS;
const VIEWS = ['front', 'right', 'left', 'back', 'front', 'right', 'left'];
const BARREL = 0.38; // the height of the cask he stands on, in figure units
const SWAY = 0.06;   // how far the raft rocks on the swell, in radians
// The jury mast and its sail, standing up from the raft, in world units: a spar
// leaning as it was lashed, a yard across it and a square of canvas hanging in rags.
const RIG = { height: 5.2, lean: 0.1, yard: 4.5, span: 1.8, drop: 2.6 };

const plans = new Map();    // raft id -> where everything is, for the men aboard
const pictures = new Map(); // raft id -> the platform painted at a level of detail
const sails = new Map();    // raft id, level and flutter -> the mast and sail standing up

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
 * planks lashed across them, the foot of the jury mast and the cask, each
 * outlined in a darker colour of its own.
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
      // The foot of the jury mast, stepped through the timbers and wedged (the mast and its sail stand up from it, drawn on their own).
      const dm = Math.hypot(u - mast.u, v - mast.v);
      if (dm < 0.3) { r = 'wood'; t = dm < 0.16 ? 0 : 2; }
      if (r) { ramp[k] = r; tone[k] = t; }
    }
  }
  const words = outlined(ramp, tone, gw, gh);
  pic = { key, cv: canvasOf(words, gw, gh), w: gw, h: gh };
  pictures.set(raft.id, pic);
  if (pictures.size > 40) pictures.delete(pictures.keys().next().value);
  return pic;
}

/**
 * A picture's materials (a ramp and a tone a pixel) as colours, each shape
 * outlined in a darker colour of its own where it meets the sea or another shape.
 */
function outlined(ramp, tone, gw, gh) {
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
  return words;
}
/**
 * The jury mast and its tattered sail, standing upright on the screen like the
 * men, at `art` pixels a unit: the spar leaning, the yard across it, and the
 * canvas bellying toward us, lit from the upper left, patched, holed and torn
 * to streamers along its foot, which flutter (`flap`, 0 or 1). { cv, w, h, ax,
 * ay }, the foot of the mast at (ax, ay).
 */
function sailSprite(raft, art, flap) {
  const key = `${raft.id}|${art}|${flap}`;
  let sp = sails.get(key);
  if (sp) return sp;
  const { height, lean, yard, span, drop } = RIG;
  const id = raft.id;
  const pad = 2;
  const w = Math.ceil((2 * span + 0.6 + lean * height) * art) + 2 * pad;
  const h = Math.ceil((height + 0.3) * art) + 2 * pad;
  const ax = pad + Math.ceil((span + 0.3) * art);
  const ay = h - pad;
  const ramp = new Array(w * h).fill(null);
  const tone = new Int8Array(w * h);
  const px = 1 / art;
  for (let j = 0; j < h; j++) {
    const z = (ay - j - 0.5) / art; // height above the raft
    for (let i = 0; i < w; i++) {
      const mx = lean * z;          // the mast's lean at this height
      const dx = (i + 0.5 - ax) / art - mx;
      const k = j * w + i;
      let r = null;
      let t = 0;
      // The canvas: hung from the yard, narrowing a little toward its foot.
      const top = yard - 0.08 * dx;  // the yard droops a little to starboard
      const depth = top - z;
      const half = span * (1 - 0.12 * (depth / drop));
      if (depth >= 0 && depth <= drop + 0.7 && Math.abs(dx) <= half) {
        const strip = Math.floor((dx + span) / 0.32);
        // Torn along the foot: some strips ripped short, a few left hanging in streamers.
        const torn = hash(strip, 3, id) < 0.45 ? 0.25 + 0.9 * hash(strip, 4, id) : 0;
        const streamer = hash(strip, 5, id) > 0.78;
        const flutter = flap * 0.12 * (hash(strip, 6, id) - 0.5);
        let foot = drop - torn + flutter;
        if (streamer) foot = drop + 0.35 + 0.35 * hash(strip, 7, id) + flutter;
        const inStrip = streamer ? Math.abs(((dx + span) / 0.32) % 1 - 0.5) < 0.3 + px : true;
        const hole = hash(Math.floor((dx + 3) / 0.38), Math.floor(depth / 0.38), id + 11) > 0.9 && depth > 0.3 && depth < drop - 0.4;
        if (depth <= foot && (depth <= drop || inStrip) && !hole) {
          r = 'canvas';
          // Bellied toward us: lit on the left, in shade toward the right and low down.
          const u = dx / span;
          t = u < -0.35 ? 3 : u < 0.35 ? 2 : 1;
          if (depth > drop * 0.75 && t > 1) t--;
          // A patch sewn over an old tear, and a seam between the cloths.
          if (u > 0.1 && u < 0.5 && depth > 0.6 && depth < 1.3) t = 1;
          if (art >= 4 && Math.abs((((dx + span) / 0.85) % 1) - 0.5) < px * 0.6) t = Math.max(1, t - 1);
        }
      }
      // The yard across the masthead.
      if (Math.abs(z - (yard - 0.08 * dx) - 0.05) < Math.max(px * 0.6, 0.07) && Math.abs(dx) < span + 0.25) { r = 'wood'; t = 2; }
      // The mast, lit on its left.
      const thick = Math.max(px * 0.6, 0.09);
      if (z >= 0 && z <= height && Math.abs(dx) < thick) { r = 'wood'; t = dx < 0 ? 4 : 2; }
      if (r) { ramp[k] = r; tone[k] = t; }
    }
  }
  const words = outlined(ramp, tone, w, h);
  sp = { cv: canvasOf(words, w, h), w, h, ax, ay };
  sails.set(key, sp);
  if (sails.size > 80) sails.delete(sails.keys().next().value);
  return sp;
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
  // The stays from the masthead to either end of the raft, behind the men.
  const [fx0, fy0] = at(plan.mast.u, plan.mast.v);
  const head = [fx0 + RIG.lean * RIG.height * s, fy0 - RIG.height * s];
  if (art >= DETAIL.dot) {
    ctx.fillStyle = R.wood[1];
    for (const end of [-1, 1]) {
      const [ex, ey] = at(end * (plan.L / 2 - 0.2), plan.mast.v * 0.5);
      const n = Math.ceil(Math.hypot(ex - head[0], ey - head[1]) / p);
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        ctx.fillRect(dev(head[0] + (ex - head[0]) * t - p / 2), dev(head[1] + (ey - head[1]) * t - p / 2), dev(p), dev(p));
      }
    }
  }
  // The mast and its sail behind them all, so no man is ever hidden by the canvas.
  const put = (sp, mx, my) => drawPicture(ctx, sp, dev(mx - sp.ax * p), dev(my - sp.ay * p), dev(sp.w * p), dev(sp.h * p));
  put(sailSprite(raft, art, Math.floor(time * 2 + raft.id) % 2), fx0, fy0);
  // The men, nearer the bottom of the screen in front, and the man on his cask over all.
  const set = art >= DETAIL.xl ? 'xl' : art >= DETAIL.mid ? 'mid' : art >= DETAIL.small ? 'small' : art >= DETAIL.tiny ? 'tiny' : 'dot';
  const hopeful = toward == null ? null : viewFor(toward);
  const items = raft.men.map((c, i) => {
    const m = plan.men[i];
    const [mx, my] = at(m.u, m.v);
    return { c, m, mx, my };
  });
  items.sort((a, b) => (a.m.role === 'hail') - (b.m.role === 'hail') || a.my - b.my);
  for (const { c, m, mx, my } of items) {
    const look = lookOf(c);
    const view = (m.role === 'hail' || m.role === 'reach') && hopeful ? hopeful : m.view ?? 'front';
    if (set === 'dot') {
      ctx.fillStyle = (TEAMS[c.team] ?? TEAMS.player).dot;
      const lift = m.role === 'hail' ? p : 0;
      ctx.fillRect(dev(mx - p / 2), dev(my - p / 2 - lift), dev(p), dev(p));
      continue;
    }
    if (set === 'xl') {
      put(m.role === 'lie' ? lyingSprite(look) : figureSprite(look, castawayPose(m.role, time, c.id), view, { K: FIG_K, blink: m.role === 'despair' }), mx, my);
      continue;
    }
    if (m.role !== 'hail') {
      // Further off, the smaller pictures, legs and all: sitting, kneeling with an arm up, or lying flat out.
      put(castawaySprite(look, set, m.role === 'lie' ? 'lie' : m.role === 'reach' ? 'reach' : 'sit', view), mx, my);
      continue;
    }
    // On his cask, a rag waving over his head.
    const sp = smallSprite(look, set, view);
    const bw = Math.max(2, Math.round(art * 0.55));
    const bh = Math.max(2, Math.round(art * 0.4));
    ctx.fillStyle = R.wood[0];
    ctx.fillRect(dev(mx - (bw * p) / 2 - p), dev(my - bh * p - p), dev((bw + 2) * p), dev((bh + 1) * p));
    ctx.fillStyle = R.wood[4];
    ctx.fillRect(dev(mx - (bw * p) / 2), dev(my - bh * p), dev(bw * p), dev(bh * p));
    ctx.fillStyle = R.iron[1];
    ctx.fillRect(dev(mx - (bw * p) / 2), dev(my - Math.ceil(bh / 2) * p), dev(bw * p), dev(p));
    const top = my - bh * p;
    put(sp, mx, top);
    // The rag, sized to the picture: three pixels by two with a red stripe, then two by one, outlined (a shade
    // below its white, as the men are) but for the smallest.
    const side = Math.sin(time * 5 + c.id) > 0 ? 1 : -1;
    const rw = set === 'mid' ? 3 : 2;
    const rh = set === 'mid' ? 2 : 1;
    const rx = side > 0 ? mx + (sp.w / 2 - 1) * p : mx - (sp.w / 2 - 1 + rw) * p;
    const ry = top - (sp.ay + rh) * p;
    if (set !== 'tiny') {
      ctx.fillStyle = R.white[2];
      ctx.fillRect(dev(rx - p), dev(ry - p), dev((rw + 2) * p), dev((rh + 2) * p));
    }
    ctx.fillStyle = R.white[5];
    ctx.fillRect(dev(rx), dev(ry), dev(rw * p), dev(rh * p));
    ctx.fillStyle = R.red[3];
    ctx.fillRect(dev(rx), dev(ry + (rh - 1) * p), dev(rw * p), dev(p));
  }
}
