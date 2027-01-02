// The builder's trials: run a hull through the rules, with no browser, before she's let into the fleet. The numbers
// (V6, B4...) are those of the checks in GUIDES/ship-types.md, which says what each is for; the ones not here need an
// eye on lab/ships.html, or the game itself.
//
//   node lab/ship-check.mjs                 every hull
//   node lab/ship-check.mjs trawler fluyt   only these
//   node lab/ship-check.mjs --seeded        a fingerprint of a seeded battle a hull, to compare before and after
//
// Exits with 1 if any check fails.

import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { HULLS, SHIP, SIM_STEP, TURN_TIME, GUNS, WIND, DRAUGHT, AMMO, GUN_WEIGHTS, MORTARS, FORT, facingOf, arcOf } from '../js/config.js';
import { PIT } from '../js/deckPlan.js';
import { pointOf } from '../js/fortPlan.js';
import { designOf, fit, deriveStats, shipOptions, lengthRange, portsOf } from '../js/shipyard.js';
import { Ship } from '../js/ship.js';
import { Combat } from '../js/combat.js';
import { commandFromUV, poseAt } from '../js/movement.js';
import { surveyOf, Island } from '../js/chart.js';
import { hullOverlap, hullPolygon } from '../js/hitbox.js';
import { planEnemyMove } from '../js/ai.js';
import { gearBoxes, PIECES } from '../js/deckGear.js';
import { wrapAngle } from '../js/util.js';

