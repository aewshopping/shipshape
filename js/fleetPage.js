// The campaign's fleet, on a page of its own before every battle: the ships he's taken, a row or two for each, whether she sails or stays
// and how many hands go in her. The rules of it (who she must have, who's left) are the campaign's (`Campaign`, campaign.js), and it's
// changed as he taps. Whoever stays behind, ship or sailor, is safe there, and with him again after it.

import { HULLS, SQUADRON_MAX } from './config.js';
import { called, fullHands, leastHands, mostAt, mostHands } from './campaign.js';
import { paintShipOn } from './report.js';
import { Ship } from './ship.js';
import { deriveStats, designOf, fit, shipOptions } from './shipyard.js';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Hands a tap adds or takes away: one at a time in a boat, more in a ship with room for them. */
const stepOf = (ship) => (mostHands(ship) < 20 ? 1 : mostHands(ship) < 40 ? 2 : 5);

/** All the guns she mounts, her bow's too. */
const gunsOf = (ship) => (ship.guns ?? 0) + deriveStats(ship).plan.bowGuns.length;

/**
 * Show the page in `root` (the overlay) for `campaign`, before the battle at `place`, or, with none, only to look over and change.
 * `onChange()` whenever he's changed something, `onFight()` as he goes to battle, `onBack()` for the chart (but not once he's sailed: he's seen what the Armament did meanwhile).
 */
export function showFleet(root, campaign, place, { onChange, onFight, onBack }) {
  const most = place ? mostAt(place, campaign) : SQUADRON_MAX;
  if (campaign.sailing.length > most) { campaign.muster(most); onChange(); } // (there's room for no more, so his best)
  root.innerHTML = `
    <div class="muster fleet-page">
      <header class="muster-head"><h2></h2></header>
      <div class="fleet-tally"><p aria-live="polite"></p><button class="key" type="button" data-act="share">Share out</button></div>
      <main class="muster-body"><div class="berths"></div></main>
      <footer class="muster-foot">${place ? `${place === campaign.at ? '<button class="key back" type="button">Back</button>' : ''}<button class="key main go" type="button">To Battle</button>` : '<button class="key main back" type="button">Done</button>'}</footer>
    </div>`;
  root.classList.remove('hidden', 'curtain', 'start');
  root.classList.add('page');
  const $ = (sel) => root.querySelector(sel);
  $('h2').textContent = place ? (campaign.meets(place) ? 'The Armament is here!' : `Fleet for ${called(place)}`) : 'Your fleet';

  const rows = campaign.fleet.map((ship, k) => {
    const row = document.createElement('section');
    row.className = 'berth';
    row.dataset.k = String(k);
    row.innerHTML = `
      <canvas aria-hidden="true"></canvas>
      <div class="berth-name"><b></b><span></span></div>
      <div class="choice" role="radiogroup"><button type="button" role="radio" data-act="stay">Stays</button><button type="button" role="radio" data-act="sail">Sails</button></div>
      <p class="hint"></p>
      <div class="stepper"><button class="step" type="button" data-act="hands" data-by="-1" aria-label="Fewer hands">−</button><output></output><button class="step" type="button" data-act="hands" data-by="1" aria-label="More hands">+</button></div>`;
    row.querySelector('b').textContent = ship.name;
    row.querySelector('.berth-name span').textContent = HULLS[ship.hull].name;
    row.querySelector('.choice').setAttribute('aria-label', ship.name);
    return row;
  });
  $('.berths').append(...rows);

  /** Set down how it stands: nothing moves, only what it says. */
  const tell = () => {
    const { sailing, ashore, men, fleet } = campaign;
    $('.fleet-tally p').textContent = `${plural(men.length, 'sailor')}, ${ashore ? `${ashore} staying ashore` : 'all aboard'}. ${sailing.length} of ${plural(fleet.length, 'ship')} to sail${most < fleet.length ? `, ${most} at most` : ''}.`;
    for (const [k, ship] of campaign.fleet.entries()) {
      const row = rows[k], short = campaign.short(ship), [less, more] = row.querySelectorAll('.step'), [stay, sail] = row.querySelectorAll('.choice button');
      stay.setAttribute('aria-checked', String(!ship.hands));
      sail.setAttribute('aria-checked', String(!!ship.hands));
      stay.disabled = !!ship.hands && sailing.length === 1;
      sail.disabled = !ship.hands && (!!short || sailing.length >= most);
      row.classList.toggle('stays', !ship.hands);
      const hint = row.querySelector('.hint'), { guns = [], masts = [] } = ship.hurt ?? {}, all = gunsOf(ship);
      hint.textContent = !ship.hands && short ? `${plural(short, 'sailor')} short` : ship.hurt ? `${guns.length ? `${all - guns.length} of ` : ''}${plural(all, 'gun')}, crew ${fullHands(ship)}` : `${all ? plural(all, 'gun') : 'No guns'}, full crew ${fullHands(ship)}`;
      if (masts.length) hint.append(document.createElement('br'), `${plural(masts.length, 'mast')} lost`);
      hint.classList.toggle('hurt', !!ship.hurt);
      row.querySelector('output').textContent = String(ship.hands);
      less.disabled = !ship.hands || ship.hands <= leastHands(ship);
      more.disabled = !ship.hands || ship.hands >= mostHands(ship) || !ashore;
    }
  };

  // Each ship's picture as the map draws her, one after another once the page is up (a form not seen before takes a moment to paint).
  let timer = 0;
  const paint = (k = 0) => {
    if (k >= rows.length) return;
    const ship = campaign.fleet[k];
    const shown = new Ship({ name: ship.name, team: 'player', x: 0, y: 0, heading: 0, ...shipOptions(fit(designOf(ship.hull, { ...ship, crew: ship.hands || leastHands(ship) }))) });
    if (ship.hurt) shown.comeHurt(ship.hurt);
    paintShipOn(rows[k].querySelector('canvas'), shown);
    timer = setTimeout(paint, 0, k + 1);
  };
  timer = setTimeout(paint, 30);

  const leave = (then) => {
    clearTimeout(timer);
    root.classList.remove('page');
    then();
  };
  root.querySelector('.fleet-page').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const ship = campaign.fleet[b.closest('.berth')?.dataset.k];
    if (b.dataset.act === 'share') campaign.muster(most);
    else if (b.dataset.act === 'hands') campaign.crew(ship, Number(b.dataset.by) * stepOf(ship));
    else if ((b.dataset.act === 'sail') !== !!ship.hands) campaign.turnOut(ship, most);
    tell();
    onChange();
  });
  $('.back')?.addEventListener('click', () => leave(onBack), { once: true });
  $('.go')?.addEventListener('click', () => leave(onFight), { once: true });
  tell();
}
