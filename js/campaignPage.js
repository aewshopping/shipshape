// The campaign's page: the chart of the Mediterranean, slid about under the finger, with the places on it to tap, what's known of the
// one picked out under it, and Set Sail. The chart is `campaignArt.js`'s, a still picture with a clear canvas over it for all
// that moves; the places are buttons of the page, so they can be reached by keyboard and their names are the page's own letters. What
// happens at a place is game.js's business.

import { CLIMES, CORNERS_OF_MAP, SIDES_OF_MAP } from './atlas.js';
import { LAST, MARCH, PLACES, ROCK, battleAt, beyond, called } from './campaign.js';
import { HEIGHT, WIDTH, drawLive, giveUp, lengthOf, paintSea, paintShips, spotOf } from './campaignArt.js';
import { HULLS } from './config.js';
import { squadronWords } from './muster.js';
import { freshContext, isBlank, retire } from './pixels.js';

/** Pictures a second: the water and flags, and while his fleet's under way. */
const FPS = 10;
const FPS_SAILING = 30;
/** How fast the fleet goes from place to place, pixels of art a second, and the least and most seconds it may take. */
const PACE = 75;
const SHORTEST = 1.6;
const LONGEST = 3.6;
/** Seconds a turn takes with his fleet lying still, and the most any number of them may. */
const STILL = 1.4;
const STILL_MOST = 4;
/** How far a mouse must move with its button down before it's sliding the chart, not picking a place, in CSS pixels. */
const SLIDE = 5;

let painted = null;
/** The chart as painted: made at first need, and kept from page to page till a battle wants the room (`furlSea`). */
export function seaChart() {
  if (!painted || isBlank(painted) || !painted.width) painted = paintSea();
  return painted;
}
/** Give the chart's memory up. */
export function furlSea() {
  if (painted) retire(painted);
  painted = null;
}

