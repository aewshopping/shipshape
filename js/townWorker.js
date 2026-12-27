// One of the hands below who paint a port's town (townArt.js), so no frame waits for it. Told its plan and which strips of it are his, he sends each strip of it as it's done.

import { Plinth } from './bluffs.js';
import { paintTown } from './townArt.js';

onmessage = ({ data: { plan, clear, strips } }) => {
  const done = (part) => postMessage(part, [part.walk.buffer, ...part.squares.filter(Boolean).map((s) => s.buffer)]);
  for (const _ of paintTown(plan, clear.map((p) => new Plinth(p)), done, strips));
};
