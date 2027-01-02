// Game-logic state of a single ship. Rendering lives in shipView.js.

import { ANCHOR, SHIP, GUNS, BOW, facingOf, arcOf, nearestOf, MORTAR, CREW, MUSKET, TURN_TIME, AMMO, GRAPPLE, FLEET, SCORE, RAM, GROUND, TOUCH } from './config.js';
import { commandFromUV, holdSpeedU, speedAt, speedCap, steerFactor, followTurn, pathPose, pivots, windKept } from './movement.js';
import { NO_SKILLS, Shipboard } from './shipboard.js';
import { handled, lightened } from './shipyard.js';
import { toLocal } from './hitbox.js';
import { nameCrew } from './names.js';
import { reachOf, tooSteep } from './bluffs.js';
import { wrapAngle } from './util.js';
import { carried, easeTow } from './tow.js';

// Settled on the bottom, she weighs as the land does against any hull: past giving (`giveTo`, `shareMomentum`).
const SETTLED_MASS = 1e6;

let nextId = 1;

export class Ship {
  /**
   * `crew` is the hands she sails with; `idBase` numbers them (each ship of a
   * fleet her own hundred, so no two men of a side share a number or a face).
   */
  constructor({ name, team, x, y, heading, stats = SHIP, crew = CREW.count, idBase = 0 }) {
    this.id = nextId++;
    this.name = name;
    this.size = stats.size ?? 1; // her bulk against a frigate's (SHIP.size)
    this.team = team; // 'player' | 'enemy' | 'neutral': who commands her now (her captor's, once she sails as his prize)
    this.guise = false; // a neutral whose crew have come over to a side, and who hasn't shown it yet: she still passes for one
    this.shown = false; // set as her people do something hostile: her guise ends that step (`Boarding.unmask`)
    this.inspired = false; // whether Nelson's been among her people (`inspire`)
    this.owes = null;      // another ship's people aboard her, to be sent back at the alarm: { to, n } (`planTransfers`)
    this.watch = null;     // the lookout she keeps with her consorts, in a battle where they don't know at first that he's there (`errand.js`)...
    this.errand = null;    // ...and what she's about till they do
    this.wary = new Set(); // as a neutral, the sides that have done her harm: she runs from them
    this.origin = team; // the squadron she sailed with, whoever has her now
    this.stats = stats;
    this.sailedBy = NO_SKILLS; // what her captain was good at when her stats were last worked out (`Shipboard.skills`)
    this.built = stats; // her stats as she was built, before any of her guns went over the side (`lighten`)
    this.lightenedBy = 0; // guns over the side her stats allow for
    this.x = x;
    this.y = y;
    this.heading = heading;
    this.alive = true;     // false once she founders or strikes her colours
    this.sinking = false;
    this.struck = false;   // surrendered: too few crew left to fight her, or taken by boarders
    this.captured = false; // taken by boarders: her people are prisoners
    this.escaped = false;  // got clear away off the edge of the map: out of the battle
    this.awaited = false;  // not come yet (`await`)
    this.packed = 1;       // how many times as hard as her own powder would she blows up: more only in a fireship, crammed with it
    this.exploded = false; // blown up: nothing left of her
    this.scuttled = false; // going down, or put on the bottom, by her own captain's order
    this.capturedBy = null;
    this.prize = null;     // once taken: 'sail' (kept as a prize) or 'scuttle'
    this.sinkTime = 0;     // seconds of simulation since sinking began
    this.foe = null;       // the nearest enemy ship, so the crew know which guns to load first
    this.foes = null;      // every enemy ship still fighting, nearest first (set by Combat each step)
    // Which shot the crews load into each battery (a ship of the line's bow chasers fire round shot only; a hull
    // whose guns are all in her bow loads them with any; a mortar throws only shells, and a battery with a furnace begins with its shot heated). Guns, crew, water and masts live on the deck plan.
    this.ammo = { port: 'round', starboard: 'round' };
    if (stats.plan?.splay && stats.plan.furnaces.length) this.ammo.port = this.ammo.starboard = 'hot';
    if (stats.plan?.bowGuns?.length) this.ammo[BOW] = stats.plan.mortar ? 'shell' : stats.plan.furnaces.length ? 'hot' : 'round';
    /** Her guns are all in her bow (a galley or gunboat): both shot buttons choose theirs, as one. */
    this.bowOnly = !!stats.plan && !stats.plan.guns.length && stats.plan.bowGuns.length > 0;
    this.board = new Shipboard(this.ammo, crew, idBase, stats.plan, stats.gunWeight, stats.standardCrew);
    this.spiked = false; // a battery whose guns those who took it have spiked (`spike`): theirs, but only walls
    this.grounds = null; // the land a battery stands on (`stand`)
    this.posts = null; // ...and every battery of the battle, this one too (`walk`, afoot.js)
    this.moor = null; // where a battery was built (`fort`): nothing shifts it
    this.silent = null; // a battery with its last gun gone: seconds since, while its people get away (`Combat.#silence`)
    if (this.dogged) Object.assign(this.board, { dogged: true, strikeAt: 0 });
    // Neutrals never strike for want of hands (nobody is fighting them), only when there's nobody left.
    this.fightsTo = this.board.strikeAt; // the hands she'd strike at as a ship of either side
    if (this.neutral) this.board.strikeAt = 0;
    // His ship and her colours, wherever he is.
    for (const c of this.board.crew) {
      c.team = team;
      c.home = this;
    }
    this.board.team = team;
    nameCrew(this.board.crew, team);

    this.speed = stats.startSpeed; // actual current speed
    this.turnRate = 0;
    this.command = commandFromUV(holdSpeedU(this), 0, this);
    this.active = null;   // command being executed this turn
    this.turnTime = 0;
    this.impact = 1;      // speed multiplier after a collision this turn
    this.push = { x: 0, y: 0 }; // sideways shove from a collision, decays
    this.drawn = 0;       // way along her keel a tow line has given her, or cost her (tow.js), units / second...
    this.slew = 0;        // ...and how fast it's swinging her, radians / second
    // Standing orders, given while her captain plans and acted on when she sails; they stand
    // until changed. "Fire as she bears" (one order, kept for each battery), grapple the enemy
    // when she's in reach, and board her. Board starts off: grappled, her hands stand to repel
    // boarders on her own deck until her captain gives the order to go over. Surrender (strike her
    // colours: to the enemy alongside or aboard, else to whoever comes to take her) is given for one
    // turn only (`tow`, a consort to throw a line to instead of grappling an enemy, stands with the rest), and so are transfers (`{ to, n }`: send n hands to another ship) and guns to heave over the side
    // (`heave`, their numbers), set going as she sails. `anchor` (let go her anchors, and lie to them till it's off) stands.
    this.orders = { port: true, starboard: true, grapple: false, board: false, surrender: false, scuttle: false, burn: false, grappleTo: null, sparing: false, tow: null, target: null, anchor: false, transfers: [], heave: [] };
    this.activeOrders = { port: false, starboard: false, grapple: false, board: false, surrender: false, scuttle: false, burn: false, grappleTo: null, sparing: false, tow: null, target: null, anchor: false, transfers: [], heave: [] };
    // Her boats (`BOATS`): those stowed aboard her, ready to be launched, and those she's lost, in this battle or before it.
    this.boats = this.stats.boats ?? 0;
    this.boatsLost = 0;
    this.tied = false; // on a tow line to a consort (`Combat.#tow`)
    this.anchored = false; // sailing under orders to lie at anchor (`orders.anchor`)...
    this.anchorTold = false; // (what the last `anchor` event said)
    this.atAnchor = false; // ...and, her way off her, with one down at her bow and one at her stern (`ANCHOR`)
    this.contacts = new Map(); // ship id -> seconds of contact memory left
    // Grappled to the enemy: the lashing (boarding.js), whose speed both ships come to sail at.
    this.lash = null;
    this.group = null;   // every ship she's grappled among, herself included, or null alone (`Boarding.#gather`)
    this.pressed = 0;    // seconds her side in it has been too few against the enemy's hands (MELEE.waver)
    this.lashWay = null; // lashed: the most way she can still make, falling steadily to nothing (GRAPPLE.brake)
    // On the bottom (`Combat.#ground`): `{ over, share, bottom, ahead, x, y, lx, ly }`: how far she's driven
    // below it at the worst place and where, how far along her keel (`share`, how slowly she works off), and
    // whether the water deepens ahead; null afloat. And the most way she can still make, falling as she's held (`GROUND.brake`).
    this.ground = null;
    this.groundWay = null;
    this.resting = false; // settled on the bottom (`Combat.#founders`), until pumped down to `GROUND.refloat` of her hold
    this.ownSpeed = this.speed; // the speed her own sails and helm would give her
    // What her officers see of a boarding (boarding.js): where to throw the
    // irons, muster the boarding party, or stand to repel boarders.
    this.melee = {};
    // Her admiral's standing order leaving her to her captain's discretion (he sails and fights her himself): the
    // computer plans her each turn, as it does the enemy's, once her admiral has given his own orders.
    this.robot = false;
    this.ally = false;   // an ally's, a battery or a ship, on her side but under its own officers: never her admiral's to command, nor any part of his strength
    this.wind = null; // where the battle's wind blows from (radians), or null in a calm: it slows her into it
    this.inLine = false; // in a fleet: keeping her station in the line, rather than lining up
    this.pressing = false; // lining up in a fleet: crowding on sail to take her station (FLEET.press)
    this.along = 0;      // units sailed this turn, along the track she keeps to in a line
  }

