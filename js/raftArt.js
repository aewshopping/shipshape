// The rafts that carry men off a ship going down, in pixel art: a crude
// platform of spars and planks lashed together, its ends ragged, with a jury
// mast standing up from it and a tattered sail, the sea washing at its edges,
// and every man aboard drawn as he is on a deck: upright on the screen, in his
// own ship's colours. They are castaways, not a crew at work, so they sit,
// kneel, lie spent, reach out, and one stands on a cask waving a rag at the
// nearest ship.
//
// Only draws: who is on the raft and where it drifts are boarding.js's business.

import { RAMPS, SHADE, word, onRelight } from './palette.js';
import { ART_UNIT as U, MEN_AT, canvasOf, retire, hash } from './pixels.js';
import { bake } from './sprites.js';
import { fallOf, shaded } from './shadows.js';
import { drawMan, drawFallen, dotColour, viewFor } from './crewArt.js';

const R = RAMPS;
const VIEWS = ['front', 'right', 'left', 'back', 'front', 'right', 'left'];
const SWAY = 0.06; // how far the raft rocks on the swell, in radians
// The jury mast and its sail, standing up from the raft, in world units: a spar
// leaning as it was lashed, a yard across it and a square of canvas hanging in rags.
const RIG = { height: 5.2, lean: 0.1, yard: 4.5, span: 1.8, drop: 2.6 };
const SHADOW = 0.35; // units its shadow falls from it: it's all but awash
const CASK = { w: 4, h: 3 }; // the cask he stands on, in pixels of art

const plans = new Map();    // raft id -> where everything is, for the men aboard
const pictures = new Map(); // raft id -> the platform painted from above
const sails = new Map();    // raft id and flutter -> the mast and sail standing up

// A change of light: every raft is painted afresh at its next showing.
onRelight(() => {
  trim(pictures, 0);
  trim(sails, 0);
});

/** Keep at most `max` of a map of pictures, handing back the canvases of the oldest. */
function trim(map, max) {
  while (map.size > max) {
    const [k, old] = map.entries().next().value;
    retire(old.cv);
    map.delete(k);
  }
}

/**
 * Where everything is on a raft of `n` men, in its own frame (u along it, v
 * across, in world units): its size, its timbers, its mast and cask, and a
 * place and an attitude for each man. The first man stands on the cask and
 * hails; the second kneels beside him reaching out; the rest sit, lie or
 * reach as chance has it. Kept steady for a raft, so no one shifts about.
 */
function planOf(raft) {
  const n = raft.men.length;
  let plan = plans.get(raft.id);
  if (plan?.n === n) return plan;
  if (raft.ashore) {
    plan = standersOf(raft, n);
    plans.set(raft.id, plan);
    return plan;
  }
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
  const spots = [];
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
    const role = i === 1 ? 'reach' : r < 0.28 ? 'lie' : r < 0.78 ? 'sit' : 'reach';
    men.push({ u: at.u, v: at.v, role, view: VIEWS[Math.floor(hash(id, i, 8) * VIEWS.length)] });
  }
  plan = { n, L, W, beams, mast, cask, men };
  plans.set(raft.id, plan);
  if (plans.size > 40) plans.delete(plans.keys().next().value);
  return plan;
}

/**
 * How the men out of a battery stand (`raft.ashore`): in a loose crowd on their feet, each where the rules have him
 * (`c.afoot`, running or come to his place), or else about the back of it, broader along the line of it than deep, some sat down to get their breath and one waving. Shaped as `planOf`'s.
 */
function standersOf(raft, n) {
  const men = [];
  const cols = Math.max(1, Math.round(Math.sqrt(n * 2.6)));
  const rows = Math.ceil(n / cols);
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols);
    const across = Math.min(cols, n - r * cols);
    const j = (k) => hash(raft.id, i, k) - 0.5;
    const role = i === 0 ? 'wave' : hash(raft.id, i, 7) < 0.22 ? 'sit' : 'stand';
    men.push({ u: (r - (rows - 1) / 2) * 2.1 + j(4) * 1.2, v: ((i % cols) - (across - 1) / 2) * 2 + j(5) * 1.1, role, view: VIEWS[Math.floor(hash(raft.id, i, 8) * VIEWS.length)] });
  }
  return { n, men };
}

