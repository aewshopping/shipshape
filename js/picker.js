// The shipyard: the Ships leaf of the muster page (muster.js), where each side's squadron is chosen, and a design for
// every ship in it. One page shows it all: the sides, the squadron's ships in a row, and the one picked out from them,
// with her picture from above as the map draws her, her figures against a frigate's, and the choices her hull allows
// (her length, guns and their weight, crew; a ship of the line always carries chasers). Every kind of ship has the
// same rows in the same places, so turning from one to another moves nothing. It only shows and gathers
// the choices: what they make of her is shipyard.js's business.

import { BOATS, HULLS, GUN_WEIGHTS, MORTARS, SHIP, HOLD, WIND } from './config.js';
import { designOf, fit, deriveStats, metalOf, shipOptions, lengthRange, portsOf } from './shipyard.js';
import { Ship } from './ship.js';
import { paintShipOn } from './report.js';
import { shortName } from './names.js';

const HULL_ORDER = Object.keys(HULLS);
const DEG = 180 / Math.PI;
/** A frigate as built: the mark on every bar. */
const FRIGATE_DESIGN = designOf('frigate');
const FRIGATE = deriveStats(FRIGATE_DESIGN);
/** The bars: what each reads and its full length; each is marked where a frigate as built would stand. */
const BARS = [
  { label: 'Guns', of: metalOf, max: metalOf(FRIGATE, FRIGATE_DESIGN) * 4 },
  { label: 'Top speed', of: (st) => st.maxSpeed, max: SHIP.maxSpeed * 1.28 },
  { label: 'Acceleration', of: (st) => st.accel, max: SHIP.accel * 1.67 },
  { label: 'Turning', of: (st) => st.turnAtMaxSpeed, max: SHIP.turnAtMaxSpeed * 2.5 },
  { label: 'Hold', of: (st) => (st.fort ? 0 : st.hold), max: HOLD.capacity * 2.2 },
  { label: 'Berths', of: (st) => st.berths, max: FRIGATE.berths * 2 },
  { label: 'Boats', of: (st) => st.boats, max: BOATS.most, count: true }, // (told by number too: how many she can launch)
];
/** Who brings ships: the two sides, and the neutrals about the battle, who may be none at all and only civilians. */
const TEAMS = ['player', 'enemy', 'neutral'];
const SIDE_NAMES = { player: 'British', enemy: 'French', neutral: 'Neutral' };

/** Men a tap of the crew stepper adds or takes away: fewer on a small or oared hull, one at a time in an open boat. */
const crewStep = (d) => (HULLS[d.hull].open ? 1 : HULLS[d.hull].fort || HULLS[d.hull].oars || HULLS[d.hull].length < 20 ? 2 : 5);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A number to be stepped up or down, its buttons always in the same places. */
const stepper = (act, less, more) => `
  <div class="stepper"><button class="step" type="button" data-act="${act}" data-by="-1" aria-label="${less}">−</button><output data-out="${act}"></output><button class="step" type="button" data-act="${act}" data-by="1" aria-label="${more}">+</button></div>`;

/**
 * One of a list too long to show whole: a drop-down list, with ‹ and › beside it for the one before and the next (round
 * again from the last to the first). `answers` as [value, words] pairs, or none if they're to be filled in later.
 */
export const listing = (act, label, before, next, answers = []) => `
  <div class="listing"><button class="step" type="button" data-act="${act}" data-by="-1" aria-label="${before}">‹</button><select aria-label="${label}">${answers.map(([value, words]) => `<option value="${value}">${words}</option>`).join('')}</select><button class="step" type="button" data-act="${act}" data-by="1" aria-label="${next}">›</button></div>`;

/**
 * Lay the shipyard out in `root`: `ships` each side's designs, one a ship (changed in place, and as many as the side
 * brings, 1 to `most`; of neutrals, none to `most`), `nameFor(team, k, hull)` what the ship in each place is called, `wind()` whether the
 * battle has one, and `port()` who holds the port it's fought in, `{ holds, forts }`, with how many batteries (null if it isn't one): they're theirs besides these ships, which may then be none, and neither side can choose another. `show(team)` opens it, at a side's squadron if one is named; `close()` as the page goes.
 */
