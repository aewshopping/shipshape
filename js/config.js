// Tunable game constants. World units: a frigate is 34 units long.
// Both sides build their ships to exactly these rules: a ship's own stats come from her design (shipyard.js).

export const DEG = Math.PI / 180;

/** Seconds of simulated time that play out each turn. */
export const TURN_TIME = 3;

/** Fixed simulation step (seconds). */
export const SIM_STEP = 1 / 60;

/**
 * The pace of the whole game: the frigate's top speed (units a second), the speed she gains in a turn, and a
 * multiplier on every ship's turning (she turns 55° a turn at her slowest, 28° at full speed). Every hull scales
 * from the frigate, so changing these livens up or slows down the whole fleet without changing who is faster than
 * whom. The speed she sheds in a turn follows the speed she gains, and the slowest she keeps steerage way follows
 * her top speed, as do the other speeds set against a ship's (`atPace`). The turn itself (`TURN_TIME`) stays: it is
 * the pace of planning, not of sailing.
 */
export const PACE = Object.freeze({
  speed: 25,
  accel: 6,
  turn: 1,
});

/** A speed set for today's pace (the frigate making 25 a second), at the game's pace. */
export const atPace = (v) => v * PACE.speed / 25;

/**
 * How deep a ship lies in the water, in the chart's depth (0 at the waterline; an island's bank shelves to about 0.38
 * where the open sea begins). Every hull draws one of three classes, always, whatever she carries or has heaved over,
 * so each line painted on a bank means one thing: a ship of this class grounds here, and with her hold full settles
 * here instead of sinking. `bank` is only where the painted bands begin.
 */
export const DRAUGHT = Object.freeze({
  shallow: 0.04,        // a rowing boat, gunboat or galley
  middling: 0.1,        // a sloop, brig, trawler, whaler or fluyt (built flat for shoal waters)
  deep: 0.18,           // a frigate or ship of the line
  bank: 0.36,           // where the bank's painted bands begin: only for the look of it
});

/**
 * Touching bottom (`Combat.#ground`). Sand, dry or under water, and rock hold her alike: she's brought up short, and from then on she
 * lies exactly where she is, whatever bears on her, till her captain gives her an order. She can always work off, the more slowly the
 * further on she is (her freedom, 1 less the share of her draught by which she's driven onto it along her keel, never below `least`).
 */
export const GROUND = Object.freeze({
  brake: Object.freeze({ sand: 90, rock: 400 }), // speed lost a second with any of her keel on it: sand stops a frigate at full speed
                        // within a few units, rock at once
  hold: 1e6,            // on the bottom she moves for another ship's blow, line or shove as if she weighed this many times as much:
                        // not at all, so nobody can shove or tow her over it
  least: Object.freeze({ sand: 0.25, rock: 0.1 }), // her freedom, however far on she's driven
  creep: 3,             // units a second she works off toward deeper water at, ordered to make sail with it ahead of her, free...
  warp: 1,              // ...and the share of her slowest turning she warps her head round at, ordered to turn, free
  look: 4,              // units ahead of her stem she's sounded, to know whether the water deepens that way
  oars: 2,              // a ship that turns on her oars backs water and pushes off: this much freer
  hurt: 10,             // units a second: running onto sand faster than this strains her seams...
  sand: 0.1,            // ...opening this share of a ram's leak at full speed
  refloat: 0.9,         // settled, she floats again once pumped down to this share of her hold
});

/**
 * Lying at anchor (`orders.anchor`, `Ship.atAnchor`): one let go from her bow and one from her stern, so she neither sails nor swings. Ordered
 * to anchor, she takes all her way off in the turn, and lets go as the last of it goes; ordered to weigh, both are up as she sails.
 */
export const ANCHOR = Object.freeze({
  lets: 4,              // units a second: her anchors go down once she's this slow
  hold: 1000,           // with them down she moves for another ship's blow, line or shove as if she weighed this many times as much
});

export const SHIP = Object.freeze({
  size: 1,              // her bulk against a frigate's: what her hull and canvas are worth in the battle's reckoning (SCORE)
  length: 34,
  beam: 9.6,            // a frigate's lines: long and lean, about three and a half beams to her length
  minSpeed: atPace(8),  // units / second: the slowest she keeps full steerage (she can still stop)
  maxSpeed: PACE.speed,
  // Max heading change in one turn. A square-rigger can't pivot on the spot:
  // even at its slowest it needs several turns to come about.
  turnAtMinSpeed: 55 * DEG * PACE.turn,
  turnAtMaxSpeed: 28 * DEG * PACE.turn,
  startSpeed: atPace(14),
  draught: DRAUGHT.deep,
  // The water's grip on a shove (from a ram, or hulls grinding): per second, how fast it dies away. Along her
  // keel she glides on; across it her whole side bears on the water and she stops in a fraction of a second.
  pushDrag: 1.6,
  sideDrag: 7,
  heaveTo: 0.5,         // per second, the share of her way a ship struck or taken loses as she lies hove to
  // Momentum: how much the speed can change from one turn to the next
  // (the change is spread smoothly across the turn).
  accel: PACE.accel,    // max speed gained per turn (scaled down by sail damage)
  decel: 7 * PACE.accel / 6, // max speed lost per turn
  sailSpeedExponent: 0.8, // top speed = maxSpeed * sailFraction ^ this
  // Turning needs canvas even more than speed does: a ship is steered as much
  // by her head-sails and spanker as by the rudder. The turn limit is scaled by
  // steerMin + (1 - steerMin) * steering ^ steerExponent, where steering is the
  // share of canvas left, weighted by each mast's MASTS.steer.
  steerMin: 0.15,
  steerExponent: 2,
  floodSpeedLoss: 0.35, // fraction of top speed lost with a full hold
  boats: 3,             // the boats she carries (`BOATS`)
});

/**
 * The shipyard: the numbers that turn a design (her hull, built longer or shorter, her guns and their weight, her
 * crew) into her stats (`deriveStats` in shipyard.js). Everything is reckoned against the frigate as built, so she
 * comes out with exactly `SHIP`'s figures, and every other hull scales from her. Mass is in frigates (hers is about
 * 1), deck area in frigates' decks.
 */
export const SHIPYARD = Object.freeze({
  hullMass: 0.48,       // mass of her hull, for each frigate's deck of area
  sparMass: 0.06,       // mass of her masts and spars, for each frigate's canvas
  manMass: 0.004,       // mass of a man, with his water and provisions: men weigh, so filling every berth is a choice
  // Top speed under sail goes with her drive to this power, (frigate's beam / hers) to this (thin hulls are
  // faster), and her mass to minus this.
  speedDrive: 0.5,
  speedBeam: 0.8,
  speedMass: 0.3,
  small: 2,             // the small ship's quickness off the mark: acceleration × (1 + small) / (area + small)
  berths: 12,           // berths every hull has, so even a small one can carry a boarding party...
  berthArea: 48,        // ...and so many more for each frigate's deck of area (and one a man an oar on an oared hull)
  rowPull: 0.01,        // pull of a man at an oar
  oarSpeed: 0.56,       // speed under oars, as a share of the frigate's top speed, at a pull of 1 a unit of mass...
  oarLength: 12,        // ...for a hull this long; longer hulls run a little better under oars (by the fourth root)
  rowDrive: 1.2,        // what the oars' pull counts for against canvas in gathering way
  turnCap: Math.PI,     // most a ship may turn in a turn, however small and handy
  shortest: 0.75,       // shortest a hull may be built, against her own length...
  longest: 1.3,         // ...and longest
  port: 3.6,            // length of hull to a gun port: a sailing hull is built longer or shorter a port at a time
  reach: Object.freeze([0.5, 1.5]), // a gun's weight on her turning: a + b × (its distance from her middle ÷ half her length)²
  chaserX: 0.4,         // bow chasers' weight is reckoned this share of her length forward of her middle...
  slideX: 0.36,         // ...and a slide gun and its flanking guns this share; each is drawn run out over her bow
  chaserY: 1.2,         // units either side of her centreline her two chasers stand
  flankY: 1.1,          // and the light guns beside a slide gun
  helm: 1,              // hands at the helm, in the count of hands to work her
  // Where her pumps stand, in the frigate's frame (stretched to her lines): x, y, and the line of the brake. The
  // frigate's two are `HOLD.pumps`; a hull with one has it just abaft the main hatch, and the ship of the line's
  // four stand in pairs on the forecastle and the quarterdeck, their brakes fore and aft.
  pumpSpots: Object.freeze({
    1: Object.freeze([Object.freeze([-7.1, 0, Math.PI / 2])]),
    4: Object.freeze([[12.6, -1.4, 0], [12.6, 1.4, 0], [-7.1, -1.4, 0], [-7.1, 1.4, 0]].map(Object.freeze)),
  }),
});

/**
 * Rigs. `drive` is the push of a unit of her canvas, `hands` the hands needed to work it, `turn` how much handier it
 * makes her. Into the wind (when wind is on): she sails at full speed until she lies within `close` of it, and dead
 * into it loses `foul` of `WIND.cap` of her sail speed. Square yards fetch up against the shrouds and backed square
 * sails drive her astern; a fore-and-aft sail is sheeted close in and draws like a wing.
 */
export const RIGS = Object.freeze({
  square: Object.freeze({ name: 'square', drive: 1, hands: 10, turn: 1, close: 67 * DEG, foul: 1 }),
  fore: Object.freeze({ name: 'fore-and-aft', drive: 0.85, hands: 5, turn: 1.15, close: 45 * DEG, foul: 0.75 }),
  lateen: Object.freeze({ name: 'lateen', drive: 0.85, hands: 5, turn: 1.15, close: 55 * DEG, foul: 0.85 }),
  none: Object.freeze({ name: 'none', drive: 0, hands: 0, turn: 1, close: 0, foul: 0 }),
});

/**
 * How the computer works a fishing boat, or a whaler (`role: 'fishing'`). She works a ground `ground` units about where she
 * started, making for one spot in it after another at `pace` (units a second, a trawler's crawl), a new spot once
 * she's within `reach` of it or has tried for `turns` turns, until an enemy ship or boat comes within `near` units;
 * then she runs.
 */
export const FISH = Object.freeze({
  ground: 100,
  reach: 30,
  turns: 8,
  pace: atPace(7),
  near: 160,
});

/**
 * What the computer captain of a ship that is no man-of-war (`role` on her hull) does. A boat lies quiet, barely
 * making way (`idle`, a share of her best speed), until an enemy ship or boat comes within `near` units; then she
 * pulls away from it. A merchantman holds her course on passage at `passage` of her best speed until an enemy comes
 * within gunshot. Running from an enemy, any of them leans toward the nearest edge of the map by `home` of score a unit.
 */
export const SHY = Object.freeze({
  near: 110,
  idle: 0.15,
  passage: 0.8,
  home: 0.1,
  bound: 0.3,           // ...and what one bound for a place on the edge gives up for each unit she's further from it
});

/** The wind, when the battle settings turn it on. */
export const WIND = Object.freeze({
  cap: 0.7,             // the most it may take off any ship's sail speed, dead into it; the oars never feel it
  speed: 1,             // how hard it blows, a share of the wind the rigs are rated in (`RIGS`): always 1 for now
});

/**
 * The weights of gun. `mass` a gun (in frigates), `crew` the hands at it, `leak` what a hole from its ball lets in
 * against a medium gun's, `hit` how likely its ball is to hole her below the waterline (`AMMO[].breach`) or dismount
 * a gun it strikes (`SHOT.gunChance`) against a medium gun's, `reload` its loading time against a medium gun's
 * (`GUNS.reload`), `beam` the narrowest hull that can take its recoil. A ball of any weight kills men alike.
 * The extra heavy gun is only ever an oared hull's slide gun (`slideOnly`), fired along her keel, never a broadside.
 */
