// The battle report: what the fight left, shown rather than told. Each side's
// squadron as her ships ended, a small picture of each from above beside her name (a
// ship lost lies a pale shape under the sea); the two sides' hands and work
// weighed against each other in bars; and the men, of either side, who
// brought down the most enemies. It only shows what `game.js` hands it.

import { ShipArt } from './shipArt.js';
import { layShadows } from './shadows.js';
import { RAMPS } from './palette.js';
import { ART_UNIT } from './pixels.js';
import { portrait } from './crewArt.js';
import { GRAVE } from './icons.js';
import { shortName } from './names.js';

const TEAMS = ['player', 'enemy'];
/** How much of a ship gone down the sea over her hides. */
const DROWNED = 0.8;

/** An element of class `cls` with `text` in it (names are the players' own, so always set as text). */
function el(tag, cls = '', text = null) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

/**
 * Paint `ship` on `cv` from above, bow to the right, as large as fits (a whole number of the screen's pixels to a
 * pixel of art where it can be), by `art`, which may know her bloodstains. `drowned`: she's gone down, and only her
 * shape is seen beneath the water. `low`: laid this many CSS pixels below the middle, clear of a name written over her.
 */
export function paintShipOn(cv, ship, { art = new ShipArt(), drowned = false, low = 0 } = {}) {
  const W = cv.clientWidth;
  const H = cv.clientHeight;
  if (!W || !H) return;
  const pr = window.devicePixelRatio || 1;
  cv.width = Math.round(W * pr);
  cv.height = Math.round(H * pr);
  const ctx = cv.getContext('2d');
  if (!ctx) return; // (no canvas memory: the page goes without her picture)
  ctx.setTransform(pr, 0, 0, pr, 0, 0);
  ctx.fillStyle = RAMPS.sea[3];
  ctx.fillRect(0, 0, W, H);
  const P = ship.plan;
  // Her yards reach out past her rail, or her oars well past it, and her bowsprit and ensign past her ends: leave room.
  let s = Math.min((W - 4) / (P.length + 6.5), (H - 4) / Math.max(P.beam * 1.4, P.benches?.length ? P.beam + 6.5 : 0));
  const d = (s * pr) / ART_UNIT;
  if (d >= 1) s = (Math.floor(d) * ART_UNIT) / pr;
  const mid = (P.lines.stern + P.lines.stem) / 2;
  const at = { x: W / 2 - mid * s, y: H / 2 + low, rot: 0, s };
  if (!drowned) layShadows(ctx, (g) => art.drawShadow(g, ship, at));
  art.draw(ctx, ship, { ...at, time: 0, dt: 0 });
  if (!drowned) return;
  ctx.globalAlpha = DROWNED;
  ctx.fillStyle = RAMPS.sea[2];
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
}

/** A ship's name short enough to write on her picture: every one of the French squadron is Black something. */
const short = shortName;

/** One side's column: her admiral, then a line for each ship he brought: a small picture of her, her name, how she ended or the hands left in her, and `canvases` to be painted once it's laid out. */
function squadron(side, team, canvases) {
  const col = el('div', `rep-side ${team}`);
  const head = el('div', 'rep-admiral');
  if (side.face) {
    const img = el('img');
    img.alt = '';
    img.src = portrait(side.face);
    head.append(img);
  }
  head.append(el('span', '', side.admiral));
  col.append(head);
  for (const s of side.ships) {
    const card = el('div', `rep-ship${s.fate ? ' lost' : ''}`);
    card.setAttribute('role', 'img');
    card.setAttribute('aria-label', `${s.name}: ${s.fate ? s.fate.toLowerCase() : 'afloat'}${s.hands ? `, ${s.hands} hands` : ''}`);
    const cv = el('canvas');
    const bar = el('div', `rep-hands ${s.holder}`);
    bar.append(el('i'));
    bar.firstChild.style.width = `${Math.min(1, s.hands / s.of) * 100}%`;
    const words = el('div', 'rep-words');
    words.append(el('b', '', short(s.name)), s.fate ? el('span', 'rep-fate', s.fate) : el('span', 'rep-left', s.hands === 1 ? '1 hand' : `${s.hands} hands`));
    card.append(cv, words, bar);
    col.append(card);
    canvases.push([cv, s]);
  }
  return col;
}

