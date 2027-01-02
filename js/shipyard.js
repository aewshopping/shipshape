// The shipyard: a ship's design (her hull, built longer or shorter, her guns and their weight, her crew) and the
// stats it gives her. Headless: no DOM, no canvas.
//
// Everything is reckoned against the frigate as built, and every stat comes out as the frigate's (`SHIP`) times a
// ratio of hers to the frigate's, so the frigate gets exactly `SHIP`'s figures and the rest scale from her.

import { SHIP, SHIPYARD as Y, RIGS, GUN_WEIGHTS, MORTARS, CHASER, SLIDE, HULLS, HOLD, HULL, OARS, BOW, DRAUGHT, FORT, BASTION, FURNACE, BOATS } from './config.js';
import { FRIGATE_PLAN, shapedPlan } from './deckPlan.js';
import { fortPlan, bastionSize, breadthOf } from './fortPlan.js';

const F = HULLS.frigate;

/**
 * A design on `hull`, as the shipyard first offers her, with `changes` made: `extra` gun ports (or rowing benches)
 * longer (negative, shorter), `gunWeight`, `guns` (broadside guns, in pairs), `crew`, `bow` (chasers) and,
 * on a bomb ship, `mortar` (`MORTARS`); on a gun battery `extra` is guns, `wall` ('stone' or 'wood') and `furnace` (for heated shot).
 */
export function designOf(hull = 'frigate', changes = {}) {
  const h = HULLS[hull] ?? F;
  return { hull: HULLS[hull] ? hull : 'frigate', extra: 0, gunWeight: 'light', guns: 0, bow: false, ...h.start, ...changes };
}

/** Length gained or lost a step: a gun port's room on a sailing hull, a rowing bench's on an oared one. */
export function lengthStep(h) {
  return h.bench ?? (h.oars ? OARS.waist * h.length / (h.oars / 2 - 1) : Y.port);
}

/** The steps a hull may be shortened (negative) or lengthened by. */
export function lengthRange(h) {
  if (h.bastion) return BASTION.guns.map((n) => (n - h.start.guns) / 2); // a gun to each side at a time
  if (h.fort) return FORT.guns.map((n) => n - h.start.guns);
  const step = lengthStep(h);
  return [
    Math.ceil(-(1 - (h.shortest ?? Y.shortest)) * h.length / step - 1e-9) + 0, // (+ 0: never -0)
    Math.floor(((h.longest ?? Y.longest) - 1) * h.length / step + 1e-9),
  ];
}

/** Her length as built. */
export function lengthOf(design) {
  const h = HULLS[design.hull];
  if (h.bastion) return bastionSize(fortGuns(design)).length;
  if (h.fort) return h.length; // a longer battery is broader across its face, not deeper
  return h.length + (design.extra ?? 0) * lengthStep(h);
}

/** Her beam as built: her hull's, but a battery's goes by its guns. */
export function beamOf(design) {
  const h = HULLS[design.hull];
  return h.bastion ? bastionSize(fortGuns(design)).beam : h.fort ? breadthOf(fortGuns(design)) : h.beam;
}

/** The guns in a battery of `design`. */
function fortGuns(design) {
  const h = HULLS[design.hull];
  return h.start.guns + (design.extra ?? 0) * (h.bastion ? 2 : 1);
}

/** Oars she pulls, a pair to each bench. */
export function oarsOf(design) {
  const h = HULLS[design.hull];
  return h.oars ? h.oars + 2 * (design.extra ?? 0) : 0;
}

/** The deck of `h` at the shortest or longest (`end`, 0 or 1) she's built: her length by her beam. */
const deckAt = (h, end) => (h.length + lengthRange(h)[end] * lengthStep(h)) * h.beam;

/**
 * How many boats a ship of `design` carries: by the size of her deck (her length by her beam), in a straight line from
 * `BOATS.few` on the shortest sloop to `BOATS.most` on the longest ship of the line, to the nearest whole boat. None in a battery, or a hull built without.
 */
export function boatsFor(design) {
  const h = HULLS[design.hull];
  if (h.fort || h.boats === false) return 0;
  const least = deckAt(HULLS.sloop, 0), most = deckAt(HULLS.line, 1);
  const n = BOATS.few + ((BOATS.most - BOATS.few) * (lengthOf(design) * h.beam - least)) / (most - least);
  return Math.max(BOATS.few, Math.min(BOATS.most, Math.round(n)));
}