/** The men off a battery, at (x, y) on the canvas (`drawRaft`), or (`shade`) only the shadow at each one's feet. */
function drawStanders(ctx, raft, { x, y, s, time, toward = null }, shade = false) {
  const m0 = ctx.getTransform();
  const pr = Math.abs(m0.a) || 1;
  const X = m0.a * x + m0.e;
  const Y = m0.d * y + m0.f;
  const k = s * pr;
  const d = k / U;
  const n = Math.max(1, Math.round(d));
  const cs = Math.cos(raft.from.heading);
  const sn = Math.sin(raft.from.heading);
  const men = planOf(raft).men.map((m, i) => {
    const c = raft.men[i];
    const a = c.afoot;
    return a ? { m, c, mx: X + (a.x - raft.x) * k, my: Y + (a.y - raft.y) * k } : { m, c, mx: X + (m.u * cs - m.v * sn) * k, my: Y + (m.u * sn + m.v * cs) * k };
  });
  men.sort((a, b) => a.my - b.my);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  if (shade) {
    const off = fallOf(SHADOW, k);
    ctx.fillStyle = SHADE;
    for (const { mx, my } of men) {
      shaded(mx + off.x, my + off.y, 4 * n);
      ctx.fillRect(Math.round(mx - n + off.x), Math.round(my - n + off.y), 4 * n, 2 * n);
    }
  } else {
    const hail = toward == null ? 'front' : viewFor(toward);
    for (const { m, c, mx, my } of men) {
      if (d < MEN_AT) {
        const dot = Math.max(1, Math.round(d * 2));
        ctx.fillStyle = dotColour({ ...c, alive: true });
        // So small, and blue on the blue sea, they'd be lost: a dot of his white breeches under the one of his colours.
        ctx.fillRect(Math.round(mx - dot / 2), Math.round(my - dot * 2), dot, dot);
        ctx.fillStyle = RAMPS.white[RAMPS.white.length - 1];
        ctx.fillRect(Math.round(mx - dot / 2), Math.round(my - dot), dot, dot);
      } else if (c.afoot?.to) drawMan(ctx, c, mx, my, n, viewFor(c.afoot.way), Math.floor(Math.hypot(c.afoot.x - c.afoot.to.x, c.afoot.y - c.afoot.to.y) + c.id * 0.37) % 2 ? 'walk1' : 'walk2');
      else if (raft.march) drawMan(ctx, c, mx, my, n, viewFor(c.afoot.way ?? 0), 'stand'); // (waiting for the rest to come up)
      else if (m.role === 'wave') drawMan(ctx, c, mx, my, n, hail, Math.sin(time * 5) > 0 ? 'work1' : 'reach');
      else drawMan(ctx, c, mx, my, n, m.view, m.role);
    }
  }
  ctx.setTransform(m0);
}

/** Those shot down ashore, lying where they fell (`slain`, boarding.js), each at `spot` of him on the canvas (null off it). */
export function drawSlain(ctx, slain, spot) {
  for (const f of slain) {
    const at = spot(f);
    if (!at) continue;
    const m = ctx.getTransform(), pr = Math.abs(m.a) || 1, d = (at.s * pr) / U, x = m.a * at.x + m.e, y = m.d * at.y + m.f, n = Math.max(1, Math.round(d));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = RAMPS.blood[1];
    if (d < MEN_AT) ctx.fillRect(Math.round(x - n / 2), Math.round(y - n / 2), n * 2, n);
    else {
      ctx.fillRect(Math.round(x - 2 * n), Math.round(y), 5 * n, 2 * n);
      drawFallen(ctx, f.c, x, y, n, f.c.id % 2 === 1);
    }
    ctx.setTransform(m);
  }
}