  /**
   * The side she fights for now: her own while she fights, her captor's once
   * she's carried by boarders, nobody's (null) while she goes down or once
   * she has struck with no enemy to take her, or once she has got clear away.
   */
  get side() {
    if (this.sinking || this.escaped) return null;
    if (this.alive) return this.team;
    return this.captured && this.capturedBy ? this.capturedBy.team : null;
  }

  /** Neither side's: she fights nobody, and gives herself up to the first man of either side who boards her. */
  get neutral() {
    return this.team === 'neutral';
  }

  /** Whether she passes for a neutral: she is one, or her crew have come over and not shown it by a hostile act (`guise`). */
  get seemsNeutral() {
    return this.neutral || this.guise;
  }

  /**
   * Whether her captain takes `o` for an enemy, to be fought wherever she's met: another side's, and showing it. One who
   * passes for a neutral is let alone unless he has marked her himself; and a neutral takes nobody for one.
   */
  knowsFoe(o) {
    if (o.spiked && !o.board.crewAlive) return false; // an empty battery that can never fire again is nobody's enemy
    if (this.unaware && !o.ally) return false;
    return o.side !== this.side && !this.neutral && (!o.seemsNeutral || this.activeOrders.target === o);
  }

  /** Whether she and her consorts are still about their own business, not knowing there's an enemy near (`errand.js`). */
  get unaware() {
    return !!this.watch && !this.watch.warned && this.team === this.origin && this.side === this.team;
  }

  /** `by` has done her harm: a neutral keeps away from his side from now on. */
  alarm(by) {
    if (this.neutral && by?.side && by.side !== this.side) this.wary.add(by.side);
  }