/**
 * The weight of metal she throws, of a design `d` and its figures: one broadside's guns and her bow guns, in pounds of shot. The player's only ever shown it
 * as a bar against a frigate's, so a captain sees what more guns, or heavier, are worth without counting pounds.
 */
export const metalOf = (st, d) => (st.fort ? 0 : (d.guns ?? 0) / 2) * GUN_WEIGHTS[d.gunWeight].pounds + st.plan.bowGuns.reduce((sum, g) => sum + GUN_WEIGHTS[g.weight].pounds, 0);

/**
 * Her gun ports a side, a port's room apart about her middle, nearest the middle first: guns fill them from the
 * middle outward. None on an oared hull, whose guns are in her bow, nor on one built with none (a fishing boat
 * lengthened is only a longer fishing boat).
 */
export function portsOf(design) {
  const h = HULLS[design.hull];
  if (h.oars || !h.ports) return [];
  const L = lengthOf(design), mid = 0.5 * L / F.length, n = h.ports + (design.extra ?? 0);
  return Array.from({ length: n }, (_, i) => mid + (i - (n - 1) / 2) * Y.port)
    .sort((p, q) => Math.abs(p - mid) - Math.abs(q - mid) || q - p);
}

/** A design brought within her hull's bounds: her length, a gun to each port at most, guns her beam can take, crew to her berths, chasers if she mounts them. */
export function fit(design) {
  const h = HULLS[design.hull];
  const d = { ...design };
  const [lo, hi] = lengthRange(h);
  d.extra = Math.max(lo, Math.min(hi, Math.round(d.extra ?? 0)));
  if (h.fort) {
    // Always heavy guns, as many as it's long; its walls of one sort or the other.
    Object.assign(d, { gunWeight: h.start.gunWeight, guns: fortGuns(d), bow: false, wall: FORT.strength[d.wall] ? d.wall : h.start.wall, furnace: !!d.furnace });
    delete d.mortar;
    d.crew = Math.max(1, Math.min(fortBerths(d), Math.round(d.crew ?? 1)));
    return d;
  }
  delete d.wall;
  delete d.furnace;
  const w = GUN_WEIGHTS[d.gunWeight];
  if (!w || w.slideOnly || h.beam < w.beam) d.gunWeight = 'light';
  d.guns = h.oars ? 0 : Math.max(0, Math.min(2 * portsOf(d).length, 2 * Math.floor((d.guns ?? 0) / 2)));
  d.bow = !!h.chasers; // a hull that can mount bow chasers always does: they're no longer a choice
  if (h.mortar) d.mortar = MORTARS[d.mortar] ? d.mortar : h.start.mortar;
  else delete d.mortar;
  d.crew = Math.max(1, Math.min(measure(d).berths, Math.round(d.crew ?? 1)));
  return d;
}

/** How many a battery of `design` has room for. */
function fortBerths(design) {
  return FORT.berths[0] + FORT.berths[1] * fortGuns(design);
}

/** A weight's pull on her turning: less amidships, most at her very ends. */
function reach(x, L) {
  return Y.reach[0] + Y.reach[1] * (x / (L / 2)) ** 2;
}

