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
  damageMin: 4,
  damageMax: 6,
  spreadBase: 1.6 * DEG,
  spreadAtRange: 5 * DEG, // extra angular spread at maximum range
  rangeError: 0.07,     // +- fraction of distance
  stagger: 0.07,        // seconds between each cannon in a broadside
};

export const COLLISION = {
  radius: 6.5,          // each hull is approximated by two circles of this radius
  offset: 9,            // ...placed this far fore and aft of centre
  damage: 3,
  cooldown: 0.6,
};

export const SIDES = ['port', 'starboard'];
