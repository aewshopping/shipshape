// What happens inside a ship: a top-down deck plan with guns, pumps, masts
// and crew. Cannonballs are traced across the plan along the direction they
// came from: below the waterline they hole the hull and let water in; at deck
// level they kill crew and dismount guns along their path. Shot through the
// rigging tears the canvas of each mast it passes and can bring a mast down.
//
// The crew are given jobs automatically: pumping, loading and firing the
// guns (two hands to a gun, three to a heavy one), plugging leaks (two carpenters to a leak) and
// repairing canvas, running across the deck to wherever they're needed.
// Anyone left over lines the rail facing the enemy with a musket. Alongside
// the enemy, hands throw and hold the grappling irons, and the boarding party
// musters where the ships are nearest, or hands stand to repel boarders. With fewer
// hands, fewer jobs get done: the captain's order of duties (`duties`) says
// which come first.
// Her surgeons see to the fallen: a man brought round stands up on a wooden
// leg (then with an arm gone too), and does everything slower; the rest go
// over the side.
// Someone must be at the helm, or she can't alter course. The helm is one of
// the captain's duties like any other, at the head of the order unless he
// moves it: the captain (the first man of her complement) steers her himself
// while he can, and if he can't the nearest hand runs to the wheel, before any
// job below the helm in the order is filled. A ball can smash the wheel as it
// can a pump, and then nobody steers her until a carpenter has mended it.
// Fire aboard (fire.js) is fought with buckets from her side; her people keep
// clear of it, go round it and round the deck it has burnt through, and leave
// any job they can't get to for the next in the order.
//
// Coordinates are the ship's local frame: x forward (bow +17.5, stern -16.5),
// y to starboard (port is negative y). Pure logic: no rendering.

import { GUNS, GUN_WEIGHTS, AMMO, CREW, HOLD, RIG, SHOT, MUSKET, TURN_TIME, SIDES, BOW, BATTERIES, DUTIES, CARPENTRY, GRAPPLE, MELEE, SURGEON, HEAVE, CUT_AWAY, JURY, BAIL, HELM, FIRE, SCUTTLE, MORTAR, FURNACE, FORT, TRANSFER, SKILLS, SKILL_LEVELS, isRound, servesFor } from './config.js';
import { FRIGATE_PLAN } from './deckPlan.js';
import { behind } from './fortPlan.js';
import { Blaze, STUCK, damped, kindled } from './fire.js';
import { rand, clamp01, lerp } from './util.js';