// The dice, seeded, so a check gives the same answer every time it's run.
let dice = 1;
Math.random = () => {
  dice = (dice + 0x6d2b79f5) | 0;
  let t = Math.imul(dice ^ (dice >>> 15), 1 | dice);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// ---------------------------------------------------------------- the yard

/** A ship of `design`, lying at (x, y) heading `heading`. */
function build(design, { team = 'player', x = 0, y = 0, heading = 0, idBase = 0, crew = design.crew } = {}) {
  const s = new Ship({ name: team, team, x, y, heading, idBase, ...shipOptions(design), crew });
  s.orders.port = s.orders.starboard = false;
  return s;
}

/** Sail `ships` for `turns` turns, `order(ship)` giving each her command at the start of each. */
function sail(ships, turns, order = () => [1, 0], combat = new Combat(), each = null) {
  for (const s of ships) s.foe ??= ships.find((o) => o.team !== s.team) ?? null;
  for (let n = 0; n < turns; n++) {
    for (const s of ships) {
      if (s.alive) {
        const o = order(s);
        if (o) s.command = commandFromUV(o[0], o[1], s);
      }
      s.beginTurn();
    }
    for (let k = 0; k < Math.round(TURN_TIME / SIM_STEP); k++) {
      for (const s of ships) s.step(SIM_STEP);
      combat.update(SIM_STEP, ships);
      const events = combat.takeEvents();
      each?.(events, k * SIM_STEP);
    }
  }
  return combat;
}

/** Every length and number of guns a hull may be built with. */
function builds(hull) {
  const [lo, hi] = lengthRange(HULLS[hull]);
  const out = [];
  for (let extra = lo; extra <= hi; extra++) {
    const ports = portsOf(designOf(hull, { extra })).length;
    for (let guns = 0; guns <= 2 * ports; guns += 2) {
      for (const mortar of HULLS[hull].mortar ? Object.keys(MORTARS) : [undefined]) out.push(fit(designOf(hull, { extra, guns, mortar })));
    }
  }
  return out;
}
const sizeOf = (d) => `${d.extra > 0 ? '+' : ''}${d.extra}/${d.guns} guns${d.mortar ? `, ${d.mortar} mortar` : ''}`;
const f1 = (v) => v.toFixed(1);

/** Where a ball `q` set out from and the way it's going, in the frame of `s`. */
function local(s, q) {
  const c = Math.cos(s.heading), n = Math.sin(s.heading), v = Math.hypot(q.vx, q.vy), x = q.x0 - s.x, y = q.y0 - s.y;
  return { x: x * c + y * n, y: y * c - x * n, dx: (q.vx * c + q.vy * n) / v, dy: (q.vy * c - q.vx * n) / v };
}

/** What stands on her deck, and the room each takes. */
function fittings(P) {
  const box = (name, x, y, l, w) => ({ name, x, y, l, w });
  const things = [
    ...P.masts.map((m) => box(m.name, m.x, 0, 1.3, 1.3)),
    ...P.pumps.map(([x, y], i) => box(`pump ${i}`, x, y, 1.2, 1.2)),
    ...P.guns.flatMap((x, i) => [-1, 1].map((s) => box(`gun ${i}${s < 0 ? 'p' : 's'}`, x, s * (P.halfWidth(x) - 1), 0.8, 1.8))),
    ...P.bowGuns.map((g, i) => (g === P.mortar ? box('mortar', g.x, g.y, 2 * PIT, 2 * PIT) : box(`bow gun ${i}`, g.x, g.y, 1.8, 0.8))),
    ...P.faceGuns.map((g, i) => box(`gun ${i}`, g.x, g.y, 1.4, 1.4)),
    ...P.ladders.map((L, i) => P.splay ? box(`ladder ${i}`, (L.top.x + L.foot.x) / 2, (L.top.y + L.foot.y) / 2, P.deck.ladderRun, 1.5) : box(`ladder ${i}`, L.x + (L.dir * P.deck.ladderRun) / 2, L.y, P.deck.ladderRun, 1.5)),
  ];
  if (P.deck.hatch) things.push(box('hatch', P.deck.hatch.x, 0, P.deck.hatch.l, P.deck.hatch.w));
  if (P.deck.grating) things.push(box('grating', P.deck.grating.x, 0, P.deck.grating.l, P.deck.grating.w));
  if (P.wheel) things.push(box('wheel', P.helm.x + 0.5, 0, 1.4, 0.6), box('helmsman', P.helm.stand, 0, 0.6, 0.6));
  return things;
}

/**
 * Whether a shot lies clear, by `r`, through an embrasure whose gun is at 0 along the wall: it crosses the outer face at
 * `out`, slanting so that it's `out - slant * depth` along at `depth` in. Measured at the outer face, the neck and the
 * inner face, the opening being straight between them.
 */
function throughGap(out, slant, r) {
  const { neck, at } = FORT.embrasure;
  const flare = Math.tan(FORT.arcHalf);
  return [[0, neck + (FORT.front - at) * flare], [FORT.front - at, neck], [FORT.front - FORT.parapet, neck + (at - FORT.parapet) * flare]]
    .every(([depth, half]) => Math.abs(out - slant * depth) < half - r);
}

/**
 * The same as is asked of a straight battery's walls (F2), of a bastion's: a shot along either wall gets in where an
 * embrasure is drawn and nowhere else, however slantwise, and nearly all by the open side; and any section
 * hammered long enough comes down, timber far sooner than stone, and stops no more.
 */
function bastionWalls(d) {
  const bad = [];
  const stands = {};
  for (const wall of ['stone', 'wood']) {
    const fresh = () => build(fit({ ...d, wall })).board;
    const P = fresh().plan;
    const each = P.faceGuns.length / 2;
    // How far along its wall each gun stands, by the plan's own drawing of it.
    const guns = P.faceGuns.slice(each).map((g) => P.by(g.x, g.y).along);
    let b = fresh();
    let shots = 0;
    for (const s of [-1, 1]) for (const slant of [0, 0.2, -0.35, 0.7, -1]) for (let w = 4; w < P.sections[0].w1 - 5; w += 0.31) {
      if (!(shots++ % 4)) b = fresh();
      const [x, y] = pointOf(P.cx, s, 0.01, w);
      const a = s * P.splay + s * slant + Math.PI;
      const lies = (r) => guns.some((g) => throughGap(w - g, Math.tan(slant), r));
      const r = b.shotHit({ lx: x, ly: y, h: 1, dx: Math.cos(a), dy: Math.sin(a), ammo: 'round', rangeFrac: 0.5 });
      if (lies(0.06) && r.walled) bad.push(`${wall}: a shot clean through an embrasure (${w.toFixed(1)} along, ${slant} aslant) was stopped`);
      if (!lies(-0.06) && wall === 'stone' && !r.walled) bad.push(`stone: a shot went through solid wall (${w.toFixed(1)} along, ${slant} aslant)`);
    }
    const lets = (a) => P.letsIn(-Math.cos(a), -Math.sin(a));
    const [ahead, square, aslant, back] = [0, P.splay, P.splay + 0.7, Math.PI].map(lets);
    // (From behind, the ends of the walls themselves still stop some.)
    if (!(aslant < 0.25 && square < 0.25 && ahead < 0.25 && back > 0.75)) bad.push(`${wall}: ${[ahead, square, aslant, back].map((v) => v.toFixed(2)).join(', ')} of the shot would get in from ahead, square to a wall, aslant and behind`);
    for (const [name, k] of [['a gun', 1], ['the point', 1 + each]]) {
      b = fresh();
      const q = b.walls[k];
      const [x, y] = pointOf(P.cx, q.s || 1, 0.01, q.s ? q.w1 - 0.6 : 1);
      const a = (q.s || 0) * P.splay + Math.PI;
      const shot = { lx: x, ly: y, h: 1, dx: Math.cos(a), dy: Math.sin(a), ammo: 'round', rangeFrac: 0.1 };
      let n = 0;
      while (!q.down && n < 900) { b.shotHit({ ...shot }); n++; }
      stands[`${wall} ${name}`] = n;
      if (b.walls.some((o) => o !== q && o.left < 1)) bad.push(`${wall}: a section wore away that was never hit`);
      if (Array.from({ length: 40 }, () => b.shotHit({ ...shot })).some((r) => r.walled)) bad.push(`${wall}: a section that's down still stops shot`);
    }
  }
  if (stands['stone a gun'] >= 900 || stands['wood a gun'] * 3 > stands['stone a gun']) bad.push(`a section stood ${JSON.stringify(stands)}`);
  return bad;
}

/** The checks that are about a ship's way, helm, hold, masts or bottom: a battery (`fort`), which has none, has the F ones instead (GUIDES/battery-types.md, section 7). */
const AFLOAT = /^(V11|B4|B5|B6|B7|B9|B11|B12|B14 side|B18|B19)\b/;

// ---------------------------------------------------------------- the checks
//
// Each is given the hull's name and her design as she's offered, and returns what's wrong with her: a list of
// complaints, empty if she passes.

const CHECKS = {
  /** Her outline, for the hull tests, is convex and lies on her drawn lines. */
  'V2 outline fits her lines': (hull) => {
    const bad = [];
    for (const d of builds(hull)) {
      const P = deriveStats(d).plan;
      const o = P.outline;
      const turns = o.map((a, i) => {
        const b = o[(i + 1) % o.length], c = o[(i + 2) % o.length];
        return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      });
      if (Math.min(...turns) < -1e-6 && Math.max(...turns) > 1e-6) bad.push(`${sizeOf(d)}: outline isn't convex`);
      let worst = 0;
      for (let x = P.lines.stern + 0.1; x < P.lines.stem - 0.6; x += 0.1) {
        const i = o.findIndex((a, k) => a[1] >= 0 && o[(k + 1) % o.length][1] >= 0 && (a[0] - x) * (o[(k + 1) % o.length][0] - x) <= 0);
        const a = o[i], b = o[(i + 1) % o.length];
        const w = a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1);
        worst = Math.max(worst, Math.abs(w - P.halfWidth(x)));
      }
      if (worst > 0.07 * P.beam) bad.push(`${sizeOf(d)}: outline ${worst.toFixed(2)} off her side`);
      if (Math.abs(P.lines.stem - P.lines.stern - P.length) > 0.03 * P.length) bad.push(`${sizeOf(d)}: lines aren't her length`);
    }
    return bad;
  },

  /** Nothing on her deck stands on anything else, at any length or number of guns. */
  'V6 fittings clear of each other': (hull) => {
    const bad = [];
    for (const d of builds(hull)) {
      const P = deriveStats(d).plan;
      const things = fittings(P);
      // The step at the break of each raised deck, right across her: only her ladders and guns may stand against it.
      const steps = [P.deck.quarterdeck, P.deck.forecastle].filter(Number.isFinite);
      for (const o of things) {
        if (/ladder|gun|wheel|helmsman/.test(o.name)) continue;
        if (steps.some((x) => Math.abs(o.x - x) < o.l / 2 - 0.15)) bad.push(`${sizeOf(d)}: ${o.name} on the break of a raised deck`);
      }
      for (let i = 0; i < things.length; i++) {
        const a = things[i];
        if (a.x - a.l / 2 < P.lines.stern || a.x + a.l / 2 > P.lines.stem + 1 || Math.abs(a.y) > P.halfWidth(a.x)) bad.push(`${sizeOf(d)}: ${a.name} is off her deck`);
        for (const b of things.slice(i + 1)) {
          const over = Math.min((a.l + b.l) / 2 - Math.abs(a.x - b.x), (a.w + b.w) / 2 - Math.abs(a.y - b.y));
          if (over > 0.15 && !(a.name === 'wheel' && b.name === 'helmsman')) bad.push(`${sizeOf(d)}: ${a.name} on ${b.name} by ${over.toFixed(1)}`);
        }
      }
    }
    return bad;
  },

  /** The furniture on her deck lies on her boards, and on nothing she's worked by (one piece may lie on another). */
  'V6 her gear lies clear': (hull) => {
    const bad = [];
    for (const d of builds(hull)) {
      const P = deriveStats(d).plan;
      const gear = gearBoxes(P);
      const works = fittings(P);
      for (const g of gear) {
        const hw = Math.min(P.halfWidth(g.x - g.l / 2), P.halfWidth(g.x + g.l / 2));
        if (Math.abs(g.y) + g.w / 2 > hw - 0.3) bad.push(`${sizeOf(d)}: ${g.name} is over her rail`);
        for (const b of works) {
          const over = Math.min((g.l + b.l) / 2 - Math.abs(g.x - b.x), (g.w + b.w) / 2 - Math.abs(g.y - b.y));
          if (over > 0.25) bad.push(`${sizeOf(d)}: ${g.name} on ${b.name} by ${over.toFixed(1)}`);
        }
      }
    }
    return bad;
  },

  /** Every place a man is sent to is on her boards, and there's room to repel boarders. */
  'V9 men stand on her deck': (hull) => {
    const bad = [];
    for (const d of builds(hull)) {
      const P = deriveStats(d).plan;
      const off = (what, x, y) => { if (Math.abs(y) > P.halfWidth(x) - 0.2) bad.push(`${sizeOf(d)}: ${what} at ${f1(x)}, ${f1(y)} is off her deck`); };
      for (let n = 0; n < Math.min(60, d.crew); n++) { const p = P.idleSpot(n); off(`idler ${n}`, p.x, p.y); }
      for (const p of [...P.rail.port, ...P.rail.starboard]) off('marksman', p.x, p.y);
      for (const [x, y, turn = 0] of P.pumps) for (const k of [-0.9, 0.9]) off('pump hand', x + Math.cos(turn) * k, y + Math.sin(turn) * k);
      for (const b of P.scull ? [...P.benches, P.scull] : P.benches) off('rower', b.x, b.y);
      for (const L of P.ladders) { off('ladder foot', L.foot.x, L.foot.y); off('ladder head', L.top.x, L.top.y); }
      if (P.wheel) off('helmsman', P.helm.stand, 0);
      if (!P.rail.port.length) bad.push(`${sizeOf(d)}: nowhere for marksmen to stand`);
    }
    return bad;
  },

  /** Shot from all round her opens holes on her side or her boards, never outside her. */
  'V11 holes lie on her': (hull, d) => {
    const bad = [];
    const s = build(d);
    const P = s.plan;
    for (let i = 0; i < 400; i++) {
      const a = Math.random() * Math.PI * 2;
      const x = P.lines.stern + Math.random() * P.length;
      const y = (Math.random() * 2 - 1) * (P.beam / 2 + 0.5);
      s.board.shotHit({ lx: x, ly: y, h: Math.random() * P.top, dx: Math.cos(a), dy: Math.sin(a), ammo: 'round', rangeFrac: 0.3 });
    }
    const out = s.board.holes.filter((h) => h.x < P.lines.stern || h.x > P.lines.stem || Math.abs(h.y) > P.halfWidth(h.x) + 0.3);
    if (out.length) bad.push(`${out.length} of ${s.board.holes.length} holes off her, the first at ${f1(out[0].x)}, ${f1(out[0].y)}`);
    if (!s.board.holes.some((h) => h.below && !h.lodged)) bad.push('nothing holed her below the waterline');
    return bad;
  },

  /** The frigate is still the yardstick, and this hull's figures are sane at every build. */
  'B2 her figures are sane': (hull) => {
    const bad = [];
    const F = deriveStats(designOf('frigate'));
    for (const k of ['maxSpeed', 'accel', 'turnAtMinSpeed', 'turnAtMaxSpeed']) {
      if (Math.abs(F[k] - SHIP[k]) > 1e-9) bad.push(`the frigate's ${k} is no longer SHIP's`);
    }
    for (const d of builds(hull)) {
      const st = deriveStats(d);
      for (const k of [...(HULLS[hull].fort ? [] : ['maxSpeed', 'accel', 'turnAtMinSpeed', 'turnAtMaxSpeed']), 'hold', 'mass', 'size', 'berths', 'hands']) {
        if (!(st[k] > 0 && Number.isFinite(st[k]))) bad.push(`${sizeOf(d)}: ${k} is ${st[k]}`);
      }
      if (st.draught !== DRAUGHT[HULLS[hull].draught]) bad.push(`${sizeOf(d)}: her draught isn't one of the classes`);
    }
    const st = deriveStats(designOf(hull));
    if (st.berths < designOf(hull).crew) bad.push(`offered with ${designOf(hull).crew} hands but only ${st.berths} berths`);
    if (designOf(hull).crew < st.hands) bad.push(`offered short-handed: ${designOf(hull).crew} of ${st.hands}`);
    return bad;
  },

  /** From a standstill she works up to her top speed and holds it. */
  'B4 makes her top speed': (hull, d) => {
    const s = build(d);
    s.speed = 0;
    sail([s], 14);
    return Math.abs(s.speed - s.stats.maxSpeed) < 0.03 * s.stats.maxSpeed ? [] : [`${f1(s.speed)} after 14 turns, not ${f1(s.stats.maxSpeed)}`];
  },

  /** She turns alike to port and starboard, ends where her ghost says, and can't turn with nobody at the helm. */
  'B5 steers as plotted': (hull, d) => {
    const bad = [];
    const ends = [-1, 1].map((v) => {
      const s = build(d);
      const cmd = commandFromUV(0.6, v, s);
      const p = poseAt(s.pose, cmd);
      sail([s], 1, () => [0.6, v]);
      const miss = Math.hypot(s.x - p.x, s.y - p.y);
      if (miss > 0.5 || Math.abs(wrapAngle(s.heading - p.heading)) > 0.02) bad.push(`ended ${miss.toFixed(2)} from her ghost`);
      return s.heading;
    });
    if (Math.abs(ends[0] + ends[1]) > 1e-6 || Math.abs(ends[1]) < 0.05) bad.push(`turned ${ends.map((a) => a.toFixed(2)).join(' and ')}`);
    if (HULLS[hull].helm !== false) {
      const s = build(d);
      s.board.helm.working = false;
      s.board.helm.hand = null;
      s.command = commandFromUV(0.6, 1, s);
      s.beginTurn();
      s.step(SIM_STEP);
      if (Math.abs(s.heading) > 1e-9) bad.push('turned with her wheel smashed');
    }
    return bad;
  },

  /** With just the hands to work her, helm, pumps, guns and oars are all manned; with a quarter of them she still answers. */
  'B6 sails with her least crew': (hull, d) => {
    const bad = [];
    const n = deriveStats(d).hands;
    const s = build(d, { crew: Math.min(n, deriveStats(d).berths) });
    s.board.water = 0.2 * s.plan.hold; // something for the pumps to do
    s.board.duties = ['helm', 'pumps', 'activeGuns', 'oars', ...s.board.duties.filter((k) => !['helm', 'pumps', 'activeGuns', 'oars'].includes(k))];
    const foe = build(designOf('frigate'), { team: 'enemy', y: 60, idBase: 200 });
    const most = {};
    sail([s, foe], 3, (q) => (q === s ? [0.5, 0] : [0, 0]), new Combat(), () => {
      const now = { rowing: s.rowFrac };
      for (const c of s.board.crew) if (c.alive && c.atPost) now[c.job] = (now[c.job] ?? 0) + 1;
      for (const k of Object.keys(now)) most[k] = Math.max(most[k] ?? 0, now[k]);
    });
    if (!s.board.helmed) bad.push('nobody at the helm');
    if (s.plan.pumps.length && !most.pump) bad.push('no pump manned');
    if (s.board.guns.length && !most.gun && !most.standby) bad.push('no gun manned');
    if (s.plan.benches.length && most.rowing < 0.5) bad.push(`only ${Math.round(most.rowing * 100)}% of her oars pulled`);
    const few = build(d, { crew: Math.max(2, Math.ceil(n / 4)) });
    few.speed = 0;
    sail([few], 6, () => [1, 0.5]);
    if (!(few.speed > 0.1 * few.stats.maxSpeed) || Math.abs(few.heading) < 0.05) bad.push(`with ${few.complement} hands she makes ${f1(few.speed)}, turned ${few.heading.toFixed(2)}`);
    return bad;
  },

  /** The oars pulling are the men at them: one to an oar, as many a side, fewer with fewer hands, and slower for it. */
  'B6 an oar for each rower': (hull, d) => {
    const bad = [];
    const st = deriveStats(d);
    if (!st.oars) return bad;
    if (build(d).plan.benches.length !== st.oars) bad.push(`${build(d).plan.benches.length} places at the oars for ${st.oars} oars`);
    const rowers = (s) => s.board.crew.filter((c) => c.alive && c.job === 'rower' && c.atPost);
    let last = null;
    for (const share of [1, 0.75, 0.5, 0.25]) {
      const want = 2 * Math.round((st.oars * share) / 2); // an even number, so there's a pair for every bench
      const s = build(d, { crew: st.hands - st.oars + want });
      // The rowers come first, but for the helm: every hand aboard who's wanted at an oar can go to one.
      s.board.duties = ['helm', 'oars', ...s.board.duties.filter((k) => k !== 'helm' && k !== 'oars')];
      sail([s], 3, () => [0, 0]);
      const at = rowers(s);
      const free = s.complement - (s.plan.wheel ? 1 : 0);
      const due = Math.min(st.oars, free);
      const port = at.filter((c) => c.task.target.y < 0).length;
      const say = `with ${s.complement} hands`;
      if (at.length < due - 1 || at.length > due) bad.push(`${say} ${at.length} oars are manned, not ${due}`);
      if (new Set(at.map((c) => c.task.target.id)).size !== at.length) bad.push(`${say} two men are at one oar`);
      if (Math.abs(2 * port - at.length) > 1) bad.push(`${say} ${port} pull to port and ${at.length - port} to starboard`);
      if (Math.abs(s.board.rowing - at.length) > 1e-9) bad.push(`${say} ${at.length} men pull as ${s.board.rowing}`);
      if (last && at.length < last.n && at.length < st.rowers && !(s.topSpeed < last.speed)) bad.push(`${say} she's no slower for ${last.n - at.length} fewer oars`);
      last = { n: at.length, speed: s.topSpeed };
      // A man killed at his oar leaves it idle until another takes it.
      const [man] = at;
      if (man) {
        man.alive = false;
        if (s.board.rowing !== at.length - 1) bad.push(`${say} a dead man's oar still pulls`);
      }
    }
    return bad;
  },

  /** The wind slows her by her rig and no more: alike on either tack, worst dead into it, nothing beyond `close`, and never her oars. */
  'B7 answers the wind': (hull, d) => {
    const bad = [];
    const s = build(d);
    s.board.assignTimer = 0;
    s.wind = 0; // it blows from ahead, for a ship heading 0
    sail([s], 1, () => [0, 0]);
    const rig = s.stats.rig;
    const calm = s.topSpeedAt(null);
    const at = (deg) => s.topSpeedAt((deg * Math.PI) / 180);
    for (let a = 0; a <= 180; a += 5) {
      if (Math.abs(at(a) - at(-a)) > 1e-9) bad.push(`differs either side at ${a}°`);
      if (a >= 5 && at(a) < at(a - 5) - 1e-9) bad.push(`slower at ${a}° off the wind than nearer it`);
      if ((a * Math.PI) / 180 >= rig.close && Math.abs(at(a) - calm) > 1e-9) bad.push(`still slowed at ${a}°`);
    }
    const least = Math.cbrt(((1 - WIND.cap * rig.foul) * (s.stats.sailSpeed || 0)) ** 3 + (s.stats.oarSpeed || 0) ** 3);
    if (s.stats.sailSpeed && !(at(0) < calm)) bad.push('sails dead into the wind at full speed');
    // However fast she's going as she comes up into the wind, her captain may choose how far she carries on.
    for (const share of [1, 0.6, 0.3]) {
      s.speed = share * s.stats.maxSpeed;
      const reach = [0, 1].map((u) => poseAt(s.pose, commandFromUV(u, 0, s)).x - s.x);
      if (reach[1] - reach[0] < 0.1 * reach[1]) bad.push(`at ${f1(s.speed)} into the wind she can only go ${f1(reach[1])}`);
    }
    if (at(0) < least * 0.9) bad.push(`dead into the wind she makes ${f1(at(0))}, under ${f1(least)}`);
    return bad;
  },

  /** Every gun of every battery loads, bears only within its arc, and fires from where it stands. */
  'B8 fires every gun in its arc': (hull, d) => {
    const bad = [];
    for (const side of build(d).board.batteries) {
      const guns = build(d).board.guns.filter((g) => g.side === side).length;
      if (!guns) continue;
      const lie = (off) => {
        const s = build(d, { crew: deriveStats(d).berths });
        const a = facingOf(side, s.plan) + off;
        const off0 = s.plan.mortar ? 120 : 70; // a mortar throws no nearer than its shortest range
        const foe = build(designOf('line'), { team: 'enemy', x: Math.cos(a) * off0, y: Math.sin(a) * off0, heading: a + Math.PI / 2, idBase: 200 });
        foe.speed = s.speed = 0;
        for (const q of [s, foe]) q.stats = { ...q.stats, accel: 0 };
        s.orders.port = s.orders.starboard = true;
        const fired = new Set();
        sail([s, foe], 5, () => [0, 0], new Combat(), () => { for (const g of s.board.guns) if (g.firedAge < 0.1) fired.add(g); });
        return [...fired].filter((g) => g.side === side).length;
      };
      const bear = lie(0);
      if (bear !== guns) bad.push(`${side}: ${bear} of ${guns} guns fired at a ship full on them`);
      if (lie(arcOf(side, build(d).plan) + 0.5)) bad.push(`${side}: fired outside her arc`);
    }
    return bad;
  },

  /** Each gun ordered over the side is the one that goes, and she's the lighter and handier for it. */
  'B9 heaves the right gun': (hull, d) => {
    const bad = [];
    for (const g of build(d).board.guns) {
      const s = build(d);
      s.orders.heave = [g.id];
      sail([s], g.w.mass > 0.1 ? 10 : 6, () => [0.5, 0]); // (a mortar takes some shifting)
      const gone = s.board.guns.filter((q) => q.over).map((q) => q.id);
      if (gone.join() !== `${g.id}`) bad.push(`gun ${g.id} ordered over, ${gone.join() || 'none'} went`);
      else if (!(s.stats.mass < s.built.mass) || s.stats.turnAtMaxSpeed < s.built.turnAtMaxSpeed || s.stats.maxSpeed !== s.built.maxSpeed) bad.push(`no better for losing gun ${g.id}`);
    }
    return bad;
  },

  /** One light ball below the waterline doesn't fill her before her people can stop it (a boat with no pump excepted). */
  'B11 survives one leak': (hull, d) => {
    if (!HULLS[hull].pumps) return [];
    const s = build(d);
    s.board.stove(s.plan.lines.stern + s.plan.length * 0.4, s.plan.halfWidth(0), AMMO.round.leak * GUN_WEIGHTS.light.leak);
    let most = 0;
    sail([s], 15, () => [0.5, 0], new Combat(), () => { most = Math.max(most, s.floodFrac); });
    if (s.sinking) return ['sank of a single leak'];
    return s.board.inflow > 0 ? [`the leak was still open after 15 turns, ${Math.round(most * 100)}% full at worst`] : [];
  },

  /** Every mast can fall: she's slower for it but can still move, and her riggers step a jury mast. */
  'B12 loses and restores masts': (hull, d) => {
    const bad = [];
    build(d).board.masts.forEach((m, i) => {
      const s = build(d);
      const whole = s.topSpeed;
      s.board.masts[i].hp = 0.001;
      for (let k = 0; k < 300 && s.board.masts[i].up; k++) s.board.riggingHit({ lx: m.x, ly: 0, dx: 0, dy: 1, ammo: 'round', rangeFrac: 0 });
      if (s.board.masts[i].up) { bad.push(`shot can't fell her ${m.name}`); return; }
      const down = s.topSpeed;
      sail([s], 25, () => [0.5, 0]);
      if (!(down < whole)) bad.push(`no slower for losing her ${m.name}`);
      if (!s.board.masts[i].jury || !(s.topSpeed > down)) bad.push(`no jury ${m.name} after 25 turns`);
    });
    return bad;
  },

  /** She rams and is rammed by the largest and smallest hulls: they never lie one inside the other. */
  'B14 hulls never overlap': (hull, d) => {
    const bad = [];
    for (const other of ['line', 'rowboat']) {
      for (const [a, b] of [[hull, other], [other, hull]]) {
        const s = build(designOf(a));
        const o = build(designOf(b), { team: 'enemy', x: 40, y: 0, heading: Math.PI / 2, idBase: 200 });
        o.speed = 0;
        let deep = 0;
        sail([s, o], 4, (q) => (q === s ? [1, 0] : [0, 0]), new Combat(), () => {
          if (!s.sinking && !o.sinking && !s.exploded && !o.exploded) deep = Math.max(deep, hullOverlap(s, o)?.depth ?? 0);
        });
        if (!Number.isFinite(s.x + o.x)) bad.push(`${a} into ${b}: lost off the chart`);
        if (deep > 0.3) bad.push(`${a} into ${b}: ${deep.toFixed(2)} deep`);
      }
    }
    return bad;
  },

  /** Two of her side by side, one shouldering the other or shearing past, only grind: it takes a blow at an angle to hole either. */
  'B14 side by side they only grind': (hull, d) => {
    const bad = [];
    for (const [v, w, ahead] of [[1, 1, 0], [1, 0.5, 0], [1, 0.5, 0.4], [0.5, 1, 0.4]]) {
      const s = build(d);
      const o = build(d, { team: 'enemy', x: ahead * s.plan.length, y: s.plan.beam + 0.6, idBase: 200 });
      s.speed = v * s.stats.maxSpeed;
      o.speed = w * o.stats.maxSpeed;
      s.push.y = 12;
      let met = false;
      let leak = 0;
      const combat = new Combat();
      sail([s, o], 1, () => [0.5, 0], combat, (events) => {
        met ||= s.contacts.has(o.id);
        for (const e of events) if (e.type === 'ram' || e.scrape) leak += e.leak;
      });
      if (!met) bad.push('they never touched');
      if (leak > 0) bad.push(`at ${v} and ${w} of her speed, a hole of ${leak.toFixed(2)}`);
    }
    return bad;
  },

  /** Boarders can come aboard her and, with her people few, carry her. */
  'B15 can be boarded and carried': (hull, d) => {
    let took = 0;
    for (let i = 0; i < 3 && !took; i++) {
      const s = build(d, { crew: Math.max(2, Math.ceil(d.crew * 0.25)) });
      const o = build(designOf('frigate'), { team: 'enemy', y: s.plan.beam / 2 + 8, idBase: 200 });
      s.speed = o.speed = 0;
      sail([s, o], 20, (q) => { if (q === o) { o.orders.grapple = o.orders.board = true; } return [0, 0]; });
      if (s.captured || s.struck) took++;
    }
    return took ? [] : ['a frigate alongside never carried her with a quarter of her crew'];
  },

  /** Set alight by order she's always lost; a small fire her people put out. */
  'B17 burns, and is put out': (hull, d) => {
    const bad = [];
    const s = build(d);
    sail([s], 16, () => { s.orders.burn = !s.board.condemned && !s.board.fired; return [0, 0]; });
    if (!s.sinking && !s.exploded) bad.push('ordered burnt, she was still afloat after 16 turns');
    const t = build(d);
    t.board.ignite(0, 0);
    sail([t], 10, () => [0, 0]);
    if (t.sinking || t.exploded) bad.push('lost to one burning square');
    return bad;
  },

  /**
   * Over each depth of water and each bottom: afloat where it's deeper than she draws, aground at her own line where it
   * isn't, stopped within a turn however little she touches and at any speed, and holed by rock but not by sand taken
   * gently. The shore she never climbs.
   */
  'B18 is stopped by the shallows': (hull, d) => {
    const bad = [];
    const { draught, maxSpeed } = deriveStats(d);
    const onto = (crest, bottom, share) => {
      const s = build(d);
      s.speed = share * maxSpeed;
      const combat = new Combat();
      combat.land = bank({ crest, bottom });
      const saw = { at: null, over: 0, stop: null, leak: 0, x: 0, ran: 0 };
      let t = 0;
      sail([s], 6, () => [share === 1 ? 1 : 0.5, 0], combat, (events) => {
        t += SIM_STEP;
        for (const e of events) if (e.type === 'aground') saw.leak += e.leak;
        if (saw.at === null && s.ground) Object.assign(saw, { at: t, over: s.ground.over, x: s.x });
        if (saw.at !== null && saw.stop === null && s.speed < 0.5) Object.assign(saw, { stop: t - saw.at, ran: s.x - saw.x });
      });
      return saw;
    };
    // However shoal the bank, she sticks alike: within half her length of where she touched.
    const ran = [0.75, 0.5, 0.25, 0.02].map((k) => onto(k * draught, 'sand', 1).ran);
    if (ran.some((r) => r > d.length / 2 || r > build(d).plan.length / 2)) bad.push(`ran on ${ran.map(f1).join(', ')} over a bank three quarters, half, a quarter and hardly any of her draught deep`);
    for (const bottom of ['sand', 'rock']) {
      if (onto(draught + 0.01, bottom, 1).at !== null) bad.push(`took the ground on ${bottom} in water deeper than she draws`);
      for (const [depth, crest] of [['barely touching', 0.9 * draught], ['half her draught', 0.5 * draught], ['nearly dry', 0.005]]) {
        for (const share of [1, 0.4]) {
          const saw = onto(crest, bottom, share);
          const say = `${bottom}, ${depth}, at ${f1(share * maxSpeed)}`;
          if (saw.at === null) bad.push(`${say}: sailed clean over`);
          else if (saw.over > 0.02) bad.push(`${say}: ${saw.over.toFixed(3)} past her line before she touched`);
          else if (saw.stop === null || saw.stop > TURN_TIME) bad.push(`${say}: ${saw.stop === null ? 'never stopped' : `took ${f1(saw.stop)} s to stop`}`);
          if (bottom === 'rock' && share === 1 && !(saw.leak > 0)) bad.push(`${say}: not holed`);
          if (bottom === 'sand' && share < 1 && share * maxSpeed <= 10 && saw.leak > 0) bad.push(`${say}: holed`);
        }
      }
    }
    // At a real island, from every quarter: brought up, on its bank or its shore, and never on dry land.
    const isle = new Island({ dx: 0, dy: 0, survey: surveyOf() });
    const { minX, maxX, minY, maxY } = isle.bounds;
    const [cx, cy, far] = [(minX + maxX) / 2, (minY + maxY) / 2, Math.hypot(maxX - minX, maxY - minY) / 2 + 30];
    for (let k = 0; k < 4; k++) {
      const a = (k + 0.5) * Math.PI / 2;
      const s = build(d, { x: cx - Math.cos(a) * far, y: cy - Math.sin(a) * far, heading: a });
      const combat = new Combat();
      combat.land = isle;
      let deep = 0;
      let touched = false;
      sail([s], Math.ceil((2 * far) / (maxSpeed * TURN_TIME)) + 4, () => [1, 0], combat, () => {
        touched ||= !!s.ground || s.contacts.has('shore');
        if (!s.sinking) deep = Math.max(deep, ...isle.touches(s).map((c) => c.depth), 0);
      });
      if (touched && deep > 0.5) bad.push(`at an island: ${deep.toFixed(2)} up on the land`);
    }
    return bad;
  },

  /** Steered at a dry beach at every angle, she drives up the sand and sticks: never thrown back, nor far up it, and she can come off. */
  'B18 sticks on a beach': (hull, d) => {
    const bad = [];
    // Steep sand rising out of deep water, so she comes to it with all her way on; solid behind.
    const height = (x) => Math.max(-0.4, (x - 60) * 0.03);
    const beach = { ...bank({ crest: 0 }), depth: (x) => -height(x), clearance: () => 0 };
    for (const angle of [0, 0.5, 1.1]) {
      const s = build(d, { heading: angle });
      s.speed = s.stats.maxSpeed;
      const combat = new Combat();
      combat.land = beach;
      let back = 0, was = null, on = false, up = 0;
      sail([s], 5, () => [1, 0], combat, () => {
        if (was) back = Math.max(back, (was.x - s.x) * Math.cos(s.heading) + (was.y - s.y) * Math.sin(s.heading));
        was = { x: s.x, y: s.y };
        on ||= !!s.ground;
        for (const p of hullPolygon(s)) up = Math.max(up, p.x - 60);
      });
      const say = `at ${f1(angle)} to the beach`;
      if (back > 0.01) bad.push(`${say}: thrown back ${back.toFixed(2)}`);
      if (up > 2.5) bad.push(`${say}: ${f1(up)} up the sand`);
      if (s.speed > 0.5 && s.ground) bad.push(`${say}: still making ${f1(s.speed)}`);
      if (angle === 0 && !on && deriveStats(d).draught < 0.1) bad.push(`${say}: never reached the sand`);
      let off = false;
      sail([s], 16, () => [0.5, 1], combat, () => { off ||= !s.ground; });
      if (!off && !s.sinking && s.alive) bad.push(`${say}: never came off`);
    }
    return bad;
  },

  /** Aground she lies just where she is, whatever hits her or pulls at her: a ship of her own kind ramming her, one lashed to her sailing on, or a consort towing. */
  'B18 aground, is not shoved along': (hull, d) => {
    const bad = [];
    const flat = bank({ crest: 0.8 * deriveStats(d).draught, from: -1e6 });
    for (const how of ['ram', 'line', 'tow']) {
      const s = build(d);
      const o = how === 'ram' ? build(d, { team: 'enemy', y: -s.plan.length * 1.5, heading: Math.PI / 2, idBase: 200 })
        : build(d, { team: how === 'tow' ? 'player' : 'enemy', y: -s.plan.beam - 1.5, idBase: 200 });
      s.speed = 0;
      o.speed = how === 'ram' ? o.stats.maxSpeed : 0;
      const combat = new Combat();
      // The other has deep water under her: only the ship aground is sounded.
      const deepFor = (q) => q.y < -s.plan.beam / 2;
      combat.land = { ...flat, depth: (x, y) => (deepFor({ x, y }) ? 1 : flat.depth(x, y)) };
      if (how === 'line') o.orders.grapple = true;
      if (how === 'tow') o.orders.tow = s;
      let held = how === 'ram';
      let turn = 0;
      // Lashed, she's given a turn to throw her irons, then all sail.
      sail([s, o], 4, (q) => (q === o ? [turn++ || how === 'ram' ? 1 : 0, 0] : [0, 0]), combat, () => { held ||= !!s.lash || s.tied; });
      if (!held) bad.push(how === 'tow' ? 'never took the tow' : 'never grappled');
      const moved = Math.hypot(s.x, s.y) + Math.abs(s.heading) * s.plan.length;
      if (!s.sinking && moved > 0.01) bad.push(`${{ ram: 'rammed', line: 'lashed to a ship sailing on', tow: 'towed' }[how]}, she shifted ${moved.toFixed(3)}`);
    }
    return bad;
  },

  /** She works off again: turned about on a shelving bank, she's afloat in the end, on sand or rock. */
  'B18 works off again': (hull, d) => {
    const bad = [];
    for (const bottom of ['sand', 'rock']) {
      const s = build(d);
      s.speed = 0.4 * s.stats.maxSpeed;
      const combat = new Combat();
      combat.land = bank({ crest: 0.005, slope: 60, bottom });
      for (let n = 0; n < 12 && !s.ground; n++) sail([s], 1, () => [0.5, 0], combat);
      sail([s], 1, () => [0.5, 0], combat);
      if (!s.ground) { bad.push(`${bottom}: never took it`); continue; }
      let turns = 0;
      for (; turns < 40 && s.ground && !s.sinking; turns++) {
        const off = wrapAngle(Math.PI - s.heading);
        sail([s], 1, () => (Math.abs(off) > 0.2 ? [0, Math.sign(off)] : [1, 0]), combat);
        s.board.water = 0; // (how well she keeps the sea out is another check's business)
      }
      if (s.ground) bad.push(`${bottom}: still aground after ${turns} turns`);
    }
    return bad;
  },

  /** The computer can sail and fight her against her own like without a fault. */
  'B19 the computer handles her': (hull, d) => {
    let moved = 0;
    let turned = 0;
    // Her own kind to fight; but a ship that seeks no fight may lie quiet by another such, so a frigate to run from.
    const foe = HULLS[hull].role ? designOf('frigate') : d;
    const [a, b] = [build(d), build(foe, { team: 'enemy', y: 120, heading: Math.PI, idBase: 200 })];
    fight([a, b], 25, () => {
      moved = Math.max(moved, Math.hypot(a.x, a.y));
      turned = Math.max(turned, Math.abs(wrapAngle(a.heading)));
    });
    if (![a.x, a.y, a.speed, a.heading, b.x, b.y].every(Number.isFinite)) return ['her position came out as nonsense'];
    if (!(moved > a.plan.length * 0.5)) return ['she never got under way'];
    return turned > 0.05 ? [] : ['she was never steered'];
  },

  /** A battery stays where it was built, whatever runs into it, and never fills. */
  'F1 never stirs': (hull, d) => {
    const s = build(d);
    const o = build(designOf('line'), { team: 'enemy', x: 40, heading: Math.PI, idBase: 200 });
    o.speed = o.stats.maxSpeed;
    let met = false;
    sail([s, o], 5, () => [1, 0.5], new Combat(), () => { met ||= s.contacts.has(o.id); });
    const bad = met ? [] : ['the ship of the line never ran into it'];
    if (Math.hypot(s.x, s.y, s.heading, s.speed) > 1e-6) bad.push(`it's now at ${s.x}, ${s.y}, heading ${s.heading}, speed ${s.speed}`);
    if (s.board.water) bad.push('it took in water');
    return bad;
  },

  /**
   * A shot gets into it just where its path lies clear: through every embrasure, from straight ahead round to
   * as far as its guns train, and by the open back; the solid stone between them, and down its sides, stops every one, and timber most. Hammered long enough any section comes down, a side's sooner than the
   * front's and a wooden one far sooner than stone, and stops no more.
   */
  'F2 its walls stop shot': (hull, d) => {
    if (HULLS[hull].bastion) return bastionWalls(d);
    const through = (wall, a) => {
      let men = 0;
      for (let i = 0; i < 300; i++) {
        const s = i % 4 ? null : build(fit({ ...d, wall }));
        const b = (through.s = s ?? through.s).board;
        const P = b.plan;
        const [dx, dy] = [-Math.cos(a), -Math.sin(a)];
        const across = (Math.random() - 0.5) * 0.8;
        const lx = Math.abs(Math.cos(a)) > 0.6 ? Math.sign(Math.cos(a)) * P.lines.stem : across * P.length;
        const ly = Math.abs(Math.sin(a)) > 0.7 ? Math.sign(Math.sin(a)) * P.beam / 2 : across * P.beam;
        const r = b.shotHit({ lx: lx * 0.99, ly: ly * 0.99, h: 0.5 + Math.random() * 2, dx, dy, ammo: 'round', rangeFrac: 0.3 });
        if (!r.walled) men++;
      }
      return men / 300;
    };
    const bad = [];
    for (const wall of ['stone', 'wood']) {
      const [front, side, back] = [0, Math.PI / 2, Math.PI].map((a) => through(wall, a));
      if (!(front < side && side < back && back > 0.95)) bad.push(`${wall}: ${[front, side, back].map((v) => v.toFixed(2)).join(', ')} of the shot got in by the front, side and back`);
    }
    if (!(through('stone', 0) < through('wood', 0))) bad.push('wood stops as much as stone');
    // Shot by shot along the front: what the picture shows as an embrasure is one.
    for (const wall of ['stone', 'wood']) {
      const P = build(fit({ ...d, wall })).plan;
      for (const a of [0, 0.2, -0.35, 0.7, -1]) for (let y = -P.lines.beam + 0.05; y < P.lines.beam; y += 0.37) {
        const b = build(fit({ ...d, wall })).board;
        const clear = P.bowGuns.some((g) => throughGap(y - g.y, -Math.tan(a), 0.06));
        const solid = !P.bowGuns.some((g) => throughGap(y - g.y, -Math.tan(a), -0.06));
        if (solid && Math.abs(y + Math.tan(a) * (P.lines.stem - FORT.parapet)) > P.lines.beam - FORT.wall) continue; // (in at the corner, it's the side wall's affair)
        const r = b.shotHit({ lx: P.lines.stem - 0.01, ly: y, h: 1, dx: -Math.cos(a), dy: Math.sin(a), ammo: 'round', rangeFrac: 0.5 });
        if (clear && r.walled) bad.push(`${wall}: a shot clean through an embrasure (at ${y.toFixed(1)}, ${a} aslant) was stopped`);
        if (solid && wall === 'stone' && !r.walled) bad.push(`stone: a shot went through solid wall (at ${y.toFixed(1)}, ${a} aslant)`);
        if (solid && b.shotHit({ lx: P.lines.stem - 0.01, ly: y, h: 1, dx: -Math.cos(a), dy: Math.sin(a), ammo: 'grape', rangeFrac: 0.2 }).walled !== true) bad.push(`${wall}: grape went through solid wall`);
      }
    }
    const stands = {};
    for (const wall of ['stone', 'wood']) {
      const b = build(fit({ ...d, wall })).board;
      const P = b.plan;
      const side = b.walls.findIndex((w) => w.face === 'side' && w.y0 > 0);
      const mid = (b.walls[side].x0 + b.walls[side].x1) / 2;
      for (const [k, at] of [[0, { lx: P.lines.stem * 0.99, ly: -P.lines.beam + 1.6, dx: -1, dy: 0 }], [side, { lx: mid, ly: P.lines.beam * 0.99, dx: 0, dy: -1 }]]) {
        const shot = { ...at, h: 1, ammo: 'round', rangeFrac: 0.1 };
        const was = b.walls.map((w) => w.left);
        let n = 0;
        while (!b.walls[k].down && n < 500) { b.shotHit({ ...shot }); n++; }
        if (k) { if (n >= stands[wall]) bad.push(`${wall}: a side wall stood ${n} shot and the front ${stands[wall]}`); } else stands[wall] = n;
        if (b.walls.some((w, i) => i !== k && w.left < was[i])) bad.push(`${wall}: a section wore away that was never hit`);
        if (b.walls[k].down && Array.from({ length: 40 }, () => b.shotHit({ ...shot })).some((r) => r.walled)) bad.push(`${wall}: a section that's down still stops shot`);
      }
    }
    if (stands.stone >= 500 || stands.wood * 3 > stands.stone) bad.push(`a section stood ${stands.stone} shot in stone and ${stands.wood} in wood`);
    return bad;
  },

  /**
   * Its own shot goes out as the enemy's comes in: clear of the wall as far round as each gun trains and in again along
   * the same line, stopped by it further round, and over it once it's down. In a battle its guns laid as far round as
   * they go hardly ever hit their own wall with round shot, and often with the edge of a fan of grape, and what they
   * hit it with goes no further.
   */
  'F6 its own shot goes out by the gaps': (hull) => {
    const bad = [];
    for (const d of builds(hull)) {
      const b = build(d).board, P = b.plan, seen = new Set();
      for (const g of b.guns) {
        const a = g.a ?? 0, run = FORT.embrasure.at - FORT.gunAt;
        const x = g.x + Math.cos(a) * run, y = g.y + Math.sin(a) * run;
        for (let k = -15; k <= 15; k++) {
          const off = (k / 15) * FORT.arcHalf, dx = Math.cos(a + off), dy = Math.sin(a + off);
          if (b.ownWall({ x, y, dx, dy, ammo: 'grape' })) seen.add(`${sizeOf(d)}: gun ${g.id} trained ${Math.round((off * 180) / Math.PI)}° fires into its own wall`);
          const at = P.entry(x + dx * 60, y + dy * 60, -dx, -dy);
          if (b.wallMet(at.x, at.y, -dx, -dy)) seen.add(`${sizeOf(d)}: gun ${g.id} can fire out at ${Math.round((off * 180) / Math.PI)}° and not be fired on`);
        }
        const k = P.sectionBy(x, y);
        for (const off of [-1.3, 1.3]) {
          const shot = { x, y, dx: Math.cos(a + off), dy: Math.sin(a + off), ammo: 'round' };
          if (!b.ownWall(shot)) seen.add(`${sizeOf(d)}: gun ${g.id} fired through solid wall`);
          for (const w of b.walls) w.down = true;
          if (b.ownWall(shot)) seen.add(`${sizeOf(d)}: gun ${g.id} was stopped by a wall that's down`);
          for (const w of b.walls) w.down = false;
        }
        if (b.walls[k].left < 1) seen.add('its own shot wore the wall away');
      }
      bad.push(...[...seen].slice(0, 3));
    }
    for (const ammo of ['round', 'grape']) {
      const s = build(designOf(hull));
      const side = s.board.batteries.at(-1), way = facingOf(side, s.plan) + FORT.arcHalf * 0.97; // (outward from the point)
      const o = build(designOf('frigate'), { team: 'enemy', x: Math.cos(way) * 60, y: Math.sin(way) * 60, heading: way, idBase: 200, crew: 20 });
      for (const q of s.board.batteries) s.ammo[q] = ammo;
      s.orders.port = s.orders.starboard = true;
      s.speed = o.speed = 0;
      let own = 0, shots = 0;
      const c = new Combat();
      sail([s, o], 8, () => [0, 0], c, (events) => {
        for (const e of events) if (e.type === 'shot' && e.ship === s) shots += AMMO[ammo].pellets ?? 1; else if (e.type === 'hit' && e.ship === s && e.by === s) { own++; if (!e.walled) bad.push('its own shot did it harm'); }
        for (const q of c.balls) if (q.owner === s && q.t < 0.1 && s.board.ownWall({ ...local(s, q), ammo: 'grape' })) bad.push('a ball flew on out of solid wall');
      });
      const share = own / Math.max(1, shots);
      if (!shots) bad.push(`it never fired its ${ammo}`);
      else if (ammo === 'round' ? share > 0.1 : share < 0.05 || share > 0.6) bad.push(`${Math.round(share * 100)}% of its ${ammo}, laid as far round as it goes, hit its own wall`);
    }
    return [...new Set(bad)];
  },

  /** With a furnace its people carry hot shot to the guns; with nobody to carry it, or no furnace, they fire it cold. */
  'F3 heats its shot': (hull, d) => {
    const bad = [];
    const fire = (design, change = () => {}) => {
      const s = build(fit(design));
      const o = build(designOf('line'), { team: 'enemy', x: 70, heading: Math.PI / 2, idBase: 200 });
      for (const side of s.board.batteries) s.ammo[side] = 'hot';
      s.orders.port = s.orders.starboard = true;
      change(s);
      const shot = { hot: 0, round: 0 };
      s.speed = o.speed = 0;
      sail([s, o], 10, () => [0, 0], new Combat(), (events) => { for (const e of events) if (e.type === 'shot' && e.ship === s) shot[e.ammo]++; });
      return shot;
    };
    const hot = fire({ ...d, furnace: true });
    if (!hot.hot) bad.push('it never fired a hot shot');
    const cold = fire({ ...d, furnace: true }, (s) => { for (const f of s.board.furnaces) f.working = false; s.board.duties = ['guns', ...s.board.duties.filter((k) => !['guns', 'carpenters'].includes(k)), 'carpenters']; });
    if (!cold.round) bad.push('with its furnace down it never fell back to cold shot');
    return bad;
  },

  /** Its last gun gone, its people get away to another battery if they can walk to one, never by water, or to a friendly ship whose boats come for them, and then it strikes; and it's no matter how few they are till then. */
  'F4 silenced, it gives up': (hull, d) => {
    const bad = [];
    const flat = { dx: 0, dy: 0, height: () => 5, rise: () => 0, survey: { works: [], bluffs: [], town: null, stony: () => false, chart: { at: () => 5 } } }; // (all of it dry land)
    for (const by of ['battery on the same shore', 'battery', 'frigate', null]) {
      const friend = by?.split(' ')[0] ?? null, shore = by !== friend;
      const s = build(d);
      const o = build(friend === 'battery' ? d : designOf('frigate'), { team: friend ? 'player' : 'enemy', x: -60, idBase: 200, crew: friend === 'battery' ? 10 : 20 });
      s.speed = o.speed = 0;
      if (shore) for (const f of [s, o]) Object.assign(f, { grounds: flat, posts: [s, o] });
      const had = o.board.crewAlive;
      for (const g of s.board.guns) g.working = false;
      sail([s, o], 8, () => {
        if (friend && s.alive && !s.struck) s.orders.transfers = [{ to: o, n: 99 }];
        return [0, 0];
      });
      if (!s.struck) bad.push(friend ? `with a friendly ${by} by, it never struck` : 'alone, it never struck');
      if (shore && o.board.crewAlive <= had) bad.push('nobody got away to the other battery');
      if (friend === 'battery' && !shore && o.board.crewAlive > had) bad.push('its people went to a battery they can\'t walk to');
      if (friend === 'frigate' && o.board.crewAlive <= had) bad.push('no boat took its people off to the ship');
    }
    // Emptied to the last man, its colours still fly, and it fires nothing.
    const s = build(d), o = build(designOf('frigate'), { team: 'enemy', x: 60, idBase: 200 });
    s.speed = o.speed = 0;
    o.orders = { ...o.orders, port: false, starboard: false };
    for (const c of s.board.crew) Object.assign(c, { alive: false, gone: true });
    const whole = o.board.crewAlive;
    sail([s, o], 4, () => [0, 0]);
    if (!s.alive || s.struck) bad.push('left empty, it struck');
    if (o.board.crewAlive < whole) bad.push('left empty, it still fired');
    return bad;
  },

  /** Ordered blown up, it goes in the third turn with nobody in it: its people have run clear, and nearly all of them live. */
  'F5 its people run clear': (hull, d) => {
    const bad = [];
    let had = 0;
    let left = 0;
    for (const wall of ['stone', 'wood', 'stone', 'wood']) {
      const s = build(fit({ ...d, wall }));
      const o = build(designOf('frigate'), { team: 'enemy', x: 150, idBase: 200 });
      s.speed = o.speed = 0;
      had += s.board.crewAlive;
      s.orders.burn = true;
      sail([s, o], 3, () => [0, 0]);
      if (!s.exploded) bad.push(`${wall}: it hadn't gone up in three turns`);
      left += s.board.crew.filter((c) => c.alive).length;
    }
    if (left < had * 0.9) bad.push(`only ${left} of ${had} got clear`);
    return bad;
  },
};