export const GUN_WEIGHTS = Object.freeze({
  light: Object.freeze({ name: 'Light', pounds: 6, mass: 0.018, crew: 2, leak: 0.5, hit: 0.9, reload: 0.85, beam: 0 }),
  medium: Object.freeze({ name: 'Medium', pounds: 12, mass: 0.03, crew: 2, leak: 1, hit: 1, reload: 1, beam: 7.5 }),
  heavy: Object.freeze({ name: 'Heavy', pounds: 24, mass: 0.05, crew: 3, leak: 1.5, hit: 1.1, reload: 1.2, beam: 9.5 }),
  extraHeavy: Object.freeze({ name: 'Extra heavy', pounds: 36, mass: 0.075, crew: 4, leak: 2.2, hit: 1.2, reload: 1.4, beam: Infinity, slideOnly: true }),
  // A bomb ship's mortar (`MORTAR`), and nobody else's: a squat great thing that throws only shells. `blast` is how far its
  // shell's burst reaches, a share of `MORTAR`'s distances. The medium one is loaded in just a turn, the heavy in a turn and two-thirds.
  mediumMortar: Object.freeze({ name: 'Medium', pounds: 45, mass: 0.09, crew: 4, leak: 1, hit: 1, reload: 0.43, beam: Infinity, slideOnly: true, blast: 0.5 }),
  heavyMortar: Object.freeze({ name: 'Heavy', pounds: 90, mass: 0.13, crew: 4, leak: 1, hit: 1, reload: 0.7, beam: Infinity, slideOnly: true, blast: 1 }),
});
/** The mortars a bomb ship may be built round (a design's `mortar`), each its entry in `GUN_WEIGHTS`. */
export const MORTARS = Object.freeze({ medium: 'mediumMortar', heavy: 'heavyMortar' });

/**
 * Guns that fire ahead: a pair of light long guns as bow chasers (round shot only), or on an oared hull an extra
 * heavy gun on a slide on her centreline (`weight`) and heavy guns beside it (`flank`), which take any shot.
 */
export const CHASER = Object.freeze({ mass: 0.02, crew: 2, leak: 0.5, arcHalf: 20 * DEG });
export const SLIDE = Object.freeze({ weight: 'extraHeavy', flank: 'heavy', arcHalf: 20 * DEG });

/**
 * A mortar, on a hull built round one (`mortar`): one squat gun on her centreline that lobs a shell, high over
 * anything between, to burst where it comes down. On a deck the blast fells men and starts fires; in the sea it
 * only throws up water. Laid by eye on where the target will be when it lands, it falls anywhere about there
 * (`first`, `under`...: a spread in units, either way, at the end of its range), nearer each time as her gunners see where
 * the last one fell, so long as neither ship does anything new.
 */
export const MORTAR = Object.freeze({
  arcHalf: 90 * DEG,    // how far either side of her bow it trains, on its turntable: anything ahead of her beam
  minRange: 60,         // units: no nearer than this, for it can't be fired flat
  flight: Object.freeze([1.9, 2.8]), // seconds a shell is in the air: at its shortest range, and its longest
  first: 20,            // spread of the first shell at a target, from a ship lying stopped...
  best: 8,              // ...and of one once her gunners have the range as well as they ever will
  under: 18,            // spread added with her own way on, at 17 units a second (less, the slower)...
  underWay: 17,
  turning: 30,          // ...and for each radian a second she's turning
  close: 0.6,           // at its shortest range the spread is this share of what it is at the longest
  learn: 0.42,          // share of what's left to learn of the range that each shell fired teaches her gunners...
  brisk: 14,            // ...at a target lying still: less the faster he goes, and nothing at this many units a second
  settle: 4,            // turns she must lie stopped for her gunners to have her own motion wholly allowed for...
  still: 0.75,          // ...which teaches them this share of all there is to learn, whatever the target's doing
  stir: 6,              // way on her (units a second) that loses it again within a turn; less, the slower
  dodge: 7,             // what they've learnt is lost if he alters his way by this many units a second between two shells...
  shift: 14,            // ...or she herself moves this many units; less than that, a share of it
  friend: 1.5,          // they hold their fire with a friend within this many times the spread (and half her length) of where it's laid
  kill: 4.2,            // units from the burst within which a man is likely killed (this, `splinters` and `fire` for a heavy mortar's shell: a medium's reach half as far, its `blast`)...
  killChance: 0.75,
  splinters: 6.5,       // ...and within which one may be, by a splinter
  splinterChance: 0.25,
  smash: 2,             // units within which a gun, pump or wheel may be smashed...
  smashChance: 0.5,
  mast: 0.6,            // ...and a mast takes this much of its life
  cloth: 0.25,          // canvas torn from a mast within `splinters` of it
  fire: 5.5,            // units within which her deck may be set alight...
  light: 0.95,          // ...surely, near enough, at the burst itself, and less and less out to there
  deck: 0.6,            // how high her deck lies, as a share of her side: where a shell coming down on her bursts
  // A battery's weakness: a shell that comes down on the steps to its magazine doesn't burst, but goes bounding down them, and up it all goes:
  girth: 0.65,          // units from the middle of a shell to its skin: any part of it on the steps will do
  stairs: 1.9,          // seconds from its striking the steps to its going in at the magazine's door...
  spout: 0.65,          // ...and from then, the flames coming back up the steps, till the explosion
});

/**
 * The hulls a ship is built on. `length` and `beam` as built; `masts` each at `x` (a share of her length from her
 * middle, forward positive) with `area` its share of a frigate's canvas, `steer` its share of her steering and
 * `yard` how far its canvas spreads either side (as `MASTS`); her `rig`; `pumps`; gun `ports` a side (or `oars`, a
 * pair to a bench, on an oared hull, with `slide` her bow gun and `flank` guns beside it, as `SLIDE`); `chasers` if she
 * may mount bow chasers; `flush` if she has no raised quarterdeck or forecastle; `top` how high her hull stands out of
 * the water if not `HULL.top` (a ball passing higher misses her); `lines` her own lines where they
 * aren't the frigate's stretched to her length and beam; and the design she's offered as (`start`).
 * Rarer: `mortar`, a mortar on her centreline (`MORTAR`), the share of her length it stands forward of her middle (its weight, `MORTARS`, is the design's `mortar`); `bench`, the length a rowing bench takes if not her waist shared out; `shortest` and `longest` against `SHIPYARD.longest`;
 * `open`, an open boat with no deck (no hatch, grating or bowsprit); `helm: false`, steered by her oars with no wheel
 * or helmsman; `helmAt`, where her wheel stands (a share of her length from her middle, as a mast's `x`) if
 * not where the frigate's would be, and `pumpsAt`, her pumps (each a share of her length, a share of her half-beam
 * to starboard, and its turn, as `HOLD.pumps`) if not where `SHIPYARD.pumpSpots` puts them, to keep both clear of
 * her masts; `decks`, where her quarterdeck ends and her forecastle begins (each a share of her length from her
 * middle) if not where the frigate's would, to keep their ladders clear of her guns and grating; `berths`, her fixed berths if not `SHIPYARD.berths`; `hold`, her hold against her deck's area (a
 * merchantman's is deep); `ballast`, the weight (in frigates) of what she carries low amidships besides her guns,
 * crew and spars (cargo, fish, ballast); `boats: false`, no ship's boats aboard her (`BOATS`); `civilian`, no ship of war, so she may sail as a neutral; `dogged`, a boat whose people never give up while one of them lives, and fight her
 * to the last man: one hand throws her irons and nobody need hold them, and the last left in her may board an enemy; `gear`, the furniture about her deck, only for looks (each `[piece, x, y, options]`,
 * from the kit in deckGear.js); `canvas`, the
 * ramp of her sails if not her side's (`SAIL_RAMP`, sprites.js), as a fisherman's tanned; and `role`, what the computer
 * captain makes of her when she's no man-of-war: a `boat` lies quiet and pulls away from trouble, a `fishing` boat (or whaler)
 * works her ground until an enemy comes near, a `merchant` holds her course on passage (ai.js). And `fort`, no ship but a
 * gun battery, which never moves (`FORT`).
 */
