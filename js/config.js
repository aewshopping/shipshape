// Tunable game constants. World units: a ship is ~34 units long.

export const DEG = Math.PI / 180;

/** Seconds of simulated time that play out each turn. */
export const TURN_TIME = 3;

/** Fixed simulation step (seconds). */
export const SIM_STEP = 1 / 60;

export const SHIP = {
  length: 34,
  beam: 11,
  minSpeed: 8,          // units / second
  maxSpeed: 25,
  turnAtMinSpeed: 110 * DEG, // max heading change in one turn when slow
  turnAtMaxSpeed: 30 * DEG,  // ...and when fast
  maxHealth: 100,
  maxSails: 100,
  startSpeed: 14,
  // Momentum: how much the speed can change from one turn to the next
  // (the change is spread smoothly across the turn).
  accel: 6,             // max speed gained per turn (scaled down by sail damage)
  decel: 7,             // max speed lost per turn
  sailSpeedExponent: 0.6, // top speed = maxSpeed * sailFraction ^ this
};

/** Hull and rigging volumes, in ship-local coordinates (x forward, y starboard, h up). */
export const HULL = {
  top: 6,               // balls below this height can strike the hull
  bowStart: 0.5,        // fraction of half-length where the bow section begins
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
  stern: 2.0,           // raking fire through the stern windows
  bow: 1.25,
  side: 1.0,
  deck: 1.0,            // plunging shot
};

export const GUNS = {
  range: 125,           // max broadside range
  minRange: 8,
  arcHalf: 33 * DEG,    // half-width of each broadside arc, measured from the beam
  reload: 4.0,          // seconds to reload one side
  perSide: 5,           // cannons per side
  ballSpeed: 140,       // horizontal speed of a cannonball
  gravity: 80,          // purely visual arc height
  muzzleHeight: 3,
  damageMin: 5,
  damageMax: 7,
  spreadBase: 1.6 * DEG,
  spreadAtRange: 5 * DEG, // extra angular spread at maximum range
  rangeError: 0.07,     // +- fraction of distance
  stagger: 0.07,        // seconds between each cannon in a broadside
  highAimChance: 0.3,   // fraction of balls laid high, into the rigging
  sailDamageMin: 5,
  sailDamageMax: 8,
};

export const RAM = {
  prow: 19,             // distance from centre to the striking point of the prow
  damagePerSpeed: 1.6,  // damage per unit of closing speed
  minClosing: 3,        // slower than this is just a bump
  face: { side: 1.0, stern: 1.3, bow: 0.4, deck: 1.0 },
  rammerShare: 0.15,    // fraction of the damage the rammer's own bow takes
  rammerSlow: 0.75,     // the rammer loses this fraction of its speed
  victimSlow: 0.8,
  cooldown: 1.5,
};

export const COLLISION = {
  radius: 6.5,          // each hull is approximated by three circles of this radius
  offset: 10,           // ...at the centre and this far fore and aft
  damage: 1,            // side-to-side scrapes (prow rams are handled by RAM)
  cooldown: 0.6,
};

export const SIDES = ['port', 'starboard'];
