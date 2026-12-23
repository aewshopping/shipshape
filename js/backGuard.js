// Keeps a battle from being lost to the browser's Back: on a phone a swipe in
// from the edge of the screen, meant to pan the map, goes back a page. No page
// can forbid the swipe itself everywhere, so while a battle's on we lay a few
// entries of our own in the browser's history, all of them this same page: going
// back only uses one up, and the battle never notices.

/** Entries laid under a battle: this many swipes in a row, with no touch of the page between them, are still harmless. */
const DEPTH = 5;
/** What marks an entry as ours, holding how deep it lies (`history.state`). */
const MARK = 'shipshapeDepth';

export class BackGuard {
  /** @param {() => void} onBack the player went back in the middle of a battle (and is still in it) */
  constructor(onBack) {
    this.held = false;
    window.addEventListener('popstate', () => {
      if (this.held) onBack();
    });
    // The entries used up are laid again at the player's next touch, never sooner: browsers pass over any a page
    // adds without one, and would then leave the game after all.
    for (const type of ['pointerup', 'click', 'keydown']) {
      window.addEventListener(type, () => this.#lay(), { capture: true, passive: true });
    }
    this.release(); // the page reloaded in mid-battle: the old entries are still there
  }

  /** How many of our entries lie between here and the page the player came to the game by. */
  get #depth() {
    return history.state?.[MARK] ?? 0;
  }

  /** Lay entries up to the full depth, while there's a battle to keep. */
  #lay() {
    if (!this.held) return;
    try {
      while (this.#depth < DEPTH) history.pushState({ [MARK]: this.#depth + 1 }, '');
    } catch { /* a browser that won't have it: Back works as it always did */ }
  }

  /** A battle begins (at a tap): Back no longer leaves the page. */
  hold() {
    this.held = true;
    this.#lay();
  }

  /** The battle's done with: take our entries up again, so Back leaves the start screen as from any page. */
  release() {
    this.held = false;
    if (this.#depth) history.go(-this.#depth);
  }
}