/** Where the land lies about a battle, in words: "Desert shore to the south", "Aegean islands". */
function landWords({ coast, isles, clime }) {
  const land = CLIMES[clime].word.replace('Olives', 'Olive'), on = (from) => Object.keys(from).filter((k) => coast & from[k]);
  const sides = on(SIDES_OF_MAP), corners = on(CORNERS_OF_MAP).map((k) => k.replace(/(north|south)/, '$1-'));
  if (coast) return `${land} shore to the ${[...sides, ...corners].join(', ').replace(/, ([^,]*)$/, ' and $1')}`;
  return isles ? `${land} island${isles > 1 ? 's' : ''}` : 'Open sea';
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** How far a campaign has come, in a few words, for the page that offers it. */
export function voyageWords(campaign) {
  if (!campaign) return 'Beaten at the Nile, race the Armament to Gibraltar.';
  if (campaign.over) return 'Won: Nelson is free.';
  if (campaign.lost) return 'Lost: the Armament has Gibraltar.';
  return `At ${called(campaign.at)}: ${plural(campaign.fleet.length, 'ship')}, ${plural(campaign.men.length, 'sailor')}.`;
}

/** What's to be replaced in the fleet, in words: "3 guns, 1 mast", or nothing. */
const hurtWords = ({ guns, masts }) => [guns ? plural(guns, 'gun') : '', masts ? plural(masts, 'mast') : ''].filter(Boolean).join(', ');

/** Where to go once the Armament's beaten. */
const ON = 'Now for Toulon, and Nelson.';

/** What came of the last turn, in a line or two; before the first, how the story stands. */
function newsOf({ news, beaten, left }) {
  if (!news) return `The Armament sails for Gibraltar, a place every ${MARCH} turns. You have a rowing boat. Be there first.`;
  const { place, outcome, met, lost, taken = [], freed, joined, from } = news;
  const signed = joined ? `${joined} ${from} joined` : '';
  if (outcome === 'again') return 'Beaten off. Your fleet is as it was: muster it, and try again.';
  if (outcome === 'off') return 'You broke off the battle. The turn is lost.';
  if (outcome === 'mended') return 'Every gun and mast is replaced.';
  if (outcome === 'come' && place !== ROCK) return 'All quiet here.';
  if (outcome === 'come') return `${signed ? `${signed}. ` : ''}${beaten ? ON : left ? 'Wait for the Armament here, beside the batteries. Your fleet will be repaired.' : ''}`;
  if (outcome === 'waited') return '';
  if (outcome === 'lost') return `Beaten: every ship that sailed is lost.${met ? ' The Armament sails on.' : ''}`;
  const said = [taken.length ? `${plural(taken.length, 'ship')} taken` : '', lost ? `${lost} lost` : ''].filter(Boolean).join(', ') || 'No ships taken or lost';
  const more = [freed ? `${freed} of Nelson’s men freed` : '', signed].filter(Boolean).join(', ');
  return `${met && beaten ? 'The Armament is beaten! ' : outcome === 'away' ? 'Got clear. ' : ''}${said}.${more ? ` ${more}.` : ''}${beaten && met ? ` ${ON}` : ''}`;
}

/**
 * Show the page in `root` (the overlay) for `campaign`. `onFleet()` to look over his ships, `onSail()` at the tap that sets sail, `onFight(place)` once the fleet has come to
 * where it's bound (or the Armament has come to it), `onRepair()` and `onWait()` once the turns those take have gone by, `onAnew()` to begin another campaign, and `onBack()` for the page before.
 */
export function showCampaign(root, campaign, { onFleet, onSail, onFight, onRepair, onWait, onAnew, onBack }) {
  root.innerHTML = `
    <div class="muster voyage">
      <header class="muster-head"><h2>Campaign</h2><button class="key anew" type="button">Start again</button></header>
      <main class="voyage-map" aria-label="The Mediterranean" tabindex="-1"><div class="voyage-sea">
        ${Object.keys(PLACES).map((k) => `<button class="place" type="button" data-place="${k}"><span></span></button>`).join('')}
      </div></main>
      <section class="voyage-about" aria-live="polite"><p class="voyage-race"></p><h3></h3><p class="voyage-told"></p></section>
      <footer class="muster-foot"><button class="key back" type="button">Back</button><button class="key fleet" type="button">Fleet</button><button class="key repair" type="button">Repair</button><button class="key main sail" type="button">Set Sail</button></footer>
    </div>`;
  root.classList.remove('hidden', 'curtain', 'start');
  root.classList.add('page');
  const $ = (sel) => root.querySelector(sel);
  const map = $('.voyage-map'), sea = $('.voyage-sea'), sail = $('.sail'), fleet = $('.fleet'), repair = $('.repair'), anew = $('.anew');
  const { next } = campaign, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const live = freshContext(WIDTH, HEIGHT), ships = paintShips();
  sea.prepend(...[seaChart(), live?.canvas].filter(Boolean));

  // One way on, and there's nothing to choose; but news is told first, and a tap on the place says what's there. (With the Armament upon him there's
  // no choice, and that's what is told.)
  let chosen = campaign.facing ? campaign.at : null;
  let sailing = null, open = true, asked = 0, last = 0, scale = 1;

  /** The chart at a whole number of the screen's pixels to a pixel of art, a CSS pixel at least, and big enough to fill the page from top to bottom. */
  const size = () => {
    const pr = window.devicePixelRatio || 1;
    scale = Math.max(1, Math.ceil((map.clientHeight / HEIGHT) * pr) / pr, Math.ceil((map.clientWidth / WIDTH) * pr) / pr);
    sea.style.width = `${WIDTH * scale}px`;
    sea.style.height = `${HEIGHT * scale}px`;
    for (const b of sea.querySelectorAll('.place')) {
      const [x, y] = spotOf(b.dataset.place);
      b.style.left = `${x * scale}px`;
      b.style.top = `${y * scale}px`;
    }
  };
  /** Bring a point of the chart to the middle of the page. */
  const centre = (x, y, smooth = false) => map.scrollTo({ left: x * scale - map.clientWidth / 2, top: y * scale - map.clientHeight / 2, behavior: smooth && !still ? 'smooth' : 'instant' });
  /** Lay the chart so his fleet and the places it may sail to are all in sight, or the fleet and as much of the way on as there's room for. */
  const lookOn = () => {
    const pts = [campaign.at, ...next].map(spotOf), [here] = pts;
    const mid = (k, room) => {
      const lo = Math.min(...pts.map((p) => p[k])), hi = Math.max(...pts.map((p) => p[k])), half = room / scale / 2 - 40;
      return Math.max(here[k] - half, Math.min(here[k] + half, (lo + hi) / 2));
    };
    centre(mid(0, map.clientWidth), mid(1, map.clientHeight));
  };

  /** Say what's known of the place picked out, or how the voyage stands. */
  const tell = () => {
    const place = PLACES[chosen ?? campaign.at], about = $('.voyage-told');
    const done = campaign.over || campaign.lost, { facing, waiting, left } = campaign;
    $('.voyage-about h3').textContent = campaign.over ? 'Victory!' : campaign.lost ? 'Defeat' : place.name;
    $('.voyage-race').textContent = done || campaign.beaten ? '' : campaign.off ? `Turns to Gibraltar: you ${campaign.off}, the Armament ${left}` : left ? `The Armament comes in ${plural(left, 'turn')}` : '';
    const lines = [];
    /** A line of its own colour: whose it is. */
    const mark = (cls, words) => {
      const b = document.createElement('b');
      b.className = cls;
      b.textContent = words;
      lines.push(b);
    };
    if (campaign.over) lines.push('Toulon has fallen, its fleet is yours, and Nelson is free.');
    else if (campaign.lost) lines.push(`${campaign.fallen ? 'Gibraltar has fallen to the Armament.' : 'The Armament is at Gibraltar, and you were not there to hold it.'} Nothing now stands between it and the invasion of England.`);
    else if (!chosen) {
      const news = newsOf(campaign), hurt = hurtWords(campaign.hurt);
      if (news) lines.push(news);
      if (hurt && !waiting) mark('hurt', `${hurt} lost. Repair: 1 turn.`);
      if (campaign.coming) mark('enemy', 'The Armament will be here next turn.');
    } else {
      const { weather, wind, maps, terrain, ships: { player, enemy, neutral } } = battleAt(chosen, campaign);
      const met = campaign.meets(chosen), forts = player.filter((d) => HULLS[d.hull].fort);
      if (enemy.length) mark('enemy', `${met ? `The Armament${facing ? ' is here' : ''}` : 'French'}: ${squadronWords(enemy)}`);
      if (neutral.length) mark('neutral', `Neutral: ${squadronWords(neutral)}`);
      if (place.join && enemy.length && !met) mark('player', `Yours if you win: ${place.join} ${place.from}`);
      if (forts.length) mark('player', `Yours: your fleet, and ${plural(forts.length, 'battery', 'batteries')}`);
      if (!enemy.length) lines.push(chosen !== ROCK ? 'All quiet: you’ve been here already.' : campaign.beaten ? 'Safe in your hands.' : 'Its batteries and garrison are yours to command. Be there when the Armament comes.');
      else if (![ROCK, LAST].includes(chosen)) lines.push([landWords(maps[terrain]), weather === 'night' ? 'by night' : '', wind ? 'windy' : ''].filter(Boolean).join(', '));
    }
    about.replaceChildren(...lines.flatMap((l, i) => (i ? [document.createElement('br'), l] : [l])));
    sail.textContent = done ? 'Restart' : sailing ? (sailing.way ? 'Sailing' : 'Waiting') : facing ? 'To Battle' : waiting && !chosen ? 'Wait' : 'Set Sail';
    sail.disabled = !!sailing || (!done && !waiting && !chosen);
    fleet.disabled = done || !!sailing;
    repair.disabled = !!sailing || !campaign.mendable;
    for (const b of sea.querySelectorAll('.place')) {
      const k = b.dataset.place, on = next.includes(k), here = k === campaign.at;
      b.disabled = !(on || here) || !!sailing || done; // (a tap where he lies puts the choice away)
      b.classList.toggle('next', on);
      b.setAttribute('aria-pressed', String(k === chosen));
      b.setAttribute('aria-label', PLACES[k].name + (here ? ', where you are' : campaign.log.includes(k) ? ', yours' : on ? '' : ', out of reach'));
      b.firstChild.textContent = PLACES[k].name;
    }
  };

  const draw = (time) => {
    if (!live) return;
    const box = { x: map.scrollLeft / scale, y: map.scrollTop / scale, w: map.clientWidth / scale, h: map.clientHeight / scale };
    drawLive(live, { campaign, chosen, ships, sailing, box, time: still ? 0 : time });
  };
  const frame = (now) => {
    if (!open) return;
    asked = requestAnimationFrame(frame);
    const dt = (now - last) / 1000;
    if (dt < 1 / (sailing ? FPS_SAILING : FPS) - 0.004) return;
    last = now;
    if (sailing) {
      sailing.s += sailing.speed * Math.min(dt, 0.1);
      if (sailing.s >= sailing.length) { leave(sailing.then); return; }
    }
    draw(now / 1000);
  };
  /** Shut the page, and `then`. */
  const leave = (then) => {
    open = false;
    cancelAnimationFrame(asked);
    window.removeEventListener('resize', resized);
    giveUp(ships);
    painted?.remove();
    if (live) live.canvas.width = live.canvas.height = 0;
    root.classList.remove('page');
    then();
  };
  /** Bring the last of the way he's bound on to the middle: where it ends, and what's before it. */
  const lookAhead = (smooth) => {
    if (!sailing.way) return;
    const [[a, b], [c, d]] = [spotOf(campaign.at), spotOf(chosen)];
    centre((a + c * 2) / 3, (b + d * 2) / 3, smooth);
  };
  // (Setting sail on a phone fills its screen, so the page may change size with the fleet under way.)
  const resized = () => { size(); if (sailing) lookAhead(false); else lookOn(); };
  window.addEventListener('resize', resized);

  sea.addEventListener('click', (e) => {
    const b = e.target.closest('.place');
    if (!b || slid || sailing || campaign.facing) return;
    chosen = b.dataset.place === campaign.at ? null : b.dataset.place;
    tell();
    draw(performance.now() / 1000);
  });
  /** Let time go by: his fleet away on `way`, or lying still (null) for so many `turns`, while the Armament sails on; and `then`. */
  const pass = (way, turns, then) => {
    const length = way ? lengthOf(way) : 1;
    sailing = { way, turns, s: 0, length, speed: length / (way ? Math.max(SHORTEST, Math.min(LONGEST, length / PACE)) : Math.min(STILL_MOST, STILL * turns)), then };
    tell();
  };
  sail.addEventListener('click', () => {
    if (campaign.over || campaign.lost) { leave(onAnew); return; }
    if (sailing || (!chosen && !campaign.waiting)) return;
    if (!chosen) { pass(null, campaign.left, onWait); return; }
    onSail();
    if (campaign.facing) { leave(() => onFight(chosen)); return; }
    pass(campaign.ways.find((w) => beyond(w, campaign.at) === chosen), 1, () => onFight(chosen));
    lookAhead(true);
  });
  repair.addEventListener('click', () => {
    if (sailing || !campaign.mendable) return;
    chosen = null;
    pass(null, 1, onRepair);
  });
  // A campaign isn't thrown away by a stray tap: the first only asks.
  let sure = null;
  const calm = () => { clearTimeout(sure); sure = null; anew.textContent = 'Start again'; anew.classList.remove('confirm'); };
  anew.addEventListener('click', () => {
    if (sailing) return;
    if (sure) { calm(); leave(onAnew); return; }
    anew.textContent = 'Tap to confirm';
    anew.classList.add('confirm');
    sure = setTimeout(calm, 3000);
  });
  anew.disabled = !campaign.news;
  fleet.addEventListener('click', () => { if (!sailing) leave(onFleet); });
  $('.back').addEventListener('click', () => { if (!sailing) leave(onBack); });

  // A finger slides the chart by the page's own scrolling; a mouse takes hold of it.
  let hold = null, slid = false;
  map.addEventListener('pointerdown', (e) => {
    slid = false;
    if (e.pointerType === 'mouse' && e.button === 0) hold = { x: e.clientX, y: e.clientY, left: map.scrollLeft, top: map.scrollTop };
  });
  map.addEventListener('pointermove', (e) => {
    if (!hold) return;
    if (!(e.buttons & 1)) { hold = null; return; }
    const dx = e.clientX - hold.x, dy = e.clientY - hold.y;
    if (!slid && Math.hypot(dx, dy) < SLIDE) return;
    if (!slid) { slid = true; map.setPointerCapture(e.pointerId); map.classList.add('held'); }
    map.scrollLeft = hold.left - dx;
    map.scrollTop = hold.top - dy;
  });
  const letGo = () => { hold = null; map.classList.remove('held'); };
  map.addEventListener('pointerup', letGo);
  map.addEventListener('pointercancel', letGo);

  size();
  lookOn();
  tell();
  asked = requestAnimationFrame(frame);
}
