// The hand below who draws the map page's picture (sketch.js), so the page never waits for it. Told a new map, he drops the
// last at the next stage and begins again.

import { sketch } from './sketch.js';

let wanted = null, busy = false;
/** A moment to hear of any change. */
const listen = () => new Promise((go) => setTimeout(go));

onmessage = async ({ data }) => {
  wanted = data;
  if (busy) return; // (he'll see it at the next stage)
  busy = true;
  while (wanted) {
    await listen(); // (a finger sliding asks for one after another: only the last is wanted)
    const { id, number, ships } = wanted;
    for (const stage of sketch(number, ships)) {
      if (stage) postMessage({ id, ...stage }, [stage.pixels.buffer]);
      await listen();
      if (wanted.id !== id) break;
    }
    if (wanted.id === id) wanted = null;
  }
  busy = false;
};