/**
 * A bank for the trials, lying across the way of a ship heading 0: open sea shelving over `slope` units from `from` up
 * to `crest` deep (the chart's depth), and as deep as that ever after, all one `bottom`, 'sand' or 'rock'. It answers
 * what the rules ask of an `Island`.
 */
function bank({ crest, bottom = 'sand', from = 30, slope = 20 }) {
  const depth = (x) => 0.38 - (0.38 - crest) * Math.max(0, Math.min(1, (x - from) / slope));
  return {
    depth, bottom: () => bottom, ground: () => bottom, awashUnder: () => [], rockAt: () => null, touches: () => [], touch: () => null,
    far: () => false, clearance: () => Infinity, screened: () => false, top: () => 0,
  };
}

/** A battle, the computer handling every ship. */
function fight(ships, turns, each = null, seen = null) {
  const combat = new Combat();
  sail(ships, turns, (s) => {
    const foe = ships.find((o) => o !== s && o.alive);
    if (!foe) return null;
    s.command = planEnemyMove(s, foe, { ships, boats: combat.boarding.boats }) ?? s.command;
    each?.();
    return null;
  }, combat, seen);
  return combat;
}

/** A short print of every event and the end of a seeded battle between two of a hull: unchanged by a change that shouldn't touch her. */
function fingerprint(hull) {
  dice = 7;
  let h = 0;
  const add = (v) => { for (const c of String(v)) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; };
  const ships = [build(designOf(hull)), build(designOf(hull), { team: 'enemy', y: 90, heading: Math.PI, idBase: 200 })];
  for (const s of ships) s.wind = 1;
  fight(ships, 20, null, (events) => { for (const e of events) add(e.type); });
  for (const s of ships) add([s.x, s.y, s.heading, s.speed, s.board.water, s.board.crewAlive, s.board.workingGuns].join());
  return (h >>> 0).toString(16).padStart(8, '0');
}

