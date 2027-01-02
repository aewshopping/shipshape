// The campaign's cards, laid out before every battle: a card for each of his ships and each of his captains, and on the table a space for as many ships as there's
// room for at the place, with a captain's space over each, what he's good at under him, and under her the sailors she'll have, every one of them as he'll be seen on her deck (`crowd.js`). He drags a card to a space, or back to his hand, or taps it for a closer look, with everything about it and a button that does the same.
// Sailors go aboard from the pool at the foot of it all, and back, by the − and + under each ship. The first mate says at the head of it which ships he'd take (`advice.js`), and a ship or a sailor has a page of its own for all its figures (`detailsPage.js`).
// Which may be laid where, and who's to man them, are the campaign's rules (`Campaign`, campaign.js); this only shows them. (Cards because the owner asked for them, here and nowhere else: GUIDES/interface-design.md.)

import { adviceOn, picksFor } from './advice.js';
import { HULLS, SKILLS, skillBrief, skillDoes } from './config.js';
import { SPACES, allSail, called, floatsAt, fullHands, leastHands, mostAt, mostHands } from './campaign.js';
import { CAPTAINS } from './captains.js';
import { shipCard } from './cardArt.js';
import { backdrop, portrait } from './crewArt.js';
import { Crowd } from './crowd.js';
import { sailorDetails, shipDetails, whereabouts } from './detailsPage.js';
import { SHOT_ICONS, SKILL_ICONS } from './icons.js';
import { freshContext } from './pixels.js';
import { FACE, faceOf as speakerFace } from './portraits.js';
import { boatsFor, deriveStats, designOf, fit } from './shipyard.js';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** A sailor goes aboard, or ashore, at a tap; held down, this many seconds and then one after another, so many a second. */
const HELD_FOR = 0.35;
const A_SECOND = 14;
/** Letters a second the first mate speaks at, and the seconds between the beats of his jaw. */
const TALK = 60;
const JAW = 0.13;
/** How far a finger goes before it's dragging a card and no longer tapping it, in CSS pixels. */
const STIR = 7;
/** How far a card leans as it's swept along, in degrees, at the most. */
const LEAN = 14;
/** Every kind's rim, by what she's worth: from plain wood to gold. */
const RIM = { rowboat: 'wood', trawler: 'wood', gunboat: 'bronze', sloop: 'bronze', fluyt: 'bronze', whaler: 'bronze', galley: 'silver', brig: 'silver', bomb: 'silver', frigate: 'gold', line: 'royal' };

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** All the guns she mounts, her bow's too, and those of them still aboard. */
const gunsOf = (ship) => { const all = (ship.guns ?? 0) + deriveStats(fit(designOf(ship.hull, ship))).plan.bowGuns.length; return [all - (ship.hurt?.guns.length ?? 0), all]; };
/** A captain as crewArt.js would have him, for his picture. */
const sitter = (m) => ({ team: 'player', captain: true, admiral: !!m.admiral, key: m.key, id: 0, wounds: m.wounds ?? 0 });

/** How good he is at something, as so many of three marks filled, `next` of them outlined if that's what he'd be. */
export const pips = (level, next = 0) => `<span class="pips" role="img" aria-label="level ${level}">${[1, 2, 3].map((k) => `<u${k <= level ? ' class="full"' : k <= next ? ' class="next"' : ''}></u>`).join('')}</span>`;

/** A card's front: a captain's or a ship's, `name` being what the player calls himself. */
export function faceOf(card, item, name) {
  if (item.key) {
    card.innerHTML = `<span class="art" style="background-image:${backdrop(item)}"><img alt="" src="${portrait(sitter(item))}"></span><b></b>`;
    card.querySelector('b').textContent = item.admiral ? name : CAPTAINS[item.key].short ?? item.name;
    card.setAttribute('aria-label', `Captain ${item.admiral ? name : item.name}: ${Object.entries(item.skills).map(([k, level]) => `${SKILLS[k].name}, level ${level}`).join('; ')}`);
    return;
  }
  const [guns] = gunsOf(item), hands = item.hands || fullHands(item);
  card.innerHTML = `<span class="art"><img alt="" src="${shipCard(item)}"><span class="carries"><span><i>${SHOT_ICONS.round}</i>${guns}</span><span><img alt="" src="${portrait({ team: 'player', id: 3 })}"><output>${hands}</output></span></span></span><b></b><em></em>`;
  card.querySelector('b').textContent = item.name;
  card.querySelector('em').textContent = HULLS[item.hull].name;
  card.dataset.rim = RIM[item.hull] ?? 'bronze';
  card.classList.toggle('hurt', !!item.hurt);
  card.setAttribute('aria-label', `${item.name}, ${HULLS[item.hull].name}: ${plural(guns, 'gun')}, ${plural(hands, 'hand')}${item.hurt ? '. Damaged' : ''}`);
}

