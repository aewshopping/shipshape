// Mustering for a battle: the one page between the start screen and the sea. It has two leaves, turned by the tabs
// at its head: Battle (who fights, where and in what weather) and Ships (what each side brings, picker.js); and its
// foot never changes: Back, and To Battle. It follows GUIDES/interface-design.md: nothing on it moves when something
// is chosen, every short choice shows all its answers at once, and it's laid out in rows on the page, not in boxes. It only
// shows and gathers the choices: what they mean is game.js's business.

import { HULLS } from './config.js';
import { MAPS, asMade, changesTo } from './atlas.js';
import { chartField, showMapPage } from './mapPage.js';
import { listing, shipyard } from './picker.js';
import { garrisonOf } from './ports.js';
import { designOf, fit } from './shipyard.js';

/** The sides, as they're called here. */
export const SIDE_NAMES = { player: 'British', enemy: 'French', neutral: 'Neutral' };

/** The maps, in the order they're offered: each one's name (the battle report gives it too) and what it means. */
export const LANDS = {
  shoals: ['Shoals', 'Open sea, with sandbanks to avoid.'],
  islands: ['Islands', 'An island or many, and shoals.'],
  desert: ['Barbary Coast', 'A desert shore to the south, and shoals.'],
  deep: ['Deep sea', 'Nothing but water.'],
  tripoli: ['Tripoli', 'The harbour in 1764, with 6 batteries.'],
  malta: ['Malta', 'The harbours in 1764, with 6 wooden batteries.'],
  gibraltar: ['Gibraltar', 'The Rock and its harbour in 1786, with 6 batteries.'],
  toulon: ['Toulon', 'The harbour and its arsenal in 1794, with 8 batteries.'],
  porte: ['Sublime Porte', 'Constantinople in 1786: the Seraglio, the Golden Horn and Scutari, with 5 batteries.'],
};

/**
 * A squadron in a few words, by its kinds of ship, the commonest first: "a frigate", "2 frigates, a sloop".
 */
export function squadronWords(designs) {
  const count = new Map();
  for (const d of designs) count.set(d.hull, (count.get(d.hull) ?? 0) + 1);
  const kinds = [...count].sort((a, b) => b[1] - a[1]).map(([hull, n]) => {
    const name = (HULLS[hull]?.name ?? hull).toLowerCase();
    if (n === 1) return `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`;
    return `${n} ${name.startsWith('ship ') ? name.replace('ship', 'ships') : name.endsWith('y') && !name.endsWith('ey') ? name.replace(/y$/, 'ies') : `${name}s`}`;
  });
  return kinds.join(', ');
}

/** A choice of one among a few, all of them shown side by side: `answers` as [value, words] pairs. */
const choice = (name, label, answers) => `
  <div class="choice" role="radiogroup" aria-label="${label}" data-choice="${name}">
    ${answers.map(([value, words, id]) => `<button type="button" role="radio" data-value="${value}"${id ? ` id="${id}"` : ''}>${words}</button>`).join('')}
  </div>`;

/** Light the answer chosen in a `choice`. */
function light(box, value) {
  for (const b of box.children) b.setAttribute('aria-checked', String(b.dataset.value === String(value)));
}

/**
 * Show the page in `root` (the overlay), with what was chosen last: `mode`, 'one' or 'two' players; the admirals'
 * `names` (`computer` the French one's in a one-player game, `enemy` the second player's), at most `nameMax` letters;
 * `weather`, 'day' or 'night'; `wind`; `terrain` (`LANDS`), whose it is if it's a port (`holds`, 'player' or 'enemy'), `maps` what he's made of any he has changed (mapPage.js), and
 * its `chart` (`code`, its seed, and `kept` once the player has typed one; the die rolls another with `roll()`); `ships`, a design for each ship a side (changed in
 * place), at most `most`, and `nameFor(team, k, hull)`, what each is called.
 * `onStart(chosen)` sets sail; `onBack(chosen)` returns to the start screen.
 */
