// Entry point: boot the game and run the animation loop.

import { Game } from './game.js';

const canvas = document.getElementById('scene');
let game;
try {
  game = new Game(canvas);
} catch (err) {
  console.error(err);
  document.querySelector('#overlay .panel').innerHTML =
    '<h2>Can\'t start</h2><p class="subtitle">This game needs WebGL, which your browser does not seem to support.</p>';
  throw err;
}

document.getElementById('btn-play').addEventListener('click', () => game.start(), { once: true });

let last = performance.now();
function loop(now) {
  const dt = (now - last) / 1000;
  last = now;
  game.frame(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Expose for debugging in the console.
window.shipshape = game;
