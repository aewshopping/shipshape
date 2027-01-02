// All there is to know of one of the campaign's ships, or of one of his sailors, on a page of its own over the card table (`deckPage.js`). A ship's is the
// shipyard's own view of her (`picker.js`), with nothing to be changed: her picture, her figures against a frigate's, and then every sort of gun she has, as what each can do is
// no more to be seen from its picture than it is from a number. A sailor's is a good big picture of him, and his record.

import { backdrop, portrait } from './crewArt.js';
import { AMMO, BOW, CHASER, GUNS, GUN_WEIGHTS, HULLS, MELEE, MORTAR, SKILLS, skillDoes } from './config.js';
import { fullHands, leastHands, mostHands } from './campaign.js';
import { SKILL_ICONS } from './icons.js';
import { barOf, formOf, notes, paintShip, showBars } from './picker.js';
import { Ship } from './ship.js';
import { fitness, legsOf } from './shipboard.js';
import { deriveStats, designOf, fit, shipOptions } from './shipyard.js';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const DEG = 180 / Math.PI;
/** The yardstick for a gun: a frigate's. */
const YARD = GUN_WEIGHTS.medium;

/** A page in `root`, called `title`, with `body` between its head and its foot. */
function page(root, title, body, back) {
  root.innerHTML = `<header class="muster-head"><h2></h2></header><main class="muster-body">${body}</main><footer class="muster-foot"><span></span><button class="key main back" type="button">Back</button></footer>`;
  root.querySelector('h2').textContent = title;
  root.querySelector('.back').addEventListener('click', back, { once: true });
  root.querySelector('.back').focus({ preventScroll: true });
}

/** Where a sailor is, and what he does there. */
export const whereabouts = (campaign, m) => {
  const ship = m.key ? campaign.deck.find((d) => d.captain === m.key)?.ship : m.ship;
  return ship ? `${m.key ? 'In command of' : 'Aboard'} the ${ship}` : m.key ? 'With no ship yet' : 'In the sailor pool';
};

/** Every sort of gun she has, `[what it's called, where it fires, the guns of it, its weight, how big a hole its ball makes]`. */
function sortsOf(ship, design) {
  const { guns } = ship.board, bow = guns.filter((g) => g.side === BOW), broad = guns.filter((g) => g.side !== BOW), out = [];
  if (broad.length) out.push({ what: 'Broadside guns', where: `${broad.length / 2} a side, ${Math.round(GUNS.arcHalf * DEG)}° either way of her beam`, guns: broad, w: GUN_WEIGHTS[design.gunWeight] });
  for (const w of new Set(bow.map((g) => g.w))) {
    const those = bow.filter((g) => g.w === w), ahead = `firing ahead, ${Math.round(CHASER.arcHalf * DEG)}° either way`;
    if (w.blast) out.push({ what: 'Mortar', where: 'bears on anything ahead of her beam', guns: those, w });
    else if (w.slideOnly) out.push({ what: 'Slide gun', where: ahead, guns: those, w });
    else if (HULLS[design.hull].slide) out.push({ what: 'Bow guns', where: ahead, guns: those, w });
    else out.push({ what: 'Bow chasers', where: `${ahead}, round shot only`, guns: those, w, leak: CHASER.leak });
  }
  return out;
}

/** One sort of gun: what and where it is, and a bar each for the harm it does and how quickly it's loaded, marked at a frigate's gun. */
function gunRow({ what, where, guns, w, leak = w.leak }) {
  const left = guns.filter((g) => g.working).length, loads = GUNS.reload * w.reload;
  const first = w.blast ? barOf('Blast', w.blast, 1, 1, { value: w.blast < 1 ? 'Half as wide' : 'Wide' }) : barOf('Holes', leak, YARD.leak, 2.4, { value: leak === YARD.leak ? 'As a frigate’s' : `${leak} times` });
  return `<section class="gun-sort"><h3>${guns.length > 1 ? `${guns.length} ` : ''}${guns.length > 1 ? what.toLowerCase() : what}${left < guns.length ? ` <em>${guns.length > 1 ? `${guns.length - left} ` : ''}lost</em>` : ''}</h3><p>${w.blast ? `${w.name} shells` : `${w.name}, ${w.pounds}-pounder${guns.length > 1 ? 's' : ''}`}, ${where}. ${w.crew} hands to each.</p>
    <div class="pick-bars">${first}${barOf('Loads in', loads, GUNS.reload, GUNS.reload * 1.6, { less: true, value: `${loads.toFixed(1)} s` })}</div></section>`;
}