const mast = (name, x, area, steer, yard) => Object.freeze({ name, x, area, steer, yard });
const SQUARE_RIG = Object.freeze([
  mast('Foremast', 7.5 / 34, 0.36, 0.45, 6.1),
  mast('Mainmast', -1 / 34, 0.42, 0.2, 7),
  mast('Mizzen', -9.5 / 34, 0.22, 0.35, 5.2),
]);
/** The trawler's gear: her beam trawl to starboard, the cod end on her port quarter, pots and their buoy on her port bow, the catch between. */
const TRAWLER_GEAR = Object.freeze([
  ['trawl', 0.07, 0, { long: 0.42 }], ['net', -0.18, -0.6], ['pots', 0.39, -0.05], ['buoy', 0.17, -0.6],
  ['coil', 0.131, 0.49], ['capstan', 0.215, 0.47], ['fishbox', -0.132, 0.47], ['fishbox', -0.07, 0.47],
  ['basket', -0.035, -0.62], ['basket', 0.025, -0.68], ['basket', -0.005, -0.4],
]);
/** The whaler's gear: her catch along her port side, its flukes over the rail, and to starboard her try-works and the casks its blubber goes into. */
const WHALER_GEAR = Object.freeze([
  ['whale', 0.145, -0.97, { turn: 2 }], ['tryworks', 0.255, 0.56],
  ['cask', 0.135, 0.7, { blubber: true }], ['cask', 0.084, 0.68, { blubber: true }], ['cask', 0.108, 0.4],
  ['cask', -0.012, 0.7, { blubber: true }], ['cask', -0.063, 0.72], ['cask', -0.034, 0.4, { blubber: true }],
]);
export const HULLS = Object.freeze({
  sloop: Object.freeze({
    draught: 'middling', name: 'Sloop', length: 17, beam: 6.2, masts: Object.freeze([mast('Mast', 0.12, 0.55, 1, 3.6)]), rig: 'fore',
    pumps: 1, ports: 3, flush: true, start: Object.freeze({ gunWeight: 'light', guns: 4, crew: 20 }),
  }),
  brig: Object.freeze({
    draught: 'middling', name: 'Brig', length: 26, beam: 8.2,
    masts: Object.freeze([mast('Foremast', 0.2, 0.36, 0.55, 5.2), mast('Mainmast', -0.1, 0.42, 0.45, 6)]), rig: 'square',
    pumps: 2, ports: 4, flush: true, start: Object.freeze({ gunWeight: 'medium', guns: 8, crew: 30 }),
  }),
  // A bomb ship: a stout, slow ship built round one great mortar, sunk in the waist between her raised decks with both
  // her masts stepped abaft it, so it can throw its shells clear of her rigging, her frames doubled under it against
  // the shock.
  bomb: Object.freeze({
    draught: 'middling', name: 'Bomb ship', length: 25, beam: 8.4,
    masts: Object.freeze([mast('Mainmast', -0.1, 0.31, 0.6, 6), mast('Mizzen', -0.33, 0.1, 0.4, 3.4)]), rig: 'square',
    pumps: 1, pumpsAt: Object.freeze([Object.freeze([-0.03, 0.55, 0])]), ports: 0, mortar: 0.11, decks: Object.freeze([-0.305, 0.29]), helmAt: -0.41, ballast: 0.42,
    lines: Object.freeze({ stern: -12, transom: 3.2, run: 3.4, beam: 4.2, shoulder: 5, stem: 13, fine: 2.4 }),
    shortest: 1, longest: 1, // always the one length: it made no real choice, and shorter she'd no room for her hatch
    start: Object.freeze({ crew: 24, mortar: 'heavy' }),
  }),
  frigate: Object.freeze({
    draught: 'deep', name: 'Frigate', length: 34, beam: 9.6, masts: SQUARE_RIG, rig: 'square',
    pumps: 2, ports: 5, start: Object.freeze({ gunWeight: 'medium', guns: 10, crew: 40 }),
  }),
  line: Object.freeze({
    draught: 'deep', name: 'Ship of the line', length: 44, beam: 12.4, masts: SQUARE_RIG, rig: 'square',
    pumps: 4, ports: 7, chasers: true, start: Object.freeze({ gunWeight: 'heavy', guns: 14, crew: 70, bow: true }),
  }),
  gunboat: Object.freeze({
    draught: 'shallow', name: 'Gunboat', length: 12, beam: 4, masts: Object.freeze([]), rig: 'none', pumps: 1, boats: false, oars: 16, slide: true, flush: true, top: 2.5, helmAt: -0.39,
    lines: Object.freeze({ stern: -5.6, transom: 1.3, run: 3, beam: 2, shoulder: 0.5, stem: 6.4, fine: 1.5 }),
    start: Object.freeze({ crew: 23 }),
  }),
  galley: Object.freeze({
    draught: 'shallow', name: 'Galley', length: 24, beam: 5.6, masts: Object.freeze([mast('Mast', 0.14, 0.15, 1, 3.4)]), rig: 'lateen',
    pumps: 1, oars: 32, slide: true, flank: 2, flush: true, top: 3.5,
    lines: Object.freeze({ stern: -11.4, transom: 1.6, run: 4, beam: 2.8, shoulder: 2, stem: 12.6, fine: 1.6 }),
    start: Object.freeze({ crew: 48 }),
  }),
  // Less martial craft. A ship's boat, pulled by oars alone: an open boat with no deck, wheel, pump or gun, steered
  // by her oars and bailed by hand. A sailing trawler, a bluff, beamy ketch
  // with her nets heaped on deck and her sails tanned against the salt. A whaler, stout, slow and bluff, her great crew
  // told off for her boats and the cutting in, her masts set wide apart to leave her waist clear for the whale. A Dutch fluyt, a merchantman
  // built to carry: a broad, deep hold under a narrow stern, a short rig and few hands, a gun or two against pirates.
  rowboat: Object.freeze({
    draught: 'shallow', name: 'Rowing boat', length: 7.5, beam: 2.6, masts: Object.freeze([]), rig: 'none', pumps: 0, oars: 4, bench: 1.5, longest: 1.6,
    open: true, helm: false, boats: false, berths: 2, flush: true, top: 1.5, role: 'boat', dogged: true,
    lines: Object.freeze({ stern: -3.5, transom: 0.7, run: 2, beam: 1.3, shoulder: 0, stem: 4, fine: 1.4 }),
    start: Object.freeze({ crew: 6 }),
  }),
  trawler: Object.freeze({
    draught: 'middling', name: 'Trawler', length: 19, beam: 7.8,
    masts: Object.freeze([mast('Mainmast', 0.1, 0.28, 0.6, 3.6), mast('Mizzen', -0.24, 0.12, 0.4, 2.2)]), rig: 'fore',
    pumps: 1, ports: 0, flush: true, top: 4, helmAt: -0.365, pumpsAt: Object.freeze([Object.freeze([-0.225, 0.44, 0])]), gear: TRAWLER_GEAR, canvas: 'tan', ballast: 0.2, role: 'fishing', civilian: true,
    lines: Object.freeze({ stern: -8.9, transom: 2.9, run: 3.2, beam: 3.9, shoulder: 2.4, stem: 9.8, fine: 4.2 }),
    start: Object.freeze({ crew: 8 }),
  }),
  whaler: Object.freeze({
    draught: 'middling', name: 'Whaler', length: 25, beam: 8.2,
    masts: Object.freeze([mast('Foremast', 0.375, 0.22, 0.4, 4.6), mast('Mainmast', -0.18, 0.26, 0.3, 5.3), mast('Mizzen', -0.31, 0.1, 0.3, 3.4)]), rig: 'square',
    pumps: 1, pumpsAt: Object.freeze([Object.freeze([-0.35, 0.53, 0])]), ports: 0, decks: Object.freeze([-0.25, 0.43]), helmAt: -0.39, hold: 1.5, ballast: 0.35,
    gear: WHALER_GEAR, longest: 1.15, role: 'fishing', civilian: true, // no longer, or she'd outgrow the fluyt
    lines: Object.freeze({ stern: -12, transom: 2.7, run: 5, beam: 4.1, shoulder: 4, stem: 13, fine: 3 }),
    start: Object.freeze({ crew: 28 }),
  }),
  fluyt: Object.freeze({
    draught: 'middling', name: 'Fluyt', length: 30, beam: 8.4,
    masts: Object.freeze([mast('Foremast', 0.2, 0.22, 0.45, 4.6), mast('Mainmast', -0.04, 0.28, 0.25, 5.4), mast('Mizzen', -0.27, 0.1, 0.3, 3.2)]),
    rig: 'square', pumps: 2, ports: 2, decks: Object.freeze([-0.18, 0.365]),
    pumpsAt: Object.freeze([[0.39, 0, Math.PI / 2], [-0.209, 0, Math.PI / 2]].map(Object.freeze)), hold: 1.7, ballast: 0.3, role: 'merchant', civilian: true,
    lines: Object.freeze({ stern: -14.6, transom: 1.6, run: 13, beam: 4.2, shoulder: 4, stem: 15.4, fine: 2.6 }),
    start: Object.freeze({ gunWeight: 'light', guns: 4, crew: 16 }),
  }),
  // Not a ship at all, but fought, boarded, taken and crewed as one: a battery of heavy guns behind a parapet
  // (`FORT`), her "bow" the way they face. It never moves and can't sink. Each gun it's built longer by makes it
  // broader across the face (its beam), not deeper; `fort` sets it apart in the rules, and it's laid out by fortPlan.js.
  battery: Object.freeze({
    draught: 'shallow', name: 'Gun battery', fort: true, length: 16, beam: 23.4, masts: Object.freeze([]), rig: 'none', pumps: 0, ports: 0,
    flush: true, helm: false, top: 5, start: Object.freeze({ gunWeight: 'heavy', guns: 4, crew: 16, wall: 'stone', furnace: false }),
  }),
  // The same with two faces (`bastion`, laid out by `BASTION`): a triangle, its point toward the enemy, half its guns
  // along each of the sides that meet there, its left-hand face her port battery and its right-hand her starboard.
  bastion: Object.freeze({
    draught: 'shallow', name: 'Bastion battery', fort: true, bastion: true, length: 15.4, beam: 38.8, masts: Object.freeze([]), rig: 'none', pumps: 0, ports: 0,
    flush: true, helm: false, top: 5, start: Object.freeze({ gunWeight: 'heavy', guns: 4, crew: 16, wall: 'stone', furnace: false }),
  }),
});

/**
 * A gun battery (`HULLS.battery`): one line of heavy guns on a raised platform, firing over their parapet through
 * splayed embrasures, with a yard behind it that's open at the back. In its own frame, x toward the enemy, y along
 * the line of guns to its right. All in units.
 */
export const FORT = Object.freeze({
  guns: Object.freeze([2, 10]), // fewest and most guns it may be built with
  pitch: 5,             // from gun to gun along the line...
  end: 1.7,             // ...and from the last gun's half of that to the outside of the side wall
  front: 8,             // the outer face of the parapet, forward of its middle; the open back lies as far behind it
  parapet: 5.7,         // the inner face of the parapet: nobody stands further forward
  wall: 1.2,            // the thickness of the side walls...
  wallTo: -0.6,         // ...which run back from the parapet to here, just past the guns' platform, and no further
  platform: 0,          // the back edge of the raised platform the guns stand on, a step up from the yard
  gunAt: 5,             // where each gun stands, trained straight ahead: its muzzle in the neck of its embrasure, about which it's trained
  gunCrew: 2,           // hands at each gun, a heavy one though it is: it stands on a level platform with its shot beside it
  arcHalf: 45 * DEG,    // how far either way of straight ahead its guns train: the embrasures are cut to it, so a wider arc opens the walls wider
  mass: 0.8,            // what its powder is reckoned to weigh, as a ship's mass is, for how hard its magazine goes up
  size: 0.6,            // its bulk against a frigate's, for the reckoning of the battle
  berths: Object.freeze([4, 7]), // berths: so many, and so many more a gun
  // Its walls stop whatever strikes them, its own shot too, and a shot gets in or out only where its path lies clear:
  // through an embrasure, over a section that's down, or by the open back. An embrasure is narrowest at its neck (`neck`,
  // half its width there, and `at`, how far forward that is, within the wall), where the muzzle lies, and opens from it
  // both ways as fast as the gun trains (`arcHalf`): so a gun fires clear of the wall right across its arc, and whatever
  // it can fire on can fire back in at it. (With the guns `pitch` apart they all but meet at the outer face.)
  embrasure: Object.freeze({ neck: 0.55, at: 6.4 }),
  laid: 0.4,            // units behind the neck of its embrasure, on its barrel, that a gun of a battery's is aimed at
  // But a medium ball from close aboard smashes clean through a wall this often (a heavier one, or a nearer, the
  // oftener; grape and musket balls never).
  through: Object.freeze({ stone: 0, wood: 0.3 }),
  // The front wall is a section to each gun and each side wall `sides` more, and every ball that strikes a section wears
  // it away, till it comes down and stops nothing. How much one of the front stands, in medium round shot from close
  // aboard, and the share of that a side's thinner wall does; a heavier ball or a nearer does more (its `leak`, and the
  // range), and each other kind this share of round shot.
  sides: 2,
  strength: Object.freeze({ stone: 24, wood: 3.5 }),
  sideStrength: 0.6,
  wears: Object.freeze({ round: 1, hot: 1, chain: 0.25, grape: 0, shell: 5 }),
  leaveBy: 9,           // seconds its people have, all its guns lost, to be got away to a friend before it strikes
  // Ordered blown up, its people lay the train to its magazine and run for it, out by the open back:
  run: 5,               // units a second they run, in it and over the open ground behind, twice the pace of men at work
  safe: 23,             // units behind it they stop, clear of any harm from the blast (`BLAST.kill`)
  train: 8,             // seconds its train burns in a fort with a way out to run round to (`Plinth`), longer than any other's (`FIRE.train`)
});

/**
 * A bastion battery (`HULLS.bastion`): a triangle, seen from above. Two sides of it are walls with guns, on a platform
 * behind them, meeting in a rounded point toward the enemy; the third is open, the way in and out, with the yard before
 * it. Its walls are as thick as a straight battery's, stand as much and have the same embrasures (`FORT`), but it has no side
 * walls. Distances along a wall are from the middle of the point.
 */
export const BASTION = Object.freeze({
  guns: Object.freeze([4, 10]), // fewest and most guns, always as many along each of the two sides
  face: 40 * DEG,       // how far either way of straight ahead each side faces: with its guns' arc, both bear on a ship dead ahead, but only well out: close under the point neither does (`plan.blind`)
  round: 4.5,           // how round the point is: its radius, at the outer face
  first: 7.4,           // from the point to the first gun of each side, leaving room between them for the magazine's steps
  pitch: Object.freeze({ 2: 6.5, 3: 5.5, 4: 5, 5: 5 }),  // from gun to gun, by how many there are along a side
  long: Object.freeze({ 2: 25.4, 3: 28, 4: 31.4, 5: 36 }), // each wall, from the point to where it ends at the open side, likewise
  platform: 7.3,        // how far in from the outer face the guns' platform reaches
  second: 8,            // guns from which it has a second furnace: a short one's yard has no room for it
});

/**
 * Red-hot shot. A battery built with a shot furnace may load it: carriers take cold balls from the pile to the
 * furnace, and stand by each gun with a red-hot one, ready for it as soon as it has fired. A long battery has two
 * furnaces, one for each half of it, so nobody has too far to run. A gun crew with no hot ball by the time they've rammed home the
 * powder waits a moment if one's on its way, then loads a cold one. So with no carriers, or no furnace, the
 * guns fire plain round shot.
 */
export const FURNACE = Object.freeze({
  crew: 2,              // carriers to each gun, at most: while one stands by it with the next ball, another feeds the fire
  second: 6,            // guns from which it has a second furnace
  holds: 2,             // balls it heats at once, for each gun
  heat: 12,             // seconds to bring one to red heat
  lift: 0.5,            // seconds a man takes to pick one up, or put one down
  patience: 3,          // seconds a gun crew waits for a ball that's on its way
  channels: 3,          // the balls lie in so many rows side by side, each rolling down from the end they're put in to the end they're drawn from
  lies: 0.91,           // how much of a row each takes up, in units
  radius: 1.6,          // a ball passing this close to the furnace...
  chance: 0.5,          // ...wrecks it this often
  repair: 40,           // seconds for one whole carpenter to build it up again
});

/** Hull and rigging volumes, in ship-local coordinates (x forward, y starboard, h up). */
export const HULL = {
  top: 6,               // balls below this height can strike the hull
  bowStart: 0.5,        // fraction of half-length where the bow section begins
  // Her lines: the half-breadth of her deck along her length (`halfWidth` in deckPlan.js, which the
  // painter uses too): her transom `transom` across at `stern`, her quarters filling out to her full `beam`
  // over `run`, parallel sides to her `shoulder`, then a long fine entry to her `stem` (`fine`: the higher,
  // the fuller her bow).
  lines: Object.freeze({ stern: -16.5, transom: 3.6, run: 6, beam: 4.8, shoulder: 1, stem: 17.5, fine: 1.7 }),
  // Convex outline used for ship-to-ship collisions (x forward, y starboard): a few corners on her lines,
  // within a quarter unit of them; every corner costs in the hull tests each pair of ships runs each step.
  // Keep it convex.
  outline: [
    [-16.5, -3.6], [-13, -4.59], [3.5, -4.68], [12, -3.16], [16.5, -1.21], [17.5, 0],
    [16.5, 1.21], [12, 3.16], [3.5, 4.68], [-13, 4.59], [-16.5, 3.6],
  ],
};