  /**
   * A neutral's crew throw in their lot with `team`: she's his ship from now on, her own people working her, her guns
   * silent till he says otherwise. She still looks what she was (`guise`), until she does something hostile.
   */
  comeOver(team) {
    for (const c of this.board.crew) c.team = team;
    this.commission(team);
    Object.assign(this.orders, { port: false, starboard: false });
    this.guise = true;
    this.pressed = 0;
    // However few they are, they don't haul down their new colours at once.
    this.board.strikeAt = Math.max(0, Math.min(this.fightsTo, this.board.crewAlive - 1));
  }

  /** A rowing boat: her people never strike, but fight on to the last man (`dogged` on her hull). */
  get dogged() {
    return !!this.stats.hull?.dogged;
  }

  /** A gun battery, not a ship: it never moves, floats or sinks (`FORT`). */
  get fort() {
    return !!this.stats.fort;
  }

  /** How high the ground under a battery stands (`RAISED`); 0 for any ship, or a battery on the low ground or in the sea. */
  get stand() {
    if (!this.grounds || !this.fort) return 0;
    const k = this.stood;
    if (k && k.x === this.x && k.y === this.y && k.on === this.grounds) return k.h;
    const h = this.grounds.rise(this.x, this.y);
    this.stood = { x: this.x, y: this.y, on: this.grounds, h, stone: this.grounds.fortAt?.(this.x, this.y)?.of ?? null };
    return h;
  }

  /** The stone of the fort a battery is the front of (`Plinth`), a ramp of the palette, or null: only for the look of it. */
  get stone() {
    this.stand; // (worked out with it)
    return this.fort ? this.stood?.stone ?? null : null;
  }

  /** Whether she'll fight on however few are left: a rowing boat with one of her people, or a man of her side's in her, alive and free. */
  get unyielding() {
    return this.dogged && this.alive && (this.board.crewAlive > 0 || this.board.onDeck().some((c) => c.alive && c.team === this.team));
  }

  /**
   * Struck to nobody, and still afloat: her people are out of the fight, but
   * keep her pumped, plugged and mended and tend their wounded, until someone
   * comes to take possession of her.
   */
  get surrendered() {
    return this.struck && !this.captured && !this.sinking;
  }

  /**
   * What she is worth to the side that holds her, her men apart: each gun
   * still mounted, her hull as dry as she is and the canvas she has left,
   * those two by her size. Nothing while she goes down or lies struck to nobody.
   */
  get worth() {
    if (!this.side) return 0;
    if (this.fort) return (SCORE.gun + (this.size * SCORE.hull) / this.board.guns.length) * this.board.workingGuns; // a battery is only its guns
    return SCORE.gun * this.board.workingGuns + this.size * (SCORE.hull * (1 - Math.min(1, this.floodFrac)) + SCORE.sails * this.sailFrac);
  }

