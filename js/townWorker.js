// One of the hands below who paint a port's town (townArt.js), so no frame waits for it. Told its plan and which strips of it are his, he sends each strip of it as it's done. Told to
// hush (the page is put away, `awake.js`), he stops where he is till he's told to go on.

import { Plinth } from './bluffs.js';
import { paintTown } from './townArt.js';

/** Milliseconds he works before he listens for a word from above. */
const HEED = 100;
let hushed = false, goOn = null;
/** A moment to hear one. */
const listen = () => new Promise((go) => setTimeout(go));

onmessage = async ({ data: { plan, clear, strips, hush } }) => {
  if (hush !== undefined) {
    hushed = hush;
    if (!hush) goOn?.();
    return;
  }
  const done = (part) => postMessage(part, [part.walk.buffer, ...part.squares.filter(Boolean).map((s) => s.buffer)]);
  let since = performance.now();
  for (const _ of paintTown(plan, clear.map((p) => new Plinth(p)), done, strips)) {
    if (performance.now() - since < HEED) continue;
    await listen();
    while (hushed) await new Promise((go) => { goOn = go; });
    since = performance.now();
  }
};