/**
 * Her decks' fittings, in her own frame (units). The quarterdeck runs from her stern forward to `quarterdeck`
 * and the forecastle from `forecastle` to her bow, each a step above the waist: hands go up and down by the
 * ladders at each break, `ladders` [x of the break, y, which way it runs down toward the waist], `ladderRun`
 * long. The main hatch, open, a stair going down into the hold; a grating over the hold forward of it.
 */
export const DECK = Object.freeze({
  quarterdeck: -5.6,
  forecastle: 12,
  ladders: Object.freeze([[-5.6, -2.1, 1], [-5.6, 2.1, 1], [12, -1.56, -1], [12, 1.56, -1]]),
  ladderRun: 1.4,
  hatch: Object.freeze({ x: -3.45, l: 3, w: 2.2 }),   // middle, length fore and aft, breadth
  grating: Object.freeze({ x: 3.2, l: 2.6, w: 2 }),
});

export const RIGGING = {
  xMin: -14,
  xMax: 12,
  halfWidth: 7.7,       // square sails are wider than the hull
  hMin: 6.5,
  hMax: 33,
};

/**
 * How much the computer captain values a shot into each face. Damage itself
 * comes from where the ball goes on the deck plan (see shipboard.js): a
 * raking shot through the stern travels the whole length of the deck.
 */
export const HIT_FACE = {
  stern: 1.75,          // raking fire through the stern windows
  bow: 1.25,
  side: 1.0,
  deck: 1.0,            // plunging shot
};

/**
 * Ground that stands up over the rest, and what a gun gains by standing on it (`bluffs.js`). There are three levels: low, where every ship lies and any battery
 * not on a bluff; elevated; and high, a cliff's top. A gun up there fires over whatever its ball flies over, reaches further, and can be fired on in return along the same flight.
 */
export const RAISED = Object.freeze({
  step: 9,              // units from one level to the next: as high as rocks and trees stand (`TERRAIN.crag`), so one up looks over them
  elevated: 4.5,        // units up from which ground counts as elevated...
  high: 13.5,           // ...and as high
  carry: Object.freeze([1, 1.28, 1.6]), // how many times as far as `GUNS.range` a gun reaches from each level: 125, 160 and 200 units
  blind: 30,            // units within which a gun on high ground and a mark on the low can't be laid on each other
  climb: 4,             // units up or down that irons won't be thrown, nor men climb: a battery on higher ground is stormed from the land
  // The fort a port's battery is the front of (`Plinth`): its outline is the battery's own, carried on. Units from the battery's middle: how far forward its front stands, how far
  // back its yard runs and half its breadth, unless its place gives others; how much a square one's front corners are cut; and how far forward the front of the battery's own wall lies within it.
  fort: Object.freeze({ front: 8.5, back: 16, half: 22, line: 8, point: 6, corner: 0.9, seat: 8, wall: 2.3, kerb: 0.9, parapet: 2.5, // (its walls as thick and as high as a battery's; a low kerb across the back; and the most guns there's room for in a straight one and a pointed one)
    gate: 2.6,            // half the breadth of the way out of it...
    steps: Object.freeze({ long: 4.4, tread: 0.88, half: 3.2 }), // ...and of one at ground level, the steps down from it: how far they run out, each of them, and half their breadth
    ramp: 9, path: 2, low: 1.7 }), // ...how long the ramp down from there is, half the breadth of the ramp and of any causeway it comes down to, and how high that stands
  // How one that's built up is told at a glance from one on the ground, which can be grappled and boarded over the side: by the great face of its walls, and by its long shadow. A low one shows no face, and its shadow is short.
  footing: 5,           // units its walls' foot stands out from their tops: as far down the picture as they're drawn
  shade: 0.8,           // units its shadow is long for each unit it stands up: nearly twice as long as the sun gives anything else, so that nobody can miss it
  low: 4,               // ...and units long for one at ground level in a quay's own wall, from its parapet: enough to fall across the edge of the quay and a little way over the water
});

export const GUNS = Object.freeze({
  range: 125,           // max broadside range (same for both ships)
  minRange: 2,          // guns can fire right up to hull-to-hull
  arcHalf: 30 * DEG,    // guns can be trained this far either side of the beam
  reload: 7.0,          // seconds for a gun crew at its gun to reload it
  switchTime: 4.5,      // seconds to draw a loaded gun and reload it with the other shot
  perSide: 5,           // guns a side on a frigate: a battery's weight of fire is reckoned against it
  xs: [-10.5, -3.6, -0.1, 5.1, 10.3], // where the guns sit along the hull (local x): one pair on the quarterdeck, four in the waist
  ballSpeed: 140,       // horizontal speed of a cannonball
  gravity: 80,          // purely visual arc height
  muzzleHeight: 3,
  spreadBase: 1.4 * DEG,
  spreadAtRange: 4.5 * DEG, // extra angular spread at maximum range
  spreadPerTurnRate: 12 * DEG, // extra spread per rad/s of turning: a steady platform shoots straighter
  rangeError: 0.06,     // +- fraction of distance
  stagger: 0.07,        // seconds between each cannon in a broadside
  // A battery is "active" (its guns manned first) if the enemy could come into
  // its arc and range within this many seconds: she turning as hard as she
  // can, and the enemy going anywhere at the speeds both have now...
  activeHorizon: 4.5,
  activeMargin: 15 * DEG, // ...with this much to spare, to err on the side of manning a gun
  // Damage falls off with distance travelled: this multiplier at point blank...
  closeMult: 1.6,
  // ...and this at maximum range.
  farMult: 0.6,
});

/**
 * What each kind of shot does, per ball, before the range multiplier
 * (GUNS.closeMult at point blank down to GUNS.farMult at full range).
 */
export const AMMO = Object.freeze({
  round: {
    name: 'Round shot',
    leak: 2.6,          // water per second through a hole below the waterline
    breach: 0.65,       // chance a ball striking below the waterline breaches her; else it lodges in her thick lower planking
    pen: [30, 9],       // how far it smashes across the deck: point blank, full range
    cloth: 0.07,        // fraction of a mast's canvas torn by a ball through it
    mast: 0.3,          // damage to a mast it strikes (a mast falls at 1)
    range: 1.0,         // fraction of GUNS.range
    spread: 1.0,
    aimHeight: [0.5, 4.2], // gunners aim for the hull, often between wind and water
    passesSails: true,  // carries on through the canvas
  },
  // Red-hot shot, from a battery's furnace (`FURNACE`): round shot in every way, but it may start a fire. One ball starts one fire at the most.
  hot: {
    name: 'Heated shot',
    fire: 0.2,          // chance that it sets light to the square of deck where it comes in over the waterline
    leak: 2.6,
    breach: 0.65,
    pen: [30, 9],
    cloth: 0.07,
    mast: 0.3,
    range: 1.0,
    spread: 1.0,
    aimHeight: [0.5, 4.2],
    passesSails: true,
  },
  chain: {
    name: 'Chain shot',
    leak: 0.5,          // two half-balls on a chain: poor against oak
    pen: [4, 2],
    cloth: 0.405,       // but scythes through rigging and canvas
    mast: 0.3,          // its blow to a mast it strikes at the end of its range...
    mastClose: 1.6,       // ...and this many times that at point blank: close aboard it wraps a mast and tears it down
    range: 0.75,        // tumbles, so it carries less far
    spread: 1.0,        // laid as true as round shot: the rigging is a broad mark
    aimHeight: [10, 22],
    passesSails: false, // tangles in the rigging: it loses force with each mast
  },
  grape: {
    name: 'Grape shot',
    crewOnly: true,     // a bag of small iron balls: murderous to men, harmless to oak
    pellets: 40,        // balls per gun, fanning out as they leave the muzzle
    fan: 90 * DEG,      // the whole arc they fan across, centred on the gun's aim
    pen: [40, 16],      // how far a ball sweeps across the deck: point blank (her whole length, raking), full range
    killRadius: 0.65,    // a ball passing this close to a man hits him...
    killChance: 0.315,  // ...and kills him at point blank; half that at the end of its range
    passOn: 0.5,        // chance a ball carries on to the next man after striking one, rather than stopping in him
    leak: 0,
    cloth: 0.01,
    mast: 0,
    range: 0.5,         // the balls lose their force quickly
    spread: 1.0,
    aimHeight: [3.6, 5.4], // swept across the deck, over the bulwarks
    passesSails: true,
  },
  shell: {
    name: 'Mortar shell',
    mortar: true,       // thrown only by a mortar, which throws nothing else: how it flies and bursts is in `MORTAR`
    range: 2,           // twice as far as any gun
    leak: 0,
    cloth: 0,
    mast: 0,
    spread: 1,
  },
});

/**
 * The battle's reckoning, for the gauge in the turn box: what a side holds,
 * in points. Whatever a side has, it counts in full, however it came by it.
 * Men and guns count one by one, so a bigger ship with more of them is worth
 * more; her hull and canvas are scaled by her size (SHIP.size).
 */
export const SCORE = Object.freeze({
  hand: 1,              // each man standing: on any deck, in a boat or adrift, but not a prisoner
  gun: 2.5,             // each gun still mounted
  hull: 20,             // a frigate's hull with her hold dry; less as it fills
  sails: 15,            // a frigate's whole canvas; less as it's shot away
});

/** The crew. Each figure on the deck plan stands for a handful of men. */
export const CREW = Object.freeze({
  looks: 12,            // how many sorts of sailor there are to look at on each side, by skin, hair and hat (`lookOf`, crewArt.js)
  count: 40,            // hands aboard a ship built with no crew of her own chosen (a frigate as built)

  loneHand: 0.25,       // a gun with only one man at it loads at this fraction of full speed (he can still fire it);
                        // the hands to load one at full speed are its weight's (`GUN_WEIGHTS`)
  strikeFrac: 0.15,     // a ship with this share of her type's crew as built left on her deck strikes her colours (6 of a
                        // frigate's 40, however many she sails with); with her guns all gone she fights on, to run,
                        // ram or board
  sailHandsFrac: 0.5,   // with fewer than this share of her complement she can't set full sail
  shortHandedSpeed: 0.5, // top speed with no hands to spare, as a fraction
  runSpeed: 2.5,        // deck units per second: slow enough to watch the men at work and fighting
  room: 0.8,            // deck units a man standing needs to himself: men pass through each other, but don't stand in one place
  shuffle: 1.5,         // deck units per second a man standing in another's way steps aside
  animRate: 0.5,        // the pace of the men's movements on deck (their gait, swings and heaves), as a fraction of life:
                        // drawing only; the work itself (loading, pumping, plugging) goes at its own rate
});

/**
 * The surgeons. Hands told off as surgeons go to each of her fallen in turn
 * and work on him (chest pressed, breath given) for `reviveTime` seconds; half
 * the time he comes round, and stands up a slower man: the first time on a
 * wooden leg, the second with an arm gone as well, each wound taking
 * `woundPenalty` of what he could do whole off everything he does (walking,
 * loading, pumping, plugging, mending, reloading, fighting). Otherwise, or a
 * third time, or if he isn't one of hers, they shove him to the rail and over
 * the side. No limit to how many: one surgeon to each body.
 */
export const SURGEON = Object.freeze({
  reviveTime: 6,        // seconds of work on a fallen man before he comes round or not (a wounded surgeon takes longer)
  reviveChance: 0.5,    // chance he comes round
  woundPenalty: 0.25,   // each wound takes this share of what he could do whole off all he does
  maxWounds: 2,         // a man killed with this many wounds stays dead
  dragSpeed: 0.5,       // a surgeon shoving a body to the rail goes at this fraction of his own pace
});

/** What a captain's skill is worth at each of its three levels (the owner's): the share by which it betters the thing it's of. */
export const SKILL_LEVELS = Object.freeze([0.2, 0.35, 0.5]);
/** A thing done so much more, faster or harder; one done so much the quicker, reckoned as time; and one there's so much less of. */
const more = (by) => 1 + by, quicker = (by) => 1 / (1 + by), less = (by) => 1 - by;
/**
 * What a captain may be good at (`captain.skills`, each with its level, from 1 to 3): a thing the ship he commands does better for as long as he's in command of her and on his feet (`Shipboard.boon`).
 * `name` is what he's called for it and `does` what it comes to in the cards' words, with the level's percentage for its `#`, which must say what `boon` does: how many times over each thing is done, by the rule that reads it, for what the
 * level's worth. Every key is kept in the campaigns saved, so add to them and never change one.
 */
