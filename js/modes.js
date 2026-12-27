// The choice of game, between the start screen and the pages that muster for one: the campaign, a battle of the player's own
// making, and a challenge, which isn't built yet and can't be chosen. A row each, straight on the page
// (GUIDES/interface-design.md), under a picture of what it leads to. It only shows them: where they lead is game.js's business.

import { HEIGHT, TILE, paintShips, giveUp, shipOn } from './campaignArt.js';
import { PLACES } from './campaign.js';
import { RAMPS } from './palette.js';
import { ART_UNIT, hash } from './pixels.js';
import { layShadows } from './shadows.js';
import { Ship } from './ship.js';
import { ShipArt } from './shipArt.js';
import { designOf, fit, shipOptions } from './shipyard.js';

/** What's offered: its key, its name, and the line under it (the campaign's says how far the player has come). */
const MODES = [
  ['campaign', 'Campaign', ''],
  ['custom', 'Custom battle', 'Your ships, your map, one or two players.'],
  ['challenge', 'Challenge battle', 'Still in the shipyard.'],
];

/** A canvas in the page made ready to be painted at a whole number of the screen's pixels to a pixel of art: its context, and its size in those pixels of art. */
function lay(cv) {
  const pr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  cv.width = Math.round(w * pr);
  cv.height = Math.round(h * pr);
  const g = cv.getContext('2d');
  if (!g || !w) return null; // (no canvas memory: the page goes without the picture)
  g.imageSmoothingEnabled = false;
  const d = Math.max(1, Math.round(pr));
  g.setTransform(d, 0, 0, d, 0, 0);
  return { g, w: cv.width / d, h: cv.height / d };
}

/** Ships as they're drawn on the battle's map, on a strip of open sea: each { hull, team, x, y (shares of the strip), rot }. */
function paintBattle(cv, ships) {
  const at = lay(cv);
  if (!at) return;
  const { g, w, h } = at;
  g.fillStyle = RAMPS.sea[3];
  g.fillRect(0, 0, w, h);
  g.fillStyle = RAMPS.sea[4];
  for (let k = 0; k < (w * h) / 900; k++) g.fillRect(Math.floor(hash(k, 1) * w), Math.floor(hash(k, 2) * h), 5, 1);
  const drawn = ships.map(({ hull, team, x, y, rot }) => {
    const ship = new Ship({ name: hull, team, x: 0, y: 0, heading: rot, ...shipOptions(fit(designOf(hull))) });
    return { ship, art: new ShipArt(), at: { x: x * w, y: y * h, rot, s: ART_UNIT } };
  });
  layShadows(g, (s) => { for (const d of drawn) d.art.drawShadow(s, d.ship, d.at); });
  for (const d of drawn) d.art.draw(g, d.ship, { ...d.at, time: 0, dt: 0 });
}

/** The campaign's own map, about Malta, with the player's fleet coming up to it. */
function paintVoyage(cv, sea) {
  const at = lay(cv);
  if (!at || !sea.width) return;
  const { g, w, h } = at, [i, j] = PLACES.malta.at;
  const left = Math.round(i * TILE - w * 0.42), top = Math.max(0, Math.min(HEIGHT - h, Math.round((j - 0.8) * TILE - h * 0.5)));
  g.drawImage(sea, -left, -top);
  const ships = paintShips();
  shipOn(g, ships.player, i * TILE - left + 46, j * TILE - top + 14);
  giveUp(ships);
}

/**
 * Show the page in `root` (the overlay). `voyage`: the words under Campaign; `sea()` gives the campaign's map as painted.
 * `onChoose(key)` when one is chosen, `onBack()` for the start screen.
 */
export function showModes(root, { voyage, sea }, onChoose, onBack) {
  root.innerHTML = `
    <div class="muster modes">
      <header class="muster-head"><h2>Choose your battle</h2></header>
      <main class="muster-body modes-body">
        ${MODES.map(([key, name, words]) => `
        <button class="mode" type="button" data-mode="${key}"${key === 'challenge' ? ' disabled' : ''}>
          <canvas aria-hidden="true"></canvas>
          <span class="mode-name">${name}</span><span class="mode-what">${key === 'campaign' ? voyage : words}</span>
        </button>`).join('')}
      </main>
      <footer class="muster-foot"><button class="key back" type="button">Back</button></footer>
    </div>`;
  root.classList.remove('hidden', 'curtain', 'start');
  root.classList.add('page');
  const picture = (key) => root.querySelector(`[data-mode="${key}"] canvas`);
  // The page shows at once, and its pictures as they're painted: the campaign's last, as it takes the longest.
  const jobs = [
    () => paintBattle(picture('custom'), [{ hull: 'frigate', team: 'player', x: 0.36, y: 0.72, rot: -0.12 }, { hull: 'brig', team: 'enemy', x: 0.68, y: 0.22, rot: 0.1 }]),
    () => paintBattle(picture('challenge'), [{ hull: 'line', team: 'enemy', x: 0.52, y: 0.5, rot: Math.PI + 0.08 }]),
    () => paintVoyage(picture('campaign'), sea()),
  ];
  let timer = setTimeout(function next() {
    jobs.shift()();
    if (jobs.length) timer = setTimeout(next, 0);
  }, 30);
  const leave = (then) => {
    clearTimeout(timer);
    root.classList.remove('page');
    then();
  };
  root.querySelector('.modes-body').addEventListener('click', (e) => {
    const b = e.target.closest('.mode:not(:disabled)');
    if (b) leave(() => onChoose(b.dataset.mode));
  });
  root.querySelector('.back').addEventListener('click', () => leave(onBack), { once: true });
}
