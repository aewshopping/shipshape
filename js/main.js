// Entry point: boot the game and run the animation loop.

import { Game } from './game.js';

const canvas = document.getElementById('scene');
let game;
try {
  game = new Game(canvas);
} catch (err) {
  console.error(err);
  document.querySelector('#overlay').innerHTML =
    '<div class="panel"><h2>Can\'t start</h2><p class="subtitle">Something went wrong setting up the battle map. Try reloading the page.</p></div>';
  throw err;
}

let last = performance.now();
let failures = 0;
/**
 * One frame, the next asked for first: should a frame ever throw, the game
 * goes on (the glass still pans and zooms) rather than freezing on a
 * half-drawn picture. The fault is reported, not swallowed.
 */
function loop(now) {
  requestAnimationFrame(loop);
  const dt = game.pace.beat((now - last) / 1000, game.phase === 'executing');
  last = now;
  if (!dt) return; // a battle too heavy for every beat of the screen
  const t0 = performance.now();
  try {
    game.frame(dt);
  } catch (err) {
    if (failures++ < 5) console.error(err);
    // A drawing cut short may have left the map's pen turned, faded or saved: start it clean.
    const ctx = game.ctx;
    if (ctx.reset) ctx.reset();
    else ctx.globalAlpha = 1;
    game.idle = Infinity;
  }
  game.pace.worked((performance.now() - t0) / 1000);
}
requestAnimationFrame(loop);

// Expose for debugging in the console.
window.shipshape = game;