export const SKILLS = Object.freeze({
  wind: { name: 'Wind Master', does: '# faster under sail', brief: 'Sails # faster', boon: { sail: more } },
  irons: { name: 'The Grappler', does: 'Grapples reach # further', brief: 'Hooks # further', boon: { irons: more } },
  guns: { name: 'Gunnery Great', does: 'Guns reload # faster', brief: 'Loads # faster', boon: { reload: quicker } },
  cutlass: { name: 'Crazy Cutlass', does: 'Crew fight # harder hand to hand', brief: 'Fights # harder', boon: { melee: more } },
  muskets: { name: 'Sharp Shooter', does: 'Muskets reload # faster', brief: 'Shoots # faster', boon: { musket: quicker } },
  holy: { name: 'Holy Warrior', does: 'Holes are mended # faster', brief: 'Plugs # faster', boon: { plug: more } },
  helm: { name: 'Sea Fox', does: 'Turns # tighter', brief: 'Turns # tighter', boon: { turn: more } },
  aim: { name: 'Dead Eye', does: 'Guns fire # straighter', brief: 'Aims # truer', boon: { spread: less } },
  bones: { name: 'Sawbones', does: 'Surgeons save # more of the fallen', brief: 'Saves # more', boon: { revive: more } },
  pumps: { name: 'Bilge Rat', does: 'Pumps throw out # more', brief: 'Pumps # more', boon: { pump: more } },
  oars: { name: 'Stroke Master', does: '# faster under oars', brief: 'Rows # faster', boon: { oar: more } },
  ram: { name: 'Battering Ram', does: 'Rams hit # harder, and hurt # less', brief: 'Rams # harder', boon: { ram: more, stem: less } },
  canvas: { name: 'Sail Wizard', does: 'Sails and masts are mended # faster', brief: 'Mends sails # faster', boon: { rig: more } },
});
/** What a skill comes to at a level, in words. */
export const skillDoes = (key, level) => SKILLS[key].does.replaceAll('#', `${Math.round(SKILL_LEVELS[level - 1] * 100)}%`);
/** ...and in as few as will do, for under a card. */
export const skillBrief = (key, level) => SKILLS[key].brief.replace('#', `${Math.round(SKILL_LEVELS[level - 1] * 100)}%`);

/**
 * The helm. She answers her helm only while a man stands at the wheel: with
 * nobody there she can't alter course and runs straight on until a new hand
 * takes it. The captain steers her himself; if he falls, keeping a man at the
 * helm comes before every other job aboard.
 */
export const HELM = Object.freeze({
  x: -12.1,             // local x of the wheel, on the quarterdeck, on her centreline
  stand: -12.75,        // where the man at the helm stands, just abaft the wheel, facing forward
  // A shot, or a ram, can smash the wheel as it can a pump: nobody can steer her until a carpenter has mended it,
  // which is far quicker than rebuilding a pump.
  radius: 1.1,          // a ball passing this close to it...
  chance: 0.6,          // ...smashes it this often
  relief: 0.4,          // deck units: a captain further off than this lets whoever is at the wheel, or nearer it, steer until he gets there
  repair: 2.5,          // seconds for one whole carpenter to mend it: about a turn, with his run to it
});

/**
 * Heaving guns over the side. Her captain may order any gun on her deck,
 * mounted or dismounted, cast loose and shoved overboard: two swabbers leave
 * whatever else they were at (only the helm comes first), put their shoulders
 * to it from inboard and run it out through her side. A gun gone lightens her
 * (shipyard.js, `lightened`): she gathers way and turns quicker, though her
 * top speed is as it was. For running for it, or to keep a gun from boarders.
 */
export const HEAVE = Object.freeze({
  crew: 2,              // swabbers to a gun
  time: 5,              // seconds for two whole men to shove a medium gun over; a gun of other weight by her mass
  behind: 1.3,          // deck units inboard of the gun the swabbers stand to push
  wreck: 1.5,           // deck units inboard of her port a dismounted gun lies, where they start to shove it from
  clear: 1.5,           // deck units outboard of her rail the gun is run to before she drops: her breech just over it
  knee: 0.6,            // share of the work (a turn's, for two men and a medium gun) that brings her only halfway to her
                        // rail, the heavy part, slewing her round on her trucks; the rest runs her out and over
});

/**
 * A jury mast. The first time a mast comes down, it hangs over her side by
 * its shrouds until her riggers (up to `crew`, fewer taking longer) haul in
 * its spars and step a jury mast on the stump from them: half the height, so
 * carrying less canvas. The second time it comes down there's no more to be
 * done: it hangs over the side until her swabbers cut it away (`CUT_AWAY`).
 * It drives and steers her by the canvas it carries, as any mast does: set so
 * a one-masted ship under her jury mast makes about half her speed and can
 * turn about half as far in a turn at it (her steering is worse, but she's
 * slower, and a slower ship turns more sharply).
 */
export const JURY = Object.freeze({
  crew: 6,              // most riggers at one jury mast, about her stump
  work: 72,             // man-seconds to step a jury mast in place of a mast of the average size for her rig (six whole
                        // men, 12 s, four turns); a bigger one of hers takes longer, by its share of her canvas
  height: 0.5,          // share of the mast's height she stands to (and of its yard's spread, as drawn)...
  spread: 0.84,         // ...and of each yard's canvas she can carry at that height: in all, 0.42 of the mast's canvas
});

/**
 * Cutting away a fallen mast. A jury mast brought down by the board (a mast
 * coming down the first time is jury rigged instead, `JURY`) hangs over
 * her side by its shrouds; her swabbers (up to `crew`, fewer taking longer)
 * go to the rail where it hangs with axes and cut it loose, and it goes over
 * with a splash, its weight off her (shipyard.js, `lightened`).
 */
export const CUT_AWAY = Object.freeze({
  crew: 4,              // most swabbers at one fallen mast, along her rail where it hangs
  work: 24,             // man-seconds to cut away a mast of the average size for her rig (four whole men, 6 s);
                        // a bigger one of hers takes longer, by its share of her canvas
});

/**
 * Bailing. While there's water in her hold, her bailers bail it with
 * buckets, every man left when their turn comes in the captain's order, each
 * throwing out a fixed little amount of water whatever her size: set so a
 * hundred whole men bailing would keep a ship of the line afloat against a
 * leak twice what her pumps can clear (more men than she carries). So a big
 * hold gains little by it; a small one, whose leaks are smaller, more.
 */
export const BAIL = Object.freeze({
  from: 0.02,           // share of her hold full from which there's water enough to dip a bucket in...
  until: 0.005,         // ...and below which they stop, once begun (so they don't keep downing buckets)
  rate: 0.028,          // water per second each whole man bails: a ship of the line's four pumps (2.8) over a hundred men
                        // (a man at a pump throws 0.35, twelve times as much)
  open: 8,              // times as much in an open boat: he only has to throw it over the gunwale
  spacing: 1.2,         // deck units between bailers, along her rails and in rows inboard of them
  inboard: 0.8,         // deck units inboard of her rail the first row of bailers stands
});

/**
 * Fire aboard (fire.js). Her deck is reckoned in squares: one alight burns until its fuel is gone, and then it's
 * charred through, too weak to stand on until her carpenters relay it. While it burns it may set light to any of the
 * eight about it, the likelier down the wind, the canvas over it, and in the end whatever stands on it.
 */
export const FIRE = Object.freeze({
  cell: 1.1,            // units a side of the squares
  burn: 8,             // seconds a square burns before it's charred through
  grow: 2,            // seconds a fresh fire takes to burn at its fiercest: until then it spreads, and shows, the less
  spread: 0.3,        // chance a second that a square burning its fiercest sets light to one beside it...
  corner: 0.6,          // ...and, as a share of that, to one at its corner
  leap: 2,              // hull to hull gap across which it takes hold of the next ship, as if her deck were a part of the same one,
  passing: 4,           // ...if neither moves past the other faster than this (units / second)...
  beside: 3,            // ...and the seconds they must lie so for it to take hold as readily as that: less at first, building up
  wind: 0.4,            // how much likelier that is straight down the wind, and less likely straight up it, as a share
  flood: Object.freeze([[0.9, 0.04], [0.7, 0.3]]), // her hold this full (a share) and more, the fire spreads at this share of its rate
  beat: 0.25,           // seconds between the rolls of the dice
  throws: 4,            // buckets of water that put a burning square out
  damp: 8,              // seconds a square put out is too wet to catch again
  run: 1.6,             // how much faster than at any other work a firefighter runs
  careful: 0.55,        // ...and, as a share of his pace, how slowly a man picks his way over charred deck
  fill: 0.2,            // seconds to dip a bucket in the sea and haul it up her side (it's thrown as he comes up to the fire, in no time)
  reach: 2.3,           // units a bucketful is thrown
  smother: 3,           // seconds a man cut off from the water takes to beat a fire as much as a bucketful would
  scorch: 2.5,          // seconds a man stands on a burning square before it's the end of him, if he hasn't got off it
  gear: 4,              // seconds a square must burn before a pump or the wheel on it is destroyed (her guns come through a fire)
  sail: 0.3,            // chance a second that a burning square beneath her canvas, at its fiercest, sets light to it
  canvas: 5,            // seconds a mast's canvas burns, whole
  mastBySail: 0.09,     // share of a mast's life (as shot takes it, `hp`) its burning canvas takes a second...
  mastByDeck: 0.12,     // ...and a fire at its foot
  mend: 2,              // man-seconds for a carpenter to relay a square charred through; one only scorched, by how black it is
  menders: 10,          // squares relayed at a time, a man to each
  wrights: 2,           // of them, how many leave the fire to relay the deck about a burnt wheel, as urgent as mending it
  magazine: 0.85,       // share of her deck, added up square by square, at which her magazine goes up with any of it alight, if she carries powder:
                        // a square alight or charred through counts whole, and one put out part burnt for as much as is black
  fuse: 0.9,            // seconds from the fire reaching it to the explosion, or what's left of the turn if that's less
  gutted: 0.9,          // share of her deck charred through at which, with no powder aboard, she burns to the waterline...
  settle: 4,            // ...and the seconds her hold then takes to fill
  set: 0.2,             // her captain ordering her burnt, fires are set in blocks of 2 by 2 squares over this share of her deck
  soaked: Object.freeze([[0.9, 0.9], [0.7, 0.85]]), // her hold this full (a share) and more, the fire spreads too slowly to be left to itself:
                        // her people go on lighting more of her, to have this share burning or burnt by the third turn (`train`)
  amidships: 0.28,      // and mostly amidships: how widely they're scattered about her middle, as a share of her length
  train: 6.2,           // seconds, from her being set alight so, before it can reach her powder: two turns to get her people off
});

/** Her magazine going up, reckoned for a frigate as built and scaled for any other ship by her weight (`burst` in fire.js). */
export const BLAST = Object.freeze({
  size: 0.35,           // the power of her weight against a frigate's that the explosion's size goes by
  survivors: 0.12,      // share of the men on her deck who live through it, to be picked up on a raft
  debris: 62,           // units from her middle that burning wreckage falls: it's flung nearly as far from a small ship, so
  wide: 0.4,            // ...it goes by this power of the explosion's size, for any smaller than a frigate's (`debrisReach`)
  light: 0.12,          // chance that a square of deck near its middle is set alight by it, falling away...
  fade: 1.6,            // ...to nothing at the edge, by this power of the share of the way there left
  ram: 16,              // units from her side within which the blast stoves in another ship as a ram from her would...
  blow: 0.7,            // ...as hard, close alongside, as this share of a full-speed ram square into her side
  shove: 7,             // units a second a ship of her own weight alongside is flung away
  // Men it kills outright on any deck or boat near her: each [units from her side, chance] in turn, for a frigate's
  // explosion; the distances go by its size.
  kill: Object.freeze([Object.freeze([5, 0.5]), Object.freeze([11, 0.25]), Object.freeze([18, 0.1])]),
});