/** Distance from point p to the segment a-b. */
function segDist(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1;
  const t = clamp01(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2);
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

const sideSign = (side) => (side === 'starboard' ? 1 : -1);

/** If the firing gun isn't known, how far back along a ball's path, outside the hull, the deck plan starts drawing it. */
const TRACE_BACK = 12;
const rangeMult = (frac) => lerp(GUNS.closeMult, GUNS.farMult, clamp01(frac));

/** Seconds for a gun crew to come across the deck to a gun nobody is at. */
const CROSS_DECK = 5;

/** Jobs that keep a man at one exact place (a gun, a pump, the wheel...): others step aside for him. */
/** The post of the hand told off to throw a tow line, at the same work as the grapplers but none of them (`Combat.#heaveLine`). */
export const TOW_HAND = 'tow';
/** What a captain with nothing to be known for is good at. */
export const NO_SKILLS = Object.freeze({});
const FIXED = new Set(['gun', 'standby', 'pump', 'carpenter', 'rigger', 'rower', 'helm', 'grapple', 'surgeon', 'swabber', 'bailer', 'firefighter', 'stoker']);

let holeId = 1;

/**
 * How hard a ball strikes a mast, before the range's own falling off: chain
 * shot whirls at its widest close aboard and wraps a mast as it tumbles, so
 * it does `mastClose` times its far blow at point blank, easing to its plain
 * `mast` at the end of its range. Round shot strikes alike near or far.
 * Some blows glance off the shrouds, some take her square (`RIG.mastBlow`).
 */
function mastBlow(kind, rangeFrac) {
  const close = kind.mastClose ?? 1;
  return kind.mast * lerp(close, 1, clamp01(rangeFrac / kind.range)) * rand(RIG.mastBlow[0], RIG.mastBlow[1]);
}

/** The legs of his own a man still stands on: he loses one each time he's brought round. */
export const legsOf = (c) => Math.max(0, 2 - (c.wounds ?? 0));

/**
 * What a man can do, as a fraction of what he could do whole: each wound
 * (a wooden leg, then another) takes `SURGEON.woundPenalty` off his pace
 * at everything, walking and fighting included.
 */
export function fitness(c) {
  return 1 - SURGEON.woundPenalty * (c.wounds ?? 0);
}

/**
 * Seconds of work left on a repair, with men of summed `pace` (each man's
 * `fitness`) at it, by the same rates `#work` keeps: a pump or the wheel to rebuild, a leak
 * to plug (each carpenter stops a steady amount and a share of what's left, so
 * a big breach closes fast at first), a jury mast to step, a fallen one to cut away, canvas to mend, or a fallen man the
 * surgeons work on until they know whether he'll come round.
 */
export function workLeft(target, pace) {
  if (!(pace > 0)) return Infinity;
  if (target.isDeck) return (target.char * FIRE.mend) / pace;
  if (target.isFurnace) return ((1 - target.repair) * FURNACE.repair) / pace;
  if (target.isPump) return ((1 - target.repair) * HOLD.pumpRepair) / pace;
  if (target.isHelm) return ((1 - target.repair) * HELM.repair) / pace;
  if (target.raiseWork && !target.up && !target.jury) return ((1 - target.raising) * target.raiseWork) / pace;
  if (target.cutWork && !target.up) return ((1 - target.cutting) * target.cutWork) / pace;
  if ('leak' in target) {
    const a = HOLD.plugRate;
    const b = HOLD.plugFrac;
    return (b > 0 ? Math.log((a + b * target.leak) / a) / b : target.leak / a) / pace;
  }
  if ('cloth' in target) return (1 - target.cloth) / (RIG.repairRate * pace);
  return Math.max(0, SURGEON.reviveTime - (target.care?.t ?? 0)) / pace;
}

/** The canvas mast `m` carries, as a share of hers whole, to drive and steer her: less on a jury mast (`JURY`). */
export const driveOf = (m) => (m.jury ? JURY.height * JURY.spread : 1);

/** How far mast `m`'s yards spread either side of her, in units: a jury mast's shorter, as she stands lower. */
export const yardOf = (m) => m.yard * (m.jury ? JURY.height : 1);

/**
 * One of her crew. `aboard`, the deck plan of another ship he's on (null: his own), is kept through this so that each deck
 * always knows its own strangers (`guests`).
 */
class Hand {
  #aboard = null;

  constructor(man) {
    Object.assign(this, man);
  }

  get aboard() {
    return this.#aboard;
  }

  set aboard(deck) {
    if (deck === this.#aboard) return;
    this.#aboard?.guests.delete(this);
    this.#aboard = deck ?? null;
    deck?.guests.add(this);
  }
}

/** A man as he is when the battle begins, by his number. */
function sailor(id) {
  // musket: seconds until his musket is loaded again.
  // deadFor/fallAng: how long he's lain dead and which way he fell; firedAge: since his musket went off.
  // Where he is: `aboard` is the enemy's deck plan if he has boarded her (his x, y are then in her
  // frame), `prisoner` if he has yielded (in the hold of the ship he's on), `raft` if he's on one.
  // `fight` is the hand-to-hand fight he's in; `goal`, where a boarder is making for.
  // wounds: how often he has been brought round (0 whole, 1 a wooden leg, 2 two of them);
  // falls: how often he has fallen; care: a surgeon's work on him while he lies dead
  // ({ t: seconds of it, drag: on his way over the side }); gone: over the side.
  // name: given by his ship (names.js), once she knows her side.
  return new Hand({
    id, x: 0, y: 0, alive: true, task: null, job: 'idle', atPost: true, musket: 0, firedAge: Infinity, deadFor: 0, fallAng: 0,
    aboard: null, prisoner: false, raft: null, fight: null, goal: null, wounds: 0, falls: 0, care: null, gone: false,
    kills: 0, // enemies he has brought down: shared by every man of a gun's crew, and counted even if they're brought round
    revived: 0, // men he has brought round as a surgeon
    battles: 1, // battles he has been in, this one counted (always one, until ships sail from battle to battle)
  });
}

export class Shipboard {
  /**
   * `ammo` is the ship's {port, starboard} shot choice (shared, not copied);
   * `idBase` is the first of her men's numbers; `plan` her deck plan (deckPlan.js); `standard` her type's crew as
   * built, from which her striking point is reckoned.
   */
  constructor(ammo, complement = CREW.count, idBase = 0, plan = FRIGATE_PLAN, gunWeight = 'medium', standard = CREW.count) {
    this.ammo = ammo;
    this.plan = plan;
    /** The weight of her guns (`GUN_WEIGHTS`): the hands at each, how long it loads and the hole its ball opens. */
    this.gunWeight = GUN_WEIGHTS[gunWeight] ? gunWeight : 'medium';
    this.weight = GUN_WEIGHTS[this.gunWeight];
    if (plan.fort) this.weight = { ...this.weight, crew: FORT.gunCrew };
    this.water = 0;

    this.guns = [];
    for (const side of SIDES) {
      plan.guns.forEach((x, index) => {
        const hw = plan.halfWidth(x);
        const s = sideSign(side);
        this.guns.push({
          id: this.guns.length, side, index, x,
          y: s * (hw - 1.0),
          stationY: s * Math.max(0.8, hw - 2.4), // where its crew stands to work it
          w: this.weight, // its weight (`GUN_WEIGHTS`): its crew, how long it loads, the hole its ball opens
          working: true,
          loaded: ammo[side],
          progress: 0,
          crewHere: 0, // hands at the gun right now
          hands: 0,    // ...and what they're good for, the wounded counting for less (`fitness`)
          firedAge: Infinity, // seconds since it last fired (for the deck plan)
          heave: null, // cast loose to go over the side (`heaveOver`): { f: how far she's been run out, 0-1, wreck: dismounted when ordered }
          over: false, // heaved overboard: gone from her deck
        });
      });
    }
    // Her bow guns, firing ahead, each its own weight, worked from just abaft it.
    plan.bowGuns.forEach(({ x, y, weight }, index) => {
      this.guns.push({
        id: this.guns.length, side: BOW, index, x, y, stationY: y, w: plan.fort ? this.weight : GUN_WEIGHTS[weight],
        working: true, loaded: ammo[BOW], progress: 0, crewHere: 0, hands: 0, firedAge: Infinity, heave: null, over: false,
      });
    });
    // A bastion's, half along each wall, each facing out over its own (`a`, off its bow), counted from the point.
    plan.faceGuns.forEach(({ side, x, y, a }, k) => {
      this.guns.push({
        id: this.guns.length, side, index: k % (plan.faceGuns.length / 2), x, y, stationY: y, a, w: this.weight,
        working: true, loaded: ammo[side], progress: 0, crewHere: 0, hands: 0, firedAge: Infinity, heave: null, over: false,
      });
    });
    /** Her batteries: her broadsides, and her bow guns if she has any. */
    this.batteries = plan.bowGuns.length ? BATTERIES : SIDES;

    // repair: progress (0-1) rebuilding a wrecked pump.
    this.pumps = plan.pumps.map(([x, y, turn = 0], id) => ({ id, x, y, turn, crew: 0, working: true, repair: 0, isPump: true }));
    // A mast brought down the first time hangs over her side until her riggers step a jury mast from its spars
    // (`jury`): `raising` is how far they've got, and `raiseWork` the man-seconds it takes. Brought down again, it
    // hangs there until her swabbers cut it away (`cut`): `cutting` is how far they've got, and `cutWork` the
    // man-seconds it takes. Both are more for a bigger mast of hers.
    /** A battery's shot furnaces, if it has any: `at`, its place in the plan; `balls` heating in it (`t`, seconds each), full to begin with and half of them hot, for it was lit before the enemy came up; `repair`, progress (0-1) at building it up again. */
    this.furnaces = plan.furnaces.map((at, id) => ({ id, at, x: at.x, y: at.y, working: true, repair: 0, isFurnace: true,
      balls: Array.from({ length: at.holds }, (_, i) => ({ t: FURNACE.heat * (i % 2 ? 0.6 : 1) })) }));
    /** The sections of a battery's walls (`FORT.strength`): how much of each is left (1 to 0), none once it's `down`. */
    this.walls = plan.fort ? plan.sections.map((s, id) => ({ id, ...s, left: 1, down: false })) : [];
    this.masts = plan.masts.map((m, id) => ({ ...m, id, y: 0, up: true, hp: 1, cloth: 1, fallSide: 0,
      jury: false, raising: 0, raiseWork: JURY.work * m.area * plan.masts.length,
      cut: false, cutting: 0, cutWork: CUT_AWAY.work * m.area * plan.masts.length,
      afire: false,      // her canvas on this mast burning
      charred: false })); // she fell by fire, or alight
    this.holes = [];      // { id, x, y, leak, start, size, below, patched, dx, dy, lodged }
    this.traces = [];     // recent shot paths, for the deck plan: { x0, y0, x1, y1, age, below }
    this.casualties = []; // recent deaths: { x, y, age }
    this.notices = [];    // what her surgeons and swabbers did, for Combat to tell: { type: 'revived' | 'overboard' | 'heaved', man | gun, x, y }
    this.team = null;     // whose she is, as far as her people know (`Ship`)
    this.laidOut = 0;     // the fallen dragged out of a battery, to be laid behind it: each has a place of his own
    this.overboard = 0;   // guns heaved over the side and masts cut away: each lightens her (Ship.step)
    this.bailers = 0;     // what her men bailing this moment are good for (each by his `fitness`)
    this.bailOn = false;  // there's water in her to bail: more than `BAIL.from`, until it's down to `BAIL.until`
    /** Whether she carries powder, and so may blow up: any ship with a gun. */
    this.powder = this.guns.length > 0;
    this.awash = false;   // settled on the bottom, the sea over her deck (`Ship.step`)
    this.letBurn = false; // nobody is to fight a fire aboard (only the bench, lab/fire.html, asks it)
    this.carpenters = null; // the bench again: false, no carpenter does anything; true, they mend her deck though she's ordered burnt
    this.blaze = null;     // the fire aboard her (`Blaze`, fire.js), once anything has set her alight
    this.fired = false;   // set alight by her own captain's order
    this.firedFor = 0;    // ...how many seconds ago
    this.kindling = 0;    // ...and, for the bench, only so many squares of her at a time
    this.opened = false;  // her sea cocks open, to scuttle her
    this.blame = null;    // while a shot or blow is worked out: the men to credit with anyone it kills

    this.complement = complement; // hands she sailed with
    // She strikes at a share of her type's crew as built: crowding more men into her doesn't make her give up
    // any sooner. One sailing with fewer still fights until she's lost a man.
    this.strikeAt = Math.min(Math.round(CREW.strikeFrac * standard), Math.max(0, complement - 1));
    this.sailHands = Math.round(CREW.sailHandsFrac * complement);
    this.crew = [];
    for (let i = 0; i < complement; i++) {
      this.crew.push(sailor(idBase + i));
    }
    // The wheel; `hand` is whoever is steering her by it this moment (null: nobody, and she can't steer). Smashed
    // (`working` false), nobody can, until it's mended (`repair`, 0-1).
    this.helm = { x: plan.helm.x, y: 0, hand: null, working: true, repair: 0, isHelm: true };
    // An open boat has no wheel: she's steered by her oars, and her captain takes a hand wherever he's wanted.
    // A battery has none (null): there's nothing to steer, and by the owner's choice nobody's eye there steels its people against boarders.
    this.captain = plan.fort ? null : Object.assign(this.crew[0], { captain: true, job: plan.wheel ? 'helm' : 'idle' });
    this.captainMourned = false; // set once his fall has been reported
    this.dogged = false;         // a rowing boat's people: the last of them goes for the enemy himself, captain or no
    this.guests = new Set();     // the men of other ships now reckoned aboard her, boarders and prisoners (kept by `Hand`)
    this.boat = null;            // the ship's boat this is the deck of, if it's one's (`Boat`, boats.js): her people are all some ship's crew, lent to her
    this.others = [];            // every other ship's deck plan in the fight: their boarders may stand on ours
    this.duties = [...DUTIES];   // the captain's order of jobs for the hands, most urgent first
    this.assignTimer = 0;
    this.#assign({});
    for (const c of this.crew) {
      c.x = c.task.x;
      c.y = c.task.y;
    }
    if (plan.wheel) this.helm.hand = this.captain; // he's at the wheel from the start
    this.helmWas = true;           // was she steering at the last look (for the alarm when she isn't)
  }

  /** `n` more people throw in with those who hold a battery: in by its open back, and told off to its guns with the rest. */
  reinforce(n) {
    const first = Math.max(...this.crew.map((c) => c.id)) + 1;
    for (let k = 0; k < n; k++) {
      const c = sailor(first + k), by = this.crew[k % this.crew.length];
      this.crew.push(Object.assign(c, { x: by.x, y: by.y, team: by.team, home: by.home }));
    }
    this.assignTimer = 0;
  }

  /**
   * Her captain fallen, any other captain among her crew (one whose own ship was lost) takes command of her: the nearest to the
   * wheel, or failing any aboard her, one away boarding, who makes for home (boarding.js). He keeps it, too, should the first be brought round, who's then the one standing ready.
   */
  succeed() {
    const here = (c) => c.alive && !c.prisoner && !this.adrift(c) && this.crew.includes(c);
    if (this.plan.fort || this.boat || here(this.captain)) return;
    const off = (c) => (c.crossing || c.aboard ? 1e3 : 0) + Math.hypot(c.x - this.helm.x, c.y);
    const next = this.crew.filter((c) => c !== this.captain && c.captain && c.team === this.captain.team && here(c)).sort((a, b) => off(a) - off(b))[0];
    if (!next) return;
    this.captain = next;
    this.captainMourned = false;
    this.assignTimer = 0; // to the wheel at once
  }

  // ------------------------------------------------------------- queries

  /** Whether one of her crew is off her in a boat, on a raft or on foot ashore (in a boat's own people, only one who isn't in her). */
  adrift(c) {
    return !!c.raft && c.raft !== this.boat;
  }

  /** The side whose people work her: her captain's, or in a battery, which has none, its own (`team`, kept by `Ship`: once it's taken, its old people are still among its crew, below). */
  get mannedBy() {
    return this.captain?.team ?? this.team;
  }

  /** What her captain's good at (`SKILLS`), each by its key with its level: nothing, with none in command of her, or him down. */
  get skills() {
    const c = this.captain;
    return c?.skills && c.alive && !c.prisoner && !this.adrift(c) ? c.skills : NO_SKILLS;
  }

  /** How many times over a thing's done aboard her for having the captain she has: 1, but for what he's good at. */
  boon(what) {
    let k = 1;
    for (const id in this.skills) k *= SKILLS[id].boon[what]?.(SKILL_LEVELS[this.skills[id] - 1]) ?? 1;
    return k;
  }

  /** Her hands still in the fight: alive, not taken prisoner, not cast adrift. */
  get crewAlive() {
    let n = 0;
    for (const c of this.crew) if (c.alive && !c.prisoner && !this.adrift(c)) n++;
    return n;
  }

  /** Whether it's a battery built of stone: nothing in it burns, and no ball breaks it. */
  get stone() {
    return this.plan.wall === 'stone';
  }

  /** Whether her captain in command may go over to an enemy: never, but from a rowing boat with nobody else left in the fight. */
  get captainGoes() {
    return this.dogged && this.crewAlive === 1;
  }

  /**
   * Everyone standing on her deck, living or dead: her own hands who haven't
   * boarded the enemy or been taken, and any enemy who has boarded her.
   */
  onDeck() {
    const here = [];
    for (const c of this.crew) if (!c.aboard && !c.prisoner && !this.adrift(c)) here.push(c);
    for (const c of this.#strangers()) if (!c.prisoner && !c.raft) here.push(c);
    return here;
  }

  /**
   * The men of other ships aboard her, ship by ship. It's asked many times a step for every ship, and she nearly always has
   * none, so only the crews of ships with somebody here are looked through, never the whole fleet's.
   */
  #strangers() {
    if (!this.guests.size) return [];
    const from = new Set();
    for (const c of this.guests) from.add(c.home.board);
    const list = [];
    for (const o of this.others) if (from.has(o)) for (const c of o.crew) if (c.aboard === this) list.push(c);
    return list;
  }

  /** Prisoners in her hold: her own men if she has been taken, and enemies who yielded aboard her. */
  get prisoners() {
    const held = this.crew.filter((c) => c.alive && c.prisoner && !c.aboard);
    for (const c of this.#strangers()) if (c.alive && c.prisoner) held.push(c);
    return held;
  }

  get floodFrac() {
    return this.water / this.plan.hold;
  }

  /** Fraction of full sail area still drawing (all of it, on a hull that never stepped a mast: she has nothing to lose). */
  get sailFrac() {
    if (!this.masts.length) return 1;
    let f = 0;
    for (const m of this.masts) if (m.up) f += m.area * m.cloth * driveOf(m);
    return f;
  }

  get mastsUp() {
    return this.masts.filter((m) => m.up).length;
  }

  /** Water per second coming in through open holes. */
  get inflow() {
    let f = 0;
    for (const h of this.holes) f += h.leak;
    return f;
  }

  /** Water per second the crew at the pumps, and any bailing with buckets, are removing right now. */
  get pumping() {
    let n = 0;
    for (const p of this.pumps) if (p.working) n += Math.min(p.crew, HOLD.pumpCrew);
    return n * HOLD.pumpRate * this.boon('pump') + this.bailing;
  }

  /** Water per second her bailers are throwing out with buckets right now. */
  get bailing() {
    return this.bailers * BAIL.rate * (this.plan.open ? BAIL.open : 1);
  }

  get workingPumps() {
    return this.pumps.filter((p) => p.working).length;
  }

  /** Most water the pumps still working can shift with full crews. */
  get pumpCapacity() {
    return this.workingPumps * HOLD.pumpCrew * HOLD.pumpRate * this.boon('pump');
  }

  /**
   * Turning power left, 0-1: canvas weighted by how much each mast's sails
   * help to steer her (her masts' `steer`).
   */
  get steerFrac() {
    if (!this.masts.length) return 1;
    let f = 0;
    for (const m of this.masts) if (m.up) f += m.steer * m.cloth * driveOf(m);
    return f;
  }

  /** What her men at the oars pull together now: each at his bench, by his `fitness`. */
  get rowing() {
    let f = 0;
    for (const c of this.crew) if (c.alive && c.job === 'rower' && c.atPost && !c.aboard && !c.crossing && !this.adrift(c)) f += fitness(c);
    return f;
  }

  /** Is a man at the wheel, and the wheel whole? Without she can't alter course. A boat steered by her oars needs none. */
  get helmed() {
    return !this.plan.wheel || !!this.helm.hand;
  }

  get workingGuns() {
    return this.guns.filter((g) => g.working).length;
  }

  /** The crew of `gun` standing at it now, who share the credit for what its ball does. */
  gunCrew(gun) {
    return this.crew.filter((c) => c.alive && c.atPost && (c.job === 'gun' || c.job === 'standby') && c.task?.target === gun);
  }

  sideGuns(side) {
    return this.guns.filter((g) => g.side === side && g.working);
  }

  /** Whether gun `g` is loaded, with her side's chosen shot (red-hot and cold round shot each serve for the other). */
  ready(g) {
    return servesFor(g.loaded, this.ammo[g.side]);
  }

  /** Guns on `side` loaded with that side's chosen shot. */
  readyGuns(side) {
    return this.sideGuns(side).filter((g) => this.ready(g));
  }

  /** Loaded guns on `side` with at least one man standing at them: the ones that can fire now. */
  mannedGuns(side) {
    return this.readyGuns(side).filter((g) => g.crewHere >= 1);
  }

  /** Seconds for a full crew to load one of her guns: heavier guns load more slowly. */
  get reloadTime() {
    return GUNS.reload * this.weight.reload * this.boon('reload');
  }

  /** As `reloadTime`, for one battery: her bow guns load at the pace of the heaviest of them. */
  reloadOf(side) {
    if (side !== BOW) return this.reloadTime;
    const bow = this.guns.filter((g) => g.side === BOW).map((g) => g.w.reload);
    return GUNS.reload * this.boon('reload') * (this.plan.mortar ? GUN_WEIGHTS[this.plan.mortar.weight].reload : Math.max(...bow, this.weight.reload));
  }

  #loadTime(g) {
    return (g.loaded ? GUNS.switchTime : GUNS.reload) * g.w.reload * this.boon('reload');
  }

  /**
   * How fast gun `g` loads with `n` men at it, as a fraction of a full crew's
   * speed: a man alone at it loads at `CREW.loneHand`, and a heavy gun short
   * of one hand of her three somewhere between.
   */
  #loadRate(n, g) {
    const full = g.w.crew;
    return n >= full ? 1 : n >= 1 ? CREW.loneHand ** ((full - n) / (full - 1)) : 0;
  }

  /** Hands free to serve the guns: everyone not pumping or plugging leaks (nor bailing, if that comes before the guns). */
  #gunHands() {
    let n = 0;
    const bailFirst = this.duties.indexOf('bailers') < this.duties.indexOf('activeGuns');
    for (const c of this.crew) {
      if (c.alive && !(bailFirst && c.job === 'bailer') && !c.aboard && !c.prisoner && !c.raft && c.job !== 'pump' && c.job !== 'carpenter' && c.job !== 'helm' && c.job !== 'grapple' && c.job !== 'swabber' && c.job !== 'stoker') n++;
    }
    return n;
  }

  /**
   * Seconds until each working gun on `side` could fire: its crew getting to
   * it (or running across the deck if nobody is there), then any loading left,
   * slower if only one man is serving it.
   */
  #gunTimes(side) {
    return this.sideGuns(side).map((g) => this.#gunTime(g).t).sort((p, q) => p - q);
  }

  /**
   * Seconds until `g` could fire (`t`), and how many hands are told off to it
   * (`n`): their walk to it, or a run across the deck if nobody is, then the
   * loading left at their pace.
   */
  #gunTime(g) {
    let n = 0;
    let fit = 0;
    let walk = 0;
    for (const c of this.crew) {
      if (!c.alive || c.task?.target !== g) continue;
      n++;
      fit += fitness(c);
      walk = Math.max(walk, Math.hypot(c.task.x - c.x, c.task.y - c.y) / (CREW.runSpeed * fitness(c)));
    }
    if (n === 0) walk = CROSS_DECK;
    const rate = n === 0 ? 1 : this.#loadRate(n, g) * (fit / n);
    const loading = this.ready(g) ? 0 : ((1 - g.progress) * this.#loadTime(g)) / rate;
    return { t: walk + loading, n };
  }

  /**
   * Seconds until gun `g` is loaded with her side's shot and could fire, at the
   * pace of the hands told off to it now: 0 once it is, Infinity while nobody
   * is told off to it (or it's dismounted).
   */
  loadLeft(g) {
    if (!g.working) return Infinity;
    if (this.ready(g)) return 0;
    const { t, n } = this.#gunTime(g);
    return n ? t : Infinity;
  }

  /** How many guns the crew can serve at once (an odd man serves one alone). */
  #gunCrews() {
    return Math.ceil(this.#gunHands() / this.weight.crew);
  }

  /** Seconds until `side` could fire a gun (Infinity if it can't: no guns or no hands). */
  readyIn(side) {
    const t = this.#gunTimes(side);
    return t.length && this.#gunCrews() > 0 ? t[0] : Infinity;
  }

  /** As readyIn, but Infinity if that isn't during the coming turn. */
  readyAt(side) {
    const t = this.readyIn(side);
    return t <= TURN_TIME ? t : Infinity;
  }

  /** Guns on `side` that could be loaded and manned during the coming turn. */
  gunsThisTurn(side) {
    const n = this.#gunTimes(side).filter((t) => t <= TURN_TIME).length;
    return Math.min(n, this.#gunCrews());
  }

  /** Guns on `side` loaded, with their crews at them: ready to fire the moment they bear. */
  readyCount(side) {
    const n = this.#gunTimes(side).filter((t) => t < 0.05).length;
    return Math.min(n, this.#gunCrews());
  }

  /**
   * How heavy a blow `side` can strike this turn: the guns it can fire, as a
   * share of a frigate's broadside (`GUNS.perSide`), so a long ship's
   * broadside counts for more and a gunboat's one gun for little.
   */
  firepower(side) {
    return this.gunsThisTurn(side) / GUNS.perSide;
  }

  /** The hole a ball from `side`'s guns opens, against a medium gun's: her broadsides', or her bow guns'. */
  bore(side) {
    const g = side === BOW ? this.guns.find((q) => q.side === BOW) : null;
    return (g?.w ?? this.weight).leak;
  }


  /** Loaded share of the side's working guns, for the reload displays. */
  reloadFraction(side) {
    const all = this.sideGuns(side);
    if (!all.length) return 0;
    let f = 0;
    for (const g of all) f += this.ready(g) ? 1 : g.progress;
    return f / all.length;
  }

  // ------------------------------------------------------------- actions

  /** Load the side's guns with its chosen shot at once (allowed before the battle starts). */
  rearm(side) {
    for (const g of this.sideGuns(side)) {
      if (g.loaded) g.loaded = this.ammo[side];
      g.progress = 0;
    }
  }

  /** Fire the given guns: they are empty until their crews reload them. */
  fire(guns) {
    for (const g of guns) {
      g.loaded = null;
      g.progress = 0;
      g.firedAge = 0;
    }
  }

  /**
   * Her captain's order to heave the guns numbered `ids` over the side: each
   * is cast loose at once (she'll fire it no more) and waits for two swabbers
   * to run it out. A gun already going, or gone, is left as it is.
   */
  heaveOver(ids) {
    if (this.plan.fort) return; // a battery's guns stay where they were built
    for (const id of ids) {
      const g = this.guns[id];
      if (!g || g.over || g.heave) continue;
      g.heave = { f: 0, wreck: !g.working };
      g.working = false;
      g.loaded = null;
      g.progress = 0;
    }
  }

  /**
   * Her new crew think better of her old captain's order: any gun still on
   * her deck that was going over the side is left where it lies, on her
   * carriage again if she was whole.
   */
  belayHeave() {
    for (const g of this.guns) {
      if (!g.heave) continue;
      g.working = !g.heave.wreck;
      g.heave = null;
    }
  }

  /**
   * Where gun `g` is as her swabbers shove it over the side, in her frame, and
   * which way they shove (`out`, ±1 across her): from her port (or, dismounted,
   * where she lies inboard of it) to beyond her rail, a bow gun run out over
   * whichever side it stands nearer. The first of the work (`HEAVE.knee`) only
   * gets her halfway to the rail; then she's run out and tips over.
   */
  heaveAt(g) {
    const out = Math.sign(g.y) || 1;
    const wreck = g.heave?.wreck ?? !g.working;
    const x = g.side === BOW && wreck ? g.x - HEAVE.wreck : g.x;
    const y0 = g.side !== BOW && wreck ? g.y - out * HEAVE.wreck : g.y;
    const rail = out * this.plan.halfWidth(x);
    const half = lerp(y0, rail, 0.5);
    const f = g.heave?.f ?? 0;
    const y = f < HEAVE.knee ? lerp(y0, half, f / HEAVE.knee) : lerp(half, rail + out * HEAVE.clear, (f - HEAVE.knee) / (1 - HEAVE.knee));
    return { x, y, out };
  }

  /**
   * A ball striking the hull at local (lx, ly), height h, travelling along
   * local direction (dx, dy). rangeFrac is how far it had flown, as a
   * fraction of full gun range: close shots hole deeper and smash further.
   * `from` is where the gun that fired it stands, in this ship's frame.
   */
  shotHit({ by = null, ...shot }) {
    const { plan } = this;
    if (plan.fort) {
      // A battery's walls stop what strikes them, and there's no waterline under them to hole.
      const { lx, ly, dx, dy } = shot;
      const at = plan.entry(lx - dx * 60, ly - dy * 60, dx, dy);
      const met = this.wallMet(at.x, at.y, dx, dy);
      const blow = met ? FORT.wears[shot.ammo] * (shot.bore ?? 1) * (rangeMult(shot.rangeFrac ?? 0.5) / GUNS.closeMult) : 0;
      const breached = met && this.#wear(this.walls[met.k], blow) ? met.k : null;
      if (met && Math.random() >= blow * FORT.through[plan.wall]) return this.#walled(shot, met, breached);
      const res = this.#blamed(by, () => this.#shot({ ...shot, lx: at.x, ly: at.y, h: Infinity, clean: !met }));
      if (breached !== null) res.breached = breached;
      return res;
    }
    return this.#blamed(by, () => this.#shot(shot));
  }

  /** The wall of a battery, as they stand now, that a shot along (dx, dy) coming over the edge of it at (x, y) runs into, if any (`FortPlan.wallMet`). */
  wallMet(x, y, dx, dy) {
    return this.plan.wallMet(x, y, dx, dy, (k) => this.walls[k].down);
  }

  /** What comes of a shot of a battery's own fired from (x, y) along (dx, dy), if its wall stops it, with where (`x`, `y`); null if it flies clear. (Glancing off the cheek of an embrasure, it doesn't wear the wall.) */
  ownWall({ x, y, dx, dy, ammo }) {
    const met = this.wallMet(x, y, dx, dy);
    return met && { ...this.#walled({ dx, dy, from: { x, y }, ammo }, met, null), x: met.x, y: met.y };
  }

  /** How much of a volley from far off along (dx, dy) gets in past a battery's walls as they stand, 0 to 1: kept, to the nearest few degrees, till a section comes down. */
  letsIn(dx, dy) {
    const down = this.walls.filter((w) => w.down).length;
    if (this.openings?.down !== down) this.openings = { down, by: [] };
    const k = (Math.round((Math.atan2(dy, dx) * 36) / Math.PI) + 72) % 72;
    const a = (k * Math.PI) / 36;
    return this.openings.by[k] ??= this.plan.letsIn(Math.cos(a), Math.sin(a), (i) => this.walls[i].down, FORT.through[this.plan.wall]);
  }

  /** How much of a battery's walls still stands, 0 to 1. */
  get wallFrac() {
    return this.walls.reduce((sum, s) => sum + s.left, 0) / (this.walls.length || 1);
  }

  /** Wear section `s` of a battery's walls by `blows` medium round shot from close aboard: whether that brings it down. */
  #wear(s, blows) {
    if (s.down) return false;
    s.left = Math.max(0, s.left - blows / (FORT.strength[this.plan.wall] * (s.face === 'side' ? FORT.sideStrength : 1) * (s.stout ?? 1)));
    s.down = s.left < 1e-6;
    return s.down;
  }

  /** A ball stopped by a battery's wall at `p`: it leaves its mark there. `breached`, the section it brought down, if it did. */
  #walled({ dx, dy, from, ammo }, p, breached) {
    if (ammo !== 'grape') {
      this.#addHole(p.x, p.y, 0, false, dx, dy, true);
      const start = from ?? { x: p.x - dx * TRACE_BACK, y: p.y - dy * TRACE_BACK };
      this.traces.push({ x0: start.x, y0: start.y, x1: p.x, y1: p.y, age: 0, below: false });
    }
    return { leak: 0, killed: 0, gunsLost: 0, pumpsLost: 0, helmLost: false, mastsDown: [], walled: true, breached };
  }

  /** The ball's work on her (`shotHit`). */
  #shot({ lx, ly, h, dx, dy, ammo, rangeFrac, from = null, bore = 1, hit = 1, clean = false }) {
    const { plan } = this;
    const kind = AMMO[ammo];
    const mult = rangeMult(rangeFrac);
    const res = { leak: 0, killed: 0, gunsLost: 0, pumpsLost: 0, helmLost: false, mastsDown: [] };
    const entry = this.#clampToHull(lx, ly);
    // Each ball's path on the deck plan starts at the gun that fired it (`from`, in this ship's frame).
    const start = from ?? { x: entry.x - dx * TRACE_BACK, y: entry.y - dy * TRACE_BACK };
    if (kind.crewOnly) {
      // Grape: a small ball sweeping the deck. It hurts only the men in its path.
      const pen = lerp(kind.pen[0], kind.pen[1], clamp01(rangeFrac)) * rand(0.8, 1.2);
      const reach = clamp01(rangeFrac / kind.range); // 1 at the end of grape's short range
      const chance = kind.killChance * (mult / GUNS.closeMult) * (1 - 0.5 * reach);
      let end = pen;
      const ox = entry.x - dx * 1.5;
      const oy = entry.y - dy * 1.5;
      const inPath = [];
      for (const c of this.onDeck()) {
        if (!c.alive || c.crossing) continue;
        const t = (c.x - ox) * dx + (c.y - oy) * dy;
        if (t < 0 || t > pen) continue;
        if (Math.abs((c.x - ox) * dy - (c.y - oy) * dx) < kind.killRadius) inPath.push({ c, t });
      }
      inPath.sort((p, q) => p.t - q.t);
      for (const { c, t } of inPath) {
        if (Math.random() < chance) {
          this.#kill(c);
          res.killed++;
        }
        if (Math.random() > kind.passOn) { end = t; break; } // the ball stops in him
      }
      this.traces.push({ x0: start.x, y0: start.y, x1: ox + dx * end, y1: oy + dy * end, age: 0, grape: true });
      return res;
    }
    if (h < HOLD.waterline * this.plan.freeboard) { // her waterline lies as low as her side does
      if (Math.random() >= (kind.breach ?? 1) * hit) {
        // It buries itself in her thick lower planking, and the sea stays out.
        res.lodged = true;
        this.#addHole(entry.x, entry.y, 0, false, dx, dy, true);
        this.traces.push({ x0: start.x, y0: start.y, x1: entry.x, y1: entry.y, age: 0, below: true });
        return res;
      }
      res.leak = kind.leak * bore * mult * rand(0.8, 1.2);
      this.#addHole(entry.x, entry.y, res.leak, true);
      this.traces.push({ x0: start.x, y0: start.y, x1: entry.x, y1: entry.y, age: 0, below: true });
      return res;
    }
    // Above the waterline: a shot hole, then carnage along its path. (`clean`: it came into a battery touching nothing.)
    if (!clean) this.#addHole(entry.x, entry.y, 0, false, dx, dy);
    const pen = lerp(kind.pen[0], kind.pen[1], clamp01(rangeFrac)) * rand(0.8, 1.2);
    const a = { x: entry.x, y: entry.y };
    const b = { x: entry.x + dx * pen, y: entry.y + dy * pen };
    this.traces.push({ x0: start.x, y0: start.y, x1: b.x, y1: b.y, age: 0, below: false });
    const lethal = mult / GUNS.closeMult; // a spent ball does less harm
    res.killed = this.#killAlong(a, b, SHOT.killRadius, SHOT.killChance * lethal, SHOT.splinterRadius, SHOT.splinterChance * lethal);
    res.gunsLost = this.#dismountAlong(a, b, SHOT.gunRadius, SHOT.gunChance * hit);
    res.pumpsLost = this.#wreckPumpsAlong(a, b, SHOT.pumpRadius, SHOT.pumpChance);
    res.helmLost = this.#wreckHelmAlong(a, b, HELM.radius, HELM.chance);
    if (this.#wreckFurnaceAlong(a, b, FURNACE.radius, FURNACE.chance)) res.furnaceLost = true;
    // Red hot, it may set light to her where it came in.
    if (kind.fire && Math.random() < kind.fire && this.ignite(entry.x, entry.y)) res.fires = 1;
    // A ball down the centreline can strike the foot of a mast.
    for (const m of this.masts) {
      if (m.up && segDist(m, a, b) < RIG.mastRadius) {
        m.hp -= mastBlow(kind, rangeFrac) * mult;
        if (m.hp <= 0) res.mastsDown.push(this.#fell(m, dy >= 0 ? 1 : -1, res));
      }
    }
    return res;
  }

  /**
   * A ball passing through the rigging, entering at local (lx, ly) and
   * travelling along (dx, dy). It tears the canvas of each mast whose sails
   * it crosses (all three on a raking shot) and may strike a mast.
   */
  riggingHit({ by = null, ...shot }) {
    return this.#blamed(by, () => this.#rigging(shot));
  }

  /** The ball's work in her rigging (`riggingHit`). */
  #rigging({ lx, ly, dx, dy, ammo, rangeFrac }) {
    const kind = AMMO[ammo];
    const mult = rangeMult(rangeFrac);
    const res = { torn: 0, mastsDown: [], killed: 0, gunsLost: 0 };
    // Sample the ball's path on through the rigging, noting which sails it
    // passes and how close it comes to each mast, in the order it meets them.
    const hits = new Map();
    for (let t = 0; t <= 40; t += 0.4) {
      const x = lx + dx * t;
      const y = ly + dy * t;
      for (const m of this.masts) {
        if (!m.up) continue;
        const inSail = Math.abs(x - m.x) <= RIG.band && Math.abs(y) <= yardOf(m);
        const d = Math.hypot(x - m.x, y);
        let h = hits.get(m);
        if (!inSail && !h) continue;
        if (!h) { h = { order: t, sail: false, dist: Infinity }; hits.set(m, h); }
        if (inSail) h.sail = true;
        h.dist = Math.min(h.dist, d);
      }
    }
    let force = 1;
    for (const [m, h] of [...hits].sort((p, q) => p[1].order - q[1].order)) {
      if (!h.sail) continue;
      const tear = kind.cloth * mult * force * rand(0.8, 1.2);
      const before = m.cloth;
      m.cloth = Math.max(0, m.cloth - tear);
      res.torn += (before - m.cloth) * m.area;
      if (h.dist < RIG.mastRadius) {
        m.hp -= mastBlow(kind, rangeFrac) * mult * force;
        if (m.hp <= 0) res.mastsDown.push(this.#fell(m, dy >= 0 ? 1 : -1, res));
      }
      force *= kind.passesSails ? 0.9 : 0.55; // chain shot tangles and loses force
    }
    return res;
  }

  /**
   * A mortar shell bursting on her deck at local (lx, ly) (`MORTAR`): the blast kills the men about it, flings
   * splinters further, and may smash a gun, pump or wheel and wound a mast. But the fires it starts are the worst of it.
   * A medium mortar's shell strikes as hard where it falls, but its burst reaches only `blast` as far.
   */
  shellHit({ lx, ly, by = null, blast = 1 }) {
    return this.#blamed(by, () => {
      const p = this.plan.spot(lx, ly, 0.5);
      const res = { leak: 0, mastsDown: [], torn: 0, fires: 0, helmLost: false };
      res.killed = this.#killAlong(p, p, MORTAR.kill * blast, MORTAR.killChance, MORTAR.splinters * blast, MORTAR.splinterChance);
      res.gunsLost = this.#dismountAlong(p, p, MORTAR.smash, MORTAR.smashChance);
      res.pumpsLost = this.#wreckPumpsAlong(p, p, MORTAR.smash, MORTAR.smashChance);
      res.helmLost = this.#wreckHelmAlong(p, p, MORTAR.smash, MORTAR.smashChance);
      if (this.#wreckFurnaceAlong(p, p, MORTAR.smash, MORTAR.smashChance)) res.furnaceLost = true;
      for (const m of this.masts) {
        const d = Math.hypot(m.x - p.x, p.y);
        if (!m.up || d > MORTAR.splinters * blast) continue;
        const before = m.cloth;
        m.cloth = Math.max(0, m.cloth - MORTAR.cloth * rand(0.6, 1.4));
        res.torn += (before - m.cloth) * m.area;
        if (d < MORTAR.smash) m.hp -= MORTAR.mast * rand(0.6, 1.4);
        if (m.hp <= 0) res.mastsDown.push(this.#fell(m, p.y >= 0 ? -1 : 1, res));
      }
      // Bursting on or close behind a wall of a battery, it shakes it.
      const s = this.plan.fort ? this.walls[this.plan.sectionBy(lx, ly, 1.5)] : null;
      if (s && this.#wear(s, FORT.wears.shell * blast)) res.breached = s.id;
      const reach = MORTAR.fire * blast;
      const burst = this.deckSquares().filter((c) => Math.hypot(c.x - p.x, c.y - p.y) < reach);
      for (const c of burst) {
        if (Math.random() < MORTAR.light * (1 - Math.hypot(c.x - p.x, c.y - p.y) / reach) && this.ignite(c.x, c.y)) res.fires++;
      }
      return res;
    });
  }

  /** Rammed at local (lx, ly). severity 1 = a full-speed blow square into the side. */
  rammed(lx, ly, severity) {
    if (this.plan.fort) return { leak: 0, killed: 0, gunsLost: 0, pumpsLost: 0, helmLost: false, mastsDown: [] }; // it doesn't feel it
    const p = this.#clampToHull(lx, ly);
    const res = { leak: HOLD.ramLeak * severity, killed: 0, gunsLost: 0, mastsDown: [] };
    if (res.leak > 0.05) this.#addHole(p.x, p.y, res.leak, true);
    const r = 1.2 + 3.5 * severity;
    res.killed = this.#killAlong(p, p, r, 0.75, r * 1.6, 0.25);
    res.gunsLost = this.#dismountAlong(p, p, r, 0.8);
    res.pumpsLost = this.#wreckPumpsAlong(p, p, r, 0.8);
    res.helmLost = this.#wreckHelmAlong(p, p, r, 0.8);
    return res;
  }

  /**
   * A musket ball fired from local (ox, oy) along (dx, dy), aimed at a man
   * `dist` away. It strikes the first man it passes close to, who may be the
   * one aimed at or someone in the way (friend or foe), and goes no further.
   * `level` is false when it flies high or low and misses everyone; `by` is
   * the marksman, if he's on this deck himself.
   */
  musketHit({ ox, oy, dx, dy, dist, level = true, by = null }) {
    const end = dist + MUSKET.past;
    if (this.plan.fort && !(by && this.onDeck().includes(by))) {
      const at = this.plan.entry(ox, oy, dx, dy);
      if (at.face !== 'deck' && this.wallMet(at.x, at.y, dx, dy)) level = false; // into the wall
    }
    let hit = null;
    let ht = Infinity;
    const a = { x: ox, y: oy };
    const b = { x: ox + dx * end, y: oy + dy * end };
    for (const c of this.onDeck()) {
      if (!c.alive || c.crossing || !level || c === by) continue;
      const t = (c.x - ox) * dx + (c.y - oy) * dy;
      if (t < 0 || t > end || t >= ht) continue;
      if (segDist(c, a, b) < MUSKET.hitRadius) { hit = c; ht = t; }
    }
    // Where the ball came over the rail, for the deck plan.
    let t0 = 0;
    while (t0 < end && Math.abs(oy + dy * t0) > this.plan.halfWidth(ox + dx * t0)) t0 += 0.5;
    const t1 = hit ? ht : end;
    if (t0 < t1) this.traces.push({ x0: ox + dx * t0, y0: oy + dy * t0, x1: ox + dx * t1, y1: oy + dy * t1, age: 0, musket: true });
    let killed = 0;
    if (hit && Math.random() < MUSKET.killChance) {
      this.#blamed(by ? [by] : null, () => this.#kill(hit));
      killed = 1;
    }
    return { killed, hit: !!hit };
  }

  /**
   * Whether a marksman of `team` at local (ox, oy) has a clear shot at a man `dist` off along (dx, dy): none of his own side on this
   * deck in the way, nor close beyond, where a ball that missed would strike him. `by` is the marksman himself.
   */
  clearShot({ ox, oy, dx, dy, dist, team, sway, by }) {
    for (const c of this.onDeck()) {
      if (c.team !== team || !c.alive || c.crossing || c === by) continue;
      const t = (c.x - ox) * dx + (c.y - oy) * dy;
      if (t < 0 || t > dist + MUSKET.past) continue;
      if (Math.abs((c.x - ox) * dy - (c.y - oy) * dx) < MUSKET.clear + sway * t) return false;
    }
    return true;
  }

  /** Marksmen at the rail, or standing to repel boarders, with a loaded musket. */
  marksmen() {
    return this.crew.filter((c) => c.alive && (c.job === 'musket' || c.job === 'repel') && c.atPost && c.musket <= 0
      && !c.aboard && !c.prisoner && !c.raft && !c.fight);
  }

  /** A man on her deck falls (in a fight hand to hand), to `by`, the men who brought him down. */
  kill(c, by = null) {
    this.#blamed(by, () => this.#kill(c));
  }

  /**
   * Do `fn` with `by` (men, or null) to credit with anyone it kills: each of
   * them counts every enemy who falls, a gun's crew all sharing the one kill.
   */
  #blamed(by, fn) {
    const was = this.blame;
    this.blame = by;
    try {
      return fn();
    } finally {
      this.blame = was;
    }
  }

  /** A ship near by blows up: each man on her deck takes his chance, `chance(x, y)` for where he stands. How many it kills. */
  blastMen(chance) {
    let killed = 0;
    for (const c of this.onDeck()) {
      if (!c.alive || c.crossing || Math.random() >= chance(c.x, c.y)) continue;
      this.#kill(c);
      killed++;
    }
    return killed;
  }

  /** Damage to the rammer's own bow, or to either ship in a scrape. */
  stove(lx, ly, leak) {
    if (this.plan.fort) leak = 0;
    const p = this.#clampToHull(lx, ly);
    if (leak > 0.05) this.#addHole(p.x, p.y, leak, true);
    return { leak, killed: 0, gunsLost: 0, pumpsLost: 0, mastsDown: [] };
  }

  // -------------------------------------------------------------- update

  /**
   * A man makes for his goal (an enemy, or the place to cross), or else for his
   * post: the task he's walking to once he stands there, or null while he's
   * still on his way or has nowhere to go.
   */
  #walk(c, dt) {
    const deck = c.aboard ?? this;
    const t = c.goal ?? c.task ?? (deck.blaze ? c : null); // with nowhere to go, a man still gets off a burning square
    if (!t) return null;
    // Where he stands at his post: a little aside from it, if he has had to make room for a shipmate.
    if (c.nudge && (c.goal || c.nudge.key !== c.task?.key)) c.nudge = null;
    const tx = t.x + (c.nudge?.x ?? 0);
    const ty = t.y + (c.nudge?.y ?? 0);
    // A man on a wooden leg stumps along behind; and on charred deck they all tread with care.
    c.careful = !!deck.blaze && !c.crossing && deck.blaze.cellAt(c.x, c.y).burnt;
    const step = CREW.runSpeed * (c.careful ? FIRE.careful : c.job === 'firefighter' ? FIRE.run : c.job === 'flee' ? FORT.run / CREW.runSpeed : c.transfer && c.job === 'transfer' ? TRANSFER.hurry : 1) * fitness(c) * dt;
    // Up or down between her decks, by a ladder; and round any fire aboard, and what it has burnt through.
    const via = c.crossing ? null : deck.blaze ? deck.blaze.via(c, tx, ty, c.job === 'firefighter' || c.job === 'flee') : deck.plan.viaLadder(c.x, c.y, tx, ty);
    if (via === STUCK) {
      c.atPost = false;
      return null;
    }
    if (via) {
      c.atPost = false;
      const vx = via.x - c.x;
      const vy = via.y - c.y;
      const vd = Math.hypot(vx, vy);
      if (vd <= step) {
        c.x = via.x;
        c.y = via.y;
      } else {
        c.x += (vx / vd) * step;
        c.y += (vy / vd) * step;
      }
      return null;
    }
    const dx = tx - c.x;
    const dy = ty - c.y;
    const d = Math.hypot(dx, dy);
    c.atPost = d <= step;
    if (!c.atPost) {
      c.x += (dx / d) * step;
      c.y += (dy / d) * step;
      return null;
    }
    c.x = tx;
    c.y = ty;
    return t;
  }

  /**
   * Her men still fighting aboard the enemy after she is lost (going down, or
   * struck): no orders reach them from her any more, but they fight on where
   * they are, making for the enemy as before, and her dead are still counted.
   */
  updateAway(dt) {
    for (const c of this.crew) {
      if (c.raft?.board) continue; // off in a boat, he's her board's to see to
      if (!c.alive) {
        c.deadFor += dt;
        continue;
      }
      c.firedAge += dt;
      if (!c.aboard || c.prisoner || c.raft || c.fight || c.crossing) continue;
      this.#walk(c, dt);
    }
  }

  /**
   * Advance the crew's work and the water in the hold. `sit` is what her
   * officers know of the fight: `facing`, the side the enemy is on; `rail`,
   * the same once he's near enough to line it with muskets; and `active`, the
   * batteries that could bear on him soon (manned first). `struck`: her colours are down, and her people
   * only pump, plug, mend and tend the wounded.
   */
  update(dt, sit = {}) {
    this.sit = sit;
    this.succeed();
    // Water enough in her to dip a bucket in: there's work for her bailers until she's all but dry.
    if (this.floodFrac > BAIL.from) this.bailOn = true;
    else if (this.floodFrac < BAIL.until) this.bailOn = false;
    this.bailers = 0;
    this.assignTimer -= dt;
    if (this.assignTimer <= 0) {
      this.#assign(sit);
      this.assignTimer = 0.25;
    }

    for (const p of this.pumps) p.crew = 0;
    for (const g of this.guns) {
      g.crewHere = 0;
      g.hands = 0;
      g.firedAge += dt;
    }
    this.helm.hand = null;
    for (const c of this.crew) {
      if (c.raft?.board && c.raft !== this.boat) continue; // off in a boat, he's her board's to see to
      if (!c.alive) c.deadFor += dt;
      else c.firedAge += dt;
      // Prisoners and men adrift do nothing; a man fighting hand to hand stands his ground.
      if (!c.alive || c.prisoner || this.adrift(c) || c.fight || c.crossing) continue;
      if (c.job === 'firefighter' && c.task) this.#bucket(c);
      if (c.job === 'stoker' && c.task) this.#carry(c);
      const t = this.#walk(c, dt);
      if (!t) continue;
      if (c.aboard || c.job === 'board' || c.job === 'grapple' || c.job === 'transfer') continue; // fighting, holding the irons, or waiting at the rail to cross
      if (c.job === 'gun' || c.job === 'standby') {
        t.target.crewHere++;
        t.target.hands += fitness(c);
      } else if (c.job === 'pump') t.target.crew += fitness(c);
      else if (c.job === 'helm') this.helm.hand = this.helm.working ? c : null; // the wheel smashed, he waits by it
      else this.#work(c, dt);
    }
    // Each gun loads on its own, only while hands are at it: at full speed with its
    // full crew, at a crawl with one man doing the work of two. A crew works at
    // the pace of its men together: a whole man and one on a wooden leg load
    // her at seven eighths of the speed of two whole men.
    for (const g of this.guns) {
      if (!g.working || this.ready(g) || g.crewHere < 1) continue;
      g.progress += (dt * this.#loadRate(g.crewHere, g) * (g.hands / g.crewHere)) / this.#loadTime(g);
      if (g.progress >= 1) this.#shotHome(g, dt);
    }
    for (const f of this.furnaces) if (f.working) for (const b of f.balls) b.t += dt;

    this.water = Math.max(0, Math.min(this.plan.hold, this.water + (this.inflow - this.pumping) * dt));
    if (this.opened) this.water = Math.min(this.plan.hold, this.water + (this.plan.hold / SCUTTLE.fill) * dt);
    this.#makeRoom(dt);

    for (const list of [this.traces, this.casualties]) {
      for (let i = list.length - 1; i >= 0; i--) {
        list[i].age += dt;
        if (list[i].age > 4) list.splice(i, 1);
      }
    }
  }

  /**
   * Gun `g`'s powder is rammed home, and her shot after it: a red-hot ball if she's ordered it and a carrier has brought
   * her one (most often he's been standing by with it). If one's still on its way her crew wait a moment for it (`FURNACE.patience`), then load a cold one.
   */
  #shotHome(g, dt) {
    const want = this.ammo[g.side];
    if (want === 'hot' && !g.hot) {
      const coming = this.crew.some((c) => c.alive && c.job === 'stoker' && c.shot === 'hot' && c.gun === g);
      g.progress = 1;
      g.waited = (g.waited ?? 0) + dt;
      if (coming && g.waited < FURNACE.patience) return;
    }
    g.loaded = isRound(want) ? (g.hot ? 'hot' : 'round') : want;
    g.progress = 0;
    g.waited = 0;
    g.hot = false;
  }

  /** The guns furnace `f` heats shot for: those it lies nearest of any that's working, so one wrecked leaves its guns to the other. */
  #servedBy(f) {
    const fires = this.furnaces.filter((o) => o.working);
    const off = (o, g) => Math.abs(g.y - o.at.draw.y);
    return this.guns.filter((g) => g.working && fires.reduce((p, o) => (off(o, g) < off(p, g) - 1e-6 ? o : p), fires[0]) === f);
  }

  /** Where the `k`th carrier to furnace `f` waits with nothing to do, along the front of it. */
  #waitBy(f, k) {
    const { load, dir, waits } = f.at;
    if (waits) return this.plan.spot(waits[k % waits.length].x, waits[k % waits.length].y, 0.5);
    return { x: load.x + 1.1, y: load.y + dir * 0.9 * k };
  }

  /**
   * Where a carrier goes next (his task's x, y), by what he has in his tongs (`c.shot`): with a red-hot ball to the gun
   * he's to bring it to (`c.gun`), and he stands by it there till it has fired and wants it; with a cold one to his
   * furnace. Empty-handed, he draws a hot one if a gun being loaded has none coming; else, while there's room in the
   * furnace, he fetches another from the pile; and that full, he takes a hot one to stand by a gun that has nobody
   * by it. The fire comes before standing by, or a few hands would all be stood at the guns and the next balls stay cold.
   */
  #carry(c) {
    const f = c.task.target;
    const { pile, load, draw } = f.at;
    const mates = this.crew.filter((o) => o !== c && o.alive && o.job === 'stoker');
    const go = (p, end) => {
      if (c.bound !== end) Object.assign(c, { bound: end, held: 0 });
      Object.assign(c.task, { x: p.x, y: p.y });
    };
    if (c.gun && !c.gun.working) c.gun = null;
    const ours = mates.filter((o) => o.task?.target === f);
    const hot = f.balls.filter((b) => b.t >= FURNACE.heat).length;
    const spare = c.shot === 'hot' || hot > ours.filter((o) => o.gun && !o.shot).length;
    const room = f.balls.length + ours.filter((o) => o.shot === 'cold' || o.bound === 'pile').length < f.at.holds;
    if (!c.gun && c.shot !== 'cold' && spare) {
      const urgent = (g) => !g.loaded && !g.hot;
      // Of those being loaded, the gun with the longest still to go, so he's there in time; of the rest, the furthest off.
      c.gun = this.#servedBy(f).filter((g) => this.ammo[g.side] === 'hot' && (urgent(g) || !room || c.shot) && !mates.some((o) => o.gun === g))
        .sort((p, q) => urgent(q) - urgent(p) || (urgent(p) ? p.progress - q.progress : Math.abs(q.y - draw.y) - Math.abs(p.y - draw.y)))[0] ?? null;
    }
    if (c.shot === 'hot' && c.gun) return go(behind(c.gun, 3, c.gun.a ? -1.4 * Math.sign(c.gun.a) : -1.4), 'gun'); // behind her crew
    if (c.shot === 'cold') return go(load, 'load');
    if (!c.shot && c.gun) return go(draw, 'draw');
    if (!c.shot && room) return go(pile.stand, 'pile');
    return go(this.#waitBy(f, c.task.k), 'wait');
  }

  /** A carrier where he was bound: he takes up his ball, or puts it down, `work` seconds of it done. */
  #handleShot(c, work) {
    c.held = (c.held ?? 0) + work;
    // By a gun still loaded, or with its next ball already brought, he stands and waits.
    if (c.bound === 'gun' && (c.gun?.loaded || c.gun?.hot)) c.held = 0;
    if (c.bound === 'wait' || c.held < FURNACE.lift) return;
    c.held = 0;
    const f = c.task.target;
    if (c.bound === 'pile') c.shot = 'cold';
    else if (c.bound === 'load') {
      if (f.balls.length < f.at.holds) f.balls.push({ t: 0 });
      c.shot = null;
    } else if (c.bound === 'draw') {
      const i = f.balls.findIndex((b) => b.t >= FURNACE.heat);
      if (i < 0) return;
      f.balls.splice(i, 1);
      c.shot = 'hot';
    } else if (c.bound === 'gun' && c.gun) {
      c.gun.hot = true;
      c.shot = c.gun = null;
    }
    c.bound = null;
  }

  /**
   * Men standing on her deck (hers, and any boarders) don't stand in one
   * another's boots. A man walking passes through the crowd; once he stands,
   * anyone closer than `CREW.room` steps aside, a little at a time. A man at
   * a gun, a pump or the wheel, or fighting, holds his place, and the other
   * gives way; two free men, or two men in separate fights, each give half. He keeps the step aside (`nudge`)
   * while he holds the same post, easing back toward it as room opens up.
   */
  #makeRoom(dt) {
    const men = this.onDeck().filter((c) => c.alive && !c.crossing && (c.fight || c.atPost));
    const room = CREW.room;
    const most = CREW.shuffle * dt;
    const ease = Math.exp(-0.3 * dt);
    const fixed = (c) => !!c.fight || c === this.captain || c.task?.key === 'relief' || FIXED.has(c.job) || !c.task;
    for (const c of men) {
      if (c.nudge) {
        c.nudge.x *= ease;
        c.nudge.y *= ease;
      }
    }
    for (let i = 0; i < men.length; i++) {
      const a = men[i];
      for (let j = i + 1; j < men.length; j++) {
        const b = men[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        if (Math.abs(dx) >= room || Math.abs(dy) >= room) continue;
        let d = Math.hypot(dx, dy);
        if (d >= room) continue;
        // Two men each fighting his own fight shoulder each other apart like any two free men.
        const brawl = a.fight && b.fight;
        const fa = !brawl && fixed(a);
        const fb = !brawl && fixed(b);
        if (fa && fb) continue;
        if (d < 1e-3) {
          // Standing in the very same spot: part them by their numbers, so each goes his own way.
          const ang = (a.id * 2.4 + b.id * 1.3) % (Math.PI * 2);
          dx = Math.cos(ang);
          dy = Math.sin(ang);
          d = 1;
        }
        const push = Math.min(room - Math.min(d, room), most);
        const ux = dx / d;
        const uy = dy / d;
        const sa = fa ? 0 : fb ? 1 : 0.5;
        this.#stepAside(a, -ux * push * sa, -uy * push * sa);
        this.#stepAside(b, ux * push * (1 - sa), uy * push * (1 - sa));
      }
    }
  }

  /** Move a standing man aside by (dx, dy), keeping him on the deck, and remember it against his post. */
  #stepAside(c, dx, dy) {
    if (!dx && !dy) return;
    const p = this.plan.spot(c.x + dx, c.y + dy, 0.4);
    if (this.blaze && !this.blaze.sound(this.blaze.cellAt(p.x, p.y))) return; // not into the fire, nor through the deck
    const mx = p.x - c.x;
    const my = p.y - c.y;
    c.x = p.x;
    c.y = p.y;
    // A man fighting where he has no post (on a deck too small to stand and repel on) keeps his step against none.
    const key = c.task?.key ?? null;
    if (!c.nudge || c.nudge.key !== key) c.nudge = { key, x: 0, y: 0 };
    c.nudge.x += mx;
    c.nudge.y += my;
  }

  /** A man at his post does his job, at his own pace (`fitness`). */
  #work(c, dt) {
    const t = c.task;
    const pace = fitness(c);
    switch (c.job) {
      case 'firefighter':
        this.#fightFire(c, dt * pace);
        break;
      case 'carpenter': {
        if (t.target.isDeck) {
          this.blaze?.relay(t.target, dt * pace);
          break;
        }
        if (t.target.isHelm) {
          // Mending the wheel, and rigging its tiller ropes afresh.
          const w = t.target;
          if (w.working) break;
          w.repair += (dt * pace) / HELM.repair;
          if (w.repair >= 1) {
            w.working = true;
            w.repair = 0;
          }
          break;
        }
        if (t.target.isFurnace) {
          const f = t.target;
          f.repair += (dt * pace) / FURNACE.repair;
          if (f.repair >= 1) Object.assign(f, { working: true, repair: 0 });
          break;
        }
        if (t.target.isPump) {
          // Rebuilding a wrecked pump.
          const p = t.target;
          if (p.working) break;
          p.repair += (dt * pace) / HOLD.pumpRepair;
          if (p.repair >= 1) {
            p.working = true;
            p.repair = 0;
          }
          break;
        }
        const h = t.target;
        h.leak = Math.max(0, h.leak - (HOLD.plugRate + HOLD.plugFrac * h.leak) * dt * pace * this.boon('plug') * (this.plan.open ? HOLD.openPlug : 1));
        if (h.leak <= 0) h.patched = true;
        break;
      }
      case 'rigger': {
        const m = t.target;
        if (m.up) m.cloth = Math.min(1, m.cloth + RIG.repairRate * dt * pace * this.boon('rig'));
        else this.#raise(m, dt * pace * this.boon('rig'));
        break;
      }
      case 'musket':
      case 'repel':
        // Standing still at his post with nothing else to do, he reloads his musket.
        c.musket = Math.max(0, c.musket - (dt * pace) / this.boon('musket'));
        break;
      case 'surgeon':
        this.#tend(c, t.target, dt * pace);
        break;
      case 'swabber': {
        const g = t.target;
        if (g.cutWork) this.#cutAway(g, dt * pace);
        else this.#shove(c, t, dt * pace);
        break;
      }
      case 'bailer':
        this.bailers += pace;
        break;
      case 'stoker':
        this.#handleShot(c, dt * pace);
        break;
      default:
        break;
    }
  }

  /**
   * Hand out jobs. Tasks are ranked; the most urgent ones get the crew that
   * are left. Crew keep a job they already have while it's still needed, and
   * otherwise the nearest free hand takes it.
   */
  #assign({ facing = null, rail = null, active = null, grapple = null, line = null, muster = null, repel = null, struck = false } = {}) {
    // Jobs come in groups that are filled whole or not at all, except that a
    // gun takes a single man when there's only one hand left for it (he loads
    // it slowly). Lower priority numbers are more urgent: each duty's place in
    // the captain's order, plus a fraction to rank the jobs within it.
    const groups = [];
    const slot = (key, job, x, y, target, duty) => ({ key, job, x, y, target, duty });
    const add = (priority, ...slots) => groups.push({ priority, slots });
    const addSome = (priority, ...slots) => groups.push({ priority, slots, partial: true });
    const inflow = this.inflow;
    // The hands to share out, the captain among them: men who have boarded the
    // enemy, been taken or are fighting hand to hand aren't to be had. Men told
    // off to cross to another ship are hers no longer, to be had for anything else.
    const alive = this.crew.filter((c) => c.alive && !c.aboard && !c.prisoner && !this.adrift(c) && !c.fight && !c.crossing && (!c.transfer || this.boat));
    // A battery about to be blown up: every man of them makes for the open back of it, and out (`#runClear` in boarding.js).
    if (this.fleeing) {
      for (const c of alive) {
        c.task = slot(`fl${c.id}`, 'flee', this.plan.lines.stern + 0.3, c.y, null, 'transfer');
        c.job = 'flee';
        c.goal = c.shot = c.gun = c.bound = null;
      }
      return;
    }
    // Posts held by men fighting hand to hand on her deck: they keep them, and
    // nobody else is sent to them.
    const held = new Set();
    for (const c of this.crew) if (c.alive && c.fight && !c.aboard && c.task) held.add(c.task.key);

    // About to founder? Then the pumps and stopping leaks come before the guns
    // and everything else, keeping their places among themselves; but not before
    // boarding or repelling boarders, if the captain has put those above the pumps:
    // to be carried is as final as to sink, and the order is his.
    const net = inflow - this.pumpCapacity;
    const danger = this.water + net * 20 > this.plan.hold * 0.85;
    const order = danger ? this.#foundering() : this.duties;
    const rank = (duty) => {
      const i = order.indexOf(duty);
      return i < 0 ? DUTIES.length : i;
    };
    // The carpenters' work, in its own order within their duty. About to founder, only what keeps her afloat jumps
    // the order with them: her sails and her deck wait where the captain put them (`later`).
    const carpentry = (work) => rank(danger && (work === 'sails' || work === 'deck') ? 'later' : 'carpenters') + CARPENTRY.indexOf(work) * 0.15;

    // The helm, in its place in the captain's order (the head of it, unless he
    // moves it). He takes it himself whenever he can (below).
    // The wheel smashed, he waits by it while a carpenter mends it, the first of the carpenters' work. Left
    // alone aboard, he does that before he waits for it.
    if (this.plan.wheel) {
      const mend = !this.helm.working;
      add(mend && alive.length === 1 ? carpentry('helm') + 0.05 : rank('helm') + (mend ? 0.2 : 0), slot('helm', 'helm', this.plan.helm.stand, 0, this.helm, 'helm'));
      if (mend && (!this.blaze || this.blaze.open(this.helm.x, 0))) add(carpentry('helm'), slot('hr', 'carpenter', this.helm.x + 0.2, 0.9, this.helm, 'carpenters'));
    }

    // Guns ordered over the side: two swabbers to each, straight after the
    // helm, their shoulders to it from inboard. Struck, nobody touches a gun.
    if (!struck) {
      for (const g of this.guns) {
        if (!g.heave) continue;
        const p = this.heaveAt(g);
        add(rank('helm') + 0.5 + g.id * 1e-3, ...Array.from({ length: HEAVE.crew }, (_, k) => {
          const at = this.#swabberSpot(g, p, k);
          return slot(`sw${g.id}.${k}`, 'swabber', at.x, at.y, g, 'swabbers');
        }));
      }
    }

    // Alongside the enemy with grappling ordered: hands to the rail nearest her
    // with the irons, before any duty, to throw them and hold on.
    if (grapple) {
      const at = this.plan.spot(grapple.x, grapple.y);
      const along = Math.abs(at.y) >= this.plan.halfWidth(at.x) - 1.6; // on her side, not her stern or bow
      const crew = grapple.crew ?? GRAPPLE.crew; // fewer to make fast to a consort
      for (let k = 0; k < crew; k++) {
        const off = (k - (crew - 1) / 2) * 1.1;
        const p = along ? this.plan.spot(at.x + off, at.y) : this.plan.spot(at.x, at.y + off);
        add(-DUTIES.length - 0.5 + k * 0.01, slot(`gr${k}`, 'grapple', p.x, p.y, grapple, 'grapple'));
      }
    }

    // And a hand to throw a consort a tow line, whoever the irons are for.
    if (line) {
      const at = this.plan.spot(line.x, line.y);
      add(-DUTIES.length - 0.4, slot(TOW_HAND, 'grapple', at.x, at.y, line, 'grapple'));
    }

    // Marines. Boarding: the boarding party musters where the ships are nearest (and
    // from there goes for the enemy), as many as the captain's order allows.
    // Or, not boarding, hands stand in a ring back from that spot to repel
    // boarders, muskets loaded.
    // Fire aboard: hands with buckets to it, and carpenters to the deck it has burnt through.
    const fire = this.blaze;
    const fits = (c, t) => !fire || this.#whereabouts(c) === (t.from ?? fire.patchAt(t.x, t.y)); // can he get to it?
    if (fire) this.#fireSlots(alive, slot, addSome, rank, carpentry, danger);

    const posts = alive.length + held.size;
    if (muster) {
      for (let i = 0; i < posts; i++) {
        const a = i * 2.4;
        const r = 0.9 * Math.sqrt(i);
        const p = this.plan.spot(muster.x + Math.cos(a) * r, muster.y + Math.sin(a) * r);
        add(rank('marines') + i * 1e-3, slot(`b${i}`, 'board', p.x, p.y, muster, 'marines'));
      }
    } else if (repel) {
      // Standing to repel, each man takes the place nearest where he already
      // stands, so long as it's clear of where the boarders come over and land:
      // there he holds his ground and shoots, and lets the boarders come to him.
      // Nobody crosses the deck to muster; a man inside that ground steps back
      // out of it. Each place is keyed by the place, not by who's nearest, so a
      // man keeps his while it's still wanted, however the boarders move. Posts
      // held by men fighting stay theirs.
      const open = this.plan.grid.filter((p) => Math.hypot(p.x - repel.x, p.y - repel.y) >= MELEE.stand);
      const taken = new Set();
      const mine = [];
      // In a boat there's no standing back from them: each man lays in his oar and stands up where he is.
      const tight = !open.length;
      for (const c of this.crew) {
        const key = c.alive && c.fight && !c.aboard ? c.task?.key : null;
        if (key?.startsWith('rp')) taken.add(Number(key.slice(2)));
      }
      const hands = alive
        .map((c) => ({ c, d: Math.min(...open.map((p) => Math.hypot(p.x - c.x, p.y - c.y))) }))
        .sort((u, v) => u.d - v.d);
      for (const { c } of hands) {
        let best = tight ? { id: `h${c.id}`, x: c.x, y: c.y } : null;
        let bd = Infinity;
        for (const p of open) {
          if (taken.has(p.id)) continue;
          const d = (p.x - c.x) ** 2 + (p.y - c.y) ** 2;
          if (d < bd) { bd = d; best = p; }
        }
        if (!best) break;
        taken.add(best.id);
        mine.push(best);
      }
      mine.forEach((p, i) => add(rank('marines') + i * 1e-3, slot(`rp${p.id}`, 'repel', p.x, p.y, repel, 'marines')));
    }

    // Pumps: man them all once there's water in the hold, enough to match any inflow otherwise.
    const pumpHands = this.water > 0.5 ? Infinity : Math.ceil(inflow / (HOLD.pumpRate * this.boon('pump')));
    let hands = 0;
    for (let k = 0; k < HOLD.pumpCrew; k++) {
      for (const p of this.pumps) {
        if (!p.working || hands++ >= pumpHands) continue;
        add(rank('pumps'), slot(`p${p.id}.${k}`, 'pump', p.x + Math.cos(p.turn) * (k ? 0.9 : -0.9), p.y + Math.sin(p.turn) * (k ? 0.9 : -0.9), p, 'pumps'));
      }
    }

    // A carpenter to every leak, then a second to each to plug it faster.
    for (const h of this.holes) {
      if (h.patched || h.leak <= 0) continue;
      const inward = Math.sign(h.y) || 1;
      for (let k = 0; k < HOLD.leakCrew; k++) {
        add(carpentry('leaks') + k * 0.1, slot(`h${h.id}.${k}`, 'carpenter', h.x + (k ? 0.45 : -0.45), h.y - inward * 0.9, h, 'carpenters'));
      }
    }

    // Carpenters also rebuild wrecked pumps: a longer job (and first the deck under one, if it's burnt through).
    const footing = (o) => !this.blaze || this.blaze.open(o.x, o.y);
    for (const p of this.pumps) {
      if (p.working || !footing(p)) continue;
      for (let k = 0; k < HOLD.pumpRepairCrew; k++) {
        add(carpentry('pumps'), slot(`pr${p.id}.${k}`, 'carpenter', p.x + (k ? 0.9 : -0.9), p.y + (k ? 0.9 : -0.9), p, 'carpenters'));
      }
    }

    // Carriers for a battery firing heated shot: to the furnace with it, and red hot to the guns (`#carry` sends each
    // on his way). And a furnace wrecked, a carpenter to build it up again.
    for (const f of this.furnaces) {
      const { load } = f.at;
      if (!f.working) {
        if (footing(f)) add(carpentry('pumps'), slot(`fr${f.id}`, 'carpenter', load.x, load.y, f, 'carpenters'));
      } else if (!struck && this.batteries.some((side) => this.ammo[side] === 'hot')) {
        // With two furnaces, hands are told off to each in turn, so a few are shared between them.
        const n = Math.round(FURNACE.crew * this.#servedBy(f).filter((g) => this.ammo[g.side] === 'hot').length);
        for (let k = 0; k < n; k++) {
          const by = this.#waitBy(f, k);
          add(rank('stokers') + (k * this.furnaces.length + f.id) * 1e-3, Object.assign(slot(`st${f.id}.${k}`, 'stoker', by.x, by.y, f, 'stokers'), { k }));
        }
      }
    }

    // Guns: the active guns, those that could bear on the enemy soon, are
    // manned (loaded ones first) and loaded; the idle ones are loaded, and
    // once loaded are manned only by spare hands: after all the other gun
    // work, and before the muskets if those come later. With the enemy close
    // both batteries may be active: the one he bears on now (`lead`, else the
    // side he's on) is served first, loaded and loading, before the other.
    const spare = Math.max(rank('activeGuns'), rank('idleGuns'), rank('muskets')) + 0.6;
    const lead = active?.lead ?? facing;
    for (const g of this.guns) {
      if (!g.working || struck) continue; // her colours struck, nobody serves a gun
      const needs = !this.ready(g);
      const live = active ? active[g.side] : !facing || g.side === facing;
      const duty = live ? 'activeGuns' : 'idleGuns';
      const after = lead && g.side !== lead ? 0.2 : 0;
      const priority = live ? rank('activeGuns') + after + (needs ? 0.1 : 0) : needs ? rank('idleGuns') : spare;
      const job = needs ? 'gun' : 'standby';
      const slots = [];
      const hands = g.w.crew;
      for (let k = 0; k < hands; k++) {
        const spread = k - (hands - 1) / 2;
        // A broadside gun's crew stand in a row inboard of her; a bow gun's just abaft her, across the deck.
        // A mortar's stand about it, behind and to either side.
        if (g.w.blast) {
          const a = Math.PI + spread * 0.75;
          slots.push(slot(`g${g.id}.${k}`, job, g.x + Math.cos(a) * 2.1, g.y + Math.sin(a) * 2.1, g, duty));
        } else if (g.a) {
          const p = behind(g, 1.7, spread * 0.9);
          slots.push(slot(`g${g.id}.${k}`, job, p.x, p.y, g, duty));
        } else if (g.side === BOW) slots.push(slot(`g${g.id}.${k}`, job, g.x - 1.7, g.stationY + spread * 0.9, g, duty));
        else slots.push(slot(`g${g.id}.${k}`, job, g.x + spread * 1.1, g.stationY, g, duty));
      }
      addSome(priority, ...slots);
    }

    // Bailers, while there's water in her: every man that's left, the waist first.
    if (this.bailOn) {
      this.#bailSpots().forEach((p, i) => add(rank('bailers') + i * 1e-4, slot(`bl${i}`, 'bailer', p.x, p.y, p, 'bailers')));
    }
    // Swabbers: up to four at the rail where each fallen jury mast hangs, to
    // cut it away (fewer take longer).
    for (const m of this.masts) {
      if (m.up || m.cut || !m.jury) continue;
      addSome(rank('swabbers') + 0.3 + m.id * 1e-3, ...Array.from({ length: CUT_AWAY.crew }, (_, k) => {
        const at = this.#cutterSpot(m, k);
        return slot(`ct${m.id}.${k}`, 'swabber', at.x, at.y, m, 'swabbers');
      }));
    }

    // Of the carpenters' men, riggers step a jury mast on the stump of each mast down for the first
    // time, up to six about it (fewer take longer); then repair the canvas on
    // masts that are still standing.
    for (const m of this.masts) {
      if (m.up || m.jury || this.laidUp) continue;
      addSome(carpentry('sails') + m.id * 1e-3, ...Array.from({ length: JURY.crew }, (_, k) => {
        const at = this.#juryRiggerSpot(m, k);
        return slot(`j${m.id}.${k}`, 'rigger', at.x, at.y, m, 'carpenters');
      }));
    }
    for (const m of this.masts) {
      if (!m.up || m.cloth >= 0.999) continue;
      for (let k = 0; k < RIG.riggersPerMast; k++) {
        add(carpentry('sails') + 0.05, slot(`r${m.id}.${k}`, 'rigger', m.x + (k ? 1 : -1), k ? 1.2 : -1.2, m, 'carpenters'));
      }
    }

    // Rowers to the benches, the middle pair first (where an oar pulls best), a pair at a time so she pulls even;
    // an odd man pulls the one oar he can, her captain too. A man alone in a boat sits amidships with one in each hand.
    // Struck, she lies still: nobody pulls an oar.
    const alone = !!this.plan.scull && this.crew.filter((c) => c.alive && !c.aboard && !c.prisoner && !this.adrift(c)).length === 1;
    if (alone && !struck) addSome(rank('oars'), slot('scull', 'rower', this.plan.scull.x, this.plan.scull.y, this.plan.scull, 'oars'));
    const benches = struck || alone ? [] : this.plan.benches;
    for (let i = 0; i + 1 < benches.length; i += 2) {
      addSome(rank('oars') + i / (2 * benches.length),
        ...[benches[i], benches[i + 1]].map((b) => slot(`o${b.id}`, 'rower', b.x, b.y, b, 'oars')));
    }

    // Surgeons: one to each of the fallen on her deck, kneeling on the inboard
    // side of him. Her own, if he can still be saved, he works on where he lies;
    // anyone else, or one past saving, he shoves along the deck to the nearest
    // rail and over the side. Her own come first.
    let k = 0;
    for (const d of this.onDeck()) {
      if (d.alive || d.gone || d.crossing || d.prisoner || this.adrift(d)) continue;
      const drag = d.care?.drag ?? this.pastSaving(d);
      const p = this.#surgeonSpot(d);
      add(rank('surgeon') + (drag ? 0.3 : 0) + (k++) * 1e-4, slot(`sg${d.team}${d.id}`, 'surgeon', p.x, p.y, d, 'surgeon'));
    }

    // Marksmen line the rail facing the enemy, rank behind rank: a place for
    // every hand, so with the muskets put first nobody is left to the duties
    // after them. A small deck that runs out of places packs them closer. With
    // no enemy within musket shot, or nearly, there's no call for them.
    if (rail && !struck) {
      const spots = this.plan.rail[rail];
      const posts = spots.length ? Math.max(spots.length, alive.length) : 0;
      for (let i = 0; i < posts; i++) {
        const p = spots[i % spots.length], lap = Math.floor(i / spots.length);
        add(rank('muskets') + 0.7 + i * 1e-5, slot(`m${rail}${i}`, 'musket', p.x - 0.5 * lap, p.y, null, 'muskets'));
      }
    }

    // Idlers: a place somewhere about her deck for every hand, so whatever duties come
    // after them in her captain's order get nobody.
    const lounge = [];
    for (let i = 0; i < alive.length && !fire; i++) {
      const p = this.plan.idleSpot(i);
      lounge.push(slot(`idle${i}`, 'idle', p.x, p.y, null, 'idlers'));
      add(rank('idlers') + 0.7 + i * 1e-4, lounge[i]);
    }

    groups.sort((a, b) => a.priority - b.priority);
    // With fire aboard, only the posts clear of it and of the holes in her deck are any use, each to the men who can
    // walk to it: a job nobody can get to is passed over for the next.
    const reach = fire ? this.#within(alive) : null;
    // The captain is already at the wheel; the hands share out the rest.
    const chosen = [];
    let left = alive.length;
    for (const g of groups) {
      if (!left) break;
      if (this.carpenters === false && g.slots[0]?.job === 'carpenter') continue;
      // A post a fighting man still holds needs nobody else.
      const open = g.slots.filter((t) => !held.has(t.key));
      if (!open.length) continue;
      const take = fire ? this.#inReach(open, reach, g.partial) : open.length <= left ? open : g.partial ? open.slice(0, left) : null;
      if (!take) continue;
      chosen.push(...take);
      left -= take.length;
    }
    // The idle come last, whoever they are: how many there'll be, for now.
    const idle = chosen.filter((t) => lounge.includes(t)).length;
    const jobs = chosen.filter((t) => !lounge.includes(t));
    const byKey = new Map(jobs.map((t) => [t.key, t]));

    // Keep crew on jobs that are still wanted. A man fighting hand to hand
    // keeps his post: nobody takes it from him while he fights.
    const filled = new Set(held);
    const free = [];
    // The helm, if it's wanted, is the captain's while he's free to take it (or another captain's aboard, if he isn't);
    // else whoever has it keeps it. A captain some way off lets the man at it, or any nearer hand, steer her till he
    // gets there, so she isn't left to herself meanwhile. An empty helm can't wait for whoever is left
    // over: the nearest hand drops what he's doing and runs to the wheel, and his
    // own job goes to another.
    const wheel = byKey.get('helm');
    if (wheel) {
      const off = (c) => Math.hypot(c.x - wheel.x, c.y - wheel.y);
      const master = [this.captain, ...alive.filter((c) => c.captain).sort((a, b) => off(a) - off(b))].find((c) => alive.includes(c) && fits(c, wheel));
      let man = alive.find((c) => c.task?.key === 'helm' && fits(c, wheel));
      const far = master && master !== man && off(master) > HELM.relief;
      if (master && !far) man = master;
      if (!man) {
        let nd = Infinity;
        for (const c of alive) {
          if (c.task?.key === 'hr' && alive.length > 1) continue; // not the carpenter mending it
          if (!fits(c, wheel)) continue;
          const d = (c.x - wheel.x) ** 2 + (c.y - wheel.y) ** 2;
          if (d < nd) { nd = d; man = c; }
        }
      }
      for (const c of alive) if (c !== man && c.task?.key === 'helm') c.task = null;
      if (man) man.task = wheel;
      if (far && master !== man) {
        master.task = slot('relief', 'idle', wheel.x, wheel.y, null, 'helm'); // on his way to take it from him
        byKey.set('relief', master.task);
      }
    }
    // Nor can mending it: the nearest hand but the captain (and whoever waits to steer) goes to it.
    const mend = byKey.get('hr');
    if (mend && !alive.some((c) => c.task?.key === 'hr')) {
      let man = null;
      let nd = Infinity;
      for (const c of alive) {
        if ((alive.length > 1 && (c === this.captain || c.task === wheel)) || !fits(c, mend)) continue;
        const d = (c.x - mend.x) ** 2 + (c.y - mend.y) ** 2;
        if (d < nd) { nd = d; man = c; }
      }
      if (man) man.task = mend;
    }
    for (const c of alive) {
      const t = c.task && byKey.get(c.task.key);
      if (t && !filled.has(t.key) && fits(c, t)) {
        if (t.job === 'stoker') Object.assign(t, { x: c.task.x, y: c.task.y }); // on with what he was about
        c.task = t;
        c.job = t.job;
        filled.add(t.key);
      } else {
        free.push(c);
      }
    }
    // The nearest free hand takes each unfilled job, an idler as soon as any; the captain in command stays aboard his
    // ship, so he never joins a boarding party (unless he's the last man in a rowing boat).
    const fill = (t) => {
      if (filled.has(t.key) || !free.length) return;
      let best = -1;
      let bd = Infinity;
      free.forEach((c, i) => {
        if ((c === this.captain && ((t.job === 'board' && !this.captainGoes) || (t.job === 'stoker' && free.length > 1))) || !fits(c, t)) return;
        const d = (c.x - t.x) ** 2 + (c.y - t.y) ** 2;
        if (d < bd) { bd = d; best = i; }
      });
      if (best < 0) return;
      const c = free.splice(best, 1)[0];
      c.task = t;
      c.job = t.job;
      filled.add(t.key);
    };
    jobs.forEach(fill);
    // Then the idle: a man hanging about already stays where he is, so nobody crosses the ship only because another was
    // called away; the rest find places of their own, from the head of the list.
    let places = idle;
    for (const t of lounge) {
      const k = places && !filled.has(t.key) ? free.findIndex((c) => c.task?.key === t.key) : -1;
      if (k < 0) continue;
      Object.assign(free.splice(k, 1)[0], { task: t, job: t.job });
      filled.add(t.key);
      places--;
    }
    for (const t of lounge) {
      if (!places || !free.length) break;
      if (filled.has(t.key)) continue;
      fill(t);
      places--;
    }
    // Anyone still left over (only when idlers aren't wanted at all) hangs about too.
    free.forEach((c) => {
      if (fire) {
        this.#cutOff(c);
        return;
      }
      const p = this.plan.idleSpot(c.id);
      c.task = slot(`spare${c.id}`, 'idle', p.x, p.y, null, 'idlers');
      c.job = 'idle';
    });
    for (const c of alive) if (c.job !== 'board') c.goal = null;
    // A carrier called away to something else lets fall what he had in his ladle.
    if (this.furnaces.length) for (const c of this.crew) if ((c.shot || c.gun) && (!c.alive || c.job !== 'stoker')) c.shot = c.gun = c.bound = null;
  }

  // ---------------------------------------------------------------- fire

  /** The squares her deck is reckoned in by a fire, alight or not. */
  deckSquares() {
    return (this.blaze ??= new Blaze(this.plan)).deck;
  }

  /** Set light to her deck at (x, y), if it will burn. Returns whether it took. */
  ignite(x, y) {
    if (this.awash || this.stone) return false;
    this.blaze ??= new Blaze(this.plan);
    if (!this.blaze.alight) this.assignTimer = 0; // the alarm: her people are told off to it at once
    return this.blaze.light(this.blaze.cellAt(x, y));
  }

  /**
   * Her captain orders her burnt: fires set in blocks of two squares by two, so they're harder to put out, mostly
   * amidships so her people can keep clear of them as long as may be, over as much of her deck as will send her up in
   * the third turn or about it (`FIRE.set`, and see `#feed`); and the firefighters go to the foot of his order of duties, where no hand
   * is left for them. `squares`: only so many squares set alight, for the bench (lab/fire.html).
   */
  setAlight(squares = 0) {
    if (this.awash) return; // settled, she won't burn
    if (!this.condemned) this.firedFor = 0; // ordered again, she's as far gone as she was
    this.fired = true;
    if (this.plan.fort) this.assignTimer = 0; // they drop everything and run
    this.duties = [...this.duties.filter((d) => d !== 'firefighters'), 'firefighters'];
    const F = (this.blaze ??= new Blaze(this.plan));
    if (this.plan.fort) return; // only the train of powder down to its magazine is lit, till its people are out of it (`#feed`)
    this.kindling = squares;
    this.#kindle(squares || Math.round(F.timber * FIRE.set));
  }

  /** Her people set light to `left` more squares of her deck, in blocks of two by two, mostly amidships. */
  #kindle(left) {
    const F = this.blaze;
    const mid = (this.plan.lines.stern + this.plan.lines.stem) / 2;
    const spread = FIRE.amidships * this.plan.length;
    // Drawn by lot, the squares nearer her middle with the more tickets.
    const lots = F.deck.filter((c) => !c.earth && !c.lit && !c.burnt && c.damp <= 0)
      .map((c) => [-Math.log(1 - Math.random()) * Math.exp(((c.x - mid) / spread) ** 2 / 2), c]).sort((p, q) => p[0] - q[0]);
    for (const [, c] of lots) {
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const q = F.at(c.i + a, c.j + b);
        if (q && left > 0 && F.light(q)) left--;
      }
      if (left <= 0) return;
    }
  }

  /**
   * Burning by order, they see to it that she goes on burning: they light more of her while the water in her keeps the
   * fire from spreading as it should (`kindled`), and set it going again if it dies down.
   */
  #feed() {
    const F = this.blaze;
    if (this.plan.fort) {
      // The last man out of a wooden battery leaves it burning behind him.
      if (!this.stone && !F.alight && F.fuse === null && !this.onDeck().some((c) => c.alive)) this.#kindle(Math.round(F.timber * FIRE.set));
      return;
    }
    if (F.fuse !== null || F.gutted || this.awash || !this.crew.some((c) => c.alive && !c.aboard && !c.raft && !c.prisoner)) return;
    const short = this.kindling ? 0 : Math.round(F.timber * (Math.min(1, kindled(this.firedFor, this.floodFrac)) - F.share));
    if (short >= 4 || !F.alight) this.#kindle(Math.max(short, Math.min(4, this.kindling || 4)));
  }

  /**
   * Burning by her own captain's order, and he hasn't thought better of it (and moved the firefighters up again). A
   * battery's people are out of it by then, so there's no going back: only an enemy who gets in can stop the train.
   */
  get condemned() {
    return this.fired && (!!this.plan.fort || this.duties[this.duties.length - 1] === 'firefighters');
  }

  /** Whether a battery's people are running for it, the train to its magazine lit: all of them, unless the enemy's inside to be held off. */
  get fleeing() {
    return !!this.plan.fort && this.condemned && !this.onDeck().some((c) => c.alive && !c.prisoner && c.team !== this.mannedBy);
  }

  /** Her new captain (she's a prize) wants her fire put out: the firefighters go back to their place in the order. */
  fightFire() {
    if (!this.fired) return;
    this.fired = false;
    const rest = this.duties.filter((d) => d !== 'firefighters');
    rest.splice(rest.indexOf('helm') + 1, 0, 'firefighters');
    this.duties = rest;
  }

  /**
   * The fire burns on for `dt` seconds, `wind` blowing (a unit vector in her own frame, or null): it spreads over her
   * deck, takes hold of her canvas and masts, destroys the pumps and wheel standing in it, and is the end of
   * any man who can't get out of its way. Her guns, of iron, come through it: they only want sound deck under their
   * crews again. What it destroys is told in a `burnt` notice.
   */
  burn(dt, wind = null) {
    const F = this.blaze;
    if (!F) return;
    if (F.drowned !== this.awash) F.drown(this.awash);
    if (this.awash) this.fightFire(); // there's no burning her now
    F.step(dt, wind, this.floodFrac);
    if (this.condemned) this.#feed();
    this.firedFor += dt;
    const spent = (this.plan.fort && this.condemned) || (F.alight && F.share >= FIRE.magazine); // the fire, or the train laid in a battery, has reached her powder
    if (this.powder && (!this.fired || this.firedFor >= (this.train ?? FIRE.train)) && F.fuse === null && spent) {
      F.fuse = FIRE.fuse;
      this.notices.push({ type: 'magazine', x: 0, y: 0 });
    }
    if (F.fuse !== null) F.fuse -= dt;
    // Burnt out, she's open to the sea: she fills whatever her people do.
    if (F.shares.burnt >= FIRE.gutted) F.gutted = true;
    else if (F.shares.burnt < FIRE.gutted / 2) F.gutted = false; // relaid enough to keep the sea out
    if (F.gutted && !this.plan.fort) this.water = Math.min(this.plan.hold, this.water + (this.plan.hold / FIRE.settle) * dt);
    const res = { killed: 0, gunsLost: 0, pumpsLost: 0, helmLost: false, mastsDown: [] };
    let at = null;
    if (F.alight) {
      const hot = (o) => {
        const c = F.cellAt(o.x, o.y);
        return c.lit && c.age >= FIRE.gear;
      };
      for (const p of this.pumps) {
        if (!p.working || !hot(p)) continue;
        Object.assign(p, { working: false, crew: 0, repair: 0 });
        res.pumpsLost++;
        at = p;
      }
      if (this.plan.wheel && this.helm.working && hot(this.helm)) {
        Object.assign(this.helm, { working: false, repair: 0, hand: null });
        res.helmLost = true;
        at = this.helm;
      }
    }
    for (const m of this.masts) {
      if (!m.up) continue;
      if (this.#burnMast(m, dt)) {
        res.mastsDown.push(this.#fell(m, wind && Math.abs(wind.y) > 0.2 ? Math.sign(wind.y) : Math.random() < 0.5 ? 1 : -1, res, true));
        at = m;
      }
    }
    if (at) this.notices.push({ type: 'burnt', x: at.x, y: at.y, ...res });
    if (F.alight || F.burnt) this.#burnMen(dt);
  }

  /**
   * Fire at mast `m`: her canvas catches from a burning square beneath it, and is soon gone; its burning, and a fire at
   * her foot, eat into the mast as shot does. Whether it falls.
   */
  #burnMast(m, dt) {
    const F = this.blaze;
    if (!m.afire && m.cloth > 0.02) {
      let heat = 0;
      for (const c of F.lit) if (Math.abs(c.x - m.x) < 1.6 && Math.abs(c.y) < yardOf(m)) heat += c.v;
      if (heat > 0 && Math.random() < 1 - Math.exp(-FIRE.sail * damped(this.floodFrac) * heat * dt)) m.afire = true;
    }
    if (m.afire) {
      m.cloth = Math.max(0, m.cloth - dt / FIRE.canvas);
      if (!this.awash) m.hp -= FIRE.mastBySail * dt; // the mast of a ship settled is too wet to burn, but not her canvas aloft
      if (m.cloth <= 0) m.afire = false;
    }
    m.hp -= F.cellAt(m.x, 0).v * FIRE.mastByDeck * dt;
    return m.hp <= 0;
  }

  /**
   * Her people and the fire. The fallen lying where it burns are burned. A man whose square catches gets off it if
   * there's sound deck to step onto; hemmed in, or caught on it too long, he goes over the side if he's at it, and is
   * lost in the sea, or else is burned. Neither is ever brought round.
   */
  #burnMen(dt) {
    const F = this.blaze;
    for (const c of this.onDeck()) {
      if (c.gone || c.crossing) continue;
      const q = F.cellAt(c.x, c.y);
      if (!q.lit) {
        c.scorched = 0;
        continue;
      }
      if (!c.alive) {
        if (q.age > FIRE.scorch) c.gone = true;
        continue;
      }
      c.scorched = (c.scorched ?? 0) + dt;
      if (c.scorched < FIRE.scorch && F.wayOff(q)) continue;
      const leaps = q.side && this.plan.dips(q.x);
      this.#kill(c);
      this.casualties.pop(); // no man seen to fall: he's gone
      c.gone = true;
      const out = Math.sign(c.y) || 1;
      this.notices.push({ type: leaps ? 'leapt' : 'burned', man: c, x: c.x, y: c.y, ox: c.x, oy: out * (this.plan.halfWidth(c.x) + 1.4) });
    }
  }

  /**
   * Which part of her deck a man is on, by number: his patch of sound deck, or, out on charred deck where he can only
   * fight the fire, his stretch of it, counted on after the patches. -1 if he's hemmed in by the flames.
   */
  #whereabouts(c) {
    const F = this.blaze;
    const k = F.patchAt(c.x, c.y);
    if (k >= 0) return k;
    const run = F.stretchAt(c.x, c.y);
    return run >= 0 ? F.patches.length + run : -1;
  }

  /** How many of `men` are on each part of her deck, by its number (`#whereabouts`). */
  #within(men) {
    const n = Array(this.blaze.patches.length + this.blaze.stretches.length).fill(0);
    for (const c of men) {
      const k = this.#whereabouts(c);
      if (k >= 0) n[k]++;
    }
    return n;
  }

  /**
   * The posts among `slots` that can be filled, with `reach[k]` men left on each part of her deck: clear of the
   * fire and on a patch of sound deck with a man to spare, or for a firefighter wherever he was told off (`from`); all of them or none, unless `partial`. They're
   * taken from those left.
   */
  #inReach(slots, reach, partial) {
    const left = [...reach];
    const part = (t) => t.from ?? (this.blaze.open(t.x, t.y) ? this.blaze.patchAt(t.x, t.y) : -1);
    const take = slots.filter((t) => {
      const k = part(t);
      return k >= 0 && left[k]-- > 0;
    });
    if (!take.length || (!partial && take.length < slots.length)) return null;
    for (const t of take) reach[part(t)]--;
    return take;
  }

  /**
   * The jobs a fire makes: firefighters, every hand who can get to it (over charred deck too) that the duties above
   * theirs can spare, however small the fire, for it's soon a great one; carpenters to relay charred and scorched squares well clear
   * of it, those under her pumps and wheel first, then any already begun (not when she's `danger`ously full, with leaks
   * to stop); and places clear of it for the idle to wait.
   */
  #fireSlots(alive, slot, addSome, rank, carpentry, danger) {
    const F = this.blaze;
    const men = this.#within(alive);
    if (F.alight && !this.condemned && !this.letBurn) {
      const at = (c) => c.task?.key?.startsWith('ff');
      const taken = new Set(alive.filter(at).map((c) => c.task.key));
      let serial = 0;
      const fresh = () => {
        while (taken.has(`ff${serial}`)) serial++;
        return `ff${serial++}`;
      };
      F.stretches.forEach((_, run) => {
        const lit = F.inThrow(run);
        if (!lit.length) return;
        // The captain last of all: he has the wheel to mind.
        const far = (c) => (c === this.captain ? 1e6 : at(c) ? -1e6 : 0) + Math.min(...lit.map((q) => (q.x - c.x) ** 2 + (q.y - c.y) ** 2));
        const hands = alive.filter((c) => F.stretchAt(c.x, c.y) === run).map((c) => ({ c, d: far(c) })).sort((a, b) => a.d - b.d);
        // Each starts from where he stands; where he goes from there is his own affair (`#bucket`).
        const posts = hands.map(({ c }) => (
          { ...slot(at(c) ? c.task.key : fresh(), 'firefighter', c.x, c.y, null, 'firefighters'), from: this.#whereabouts(c) }));
        addSome(rank('firefighters'), ...posts);
      });
    }
    F.patches.forEach((patch, k) => {
      // Places for the idle: where they'd hang about in any case, if it's clear, then anywhere that is.
      const clear = new Set(patch.clear);
      const spots = [...new Set([...this.plan.idlers.map((p) => F.cellAt(p.x, p.y)).filter((c) => clear.has(c)), ...clear])];
      for (let i = 0; i < men[k] && spots.length; i++) {
        const c = spots[i % spots.length];
        const p = this.plan.spot(c.x, c.y, 0.5);
        addSome(rank('idlers') + 0.7 + i * 1e-4, slot(`cl${c.id}.${Math.floor(i / spots.length)}`, 'idle', p.x, p.y, null, 'idlers'));
      }
    });
    // (Settled, she can fill no further, so there's time to mend her.) Nor is a ship mended that her captain wants burnt.
    if ((danger && !this.awash) || !(this.carpenters ?? !this.condemned)) return;
    const under = new Set(this.pumps.map((o) => F.cellAt(o.x, o.y)));
    // The deck her smashed wheel stands on comes first, or the way in to it, as urgent as the wheel itself; then what's
    // under her pumps, what's charred through (nobody can cross it), and what's only scorched, till her deck is whole.
    // A square begun, or with a man on his way to it, is finished; and a man done with one takes the next nearest him,
    // not one the length of the ship away.
    const wheel = this.plan.wheel && !this.helm.working && F.cellAt(this.helm.x, 0).burnt ? this.helm : null;
    const pressing = (c) => (wheel && c.burnt ? Math.max(0, 20 - Math.hypot(c.x - wheel.x, c.y) * 2) : 0);
    const at = new Set(alive.map((c) => c.task?.target).filter((q) => q?.isDeck));
    const done = alive.filter((c) => c.task?.target?.isDeck && !(c.task.target.char > 0));
    const far = (q) => (done.length ? Math.min(...done.map((c) => Math.hypot(q.x - c.x, q.y - c.y))) : 0);
    const charred = F.worn.filter((c) => !c.near)
      .map((c) => ({ c, worth: pressing(c) + (c.burnt ? 4 : 0) + (c.mend > 0 || at.has(c) ? 2 : 0) + (under.has(c) ? 8 : 0) - far(c) * 0.02 + c.next.filter(([n]) => F.sound(n)).length * 0.002 }))
      .sort((a, b) => b.worth - a.worth);
    const spare = [...men];
    let jobs = 0;
    for (const { c } of charred) {
      // Where a man stands to relay it: beside it, on sound deck clear of the fire, on the patch with most men to send.
      let stand = null;
      for (const [n] of c.next) {
        if (!F.sound(n) || n.near || spare[n.comp] <= 0) continue;
        if (!stand || (n === c.mender ? 1e3 : spare[n.comp]) > (stand === c.mender ? 1e3 : spare[stand.comp])) stand = n;
      }
      c.mender = stand;
      if (!stand) continue;
      spare[stand.comp]--;
      const first = jobs < FIRE.wrights && pressing(c) > 0;
      const job = first ? carpentry('helm') + 0.01 : c.burnt && under.has(c) ? carpentry('pumps') : carpentry('deck');
      addSome(job + jobs * 1e-3, slot(`dk${c.id}`, 'carpenter', stand.x, stand.y, c, 'carpenters'));
      if (++jobs >= FIRE.menders) break;
    }
  }

  /** A hand with no post he can get to: he waits clear of the fire, or, where there's no such place, fights it for his life. */
  #cutOff(c) {
    const F = this.blaze;
    const patch = F.patches[F.patchAt(c.x, c.y)];
    if (F.alight && !patch?.clear.length && !this.condemned && !this.letBurn) {
      c.job = 'firefighter';
      c.task = { key: `cut${c.id}`, job: 'firefighter', x: c.x, y: c.y, target: null, duty: 'firefighters' };
      return;
    }
    const spots = patch?.clear.length ? patch.clear : patch?.cells ?? [];
    const at = spots.length ? spots.reduce((a, q) => ((q.x - c.x) ** 2 + (q.y - c.y) ** 2 < (a.x - c.x) ** 2 + (a.y - c.y) ** 2 ? q : a)) : c;
    c.job = 'idle';
    c.task = { key: `wait${c.id}`, job: 'idle', x: at.x, y: at.y, target: null, duty: 'idlers' };
  }

  /**
   * Where a firefighter goes next (his task's x, y): to the nearest of her side he can reach for a bucket of water, or
   * with a full one to within a throw of the burning square that most wants it. `c.pail`: `{ full, t, well, cell,
   * stand }`. With no way to the water he beats at the nearest flames where he stands.
   */
  #bucket(c) {
    const F = this.blaze;
    const p = (c.pail ??= { full: false, t: 0, well: null, cell: null, stand: null });
    const here = F.cellAt(c.x, c.y);
    const patch = F.stretches[here.run];
    const near = (list, x = c.x, y = c.y) => {
      let best = null;
      let bd = Infinity;
      for (const q of list) {
        const d = (q.x - x) ** 2 + (q.y - y) ** 2 + (q.near ? 6 : 0) + (q.burnt ? 6 : 0);
        if (d < bd) { bd = d; best = q; }
      }
      return best;
    };
    if (!F.alight || !patch) return Object.assign(c.task, { x: c.x, y: c.y });
    if (!p.full) {
      if (!p.well || p.well.lit || p.well.run !== here.run) {
        const sides = patch.cells.filter((q) => q.side && this.plan.dips(q.x));
        p.well = near(sides, p.cell ? (c.x + p.cell.x) / 2 : c.x, p.cell ? (c.y + p.cell.y) / 2 : c.y); // on his way back to the fire, if he was at it
        p.t = 0;
      }
      if (!p.well) return Object.assign(c.task, { x: c.x, y: c.y });
      const at = this.plan.spot(p.well.x, p.well.y * 1.1, 0.6);
      return Object.assign(c.task, { x: at.x, y: at.y });
    }
    if (!p.cell?.lit || !p.stand || p.stand.lit || p.stand.run !== here.run) {
      // How many buckets are already on their way to each square, so no more go to one than will put it out.
      const coming = new Map();
      for (const o of this.crew) if (o !== c && o.job === 'firefighter' && o.pail?.full && o.pail.cell) coming.set(o.pail.cell, (coming.get(o.pail.cell) ?? 0) + 1);
      let best = null;
      let bd = Infinity;
      for (const q of F.inThrow(here.run)) {
        const short = FIRE.throws - q.wet - (coming.get(q) ?? 0);
        const d = Math.hypot(q.x - c.x, q.y - c.y) + (short > 0 ? 0 : 20) + (q.fuel < 0.1 ? 5 : 0) - q.wet * 0.5;
        if (d < bd) { bd = d; best = q; }
      }
      p.cell = best;
      p.stand = null;
      if (!best) return Object.assign(c.task, { x: c.x, y: c.y });
      p.stand = near(patch.cells.filter((q) => Math.hypot(q.x - best.x, q.y - best.y) <= FIRE.reach)) ?? near(patch.cells, best.x, best.y);
      p.t = 0;
    }
    return Object.assign(c.task, { x: p.stand.x, y: p.stand.y });
  }

  /** A firefighter at the side dips his bucket, or by the fire throws it; cut off from the water he beats at the flames beside him. */
  #fightFire(c, work) {
    const F = this.blaze;
    const p = c.pail;
    if (!p || !F.alight) return;
    p.t += work;
    if (!p.full) {
      if (p.well) {
        if (p.t >= FIRE.fill) Object.assign(p, { full: true, t: 0, stand: null });
        return;
      }
      const q = F.cellAt(c.x, c.y).next.map(([n]) => n).find((n) => n.lit);
      if (q && p.t >= FIRE.smother) {
        p.t = 0;
        F.douse(q);
      }
      return;
    }
    const q = p.cell;
    if (!q?.lit || !p.stand) return;
    if (Math.hypot(q.x - c.x, q.y - c.y) > FIRE.reach + 0.6) {
      p.stand = null; // not near enough after all: he looks about him again
      return;
    }
    Object.assign(p, { full: false, t: 0, well: null });
    F.throws.push({ x0: c.x, y0: c.y, x1: q.x, y1: q.y, age: 0 });
    F.douse(q);
  }

  // ------------------------------------------------------------- helpers

  /**
   * The captain's order of duties as it stands while she's about to founder:
   * the helm and the marines where he put them if that's above
   * the pumps, then the pumps and the carpenters (at her wheel, pumps and leaks), then everything else, with the rest of
   * the carpenters' work (`later`) in their old place. A fire waits for the pumps' few hands
   * then: so full of water, she burns slowly, and would sink first.
   */
  #foundering() {
    const pumps = this.duties.indexOf('pumps');
    const fight = this.duties.filter((d, i) => (d === 'helm' || d === 'marines') && i < pumps);
    const saving = this.duties.filter((d) => d === 'pumps' || d === 'carpenters');
    return [...fight, ...saving, ...this.duties.filter((d) => d === 'carpenters' || (!fight.includes(d) && !saving.includes(d))).map((d) => (d === 'carpenters' ? 'later' : d))];
  }

  /** The nearest point to (x, y) on her deck, a little in from her rail. */
  #clampToHull(x, y) {
    const cx = Math.max(this.plan.lines.stern + 0.3, Math.min(this.plan.lines.stem - 1, x));
    const hw = Math.max(0.5, this.plan.halfWidth(cx) - 0.4);
    return { x: cx, y: Math.max(-hw, Math.min(hw, y)) };
  }

  /**
   * A hole in her side, or above the waterline only the scar of a ball's
   * strike (`lodged`: a ball buried in her planking without holing her).
   * (dx, dy) is the way the ball was going, for the splinters it threw.
   */
  #addHole(x, y, leak, below, dx = 0, dy = 0, lodged = false) {
    this.holes.push({ id: holeId++, x, y, leak, start: leak, size: Math.max(0.5, Math.sqrt(Math.max(leak, 0.3)) * 0.8), below, patched: false, dx, dy, lodged });
    if (this.holes.length > 60) {
      const i = this.holes.findIndex((h) => h.leak <= 0); // forget old shot holes above the waterline
      if (i >= 0) this.holes.splice(i, 1);
    }
  }

  /** Kill crew near the segment a-b: certain death close in, flying splinters further out. */
  #killAlong(a, b, r1, p1, r2, p2) {
    let killed = 0;
    for (const c of this.onDeck()) {
      if (!c.alive || c.crossing) continue; // a man crossing between ships is clear of it all
      const d = segDist(c, a, b);
      if ((d < r1 && Math.random() < p1) || (d >= r1 && d < r2 && Math.random() < p2)) {
        this.#kill(c);
        killed++;
      }
    }
    return killed;
  }

  /** Where a surgeon kneels by fallen man `d`: on the inboard side of him, to work on him or shove him to the rail; or, dragging him out of a battery, behind him on his way. */
  #surgeonSpot(d) {
    if (this.plan.fort && (d.care?.drag ?? this.pastSaving(d))) {
      const to = this.#wayLaid(d), far = Math.hypot(to.x - d.x, to.y - d.y) || 1;
      return { x: d.x - ((to.x - d.x) / far) * 0.75, y: d.y - ((to.y - d.y) / far) * 0.75 };
    }
    const out = Math.sign(d.y) || 1;
    return this.plan.spot(d.x, d.y - out * 0.75, 0.4);
  }

  /** The next point on the way of fallen man `d` out of a battery, down the stairs and out by its open back to where he's to be laid: the fallen lie side by side there, either side of the way in. */
  #wayLaid(d) {
    d.laid ??= this.laidOut++;
    const x = this.plan.lines.stern - 1.2, most = Math.max(1, Math.floor((this.plan.halfWidth(this.plan.lines.stern + 0.6) - 2.6) / 1.5));
    const k = d.laid % (2 * most), y = (k % 2 ? 1 : -1) * (2.2 + Math.floor(k / 2) * 1.5);
    const via = this.plan.viaLadder(d.x, d.y, this.plan.lines.stern + 0.6, y);
    return via ?? { x: x - Math.floor(d.laid / (2 * most)) * 1.8, y, there: true };
  }

  /**
   * Is fallen man `d` one her surgeons won't work on: not of the side that has her (a boarder, or one of the
   * people she had before she was taken), or already brought round as often as he can be? One of
   * theirs from another ship is as good as her own, and however full she is there's room for him.
   */
  pastSaving(d) {
    return d.team !== this.mannedBy || d.wounds >= SURGEON.maxWounds;
  }

  /** She's changed hands: whoever her old people were hauling to the rail, or trying to bring round, may be saved by her new ones, if he's theirs. */
  newHands() {
    for (const d of this.onDeck()) if (!d.alive && !d.care?.tried) d.care = null;
  }

  /**
   * A surgeon at the side of fallen man `d`, doing `work` seconds of his
   * work (fewer, if he's wounded himself). One of hers who can still be saved
   * he works on for `SURGEON.reviveTime`, and then either he comes round or
   * he's past help. Anyone past help, or not one of hers, he shoves along the
   * deck to the rail and over the side; or, from a battery, out by its open back, to be laid on the ground there.
   */
  #tend(c, d, work) {
    if (!d || d.alive || d.gone) return;
    const care = d.care ?? (d.care = { t: 0, drag: this.pastSaving(d) });
    if (!care.drag) {
      care.t += work;
      if (care.t < SURGEON.reviveTime) return;
      if (Math.random() < SURGEON.reviveChance * this.boon('revive')) {
        this.#revive(d);
        c.revived++;
        return;
      }
      care.drag = care.tried = true;
      return;
    }
    if (this.plan.fort) {
      const to = this.#wayLaid(d);
      const far = Math.hypot(to.x - d.x, to.y - d.y), step = Math.min(far, CREW.runSpeed * SURGEON.dragSpeed * work);
      if (far > 1e-6) {
        d.x += ((to.x - d.x) / far) * step;
        d.y += ((to.y - d.y) / far) * step;
      }
      const p = this.#surgeonSpot(d);
      c.x = c.task.x = p.x;
      c.y = c.task.y = p.y;
      if (!to.there || far - step > 1e-6) return;
      d.gone = true;
      d.care = null;
      this.notices.push({ type: 'overboard', man: d, x: d.x, y: d.y });
      return;
    }
    // Shoving him athwartships to her side, following him on.
    const out = Math.sign(d.y) || 1;
    const edge = this.plan.halfWidth(d.x) - 0.9;
    d.y += out * Math.min(CREW.runSpeed * SURGEON.dragSpeed * work, Math.max(0, edge - Math.abs(d.y)));
    const p = this.#surgeonSpot(d);
    c.x = c.task.x = p.x;
    c.y = c.task.y = p.y;
    if (Math.abs(d.y) < edge - 1e-6) return;
    // Over he goes.
    d.gone = true;
    d.care = null;
    this.notices.push({ type: 'overboard', man: d, x: d.x, y: out * (this.plan.halfWidth(d.x) + 1.2) });
  }

  /**
   * The battle over, the surgeons have time for every man still lying on her deck, of either side: each has the chance
   * they'd have given him in the fight, unless one of them has tried already or he's past saving. Those gone over the
   * side, or down with a ship, are gone for good. `holder`: the side that has her, whose prisoners the other's are.
   */
  tendFallen(holder) {
    const said = this.notices.length;
    for (const d of this.onDeck()) {
      if (d.alive || d.gone || d.wounds >= SURGEON.maxWounds || (d.care?.drag && !this.pastSaving(d))) continue;
      if (Math.random() >= SURGEON.reviveChance * this.boon('revive')) continue;
      this.#revive(d);
      d.prisoner = !!holder && d.team !== holder;
    }
    this.notices.length = said; // (the battle's over: the report tells it)
  }

  /**
   * Where her bailers stand, as many as she has men: along both rails, just
   * inboard, `BAIL.spacing` apart, then in rows further in toward her middle
   * line, the places nearest her waist and her rails first. Each place is the
   * target of the man bailing at it (`bail`).
   */
  #bailSpots() {
    if (this.bailAt) return this.bailAt;
    const L = this.plan.lines;
    const mid = (L.stern + L.stem) / 2;
    const out = [];
    for (let x = L.stern + 2; x <= L.stem - 3; x += BAIL.spacing) {
      const hw = this.plan.halfWidth(x);
      for (let row = 0, inboard = BAIL.inboard; hw - inboard >= 0.4 || row === 0; row++, inboard += BAIL.spacing) {
        for (const side of [-1, 1]) out.push({ bail: true, x, y: side * Math.max(0.4, hw - inboard), d: Math.abs(x - mid) + row * 4 });
      }
    }
    out.sort((p, q) => p.d - q.d);
    return (this.bailAt = out);
  }

  /** Where swabber `k` stands to cut away fallen mast `m`: along her rail on the side it fell, about its stump. */
  #cutterSpot(m, k) {
    const x = m.x + (k - (CUT_AWAY.crew - 1) / 2) * 1.1;
    const side = m.fallSide || 1;
    return this.#clampToHull(x, side * (this.plan.halfWidth(x) - 0.9));
  }

  /** What she'll want replaced after a battle, by number: the guns she can't use, wherever they are, and the masts shot away, jury rigged or not. */
  get hurts() {
    return { guns: this.guns.filter((g) => !g.working).map((g) => g.id), masts: this.masts.filter((m) => !m.up || m.jury).map((m) => m.id) };
  }

  /** Begin a battle with what the last one did (`hurts`) not made good: those guns gone from her deck, and jury rigs for those masts. Or `bare`: every mast out of her, and nobody in any haste to step others while she's `laidUp` at her moorings in her own side's hands; whoever takes her must rig what they can. */
  comeHurt({ guns, masts }, bare = false) {
    for (const g of this.guns) {
      if (!guns.includes(g.id)) continue;
      Object.assign(g, { working: false, over: true });
      this.overboard++;
    }
    for (const m of this.masts) if (masts.includes(m.id)) Object.assign(m, { jury: true, raising: 1 });
    if (bare) {
      for (const m of this.masts) Object.assign(m, { up: false, bare: true, hp: 0, cloth: 0 });
      this.laidUp = true;
    }
  }

  /**
   * A swabber's axe at fallen mast `m`, `work` seconds of a whole man's; cut
   * through, the wreck goes over the side, and its weight with it.
   */
  #cutAway(m, work) {
    if (m.up || m.cut) return;
    m.cutting = Math.min(1, m.cutting + work / m.cutWork);
    if (m.cutting < 1) return;
    m.cut = true;
    this.overboard++;
    const side = m.fallSide || 1;
    this.notices.push({ type: 'cutAway', mast: m, x: m.x + 2, y: side * (this.plan.halfWidth(m.x) + 2.5) });
  }

  /** Where rigger `k` stands to step a jury mast in place of mast `m`: about her stump, three either side of it. */
  #juryRiggerSpot(m, k) {
    const half = Math.ceil(JURY.crew / 2);
    const side = k < half ? -1 : 1;
    const x = m.x + ((k % half) - (half - 1) / 2) * 1.1;
    return this.#clampToHull(x, side * 1.3);
  }

  /**
   * A rigger's work at the stump of fallen mast `m`, `work` seconds of a whole
   * man's; done, the jury mast stands, fresh canvas bent to her shorter yards,
   * and the wreck alongside has gone into her.
   */
  #raise(m, work) {
    if (m.up || m.jury) return;
    m.raising = Math.min(1, m.raising + work / m.raiseWork);
    if (m.raising < 1) return;
    Object.assign(m, { up: true, jury: true, hp: 1, cloth: 1, charred: false, bare: false });
    this.notices.push({ type: 'jury', mast: m, x: m.x, y: 0 });
  }

  /**
   * Where swabber `k` of a gun's two stands to shove it, the gun at `p`
   * (`heaveAt`): just inboard of her, one either side of her breech.
   */
  #swabberSpot(g, p, k) {
    const off = (k - (HEAVE.crew - 1) / 2) * 1.1;
    return this.#clampToHull(p.x + off, p.y - p.out * HEAVE.behind);
  }

  /**
   * A swabber's shove at her gun, `work` seconds of a whole man's: each man
   * moves her his share, and they follow her out to her rail. Run out clear,
   * she drops into the sea.
   */
  #shove(c, t, work) {
    const g = t.target;
    if (!g?.heave) return;
    const secs = HEAVE.time * (g.w.mass / GUN_WEIGHTS.medium.mass) * HEAVE.crew;
    g.heave.f = Math.min(1, g.heave.f + work / secs);
    const p = this.heaveAt(g);
    const at = this.#swabberSpot(g, p, +t.key.split('.')[1]);
    c.x = t.x = at.x;
    c.y = t.y = at.y;
    if (g.heave.f < 1) return;
    // Over she goes.
    g.heave = null;
    g.over = true;
    this.overboard++;
    this.notices.push({ type: 'heaved', gun: g, x: p.x, y: p.out * (this.plan.halfWidth(p.x) + 1.2) });
  }

  /** A fallen man comes round, and gets up a wound the worse: first a wooden leg, then an arm gone as well. */
  #revive(d) {
    d.alive = true;
    d.wounds++;
    d.care = null;
    d.task = null;
    d.job = 'idle';
    d.atPost = false;
    d.nudge = null;
    d.deadFor = 0;
    d.musket = 0;
    d.firedAge = Infinity;
    if (d === this.captain) this.captainMourned = false; // he takes the wheel again, and his next fall is news again
    this.notices.push({ type: 'revived', man: d, x: d.x, y: d.y, wounds: d.wounds });
  }

  #kill(c) {
    if (this.blame) for (const k of this.blame) if (k.team !== c.team) k.kills++;
    c.alive = false;
    c.falls++;
    c.care = null;
    c.laid = null;
    c.crossing = null;
    c.task = null;
    c.goal = null;
    c.fight = null;
    c.deadFor = 0;
    c.fallAng = rand(0, Math.PI * 2);
    this.casualties.push({ x: c.x, y: c.y, age: 0 });
  }

  #wreckPumpsAlong(a, b, r, p) {
    let lost = 0;
    for (const pump of this.pumps) {
      if (!pump.working) continue;
      if (segDist(pump, a, b) < r && Math.random() < p) {
        pump.working = false;
        pump.crew = 0;
        pump.repair = 0;
        lost++;
      }
    }
    return lost;
  }

  /** Smash her wheel, if the ball goes by it: whether it did. */
  #wreckHelmAlong(a, b, r, p) {
    if (!this.plan.wheel || !this.helm.working || segDist(this.helm, a, b) >= r || Math.random() >= p) return false;
    Object.assign(this.helm, { working: false, repair: 0, hand: null });
    return true;
  }

  /** Wreck a battery's shot furnace, if the ball goes by one: whether it did. The balls in it are lost. */
  #wreckFurnaceAlong(a, b, r, p) {
    const hit = this.furnaces.filter((f) => f.working && segDist(f, a, b) < r && Math.random() < p);
    for (const f of hit) Object.assign(f, { working: false, repair: 0, balls: [] });
    return hit.length > 0;
  }

  #dismountAlong(a, b, r, p) {
    let lost = 0;
    for (const g of this.guns) {
      if (!g.working) continue;
      if (segDist(g, a, b) < r && Math.random() < p) {
        g.working = false;
        g.loaded = null;
        g.progress = 0;
        lost++;
      }
    }
    return lost;
  }

  /** Bring a mast down over the side, crushing anyone in the way. */
  #fell(m, side, res, burnt = false) {
    m.up = false;
    m.cloth = 0;
    m.hp = 0;
    m.charred = burnt || m.afire; // no canvas left on her to hang over the side, and her spars black
    m.afire = false;
    m.fallSide = side;
    const tip = { x: m.x + 2, y: side * this.plan.fallReach };
    res.killed += this.#killAlong(m, tip, 1.0, 0.7, 1.0, 0);
    return m.name;
  }
}