export function shipyard(root, { ships, nameFor, most, wind, port }) {
  const holds = (side) => side === port()?.holds;
  const hullsFor = (side) => (side === 'neutral' ? HULL_ORDER.filter((h) => HULLS[h].civilian) : port() ? HULL_ORDER.filter((h) => !HULLS[h].fort) : HULL_ORDER);
  const least = (side) => (side === 'neutral' || holds(side) ? 0 : 1);
  let team = 'player';
  const place = { player: 0, enemy: 0, neutral: 0 }; // the ship on show in each squadron
  root.innerHTML = `
    <div class="choice pick-sides" role="tablist" aria-label="Squadrons">
      ${TEAMS.map((t) => `<button type="button" role="tab" class="${t}" data-act="side" data-team="${t}">${SIDE_NAMES[t]} <span></span></button>`).join('')}
    </div>
    <div class="pick-line">
      <div class="pick-ships" role="group" aria-label="The squadron's ships"></div>
      <button class="step" type="button" data-act="fewer" aria-label="Take this ship away" title="Take this ship away">−</button>
      <button class="step" type="button" data-act="more" aria-label="Add a ship like this one" title="Add a ship like this one">+</button>
    </div>
    <p class="hint pick-forts"></p>
    <p class="hint pick-none"></p>
    <div class="pick-ship">
      <div class="half">
        ${listing('hull', 'Her kind', 'The kind before', 'The next kind')}
        <canvas class="pick-pic"></canvas>
        <p class="hint pick-cap"></p>
        <div class="pick-bars" role="img"></div>
        <p class="hint pick-key">The marks show a frigate as built.</p>
      </div>
      <div class="half">
        <div class="row"><span class="row-name" data-out="long">Length</span>${stepper('len', 'Shorten her', 'Lengthen her')}<p class="row-fixed" data-fixed="len"></p></div>
        <div class="row"><span class="row-name" data-out="arms">Guns</span>${stepper('guns', 'Two fewer guns', 'Two more guns')}<div class="choice for-fort" role="radiogroup" aria-label="Shot">
          ${[['', 'Cold'], ['1', 'Heated']].map(([v, words]) => `<button type="button" role="radio" data-act="furnace" data-v="${v}">${words}</button>`).join('')}</div>
          <p class="row-fixed" data-fixed="guns"></p></div>
        <div class="row"><span class="row-name" data-out="heft">Gun weight</span><div class="choice" role="radiogroup" aria-label="Weight" data-kind="weight">
          ${['light', 'medium', 'heavy'].map((w) => `<button type="button" role="radio" data-act="weight" data-w="${w}">${GUN_WEIGHTS[w].name}</button>`).join('')}</div>
          <div class="choice for-fort" role="radiogroup" aria-label="Walls">
          ${[['stone', 'Stone'], ['wood', 'Wood']].map(([v, words]) => `<button type="button" role="radio" data-act="wall" data-v="${v}">${words}</button>`).join('')}</div>
          <p class="row-fixed" data-fixed="weight"></p></div>
        <div class="row"><span class="row-name" data-out="berths">Crew</span>${stepper('crew', 'Fewer men', 'More men')}</div>
        <button class="key pick-same" type="button" data-act="same"></button>
        <p class="hint pick-note"></p>
      </div>
    </div>`;
  const $ = (sel) => root.querySelector(sel);
  const pic = $('.pick-pic');
  const design = () => ships[team][place[team]];
  const set = (d) => { ships[team][place[team]] = fit(d); };

  // Her picture, drawn as the map draws her, a moment after the choices settle (a new form is painted afresh).
  let painting = 0;
  const repaint = () => {
    clearTimeout(painting);
    painting = setTimeout(() => { if (design()) paintShip(pic, design(), team, nameFor(team, place[team], design().hull)); }, 80); // (the last of them may have been taken away meanwhile)
  };

  /** The sides and the squadron's ships in their row, the one on show marked and kept in sight. */
  function showSquadron() {
    const list = ships[team];
    place[team] = Math.max(0, Math.min(place[team], list.length - 1));
    for (const b of $('.pick-sides').children) {
      b.setAttribute('aria-selected', String(b.dataset.team === team));
      b.querySelector('span').textContent = String(ships[b.dataset.team].length);
    }
    const row = $('.pick-ships');
    const chips = list.map((d, k) => {
      const b = row.children[k] ?? document.createElement('button');
      if (!b.parentNode) {
        b.type = 'button';
        b.dataset.act = 'ship';
        b.append(document.createElement('b'), document.createElement('span'));
      }
      b.dataset.k = String(k);
      b.className = team;
      b.firstChild.textContent = shortName(nameFor(team, k, d.hull));
      b.lastChild.textContent = HULLS[d.hull].name;
      b.setAttribute('aria-pressed', String(k === place[team]));
      return b;
    });
    row.replaceChildren(...chips);
    const on = chips[place[team]];
    if (on) row.scrollLeft = Math.max(Math.min(row.scrollLeft, on.offsetLeft - 8), on.offsetLeft + on.offsetWidth + 8 - row.clientWidth);
    $('[data-act="fewer"]').disabled = list.length <= least(team);
    $('[data-act="more"]').disabled = list.length >= most;
    root.classList.toggle('none', !list.length);
    $('.pick-none').textContent = team === 'neutral' ? 'No neutral ships. Tap + for civilians sailed by the computer: they never fight, and join the first side to board them.' : `No ${SIDE_NAMES[team]} ships: the batteries hold the port alone. Tap + to add one.`;
    $('.pick-forts').textContent = port() ? `The ${SIDE_NAMES[port().holds]} also have the port’s ${port().forts} batteries.` : ''; // (whichever side's on show, so nothing shifts between them)
    if (list.length) showShip();
  }

  /** The ship on show: her picture and figures, and the choices her hull allows, each in its own row whether she has it or no. */
  function showShip() {
    const d = design();
    const h = HULLS[d.hull];
    const st = deriveStats(d);
    const kinds = hullsFor(team);
    const kind = $('.listing select');
    const lot = kinds.join();
    if (kind.dataset.for !== lot) {
      kind.dataset.for = lot;
      kind.replaceChildren(...kinds.map((k) => new Option(HULLS[k].name, k)));
    }
    kind.value = d.hull;
    // A battery has choices of its own in the guns' rows: its shot, and its walls.
    root.classList.toggle('fort', !!h.fort);
    $('.pick-cap').textContent = h.fort ? `${st.beam.toFixed(1)} long, ${+st.length.toFixed(1)} deep, ${plural(d.guns, 'heavy gun')}` : formOf(st, h);
    showBars($('.pick-bars'), st, d);
    const out = (k, words) => { $(`[data-out="${k}"]`).textContent = words; };
    const bounds = (act, low, high) => {
      $(`[data-act="${act}"][data-by="-1"]`).disabled = low;
      $(`[data-act="${act}"][data-by="1"]`).disabled = high;
    };
    /** A row's controls, or, when her hull leaves no choice, `words` in their place. */
    const fixed = (row, words) => {
      const p = $(`[data-fixed="${row}"]`);
      p.textContent = words;
      p.parentNode.classList.toggle('fixed', !!words);
    };
    const [lo, hi] = lengthRange(h);
    out('long', h.fort ? `Length, ${d.guns} guns` : 'Length');
    out('arms', h.fort ? 'Shot' : 'Guns');
    out('len', `${Math.round(h.fort ? st.beam : st.length)}`);
    for (const b of root.querySelectorAll('[data-act="furnace"]')) b.setAttribute('aria-checked', String(!!d.furnace === !!b.dataset.v));
    for (const b of root.querySelectorAll('[data-act="wall"]')) b.setAttribute('aria-checked', String(d.wall === b.dataset.v));
    bounds('len', d.extra <= lo, d.extra >= hi);
    fixed('len', lo < hi ? '' : `${Math.round(st.length)}, always`);
    const ported = !h.oars && h.ports && !h.slide && !h.mortar;
    out('guns', `${d.guns ?? 0}`);
    if (ported) bounds('guns', d.guns <= 0, d.guns >= 2 * st.ports);
    fixed('guns', ported || h.fort ? '' : h.slide ? `A slide gun ahead${h.flank ? `, and ${h.flank} beside it` : ''}` : h.mortar ? 'One mortar' : 'None');
    // The same three buttons give a gun's weight, or a mortar's, which is only ever medium or heavy.
    out('heft', h.fort ? 'Walls' : h.mortar ? 'Mortar' : 'Gun weight');
    for (const b of root.querySelectorAll('[data-act="weight"]')) {
      const w = GUN_WEIGHTS[b.dataset.w];
      b.setAttribute('aria-checked', String((h.mortar ? d.mortar : d.gunWeight) === b.dataset.w));
      b.disabled = h.mortar ? !MORTARS[b.dataset.w] : st.beam < w.beam;
      b.title = !b.disabled ? '' : h.mortar ? 'No mortar is so light' : `${w.name} guns need a beam of ${w.beam}`;
    }
    fixed('weight', ported || h.mortar || h.fort ? '' : h.slide ? `Extra heavy${h.flank ? ', the others heavy' : ''}` : 'None');
    out('crew', `${d.crew}`);
    out('berths', `Crew, of ${st.berths}`);
    bounds('crew', d.crew <= crewStep(d), d.crew >= st.berths);
    const same = $('.pick-same');
    same.textContent = `Make every ${SIDE_NAMES[team]} ship like ${h.fort ? 'it' : 'her'}`;
    same.disabled = ships[team].length < 2;
    $('.pick-note').innerHTML = notes(d, st, wind());
    repaint();
  }

  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const by = Number(el.dataset.by ?? 0);
    const list = ships[team];
    switch (el.dataset.act) {
      case 'side': team = el.dataset.team; $('.pick-ships').scrollLeft = 0; showSquadron(); return;
      case 'ship': place[team] = Number(el.dataset.k); showSquadron(); return;
      case 'more':
        // A new ship is built like the one on show, and takes her place on show at the end of the row.
        if (list.length >= most) return;
        list.push(list.length ? { ...design() } : fit(designOf(hullsFor(team)[0])));
        place[team] = list.length - 1;
        showSquadron();
        return;
      case 'fewer':
        if (list.length <= least(team)) return;
        list.splice(place[team], 1);
        showSquadron();
        return;
      case 'same': {
        const like = design();
        list.forEach((_, k) => { list[k] = { ...like }; });
        showSquadron();
        return;
      }
      default: break;
    }
    const d = { ...design() };
    switch (el.dataset.act) {
      case 'hull': {
        const hulls = hullsFor(team);
        set(designOf(hulls[(hulls.indexOf(d.hull) + by + hulls.length) % hulls.length]));
        break;
      }
      case 'len': {
        // Lengthened with every port armed, she arms the new pair too.
        const full = !HULLS[d.hull].fort && d.guns >= 2 * portsOf(d).length;
        d.extra += by;
        if (by > 0 && full) d.guns += 2;
        set(d);
        break;
      }
      case 'guns': d.guns += 2 * by; set(d); break;
      case 'weight': d[HULLS[d.hull].mortar ? 'mortar' : 'gunWeight'] = el.dataset.w; set(d); break;
      case 'furnace': d.furnace = !!el.dataset.v; set(d); break;
      case 'wall': d.wall = el.dataset.v; set(d); break;
      case 'crew': d.crew += by * crewStep(d); set(d); break;
      default: return;
    }
    showSquadron();
  });
  $('.listing select').addEventListener('change', (e) => {
    set(designOf(e.target.value));
    showSquadron();
  });

  return {
    show(side) {
      if (side) team = side;
      showSquadron();
    },
    close: () => clearTimeout(painting),
  };
}