/** A captain's order to scuttle his own ship: her sea cocks opened. */
export const SCUTTLE = Object.freeze({
  fill: 2.2,            // seconds an empty hold takes to fill
});

/** Water in the hold. The ship founders when it reaches capacity. */
export const HOLD = Object.freeze({
  capacity: 100,
  waterline: 2.2,       // a ball striking lower than this holes her below the waterline (a frigate's: a hull's own
                        // is in proportion to how high her side stands, `plan.freeboard`)
  pumps: [[12.6, 0, Math.PI / 2], [-7.1, 0, Math.PI / 2]], // x, y and the line of the brake (radians from fore and aft):
                        // one on the forecastle, one on the quarterdeck just abaft its break, both brakes athwartships;
                        // a shot can wreck one
  pumpCrew: 2,          // crew per pump
  pumpRate: 0.35,       // water per second pumped by each crew member
  plugRate: 0.0175,     // leak stopped per second by each carpenter (a pair works a leak: alone, he takes twice as long)...
  plugFrac: 0.0075,     // ...plus this fraction of what's left: big breaches are fothered fast at first
                        // A hole is patched when its leak reaches zero.
  pumpRepair: 60,       // carpenter-seconds to rebuild a wrecked pump: slower than plugging a shot hole
  pumpRepairCrew: 2,    // carpenters who can work on one pump at a time
  leakCrew: 2,          // carpenters to a leak: two plug it in good time (the second goes once every leak has one)
  openPlug: 9,          // times as fast a hole is stopped in an open boat, where it's right under her people's feet and they've whatever's to hand to stuff in it
  ramLeak: 6,           // leak from a full-power ram, scaled by how hard it was: a stove-in plank or two, not a breach
                        // her pumps can never answer, so a boarding has time to play out
  fastLeak: 3,          // water per second gaining on the pumps that shows as "++" on her card: taking on water fast
});

/**
 * The crew's duties in the order her captain wants them filled, most urgent
 * first: hands go to the first that needs them, and on down the list. Once
 * she's alongside the enemy with grappling ordered, the grapples come before
 * them all and aren't in the list. `helm` is the man at the wheel, the captain
 * himself while he can be. A captain may reorder them
 * (the crew orders on her condition panel); both ships start with this order,
 * and the computer shifts it each turn to what she needs (`planDuties` in
 * ai.js, `AI_DUTIES`). Whatever the order, once she's about to founder the
 * pumps, and of the carpenters' work the leaks and the pump repairs, go to the head of it.
 * `firefighters` fetch water from her side and throw it on a fire (`FIRE`),
 * only while there is one; `pumps` man the pumps; `marines` are the boarding party, who cross to the
 * enemy and fight hand to hand, when she's ordered to board, and otherwise stand to
 * repel boarders (while grappled or with enemies aboard); `activeGuns` load
 * and man the guns that could bear on the enemy soon; `idleGuns` load the
 * others (and spare hands stand by them once loaded); `stokers` carry a battery's shot to its furnace, and
 * red hot from there to its guns (`FURNACE`); `carpenters` mend
 * all that's broken in her, in the order of `CARPENTRY`; `swabbers` cut away fallen jury masts
 * (`CUT_AWAY`), and heave over any gun she's ordered over the side, which
 * comes straight after the helm wherever the duty stands (`HEAVE`);
 * `surgeon` sees to the fallen (`SURGEON`); `muskets` line the rail once the
 * enemy is within musket shot, or nearly (`MUSKET.standTo`), and until then
 * leave their hands to the duties below; `bailers` bail with buckets while
 * there's water in her (`BAIL`);
 * `idlers` hang about her deck (`IDLERS`) doing nothing, every hand left when their
 * turn comes: last, they're only the men with nothing else to do, but moved
 * up the list they take all the hands that would have gone to the duties
 * below them (above the muskets, nobody fires a musket).
 */
export const DUTIES = Object.freeze(['helm', 'firefighters', 'pumps', 'marines', 'activeGuns', 'stokers', 'carpenters', 'surgeon', 'idleGuns', 'oars', 'muskets', 'swabbers', 'bailers', 'idlers']);

/** Where the idle hang about her deck, scattered from stern to stem (`DeckPlan.idlers`). */
export const IDLERS = Object.freeze({
  pairEvery: 3,         // one in this many stands beside another, for company
  apart: 1.3,           // units between the two of them
  stray: 0.35,          // units a man may stand off the lines of the places on her deck, so they're never drawn up in ranks
  fewest: 8,            // a deck with fewer places than this to stand on (an open boat) has them along her middle instead
});

/**
 * The carpenters' work, most urgent first, whatever place in the captain's order their duty has: the smashed wheel, wrecked pumps, leaks,
 * then her sails (canvas mended, and jury masts stepped, `JURY`) and last her burnt deck. Each has its own most men at a job.
 */
export const CARPENTRY = Object.freeze(['helm', 'pumps', 'leaks', 'sails', 'deck']);

/**
 * The oars of a galley or gunboat. A bench to each pair, along her waist; a man at each oar pulls by his
 * `fitness`, and what they pull together against the rowers she was built for drives her (`speedCap`).
 */
export const OARS = Object.freeze({
  waist: 0.56,          // share of her length the benches run along, about her middle
  inboard: 0.9,         // units in from her rail a rower sits
  pivot: 0.25,          // share of her rowers' pull that lets her turn on the spot, backing one side and pulling the other
  stroke: 0.9,          // strokes a second, as the men's own pace (`CREW.animRate`) has it
  reach: 3.2,           // units an oar reaches out from her rail, as drawn
  loom: 0.45,           // units either side of a man alone in a boat to the looms of his pair of oars, as drawn
  sweep: 0.42,          // radians it swings fore and aft of square over a stroke
});

/**
 * When the computer's captain changes his crew's order of duties. Holed and
 * gaining water, he sends the carpenters to the leaks (and to wrecked pumps)
 * before the surgeons and the idle guns; sinking, before the guns too, so
 * only the pumps, and boarding or repelling while grappled, come first.
 */
/**
 * The range the computer's captain likes to lie at, as a share of `GUNS.range`, by the weight of her guns: light
 * guns, whose holes are small, close in to hurt her people; heavy ones can stand off and hole her.
 */
export const AI_RANGE = Object.freeze({ light: 0.36, medium: 0.45, heavy: 0.52, extraHeavy: 0.55, mediumMortar: 0.55, heavyMortar: 0.55 });

export const AI_DUTIES = Object.freeze({
  leakWater: 0.1,       // share of her hold full that sends the carpenters to the leaks ahead of the surgeons...
  leakInflow: 0.5,      // ...or the leaks running at this share of what her pumps can shift
  sinkWater: 0.4,       // share of her hold full that counts as sinking...
  sinkTurns: 12,        // ...or turns until she founders at the rate the water is gaining on full pumps
  bailWater: 0.75,      // share of her hold full at which, sinking, every hand bails ahead of the guns as well (a boat with
                        // no pump bails at once)
  juryBelow: 0.5,       // share of her canvas drawing below which, with a mast down to jury rig, the riggers come before the idle guns
});

/**
 * Masts, front to back. Canvas can be repaired; a fallen mast cannot.
 * `area` is its share of the driving canvas (speed); `steer` its share of
 * the turning power: the sails at either end do most of the steering.
 */
export const MASTS = Object.freeze([
  { name: 'Foremast', x: 7.5, area: 0.36, steer: 0.45, yard: 6.1 },
  { name: 'Mainmast', x: -1, area: 0.42, steer: 0.2, yard: 7 },
  { name: 'Mizzen', x: -9.5, area: 0.22, steer: 0.35, yard: 5.2 },
]);

export const RIG = Object.freeze({
  band: 3.2,            // a ball within this distance (along the hull) of a mast passes through its sails
  mastRadius: 1.2,      // ...and within this distance strikes the mast (or its shrouds and stays)
  mastBlow: [0.5, 1.5], // a strike does this range of its shot's `mast` blow: a glance off the shrouds, or square on the mast
  repairRate: 0.015,    // canvas repaired per second by each rigger
  riggersPerMast: 2,
});

/** What a ball does to the people and guns it passes. */
export const SHOT = Object.freeze({
  killRadius: 0.8,
  killChance: 0.62,    // at point blank; less at range
  splinterRadius: 1.4,  // flying splinters
  splinterChance: 0.22,
  gunRadius: 1.1,
  gunChance: 0.55,      // chance a gun the ball passes is dismounted
  pumpRadius: 1.1,
  pumpChance: 0.6,      // chance a pump the ball passes is wrecked
});

/**
 * Musketry. Hands with nothing else to do line the rail facing the enemy and
 * pick off her crew. Each ball is traced across the enemy's deck like a
 * cannonball, but it only harms the first man in its path.
 */
export const MUSKET = Object.freeze({
  range: 50,            // furthest a marksman will fire at a man
  standTo: 1.3,         // hands line the rail with their muskets once an enemy hull is within this many times that
  reload: 10,           // seconds to reload (+-20%)
  spread: 2 * DEG,      // aiming error (sd), across and up and down, from a rolling deck
  turnSpread: 4 * DEG,  // extra error per rad/s the firer's ship is turning
  hitRadius: 0.45,      // a ball passing this close to a man hits him...
  manHeight: 1.8,       // ...if it isn't too high or too low
  killChance: 0.4,      // a hit kills (or puts him out of the fight)
  past: 4,              // units beyond the man aimed at a ball that misses him may still strike another
  // A marksman holds his fire with one of his own side nearer his line than this (and as much again as his aim may be out by, at that distance)...
  clear: 0.6,
  look: 0.25,           // ...and looks again for a clear shot this many seconds later
});

export const RAM = {
  // Damage = maxDamage * (closing speed into the struck face / maxSpeed) ^ exponent * face multiplier.
  // A full-speed blow square into the side is close to fatal; a glancing brush is not.
  maxDamage: 90,
  exponent: 1.6,
  minClosing: atPace(2), // slower than this is just a bump
  face: { side: 1.0, stern: 1.1, bow: 0.35 },
  bite: 25 * DEG,       // a hull driven at a flatter angle than this to the side it meets (two ships side by side, whichever
                        // way they head) only grinds along it, and holes nobody
  strikerBow: 8,        // a striking point further forward than this (local x) counts as the prow
  scrapeMult: 0.12,     // a hull side or stern striking something is only a scrape
  rammerShare: 0.12,    // fraction of the damage the rammer's own bow takes
  // Momentum: along the line of the blow both hulls come to one speed, weighed by their mass (two equal
  // ships head to head both stop; into an equal's side, the rammer keeps half her way and shoves her
  // aside with the rest; a ship of the line into a gunboat's side hardly checks). Then the rammer's bow
  // crushes in, costing her this share of the way she has left for each unit of severity, against an
  // equal hull (a full-power ram into an equal's side stops her dead); a lighter hull costs her less,
  // a heavier more (`giveTo`).
  crush: 1.0,
  // Locked by a ram, the water bearing on a hull carried sideways drags both ships: per second, the way
  // they lose for each unit / second of their shared way across each keel, weighed by mass (two equal
  // ships, one hanging square across the other's bows and carried at 6, lose 6 a second on top of
  // GRAPPLE.brake; a ship of the line carrying a gunboat broadside at 12, under 3).
  sideDrag: 2,
  tangleAt: 0.1,        // a ram this hard (the share of maxDamage it would do square into a side: about 6 units / s
                        // closing) locks the hulls together, whatever face it strikes, for
  tangleTurns: 1,       // the rest of that turn and this many more: they drift as one, and men can cross
};

/**
 * Grappling. With the ships close and not passing too fast, a ship ordered to
 * grapple sends hands to her rail nearest the enemy to throw the irons. Once
 * they bite, the lines are hauled in, drawing the ships together at the points
 * where they were nearest, and the lashed ships sail at one speed. They stay
 * lashed while a single grappler of either ship holds on (and his captain
 * still wants it); when the last lets go, or falls, they can part.
 */