/** Her form, measured: what every stat is worked out from, before it's set against the frigate's. */
function measure(design) {
  const h = HULLS[design.hull];
  const rig = RIGS[h.masts.length ? h.rig : 'none'];
  const L = lengthOf(design), B = h.beam;
  const area = (L / F.length) * (B / F.beam);
  const cloth = h.masts.reduce((sum, m) => sum + m.area, 0) * (B / F.beam);
  const drive = cloth * rig.drive;
  const gun = GUN_WEIGHTS[design.gunWeight] ?? GUN_WEIGHTS.light;
  // Her mass, and her load: the same with each gun weighed by how far it stands from her middle. What she carries
  // low amidships (cargo, fish, ballast) weighs as her hull does.
  let mass = Y.hullMass * area + Y.sparMass * cloth + Y.manMass * design.crew + (h.ballast ?? 0);
  let load = mass;
  const weigh = (x, m) => { mass += m; load += m * reach(x, L); };
  const ports = portsOf(design);
  const stations = ports.slice(0, (design.guns ?? 0) / 2);
  for (const x of stations) weigh(x, 2 * gun.mass);
  if (design.bow) weigh(Y.chaserX * L, 2 * CHASER.mass);
  const slide = GUN_WEIGHTS[SLIDE.weight];
  if (h.slide) weigh(Y.slideX * L, slide.mass);
  const flank = GUN_WEIGHTS[SLIDE.flank];
  for (let i = 0; i < (h.flank ?? 0); i++) weigh(Y.slideX * L, flank.mass);
  const mortar = h.mortar ? GUN_WEIGHTS[mortarOf(design)] : null;
  if (mortar) weigh(h.mortar * L, mortar.mass);
  // Hands to work her, and the men left over for the oars.
  const gunHands = stations.length * gun.crew + (design.bow ? CHASER.crew : 0) + (h.slide ? slide.crew : 0)
    + (h.flank ?? 0) * flank.crew + (mortar ? mortar.crew : 0);
  const sailHands = h.masts.length ? Math.max(1, Math.round(rig.hands * cloth)) : 0;
  // An open boat is steered by her oars: nobody stands at a helm.
  const working = gunHands + HOLD.pumpCrew * h.pumps + sailHands + (h.helm === false ? 0 : Y.helm);
  const oars = oarsOf(design);
  const rowers = Math.max(0, Math.min(oars, design.crew - working));
  const pull = rowers * Y.rowPull;
  return {
    h, rig, L, B, area, cloth, drive, mass, load, stations, ports: ports.length, oars, rowers, pull,
    gunHands, sailHands, hands: working + oars,
    // An open boat has no berths below, only her thwarts and stern sheets: fewer fixed than a decked hull.
    berths: Math.floor((h.berths ?? Y.berths) + Y.berthArea * area + oars),
    sail: drive ? drive ** Y.speedDrive * (F.beam / B) ** Y.speedBeam * mass ** -Y.speedMass : 0,
    oar: pull ? Y.oarSpeed * (pull / mass) ** (1 / 3) * (L / Y.oarLength) ** 0.25 : 0,
    gather: (drive + Y.rowDrive * pull) / mass * (1 + Y.small) / (area + Y.small),
    handy: (F.length / L) * Math.sqrt(area / load) * rig.turn,
  };
}

const YARDSTICK = measure(designOf('frigate'));

/**
 * Her stats, for `Ship`: `SHIP`'s, with her speed, acceleration and turning worked out from her form against the
 * frigate's, and what the rest of the rules need to know of her (`length`, `beam`, `size`, `hold`, her guns'
 * `stations`, `berths`, `hands` to work her, her `rowers`, her type's `standardCrew`, and her speeds under sail and
 * oars apart).
 */
export function deriveStats(design) {
  if (HULLS[design.hull].fort) return fortStats(design);
  const m = measure(design);
  const sailSpeed = m.sail ? SHIP.maxSpeed * (m.sail / YARDSTICK.sail) : 0;
  const oarSpeed = m.oar ? SHIP.maxSpeed * m.oar : 0;
  const maxSpeed = oarSpeed ? Math.cbrt(sailSpeed ** 3 + oarSpeed ** 3) : sailSpeed;
  const turn = m.handy / YARDSTICK.handy;
  return {
    ...SHIP,
    design: { ...design },
    hull: m.h,
    gunWeight: design.gunWeight,
    rig: m.rig,
    length: m.L,
    beam: m.B,
    size: m.area,
    maxSpeed,
    sailSpeed,
    oarSpeed,
    startSpeed: SHIP.startSpeed * (maxSpeed / SHIP.maxSpeed),
    accel: Math.min(maxSpeed, SHIP.accel * (m.gather / YARDSTICK.gather)),
    turnAtMinSpeed: Math.min(Y.turnCap, SHIP.turnAtMinSpeed * turn),
    turnAtMaxSpeed: Math.min(Y.turnCap, SHIP.turnAtMaxSpeed * turn),
    gather: SHIP.accel * (m.gather / YARDSTICK.gather), // her acceleration before any cap: lightening her raises it
    handy: turn, // her turning against the frigate's, before any cap
    hold: HOLD.capacity * m.area * (m.h.hold ?? 1),
    draught: DRAUGHT[m.h.draught] ?? SHIP.draught,
    mass: m.mass,
    load: m.load,
    spars: Y.sparMass * m.cloth, // the weight of her masts and spars, each mast's by its share of her canvas
    stations: m.stations,
    ports: m.ports,
    oars: m.oars,
    rowers: m.rowers,
    berths: m.berths,
    boats: boatsFor(design),
    hands: m.hands,
    sailHands: m.sailHands,
    standardCrew: m.h.start.crew, // her type's crew as built: where she strikes is reckoned from it, however many sail in her
    plan: planOf(design),
  };
}