/** What a gun of hers can reach with, in words. */
function reachOf(sorts) {
  const far = (k) => Math.round(GUNS.range * AMMO[k].range), long = `A frigate is ${HULLS.frigate.length} long.`;
  const words = [];
  if (sorts.some((s) => !s.w.blast)) words.push(`Round shot holes her hull, out to ${far('round')}. Chain cuts up her sails, out to ${far('chain')}. Grape kills her crew, out to ${far('grape')}.`);
  if (sorts.some((s) => s.w.blast)) words.push(`Shells burst on deck and start fires, from ${MORTAR.minRange} out to ${far('shell')}, over anything between.`);
  return `${words.join(' ')} ${long}`;
}

/** The ship `s`, one of the campaign's, on a page of her own in `root`; `back()` for the cards. */
export function shipDetails(root, s, back) {
  const d = fit(designOf(s.hull, { ...s, crew: s.hands || fullHands(s) })), st = deriveStats(d), h = HULLS[s.hull];
  const ship = new Ship({ name: s.name, team: 'player', x: 0, y: 0, heading: 0, ...shipOptions(d) });
  if (s.hurt) ship.comeHurt(s.hurt);
  const sorts = sortsOf(ship, d), masts = s.hurt?.masts.length ?? 0, boats = s.hurt?.boats ?? 0;
  page(root, s.name, `<div class="pick-ship">
    <div class="half"><canvas class="pick-pic"></canvas><p class="hint pick-cap">${h.name}: ${formOf(st, h)}</p><div class="pick-bars" role="img"></div><p class="hint pick-key">The marks show a frigate as built.</p>
      <p class="details-crew">Full crew ${fullHands(s)}, room for ${mostHands(s)}. She can’t sail with fewer than ${leastHands(s)}.</p>${masts ? `<p class="details-hurt">${plural(masts, 'mast')} lost, with only a jury rig in ${masts > 1 ? 'their' : 'its'} place.</p>` : ''}${boats ? `<p class="details-hurt">${plural(boats, 'boat')} lost, of ${st.boats}.</p>` : ''}</div>
    <div class="half"><h3 class="details-head">Her guns</h3>${sorts.length ? `${sorts.map(gunRow).join('')}<p class="hint">The marks show a frigate’s 12-pounder. ${reachOf(sorts)}</p>` : '<p>None. She can ram, grapple and board, or run.</p>'}
      <h3 class="details-head">How she handles</h3><p class="hint pick-note">${notes(d, st, true)}</p></div></div>`, back);
  showBars(root.querySelector('.pick-bars'), st, d);
  paintShip(root.querySelector('.pick-pic'), d, 'player', s.name, s.hurt);
}

/** One of his people, `m`, by himself in `root`: `name`, what he's called, and `where` he is. */
export function sailorDetails(root, m, { name, where, back }) {
  const pct = (x) => `${Math.round(x * 100)}%`, fit = fitness(m);
  const rows = [
    ['Rank', m.admiral ? 'Admiral' : m.key || m.captain ? 'Captain' : m.mate ? 'First mate' : 'Sailor'],
    ['Battles fought', m.battles ?? 0], ['Enemies felled', m.kills ?? 0], ['Shipmates saved', m.revived ?? 0], ['Times cut down', m.falls ?? m.wounds ?? 0],
    ['Legs', ['Two wooden', 'One wooden', 'Both sound'][legsOf(m)]], ['Speed at work', pct(fit)], ['Strength in a fight', pct(fit * (m.captain || m.key ? MELEE.captain : 1))],
  ];
  page(root, name, `<div class="sailor-page"><div class="sailor-pic"><img alt="" src="${portrait({ ...m, team: 'player', captain: !!(m.captain || m.key) })}"></div>
    <div><p class="sailor-where"></p>${Object.entries(m.skills ?? {}).map(([k, level]) => `<p class="skill"><i>${SKILL_ICONS[k]}</i><span><b>${SKILLS[k].name}</b><br>${skillDoes(k, level)}</span></p>`).join('')}
      ${rows.map(([what, v]) => `<div class="row"><span class="row-name">${what}</span><span>${v}</span></div>`).join('')}</div></div>`, back);
  root.querySelector('.sailor-where').textContent = `${where}.`;
  if (m.key) root.querySelector('.sailor-pic').style.backgroundImage = backdrop(m);
}