// ---------------------------------------------------------------- the trials

const args = process.argv.slice(2);
const names = args.filter((a) => !a.startsWith('--'));
const unknown = names.filter((n) => !HULLS[n]);
if (unknown.length) {
  console.error(`No such hull: ${unknown.join(', ')}. There are ${Object.keys(HULLS).join(', ')}.`);
  process.exit(2);
}
const hulls = names.length ? names : Object.keys(HULLS);

if (hulls.length > 1) {
  // A process to each hull, as many at once as there are cores, their reports printed in order.
  const reports = [];
  const queue = hulls.map((hull, i) => ({ hull, i }));
  let failed = 0;
  const hand = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const flags = args.filter((a) => a.startsWith('--'));
      reports[job.i] = await new Promise((done) => {
        execFile(process.execPath, [fileURLToPath(import.meta.url), job.hull, ...flags], (err, out, said) => {
          if (err) failed++;
          done(out + said);
        });
      });
    }
  };
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), hulls.length) }, hand));
  process.stdout.write(reports.join(''));
  if (!args.includes('--seeded')) console.log(failed ? `\n${failed} of ${hulls.length} hulls failed` : '\nAll passed');
  process.exitCode = failed ? 1 : 0;
} else if (args.includes('--seeded')) {
  for (const hull of hulls) console.log(hull.padEnd(10), fingerprint(hull));
} else {
  let failed = 0;
  for (const hull of hulls) {
    const st = deriveStats(designOf(hull));
    const deg = (a) => `${Math.round((a * 180) / Math.PI)}°`;
    console.log(`\n${HULLS[hull].name}: speed ${f1(st.maxSpeed)}, gathers ${f1(st.accel)}, turns ${deg(st.turnAtMinSpeed)}/${deg(st.turnAtMaxSpeed)}, `
      + `hold ${Math.round(st.hold)}, berths ${st.berths}, hands ${st.hands}, mass ${st.mass.toFixed(2)}`);
    const trial = [...new Set((HULLS[hull].gear ?? []).map(([name]) => name).filter((name) => PIECES[name]?.trial))];
    if (trial.length) console.log(`  note Gear the owner hasn't yet passed (SHIP-ART.md, section 5): ${trial.join(', ')}`);
    for (const [name, check] of Object.entries(CHECKS)) {
      if (HULLS[hull].fort ? AFLOAT.test(name) : name.startsWith('F')) continue;
      dice = 1;
      let bad;
      try {
        bad = check(hull, fit(designOf(hull)));
      } catch (e) {
        bad = [`threw ${e.stack.split('\n').slice(0, 3).join(' ')}`];
      }
      if (bad.length) failed++;
      console.log(`  ${bad.length ? 'FAIL' : 'ok  '} ${name}${bad.length ? `: ${bad.slice(0, 4).join('; ')}${bad.length > 4 ? `; and ${bad.length - 4} more` : ''}` : ''}`);
    }
  }
  process.exitCode = failed ? 1 : 0;
}
