// Tunable game constants. World units: a ship is ~34 units long.
// Both ships use exactly these values: there are no per-side stats.

export const DEG = Math.PI / 180;

/** Seconds of simulated time that play out each turn. */
export const TURN_TIME = 3;

/** Fixed simulation step (seconds). */
export const SIM_STEP = 1 / 60;

export const SHIP = Object.freeze({
  length: 34,
  beam: 11,
  minSpeed: 8,          // units / second
  maxSpeed: 25,
  // Max heading change in one turn. A square-rigger can't pivot on the spot:
  // even at its slowest it needs several turns to come about.
  turnAtMinSpeed: 55 * DEG,
  turnAtMaxSpeed: 28 * DEG,
  maxHealth: 100,
  maxSails: 100,
  startSpeed: 14,
  // Momentum: how much the speed can change from one turn to the next
  // (the change is spread smoothly across the turn).
  accel: 6,             // max speed gained per turn (scaled down by sail damage)
  decel: 7,             // max speed lost per turn
  sailSpeedExponent: 0.6, // top speed = maxSpeed * sailFraction ^ this
});

/** Hull and rigging volumes, in ship-local coordinates (x forward, y starboard, h up). */
export const HULL = {
  top: 6,               // balls below this height can strike the hull
  bowStart: 0.5,        // fraction of half-length where the bow section begins
  // Convex outline used for ship-to-ship collisions (x forward, y starboard).
  outline: [
    [-16.5, -5], [-12, -6], [5, -6], [11, -4.2], [17.5, 0],
    [11, 4.2], [5, 6], [-12, 6], [-16.5, 5],
  ],
};

export const RIGGING = {
  xMin: -14,
  xMax: 12,
  halfWidth: 8.5,       // square sails are wider than the hull
  hMin: 6.5,
  hMax: 33,
};

/** Damage multiplier by the face of the hull a ball enters through. */
export const HIT_FACE = {
  stern: 1.75,          // raking fire through the stern windows
  bow: 1.25,
  side: 1.0,
  deck: 1.0,            // plunging shot
};

export const GUNS = Object.freeze({
  range: 125,           // max broadside range (same for both ships)
  minRange: 8,
  arcHalf: 30 * DEG,    // guns can be trained this far either side of the beam
  reload: 7.0,          // seconds to reload one side after firing
  switchTime: 4.5,      // seconds to draw and reload a loaded side with the other shot
  perSide: 5,           // cannons per side
  ballSpeed: 140,       // horizontal speed of a cannonball
  gravity: 80,          // purely visual arc height
  muzzleHeight: 3,
  spreadBase: 1.4 * DEG,
  spreadAtRange: 4.5 * DEG, // extra angular spread at maximum range
  spreadPerTurnRate: 12 * DEG, // extra spread per rad/s of turning: a steady platform shoots straighter
  rangeError: 0.06,     // +- fraction of distance
  stagger: 0.07,        // seconds between each cannon in a broadside
  // Damage falls off with distance travelled: this multiplier at point blank...
  closeMult: 1.6,
  // ...and this at maximum range.
  farMult: 0.6,
});

/** What each kind of shot does. Damage values are per ball before range/face multipliers. */
export const AMMO = Object.freeze({
  round: {
    name: 'Round shot',
    hull: 7,            // solid iron balls smash timbers
    sails: 3,           // and punch small holes in canvas
    range: 1.0,         // fraction of GUNS.range
    spread: 1.0,
    aimHeight: [1, 4.5],
    passesSails: true,  // carries on through the canvas
  },
  chain: {
    name: 'Chain shot',
    hull: 2,            // two half-balls on a chain: poor against oak
    sails: 13,          // but scythes through rigging
    range: 0.75,        // tumbles, so it carries less far
    spread: 1.5,
    aimHeight: [10, 22],
    passesSails: false, // tangles in the rigging
  },
});

export const RAM = {
  // Damage = maxDamage * (closing speed into the struck face / maxSpeed) ^ exponent * face multiplier.
  // A full-speed blow square into the side is close to fatal; a glancing brush is not.
  maxDamage: 90,
  exponent: 1.6,
  minClosing: 2,        // slower than this is just a bump
  face: { side: 1.0, stern: 1.1, bow: 0.35 },
  strikerBow: 8,        // a striking point further forward than this (local x) counts as the prow
  scrapeMult: 0.12,     // a hull side or stern striking something is only a scrape
  rammerShare: 0.12,    // fraction of the damage the rammer's own bow takes
  rammerSlow: 0.8,      // the rammer loses up to this fraction of its speed (head-on)
  shove: 0.45,          // fraction of the closing speed imparted to the victim as a shove
};

export const SIDES = ['port', 'starboard'];