  /**
   * With guns heaved over the side or fallen masts cut away she's lighter:
   * her stats are her build's, less their weight (shipyard.js, `lightened`). From her next turn's plan
   * she gathers way and comes round the quicker.
   */
  #lighten() {
    this.lightenedBy = this.board.overboard;
    this.sailedBy = this.board.skills;
    const b = this.board, trim = lightened(this.built, b.guns.filter((g) => g.over), b.masts.filter((m) => m.cut));
    const pace = this.inspired ? TOUCH.pace : 1;
    this.stats = handled(trim, b.boon('sail') * pace, b.boon('oar') * pace, b.boon('turn'));
  }

  /** Nelson has been among her people (`TOUCH`): she's the faster, and they the fiercer, for the rest of the battle. */
  inspire() {
    this.inspired = true;
    this.#lighten();
  }

  /** She sails as whoever has her can make her (`SKILLS`): asked at the end of every step, so with her captain down what he was good at is gone from her that instant, and before her next move is planned. */
  underCaptain() {
    if (this.board.skills !== this.sailedBy) this.#lighten();
  }

  /** What she'd want a yard for after a battle: guns and masts (`Shipboard.hurts`), and how many of her `boats` are gone. */
  get hurts() {
    return { ...this.board.hurts, boats: this.boatsLost };
  }

  /** Begin a battle with the last one's damage still in her (`Shipboard.comeHurt`), and trim her for the guns she hasn't got. */
  comeHurt(hurts, bare = false) {
    this.board.comeHurt(hurts, bare);
    this.boatsLost = Math.min(this.stats.boats ?? 0, hurts.boats ?? 0);
    this.boats = (this.stats.boats ?? 0) - this.boatsLost;
    this.#lighten();
  }

  /** How many hands she sailed with. */
  get complement() {
    return this.board.complement;
  }

  /** Her form and deck plan (deckPlan.js): her length, beam, lines, and where everything aboard her stands. */
  get plan() {
    return this.board.plan;
  }

  get pose() {
    const at = { x: this.x, y: this.y, heading: this.heading, plan: this.board.plan };
    if (this.fort) at.stand = this.stand;
    return at;
  }

  get forward() {
    return { x: Math.cos(this.heading), y: Math.sin(this.heading) };
  }

  /** Which way a battery's guns point, in the world: out of her side, or for her bow guns along her keel. */
  sideNormal(side) {
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    if (side === BOW) return { x: c, y: s };
    if (this.plan.splay) {
      const a = this.heading + facingOf(side, this.plan);
      return { x: Math.cos(a), y: Math.sin(a) };
    }
    return side === 'starboard' ? { x: -s, y: c } : { x: s, y: -c };
  }

  /** The battery whose shot a side's shot button chooses: that broadside's, or on a ship whose guns are all in her bow, theirs. */
  shotBattery(side) {
    return this.bowOnly ? BOW : side;
  }

  /** Whether a battery is ordered to fire as she bears (`orders`, by default those she sails under): her bow guns fire whenever either broadside may. */
  ordered(side, orders = this.activeOrders) {
    return side === BOW ? !!(orders.port || orders.starboard) : !!orders[side];
  }

  get sailFrac() {
    return this.board.sailFrac;
  }

  /** Turning power left in her canvas (see MASTS.steer). */
  get steerFrac() {
    return this.board.steerFrac;
  }

  get dismasted() {
    return this.sailFrac <= 0.001;
  }

  /** How full the hold is: 1 = foundering. */
  get floodFrac() {
    return this.board.floodFrac;
  }

  /**
   * Her weight in the water against a frigate's as built (`SHIPYARD`): lighter for every gun or mast gone over the
   * side. Settled on the bottom she never gives to another hull, as the land doesn't; nor does a battery.
   */
  get mass() {
    return this.settled || this.fort ? SETTLED_MASS : this.stats.mass ?? 1;
  }

  /** Whether she's a battery blown up: its ruin still stands, and no ship can sail through it. */
  get ruin() {
    return this.exploded && this.fort;
  }

  /** Whether there's nothing of her left at the surface for another hull to touch. */
  get under() {
    return this.sinkTime > 2 && !this.ruin;
  }

  /**
   * Her hold full where the water is too shallow to take her: she lies on the bottom instead of sinking (`ground`,
   * from `Combat.#ground`), and floats again once she's pumped out.
   */
  get settled() {
    return !!this.ground && this.#sunken;
  }

  /**
   * Her hold full, or settled and not yet pumped down to `GROUND.refloat` of it: down as far as she'll go. The margin
   * keeps a settled ship from floating off and settling again each time her pumps gain a bucket on her leaks.
   */
  get #sunken() {
    const hold = this.plan.hold;
    return this.board.water >= hold - 1e-6 || (this.resting && this.board.water >= hold * GROUND.refloat);
  }

  /**
   * How deep she lies, in the chart's depth (`DRAUGHT`): her class's, whatever she carries and however full her hold,
   * so her class's line of the bank is where she grounds, and where she settles instead of sinking (`Combat.#founders`).
   */
  get draught() {
    return this.stats.draught ?? SHIP.draught;
  }

  /**
   * Whether she'll answer her helm in the turn being planned: not with her wheel smashed as she plans it. Even if her
   * carpenter mends it before the turn is out, she runs straight on till the next, as her plotted course shows.
   */
  get steers() {
    return !this.board.plan.wheel || this.board.helm.working;
  }

  /**
   * How freely she works off the bottom she's on (`GROUND`): 1 less how far onto it she's driven, never below `GROUND.least`, freer on oars, which back water and push off; none settled on it.
   */
  get freedom() {
    const g = this.ground;
    if (!g) return 1;
    if (this.settled) return 0;
    return Math.min(1, Math.max(GROUND.least[g.bottom], 1 - g.share) * (pivots(this) ? GROUND.oars : 1));
  }

  /**
   * On the bottom (`ground`, from `Combat.#ground`): any touch of it brings her up short (`GROUND.brake`), and there she
   * lies; ordered to make sail with deeper water ahead of her she works off at a crawl (`GROUND.creep`, by her `freedom`).
   * The speed she can make.
   */
  #onBottom(v, dt) {
    const g = this.ground;
    if (!g) {
      if (this.groundWay === null) return v;
      // Off it again, she gathers way afresh from what little it left her.
      this.groundWay += (this.stats.accel / TURN_TIME) * dt;
      if (this.groundWay < v) return this.groundWay;
      this.groundWay = null;
      return v;
    }
    if (this.settled) return (this.groundWay = 0);
    this.groundWay = Math.max(0, Math.min(this.groundWay ?? this.speed, this.speed) - GROUND.brake[g.bottom] * dt);
    // Working off: only with deeper water ahead of her stem, so she never creeps further on.
    // Struck, there's nobody to order it: she lies where she is.
    const creep = g.ahead && this.alive ? GROUND.creep * this.freedom : 0;
    this.groundWay = Math.max(this.groundWay, Math.min(v, creep));
    return Math.min(v, this.groundWay);
  }

  /**
   * How readily she gives to another hull bearing on her (a blow, a line, a ram's lock), against how two equal
   * ships give: exactly 1 between equals, nearly 2 for a gunboat against a ship of the line, a fraction for the
   * ship of the line. Twice the other's share of their weight together.
   */
  giveTo(other) {
    return (2 * other.mass) / (this.mass + other.mass);
  }

  /** Whether something holds her where she is: the bottom, or her own anchors. */
  get held() {
    return !!this.ground || this.atAnchor;
  }

  /** Her weight against anything that would shift her bodily: her mass, but on the bottom (`GROUND.hold`) or at anchor she's held as if far heavier. */
  get footing() {
    return this.ground ? this.mass * GROUND.hold : this.atAnchor ? this.mass * ANCHOR.hold : this.mass;
  }

  /** Lie at anchor from the start, as if she'd been there all night. */
  lieAtAnchor() {
    this.orders.anchor = this.anchored = this.atAnchor = this.anchorTold = true;
    this.speed = this.ownSpeed = 0;
  }

  /** As `giveTo`, for how far another hull's blow, line or shove moves her, rather than the harm it does. */
  yieldTo(other) {
    return (2 * other.footing) / (this.footing + other.footing);
  }

  get crewFrac() {
    return this.board.crewAlive / this.complement;
  }

  /** Her oars' pull now against the rowers she was built for, 0-1 (none, for a ship without oars). */
  get rowFrac() {
    const n = this.stats.rowers ?? 0;
    return n ? Math.min(1, this.board.rowing / n) : 0;
  }

  /**
   * Top speed with the sails, oars, water and hands she has now. Short of hands she can't set all her canvas;
   * her oars answer for themselves (`rowFrac` counts the men at them).
   */
  get topSpeed() {
    return this.topSpeedAt(null);
  }

  /**
   * Her top speed heading `heading` against the battle's wind (`this.wind`, where it blows from, or null for
   * none): the wind takes its share off her sail only (`windKept`), never her oars. Null, as on any heading in a calm.
   */
  topSpeedAt(heading) {
    const hands = Math.min(1, this.board.crewAlive / this.board.sailHands);
    const short = CREW.shortHandedSpeed + (1 - CREW.shortHandedSpeed) * hands;
    const flood = 1 - this.stats.floodSpeedLoss * this.floodFrac;
    const kept = heading == null ? 1 : windKept(this.stats, this.wind, heading);
    if (this.stats.oarSpeed) return speedCap(this.sailFrac, this.stats, this.rowFrac, short * kept) * flood;
    const top = speedCap(this.sailFrac, this.stats) * flood * short;
    return kept === 1 ? top : top * kept;
  }

  /**
   * Her way through the water: along her heading at her speed, or, lashed to
   * the other ship, coming to the way the two make together as the irons take hold.
   */
  get velocity() {
    return this.#way(this.heading);
  }

  #way(heading) {
    let x = Math.cos(heading) * (this.speed + this.drawn);
    let y = Math.sin(heading) * (this.speed + this.drawn);
    const g = this.lash?.grip ?? 0;
    if (g > 0) {
      x += (this.lash.vel.x - x) * g;
      y += (this.lash.vel.y - y) * g;
    }
    return { x, y };
  }

  /** Seconds into the coming turn at which `side` will have a gun ready (Infinity if not this turn). */
  readyAt(side) {
    return this.board.readyAt(side);
  }

  /** Seconds until `side` has a gun ready (Infinity if nobody is loading it). */
  readyIn(side) {
    return this.board.readyIn(side);
  }

  /** Loaded share of a side's guns. */
  reloadFraction(side) {
    return this.board.reloadFraction(side);
  }

  /** Which side the enemy is on. */
  #facing() {
    if (!this.foe || !this.foe.alive || !this.knowsFoe(this.foe)) return null;
    return toLocal(this, this.foe.x, this.foe.y).y >= 0 ? 'starboard' : 'port';
  }

  /**
   * The rail her marksmen line: the one facing the enemy, once his hull is within musket shot or nearly
   * (`MUSKET.standTo`). Further off there's nobody to fire at, and her hands have other work.
   */
  #musketRail() {
    const side = this.#facing();
    if (!side) return null;
    const gap = Math.hypot(this.foe.x - this.x, this.foe.y - this.y) - (this.plan.length + this.foe.plan.length) / 2;
    return gap <= MUSKET.range * MUSKET.standTo ? side : null;
  }

  /**
   * Which batteries could bear on the enemy soon, so their guns are manned
   * first: those whose arc the enemy could come into, and within whose range,
   * inside GUNS.activeHorizon, with her turning as hard as she can and him
   * going anywhere at the speed he has. It errs on the side of manning a gun,
   * so with him near, both may: `lead` is then the one he bears on now, or
   * nearest to, which is manned first.
   */
  #activeSides() {
    const out = { port: false, starboard: false, bow: false, lead: null };
    let best = Infinity;
    // In a fleet action any enemy ship may come to bear; in a duel there's only the one.
    for (const foe of this.foes ?? [this.foe]) {
      if (!foe || !foe.alive || !this.knowsFoe(foe)) continue;
      const l = toLocal(this, foe.x, foe.y);
      const d = Math.hypot(l.x, l.y) || 1e-6;
      const h = GUNS.activeHorizon;
      const closing = (this.speed + foe.speed) * h;
      const swing = (this.stats.turnAtMinSpeed / TURN_TIME) * h + Math.min(Math.PI, closing / d) + GUNS.activeMargin;
      const bearing = Math.atan2(l.y, l.x); // + to starboard
      for (const side of this.board.batteries) {
        const beam = facingOf(side, this.plan);
        const off = Math.abs(Math.atan2(Math.sin(bearing - beam), Math.cos(bearing - beam))) - arcOf(side, this.plan);
        const reach = Math.max(reachOf(this.ammo[side], this.stand), GUNS.range) + this.plan.length / 2 + closing;
        if (d > reach || off > swing) continue;
        out[side] = true;
        // Dead ahead or astern he's as near one beam as the other: the side he's on leads.
        const lean = off - (side === (l.y >= 0 ? 'starboard' : 'port') ? 1e-6 : 0);
        if (lean < best) {
          best = lean;
          out.lead = side;
        }
      }
    }
    return out;
  }

  beginTurn() {
    if (this.fort) this.moor = { x: this.x, y: this.y, heading: this.heading };
    this.turnTime = 0;
    this.along = 0;
    this.impact = 1;
    this.activeOrders = { ...this.activeOrders, port: false, starboard: false };
    if (!this.alive) {
      // Struck, her people may still be sent off to a friend, and that's all.
      this.activeOrders.transfers = this.surrendered ? this.orders.transfers : [];
      this.orders.transfers = [];
      return;
    }
    // An order stands until it's cancelled: each gun fires as it's loaded, manned and bears.
    // Only the orders to strike her colours, or scuttle or burn her, are for this turn alone.
    this.activeOrders = { ...this.orders };
    this.anchored = !!this.orders.anchor && !this.fort;
    if (!this.anchored) this.atAnchor = false; // (hove up as she makes sail)
    this.orders.surrender = this.orders.scuttle = this.orders.burn = false;
    this.orders.transfers = [];
    // Guns ordered over the side are cast loose as she sails, and her swabbers go to them.
    if (this.orders.heave.length) this.board.heaveOver(this.orders.heave);
    this.orders.heave = [];
    // The plan always starts from the speed the ship actually has now.
    this.active = { ...this.command, v0: this.speed, steer: steerFactor(this) };
  }

  /**
   * How well her mortar's gunners have allowed for their own ship's motion (`steady`, 0 to 1): better for every moment
   * she lies stopped, whatever their target does, and soon lost once she's under way again.
   */
  #settle(dt) {
    const v = this.velocity;
    const way = Math.hypot(v.x, v.y);
    const change = way < 0.6 ? 1 / MORTAR.settle : -Math.min(1, way / MORTAR.stir);
    this.steady = Math.max(0, Math.min(1, (this.steady ?? 0) + (change * dt) / TURN_TIME));
  }

  step(dt) {
    this.turnTime += dt;
    if (this.plan.mortar) this.#settle(dt);
    if (this.escaped) return; // she's gone from the fight
    if (this.sinking) {
      this.sinkTime += dt;
      const k = Math.exp(-1.2 * dt);
      this.speed *= k;
      this.turnRate *= k;
    } else if (!this.alive) {
      // Struck, or taken as a prize while the fight goes on: she lets fly her sheets and heaves to.
      this.speed = this.#onBottom(this.speed * Math.exp(-SHIP.heaveTo * dt), dt);
      this.ownSpeed = this.speed;
      this.turnRate = 0;
    } else if (this.active) {
      const cmd = this.active;
      // Lining up in a fleet (`script`): she comes up to her station, stops and swings to the line,
      // as worked out beforehand; her speed and turn now are the way that course goes.
      let scripted = null;
      if (cmd.script) {
        const a = pathPose(cmd.path, this.turnTime - dt);
        const b = pathPose(cmd.path, this.turnTime);
        scripted = { speed: Math.hypot(b.x - a.x, b.y - a.y) / dt, turn: wrapAngle(b.heading - a.heading) / dt };
      }
      const planned = scripted ? scripted.speed : speedAt(cmd, this.turnTime + dt * 0.5);
      let v = planned * this.impact;
      const cap = this.topSpeed * (this.pressing ? FLEET.press : 1);
      if (v > cap) {
        // Sails shot away mid-turn: lose way as fast as the ship can.
        v = Math.max(cap, this.speed - (this.stats.decel / TURN_TIME) * dt);
      }
      // Lashed alongside the enemy (or locked by a ram), hulls grinding and lines straining,
      // she loses way steadily, whatever her sails would give her, until she lies still.
      // Grappled but not yet alongside, she keeps her way: a line can't push. Locked by a ram, the
      // hull fouling her checks her by its weight against hers (a ship of the line carries a gunboat
      // on her bows, while the gunboat is brought up all standing), and the water bearing on
      // whichever hull is carried sideways drags them both (`link.across`, weighed by mass).
      if (this.lash?.alongside) {
        const link = this.lash;
        const other = link.a === this ? link.b : link.a;
        const brake = link.ram
          ? GRAPPLE.brake * this.yieldTo(other) + RAM.sideDrag * (link.across ?? 0)
          : GRAPPLE.brake;
        this.lashWay = Math.max(0, Math.min(this.lashWay ?? this.speed, this.speed) - brake * dt);
        v = Math.min(v, this.lashWay);
      } else {
        this.lashWay = null;
      }
      if (this.drawn > 0) v = carried(this, v, dt);
      v = this.#onBottom(v, dt);
      this.ownSpeed = v;
      this.speed = v;
      // Keep to the planned track: turn in proportion to the distance sailed.
      // Sails shot away mid-turn also leave her unable to turn as hard as planned,
      // and with nobody at the wheel she can't turn at all: she runs straight on.
      const helmed = this.board.helmed;
      if (cmd.track) {
        // Keeping station in a line: she steers along the track the ship ahead sailed.
        this.turnRate = helmed ? followTurn(this.pose, v, cmd.track, this.along, steerFactor(this), this.stats) : 0;
      } else if (scripted) {
        this.turnRate = helmed ? scripted.turn : 0;
      } else {
        const steer = Math.min(1, steerFactor(this) / cmd.steer);
        if (cmd.pivot && pivots(this)) {
          // Turning on her oars, she comes round at her own pace whatever way she makes, but for the bottom holding her.
          this.turnRate = helmed ? (cmd.turn / TURN_TIME) * steer * this.freedom : 0;
        } else {
          this.turnRate = planned > 1e-6 && helmed ? (cmd.turn / TURN_TIME) * (v / planned) * steer : 0;
        }
        // Brought up on the island's shore or a rock, with no way on her to steer by, her people back the sails
        // and warp her head round on a line, as fast as she'd come round with steerage way: the way she's ordered
        // to turn, so she can come off it.
        // On the bottom, they warp her round the more slowly the further on she's driven; settled, not at all.
        const touching = this.contacts.has('shore');
        if (helmed && (touching || this.ground)) {
          const warp = (cmd.v ?? Math.sign(cmd.turn)) * (this.stats.turnAtMinSpeed / TURN_TIME) * steer * (touching ? 1 : GROUND.warp * this.freedom);
          if (Math.abs(warp) > Math.abs(this.turnRate)) this.turnRate = warp;
        }
        if (this.settled) this.turnRate = 0;
      }
      this.along += v * dt;
      // Lashed or locked to the other ship, she has her to bring round as well.
      if (this.lash) this.turnRate *= 1 - (1 - GRAPPLE.helm) * (this.lash.ram ? 1 : this.lash.grip);
    }
    if (this.fort) return this.#stand(dt);
    if (this.anchored && !this.sinking && this.speed <= ANCHOR.lets) this.atAnchor = true;
    // Lashed, the two ships make one way through the water, whichever way each
    // points (head to tail, pulling against each other, they make none).
    const way = this.#way(this.heading + this.turnRate * dt * 0.5);
    this.x += way.x * dt;
    this.y += way.y * dt;
    this.heading += (this.turnRate + this.slew) * dt;
    if (this.drawn || this.slew) easeTow(this, dt);
    this.x += this.push.x * dt;
    this.y += this.push.y * dt;
    // The water takes the way off a shove, far faster across her keel than along it.
    const f = this.forward;
    const along = this.push.x * f.x + this.push.y * f.y;
    const across = -this.push.x * f.y + this.push.y * f.x;
    const ka = along * Math.exp(-SHIP.pushDrag * dt);
    const kc = across * Math.exp(-SHIP.sideDrag * dt);
    // On the bottom, or at anchor, it's gone at once.
    this.push.x = this.held ? 0 : f.x * ka - f.y * kc;
    this.push.y = this.held ? 0 : f.y * ka + f.x * kc;
    this.#ownWork(dt);
  }

  /** A battery stands where it was built, whatever strikes it or is made fast to it. */
  #stand(dt) {
    Object.assign(this, this.moor);
    this.speed = this.ownSpeed = this.turnRate = this.drawn = this.slew = 0;
    this.push.x = this.push.y = 0;
    this.#ownWork(dt);
  }

  /** What goes on aboard while she sails: her people's work, and any fire. */
  #ownWork(dt) {
    for (const [id, t] of this.contacts) {
      if (t <= dt) this.contacts.delete(id);
      else this.contacts.set(id, t - dt);
    }
    if (this.alive) this.board.update(dt, { facing: this.#facing(), rail: this.#musketRail(), active: this.#activeSides(), ...this.melee });
    else if (this.surrendered) this.board.update(dt, { struck: true });
    this.board.awash = this.settled;
    if (this.board.blaze && !this.sinking) this.board.burn(dt, this.#windAboard());
    if (this.board.overboard !== this.lightenedBy) this.#lighten();
    else this.board.updateAway(dt);
  }

  /** Which way the battle's wind blows across her deck, a unit vector in her own frame: null in a calm. */
  #windAboard() {
    if (this.wind == null) return null;
    const a = this.wind + Math.PI - this.heading; // it's known by where it blows from
    return { x: Math.cos(a), y: Math.sin(a) };
  }

  /** The hold is full: she founders. */
  sink() {
    this.alive = false;
    this.sinking = true;
    this.anchored = this.atAnchor = false;
    this.sinkTime = 0;
  }

  /**
   * Her magazine goes up: there's nothing left of her, wherever she lay. She's reckoned from now on as a ship that
   * foundered long ago (`sinkTime`), so her men elsewhere go on without her and nothing touches her.
   */
  explode() {
    this.sink();
    this.exploded = this.rafted = true;
    this.sinkTime = 60;
    this.speed = this.turnRate = 0;
    this.lash = this.group = null;
    this.ground = null;
  }

  /** A battery taken has its guns spiked: whoever's in it, it never fires again. */
  spike() {
    this.spiked = true;
    for (const g of this.board.guns) Object.assign(g, { working: false, loaded: null, progress: 0 });
  }

  /** She gets clear away, off the edge of the map: out of the battle, with every soul aboard her. */
  escape() {
    this.alive = false;
    this.escaped = true;
    this.anchored = this.atAnchor = false;
    this.lash = this.group = null;
  }

  /** She's still below the horizon, no more in the battle than if she'd escaped from it, till she comes up (`comeUp`). */
  await() {
    this.escape();
    this.awaited = true;
  }

  /** ...and here she is, where she's been laid, making so much (`way`) of her best speed. */
  comeUp(way) {
    this.escaped = this.awaited = false;
    this.alive = true;
    this.speed = this.ownSpeed = way * this.topSpeedAt(this.heading);
  }

  /** Whether she's fighting on his side under officers of her own: a third party to it, never the player's to command or to be shown among his ships. */
  get allied() { return this.ally && this.team === 'player'; }

  /** Those who work her throw out those who had charge of her, and she's `team`'s from now on, guns and all. */
  goOver(team) {
    for (const c of this.board.crew) c.team = team;
    this.commission(team);
    this.pressed = 0;
  }

  /** She strikes her colours: too few hands left to fight her, or by her captain's order. */
  strike() {
    this.alive = false;
    this.struck = true;
    this.board.assignTimer = 0; // the guns and muskets are left at once
  }

  /** Carried by boarders: she strikes to `by`, and her people are made prisoner. */
  capture(by) {
    this.strike();
    this.captured = true;
    this.capturedBy = by;
  }

  /** Retaken by her own side (or hands of her side come aboard her after she struck): she hoists her colours again and fights on. */
  retake() {
    this.alive = true;
    this.struck = false;
    this.captured = false;
    this.capturedBy = null;
    this.prize = null;
    this.active = null; // her captain gives her fresh orders next turn
  }

  /**
   * A prize her captor sails and fights: she hoists his colours and is one of
   * his ships from now on, her standing orders and helm her new captain's to set.
   */
  commission(team) {
    this.team = this.board.team = team;
    this.board.laidUp = false;
    this.board.newHands();
    this.board.belayHeave();
    this.board.fightFire();
    this.scuttled = this.board.opened = false;
    this.robot = false; // her new captain takes her helm himself, until his admiral says otherwise
    this.inLine = false;
    this.pressing = false;
    this.alive = true;
    this.struck = false;
    this.captured = false;
    this.capturedBy = null;
    this.prize = null;
    this.active = null;
    this.orders = { port: true, starboard: true, grapple: false, board: false, surrender: false, scuttle: false, burn: false, grappleTo: null, sparing: false, tow: null, target: null, anchor: false, transfers: [], heave: [] };
    this.activeOrders = { port: false, starboard: false, grapple: false, board: false, surrender: false, scuttle: false, burn: false, grappleTo: null, sparing: false, tow: null, target: null, anchor: false, transfers: [], heave: [] };
    this.command = commandFromUV(holdSpeedU(this), 0, this);
  }

  /** Her own side has freed her people, but with too few hands left to fight her she lies struck, nobody's prize. */
  release() {
    this.captured = false;
    this.capturedBy = null;
    this.prize = null;
  }
}