/** The raft itself, seen from above: its timbers, the planks lashed across them, the foot of the jury mast and the cask. */
function platform(raft, plan) {
  let pic = pictures.get(raft.id);
  if (pic?.n === plan.n) return pic;
  const { L, W, beams, mast, cask } = plan;
  const gw = Math.ceil((L + 3) * U) + 2;
  const gh = Math.ceil((W + 2) * U) + 2;
  const words = new Uint32Array(gw * gh * 2); // the platform, and below it its shadow
  const px = 1 / U;
  const nb = beams.length;
  const bw = W / nb;
  const crosses = [-0.36 * L, 0.02 * L, 0.4 * L];
  for (let j = 0; j < gh; j++) {
    const v = (j + 0.5 - gh / 2) / U;
    for (let i = 0; i < gw; i++) {
      const u = (i + 0.5 - gw / 2) / U;
      let r = null;
      let t = 0;
      // The timbers, a dark seam between each, the sawn ends darker.
      const b = Math.floor((v + W / 2) / bw);
      if (b >= 0 && b < nb && u >= beams[b].u0 && u <= beams[b].u1) {
        const across = (v + W / 2) / bw - b;
        r = 'wood';
        t = across * bw < px ? 1 : (b % 2 ? 4 : 3) - (hash(Math.floor(u * 1.5), b, raft.id) < 0.2 ? 1 : 0);
        if (u - beams[b].u0 < px || beams[b].u1 - u < px) t = 2;
      }
      // Planks lashed across the timbers, with rope where they cross.
      for (const cu of crosses) {
        if (Math.abs(u - cu) < 0.26 && Math.abs(v) < W / 2 + 0.2) {
          r = 'wood';
          t = 5;
          const mid = ((v + W / 2) / bw) % 1;
          if (Math.abs(u - cu) < px && Math.abs(mid - 0.5) < 0.25 && Math.floor((v + W / 2) / bw) % 2 === 0) { r = 'canvas'; t = 1; }
        }
      }
      // The cask he stands on, its hoops; the foot of the jury mast, stepped through the timbers and wedged.
      const dc = Math.hypot(u - cask.u, v - cask.v);
      if (dc < 0.42) { r = dc > 0.3 ? 'iron' : 'wood'; t = dc > 0.3 ? 2 : 4; }
      const dm = Math.hypot(u - mast.u, v - mast.v);
      if (dm < 0.3) { r = 'wood'; t = dm < 0.16 ? 0 : 2; }
      if (!r) continue;
      words[j * gw + i] = word(R[r][Math.min(R[r].length - 1, t)]);
      words[(j + gh) * gw + i] = word(SHADE);
    }
  }
  pic = { n: plan.n, cv: canvasOf(words, gw, gh * 2), w: gw, h: gh };
  pictures.set(raft.id, pic);
  trim(pictures, 24);
  return pic;
}

/**
 * The jury mast and its tattered sail, standing upright on the screen like the
 * men: the spar leaning, the yard across it, and the canvas bellying toward
 * us, lit from the upper left, patched, holed and torn to streamers along its
 * foot, which flutter (`flap`, 0 or 1). { cv, w, h, ax, ay }, the foot of the
 * mast at (ax, ay).
 */