/** A gun battery's stats: it never stirs, so all that would move it is nothing. */
function fortStats(design) {
  const h = HULLS[design.hull];
  const n = fortGuns(design);
  const still = { maxSpeed: 0, sailSpeed: 0, oarSpeed: 0, startSpeed: 0, accel: 0, turnAtMinSpeed: 0, turnAtMaxSpeed: 0, gather: 0, handy: 0 };
  return {
    ...SHIP,
    ...still,
    design: { ...design },
    hull: h,
    fort: true,
    gunWeight: design.gunWeight,
    rig: RIGS.none,
    length: lengthOf(design),
    beam: beamOf(design),
    size: (FORT.size * n) / h.start.guns,
    hold: 100,
    draught: DRAUGHT[h.draught],
    mass: FORT.mass,
    load: FORT.mass,
    spars: 0,
    stations: [],
    ports: 0,
    oars: 0,
    rowers: 0,
    berths: fortBerths(design),
    boats: 0,
    hands: n * FORT.gunCrew + (design.furnace ? Math.round(n * FURNACE.crew) : 0),
    sailHands: 0,
    standardCrew: h.start.crew,
    plan: planOf(design),
  };
}

/**
 * Her stats with the guns `gone` heaved over the side (each a gun of her deck plan, `Shipboard`'s) and the fallen
 * `masts` cut away: every one lightens her, so she gathers way quicker (her acceleration goes as one over her mass)
 * and turns quicker (as the square root of her load before over after, a gun at her ends counting most), both as
 * capped as she was built. Her top speed is as it was: her canvas and her lines set that. `base` is her stats as built.
 */
export function lightened(base, gone, masts = []) {
  const L = base.length ?? F.length;
  const mass0 = base.mass ?? YARDSTICK.mass;
  const load0 = base.load ?? YARDSTICK.load;
  let mass = mass0;
  let load = load0;
  for (const g of gone) {
    // Weighed as the shipyard weighed her: a broadside gun where it stands, a bow gun where her chasers or slide gun are reckoned.
    const chaser = g.side === BOW && g.w === GUN_WEIGHTS.light;
    const x = g.side !== BOW || g.w.blast ? g.x : (chaser ? Y.chaserX : Y.slideX) * L;
    const m = chaser ? CHASER.mass : g.w.mass;
    mass -= m;
    load -= m * reach(x, L);
  }
  // A mast's spars weigh by its share of her canvas, reckoned along her middle as the shipyard does.
  const spars = base.spars ?? Y.sparMass * YARDSTICK.cloth;
  for (const m of masts) {
    mass -= spars * m.area;
    load -= spars * m.area;
  }
  if (mass >= mass0) return base;
  const turn = (base.handy ?? 1) * Math.sqrt(load0 / load);
  return {
    ...base,
    mass,
    load,
    accel: Math.min(base.maxSpeed, (base.gather ?? base.accel) * (mass0 / mass)),
    turnAtMinSpeed: Math.min(Y.turnCap, SHIP.turnAtMinSpeed * turn),
    turnAtMaxSpeed: Math.min(Y.turnCap, SHIP.turnAtMaxSpeed * turn),
  };
}

/** Her stats with a captain who makes her sail, row or turn so many times as well as another would. */
export function handled(stats, sail, oar, turn) {
  if (sail === 1 && oar === 1 && turn === 1) return stats;
  const out = { ...stats, turnAtMinSpeed: stats.turnAtMinSpeed * turn, turnAtMaxSpeed: stats.turnAtMaxSpeed * turn };
  if (stats.oarSpeed) {
    Object.assign(out, { sailSpeed: stats.sailSpeed * sail, oarSpeed: stats.oarSpeed * oar });
    out.maxSpeed = Math.cbrt(out.sailSpeed ** 3 + out.oarSpeed ** 3);
  } else {
    out.maxSpeed = stats.maxSpeed * sail;
    if (stats.sailSpeed) out.sailSpeed = stats.sailSpeed * sail;
  }
  return out;
}