export const GRAPPLE = Object.freeze({
  crew: 4,              // hands who throw and hold the irons...
  dogged: 1,            // ...a rowing boat has one stand up to throw, and makes it fast to a thwart: nobody need hold it...
  consort: 1,           // ...but to a ship of her own side one throws a line, and it's made fast: nobody need hold it
  ready: 28,            // hull to hull gap at which they run to the rail, ready to throw
  reach: 20,            // furthest gap the irons can be thrown across: nearly two beams, on long lines
  maxRelSpeed: atPace(20), // units / second: passing faster than this, the irons won't hold (two ships at sailing speed
                        // passing head to head, or crossing at a right angle at 14, still can)
  throwTime: 0.5,       // seconds a grappler must have stood ready at the rail before he can throw
  toss: 4,              // a grappler this far along the deck from where the ships are nearest can still throw
  lookahead: 6,         // seconds ahead the grapplers judge where the ships will meet, and wait there
  standBy: 40,          // with her this close (hull to hull), the grapplers stand by at the waist on her side
  haul: 4,              // units / second the lines are hauled in, drawing the ships together
  rest: 0.5,            // the gap the lines are hauled down to
  // How the pull of a line or a locked ram moves a ship. Along her keel she gives freely; across it the water
  // holds her side (this much as readily), and she turns slowly (this fraction of a free plank's give).
  sideGive: 0.1,
  swingGive: 0.2,
  helm: 0.4,            // lashed, she turns at this fraction of her rate: she has the other ship to bring round too
  maxSwing: 0.2,        // radians / second: the fastest a line can swing a ship round, against the water
  reseat: 1.5,          // hulls touching but the line this much longer than its length (it runs round a hull):
                        // the irons shift to where the hulls meet
  jump: 2.5,            // a gap a man can leap, rail to rail...
  jumpTime: 0.9,        // ...in this many seconds
  cross: 10,            // a wider one, up to this, he crosses by the grappling ropes, hanging beneath one by hands and heels...
  climb: 2.2,           // ...and working along it at this many units a second (a wounded man slower)...
  space: 1.5,           // ...this far at least behind the man ahead of him
  landing: 3,           // over her rail, he makes for a spot this far inboard, not to stand in a heap at it
  rail: 1.5,            // a boarder this near the place to cross (or the rope's end) goes over
  fast: 3,              // seconds the lines to a ship burning by her captain's order, made fast for good, still hold with nobody at
                        // them once she's no longer to burn: time for hands to get to them
  match: 2,             // per second: how fast the lashed ships' speeds come together
  brake: 2.5,           // units / second lost each second while lashed (or locked by a ram), whatever her orders:
                        // hulls grinding and lines straining, she comes steadily to a stop (from 14 in about two turns)
});

/**
 * A tow line between two ships of one side (`tow.js`), thrown as the irons are (`GRAPPLE.reach`, `maxRelSpeed`,
 * `throwTime`), and giving to each ship as a grappling line does (`sideGive`, `maxSwing`).
 * Try changes to it on the test bench, lab/towing.html.
 */
export const TOW = Object.freeze({
  least: 6,             // the shortest line: thrown closer than this, there's some slack in it
  most: 60,             // the longest it can be veered to
  veer: 3,              // units a second it's paid out or hauled in, when a different length is wanted
  stretch: 2,           // units it gives as it comes taut...
  snatch: 14,           // ...taking this much off the speed they part at, each second; past that it holds hard
  recover: 1,           // units a second it draws them back to its length once stretched
  ease: 0.4,            // held back by a line, her sails win back this share a second of the way it costs her
  water: 0.12,          // drawn along by one, she loses only this share of her way a second, however short of sail...
  astern: 0.45,         // ...but dragged stern first she loses this much of it, so she's hard to move that way and soon stops
  swing: 0.5,           // how readily it turns her, of a free plank's give
  swingDrag: 0.8,       // share a second of her swinging that the water stops
  // A ship sailing into it: it's stretched round her till it parts. Half the one times the other is what it takes out of her
  // way (half her mass by the square of her speed): a gunboat pulling hard goes through it, a rowing boat never does.
  load: 8,              // the strain that parts it (a frigate's mass, times units a second each second)...
  parts: 2,             // ...and the units it has stretched by then
  spring: 0.4,          // easing, it pulls back with this share of what it took to stretch it
  aground: 1000,        // on the bottom she's this many times heavier on it, and isn't stirred at all
  fend: 3,              // hull to hull, how near they come before the hands at the rails fend off...
  sheer: 0.5,           // ...how readily they sheer off sideways, against how readily fore and aft...
  offing: 2,            // ...units a second they try to part them at, close to...
  shove: 9,             // ...units a second, each second, they can take off a ship coming in
  bump: 0.4,            // nearer than this the hulls bump, and stop dead against each other
});

/**
 * Boarding and hand-to-hand fighting. Each fight is one man against one: an
 * even chance, with each man's strength multiplied by what applies to him.
 */
export const MELEE = Object.freeze({
  reach: 0.9,           // a boarder this close to an enemy engages him
  // Seconds a fight lasts (+-20%): a turn or more, so both captains see it coming and can answer it.
  time: 3.75,
  stand: 5,             // hands standing to repel form up at least this far back from where boarders come over
  home: 1.1,            // a man on a deck of his own side's while a captain lives in her or a ship grappled with her fights this much harder...
  busy: 0.5,            // ...one caught at another job (not repelling boarders) this much worse...
  captain: 2,           // ...and a captain this much better
  // Ships grappled together, near enough to cross between, are one group. All of a side's in it yield together when its
  // hands on all their decks fall below this share of the enemy's there...
  surrender: 0.5,
  surrenderCaptain: 0.33, // ...or below this share while a captain of theirs lives...
  waver: 3,             // ...and it has gone on for this many seconds: a turn, so both captains see it coming
  // Boarders cut off on the enemy's deck yield when fewer than this share of her men there.
  isolated: 0.5,
});

/**
 * Rafts. When a ship goes down, every man standing on her deck gets away on a
 * raft (anyone in her hold goes down with her); a scuttled prize puts everyone
 * aboard on one, her prisoners too.
 * A raft drifts until a ship comes alongside and picks it up. It can't be shot.
 */
export const RAFT = Object.freeze({
  pickup: 3,            // a ship whose hull comes this close takes the raft aboard
  drift: 0.6,           // per second, the share of its way a raft loses
});

/**
 * The boats a ship carries: rowing boats (`HULLS.rowboat`) at their longest, hoisted in till they're wanted, each with a deck,
 * oars, holes and water of her own like any ship's. How many goes by the size of her deck, in a straight line from the
 * shortest sloop's to the longest ship of the line's (`boatsFor`, shipyard.js). A gunboat or a rowing boat carries none, being no more than a boat herself.
 */
export const BOATS = Object.freeze({
  few: 1,               // boats the shortest sloop carries...
  most: 5,              // ...and the longest ship of the line
  crew: 16,             // people a boat holds
  rowers: 2,            // hands who stay in her to bring her back: so she takes two fewer with her
  berth: 13,            // units of a ship's side a boat lying alongside takes up
  load: 7,              // seconds at most a boat waits alongside for hands on their way to her, once she has any to go with...
  after: 0.18,          // ...seconds between one man's leap and the next, in or out of her
  ground: 9,            // units off the place they land at that the next boat waits for her turn
  handy: 0.3,           // units from her place alongside that she's made fast there and her people begin to go up
  near: 8,              // units off it she ships her oars, and is hauled in...
  hauled: 9,            // ...so many units a second, over and above the ship's own way
  apart: 1.7,           // half the water across her each boat needs of every other...
  ends: 4.2,            // ...measured about her middle and about two points so far toward her ends
  shy: 17,              // units ahead her cox begins to give way to another boat, each keeping to his right
  flooded: 0.6,         // share of her pace lost with her full of water
  bailAt: 0.3,          // so full, all hands leave their oars to bail her...
  bailTo: 0.12,         // ...until she's down to this
  // Boats sent off together row in company, in two ranks, and go in together, bows on, side by side:
  abreast: 10.5,        // units from one to the next in a rank, room for both their oars...
  astern: 13.5,         // ...and from the first rank back to the second
  closing: 0.05,        // share of her pace a boat puts on, or takes off, for each unit she's behind her place in the company or before it...
  idling: 0.3,          // ...down to this, for the others to come up
  straggler: 0.45,      // one that can't make this share of a boat's pace (holed, or her rowers hit) is left to come on by herself
  breakOff: 34,         // units off the ship they're for that each makes for a place of her own at her side
  settled: 16,          // units off that place she no longer thinks of another
  bows: 4.4,            // units of a ship's side a boat bows on to it takes up
  sterns: 11,           // units further out she keeps at most, to pass astern of others bows on there
  backs: 1.1,           // seconds she backs water for, to get clear again...
  backing: 9,           // ...at so many units a second
  recall: 27,           // seconds a battery with its guns gone holds out for boats on their way to take its people off
});

/**
 * Sending hands between ships: to a consort, to take possession of a ship
 * that has struck, or to board an enemy. Alongside, they leap across, or go
 * over by lines passed between the ships; otherwise they pull across in the ship's own boats (`BOATS`), which go straight for
 * her, and can be fired on or sunk on the way; an enemy that runs into one is
 * boarded.
 */
export const TRANSFER = Object.freeze({
  minCrew: 5,           // hands each ship must be left with (or the strike limit and one more, if that's more)
  lineGap: 6,           // hull to hull gap the men cross by lines (at GRAPPLE.jump or less, leap) rather than take to a boat
  muster: 2,            // seconds at most a party going together waits for the last of them to gather
  // Friends grappled together who part share out their hands, so none is left with too few to fight on:
  spare: 3,             // hands over the fewest she fights on with a ship is sent, if they can be spared
  hurry: 2,             // times their pace about the deck that hands told off for another ship go at
  dash: 6,              // deck units / second they run for the rail: there's no time to lose
  hauled: 2.5,          // seconds at most it takes to haul one over on a line, if she's drawn too far off to leap
  // A ship going down among friends grappled with her, her people make for them (`#shelter`, boarding.js):
  leaveBy: 3,           // seconds' run from the rail nearest her friend, at most: any further off, a man jumps and swims
  toRail: 7,            // deck units / second he runs for the side to jump
  air: 0.6,             // seconds he's in the air,
  leapOut: 2.6,         // and units out from her side he comes down
  overWithin: 0.85,     // seconds over which they jump, one after another
  swimSpeed: 5,         // units / second he swims, and as much more as his friend draws away from him,
  swimWithin: 8,        // or faster, if that wouldn't bring him to her in about so many seconds: he always gets there
  swimUp: 0.8,          // seconds to be got up her side
  swimOver: 6,          // seconds after a ship begins to go down that he can swim straight over her
  swimSkirt: 40,        // seconds he'll go round the hulls in his way before he makes straight for her
  boatSpeed: 20,        // units / second: 10 knots, under oars
  boatAccel: 30,        // units / second each second: they bend to the oars at once
  boatTurn: 4,          // radians / second the boat can turn: she spins on her own length
  boatClear: 1.5,       // water (units) her cox keeps between her side and the hull of any ship in his way, pulling round her,
  boatAhead: 18,        // and how far ahead he looks for one
  boatHeight: 1.4,      // shot lower than this over the water strikes her
  besideGap: 0.5,       // units of water between her side and a boat lying alongside, or one that ships are passing
  arrive: 2,            // a boat this near a ship's hull comes alongside her
  turnAt: 6,            // units short of a point her course turns at that she makes for the next
  ashore: 0.25,         // seconds between one rank and the next getting out of her, to go up to a battery on foot
  abreast: 3,           // men in a rank of a party on foot, where the way's wide enough...
  elbow: 1.1,           // ...and units between one of them and the next
  strokes: 2.4,         // strokes of her oars a second, pulling hard (for the drawing: her speed is boatSpeed)
  gunsAt: 2,            // guns of a ship that may fire at one boat each AIM.memory seconds
});

export const SIDES = ['port', 'starboard'];
/** Her bow guns' battery: chasers, or an oared hull's slide gun and the light guns beside it, firing ahead. */
export const BOW = 'bow';
/** Every battery a ship may have: her broadsides, then her bow guns. */
export const BATTERIES = [...SIDES, BOW];
/** Which way a battery's guns point, in radians from her heading: the broadsides square out of her sides (a bastion's, on a ship of `plan`, as its walls face), the bow guns along her keel. */
export const facingOf = (side, plan = null) => (side === BOW ? 0 : (side === 'starboard' ? 1 : -1) * (plan?.splay ?? Math.PI / 2));
/** How far either way of its facing a battery's guns can be trained, on a ship of `plan` (a mortar has an arc of its own). */
export const arcOf = (side, plan = null) => (plan?.fort ? FORT.arcHalf : side === BOW ? (plan?.mortar ? MORTAR.arcHalf : CHASER.arcHalf) : GUNS.arcHalf);
/** Whether a gun loaded with `loaded` will do for the shot `want` its captain has chosen: red-hot shot and cold round shot each do for the other. */
export const servesFor = (loaded, want) => loaded === want || (!!loaded && isRound(loaded) && isRound(want));
/** Whether a kind of shot is a single round ball, hot or cold. */
export const isRound = (kind) => kind === 'round' || kind === 'hot';
/** The nearest a battery can throw its shot: on a ship of `plan`, her mortar's shortest range, else as near as you like. */
export const nearestOf = (side, plan = null) => (side === BOW && plan?.mortar ? MORTAR.minRange : GUNS.minRange);
/** World units a second in a knot: a frigate's top speed of 15 is about 7 knots. */
export const KNOT = 2;
/** A speed in whole knots, as a captain would give it: under way is never less than one. */
export const knotsOf = (v) => (v < 0.05 ? 0 : Math.max(1, Math.round(v / KNOT)));