/** Her form, in words. */
export const formOf = (st, h) => `${st.length.toFixed(1)} long, ${st.beam} wide, ${h.masts.length ? `${plural(h.masts.length, 'mast')}, ${st.rig.name}${h.oars ? ', and oars' : ''}` : 'oars only'}`;

/** One bar: `v` of `max`, marked at `f`, the yardstick's, and green or orange as it's better or worse than that (`less`: the less of it the better). */
export function barOf(label, v, f, max, { less = false, value = '' } = {}) {
  const cls = Math.abs(v - f) < 0.02 * f ? '' : v > f !== less ? 'up' : 'down', pct = (x) => `${Math.min(100, (x / max) * 100).toFixed(1)}%`;
  return `<div class="pick-bar"><b>${label}</b><div class="bar ${cls}"><i style="width:${pct(v)}"></i><u style="left:${pct(f)}"></u></div>${value && `<span>${value}</span>`}</div>`;
}

/** Her figures in `root`, a bar each, against a frigate's. */
export function showBars(root, st, d) {
  root.innerHTML = BARS.map((r) => barOf(r.label, r.of(st, d), r.of(FRIGATE, FRIGATE_DESIGN), r.max, { value: r.count ? `${r.of(st, d)}` : '' })).join('');
  root.setAttribute('aria-label', BARS.map((r) => { const v = r.of(st, d), f = r.of(FRIGATE, FRIGATE_DESIGN); return r.count ? `${r.label} ${v}` : `${r.label} ${Math.abs(v - f) < 0.02 * f ? 'as' : v > f ? 'more than' : 'less than'} a frigate's`; }).join(', '));
}