/** A name for her form: ships with the same one share a deck plan and her pictures. */
function formKey(d) {
  return `${d.hull}${d.extra ? (d.extra > 0 ? '+' : '') + d.extra : ''}${d.guns ? '/' + d.guns : ''}${d.bow ? '/bow' : ''}${d.mortar ? '/' + d.mortar : ''}${HULLS[d.hull].fort ? `/${d.wall}${d.furnace ? '/furnace' : ''}` : ''}`;
}

const PLANS = new Map();

/**
 * Her deck plan: the frigate's as built, else laid out after it to her hull's lines (stretched to her length),
 * with a gun to each port she has armed, her masts at their places along her and her pumps where her hull has them.
 */
export function planOf(design) {
  const h = HULLS[design.hull];
  if (design.hull === 'frigate' && !design.extra && design.guns === 2 * F.ports) return FRIGATE_PLAN;
  const key = formKey(design);
  let plan = PLANS.get(key);
  if (plan) return plan;
  if (h.fort) {
    plan = fortPlan({ key, bastion: !!h.bastion, n: fortGuns(design), weight: design.gunWeight, wall: design.wall ?? h.start.wall, furnace: !!design.furnace, top: h.top });
    PLANS.set(key, plan);
    return plan;
  }
  const L = lengthOf(design);
  const ox = L / F.length;
  const canvas = h.masts.reduce((sum, m) => sum + m.area, 0) || 1;
  const steer = h.masts.reduce((sum, m) => sum + m.steer, 0) || 1;
  const spots = h.pumpsAt
    ? h.pumpsAt.map(([x, y, turn]) => [x * F.length, y * F.beam / 2, turn]) // her own, set against the frigate's frame
    : h.pumps === 2 ? HOLD.pumps : Y.pumpSpots[h.pumps] ?? HOLD.pumps.slice(0, h.pumps);
  plan = shapedPlan({
    key,
    length: L,
    beam: h.beam,
    lines: h.lines && { ...h.lines, stern: h.lines.stern * L / h.length, run: h.lines.run * L / h.length,
      shoulder: h.lines.shoulder * L / h.length, stem: h.lines.stem * L / h.length },
    guns: portsOf(design).slice(0, design.guns / 2).sort((a, b) => a - b),
    bow: bowGunsOf(design),
    oars: oarsOf(design),
    top: h.top ?? HULL.top,
    masts: h.masts.map((m) => ({ name: m.name, x: m.x * L, area: m.area / canvas, steer: m.steer / steer, yard: m.yard })),
    rig: h.masts.length ? h.rig : 'none',
    pumps: spots.map(([x, y, turn]) => [x * ox, y * (h.beam / F.beam), turn]),
    hold: HOLD.capacity * (L / F.length) * (h.beam / F.beam) * (h.hold ?? 1),
    flush: !!h.flush,
    open: !!h.open,
    wheel: h.helm !== false,
    helmAt: h.helmAt == null ? null : h.helmAt * L,
    decksAt: h.decks ? h.decks.map((x) => x * L) : null,
    gear: h.gear ?? [],
    canvas: h.canvas ?? null,
  });
  PLANS.set(key, plan);
  return plan;
}

/** The weight (in `GUN_WEIGHTS`) of the mortar she's built round. */
function mortarOf(design) {
  return MORTARS[design.mortar] ?? MORTARS[HULLS[design.hull].start.mortar];
}

/** Her bow guns, each `{ y, weight }`: a pair of light chasers, an oared hull's slide gun and the guns beside it, or a mortar, with its `x`. */
function bowGunsOf(design) {
  const h = HULLS[design.hull];
  const out = [];
  if (design.bow && h.chasers) out.push(...[-1, 1].map((s) => ({ y: s * Y.chaserY, weight: 'light' })));
  if (h.mortar) out.push({ x: h.mortar * lengthOf(design), y: 0, weight: mortarOf(design) });
  if (h.slide) out.push({ y: 0, weight: SLIDE.weight });
  for (let i = 0; i < (h.flank ?? 0); i++) out.push({ y: (i % 2 ? 1 : -1) * Y.flankY * (1 + Math.floor(i / 2)), weight: SLIDE.flank });
  return out;
}

/** What `new Ship` needs to build her to `design`: her stats (her plan among them) and her crew. */
export function shipOptions(design) {
  return { stats: deriveStats(design), crew: design.crew };
}