function sailSprite(raft, flap) {
  const key = `${raft.id}|${flap}`;
  let sp = sails.get(key);
  if (sp) return sp;
  const { height, lean, yard, span, drop } = RIG;
  const id = raft.id;
  const pad = 2;
  const w = Math.ceil((2 * span + 0.6 + lean * height) * U) + 2 * pad;
  const h = Math.ceil((height + 0.3) * U) + 2 * pad;
  const ax = pad + Math.ceil((span + 0.3) * U);
  const ay = h - pad;
  const words = new Uint32Array(w * h);
  const px = 1 / U;
  for (let j = 0; j < h; j++) {
    const z = (ay - j - 0.5) / U; // height above the raft
    for (let i = 0; i < w; i++) {
      const dx = (i + 0.5 - ax) / U - lean * z;
      let r = null;
      let t = 0;
      // The canvas: hung from the yard, narrowing a little toward its foot.
      const top = yard - 0.08 * dx;
      const depth = top - z;
      const half = span * (1 - 0.12 * (depth / drop));
      if (depth >= 0 && depth <= drop + 0.7 && Math.abs(dx) <= half) {
        const strip = Math.floor((dx + span) / 0.32);
        const torn = hash(strip, 3, id) < 0.45 ? 0.25 + 0.9 * hash(strip, 4, id) : 0;
        const streamer = hash(strip, 5, id) > 0.78;
        const flutter = flap * 0.12 * (hash(strip, 6, id) - 0.5);
        let foot = drop - torn + flutter;
        if (streamer) foot = drop + 0.35 + 0.35 * hash(strip, 7, id) + flutter;
        const inStrip = streamer ? Math.abs(((dx + span) / 0.32) % 1 - 0.5) < 0.3 + px : true;
        const hole = hash(Math.floor((dx + 3) / 0.38), Math.floor(depth / 0.38), id + 11) > 0.9 && depth > 0.3 && depth < drop - 0.4;
        if (depth <= foot && (depth <= drop || inStrip) && !hole) {
          r = 'canvas';
          const u = dx / span;
          t = u < -0.35 ? 3 : u < 0.35 ? 2 : 1;
          if (depth > drop * 0.75 && t > 1) t--;
          if (u > 0.1 && u < 0.5 && depth > 0.6 && depth < 1.3) t = 1; // a patch over an old tear
        }
      }
      if (Math.abs(z - (yard - 0.08 * dx) - 0.05) < 0.1 && Math.abs(dx) < span + 0.25) { r = 'wood'; t = 2; }
      if (z >= 0 && z <= height && Math.abs(dx) < 0.1) { r = 'wood'; t = dx < 0 ? 4 : 2; }
      if (r) words[j * w + i] = word(R[r][Math.min(R[r].length - 1, t)]);
    }
  }
  sp = { cv: canvasOf(words, w, h), w, h, ax, ay };
  sails.set(key, sp);
  trim(sails, 48);
  return sp;
}

/** How a raft lies on the screen at `time`, rocking on the swell. */
const turnOf = (raft, time) => raft.id * 1.3 + Math.sin(time * 0.7 + raft.id) * SWAY;

/**
 * A raft's shadow, on the shadows' layer (`layShadows`), for one at (x, y) at
 * `s` pixels a unit: the platform's, close under it (the sail's would fall on the raft itself).
 */
export function shadeRaft(ctx, raft, { x, y, s, time }) {
  if (raft.ashore) {
    drawStanders(ctx, raft, { x, y, s, time }, true);
    return;
  }
  const m = ctx.getTransform();
  const pr = Math.abs(m.a) || 1;
  const k = s * pr;
  const d = k / U;
  const X = m.a * x + m.e;
  const Y = m.d * y + m.f;
  const pic = platform(raft, planOf(raft));
  const rot = turnOf(raft, time);
  const c = Math.cos(rot);
  const n = Math.sin(rot);
  const off = fallOf(SHADOW, k);
  shaded(X + off.x, Y + off.y, (Math.hypot(pic.w, pic.h) / 2) * d + 1);
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(c * d, n * d, -n * d, c * d, X + off.x, Y + off.y);
  ctx.drawImage(pic.cv, 0, pic.h, pic.w, pic.h, -pic.w / 2, -pic.h / 2, pic.w, pic.h);
  ctx.setTransform(m);
}

/**
 * A raft of men off a ship that went down, at (x, y) on the canvas, `s` CSS
 * pixels to a unit, rocking on the swell. `toward` is the angle on the map to
 * the nearest ship, which the man on the cask hails and the kneeling men
 * reach for (null if there is none). `coming(c)`: a man still swimming for it, who isn't drawn yet.
 */