/** How long she is, from end to end: a battery, along its line of guns (a bastion, as far across as it's broad about its middle). */
export const longWay = (plan) => plan?.mark ?? plan?.long ?? SHIP.length;

/** World-space points along a hull used for arc checks and aiming (bow, centre, stern; a battery's from end to end of its face). */
export function hullPoints(pose, length = longWay(pose.plan)) {
  const along = pose.heading + (pose.plan?.fort ? Math.PI / 2 : 0);
  const c = Math.cos(along);
  const s = Math.sin(along);
  const o = length * 0.33;
  return [
    { x: pose.x, y: pose.y, off: 0 },
    { x: pose.x + c * o, y: pose.y + s * o, off: o },
    { x: pose.x - c * o, y: pose.y - s * o, off: -o },
  ];
}

/**
 * Is the point (tx,ty) inside the arc of her battery `side` (a broadside, or her bow guns) at `pose`?
 * Returns the distance if so, otherwise -1. (`range` is how far her shot carries from where she stands: `reachOf`, bluffs.js.)
 */
export function inArc(pose, side, tx, ty, range = GUNS.range) {
  const dx = tx - pose.x;
  const dy = ty - pose.y;
  const d = Math.hypot(dx, dy);
  if (d < nearestOf(side, pose.plan) || d > range) return -1;
  const s = Math.sin(pose.heading);
  const c = Math.cos(pose.heading);
  const bow = side === BOW;
  if (pose.plan?.splay) {
    const a = pose.heading + facingOf(side, pose.plan);
    return (dx * Math.cos(a) + dy * Math.sin(a)) / d >= Math.cos(arcOf(side, pose.plan)) ? d : -1;
  }
  const nx = bow ? c : side === 'starboard' ? -s : s;
  const ny = bow ? s : side === 'starboard' ? c : -c;
  const cos = (dx * nx + dy * ny) / d;
  return cos >= Math.cos(arcOf(side, pose.plan)) ? d : -1;
}

