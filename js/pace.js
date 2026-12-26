/**
 * How often the map is drawn. As a rule at every beat of the screen; but in a
 * battle too heavy for the device frames come late by fits and starts, and it's
 * that unevenness the eye takes for a stutter. Then the game holds to a steady
 * 30 a second, half the drawing, until it has room to spare again. Only the
 * drawing is spared: the rules go by the time that has passed, so a turn takes
 * just as long.
 */

/**
 * When to hold back, and when to let go. The share of late frames is what tells most: the script's own time
 * (`heavy`, `easy`) leaves out what the graphics chip has to do.
 */
export const BEAT = {
  fps: 30, // frames a second while holding back
  slack: 0.004, // s: a beat this near its time is on it (a screen's beats are never quite even)
  late: 0.024, // s between two beats of the screen: over this one was missed, for a game at 60 a second
  away: 0.25, // s: a gap this long is the page out of sight, or one long piece of work, and says nothing of the battle
  look: 0.5, // s of sailing judged at a time
  lateShare: 0.2, // hold back once this share of the beats come late
  heavy: 0.014, // s of script a frame, on average, that alone is too much for 60 a second
  easy: 0.009, // s of script a frame, with two frames' rules in it, that would leave room to spare at 60
  easyLate: 0.05, // and no more than this share of the beats late
  wait: 3, // s of easy sailing (about a turn) before trying every beat again
  waitMost: 12, // s: each try that fails doubles the wait, to no more than this
  relapse: 10, // s of sailing: held back again sooner than this, the try has failed
};

/** Keeps the time for the loop in `main.js`, and judges by how late the beats come whether to hold back. */
export class Pace {
  constructor() {
    this.owed = 0; // s since the last frame
    this.reset();
  }

  /** A new battle: every beat, till it proves too much. */
  reset() {
    this.steady = false; // whether the game is holding to `BEAT.fps`
    this.wait = BEAT.wait;
    this.eased = 0; // s of easy sailing while held back
    this.free = Infinity; // s sailed since last let go
    this.#clear();
  }

  /**
   * A beat of the screen, `dt` seconds after the last: how long a frame to run now, or 0 to let this beat go by.
   * `sailing`: only while the ships sail is the whole battle at work, so only then is it judged; between turns the
   * pace stays as it was, or each turn would begin with a stutter while it was found out again.
   */
  beat(dt, sailing) {
    if (!sailing || dt > BEAT.away) this.#clear();
    else {
      this.beats++;
      this.span += dt;
      if (dt > BEAT.late) this.late++;
      if (this.span >= BEAT.look) this.#judge();
    }
    this.owed += dt;
    if (this.steady && this.owed < 1 / BEAT.fps - BEAT.slack) return 0;
    const run = this.owed;
    this.owed = 0;
    return run;
  }

  /** How long the frame just run took the script (s). */
  worked(s) {
    this.work += s;
    this.frames++;
  }

  #clear() {
    this.beats = this.late = this.span = this.work = this.frames = 0;
  }

  #judge() {
    const late = this.late / this.beats;
    const work = this.frames ? this.work / this.frames : 0;
    const { span } = this;
    this.#clear();
    if (!this.steady) {
      this.free += span;
      if (late < BEAT.lateShare && work < BEAT.heavy) return;
      this.steady = true;
      this.eased = 0;
      this.wait = this.free < BEAT.relapse ? Math.min(BEAT.waitMost, this.wait * 2) : BEAT.wait;
      return;
    }
    this.eased = late <= BEAT.easyLate && work < BEAT.easy ? this.eased + span : 0;
    if (this.eased < this.wait) return;
    this.steady = false;
    this.free = 0;
  }
}