export function drawRaft(ctx, raft, { x, y, s, time, toward = null, coming = () => false }) {
  bake();
  if (raft.ashore) {
    drawStanders(ctx, raft, { x, y, s, time, toward });
    return;
  }
  const m0 = ctx.getTransform();
  const pr = Math.abs(m0.a) || 1;
  const X = m0.a * x + m0.e;
  const Y = m0.d * y + m0.f;
  const d = (s * pr) / U;
  const k = s * pr;
  const n = Math.max(1, Math.round(d));
  const plan = planOf(raft);
  const pic = platform(raft, plan);
  const rot = turnOf(raft, time);
  const cs = Math.cos(rot);
  const sn = Math.sin(rot);
  const at = (u, v) => [X + (u * cs - v * sn) * k, Y + (u * sn + v * cs) * k];
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(cs * d, sn * d, -sn * d, cs * d, X, Y);
  ctx.drawImage(pic.cv, 0, 0, pic.w, pic.h, -pic.w / 2, -pic.h / 2, pic.w, pic.h);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // The sea washing over her edges, a fleck of foam here and there coming and going.
  const edge = 2 * (plan.L + plan.W);
  const flecks = Math.round(edge * 1.5);
  ctx.fillStyle = R.white[5];
  for (let i = 0; i < flecks; i++) {
    if (Math.sin(time * 2.1 + i * 2.3 + raft.id) < 0.45) continue;
    let dd = (i / flecks) * edge;
    let u;
    let v;
    if (dd < plan.L) { u = -plan.L / 2 + dd; v = -plan.W / 2 - 0.15; } else if ((dd -= plan.L) < plan.W) { u = plan.L / 2 + 0.3; v = -plan.W / 2 + dd; } else if ((dd -= plan.W) < plan.L) { u = plan.L / 2 - dd; v = plan.W / 2 + 0.15; } else { dd -= plan.L; u = -plan.L / 2 - 0.3; v = plan.W / 2 - dd; }
    const [fx, fy] = at(u, v);
    ctx.fillRect(Math.round(fx - n / 2), Math.round(fy - n / 2), n, n);
  }
  // The men, nearer the bottom of the screen in front, and the man on his cask over all.
  const hopeful = toward == null ? null : viewFor(toward);
  const items = raft.men.map((c, i) => {
    const m = plan.men[i];
    const [mx, my] = at(m.u, m.v);
    return { c, m, mx, my };
  }).filter((q) => !coming(q.c));
  items.sort((a, b) => (a.m.role === 'hail') - (b.m.role === 'hail') || a.my - b.my);
  for (const { c, m, mx, my } of items) {
    if (d < MEN_AT) {
      const dot = Math.max(1, Math.round(d * 2));
      ctx.fillStyle = dotColour({ ...c, alive: true });
      ctx.fillRect(Math.round(mx - dot / 2), Math.round(my - dot), dot, dot);
      continue;
    }
    const view = (m.role === 'hail' || m.role === 'reach') && hopeful ? hopeful : m.view ?? 'front';
    if (m.role === 'lie') drawFallen(ctx, c, mx, my, n, c.id % 2 === 1);
    else if (m.role === 'sit') drawMan(ctx, c, mx, my, n, view, 'sit');
    else if (m.role === 'reach') drawMan(ctx, c, mx, my, n, view, 'reach');
    else {
      // On his cask, both arms up, a rag waving over his head.
      ctx.fillStyle = R.wood[1];
      ctx.fillRect(Math.round(mx - (CASK.w / 2) * n), Math.round(my - CASK.h * n), CASK.w * n, CASK.h * n);
      ctx.fillStyle = R.iron[1];
      ctx.fillRect(Math.round(mx - (CASK.w / 2) * n), Math.round(my - 2 * n), CASK.w * n, n);
      const top = my - CASK.h * n;
      drawMan(ctx, c, mx, top, n, view, 'work1');
      const side = Math.sin(time * 5 + c.id) > 0 ? 1 : -1;
      const rx = Math.round(mx + (side > 0 ? 2 : -5) * n);
      const ry = Math.round(top - 10 * n);
      ctx.fillStyle = R.white[5];
      ctx.fillRect(rx, ry, 3 * n, 2 * n);
      ctx.fillStyle = R.red[3];
      ctx.fillRect(rx, ry + n, 3 * n, n);
    }
  }
  // The mast and its sail last: seen from above, the canvas hangs over the men.
  const [fx0, fy0] = at(plan.mast.u, plan.mast.v);
  const sp = sailSprite(raft, Math.floor(time * 2 + raft.id) % 2);
  ctx.drawImage(sp.cv, 0, 0, sp.w, sp.h, Math.round(fx0 - sp.ax * d), Math.round(fy0 - sp.ay * d), sp.w * d, sp.h * d);
  ctx.setTransform(m0);
}