/** First hull point of `target` that lies in the arc (and, with an island, `land`, isn't hidden behind it: a mortar throws over it), or null. */
export function arcTarget(pose, side, targetPose, range = GUNS.range, land = null) {
  // Asked of every pair of ships at every moment of every move a captain weighs, and nearly always the answer is no: a
  // ship that lies wholly out of range, or wholly on the side her guns don't face, is passed over before anything finer.
  const dx = targetPose.x - pose.x;
  const dy = targetPose.y - pose.y;
  const o = longWay(targetPose.plan) * 0.33 + 0.01;
  if (dx * dx + dy * dy > (range + o) * (range + o)) return null;
  if (arcOf(side, pose.plan) <= Math.PI / 2 && !pose.plan?.splay) {
    const s = Math.sin(pose.heading);
    const c = Math.cos(pose.heading);
    const toward = side === BOW ? dx * c + dy * s : side === 'starboard' ? dy * c - dx * s : dx * s - dy * c;
    if (toward < -o) return null;
  }
  if (side === BOW && pose.plan?.mortar) land = null;
  for (const p of hullPoints(targetPose)) {
    const d = inArc(pose, side, p.x, p.y, range);
    if (d >= 0 && !tooSteep(pose.stand, targetPose.stand, d) && !land?.screened(pose.x, pose.y, p.x, p.y, pose.stand, targetPose.stand)) return { ...p, dist: d };
  }
  return null;
}

/**
 * A side's strength (SCORE): every ship it holds, by her worth, and every one
 * of its men standing wherever he is, on a deck, crossing to another, in a boat or
 * adrift on a raft. A prisoner counts for nobody, nor does a man idling on his
 * own deck once she has struck to nobody.
 */
export function strength(ships, team) {
  let s = 0;
  for (const ship of ships) {
    // Got clear away, she and all aboard her are out of it; her people still in a boat are not.
    if (ship.side === team && !ship.escaped) s += ship.worth;
    for (const c of ship.board.crew) {
      if (c.team !== team || !c.alive || c.prisoner || (ship.escaped && !c.raft)) continue;
      if (ship.surrendered && !c.aboard && !c.raft) continue;
      s += SCORE.hand;
    }
  }
  return s;
}

/**
 * The player's share of the battle, 0 to 1: his strength against both
 * sides' together. Half is an even fight, whatever size the squadrons are.
 */
export function balance(ships) {
  const mine = strength(ships, 'player');
  const all = mine + strength(ships, 'enemy');
  return all > 0 ? mine / all : 0.5;
}