/**
 * Show the page in `root` (the overlay) for `campaign`, before the battle at `place` (`title`, what it's called, if it isn't by the place; `word`, what's said of it), or, with none, only to look over and change.
 * `onChange()` whenever he's changed something, `onFight()` as he goes to battle, `onBack()` for the chart (but not once he's sailed: he's seen what the Armament did meanwhile), and `sound(what)`, 'lift', 'lay' or 'no', as a card is moved.
 */
export function showDeck(root, campaign, place, { title = '', word = '', onChange, onFight, onBack, sound = () => {} }) {
  const most = place ? mostAt(place, campaign) : SPACES, name = campaign.name ?? 'The Admiral';
  const deep = (ship) => !!place && !floatsAt(ship, place, campaign); // (there isn't the water for her there)
  if (campaign.deck.length < most || campaign.deck.some((d, k) => (k >= most && (d.ship || d.captain)) || (d.ship && deep(campaign.fleet.find((s) => s.name === d.ship))))) { campaign.fitTo(most, place); onChange(); }
  root.innerHTML = `
    <div class="muster deck-page" data-hand="ship" data-spaces="${most > SPACES ? 'many' : most}">
      <header class="muster-head"><h2></h2></header>
      <p class="hint deck-word"></p>
      <main class="deck-table"><div class="deck-said"><p class="deck-words" aria-hidden="true"><b></b><u></u></p><p class="deck-all"></p></div><div class="deck-spaces">${Array.from({ length: most }, (_, k) => `
        <div class="deck-column"><div class="space" data-kind="captain" data-k="${k}"><span>Captain</span></div><div class="good-at" data-k="${k}"></div><div class="space" data-kind="ship" data-k="${k}"><span>Ship</span></div>
          <button class="crew-card" type="button" data-k="${k}"><canvas></canvas><b></b></button>
          <div class="crew-step" data-k="${k}"><button class="step" type="button" data-by="-1" aria-label="A sailor ashore">−</button><button class="step" type="button" data-by="1" aria-label="A sailor aboard">+</button></div></div>`).join('')}</div></main>
      <section class="deck-hand">
        <div class="choice hand-tabs" role="tablist"><button type="button" role="tab" data-hand="ship"></button><button type="button" role="tab" data-hand="captain"></button><button type="button" role="tab" data-hand="sailor"></button></div>
        <div class="hand" data-kind="ship"><p></p></div><div class="hand" data-kind="captain"><p></p></div>
        <button class="deck-pool" type="button"><b></b><canvas></canvas></button>
      </section>
      <footer class="muster-foot">${place ? `${campaign.trial || place === campaign.at ? '<button class="key back" type="button">Back</button>' : '<button class="key best" type="button">Best hand</button>'}<button class="key main go" type="button">To Battle</button>` : '<button class="key best" type="button">Best hand</button><button class="key main back" type="button">Done</button>'}</footer>
      <div class="deck-look" hidden></div>
      <div class="deck-details" hidden></div>
    </div>`;
  root.classList.remove('hidden', 'curtain', 'start');
  root.classList.add('page');
  const $ = (sel) => root.querySelector(sel), page = $('.deck-page'), look = $('.deck-look'), details = $('.deck-details');
  $('h2').textContent = title || (place ? (campaign.meets(place) ? 'The Armament is here!' : `${called(place)[0].toUpperCase()}${called(place).slice(1)}`) : 'Your cards');

  /** The cards by what they're of, and what each is of. */
  const cards = new Map(), idOf = (item) => (item.key ? `c:${item.key}` : `s:${item.name}`);
  const itemOf = (id) => (id.startsWith('c:') ? campaign.captains.find((m) => m.key === id.slice(2)) : campaign.fleet.find((s) => s.name === id.slice(2)));
  const kindOf = (item) => (item.key ? 'captain' : 'ship');
  const cardFor = (item) => {
    const id = idOf(item);
    if (!cards.has(id)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `playing-card ${kindOf(item)}`;
      b.dataset.id = id;
      cards.set(id, b);
      faceOf(b, item, name);
    }
    return cards.get(id);
  };
  const spaceOf = (item) => campaign.deck.findIndex((d) => (item.key ? d.captain === item.key : d.ship === item.name));

  /** Lay every card where the campaign has it, each going there from where it was seen last (`from`, for one let go of: where the finger left it). */
  const deal = (from = new Map(), first = false) => {
    const was = new Map([...cards].filter(([, b]) => b.isConnected).map(([id, b]) => [id, from.get(id) ?? b.getBoundingClientRect()]));
    for (const el of page.querySelectorAll('.space')) {
      const { [el.dataset.kind]: held } = campaign.deck[el.dataset.k], item = held && (el.dataset.kind === 'ship' ? campaign.fleet.find((s) => s.name === held) : campaign.captains.find((m) => m.key === held));
      const card = item && cardFor(item);
      for (const c of [...el.querySelectorAll('.playing-card')]) if (c !== card) c.remove();
      if (card && card.parentElement !== el) el.append(card);
      el.classList.toggle('full', !!card);
    }
    for (const el of page.querySelectorAll('.hand')) {
      const kind = el.dataset.kind, list = (kind === 'ship' ? campaign.fleet : campaign.captains).filter((item) => spaceOf(item) < 0);
      for (const c of [...el.querySelectorAll('.playing-card')]) if (!list.some((item) => idOf(item) === c.dataset.id)) c.remove();
      list.forEach((item, k) => { const c = cardFor(item); if (el.children[k] !== c) el.insertBefore(c, el.children[k] ?? null); });
      el.querySelector('p').textContent = list.length ? '' : kind === 'ship' ? 'Every ship you have is on the table.' : 'Every captain you have is on the table.';
    }
    for (const [id, b] of cards) if (itemOf(id)) { b.classList.toggle('out', spaceOf(itemOf(id)) >= 0); b.classList.toggle('deep', !itemOf(id).key && deep(itemOf(id))); }
    man();
    if (!still()) for (const [id, b] of cards) {
      const now = b.getBoundingClientRect(), then = was.get(id);
      if (first) b.animate([{ transform: `translate(${(chanceOf(id) - 0.5) * 160}px, ${innerHeight * 0.7}px) rotate(${(chanceOf(id) - 0.5) * 80}deg)` }, { transform: 'none' }], { duration: 420, delay: Math.min(8, [...cards.keys()].indexOf(id)) * 55, easing: 'cubic-bezier(.2,.9,.3,1.12)', fill: 'backwards' });
      else if (then && now.width && then.width && (Math.abs(then.left - now.left) > 1 || Math.abs(then.top - now.top) > 1)) {
        b.animate([{ transform: `translate(${then.left - now.left}px, ${then.top - now.top}px) scale(${then.width / now.width}) rotate(${then.lean ?? 0}deg)`, zIndex: 5 }, { transform: 'none', zIndex: 5 }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
      }
    }
    tell();
  };

  /** The sailors aboard each ship on the table, as they'd stand on her deck, her captain first, and what the captain over her is good at; and everybody else in the pool. */
  const crowds = [...page.querySelectorAll('.crew-card canvas')].map((cv) => new Crowd(cv)), pool = new Crowd($('.deck-pool canvas'));
  const man = () => {
    const { aboard } = campaign.companies, { sailing } = campaign;
    campaign.deck.slice(0, most).forEach((d, k) => {
      const ship = campaign.fleet.find((s) => s.name === d.ship), captain = campaign.captains.find((m) => m.key === d.captain), [card] = page.querySelectorAll(`.crew-card[data-k="${k}"]`);
      page.querySelector(`.good-at[data-k="${k}"]`).innerHTML = captain ? Object.entries(captain.skills).map(([key, level]) => `<p><i>${SKILL_ICONS[key]}</i><span>${skillBrief(key, level)}</span></p>`).join('') : '';
      crowds[k].show(ship ? aboard[sailing.indexOf(ship)].map((m, i) => (i ? m : { ...m, captain: true, of: m })) : []);
      card.disabled = !ship;
      card.querySelector('b').textContent = ship ? `${ship.hands} of ${mostHands(ship)}` : 'Crew';
      card.setAttribute('aria-label', ship ? `The ${ship.name}'s crew: ${ship.hands} of ${mostHands(ship)}. Look at one of them` : 'No crew yet');
      const [less, more] = page.querySelectorAll(`.crew-step[data-k="${k}"] .step`);
      less.disabled = !ship || ship.hands <= leastHands(ship);
      more.disabled = !ship || ship.hands >= mostHands(ship) || !campaign.ashore;
      if (ship) cards.get(idOf(ship)).querySelector('output').value = String(ship.hands);
    });
    for (const s of campaign.fleet) if (!s.hands && cards.has(idOf(s))) cards.get(idOf(s)).querySelector('output').value = String(fullHands(s));
    const spare = campaign.pool;
    pool.show(spare);
    $('.deck-pool b').textContent = spare.length ? `Pool ${spare.length}` : 'Pool empty';
    $('.deck-pool').disabled = !spare.length;
    $('.deck-pool').setAttribute('aria-label', spare.length ? `${plural(spare.length, 'sailor')} in the pool. Look at one of them` : 'Nobody in the pool');
    $('.hand-tabs [data-hand=sailor]').textContent = `Sailors ${spare.length}`;
  };

  /** What the page says of it all, in words. */
  const tell = () => {
    const { sailing } = campaign, inHand = (list) => list.filter((item) => spaceOf(item) < 0).length;
    $('.hand-tabs [data-hand=ship]').textContent = `Ships ${inHand(campaign.fleet)}`;
    $('.hand-tabs [data-hand=captain]').textContent = `Captains ${inHand(campaign.captains)}`;
    for (const t of page.querySelectorAll('.hand-tabs button')) t.setAttribute('aria-selected', String(t.dataset.hand === page.dataset.hand));
    $('.deck-word').textContent = !sailing.length ? 'Drag a ship to a space.' : say || word || `Room for ${place && allSail(place, campaign) ? 'every ship' : plural(most, 'ship')}. You have ${plural(campaign.hands, 'sailor')}.`;
    const go = $('.go');
    if (go) go.disabled = !sailing.length;
  };
  /** Something that needed saying of the last card he tried to lay, till he lays another. */
  let say = '';
  const show = (kind) => {
    page.dataset.hand = kind;
    tell();
    if (kind === 'sailor') pool.show(campaign.pool); // (it can't be drawn till it's in sight)
  };

  /** Lay a card in a space, or (null) take it back into his hand. */
  const put = (item, space, from) => {
    say = '';
    let done = true;
    if (space === null) campaign.lift(item);
    else if (item.key) campaign.post(item, space);
    else if (deep(item)) { done = false; say = `The ${item.name} draws too much water for this place.`; }
    else {
      const out = campaign.fleet.find((s) => s.name === campaign.deck[space].ship);
      done = campaign.lay(item, space);
      if (!done) say = `${plural(campaign.short(item, out), 'sailor')} short for the ${item.name}.`;
    }
    sound(done ? 'lay' : 'no');
    if (done) onChange();
    deal(from);
    const card = cards.get(idOf(item));
    if (!done && !still()) card.animate([{ translate: '0' }, { translate: '-7px' }, { translate: '7px' }, { translate: '-4px' }, { translate: '0' }], { duration: 300, delay: 200 });
    else if (space !== null) card.scrollIntoView({ block: 'nearest' });
    if (done && space !== null && !still()) card.closest('.space').animate([{ boxShadow: '0 0 0 0 rgba(255, 207, 90, 0.9)' }, { boxShadow: '0 0 0 18px rgba(255, 207, 90, 0)' }], { duration: 480 });
  };

  // ------------------------------------------------------------------- dragging

  /** The card under his finger: `{ card, item, id (the pointer's), x, y (where it went down), dx, dy, lean, live }`. */
  let held = null;
  const spaceUnder = (x, y, kind) => {
    for (const el of page.querySelectorAll(`.space[data-kind=${kind}]`)) {
      const r = el.closest('.deck-column').getBoundingClientRect(); // (anywhere in the column will do: a captain dropped on his ship is meant for her)
      if (x > r.left - 6 && x < r.right + 6 && y > r.top - 20 && y < r.bottom + 12) return el;
    }
    return null;
  };
  const letGo = () => {
    page.classList.remove('dragging');
    delete page.dataset.held;
    for (const el of page.querySelectorAll('.space.over')) el.classList.remove('over');
    if (held) { held.card.classList.remove('held'); held.card.style.cssText = ''; }
    held = null;
  };
  page.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('.playing-card');
    if (!card || held || e.button || look.contains(card)) return;
    held = { card, item: itemOf(card.dataset.id), id: e.pointerId, x: e.clientX, y: e.clientY, last: e.clientX, lean: 0, live: false };
  });
  page.addEventListener('pointermove', (e) => {
    if (!held || e.pointerId !== held.id) return;
    const dx = e.clientX - held.x, dy = e.clientY - held.y;
    if (!held.live) {
      if (Math.hypot(dx, dy) < STIR) return;
      held.live = true;
      const r = held.card.getBoundingClientRect();
      held.box = r;
      held.card.setPointerCapture(e.pointerId);
      Object.assign(held.card.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, margin: '0' });
      held.card.classList.add('held');
      page.classList.add('dragging');
      page.dataset.held = kindOf(held.item);
      sound('lift');
      page.querySelector(`.space[data-kind=${kindOf(held.item)}]`).scrollIntoView({ block: 'nearest', behavior: still() ? 'auto' : 'smooth' }); // (where it might go, if that's out of sight)
    }
    held.lean += (Math.max(-LEAN, Math.min(LEAN, (e.clientX - held.last) * 2.2)) - held.lean) * 0.35;
    held.last = e.clientX;
    held.card.style.transform = `translate(${dx}px, ${dy}px) rotate(${held.lean.toFixed(1)}deg) scale(1.07)`;
    const over = spaceUnder(e.clientX, e.clientY, kindOf(held.item));
    for (const el of page.querySelectorAll('.space')) el.classList.toggle('over', el === over);
  });
  /** Let the card fall where it is: into the space under it, or back to his hand from one. */
  const drop = (e) => {
    if (!held || e.pointerId !== held.id) return;
    const { item, live, card, lean } = held, at = card.getBoundingClientRect();
    if (!live) { held = null; return; } // (a tap, and the click will see to it)
    const over = spaceUnder(e.clientX, e.clientY, kindOf(item)), space = over ? Number(over.dataset.k) : null, was = spaceOf(item);
    letGo();
    dropped = performance.now();
    const from = new Map([[idOf(item), Object.assign({ left: at.left, top: at.top, width: at.width }, { lean })]]);
    if (e.type === 'pointerup' && space !== (was < 0 ? null : was)) put(item, space, from);
    else deal(from);
  };
  let dropped = -Infinity;
  page.addEventListener('pointerup', drop);
  page.addEventListener('pointercancel', drop);

  // ---------------------------------------------------------------- a closer look

  /** Hold a card up close, with all there is to know of it, and the button that lays it or takes it back. */
  const holdUp = (item) => {
    const kind = kindOf(item), at = spaceOf(item), free = campaign.deck.findIndex((d, k) => k < most && !d[kind]);
    const sunk = kind === 'ship' && at < 0 && deep(item), lacks = kind === 'ship' && at < 0 && !sunk ? campaign.short(item) : 0;
    const act = at >= 0 ? 'Take back' : sunk ? 'Too deep for here' : lacks ? `${plural(lacks, 'sailor')} short` : free < 0 ? 'No space free' : kind === 'ship' ? 'Sail' : 'Take command';
    look.innerHTML = `<div class="look-card" role="dialog" aria-modal="true"><div class="look-face"></div><div class="look-words"></div><div class="look-foot"><button class="key shut" type="button">Close</button><button class="key main act" type="button"${at < 0 && (free < 0 || lacks || sunk) ? ' disabled' : ''}>${act}</button><button class="key more" type="button">View details</button></div></div>`;
    const face = cardFor(item).cloneNode(true), words = look.querySelector('.look-words');
    face.classList.remove('out');
    face.tabIndex = -1;
    if (item.key && !item.admiral) face.querySelector('b').textContent = item.name;
    look.querySelector('.look-face').append(face);
    look.querySelector('.look-card').setAttribute('aria-label', item.admiral ? name : item.name);
    if (kind === 'captain') {
      words.innerHTML = `${Object.entries(item.skills).map(([k, level]) => `<p class="skill"><i>${SKILL_ICONS[k]}</i><span><b>${SKILLS[k].name}</b>${pips(level)}<br>${skillDoes(k, level)}</span></p>`).join('')}<p class="tale"></p>`;
      words.querySelector('.tale').textContent = item.admiral ? 'Win a battle in command of a ship, and you get better at one of these.' : CAPTAINS[item.key].tale;
    } else {
      const [guns, all] = gunsOf(item), masts = item.hurt?.masts.length ?? 0, carries = boatsFor(item), boats = carries - (item.hurt?.boats ?? 0);
      words.innerHTML = `<p>${guns === all ? (all ? plural(all, 'gun') : 'No guns') : `${guns} of ${plural(all, 'gun')} left`}${masts ? `, ${plural(masts, 'mast')} lost` : ''}${carries ? `, ${boats < carries ? `${boats} of ` : ''}${plural(carries, 'boat')}` : ''}</p>
        <p>Full crew ${fullHands(item)}, room for ${mostHands(item)}</p>`;
    }
    bring();
    look.querySelector('.more').addEventListener('click', () => open((root, back) => (kind === 'ship' ? shipDetails(root, item, back) : sailorDetails(root, item, { name: item.admiral ? name : item.name, where: whereabouts(campaign, item), back }))));
    look.querySelector('.act').addEventListener('click', () => { shut(); put(item, at >= 0 ? null : free); }, { once: true });
    look.querySelector('.act').focus({ preventScroll: true });
  };
  const bring = () => {
    const was = look.hidden;
    look.hidden = false;
    if (was && !still()) look.querySelector('.look-card').animate([{ transform: 'scale(0.7) rotate(-5deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,.9,.3,1.25)' });
  };
  const shut = () => { look.hidden = true; look.innerHTML = ''; };

  /** Hold up one of the sailors in a `crowd` he's tapped, with the ones either side of him a tap away, and a button to send him to a ship or back to the pool. */
  const single = (crowd, k) => {
    const m = crowd.men[k].of ?? crowd.men[k];
    if (m.key) { holdUp(m); return; }
    const to = campaign.berthFor(m), act = to?.ship ? `To the ${to.ship.name}` : m.ship ? 'To the pool' : 'No room aboard';
    look.innerHTML = `<div class="look-card" role="dialog" aria-modal="true"><div class="look-face"><button class="step" type="button" data-to="-1" aria-label="The one before">‹</button><div class="playing-card sailor"><span class="art"><img alt="" src="${portrait({ ...crowd.men[k], team: 'player' })}"></span><b></b></div><button class="step" type="button" data-to="1" aria-label="The next">›</button></div><div class="look-words"><p></p></div>
      <div class="look-foot"><button class="key shut" type="button">Close</button><button class="key act" type="button"${to ? '' : ' disabled'}></button><button class="key main more" type="button">View details</button></div></div>`;
    look.querySelector('.playing-card b').textContent = m.name;
    look.querySelector('.look-card').setAttribute('aria-label', m.name);
    look.querySelector('.look-words p').textContent = m.mate ? 'The first mate. He stays by you.' : whereabouts(campaign, m);
    look.querySelector('.act').textContent = m.mate ? 'First mate' : act;
    bring();
    for (const b of look.querySelectorAll('[data-to]')) b.addEventListener('click', () => single(crowd, (k + Number(b.dataset.to) + crowd.men.length) % crowd.men.length));
    look.querySelector('.act').addEventListener('click', () => { campaign.send(m); onChange(); sound('lay'); shut(); man(); tell(); }, { once: true });
    look.querySelector('.more').addEventListener('click', () => open((root, back) => sailorDetails(root, crowd.men[k], { name: m.name, where: whereabouts(campaign, m), back })));
    look.querySelector('.more').focus({ preventScroll: true });
  };

  /** Open a page over it all, `fill(root, back)`, and come back to the card he was looking at. */
  const open = (fill) => {
    details.hidden = false;
    fill(details, () => { details.hidden = true; details.innerHTML = ''; look.querySelector('.more')?.focus({ preventScroll: true }); });
  };

  // ------------------------------------------------------------------- manning them

  /** One sailor aboard a ship, or ashore, and on for as long as the button's held. */
  let manning = 0;
  const step = (b) => {
    const ship = campaign.fleet.find((s) => s.name === campaign.deck[b.parentElement.dataset.k].ship);
    if (!ship || b.disabled) return false;
    campaign.crew(ship, Number(b.dataset.by));
    say = '';
    man();
    tell();
    return true;
  };
  const belay = () => { if (manning) onChange(); clearTimeout(manning); manning = 0; };
  page.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.crew-step .step');
    if (!b || e.button) return;
    show('sailor');
    const on = (after) => { manning = setTimeout(() => (step(b) ? on(1 / A_SECOND) : belay()), after * 1000); };
    if (step(b)) { sound('lay'); on(HELD_FOR); }
  });
  for (const kind of ['pointerup', 'pointercancel', 'pointerleave']) page.addEventListener(kind, belay);

  // ------------------------------------------------------------------- what the first mate has to say

  const face = freshContext(FACE, FACE), advice = adviceOn(campaign, place);
  if (face) { face.canvas.className = 'deck-face'; face.canvas.setAttribute('aria-hidden', 'true'); $('.deck-said').prepend(face.canvas); }
  $('.deck-all').textContent = `Thomas Softy: ${advice}`;
  let said = still() ? advice.length : 0, at = performance.now(), asked = 0, mouth = null;
  const speak = (now) => {
    said = Math.min(advice.length, said + Math.min(0.2, (now - at) / 1000) * TALK);
    at = now;
    const n = Math.floor(said), talk = n < advice.length && Math.floor(now / 1000 / JAW) % 2 === 0;
    $('.deck-words b').textContent = advice.slice(0, n);
    $('.deck-words u').textContent = advice.slice(n); // (laid out already, but not seen, so no word jumps to another line)
    if (mouth !== talk) { mouth = talk; face?.drawImage(speakerFace('softy', { talk }), 0, 0); }
    asked = n < advice.length ? requestAnimationFrame(speak) : 0;
  };
  speak(at);

  const resized = () => { man(); };
  addEventListener('resize', resized);
  const leave = (then) => {
    belay();
    cancelAnimationFrame(asked);
    removeEventListener('resize', resized);
    for (const c of [...crowds, pool]) c.strike();
    if (face) face.canvas.width = face.canvas.height = 0;
    removeEventListener('keydown', onKey);
    root.classList.remove('page');
    then();
  };
  const onKey = (e) => { if (e.key !== 'Escape' || look.hidden) return; e.stopPropagation(); if (details.hidden) shut(); else details.querySelector('.back').click(); };
  addEventListener('keydown', onKey);
  page.addEventListener('click', (e) => {
    if (!details.hidden) return;
    if (!look.hidden) { if (e.target === look || e.target.closest('.shut')) shut(); return; }
    if (performance.now() - dropped < 60) return; // (the end of a drag is no tap)
    const card = e.target.closest('.playing-card'), tab = e.target.closest('.hand-tabs button'), space = e.target.closest('.space');
    const crowd = e.target.closest('.crew-card') ? crowds[e.target.closest('.crew-card').dataset.k] : e.target.closest('.deck-pool') && pool, stepper = e.target.closest('.crew-step .step');
    if (card) holdUp(itemOf(card.dataset.id));
    else if (stepper) { if (!e.detail && step(stepper)) { show('sailor'); onChange(); } } // (by the keyboard: a finger's done it already)
    else if (crowd) single(crowd, crowd.nearest(e));
    else if (tab) show(tab.dataset.hand);
    else if (space) show(space.dataset.kind); // (what might go there)
  });
  $('.best')?.addEventListener('click', () => { say = ''; campaign.muster(most, place ? picksFor(campaign, place).map((p) => p.ship) : [], place); onChange(); sound('lay'); deal(); });
  $('.back')?.addEventListener('click', () => leave(onBack), { once: true });
  $('.go')?.addEventListener('click', () => leave(onFight), { once: true });
  // Whatever's in his hand and could go in an empty space is what he's shown first.
  if (campaign.fleet.length <= campaign.sailing.length && campaign.captains.some((m) => spaceOf(m) < 0)) page.dataset.hand = 'captain';
  deal(new Map(), true);
}

/** A number from 0 to 1 from a card's name, so each is dealt its own way. */
const chanceOf = (id) => ([...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) / 997);