export function showMuster(root, { mode, names, weather, wind, terrain, maps, holds, chart: last, roll, ships, nameFor, most, nameMax }, onStart, onBack) {
  const chosen = { mode, names: { ...names }, weather, wind, terrain: LANDS[terrain] ? terrain : 'shoals', maps: { ...maps }, holds, chart: { ...last }, ships };
  const admiral = (team) => `
    <label class="row"><span class="row-name ${team}">${SIDE_NAMES[team]} admiral</span>
      <input class="admiral-${team}" type="text" maxlength="${nameMax}" autocomplete="off" spellcheck="false"></label>`;
  root.innerHTML = `
    <div class="muster">
      <header class="muster-head" role="tablist" aria-label="Muster for battle">
        <button type="button" role="tab" data-leaf="battle">Battle</button>
        <button type="button" role="tab" data-leaf="ships">Ships</button>
      </header>
      <main class="muster-body">
        <section class="leaf leaf-battle" role="tabpanel">
          <div class="half">
            ${choice('mode', 'Against the computer, or two players', [['one', 'One player', 'btn-play1'], ['two', 'Two players', 'btn-play2']])}
            <p class="hint mode-hint"></p>
            ${admiral('player')}
            ${admiral('enemy')}
            <div class="squadrons">
              ${Object.entries(SIDE_NAMES).map(([team, word]) => `
              <button class="row squadron" type="button" data-team="${team}"><span class="row-name ${team}">${word} ships</span><span class="squadron-what"></span><i aria-hidden="true">›</i></button>`).join('')}
            </div>
          </div>
          <div class="half">
            <div class="row"><span class="row-name">Light</span>${choice('weather', 'Day or night', [['day', 'Day'], ['night', 'Night']])}</div>
            <div class="row"><span class="row-name">Wind</span>${choice('wind', 'Wind', [['false', 'Calm'], ['true', 'Blowing']])}</div>
            <p class="hint">A ship under sail is slow heading into it.</p>
            <div class="row"><span class="row-name">Map</span>${listing('map', 'Map', 'The map before', 'The next map', Object.entries(LANDS).map(([k, [word]]) => [k, word]))}</div>
            <p class="hint land-hint"></p>
            <div class="row holds-row"><span class="row-name">Port held by</span>${choice('holds', 'Who holds the port', [['enemy', 'French'], ['player', 'British']])}</div>
            <button class="row leads edit-map" type="button"><span class="row-name">Change the map</span><span class="leads-what"></span><i aria-hidden="true">›</i></button>
            <div class="row chart-row"></div>
            <p class="hint">The same number, the same sea again.</p>
          </div>
        </section>
        <section class="leaf leaf-ships" role="tabpanel"></section>
      </main>
      <footer class="muster-foot">
        <button class="key back" type="button">Back</button>
        <button class="key main btn sail" type="button">To Battle</button>
      </footer>
    </div>`;
  root.classList.remove('hidden', 'curtain', 'start');
  root.classList.add('page');
  const $ = (sel) => root.querySelector(sel);
  const page = $('.muster');

  /** The port the battle's in: who `holds` it, and with how many `forts`; null if the map's no port. */
  const port = () => (MAPS[chosen.terrain]?.port ? { holds: chosen.holds, forts: garrisonOf(chosen.terrain).length } : null);

  const yard = shipyard($('.leaf-ships'), { ships, nameFor, most, wind: () => chosen.wind, port: () => port() });

  /**
   * A port's batteries are its own, and always the side's that holds it, so in one each side chooses only ships, and that one none if it likes: any
   * battery they had is put by, and given back if another map is chosen. A side that holds no port has one ship at least.
   */
  const putBy = { player: [], enemy: [] };
  const settle = () => {
    const at = port(), fort = (d) => HULLS[d.hull].fort;
    for (const team of ['player', 'enemy']) {
      const list = ships[team];
      if (!at) list.push(...putBy[team].splice(0).slice(0, most - list.length));
      else if (list.some(fort)) {
        putBy[team] = list.filter(fort);
        list.splice(0, list.length, ...list.filter((d) => !fort(d)));
      }
      if (!list.length && at?.holds !== team) list.push(fit(designOf('frigate')));
    }
  };

  /** What each side brings, a line each, on the way to its ships. */
  const tellShips = () => {
    for (const b of root.querySelectorAll('.squadron')) {
      const words = squadronWords(ships[b.dataset.team]), forts = port()?.holds === b.dataset.team ? port().forts : 0;
      b.querySelector('.squadron-what').textContent = [words, forts && `${forts} batteries`].filter(Boolean).join(', ') || 'none';
    }
  };

  /** Turn to a leaf: `battle`, or `ships` (at `team`'s squadron, if one is named). */
  const turn = (leaf, team = null) => {
    page.dataset.leaf = leaf;
    for (const b of root.querySelectorAll('[data-leaf][role="tab"]')) b.setAttribute('aria-selected', String(b.dataset.leaf === leaf));
    $('.muster-body').scrollTop = 0;
    if (leaf === 'ships') yard.show(team);
    else tellShips();
  };

  // The French admiral is the second player, or the computer in a one-player game: each keeps his own name, so what's
  // typed for one is put by when the other takes his place.
  const british = $('.admiral-player');
  const french = $('.admiral-enemy');
  const foe = () => (chosen.mode === 'two' ? 'enemy' : 'computer');
  const mapIn = $('.listing select');

  /** Light every choice as it stands. The rows are always there, so nothing shifts: a chart that isn't wanted is only dimmed. */
  const show = () => {
    settle();
    tellShips();
    for (const box of root.querySelectorAll('.leaf-battle [data-choice]')) light(box, chosen[box.dataset.choice]);
    $('.mode-hint').textContent = chosen.mode === 'two' ? 'Two captains, turn about at this screen.' : 'You sail for the British.';
    french.value = chosen.names[foe()];
    mapIn.value = chosen.terrain;
    const changes = chosen.maps[chosen.terrain] ? changesTo(chosen.terrain, chosen.maps[chosen.terrain]) : 0;
    $('.land-hint').textContent = changes ? 'Your own, made from this map.' : LANDS[chosen.terrain][1];
    $('.holds-row').classList.toggle('off', !port());
    for (const b of $('.holds-row .choice').children) b.disabled = !port();
    $('.leads-what').textContent = !changes ? 'as made' : changes === 1 ? '1 change' : `${changes} changes`;
    chart.show();
    const charted = chosen.terrain !== 'deep' || changes > 0;
    $('.chart-row').classList.toggle('off', !charted);
    for (const el of root.querySelectorAll('.chart-code > *')) el.disabled = !charted;
  };
  british.value = chosen.names.player;

  /** The map as chosen (`readChart`'s parts), and the same taken from the map page or a number typed: his changes to a map are kept while there are any. */
  const mapNow = () => ({ map: chosen.terrain, make: chosen.maps[chosen.terrain] ?? asMade(chosen.terrain), seed: chosen.chart.code });
  const take = ({ map, make, seed }, kept) => {
    chosen.terrain = map;
    chosen.chart = { code: seed, kept };
    if (changesTo(map, make)) chosen.maps[map] = make;
    else delete chosen.maps[map];
    show();
  };
  // The chart: the number shown is the next battle's, a new one each battle unless the player types one.
  const chart = chartField($('.chart-row'), { now: mapNow, take, roll });

  page.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.getAttribute('role') === 'tab' && b.dataset.leaf) turn(b.dataset.leaf);
    else if (b.classList.contains('squadron')) turn('ships', b.dataset.team);
    else if (b.classList.contains('edit-map')) showMapPage(root, page, { ...mapNow(), kept: chosen.chart.kept, name: (map) => LANDS[map][0], ships: { ...ships, holds: chosen.holds }, roll }, take);
    else if (b.closest('.leaf-battle') && b.closest('[data-choice]')) {
      const key = b.closest('[data-choice]').dataset.choice;
      chosen[key] = key === 'wind' ? b.dataset.value === 'true' : b.dataset.value;
      show();
    } else if (b.dataset.act === 'map') {
      const maps = Object.keys(LANDS);
      chosen.terrain = maps[(maps.indexOf(chosen.terrain) + Number(b.dataset.by) + maps.length) % maps.length];
      show();
    }
  });
  mapIn.addEventListener('change', () => { chosen.terrain = mapIn.value; show(); });
  british.addEventListener('input', () => { chosen.names.player = british.value; });
  french.addEventListener('input', () => { chosen.names[foe()] = french.value; });
  for (const el of [british, french]) {
    el.addEventListener('keydown', (e) => {
      e.stopPropagation(); // typing a name mustn't work the guns
      if (e.key === 'Enter') el.blur();
    });
  }
  const leave = (then) => () => {
    yard.close();
    root.classList.remove('page');
    then(chosen);
  };
  $('.sail').addEventListener('click', leave(onStart), { once: true });
  $('.back').addEventListener('click', leave(onBack), { once: true });
  show();
  turn('battle');
}
