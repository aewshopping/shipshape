// One of the hands below who paint a port's town and what lies about it (townArt.js), so no frame waits for it. Told the plans of them, and then some strips of one to do, he sends each strip as it's done, and is given more. Told to
// hush (the page is put away, `awake.js`), he stops where he is till he's told to go on.

import { Plinth } from './bluffs.js';
import { painterOf } from './townArt.js';

/** Milliseconds he works before he listens for a word from above. */
const HEED = 100;
let hushed = false, goOn = null;
/** A moment to hear one. */
const listen = () => new Promise((go) => setTimeout(go));

let plans = [];
const painters = [], jobs = []; // (a painter for each picture, once there's any of it for him to do; and the strips he's been given)
let busy = false;

onmessage = ({ data }) => {
  if (data.hush !== undefined) {
    hushed = data.hush;
    if (!hushed) goOn?.();
  } else if (data.plans) plans = data.plans;
  else { jobs.push(data); if (!busy) work(); }
};

async function work() {
  busy = true;
  const done = (part) => postMessage(part, [part.walk.buffer, ...part.squares.filter(Boolean).map((s) => s.buffer)]);
  let since = performance.now();
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const { plan, clear } = plans[job.n];
    painters[job.n] ??= painterOf(plan, clear.map((p) => new Plinth(p)));
    for (const _ of painters[job.n](done, job.strips)) {
      if (performance.now() - since < HEED) continue;
      await listen();
      while (hushed) await new Promise((go) => { goOn = go; });
      since = performance.now();
    }
  }
  busy = false;
}
