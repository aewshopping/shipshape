// Whether anybody has the page before him. Behind another tab or another app, or on a phone put away, the game should do nothing at all: no
// land painted, no surf sounding. The browser stops the frames of itself, but not the sound (and a page that's sounding is never put to sleep, so everything else runs on with it),
// nor work done in between the frames or by hands below (workers). So whatever goes on without a frame asks here first.

const heeding = new Set();

/** Whether the page is out of sight. (Never, with no page: below, in a worker, or headless.) */
export const asleep = () => typeof document !== 'undefined' && document.hidden;

/** Call `fn(asleep)` whenever the page goes out of sight or comes back. Gives a way to leave off. */
export function onSleep(fn) {
  heeding.add(fn);
  return () => heeding.delete(fn);
}

/** Wait, if the page is out of sight, till it's back. */
export const woken = () => new Promise((go) => {
  if (!asleep()) { go(); return; }
  const leave = onSleep((away) => { if (!away) { leave(); go(); } });
});

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { for (const fn of [...heeding]) fn(asleep()); });
