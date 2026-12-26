/**
 * How often the map is drawn: at every beat of the screen, but never more than
 * 60 times a second, on a phone whose screen beats faster too. Nobody could tell
 * more from it, and it would only wear down the battery. Only the drawing is
 * spared: the rules go by the time that has passed, so a turn takes just as long.
 */

export const BEAT = {
  fps: 60, // frames a second at most
  slack: 0.002, // s: a beat this near its time is on it (a screen's beats are never quite even)
};

/** Keeps the time for the loop in `main.js`. */
export class Pace {
  constructor() {
    this.since = 0; // s since the last frame
    this.due = 0; // s gone toward the next: what's left over is carried on, so a screen of 90 beats a second still gets its 60 frames
  }

  /** A beat of the screen, `dt` seconds after the last: how long a frame to run now, or 0 to let this beat go by. */
  beat(dt) {
    const frame = 1 / BEAT.fps;
    this.since += dt;
    this.due += dt;
    if (this.due < frame - BEAT.slack) return 0;
    // (After a late frame no more than one is owed: there's no making up for lost time.)
    this.due = Math.max(0, Math.min(frame, this.due - frame));
    const run = this.since;
    this.since = 0;
    return run;
  }
}