/**
 * Fleets in line ahead. A captain may form two or more of his ships into a
 * fleet under one of them, her flagship: each of the others keeps station in
 * a line astern of her, sailing the very track she sailed and putting her helm
 * over where the flagship put hers. Each keeps a quarter of her own length of water
 * between her bow and the stern of the ship ahead. A ship not yet in the line
 * sails for her place in it (her station, at the end of the turn), comes up to
 * it, stops there and swings round to the line's heading, then follows on.
 */
export const FLEET = Object.freeze({
  gap: 0.25,            // water between a ship's bow and the stern of the ship ahead, in lengths of her own...
  gapLeast: 6,          // ...but never less than this (units): the smallest hulls would run aboard each other as they turned
  trailStep: 1,         // units: how often the flagship's wake is marked, for the line to follow
  look: 6,              // units ahead along the track a follower's helmsman steers for, at least...
  lookTime: 0.5,        // ...or this many seconds of her way, if that's further
  slack: 1.15,          // a follower may put her helm over this much harder, for a moment, than a whole turn allows:
                        // enough to hold the line where the flagship turned at her hardest
  onLine: 4,            // a ship lining up this close to the line (units)...
  onHeading: 20 * DEG,  // ...and this near its heading has taken her station
  offLine: 10,          // a ship in the line pushed or held this far off it (units)...
  offHeading: 40 * DEG, // ...or turned this far off its heading falls out, and lines up again
  window: 40,           // units either side of her station along the line a ship in it is looked for
  closeUp: 0.5,         // a ship astern of her station (or ahead of it) ends the turn faster (or slower) than the
                        // flagship by enough to close this share of the distance in one turn
  keepClear: 40,        // making for her station, she keeps this far (centre to centre) from the courses of the ships ahead...
  crowd: 60,            // ...coming nearer costs up to as much as this many units further from her station
  reorder: 20,          // units: ships lining up change places in the line only if it saves them this much sailing between them
  aim: 25,              // making for her station: ending a radian off pointing at it costs as much as this many units further off
  aimFrom: 30,          // (in full once she's this far off it);
  square: 12,           // and a radian off the line's heading costs as much as this many units off it...
  squareFrom: 60,       // ...once she's within this many units of it; further off, each unit of speed short of
  steerage: 4,          // steerage way (SHIP.minSpeed) costs as much as this many units, so she gets under way
  joinReach: 5,         // a ship lining up whose course passes this close to her station can stop there...
  brake: 8,             // ...taking the last of her way off over this many units as she comes up to it...
  pivot: 90 * DEG,      // ...then swinging to the line's heading at this rate (radians a second), warped round where she lies
  tail: 200,            // units of the flagship's wake kept beyond the last station
  // Keeping a fleet together, after the way of fleets in the age of sail:
  formPace: atPace(12),  // while any ship is still lining up, the flagship sails no faster than this (speed),
                        // nor ever faster than the slowest ship in the fleet can (her top speed)
  press: 1.2,           // a ship lining up crowds on sail: her top speed and the way she can gain in a turn, times this
  snap: 6,              // a ship lining up that ends a turn within this many units of her station...
  snapHeading: 30 * DEG, // ...and this near the line's heading is laid in it, at the flagship's speed
  snapClear: 1,         // units of water she must then have from every other hull
});

/** The most ships a side may bring. */
export const SQUADRON_MAX = 16;

/**
 * Deployment, before the first turn. Each side places its ships anywhere in
 * its own zone, at any heading, unseen by the other; open water lies between
 * the zones so neither can deploy alongside the enemy.
 */
export const DEPLOY = Object.freeze({
  width: 240,           // each zone's length, across the line between the two zones
  depth: 110,           // and its depth, toward the enemy
  gap: 150,             // open water between the zones: more than a broadside's reach
  aside: 20,            // units between the two sides' zones and the neutrals', off to one side of the field
  clear: 3,             // units of water a ship deployed must keep from each of her consorts
  turnIn: 0.35,         // radians: ships start in line along their zone, turned this far in toward the enemy
  margin: 4,            // units kept between a squadron too big for one line, laid in rows, and the zone's edges
  squat: 0.8,           // a zone is made wider rather than deeper than this share of its width
  fitStep: 3,           // units: the steps in which a fleet formed while deploying is moved to find room for it
  offing: 20,           // units of water deeper than any ship draws kept round each ship as her side is first laid...
  ahead: 50,            // ...and round a point this far ahead of her middle, so she has room to get under way
  offshore: 20,         // attacking a port, units between his zone and the edge of the map he comes in by, and those at either end of it...
  standOff: 100,        // ...and between the front of it and the furthest that any of the port's batteries can reach toward him
  shore: 20,            // ...and a battery of a port's may stand so far off its waterline, units, and twice as far inland
  slip: 260,            // units: ships at anchor in one, in the computer's hands, slip their cables as an enemy comes this near
  way: Object.freeze([0.4, 0.9]), // the share of her best speed the computer's ships start with: between these
});

/** What the French are about in a battle of the campaign till they know he's there (`errand.js`). */
export const ERRAND = Object.freeze({
  day: 240,             // units: how far off they sight him by day...
  night: 130,           // ...and by night
  front: -75,           // units from the front of their half of the map...
  off: Object.freeze([60, 200]), // ...they're met between, further in than that
  abroad: 260,          // ...and so far to either side of its middle
  start: 420,           // one seen across the map starts about this far to one side of its middle, to leave it by the other
  apart: 48,            // units an escort keeps from the ship she's with
  alongside: 22,        // ...and one hove to beside a neutral, from her side
  pace: 0.6,            // share of her best speed any of them makes till then
  beat: 260,            // units about where she began that one cruises up and down...
  over: 120,            // units from where she's to leave the map that one sails straight on over it
  near: 70,             // ...going on to the next place within this of the last...
  turns: 10,            // ...or after so many turns
  room: 14,             // units of water deeper than she draws that each is found with ahead of her...
  ahead: 40,            // ...so far ahead of her middle
  offshore: 60,         // units from the edge of the map
});

/**
 * Where the map ends: every battle is fought inside the same square of sea, centred on the middle of the field
 * and big enough for the largest squadrons' deployment zones with sea room behind them. A ship whose middle
 * sails off any edge of it, free of the enemy and with all her people aboard, gets clear away and is out of the
 * battle; until she may go, she's held at the edge.
 */
export const MAP = Object.freeze({
  half: 800,            // units from the middle of the field to each edge: the square is twice this a side
  fade: 80,             // ...and how far past an edge the picture of it has faded wholly away: nothing's drawn beyond
});

/**
 * The way out of a battle of the campaign that has one (`WayOut`, wayout.js): his ships may leave the map by one side of it only, and once what he came for is done they're clear
 * as soon as they're past a line this side of it, as far in as he'd have shaken anybody off.
 */
/** What Nelson has to teach a captain, once he's fetched (`Ship.inspire`): every ship of theirs sails so many times as fast, her boarders fight so many times as well on an enemy's deck, and only yield there with fewer than this share of the enemy's hands against them, captain or no captain. */
export const TOUCH = Object.freeze({ pace: 1.2, attack: 2, yields: 0.25 });

/** A party ashore on the beach (`Boarding.putAshore`): seconds after the alarm before the first of them starts for their boat, units each strays from her bow till then, and how far off her they are at least; the chart's height where it's dry underfoot, and where the beach ends; and how far from the spot given a beach is looked for, units. */
export const ASHORE = Object.freeze({ wakes: 1.5, strays: 9, off: 7, dry: 0.02, beach: 0.3, seek: 120 });

export const WAY_OUT = Object.freeze({
  in: 330,              // units: how far inside the edge of the map the line lies, in open water
});

/** How far a world point lies inside the map's edge: negative once it's off the map. */
export function edgeGap(x, y) {
  return MAP.half - Math.max(Math.abs(x), Math.abs(y));
}

/**
 * The island (`chart.js`, `settings.terrain`). Its shore is a hard edge: no hull goes over the waterline drawn on
 * the chart, nor through a rock standing in the sea, and a ship driven onto either strikes as if she had rammed a hull
 * that never gives. Shot strikes whatever stands higher than the ball: the beach, the jungle or a rock.
 */
export const TERRAIN = Object.freeze({
  sundries: 10,         // MB a map holds besides what's weighed (`Land.cost`): the captains' charts of the way round,
                        // the lists of its trees and rocks (6 to 13, by the map)
  give: 2,              // how readily a hull gives to the land: twice what she gives to an equal ship (`giveTo`), as
                        // to a hull of endless weight, so she takes the whole blow herself
  rock: 1,              // share of that blow that holes her on a rock or a skerry...
  sand: 0.2,            // ...and on the solid ground behind the beach (the sand itself only holds her: `GROUND`)
  beach: 1.2,           // units: how high the beach stands over the water, for shot (a ball skims over it)...
  wood: 9,              // ...and the jungle and the high ground behind it, the trees' height (it stops a ball)
  house: 6,             // ...a town's houses and its walls (`town.js`): over any gun on low ground, and under one a level up...
  keep: 8.5,            // ...its castle...
  mole: 4.5,            // ...and its mole, with the storehouses on it
  crag: 9,              // ...and a desert's outcrops of bare rock, whose blocks stand about as high (its sand is all as low as a beach)
  stoneFoot: 0.3,       // how far out from such an outcrop the bottom is rock: a share of its breadth, near enough
  woodFrom: 0.15,       // the chart's height where the jungle begins behind the beach
  grassFrom: 0.1,       // ...and where the sand gives way to grass (a ball there throws up earth, not sand), solid to a hull
  skerryFoot: 2.5,      // a skerry's foot: the rock shelving round it, out to this many times its size, is a rock bottom
  lineStep: 3,          // units between the points a gun captain looks along his line of fire for land in the way
  field: 4,             // units a side of the cells of the chart's distance-to-land field (the AI's sea room)
  sounding: 0.02,       // chart depth: draughts are rounded up to this for the AI's fields of water too shallow for her
  // The AI's seamanship: score lost for a move that runs her ashore, for each unit she comes within `near` units
  // of the land (`margin`), and for one that leaves no turn next time that keeps her off (`trap`: hard over either
  // way or straight on, every one runs her ashore).
  ashore: 3000,
  margin: 14,
  near: 30,
  trap: 1500,
  embay: 400,           // ...and up to this for one that leaves her without steerage way, the land close ahead
  boatLook: 12,         // units ahead a boat's cox looks for the shore, to pull round it...
  boatRoom: 2.5,        // ...keeping this much water between her and it
});

// The computer's captains' chart of the way round the land (`navigate.js`): how far a place lies as she sails.
export const NAV = Object.freeze({
  cell: 8,              // units a side of its squares, over the whole map
  room: 36,             // units of water a square must have off any land or rock to be sailed through: the sea
                        // room the captains keep (`TERRAIN.near`) and a hull's half beam beyond it
  berth: 24,            // units beyond that over which the way round costs more the nearer the land, up to twice
  line: 24,             // units off the land a straight course must keep for the way to count as clear
  reach: 12,             // squares about a place close under the land looked over for open water to reckon from
  kept: 32,             // fields kept, from the places last asked about (each 80 KB)
  // The same for a ship's boat, which goes close in under the land, and into any harbour: her own `room`, `berth` and `line`.
  boat: Object.freeze({ room: 4, berth: 10, line: 1.5 }),
  cox: 0.3,             // seconds between one look at it and the next by a boat's cox, with land across his way...
  coxLook: 13,          // ...who steers for the best water this far off
});