/** A bar shared between the two sides, `a` of it blue and `b` red, with their numbers at its ends. */
function tug(label, a, b) {
  const row = el('div', 'rep-tug');
  const bar = el('div', 'rep-bar');
  bar.append(el('i'), el('span', '', label));
  bar.firstChild.style.width = `${a + b ? (100 * a) / (a + b) : 50}%`;
  row.append(el('span', 'player', a), bar, el('span', 'enemy', b));
  return row;
}

/** The heroes of either side, a line each: his picture, name and ship, a cross if he didn't live to see the end, the legs he has left, the men he brought round, his kills, and the battles he has been in. */
function heroes(men) {
  const table = el('table', 'rep-men');
  const head = el('tr');
  const who = el('th', 'rep-title', 'Heroes of the day');
  who.colSpan = 2;
  head.append(who, el('th', '', 'Legs'), el('th', '', 'Revived'), el('th', '', 'Kills'), el('th', '', 'Battles'));
  table.append(el('thead'), el('tbody'));
  table.tHead.append(head);
  for (const m of men) {
    const row = el('tr', m.team);
    const face = el('td', 'rep-face');
    const img = el('img');
    img.alt = '';
    img.src = portrait(m.man);
    face.append(img);
    const name = el('td', 'rep-who');
    const called = el('b', '', m.name);
    if (m.dead) {
      const cross = el('span', 'rep-grave');
      cross.setAttribute('role', 'img');
      cross.setAttribute('aria-label', 'Killed');
      cross.title = 'Killed';
      cross.innerHTML = GRAVE;
      called.append(cross);
    }
    name.append(called, el('span', 'rep-from', short(m.ship)));
    row.append(face, name, el('td', 'rep-n', m.legs), el('td', 'rep-n', m.revived), el('td', 'rep-n', m.kills), el('td', 'rep-n', m.battles));
    table.tBodies[0].append(row);
  }
  return table;
}

/**
 * Show the report in `root` (the overlay). `title`, `cls`: how it went; `note`: a line under it (turns, chart,
 * score); `sides`: for each team { admiral, face (his man, for the portrait), ships: [{ ship, art, name, fate, lost
 * (gone down), hands, of, holder (whose hands) }] }; `bars`: [label, player's, enemy's]; `men`: the heroes, best
 * first ({ man, team, name, ship, legs, revived, kills, battles, dead }); `again` and `menu`: what its two buttons say (`again` null, there's
 * only the other). `onAgain` fights again, `onMenu` goes back to the start, or the campaign.
 */
export function showReport(root, { title, cls, note, sides, bars, men, again: more = 'Sail Again', menu: back = 'Menu' }, onAgain, onMenu) {
  const panel = el('div', `panel report result-${cls}`);
  const canvases = [];
  const fleets = el('div', 'rep-fleets');
  fleets.append(...TEAMS.map((team) => squadron(sides[team], team, canvases)));
  const btns = el('div', 'btn-row');
  const again = el('button', 'btn again', more);
  const menu = el('button', more ? 'btn alt menu' : 'btn menu', back);
  again.type = menu.type = 'button';
  again.addEventListener('click', onAgain, { once: true });
  menu.addEventListener('click', onMenu, { once: true });
  btns.append(...(more ? [again, menu] : [menu]));
  panel.append(el('h2', '', title), el('p', 'rep-note', note), fleets, ...bars.map((b) => tug(...b)));
  if (men.length) panel.append(heroes(men));
  panel.append(btns);
  root.replaceChildren(panel);
  root.classList.remove('hidden', 'curtain', 'start');
  root.scrollTop = 0;
  for (const [cv, s] of canvases) paintShipOn(cv, s.ship, { art: s.art, drowned: s.lost });
}