/** What else to know of her: how she turns, sail against oars, the wind, and whether she has hands enough. */
export function notes(d, st, wind) {
  const h = HULLS[d.hull];
  const out = [];
  if (h.fort) {
    out.push(`A fixed battery: it never moves and can’t be sunk. Turn it to face the enemy as you deploy: ${h.bastion ? 'its guns look out from two sides that meet at a point, each side with its own shot, and the third side is open.' : 'it has walls to the front and sides, but its back is open.'}`);
    out.push(d.wall === 'stone' ? 'Stone stops every shot that doesn’t come in by a gap, and never burns.' : 'Wood lets some shot smash through, is sooner battered down, and burns.');
    if (d.furnace) out.push(`Hands carry shot to the ${st.plan.furnaces.length > 1 ? 'two furnaces' : 'furnace'} and on to the guns; a ball that strikes red-hot may start a fire.`);
    if (d.crew < st.hands) out.push(`<span class="warn">Short-handed: ${st.hands} hands to work it.</span>`);
    return out.join(' ');
  }
  const guns = (d.guns ?? 0) + st.plan.bowGuns.length;
  const fast = Math.round(st.turnAtMaxSpeed * DEG);
  const armed = h.mortar ? `A ${d.mortar} mortar` : guns ? plural(guns, 'gun') : 'No guns';
  out.push(h.oars
    ? `${armed}. Pivots on the spot under oars; turns ${fast}° a turn at full speed.`
    : `${armed}. Turns ${Math.round(st.turnAtMinSpeed * DEG)}° a turn at her slowest, ${fast}° at full speed.`);
  if (st.sailSpeed && st.oarSpeed) out.push(`Under sail ${st.sailSpeed.toFixed(1)}, under oars ${st.oarSpeed.toFixed(1)}.`);
  if (h.open) out.push('An open boat: no pump, so her hands bail, and no helm: she steers by her oars. One hand can grapple a ship, and her crew never strike.');
  if (h.mortar) {
    out.push(d.mortar === 'medium'
      ? 'It throws a shell every turn, but the blast reaches half as far as a heavy one’s and lights fewer fires.'
      : 'It throws a shell about every other turn, with a wide blast that sets much of a deck alight.');
    out.push('It bears on anything ahead of her beam, but nothing close to, and shoots best when she’s lain still a few turns.');
  }
  if (d.hull === 'whaler') out.push('A whaler: slow and unarmed, but a big crew, all of them hands for whoever takes her.');
  else if (h.role === 'fishing') out.push('A fishing boat: broad and bluff, built to carry her nets and catch, not to sail fast.');
  if (h.role === 'merchant') out.push('A merchantman: a deep hold and few hands.');
  if (h.chasers) out.push('She always carries two light bow chasers, firing ahead.');
  if (wind) {
    const rig = st.rig;
    if (!rig.close) out.push('The wind doesn’t slow her: she rows straight into it.');
    else {
      const sail = st.sailSpeed * (1 - WIND.cap * rig.foul);
      const into = Math.cbrt(sail ** 3 + (st.oarSpeed ?? 0) ** 3);
      out.push(`Into the wind she makes ${into.toFixed(1)}; no loss beyond ${Math.round(rig.close * DEG)}° off it.`);
    }
  }
  if (d.crew < st.hands) {
    const rowing = st.oars ? `, so only ${st.rowers} of ${st.oars} oars are pulled` : '';
    out.push(`<span class="warn">Short-handed: ${st.hands} hands to work her${rowing}.</span>`);
  }
  return out.join(' ');
}

/** Paint her into `cv` as the map draws her, bow to the right, on the sea, as large as whole pixels allow; `hurt`, as the last battle left her. */
export function paintShip(cv, design, team, name, hurt = null) {
  if (!cv.clientWidth) return;
  const ship = new Ship({ name, team, x: 0, y: 0, heading: 0, ...shipOptions(fit(design)) });
  if (hurt) ship.comeHurt(hurt);
  paintShipOn(cv, ship);
}
