// The campaign's cards, laid out before every battle: a card for each of his ships and each of his captains, and on the table a space for as many ships as there's
// room for at the place, with a captain's space over each. He drags a card to a space, or back to his hand, or taps it for a closer look, with everything about it and a button that does the same.
// Which may be laid where, and who's to man them, are the campaign's rules (`Campaign`, campaign.js); this only shows them. (Cards because the owner asked for them, here and nowhere else: GUIDES/interface-design.md.)

import { HULLS, SKILLS, skillDoes } from './config.js';
import { SPACES, called, fullHands, leastHands, mostAt, mostHands } from './campaign.js';
import { CAPTAINS } from './captains.js';
import { shipCard } from './cardArt.js';
import { backdrop, portrait } from './crewArt.js';
import { SHOT_ICONS, SKILL_ICONS } from './icons.js';
import { deriveStats, designOf, fit } from './shipyard.js';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Hands a tap adds or takes away: one at a time in a boat, more in a ship with room for them. */
const stepOf = (ship) => (mostHands(ship) < 20 ? 1 : mostHands(ship) < 40 ? 2 : 5);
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
    card.innerHTML = `<span class="art" style="background-image:${backdrop(item)}"><img alt="" src="${portrait(sitter(item))}"></span><b></b><span class="skills" aria-hidden="true">${Object.entries(item.skills).map(([k, level]) => `<i>${SKILL_ICONS[k]}</i>${pips(level)}`).join('')}</span>`;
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
  if (campaign.deck.some((d, k) => k >= most && (d.ship || d.captain))) { campaign.fitTo(most); onChange(); }
  root.innerHTML = `
    <div class="muster deck-page" data-hand="ship" data-spaces="${most}">
      <header class="muster-head"><h2></h2></header>
      <main class="deck-table"><p class="hint deck-word"></p><div class="deck-spaces">${Array.from({ length: most }, (_, k) => `
        <div class="deck-column"><div class="space" data-kind="captain" data-k="${k}"><span>Captain</span></div><div class="space" data-kind="ship" data-k="${k}"><span>Ship</span></div></div>`).join('')}</div></main>
      <section class="deck-hand">
        <div class="choice hand-tabs" role="tablist"><button type="button" role="tab" data-hand="ship"></button><button type="button" role="tab" data-hand="captain"></button></div>
        <div class="hand" data-kind="ship"><p></p></div><div class="hand" data-kind="captain"><p></p></div>
      </section>
      <footer class="muster-foot">${place ? `${campaign.trial || place === campaign.at ? '<button class="key back" type="button">Back</button>' : '<button class="key best" type="button">Best hand</button>'}<button class="key main go" type="button">To Battle</button>` : '<button class="key best" type="button">Best hand</button><button class="key main back" type="button">Done</button>'}</footer>
      <div class="deck-look" hidden></div>
    </div>`;
  root.classList.remove('hidden', 'curtain', 'start');
  root.classList.add('page');
  const $ = (sel) => root.querySelector(sel), page = $('.deck-page'), look = $('.deck-look');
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
    for (const [id, b] of cards) if (itemOf(id)) { const item = itemOf(id), out = b.querySelector('output'); if (out) out.value = String(item.hands || fullHands(item)); b.classList.toggle('out', spaceOf(item) >= 0); }
    if (!still()) for (const [id, b] of cards) {
      const now = b.getBoundingClientRect(), then = was.get(id);
      if (first) b.animate([{ transform: `translate(${(chanceOf(id) - 0.5) * 160}px, ${innerHeight * 0.7}px) rotate(${(chanceOf(id) - 0.5) * 80}deg)` }, { transform: 'none' }], { duration: 420, delay: Math.min(8, [...cards.keys()].indexOf(id)) * 55, easing: 'cubic-bezier(.2,.9,.3,1.12)', fill: 'backwards' });
      else if (then && now.width && then.width && (Math.abs(then.left - now.left) > 1 || Math.abs(then.top - now.top) > 1)) {
        b.animate([{ transform: `translate(${then.left - now.left}px, ${then.top - now.top}px) scale(${then.width / now.width}) rotate(${then.lean ?? 0}deg)`, zIndex: 5 }, { transform: 'none', zIndex: 5 }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
      }
    }
    tell();
  };

  /** What the page says of it all, in words. */
  const tell = () => {
    const { sailing } = campaign, inHand = (list) => list.filter((item) => spaceOf(item) < 0).length;
    $('.hand-tabs [data-hand=ship]').textContent = `Ships ${inHand(campaign.fleet)}`;
    $('.hand-tabs [data-hand=captain]').textContent = `Captains ${inHand(campaign.captains)}`;
    for (const t of page.querySelectorAll('.hand-tabs button')) t.setAttribute('aria-selected', String(t.dataset.hand === page.dataset.hand));
    $('.deck-word').textContent = !sailing.length ? 'Drag a ship to a space.' : say || word || `Room for ${plural(most, 'ship')}. You have ${plural(campaign.hands, 'sailor')}.`;
    const go = $('.go');
    if (go) go.disabled = !sailing.length;
  };
  /** Something that needed saying of the last card he tried to lay, till he lays another. */
  let say = '';
  const show = (kind) => { page.dataset.hand = kind; tell(); };

  /** Lay a card in a space, or (null) take it back into his hand. */
  const put = (item, space, from) => {
    say = '';
    let done = true;
    if (space === null) campaign.lift(item);
    else if (item.key) campaign.post(item, space);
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
    else if (space !== null && !still()) card.closest('.space').animate([{ boxShadow: '0 0 0 0 rgba(255, 207, 90, 0.9)' }, { boxShadow: '0 0 0 18px rgba(255, 207, 90, 0)' }], { duration: 480 });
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
    const lacks = kind === 'ship' && at < 0 ? campaign.short(item) : 0;
    const act = at >= 0 ? 'Take back' : lacks ? `${plural(lacks, 'sailor')} short` : free < 0 ? 'No space free' : kind === 'ship' ? 'Sail' : 'Take command';
    look.innerHTML = `<div class="look-card" role="dialog" aria-modal="true"><div class="look-face"></div><div class="look-words"></div><div class="look-foot"><button class="key shut" type="button">Close</button><button class="key main act" type="button"${at < 0 && (free < 0 || lacks) ? ' disabled' : ''}>${act}</button></div></div>`;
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
      const [guns, all] = gunsOf(item), masts = item.hurt?.masts.length ?? 0;
      words.innerHTML = `<p>${guns === all ? (all ? plural(all, 'gun') : 'No guns') : `${guns} of ${plural(all, 'gun')} left`}${masts ? `, ${plural(masts, 'mast')} lost` : ''}</p>
        <p>Full crew ${fullHands(item)}, room for ${mostHands(item)}</p>
        <div class="row${at < 0 ? ' fixed' : ''}"><span class="row-name">Hands</span><div class="stepper"><button class="step" type="button" data-by="-1" aria-label="Fewer hands">−</button><output></output><button class="step" type="button" data-by="1" aria-label="More hands">+</button></div><p class="row-fixed">None yet</p></div>
        <p class="tale"></p>`;
      const count = () => {
        words.querySelector('output').value = String(item.hands);
        const [less, more] = words.querySelectorAll('.step');
        less.disabled = item.hands <= leastHands(item);
        more.disabled = item.hands >= mostHands(item) || !campaign.ashore;
        words.querySelector('.tale').textContent = at < 0 ? '' : `${plural(campaign.ashore, 'sailor')} to spare.`;
      };
      words.addEventListener('click', (e) => {
        const by = e.target.closest('.step')?.dataset.by;
        if (!by) return;
        campaign.crew(item, Number(by) * stepOf(item));
        count();
        onChange();
        const n = String(item.hands);
        for (const o of [face, cards.get(idOf(item))]) o.querySelector('output').value = n;
      });
      count();
    }
    look.hidden = false;
    if (!still()) look.querySelector('.look-card').animate([{ transform: 'scale(0.7) rotate(-5deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,.9,.3,1.25)' });
    look.querySelector('.act').addEventListener('click', () => { shut(); put(item, at >= 0 ? null : free); }, { once: true });
    look.querySelector('.act').focus({ preventScroll: true });
  };
  const shut = () => { look.hidden = true; look.innerHTML = ''; };

  const leave = (then) => { removeEventListener('keydown', onKey); root.classList.remove('page'); then(); };
  const onKey = (e) => { if (e.key === 'Escape' && !look.hidden) { e.stopPropagation(); shut(); } };
  addEventListener('keydown', onKey);
  page.addEventListener('click', (e) => {
    if (!look.hidden) { if (e.target === look || e.target.closest('.shut')) shut(); return; }
    if (performance.now() - dropped < 60) return; // (the end of a drag is no tap)
    const card = e.target.closest('.playing-card'), tab = e.target.closest('.hand-tabs button'), space = e.target.closest('.space');
    if (card) holdUp(itemOf(card.dataset.id));
    else if (tab) show(tab.dataset.hand);
    else if (space) show(space.dataset.kind); // (what might go there)
  });
  $('.best')?.addEventListener('click', () => { say = ''; campaign.muster(most); onChange(); sound('lay'); deal(); });
  $('.back')?.addEventListener('click', () => leave(onBack), { once: true });
  $('.go')?.addEventListener('click', () => leave(onFight), { once: true });
  // Whatever's in his hand and could go in an empty space is what he's shown first.
  if (campaign.fleet.length <= campaign.sailing.length && campaign.captains.some((m) => spaceOf(m) < 0)) page.dataset.hand = 'captain';
  deal(new Map(), true);
}

/** A number from 0 to 1 from a card's name, so each is dealt its own way. */
const chanceOf = (id) => ([...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) / 997);
